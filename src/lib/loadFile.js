import JSZip from 'jszip'

// Accepts a WhatsApp .txt export or the .zip that iOS (and Android "with media") produces.
export async function readChatFile(file) {
  const name = file.name.toLowerCase()
  if (name.endsWith('.zip')) {
    const zip = await JSZip.loadAsync(file)
    const txts = Object.values(zip.files).filter((f) => !f.dir && f.name.toLowerCase().endsWith('.txt'))
    if (!txts.length) throw new Error('No chat .txt found inside the zip.')
    const best =
      txts.find((f) => /_chat\.txt$/i.test(f.name)) ||
      txts.find((f) => /whatsapp/i.test(f.name)) ||
      txts.sort((a, b) => (b._data?.uncompressedSize || 0) - (a._data?.uncompressedSize || 0))[0]
    return { text: await best.async('string'), fileName: best.name }
  }
  if (name.endsWith('.txt') || file.type.startsWith('text/')) {
    return { text: await file.text(), fileName: file.name }
  }
  throw new Error('Upload the .txt or .zip file you get from WhatsApp → Export chat.')
}

// Best-effort chat title from the export file name, e.g. "WhatsApp Chat with Anu.txt"
export function titleFromFileName(fileName) {
  const m = fileName.match(/WhatsApp Chat (?:with|-)\s*(.+?)\.txt$/i)
  return m ? m[1] : null
}
