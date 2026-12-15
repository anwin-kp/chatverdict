import JSZip from 'jszip'

// Reads an uploaded export into [{ name, text }]. Handles .txt, .json and .zip
// (WhatsApp iPhone zips, Instagram/Messenger downloads with several message_N.json files).
export async function readChatFiles(fileList) {
  const out = []
  for (const file of fileList) {
    const lower = file.name.toLowerCase()
    if (lower.endsWith('.zip')) {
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
        const best = Object.values(byDir).sort((a, b) => b.length - a.length)[0]
        for (const j of best) out.push({ name: j.name, text: await j.async('string') })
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
