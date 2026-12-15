import { fixMeta } from './parsers.js'

// Reads an uploaded export into [{ name, text }]. Handles .txt, .json and .zip
// (WhatsApp iPhone zips, Instagram/Messenger downloads with several message_N.json files).
export async function readChatFiles(fileList) {
  const out = []
  for (const file of fileList) {
    const lower = file.name.toLowerCase()
    if (lower.endsWith('.zip')) {
      const { default: JSZip } = await import('jszip') // only loaded for .zip uploads
      const zip = await JSZip.loadAsync(file)
      const entries = Object.values(zip.files).filter((f) => !f.dir && !f.name.startsWith('__MACOSX'))
      const txt =
        entries.find((f) => /_chat\.txt$/i.test(f.name)) ||
        entries.find((f) => /whatsapp.*\.txt$/i.test(f.name)) ||
        entries.find((f) => f.name.toLowerCase().endsWith('.txt'))
      const jsons = entries.filter((f) => /(result|message_\d+)\.json$/i.test(f.name))
      if (jsons.length) {
        // Instagram zips can hold many threads: keep only the folder with the most message files
        const byDir = {}
        for (const j of jsons) (byDir[j.name.replace(/[^/]+$/, '')] ??= []).push(j)
        const dirs = Object.values(byDir)
        if (dirs.length > 1) {
          // A full Instagram/Messenger download: let the user pick the conversation
          const threads = []
          for (const files of dirs) {
            const loaded = await Promise.all(files.map(async (j) => ({ name: j.name, text: await j.async('string') })))
            let title = files[0].name.split('/').slice(-2, -1)[0]
            let count = 0
            for (const f of loaded) {
              try { const js = JSON.parse(f.text); if (js.title) title = fixMeta(js.title); count += js.messages?.length || 0 } catch { /* skip */ }
            }
            if (count) threads.push({ title, count, files: loaded })
          }
          threads.sort((a, b) => b.count - a.count)
          if (threads.length === 1) return threads[0].files
          const res = []
          res.threads = threads
          return res
        }
        for (const j of dirs[0]) out.push({ name: j.name, text: await j.async('string') })
      } else if (txt) {
        out.push({ name: txt.name, text: await txt.async('string') })
      } else {
        throw new Error('No chat file found inside the zip.')
      }
    } else if (lower.endsWith('.txt') || lower.endsWith('.json') || file.type.startsWith('text/')) {
      out.push({ name: file.name, text: await file.text() })
    } else {
      throw new Error(`Unsupported file: ${file.name}. Upload a WhatsApp .txt/.zip, Telegram result.json or Instagram message_1.json.`)
    }
  }
  if (!out.length) throw new Error('No file selected.')
  return out
}

// Best-effort chat title from the export file name, e.g. "WhatsApp Chat with Anu.txt"
export function titleFromFileName(fileName = '') {
  const m = fileName.match(/WhatsApp Chat (?:with|-)\s*(.+?)\.txt$/i)
  return m ? m[1] : null
}
