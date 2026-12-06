# yeelight-local

Cloud-free Yeelight provisioning, control and scheduling.

## Target device

Yeelight W3 Dimmable (YLDP007): E27, 8 W, 900 lm, fixed warm white (2700 K), 2.4 GHz Wi-Fi.

## Goals

- Provision the bulb without Xiaomi accounts, mobile apps or cloud services.
- Enable the local API using our own minimal Python implementation.
- Investigate whether a daily brightness schedule can run without Wi-Fi or an external controller.
- Support the two-peak Sleep Lab lighting plan in [docs/SCHEDULE.md](docs/SCHEDULE.md). Colour temperature is fixed.

## Approach

Use miIO (UDP 54321) for provisioning experiments and Yeelight LAN (TCP 55443) for everyday control. Experiments with onboard repeating light flows are separate from the [Raspberry Pi scheduler](docs/RASPBERRY_PI.md), which applies the plan over LAN using the Pi's clock.

## Commands

Run from the repository root with Python 3.10 or newer. Set `BULB_IP` in the environment or local `.env` for commands that contact the bulb. Preview commands work offline. Provisioning also requires OpenSSL and the Wi-Fi values in [.env.example](.env.example).

| Command | Purpose |
|---|---|
| `python3 src/main.py` | Discover the configured bulb's LAN commands and read power and brightness. |
| `python3 src/main.py --brightness 25` | Set brightness once. The accepted range is 1–100%. |
| `python3 src/main.py --cycle` | Repeat 5% → 50% → 100% at three-second intervals from the host. Stop with Ctrl+C. |
| `python3 src/main.py --schedule --preview` | Print the daily plan without contacting the bulb. |
| `python3 src/main.py --schedule` | Print the plan and read the bulb's state. The default plan contains Off periods, so installation requires an explicit replacement brightness. |
| `python3 src/main.py --schedule --off-brightness 1` | Send one experimental 24-hour onboard flow with Off periods replaced by 1%. `--night-brightness` is an alias. |
| `python3 src/main.py --schedule --quick-cycle` | Install an experimental repeating 96-second onboard flow. Off periods use 1% unless overridden. Append `--preview` to print it without installing it. |
| `PYTHONPATH=src python3 raspberry_pi/pi_schedule.py` | Apply the current daily phase from the Pi clock once. Off phases switch the light off. Use the systemd timer for repeated runs. |
| `PYTHONPATH=src python3 raspberry_pi/pi_schedule.py --status` | Read current power and brightness through LAN without writing to the bulb. |
| `PYTHONPATH=src python3 raspberry_pi/pi_schedule.py --preview` | Calculate the current target power and brightness without contacting the bulb. |
| `PYTHONPATH=src python3 raspberry_pi/pi_schedule.py --quick-cycle` | Run the repeating 96-second plan from the host, with real Off phases. Stop with Ctrl+C. Append `--preview` to show the timeline without contacting the bulb. |
| `PYTHONPATH=src python3 raspberry_pi/pi_schedule.py --plan /path/to/SCHEDULE.md` | Read another Markdown plan. `--plan` also works with `main.py --schedule`. |
| `python3 src/schedule.py --preview` | Preview the onboard plan directly. This script accepts the same schedule options as `main.py --schedule`. |
| `python3 src/init.py` | Read miIO Hello, verify the available token through `miIO.info`, and print the reported model and firmware. |
| `python3 src/init.py --check-properties` | Run the read-only miIO and MIoT property checks. |
| `BULB_IP=192.168.4.1 python3 src/init.py --configure-wifi` | Provision Wi-Fi from the bulb's setup network after attempting to enable LAN Control. Reads `WIFI_SSID` and `WIFI_PASSWORD` and prints the setup token in an interactive terminal. |
| `python3 src/main.py --help`, `python3 src/init.py --help`, `python3 src/schedule.py --help`, `PYTHONPATH=src python3 raspberry_pi/pi_schedule.py --help` | Show command-line options. |
| `PYTHONPATH=src python3 -m unittest discover -s tests -v` | Run the standard-library tests. Set `YEELIGHT_LIVE_IP` to include the opt-in read-only hardware check. |

## Hardware observations

- On firmware `2.0.8_0006`, `yeelink.light.monoa` answered authenticated miIO requests on its setup network. It joined the home Wi-Fi through `miIO.config_router`. The same token later timed out on the home network.
- After LAN Control was enabled in the vendor app, direct LAN brightness changes worked on the bulb, including after the app was removed from the phone. Some LAN commands took effect without a reply. See [the MikroTik firewall notes](docs/FIREWALL.md).
- The onboard flow's behaviour after Wi-Fi loss or power loss still needs hardware verification. The [Pi setup guide](docs/RASPBERRY_PI.md) covers host-based scheduling with real Off periods.

## References

- [Yeelight LAN API specification](https://www.yeelight.com/download/Yeelight_Inter-Operation_Spec.pdf)
- [Home Assistant Yeelight integration](https://www.home-assistant.io/integrations/yeelight/)
- [miIO protocol reference (community)](https://github.com/OpenMiHome/mihome-binary-protocol/blob/master/doc/PROTOCOL.md)
- [FCC hardware records](https://fccid.io/2ABEU-YLDP007)
