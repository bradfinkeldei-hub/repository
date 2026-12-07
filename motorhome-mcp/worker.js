// Motorhome connector for Claude.
// A small MCP server that talks to your existing Motorhome app (motorhome-climate)
// through a Cloudflare service binding, so Claude can control the humidifier,
// Pelonis tower heater, diesel heater and Govee plugs when you ask.
//
// Needs: service binding APP -> motorhome-climate, secrets APP_PIN and MCP_SECRET.
// Connector URL: https://motorhome-mcp.<your-subdomain>.workers.dev/mcp/<MCP_SECRET>

const TOOLS = [
  {
    name: "get_status",
    title: "Motorhome status",
    description: "Read every device in the motorhome: on/off, room temperature, humidity, targets, modes, fuel and alerts (like an empty humidifier tank).",
    inputSchema: { type: "object", properties: {} },
    annotations: { readOnlyHint: true }
  },
  {
    name: "set_power",
    title: "Turn a device on or off",
    description: 'Turn a device on or off. device can be "humidifier", "tower heater" (Pelonis), "diesel heater" (Ember), a Govee plug by name, or "all" for every device.',
    inputSchema: {
      type: "object",
      properties: {
        device: { type: "string", description: "Device name, e.g. humidifier, tower heater, diesel heater, a plug name, or all" },
        on: { type: "boolean", description: "true = on, false = off" }
      },
      required: ["device", "on"]
    }
  },
  {
    name: "set_target",
    title: "Set a target",
    description: "Set a device's target: degrees F for the heaters, humidity % (30–80) for the humidifier.",
    inputSchema: {
      type: "object",
      properties: {
        device: { type: "string" },
        value: { type: "number" }
      },
      required: ["device", "value"]
    }
  },
  {
    name: "set_mode",
    title: "Set a mode",
    description: "Humidifier: auto, low or high. Diesel heater: Sleep, Comfort or Boost.",
    inputSchema: {
      type: "object",
      properties: {
        device: { type: "string" },
        mode: { type: "string" }
      },
      required: ["device", "mode"]
    }
  }
];

const ALIASES = [
  ["levoit", /humid|levoit|mist/],
  ["pelonis", /pelonis|tower|space|electric/],
  ["diesel", /diesel|ember/]
];

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (!env.MCP_SECRET || url.pathname !== `/mcp/${env.MCP_SECRET}`) {
      return new Response("Not found", { status: 404 });
    }
    if (req.method !== "POST") {
      return new Response("Method not allowed", { status: 405, headers: { allow: "POST" } });
    }
    let msg;
    try {
      msg = await req.json();
    } catch {
      return json(rpcError(null, -32700, "Parse error"));
    }
    if (Array.isArray(msg)) {
      const out = (await Promise.all(msg.map((m) => handle(m, env)))).filter(Boolean);
      return out.length ? json(out) : new Response(null, { status: 202 });
    }
    const out = await handle(msg, env);
    return out ? json(out) : new Response(null, { status: 202 });
  }
};

async function handle(msg, env) {
  if (!msg || msg.id === undefined || msg.id === null) return null; // notification
  const { id, method, params = {} } = msg;
  try {
    switch (method) {
      case "initialize":
        return ok(id, {
          protocolVersion: params.protocolVersion || "2025-06-18",
          capabilities: { tools: {} },
          serverInfo: { name: "motorhome", title: "Motorhome", version: "1.0.0" },
          instructions: "Controls Brad's motorhome: Levoit humidifier, Pelonis tower heater, Ember diesel heater and Govee smart plugs. Check get_status when unsure."
        });
      case "ping":
        return ok(id, {});
      case "tools/list":
        return ok(id, { tools: TOOLS });
      case "tools/call":
        try {
          const text = await callTool(env, params.name, params.arguments || {});
          return ok(id, { content: [{ type: "text", text }] });
        } catch (e) {
          return ok(id, { content: [{ type: "text", text: errMsg(e) }], isError: true });
        }
      default:
        return rpcError(id, -32601, `Method not found: ${method}`);
    }
  } catch (e) {
    return rpcError(id, -32603, errMsg(e));
  }
}

async function callTool(env, name, args) {
  if (name === "get_status") {
    const { devices } = await app(env, "/api/status");
    return devices.map(line).join("\n");
  }

  const dev = await resolve(env, args.device);

  if (name === "set_power") {
    if (typeof args.on !== "boolean") throw new Error('"on" must be true or false');
    await app(env, "/api/command", { device: dev.id, action: "power", value: args.on });
    if (dev.id === "all") return `Turning every connected device ${args.on ? "on" : "off"}.`;
    return confirm(env, dev.id, `Turned ${dev.name} ${args.on ? "on" : "off"}.`);
  }

  if (name === "set_target") {
    const v = Number(args.value);
    if (!Number.isFinite(v)) throw new Error("value must be a number");
    if (dev.id === "all" || dev.target == null) throw new Error(`${dev.name} has no adjustable target.`);
    await app(env, "/api/command", { device: dev.id, action: "target", value: v });
    return confirm(env, dev.id, `Set ${dev.name} target to ${v}${dev.unit || ""}.`);
  }

  if (name === "set_mode") {
    const modes = dev.modes || [];
    if (!modes.length) throw new Error(`${dev.name} has no modes.`);
    const want = String(args.mode || "").toLowerCase().trim();
    const m = modes.find((x) => x.v.toLowerCase() === want || x.label.toLowerCase() === want);
    if (!m) throw new Error(`Mode for ${dev.name} must be one of: ${modes.map((x) => x.label).join(", ")}`);
    await app(env, "/api/command", { device: dev.id, action: "mode", value: m.v });
    return confirm(env, dev.id, `Set ${dev.name} to ${m.label}.`);
  }

  throw new Error(`Unknown tool: ${name}`);
}

// Call the Motorhome app through the service binding.
async function app(env, path, body) {
  if (!env.APP) throw new Error("Service binding APP is missing");
  const r = await env.APP.fetch(
    new Request(`https://motorhome-climate${path}`, {
      method: body ? "POST" : "GET",
      headers: { "x-pin": env.APP_PIN || "", "content-type": "application/json" },
      body: body ? JSON.stringify(body) : undefined
    })
  );
  const j = await r.json().catch(() => ({}));
  if (r.status === 401) throw new Error("The Motorhome app rejected the PIN (check the APP_PIN secret).");
  if (!r.ok) throw new Error(j.error || `Motorhome app error ${r.status}`);
  return j;
}

async function resolve(env, name) {
  const n = String(name || "").toLowerCase().trim();
  if (!n) throw new Error("Say which device.");
  if (n === "all" || n === "everything") return { id: "all", name: "everything" };
  const { devices } = await app(env, "/api/status");
  const exact = devices.find((d) => d.id.toLowerCase() === n || d.name.toLowerCase() === n);
  if (exact) return usable(exact);
  const alias = ALIASES.find(([, re]) => re.test(n));
  if (alias) {
    const d = devices.find((x) => x.id === alias[0]);
    if (d) return usable(d);
  }
  const plug = devices.find(
    (d) => d.id.startsWith("govee:") && (d.name.toLowerCase().includes(n) || n.includes(d.name.toLowerCase()))
  );
  if (plug) return usable(plug);
  throw new Error(`No device called "${name}". Devices: ${devices.map((d) => d.name).join(", ")}`);
}

function usable(d) {
  if (!d.connected) throw new Error(`${d.name} isn't connected right now${d.error ? ` (${d.error})` : ""}.`);
  return d;
}

// Give the device a moment, then read it back so the reply reflects reality.
async function confirm(env, id, done) {
  await new Promise((r) => setTimeout(r, 2500));
  try {
    const { devices } = await app(env, "/api/status");
    const d = devices.find((x) => x.id === id);
    return d ? `${done}\nNow: ${line(d)}` : done;
  } catch {
    return `${done} (Couldn't read it back yet.)`;
  }
}

function line(d) {
  if (!d.connected) return `${d.name} (${d.brand}): not connected${d.error ? ` (${d.error})` : ""}`;
  const parts = [d.on ? "on" : "off"];
  if (d.reading) parts.push(`${d.reading} ${(d.readingLabel || "").toLowerCase()}`.trim());
  if (d.target != null) parts.push(`target ${d.target}${d.unit || ""}`);
  const m = (d.modes || []).find((x) => x.sel);
  if (m) parts.push(`mode ${m.label}`);
  if (d.note) parts.push(d.note);
  return `${d.name} (${d.brand}): ${parts.join(" · ")}`;
}

const ok = (id, result) => ({ jsonrpc: "2.0", id, result });
const rpcError = (id, code, message) => ({ jsonrpc: "2.0", id, error: { code, message } });
const json = (o) => new Response(JSON.stringify(o), { headers: { "content-type": "application/json" } });
const errMsg = (e) => String((e && e.message) || e);
