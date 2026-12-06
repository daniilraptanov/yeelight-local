"""Read the configured bulb's status."""

import argparse
import sys

from brightness import CYCLE_INTERVAL, CYCLE_LEVELS, brightness_cycle
from config import bulb_address
from diagnostics import diagnose, render
from yeelight import set_brightness


def create_parser():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    levels = ", ".join(map(str, CYCLE_LEVELS))
    mode.add_argument(
        "--cycle",
        action="store_true",
        help=f"repeat brightness {levels} percent every {CYCLE_INTERVAL} seconds",
    )
    mode.add_argument("--brightness", type=int, metavar="PERCENT", help="set brightness once via Yeelight LAN")
    return parser


def brightness_message(level, acknowledged):
    outcome = "acknowledged" if acknowledged else "sent, no reply"
    return f"Brightness  {level}% {outcome}"


def set_once(address, level):
    try:
        set_brightness(address, level)
    except (ValueError, OSError) as error:
        print(f"set_bright {level}%: {error}", file=sys.stderr)
        return 1
    print(brightness_message(level, True))
    return 0


def run_cycle(address):
    try:
        for level, acknowledged in brightness_cycle(address):
            print(brightness_message(level, acknowledged), flush=True)
    except KeyboardInterrupt:
        print("\nCycle stopped")
    except (ValueError, OSError) as error:
        print(f"Cycle stopped: {error}", file=sys.stderr)
        return 1
    return 0


def main(argv=None):
    parser = create_parser()
    args = parser.parse_args(argv)
    try:
        address = bulb_address()
    except (ValueError, OSError) as error:
        parser.error(str(error))
    if args.brightness is not None:
        return set_once(address, args.brightness)
    if args.cycle:
        return run_cycle(address)
    status = diagnose(address)
    print(render(status))
    return int(bool(status.issue))


if __name__ == "__main__":
    raise SystemExit(main())
