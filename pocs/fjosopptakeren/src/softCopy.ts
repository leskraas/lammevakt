/** The picture a few pixels wide. Drawn large behind the page it is soft, comes with the picture, and downloads nothing. */
export function softCopy(image: HTMLImageElement) {
  const canvas = Object.assign(document.createElement('canvas'), { width: 32, height: Math.max(1, Math.round((32 * image.naturalHeight) / image.naturalWidth)) })
  canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height)
  return canvas.toDataURL()
}
