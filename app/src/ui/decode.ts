/** Loads a saved picture, ready to draw. */
export async function decodeImage(src: string): Promise<HTMLImageElement> {
  const img = new Image()
  img.src = src
  try {
    await img.decode()
  } catch {
    throw new Error('The picture on this face could not be opened. Add it again.')
  }
  return img
}
