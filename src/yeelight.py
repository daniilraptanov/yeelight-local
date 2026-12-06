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


def call_lan(address, method, params):
    try:
        sock = socket.create_connection((str(address), LAN_PORT), timeout=3)
    except OSError as error:
        raise OSError(f"connect: {error}") from error
    with sock:
        try:
            sock.sendall(encode_request(method, params))
        except OSError as error:
            raise OSError(f"send: {error}") from error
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


def set_brightness(address, level):
    if type(level) is not int or not 1 <= level <= 100:
        raise ValueError("Brightness must be an integer from 1 to 100")
    if call_lan(address, "set_bright", (level, "sudden", 0)) != ["ok"]:
        raise ValueError("Unrecognized set_bright acknowledgement")
