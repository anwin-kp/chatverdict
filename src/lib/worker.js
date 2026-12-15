// Parsing + stats run off the main thread so big chats don't freeze the page.
import { parseAny } from './parsers.js'
import { computeStats } from './stats.js'

self.onmessage = (e) => {
  const { files } = e.data
  try {
    self.postMessage({ stage: 'Reading messages…' })
    const chat = parseAny(files)
    self.postMessage({ stage: `Crunching ${chat.messages.length.toLocaleString()} messages…` })
    const stats = computeStats(chat)
    self.postMessage({ done: true, chat, stats })
  } catch (err) {
    self.postMessage({ error: err.message })
  }
}
