import crypto from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

export const DEFAULT_FEATURES = [
  {
    id: 'accounting',
    title: 'Books, cash & profit reports',
    badge: 'Manage money',
    category: 'finance',
    keywords: 'accounting chart of accounts journal entries general ledger bank reconciliation trial balance income statement balance sheet cash flow profit loss budgeting',
    summary: 'Keep clean daily books without doing the maths by hand. Track money in, money out, bank balances, budgets, profit and loss, and balance sheets.',
    ctaPkg: 'Finance foundation',
    ctaOrg: '',
    enabled: true,
    sortOrder: 10,
  },
  {
    id: 'purchases-expenses',
    title: 'Purchases & daily expenses',
    badge: 'Control spending',
    category: 'finance operations',
    keywords: 'purchases expenses supplier bills buying procurement',
    summary: 'Record supplier bills and daily shop or office spending. Buying stock updates both your store shelves and your supplier balances.',
    ctaPkg: 'Finance foundation',
    ctaOrg: '',
    enabled: true,
    sortOrder: 20,
  },
  {
    id: 'inventory-stock',
    title: 'Stock & store control',
    badge: 'Control stock',
    category: 'operations',
    keywords: 'inventory stock balances adjustments barcodes store requisitions shelves',
    summary: 'Know what is left on the shelf at any hour. Scan barcodes, approve store requests, and adjust stock counts with a clear record.',
    ctaPkg: 'Sales and service',
    ctaOrg: '',
    enabled: true,
    sortOrder: 30,
  },
  {
    id: 'sacco-mfi',
    title: 'SACCO, MFI & VSLA savings and loans',
    badge: 'Run operations',
    category: 'operations finance',
    keywords: 'sacco microfinance vsla members borrowers savings fixed deposits teller till cashbook loans approvals disbursement collections arrears',
    summary: 'Manage member accounts, savings, fixed deposits, daily teller till cash, loan approvals, repayments, and overdue follow-ups in one place.',
    ctaPkg: 'SACCO or MFI core',
    ctaOrg: 'SACCO',
    enabled: true,
    sortOrder: 40,
  },
  {
    id: 'school-finance',
    title: 'School fees & Vote Book',
    badge: 'Run operations',
    category: 'operations finance',
    keywords: 'school students parents classes fee structures bursaries invoices payments receipts balances petty cash vote book',
    summary: 'Bill term fees by class, apply bursaries, print parent receipts, see unpaid fee balances fast, and track petty cash and Vote Book spending.',
    ctaPkg: 'School finance',
    ctaOrg: 'School',
    enabled: true,
    sortOrder: 50,
  },
  {
    id: 'pos-hospitality-clinic',
    title: 'Shop POS, hotel & clinic billing',
    badge: 'Run operations',
    category: 'operations',
    keywords: 'pos retail wholesale credit sales hotel front desk guests kitchen room service clinic pharmacy patients consultations lab',
    summary: 'Ring counter sales fast, track credit customers, manage hotel check-ins and kitchen orders, or connect clinic visits and pharmacy stock to billing.',
    ctaPkg: 'Sales and service',
    ctaOrg: 'Retail & wholesale',
    enabled: true,
    sortOrder: 60,
  },
  {
    id: 'manufacturing',
    title: 'Production & factory costs',
    badge: 'Run operations',
    category: 'operations',
    keywords: 'manufacturing factory bills of materials bom work orders job cards quality production costing wip price lists',
    summary: 'Follow raw materials from the store through work orders, job cards, and quality checks so you know the true cost of every batch.',
    ctaPkg: 'Production operations',
    ctaOrg: 'Manufacturing',
    enabled: true,
    sortOrder: 70,
  },
  {
    id: 'cash-treasury',
    title: 'Cash control & company assets',
    badge: 'Protect cash',
    category: 'finance',
    keywords: 'cash control till reconciliation treasury fixed assets',
    summary: 'Balance daily till cash without end-of-day panic, and keep track of petty cash, treasury funds, and fixed assets.',
    ctaPkg: 'Finance foundation',
    ctaOrg: '',
    enabled: true,
    sortOrder: 80,
  },
  {
    id: 'payroll-staff',
    title: 'Staff roles, payroll & training',
    badge: 'Support people',
    category: 'people',
    keywords: 'payroll staff permissions pin login roles boat academy training',
    summary: 'Give each worker a simple PIN and only the screens their job needs. Run staff payroll and train new hires step by step with BOAT Academy.',
    ctaPkg: 'Finance foundation',
    ctaOrg: '',
    enabled: true,
    sortOrder: 90,
  },
  {
    id: 'integrations-admin',
    title: 'Excel imports & multi-branch workspaces',
    badge: 'Manage branches',
    category: 'connectivity',
    keywords: 'csv excel import multi-organization branches accounting practice client workspace permissions',
    summary: 'Import existing lists from Excel or CSV, and oversee several branches or accounting clients separately from one login.',
    ctaPkg: 'Client & multi-organization',
    ctaOrg: '',
    enabled: true,
    sortOrder: 100,
  },
  {
    id: 'compliance-efris',
    title: 'Compliance & EFRIS',
    badge: 'Meet compliance',
    category: 'compliance',
    keywords: 'efris tax mapping fiscal receipts offline recovery validation reconciliation ura',
    summary: 'Configurable EFRIS settings, product and tax mapping, fiscal rules and receipts, offline recovery, adjustments, validation, and accounting reconciliation.',
    ctaPkg: 'Finance foundation',
    ctaOrg: '',
    enabled: false,
    sortOrder: 110,
  },
  {
    id: 'communications',
    title: 'Communications & self-service',
    badge: 'Serve members & customers',
    category: 'people connectivity',
    keywords: 'communications hub statements reminders notifications self-service member portal client channel',
    summary: 'Communications hub, statements, reminders, notifications, and customer, member, or client channels when enabled for your setup.',
    ctaPkg: '',
    ctaOrg: '',
    enabled: false,
    sortOrder: 120,
  },
  {
    id: 'boat-connect',
    title: 'BOAT Connect, APIs & mobile-money connectors',
    badge: 'Connect systems',
    category: 'connectivity',
    keywords: 'boat connect api clients webhooks mobile money bank feed google sheets external accounting endpoints',
    summary: 'BOAT Connect API clients, webhooks, external accounting endpoints, Google Sheets mapping, and bank-feed or mobile-money connector designs.',
    ctaPkg: 'Client & multi-organization',
    ctaOrg: '',
    enabled: false,
    sortOrder: 130,
  },
];

const COOKIE_NAME = 'boat_cms_session';
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const loginAttempts = new Map();

function getSecret() {
  return (
    process.env.CMS_SESSION_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    'boat-cms-local-signing-secret-change-in-prod'
  );
}

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, expectedHex] = storedHash.split(':');
  if (!salt || !expectedHex) return false;
  const actual = crypto.scryptSync(String(password), salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

function hashFingerprint(passwordHash) {
  return crypto.createHash('sha256').update(String(passwordHash)).digest('hex').slice(0, 16);
}

export function createSessionToken(username, passwordHash) {
  const payload = Buffer.from(
    JSON.stringify({
      u: username,
      fp: hashFingerprint(passwordHash),
      exp: Date.now() + SESSION_TTL_MS,
    }),
    'utf8'
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', getSecret()).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifySessionToken(token, adminRecord) {
  if (!token || typeof token !== 'string' || !token.includes('.') || !adminRecord) return false;
  const [payload, sig] = token.split('.');
  const expectedSig = crypto.createHmac('sha256', getSecret()).update(payload).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!parsed || typeof parsed.exp !== 'number' || Date.now() > parsed.exp) return false;
    if (parsed.u !== adminRecord.username) return false;
    if (parsed.fp !== hashFingerprint(adminRecord.passwordHash)) return false;
    return true;
  } catch {
    return false;
  }
}

export function parseCookies(cookieHeader = '') {
  const out = {};
  String(cookieHeader || '')
    .split(';')
    .forEach((pair) => {
      const idx = pair.indexOf('=');
      if (idx > 0) {
        const k = pair.slice(0, idx).trim();
        const v = pair.slice(idx + 1).trim();
        out[k] = decodeURIComponent(v);
      }
    });
  return out;
}

export function makeCookieHeader(token, { clear = false } = {}) {
  const secure = process.env.VERCEL || process.env.NODE_ENV === 'production' ? '; Secure' : '';
  if (clear) {
    return `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${secure}`;
  }
  const maxAge = Math.floor(SESSION_TTL_MS / 1000);
  return `${COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure}`;
}

function getDefaultAdmin() {
  const username = (process.env.CMS_DEFAULT_USER || 'admin').trim() || 'admin';
  const pass = process.env.CMS_DEFAULT_PASS || 'admin';
  return { username, passwordHash: hashPassword(pass) };
}

function toDbRow(f) {
  return {
    id: f.id,
    title: f.title,
    badge: f.badge || 'Module',
    category: f.category || 'operations',
    keywords: f.keywords || '',
    summary: f.summary,
    cta_pkg: f.ctaPkg || '',
    cta_org: f.ctaOrg || '',
    enabled: Boolean(f.enabled),
    sort_order: Number(f.sortOrder ?? 100),
    updated_at: new Date().toISOString(),
  };
}

function fromDbRow(r) {
  return {
    id: r.id,
    title: r.title,
    badge: r.badge || 'Module',
    category: r.category || 'operations',
    keywords: r.keywords || '',
    summary: r.summary,
    ctaPkg: r.cta_pkg || '',
    ctaOrg: r.cta_org || '',
    enabled: Boolean(r.enabled),
    sortOrder: Number(r.sort_order ?? 100),
  };
}

function getLocalFilePath() {
  if (process.env.CMS_DATA_FILE) return process.env.CMS_DATA_FILE;
  const dir = process.env.BOOKINGS_DIR || (process.env.VERCEL ? '/tmp' : path.resolve('data'));
  return path.join(dir, 'cms.json');
}

async function readLocalStore() {
  const file = getLocalFilePath();
  try {
    const raw = JSON.parse(await readFile(file, 'utf8'));
    const features = Array.isArray(raw.features) && raw.features.length
      ? raw.features
      : DEFAULT_FEATURES.map((f) => ({ ...f }));
    const admin = raw.admin?.username && raw.admin?.passwordHash ? raw.admin : getDefaultAdmin();
    if (!raw.admin || !raw.features) {
      await writeLocalStore({ features, admin });
    }
    return { mode: process.env.VERCEL ? 'tmp-fallback' : 'local-file', schemaMissing: false, features, admin };
  } catch {
    const initial = {
      features: DEFAULT_FEATURES.map((f) => ({ ...f })),
      admin: getDefaultAdmin(),
    };
    await writeLocalStore(initial);
    return { mode: process.env.VERCEL ? 'tmp-fallback' : 'local-file', schemaMissing: false, ...initial };
  }
}

async function writeLocalStore(data) {
  const file = getLocalFilePath();
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, JSON.stringify(data, null, 2), 'utf8');
}

async function sbFetch(pathname, options = {}) {
  const base = process.env.SUPABASE_URL.replace(/\/$/, '');
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return fetch(`${base}/rest/v1/${pathname}`, {
    ...options,
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });
}

async function loadState() {
  const hasSupabase = Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
  if (!hasSupabase) {
    return readLocalStore();
  }

  try {
    const [featRes, adminRes] = await Promise.all([
      sbFetch('cms_features?select=*&order=sort_order.asc,id.asc'),
      sbFetch('cms_admin?select=*&id=eq.1'),
    ]);

    if (!featRes.ok || !adminRes.ok) {
      // Schema SQL has not been pasted into Supabase yet; fall back safely without breaking public pages
      const local = await readLocalStore();
      return { ...local, mode: 'supabase-needs-sql', schemaMissing: true };
    }

    let featRows = await featRes.json();
    let adminRows = await adminRes.json();

    if (!Array.isArray(featRows) || featRows.length === 0) {
      const seedRows = DEFAULT_FEATURES.map(toDbRow);
      const seedRes = await sbFetch('cms_features', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
        body: JSON.stringify(seedRows),
      });
      if (seedRes.ok) featRows = await seedRes.json();
      else featRows = seedRows;
    }

    let admin;
    if (!Array.isArray(adminRows) || adminRows.length === 0) {
      const def = getDefaultAdmin();
      await sbFetch('cms_admin', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify({
          id: 1,
          username: def.username,
          password_hash: def.passwordHash,
          updated_at: new Date().toISOString(),
        }),
      });
      admin = def;
    } else {
      admin = {
        username: adminRows[0].username,
        passwordHash: adminRows[0].password_hash,
      };
    }

    return {
      mode: 'supabase',
      schemaMissing: false,
      features: featRows.map(fromDbRow).sort((a, b) => a.sortOrder - b.sortOrder),
      admin,
    };
  } catch (err) {
    console.error('[cms] Supabase read fallback:', err?.message || err);
    const local = await readLocalStore();
    return { ...local, mode: 'supabase-unreachable', schemaMissing: false };
  }
}

async function saveFeatureRecord(feature, currentState) {
  if (currentState.mode === 'supabase') {
    const res = await sbFetch('cms_features', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify(toDbRow(feature)),
    });
    if (!res.ok) throw new Error(`Supabase save failed (${res.status})`);
    return;
  }
  const idx = currentState.features.findIndex((f) => f.id === feature.id);
  const nextFeatures = [...currentState.features];
  if (idx >= 0) nextFeatures[idx] = feature;
  else nextFeatures.push(feature);
  nextFeatures.sort((a, b) => a.sortOrder - b.sortOrder);
  await writeLocalStore({ features: nextFeatures, admin: currentState.admin });
}

async function removeFeatureRecord(id, currentState) {
  if (currentState.mode === 'supabase') {
    const res = await sbFetch(`cms_features?id=eq.${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (!res.ok) throw new Error(`Supabase delete failed (${res.status})`);
    return;
  }
  const nextFeatures = currentState.features.filter((f) => f.id !== id);
  await writeLocalStore({ features: nextFeatures, admin: currentState.admin });
}

async function saveAdminRecord(admin, currentState) {
  if (currentState.mode === 'supabase') {
    const res = await sbFetch('cms_admin', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify({
        id: 1,
        username: admin.username,
        password_hash: admin.passwordHash,
        updated_at: new Date().toISOString(),
      }),
    });
    if (!res.ok) throw new Error(`Supabase admin update failed (${res.status})`);
    return;
  }
  await writeLocalStore({ features: currentState.features, admin });
}

const VALID_CATEGORIES = ['operations', 'finance', 'compliance', 'people', 'connectivity'];

function sanitizeFeatureInput(input, existing = null) {
  const rawTitle = String(input?.title ?? existing?.title ?? '').trim();
  const rawSummary = String(input?.summary ?? existing?.summary ?? '').trim();
  const rawBadge = String(input?.badge ?? existing?.badge ?? 'Module').trim() || 'Module';
  const rawKeywords = String(input?.keywords ?? existing?.keywords ?? '').trim();
  const rawCtaPkg = String(input?.ctaPkg ?? existing?.ctaPkg ?? '').trim();
  const rawCtaOrg = String(input?.ctaOrg ?? existing?.ctaOrg ?? '').trim();

  if (rawTitle.length < 2 || rawTitle.length > 90) {
    return { error: 'Feature title must be between 2 and 90 characters.' };
  }
  if (rawSummary.length < 10 || rawSummary.length > 420) {
    return { error: 'Feature description must be between 10 and 420 characters.' };
  }

  let id = existing?.id || String(input?.id || '').trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '');
  if (!id) {
    id = rawTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48) || `feature-${Date.now()}`;
  }

  const rawCats = String(input?.category ?? existing?.category ?? 'operations')
    .toLowerCase()
    .split(/\s+/)
    .filter((c) => VALID_CATEGORIES.includes(c));
  const category = rawCats.length ? Array.from(new Set(rawCats)).join(' ') : 'operations';

  const enabled = input?.enabled !== undefined ? Boolean(input.enabled) : Boolean(existing?.enabled ?? true);
  const sortOrder = Number.isFinite(Number(input?.sortOrder))
    ? Number(input.sortOrder)
    : Number(existing?.sortOrder ?? 130);

  return {
    feature: {
      id,
      title: rawTitle,
      badge: rawBadge.slice(0, 40),
      category,
      keywords: rawKeywords.slice(0, 300),
      summary: rawSummary,
      ctaPkg: rawCtaPkg.slice(0, 80),
      ctaOrg: rawCtaOrg.slice(0, 80),
      enabled,
      sortOrder,
    },
  };
}

function checkLoginRateLimit(ip = 'local') {
  const now = Date.now();
  const rec = loginAttempts.get(ip);
  if (!rec || now > rec.resetAt) {
    loginAttempts.set(ip, { count: 1, resetAt: now + 10 * 60 * 1000 });
    return true;
  }
  if (rec.count >= 12) return false;
  rec.count += 1;
  return true;
}

export async function handleCmsRequest({ method, url, headers = {}, body = null, ip = 'local' }) {
  const parsedUrl = new URL(url, 'http://localhost');
  const scope = parsedUrl.searchParams.get('scope') || 'public';
  const state = await loadState();
  const cookies = parseCookies(headers.cookie || headers.Cookie || '');
  const isAuthed = verifySessionToken(cookies[COOKIE_NAME], state.admin);

  if (method === 'GET') {
    if (scope === 'admin') {
      if (!isAuthed) {
        return {
          status: 401,
          json: { ok: false, authenticated: false, message: 'Please sign in to manage features.' },
        };
      }
      return {
        status: 200,
        json: {
          ok: true,
          authenticated: true,
          username: state.admin.username,
          storageMode: state.mode,
          schemaMissing: state.schemaMissing,
          features: state.features,
        },
      };
    }

    // Public read: expose feature flags + enabled feature cards
    const flags = {};
    state.features.forEach((f) => {
      flags[f.id] = Boolean(f.enabled);
    });
    return {
      status: 200,
      json: {
        ok: true,
        flags,
        features: state.features.filter((f) => f.enabled),
      },
    };
  }

  if (method !== 'POST') {
    return { status: 405, json: { ok: false, message: 'Method not allowed.' } };
  }

  const action = String(body?.action || '').trim();

  if (action === 'login') {
    if (!checkLoginRateLimit(ip)) {
      return { status: 429, json: { ok: false, message: 'Too many login attempts. Please wait a few minutes.' } };
    }
    const username = String(body?.username || '').trim();
    const password = String(body?.password || '');
    if (username !== state.admin.username || !verifyPassword(password, state.admin.passwordHash)) {
      return { status: 401, json: { ok: false, message: 'Invalid username or password.' } };
    }
    loginAttempts.delete(ip);
    const token = createSessionToken(state.admin.username, state.admin.passwordHash);
    return {
      status: 200,
      cookies: [makeCookieHeader(token)],
      json: {
        ok: true,
        authenticated: true,
        username: state.admin.username,
        storageMode: state.mode,
        schemaMissing: state.schemaMissing,
        features: state.features,
      },
    };
  }

  if (action === 'logout') {
    return {
      status: 200,
      cookies: [makeCookieHeader('', { clear: true })],
      json: { ok: true },
    };
  }

  if (!isAuthed) {
    return { status: 401, json: { ok: false, message: 'Session expired. Please sign in again.' } };
  }

  if (action === 'toggle') {
    const id = String(body?.id || '').trim();
    const target = state.features.find((f) => f.id === id);
    if (!target) return { status: 404, json: { ok: false, message: 'Feature not found.' } };
    const updated = { ...target, enabled: Boolean(body?.enabled) };
    await saveFeatureRecord(updated, state);
    const refreshed = await loadState();
    return { status: 200, json: { ok: true, feature: updated, features: refreshed.features } };
  }

  if (action === 'save_feature') {
    const existing = state.features.find((f) => f.id === String(body?.feature?.id || '').trim()) || null;
    const { feature, error } = sanitizeFeatureInput(body?.feature, existing);
    if (error) return { status: 400, json: { ok: false, message: error } };
    await saveFeatureRecord(feature, state);
    const refreshed = await loadState();
    return { status: 200, json: { ok: true, feature, features: refreshed.features } };
  }

  if (action === 'delete_feature') {
    const id = String(body?.id || '').trim();
    const coreIds = new Set(['compliance-efris', 'communications', 'boat-connect']);
    if (coreIds.has(id)) {
      return { status: 400, json: { ok: false, message: 'Use the toggle switch to turn this built-in feature off instead of deleting it.' } };
    }
    await removeFeatureRecord(id, state);
    const refreshed = await loadState();
    return { status: 200, json: { ok: true, features: refreshed.features } };
  }

  if (action === 'change_credentials') {
    const currentPassword = String(body?.currentPassword || '');
    const newUsername = String(body?.newUsername || '').trim();
    const newPassword = String(body?.newPassword || '');

    if (!verifyPassword(currentPassword, state.admin.passwordHash)) {
      return { status: 400, json: { ok: false, message: 'Your current password is incorrect.' } };
    }
    if (newUsername.length < 3 || newUsername.length > 50 || /\s/.test(newUsername)) {
      return { status: 400, json: { ok: false, message: 'Username must be 3 to 50 characters with no spaces.' } };
    }
    if (newPassword.length < 4 || newPassword.length > 120) {
      return { status: 400, json: { ok: false, message: 'New password must be at least 4 characters.' } };
    }

    const nextAdmin = {
      username: newUsername,
      passwordHash: hashPassword(newPassword),
    };
    await saveAdminRecord(nextAdmin, state);
    const freshToken = createSessionToken(nextAdmin.username, nextAdmin.passwordHash);
    return {
      status: 200,
      cookies: [makeCookieHeader(freshToken)],
      json: {
        ok: true,
        username: nextAdmin.username,
        message: 'Admin username and password updated.',
      },
    };
  }

  return { status: 400, json: { ok: false, message: 'Unknown CMS action.' } };
}
