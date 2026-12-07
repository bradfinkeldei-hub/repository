# Motorhome connector (motorhome-mcp)

A small Cloudflare Worker that gives Claude voice/chat control of Brad's motorhome devices. It is an MCP server (Streamable HTTP, JSON responses) that calls the existing `motorhome-climate` Worker through a service binding. The existing app is not modified.

## Files
- `worker.js`: the MCP server. Tools: `get_status`, `set_power`, `set_target`, `set_mode`. Devices: Levoit humidifier, Pelonis tower heater, Ember diesel heater, Govee plugs, or "all".
- `wrangler.toml`: Worker name `motorhome-mcp`, service binding `APP` → `motorhome-climate`.

## Secrets (never commit or print these)
- `APP_PIN`: the Motorhome app's PIN. Ask Brad for it, or have him type it at the `wrangler secret put` prompt.
- `MCP_SECRET`: a long random string. It forms the private connector URL path.

## Deploy
1. `npx wrangler whoami` (if not logged in: `npx wrangler login`)
2. `npx wrangler deploy`
3. `npx wrangler secret put APP_PIN`
4. `openssl rand -hex 16`, then `npx wrangler secret put MCP_SECRET` with that value
5. Connector URL: `https://motorhome-mcp.<workers-subdomain>.workers.dev/mcp/<MCP_SECRET>`. The subdomain is printed by `wrangler deploy`.

## Verify
- `curl -s -X POST <URL> -H 'content-type: application/json' -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'`: lists 4 tools.
- `tools/call` with `get_status`: returns device lines. A PIN error means `APP_PIN` is wrong.
- A wrong path returns 404 (expected).

## Finish
Give Brad the connector URL so he can add it as a custom connector in Claude. Remind him it's private: anyone with the URL can control the devices.
