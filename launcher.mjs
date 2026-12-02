import { spawn } from 'node:child_process';
import { createApp, installId } from './server.mjs';

const url = 'http://127.0.0.1:4318';
function openBrowser() {
  console.log(`If your browser does not open, enter ${url} in its address bar.`);
  const browser = spawn('explorer.exe', [url], { windowsHide: true, stdio: 'ignore', shell: false });
  browser.on('error', () => console.log('Automatic browser opening is unavailable.'));
  browser.unref();
}

let existing = false;
try {
  const response = await fetch(url + '/api/health', { signal: AbortSignal.timeout(2000) });
  if (response.ok) {
    const health = await response.json();
    existing = health.app === 'sales-command-center' && health.installId === installId;
  }
} catch { /* A fresh launch normally has no server yet. */ }

if (existing) {
  openBrowser();
} else {
  const app = createApp();
  app.on('error', error => {
    console.error(error.code === 'EADDRINUSE'
      ? 'Port 4318 is already in use. Close any older Sales Command Center launch window, then open this launcher again. For another port, see README.md.'
      : `Unable to launch: ${error.message}`);
    process.exitCode = 1;
  });
  app.listen(4318, '127.0.0.1', () => {
    console.log('Sales Command Center is ready. Keep this window open or minimized.');
    openBrowser();
  });
}
