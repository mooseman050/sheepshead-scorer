// Saving a file from the phone: the share sheet if possible, otherwise a download (SPEC 5.9).

export type ShareResult = 'shared' | 'downloaded' | 'cancelled'

/**
 * Offers a text file through the phone's share sheet (Save to Files, Messages,
 * email …). Phones that can't share this kind of file get a normal download.
 */
export async function shareOrDownload(text: string, fileName: string): Promise<ShareResult> {
  // Some Android phones only share "plain text" files, so try that too.
  for (const type of ['application/json', 'text/plain']) {
    const file = new File([text], fileName, { type })
    if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: fileName })
        return 'shared'
      } catch (e) {
        if (e instanceof DOMException && e.name === 'AbortError') return 'cancelled'
        break // sharing failed for another reason: fall back to a download
      }
    }
  }
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
  return 'downloaded'
}
