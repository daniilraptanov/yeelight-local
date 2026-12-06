"""Inspect a bulb or provision its Wi-Fi locally (requires OpenSSL)."""

import argparse
import socket
import sys

from config import bulb_address, configured_token, wifi_credentials
from miot import lighting_request, lighting_values
from miio import HEADER, HELLO, PORT, call, parse_reply


def describe_wifi_reply(response):
    result = response.get("result")
    extra_fields = response.keys() - {"id", "result"}
    token_names = {"token", "dtoken", "device_token", "new_token"}
    token_fields = extra_fields & token_names
    if isinstance(result, dict):
        token_fields |= result.keys() & token_names
    summary = f"Wi-Fi reply: result type {type(result).__name__}, {len(extra_fields)} extra top-level field(s)"
    if token_fields:
        summary += f"\nToken-related fields present: {', '.join(sorted(token_fields))}"
    return summary


def check_properties(sock, device_id, stamp, token):
    failures = 0
    for method, params in (("miIO.info", []), ("get_properties", lighting_request(device_id))):
        try:
            result = call(sock, device_id, stamp, token, method, params)
            if method == "miIO.info":
                if not isinstance(result, dict):
                    raise ValueError("Unexpected info result")
                print("miIO.info: token verified")
            else:
                power, brightness = lighting_values(result)
                print(f"get_properties: power {power}, brightness {brightness}")
        except (OSError, ValueError) as error:
            failures += 1
            print(f"{method}: {error}", file=sys.stderr)
    return int(bool(failures))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--check-properties", action="store_true", help="test info and light properties without provisioning")
    mode.add_argument("--configure-wifi", action="store_true",
                        help="enable LAN Control, then configure Wi-Fi using WIFI_SSID and WIFI_PASSWORD")
    args = parser.parse_args()
    try:
        address = bulb_address()
    except (ValueError, OSError) as error:
        parser.error(str(error))
    stage = "Handshake"
    try:
        if args.configure_wifi:
            stage = "Wi-Fi input"
            ssid, password = wifi_credentials()
            stage = "Handshake"
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as sock:
            sock.settimeout(3)
            sock.connect((str(address), PORT))
            sock.send(HELLO)
            device_id, stamp, token = parse_reply(sock.recv(HEADER.size + 1))
            print(f"miIO hello received from {address}, device ID {device_id:08x}, stamp {stamp}")
            token_source = "Hello"
            if token in (bytes(16), b"\xff" * 16):
                token = configured_token()
                token_source = "BULB_TOKEN"
            if args.check_properties:
                print(f"Token source: {token_source}")
                return check_properties(sock, device_id, stamp, token)
            stage = "miIO.info"
            info = call(sock, device_id, stamp, token, stage, [])
            if not isinstance(info, dict):
                raise ValueError("Unexpected miIO.info result")
            print("Token verified")
            for label, field in [("Model", "model"), ("Firmware", "fw_ver")]:
                value = info.get(field)
                print(f"{label}: {ascii(value) if isinstance(value, str) else 'unknown'}")
            if args.configure_wifi:
                if info.get("model") != "yeelink.light.monoa":
                    raise ValueError("Unexpected bulb model for Wi-Fi setup")
                if not sys.stdout.isatty():
                    raise ValueError("Run Wi-Fi setup in an interactive terminal to copy the token")
                stage = "set_ps (LAN Control)"
                result = call(sock, device_id, stamp, token, "set_ps", ["cfg_lan_ctrl", "1"])
                if result not in (["ok"], "ok"):
                    raise ValueError("Unrecognized LAN Control acknowledgement")
                print("LAN Control acknowledged")
                print(f"BULB_TOKEN={token.hex()}", flush=True)
                stage = "miIO.config_router"
                params = {"ssid": ssid, "passwd": password, "uid": 0}
                response = call(sock, device_id, stamp, token, stage, params, full_response=True)
                print(describe_wifi_reply(response))
                result = response.get("result")
                if result not in (["ok"], "ok"):
                    raise ValueError("Unrecognized acknowledgement. Check router DHCP leases.")
                print("Wi-Fi settings acknowledged. Check the router's DHCP leases for the bulb.")
    except socket.timeout:
        print(f"{stage}: no reply within 3 seconds", file=sys.stderr)
        if stage == "miIO.config_router":
            print("The bulb may have switched networks. Check router DHCP leases before retrying.",
                  file=sys.stderr)
        return 1
    except (OSError, ValueError) as error:
        print(f"{stage} failed: {error}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
