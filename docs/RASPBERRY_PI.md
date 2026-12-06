# Локальний розклад на Raspberry Pi 4B

Pi читає [розклад](SCHEDULE.md) і поточний час у зоні `Europe/Kyiv`. Таймер systemd запускає одноразову службу після старту Pi й далі щохвилини. Служба перевіряє стан лампи й застосовує потрібну фазу через Yeelight LAN на TCP `55443`. У фазах `Off` вона вимикає світло через `set_power`. Під час плавного переходу Pi рахує поточну яскравість і ціль на наступну хвилину, а лампа виконує лише цей короткий перехід.

## Підготувати Pi

З кореня репозиторію на своєму комп’ютері скопіюй файли планувальника на Pi через SSH. Заміни `pi@raspberrypi.local` на свого користувача й адресу, якщо вони відрізняються.

```sh
rsync -avR \
  ./raspberry_pi/pi_schedule.py \
  ./raspberry_pi/yeelight-schedule.service ./raspberry_pi/yeelight-schedule.timer \
  ./src/lamp_config.py ./src/lan_protocol.py ./src/schedule_plan.py ./src/yeelight.py \
  ./docs/SCHEDULE.md \
  pi@raspberrypi.local:~/yeelight-local/
```

`-R` зберігає відносні шляхи зі списку. Копія містить сам планувальник, його systemd-файли, чотири спільні Python-модулі й таблицю розкладу. Під’єднайся до Pi й перейди в каталог проєкту.

```sh
ssh pi@raspberrypi.local
cd ~/yeelight-local
```

Подальші команди виконуй на Pi в Raspberry Pi OS. Потрібні Python 3.10 або новіший, systemd, системні дані часових поясів і служба синхронізації часу. Додаткових Python-пакетів немає.

```sh
python3 --version
sudo timedatectl set-ntp true
timedatectl status
timedatectl show -p NTPSynchronized --value
```

Дочекайся `yes` від останньої команди. Планувальник використовує `Europe/Kyiv` незалежно від часового поясу системного журналу. Pi 4B після втрати живлення отримує точний час через NTP. Служба чекає синхронізації перед першою командою. Доступ до інтернету потрібен Pi, якщо його джерело часу зовнішнє. Лампі для цього достатньо локальної доступності з Pi. [Очікування синхронізації в systemd](https://www.freedesktop.org/software/systemd/man/latest/systemd-time-wait-sync.service.html)

Перед увімкненням таймера перевір LAN Control і адресу лампи. Заміни приклад `192.0.2.10` у всіх командах і конфігурації нижче на фактичну LAN-адресу лампи.

```sh
BULB_IP=192.0.2.10 PYTHONPATH=src python3 raspberry_pi/pi_schedule.py --status
PYTHONPATH=src python3 raspberry_pi/pi_schedule.py --preview
```

Перша команда читає поточний стан. Друга друкує те, що Pi застосував би за своїм поточним часом, без мережевого запиту.

Якщо на лампі ще працює попередній цикл `start_cf`, зупини його перед передачею керування Pi.

```sh
BULB_IP=192.0.2.10 PYTHONPATH=src python3 -B -c 'from lamp_config import bulb_address; from yeelight import call_lan; print(call_lan(bulb_address(), "stop_cf", ()))'
```

## Швидка перевірка на Pi

```sh
PYTHONPATH=src python3 raspberry_pi/pi_schedule.py --quick-cycle --preview
BULB_IP=192.0.2.10 PYTHONPATH=src python3 raspberry_pi/pi_schedule.py --quick-cycle
```

Pi виконує один прохід за 96 секунд і повторює його до `Ctrl+C`. Обидві фази `Off` вимикають світло. Після зупинки лампа залишиться в останньому стані. Запускай цей режим до увімкнення таймера або з призупиненим таймером, щоб два процеси не задавали різні рівні одночасно.

## Встановити службу й таймер

```sh
sudo install -d -m 0755 /opt/yeelight-local/raspberry_pi /opt/yeelight-local/src /opt/yeelight-local/docs
sudo install -m 0644 raspberry_pi/pi_schedule.py /opt/yeelight-local/raspberry_pi/
sudo install -m 0644 src/lamp_config.py src/lan_protocol.py src/schedule_plan.py src/yeelight.py /opt/yeelight-local/src/
sudo install -m 0644 docs/SCHEDULE.md /opt/yeelight-local/docs/SCHEDULE.md
sudo install -m 0644 raspberry_pi/yeelight-schedule.service raspberry_pi/yeelight-schedule.timer /etc/systemd/system/
sudoedit /etc/yeelight-schedule.env
```

У `/etc/yeelight-schedule.env` задай лише адресу лампи.

```dotenv
BULB_IP=192.0.2.10
```

Перезавантаж конфігурацію systemd і виконай один пробний запуск. Він може ввімкнути або вимкнути світло згідно з поточною фазою.

```sh
sudo systemctl daemon-reload
sudo systemctl start yeelight-schedule.service
sudo journalctl -u yeelight-schedule.service -n 20 --no-pager
```

Якщо вже встановлював попередню версію, спершу видали лише її завдання cron.

```sh
sudo rm -f /etc/cron.d/yeelight-schedule
```

Після перевірки увімкни таймер і звір час наступного запуску.

```sh
sudo systemctl enable --now yeelight-schedule.timer
systemctl list-timers yeelight-schedule.timer
```

Служба застосовує стан для поточного часу й завершується. Між запусками статус `inactive (dead)` для цієї служби нормальний. Переглядай журнал командою `sudo journalctl -u yeelight-schedule.service -f`.

## Змінити або призупинити розклад

Відредагуй `docs/SCHEDULE.md` у репозиторії та скопіюй його в `/opt/yeelight-local/docs/SCHEDULE.md`. Наступний запуск прочитає оновлену таблицю. Після перезавантаження Pi застосує фазу, яка відповідає поточному часу.

Якщо лампа не підтвердить надіслану команду, журнал покаже тайм-аут. На наступній хвилині Pi знову прочитає стан і розрахує актуальну ціль. При ввімкненні світла зміна живлення та яскравості йдуть окремими командами, тож попередня яскравість може коротко спалахнути.

Щоб призупинити керування й вимкнути автозапуск при перезавантаженні, виконай:

```sh
sudo systemctl disable --now yeelight-schedule.timer
sudo systemctl stop yeelight-schedule.service
```

Для відновлення виконай `sudo systemctl enable --now yeelight-schedule.timer`.
