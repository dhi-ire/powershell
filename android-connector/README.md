# Android custom connector

A small MCP server that runs **on your Android phone** (in Termux) and gives Claude
tools for it: device info, battery, location, clipboard, notifications, text-to-speech,
open a URL, and read files from your phone's shared storage. No dependencies.

## Tools

| Tool | What it does | Needs Termux:API |
|---|---|---|
| `get_device_info` | model, Android version, memory, uptime | no |
| `get_battery` | level, charging, temperature | yes |
| `get_location` | last known location | yes |
| `get_clipboard` / `set_clipboard` | read / write clipboard text | yes |
| `send_notification` | show a notification | yes |
| `speak` | text-to-speech | yes |
| `open_url` | open an http(s) link in the browser | yes |
| `list_files` / `read_file` | files under `FILE_ROOT` only | no |

## 1. Install on the phone

1. Install **Termux** and **Termux:API** from F-Droid (the Play Store builds are outdated).
2. In Termux:
   ```bash
   pkg update && pkg install -y nodejs termux-api
   termux-setup-storage        # allow access to shared storage (for list_files/read_file)
   ```
3. Copy `server.mjs` to the phone (for example with `git clone` of this repo, or send the file).
4. Create a secret token and start the server:
   ```bash
   export MCP_TOKEN="$(head -c 32 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c 40)"
   echo "$MCP_TOKEN"            # save this, you will paste it into Claude
   node server.mjs
   ```
   It listens on `127.0.0.1:8787/mcp` only.

## 2. Make it reachable over HTTPS

Claude's custom connectors need a public HTTPS URL. Easiest option is a Cloudflare quick tunnel
running in Termux (no account needed, URL changes each run):

```bash
pkg install -y cloudflared
cloudflared tunnel --url http://127.0.0.1:8787
```

It prints a URL like `https://something-random.trycloudflare.com`. Your connector URL is that plus `/mcp`.

For a fixed URL, create a named Cloudflare tunnel on a domain you own instead.

## 3. Add it to Claude

In claude.ai: **Settings → Connectors → Add custom connector**

- **Name:** Android phone
- **URL:** `https://<your-tunnel>/mcp`
- **Authentication:** Bearer token / custom header `Authorization: Bearer <MCP_TOKEN>`
  (if the form has no header option, the token must be set in the connector's auth field)

Then start a chat and enable the connector.

## Security notes

- Anyone with the URL and token can read the battery, location, clipboard and files under `FILE_ROOT`. Keep the token secret and rotate it if it leaks.
- `FILE_ROOT` defaults to `~/storage/shared`. Set it narrower if you like: `FILE_ROOT=~/storage/shared/Documents node server.mjs`.
- Stop the server (`Ctrl+C`) and the tunnel when you are not using them.
- The server refuses requests without the bearer token and has no shell access.

## Test locally (from any machine)

```bash
curl -s -X POST http://127.0.0.1:8787/mcp \
  -H "Authorization: Bearer $MCP_TOKEN" -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
```
