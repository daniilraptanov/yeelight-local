"""Run the repeating brightness sequence over Yeelight LAN."""

from itertools import cycle
import time

from yeelight import ReplyTimeout, discover_commands, read_properties, set_brightness


CYCLE_INTERVAL = 3
CYCLE_LEVELS = (5, 50, 100)
REQUIRED_COMMANDS = frozenset(("get_prop", "set_bright"))


def brightness_cycle(address):
    """Yield each requested level and whether the bulb acknowledged it."""
    try:
        commands = discover_commands(address)
    except TimeoutError as error:
        raise ValueError("LAN discovery timed out before set_bright support could be checked") from error
    if not REQUIRED_COMMANDS.issubset(commands):
        raise ValueError("Lamp must advertise get_prop and set_bright")
    try:
        power, _ = read_properties(address)
    except ReplyTimeout:
        power = "unknown"
    if power == "off":
        raise ValueError("The lamp must be on before starting the brightness cycle")

    for level in cycle(CYCLE_LEVELS):
        started = time.monotonic()
        acknowledged = True
        try:
            set_brightness(address, level)
        except ReplyTimeout:
            acknowledged = False
        except (OSError, ValueError) as error:
            raise ValueError(f"set_bright {level}%: {error}") from error
        yield level, acknowledged
        remaining = CYCLE_INTERVAL - (time.monotonic() - started)
        if remaining > 0:
            time.sleep(remaining)
