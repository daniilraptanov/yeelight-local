# Desired lighting schedule

Target: Yeelight W3 Dimmable (YLDP007), fixed 2700 K.

## Daily cycle

| Local time | Brightness | Behaviour |
|---|---:|---|
| 08:00–08:30 | 1% → 100% | Gradual sunrise |
| 08:30–20:00 | 100% | Daytime lighting |
| 20:00–22:00 | 100% → 10% | Gradual evening dimming |
| 22:00–23:00 | 10% → 5% | Wind-down |
| 23:00–08:00 | Off | Night |

Times and brightness levels are proposed defaults and must be configurable. The bulb cannot change colour temperature.

## Expected behaviour

- Configure the schedule once using a local provisioning tool.
- Repeat the cycle every day using local time (Europe/Kyiv).
- Execute transitions autonomously, without Wi-Fi, internet, cloud accounts or an external controller after setup.
- Keep mains power connected during normal operation.
- Ideally persist the schedule and restore the correct state after a power outage, provided the device can retain or recover the current time offline.

## Validation

- Test a compressed cycle before running a full 24-hour experiment.
- Investigate `start_cf` for repeating transitions and `cron_add` for delayed power-off.
- Verify transition duration limits, true off/on behaviour, offline repetition, clock drift and recovery after power loss.
- Do not assume the stock firmware supports autonomous scheduling or persistent clock state.
- If standalone execution is impossible, use a local Raspberry Pi scheduler or Home Assistant as a fallback; this requires a local network but no cloud.
