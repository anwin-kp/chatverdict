# ⚖️ ChatVerdict

Free, open-source chat analyser. Upload a WhatsApp export and get:

- **The numbers**: who texts more, who starts conversations, reply times, double texts, late-night texts, emojis, favourite words and a rough "effort score"
- **What changed**: messages per month per person, and when you talk
- **The verdict**: an AI report on who cares more, how things changed, an archetype and green/red flags for each person, the best moment, a prediction and a final verdict

It's a static site. There's no backend, so everything runs in the browser:

- Parsing and stats run on the user's device.
- The AI part uses the **user's own API key** (Gemini, OpenRouter, OpenAI, Claude, or any OpenAI-compatible endpoint). The chat goes straight from the browser to that provider.
- Optionally, names are replaced with "Person A/B…" before sending and swapped back in the report.

Hosting costs nothing, and you never handle anyone's chats or keys.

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

## Getting a free AI key

- **Google Gemini**: create a key at https://aistudio.google.com/apikey. The free tier is rate-limited, and on the free tier Google may use prompts to improve its products, so tell your users.
- **OpenRouter**: https://openrouter.ai/keys. Some models are free (IDs ending in `:free`). Use **Load models** in Settings to see the current list.

Model names change over time. Settings has a **Load models** button that fetches the live list from the provider, so the app doesn't break when defaults are retired.

## Supported exports

| Source | Format |
| --- | --- |
| WhatsApp Android | `.txt` (`31/12/23, 9:15 pm - Name: msg`) — 12h/24h, any date order |
| WhatsApp iPhone | `.zip` or `_chat.txt` (`[31/12/2023, 21:15:32] Name: msg`) |

The date order (DMY/MDY/YMD) is detected automatically. Multi-line messages, media placeholders, deleted and edited messages, and system notices are handled.

## Project structure

```
src/
  lib/parser.js     WhatsApp export → messages
  lib/stats.js      all metrics (pure JS, unit-tested)
  lib/sample.js     fits long chats into the AI context by sampling windows across the timeline
  lib/ai.js         prompt, providers (BYOK), model listing, JSON parsing
  lib/loadFile.js   .txt / .zip reading (JSZip)
  components/       Upload, StatsView, Settings, ReportView
test/               node:test unit tests
```

## Roadmap ideas

- iMessage, Telegram (JSON export) and Instagram (JSON) parsers
- Share the report as an image (html-to-image)
- Group-chat awards (the ghost, the hype person, the night owl…)
- Optional free tier via a Cloudflare Worker proxy holding your own Gemini key

## Privacy & ethics

Chats contain other people's messages. The app reminds users to ask before analysing a shared chat. The prompt tells the AI not to diagnose people or joke about protected traits, and to drop the jokes if the chat shows signs of abuse.

## License

MIT
