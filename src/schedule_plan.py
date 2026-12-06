"""Read and format the shared Markdown lighting plan."""

from dataclasses import dataclass
from datetime import time
from pathlib import Path


PLAN_PATH = Path(__file__).resolve().parents[1] / "docs" / "SCHEDULE.md"
TIME_ZONE = "Europe/Kyiv"
DAY_SECONDS = 24 * 60 * 60
QUICK_SCALE = 15 * 60


@dataclass(frozen=True)
class Period:
    start: int
    end: int
    first: int | None
    last: int | None


def clock_seconds(value):
    clock = time.fromisoformat(value)
    if clock.tzinfo is not None or clock.second or clock.microsecond:
        raise ValueError("Schedule boundaries must use local HH:MM")
    return clock.hour * 3600 + clock.minute * 60


def parse_level(value):
    if value.lower() == "off":
        return None
    level = int(value.removesuffix("%"))
    if not 1 <= level <= 100:
        raise ValueError("Brightness must be from 1 to 100 percent")
    return level


def parse_plan(markdown):
    sections = markdown.split("## Daily cycle", 1)
    if len(sections) != 2:
        raise ValueError("Missing Daily cycle section")
    table = sections[1].split("\n## ", 1)[0]
    periods = []
    for line in table.splitlines():
        if not line.startswith("|"):
            continue
        times, brightness, _ = (part.strip() for part in line.strip("|").split("|"))
        if times == "Local time" or times.startswith("-"):
            continue
        start, end = (clock_seconds(value.strip()) for value in times.split("–"))
        levels = tuple(parse_level(value.strip()) for value in brightness.split("→"))
        if len(levels) > 2 or (len(levels) == 2 and None in levels):
            raise ValueError("Each period needs a fixed level, a fade, or Off")
        periods.append(Period(start, end, levels[0], levels[-1]))
    if not periods or any(period.end != next_period.start
                          for period, next_period in zip(periods, periods[1:] + periods[:1])):
        raise ValueError("Schedule periods must form a continuous cycle")
    durations = [(period.end - period.start) % DAY_SECONDS for period in periods]
    if 0 in durations or sum(durations) != DAY_SECONDS:
        raise ValueError("Schedule must cover exactly 24 hours")
    return tuple(periods)


def quick_periods(periods):
    compressed = []
    elapsed = 0
    for period in periods:
        duration = (period.end - period.start) % DAY_SECONDS
        span = max(1, (duration + QUICK_SCALE // 2) // QUICK_SCALE)
        compressed.append(Period(elapsed, elapsed + span, period.first, period.last))
        elapsed += span
    return tuple(compressed)


def render_plan(periods, off_level, *, quick_cycle=False):
    def clock(seconds):
        if quick_cycle:
            return f"+{seconds:02d}s"
        return f"{seconds // 3600:02d}:{seconds // 60 % 60:02d}"

    def lights(period):
        if period.first is None:
            return "Off" if off_level is None else f"{off_level}% (instead of Off)"
        if period.first == period.last:
            return f"{period.first}%"
        return f"{period.first}% → {period.last}%"

    title = (
        "Quick cycle · time from start of each pass · repeats until stopped"
        if quick_cycle else f"Daily schedule · {TIME_ZONE}"
    )
    return "\n".join((title, *(
        f"  {clock(period.start)}–{clock(period.end)}  {lights(period)}" for period in periods
    )))
