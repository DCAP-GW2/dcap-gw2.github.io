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

test('The workspace is isolated and retains a sign-in link for old bookmarks', () => {
  const page = read('officers/points/index.html');
  assert.ok(page.includes('frame-src ' + host + ';'));
  assert.ok(page.includes('href="/officers/"'));
  assert.doesNotMatch(page, /<textarea|allow-same-origin|DISCORD_CLIENT_SECRET|SESSION_SECRET/);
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
    assert.equal(elements.login.href, scenario === 'ready' ? '/officers/points/#login' : undefined);
    assert.equal(elements.retry.hidden, scenario === 'ready');
  });
}

function launch(hash = '') {
  const callbacks = {}, sent = [], main = {}, direct = {hidden:true}, status = {};
  const workspace = {clientWidth:360, clientHeight:760, hidden:true,
    contentWindow:{postMessage(msg,target){workspace.last=[msg.type,msg.width,msg.height,target]}}};
  const location = {hash,replace(path){this.destination=path}};
  const window = {addEventListener(type,fn){callbacks[type]=fn}};
  window.top = window.self = window;
  const document = {
    getElementById: id => ({workspace,direct,status})[id],
    querySelector: () => main,
    createElement: tag => tag === 'form' ? {
      append(field){this.field=field},submit(){sent.push(this)}
    } : {},
    body:{append(){}}
  };
  runInNewContext(read('officers/points/workspace.js'), {
    window,document,location,history:{replaceState(a,b,path){location.path=path}},
    setTimeout(){},clearTimeout(){}
  });
  const receive = (type,proof,origin=host,source=workspace.contentWindow) =>
    callbacks.message({origin,source,data:{type,proof}});
  return {workspace,main,sent,receive,location,direct,callbacks};
}

test('Only the intended frame can start a single Discord authorization', () => {
  const {workspace,receive,sent,location} = launch('#login');
  assert.equal(workspace.src,host+'/frame/start');
  assert.equal(location.path,'/officers/points');
  const challenge = 'a'.repeat(43);
  receive('begin',challenge,'https://example.org');
  receive('begin',challenge,host,{});
  receive('begin','invalid');
  assert.equal(sent.length,0);
  receive('begin',challenge);
  receive('begin',challenge);
  assert.equal(sent.length,1);
  assert.equal(sent[0].method,'post');
  assert.equal(sent[0].action,host+'/auth/discord');
  assert.equal(sent[0].field.value,challenge);
});

test('The signed-in view supports sign-out, bookmarks and blocked-cookie fallback', () => {
  const {workspace,main,receive,location} = launch();
  assert.equal(workspace.src,host+'/frame/open');
  receive('workspace',null,'https://example.org');
  assert.equal(workspace.hidden,true);
  receive('workspace');
  assert.equal(workspace.hidden,false);
  assert.equal(main.hidden,true);
  receive('signed-out');
  assert.equal(location.destination,'/officers/');
  const blocked=launch('#login');
  blocked.receive('fallback');
  assert.equal(blocked.direct.hidden,false);
});


test('Frame sizing is sent only to the private workspace and follows rotation', () => {
  const {workspace,receive,callbacks} = launch();
  assert.equal(workspace.last,undefined);
  receive('workspace');
  assert.deepEqual(workspace.last,['viewport',360,760,host]);
  workspace.clientWidth=760;
  workspace.clientHeight=360;
  callbacks.resize();
  assert.deepEqual(workspace.last,['viewport',760,360,host]);
});
