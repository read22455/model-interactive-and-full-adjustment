import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { I18nProvider } from './lib/i18n'
import './styles.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <I18nProvider>
      <App />
    </I18nProvider>
  </StrictMode>,
)

// Inside the Android shell the assets already ship with the APK, and a cache-first
// worker there would keep serving the previous build after an update.
const nativeShell =
  (window as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.() === true

// Inside the shell the system bars are handled natively (MainActivity pads the page),
// so the CSS stops adding the same insets twice.
if (nativeShell) document.documentElement.classList.add('native-shell')

if (nativeShell && 'serviceWorker' in navigator) {
  navigator.serviceWorker
    .getRegistrations()
    .then((regs) => Promise.all(regs.map((reg) => reg.unregister())))
    .catch(() => {})
}

if (import.meta.env.PROD && !nativeShell && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      /* offline shell is a bonus; the app still runs without it */
    })
  })
}
