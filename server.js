// ClipForge backend: downloads a video link with yt-dlp and serves it back to the page.
const express = require("express");
const cors = require("cors");
const { execFile } = require("child_process");
const fs = require("fs");
const path = require("path");
const os = require("os");
const crypto = require("crypto");

const PORT = process.env.PORT || 3000;
const DIR = path.join(os.tmpdir(), "clipforge");
const MAX_MB = parseInt(process.env.MAX_MB || "700", 10); // max download size
const KEEP_MIN = parseInt(process.env.KEEP_MIN || "60", 10); // delete files after N minutes
const MAX_HEIGHT = parseInt(process.env.MAX_HEIGHT || "720", 10);
const COOKIES = process.env.COOKIES_FILE; // optional cookies.txt for age/login-locked videos
fs.mkdirSync(DIR, { recursive: true });

const app = express();
app.use(cors());
app.use(express.json());

// tiny rate limit: 20 requests / 10 min / IP
const hits = new Map();
app.use("/api", (req, res, next) => {
  const k = req.ip, now = Date.now(), a = (hits.get(k) || []).filter(t => now - t < 600000);
  if (a.length > 20) return res.status(429).json({ error: "Too many requests. Wait a few minutes." });
  a.push(now); hits.set(k, a); next();
});

const run = (cmd, args, timeout = 600000) => new Promise((resolve, reject) =>
  execFile(cmd, args, { timeout, maxBuffer: 50 * 1024 * 1024 }, (e, out, err) => e ? reject(new Error(err || e.message)) : resolve(out))
);

const validUrl = u => { try { const x = new URL(u); return x.protocol === "http:" || x.protocol === "https:"; } catch { return false; } };
const sec = s => { s = Math.max(0, Number(s) || 0); return s; };

app.get("/", (_, r) => r.send("ClipForge server is running."));
app.get("/health", (_, r) => r.json({ ok: true }));

// 1) Resolve: download the video and return a playable link.
app.get("/api/resolve", async (req, res) => {
  const url = String(req.query.url || "");
  if (!validUrl(url)) return res.status(400).json({ error: "Invalid link" });
  const id = crypto.createHash("sha1").update(url + (req.query.start || "") + (req.query.end || "")).digest("hex").slice(0, 16);
  const out = path.join(DIR, id + ".mp4");
  try {
    if (!fs.existsSync(out)) {
      // --- YOUTUBE FIX START ---
      // YouTube now blocks normal yt-dlp. So we force android + web client + chrome impersonate.
      // This makes YouTube work like TikTok / 【entity-Facebook¦canonical_name=Facebook】 / 【entity-Instagram¦canonical_name=Instagram】.
      const isYouTube = /youtube\.com|youtu\.be|music\.youtube\.com/i.test(url);
      const args = ["--no-playlist", "--no-warnings", "--max-filesize", MAX_MB + "M",
        "--impersonate", "chrome",
        "--force-ipv4", "--retries", "3", "--fragment-retries", "3",
        "--no-check-certificates", "--geo-bypass",
        "-f", `bv*[height<=${MAX_HEIGHT}][ext=mp4]/ba[ext=m4a]/b[height<=${MAX_HEIGHT}][ext=mp4]/b[height<=${MAX_HEIGHT}]/best`,
        "--merge-output-format", "mp4", "-o", out];

      if (isYouTube) {
        args.push("--extractor-args", "youtube:player_client=android,web");
        args.push("--extractor-args", "youtube:player_skip=configs,webpage");
      }
      // --- YOUTUBE FIX END ---

      if (COOKIES && fs.existsSync(COOKIES)) args.push("--cookies", COOKIES);
      if (req.query.start && req.query.end) args.push("--download-sections", `*${sec(req.query.start)}-${sec(req.query.end)}`);
      if (req.query.live === "1") args.push("--live-from-start");
      args.push(url);
      await run("yt-dlp", args);
    }
    const base = (process.env.PUBLIC_URL || `${req.protocol}://${req.get("host")}`).replace(/\/$/, "");
    res.json({ stream: `${base}/media/${id}.mp4`, id });
  } catch (e) {
    console.error(e.message);
    const m = e.message.toLowerCase(), host = (() => { try { return new URL(url).hostname; } catch { return ""; } })();
    let msg = "Could not download this link (private, region-locked, blocked or too large).";
    if (/login|log in|sign in|cookies|rate-limit|empty media|authentication/.test(m))
      msg = /instagram|facebook|fb\.watch/.test(host)
        ? "Instagram/Facebook need a logged-in cookies.txt on the server (see README, step COOKIES). Public Reels/videos work without it."
        : "This site wants a login or is blocking the server. Add cookies.txt (see README) or run the server on your own VPS.";
    else if (/private|unavailable|not available|not available in/.test(m)) msg = "This video is private, deleted or not available in the server country.";
    else if (/larger than|max-filesize/.test(m)) msg = "Video is too large. Use a shorter video or raise MAX_MB.";
    res.status(502).json({ error: msg, detail: e.message });
  }
});

// 2) Serve downloaded files (supports seeking via Range, CORS enabled).
app.get("/media/:name", (req, res) => {
  const f = path.join(DIR, path.basename(req.params.name));
  if (!/^[a-f0-9-]+\.mp4$/.test(path.basename(f)) || !fs.existsSync(f)) return res.sendStatus(404);
  res.set("Cross-Origin-Resource-Policy", "cross-origin");
  res.sendFile(f);
});

// 3) AI captions via OpenAI 【entity-Whisper¦canonical_name=Whisper】 API (set OPENAI_API_KEY). Returns lines like `2.5 Hello`.
app.post("/api/transcribe", async (req, res) => {
  if (!process.env.OPENAI_API_KEY) return res.status(501).json({ error: "Set OPENAI_API_KEY on the server to enable AI captions." });
  const name = path.basename(String(req.body.src || "").split("?")[0]);
  const f = path.join(DIR, name);
  if (!/^[a-f0-9-]+\.mp4$/.test(name) || !fs.existsSync(f)) return res.status(400).json({ error: "Load the video through the backend first, then request captions." });
  const s = sec(req.body.start), e = sec(req.body.end);
  if (e - s > 300) return res.status(400).json({ error: "Max 5 minutes for captions." });
  try {
    await run("ffmpeg", ["-y", "-ss", String(s), "-to", String(e), "-i", f, "-vn", "-ac", "1", "-ar", "16000", "-b:a", "32k", f + ".mp3"]);
    const fd = new FormData();
    fd.append("file", new Blob([fs.readFileSync(f + ".mp3")]), "a.mp3");
    fd.append("model", "whisper-1"); fd.append("response_format", "verbose_json");
    const r = await fetch("https://api.openai.com/v1/audio/transcriptions", { method: "POST", headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}` }, body: fd });
    if (!r.ok) throw new Error("Whisper error: " + (await r.text()).slice(0, 200));
    const j = await r.json();
    res.json({ lines: (j.segments || []).map(g => `${g.start.toFixed(1)} ${g.text.trim()}`) });
  } catch (err) { res.status(502).json({ error: err.message }); }
  finally { fs.rm(f + ".mp3", () => {}); }
});

// cleanup old files
setInterval(() => fs.readdir(DIR, (e, fl) => (fl || []).forEach(n => {
  const p = path.join(DIR, n); fs.stat(p, (e2, st) => { if (st && Date.now() - st.mtimeMs > KEEP_MIN * 60000) fs.rm(p, () => {}); });
})), 60000);

app.listen(PORT, () => console.log("ClipForge server on port " + PORT));
