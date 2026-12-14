# Ember – Hcalory heater app

> **New here? Start with the [step-by-step setup guide](HOWTO.md)** · [⬇ Download the latest version](ember-heater-latest.zip?raw=true) · [Share it: Reddit post](REDDIT_POST.md)

A web app that controls Hcalory diesel heaters (built for the TB2S) over Bluetooth.
It has no app store listing and needs no developer account. Open the link in Chrome on Android.

**Features:** clean shutdown (10 min at full power, then off), one-dial thermostat with presets,
smooth heat, carbon health with a 15-min clean burn, fuel tracker, warm-by start,
battery guard, plain-English faults, a Govee thermometer as the room gauge and a demo heater.

## Put it online (free, about 2 minutes)
Web Bluetooth only works over https, so the folder has to be hosted:
1. Cloudflare dashboard → **Workers & Pages → Create → Pages → Upload assets**.
2. Name it `ember`, drag in this `heater` folder (or `ember-heater-vX.Y.zip`), then **Deploy**.
3. Open `https://ember-xxxx.pages.dev` in **Chrome on Android**. Tap ⋮ → **Add to Home screen**.

## First connect
- Turn the heater's power on. **Close the Hcalory app.** A heater takes one phone at a time.
- Tap **Connect heater** and pick the device (usually `HCALORY…` or `TY…`).
- If it isn't listed: Settings → **Show all Bluetooth devices**.
- If it connects but shows "No reply": Settings → **Copy log** and send it over.

## Govee thermometer as the room gauge
**On iPhone use Wi-Fi:** in the Govee Home app go to Profile → Settings → Apply for API Key. Then in Ember open Settings → Govee thermometer → Set up,
paste the key and tap Find. This needs `_worker.js` from the zip on your Cloudflare site. It relays two Govee calls and stores nothing.

Settings → **Room gauge → Govee thermometer** opens the picker. Choose your `GVH5…` / `Govee_H5…` device.
The app only listens to the thermometer's broadcasts, so the heater stays connected.
The dial then shows the Govee temperature and humidity, and the thermostat aims for that reading.
If the readings stop for 3 minutes, the app falls back to the heater's own sensor.
- Supported: H5072, H5074, H5075, H5100–H5110, H5174, H5177, H5179, H5051/52/71, H5178.
- If Chrome says it needs a setting: open `chrome://flags`, turn on **Experimental Web Platform features** and restart Chrome.

## Versions
The version shows next to the name in the app (and in the browser tab). To release: bump `VERSION` in `app.js`
and `CACHE` in `sw.js`, then run `./release.sh` to build `ember-heater-vX.Y.zip`.

| Version | Changes |
| --- | --- |
| v1.99 | Start-up stages: Glow plug → Igniting → Heating strip with a timer under the dial while the heater lights (main and remote apps). Fixes the remote start tracker that never showed. |
| v1.98 | Fuel gauge is yellow. Start heating button is muted with orange-red words (main and remote apps). |
| v1.97 | Remote no longer shows the heater's ignition level (e.g. 10) while igniting; it shows your chosen gear until the heater is heating. |
| v1.96 | Clock is smaller and only on the main app. |
| v1.95 | Large digital clock under the Ember name (main and remote apps). |
| v1.94 | Gear icon is now brushed grey metal (main and remote apps). |
| v1.93 | Thermostat: white temperature knob (now see-through) plus a red gear icon with the number on the ring at the running gear, a bit bigger than the knob so it shows under it. Gear Power: the gear icon is the knob. Blue room dot removed. Main and remote apps. |
| v1.92 | Thermostat: the gear badge is replaced by a red dot on the red mark at the running gear. Gear Power: the white knob is now a gear icon with the gear number (grey when off). Main and remote apps. |
| v1.91 | Removed the status rectangle on the main and remote apps: the dial already shows on/off, gear, fuel and hours. Run-for and Start-in countdowns still show as a slim pill when set; faults keep their own card. |
| v1.90 | New dial details: a small E–F fuel dial top-right with gallons and hours left (big, easy to read); white gear marks on the ring that turn red up to the running gear, with a small numbered gear badge (Thermostat and Gear Power); more space under the remote mode buttons. |
| v1.89 | Muted dial now works on iPhone and iPad (Safari ignored the colour filter used in v1.88; it now uses a plain muted colour). Files carry a version tag so phones always load the newest look. |
| v1.88 | When the heater is off, the dial goes quiet: the ring, knob and THERMOSTAT / GEAR POWER label turn a muted grey (main and remote apps), and come back to full colour when it heats. |
| v1.87 | Room and Outside are big, easy-to-read numbers side by side in the dial (Room in white, Outside in blue, small labels underneath), on the main and remote apps. |
| v1.86 | Gear 0 when off, on the remote dial too: it rests at 0 / 10, − goes down to 0, and a gear you pick while off shows for a moment then returns to 0. Fixed the remote dial getting stuck on 1. |
| v1.85 | Gear Power shows 0 when the heater is off. Tap −/+ while off to pick the starting gear; it shows for a moment, then goes back to 0 until you start. |
| v1.84 | Smoother on iPad and big screens: pinch-zoom is off (no more drifting off center), and the app scales up to fill the screen in portrait and landscape. Phones are unchanged. |
| v1.83 | Gear Power now holds: Ember keeps the heater at the gear on the dial (checks every 20 s, corrects it, logs it), so the dial and Heating level always match. |
| v1.82 | Away dial feels like the main dial: while your finger is on it, only the dial redraws (no full-screen redraw per degree, which made it jumpy on phones), and status updates wait until you let go. |
| v1.81 | Outside temperature fixed on the away screen: the weather lookup also goes through your site (/weather) when an in-app browser blocks it, and the phone fetches it for the heater location as a backup. Away screen now also has the status line and explanation under the presets, today’s fuel use and the hours-left-at-each-level bars, matching the main app. |
| v1.80 | Run for / Start in labels back on the same line as their buttons; removed the 20m and 1½h options (Custom still covers them); the time picker Set button is orange. |
| v1.79 | Start at a clock time: At… in the Start in row opens a time picker (today, or tomorrow if the time has passed). Once set, the row shows "Starts 6:30 AM" (as does the status card). Also from away. Row labels now sit above their buttons so everything fits. |
| v1.78 | Start in X: a Start in 30m / 1h / 1½h / Custom row under Run for turns the heater on after that time; countdown with cancel in the status card. Also from away, by voice (start_later) and /api/delay. |
| v1.77 | Run for X: Run for 20m / 30m / 1h / 2h / Custom under Start heating, burn-off included (20m with a 10-min burn-off = 10 min heating + 10 min burn-off, off at 20). Turn off in… while heating; countdown with cancel in the status card. Also from away, by voice (set_timer, run_minutes) and the web API (/api/timer). |
| v1.76 | Away screen now matches the main app section for section: dial, status card below it, Start / Turn off (Turn off opens the burn-off choices), fan, presets, Carbon health, Fuel, Plug, Schedule and the Battery / Heater / Total hours tiles. Only the connection status at the top differs. |
| v1.75 | Dial about 20% bigger (with the heater picture); − and + moved to the bottom corners beside the mode switch. Same on the away screen. |
| v1.74 | Fixes "Heating, level 10" showing right after Start: the TB2S reports steps 0, 1 and 3 while igniting (only step 5 means burning), so those now show as Igniting with no level, and the thermostat waits until it is really burning. Matches what the heater reports, at home and away. |
| v1.73 | Away screen uses the same integrated dial as the main app (Thermostat ring / Gear Power segments, switch inside the dial, animated heater on the dark disc, Room and Outside). Only the connection strip and status bar at the top differ. Changes from away are sent once you stop adjusting. |
| v1.72 | New integrated dial: one control with a Thermostat / Gear Power switch inside it. Thermostat = smooth amber ring (drag to set the temperature); Gear Power = 10 red-orange segments (tap or drag a gear). − / + follow the mode. The animated heater sits on a dark disc in the center with Room and Outside stacked below it. The status card moved below the dial; the old top bar and mode tabs are gone. |
| v1.71 | Dial: set temperature about half the size, with the animated heater below it (Room and Outside underneath). |
| v1.70 | The animated heater now sits inside the thermostat dial, above the set temperature; the dial, knob and − / + still work everywhere (the picture lets touches through). In Power level mode it shows in the status card instead. |
| v1.69 | Realistic heater pictures (off and glowing, by the project owner) ship with the app: the status animation fades between them with the heater state and adds flame flicker, outlet glow, the spinning fan and moving air. Included in the GitHub download and offline cache. |
| v1.67 | Animation is driven frame by frame (not CSS), so it moves in Bluefy, Low Power Mode and with Reduce Motion; about 40% smaller. |
| v1.68 | The status animation uses a realistic heater picture (stored privately on your own site, not in this code) with animated chamber glow, spinning intake fan and airflow; greyscale when off. Smaller (about 60% width) and driven frame by frame, so it moves in every browser. Falls back to a drawing if no picture is set up. |
| v1.66 | New realistic animated heater: a dark 3/4 cutaway with the intake fan spinning, motor, glowing combustion chamber with flickering flame, heat-exchanger fins glowing, fuel pulsing, air drawn in and hot air blowing out of the outlet, exhaust puffs. Off is dark and still. |
| v1.64 | High altitude mode: Settings → High altitude mode (off by default). Reads the heater's setting and changes it step by step with confirmation. Also from away and by voice ("turn on high altitude mode"). |
| v1.65 | Animated heater in the status card (home and away): grey and still when off; glow plug and slow fan while igniting; flame, fan, fuel, hot air and exhaust while heating, faster at higher levels; cool air when cooling or fan-only; red pulse on a fault. |
| v1.63 | After Ember turns the heater off, it never sends level/full-power/mode commands until it starts it again (a mode command can restart a Hcalory heater). Ember now flags and logs when the heater starts by itself (its own timer, remote or panel) and sends a log; the log survives reloads and records every on/off change. |
| v1.62 | Away screen: Refresh button (↻) for an instant update, and a start tracker after Start heating: Sent → Home app → Igniting → Heating, with a timer and clear messages if something stalls or faults. |
| v1.61 | Away screen connects in seconds: live messages move to Cloudflare D1 (instant, much higher free limits) so the home device reports more often; the phone shows the last status instantly while it reconnects. KV still works as a fallback. |
| v1.60 | Away screen: see and change the schedule (On & off / Turn on / Turn off, times, preset) with a Save per slot; changes reach the home device in seconds. Claude can set full schedules by voice ("turn it off at 10pm every evening"). |
| v1.59 | Folded Schedule card shows a minimal row: each slot with its time if on (e.g. "Morning 4a–7a", "Evening off at 10p") or a greyed "—". Tap to open. |
| v1.58 | Folded Schedule card shows an On/Off badge (and how many slots are on) plus the next event. |
| v1.57 | Schedule: turn-off times now show the burn-off clearly, e.g. "At 10:00 PM: 10-min burn-off at full power, then off ≈ 10:10 PM". |
| v1.56 | Schedule: each slot can be On & off, Turn on only, or Turn off only (with your burn-off, whoever started the heater). Simpler two-column layout. |
| v1.55 | Away screen shows the fuel gauge (gallons left, % of tank, hours left at the current level) with Set fuel and Filled up buttons. |
| v1.54 | Siri, ChatGPT and other assistants get everything Claude has: full status, a short spoken summary ("Hey Siri, heater status"), and every command (clean burn, presets, fan speed, plug, faults, fuel, schedule) through the web API. |
| v1.53 | Assistants can now see everything (body temp, voltage, humidity, fuel burn rate and hours left, run hours today/7 days/total, hours since clean burn, schedule, plug, faults with fixes) and control more: start/stop a clean burn, fan speed, presets, smart plug, clear faults, log a fill-up, schedule on/off. |
| v1.52 | Settings → Voice & AI assistants: pick Claude, ChatGPT, Siri, Home Assistant or Other and get step-by-step setup with the link and key ready to copy. Disconnect any time. |
| v1.51 | Assistants & services: connect Claude (custom connector), Siri Shortcuts, Home Assistant or scripts to the home gateway with revocable access keys. Say "turn on my heater to Comfort" to Claude. |
| v1.50 | When the Govee is the room gauge, the thermostat waits for its first reading after opening instead of briefly acting on the heater's own (cold intake) sensor. |
| v1.49 | Fixes Ember silently freezing: a Bluetooth message that never gets an answer now times out after 3 s, and if the heater stops replying for 20 s Ember resets and reconnects on its own (this could leave the power stuck while the screen looked fine). |
| v1.48 | Send log: Settings → Send log uploads a troubleshooting snapshot to your own Cloudflare storage (no keys or PINs). Also sent automatically on a fault and every 15 minutes when something new happened. The thermostat logs why it is waiting. |
| v1.47 | Thermostat: when the room shows the target temperature it always eases to the hold level (on-screen text and power now agree), retries after 10 s if the heater ignores a change, logs every power decision, and reacts right away to a new Govee reading. |
| v1.46 | Changing the temperature no longer changes the power right away: the dial shows "SETTING…" and waits 2.5 seconds after your last change, then adjusts the power if needed. |
| v1.45 | Thermostat dial is less sensitive: it turns at half speed from where you start, a tap no longer jumps the temperature, and tiny touches are ignored. The − and + buttons still step 1°. |
| v1.44 | Outside temperature is fully automatic: no setup. Uses location if allowed, otherwise your area from the internet connection, and shows the town. |
| v1.43 | Shows the town next to the outside temperature (e.g. "Outside 26° · Minneapolis"). |
| v1.42 | Outside temperature under the room temperature (dial and away screen), from your location or a city/ZIP. Free Open-Meteo weather, updates every 15 minutes. |
| v1.41 | Fan only is always available: during a fault it clears the fault and runs the fan; while heating it cools down, then switches to fan only. Home and away. |
| v1.40 | Fault codes now match the heater (TB2S sends the code in byte 21; e.g. E-11). Every fault shows what it means and step-by-step fixes, at home and away. |
| v1.39 | Fault codes: reads the code from every byte the TB2S may use, shows E-? (never E-00) when none is sent, and logs the raw fault frame. |
| v1.38 | Higher-contrast text and outlines everywhere; light and dark themes (Settings → Appearance: Auto, Light, Dark). |
| v1.37 | Connecting: retries the Bluetooth device list in simpler forms when the browser rejects it, explains bare Bluefy errors, and ignores repeated taps. |
| v1.36 | Settings, Manual tune, How it heats and the Govee screens open as normal pages, so scrolling never gets stuck on iPad/iPhone. |
| v1.35 | Tank size box on the Fuel card; Settings and other sheets fit the screen on iPad. |
| v1.34 | Set any tank size (e.g. 10 or 7.5 gal) from the fuel gauge or Settings; your current fuel is kept. |
| v1.33 | Away screen: connection strip, status bar and badge always agree ("Last known: …" when the home app is offline); fewer false "not connected" alarms. |
| v1.32 | Away connection indicator; classic fuel gauge with custom amount; schedule folds away; Start under the dial; 20-min burn-off; shutdown shows status and level; smoother Settings scrolling. |
| v1.31 | Start from away is one tap (with Undo), and starting waits longer for the heater to confirm instead of sending Off then On. |
| v1.30 | Govee smart plug: turn the heater's power on, off (safely, after cool-down) or power-cycle it, at home and from away. |
| v1.29 | Status bar scrolls with the page instead of sticking over content; it shows the level the heater actually reports. |
| v1.28 | Schedule: Morning, Midday and Evening windows, each with start and stop times and a setting. Replaces Warm by. |
| v1.27 | Fan speed 1–10 while in fan-only mode, at home and from away. |
| v1.26 | Start heating works during cool-down (like the remote) and is checked: if the heater doesn't start, it sends Off then On once more. |
| v1.25 | Fault recovery: Try again and Reset when the heater shows a fault, at home and from away. 3-try safety limit; never restarts after a carbon monoxide fault. |
| v1.24 | Fan only (no heat): run the blower without burning fuel, at home and from away. |
| v1.23 | Choose a 1, 5 or 10 min burn-off (or off now) every time you turn off, at home and from away. |
| v1.22 | Away control adds power levels (1–10), Clean shutdown or Off now, and refreshes every few seconds while you watch. |
| v1.21 | Away control uses a simple PIN you choose (4–8 digits). 10 wrong tries lock it for 24 hours. |
| v1.20 | Control from away: an old phone or iPad at home acts as the gateway; your phone sends start/stop, presets and temperature through your Cloudflare site. |
| v1.19 | Fuel is five tappable bars, one per gallon: tap a bar to set the tank (last bar = full). |
| v1.18 | Set the fuel in the tank by hand (slider, ¼ ½ ¾ Full). Just three temperature buttons (Sleep, Comfort, Boost) plus one Custom. |
| v1.17 | Status bar at the top (on/off, level, setting, fuel left at that level) that stays visible while scrolling. Fixes sideways overflow on iPhone. |
| v1.16 | Govee setup screen: connect over Wi-Fi with a Govee API key (works on iPhone, via the included _worker.js relay) or Bluetooth (Android Chrome). Fixes the "Re-pair" label. |
| v1.15 | Every preset button (Frost, Sleep, Comfort, Boost and your own) can be edited: temperature, name, levels, clean burn. Reset in Settings. |
| v1.14 | Custom tunes include their own temperature and appear as one-tap buttons next to the presets. |
| v1.13 | Turning off is confirmed and retried (re-sends the PIN if needed); re-unlocks after a Bluetooth reconnect; warns to keep the screen unlocked during clean shutdown. |
| v1.12 | Manual tune: save your own heating styles (heat-up level, ease-down point, hold level, clean-burn length) and switch with one tap. |
| v1.11 | Teaches how it heats: a live explanation under the status, a "How it heats" guide and help text in Settings. |
| v1.10 | Thermostat never goes below level 2 (adjustable in Settings). |
| v1.9 | Fuel card shows hours left at every power level, with the current level highlighted. |
| v1.8 | Fuel shown in gallons; tank size in gallons (default 5 gal). |
| v1.7 | Clean shutdown checks the heater really reaches full power (switches to level mode, confirms, retries, re-sends PIN). Acknowledged Bluetooth writes. |
| v1.6 | Supports the TB2S (newer Hcalory BD39 controllers): PIN unlock, power levels 1–10, direct temperature. Version shown in the app. |
| v1.5 | Finds heaters named "hcalory…" |
| v1.4 | "Show all devices" on the first screen |
| v1.3 | Clear error messages, Bluefy fixes |
| v1.2 | Govee thermometer as the room gauge |
| v1.1 | Clean shutdown, thermostat, carbon health, fuel, warm-by, battery guard |

## Notes
- Keep the screen open during a clean shutdown or warm-by start. The app keeps the screen awake.
- iPhone/iPad: Safari has no Bluetooth for web pages. Use the free **Bluefy** browser.
- Testing: add `?demo` to the URL to start the demo heater, or `?demo&fast` to run time 30× faster.
- Protocol tests: `node --test protocol.test.mjs`
- Heater formats: **H** = newer Hcalory controllers such as the TB2S (service BD39, unlocked with PIN 0000; change it in Settings).
  **B** and **A** = older FFF0 controllers. The app picks the right one automatically.
- Protocol credits: Spettacolo83/homeassistant-diesel-heater (diesel-heater-ble), mSoftMS/AirHeater-BLE, evanfoster/hcalory-control and govee-ble. Unofficial. Not affiliated with Hcalory.
