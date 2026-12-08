import { Board, ROWS, COLS, toLogicalGravity, shuffleArray } from './board.js?v=20261208-2';
import * as C from './config.js?v=20261208-2';
import { emojiUrl, THEMES } from './emoji-data.js?v=20261208-2';
import * as S from './sound.js?v=20261208-2';
import * as LB from './leaderboard.js?v=20261208-2';
import { createBackdrop } from './backdrop.js?v=20261208-2';
import { icon } from './icons.js?v=20261208-2';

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
  root.querySelectorAll('[data-icon]').forEach((el) => {
    el.innerHTML = icon(el.dataset.icon);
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
  helpPick: $('#help-pick'),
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
  hintsLeft: 1,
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
  // Trợ giúp đang giữ, tối đa C.MAX_HELPS: { id, from (vòng nhận), until (vòng cuối còn dùng), used }
  helps: [],
  helpsExpired: [], // trợ giúp vừa hết hạn vì không dùng (để báo ở đầu vòng)
  helpsGiven: [], // trợ giúp đã ra trong ván này (ra đủ 7 loại rồi mới lặp)
  modeHelp: null, // trợ giúp đang chờ chạm vào bàn (bom, nối tự do)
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
  window.scrollTo(0, 0); // bỏ phần trang bị đẩy lên khi bàn phím vừa đóng
}

// ---------------------------------------------------------------- chống zoom (điện thoại, iPad)
// Điện thoại và iPad: không zoom ở đâu cả (trang chủ, màn chơi, hộp thoại). Máy tính giữ nguyên.
// 1. Thẻ viewport khoá tỉ lệ 100%: đủ cho Chrome Android, trình duyệt trong Zalo / Messenger /
//    Facebook, web đã thêm ra màn hình chính, và giúp Safari không tự phóng to khi gõ tên.
// 2. Safari trên iPhone/iPad vẫn cho kéo 2 ngón bất chấp thẻ viewport, nên chặn thêm bằng CSS
//    (touch-action trong style.css) và bằng các sự kiện chạm bên dưới.
// 3. Phòng hờ: nếu trang vẫn lỡ bị phóng to (vd. máy bật "Luôn cho phép zoom" trong Trợ năng),
//    game tự thu về khi được, đồng thời tạm mở lại kéo 2 ngón và nhắc người chơi chụm tay để
//    thu nhỏ. Như vậy không bao giờ bị kẹt ở trạng thái phóng to.
const viewportMeta = document.querySelector('meta[name="viewport"]');
const VIEWPORT = viewportMeta?.content ?? '';
const VIEWPORT_UNLOCKED = 'width=device-width, initial-scale=1, viewport-fit=cover';
const isZoomed = () => (window.visualViewport?.scale ?? 1) > 1.01;
// Có màn cảm ứng (điện thoại, iPad kể cả khi Safari giả làm máy Mac). Máy Mac không có.
const hasTouch = navigator.maxTouchPoints > 0 || 'ontouchstart' in window;
// Thiết bị điều khiển chính bằng tay (điện thoại, máy tính bảng), không phải laptop cảm ứng
const touchFirst = hasTouch && matchMedia('(pointer: coarse)').matches;

// Ghi lại thẻ viewport buộc trình duyệt tính lại tỉ lệ: nơi nào tôn trọng khoá zoom thì thu về 100%
function snapZoomBack() {
  if (!viewportMeta || !isZoomed()) return;
  viewportMeta.content = VIEWPORT_UNLOCKED;
  requestAnimationFrame(() => {
    viewportMeta.content = VIEWPORT;
  });
}

// Lời nhắc nằm trong phần đang nhìn thấy của màn hình, cỡ chữ bình thường dù trang đang phóng to
let zoomHintEl = null;
function placeZoomHint() {
  const vv = window.visualViewport;
  if (!zoomHintEl || !vv) return;
  const x = vv.offsetLeft + vv.width / 2;
  const y = vv.offsetTop + vv.height - 16 / vv.scale;
  zoomHintEl.style.transform = `translate(${x}px, ${y}px) scale(${1 / vv.scale}) translate(-50%, -100%)`;
}
function showZoomHint(show) {
  if (!show) {
    zoomHintEl?.remove();
    zoomHintEl = null;
    return;
  }
  if (!zoomHintEl) {
    zoomHintEl = document.createElement('div');
    zoomHintEl.className = 'zoom-hint';
    zoomHintEl.setAttribute('role', 'status');
    zoomHintEl.innerHTML = `${icon('minimize')} Chụm 2 ngón tay để thu nhỏ về 100%`;
    document.body.appendChild(zoomHintEl);
  }
  placeZoomHint();
}

let zoomTimer = 0;
function onViewportChange() {
  const zoomed = isZoomed();
  document.documentElement.classList.toggle('zoomed', zoomed); // CSS tạm mở lại kéo 2 ngón
  clearTimeout(zoomTimer);
  if (!zoomed) {
    showZoomHint(false);
    return;
  }
  placeZoomHint();
  // Đợi tay buông hẳn rồi mới thử thu về; vẫn còn phóng to thì hiện lời nhắc
  zoomTimer = setTimeout(() => {
    snapZoomBack();
    setTimeout(() => showZoomHint(isZoomed()), 450);
  }, 350);
}
window.visualViewport?.addEventListener('resize', onViewportChange);
window.visualViewport?.addEventListener('scroll', placeZoomHint);

if (hasTouch) {
  // Chỉ chặn khi đang ở 100%; đang bị phóng to thì để người chơi tự thu nhỏ
  const block = (e) => {
    if (e.cancelable && !isZoomed()) e.preventDefault();
  };
  // Safari (iPhone, iPad, cả trackpad của iPad): cử chỉ 2 ngón
  for (const type of ['gesturestart', 'gesturechange']) {
    document.addEventListener(type, block, { passive: false });
  }
  // Mọi trình duyệt: 2 ngón trở lên cùng di chuyển trên màn hình
  document.addEventListener('touchmove', (e) => e.touches.length > 1 && block(e), { passive: false });
  // Phòng khi trình duyệt bỏ qua touch-action: lần chạm thứ 2 quá nhanh ở chỗ không phải nút bấm
  // hay ô nhập thì không cho hiểu là "chạm 2 lần để zoom". Nút bấm vẫn bấm nhanh liên tiếp được
  // (đã có touch-action), quân cờ chọn bằng pointerdown nên không bị ảnh hưởng.
  let lastTouchEnd = -Infinity;
  document.addEventListener(
    'touchend',
    (e) => {
      const quick = e.timeStamp - lastTouchEnd < 350;
      lastTouchEnd = e.timeStamp;
      if (quick && !e.target.closest?.('button, input, textarea, select, a, label')) block(e);
    },
    { passive: false }
  );
  // Máy tính bảng gắn bàn phím có trackpad (Android): Ctrl + lăn là zoom
  if (touchFirst) document.addEventListener('wheel', (e) => e.ctrlKey && block(e), { passive: false });
  // Bàn phím ảo đóng lại mà trang vẫn bị đẩy lên (iPhone): kéo về chỗ cũ
  document.addEventListener('focusout', (e) => {
    if (!e.target.matches?.('input, textarea')) return;
    setTimeout(() => {
      if (!document.activeElement?.matches?.('input, textarea')) window.scrollTo(0, 0);
    }, 80);
  });
}

function openModal(html, { onMount } = {}) {
  el.sheet.innerHTML = html;
  el.overlay.hidden = false;
  el.sheet.scrollTop = 0;
  onMount?.(el.sheet);
  fitActions();
}
// Hộp thoại dài hơn màn hình (điện thoại cầm ngang, có bảng xếp hạng): ghim hàng nút ở đáy
// để không phải cuộn mới bấm được. Hộp thoại ngắn thì để nút nằm tự nhiên.
function fitActions() {
  const row = el.sheet.querySelector(':scope > .actions:last-child');
  if (!row || el.overlay.hidden) return;
  row.classList.remove('sticky');
  row.classList.toggle('sticky', el.sheet.scrollHeight > el.sheet.clientHeight + 1);
}
new ResizeObserver(fitActions).observe(el.sheet);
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
  if (!entries.length) return `<li class="lb-empty">Chưa có điểm nào. Ván đầu tiên sẽ đứng hạng 1</li>`;
  return entries
    .map((e, i) => {
      const mine = highlightId != null ? String(e.id) === String(highlightId) : LB.isMine(e);
      const rank = i < 3 ? honorMedal(i) : i + 1;
      const crown = e.cleared ? ei('👑') : '';
      return `<li class="lb-row${mine ? ' mine' : ''}${i < 3 ? ` top top${i + 1}` : ''}">
        <span class="lb-rank">${rank}</span>
        <span class="lb-name">${esc(e.name)}${crown}</span>
        <span class="lb-score">${fmt(e.score)}</span>
      </li>`;
    })
    .join('');
}

// Vinh danh 3 người dẫn đầu: hạng 1 đội vương miện nhún nhảy, hào quang xoay phía sau;
// hạng 2 và 3 có sao lấp lánh quanh huy chương.
function honorMedal(i) {
  if (i === 0) return `<span class="medal">${ei('👑', 'crown')}<i class="halo"></i>${ei('🥇')}</span>`;
  const sparks = '<i class="spark"></i><i class="spark"></i><i class="spark"></i>';
  return `<span class="medal">${ei(i === 1 ? '🥈' : '🥉')}${sparks}</span>`;
}

function lbStatusText() {
  return LB.getMode() === 'online'
    ? { text: 'Trực tuyến · tự cập nhật', cls: 'lb-status online' }
    : { text: 'Lưu trên máy này', cls: 'lb-status' };
}

const lbDrawn = new WeakMap(); // bảng đang hiện -> nội dung đã vẽ

function bindLeaderboard(listEl, statusEl, highlightId = null) {
  LB.startPolling((entries) => {
    if (!listEl.isConnected) return;
    // Bảng tự làm mới mỗi 5 giây: chỉ vẽ lại khi có thay đổi, để hiệu ứng vinh danh chạy liền mạch
    const html = lbRows(entries, highlightId);
    if (lbDrawn.get(listEl) !== html) {
      listEl.innerHTML = html;
      lbDrawn.set(listEl, html);
    }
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
  // Logo: 6 quân, 2 quân giống nhau ở hai đầu được nối bằng đường gấp khúc như khi ăn cặp
  const brand = [...THEMES.slice(0, 5).map((t) => t.icon), THEMES[0].icon];
  el.brandTiles.innerHTML =
    brand.map((ch, i) => `<div class="mini${i === 0 || i === 5 ? ' pair' : ''}">${ei(ch, '')}</div>`).join('') +
    '<i class="brand-link" aria-hidden="true"></i>';
  el.name.value = localStorage.getItem(NAME_KEY) || '';
  if (el.name.value) el.nameHint.textContent = 'Máy đã nhớ tên của bạn, sửa ở đây nếu muốn đổi';
  renderSoundBtn();

  el.form.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = el.name.value.replace(/\s+/g, ' ').trim().slice(0, 20);
    if (!name) {
      el.nameHint.textContent = 'Nhập tên để lên bảng xếp hạng';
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

const roundsLeft = (t) => t.until - state.round + 1;
const liveHelps = () => state.helps.filter((t) => !t.used);
const tapHelps = () => liveHelps().filter((t) => t.id !== 'shield'); // khiên tự bật, không cần bấm
const shieldOn = () => liveHelps().some((t) => t.id === 'shield');
function useShield() {
  const t = liveHelps().find((x) => x.id === 'shield');
  if (t) t.used = true;
}

// ---------------------------------------------------------------- HUD
function renderHud() {
  if (!state.cfg) return;
  el.hudRound.textContent = state.round;
  el.hudTheme.innerHTML = `${ei(state.cfg.theme.icon)} ${state.cfg.theme.name}`;
  el.hudScore.textContent = fmt(state.score);
  const g = C.GRAVITY_LABELS[state.cfg.gravity];
  let chips;
  if (state.noGravity) {
    chips = `<span class="chip">${ei(C.HELPS.freeze.icon)} Đã tắt dồn quân</span>`;
  } else if (state.cfg.gravity === 'chaos') {
    const last = state.chaosPrev ? `<span class="chip-sep">vừa</span>${icon(C.GRAVITY_LABELS[state.chaosPrev].icon)}` : '';
    chips = `<span class="chip">${icon(g.icon)} ${g.text}${last}</span>`;
  } else {
    chips = `<span class="chip">${icon(g.icon)} ${g.text}</span>`;
  }
  if (shieldOn()) chips += `<span class="chip on">${ei(C.HELPS.shield.icon)} Khiên đang bật</span>`;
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
  const showLeft = (n) => {
    el.helpLeft.hidden = false;
    el.helpLeft.textContent = n;
    el.helpLeft.classList.toggle('last', n <= 1);
  };
  // Bom / nối tự do đang chờ chạm: bấm lần nữa để huỷ
  if (state.mode && state.modeHelp) {
    el.helpIco.innerHTML = ei(C.HELPS[state.modeHelp.id].icon);
    el.helpLabel.textContent = 'Huỷ';
    b.classList.add('active');
    b.disabled = state.status !== 'playing';
    b.setAttribute('aria-label', 'Huỷ trợ giúp');
    return;
  }
  const taps = tapHelps();
  if (taps.length) {
    // Số vòng còn giữ (cái sắp hết hạn nhất); vòng cuối thì huy hiệu chuyển cam
    const soon = Math.min(...taps.map(roundsLeft));
    showLeft(soon);
    b.disabled = state.status !== 'playing';
    b.classList.add(pickOpen ? 'active' : 'ready');
    if (taps.length === 1) {
      const h = C.HELPS[taps[0].id];
      el.helpIco.innerHTML = ei(h.icon);
      el.helpLabel.textContent = h.short ?? h.name;
      b.setAttribute('aria-label', `Trợ giúp: ${h.name}, còn ${soon} vòng`);
    } else {
      el.helpIco.innerHTML = `<span class="ei-pair">${taps.map((t) => ei(C.HELPS[t.id].icon)).join('')}</span>`;
      el.helpLabel.textContent = `${taps.length} trợ giúp`;
      b.setAttribute('aria-label', `Chọn 1 trong ${taps.length} trợ giúp: ${taps.map((t) => C.HELPS[t.id].name).join(', ')}`);
    }
    return;
  }
  if (shieldOn()) {
    const t = liveHelps().find((x) => x.id === 'shield');
    showLeft(roundsLeft(t));
    el.helpIco.innerHTML = ei(C.HELPS.shield.icon);
    el.helpLabel.textContent = 'Khiên bật';
    b.classList.add('active');
    b.disabled = false;
    b.setAttribute('aria-label', `Khiên đang bật, còn ${roundsLeft(t)} vòng`);
    return;
  }
  const used = state.helps.filter((t) => t.used).pop();
  if (used) {
    el.helpIco.innerHTML = ei(C.HELPS[used.id].icon);
    el.helpLabel.textContent = 'Đã dùng';
    b.disabled = true;
    b.setAttribute('aria-label', 'Đã dùng trợ giúp');
    return;
  }
  const next = C.HELP_ROUND_LIST.find((m) => m > state.round);
  el.helpIco.innerHTML = icon('gift');
  el.helpLabel.textContent = next ? `Vòng ${next}` : 'Trợ giúp';
  b.disabled = true;
  b.setAttribute('aria-label', next ? `Trợ giúp tiếp theo ở vòng ${next}` : 'Trợ giúp');
}

// Hộp chọn khi đang giữ 2 trợ giúp
let pickOpen = false;
function openPick() {
  const taps = tapHelps();
  pickOpen = true;
  el.helpPick.innerHTML =
    `<p class="help-pick-title">Chọn trợ giúp muốn dùng</p><div class="help-pick-row">` +
    taps
      .map((t, i) => {
        const h = C.HELPS[t.id];
        const left = roundsLeft(t);
        return `<button type="button" class="help-opt" data-i="${i}">${ei(h.icon)}<span class="help-opt-name">${h.name}</span><span class="help-opt-left${left <= 1 ? ' last' : ''}">${left <= 1 ? 'Hết vòng này là mất' : `Còn ${left} vòng`}</span></button>`;
      })
      .join('') +
    `</div>`;
  el.helpPick.querySelectorAll('.help-opt').forEach((btn) =>
    btn.addEventListener('click', () => {
      const t = taps[Number(btn.dataset.i)];
      if (state.status !== 'playing' || state.busy || !t || t.used) return closePick();
      useHelp(t);
    })
  );
  el.helpPick.hidden = false;
  renderHelpBtn();
}
function closePick() {
  if (!pickOpen) return;
  pickOpen = false;
  el.helpPick.hidden = true;
  el.helpPick.innerHTML = '';
  renderHelpBtn();
}
// Chạm ra ngoài hộp chọn thì đóng. Chạm vào bàn cờ: chỉ đóng, không chọn quân (xem chỗ bắt chạm của bàn cờ)
document.addEventListener('pointerdown', (e) => {
  if (!pickOpen || el.helpPick.contains(e.target) || el.btnHelp.contains(e.target) || el.board.contains(e.target)) return;
  closePick();
});

function renderSoundBtn() {
  const m = S.isMuted();
  el.soundIco.innerHTML = icon(m ? 'mute' : 'volume');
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
    if (shieldOn()) {
      useShield();
      state.endTime = Date.now() + 60_000;
      S.play('power');
      toast(`${ei(C.HELPS.shield.icon)} Khiên đã cứu bạn: <b>+60 giây</b>`, 'good', 2600);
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
  state.helps = [];
  state.helpsGiven = [];
  state.submitted = false;
  LB.stopPolling();
  showScreen('game');
  prepareRound();
}

// Ngẫu nhiên 1 trợ giúp chưa ra trong ván này và không trùng cái đang giữ.
// 11 lượt trợ giúp mà chỉ có 7 loại: ra đủ 7 loại rồi mới bắt đầu lặp lại.
function pickHelp() {
  const held = liveHelps().map((t) => t.id);
  let pool = C.HELP_IDS.filter((id) => !state.helpsGiven.includes(id) && !held.includes(id));
  if (!pool.length) {
    // Bắt đầu lượt lặp mới: tránh cả cái vừa hết hạn ở đầu vòng này để không gặp lại ngay
    state.helpsGiven = [];
    const avoid = [...held, ...state.helpsExpired];
    pool = C.HELP_IDS.filter((id) => !avoid.includes(id));
    if (!pool.length) pool = C.HELP_IDS.filter((id) => !held.includes(id));
  }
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
  state.emojis = shuffleArray([...state.cfg.theme.emojis]).slice(0, state.cfg.typeCount);
  state.hintsLeft = state.cfg.hints;
  // Trợ giúp: đã dùng thì bỏ; quá hạn mà chưa dùng thì mất (báo ở hộp thoại đầu vòng)
  state.helpsExpired = [];
  state.helps = state.helps.filter((t) => {
    if (t.used) return false;
    if (state.round > t.until) {
      state.helpsExpired.push(t.id);
      return false;
    }
    return true;
  });
  if (state.cfg.helpRound) {
    const until = Math.min(state.round + C.HELP_ROUNDS - 1, C.TOTAL_ROUNDS); // game chỉ có 30 vòng
    state.helps.push({ id: pickHelp(), from: state.round, until, used: false });
    while (state.helps.length > C.MAX_HELPS) state.helpsExpired.push(state.helps.shift().id);
  }
  closePick();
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
  let helpHtml = state.helpsExpired
    .map((id) => `<p class="note expired">${icon('hourglass')} <b>${C.HELPS[id].name}</b> đã hết hạn vì không dùng trong ${C.HELP_ROUNDS} vòng</p>`)
    .join('');
  const live = liveHelps();
  // Trợ giúp mới nhận: thẻ đầy đủ
  for (const t of live.filter((x) => x.from === state.round)) {
    const h = C.HELPS[t.id];
    const shield = t.id === 'shield';
    const last = roundsLeft(t) <= 1;
    const note = last
      ? shield ? 'Khiên tự bảo vệ bạn trong vòng cuối này và cứu được 1 lần' : 'Vòng cuối của game, hãy dùng ngay trong vòng này'
      : shield
        ? `Khiên tự bảo vệ bạn đến hết vòng ${t.until} và cứu được 1 lần`
        : `Giữ được ${C.HELP_ROUNDS} vòng: dùng lúc nào cũng được đến hết vòng ${t.until}, không dùng thì tự mất`;
    helpHtml += `<div class="help-card"><span class="help-tile">${ei(h.icon)}</span><div><h3>Trợ giúp vòng ${state.round}</h3><p><b>${h.name}</b><br>${h.desc}</p></div></div>
      <p class="note">${note}</p>`;
  }
  // Trợ giúp còn giữ từ vòng trước: một dòng gọn
  for (const t of live.filter((x) => x.from !== state.round)) {
    const h = C.HELPS[t.id];
    const last = roundsLeft(t) <= 1;
    const txt =
      t.id === 'shield'
        ? last ? 'vẫn bật, đây là vòng cuối khiên bảo vệ bạn' : `vẫn bật đến hết vòng ${t.until}`
        : last ? `còn giữ: <b>vòng cuối</b> để dùng, hết vòng ${state.round} là mất` : `còn giữ đến hết vòng ${t.until}`;
    helpHtml += `<p class="note kept${last ? ' last' : ''}">${ei(h.icon)} <b>${h.name}</b> ${txt}</p>`;
  }
  if (tapHelps().length > 1) {
    helpHtml += `<p class="note">Bạn đang giữ ${tapHelps().length} trợ giúp: bấm nút <b>Trợ giúp</b> để chọn cái muốn dùng</p>`;
  }
  // Báo khi vòng này bắt đầu có thêm gợi ý hoặc thêm thời gian
  let upHtml = '';
  if (state.round > 1 && cfg.hints > C.hintsFor(state.round - 1)) {
    upHtml += `<p class="note up">${icon('lightbulb')} Từ vòng này có <b>${cfg.hints} gợi ý</b> mỗi vòng</p>`;
  }
  if (state.round > 1 && C.baseSeconds(state.round) > C.baseSeconds(state.round - 1)) {
    upHtml += `<p class="note up">${icon('timer')} Từ vòng này mỗi vòng có <b>${C.baseSeconds(state.round)} giây</b></p>`;
  }
  let chaosHtml = '';
  if (cfg.gravity === 'chaos') {
    const where = cfg.isBoss ? 'trái, phải, lên, xuống hoặc dồn về tâm' : 'trái, phải, lên hoặc xuống';
    chaosHtml = `<div class="help-card chaos"><span class="help-tile">${icon('tornado')}</span><div><h3>Vòng rối tung</h3><p>Sau mỗi lần ăn, bàn dồn về 1 hướng ngẫu nhiên: ${where}. Không báo trước. Bù thêm ${C.MILESTONE_BONUS_SECONDS} giây.</p></div></div>`;
  }
  const title = cfg.isBoss ? 'Vòng boss' : `Vòng ${state.round}`;
  openModal(
    `<h2>${title}</h2>
     <p class="sub">${cfg.isBoss ? 'Vòng cuối, vượt qua là phá đảo' : `${cfg.theme.name} · ${cfg.typeCount} loại emoji`}</p>
     <div class="theme-row">${sample}</div>
     <div class="chips">
       ${cfg.isBoss ? `<span class="chip boss">Boss · ${cfg.typeCount} loại</span>` : ''}
       <span class="chip">${icon(g.icon)} ${g.text}</span>
       <span class="chip">${icon('timer')} ${cfg.seconds} giây</span>
       <span class="chip">${icon('shuffle')} ${state.shuffles} lượt đổi</span>
       <span class="chip">${icon('lightbulb')} ${cfg.hints} gợi ý</span>
     </div>
     ${upHtml}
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
  const live = liveHelps();
  const taps = tapHelps();
  const lastOne = taps.find((t) => t.from !== state.round && roundsLeft(t) <= 1);
  if (lastOne) {
    const h = C.HELPS[lastOne.id];
    toast(`${ei(h.icon)} Vòng cuối để dùng <b>${h.name}</b>`, 'warn', 3000);
  } else if (taps.length > 1) {
    toast(`${icon('gift')} Đang giữ <b>${taps.length} trợ giúp</b> – bấm nút bên dưới để chọn`, 'good', 2800);
  } else if (taps.length === 1) {
    const t = taps[0];
    const h = C.HELPS[t.id];
    const left = roundsLeft(t);
    toast(left <= 1 ? `${ei(h.icon)} Trợ giúp: <b>${h.name}</b> – bấm nút bên dưới` : `${ei(h.icon)} <b>${h.name}</b> · còn ${left} vòng – bấm nút bên dưới`, 'good', 2600);
  } else if (live.length && shieldOn()) {
    const t = live.find((x) => x.id === 'shield');
    toast(`${ei(C.HELPS.shield.icon)} Khiên đang bảo vệ bạn · còn ${roundsLeft(t)} vòng`, 'good', 2600);
  }
}

// ---------------------------------------------------------------- chọn & nối
el.board.addEventListener('pointerdown', (e) => {
  if (pickOpen) {
    e.preventDefault();
    closePick();
    return;
  }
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
    if (state.modeHelp) state.modeHelp.used = true;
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
    toast(`${icon('shuffle')} Hết nước đi, tự đổi vị trí <b>(−1 lượt)</b>`, 'warn', 2400);
    doShuffle();
  } else if (shieldOn()) {
    useShield();
    toast(`${ei(C.HELPS.shield.icon)} Khiên đã cứu bạn: đổi vị trí miễn phí`, 'good', 2600);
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
  if (state.status !== 'playing' || state.busy) return;
  if (state.mode) {
    setMode(null);
    return;
  }
  if (pickOpen) {
    closePick();
    return;
  }
  const taps = tapHelps();
  if (taps.length > 1) {
    openPick();
  } else if (taps.length === 1) {
    useHelp(taps[0]);
  } else if (shieldOn()) {
    toast(`${ei(C.HELPS.shield.icon)} ${C.HELPS.shield.desc}`, 'good', 3200);
  }
});

function useHelp(t) {
  closePick();
  if (state.status !== 'playing' || state.busy || t.used) return;
  switch (t.id) {
    case 'time':
      t.used = true;
      state.endTime += 60_000;
      S.play('power');
      toast(`${ei(C.HELPS.time.icon)} <b>+60 giây</b>`, 'good');
      tick();
      break;
    case 'xray':
      t.used = true;
      state.xrayUntil = Date.now() + 5000;
      applyXray();
      S.play('power');
      setTimeout(() => {
        if (Date.now() >= state.xrayUntil) clearXray();
      }, 5050);
      break;
    case 'bomb':
      setMode('bomb', t);
      break;
    case 'free':
      setSelected(null);
      setMode('free', t);
      break;
    case 'robot':
      runRobot(t);
      break;
    case 'freeze':
      t.used = true;
      state.noGravity = true;
      S.play('power');
      toast(`${ei(C.HELPS.freeze.icon)} Đã tắt dồn quân đến hết vòng ${state.round}`, 'good', 2400);
      break;
  }
  renderHud();
}

// Robot tự ăn: lần lượt chọn 1 cặp nối được, sáng lên rồi nối, mỗi cặp cách nhau một nhịp
const wait = (ms) => new Promise((res) => setTimeout(res, ms));
async function runRobot(help) {
  const board = state.board; // bỏ cuộc rồi chơi lại giữa chừng thì robot dừng, không ăn sang bàn mới
  const alive = () => state.status === 'playing' && state.board === board;
  help.used = true;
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
  toast(`${ei(C.HELPS.robot.icon)} Robot đã ăn giúp <b>${eaten} cặp</b>`, 'good', 2000);
  afterBoardChange();
}

el.modeCancel.addEventListener('click', () => setMode(null));

function setMode(mode, help = null) {
  state.mode = mode;
  state.modeHelp = mode ? help : null;
  el.board.classList.toggle('mode-bomb', mode === 'bomb');
  el.board.classList.toggle('mode-free', mode === 'free');
  if (!mode) {
    el.modeBanner.hidden = true;
  } else {
    el.modeText.innerHTML =
      mode === 'bomb'
        ? `${ei(C.HELPS.bomb.icon)} Chạm 1 emoji để nổ cả loại`
        : `${ei(C.HELPS.free.icon)} Chọn 2 emoji giống nhau bất kỳ`;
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
  if (state.modeHelp) state.modeHelp.used = true;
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
  closePick();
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
    `<div class="sheet-ico done">${icon('check')}</div>
     <h2>Xong vòng ${state.round}</h2>
     <p class="sub">Còn dư ${Math.floor(left)} giây</p>
     <div class="stats">
       <div class="stat"><span>Điểm ăn cặp</span><b>+${fmt(state.roundPairPoints)}</b></div>
       <div class="stat"><span>Thưởng thời gian</span><b>+${fmt(bonus)}</b></div>
       <div class="stat total"><span>Tổng điểm</span><b>${fmt(state.score)}</b></div>
     </div>
     <p class="note">${icon('shuffle')} Lượt đổi vị trí: ${state.shuffles} → ${state.shuffles + 1} ở vòng sau</p>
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
  return liveHelps()
    .filter((t) => t.until > state.round)
    .map((t) => {
      const h = C.HELPS[t.id];
      return `<p class="note">${ei(h.icon)} <b>${h.name}</b> được giữ sang vòng ${state.round + 1}</p>`;
    })
    .join('');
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
  timeout: { icon: 'timer-off', title: 'Hết giờ' },
  stuck: { icon: 'lock', title: 'Bàn kẹt', sub: 'Hết nước đi mà không còn lượt đổi vị trí' },
  quit: { icon: 'flag', title: 'Bạn đã bỏ cuộc' },
};

function gameOver(reason) {
  if (state.status === 'over') return;
  if (state.status === 'playing') state.playSeconds += (Date.now() - state.roundStartedAt) / 1000;
  stopTimer();
  state.status = 'over';
  state.busy = false;
  setMode(null);
  closePick();
  renderHud();
  S.play('gameOver');
  const r = REASONS[reason];
  if (reason === 'timeout') el.hudTime.textContent = '0';
  openModal(
    `<div class="sheet-ico">${icon(r.icon)}</div>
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
  return `<section class="card lb-card"><div class="lb-head"><h2>Top 10</h2><span class="lb-status" id="lb-status-modal"></span></div><ol class="lb" id="lb-modal"></ol></section>`;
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
      if (res.rank) rankLine.innerHTML = `Bạn đứng hạng <b>${res.rank}</b> trên bảng xếp hạng`;
      else rankLine.textContent = 'Đã ghi điểm';
    } catch {
      rankLine.textContent = 'Chưa ghi được điểm, có thể do mất mạng';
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
       <div class="cert-title">Chứng nhận phá đảo</div>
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
    `<div class="sheet-ico">${icon('flag')}</div>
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
