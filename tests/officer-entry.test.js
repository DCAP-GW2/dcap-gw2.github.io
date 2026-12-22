import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const entry = read('officers/points/entry.js');
const html = read('officers/points/index.html');
const host = 'https://dcap-officers.hal-intania92.workers.dev';

test('Points links to a public sign-in page without log fields or an active default link', () => {
  assert.match(read('points/index.html'), /href="\.\.\/officers\/points\/"/);
  assert.match(html, /id="login"[^>]+hidden/);
  assert.ok(html.includes('connect-src ' + host));
  assert.doesNotMatch(html + entry, /<textarea|DISCORD_CLIENT_SECRET|OFFICER_IDS|SESSION_SECRET|localStorage|indexedDB|location\.search/);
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
