import './style.css';
import { initBook, renderBook } from './book.js';
import { devLogin, readLaunchToken, type Me } from './auth.js';
import { DEV_LOGIN } from './config.js';
import { loadSettings } from './launcher.js';
import { net } from './net.js';
import { bridge } from './launcher-bridge.js';
import { connectLobby, initLobby, joinRoom, renderRatings } from './lobby.js';
import { enterProfile, initProfile } from './profile.js';
import { initRanks, renderRanks } from './ranks.js';
import { app } from './state.js';
import { watchPhone } from './phone.js';
import { initTable, render, tryResume } from './table.js';
import { $, $$ } from './ui.js';
import { av } from './launcher-av.js';

const VIEWS = ['play', 'lobby', 'book', 'ranks', 'player'];

function route() {
  const h = location.hash.slice(1);
  const v = VIEWS.includes(h) ? h : 'lobby';
  $$('.view').forEach(s => s.classList.toggle('on', s.id === v));
  $$('nav a').forEach(a => a.classList.toggle('on', a.dataset.v === v));
  if (v === 'book') renderBook();
  if (v === 'player') void enterProfile();
  if (v === 'ranks') void renderRanks();
  if (v === 'lobby' && app.me) void renderRatings();
  render();
  scrollTo(0, 0);
}

async function signIn(): Promise<Me> {
  const me = readLaunchToken();
  if (me) return me;
  const box = $('#login');
  box.hidden = false;
  if (!DEV_LOGIN) return new Promise(() => {});
  $('#devLogin').hidden = false;
  $('#loginMsg').textContent = 'No launcher sign-in found. This build allows a quick dev sign-in with just a name.';
  return new Promise(res => {
    $('#devLogin').addEventListener('submit', async e => {
      e.preventDefault();
      const n = $<HTMLInputElement>('#devName').value.trim();
      if (!n) return;
      try { const m = await devLogin(n); box.hidden = true; res(m); }
      catch (err: any) { $('#loginMsg').textContent = err.message; }
    });
  });
}

async function boot() {
  document.body.classList.toggle('in-launcher', bridge.inLauncher);
  app.me = await signIn();
  try { app.settings = await loadSettings(); } catch { app.offline = true; }
  av.useAccount(app.settings.shared);
  initTable(); initLobby(); initBook(); initRanks(); initProfile();
  watchPhone(render);
  addEventListener('hashchange', route);
  addEventListener('auth-expired', () => { $('#login').hidden = false; $('#loginMsg').textContent = 'Your sign-in expired. Open the game from your launcher again.'; });
  route();
  void connectLobby();
  // Opened from a friend's invite, or to watch (a friend's Watch button, or a TV): go straight there.
  const invited = bridge.takeJoin(), watch = bridge.takeWatch();
  if (invited) await joinRoom(() => net.joinTable(invited));
  else if (watch) await joinRoom(() => net.joinTable(watch, true), true);
  else if (await tryResume()) location.hash = 'play';
  if ('serviceWorker' in navigator && import.meta.env.PROD) navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`, { scope: import.meta.env.BASE_URL }).catch(() => {});
}

void boot();
