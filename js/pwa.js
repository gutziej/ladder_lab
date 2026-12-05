/* pwa.js — makes Ladder Lab installable and usable offline.
   The service worker (sw.js) keeps a copy of the app's files on the device. */
{
  const btn = document.getElementById('installbtn'), hint = document.getElementById('installhint');
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  let framed = false;
  try { framed = window.top !== window; } catch { framed = true; }

  hint.innerHTML = standalone ? 'Installed. You are using the home-screen app, and it works offline.'
    : framed ? 'Installing works once Ladder Lab is on its own web address (for example GitHub Pages), not inside this preview.'
    : ios ? 'On iPhone or iPad: open this page in <b>Safari</b>, tap the <b>Share</b> button, then <b>Add to Home Screen</b>.'
    : 'On Android: in Chrome, tap the <b>⋮</b> menu, then <b>Install app</b> (or <b>Add to Home screen</b>). On a computer, use the install icon in the address bar.';

  // Chrome / Edge / Android: show our own Install button when the browser allows it
  let deferred = null;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; btn.hidden = false; });
  btn.addEventListener('click', async () => {
    if (!deferred) return;
    deferred.prompt();
    try { await deferred.userChoice; } catch { /* dismissed */ }
    deferred = null; btn.hidden = true;
  });
  window.addEventListener('appinstalled', () => { btn.hidden = true; hint.textContent = 'Installed. Look for Ladder Lab on your home screen.'; });

  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol) && !framed) {
    navigator.serviceWorker.register('sw.js').catch(() => { /* offline copy not available */ });
  }
}
