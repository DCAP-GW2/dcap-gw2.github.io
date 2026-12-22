import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const entry = read('officers/entry.js');
const html = read('officers/index.html');
const host = 'https://dcap-officers.hal-intania92.workers.dev';

test('Points links to a public sign-in page without log fields or an active default link', () => {
  assert.match(read('points/index.html'), /href="\.\.\/officers\/">Officer Portal<\/a>/);
  assert.match(html, /id="login"[^>]+hidden/);
  assert.ok(html.includes('connect-src ' + host));
  assert.doesNotMatch(html + entry, /<textarea|DISCORD_CLIENT_SECRET|OFFICER_IDS|SESSION_SECRET|localStorage|indexedDB|location\.search/);
});

test('The portal uses the short sign-in copy and links back to the site', () => {
  assert.ok(html.includes('<p class="eyebrow">OFFICER PORTAL</p>'));
  assert.ok(html.includes('Sign in with your Discord account to submit and review new logs.'));
  assert.ok(html.includes('href="../points/"'));
  assert.ok(html.includes('href="../css/style.css"'));
  assert.doesNotMatch(html, /entry-note|Officer pilot|\.\.\/\.\.\//);
});

test('Old officer bookmarks forward to the portal even without JavaScript', () => {
  const legacy = read('officers/points/index.html');
  assert.ok(legacy.includes('http-equiv="refresh" content="0; url=../"'));
  assert.ok(legacy.includes('<a href="../">'));
});

for (const scenario of ['ready', 'offline', 'unexpected', 'unconfigured']) {
  test('Portal availability check — ' + scenario, async () => {
    const elements = Object.fromEntries(['retry','login','notice'].map(id => [
      id, { addEventListener() {}, removeAttribute(key) { delete this[key]; } }
    ]));
    const fetch = async (url, options) => {
      assert.equal(url, host + '/auth/ready');
      assert.equal(options.credentials, 'omit');
      assert.equal(options.redirect, 'error');
      if (scenario === 'offline') throw new Error('Offline');
      return { ok: scenario !== 'unconfigured', text: async () =>
        scenario === 'unexpected' ? 'unknown' : 'dcap-officers-v1' };
    };
    await runInNewContext(entry, { document: { getElementById: id => elements[id] }, fetch, AbortSignal });
    assert.equal(elements.login.hidden, scenario !== 'ready');
    assert.equal(elements.login.href, scenario === 'ready' ? host + '/auth/discord' : undefined);
    assert.equal(elements.retry.hidden, scenario === 'ready');
  });
}
