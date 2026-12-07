import { Board, ROWS, COLS, toLogicalGravity, shuffleArray } from './board.js';
import * as C from './config.js';
import { emojiUrl, THEMES } from './emoji-data.js';
import * as S from './sound.js';
import * as LB from './leaderboard.js';
import { createBackdrop } from './backdrop.js';

// ---------------------------------------------------------------- tiện ích
const $ = (sel) => document.querySelector(sel);
const NAME_KEY = 'noi-emoji-name';
const MARGIN = 0.6; // khoảng viền (tính theo cỡ ô) để vẽ đường nối đi vòng ngoài
const fmt = (n) => Math.round(n).toLocaleString('vi-VN');
const esc = (s) =>
  String(s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
const ei = (ch, cls = 'ei') => `<img class="${cls}" src="${emojiUrl(ch)}" alt="${ch}" draggable="false" decoding="async">`;
const mmss = (sec) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;

// Ảnh emoji lỗi (mất mạng/CDN chặn) thì hiện emoji của hệ thống thay thế
document.addEventListener(
  'error',
  (e) => {
    const img = e.target;
    if (img instanceof HTMLImageElement && img.alt) {
      const span = document.createElement('span');
      span.className = img.className + ' native';
      span.textContent = img.alt;
      img.replaceWith(span);
    }
  },
  true
);

function fillEmojiSlots(root = document) {
  root.querySelectorAll('[data-emoji]').forEach((el) => {
    el.innerHTML = ei(el.dataset.emoji);
  });
}

// ---------------------------------------------------------------- DOM
const el = {
  start: $('#screen-start'),
  game: $('#screen-game'),
  form: $('#start-form'),
  name: $('#player-name'),
  nameHint: $('#name-hint'),
  lbStart: $('#lb-start'),
  lbStatusStart: $('#lb-status-start'),
  brandTiles: $('#brand-tiles'),
  wrap: $('#board-wrap'),
  board: $('#board'),
  lines: $('#lines'),
  hudRound: $('#hud-round'),
  hudTheme: $('#hud-theme'),
  hudTime: $('#hud-time'),
  hudTimerBox: $('#hud-timer-box'),
  hudBar: $('#hud-timebar'),
  hudScore: $('#hud-score'),
  hudGravity: $('#hud-gravity'),
  btnQuit: $('#btn-quit'),
  btnHint: $('#btn-hint'),
  hintCount: $('#hint-count'),
  btnShuffle: $('#btn-shuffle'),
  shuffleCount: $('#shuffle-count'),
  btnHelp: $('#btn-help'),
  helpIco: $('#help-ico'),
  helpLabel: $('#help-label'),
  helpLeft: $('#help-left'),
  btnSound: $('#btn-sound'),
  soundIco: $('#sound-ico'),
  soundLabel: $('#sound-label'),
  modeBanner: $('#mode-banner'),
  modeText: $('#mode-text'),
  modeCancel: $('#mode-cancel'),
  toasts: $('#toast-zone'),
  overlay: $('#overlay'),
  sheet: $('#sheet'),
  confetti: $('#confetti'),
  bgCanvas: $('#bg-canvas'),
};

// ---------------------------------------------------------------- trạng thái
const state = {
  name: '',
  round: 1,
  score: 0,
  shuffles: C.START_SHUFFLES,
  hintsLeft: C.HINTS_PER_ROUND,
  cfg: null,
  emojis: [], // loại -> ký tự emoji
  board: null,
  status: 'idle', // idle | intro | playing | between | over
  endTime: 0,
  roundStartedAt: 0,
  playSeconds: 0,
  roundPairPoints: 0,
  selected: null, // id quân đang chọn
  hintIds: [],
  help: null, // id trợ giúp đang giữ (nhận ở vòng mốc, giữ được C.HELP_ROUNDS vòng)
  helpFrom: 0, // vòng nhận trợ giúp
  helpUntil: 0, // vòng cuối còn dùng được
  helpUsed: false,
  helpExpired: null, // trợ giúp vừa hết hạn vì không dùng (để báo ở đầu vòng)
  helpsGiven: [], // trợ giúp đã nhận trong ván này (không lặp lại)
  shield: false,
  noGravity: false, // trợ giúp "Tắt dồn quân" đang bật trong vòng này
  chaosPrev: null, // hướng vừa dồn ở vòng rối tung (theo màn hình)
  mode: null, // 'bomb' | 'free'
  xrayUntil: 0,
  portrait: false,
  tile: 40,
  busy: false,
  lastTickSec: null,
  submitted: false,
};
const tileEls = new Map();
let timerHandle = null;

// ---------------------------------------------------------------- màn hình
let backdrop = null;
function showScreen(name) {
  el.start.classList.toggle('active', name === 'start');
  el.game.classList.toggle('active', name === 'game');
  backdrop ??= createBackdrop(el.bgCanvas);
  if (name === 'start') backdrop.start();
  else backdrop.stop();
  // Vào màn chơi: khoá zoom và thu về 100% nếu đang phóng to; về trang chủ: mở lại zoom
  setZoomLock(name === 'game');
  if (name === 'game') snapZoomBack();
}

// Màu của chủ đề vòng hiện tại: dùng cho nền màn chơi, viền bàn, số vòng, hộp thoại
function applyTheme(theme) {
  const root = document.documentElement.style;
  root.setProperty('--accent-rgb', theme.rgb);
  root.setProperty('--accent2-rgb', theme.rgb2);
}

// ---------------------------------------------------------------- chống zoom (điện thoại, iPad)
// Trang chủ: vẫn cho phóng to bằng 2 ngón để đọc chữ (CSS chỉ tắt "chạm 2 lần để zoom").
// Màn chơi và hộp thoại: khoá zoom hoàn toàn. Nếu trang lỡ đang phóng to (zoom từ trang chủ,
// xoay máy, hoặc Safari bỏ qua CSS) thì tự thu về 100%, để thanh Gợi ý / Đổi vị trí / Trợ giúp
// luôn nằm trong màn hình.
const viewportMeta = document.querySelector('meta[name="viewport"]');
const VIEWPORT_FREE = viewportMeta?.content ?? '';
const VIEWPORT_LOCKED = `${VIEWPORT_FREE}, maximum-scale=1`;
const inPlay = () => el.game.classList.contains('active') || !el.overlay.hidden;
const isZoomed = () => (window.visualViewport?.scale ?? 1) > 1.01;

function setZoomLock(lock) {
  if (!viewportMeta) return;
  const want = lock ? VIEWPORT_LOCKED : VIEWPORT_FREE;
  if (viewportMeta.content !== want) viewportMeta.content = want;
}

// Đổi qua lại thẻ viewport buộc trình duyệt tính lại tỉ lệ, nhờ vậy trang thu về 100%
function snapZoomBack(retry = true) {
  if (!viewportMeta || !isZoomed()) return;
  viewportMeta.content = VIEWPORT_FREE;
  requestAnimationFrame(() => {
    viewportMeta.content = VIEWPORT_LOCKED;
    if (retry) setTimeout(() => inPlay() && snapZoomBack(false), 400); // một số bản Safari cần thêm một nhịp
  });
}

// Trang bị phóng to giữa lúc chơi: đợi cử chỉ kết thúc rồi thu về
let zoomTimer = 0;
window.visualViewport?.addEventListener('resize', () => {
  if (!inPlay()) return;
  clearTimeout(zoomTimer);
  zoomTimer = setTimeout(snapZoomBack, 300);
});

// Safari (iPhone, iPad) có sự kiện riêng cho cử chỉ 2 ngón: chặn khi đang chơi
const blockGesture = (e) => {
  if (inPlay()) e.preventDefault();
};
for (const type of ['gesturestart', 'gesturechange', 'gestureend']) {
  document.addEventListener(type, blockGesture, { passive: false });
}

// Phòng khi Safari bỏ qua touch-action (iOS đời cũ): lần chạm thứ 2 quá nhanh ở chỗ không phải
// nút bấm thì không cho trình duyệt hiểu là "chạm 2 lần để zoom". Nút bấm không bị chặn để
// "click" vẫn chạy; quân cờ chọn bằng pointerdown nên cũng không bị ảnh hưởng.
let lastTouchEnd = -Infinity;
document.addEventListener(
  'touchend',
  (e) => {
    const quick = e.timeStamp - lastTouchEnd < 350;
    lastTouchEnd = e.timeStamp;
    if (quick && inPlay() && e.cancelable && !e.target.closest?.('button, input, a, label')) e.preventDefault();
  },
  { passive: false }
);

function openModal(html, { onMount } = {}) {
  el.sheet.innerHTML = html;
  el.overlay.hidden = false;
  el.sheet.scrollTop = 0;
  onMount?.(el.sheet);
}
function closeModal() {
  el.overlay.hidden = true;
  el.sheet.innerHTML = '';
  LB.stopPolling();
}

function toast(html, kind = '', life = 2200) {
  const t = document.createElement('div');
  t.className = `toast ${kind}`;
  t.style.setProperty('--life', `${life}ms`);
  t.innerHTML = html;
  el.toasts.appendChild(t);
  setTimeout(() => t.remove(), life + 400);
}

// ---------------------------------------------------------------- bảng xếp hạng
function lbRows(entries, highlightId = null) {
  if (!entries.length) return `<li class="lb-empty">Chưa có ai trên bảng. Hãy là người đầu tiên!</li>`;
  const medals = ['🥇', '🥈', '🥉'];
  return entries
    .map((e, i) => {
      const mine = highlightId != null ? String(e.id) === String(highlightId) : LB.isMine(e);
      const rank = i < 3 ? ei(medals[i]) : i + 1;
      const crown = e.cleared ? ei('👑') : '';
      return `<li class="lb-row${mine ? ' mine' : ''}">
        <span class="lb-rank">${rank}</span>
        <span class="lb-name">${esc(e.name)}${crown}</span>
        <span class="lb-round">V${e.round}</span>
        <span class="lb-score">${fmt(e.score)}</span>
      </li>`;
    })
    .join('');
}

function lbStatusText() {
  return LB.getMode() === 'online'
    ? { text: 'Trực tuyến · tự cập nhật', cls: 'lb-status online' }
    : { text: 'Lưu trên máy này', cls: 'lb-status' };
}

function bindLeaderboard(listEl, statusEl, highlightId = null) {
  LB.startPolling((entries) => {
    if (!listEl.isConnected) return;
    listEl.innerHTML = lbRows(entries, highlightId);
    if (statusEl) {
      const s = lbStatusText();
      statusEl.textContent = s.text;
      statusEl.className = s.cls;
    }
  });
}

// ---------------------------------------------------------------- màn hình chính
function initStart() {
  fillEmojiSlots();
  el.brandTiles.innerHTML = THEMES.map(
    (t) => `<div class="mini" style="--rgb: ${t.rgb}">${ei(t.icon, '')}</div>`
  ).join('');
  el.name.value = localStorage.getItem(NAME_KEY) || '';
  if (el.name.value) el.nameHint.textContent = 'Chào mừng trở lại! Bạn có thể đổi tên ở đây.';
  renderSoundBtn();

  el.form.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = el.name.value.replace(/\s+/g, ' ').trim().slice(0, 20);
    if (!name) {
      el.nameHint.textContent = 'Bạn cần nhập tên để lên bảng xếp hạng.';
      el.nameHint.classList.add('err');
      el.name.focus();
      return;
    }
    el.nameHint.classList.remove('err');
    localStorage.setItem(NAME_KEY, name);
    el.name.blur();
    S.unlockAudio();
    startGame(name);
  });

  goHome();
}

function goHome() {
  stopTimer();
  closeModal();
  state.status = 'idle';
  showScreen('start');
  bindLeaderboard(el.lbStart, el.lbStatusStart);
}

// ---------------------------------------------------------------- bố cục bàn cờ
function measure() {
  const r = el.wrap.getBoundingClientRect();
  const cs = getComputedStyle(el.wrap);
  const W = r.width - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  const H = r.height - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
  const M = MARGIN * 2;
  const tLand = Math.min(W / (COLS + M), H / (ROWS + M));
  const tPort = Math.min(W / (ROWS + M), H / (COLS + M));
  const portrait = tPort > tLand;
  const tile = Math.max(20, Math.floor(Math.min(80, portrait ? tPort : tLand)));
  return { portrait, tile };
}

function cellXY(r, c) {
  const t = state.tile;
  const dc = state.portrait ? r : c;
  const dr = state.portrait ? c : r;
  return { x: MARGIN * t + (dc - 1) * t, y: MARGIN * t + (dr - 1) * t };
}
const cellCenter = (r, c) => {
  const { x, y } = cellXY(r, c);
  return { x: x + state.tile / 2, y: y + state.tile / 2 };
};

function layout(instant = true) {
  if (!state.board) return;
  const { portrait, tile } = measure();
  state.portrait = portrait;
  state.tile = tile;
  const dCols = portrait ? ROWS : COLS;
  const dRows = portrait ? COLS : ROWS;
  const w = (dCols + MARGIN * 2) * tile;
  const h = (dRows + MARGIN * 2) * tile;
  el.board.style.width = `${w}px`;
  el.board.style.height = `${h}px`;
  el.board.style.setProperty('--t', `${tile}px`);
  el.lines.setAttribute('viewBox', `0 0 ${w} ${h}`);
  if (instant) el.board.classList.add('no-anim');
  positionTiles();
  if (instant) {
    void el.board.offsetWidth;
    requestAnimationFrame(() => el.board.classList.remove('no-anim'));
  }
  renderHud();
}

function positionTiles() {
  for (const { r, c, tile } of state.board.tiles()) {
    const node = tileEls.get(tile.id);
    if (!node) continue;
    const { x, y } = cellXY(r, c);
    node.style.transform = `translate3d(${x}px, ${y}px, 0)`;
  }
}

function buildBoard() {
  el.board.querySelectorAll('.tile, .float').forEach((n) => n.remove());
  el.lines.innerHTML = '';
  tileEls.clear();
  const frag = document.createDocumentFragment();
  for (const { tile } of state.board.tiles()) {
    const ch = state.emojis[tile.type];
    const node = document.createElement('div');
    node.className = 'tile';
    node.dataset.id = tile.id;
    node.setAttribute('role', 'button');
    node.setAttribute('aria-label', ch);
    node.innerHTML = `<div class="face"><img src="${emojiUrl(ch)}" alt="${ch}" draggable="false" decoding="async"></div>`;
    frag.appendChild(node);
    tileEls.set(tile.id, node);
  }
  el.board.appendChild(frag);
  layout(true);
}

// Hướng dồn để giả lập (tạo bàn, đổi vị trí): 1 hướng, hoặc danh sách hướng ở vòng rối tung
function simGravity() {
  if (state.noGravity) return 'none';
  if (state.cfg.gravity === 'chaos') return state.cfg.chaosDirs.map((d) => toLogicalGravity(d, state.portrait));
  return toLogicalGravity(state.cfg.gravity, state.portrait);
}

// Dồn quân sau mỗi lần ăn. Vòng rối tung: mỗi lần 1 hướng ngẫu nhiên, khác hướng vừa dồn.
function settleBoard() {
  if (state.noGravity) return;
  const toLogical = (d) => toLogicalGravity(d, state.portrait);
  if (state.cfg.gravity !== 'chaos') {
    state.board.applyGravity(toLogical(state.cfg.gravity));
    return;
  }
  const prev = state.chaosPrev ? toLogical(state.chaosPrev) : null;
  const dir = state.board.pickChaosGravity(state.cfg.chaosDirs.map(toLogical), prev);
  state.board.applyGravity(dir);
  state.chaosPrev = toLogical(dir); // màn dọc chỉ hoán đổi các cặp hướng, nên đổi lần nữa là về hướng màn hình
}

const helpRoundsLeft = () => (state.help ? state.helpUntil - state.round + 1 : 0);

// ---------------------------------------------------------------- HUD
function renderHud() {
  if (!state.cfg) return;
  el.hudRound.textContent = state.round;
  el.hudTheme.innerHTML = `${ei(state.cfg.theme.icon)} ${state.cfg.theme.name}`;
  el.hudScore.textContent = fmt(state.score);
  const g = C.GRAVITY_LABELS[state.cfg.gravity];
  let chips;
  if (state.noGravity) {
    chips = `<span class="chip freeze">${ei('🧱')} Đã tắt dồn quân</span>`;
  } else if (state.cfg.gravity === 'chaos') {
    const last = state.chaosPrev ? ` · vừa ${C.GRAVITY_LABELS[state.chaosPrev].icon}` : '';
    chips = `<span class="chip chaos">${g.icon} ${g.text}${last}</span>`;
  } else {
    chips = `<span class="chip">${g.icon} ${g.text}</span>`;
  }
  if (state.shield) chips += `<span class="chip shield">${ei('🛡️')} Khiên đang bật</span>`;
  el.hudGravity.innerHTML = chips;

  el.hintCount.textContent = state.hintsLeft;
  el.hintCount.classList.toggle('zero', state.hintsLeft === 0);
  el.btnHint.disabled = state.hintsLeft === 0 || state.status !== 'playing';

  el.shuffleCount.textContent = state.shuffles;
  el.shuffleCount.classList.toggle('zero', state.shuffles === 0);
  el.btnShuffle.disabled = state.shuffles === 0 || state.status !== 'playing';

  renderHelpBtn();
}

function renderHelpBtn() {
  const b = el.btnHelp;
  b.classList.remove('ready', 'active');
  el.helpLeft.hidden = true;
  if (!state.help) {
    const next = C.MILESTONES.find((m) => m > state.round);
    el.helpIco.innerHTML = ei('🎁');
    el.helpLabel.textContent = next ? `Vòng ${next}` : 'Trợ giúp';
    b.disabled = true;
    return;
  }
  const h = C.HELPS[state.help];
  el.helpIco.innerHTML = ei(h.icon);
  b.setAttribute('aria-label', `Trợ giúp: ${h.name}`);
  const used = state.help === 'shield' ? !state.shield : state.helpUsed;
  if (!used) {
    // Số vòng còn giữ được trợ giúp; vòng cuối thì huy hiệu chuyển cam
    const left = helpRoundsLeft();
    el.helpLeft.hidden = false;
    el.helpLeft.textContent = left;
    el.helpLeft.classList.toggle('last', left <= 1);
    b.setAttribute('aria-label', `Trợ giúp: ${h.name}, còn ${left} vòng`);
  }
  if (state.help === 'shield') {
    el.helpLabel.textContent = state.shield ? 'Khiên bật' : 'Đã dùng';
    b.disabled = !state.shield;
    if (state.shield) b.classList.add('active');
    return;
  }
  if (state.helpUsed) {
    el.helpLabel.textContent = 'Đã dùng';
    b.disabled = true;
    return;
  }
  b.disabled = state.status !== 'playing';
  if (state.mode) {
    el.helpLabel.textContent = 'Huỷ';
    b.classList.add('active');
  } else {
    el.helpLabel.textContent = h.short ?? h.name;
    b.classList.add('ready');
  }
}

function renderSoundBtn() {
  const m = S.isMuted();
  el.soundIco.innerHTML = ei(m ? '🔇' : '🔊');
  el.soundLabel.textContent = m ? 'Đang tắt' : 'Âm thanh';
}

function bumpScore() {
  el.hudScore.textContent = fmt(state.score);
  el.hudScore.classList.remove('bump');
  void el.hudScore.offsetWidth;
  el.hudScore.classList.add('bump');
}

// ---------------------------------------------------------------- đồng hồ
function startTimer(seconds = state.cfg.seconds) {
  stopTimer();
  state.roundStartedAt = Date.now();
  state.endTime = Date.now() + seconds * 1000;
  state.lastTickSec = null;
  timerHandle = setInterval(tick, 200);
  tick();
}
function stopTimer() {
  if (timerHandle) clearInterval(timerHandle);
  timerHandle = null;
}
function secondsLeft() {
  return Math.max(0, (state.endTime - Date.now()) / 1000);
}
function tick() {
  if (state.status !== 'playing') return;
  const left = secondsLeft();
  if (left <= 0) {
    if (state.shield) {
      state.shield = false;
      state.helpUsed = true;
      state.endTime = Date.now() + 60_000;
      S.play('power');
      toast(`${ei('🛡️')} Khiên đã cứu bạn: <b>+60 giây</b>!`, 'good', 2600);
      renderHud();
    } else {
      gameOver('timeout');
      return;
    }
  }
  const secs = Math.ceil(secondsLeft());
  el.hudTime.textContent = secs;
  const p = Math.min(1, secondsLeft() / state.cfg.seconds);
  el.hudBar.style.setProperty('--p', p.toFixed(4));
  const danger = secs <= 30;
  const warn = !danger && secs <= 60;
  el.hudTimerBox.classList.toggle('danger', danger);
  el.hudTimerBox.classList.toggle('warn', warn);
  el.hudBar.classList.toggle('danger', danger);
  el.hudBar.classList.toggle('warn', warn);
  if (secs <= 10 && secs !== state.lastTickSec) S.play('tick');
  state.lastTickSec = secs;
}

// ---------------------------------------------------------------- vòng chơi
function startGame(name) {
  state.name = name;
  state.round = 1;
  state.score = 0;
  state.shuffles = C.START_SHUFFLES;
  state.playSeconds = 0;
  state.help = null;
  state.helpUsed = false;
  state.helpsGiven = [];
  state.submitted = false;
  LB.stopPolling();
  showScreen('game');
  prepareRound();
}

// Ngẫu nhiên 1 trợ giúp chưa nhận trong ván này (7 loại cho 6 vòng mốc nên không bao giờ lặp)
function pickHelp() {
  let pool = C.HELP_IDS.filter((id) => !state.helpsGiven.includes(id));
  if (!pool.length) pool = [...C.HELP_IDS];
  const id = pool[Math.floor(Math.random() * pool.length)];
  state.helpsGiven.push(id);
  return id;
}

function preload(urls, timeout = 2500) {
  return Promise.race([
    Promise.all(
      urls.map(
        (u) =>
          new Promise((res) => {
            const im = new Image();
            im.onload = im.onerror = res;
            im.src = u;
          })
      )
    ),
    new Promise((res) => setTimeout(res, timeout)),
  ]);
}

function prepareRound() {
  stopTimer();
  state.status = 'intro';
  state.cfg = C.roundConfig(state.round);
  applyTheme(state.cfg.theme);
  state.emojis = shuffleArray([...state.cfg.theme.emojis]).slice(0, state.cfg.typeCount);
  state.hintsLeft = C.HINTS_PER_ROUND;
  // Trợ giúp: đã dùng thì bỏ; quá hạn mà chưa dùng thì mất (báo ở hộp thoại đầu vòng)
  state.helpExpired = null;
  if (state.help && (state.helpUsed || state.round > state.helpUntil)) {
    if (!state.helpUsed) state.helpExpired = state.help;
    state.help = null;
  }
  if (state.cfg.milestone) {
    state.help = pickHelp();
    state.helpFrom = state.round;
    state.helpUntil = Math.min(state.round + C.HELP_ROUNDS - 1, C.TOTAL_ROUNDS); // game chỉ có 30 vòng
    state.helpUsed = false;
  }
  state.shield = state.help === 'shield' && !state.helpUsed;
  state.noGravity = false;
  state.chaosPrev = null;
  state.mode = null;
  state.selected = null;
  state.hintIds = [];
  state.xrayUntil = 0;
  state.roundPairPoints = 0;
  state.busy = false;
  setMode(null);

  // Tạo bàn (ẩn) để người chơi không xem trước khi đồng hồ chạy
  const { portrait } = measure();
  state.portrait = portrait;
  state.board = Board.generateSmart(state.cfg.typeCount, simGravity());
  el.board.classList.add('hidden');
  buildBoard();
  el.hudTime.textContent = state.cfg.seconds;
  el.hudBar.style.setProperty('--p', '1');
  el.hudTimerBox.classList.remove('warn', 'danger');
  el.hudBar.classList.remove('warn', 'danger');
  renderHud();

  const ready = preload(state.emojis.map(emojiUrl));
  showRoundIntro(ready);
}

function showRoundIntro(ready) {
  const cfg = state.cfg;
  const g = C.GRAVITY_LABELS[cfg.gravity];
  const sample = state.emojis.slice(0, 6).map((ch) => `<div class="mini">${ei(ch, '')}</div>`).join('');
  let helpHtml = '';
  if (state.helpExpired) {
    helpHtml += `<p class="note expired">${ei('⌛')} <b>${C.HELPS[state.helpExpired].name}</b> đã hết hạn vì không dùng trong ${C.HELP_ROUNDS} vòng.</p>`;
  }
  if (state.help) {
    const h = C.HELPS[state.help];
    const left = helpRoundsLeft();
    const fresh = state.helpFrom === state.round;
    const shield = state.help === 'shield';
    const heading = fresh ? `Trợ giúp vòng ${state.round}` : shield ? 'Khiên vẫn đang bật' : 'Trợ giúp còn giữ';
    let note;
    if (fresh && left <= 1) {
      note = shield ? 'Khiên tự bảo vệ bạn trong vòng cuối này và cứu được 1 lần.' : 'Vòng cuối của game: dùng ngay trong vòng này nhé!';
    } else if (fresh) {
      note = shield
        ? `Khiên tự bảo vệ bạn đến hết vòng ${state.helpUntil} và cứu được 1 lần.`
        : `Giữ được ${C.HELP_ROUNDS} vòng: dùng lúc nào cũng được đến hết vòng ${state.helpUntil}, không dùng thì tự mất.`;
    } else if (left <= 1) {
      note = shield ? `Vòng cuối khiên còn bảo vệ bạn.` : `<b>Vòng cuối</b> để dùng: hết vòng ${state.round} là mất.`;
    } else {
      note = `Còn ${left} vòng (đến hết vòng ${state.helpUntil}).`;
    }
    helpHtml += `<div class="help-card${fresh ? '' : ' kept'}">${ei(h.icon)}<div><h3>${heading}</h3><p><b>${h.name}</b><br>${h.desc}</p></div></div>
      <p class="note${!fresh && left <= 1 ? ' last' : ''}">${note}</p>`;
  }
  let chaosHtml = '';
  if (cfg.gravity === 'chaos') {
    const where = cfg.isBoss ? 'trái, phải, lên, xuống hoặc dồn về tâm' : 'trái, phải, lên hoặc xuống';
    chaosHtml = `<div class="help-card chaos">${ei('🌀')}<div><h3>Vòng rối tung</h3><p>Sau mỗi lần ăn, bàn dồn về 1 hướng ngẫu nhiên: ${where}. Không báo trước! Bù thêm ${C.MILESTONE_BONUS_SECONDS} giây.</p></div></div>`;
  }
  const title = cfg.isBoss ? 'Vòng Boss!' : `Vòng ${state.round}`;
  openModal(
    `<h2>${title}</h2>
     <p class="sub">${cfg.isBoss ? 'Vòng cuối – vượt qua là phá đảo!' : `${cfg.theme.name} · ${cfg.typeCount} loại emoji`}</p>
     <div class="theme-row">${sample}</div>
     <div class="chips">
       ${cfg.isBoss ? `<span class="chip boss">${ei('🔥')} Boss · ${cfg.typeCount} loại</span>` : ''}
       <span class="chip">${g.icon} ${g.text}</span>
       <span class="chip">${ei('⏱️')} ${cfg.seconds} giây</span>
       <span class="chip">${ei('🔀')} ${state.shuffles} lượt đổi</span>
     </div>
     ${chaosHtml}
     ${helpHtml}
     <div class="actions"><button class="btn btn-primary btn-lg btn-block" id="btn-go">Bắt đầu</button></div>`,
    {
      onMount(root) {
        const go = root.querySelector('#btn-go');
        go.disabled = true;
        go.textContent = 'Đang tải emoji…';
        ready.then(() => {
          go.disabled = false;
          go.textContent = 'Bắt đầu';
        });
        go.addEventListener('click', () => {
          S.unlockAudio();
          closeModal();
          beginRound();
        });
      },
    }
  );
}

function beginRound() {
  state.status = 'playing';
  S.resetMelody();
  layout(true);
  el.board.classList.remove('hidden');
  el.board.classList.add('enter');
  setTimeout(() => el.board.classList.remove('enter'), 400);
  startTimer();
  renderHud();
  if (state.help && !state.helpUsed) {
    const h = C.HELPS[state.help];
    const left = helpRoundsLeft();
    if (state.help === 'shield') {
      toast(`${ei('🛡️')} Khiên đang bảo vệ bạn · còn ${left} vòng`, 'good', 2600);
    } else if (left <= 1 && state.helpFrom !== state.round) {
      toast(`${ei('⌛')} Vòng cuối để dùng <b>${h.name}</b>!`, 'warn', 3000);
    } else if (left <= 1) {
      toast(`${ei('🎁')} Trợ giúp: <b>${h.name}</b> – bấm nút bên dưới`, 'good', 2600);
    } else {
      toast(`${ei('🎁')} <b>${h.name}</b> · còn ${left} vòng – bấm nút bên dưới`, 'good', 2600);
    }
  }
}

// ---------------------------------------------------------------- chọn & nối
el.board.addEventListener('pointerdown', (e) => {
  if (state.status !== 'playing' || state.busy) return;
  const node = e.target.closest('.tile');
  if (!node || node.classList.contains('gone')) return;
  e.preventDefault();
  onTileTap(Number(node.dataset.id));
});

function setSelected(id) {
  if (state.selected) tileEls.get(state.selected)?.classList.remove('sel');
  state.selected = id;
  if (id) tileEls.get(id)?.classList.add('sel');
}

function onTileTap(id) {
  const pos = state.board.positionOf(id);
  if (!pos) return;
  const tile = state.board.get(pos.r, pos.c);

  if (state.mode === 'bomb') {
    useBomb(tile.type, pos);
    return;
  }
  if (!state.selected) {
    setSelected(id);
    S.play('select');
    return;
  }
  if (state.selected === id) {
    setSelected(null);
    S.play('deselect');
    return;
  }
  const a = state.board.positionOf(state.selected);
  const ta = a && state.board.get(a.r, a.c);
  if (!ta || ta.type !== tile.type) {
    setSelected(id);
    S.play('select');
    return;
  }
  if (state.mode === 'free') {
    state.helpUsed = true;
    setMode(null);
    doMatch(a, pos, [a, pos], true);
    return;
  }
  const path = state.board.findPath(a, pos);
  if (!path) {
    const prev = tileEls.get(state.selected);
    [prev, tileEls.get(id)].forEach((n) => {
      n?.classList.remove('shake');
      void n?.offsetWidth;
      n?.classList.add('shake');
    });
    S.play('wrong');
    setSelected(id);
    return;
  }
  doMatch(a, pos, path, false);
}

function drawPath(points, kind = '') {
  const t = state.tile;
  const pts = points.map((p) => {
    const { x, y } = cellCenter(p.r, p.c);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  g.innerHTML = `<polyline class="halo ${kind}" points="${pts.join(' ')}" stroke-width="${(t * 0.2).toFixed(1)}"/>
    <polyline class="core ${kind}" points="${pts.join(' ')}" stroke-width="${(t * 0.1).toFixed(1)}"/>`;
  el.lines.appendChild(g);
  setTimeout(() => g.remove(), 450);
}

function floatText(text, p) {
  const { x, y } = cellCenter(p.r, p.c);
  const f = document.createElement('div');
  f.className = 'float';
  f.textContent = text;
  f.style.left = `${x}px`;
  f.style.top = `${y}px`;
  el.board.appendChild(f);
  setTimeout(() => f.remove(), 850);
}

function removeTileEls(ids, cls = 'gone') {
  for (const id of ids) {
    const n = tileEls.get(id);
    if (!n) continue;
    n.classList.remove('sel', 'hint', 'xray', 'robot');
    n.classList.add(cls);
    tileEls.delete(id);
    setTimeout(() => n.remove(), 450);
  }
}

// robot = true: robot ăn giúp; robot tự xử lý kẹt/hết bàn sau khi ăn đủ số cặp
function doMatch(a, b, path, free, robot = false) {
  const ida = state.board.get(a.r, a.c).id;
  const idb = state.board.get(b.r, b.c).id;
  drawPath(path, free ? 'free' : robot ? 'robot' : '');
  state.board.remove(a, b);
  setSelected(null);
  if (state.hintIds.includes(ida) || state.hintIds.includes(idb)) clearHint();
  removeTileEls([ida, idb]);

  const pts = C.POINTS_PER_PAIR * state.round;
  state.score += pts;
  state.roundPairPoints += pts;
  bumpScore();
  const mid = path[Math.floor(path.length / 2)];
  floatText(`+${pts}`, b.r === mid.r && b.c === mid.c ? b : a);
  S.play('match');
  S.buzz(10);

  settleBoard();
  setTimeout(() => {
    if (state.status === 'playing') positionTiles();
  }, 120);
  if (robot) renderHud();
  else afterBoardChange();
}

function afterBoardChange() {
  renderHud();
  if (state.board.count() === 0) {
    state.busy = true;
    setTimeout(roundClear, 380);
    return;
  }
  if (state.xrayUntil > Date.now()) applyXray();
  if (!state.board.findAnyMove()) {
    state.busy = true;
    setTimeout(handleDeadlock, 520);
  }
}

function handleDeadlock() {
  state.busy = false;
  if (state.status !== 'playing' || state.board.findAnyMove()) return;
  if (state.shuffles > 0) {
    state.shuffles -= 1;
    toast(`Hết nước đi! Tự đổi vị trí <b>(−1 lượt)</b>`, 'warn', 2400);
    doShuffle();
  } else if (state.shield) {
    state.shield = false;
    state.helpUsed = true;
    toast(`${ei('🛡️')} Khiên đã cứu bạn: đổi vị trí miễn phí!`, 'good', 2600);
    S.play('power');
    doShuffle();
  } else {
    gameOver('stuck');
  }
  renderHud();
}

function doShuffle() {
  setSelected(null);
  clearHint();
  state.board.smartShuffle(simGravity());
  el.board.classList.add('shuffling');
  positionTiles();
  S.play('shuffle');
  setTimeout(() => el.board.classList.remove('shuffling'), 450);
  if (state.xrayUntil > Date.now()) setTimeout(applyXray, 450);
  renderHud();
}

function clearHint() {
  state.hintIds.forEach((id) => tileEls.get(id)?.classList.remove('hint'));
  state.hintIds = [];
}

// ---------------------------------------------------------------- công cụ
el.btnHint.addEventListener('click', () => {
  if (state.status !== 'playing' || state.hintsLeft <= 0 || state.busy) return;
  const m = state.board.findAnyMove(Math.random);
  if (!m) return;
  state.hintsLeft -= 1;
  clearHint();
  const ids = [state.board.get(m.a.r, m.a.c).id, state.board.get(m.b.r, m.b.c).id];
  state.hintIds = ids;
  ids.forEach((id) => tileEls.get(id)?.classList.add('hint'));
  S.play('hint');
  renderHud();
});

el.btnShuffle.addEventListener('click', () => {
  if (state.status !== 'playing' || state.shuffles <= 0 || state.busy) return;
  state.shuffles -= 1;
  doShuffle();
});

el.btnSound.addEventListener('click', () => {
  S.setMuted(!S.isMuted());
  renderSoundBtn();
  S.unlockAudio();
  S.play('select');
});

el.btnHelp.addEventListener('click', () => {
  if (state.status !== 'playing' || !state.help || state.busy) return;
  const id = state.help;
  if (id === 'shield') {
    toast(`${ei('🛡️')} ${C.HELPS.shield.desc}`, 'good', 3200);
    return;
  }
  if (state.helpUsed) return;
  if (state.mode) {
    setMode(null);
    return;
  }
  switch (id) {
    case 'time':
      state.endTime += 60_000;
      state.helpUsed = true;
      S.play('power');
      toast(`${ei('⏱️')} <b>+60 giây</b>!`, 'good');
      tick();
      break;
    case 'xray':
      state.helpUsed = true;
      state.xrayUntil = Date.now() + 5000;
      applyXray();
      S.play('power');
      setTimeout(() => {
        if (Date.now() >= state.xrayUntil) clearXray();
      }, 5050);
      break;
    case 'bomb':
      setMode('bomb');
      break;
    case 'free':
      setSelected(null);
      setMode('free');
      break;
    case 'robot':
      runRobot();
      break;
    case 'freeze':
      state.helpUsed = true;
      state.noGravity = true;
      S.play('power');
      toast(`${ei('🧱')} Đã tắt dồn quân đến hết vòng ${state.round}`, 'good', 2400);
      break;
  }
  renderHud();
});

// Robot tự ăn: lần lượt chọn 1 cặp nối được, sáng lên rồi nối, mỗi cặp cách nhau một nhịp
const wait = (ms) => new Promise((res) => setTimeout(res, ms));
async function runRobot() {
  const board = state.board; // bỏ cuộc rồi chơi lại giữa chừng thì robot dừng, không ăn sang bàn mới
  const alive = () => state.status === 'playing' && state.board === board;
  state.helpUsed = true;
  state.busy = true;
  setSelected(null);
  clearHint();
  S.play('power');
  renderHud();
  let eaten = 0;
  for (let i = 0; i < C.ROBOT_PAIRS; i++) {
    await wait(i === 0 ? 200 : 300);
    if (!alive()) return;
    const m = state.board.findAnyMove(Math.random);
    if (!m) break;
    const ids = [state.board.get(m.a.r, m.a.c).id, state.board.get(m.b.r, m.b.c).id];
    ids.forEach((id) => tileEls.get(id)?.classList.add('robot'));
    await wait(280);
    if (!alive()) return;
    doMatch(m.a, m.b, m.path, false, true);
    eaten++;
    if (state.board.count() === 0) break;
  }
  await wait(260);
  if (!alive()) return;
  state.busy = false;
  toast(`${ei('🤖')} Robot đã ăn giúp <b>${eaten} cặp</b>`, 'good', 2000);
  afterBoardChange();
}

el.modeCancel.addEventListener('click', () => setMode(null));

function setMode(mode) {
  state.mode = mode;
  el.board.classList.toggle('mode-bomb', mode === 'bomb');
  el.board.classList.toggle('mode-free', mode === 'free');
  if (!mode) {
    el.modeBanner.hidden = true;
  } else {
    el.modeText.innerHTML =
      mode === 'bomb'
        ? `${ei('💣')} Chạm 1 emoji để nổ cả loại`
        : `${ei('🎯')} Chọn 2 emoji giống nhau bất kỳ`;
    el.modeBanner.hidden = false;
  }
  renderHelpBtn();
}

function applyXray() {
  clearXray();
  const cells = state.board.findAllMovableCells();
  for (const key of cells) {
    const [r, c] = key.split(',').map(Number);
    const t = state.board.get(r, c);
    if (t) tileEls.get(t.id)?.classList.add('xray');
  }
}
function clearXray() {
  el.board.querySelectorAll('.tile.xray').forEach((n) => n.classList.remove('xray'));
}

function useBomb(type, pos) {
  const removed = state.board.removeType(type);
  state.helpUsed = true;
  setMode(null);
  setSelected(null);
  clearHint();
  const ids = removed.map((t) => t.tile.id);
  removeTileEls(ids, 'boom');
  const pairs = removed.length / 2;
  const pts = pairs * C.POINTS_PER_PAIR * state.round;
  state.score += pts;
  state.roundPairPoints += pts;
  bumpScore();
  floatText(`+${pts}`, pos);
  S.play('bomb');
  S.buzz(40);
  settleBoard();
  setTimeout(() => {
    if (state.status === 'playing') positionTiles();
  }, 260);
  afterBoardChange();
}

// ---------------------------------------------------------------- kết thúc vòng / game
function roundClear() {
  if (state.status !== 'playing') return;
  stopTimer();
  state.status = 'between';
  state.busy = false;
  const left = Math.floor(secondsLeft());
  const bonus = left * C.POINTS_PER_SECOND_LEFT;
  state.score += bonus;
  state.playSeconds += (Date.now() - state.roundStartedAt) / 1000;
  renderHud();

  if (state.round >= C.TOTAL_ROUNDS) {
    victory();
    return;
  }
  S.play('roundClear');
  openModal(
    `${ei('🎉', 'big-ico')}
     <h2>Xong vòng ${state.round}!</h2>
     <p class="sub">Còn dư ${Math.floor(left)} giây</p>
     <div class="stats">
       <div class="stat"><span>Điểm ăn cặp</span><b>+${fmt(state.roundPairPoints)}</b></div>
       <div class="stat"><span>Thưởng thời gian</span><b>+${fmt(bonus)}</b></div>
       <div class="stat total"><span>Tổng điểm</span><b>${fmt(state.score)}</b></div>
     </div>
     <p class="note">${ei('🔀')} Lượt đổi vị trí: ${state.shuffles} → ${state.shuffles + 1} ở vòng sau</p>
     ${keptHelpNote()}
     <div class="actions"><button class="btn btn-primary btn-lg btn-block" id="btn-next">Vòng ${state.round + 1}</button></div>`,
    {
      onMount(root) {
        root.querySelector('#btn-next').addEventListener('click', () => {
          closeModal();
          state.round += 1;
          state.shuffles += 1;
          prepareRound();
        });
      },
    }
  );
}

// Trợ giúp chưa dùng mà còn hạn thì báo được giữ sang vòng sau
function keptHelpNote() {
  const unused = state.help && (state.help === 'shield' ? state.shield : !state.helpUsed);
  if (!unused || state.round >= state.helpUntil) return '';
  const h = C.HELPS[state.help];
  return `<p class="note">${ei(h.icon)} <b>${h.name}</b> được giữ sang vòng ${state.round + 1}</p>`;
}

function entryPayload(cleared) {
  return {
    name: state.name,
    score: Math.round(state.score),
    round: state.round,
    cleared,
    duration: Math.round(state.playSeconds),
  };
}

const REASONS = {
  timeout: { icon: '⏰', title: 'Hết giờ!' },
  stuck: { icon: '🧱', title: 'Bàn kẹt!', sub: 'Hết nước đi mà không còn lượt đổi vị trí.' },
  quit: { icon: '🏳️', title: 'Bạn đã bỏ cuộc' },
};

function gameOver(reason) {
  if (state.status === 'over') return;
  if (state.status === 'playing') state.playSeconds += (Date.now() - state.roundStartedAt) / 1000;
  stopTimer();
  state.status = 'over';
  state.busy = false;
  setMode(null);
  renderHud();
  S.play('gameOver');
  const r = REASONS[reason];
  el.hudTime.textContent = reason === 'timeout' ? '0:00' : el.hudTime.textContent;
  openModal(
    `${ei(r.icon, 'big-ico')}
     <h2>${r.title}</h2>
     <p class="sub">${r.sub || `Bạn dừng ở vòng ${state.round}/${C.TOTAL_ROUNDS}`}</p>
     <div class="stats">
       <div class="stat"><span>Người chơi</span><b>${esc(state.name)}</b></div>
       <div class="stat"><span>Vòng đạt được</span><b>${state.round}/${C.TOTAL_ROUNDS}</b></div>
       <div class="stat"><span>Thời gian chơi</span><b>${mmss(state.playSeconds)}</b></div>
       <div class="stat total"><span>Tổng điểm</span><b>${fmt(state.score)}</b></div>
     </div>
     <div class="rank-line" id="rank-line">Đang ghi điểm…</div>
     ${lbCardHtml()}
     <div class="actions two">
       <button class="btn btn-secondary" id="btn-home">Trang chủ</button>
       <button class="btn btn-primary" id="btn-again">Chơi lại</button>
     </div>`,
    { onMount: (root) => afterEndModal(root, false) }
  );
}

function lbCardHtml() {
  return `<section class="card lb-card"><div class="lb-head"><h2>${ei('🏆')} Top 10</h2><span class="lb-status" id="lb-status-modal"></span></div><ol class="lb" id="lb-modal"></ol></section>`;
}

async function afterEndModal(root, cleared) {
  root.querySelector('#btn-home').addEventListener('click', goHome);
  root.querySelector('#btn-again').addEventListener('click', () => {
    closeModal();
    stopConfetti();
    startGame(state.name);
  });
  const rankLine = root.querySelector('#rank-line');
  const list = root.querySelector('#lb-modal');
  const status = root.querySelector('#lb-status-modal');
  let myId = null;
  if (!state.submitted) {
    state.submitted = true;
    try {
      const res = await LB.submitScore(entryPayload(cleared));
      myId = res.id;
      rankLine.textContent = res.rank ? `Bạn đứng hạng #${res.rank} trên bảng xếp hạng` : 'Đã ghi điểm';
    } catch {
      rankLine.textContent = 'Không ghi được điểm (mất mạng?)';
    }
  }
  if (list.isConnected) bindLeaderboard(list, status, myId);
}

function victory() {
  state.status = 'over';
  S.play('victory');
  startConfetti();
  const date = new Date().toLocaleDateString('vi-VN');
  openModal(
    `<div class="cert">
       ${ei('👑', 'crown')}
       <div class="cert-title">CHỨNG NHẬN PHÁ ĐẢO</div>
       <div class="cert-name">${esc(state.name)}</div>
       <div class="cert-meta">Vượt qua cả 30 vòng Nối Emoji · ${date}</div>
       <div class="cert-score">${fmt(state.score)}</div>
       <div class="cert-meta">điểm · tổng thời gian ${mmss(state.playSeconds)}</div>
     </div>
     <div class="rank-line" id="rank-line">Đang ghi điểm…</div>
     ${lbCardHtml()}
     <div class="actions two">
       <button class="btn btn-secondary" id="btn-home">Trang chủ</button>
       <button class="btn btn-primary" id="btn-again">Chơi lại</button>
     </div>`,
    { onMount: (root) => afterEndModal(root, true) }
  );
}

el.btnQuit.addEventListener('click', () => {
  if (state.status !== 'playing') return;
  openModal(
    `${ei('🏳️', 'big-ico')}
     <h2>Bỏ cuộc?</h2>
     <p class="sub">Đồng hồ vẫn đang chạy. Nếu bỏ cuộc, điểm hiện tại (${fmt(state.score)}) sẽ được ghi vào bảng xếp hạng.</p>
     <div class="actions two">
       <button class="btn btn-secondary" id="btn-stay">Chơi tiếp</button>
       <button class="btn btn-danger" id="btn-giveup">Bỏ cuộc</button>
     </div>`,
    {
      onMount(root) {
        root.querySelector('#btn-stay').addEventListener('click', closeModal);
        root.querySelector('#btn-giveup').addEventListener('click', () => gameOver('quit'));
      },
    }
  );
});

// Đóng trang giữa chừng: vẫn ghi lượt chơi vào bảng xếp hạng
window.addEventListener('pagehide', () => {
  if (state.status !== 'playing' || state.submitted) return;
  state.submitted = true;
  state.playSeconds += (Date.now() - state.roundStartedAt) / 1000;
  const payload = entryPayload(false);
  if (LB.getMode() === 'online' && navigator.sendBeacon) {
    navigator.sendBeacon('/api/scores', new Blob([JSON.stringify(payload)], { type: 'application/json' }));
  } else {
    LB.submitScore(payload);
  }
});

// ---------------------------------------------------------------- pháo hoa
let confettiRaf = null;
function startConfetti() {
  const cv = el.confetti;
  const ctx = cv.getContext('2d');
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const resize = () => {
    cv.width = innerWidth * dpr;
    cv.height = innerHeight * dpr;
  };
  resize();
  const colors = ['#0A84FF', '#30D158', '#FF9F0A', '#FF453A', '#BF5AF2', '#FFD60A', '#64D2FF'];
  const parts = Array.from({ length: 160 }, () => ({
    x: Math.random() * cv.width,
    y: -Math.random() * cv.height * 0.6,
    w: (6 + Math.random() * 6) * dpr,
    h: (8 + Math.random() * 8) * dpr,
    vy: (2 + Math.random() * 3.5) * dpr,
    vx: (Math.random() - 0.5) * 2 * dpr,
    rot: Math.random() * Math.PI,
    vr: (Math.random() - 0.5) * 0.2,
    c: colors[Math.floor(Math.random() * colors.length)],
  }));
  const until = Date.now() + 6000;
  const frame = () => {
    ctx.clearRect(0, 0, cv.width, cv.height);
    for (const p of parts) {
      p.x += p.vx;
      p.y += p.vy;
      p.rot += p.vr;
      if (p.y > cv.height && Date.now() < until) {
        p.y = -20;
        p.x = Math.random() * cv.width;
      }
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.c;
      ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      ctx.restore();
    }
    if (Date.now() < until + 4000) confettiRaf = requestAnimationFrame(frame);
    else stopConfetti();
  };
  stopConfetti();
  frame();
}
function stopConfetti() {
  if (confettiRaf) cancelAnimationFrame(confettiRaf);
  confettiRaf = null;
  el.confetti.getContext('2d').clearRect(0, 0, el.confetti.width, el.confetti.height);
}

// ---------------------------------------------------------------- khởi động
new ResizeObserver(() => {
  if (el.game.classList.contains('active') && state.board) layout(true);
}).observe(el.wrap);

// Kiểm tra lại đồng hồ ngay khi quay lại tab (đồng hồ không dừng khi rời tab)
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') tick();
});

// Cho phép xem trước nhanh: ?round=N để nhảy tới vòng N (chỉ khi chạy trên máy)
const params = new URLSearchParams(location.search);
initStart();
if (params.has('round') && ['localhost', '127.0.0.1'].includes(location.hostname)) {
  const r = Math.min(C.TOTAL_ROUNDS, Math.max(1, parseInt(params.get('round'), 10) || 1));
  startGame(localStorage.getItem(NAME_KEY) || 'Thử nghiệm');
  if (r > 1) {
    closeModal();
    state.round = r;
    state.shuffles = C.START_SHUFFLES + r - 1;
    prepareRound();
  }
}

// Xuất ra để kiểm thử (trên máy thì có thêm vài lệnh để thử nhanh)
window.__noiEmoji = { state, C, THEMES };
if (['localhost', '127.0.0.1'].includes(location.hostname)) {
  window.__noiEmoji.debug = { roundClear, prepareRound, renderHud };
}
