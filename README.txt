CLIPFORGE SERVER (backend)
===========================
What it does: opens YouTube / TikTok / Instagram / Facebook / X links (yt-dlp),
hands the video to your ClipForge page, and (optional) makes AI captions.

OPTION A - Render.com (easiest, no coding)
 1. Put this folder on GitHub (new repo, upload these files).
 2. render.com -> New -> Web Service -> pick the repo -> Runtime: Docker -> Create.
 3. Copy the URL Render gives you (https://xxxx.onrender.com).
 4. Open ClipForge -> Output panel -> "Backend URL" -> paste it.
 Free plan sleeps when idle; first load takes ~1 minute.

OPTION B - Your own PC (most reliable for YouTube)
 1. Install Docker Desktop.
 2. In this folder:  docker build -t clipforge-server .
                     docker run -p 3000:3000 clipforge-server
 3. Backend URL = http://localhost:3000  (works on that PC only;
    for phone/others use a VPS or a Cloudflare Tunnel).

OPTIONAL SETTINGS (environment variables)
 OPENAI_API_KEY  enables AI captions (Whisper)
 MAX_HEIGHT      max video height, default 720
 MAX_MB          max download size, default 700
 COOKIES_FILE    path to cookies.txt for login/age-locked videos
 PUBLIC_URL      set to your server's https URL if links come back as http

IMPORTANT
 * YouTube often blocks cloud-server IPs (Render, etc.). If it says "sign in"
   or "blocked", run the server on your own PC/VPS or add COOKIES_FILE.
 * Keep yt-dlp updated: redeploy now and then.
 * Only clip content you own or have permission to use.

SUPPORTED SITES (all through the same server)
 TikTok, Instagram, Facebook, X/Twitter, Vimeo, Twitch, Dailymotion, Reddit,
 YouTube and 1000+ more (anything yt-dlp supports).

COOKIES (needed for most Instagram/Facebook links, and for blocked YouTube)
 1. In Chrome on a PC, log in to the site and install the extension
    "Get cookies.txt LOCALLY". Export cookies.txt.
 2. Put cookies.txt next to server.js (Render: use a Secret File named cookies.txt).
 3. Set environment variable  COOKIES_FILE=/app/cookies.txt  (Render secret file: /etc/secrets/cookies.txt)
 Use a spare account, not your main one.
