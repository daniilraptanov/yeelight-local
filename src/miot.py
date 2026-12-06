"""Light service properties for yeelink.light.monoa."""


def lighting_request(device_id):
    return [{"did": str(device_id), "siid": 2, "piid": prop} for prop in (1, 2)]


def property_result(result, piid):
    if not isinstance(result, list):
        raise ValueError("Expected a list of property results")
    rows = [row for row in result if isinstance(row, dict)
            and row.get("siid") == 2 and row.get("piid") == piid]
    if len(rows) != 1:
        raise ValueError(f"Expected one result for property 2.{piid}")
    code = rows[0].get("code")
    if type(code) is not int or code != 0:
        detail = str(code) if type(code) is int else "unknown"
        raise ValueError(f"Property 2.{piid} returned code {detail}")
    return rows[0]


def lighting_values(result):
    power, brightness = (property_result(result, piid).get("value") for piid in (1, 2))
    if type(power) is not bool or type(brightness) is not int or not 1 <= brightness <= 100:
        raise ValueError("Unexpected power or brightness value")
    return "on" if power else "off", f"{brightness}%"
