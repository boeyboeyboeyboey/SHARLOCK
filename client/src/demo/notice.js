const SEEN_KEY = 'sharlock.demoNoticeSeen'

// one dismissible note per browser session; plain dom so no shared vue file changes
export function showDemoNotice() {
  try {
    if (sessionStorage.getItem(SEEN_KEY)) return
  } catch {
    // storage may be blocked; show the note anyway
  }

  const box = document.createElement('div')
  box.setAttribute('role', 'status')
  Object.assign(box.style, {
    position: 'fixed',
    left: '50%',
    bottom: '16px',
    transform: 'translateX(-50%)',
    zIndex: '2147483000',
    width: 'min(92vw, 520px)',
    boxSizing: 'border-box',
    display: 'flex',
    alignItems: 'flex-start',
    gap: '12px',
    padding: '12px 14px',
    borderRadius: '10px',
    background: '#1f2a24',
    color: '#f4f1e6',
    font: '14px/1.4 system-ui, sans-serif',
    boxShadow: '0 6px 24px rgba(0, 0, 0, 0.35)',
  })

  const text = document.createElement('p')
  text.style.margin = '0'
  const title = document.createElement('strong')
  title.style.display = 'block'
  title.textContent = 'Proof-of-concept demo, no server'
  text.append(
    title,
    'All six games and the Times run in your browser, with bots, scripted chat and a sample news edition. Nothing is saved. The full Sharlock adds accounts, class leaderboards, live multiplayer, AI chat and a live news feed, so those panels show as unavailable here.',
  )

  const close = document.createElement('button')
  close.type = 'button'
  close.textContent = 'OK'
  close.setAttribute('aria-label', 'Dismiss demo notice')
  Object.assign(close.style, {
    flex: 'none',
    padding: '4px 12px',
    border: '1px solid #f4f1e6',
    borderRadius: '6px',
    background: 'transparent',
    color: 'inherit',
    font: 'inherit',
    cursor: 'pointer',
  })
  close.addEventListener('click', () => {
    box.remove()
    try {
      sessionStorage.setItem(SEEN_KEY, '1')
    } catch {
      // nothing to remember without storage
    }
  })

  box.append(text, close)
  document.body.append(box)
}
