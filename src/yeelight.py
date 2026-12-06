"""Communicate with a Yeelight bulb over the local network."""

import socket
import time

from lan_protocol import DISCOVERY, PROPERTIES, encode_request, parse_discovery, parse_reply, property_values


LAN_PORT = 55443


class ReplyTimeout(TimeoutError):
    """The request was sent and the device did not reply in time."""


def discover_commands(address):
    address = str(address)
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as route:
        route.connect((address, LAN_PORT))
        local_ip = route.getsockname()[0]
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as sock:
        sock.bind((local_ip, 0))
        sock.setsockopt(socket.IPPROTO_IP, socket.IP_MULTICAST_IF, socket.inet_aton(local_ip))
        sock.sendto(DISCOVERY, ("239.255.255.250", 1982))
        deadline = time.monotonic() + 3
        while (remaining := deadline - time.monotonic()) > 0:
            sock.settimeout(remaining)
            packet, sender = sock.recvfrom(65535)
            if sender[0] != address:
                continue
            commands = parse_discovery(packet)
            if commands is not None:
                return commands
        raise TimeoutError


def call_lan(address, method, params, *, reply_timeout=None):
    try:
        sock = socket.create_connection((str(address), LAN_PORT), timeout=3)
    except OSError as error:
        raise OSError(f"connect: {error}") from error
    with sock:
        try:
            sock.sendall(encode_request(method, params))
        except OSError as error:
            raise OSError(f"send: {error}") from error
        if reply_timeout is not None:
            sock.settimeout(reply_timeout)
        with sock.makefile("rb") as stream:
            for _ in range(16):
                try:
                    line = stream.readline(8192)
                except TimeoutError as error:
                    raise ReplyTimeout(f"read reply: {error}") from error
                except OSError as error:
                    raise OSError(f"read reply: {error}") from error
                if not line.endswith(b"\r\n"):
                    raise ValueError("Incomplete LAN response")
                reply = parse_reply(line, method)
                if reply is not None:
                    return reply["result"]
    raise ValueError(f"No matching {method} reply")


def read_properties(address):
    return property_values(call_lan(address, "get_prop", PROPERTIES))


def set_power(address, enabled, *, reply_timeout=None):
    state = "on" if enabled else "off"
    if call_lan(address, "set_power", (state, "sudden", 0), reply_timeout=reply_timeout) != ["ok"]:
        raise ValueError("Unrecognized set_power acknowledgement")


def set_brightness(address, level, *, transition_ms=0, reply_timeout=None):
    if type(level) is not int or not 1 <= level <= 100:
        raise ValueError("Brightness must be an integer from 1 to 100")
    effect = "smooth" if transition_ms else "sudden"
    if call_lan(address, "set_bright", (level, effect, transition_ms), reply_timeout=reply_timeout) != ["ok"]:
        raise ValueError("Unrecognized set_bright acknowledgement")
