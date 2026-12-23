import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import './index.css';
import { startDeployRefreshWatcher } from './utils/deployRefresh';
import { clearReloadQueryParam, tryChunkAutoReload } from './utils/chunkRecovery';

const LEGACY_HOSTS = new Set([
  'master-user-management.web.app',
  'master-user-management.firebaseapp.com',
]);

const canonicalHost = 'employee.countrylion.co.uk';
const currentHost = window.location.hostname.toLowerCase();

if (LEGACY_HOSTS.has(currentHost)) {
  const target = `https://${canonicalHost}${window.location.pathname}${window.location.search}${window.location.hash}`;
  window.location.replace(target);
}

clearReloadQueryParam();
startDeployRefreshWatcher();

window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault();
  tryChunkAutoReload(event.payload || new Error('Failed to fetch dynamically imported module'));
});

if (import.meta.env.PROD && !LEGACY_HOSTS.has(currentHost) && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {});
  });
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
