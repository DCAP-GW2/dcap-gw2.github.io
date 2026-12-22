// The Worker owns the entire OAuth flow. Pages receives neither a callback nor a session.
const origin = 'https://dcap-officers.hal-intania92.workers.dev';
const login = document.getElementById('login');
const retry = document.getElementById('retry');
const notice = document.getElementById('notice');

async function checkPortal() {
  retry.hidden = login.hidden = true;
  notice.textContent = 'Checking portal availability…';
  try {
    const response = await fetch(origin + '/auth/ready', {
      credentials: 'omit', cache: 'no-store', redirect: 'error',
      signal: AbortSignal.timeout(6000)
    });
    if (!response.ok || await response.text() !== 'dcap-officers-v1') {
      throw new Error('Unavailable');
    }
    login.href = '/officers/points/#login';
    login.hidden = false;
    notice.textContent = '';
  } catch {
    login.removeAttribute('href');
    notice.textContent = 'Officer sign-in is unavailable. Please try again later.';
    retry.hidden = false;
  }
}

retry.addEventListener('click', checkPortal);
checkPortal();
