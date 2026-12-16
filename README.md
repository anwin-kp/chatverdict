# ⚖️ ChatVerdict

Free, open-source chat analyser. Upload a WhatsApp, Telegram or Instagram export and get:

- **The numbers**: who texts more, who starts conversations, reply times, double texts, late-night texts, emojis, favourite words and a rough "effort score"
- **What changed**: messages per month per person, and when you talk
- **Signals & streaks**: laughs, affection, apologies, thank-yous, good mornings and good nights per person (English, Manglish and Hinglish spellings), best daily streak, longest silence and who broke it, and a weekday × hour heatmap
- **Leaderboard**: awards worked out straight from the numbers (Chatterbox, Speed replier, Night owl, Says sorry most…). An award is only given for a clear lead
- **Reply-o-meter & vibe over time**: how fast each person replies, and laughter/affection per month
- **Compatibility score & texting style** in the AI report
- **Installable app**: works offline. On Android, WhatsApp → Export chat → share straight to ChatVerdict
- **Report language**: English, Manglish, Malayalam, Hinglish, Hindi, Tamil, Tanglish, Kannada, Telugu, Arabic, Spanish (quotes stay in their original language)
- **Live progress**: Gemini responses stream in, so the progress bar shows the verdict actually being written
- **Time ranges**: look at all time or just the last year, 6, 3 or 1 month
- **Ask the Judge**: follow-up questions about the chat, answered from the messages and the numbers
- **Share**: a 1080×1920 story card for Instagram/WhatsApp status, the full report as an image, text, Markdown or PDF
- **History (opt-in)**: keep past verdicts on your device
- **The verdict**: an AI report on who cares more, how things changed, an archetype and green/red flags for each person, the best moment, a prediction and a final verdict

It's a static site. There's no backend, so everything runs in the browser:

- Parsing and stats run on the user's device.
- The AI part uses the **user's own API key** (Gemini, OpenRouter, OpenAI, Claude, or any OpenAI-compatible endpoint). The chat goes straight from the browser to that provider.
- Optionally, names are replaced with "Person A/B…" before sending and swapped back in the report.

Hosting costs nothing, and you never handle anyone's chats or keys.

## How it stays accurate

- **The whole chat is read.** Short chats go to the model in full. Long chats are split into parts, each part is summarised (with exact key quotes), and the verdict is written from all the notes plus the most recent messages verbatim.
- **Numbers are ground truth.** Per-person and phase-by-phase stats are computed exactly in the browser and given to the model, which must not contradict them. The report shows "The Judge says" next to "The numbers say".
- **Quotes are fact-checked.** Every quote the AI cites is matched against the real messages (exact, stitched or ≥85% word match). Quotes it can't find are removed, and the rest are shown with ✓ verified, the real sender and the date.
- **Names are hidden properly.** With "Hide names" on, names are replaced everywhere, including inside messages ("@Rahul", "Rahul are you coming?"), so the AI never mistakes one person for two.
- **Robust calls.** Rate limits and server errors are retried with backoff, broken JSON is repaired automatically, and a run can be cancelled.

## Run locally

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # parser + stats tests
npm run build    # outputs dist/
```

## Deploy to GitHub Pages

1. Create a repo (e.g. `chatverdict`) and push this folder to `main`.
2. In the repo, go to **Settings → Pages → Build and deployment → Source** and choose **GitHub Actions**.
3. Push. The workflow in `.github/workflows/deploy.yml` runs the tests, builds and deploys to
   `https://<your-username>.github.io/chatverdict/`.

**Custom domain:** add `public/CNAME` with your domain and change `BASE_PATH` in the workflow to `/`.

## Free mode (visitors don't need a key)

You can let visitors use the site without their own key:

- **Quick:** add a repository secret `GEMINI_API_KEY` (Settings → Secrets and variables → Actions) and re-run the deploy. The key is built into the site. Anyone can extract it from the JavaScript, so use a key from a Google project **with no billing enabled** (abuse can then only use up free quota) and restrict it in Google Cloud Console → Credentials to **HTTP referrer `https://anwin-kp.github.io/*`** and **API: Generative Language API**.
- **Safer:** deploy the Cloudflare Worker in [`worker/`](worker/README.md), which keeps the key server-side and rate-limits per visitor, then set the repo variable `PROXY_URL`.
- Free mode picks the fastest live Flash-Lite model by default (about 500 free requests a day, versus about 20 on full Flash). A repo variable `GEMINI_MODEL` overrides it. If that model is busy or unavailable, the app falls back to other live Gemini models automatically.

A visitor's own key in Settings always takes priority over free mode.

## Getting a free AI key

- **Google Gemini**: create a key at https://aistudio.google.com/apikey. The free tier is rate-limited, and on the free tier Google may use prompts to improve its products, so tell your users.
- **OpenRouter**: https://openrouter.ai/keys. Some models are free (IDs ending in `:free`). Use **Load models** in Settings to see the current list.

Model names change over time. Settings has a **Load models** button that fetches the live list from the provider, so the app doesn't break when defaults are retired.

## Supported exports

| Source | Format |
| --- | --- |
| WhatsApp Android | `.txt` (`31/12/23, 9:15 pm - Name: msg`) — 12h/24h, any date order |
| WhatsApp iPhone | `.zip` or `_chat.txt` (`[31/12/2023, 21:15:32] Name: msg`) |
| Telegram Desktop | `result.json` (Export chat history → JSON) |
| Instagram / Messenger | `message_1.json` … (Download your information → JSON), several files at once |

The date order (DMY/MDY/YMD) is detected automatically. Multi-line messages, media placeholders, deleted and edited messages, and system notices are handled.

## Project structure

```
src/
  lib/parser.js     WhatsApp export → messages
  lib/parsers.js    format detection + Telegram / Instagram / Messenger
  lib/worker.js     parsing + stats in a Web Worker
  lib/verify.js     quote fact-checking and name matching
  lib/stats.js      all metrics (pure JS, unit-tested)
  lib/sample.js     fits long chats into the AI context by sampling windows across the timeline
  lib/ai.js         prompts, full-chat / multi-part pipeline, retries, providers (BYOK)
  lib/loadFile.js   .txt / .zip reading (JSZip)
  components/       Upload, StatsView, Settings, ReportView
test/               node:test unit tests
```

## Roadmap ideas

- iMessage export support
- Group-chat awards (the ghost, the hype person, the night owl…)
- Optional free tier via a Cloudflare Worker proxy holding your own Gemini key

## Quality

Lighthouse (mobile): Performance 100 · Accessibility 100 · Best practices 100 · SEO 100. The home, stats, settings and report screens show 0 axe-core accessibility violations.

## Security & privacy

- No backend, no analytics, no cookies. Parsing runs in a Web Worker on the device.
- A strict Content-Security-Policy is added to production builds (scripts only from the site itself).
- Chats go only to the AI provider in use. In free mode that is Google Gemini's free tier, where Google may use inputs to improve its products. The UI says this.
- Messages are treated as data: the prompt tells the model to ignore instructions inside the chat.

## Privacy & ethics

Chats contain other people's messages. The app reminds users to ask before analysing a shared chat. The prompt tells the AI not to diagnose people or joke about protected traits, and to drop the jokes if the chat shows signs of abuse.

## License

MIT
