"""Read bulb status and render the diagnostic report."""

from dataclasses import dataclass, replace

from yeelight import LAN_PORT, discover_commands, read_properties


@dataclass(frozen=True)
class Status:
    address: str
    discovery: str
    properties: tuple[str, str] | None = None
    issue: str = ""


def diagnose(address):
    address = str(address)
    try:
        commands = discover_commands(address)
    except TimeoutError:
        status = Status(address, "no reply within 3 seconds")
    except (ValueError, OSError) as error:
        status = Status(address, f"unavailable ({error})")
    else:
        status = Status(address, " ".join(commands))
        if "get_prop" not in commands:
            return replace(status, issue="get_prop is absent from the advertised commands")

    try:
        return replace(status, properties=read_properties(address))
    except (ValueError, OSError) as error:
        return replace(status, issue=f"get_prop via TCP {LAN_PORT}: {error}")


def render(status):
    power, brightness = status.properties or ("—", "—")
    rows = (
        ("LAN discovery", status.discovery),
        ("Power", power),
        ("Brightness", brightness),
    )
    if status.issue:
        rows += (("Diagnostic", status.issue),)
    body = (f"  {label:<13}  {value}" for label, value in rows)
    return "\n".join((f"YEELIGHT  /  {status.address}", *body))
