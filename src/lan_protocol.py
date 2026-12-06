"""Encode and interpret Yeelight LAN messages."""

import json


DISCOVERY = (
    b'M-SEARCH * HTTP/1.1\r\nHOST: 239.255.255.250:1982\r\n'
    b'MAN: "ssdp:discover"\r\nST: wifi_bulb\r\n\r\n'
)
PROPERTIES = ("power", "bright")
REQUEST_ID = 1


def parse_discovery(packet):
    lines = packet.split(b"\r\n")
    if lines[0].strip() != b"HTTP/1.1 200 OK":
        return None
    for line in lines[1:]:
        key, _, value = line.partition(b":")
        if key.lower() == b"support":
            methods = tuple(value.decode("ascii").split())
            if methods and all(method.isidentifier() for method in methods):
                return methods
            raise ValueError("Empty or malformed support header")
    raise ValueError("Discovery reply omitted the support header")


def encode_request(method, params):
    request = {"id": REQUEST_ID, "method": method, "params": params}
    return json.dumps(request).encode() + b"\r\n"


def parse_reply(line, method):
    reply = json.loads(line)
    if not isinstance(reply, dict):
        raise ValueError("Invalid LAN response")
    if reply.get("method") == "props" and "id" not in reply:
        return None  # Asynchronous notification
    if reply.get("id") != REQUEST_ID:
        raise ValueError(f"Unexpected {method} response ID")
    if "error" in reply:
        raise ValueError(f"Device rejected {method}")
    if "result" not in reply:
        raise ValueError(f"Missing {method} result")
    return reply


def property_values(values):
    if not isinstance(values, list) or len(values) != len(PROPERTIES):
        raise ValueError("Incomplete property list")
    if not all(isinstance(value, str) for value in values):
        raise ValueError("Invalid property type")
    power, bright = values
    valid_brightness = bright == "" or (
        bright.isascii() and bright.isdecimal() and len(bright) <= 3
        and 1 <= int(bright) <= 100
    )
    if power not in ("on", "off", "") or not valid_brightness:
        raise ValueError("Invalid power or brightness")
    return power or "unknown", f"{bright}%" if bright else "unknown"
