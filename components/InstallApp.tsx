'use client'
import { useEffect, useState } from 'react'

type BIP = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }

/** "Install app" button: native prompt on Android/Chrome, step-by-step help on iPhone. Hidden once installed. */
export default function InstallApp({ variant = 'button' }: { variant?: 'button' | 'card' }) {
  const [evt, setEvt] = useState<BIP | null>(null)
  const [ios, setIos] = useState(false)
  const [installed, setInstalled] = useState(true)
  const [help, setHelp] = useState(false)

  useEffect(() => {
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {})
    const standalone = matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone
    setInstalled(!!standalone)
    setIos(/iPhone|iPad|iPod/i.test(navigator.userAgent))
    const onPrompt = (e: Event) => { e.preventDefault(); setEvt(e as BIP) }
    const onInstalled = () => { setInstalled(true); setEvt(null) }
    addEventListener('beforeinstallprompt', onPrompt)
    addEventListener('appinstalled', onInstalled)
    return () => { removeEventListener('beforeinstallprompt', onPrompt); removeEventListener('appinstalled', onInstalled) }
  }, [])

  if (installed || (!evt && !ios)) return null

  async function install() {
    if (evt) { await evt.prompt(); await evt.userChoice; setEvt(null) }
    else setHelp(true)
  }

  return (
    <>
      {variant === 'card'
        ? <button className="sidebar-card install-card" onClick={install}><b>📲 Install Votune</b><p>Add it to your home screen — opens full screen like an app.</p></button>
        : <button className="btn tiny install-btn" onClick={install} aria-label="Install app">📲<span className="hide-sm"> Install</span></button>}
      {help && (
        <div className="sheet-layer" onClick={() => setHelp(false)}>
          <div className="sheet small" onClick={e => e.stopPropagation()} role="dialog" aria-label="Install on iPhone">
            <div className="sheet-head"><b>Install Votune on iPhone</b><button onClick={() => setHelp(false)} aria-label="Close">✕</button></div>
            <div className="sheet-body">
              <ol className="install-steps">
                <li>Open <b>votune.space</b> in <b>Safari</b>.</li>
                <li>Tap the <b>Share</b> button <span className="ios-share">⬆︎</span> at the bottom of the screen.</li>
                <li>Scroll down and tap <b>Add to Home Screen</b>.</li>
                <li>Tap <b>Add</b>. Votune now opens full screen from your home screen.</li>
              </ol>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
