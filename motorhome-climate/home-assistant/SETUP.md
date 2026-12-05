# Home control setup

## 1. Add each device to Home Assistant
| Device | How |
|---|---|
| Levoit humidifier | Settings > Devices & services > Add > **VeSync** (your VeSync login) |
| Pelonis 30" heater | **Tuya** integration (sign in with the Smart Life / Tuya app the heater uses) |
| Govee smart plugs | **govee2mqtt** add-on (needs a free Govee API key from the Govee Home app) |
| Hcalory diesel heater | **Hcalory BLE** (HACS) or the ESPHome BLE bridge; HA needs to be in Bluetooth range |

## 2. All On / All Off
Copy `home-assistant/packages/home_control.yaml` into `/config/packages/`, put your real entity IDs in it, restart HA.
This adds `script.all_on` and `script.all_off`.

## 3. The app
Copy `www/home.html` into `/config/www/`, then open `http://homeassistant.local:8123/local/home.html`
on your phone and "Add to Home Screen". Tap ⚙︎ once to paste your HA URL and a long-lived token
(stored only on that phone). Edit the `DEVICES` list at the bottom of the file if your entity IDs differ.

## 4. Voice (Alexa / Google)
Expose `script.all_on`, `script.all_off` and the devices via Home Assistant Cloud
(Settings > Voice assistants > Expose). Then say "Alexa, turn on All On".
