import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { I18nProvider } from './i18n';
import { PrefsProvider } from './state/prefs';
import { VaultProvider } from './state/vault';
import { App } from './App';
import './styles.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <I18nProvider>
        <PrefsProvider>
          <VaultProvider>
            <App />
          </VaultProvider>
        </PrefsProvider>
      </I18nProvider>
    </BrowserRouter>
  </StrictMode>,
);

// Offline support in production builds only (it would get in the way of the dev server).
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => undefined));
}
