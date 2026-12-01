import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { rm } from 'node:fs/promises';
import { handleCmsRequest } from '../lib/cms.js';

function extractCookiePair(cookies = []) {
  const first = cookies[0] || '';
  return first.split(';')[0];
}

test('CMS defaults keep Compliance & EFRIS, Communications, and BOAT Connect OFF on public website', async () => {
  const tmpFile = path.join(os.tmpdir(), `boat-cms-test-${Date.now()}-1.json`);
  process.env.CMS_DATA_FILE = tmpFile;
  delete process.env.SUPABASE_URL;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;

  try {
    const pub = await handleCmsRequest({ method: 'GET', url: '/api/cms' });
    assert.equal(pub.status, 200);
    assert.equal(pub.json.ok, true);
    assert.equal(pub.json.flags['compliance-efris'], false);
    assert.equal(pub.json.flags['communications'], false);
    assert.equal(pub.json.flags['boat-connect'], false);
    assert.equal(pub.json.flags['accounting'], true);
    assert.equal(pub.json.features.some((f) => f.id === 'compliance-efris'), false);
    assert.equal(pub.json.features.some((f) => f.id === 'communications'), false);
    assert.equal(pub.json.features.some((f) => f.id === 'boat-connect'), false);
  } finally {
    await rm(tmpFile, { force: true });
  }
});

test('CMS enforces auth, toggles EFRIS/Communications/BOAT Connect, edits features, and updates admin credentials', async () => {
  const tmpFile = path.join(os.tmpdir(), `boat-cms-test-${Date.now()}-2.json`);
  process.env.CMS_DATA_FILE = tmpFile;
  delete process.env.SUPABASE_URL;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;

  try {
    // 1. Unauthenticated admin read & toggle must be blocked
    const unauthGet = await handleCmsRequest({ method: 'GET', url: '/api/cms?scope=admin' });
    assert.equal(unauthGet.status, 401);

    const unauthToggle = await handleCmsRequest({
      method: 'POST',
      url: '/api/cms',
      body: { action: 'toggle', id: 'compliance-efris', enabled: true },
    });
    assert.equal(unauthToggle.status, 401);

    // 2. Wrong password rejected
    const badLogin = await handleCmsRequest({
      method: 'POST',
      url: '/api/cms',
      body: { action: 'login', username: 'admin', password: 'wrong' },
      ip: '10.0.0.1',
    });
    assert.equal(badLogin.status, 401);

    // 3. Default admin / admin login succeeds
    const login = await handleCmsRequest({
      method: 'POST',
      url: '/api/cms',
      body: { action: 'login', username: 'admin', password: 'admin' },
      ip: '10.0.0.2',
    });
    assert.equal(login.status, 200);
    assert.equal(login.json.authenticated, true);
    assert.equal(login.json.features.length, 13);
    const cookie = extractCookiePair(login.cookies);
    assert.ok(cookie.startsWith('boat_cms_session='));

    // 4. Toggle Compliance & EFRIS ON -> now visible publicly
    const toggleOn = await handleCmsRequest({
      method: 'POST',
      url: '/api/cms',
      headers: { cookie },
      body: { action: 'toggle', id: 'compliance-efris', enabled: true },
    });
    assert.equal(toggleOn.status, 200);

    const pubAfterOn = await handleCmsRequest({ method: 'GET', url: '/api/cms' });
    assert.equal(pubAfterOn.json.flags['compliance-efris'], true);
    assert.equal(pubAfterOn.json.features.some((f) => f.id === 'compliance-efris'), true);

    // Toggle Compliance & EFRIS back OFF -> hidden again
    await handleCmsRequest({
      method: 'POST',
      url: '/api/cms',
      headers: { cookie },
      body: { action: 'toggle', id: 'compliance-efris', enabled: false },
    });
    const pubAfterOff = await handleCmsRequest({ method: 'GET', url: '/api/cms' });
    assert.equal(pubAfterOff.json.flags['compliance-efris'], false);
    assert.equal(pubAfterOff.json.features.some((f) => f.id === 'compliance-efris'), false);

    // 5. Protected built-in feature cannot be deleted accidentally
    const delProtected = await handleCmsRequest({
      method: 'POST',
      url: '/api/cms',
      headers: { cookie },
      body: { action: 'delete_feature', id: 'communications' },
    });
    assert.equal(delProtected.status, 400);

    // 6. Add and delete a custom feature
    const addCustom = await handleCmsRequest({
      method: 'POST',
      url: '/api/cms',
      headers: { cookie },
      body: {
        action: 'save_feature',
        feature: {
          title: 'Branch stock transfers',
          badge: 'Control stock',
          category: 'operations',
          summary: 'Move stock cleanly between Kampala and upcountry branches with full sign-off.',
          enabled: true,
        },
      },
    });
    assert.equal(addCustom.status, 200);
    assert.equal(addCustom.json.feature.id, 'branch-stock-transfers');

    const delCustom = await handleCmsRequest({
      method: 'POST',
      url: '/api/cms',
      headers: { cookie },
      body: { action: 'delete_feature', id: 'branch-stock-transfers' },
    });
    assert.equal(delCustom.status, 200);

    // 7. Change username & password -> invalidates old session cookie & old credentials
    const credChange = await handleCmsRequest({
      method: 'POST',
      url: '/api/cms',
      headers: { cookie },
      body: {
        action: 'change_credentials',
        currentPassword: 'admin',
        newUsername: 'founder',
        newPassword: 'StrongPassword2026!',
      },
    });
    assert.equal(credChange.status, 200);
    const newCookie = extractCookiePair(credChange.cookies);

    // Old cookie is immediately rejected
    const staleCheck = await handleCmsRequest({
      method: 'GET',
      url: '/api/cms?scope=admin',
      headers: { cookie },
    });
    assert.equal(staleCheck.status, 401);

    // Old admin/admin login rejected
    const oldCredLogin = await handleCmsRequest({
      method: 'POST',
      url: '/api/cms',
      body: { action: 'login', username: 'admin', password: 'admin' },
      ip: '10.0.0.3',
    });
    assert.equal(oldCredLogin.status, 401);

    // New cookie & new credentials work
    const freshCheck = await handleCmsRequest({
      method: 'GET',
      url: '/api/cms?scope=admin',
      headers: { cookie: newCookie },
    });
    assert.equal(freshCheck.status, 200);
    assert.equal(freshCheck.json.username, 'founder');
  } finally {
    await rm(tmpFile, { force: true });
    delete process.env.CMS_DATA_FILE;
  }
});
