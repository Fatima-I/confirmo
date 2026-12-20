/** Copies text, falling back to a selection-based copy where the async clipboard is unavailable. */
export async function copyText(value: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value)
      return true
    }
  } catch {
    // Some browsers deny clipboard access; try the selection-based copy below.
  }

  try {
    const temporaryInput = document.createElement('textarea')
    temporaryInput.value = value
    temporaryInput.setAttribute('readonly', '')
    temporaryInput.style.position = 'fixed'
    temporaryInput.style.opacity = '0'
    document.body.append(temporaryInput)
    temporaryInput.select()
    const copied = document.execCommand('copy')
    temporaryInput.remove()
    return copied
  } catch {
    return false
  }
}
