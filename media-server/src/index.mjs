import { createServer } from "node:http";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, rm, stat } from "node:fs/promises";
import { existsSync } from "node:fs";
import { spawn } from "node:child_process";
import { dirname, join, normalize, resolve } from "node:path";

const configPath = process.env.RTSP_MEDIA_CONFIG || resolve(process.cwd(), "config.json");
if (!existsSync(configPath)) {
  console.error(`Configuration file not found: ${configPath}`);
  process.exit(1);
}

const config = JSON.parse(await readFile(configPath, "utf8"));
validateConfig(config);

const streams = new Map();
let shuttingDown = false;

function validateConfig(value) {
  const required = ["server", "security", "cors", "storage", "streams", "hls", "logging"];
  for (const key of required) {
    if (!value[key]) throw new Error(`Missing configuration section: ${key}`);
  }
  if (!value.security.apiKey || value.security.apiKey.includes("replace-with")) {
    throw new Error("security.apiKey must be replaced before starting the media server");
  }
  if (!value.server.publicBaseUrl?.startsWith("https://")) {
    throw new Error("server.publicBaseUrl must be an HTTPS URL");
  }
}

function log(level, event, details = {}) {
  const permitted = ["debug", "info", "warn", "error"];
  if (permitted.indexOf(level) < permitted.indexOf(config.logging.level ?? "info")) return;
  console.log(JSON.stringify({ time: new Date().toISOString(), level, event, ...details }));
}

function safeStreamId(id) {
  return typeof id === "string" && /^[a-zA-Z0-9_-]{1,64}$/.test(id);
}

function constantTimeMatch(input, secret) {
  const inputHash = createHash("sha256").update(input ?? "").digest();
  const secretHash = createHash("sha256").update(secret).digest();
  return timingSafeEqual(inputHash, secretHash);
}

function getHeader(req, name) {
  const value = req.headers[name];
  return Array.isArray(value) ? value[0] : value;
}

function isApiAuthorized(req) {
  const auth = getHeader(req, "authorization") ?? "";
  return auth.startsWith("Bearer ") && constantTimeMatch(auth.slice(7), config.security.apiKey);
}

function applyHlsCors(req, res) {
  const origin = getHeader(req, "origin");
  if (origin && config.cors.allowedOrigins.includes(origin)) {
    res.setHeader("access-control-allow-origin", origin);
    res.setHeader("vary", "Origin");
  }
}

function json(res, status, data) {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
  res.end(JSON.stringify(data));
}

function now() {
  return Date.now();
}

function publicManifestUrl(id, token) {
  return `${config.server.publicBaseUrl.replace(/\/$/, "")}/hls/${id}/index.m3u8?token=${encodeURIComponent(token)}`;
}

function getStatus(stream) {
  return {
    id: stream.id,
    status: stream.status,
    startedAt: stream.startedAt ?? null,
    updatedAt: stream.updatedAt,
    error: stream.error ?? null,
    manifestUrl: stream.status === "live" ? publicManifestUrl(stream.id, stream.playbackToken) : null,
  };
}

function recordLog(stream, line) {
  if (!line) return;
  const sanitized = line.replaceAll(stream.sourceUrl, "[redacted-source]");
  stream.logs.push(sanitized);
  const retain = config.logging.retainProcessLogLines ?? 80;
  if (stream.logs.length > retain) stream.logs.splice(0, stream.logs.length - retain);
}

async function startStream({ id, sourceUrl, playbackToken }) {
  if (!safeStreamId(id)) throw new Error("Invalid stream id");
  if (!sourceUrl?.startsWith("rtsp://") && !sourceUrl?.startsWith("rtsps://")) {
    throw new Error("Only rtsp:// and rtsps:// source URLs are supported");
  }
  if (typeof playbackToken !== "string" || playbackToken.length < 24) {
    throw new Error("A strong playback token is required");
  }
  const existing = streams.get(id);
  if (existing && ["connecting", "live"].includes(existing.status)) return getStatus(existing);
  if (!existing && streams.size >= config.streams.maxConcurrent) {
    throw new Error("Configured concurrent stream limit reached");
  }
  if (existing) await stopStream(id, "restart");

  const outputDir = join(config.storage.hlsRoot, id);
  await rm(outputDir, { recursive: true, force: true });
  await mkdir(outputDir, { recursive: true, mode: 0o750 });

  const stream = {
    id,
    sourceUrl,
    playbackToken,
    outputDir,
    status: "connecting",
    startedAt: now(),
    updatedAt: now(),
    error: null,
    logs: [],
    process: null,
    intentionalStop: false,
    timeout: null,
  };
  streams.set(id, stream);

  const audioArgs = config.hls.audioEnabled
    ? ["-map", "0:a?", "-c:a", "aac", "-b:a", "96k"]
    : ["-an"];
  const args = [
    "-hide_banner", "-nostdin", "-loglevel", "warning",
    "-rtsp_transport", "tcp",
    "-rw_timeout", String(config.streams.connectionTimeoutMs * 1000),
    "-i", sourceUrl,
    "-map", "0:v:0",
    "-c:v", config.hls.videoCodec,
    "-preset", config.hls.preset,
    "-tune", "zerolatency",
    "-crf", String(config.hls.crf),
    "-pix_fmt", "yuv420p",
    "-f", "hls",
    "-hls_time", String(config.hls.segmentSeconds),
    "-hls_list_size", String(config.hls.playlistSize),
    "-hls_delete_threshold", String(config.hls.deleteThreshold),
    "-hls_flags", "delete_segments+append_list+independent_segments",
    "-hls_segment_filename", join(outputDir, "%06d.ts"),
    ...audioArgs,
    join(outputDir, "index.m3u8"),
  ];

  stream.process = spawn("ffmpeg", args, { stdio: ["ignore", "ignore", "pipe"] });
  stream.process.stderr.setEncoding("utf8");
  stream.process.stderr.on("data", line => recordLog(stream, line.trim()));
  stream.process.once("error", error => {
    stream.error = error.message;
    stream.status = "error";
    stream.updatedAt = now();
    log("error", "ffmpeg_spawn_error", { id, error: error.message });
  });
  stream.process.once("exit", (code, signal) => handleProcessExit(stream, code, signal));

  stream.timeout = setTimeout(() => {
    if (stream.status === "connecting") {
      stream.error = "Timed out while connecting to camera";
      stream.status = "error";
      stream.updatedAt = now();
      stream.process?.kill("SIGTERM");
    }
  }, config.streams.connectionTimeoutMs);

  watchForManifest(stream);
  log("info", "stream_start_requested", { id });
  return getStatus(stream);
}

async function watchForManifest(stream) {
  const manifest = join(stream.outputDir, "index.m3u8");
  const expiresAt = now() + config.streams.connectionTimeoutMs;
  while (!shuttingDown && stream.status === "connecting" && now() < expiresAt) {
    if (existsSync(manifest)) {
      const manifestInfo = await stat(manifest);
      if (manifestInfo.size > 0) {
        clearTimeout(stream.timeout);
        stream.status = "live";
        stream.updatedAt = now();
        log("info", "stream_live", { id: stream.id });
        return;
      }
    }
    await new Promise(resolve => setTimeout(resolve, 250));
  }
}

function handleProcessExit(stream, code, signal) {
  clearTimeout(stream.timeout);
  stream.process = null;
  stream.updatedAt = now();
  if (stream.intentionalStop || shuttingDown) {
    stream.status = "idle";
    log("info", "stream_stopped", { id: stream.id, code, signal });
    return;
  }
  stream.status = "error";
  stream.error = `ffmpeg exited${code !== null ? ` with code ${code}` : ""}${signal ? ` (${signal})` : ""}`;
  log("warn", "stream_exited", { id: stream.id, code, signal });
  if (config.streams.restartOnFailure && !shuttingDown) {
    setTimeout(() => {
      if (streams.get(stream.id) === stream && stream.status === "error") {
        startStream({ id: stream.id, sourceUrl: stream.sourceUrl, playbackToken: stream.playbackToken }).catch(error => {
          stream.error = error.message;
          stream.updatedAt = now();
        });
      }
    }, config.streams.restartDelayMs);
  }
}

async function stopStream(id, reason = "requested") {
  const stream = streams.get(id);
  if (!stream) return { id, status: "idle", startedAt: null, updatedAt: now(), error: null, manifestUrl: null };
  stream.intentionalStop = true;
  clearTimeout(stream.timeout);
  if (stream.process && !stream.process.killed) stream.process.kill("SIGTERM");
  stream.status = "idle";
  stream.updatedAt = now();
  await rm(stream.outputDir, { recursive: true, force: true });
  streams.delete(id);
  log("info", "stream_stop_requested", { id, reason });
  return { id, status: "idle", startedAt: null, updatedAt: now(), error: null, manifestUrl: null };
}

async function readBody(req) {
  let body = "";
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 50_000) throw new Error("Request body exceeds maximum size");
  }
  return body ? JSON.parse(body) : {};
}

function safeOutputPath(id, file) {
  if (!safeStreamId(id) || !/^(index\.m3u8|\d{6}\.ts)$/.test(file)) return null;
  const path = normalize(join(config.storage.hlsRoot, id, file));
  const root = resolve(config.storage.hlsRoot) + "/";
  return resolve(path).startsWith(root) ? path : null;
}

async function serveHls(req, res, url) {
  const [, , id, file] = url.pathname.split("/");
  const stream = streams.get(id);
  if (!stream || !constantTimeMatch(url.searchParams.get("token") ?? "", stream.playbackToken)) {
    json(res, 404, { error: "Stream not found" });
    return;
  }
  const path = safeOutputPath(id, file);
  if (!path || !existsSync(path)) {
    json(res, 404, { error: "Segment not found" });
    return;
  }
  const data = await readFile(path);
  applyHlsCors(req, res);
  if (file === "index.m3u8") {
    const token = encodeURIComponent(stream.playbackToken);
    const playlist = data.toString("utf8").replace(/^(\d{6}\.ts)$/gm, `$1?token=${token}`);
    res.writeHead(200, { "content-type": "application/vnd.apple.mpegurl", "cache-control": "no-store" });
    res.end(playlist);
    return;
  }
  res.writeHead(200, { "content-type": "video/mp2t", "cache-control": "private, max-age=30" });
  res.end(data);
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", `http://${getHeader(req, "host") ?? "localhost"}`);
  try {
    if (req.method === "GET" && url.pathname === "/health") {
      json(res, 200, { status: "ok", activeStreams: streams.size });
      return;
    }
    if (req.method === "GET" && url.pathname.startsWith("/hls/")) {
      await serveHls(req, res, url);
      return;
    }
    if (!url.pathname.startsWith("/v1/") || !isApiAuthorized(req)) {
      json(res, 401, { error: "Unauthorized" });
      return;
    }
    const streamMatch = url.pathname.match(/^\/v1\/streams\/([a-zA-Z0-9_-]{1,64})$/);
    if (req.method === "POST" && url.pathname === "/v1/streams") {
      const body = await readBody(req);
      json(res, 202, await startStream(body));
      return;
    }
    if (streamMatch && req.method === "GET") {
      const stream = streams.get(streamMatch[1]);
      json(res, 200, stream ? getStatus(stream) : { id: streamMatch[1], status: "idle", updatedAt: now(), error: null, manifestUrl: null });
      return;
    }
    if (streamMatch && req.method === "DELETE") {
      json(res, 200, await stopStream(streamMatch[1]));
      return;
    }
    json(res, 404, { error: "Not found" });
  } catch (error) {
    log("error", "request_failed", { method: req.method, path: url.pathname, error: error instanceof Error ? error.message : "Unknown error" });
    json(res, 500, { error: "Media server request failed" });
  }
});

server.listen(config.server.port, config.server.host, () => {
  log("info", "media_server_started", { host: config.server.host, port: config.server.port });
});

async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  log("info", "shutdown_started", { signal });
  await Promise.all([...streams.keys()].map(id => stopStream(id, "shutdown")));
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 5000).unref();
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
