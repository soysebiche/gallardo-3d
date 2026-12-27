export function IconCompass() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="1.7" />
      <path d="M12 4.8 13.4 12 12 19.2 10.6 12 Z" fill="currentColor" />
    </svg>
  )
}

export function IconSeat() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M7 11V7.8A2.8 2.8 0 0 1 9.8 5h4.4A2.8 2.8 0 0 1 17 7.8V11" fill="none" stroke="currentColor" strokeWidth="1.7" />
      <path d="M5.5 11h13v3.2a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2Z" fill="none" stroke="currentColor" strokeWidth="1.7" />
      <path d="M8 16.2V19M16 16.2V19" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  )
}

export function IconSpark() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 3.5 13.4 9 19 10.4 13.4 11.8 12 17.3 10.6 11.8 5 10.4 10.6 9Z" fill="currentColor" />
      <path d="M18.2 15.2 18.8 17.4 21 18l-2.2.6-.6 2.2-.6-2.2L15.4 18l2.2-.6Z" fill="currentColor" />
    </svg>
  )
}

export function IconSunMoon({ night }: { night: boolean }) {
  if (night) {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M15.2 4.4A7.8 7.8 0 1 0 19.6 15 6.2 6.2 0 0 1 15.2 4.4Z" fill="currentColor" />
      </svg>
    )
  }
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="3.6" fill="currentColor" />
      <path d="M12 3.2v2.1M12 18.7v2.1M3.2 12h2.1M18.7 12h2.1M5.6 5.6l1.5 1.5M16.9 16.9l1.5 1.5M18.4 5.6l-1.5 1.5M7.1 16.9l-1.5 1.5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  )
}

export function IconAudio({ on }: { on: boolean }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4.8 9.4h3.1L12 6.2v11.6L7.9 14.6H4.8Z" fill="currentColor" />
      {on ? (
        <path d="M15.2 9.1a3.4 3.4 0 0 1 0 5.8M17.4 7a6 6 0 0 1 0 10" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      ) : (
        <path d="m15.2 9.2 4.2 5.6M19.4 9.2l-4.2 5.6" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      )}
    </svg>
  )
}

export function IconMore() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="6.5" cy="12" r="1.6" fill="currentColor" />
      <circle cx="12" cy="12" r="1.6" fill="currentColor" />
      <circle cx="17.5" cy="12" r="1.6" fill="currentColor" />
    </svg>
  )
}

export function IconShare() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="6.5" cy="12" r="2.1" fill="none" stroke="currentColor" strokeWidth="1.7" />
      <circle cx="17" cy="6.8" r="2.1" fill="none" stroke="currentColor" strokeWidth="1.7" />
      <circle cx="17" cy="17.2" r="2.1" fill="none" stroke="currentColor" strokeWidth="1.7" />
      <path d="m8.4 11 6.6-3.2M8.4 13l6.6 3.2" fill="none" stroke="currentColor" strokeWidth="1.7" />
    </svg>
  )
}

export function IconEye() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M3.5 12S6.8 6.5 12 6.5 20.5 12 20.5 12 17.2 17.5 12 17.5 3.5 12 3.5 12Z" fill="none" stroke="currentColor" strokeWidth="1.7" />
      <circle cx="12" cy="12" r="2.4" fill="currentColor" />
    </svg>
  )
}
