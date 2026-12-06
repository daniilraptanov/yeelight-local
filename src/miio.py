import hashlib
import hmac
import json
import secrets
import struct
import subprocess


PORT = 54321
HEADER = struct.Struct(">HHIII16s")
HELLO = bytes.fromhex("21310020") + b"\xff" * 28


def parse_reply(packet):
    if len(packet) != HEADER.size:
        raise ValueError("Unexpected miIO reply size")
    magic, length, reserved, device_id, stamp, token = HEADER.unpack(packet)
    if (magic, length, reserved) != (0x2131, HEADER.size, 0):
        raise ValueError("Invalid miIO hello reply header")
    return device_id, stamp, token


def crypt(payload, token, decrypt=False):
    key = hashlib.md5(token).digest()
    iv = hashlib.md5(key + token).digest()
    command = ["openssl", "enc", "-aes-128-cbc", "-nosalt",
               "-K", key.hex(), "-iv", iv.hex()]
    if decrypt:
        command.append("-d")
    result = subprocess.run(command, input=payload, capture_output=True)
    if result.returncode:
        raise ValueError("OpenSSL payload processing failed")
    return result.stdout


def call(sock, device_id, stamp, token, method, params, *, full_response=False):
    request_id = secrets.randbelow(2**30) + 1
    request = {"id": request_id, "method": method, "params": params}
    payload = crypt(json.dumps(request).encode("utf-8") + b"\x00", token)
    prefix = struct.pack(">HHIII", 0x2131, HEADER.size + len(payload), 0, device_id, stamp)
    checksum = hashlib.md5(prefix + token + payload).digest()
    sock.send(prefix + checksum + payload)
    reply = sock.recv(65535)
    if len(reply) <= HEADER.size:
        raise ValueError("Missing miIO response payload")
    magic, length, reserved, sender, _, checksum = HEADER.unpack_from(reply)
    if (magic, length, reserved, sender) != (0x2131, len(reply), 0, device_id):
        raise ValueError("Invalid miIO response header")
    payload = reply[HEADER.size:]
    expected = hashlib.md5(reply[:16] + token + payload).digest()
    if not hmac.compare_digest(expected, checksum):
        raise ValueError("Response checksum mismatch")
    response = json.loads(crypt(payload, token, decrypt=True).rstrip(b"\x00"))
    if not isinstance(response, dict) or response.get("id") != request_id:
        raise ValueError("Unexpected response ID")
    if "error" in response:
        raise ValueError(f"Device rejected {method}")
    if full_response:
        return response
    return response.get("result")
