# Optional: hide the shared key with a Cloudflare Worker (free)

With the GitHub-secret setup, the shared key is baked into the public JavaScript, so anyone can copy it.
This Worker keeps the key on Cloudflare instead and adds per-IP rate limiting.

1. Sign in at https://dash.cloudflare.com → **Workers & Pages** → **Create** → **Create Worker** → name it `chatverdict-proxy` → **Deploy**.
2. **Edit code**, replace everything with `proxy.js` from this folder, then **Deploy**.
3. Go to **Settings → Variables and Secrets** → **Add** → type **Secret**, name `GEMINI_API_KEY`, value = your key → **Deploy**.
4. Copy the Worker URL (e.g. `https://chatverdict-proxy.<you>.workers.dev`).
5. In the GitHub repo, go to **Settings → Secrets and variables → Actions → Variables** → **New variable** `PROXY_URL` = that URL.
6. **Delete the `GEMINI_API_KEY` repository secret** so the key is no longer built into the site, then re-run the deploy workflow.

If `PROXY_URL` is set, the site uses the Worker. Each visitor gets 12 requests per 10 minutes. Change `LIMIT` in `proxy.js` if you need more.
