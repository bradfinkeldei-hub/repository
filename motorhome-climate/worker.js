// Motorhome Climate — one Cloudflare Worker that serves the app and talks to the devices.
//
// Secrets to add in Cloudflare (Worker > Settings > Variables and Secrets):
//   APP_PIN           a PIN you choose; the app asks for it once per device
//   VESYNC_EMAIL      your VeSync login email (Levoit Dual 200S)
//   VESYNC_PASSWORD   your VeSync password
//   EMBER_URL         Ember gateway web address  (fill in later)
//   EMBER_KEY         Ember access key            (fill in later)
//
// Pelonis: not wired yet (no official cloud API). The card shows "Not connected".

const VS_HOST = "https://smartapi.vesync.com";
const VS_BASE = {
  acceptLanguage: "en", appVersion: "2.8.6", phoneBrand: "SM N9005",
  phoneOS: "Android", timeZone: "America/Chicago", userCountryCode: "US",
};
let vsSession = null; // { token, accountID } cached per Worker instance

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (!url.pathname.startsWith("/api/")) {
      return new Response(APP_HTML, { headers: { "content-type": "text/html; charset=utf-8" } });
    }
    if (!env.APP_PIN || req.headers.get("x-pin") !== env.APP_PIN) {
      return json({ error: "locked" }, 401);
    }
    try {
      if (url.pathname === "/api/status" && req.method === "GET") {
        const [diesel, levoit] = await Promise.all([
          safe(() => emberStatus(env)),
          safe(() => levoitStatus(env)),
        ]);
        return json({ diesel, levoit, pelonis: { connected: false }, at: new Date().toISOString() });
      }
      if (url.pathname === "/api/command" && req.method === "POST") {
        const { device, action, value } = await req.json();
        if (device === "diesel") return json(await emberCommand(env, action, value));
        if (device === "levoit") return json(await levoitCommand(env, action, value));
        return json({ error: "Device not connected yet" }, 400);
      }
      return json({ error: "Not found" }, 404);
    } catch (e) {
      return json({ error: String(e.message || e) }, 502);
    }
  },
};

const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "content-type": "application/json" } });
async function safe(fn) { try { return { connected: true, ...(await fn()) }; } catch (e) { return { connected: false, error: String(e.message || e) }; } }

// ---------- Ember (diesel heater) ----------
// PLACEHOLDER: swap these two paths for the real ones from your Ember app.
async function emberStatus(env) {
  if (!env.EMBER_URL) throw new Error("Ember not set up yet");
  const r = await fetch(`${env.EMBER_URL}/status`, { headers: { authorization: `Bearer ${env.EMBER_KEY}` } });
  if (!r.ok) throw new Error(`Ember ${r.status}`);
  return await r.json(); // expected: { on, roomTemp, setTemp, preset, level, fuelGal, hoursLeft }
}
async function emberCommand(env, action, value) {
  if (!env.EMBER_URL) throw new Error("Ember not set up yet");
  const r = await fetch(`${env.EMBER_URL}/command`, {
    method: "POST",
    headers: { authorization: `Bearer ${env.EMBER_KEY}`, "content-type": "application/json" },
    body: JSON.stringify({ action, value }), // actions: power, temperature, preset
  });
  if (!r.ok) throw new Error(`Ember ${r.status}`);
  return await r.json();
}

// ---------- VeSync (Levoit Dual 200S) ----------
async function md5(s) {
  const d = await crypto.subtle.digest("MD5", new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, "0")).join("");
}
async function vsPost(path, body, session) {
  const headers = { "content-type": "application/json; charset=UTF-8", "accept-language": "en", appVersion: VS_BASE.appVersion };
  if (session) Object.assign(headers, { tk: session.token, accountId: session.accountID });
  const r = await fetch(VS_HOST + path, { method: "POST", headers, body: JSON.stringify({ ...VS_BASE, traceId: String(Date.now()), ...body }) });
  const j = await r.json();
  if (j.code !== 0) throw new Error(`VeSync: ${j.msg || j.code}`);
  return j.result;
}
async function vsLogin(env) {
  if (vsSession) return vsSession;
  if (!env.VESYNC_EMAIL) throw new Error("VeSync not set up yet");
  const res = await vsPost("/cloud/v1/user/login", {
    method: "login", email: env.VESYNC_EMAIL, password: await md5(env.VESYNC_PASSWORD), devToken: "", userType: "1",
  });
  vsSession = { token: res.token, accountID: res.accountID };
  return vsSession;
}
async function vsHumidifier(env) {
  const s = await vsLogin(env);
  const res = await vsPost("/cloud/v1/deviceManaged/devices", { method: "devices", pageNo: 1, pageSize: 100, token: s.token, accountID: s.accountID }, s);
  const dev = (res.list || []).find(d => /200S|Dual/i.test(d.deviceType + d.deviceName));
  if (!dev) throw new Error("Humidifier not found in VeSync");
  return { s, dev };
}
async function vsBypass(env, method, data = {}) {
  let attempt = 0;
  while (true) {
    try {
      const { s, dev } = await vsHumidifier(env);
      const res = await vsPost("/cloud/v2/deviceManaged/bypassV2", {
        method: "bypassV2", token: s.token, accountID: s.accountID, debugMode: false,
        cid: dev.cid, deviceId: dev.cid, configModule: dev.configModule, configModel: dev.configModule,
        payload: { method, data, source: "APP" },
      }, s);
      return res.result || res;
    } catch (e) {
      if (attempt++ > 0) throw e;
      vsSession = null; // token may have expired: log in again once
    }
  }
}
async function levoitStatus(env) {
  const r = await vsBypass(env, "getHumidifierStatus");
  return {
    on: !!r.enabled, humidity: r.humidity, mode: r.mode, mistLevel: r.mist_virtual_level ?? r.mist_level,
    target: r.configuration?.auto_target_humidity, waterEmpty: !!r.water_lacks,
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

// ---------- The app ----------
const APP_HTML = `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="apple-mobile-web-app-title" content="Motorhome">
<meta name="theme-color" content="#0F1115">
<title>Motorhome Climate</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Space+Grotesk:wght@500;600&display=swap">
<style>
*{box-sizing:border-box}body{margin:0;background:#0F1115;color:#F3F1EC;font-family:Inter,system-ui,sans-serif}
main{max-width:720px;margin:0 auto;padding:calc(env(safe-area-inset-top) + 24px) 20px 40px;display:flex;flex-direction:column;gap:20px}
.lbl{font-size:13px;color:#9BA1AB;letter-spacing:.08em;text-transform:uppercase}
.num{font-family:'Space Grotesk',sans-serif;font-weight:600}
h1{margin:0;font-family:'Space Grotesk',sans-serif;font-size:32px;letter-spacing:-.02em}
.row{display:flex;justify-content:space-between;align-items:center;gap:12px}
.chip{display:flex;align-items:center;gap:6px;font-size:12px;color:#9BA1AB;background:#181B21;border-radius:999px;padding:6px 10px}
.dot{width:7px;height:7px;border-radius:50%;background:#5CC8C2}.dot.off{background:#F2A541}
.stats{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.card{background:#181B21;border-radius:22px;padding:18px;display:flex;flex-direction:column;gap:14px}
.devices{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:12px}
.sub{font-size:13px;color:#9BA1AB}
button{font:inherit;cursor:pointer;border:none;color:#F3F1EC}
.pwr{min-width:64px;height:44px;border-radius:999px;font-weight:600;padding:0 16px;background:#2A2E36}
.pwr.on.heat{background:#F2A541;color:#0F1115}.pwr.on.mist{background:#5CC8C2;color:#0F1115}
.round{width:44px;height:44px;border-radius:50%;border:1px solid #2A2E36;background:transparent;font-size:22px}
.pills{display:flex;gap:8px;flex-wrap:wrap}.pill{height:40px;padding:0 14px;border-radius:999px;background:#22262D;color:#9BA1AB}
.pill.sel{color:#0F1115;background:#F3F1EC}
.bar{height:6px;background:#2A2E36;border-radius:3px}.bar>div{height:6px;background:#F2A541;border-radius:3px}
.dim{opacity:.55}.err{font-size:13px;color:#F2A541}
#lock{position:fixed;inset:0;background:#0F1115;display:none;align-items:center;justify-content:center;padding:24px}
#lock form{display:flex;flex-direction:column;gap:12px;width:100%;max-width:320px}
input{font:inherit;font-size:20px;padding:12px 14px;border-radius:14px;border:1px solid #2A2E36;background:#181B21;color:#F3F1EC}
.go{height:48px;border-radius:14px;background:#F2A541;color:#0F1115;font-weight:600}
</style></head><body>
<main>
 <div class="row"><span class="lbl">Motorhome</span><span class="chip"><span id="dot" class="dot"></span><span id="sync">Connecting…</span></span></div>
 <h1>Climate</h1>
 <div class="stats">
  <div class="card"><span class="sub">Inside</span><span class="num" style="font-size:28px" id="inTemp">—</span></div>
  <div class="card"><span class="sub">Humidity</span><span class="num" style="font-size:28px;color:#5CC8C2" id="inHum">—</span></div>
 </div>
 <span class="lbl">Devices</span>
 <div class="devices">
  <section class="card" id="diesel">
   <div class="row"><div><div style="font-size:17px;font-weight:600">Diesel heater</div><div class="sub" id="dSub">Ember</div></div>
    <button class="pwr heat" id="dPwr" aria-label="Diesel heater power">Off</button></div>
   <div class="row"><button class="round" id="dDown" aria-label="Lower temperature">−</button>
    <span class="num" style="font-size:40px;color:#F2A541" id="dTemp">—</span>
    <button class="round" id="dUp" aria-label="Raise temperature">+</button></div>
   <div class="pills" id="dPresets"></div>
   <div><div class="row" style="font-size:12px;margin-bottom:6px"><span class="sub">Fuel</span><span id="dFuel" style="color:#F2A541">—</span></div>
    <div class="bar"><div id="dFuelBar" style="width:0%"></div></div></div>
   <div class="err" id="dErr"></div>
  </section>
  <section class="card" id="levoit">
   <div class="row"><div><div style="font-size:17px;font-weight:600">Levoit Dual 200S</div><div class="sub" id="lSub">VeSync</div></div>
    <button class="pwr mist" id="lPwr" aria-label="Humidifier power">Off</button></div>
   <div class="row"><button class="round" id="lDown" aria-label="Lower target humidity">−</button>
    <div style="text-align:center"><div class="num" style="font-size:40px;color:#5CC8C2" id="lHum">—</div><div class="sub" id="lTarget">Target —</div></div>
    <button class="round" id="lUp" aria-label="Raise target humidity">+</button></div>
   <div class="pills" id="lModes"></div>
   <div class="err" id="lErr"></div>
  </section>
  <section class="card dim">
   <div class="row"><div><div style="font-size:17px;font-weight:600">Pelonis tower</div><div class="sub">Not connected yet</div></div>
    <button class="pwr" disabled aria-label="Pelonis heater power">Off</button></div>
   <div class="sub">Coming next: SmartHome account or a smart plug.</div>
  </section>
 </div>
</main>
<div id="lock"><form id="pinForm"><label for="pin" class="lbl">Enter your PIN</label>
 <input id="pin" type="password" inputmode="numeric" autocomplete="off"><button class="go">Unlock</button></form></div>
<script>
const $=id=>document.getElementById(id);let pin='';try{pin=localStorage.getItem('pin')||''}catch(e){}
let st={},last=null;
async function api(path,body){const r=await fetch(path,{method:body?'POST':'GET',headers:{'x-pin':pin,'content-type':'application/json'},body:body?JSON.stringify(body):undefined});
 if(r.status===401){showLock();throw new Error('locked')}const j=await r.json();if(!r.ok)throw new Error(j.error||'Error');return j}
function showLock(){$('lock').style.display='flex';$('pin').focus()}
$('pinForm').onsubmit=e=>{e.preventDefault();pin=$('pin').value;try{localStorage.setItem('pin',pin)}catch(e){}$('lock').style.display='none';refresh()};
function ago(t){const m=Math.round((Date.now()-t)/60000);return m<1?'just now':m+' min ago'}
function render(){
 $('sync').textContent=last?'Synced '+ago(last):'Offline';$('dot').className='dot'+(last&&Date.now()-last<120000?'':' off');
 const d=st.diesel||{},l=st.levoit||{};
 $('diesel').classList.toggle('dim',!d.connected);$('dErr').textContent=d.connected?'':(d.error||'');
 $('dPwr').textContent=d.on?'On':'Off';$('dPwr').classList.toggle('on',!!d.on);
 $('dSub').textContent='Ember'+(d.connected?' · '+(d.on?'Heating, level '+(d.level??'—'):'Off'):'');
 $('dTemp').textContent=d.setTemp!=null?d.setTemp+'°':'—';
 $('dFuel').textContent=d.fuelGal!=null?d.fuelGal+' gal · ~'+d.hoursLeft+' h left':'—';
 $('dFuelBar').style.width=d.fuelGal!=null?Math.min(100,d.fuelGal/5*100)+'%':'0%';
 $('dPresets').innerHTML='';['Sleep','Comfort','Boost'].forEach(p=>{const b=document.createElement('button');b.className='pill'+(d.preset===p?' sel':'');b.textContent=p;b.onclick=()=>send('diesel','preset',p);$('dPresets').append(b)});
 $('levoit').classList.toggle('dim',!l.connected);$('lErr').textContent=l.connected?(l.waterEmpty?'Water tank is empty':''):(l.error||'');
 $('lPwr').textContent=l.on?'On':'Off';$('lPwr').classList.toggle('on',!!l.on);
 $('lSub').textContent='VeSync'+(l.connected?' · '+(l.on?'Misting':'Off'):'');
 $('lHum').textContent=l.humidity!=null?l.humidity+'%':'—';$('lTarget').textContent='Target '+(l.target!=null?l.target+'%':'—');
 $('lModes').innerHTML='';[['auto','Auto'],['low','Low'],['high','High']].forEach(([v,n])=>{const sel=v==='auto'?l.mode==='auto':(l.mode!=='auto'&&((v==='high')===(l.mistLevel>=2)));
  const b=document.createElement('button');b.className='pill'+(sel?' sel':'');b.textContent=n;b.onclick=()=>send('levoit','mode',v);$('lModes').append(b)});
 $('inTemp').textContent=d.roomTemp!=null?d.roomTemp+'°':'—';$('inHum').textContent=l.humidity!=null?l.humidity+'%':'—';
}
async function refresh(){try{st=await api('/api/status');last=Date.now();try{localStorage.setItem('last',JSON.stringify({st,last}))}catch(e){}}catch(e){}render()}
async function send(device,action,value){try{await api('/api/command',{device,action,value});setTimeout(refresh,1500)}catch(e){alertErr(device,e.message)}}
function alertErr(dev,m){$(dev==='diesel'?'dErr':'lErr').textContent=m}
$('dPwr').onclick=()=>send('diesel','power',!(st.diesel||{}).on);
$('dUp').onclick=()=>send('diesel','temperature',((st.diesel||{}).setTemp||70)+1);
$('dDown').onclick=()=>send('diesel','temperature',((st.diesel||{}).setTemp||70)-1);
$('lPwr').onclick=()=>send('levoit','power',!(st.levoit||{}).on);
$('lUp').onclick=()=>send('levoit','target',((st.levoit||{}).target||50)+5);
$('lDown').onclick=()=>send('levoit','target',((st.levoit||{}).target||50)-5);
try{const c=JSON.parse(localStorage.getItem('last')||'null');if(c){st=c.st;last=c.last}}catch(e){}
render();if(!pin)showLock();else refresh();setInterval(refresh,30000);setInterval(render,30000);
</script></body></html>`;
