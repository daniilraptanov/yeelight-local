# yeelight-local

Cloud-free Yeelight provisioning, control and scheduling.

## Target device

Yeelight W3 Dimmable (YLDP007): E27, 8 W, 900 lm, fixed warm white (2700 K), 2.4 GHz Wi-Fi.

## Goals

- Provision the bulb without Xiaomi accounts, mobile apps or cloud services.
- Enable the local API using our own minimal Python implementation.
- Investigate whether a daily brightness schedule can run without Wi-Fi or an external controller.
- Support Sleep Lab: gradual brightening from 08:00 and dimming after 20:00. Colour temperature is fixed.

## Approach

Investigate miIO provisioning (UDP 54321), then Yeelight LAN control (TCP 55443). Test onboard timers and repeating light flows. If autonomous scheduling is impossible, use a Raspberry Pi or local Home Assistant with a MikroTik Wi-Fi network and no internet access for the bulb.

## Status

Set `BULB_IP` in the environment or project `.env` before running `python3 src/main.py` or `python3 src/init.py`.

In a hardware test at `192.168.4.1`, the setup script received a miIO Hello reply from the bulb. The token from that reply worked for an encrypted `miIO.info` request. The bulb reported model `yeelink.light.monoa` and firmware `2.0.8_0006`.

Before Wi-Fi provisioning, `get_properties` using the Hello token returned power on and brightness 100%. The bulb acknowledged `miIO.config_router` and subsequently answered Hello with the same device ID on the home network at `192.168.88.248`. This confirms account-free Wi-Fi provisioning on the tested firmware.

On the home network, both `miIO.info` and `get_properties` timed out using `BULB_TOKEN` from the local `.env`. The cause is unknown. Yeelight LAN control and offline scheduling remain unverified.

## References

- [Yeelight LAN API specification](https://www.yeelight.com/download/Yeelight_Inter-Operation_Spec.pdf)
- [Home Assistant Yeelight integration](https://www.home-assistant.io/integrations/yeelight/)
- [miIO protocol reference (community)](https://github.com/OpenMiHome/mihome-binary-protocol/blob/master/doc/PROTOCOL.md)
- [FCC hardware records](https://fccid.io/2ABEU-YLDP007)
