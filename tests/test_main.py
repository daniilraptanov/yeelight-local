import json
import os
from contextlib import redirect_stderr, redirect_stdout
from io import StringIO
from pathlib import Path
import subprocess
import sys
import unittest
from unittest.mock import MagicMock, patch

import main


TEST_IP = "192.0.2.1"
LIVE_IP = os.environ.get("YEELIGHT_LIVE_IP")
DISCOVERY_REPLY = b"HTTP/1.1 200 OK\r\nsupport: get_prop set_bright\r\n\r\n"
STATE_REPLY = b'{"id":1,"result":["on","42"]}\r\n'
ACKNOWLEDGEMENT = b'{"id":1,"result":["ok"]}\r\n'


def tcp_socket(*responses):
    connection = MagicMock()
    connection.makefile.return_value.__enter__.return_value.readline.side_effect = responses
    return connection


class MainTests(unittest.TestCase):
    def run_main(self, argv, connections):
        route, discovery = MagicMock(), MagicMock()
        route.__enter__.return_value.getsockname.return_value = ("192.0.2.10", 12345)
        discovery.__enter__.return_value.recvfrom.return_value = (DISCOVERY_REPLY, (TEST_IP, 1982))
        stdout, stderr = StringIO(), StringIO()
        with (
            patch.dict(os.environ, BULB_IP=TEST_IP),
            patch("yeelight.socket.socket", side_effect=(route, discovery)),
            patch("yeelight.socket.create_connection", side_effect=connections),
            patch("brightness.time.sleep"),
            redirect_stdout(stdout),
            redirect_stderr(stderr),
        ):
            status = main.main(argv)
        return status, stdout.getvalue(), stderr.getvalue()

    def assert_request(self, connection, method, params):
        connection.sendall.assert_called_once()
        packet = connection.sendall.call_args.args[0]
        self.assertTrue(packet.endswith(b"\r\n"))
        self.assertEqual(json.loads(packet), {"id": 1, "method": method, "params": params})

    def test_displays_discovery_and_tcp_status(self):
        connection = tcp_socket(STATE_REPLY)
        status, stdout, stderr = self.run_main([], [connection])
        self.assertEqual((status, stderr), (0, ""))
        self.assertIn("get_prop set_bright", stdout)
        self.assertRegex(stdout, r"Power +on")
        self.assertRegex(stdout, r"Brightness +42%")
        self.assert_request(connection, "get_prop", ["power", "bright"])

    def test_sets_brightness_once(self):
        notification = b'{"method":"props","params":{"bright":"1"}}\r\n'
        connection = tcp_socket(notification, ACKNOWLEDGEMENT)
        status, stdout, stderr = self.run_main(["--brightness", "1"], [connection])
        self.assertEqual((status, stderr), (0, ""))
        self.assertIn("Brightness  1% acknowledged", stdout)
        self.assert_request(connection, "set_bright", [1, "sudden", 0])

    def test_cycle_continues_after_reply_timeout_and_stops_on_transport_failure(self):
        for error_stage in ("connect", "send"):
            with self.subTest(stage=error_stage):
                state = tcp_socket(TimeoutError("timed out"))
                first = tcp_socket(TimeoutError("timed out"))
                second = tcp_socket(ACKNOWLEDGEMENT)
                failure = TimeoutError("timed out")
                if error_stage == "send":
                    failure_socket = tcp_socket()
                    failure_socket.sendall.side_effect = failure
                    failure = failure_socket
                status, stdout, stderr = self.run_main(["--cycle"], [state, first, second, failure])
                self.assertEqual(status, 1)
                self.assertEqual(stdout.splitlines(), [
                    "Brightness  5% sent, no reply",
                    "Brightness  50% acknowledged",
                ])
                self.assertIn(f"set_bright 100%: {error_stage}: timed out", stderr)
                self.assert_request(first, "set_bright", [5, "sudden", 0])
                self.assert_request(second, "set_bright", [50, "sudden", 0])


@unittest.skipUnless(LIVE_IP, "set YEELIGHT_LIVE_IP to run the read-only LAN check")
class MainLiveTests(unittest.TestCase):
    def test_reads_status_from_physical_bulb(self):
        script = Path(__file__).resolve().parents[1] / "src" / "main.py"
        result = subprocess.run(
            [sys.executable, "-B", str(script)],
            env={**os.environ, "BULB_IP": LIVE_IP},
            capture_output=True,
            text=True,
            timeout=12,
        )
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertRegex(result.stdout, r"(?m)^  Power +(on|off)$")
        self.assertRegex(result.stdout, r"(?m)^  Brightness +[0-9]+%$")
