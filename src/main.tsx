import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// Bundled offline fonts: Plus Jakarta Sans (UI) + JetBrains Mono (PMID only).
import '@fontsource/plus-jakarta-sans/400.css'
import '@fontsource/plus-jakarta-sans/500.css'
import '@fontsource/plus-jakarta-sans/600.css'
import '@fontsource/plus-jakarta-sans/700.css'
import '@fontsource/plus-jakarta-sans/800.css'
import '@fontsource/jetbrains-mono/400.css'
import './index.css'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// Register the app-shell service worker in production builds only
// (including the bundled Capacitor WebView), so Vite dev/HMR stays untouched.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {
      // PWA shell caching is optional; the app still works without it.
    })
  })
}
