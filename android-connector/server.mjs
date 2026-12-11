// Android MCP connector: runs inside Termux on your phone and exposes a few
// phone tools to Claude over MCP (Streamable HTTP, JSON responses).
// No dependencies. Requires Node.js (pkg install nodejs) and Termux:API.
import http from "node:http";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { readFile, readdir, stat } from "node:fs/promises";
import path from "node:path";
import os from "node:os";

const run = promisify(execFile);
const PORT = Number(process.env.PORT || 8787);
const TOKEN = process.env.MCP_TOKEN || "";
const FILE_ROOT = path.resolve(process.env.FILE_ROOT || path.join(os.homedir(), "storage", "shared"));
const PROTOCOL = "2025-03-26";

if (!TOKEN || TOKEN.length < 24) {
  console.error("Set MCP_TOKEN to a random string of at least 24 characters.");
  process.exit(1);
}

async function termux(cmd, args = []) {
  const { stdout } = await run(cmd, args, { timeout: 15000, maxBuffer: 4 * 1024 * 1024 });
  return stdout;
}

function safePath(rel = ".") {
  const full = path.resolve(FILE_ROOT, rel);
  if (full !== FILE_ROOT && !full.startsWith(FILE_ROOT + path.sep)) {
    throw new Error("Path is outside the allowed folder");
  }
  return full;
}

const tools = {
  get_device_info: {
    description: "Basic device info: model, Android version, uptime, load.",
    inputSchema: { type: "object", properties: {} },
    handler: async () => ({
      platform: os.platform(),
      arch: os.arch(),
      hostname: os.hostname(),
      uptime_seconds: Math.round(os.uptime()),
      load_average: os.loadavg(),
      memory_free_mb: Math.round(os.freemem() / 1048576),
      memory_total_mb: Math.round(os.totalmem() / 1048576),
      model: await termux("getprop", ["ro.product.model"]).then(s => s.trim()).catch(() => "unknown"),
      android_version: await termux("getprop", ["ro.build.version.release"]).then(s => s.trim()).catch(() => "unknown"),
    }),
  },
  get_battery: {
    description: "Battery level, charging state and temperature (needs Termux:API).",
    inputSchema: { type: "object", properties: {} },
    handler: async () => JSON.parse(await termux("termux-battery-status")),
  },
  get_location: {
    description: "Last known GPS/network location (needs Termux:API and location permission).",
    inputSchema: { type: "object", properties: { provider: { type: "string", enum: ["gps", "network", "passive", "last"] } } },
    handler: async ({ provider = "last" } = {}) => JSON.parse(await termux("termux-location", ["-p", provider])),
  },
  get_clipboard: {
    description: "Read the phone clipboard text (needs Termux:API).",
    inputSchema: { type: "object", properties: {} },
    handler: async () => ({ text: await termux("termux-clipboard-get") }),
  },
  set_clipboard: {
    description: "Write text to the phone clipboard (needs Termux:API).",
    inputSchema: { type: "object", properties: { text: { type: "string" } }, required: ["text"] },
    handler: async ({ text }) => {
      await new Promise((resolve, reject) => {
        const child = execFile("termux-clipboard-set", [], err => (err ? reject(err) : resolve()));
        child.stdin.end(String(text));
      });
      return { ok: true };
    },
  },
  send_notification: {
    description: "Show a notification on the phone (needs Termux:API).",
    inputSchema: {
      type: "object",
      properties: { title: { type: "string" }, content: { type: "string" } },
      required: ["title", "content"],
    },
    handler: async ({ title, content }) => {
      await termux("termux-notification", ["--title", String(title), "--content", String(content)]);
      return { ok: true };
    },
  },
  speak: {
    description: "Speak text aloud with the phone text-to-speech (needs Termux:API).",
    inputSchema: { type: "object", properties: { text: { type: "string" } }, required: ["text"] },
    handler: async ({ text }) => {
      await termux("termux-tts-speak", [String(text)]);
      return { ok: true };
    },
  },
  open_url: {
    description: "Open a http(s) URL in the phone browser (needs Termux:API).",
    inputSchema: { type: "object", properties: { url: { type: "string" } }, required: ["url"] },
    handler: async ({ url }) => {
      if (!/^https?:\/\//i.test(url)) throw new Error("Only http(s) URLs are allowed");
      await termux("termux-open-url", [url]);
      return { ok: true };
    },
  },
  list_files: {
    description: `List files in a folder inside ${FILE_ROOT}.`,
    inputSchema: { type: "object", properties: { dir: { type: "string", description: "Relative folder, default '.'" } } },
    handler: async ({ dir = "." } = {}) => {
      const entries = await readdir(safePath(dir), { withFileTypes: true });
      return entries.slice(0, 500).map(e => ({ name: e.name, type: e.isDirectory() ? "dir" : "file" }));
    },
  },
  read_file: {
    description: `Read a text file inside ${FILE_ROOT} (first 200 KB).`,
    inputSchema: { type: "object", properties: { file: { type: "string" } }, required: ["file"] },
    handler: async ({ file }) => {
      const full = safePath(file);
      const info = await stat(full);
      if (!info.isFile()) throw new Error("Not a file");
      const buf = await readFile(full);
      return { size: info.size, text: buf.subarray(0, 200 * 1024).toString("utf8") };
    },
  },
};

function toolList() {
  return Object.entries(tools).map(([name, t]) => ({
    name,
    description: t.description,
    inputSchema: t.inputSchema,
  }));
}

async function handleRpc(msg) {
  const { id, method, params } = msg;
  const reply = result => ({ jsonrpc: "2.0", id, result });
  const fail = (code, message) => ({ jsonrpc: "2.0", id, error: { code, message } });

  switch (method) {
    case "initialize":
      return reply({
        protocolVersion: PROTOCOL,
        capabilities: { tools: {} },
        serverInfo: { name: "android-connector", version: "1.0.0" },
      });
    case "ping":
      return reply({});
    case "tools/list":
      return reply({ tools: toolList() });
    case "tools/call": {
      const tool = tools[params?.name];
      if (!tool) return fail(-32602, `Unknown tool: ${params?.name}`);
      try {
        const out = await tool.handler(params.arguments || {});
        return reply({
          content: [{ type: "text", text: typeof out === "string" ? out : JSON.stringify(out, null, 2) }],
        });
      } catch (err) {
        return reply({ content: [{ type: "text", text: `Error: ${err.message}` }], isError: true });
      }
    }
    default:
      if (id === undefined) return null; // notifications
      return fail(-32601, `Method not found: ${method}`);
  }
}

function readBody(req, limit = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", c => {
      size += c.length;
      if (size > limit) reject(new Error("Body too large"));
      else chunks.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

const server = http.createServer(async (req, res) => {
  if (req.url !== "/mcp") {
    res.writeHead(404).end();
    return;
  }
  const auth = req.headers.authorization || "";
  if (auth !== `Bearer ${TOKEN}`) {
    res.writeHead(401, { "WWW-Authenticate": "Bearer" }).end();
    return;
  }
  if (req.method !== "POST") {
    res.writeHead(405, { Allow: "POST" }).end();
    return;
  }
  try {
    const body = JSON.parse(await readBody(req));
    const batch = Array.isArray(body) ? body : [body];
    const replies = (await Promise.all(batch.map(handleRpc))).filter(Boolean);
    if (replies.length === 0) {
      res.writeHead(202).end();
      return;
    }
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify(Array.isArray(body) ? replies : replies[0]));
  } catch (err) {
    res.writeHead(400, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32700, message: err.message } }));
  }
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`Android MCP connector on http://127.0.0.1:${PORT}/mcp`);
  console.log(`File root: ${FILE_ROOT}`);
});
