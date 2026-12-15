// Bring-your-own-key AI calls, made directly from the browser.
// The key never leaves the user's device except to go to the provider they picked.

import { formatDuration } from './stats.js'

export const PROVIDERS = {
  gemini: {
    label: 'Google Gemini',
    defaultModel: 'gemini-flash-latest',
    keyUrl: 'https://aistudio.google.com/apikey',
    note: 'Has a free tier — the easiest way to use ChatVerdict for free. Heads-up: on the free tier Google may use prompts to improve its products.',
  },
  openrouter: {
    label: 'OpenRouter',
    defaultModel: 'meta-llama/llama-3.3-70b-instruct:free',
    keyUrl: 'https://openrouter.ai/keys',
    note: 'One key for many models, including free ones (IDs ending in ":free"). Free models change often — use “Load models”.',
  },
  openai: {
    label: 'OpenAI',
    defaultModel: 'gpt-4.1-mini',
    keyUrl: 'https://platform.openai.com/api-keys',
    note: 'Paid, billed per use.',
  },
  anthropic: {
    label: 'Anthropic Claude',
    defaultModel: 'claude-haiku-5-5',
    keyUrl: 'https://console.anthropic.com/settings/keys',
    note: 'Paid, billed per use.',
  },
  custom: {
    label: 'Custom (OpenAI-compatible)',
    defaultModel: 'llama3.1',
    keyUrl: null,
    note: 'Any OpenAI-compatible endpoint: Groq, Together, LM Studio, Ollama (http://localhost:11434/v1)…',
  },
}

export const CHAT_TYPES = [
  'Relationship', 'Crush', 'Situationship', 'Ex', 'Best friend',
  'Friend group', 'Family', 'Long distance', 'Work',
]

export const TONES = {
  savage: 'Savage roast: brutally funny, sharp, teasing — but never cruel about looks, identity or anything someone cannot change.',
  honest: 'Honest friend: witty and direct, calls things out kindly, balanced praise and critique.',
  wholesome: 'Wholesome: warm, affectionate, celebrates the bond, gentle jokes only.',
}

const SCHEMA = `{
  "title": "punchy 3-8 word title for this chat",
  "vibe": "one-sentence summary of the dynamic",
  "who_cares_more": {
    "winner": "exact participant name, or \\"Tie\\"",
    "scores": { "<participant name>": <0-100 integer, all scores sum to 100> },
    "explanation": "2-4 sentences with concrete evidence from the chat"
  },
  "what_changed": [
    { "period": "e.g. Jan–Mar 2024", "summary": "how the dynamic looked in this phase" }
  ],
  "people": [
    {
      "name": "exact participant name",
      "archetype": "funny 2-4 word label, e.g. The Double Texter",
      "verdict": "2-3 sentence honest take on this person in this chat",
      "green_flags": ["short", "items"],
      "red_flags": ["short", "items"]
    }
  ],
  "inside_jokes": ["recurring jokes, nicknames or themes"],
  "best_moment": { "quote": "short quote from the chat (max 25 words)", "why": "why it's the best moment" },
  "prediction": "playful prediction for where this is heading",
  "final_verdict": "2-3 sentence closing verdict"
}`

export function buildPrompt({ stats, transcript, chatType, tone, focus }) {
  const statLines = stats.participants
    .map(
      (p) =>
        `- ${p.name}: ${p.messages} msgs (${Math.round(p.share * 100)}%), avg ${p.avgWords.toFixed(1)} words/msg, ` +
        `started ${p.initiations} of ${stats.sessions} conversations, median reply ${formatDuration(p.medianReplyMs)}, ` +
        `${p.doubleTexts} double-texts, ${p.questions} questions, ${p.lateNight} late-night msgs (00-05h), ` +
        `${p.emojis} emojis, ${p.deleted} deleted, effort heuristic ${p.effort}/100`
    )
    .join('\n')

  const monthly = stats.monthly
    .map((m) => `${m.month}: ${stats.participants.map((p) => `${p.name} ${m[p.name] || 0}`).join(', ')}`)
    .join('\n')

  const system = `You are "The Judge", the narrator of ChatVerdict — an app that reads a chat export and delivers an entertaining, insightful verdict on the people in it.

Tone: ${TONES[tone] || TONES.honest}

Rules:
- Base every claim on the stats and transcript. Quote or reference real moments; never invent quotes.
- Use participant names exactly as written.
- Do not diagnose mental health conditions or attachment styles, and don't comment on appearance, race, religion, gender, sexuality or disability.
- If the chat shows signs of abuse, threats, coercion or someone in danger, drop the jokes for that part and say so gently and seriously in final_verdict.
- If the chat is mostly in a language other than English (e.g. Malayalam, Hindi, Manglish), you may echo its flavour, but write the report in English and keep quotes in the original.
- Return ONLY valid JSON matching this schema, with no markdown fences:
${SCHEMA}`

  const user = `Chat type: ${chatType}${stats.isGroup ? ' (group chat)' : ''}
${focus ? `The user especially wants to know: ${focus}\n` : ''}
Participants: ${stats.participants.map((p) => p.name).join(', ')}
Period: ${new Date(stats.first).toDateString()} → ${new Date(stats.last).toDateString()} (${stats.total} messages, ${stats.activeDays} active days)

Computed stats:
${statLines}

Messages per month:
${monthly}

Transcript${transcript.sampled ? ' (sampled evenly across the whole chat; gaps are marked)' : ''}:
${transcript.text}`

  return { system, user }
}

async function post(url, headers, body) {
  let res
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body),
    })
  } catch (e) {
    throw new Error(`Network error reaching the provider (${e.message}). Check your connection or endpoint URL.`)
  }
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    const msg = data?.error?.message || data?.message || res.statusText
    throw new Error(`Provider error ${res.status}: ${msg}`)
  }
  return data
}

export async function callModel({ provider, apiKey, model, baseUrl }, { system, user }) {
  model = model || PROVIDERS[provider].defaultModel
  if (!apiKey && provider !== 'custom') throw new Error('Add your API key in Settings first.')

  if (provider === 'gemini') {
    const data = await post(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      { 'x-goog-api-key': apiKey },
      {
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: 'user', parts: [{ text: user }] }],
        generationConfig: { responseMimeType: 'application/json', temperature: 0.9 },
      }
    )
    return data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || ''
  }

  if (provider === 'anthropic') {
    const data = await post(
      'https://api.anthropic.com/v1/messages',
      {
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      { model, max_tokens: 4096, system, messages: [{ role: 'user', content: user }] }
    )
    return data?.content?.filter((c) => c.type === 'text').map((c) => c.text).join('') || ''
  }

  // OpenAI-compatible: openai, openrouter, custom
  const base =
    provider === 'openai' ? 'https://api.openai.com/v1'
    : provider === 'openrouter' ? 'https://openrouter.ai/api/v1'
    : (baseUrl || '').replace(/\/+$/, '')
  if (!base) throw new Error('Set the base URL for your custom endpoint in Settings.')
  const headers = apiKey ? { Authorization: `Bearer ${apiKey}` } : {}
  if (provider === 'openrouter') headers['X-Title'] = 'ChatVerdict'
  const body = {
    model,
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ],
  }
  if (provider === 'openai') body.response_format = { type: 'json_object' }
  const data = await post(`${base}/chat/completions`, headers, body)
  return data?.choices?.[0]?.message?.content || ''
}

export function parseReport(text) {
  const cleaned = text.replace(/^\s*```(?:json)?/i, '').replace(/```\s*$/, '')
  const start = cleaned.indexOf('{')
  const end = cleaned.lastIndexOf('}')
  if (start < 0 || end < start) throw new Error('The AI did not return a report. Try again or switch model.')
  try {
    return JSON.parse(cleaned.slice(start, end + 1))
  } catch {
    throw new Error('The AI returned malformed JSON. Try again — or pick a larger model.')
  }
}

// Fetch the model list so users aren't stuck with a stale default name.
export async function listModels({ provider, apiKey, baseUrl }) {
  const get = async (url, headers = {}) => {
    const res = await fetch(url, { headers })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(data?.error?.message || `Could not load models (${res.status})`)
    return data
  }
  if (provider === 'gemini') {
    const d = await get('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', { 'x-goog-api-key': apiKey })
    return (d.models || [])
      .filter((m) => m.supportedGenerationMethods?.includes('generateContent'))
      .map((m) => m.name.replace(/^models\//, ''))
  }
  if (provider === 'anthropic') {
    const d = await get('https://api.anthropic.com/v1/models?limit=100', {
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true',
    })
    return (d.data || []).map((m) => m.id)
  }
  if (provider === 'openrouter') {
    const d = await get('https://openrouter.ai/api/v1/models')
    const models = d.data || []
    const free = models.filter((m) => m.id.endsWith(':free') || (m.pricing?.prompt === '0' && m.pricing?.completion === '0'))
    return [...free, ...models.filter((m) => !free.includes(m))].map((m) => m.id)
  }
  const base = provider === 'openai' ? 'https://api.openai.com/v1' : (baseUrl || '').replace(/\/+$/, '')
  const d = await get(`${base}/models`, apiKey ? { Authorization: `Bearer ${apiKey}` } : {})
  return (d.data || []).map((m) => m.id).sort()
}
