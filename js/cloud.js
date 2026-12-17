/*
 * Optional accounts and cloud sync (Supabase).
 *
 * Sign-in: one-time email code, or Discord OAuth.
 * Sync:    documents stay in localStorage as before; when signed in they are
 *          also mirrored to the `documents` table (supabase/schema.sql).
 *          Last edit wins per document; when both sides changed since the
 *          last sync, the local version is kept as a "(conflict copy)".
 *
 * Does nothing unless js/config.js holds a Supabase URL and anon key.
 */
(function () {
  'use strict';

  const $ = (s) => document.querySelector(s);
  const App = window.SteelbinderApp;
  const cfg = window.SteelbinderConfig || {};
  const LS_LAST_USER = 'steelbinder.sync.lastUser';
  const LS_STATE = (uid) => 'steelbinder.sync.v1.' + uid;
  const PAGE_SIZE = 200;
  const PUSH_BATCH = 25;
  const COLS = 'id,title,content,created,updated,deleted,server_updated_at';

  const dlg = $('#authDialog');
  const btn = $('#btnAccount');
  const errEl = $('#authError');

  const configured = !!(cfg.supabaseUrl && cfg.supabaseAnonKey && window.supabase && App);
  const isFile = location.protocol === 'file:';

  let client = null;
  let user = null;
  let state = null; // { lastPull, known: {id: updated}, pendingDeletes: [{id,title,created}] }
  let status = { kind: 'idle', msg: '' };
  let lastSyncAt = 0;
  let syncing = false;
  let syncAgain = false;
  let syncTimer = null;
  let pendingEmail = '';
  let resendTimer = null;

  /* ---------- Small helpers ---------- */

  function readJSON(key, fallback) {
    try {
      const v = localStorage.getItem(key);
      return v ? JSON.parse(v) : fallback;
    } catch (e) {
      return fallback;
    }
  }
  function writeJSON(key, v) {
    try {
      localStorage.setItem(key, JSON.stringify(v));
    } catch (e) {
      /* storage full: sync still works for this session */
    }
  }
  function loadState(uid) {
    const s = readJSON(LS_STATE(uid), {});
    return {
      lastPull: s.lastPull || null,
      known: s.known && typeof s.known === 'object' ? s.known : {},
      pendingDeletes: Array.isArray(s.pendingDeletes) ? s.pendingDeletes : [],
    };
  }
  const saveState = () => user && state && writeJSON(LS_STATE(user.id), state);
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  function displayName(u) {
    const m = (u && u.user_metadata) || {};
    return (
      (m.custom_claims && m.custom_claims.global_name) ||
      m.full_name ||
      m.name ||
      m.user_name ||
      (u && u.email) ||
      'Account'
    );
  }
  function avatarUrl(u) {
    const m = (u && u.user_metadata) || {};
    const url = m.avatar_url || m.picture || '';
    return /^https:\/\//.test(url) ? url : '';
  }
  function providerName(u) {
    const p = (u && u.app_metadata && u.app_metadata.provider) || 'email';
    return p === 'discord' ? 'Discord' : 'email code';
  }
  function ago(t) {
    const s = Math.round((Date.now() - t) / 1000);
    if (s < 10) return 'just now';
    if (s < 60) return `${s} seconds ago`;
    const m = Math.round(s / 60);
    if (m < 60) return `${m} minute${m === 1 ? '' : 's'} ago`;
    return new Date(t).toLocaleString();
  }
  function errText(e) {
    const msg = (e && (e.message || e.error_description || e.msg)) || String(e);
    if (/rate limit|only request this after/i.test(msg)) return 'Too many requests. Wait a minute and try again.';
    if (/expired|invalid/i.test(msg) && /token|otp|code/i.test(msg)) return 'That code is wrong or has expired. Check it, or send a new one.';
    if (/failed to fetch|network/i.test(msg)) return 'Can’t reach the sync server. Check your connection.';
    if (/relation .*documents.* does not exist|schema cache/i.test(msg))
      return 'The documents table is missing. Run supabase/schema.sql in your Supabase project.';
    return msg;
  }

  /* ---------- UI ---------- */

  function showView(name) {
    dlg.querySelectorAll('.auth-view').forEach((v) => (v.hidden = v.dataset.view !== name));
    $('#authTitle').textContent = name === 'account' ? 'Your account' : name === 'unconfigured' ? 'Accounts' : 'Sign in';
    showError('');
  }
  function showError(msg) {
    errEl.textContent = msg;
    errEl.hidden = !msg;
  }
  function busy(el, on, label) {
    if (!el) return;
    if (on) {
      el.dataset.label = el.textContent;
      el.textContent = label || 'Working…';
    } else if (el.dataset.label) {
      el.textContent = el.dataset.label;
    }
    el.disabled = on;
  }

  function setStatus(kind, msg) {
    status = { kind, msg: msg || '' };
    renderButton();
    renderAccount();
  }

  function statusText() {
    switch (status.kind) {
      case 'syncing':
        return 'Syncing…';
      case 'error':
        return `Sync failed: ${status.msg} Your work is safe in this browser; Steel Brewery will retry.`;
      case 'offline':
        return 'Offline. Changes are saved in this browser and will sync when you’re back online.';
      default:
        return lastSyncAt ? `All documents synced ${ago(lastSyncAt)}.` : 'Waiting to sync…';
    }
  }

  function renderButton() {
    const label = btn.querySelector('.account-label');
    const av = btn.querySelector('.avatar');
    btn.classList.toggle('signed-in', !!user);
    btn.dataset.sync = user ? status.kind : '';
    if (!user) {
      label.textContent = 'Sign in';
      av.hidden = true;
      av.textContent = '';
      av.style.backgroundImage = '';
      btn.title = configured ? 'Sign in to sync your documents' : 'Accounts are not set up';
      return;
    }
    const name = displayName(user);
    label.textContent = name.length > 18 ? name.slice(0, 17) + '…' : name;
    av.hidden = false;
    const url = avatarUrl(user);
    av.style.backgroundImage = url ? `url("${url}")` : '';
    av.textContent = url ? '' : name.trim().charAt(0).toUpperCase();
    btn.title = `${name} · ${statusText()}`;
  }

  function renderAccount() {
    const note = $('#docsStorageNote');
    if (note) {
      note.textContent = user
        ? `Documents are saved in this browser and synced to your account (${displayName(user)}).`
        : 'Documents are stored in this browser (localStorage). Export to .md to back them up' +
          (configured ? ', or sign in to sync them.' : '.');
    }
    if (!user) return;
    $('#acctName').textContent = displayName(user);
    $('#acctDetail').textContent =
      (user.email && user.email !== displayName(user) ? user.email + ' · ' : '') + 'Signed in with ' + providerName(user);
    const av = $('#acctAvatar');
    const url = avatarUrl(user);
    av.style.backgroundImage = url ? `url("${url}")` : '';
    av.textContent = url ? '' : displayName(user).trim().charAt(0).toUpperCase();
    const st = $('#syncStatus');
    st.textContent = statusText();
    st.className = 'sync-status ' + status.kind;
  }

  function openDialog() {
    if (!configured) showView('unconfigured');
    else if (user) showView('account');
    else showView(pendingEmail ? 'code' : 'signin');
    $('#authDiscord').disabled = isFile;
    $('#authDiscordNote').hidden = !isFile;
    renderAccount();
    if (!dlg.open) dlg.showModal();
  }

  /* ---------- Sync ---------- */

  function scheduleSync(delay) {
    if (!user) return;
    clearTimeout(syncTimer);
    syncTimer = setTimeout(sync, delay == null ? 2000 : delay);
  }

  async function sync() {
    if (!user || !client) return false;
    if (syncing) {
      syncAgain = true;
      return false;
    }
    if (!navigator.onLine) {
      setStatus('offline');
      return false;
    }
    syncing = true;
    const forUser = user.id;
    setStatus('syncing');
    try {
      App.flush();
      await pull(forUser);
      await push(forUser);
      if (user && user.id === forUser) {
        lastSyncAt = Date.now();
        setStatus('ok');
      }
      return true;
    } catch (e) {
      console.warn('[Steel Brewery sync]', e);
      if (user && user.id === forUser) setStatus('error', errText(e));
      return false;
    } finally {
      syncing = false;
      if (syncAgain) {
        syncAgain = false;
        scheduleSync(500);
      }
    }
  }

  async function pull(forUser) {
    const rows = [];
    for (let from = 0; ; from += PAGE_SIZE) {
      let q = client.from('documents').select(COLS).order('server_updated_at', { ascending: true });
      if (state.lastPull) q = q.gte('server_updated_at', state.lastPull);
      const { data, error } = await q.range(from, from + PAGE_SIZE - 1);
      if (error) throw error;
      rows.push(...data);
      if (data.length < PAGE_SIZE) break;
    }
    if (!user || user.id !== forUser) return;

    const docs = App.getDocs();
    const pendingDel = new Set(state.pendingDeletes.map((d) => d.id));
    const upserts = [];
    const removes = [];
    const renames = [];
    let conflicts = 0;

    rows.forEach((r) => {
      const local = docs.find((d) => d.id === r.id);
      const known = state.known[r.id];
      const dirty = local && (known === undefined || local.updated > known);

      if (r.deleted) {
        if (local && !dirty) removes.push(r.id);
        if (!local || !dirty) delete state.known[r.id];
        return;
      }
      if (!local) {
        if (pendingDel.has(r.id)) return; // our delete hasn't reached the server yet
        upserts.push({ id: r.id, title: r.title, content: r.content, created: r.created, updated: r.updated });
        state.known[r.id] = r.updated;
        return;
      }
      if (local.updated === r.updated || (local.content === r.content && local.title === r.title)) {
        state.known[r.id] = Math.max(local.updated, r.updated);
        return;
      }
      if (!dirty) {
        // Only the server changed: take it.
        upserts.push({ id: r.id, title: r.title, content: r.content, created: r.created, updated: r.updated });
        state.known[r.id] = r.updated;
        return;
      }
      if (known !== undefined && r.updated === known) return; // only we changed: push will send it
      // Both changed: keep ours as a copy, take theirs.
      const copyId = uid();
      renames.push({ from: r.id, to: copyId, title: `${local.title} (conflict copy)` });
      upserts.push({ id: r.id, title: r.title, content: r.content, created: r.created, updated: r.updated });
      state.known[r.id] = r.updated;
      conflicts++;
    });

    if (rows.length) state.lastPull = rows[rows.length - 1].server_updated_at;
    if (upserts.length || removes.length || renames.length) App.applyRemote({ upserts, removes, renames });
    saveState();
    if (conflicts) {
      App.toast(
        conflicts === 1
          ? 'A document changed on another device. Your version was kept as a conflict copy.'
          : `${conflicts} documents changed on another device. Your versions were kept as conflict copies.`
      );
    }
  }

  async function push(forUser) {
    // Deletes first, as tombstones so other devices remove them too.
    const deletes = state.pendingDeletes.slice();
    if (deletes.length) {
      const now = Date.now();
      const { error } = await client.from('documents').upsert(
        deletes.map((d) => ({
          user_id: forUser,
          id: d.id,
          title: d.title || 'Untitled',
          content: '',
          created: d.created || now,
          updated: now,
          deleted: true,
        })),
        { onConflict: 'user_id,id' }
      );
      if (error) throw error;
      const sent = new Set(deletes.map((d) => d.id));
      state.pendingDeletes = state.pendingDeletes.filter((d) => !sent.has(d.id));
      sent.forEach((id) => delete state.known[id]);
      saveState();
    }

    const changed = App.getDocs()
      .filter((d) => {
        const known = state.known[d.id];
        if (known === undefined) return !App.isUntouchedSample(d);
        return d.updated > known;
      })
      .map((d) => ({
        user_id: forUser,
        id: d.id,
        title: d.title || 'Untitled',
        content: d.content || '',
        created: d.created || d.updated,
        updated: d.updated,
        deleted: false,
      }));

    for (let i = 0; i < changed.length; i += PUSH_BATCH) {
      const batch = changed.slice(i, i + PUSH_BATCH);
      const { error } = await client.from('documents').upsert(batch, { onConflict: 'user_id,id' });
      if (error) throw error;
      if (!user || user.id !== forUser) return;
      batch.forEach((row) => (state.known[row.id] = row.updated));
      saveState();
    }
  }

  // Hooks from app.js
  if (App) {
    App.hooks.persist = () => scheduleSync();
    App.hooks.remove = (doc) => {
      // Record the delete for the signed-in user, or for the last user if signed out,
      // so the document doesn't come back on the next sync.
      const owner = user ? user.id : readJSON(LS_LAST_USER, null);
      if (!owner) return;
      const s = user ? state : loadState(owner);
      if (s.known[doc.id] === undefined) return; // never synced
      s.pendingDeletes.push({ id: doc.id, title: doc.title, created: doc.created });
      writeJSON(LS_STATE(owner), s);
      scheduleSync(300);
    };
  }

  /* ---------- Auth ---------- */

  function handleSession(session, event) {
    const next = (session && session.user) || null;
    const changed = (next && next.id) !== (user && user.id);
    user = next;
    if (!changed) {
      renderButton();
      renderAccount();
      return;
    }
    clearTimeout(syncTimer);
    lastSyncAt = 0;
    if (user) {
      writeJSON(LS_LAST_USER, user.id);
      state = loadState(user.id);
      pendingEmail = '';
      setStatus('syncing');
      sync();
      if (event === 'SIGNED_IN') {
        App.toast(`Signed in as ${displayName(user)}`);
        if (dlg.open) showView('account');
      }
    } else {
      state = null;
      setStatus('idle');
      if (dlg.open) showView('signin');
    }
  }

  function cleanUrl() {
    const h = location.hash;
    const q = location.search;
    if (/access_token=|refresh_token=|error=|error_description=/.test(h) || /[?&](code|error)=/.test(q)) {
      history.replaceState(null, '', location.pathname);
    }
  }

  function oauthErrorFromUrl() {
    const p = new URLSearchParams(location.hash.slice(1) || location.search.slice(1));
    return p.get('error_description') || p.get('error') || '';
  }

  async function sendCode(email) {
    const { error } = await client.auth.signInWithOtp({
      email,
      options: { shouldCreateUser: true, emailRedirectTo: isFile ? undefined : location.href.split('#')[0] },
    });
    if (error) throw error;
    pendingEmail = email;
    startResendCooldown();
  }

  function startResendCooldown() {
    const b = $('#authResend');
    let left = 60;
    clearInterval(resendTimer);
    b.disabled = true;
    b.textContent = `Send a new code (${left}s)`;
    resendTimer = setInterval(() => {
      left--;
      if (left <= 0) {
        clearInterval(resendTimer);
        b.disabled = false;
        b.textContent = 'Send a new code';
      } else b.textContent = `Send a new code (${left}s)`;
    }, 1000);
  }

  function wireUi() {
    btn.addEventListener('click', openDialog);

    $('#authDiscord').addEventListener('click', async (e) => {
      if (isFile) return;
      const b = e.currentTarget;
      busy(b, true, 'Opening Discord…');
      const { error } = await client.auth.signInWithOAuth({
        provider: 'discord',
        options: { redirectTo: location.href.split('#')[0], scopes: 'identify email' },
      });
      if (error) {
        busy(b, false);
        showError(errText(error));
      }
    });

    $('#authEmailForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = $('#authEmail').value.trim();
      if (!email) return;
      const b = e.currentTarget.querySelector('button[type=submit]');
      busy(b, true, 'Sending…');
      try {
        await sendCode(email);
        $('#authEmailShown').textContent = email;
        $('#authCode').value = '';
        showView('code');
        $('#authCode').focus();
      } catch (err) {
        showError(errText(err));
      } finally {
        busy(b, false);
      }
    });

    $('#authCode').addEventListener('input', (e) => {
      e.target.value = e.target.value.replace(/\D/g, '').slice(0, 10);
    });

    $('#authCodeForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const token = $('#authCode').value.replace(/\D/g, '');
      if (token.length < 6) {
        showError('Enter the code from the email.');
        return;
      }
      const b = e.currentTarget.querySelector('button[type=submit]');
      busy(b, true, 'Checking…');
      try {
        const { error } = await client.auth.verifyOtp({ email: pendingEmail, token, type: 'email' });
        if (error) throw error;
        // onAuthStateChange switches the view
      } catch (err) {
        showError(errText(err));
      } finally {
        busy(b, false);
      }
    });

    $('#authResend').addEventListener('click', async (e) => {
      const b = e.currentTarget;
      b.disabled = true;
      try {
        await sendCode(pendingEmail);
        App.toast('New code sent');
      } catch (err) {
        b.disabled = false;
        showError(errText(err));
      }
    });

    $('#authBack').addEventListener('click', () => {
      pendingEmail = '';
      clearInterval(resendTimer);
      showView('signin');
      $('#authEmail').focus();
    });

    $('#authSync').addEventListener('click', async (e) => {
      const b = e.currentTarget;
      busy(b, true, 'Syncing…');
      await sync();
      busy(b, false);
    });

    $('#authSignOut').addEventListener('click', async (e) => {
      const b = e.currentTarget;
      busy(b, true, 'Signing out…');
      await sync(); // best effort; local copies stay either way
      await client.auth.signOut({ scope: 'local' });
      busy(b, false);
      dlg.close();
      App.toast('Signed out. Your documents stay in this browser.');
    });

    $('#authSignOutClear').addEventListener('click', async (e) => {
      if (!confirm('Sign out and remove all documents from this browser? They stay in your account.')) return;
      const b = e.currentTarget;
      busy(b, true, 'Syncing…');
      const ok = await sync();
      if (!ok) {
        busy(b, false);
        showError('Couldn’t sync first, so nothing was removed. Try again when sync works.');
        return;
      }
      const id = user.id;
      await client.auth.signOut({ scope: 'local' });
      try {
        localStorage.removeItem(LS_STATE(id));
        localStorage.removeItem(LS_LAST_USER);
      } catch (err) {
        /* ignore */
      }
      App.clearAll();
      busy(b, false);
      dlg.close();
      App.toast('Signed out and cleared this browser');
    });

    // Keep in step with other devices.
    window.addEventListener('focus', () => user && Date.now() - lastSyncAt > 15000 && scheduleSync(200));
    window.addEventListener('online', () => scheduleSync(200));
    window.addEventListener('offline', () => user && setStatus('offline'));
    setInterval(() => {
      if (user && document.visibilityState === 'visible') sync();
    }, 60000);
    setInterval(() => dlg.open && user && renderAccount(), 15000);
  }

  /* ---------- Init ---------- */

  if (!btn || !dlg) return;
  if (!configured) {
    btn.addEventListener('click', openDialog);
    renderButton();
    renderAccount();
    return;
  }

  const urlError = oauthErrorFromUrl();
  client = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      flowType: 'implicit',
      storageKey: 'steelbinder.auth',
    },
  });

  // Don't call Supabase from inside the auth callback (it can deadlock); defer instead.
  client.auth.onAuthStateChange((event, session) => {
    setTimeout(() => {
      handleSession(session, event);
      cleanUrl();
    }, 0);
  });

  wireUi();
  renderButton();
  renderAccount();

  if (urlError) {
    openDialog();
    showError(`Sign-in failed: ${urlError.replace(/\+/g, ' ')}`);
    cleanUrl();
  }
})();
