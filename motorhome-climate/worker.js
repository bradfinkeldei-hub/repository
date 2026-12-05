// Motorhome Climate — one Cloudflare Worker: serves the iPad app and talks to each device's cloud.
//
// Secrets (Worker > Settings > Variables and Secrets). Any device without its secrets shows "Not set up".
//   APP_PIN            PIN the app asks for once per device
//   VESYNC_EMAIL       Levoit humidifier (VeSync app login)
//   VESYNC_PASSWORD
//   GOVEE_API_KEY      Govee plugs (Govee Home app > Profile > Settings > Apply for API Key)
//   TUYA_CLIENT_ID     Pelonis heater (Tuya developer project: Access ID)
//   TUYA_SECRET        (Access Secret)
//   TUYA_DEVICE_ID     (the heater's Device ID in that project)
//   TUYA_HOST          optional, default openapi.tuyaus.com
//   EMBER_URL          diesel heater gateway address
//   EMBER_KEY          diesel heater access key

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (!url.pathname.startsWith("/api/")) return new Response(APP_HTML, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
    if (!env.APP_PIN || req.headers.get("x-pin") !== env.APP_PIN) return json({ error: "locked" }, 401);
    try {
      if (url.pathname === "/api/status" && req.method === "GET") return json({ devices: await allStatus(env), at: new Date().toISOString() });
      if (url.pathname === "/api/command" && req.method === "POST") {
        const { device, action, value } = await req.json();
        if (device === "all") {
          const list = await allStatus(env);
          await Promise.all(list.filter(d => d.connected).map(d => command(env, d.id, "power", !!value).catch(() => null)));
          return json({ ok: true });
        }
        return json(await command(env, device, action, value) || { ok: true });
      }
      return json({ error: "Not found" }, 404);
    } catch (e) {
      return json({ error: String(e.message || e) }, 502);
    }
  },
};

const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "content-type": "application/json" } });
const enc = s => new TextEncoder().encode(s);
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join("");
const errMsg = e => String((e && e.message) || e);
const card = (base, fn) => fn().then(r => ({ ...base, connected: true, ...r }), e => { console.error(`[${base.id}] ${errMsg(e)}`); return { ...base, connected: false, error: errMsg(e) }; });

async function allStatus(env) {
  const [diesel, pelonis, levoit, plugs] = await Promise.all([
    card({ id: "diesel", name: "Diesel Heater", brand: "Ember", tone: "warm", icon: "flame" }, () => emberStatus(env)),
    card({ id: "pelonis", name: "Tower Heater", brand: "Pelonis", tone: "warm", icon: "heat" }, () => pelonisStatus(env)),
    card({ id: "levoit", name: "Humidifier", brand: "Levoit", tone: "cool", icon: "drop" }, () => levoitStatus(env)),
    goveeStatus(env).catch(e => [{ id: "govee", name: "Smart Plugs", brand: "Govee", tone: "warm", icon: "plug", connected: false, error: errMsg(e) }]),
  ]);
  return [diesel, pelonis, levoit, ...plugs];
}

async function command(env, id, action, value) {
  if (id === "diesel") return emberCommand(env, action, value);
  if (id === "pelonis") return pelonisCommand(env, action, value);
  if (id === "levoit") return levoitCommand(env, action, value);
  if (id.startsWith("govee:")) return goveeCommand(env, id.slice(6), action, value);
  throw new Error("Unknown device");
}

// ---------- Ember (diesel heater) ----------
// PLACEHOLDER paths: swap for the real ones from your Ember gateway.
async function emberStatus(env) {
  if (!env.EMBER_URL) throw new Error("Not set up yet");
  const r = await fetch(`${env.EMBER_URL}/status`, { headers: { authorization: `Bearer ${env.EMBER_KEY}` } });
  if (!r.ok) throw new Error(`Ember ${r.status}`);
  const d = await r.json(); // expected: { on, roomTemp, setTemp, preset, level, fuelGal, hoursLeft }
  return {
    on: !!d.on, reading: d.roomTemp != null ? `${d.roomTemp}°` : null, readingLabel: "Room",
    target: d.setTemp ?? null, unit: "°", step: 1,
    modes: ["Sleep", "Comfort", "Boost"].map(p => ({ v: p, label: p, sel: d.preset === p })),
    note: d.fuelGal != null ? `${d.fuelGal} gal fuel · ~${d.hoursLeft} h left` : "",
    roomTemp: d.roomTemp ?? null,
  };
}
async function emberCommand(env, action, value) {
  if (!env.EMBER_URL) throw new Error("Not set up yet");
  if (action === "mode") action = "preset";
  if (action === "target") action = "temperature";
  const r = await fetch(`${env.EMBER_URL}/command`, {
    method: "POST",
    headers: { authorization: `Bearer ${env.EMBER_KEY}`, "content-type": "application/json" },
    body: JSON.stringify({ action, value }), // actions: power, temperature, preset
  });
  if (!r.ok) throw new Error(`Ember ${r.status}`);
  return r.json();
}

// ---------- Tuya cloud (Pelonis heater) ----------
let tuyaTok = null;
async function sha256(s) { return hex(await crypto.subtle.digest("SHA-256", enc(s))); }
async function hmac(key, msg) {
  const k = await crypto.subtle.importKey("raw", enc(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", k, enc(msg))).toUpperCase();
}
async function tuyaReq(env, method, path, body, retried) {
  if (!env.TUYA_CLIENT_ID || !env.TUYA_SECRET || !env.TUYA_DEVICE_ID) throw new Error("Not set up yet");
  const isToken = path.startsWith("/v1.0/token");
  const tok = isToken ? "" : await tuyaToken(env);
  const t = String(Date.now()), b = body ? JSON.stringify(body) : "";
  const sign = await hmac(env.TUYA_SECRET, env.TUYA_CLIENT_ID + tok + t + [method, await sha256(b), "", path].join("\n"));
  const headers = { client_id: env.TUYA_CLIENT_ID, sign, t, sign_method: "HMAC-SHA256", "content-type": "application/json" };
  if (tok) headers.access_token = tok;
  const r = await fetch(`https://${env.TUYA_HOST || "openapi.tuyaus.com"}${path}`, { method, headers, body: b || undefined });
  const j = await r.json();
  if (!j.success) {
    if (!isToken && !retried) { tuyaTok = null; return tuyaReq(env, method, path, body, true); }
    throw new Error(`Tuya: ${j.msg || j.code}`);
  }
  return j.result;
}
async function tuyaToken(env) {
  if (tuyaTok && tuyaTok.exp > Date.now()) return tuyaTok.token;
  const r = await tuyaReq(env, "GET", "/v1.0/token?grant_type=1");
  tuyaTok = { token: r.access_token, exp: Date.now() + (r.expire_time - 60) * 1000 };
  return tuyaTok.token;
}
async function pelonisCodes(env) {
  const list = await tuyaReq(env, "GET", `/v1.0/iot-03/devices/${env.TUYA_DEVICE_ID}/status`);
  return Object.fromEntries(list.map(x => [x.code, x.value]));
}
async function pelonisStatus(env) {
  const m = await pelonisCodes(env);
  const setCode = "temp_set_f" in m ? "temp_set_f" : "temp_set";
  const cur = m.temp_current_f ?? m.temp_current;
  return {
    on: !!m.switch, reading: cur != null ? `${cur}°` : null, readingLabel: "Room",
    target: m[setCode] ?? null, unit: "°", step: 1, roomTemp: cur ?? null,
  };
}
async function pelonisCommand(env, action, value) {
  let cmd;
  if (action === "power") cmd = { code: "switch", value: !!value };
  else if (action === "target") {
    const m = await pelonisCodes(env);
    cmd = { code: "temp_set_f" in m ? "temp_set_f" : "temp_set", value: Math.round(+value) };
  } else throw new Error("Unknown action");
  return tuyaReq(env, "POST", `/v1.0/iot-03/devices/${env.TUYA_DEVICE_ID}/commands`, { commands: [cmd] });
}

// ---------- Govee (smart plugs) ----------
const GV = "https://openapi.api.govee.com/router/api/v1";
let goveeList = null; // { at, list } cached per Worker instance
async function goveeReq(env, path, body) {
  if (!env.GOVEE_API_KEY) throw new Error("Not set up yet");
  const r = await fetch(GV + path, {
    method: body ? "POST" : "GET",
    headers: { "Govee-API-Key": env.GOVEE_API_KEY, "content-type": "application/json" },
    body: body ? JSON.stringify({ requestId: crypto.randomUUID(), payload: body }) : undefined,
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || (j.code && j.code !== 200)) throw new Error(`Govee: ${j.msg || j.message || r.status}`);
  return j;
}
async function goveePlugs(env) {
  if (goveeList && Date.now() - goveeList.at < 3600e3) return goveeList.list;
  const j = await goveeReq(env, "/user/devices");
  const list = (j.data || []).filter(d => /socket|plug/i.test(d.type || "") || (d.capabilities || []).some(c => c.instance === "powerSwitch") && !/light/i.test(d.type || ""));
  goveeList = { at: Date.now(), list };
  return list;
}
async function goveeStatus(env) {
  const plugs = await goveePlugs(env);
  return Promise.all(plugs.map((p, i) => card(
    { id: `govee:${p.device}`, name: p.deviceName || `Plug ${i + 1}`, brand: "Govee", tone: "warm", icon: "plug" },
    async () => {
      const j = await goveeReq(env, "/device/state", { sku: p.sku, device: p.device });
      const caps = (j.payload && j.payload.capabilities) || [];
      const get = n => (caps.find(c => c.instance === n) || {}).state;
      const online = get("online");
      if (online && online.value === false) throw new Error("Offline");
      return { on: !!(get("powerSwitch") || {}).value };
    },
  )));
}
async function goveeCommand(env, device, action, value) {
  if (action !== "power") throw new Error("Unknown action");
  const p = (await goveePlugs(env)).find(d => d.device === device);
  if (!p) throw new Error("Plug not found");
  return goveeReq(env, "/device/control", {
    sku: p.sku, device: p.device,
    capability: { type: "devices.capabilities.on_off", instance: "powerSwitch", value: value ? 1 : 0 },
  });
}

// ---------- VeSync (Levoit Dual 200S) ----------
const VS_HOSTS = { US: "https://smartapi.vesync.com", EU: "https://smartapi.vesync.eu" };
const VS_APP = "5.6.60", VS_APP_ID = "eldodkfj";
const VS_BASE = { acceptLanguage: "en", appVersion: VS_APP, phoneBrand: "SM N9005", phoneOS: "Android", timeZone: "America/Chicago", userCountryCode: "US" };
let VS_TERMINAL = "";
let vsSession = null, vsDev = null; // vsSession: { token, accountID, host }
async function vsCall(host, path, body, s, raw) {
  const headers = { "content-type": "application/json; charset=UTF-8", "accept-language": "en", appVersion: VS_APP };
  if (s) Object.assign(headers, { tk: s.token, accountId: s.accountID, tz: VS_BASE.timeZone });
  const r = await fetch(host + path, { method: "POST", headers, body: JSON.stringify({ ...VS_BASE, traceId: String(Date.now()), ...body }) });
  const j = await r.json();
  if (raw) return j;
  if (j.code !== 0) throw new Error(`VeSync: ${j.msg || j.code}`);
  return j.result;
}
const vsPost = (path, body, s) => vsCall(s ? s.host : VS_HOSTS.US, path, body, s);
async function vsLogin(env) {
  if (vsSession) return vsSession;
  if (!env.VESYNC_EMAIL || !env.VESYNC_PASSWORD) throw new Error("Not set up yet");
  const email = env.VESYNC_EMAIL.trim();
  if (!VS_TERMINAL) VS_TERMINAL = "2" + crypto.randomUUID().replace(/-/g, "");
  const password = hex(await crypto.subtle.digest("MD5", enc(env.VESYNC_PASSWORD)));
  const client = { clientInfo: VS_BASE.phoneBrand, clientType: "vesyncApp", clientVersion: `VeSync ${VS_APP}`, osInfo: "Android", terminalId: VS_TERMINAL, debugMode: false, token: "", accountID: "" };
  // Step 1: email + password -> authorize code
  const a = await vsCall(VS_HOSTS.US, "/globalPlatform/api/accountAuth/v1/authByPWDOrOTM", {
    ...client, method: "authByPWDOrOTM", email, password, authProtocolType: "generic", appID: VS_APP_ID, sourceAppID: VS_APP_ID,
  }, null, true);
  if (a.code !== 0) throw new Error(`VeSync sign-in: ${a.msg || a.code}`);
  // Step 2: authorize code -> token (follows a region change once, e.g. to the EU server)
  let host = VS_HOSTS.US, extra = {}, country = "US";
  for (let i = 0; i < 2; i++) {
    const l = await vsCall(host, "/user/api/accountManage/v1/loginByAuthorizeCode4Vesync", {
      ...client, method: "loginByAuthorizeCode4Vesync", authorizeCode: a.result.authorizeCode, emailSubscriptions: false, userCountryCode: country, ...extra,
    }, null, true);
    if (l.code === 0) return (vsSession = { token: l.result.token, accountID: l.result.accountID, host: VS_HOSTS[l.result.currentRegion] || host });
    if (l.code === -11260022 && l.result) {
      country = l.result.countryCode; host = VS_HOSTS[l.result.currentRegion] || host;
      extra = { bizToken: l.result.bizToken, regionChange: "lastRegion" };
      continue;
    }
    throw new Error(`VeSync login: ${l.msg || l.code}`);
  }
  throw new Error("VeSync login: region change failed");
}
async function vsHumidifier(env) {
  const s = await vsLogin(env);
  if (!vsDev) {
    const res = await vsPost("/cloud/v1/deviceManaged/devices", { method: "devices", pageNo: 1, pageSize: 100, token: s.token, accountID: s.accountID }, s);
    vsDev = (res.list || []).find(d => /200S|Dual|LUH/i.test(d.deviceType + d.deviceName));
    if (!vsDev) throw new Error("Humidifier not found in VeSync");
  }
  return { s, dev: vsDev };
}
async function vsBypass(env, method, data = {}) {
  for (let attempt = 0; ; attempt++) {
    try {
      const { s, dev } = await vsHumidifier(env);
      const res = await vsPost("/cloud/v2/deviceManaged/bypassV2", {
        method: "bypassV2", token: s.token, accountID: s.accountID, debugMode: false,
        cid: dev.cid, deviceId: dev.cid, configModule: dev.configModule, configModel: dev.configModule,
        payload: { method, data, source: "APP" },
      }, s);
      return res.result || res;
    } catch (e) {
      if (attempt > 0 || /Not set up|sign-in/.test(errMsg(e))) throw e;
      vsSession = null; vsDev = null; // token may have expired: log in again once
    }
  }
}
async function levoitStatus(env) {
  const r = await vsBypass(env, "getHumidifierStatus");
  const lvl = r.mist_virtual_level ?? r.mist_level;
  return {
    on: !!r.enabled, reading: r.humidity != null ? `${r.humidity}%` : null, readingLabel: "Humidity",
    target: r.configuration?.auto_target_humidity ?? null, unit: "%", step: 5,
    modes: [["auto", "Auto"], ["low", "Low"], ["high", "High"]].map(([v, label]) => ({
      v, label, sel: v === "auto" ? r.mode === "auto" : r.mode !== "auto" && (v === "high") === (lvl >= 2),
    })),
    note: r.water_lacks ? "Water tank is empty" : "", alert: !!r.water_lacks,
    humidity: r.humidity ?? null,
  };
}
async function levoitCommand(env, action, value) {
  if (action === "power") return vsBypass(env, "setSwitch", { enabled: !!value, id: 0 });
  if (action === "target") return vsBypass(env, "setTargetHumidity", { target_humidity: Math.max(30, Math.min(80, +value)) });
  if (action === "mode") {
    if (value === "auto") return vsBypass(env, "setHumidityMode", { mode: "auto" });
    await vsBypass(env, "setHumidityMode", { mode: "manual" });
    return vsBypass(env, "setVirtualLevel", { id: 0, type: "mist", level: value === "high" ? 2 : 1 });
  }
  throw new Error("Unknown action");
}

// ---------- The app (kept to older-Safari-safe CSS and JS so an old iPad runs it) ----------
const APP_HTML = `<!DOCTYPE html>
<html lang="en"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="apple-mobile-web-app-title" content="Motorhome">
<meta name="theme-color" content="#0b0c0f">
<title>Motorhome</title>
<style>
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
html,body{margin:0;background:#0b0c0f;color:#f4f4f5;font:15px/1.4 -apple-system,BlinkMacSystemFont,"Helvetica Neue",system-ui,sans-serif;-webkit-font-smoothing:antialiased;-webkit-user-select:none;user-select:none}
body{min-height:100vh;background:radial-gradient(900px 520px at 88% -12%,rgba(245,163,92,.12),transparent 60%),radial-gradient(700px 520px at -10% 110%,rgba(124,196,255,.08),transparent 60%),#0b0c0f;background-attachment:fixed}
.wrap{max-width:1100px;margin:0 auto;padding:28px 28px 40px;padding-top:calc(28px + env(safe-area-inset-top))}
header{display:-webkit-flex;display:flex;-webkit-align-items:flex-end;align-items:flex-end;-webkit-justify-content:space-between;justify-content:space-between;margin-bottom:26px}
.eyebrow,.label{color:#8b8d94;font-size:13px;letter-spacing:.08em;text-transform:uppercase}
h1{font-size:40px;font-weight:600;letter-spacing:-.02em;margin:4px 0 0}
.chip{display:-webkit-flex;display:flex;-webkit-align-items:center;align-items:center;font-size:13px;color:#8b8d94;border:1px solid rgba(255,255,255,.08);border-radius:999px;padding:8px 14px}
.right{display:-webkit-flex;display:flex;-webkit-align-items:center;align-items:center}
.out{margin-left:10px;height:36px;padding:0 14px;border-radius:999px;border:1px solid rgba(255,255,255,.08);background:transparent;color:#8b8d94;font:inherit;font-size:13px;cursor:pointer}
.dot{width:8px;height:8px;border-radius:50%;background:#7cc4ff;margin-right:8px}.dot.off{background:#f5a35c}
.top{display:grid;grid-template-columns:1fr 1fr 1fr 1fr;grid-gap:14px;margin-bottom:30px}
.stat,.mbtn,.card{border:1px solid rgba(255,255,255,.08);border-radius:24px;background:rgba(255,255,255,.045);-webkit-backdrop-filter:blur(20px);backdrop-filter:blur(20px)}
.stat{padding:20px}.stat b{display:block;font-size:34px;font-weight:600;letter-spacing:-.02em;margin-top:6px}
.mbtn{padding:20px;text-align:left;color:#f4f4f5;font:inherit;cursor:pointer;-webkit-transition:.2s;transition:.2s}
.mbtn b{display:block;font-size:22px;font-weight:600}.mbtn span{font-size:13px;opacity:.7}
.mbtn.hot{background:linear-gradient(135deg,#f2c48d,#e08a45);color:#1a1006;border-color:transparent}
.mbtn:active,.card:active{-webkit-transform:scale(.98);transform:scale(.98)}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));grid-gap:14px;margin-top:12px}
.card{padding:22px;min-height:220px;display:-webkit-flex;display:flex;-webkit-flex-direction:column;flex-direction:column;-webkit-transition:.25s;transition:.25s}
.card.on{background:rgba(245,163,92,.09);border-color:rgba(245,163,92,.35)}
.card.cool.on{background:rgba(124,196,255,.08);border-color:rgba(124,196,255,.35)}
.card.dim{opacity:.5}
.head{display:-webkit-flex;display:flex;-webkit-align-items:center;align-items:center}
.icon{width:44px;height:44px;border-radius:14px;display:-webkit-flex;display:flex;-webkit-align-items:center;align-items:center;-webkit-justify-content:center;justify-content:center;background:rgba(255,255,255,.06);margin-right:14px;-webkit-flex:none;flex:none}
.icon svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.on .icon{background:#f5a35c;color:#1a1006}.cool.on .icon{background:#7cc4ff;color:#04121f}
.name{font-weight:600;font-size:17px}.sub{color:#8b8d94;font-size:13px}
.tg{margin-left:auto;position:relative;width:56px;height:32px;border-radius:16px;background:rgba(255,255,255,.14);border:0;cursor:pointer;-webkit-flex:none;flex:none;-webkit-transition:.25s;transition:.25s}
.tg:after{content:"";position:absolute;top:3px;left:3px;width:26px;height:26px;border-radius:50%;background:#fff;-webkit-transition:.25s;transition:.25s}
.on .tg{background:#f5a35c}.cool.on .tg{background:#7cc4ff}.on .tg:after{left:27px}
.mid{display:-webkit-flex;display:flex;-webkit-align-items:center;align-items:center;-webkit-justify-content:space-between;justify-content:space-between;margin:22px 0 4px}
.big{font-size:46px;font-weight:600;letter-spacing:-.03em;line-height:1}.big small{display:block;font-size:13px;font-weight:400;color:#8b8d94;letter-spacing:0;margin-top:6px}
.adj{display:-webkit-flex;display:flex;-webkit-align-items:center;align-items:center}
.rb{width:46px;height:46px;border-radius:50%;border:1px solid rgba(255,255,255,.12);background:transparent;color:#f4f4f5;font-size:24px;line-height:1;cursor:pointer}
.tv{min-width:72px;text-align:center;font-size:20px;font-weight:600}.tv small{display:block;font-size:11px;color:#8b8d94;font-weight:400}
.pills{margin-top:14px}.pill{height:38px;padding:0 16px;margin:0 8px 8px 0;border-radius:999px;border:0;background:rgba(255,255,255,.07);color:#8b8d94;font:inherit;font-size:14px;cursor:pointer}
.pill.sel{background:#f4f4f5;color:#111}
.note{margin-top:auto;padding-top:10px;font-size:13px;color:#8b8d94}.note.alert{color:#f5a35c}
#lock{position:fixed;top:0;left:0;right:0;bottom:0;background:#0b0c0f;display:none;-webkit-align-items:center;align-items:center;-webkit-justify-content:center;justify-content:center;padding:24px;z-index:9}
#lock form{width:100%;max-width:340px}
#lock h2{font-size:28px;font-weight:600;margin:6px 0 20px}
input{width:100%;font:inherit;font-size:22px;letter-spacing:.3em;text-align:center;padding:14px;border-radius:16px;border:1px solid rgba(255,255,255,.12);background:#15161a;color:#f4f4f5;-webkit-appearance:none}
.go{width:100%;height:52px;margin-top:12px;border-radius:16px;border:0;background:linear-gradient(135deg,#f2c48d,#e08a45);color:#1a1006;font:inherit;font-weight:600;font-size:16px;cursor:pointer}
.toast{position:fixed;left:50%;bottom:30px;-webkit-transform:translate(-50%,20px);transform:translate(-50%,20px);opacity:0;background:#1d1e23;border:1px solid rgba(255,255,255,.08);padding:12px 18px;border-radius:14px;font-size:14px;-webkit-transition:.3s;transition:.3s;pointer-events:none}
.toast.show{opacity:1;-webkit-transform:translate(-50%,0);transform:translate(-50%,0)}
@media (max-width:700px){.top{grid-template-columns:1fr 1fr}.wrap{padding-left:18px;padding-right:18px}h1{font-size:34px}}
</style></head><body>
<div class="wrap">
 <header><div><div class="eyebrow" id="greet">Welcome</div><h1>Motorhome</h1></div>
  <div class="right"><div class="chip"><span class="dot" id="dot"></span><span id="sync">Connecting…</span></div><button class="out" id="out">Log out</button></div></header>
 <div class="top">
  <div class="stat"><span class="label">Inside</span><b id="inTemp">—</b></div>
  <div class="stat"><span class="label">Humidity</span><b id="inHum" style="color:#7cc4ff">—</b></div>
  <button class="mbtn hot" id="allOn"><b>All On</b><span>Every device</span></button>
  <button class="mbtn" id="allOff"><b>All Off</b><span>Every device</span></button>
 </div>
 <div class="label">Devices</div>
 <div class="grid" id="grid"></div>
</div>
<div id="lock"><form id="pinForm"><div class="eyebrow">Motorhome</div><h2>Enter your PIN</h2><div id="pinErr" style="color:#f5a35c;font-size:14px;margin:-8px 0 14px;min-height:0"></div>
 <input id="pin" type="password" inputmode="numeric" pattern="[0-9]*" autocomplete="off"><button class="go">Unlock</button></form></div>
<div class="toast" id="toast"></div>
<script>
var ICONS={
 flame:'<svg viewBox="0 0 24 24"><path d="M12 3c1 3 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3.5 2-4.5 0 2 1 3 2 3 0-3-1-5 1-8.5z"/></svg>',
 heat:'<svg viewBox="0 0 24 24"><rect x="6" y="3" width="12" height="18" rx="3"/><path d="M9.5 8c.8 1 .8 2 0 3s-.8 2 0 3M14.5 8c.8 1 .8 2 0 3s-.8 2 0 3"/></svg>',
 drop:'<svg viewBox="0 0 24 24"><path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/></svg>',
 plug:'<svg viewBox="0 0 24 24"><path d="M9 3v5M15 3v5M6 8h12v3a6 6 0 0 1-12 0V8zM12 17v4"/></svg>'};
function $(id){return document.getElementById(id)}
var pin='';try{pin=localStorage.getItem('pin')||''}catch(e){}
var devs=[],last=null,busy=false;
function esc(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
function api(path,body){
 return fetch(path,{method:body?'POST':'GET',headers:{'x-pin':pin,'content-type':'application/json'},body:body?JSON.stringify(body):undefined})
 .then(function(r){if(r.status===401){showLock(pin?'Wrong PIN, try again':'');throw new Error('locked')}return r.json().then(function(j){if(!r.ok)throw new Error(j.error||'Error');return j})})}
function logout(){pin='';devs=[];last=null;try{localStorage.removeItem('pin');localStorage.removeItem('last')}catch(e){}$('pin').value='';render();showLock('')}
function showLock(msg){$('pinErr').textContent=msg||'';$('lock').style.display='flex';setTimeout(function(){$('pin').focus()},50)}
$('pinForm').onsubmit=function(e){e.preventDefault();pin=$('pin').value;try{localStorage.setItem('pin',pin)}catch(x){}$('lock').style.display='none';refresh()};
function toast(t){var el=$('toast');el.textContent=t;el.className='toast show';clearTimeout(toast.t);toast.t=setTimeout(function(){el.className='toast'},2200)}
function ago(t){var m=Math.round((Date.now()-t)/60000);return m<1?'Synced just now':'Synced '+m+' min ago'}
function render(){
 $('sync').textContent=last?ago(last):'Offline';$('dot').className='dot'+(last&&Date.now()-last<180000?'':' off');
 var temp=null,hum=null;
 $('grid').innerHTML=devs.map(function(d,i){
  if(d.roomTemp!=null&&temp==null)temp=d.roomTemp;if(d.humidity!=null)hum=d.humidity;
  var cls='card'+(d.tone==='cool'?' cool':'')+(d.on?' on':'')+(d.connected?'':' dim');
  var sub=esc(d.brand)+' · '+(d.connected?(d.on?'On':'Off'):'Not connected');
  var h='<div class="'+cls+'"><div class="head"><div class="icon">'+(ICONS[d.icon]||'')+'</div><div><div class="name">'+esc(d.name)+'</div><div class="sub">'+sub+'</div></div>'
   +(d.connected?'<button class="tg" data-i="'+i+'" data-a="power" aria-label="Power"></button>':'')+'</div>';
  if(d.connected&&(d.reading||d.target!=null)){
   h+='<div class="mid"><div class="big">'+esc(d.reading||'—')+'<small>'+esc(d.readingLabel||'')+'</small></div>';
   if(d.target!=null)h+='<div class="adj"><button class="rb" data-i="'+i+'" data-a="down" aria-label="Lower">−</button><div class="tv">'+esc(d.target)+esc(d.unit)+'<small>Target</small></div><button class="rb" data-i="'+i+'" data-a="up" aria-label="Raise">+</button></div>';
   h+='</div>'}
  if(d.connected&&d.modes)h+='<div class="pills">'+d.modes.map(function(m){return '<button class="pill'+(m.sel?' sel':'')+'" data-i="'+i+'" data-a="mode" data-v="'+esc(m.v)+'">'+esc(m.label)+'</button>'}).join('')+'</div>';
  var note=d.connected?d.note:d.error;
  if(note)h+='<div class="note'+(d.alert?' alert':'')+'">'+esc(note)+'</div>';
  return h+'</div>'}).join('');
 $('inTemp').textContent=temp!=null?temp+'°':'—';$('inHum').textContent=hum!=null?hum+'%':'—';
}
function refresh(){if(!pin)return showLock();return api('/api/status').then(function(j){devs=j.devices;last=Date.now();try{localStorage.setItem('last',JSON.stringify({devs:devs,last:last}))}catch(e){}}).catch(function(){}).then(render)}
function send(device,action,value,msg){if(msg)toast(msg);return api('/api/command',{device:device,action:action,value:value}).then(function(){setTimeout(refresh,2000)}).catch(function(e){if(e.message!=='locked')toast(e.message)})}
$('grid').onclick=function(e){
 var b=e.target;while(b&&!b.getAttribute('data-a'))b=b.parentNode===document?null:b.parentNode;if(!b)return;
 var d=devs[+b.getAttribute('data-i')],a=b.getAttribute('data-a');if(!d)return;
 if(a==='power'){d.on=!d.on;render();send(d.id,'power',d.on)}
 else if(a==='up'||a==='down'){d.target=+d.target+(a==='up'?1:-1)*(d.step||1);render();clearTimeout(d.t);d.t=setTimeout(function(){send(d.id,'target',d.target)},700)}
 else if(a==='mode'){var v=b.getAttribute('data-v');d.modes.forEach(function(m){m.sel=m.v===v});render();send(d.id,'mode',v)}};
$('out').onclick=logout;
$('allOn').onclick=function(){send('all','power',true,'Turning everything on')};
$('allOff').onclick=function(){send('all','power',false,'Turning everything off')};
var hr=new Date().getHours();$('greet').textContent=hr<12?'Good morning':hr<18?'Good afternoon':'Good evening';
try{var c=JSON.parse(localStorage.getItem('last')||'null');if(c){devs=c.devs||[];last=c.last}}catch(e){}
render();refresh();setInterval(refresh,60000);setInterval(render,30000);
</script></body></html>`;
