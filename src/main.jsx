import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import './index.css'

// Ensure same-origin /api requests always send HttpOnly session cookies and strip empty Bearer headers
if (typeof window !== 'undefined' && typeof window.fetch === 'function') {
  const nativeFetch = window.fetch.bind(window);
  window.fetch = (input, init = {}) => {
    const rawUrl = typeof input === 'string' ? input : (input instanceof URL ? input.href : input?.url || '');
    const isSameOriginApi =
      rawUrl.startsWith('/api/') ||
      rawUrl === '/api' ||
      rawUrl.startsWith(`${window.location.origin}/api/`);

    if (!isSameOriginApi) {
      return nativeFetch(input, init);
    }

    const nextInit = { ...init, credentials: init.credentials || 'same-origin' };
    if (nextInit.headers) {
      const headers = new Headers(nextInit.headers);
      const auth = headers.get('Authorization');
      if (auth && /^Bearer\s+(?:null|undefined)?$/i.test(auth.trim())) {
        headers.delete('Authorization');
      }
      nextInit.headers = headers;
    }
    return nativeFetch(input, nextInit);
  };
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
