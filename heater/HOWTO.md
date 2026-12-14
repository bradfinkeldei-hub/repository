# Ember: a free, smarter app for Hcalory diesel heaters

Ember is an unofficial web app that controls Hcalory Bluetooth diesel heaters from your phone. It was built for and tested on a **Hcalory TB2S**, and should work with other Hcalory Bluetooth heaters.
It isn't made by or affiliated with Hcalory.

**Free · no app store · no developer account · works on Android and iPhone/iPad**

<p>
<img src="docs/02-heating.png" width="240" alt="Heating toward 70 degrees">
<img src="docs/03-turn-off.png" width="240" alt="Turn off: choose a 1, 5, 10 or 20 minute burn-off, or off now">
<img src="docs/06-away.png" width="240" alt="Controlling the heater from away">
</p>

**[⬇ Download the latest version](ember-heater-latest.zip?raw=true)** · [What's new](README.md#versions)

## What it adds

- **Clean shutdown.** When you tap Turn off, you pick a **1, 5, 10 or 20 minute** burn-off at full power (or Off now). It then shuts down, and the heater still does its own safe cool-down.
- **One-dial thermostat.** It runs at full power while the room is cold, eases down as it gets close, then holds at a low level (2 by default) instead of cycling on and off.
- **Three temperature buttons plus one Custom** (Sleep, Comfort, Boost). Tap to use, tap again to change. Each button can have its own gears and clean-burn length.
- **Dial at a glance:** a clock under the Ember name, room and outside temperatures inside the dial, a gear icon at the running gear (red marks up to it), a small yellow E–F fuel gauge with hours left, and a dimmed dial when off.
- **Fuel gauge.** A classic E–F gauge. Tap it to enter exactly how much fuel is in the tank, and the hours left at every power level update to match.
- **Govee thermometer as the room gauge** (optional), so it heats to the temperature where you sit.
- **Schedule:** Morning, Midday and Evening windows, each with a start and stop time and which button to use.
- **Extras:** a carbon-health reminder, battery guard and plain-English fault codes.

## What you need

- **A Hcalory heater with Bluetooth app control.** Tested on a TB2S.
- **A phone:**
  - **Android:** use **Chrome**.
  - **iPhone or iPad:** use the free **Bluefy** browser from the App Store. Safari can't do Bluetooth.
- **A free Cloudflare account** to host the app. It takes about 2 minutes, and you don't need a developer account.
- **Optional:** a Govee Wi-Fi thermometer, such as the H5051 or H5179.

## Setup

### 1. Download

Download **[ember-heater-latest.zip](ember-heater-latest.zip?raw=true)**. Don't unzip it.
The version number shows next to the name in the app (e.g. **EMBER v1.23**).

### 2. Put it online (Cloudflare, free)

1. Log in at **dash.cloudflare.com** and go to **Workers & Pages → Create application**.
2. Scroll to the bottom and choose **"Looking to deploy Pages? Get started"**, then **Upload assets**.
3. Name the project (e.g. `ember`) and click **Create project**.
4. Drop in the zip and click **Deploy**.
5. Copy your link, which looks like `https://ember-xxxx.pages.dev`.

**To update later:** open your project, choose **Create deployment**, and drop in the new zip.

**Optional: automatic deploys from GitHub.** If you fork this repo, add a repository secret `CLOUDFLARE_API_TOKEN` (Cloudflare token with Account → Cloudflare Pages → Edit), then set your project name and account ID in `.github/workflows/deploy-ember.yml`. Every change to `heater/` then deploys by itself.

### 3. Connect the heater

1. Turn the heater's power on.
2. **Fully close the Hcalory app.** A heater only talks to one app at a time.
3. Open your link in **Chrome** (Android) or **Bluefy** (iPhone).
4. Tap **Connect heater** and pick your heater. Mine shows up as `Heater5082`.
   - If it isn't listed, tap **Show all devices**.
5. Ember unlocks the heater with the factory PIN **0000**. If you changed yours, set it in Settings → Heater PIN.

**Tip:** tap **Try the demo** first to explore the app without a heater.

<img src="docs/01-connect.png" width="240" alt="Connect screen">

### 4. Optional: Govee thermometer as the room gauge

**iPhone (Wi-Fi):**
1. In the **Govee Home** app, go to **Profile → ⚙️ Settings → Apply for API Key**. Govee emails you a key.
2. In Ember, go to **Settings → Govee thermometer → Set up**.
3. Paste the key, tap **Find**, then tap your thermometer.

**Android (Bluetooth):** in the same setup screen, choose **Pair over Bluetooth**.

The Wi-Fi option works through the small `_worker.js` file included in the zip. It relays only Govee's two reading requests and stores nothing; your key stays on your phone.

### 5. Optional: control it when you're away

Leave an old phone or iPad next to the heater as the **home gateway**. You can then start it, turn it off, pick a preset or change the temperature from your own phone, anywhere.

**One-time Cloudflare setup (free storage):**
1. In Cloudflare, go to **Storage & Databases → KV → Create**. Name it `ember`.
2. Go to **Workers & Pages → your Ember project → Settings → Bindings → Add → KV namespace**.
3. Set **Variable name** to `EMBER` (all caps) and choose the `ember` namespace. Save it for **Production**.
4. **Recommended, for instant updates:** go to **Storage & Databases → D1 → Create**, name it `ember`, then in your project's **Settings → Bindings → Add → D1 database** set **Variable name** to `DB` and pick `ember`. With D1 the away screen connects in seconds instead of up to a couple of minutes (KV can take about a minute to show changes). Your PIN and keys carry over automatically.
5. Upload the zip again (**Create deployment**) so the settings take effect.

<img src="docs/07-gateway.png" width="380" alt="Home gateway settings with a PIN">

**At home (old phone or iPad):**
1. Open Ember and connect the heater.
2. Go to **Settings → Home gateway**, turn it on and **choose a PIN** (4–8 digits).
3. Leave it plugged in, with Ember open, the screen on and Auto-Lock set to Never.

**On your phone:** open Ember → **🏠 Control from away** → enter your PIN.
A connection strip at the top shows **Internet → Home app → Heater**: green means connected, amber means connecting, red means not connected, with a line saying what to check.
- **Start:** one tap. An **Undo** button shows for 15 seconds in case you tapped it by mistake.
- **Thermostat:** pick a temperature or a preset button.
- **Gear Power:** switch the dial to Gear Power and pick a gear 1–10 directly. It shows 0 while the heater is off. The remote screen matches the main app.
- **Shut down:** pick a **1, 5, 10 or 20 min** burn-off at full power, and then it turns off.
- **Off now:** turns off right away. It also works during a clean shutdown.
- **Fan only:** runs the blower with no heat and no fuel. Tap the bars to set the fan speed (1–10). Tap the button again to stop it.
- **Updates:** while the away screen is open, the status updates every few seconds and the "Updated … ago" line shows how fresh it is. Commands usually arrive within seconds, and can take up to about a minute.

**Security:**
- **A PIN you choose protects away control.** Only a salted, scrambled (hashed) version of it is stored.
- **10 wrong PINs lock away control for 24 hours**, which makes guessing impractical.
- **Settings → Change PIN** cuts off any phone using the old PIN.
- **Only a short list of commands with sensible values is accepted.** The home device ignores commands older than 15 minutes.

### 6. Optional: Govee smart plug (full power off)

Plug the heater into a **Govee Wi-Fi smart plug** to cut its power completely, or power-cycle it, from the app or from away.

1. Set the plug up in the **Govee Home** app first.
2. In Ember, go to **Settings → Govee smart plug → Set up**. Paste your Govee API key (the same one as the thermometer), tap **Find** and pick the plug.
3. A **Power plug** card appears with **Turn on**, **Turn off safely** and **Power-cycle** (off for 30 seconds, then on).

**Safety:** Ember never cuts power while the heater is burning or cooling down. If it's on, Ember turns it off first, waits for the cool-down to finish, then switches the plug off. The relay on your Cloudflare site only allows switching a plug on or off.

## Talk to it: Claude, ChatGPT, Siri, Home Assistant

Needs the home gateway (above). In Ember, open **Settings → Voice & AI assistants → Connect** and pick **Claude, ChatGPT, Siri, Home Assistant or Other**. Ember shows the steps for that service, with the link and key ready to copy (the key is shown **once**). Tap **Disconnect** next to a connection any time and it stops working immediately. Works from the home device or from a phone set up for Control from away.

**What you can say:** "what's the heater doing?", "how many hours has it run today?", "how much fuel is left?", "turn it on to Comfort", "set it to 72", "level 4", "start a clean burn", "fan only at speed 6", "turn it off without the burn-off", "I filled the tank", "turn on the evening schedule", "power-cycle the plug", "clear the fault".

**ChatGPT:** paid plans, with Developer mode turned on (Settings → Apps & Connectors → Advanced). Create a connector with the MCP URL and "No authentication".

**Claude:** in Claude, go to **Settings → Connectors → Add custom connector** and paste the connector URL. Then just ask: "turn on my heater to Comfort", "set it to 72", "what's the heater doing?", "turn it off without the burn-off".

**Siri (Shortcuts app):** pick Siri in the list and Ember gives you three links: **Heater status**, **Heater on** and **Heater off**. Each one becomes a shortcut ("Get Contents of URL", plus "Speak Text" for status), so you can say "Hey Siri, heater status" and hear: *"The heater is heating at level 3. Room 71, set to 72, outside 28 degrees. About 3.7 gallons left, roughly 52 hours at this level."* Every other command works the same way (clean, preset, fanspeed, fuel…).

**ChatGPT** gets the same commands and full status as Claude (it connects the same way).

**Anything else** (Home Assistant `rest_command`, scripts): send `Authorization: Bearer YOUR-KEY` to:

| Request | Does |
|---|---|
| `GET /api/status` | Full report (everything the app knows) |
| `GET /api/summary` | Short, speakable summary |
| `POST /api/on` `{"preset"}` or `{"temperature","unit"}` | Turn on (optionally with a preset or temperature) |
| `POST /api/off` `{"burn_off_minutes": 0, 1, 5, 10 or 20}` | Turn off (default: your burn-off, 0 = now) |
| `POST /api/temperature` `{"temperature","unit"}` | Set the thermostat |
| `POST /api/level` `{"level": 1-10}` | Fixed power level |
| `POST /api/fan` `{"speed": 1-10}` | Fan only |
| `POST /api/fanspeed` `{"speed"}` · `/api/preset` `{"preset"}` | Fan speed · switch preset |
| `POST /api/clean` · `/api/cleanstop` | Start / stop a 15-min clean burn |
| `POST /api/plug` `{"action": "on", "off" or "power_cycle"}` | Smart plug |
| `POST /api/fault` `{"restart": true/false}` | Clear a fault |
| `POST /api/fuel` `{"full": true}` or `{"gallons"}` | Log a fill-up |
| `POST /api/schedule` `{"slot": "Evening", "enabled": true}` | Schedule on/off |

Add `?text=1` for a plain-text reply (Siri can speak it). Values can also go in the URL (`/api/level?level=4`), and the key can go in the URL as `key=` instead of the header.

Commands go through the same path as away control, so the home device carries them out in about 5–10 seconds, with the same safety rules (for example, it never restarts after a carbon monoxide fault). Temperatures default to °F.

## Quick tour

| | |
| --- | --- |
| **Dial** | Room and outside temperatures in the middle, a metal gear icon showing the running gear 1–10, a small E–F fuel gauge (top right) with hours left at that gear, and a clock under the name. The dial dims when the heater is off. |
| **Thermostat** | Drag the dial or use −/+. It runs at full power until it's close, eases down, then holds at a low level. Tap **How it heats** for the details. |
| **Buttons** | Sleep, Comfort, Boost and one Custom. Tap to use; tap again to change its temperature, levels and burn-off. |
| **Gear Power** | Pick a fixed gear 1–10 instead of the thermostat. Shows 0 when the heater is off. |
| **Start-up stages** | Right after you start it, a strip under the dial shows **Glow plug → Igniting → Heating** with a timer, on the main and remote apps. Lighting usually takes 1–3 minutes. |
| **Turn off** | Choose a 1, 5, 10 or 20 min burn-off at full power, or Off now. |
| **Fan only** | When the heater is off, run just the blower (no heat, no fuel). New in v1.24: if it doesn't work on your heater, send the log. |
| **Fuel** | A classic E–F gauge. Tap it to enter a custom amount and your **tank size** (any size, e.g. 10 gal), or tap **Filled up**. Shows hours left at every level, worked out from the amount you set. |
| **Schedule** | Folded away until you tap it. Turn on Morning, Midday or Evening and set start, stop and which button to use. It turns on at the start time and off (with your burn-off) at the stop time. Overnight windows work too. Keep Ember open on the device by the heater. |
| **Carbon health** | Counts hours on low and suggests a 15-min clean burn when it's due. |
| **Settings** | Room gauge (heater or Govee), units, tank size, battery guard, home gateway, heater PIN, and **Copy log** for help. |

<p>
<img src="docs/04-tuner.png" width="240" alt="Manual tune: temperature, heat-up level, ease-down point, hold level and burn-off">
<img src="docs/05-fuel.png" width="300" alt="Fuel gauge, tank size and hours left at each level">
<img src="docs/08-schedule.png" width="260" alt="Schedule with Morning, Midday and Evening windows">
</p>


**Outside temperature:** shown automatically under the room temperature, with the town it came from. Allow location for the most accurate reading; otherwise Ember estimates your area from your internet connection. Updates every 15 minutes.


**Schedule:** three daily slots (Morning, Midday, Evening). For each, pick **On & off** (on at one time, off at another), **Turn on** (only turns on, with the preset you pick), or **Turn off** (only turns off, with your burn-off, even if you started the heater yourself). Example: Morning *On & off* 4:00 → 7:00, Evening *Turn off* at 10:00 PM. You can also see and change the schedule from **Control from away** on your phone (tap Schedule, edit a slot, tap Save), or ask Claude: "turn the heater off at 10 PM every evening".

**Run for a set time:** under Start heating, tap **Run for 30m / 1h / 2h / Custom**. The time includes the burn-off: "30m" with a 10-minute burn-off heats for 20 minutes, burns off for 10, and is off at exactly 30 minutes. While heating, the same row reads **Turn off in**. A pill under the buttons shows when it will be off; tap ✕ to cancel. Also from away and by voice ("run the heater for 45 minutes").

**Start later:** the **Start in 30m / 1h / Custom / At…** row turns the heater on after that long (for example in an hour and a half), or at a clock time with **At…** (today, or tomorrow if that time has passed). The row then shows "Starts 6:30 AM". A pill under the buttons shows when it will start; ✕ cancels. Also from away and by voice ("turn the heater on in 90 minutes").

## Good to know

- **Keep the app open and your screen unlocked** during a clean shutdown or a scheduled start. On iPhone, set **Settings → Display & Brightness → Auto-Lock → Never** while you're using the heater.
- **Changing the level on the heater or remote:** Ember sees the change within about 3 seconds. In **Thermostat** mode Ember takes back control within about 45 seconds, so switch the dial to **Gear Power** if you want to adjust by hand.
- **Govee over Wi-Fi updates every few minutes**, because the thermometer only reports to Govee every few minutes. Bluetooth updates every few seconds.
- **Fuel is an estimate.** The heater doesn't report fuel, so Ember calculates it from the power level. Tap the gauge (or Filled up) when you refill.

## Troubleshooting

| Problem | Fix |
| --- | --- |
| Heater not in the list | Force-close the Hcalory app, toggle Bluetooth off and on, and try **Show all devices**. In iPhone Settings → Bluefy, make sure **Bluetooth** is on. |
| Heater shows a fault (E-xx) | Tap **Try again** (it clears the fault, then restarts) or **Reset** (clears it and stays off). Both work from away too. After 3 failed tries, check fuel, the fuel line and the exhaust before trying again. For a carbon monoxide fault (E-10/E-11), Ember won't restart the heater. Ventilate and check the exhaust first. If the fault won't clear, switch the heater's main power off for 30 seconds. |
| Connected, but no reply | Settings → **Copy log**, and include it when you ask for help. |
| Didn't reach full power or didn't turn off | Make sure the screen stayed on. Then Settings → **Copy log**. |
| "Missing the Govee relay" | Re-upload the full zip (it includes `_worker.js`). |
| "Cloudflare storage isn't switched on yet" | Do the one-time KV setup in step 5, then upload the zip again. |
| "Too many wrong PINs" | Wait up to 24 hours. The lock clears by itself. |
| Away screen says "Home offline?" | The home device is asleep, closed or out of Wi-Fi. Wake it up and keep Ember open. |
| Govee temperature looks wrong | Settings → **Govee reports in** → switch between °F and °C. |

## Questions

**Will it work with my heater?**
It's built for Hcalory heaters controlled by the Hcalory Bluetooth app. It's tested on a TB2S. It also includes the protocols for older Hcalory and AirHeater-type controllers, but those haven't been tested on a real heater yet. Try the demo, then Connect. If it connects but doesn't respond, send the log from Settings → Copy log.

**Does it change the heater?**
No. It only sends the same kinds of commands the official app sends. The heater's own safety and cool-down still run.

**Does it cost anything?**
No. Cloudflare's free plan covers hosting, the Govee relay and away control for one home.

**Can I still use the remote or the Hcalory app?**
Yes, the remote works alongside Ember. The Hcalory app can't connect while Ember is connected, because the heater talks to one app at a time.

**Is my data private?**
The app runs on your phone and talks to the heater directly over Bluetooth. Your Cloudflare site only relays Govee readings (if you use them) and, for away control, the heater's status and your commands, protected by your PIN.

## Credits

The Bluetooth protocol comes from the community's reverse-engineering work: [homeassistant-diesel-heater](https://github.com/Spettacolo83/homeassistant-diesel-heater), [AirHeater-BLE](https://github.com/mSoftMS/AirHeater-BLE), [hcalory-control](https://github.com/evanfoster/hcalory-control) and [govee-ble](https://pypi.org/project/govee-ble/).

**Use at your own risk.** Diesel heaters burn fuel. Keep a carbon monoxide alarm nearby and follow your heater's manual.
