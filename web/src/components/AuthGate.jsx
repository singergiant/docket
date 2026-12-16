import React, { useEffect, useState } from 'react';
import { KeyRound, Loader2 } from 'lucide-react';
import { api, UNAUTHORIZED_EVENT } from '../api.js';

// Shows a token prompt when the server has DOCKET_TOKEN set and this browser
// has no valid session cookie. With auth disabled it renders children directly.
export function AuthGate({ children }) {
  const [state, setState] = useState('checking'); // checking | ok | login
  const [token, setToken] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const saved = localStorage.getItem('docket_theme');
    document.documentElement.classList.toggle('dark', saved ? saved === 'dark' : true);

    api
      .authStatus()
      .then((s) => setState(!s.auth_required || s.authenticated ? 'ok' : 'login'))
      .catch(() => setState('ok')); // older server / network blip: let the app surface errors

    const onUnauthorized = () => setState('login');
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
  }, []);

  async function submit(e) {
    e.preventDefault();
    if (!token.trim()) return;
    setBusy(true);
    setError('');
    try {
      await api.login(token.trim());
      setToken('');
      setState('ok');
    } catch (err) {
      setError(err.message || 'Login failed');
    } finally {
      setBusy(false);
    }
  }

  if (state === 'ok') return children;

  return (
    <div className="min-h-dvh flex items-center justify-center bg-[var(--bg)] text-[var(--text)] px-4">
      {state === 'checking' ? (
        <Loader2 className="animate-spin text-[var(--text-muted)]" size={22} />
      ) : (
        <form
          onSubmit={submit}
          className="w-full max-w-sm rounded-2xl bg-[var(--surface)] border border-[var(--border-strong)] shadow-xl p-6 space-y-4"
        >
          <div className="flex items-center gap-3">
            <img src="/icon.svg" alt="" className="w-9 h-9 rounded-lg" />
            <div>
              <h1 className="text-base font-semibold">Docket</h1>
              <p className="text-xs text-[var(--text-muted)]">Enter the access token to continue</p>
            </div>
          </div>
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[var(--text-muted)]">Access token</span>
            <div className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] focus-within:border-indigo-500">
              <KeyRound size={15} className="text-[var(--text-subtle)] shrink-0" />
              <input
                type="password"
                autoComplete="current-password"
                autoFocus
                value={token}
                onChange={(e) => setToken(e.target.value)}
                className="flex-1 min-w-0 bg-transparent outline-none text-sm font-mono"
                placeholder="DOCKET_TOKEN"
              />
            </div>
          </label>
          {error && <p className="text-xs text-rose-400">{error}</p>}
          <button
            type="submit"
            disabled={busy || !token.trim()}
            className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-sm font-medium flex items-center justify-center gap-2"
          >
            {busy && <Loader2 size={15} className="animate-spin" />}
            Sign in
          </button>
          <p className="text-[11px] text-[var(--text-subtle)] leading-relaxed">
            This is the value of the <code className="font-mono">DOCKET_TOKEN</code> environment variable on the server.
          </p>
        </form>
      )}
    </div>
  );
}
