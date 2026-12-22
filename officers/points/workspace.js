// This page handles navigation only. Login, session cookies and private data stay on the Worker.
const worker = 'https://dcap-officers.hal-intania92.workers.dev';
const frame = document.getElementById('workspace');
const starting = location.hash === '#login';
const signIn = () => location.replace('/officers/');

function openWorkspace() {
  history.replaceState(null, '', '/officers/points');
  let state = starting ? 'starting' : 'opening';
  function fallback() {
    state = 'fallback';
    document.getElementById('status').textContent = 'Unable to open the workspace here. Try signing in directly.';
    document.getElementById('direct').hidden = false;
  }
  const timer = setTimeout(fallback, 20000);
  window.addEventListener('message', event => {
    if (event.origin !== worker || event.source !== frame.contentWindow) return;
    const { type, proof } = event.data || {};
    if (type === 'signed-out') {
      clearTimeout(timer);
      signIn();
    } else if (type === 'fallback' && state !== 'active') {
      clearTimeout(timer);
      fallback();
    } else if (type === 'workspace' && state === 'opening') {
      clearTimeout(timer);
      state = 'active';
      document.querySelector('main').hidden = true;
      frame.hidden = false;
      // Some browsers size a cross-origin frame at a different zoom from its parent.
      // Give the child a hard upper bound without sharing any application data.
      function fit() {
        frame.contentWindow.postMessage({
          type: 'viewport', width: frame.clientWidth, height: frame.clientHeight
        }, worker);
      }
      fit();
      window.addEventListener('resize', fit);
    } else if (type === 'begin' && state === 'starting' &&
               typeof proof === 'string' && /^[A-Za-z0-9_-]{43}$/.test(proof)) {
      // Only a one-way challenge leaves the frame. Never put it in the address bar.
      state = 'authorizing';
      const form = document.createElement('form');
      form.method = 'post';
      form.action = worker + '/auth/discord';
      const field = document.createElement('input');
      field.type = 'hidden';
      field.name = 'proof';
      field.value = proof;
      form.append(field);
      document.body.append(form);
      form.submit();
    }
  });
  frame.src = worker + (starting ? '/frame/start' : '/frame/open');
  window.addEventListener('pageshow', event => {
    if (event.persisted) location.reload();
  });
}

if (window.top === window.self) openWorkspace();
