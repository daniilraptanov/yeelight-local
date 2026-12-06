"""Read the daily plan and optionally start an experimental Yeelight LAN flow."""

import argparse
from datetime import datetime
from pathlib import Path
import sys
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from lamp_config import bulb_address
from schedule_plan import DAY_SECONDS, PLAN_PATH, QUICK_SCALE, TIME_ZONE, parse_plan, quick_periods, render_plan
from yeelight import ReplyTimeout, call_lan, discover_commands, read_properties


INITIAL_STEP_MS = 50
FIXED_WHITE_KELVIN = 2700


def flow_steps(periods, off_level, now_seconds, cycle_seconds=DAY_SECONDS):
    """Build a loop beginning at the given offset in the cycle."""
    steps = []
    for period in periods:
        duration = (period.end - period.start) % cycle_seconds
        offset = (now_seconds - period.start) % cycle_seconds
        first = period.first if period.first is not None else off_level
        last = period.last if period.last is not None else off_level
        if first is None or last is None:
            raise ValueError("An infinite LAN flow cannot encode a recurring Off period")
        if offset < duration:
            level = round(first + (last - first) * offset / duration)
            steps.append((0, duration - offset, level, last))
            if offset:
                steps.append((cycle_seconds - offset, offset, first, level))
        else:
            steps.append(((period.start - now_seconds) % cycle_seconds, duration, first, last))

    flow = []
    for _, duration, first, last in sorted(steps):
        flow.append((INITIAL_STEP_MS, 2, FIXED_WHITE_KELVIN, first))
        span = duration * 1000 - INITIAL_STEP_MS
        flow.append((span, 7, 0, 0) if first == last else (span, 2, FIXED_WHITE_KELVIN, last))
    return tuple(flow)


def percentage(value):
    level = int(value)
    if not 1 <= level <= 100:
        raise argparse.ArgumentTypeError("brightness must be from 1 to 100")
    return level


def add_schedule_options(parser):
    parser.add_argument("--plan", type=Path, help="Markdown schedule table")
    parser.add_argument("--preview", action="store_true", help="show the plan without contacting the bulb")
    parser.add_argument("--off-brightness", "--night-brightness", type=percentage, metavar="PERCENT",
                        help="experimentally replace Off periods with a fixed brightness")
    parser.add_argument(
        "--quick-cycle", action="store_true",
        help=f"repeat at one second per {QUICK_SCALE // 60} minutes (onboard flow uses 1 percent for Off)",
    )


def run_schedule(plan=None, *, preview=False, off_brightness=None, quick_cycle=False):
    try:
        periods = parse_plan((plan or PLAN_PATH).read_text(encoding="utf-8"))
        if quick_cycle:
            periods = quick_periods(periods)
            if off_brightness is None:
                off_brightness = 1
        print(render_plan(periods, off_brightness, quick_cycle=quick_cycle), flush=True)
        if preview:
            return 0

        address = bulb_address()
        try:
            power, brightness = read_properties(address)
        except (OSError, ValueError) as error:
            power, brightness = "unknown", "unknown"
            print(f"Status read: {error}", file=sys.stderr)
        print(f"Current bulb state · power {power} · brightness {brightness}", flush=True)

        if off_brightness is None and any(period.first is None for period in periods):
            raise ValueError("Cannot install a repeating Off period over Yeelight LAN. "
                             "Use --off-brightness 1 for experimental dim periods.")
        try:
            methods = discover_commands(address)
        except TimeoutError as error:
            raise ValueError("LAN discovery timed out before flow support could be checked") from error
        method = "start_cf" if power == "on" else "set_scene"
        if method not in methods:
            raise ValueError(f"The bulb did not advertise {method}")
        if quick_cycle:
            duration = periods[-1].end
            steps = flow_steps(periods, off_brightness, 0, duration)
            message = f"Starting a repeating {duration}-second LAN flow"
        else:
            local = datetime.now(ZoneInfo(TIME_ZONE))
            now_seconds = local.hour * 3600 + local.minute * 60 + local.second
            steps = flow_steps(periods, off_brightness, now_seconds)
            message = f"Starting a 24-hour relative LAN flow at {local:%H:%M:%S} {TIME_ZONE}"
        expression = ",".join(str(value) for step in steps for value in step)
        flow = (0, 1, expression)
        params = flow if method == "start_cf" else ("cf", *flow)
        print(message, flush=True)
        if call_lan(address, method, params) != ["ok"]:
            raise ValueError(f"Unrecognized {method} acknowledgement")
    except ReplyTimeout as error:
        print(f"Flow sent, acknowledgement unavailable ({error}). Bulb state may have changed.",
              file=sys.stderr)
        return 1
    except (OSError, ValueError, ZoneInfoNotFoundError) as error:
        print(f"Schedule: {error}", file=sys.stderr)
        return 1

    print("Flow acknowledged. Offline repetition and restart persistence are unverified.")
    return 0


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    add_schedule_options(parser)
    args = parser.parse_args(argv)
    return run_schedule(args.plan, preview=args.preview, off_brightness=args.off_brightness,
                        quick_cycle=args.quick_cycle)


if __name__ == "__main__":
    raise SystemExit(main())
