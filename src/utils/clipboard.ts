/**
 * Copies text to clipboard safely with a textarea + execCommand('copy') fallback
 * for restricted iframes, mobile WebViews, or non-secure contexts where the async
 * Clipboard API may be unavailable or blocked.
 */
export async function copyTextWithFallback(text: string): Promise<boolean> {
  if (typeof window === 'undefined' || !text) return false;

  if (typeof navigator !== 'undefined' && typeof navigator.clipboard?.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to legacy DOM fallback
    }
  }

  if (typeof document === 'undefined' || !document.body) return false;

  const textarea = document.createElement('textarea');
  try {
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.left = '-9999px';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);

    const selection = document.getSelection();
    const prevRange = selection && selection.rangeCount > 0 ? selection.getRangeAt(0) : null;

    textarea.focus();
    textarea.select();
    textarea.setSelectionRange(0, text.length);

    const copied = document.execCommand('copy');

    if (selection) {
      selection.removeAllRanges();
      if (prevRange) selection.addRange(prevRange);
    }
    return copied;
  } catch {
    return false;
  } finally {
    if (textarea.parentNode) {
      textarea.parentNode.removeChild(textarea);
    }
  }
}
