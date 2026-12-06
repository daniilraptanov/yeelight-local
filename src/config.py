"""Read credentials used only by miIO provisioning."""

from lamp_config import bulb_address as bulb_address, config_values


def wifi_credentials():
    values = config_values("WIFI_SSID", "WIFI_PASSWORD")
    if not 1 <= len(values["WIFI_SSID"].encode()) <= 32:
        raise ValueError("SSID must be 1 to 32 bytes")
    return values["WIFI_SSID"], values["WIFI_PASSWORD"]


def configured_token():
    value = config_values("BULB_TOKEN")["BULB_TOKEN"]
    if len(value) != 32 or any(char not in "0123456789abcdefABCDEF" for char in value):
        raise ValueError("BULB_TOKEN must contain 32 hexadecimal characters")
    token = bytes.fromhex(value)
    if token in (bytes(16), b"\xff" * 16):
        raise ValueError("BULB_TOKEN contains a placeholder")
    return token
