"""Load the LAN address and shared environment settings."""

import ipaddress
import os
from pathlib import Path


def config_values(*keys):
    values = {key: os.environ[key] for key in keys if key in os.environ}
    if len(values) < len(keys):
        path = Path(__file__).resolve().parents[1] / ".env"
        try:
            lines = path.read_text(encoding="utf-8").split("\n")
        except FileNotFoundError:
            lines = []
        for line in lines:
            key, separator, value = line.partition("=")
            key = key.strip()
            if separator and key in keys and key not in values:
                if len(value) >= 2 and value[0] in ("'", '"') and value[-1] == value[0]:
                    value = value[1:-1]
                values[key] = value
    for key in keys:
        if key not in values:
            raise ValueError(f"Set {key} in the environment or project .env")
    return values


def bulb_address():
    value = config_values("BULB_IP")["BULB_IP"]
    try:
        return ipaddress.IPv4Address(value)
    except ValueError:
        raise ValueError("Expected a valid bulb IPv4 address") from None
