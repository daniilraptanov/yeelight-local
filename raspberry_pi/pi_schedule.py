"""Run the daily lighting plan from the Raspberry Pi's clock."""

import argparse
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path
import sys
from time import monotonic, sleep
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from lamp_config import bulb_address
from schedule_plan import DAY_SECONDS, PLAN_PATH, TIME_ZONE, parse_plan, quick_periods, render_plan
from yeelight import ReplyTimeout, read_properties, set_brightness, set_power


QUICK_REPLY_TIMEOUT = 0.75
QUICK_RETRY_SECONDS = 3


@dataclass(frozen=True)
class Target:
    brightness: int | None
    next_brightness: int | None = None
    transition_ms: int = 0


def target_at(periods, local_time):
    seconds = (
        local_time.hour * 3600 + local_time.minute * 60
        + local_time.second + local_time.microsecond / 1_000_000
    )
    return target_at_offset(periods, seconds, DAY_SECONDS, smooth_to_next_minute=True)


def target_at_offset(periods, seconds, cycle_seconds, *, smooth_to_next_minute=False):
    for period in periods:
        duration = (period.end - period.start) % cycle_seconds
        elapsed = (seconds - period.start) % cycle_seconds
        if elapsed >= duration:
            continue
        if period.first is None or period.last is None or period.first == period.last:
            return Target(period.first)
        slope = (period.last - period.first) / duration
        brightness = round(period.first + slope * elapsed)
        if not smooth_to_next_minute:
            return Target(brightness)
        until_next_tick = min(60 - seconds % 60, duration - elapsed)
        next_brightness = round(period.first + slope * (elapsed + until_next_tick))
        if next_brightness == brightness:
            return Target(brightness)
        return Target(brightness, next_brightness, max(30, round(until_next_tick * 1000)))
    raise ValueError("Schedule does not cover the current time")


def describe_target(local_time, target):
    state = "off" if target.brightness is None else f"on · {target.brightness}%"
    if target.next_brightness is not None:
        state += f" → {target.next_brightness}% in {target.transition_ms / 1000:.1f}s"
    return f"{local_time:%Y-%m-%d %H:%M:%S %Z} · target {state}"


def apply_target(address, target, power, brightness, *, reply_timeout=None):
    operations = []
    if target.brightness is None:
        if power != "off":
            operations.append((set_power, (address, False), {}))
    else:
        if power != "on":
            operations.append((set_power, (address, True), {}))
        if power != "on" or brightness != f"{target.brightness}%":
            operations.append((set_brightness, (address, target.brightness), {}))
        if target.next_brightness is not None:
            operations.append((set_brightness, (address, target.next_brightness),
                               {"transition_ms": target.transition_ms}))

    acknowledged = True
    for command, args, kwargs in operations:
        try:
            if reply_timeout is not None:
                kwargs = {**kwargs, "reply_timeout": reply_timeout}
            command(*args, **kwargs)
        except ReplyTimeout as error:
            print(f"{command.__name__} sent, no reply ({error})", file=sys.stderr)
            acknowledged = False
    return acknowledged


def run_quick_cycle(address, periods):
    duration = periods[-1].end
    started = monotonic()
    previous_target = None
    retry_at = None
    power, brightness = "unknown", "unknown"
    while True:
        elapsed = int(monotonic() - started)
        offset = elapsed % duration
        target = target_at_offset(periods, offset, duration)
        if target != previous_target or (retry_at is not None and elapsed >= retry_at):
            state = "off" if target.brightness is None else f"on · {target.brightness}%"
            print(f"+{offset:02d}s · target {state}", flush=True)
            confirmed = apply_target(address, target, power, brightness, reply_timeout=QUICK_REPLY_TIMEOUT)
            previous_target = target
            retry_at = None if confirmed else elapsed + QUICK_RETRY_SECONDS
            if not confirmed:
                power, brightness = "unknown", "unknown"
            elif target.brightness is None:
                power, brightness = "off", "unknown"
            else:
                power, brightness = "on", f"{target.brightness}%"
        sleep(max(0, started + elapsed + 1 - monotonic()))


def apply_pi_schedule(plan=None, *, preview=False, quick_cycle=False):
    try:
        periods = parse_plan((plan or PLAN_PATH).read_text(encoding="utf-8"))
        if quick_cycle:
            periods = quick_periods(periods)
            print(render_plan(periods, None, quick_cycle=True), flush=True)
            if not preview:
                run_quick_cycle(bulb_address(), periods)
            return 0
        zone = ZoneInfo(TIME_ZONE)
        if preview:
            local_time = datetime.now(zone)
            print(describe_target(local_time, target_at(periods, local_time)))
            return 0

        address = bulb_address()
        try:
            power, brightness = read_properties(address)
        except ReplyTimeout as error:
            print(f"Current bulb state unavailable ({error}); applying target anyway", file=sys.stderr)
            power, brightness = "unknown", "unknown"
        local_time = datetime.now(zone)
        target = target_at(periods, local_time)
        print(describe_target(local_time, target), flush=True)
        if not apply_target(address, target, power, brightness):
            return 1
    except (OSError, ValueError, ZoneInfoNotFoundError) as error:
        print(f"Pi schedule: {error}", file=sys.stderr)
        return 1
    except KeyboardInterrupt:
        print("\nPi schedule stopped")
    return 0


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--plan", type=Path, help="Markdown schedule table")
    parser.add_argument("--preview", action="store_true", help="show the target without contacting the bulb")
    parser.add_argument("--quick-cycle", action="store_true", help="repeat the compressed plan until Ctrl+C")
    parser.add_argument("--status", action="store_true", help="read the bulb state without changing it")
    args = parser.parse_args(argv)
    if not args.status:
        return apply_pi_schedule(args.plan, preview=args.preview, quick_cycle=args.quick_cycle)
    if args.plan is not None or args.preview or args.quick_cycle:
        parser.error("--status cannot be combined with schedule options")
    try:
        power, brightness = read_properties(bulb_address())
    except (OSError, ValueError) as error:
        print(f"Status read: {error}", file=sys.stderr)
        return 1
    print(f"Current bulb state · power {power} · brightness {brightness}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
