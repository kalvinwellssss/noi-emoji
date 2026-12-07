// Bảng xếp hạng: dùng API Cloudflare (/api/scores + D1) khi có,
// nếu không có server (chạy thử trên máy) thì lưu tạm trên trình duyệt.

const API = '/api/scores';
const LOCAL_KEY = 'noi-emoji-local-scores';
const MINE_KEY = 'noi-emoji-my-entries';
export const TOP_N = 10;

let mode = 'unknown'; // 'online' | 'local'
export const getMode = () => mode;

const sortEntries = (a, b) =>
  b.score - a.score || b.round - a.round || a.duration - b.duration || a.created_at - b.created_at;

function readLocal() {
  try {
    return JSON.parse(localStorage.getItem(LOCAL_KEY)) || [];
  } catch {
    return [];
  }
}

function myIds() {
  try {
    return new Set(JSON.parse(localStorage.getItem(MINE_KEY)) || []);
  } catch {
    return new Set();
  }
}

function rememberMine(id) {
  const ids = [...myIds(), String(id)].slice(-50);
  localStorage.setItem(MINE_KEY, JSON.stringify(ids));
}

export const isMine = (entry) => myIds().has(String(entry.id));

export async function fetchTop() {
  if (mode !== 'local') {
    try {
      const res = await fetch(API, { cache: 'no-store', headers: { accept: 'application/json' } });
      if (res.ok && (res.headers.get('content-type') || '').includes('application/json')) {
        const data = await res.json();
        if (Array.isArray(data.entries)) {
          mode = 'online';
          return data.entries;
        }
      }
      if (mode === 'unknown') mode = 'local';
    } catch {
      if (mode === 'unknown') mode = 'local';
      else if (mode === 'online') throw new Error('offline');
    }
  }
  return readLocal().sort(sortEntries).slice(0, TOP_N);
}

// entry: { name, score, round, cleared, duration }
// Trả về { id, rank }
export async function submitScore(entry) {
  if (mode === 'unknown') await fetchTop().catch(() => {});
  if (mode === 'online') {
    try {
      const res = await fetch(API, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(entry),
      });
      if (res.ok) {
        const data = await res.json();
        rememberMine(data.id);
        return data;
      }
    } catch {
      /* rơi xuống lưu tạm trên máy */
    }
  }
  const all = readLocal();
  const item = { ...entry, id: `l${Date.now()}${Math.floor(Math.random() * 1000)}`, created_at: Date.now() };
  all.push(item);
  all.sort(sortEntries);
  localStorage.setItem(LOCAL_KEY, JSON.stringify(all.slice(0, 200)));
  rememberMine(item.id);
  return { id: item.id, rank: all.indexOf(item) + 1 };
}

// Tự làm mới mỗi 5 giây khi đang mở bảng.
let pollTimer = null;
export function startPolling(onData, everyMs = 5000) {
  stopPolling();
  const tick = async () => {
    if (document.visibilityState === 'visible') {
      try {
        onData(await fetchTop());
      } catch {
        /* mất mạng tạm thời: giữ dữ liệu cũ */
      }
    }
  };
  tick();
  pollTimer = setInterval(tick, everyMs);
}
export function stopPolling() {
  if (pollTimer) clearInterval(pollTimer);
  pollTimer = null;
}
