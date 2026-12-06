# Agent instructions

## Objective

Make YLDP007 operate locally without vendor accounts or cloud services. Prefer a one-time setup followed by autonomous operation without Wi-Fi.

## Constraints

- Write our own minimal Python tooling; prefer the standard library and system OpenSSL if encryption is needed.
- Do not execute third-party provisioning scripts or install unnecessary dependencies. External source code may be consulted as protocol reference.
- Do not require Xiaomi accounts, vendor apps, cloud APIs or internet access for the bulb.
- Keep stock firmware; do not flash or disassemble the mains-powered device without explicit approval.
- Never log or commit Wi-Fi credentials or device tokens.
- Separate documented behaviour, hypotheses and experimentally verified results.

## Protocol research

- miIO: UDP 54321, binary header, JSON payload, token-based AES-128-CBC. Investigate handshake, token availability, `miIO.config_router` and `set_ps` (candidate LAN enable command).
- Yeelight LAN API: TCP 55443, JSON commands terminated by CRLF; discovery via UDP multicast 239.255.255.250:1982.
- Inspect advertised command support before assuming compatibility.
- Relevant methods: `get_prop`, `set_power`, `set_bright`, `set_default`, `set_scene`, `start_cf`, `stop_cf`, `cron_add`, `cron_get`, `cron_del`.
- `cron_add` documents a relative power-off timer, not a daily alarm. `start_cf` supports repeating light flows; a 24-hour cycle is only a hypothesis. `set_default` is not schedule persistence.

## Research checklist

- [x] Confirm reported model and firmware revision (`yeelink.light.monoa`, `2.0.8_0006`).
- [ ] Inspect factory-reset Wi-Fi behaviour.
- [x] Implement read-only miIO handshake and verify the returned token with an encrypted `miIO.info` exchange.
- [ ] Verify provisioning and LAN activation commands before sending writes.
- [ ] Connect to local Wi-Fi and verify LAN discovery and brightness control.
- [ ] Test timers and flows with internet blocked, then with Wi-Fi unavailable.
- [ ] Test maximum flow duration, repeat behaviour, minimum brightness, timing drift and power-cycle persistence.
- [ ] Determine whether a true daily schedule is possible without external hardware.
- [ ] If not, implement local scheduling on Raspberry Pi / Home Assistant via MikroTik.

## Hardware notes

YLDP007: fixed 2700 K white LEDs, dimmable driver, AC power supply, Wi-Fi radio and passive cooling. Exact SoC, memory, RTC, debug interfaces and sensors remain unverified. Voice Control refers to external voice assistants; it does not establish the presence of a microphone. FCC ID: 2ABEU-YLDP007.

## Acceptance criteria

No vendor account, no cloud dependency, reproducible local setup. Preferred result: daily brightness cycle without Wi-Fi while powered, with restart behaviour explicitly documented. Fallback: local network scheduling without internet. Never claim autonomous scheduling until tested.
