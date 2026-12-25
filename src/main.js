import { Game } from './Game.js';

async function initGame() {
  if (window.game) return;
  console.log('Initializing Payback 2...');

  const statusEl = document.querySelector('.loading-status');
  const setStatus = (msg) => {
    if (statusEl) statusEl.textContent = msg;
  };

  try {
    const game = new Game();
    window.game = game;

    await game.init((loaded, total) => {
      const pct = Math.round((loaded / Math.max(1, total)) * 100);
      setStatus(`Loading 3D City & Vehicles... ${pct}% (${loaded}/${total})`);
    });

    console.log('Payback 2 running!');

    const loader = document.getElementById('loading-overlay');
    if (loader) {
      loader.style.opacity = '0';
      setTimeout(() => loader.remove(), 400);
    }
  } catch (err) {
    console.error('Failed to initialize Payback 2:', err);
    const errBox = document.createElement('div');
    errBox.style.cssText =
      'position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);' +
      'color:#fff;background:rgba(220,30,30,0.92);padding:24px 32px;' +
      'border-radius:12px;font-family:sans-serif;text-align:center;z-index:99999;' +
      'box-shadow:0 8px 32px rgba(0,0,0,0.8);max-width:85%;';
    errBox.innerHTML = `
      <h2 style="margin:0 0 10px 0;font-size:22px;">Game Initialization Error</h2>
      <p style="margin:0 0 12px 0;font-size:14px;color:#fdd;">${err.message || 'WebGL context could not be created.'}</p>
      <p style="margin:0;font-size:12px;color:#ddd;">Please ensure WebGL and hardware acceleration are enabled in your browser or device.</p>
    `;
    document.body.appendChild(errBox);
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initGame);
} else {
  initGame();
}
