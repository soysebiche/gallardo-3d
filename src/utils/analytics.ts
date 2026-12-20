type EventParam = string | number | boolean

declare global {
  interface Window {
    dataLayer?: unknown[]
    gtag?: (...args: unknown[]) => void
  }
}

function isLocalHost(): boolean {
  const host = window.location.hostname
  return host === 'localhost' || host === '127.0.0.1'
}

export function trackEvent(eventName: string, params?: Record<string, EventParam>): void {
  if (typeof window === 'undefined' || isLocalHost()) return
  try {
    window.gtag?.('event', eventName, params)
  } catch {
    // Ad blockers can stub or throw when touching gtag.
  }
}
