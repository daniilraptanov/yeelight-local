# Desired lighting schedule

Target: Yeelight W3 Dimmable (YLDP007), fixed 2700 K.

## Daily cycle

| Local time | Brightness | Behaviour |
|---|---:|---|
| 07:30–08:00 | 5% → 100% | Gradual sunrise |
| 08:00–10:00 | 100% | Morning peak |
| 10:00–18:00 | Off | Daytime break |
| 18:00–20:00 | 100% → 5% | Immediate rise to 100% at 18:00 followed by gradual dimming |
| 20:00–23:30 | 5% | Evening light |
| 23:30–07:30 | Off | Night |

Times and brightness levels are proposed defaults and must be configurable. The bulb cannot change colour temperature.

## Expected behaviour

- Configure the schedule once using a local provisioning tool.
- Repeat the cycle every day using local time (Europe/Kyiv).
- Execute transitions autonomously, without Wi-Fi, internet, cloud accounts or an external controller after setup.
- Keep mains power connected during normal operation.
- Ideally persist the schedule and restore the correct state after a power outage, provided the device can retain or recover the current time offline.

## Validation

- Run `python3 src/main.py --schedule --quick-cycle --preview` to inspect the compressed plan. Every 15 minutes becomes one second. The default plan takes 96 seconds per pass and repeats until stopped.
- In the quick cycle, the two Off periods use 1% by default. Pass `--off-brightness` to change that level.
- Investigate `start_cf` for repeating transitions and `cron_add` for delayed power-off.
- Verify transition duration limits, true off/on behaviour, offline repetition, clock drift and recovery after power loss.
- Do not assume the stock firmware supports autonomous scheduling or persistent clock state.
- If standalone execution is impossible, use a local Raspberry Pi scheduler or Home Assistant as a fallback; this requires a local network but no cloud.
