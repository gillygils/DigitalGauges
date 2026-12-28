// Saving and opening files. The phone apps will swap in their own versions.

/** Hands a text file to the browser, which puts it in Downloads or asks where. */
export function saveTextFile(name: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/octet-stream' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.append(a)
  a.click()
  a.remove()
  // Some phones read the file a moment after the tap.
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

export async function readTextFile(file: File): Promise<string> {
  if (file.size > 50_000_000) throw new Error('That file is too large to be a design file.')
  try {
    return await file.text()
  } catch {
    throw new Error('That file could not be read.')
  }
}
