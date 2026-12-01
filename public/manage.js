(() => {
  'use strict';

  const esc = (s) =>
    String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

  const loginView = document.getElementById('cms-login-view');
  const appView = document.getElementById('cms-app-view');
  const logoutBtn = document.getElementById('cms-logout-btn');
  const loginForm = document.getElementById('cms-login-form');
  const loginErr = document.getElementById('cms-login-err');

  const storageBadge = document.getElementById('cms-storage-badge');
  const countEl = document.getElementById('cms-count');
  const toastEl = document.getElementById('cms-toast');
  const featureListEl = document.getElementById('cms-feature-list');

  const sqlBanner = document.getElementById('cms-sql-banner');
  const toggleSqlBtn = document.getElementById('cms-toggle-sql-btn');
  const sqlDrawer = document.getElementById('cms-sql-drawer');
  const sqlCode = document.getElementById('cms-sql-code');
  const copySqlBtn = document.getElementById('cms-copy-sql-btn');

  const editorHeading = document.getElementById('cms-editor-heading');
  const editorResetBtn = document.getElementById('cms-editor-reset');
  const newBtn = document.getElementById('cms-new-btn');
  const featureForm = document.getElementById('cms-feature-form');
  const editorErr = document.getElementById('cms-editor-err');
  const deleteBtn = document.getElementById('cms-delete-feature-btn');

  const currentUserEl = document.getElementById('cms-current-user');
  const credForm = document.getElementById('cms-cred-form');
  const credErr = document.getElementById('cms-cred-err');
  const credOk = document.getElementById('cms-cred-ok');

  const BUILTIN_PROTECTED = new Set(['compliance-efris', 'communications', 'boat-connect']);
  let features = [];
  let activeFilter = 'all';
  let toastTimer = null;

  const cntAllEl = document.getElementById('cms-cnt-all');
  const cntOffEl = document.getElementById('cms-cnt-off');
  const cntOnEl = document.getElementById('cms-cnt-on');
  const statusFilters = document.querySelectorAll('[data-cms-filter]');

  statusFilters.forEach((btn) => {
    btn.addEventListener('click', () => {
      activeFilter = btn.dataset.cmsFilter || 'all';
      statusFilters.forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
      renderFeatures();
    });
  });

  const SUPABASE_SQL_SNIPPET = `create table if not exists public.cms_features (
  id text primary key,
  title text not null,
  badge text not null default 'Module',
  category text not null default 'operations',
  keywords text not null default '',
  summary text not null,
  cta_pkg text not null default '',
  cta_org text not null default '',
  enabled boolean not null default true,
  sort_order integer not null default 100,
  updated_at timestamptz not null default now()
);

create table if not exists public.cms_admin (
  id integer primary key default 1 check (id = 1),
  username text not null,
  password_hash text not null,
  updated_at timestamptz not null default now()
);

alter table public.cms_features enable row level security;
alter table public.cms_admin enable row level security;`;

  if (sqlCode) sqlCode.textContent = SUPABASE_SQL_SNIPPET;

  function showToast(msg) {
    if (!toastEl) return;
    clearTimeout(toastTimer);
    toastEl.textContent = msg;
    toastTimer = setTimeout(() => {
      toastEl.textContent = '';
    }, 2800);
  }

  async function api(method, body = null, query = '') {
    const opts = {
      method,
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
    };
    if (body) opts.body = JSON.stringify(body);
    const res = await fetch(`/api/cms${query}`, opts);
    const data = await res.json().catch(() => ({}));
    return { status: res.status, ok: res.ok && data.ok, data };
  }

  function updateStorageStatus(mode, schemaMissing) {
    if (!storageBadge) return;
    if (mode === 'supabase') {
      storageBadge.textContent = 'Supabase connected';
      storageBadge.className = 'cms-status-pill is-on';
      if (sqlBanner) sqlBanner.hidden = true;
    } else if (schemaMissing || mode === 'supabase-needs-sql') {
      storageBadge.textContent = 'Run SQL in Supabase';
      storageBadge.className = 'cms-status-pill is-off';
      if (sqlBanner) sqlBanner.hidden = false;
    } else {
      storageBadge.textContent = 'Local storage active';
      storageBadge.className = 'cms-status-pill is-on';
      if (sqlBanner) sqlBanner.hidden = true;
    }
  }

  function renderFeatures() {
    if (!featureListEl) return;
    const onCount = features.filter((f) => f.enabled).length;
    const offCount = features.length - onCount;
    if (countEl) countEl.textContent = String(features.length);
    if (cntAllEl) cntAllEl.textContent = String(features.length);
    if (cntOffEl) cntOffEl.textContent = String(offCount);
    if (cntOnEl) cntOnEl.textContent = String(onCount);

    const visible = features.filter((f) => {
      if (activeFilter === 'on') return Boolean(f.enabled);
      if (activeFilter === 'off') return !f.enabled;
      return true;
    });

    featureListEl.innerHTML = visible
      .map((f) => {
        const on = Boolean(f.enabled);
        return `
        <article class="cms-item" data-enabled="${on}" data-id="${esc(f.id)}">
          <div>
            <div class="cms-item-meta">
              <span class="cms-status-pill ${on ? 'is-on' : 'is-off'}">
                ${on ? 'Live on website' : 'Hidden (Off)'}
              </span>
              <span class="pill-tag" style="background:var(--slate-100); color:var(--subtle)">${esc(f.badge || 'Module')}</span>
            </div>
            <h3>${esc(f.title)}</h3>
            <p>${esc(f.summary)}</p>
          </div>

          <div class="cms-item-controls">
            <button
              class="cms-switch"
              type="button"
              role="switch"
              aria-checked="${on}"
              aria-label="Toggle ${esc(f.title)}"
              data-toggle-id="${esc(f.id)}"
            >
              <span class="cms-switch-thumb"></span>
            </button>
            <button class="cms-link-btn" type="button" data-edit-id="${esc(f.id)}">Edit</button>
          </div>
        </article>`;
      })
      .join('');
  }

  function resetEditor() {
    if (!featureForm) return;
    featureForm.reset();
    featureForm.elements.id.value = '';
    featureForm.elements.sortOrder.value = String((features.length + 1) * 10);
    featureForm.elements.enabled.checked = true;
    if (editorHeading) editorHeading.textContent = 'Add a new feature';
    if (deleteBtn) deleteBtn.hidden = true;
    if (editorErr) editorErr.hidden = true;
  }

  function loadIntoEditor(item) {
    if (!featureForm || !item) return;
    featureForm.elements.id.value = item.id;
    featureForm.elements.title.value = item.title;
    featureForm.elements.badge.value = item.badge || '';
    featureForm.elements.category.value = item.category || 'operations';
    featureForm.elements.summary.value = item.summary || '';
    featureForm.elements.ctaPkg.value = item.ctaPkg || '';
    featureForm.elements.sortOrder.value = String(item.sortOrder ?? 100);
    featureForm.elements.keywords.value = item.keywords || '';
    featureForm.elements.enabled.checked = Boolean(item.enabled);
    if (editorHeading) editorHeading.textContent = `Editing: ${item.title}`;
    if (deleteBtn) deleteBtn.hidden = BUILTIN_PROTECTED.has(item.id);
    if (editorErr) editorErr.hidden = true;
    featureForm.elements.title.focus();
  }

  function enterDashboard(payload) {
    features = Array.isArray(payload.features) ? payload.features : [];
    if (loginView) loginView.hidden = true;
    if (appView) appView.hidden = false;
    if (logoutBtn) logoutBtn.hidden = false;
    if (currentUserEl && payload.username) currentUserEl.textContent = payload.username;
    if (credForm && payload.username) credForm.elements.newUsername.value = payload.username;
    updateStorageStatus(payload.storageMode, payload.schemaMissing);
    renderFeatures();
    resetEditor();
  }

  function enterLogin() {
    if (appView) appView.hidden = true;
    if (logoutBtn) logoutBtn.hidden = true;
    if (loginView) loginView.hidden = false;
  }

  // Check session on page load
  api('GET', null, '?scope=admin').then((res) => {
    if (res.ok && res.data.authenticated) {
      enterDashboard(res.data);
    } else {
      enterLogin();
    }
  });

  if (loginForm) {
    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (loginErr) loginErr.hidden = true;
      const username = loginForm.elements.username.value.trim();
      const password = loginForm.elements.password.value;
      const res = await api('POST', { action: 'login', username, password });
      if (!res.ok) {
        if (loginErr) {
          loginErr.textContent = res.data.message || 'Invalid username or password.';
          loginErr.hidden = false;
        }
        return;
      }
      loginForm.reset();
      enterDashboard(res.data);
    });
  }

  if (logoutBtn) {
    logoutBtn.addEventListener('click', async () => {
      await api('POST', { action: 'logout' });
      enterLogin();
    });
  }

  if (featureListEl) {
    featureListEl.addEventListener('click', async (e) => {
      const toggleBtn = e.target.closest('[data-toggle-id]');
      if (toggleBtn) {
        const id = toggleBtn.dataset.toggleId;
        const item = features.find((f) => f.id === id);
        if (!item) return;
        const nextEnabled = !item.enabled;
        // Optimistic instant feedback
        item.enabled = nextEnabled;
        renderFeatures();

        const res = await api('POST', { action: 'toggle', id, enabled: nextEnabled });
        if (!res.ok) {
          item.enabled = !nextEnabled;
          renderFeatures();
          if (res.status === 401) enterLogin();
          return;
        }
        features = res.data.features || features;
        renderFeatures();
        showToast(`${item.title}: ${nextEnabled ? 'Live on website' : 'Hidden'}`);
        return;
      }

      const editBtn = e.target.closest('[data-edit-id]');
      if (editBtn) {
        const item = features.find((f) => f.id === editBtn.dataset.editId);
        if (item) loadIntoEditor(item);
      }
    });
  }

  if (newBtn) {
    newBtn.addEventListener('click', () => {
      resetEditor();
      featureForm?.elements?.title?.focus();
    });
  }

  if (editorResetBtn) {
    editorResetBtn.addEventListener('click', resetEditor);
  }

  if (featureForm) {
    featureForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (editorErr) editorErr.hidden = true;
      const feature = {
        id: featureForm.elements.id.value.trim(),
        title: featureForm.elements.title.value.trim(),
        badge: featureForm.elements.badge.value.trim(),
        category: featureForm.elements.category.value,
        summary: featureForm.elements.summary.value.trim(),
        ctaPkg: featureForm.elements.ctaPkg.value,
        sortOrder: Number(featureForm.elements.sortOrder.value || 100),
        keywords: featureForm.elements.keywords.value.trim(),
        enabled: featureForm.elements.enabled.checked,
      };

      const res = await api('POST', { action: 'save_feature', feature });
      if (!res.ok) {
        if (res.status === 401) return enterLogin();
        if (editorErr) {
          editorErr.textContent = res.data.message || 'Could not save feature.';
          editorErr.hidden = false;
        }
        return;
      }

      features = res.data.features || features;
      renderFeatures();
      resetEditor();
      showToast('Feature saved');
    });
  }

  if (deleteBtn) {
    deleteBtn.addEventListener('click', async () => {
      const id = featureForm?.elements?.id?.value?.trim();
      if (!id) return;
      const res = await api('POST', { action: 'delete_feature', id });
      if (!res.ok) {
        if (editorErr) {
          editorErr.textContent = res.data.message || 'Could not delete feature.';
          editorErr.hidden = false;
        }
        return;
      }
      features = res.data.features || features;
      renderFeatures();
      resetEditor();
      showToast('Feature removed');
    });
  }

  if (credForm) {
    credForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (credErr) credErr.hidden = true;
      if (credOk) credOk.hidden = true;

      const currentPassword = credForm.elements.currentPassword.value;
      const newUsername = credForm.elements.newUsername.value.trim();
      const newPassword = credForm.elements.newPassword.value;

      const res = await api('POST', {
        action: 'change_credentials',
        currentPassword,
        newUsername,
        newPassword,
      });

      if (!res.ok) {
        if (res.status === 401) return enterLogin();
        if (credErr) {
          credErr.textContent = res.data.message || 'Could not update credentials.';
          credErr.hidden = false;
        }
        return;
      }

      credForm.elements.currentPassword.value = '';
      credForm.elements.newPassword.value = '';
      if (currentUserEl) currentUserEl.textContent = res.data.username;
      if (credOk) {
        credOk.textContent = 'Saved. Use your new username and password next time you sign in.';
        credOk.hidden = false;
      }
    });
  }

  if (toggleSqlBtn && sqlDrawer) {
    toggleSqlBtn.addEventListener('click', () => {
      sqlDrawer.hidden = !sqlDrawer.hidden;
      toggleSqlBtn.textContent = sqlDrawer.hidden ? 'Show Supabase SQL' : 'Hide SQL';
    });
  }

  if (copySqlBtn) {
    copySqlBtn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(SUPABASE_SQL_SNIPPET);
        copySqlBtn.textContent = 'Copied SQL';
        setTimeout(() => {
          copySqlBtn.textContent = 'Copy SQL';
        }, 2000);
      } catch {}
    });
  }
})();
