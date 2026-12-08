// Cloudflare Pages Function: /api/scores
// GET  -> Top 10 (điểm cao trước, bằng điểm thì vòng cao hơn, rồi nhanh hơn)
// POST -> ghi 1 lượt chơi { name, score, round, cleared, duration }
// Cần binding D1 tên "DB" (xem README.md).

const TOTAL_ROUNDS = 30;
const PAIRS = 72;
const POINTS_PER_PAIR = 10;
// Các số dưới phải khớp với public/js/config.js
const ROUND_SECONDS = 500; // vòng 1–19
const LATE_ROUND_FROM = 20;
const LATE_ROUND_SECONDS = 600; // vòng 20–30
const MILESTONES = [5, 10, 15, 20, 25, 30];
const MILESTONE_BONUS_SECONDS = 30; // vòng mốc (rối tung) được thêm 30 giây
const roundSeconds = (k) =>
  (k >= LATE_ROUND_FROM ? LATE_ROUND_SECONDS : ROUND_SECONDS) + (MILESTONES.includes(k) ? MILESTONE_BONUS_SECONDS : 0);
// Thưởng thời gian tối đa của 1 vòng: 2 điểm/giây × (số giây của vòng + 60 giây trợ giúp)
const maxTimeBonus = (k) => 2 * (roundSeconds(k) + 60);
// Thời gian chơi tối đa của 1 vòng: số giây của vòng + trợ giúp +60s + khiên +60s
const maxRoundSeconds = (k) => roundSeconds(k) + 60 + 60;
const TOP_N = 10;

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
  });

// Điểm tối đa có thể đạt được khi chơi đến hết vòng `round`
function maxScore(round) {
  let max = 0;
  for (let k = 1; k <= round; k++) max += PAIRS * POINTS_PER_PAIR * k + maxTimeBonus(k);
  return max;
}

// Tổng thời gian chơi tối đa khi đến vòng `round`
function maxDuration(round) {
  let max = 0;
  for (let k = 1; k <= round; k++) max += maxRoundSeconds(k);
  return max;
}

async function sha256(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function onRequestGet({ env }) {
  if (!env.DB) return json({ error: 'Chưa gắn cơ sở dữ liệu D1 (binding DB)' }, 503);
  const { results } = await env.DB.prepare(
    `SELECT id, name, score, round, cleared, duration, created_at
       FROM scores
      ORDER BY score DESC, round DESC, duration ASC, created_at ASC
      LIMIT ?`
  )
    .bind(TOP_N)
    .all();
  return json({ entries: results.map((r) => ({ ...r, cleared: !!r.cleared })) });
}

export async function onRequestPost({ request, env }) {
  if (!env.DB) return json({ error: 'Chưa gắn cơ sở dữ liệu D1 (binding DB)' }, 503);

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Dữ liệu không hợp lệ' }, 400);
  }

  const name = String(body.name ?? '')
    .normalize('NFC')
    .replace(/[\u0000-\u001f\u007f<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 20);
  const score = Number(body.score);
  const round = Number(body.round);
  const duration = Math.round(Number(body.duration));
  const cleared = body.cleared === true;

  if (!name) return json({ error: 'Thiếu tên' }, 400);
  if (!Number.isInteger(round) || round < 1 || round > TOTAL_ROUNDS) return json({ error: 'Vòng không hợp lệ' }, 400);
  if (!Number.isInteger(score) || score < 0 || score > maxScore(round)) return json({ error: 'Điểm không hợp lệ' }, 400);
  if (!Number.isFinite(duration) || duration < 0 || duration > maxDuration(round) + 30)
    return json({ error: 'Thời gian không hợp lệ' }, 400);
  if (cleared && round !== TOTAL_ROUNDS) return json({ error: 'Dữ liệu phá đảo không hợp lệ' }, 400);
  // Mỗi vòng cần ít nhất ~15 giây để ăn hết 72 cặp
  if (duration < (round - 1) * 15) return json({ error: 'Thời gian không hợp lệ' }, 400);

  // Chống gửi dồn dập: mỗi địa chỉ IP tối đa 1 lượt / 5 giây
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  const ipHash = await sha256(`${ip}|${env.SALT || 'noi-emoji'}`);
  const now = Date.now();
  const recent = await env.DB.prepare('SELECT COUNT(*) AS n FROM scores WHERE ip_hash = ? AND created_at > ?')
    .bind(ipHash, now - 5000)
    .first();
  if (recent && recent.n > 0) return json({ error: 'Gửi quá nhanh, thử lại sau vài giây' }, 429);

  const res = await env.DB.prepare(
    'INSERT INTO scores (name, score, round, cleared, duration, ip_hash, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
  )
    .bind(name, score, round, cleared ? 1 : 0, duration, ipHash, now)
    .run();
  const id = res.meta?.last_row_id;

  const better = await env.DB.prepare(
    `SELECT COUNT(*) AS n FROM scores
      WHERE score > ?1
         OR (score = ?1 AND round > ?2)
         OR (score = ?1 AND round = ?2 AND duration < ?3)`
  )
    .bind(score, round, duration)
    .first();

  return json({ id, rank: (better?.n ?? 0) + 1 });
}
