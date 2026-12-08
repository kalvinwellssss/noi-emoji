// Nền trang chủ: một bàn cờ emoji rất mờ trôi chậm theo đường chéo.
// Thỉnh thoảng một cặp quân sáng lên rồi được nối bằng đường gấp khúc màu nhấn,
// giống hệt một nước ăn trong game. Màu chỉ đến từ chính các emoji.
// Mẫu bàn cờ được vẽ sẵn một lần vào canvas phụ; mỗi khung hình chỉ dán lại mẫu (vài lệnh drawImage).
// 30 khung/giây, tự dừng khi rời trang chủ hoặc khi tab bị ẩn.
// Người dùng bật "giảm chuyển động": bàn cờ đứng yên, không có cặp sáng.
import { THEMES, emojiUrl } from './emoji-data.js?v=20261208-2';

const CELL = 56; // quân 48 + khe 8, đúng cỡ quân ở logo
const INSET = 4; // nửa khe
const TILE = CELL - INSET * 2;
const RADIUS = 12;
const N = 7; // mẫu 7×7 ô rồi lặp lại
const SKEW = 3; // mỗi hàng mẫu lệch 3 ô so với hàng trên để không lộ lưới lặp
const PW = N * CELL;
const UNIQUE = 24; // số emoji khác nhau trong mẫu (ít ảnh phải tải)
const VX = 7; // px/giây
const VY = 4;
const FRAME_MS = 1000 / 30;
const BG = '#141415';
const BG_RGB = '20, 20, 21';
const ACCENT = '10, 132, 255';
const DIM = 0.1; // độ đậm emoji ở nền
// nhịp một cặp sáng (ms): quân A sáng → quân B sáng → vẽ đường nối → giữ → mờ dần
const A_ON = 250;
const B_ON = 500;
const LINK = 900;
const HOLD = 1700;
const OUT = 2300;
const PAIR_EVERY = 3800;

const mod = (a, n) => ((a % n) + n) % n;
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const easeOut = (v) => 1 - (1 - v) ** 3;

function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function roundRect(c, x, y, w, h, r) {
  c.beginPath();
  if (c.roundRect) {
    c.roundRect(x, y, w, h, r);
    return;
  }
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

// Vẽ một phần đường gấp khúc (0 → 1 theo chiều dài)
function strokePartial(c, pts, p) {
  let total = 0;
  for (let i = 1; i < pts.length; i++) total += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  let left = total * p;
  c.beginPath();
  c.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length && left > 0; i++) {
    const [x0, y0] = pts[i - 1];
    const [x1, y1] = pts[i];
    const len = Math.hypot(x1 - x0, y1 - y0);
    const k = Math.min(1, left / len);
    c.lineTo(x0 + (x1 - x0) * k, y0 + (y1 - y0) * k);
    left -= len;
  }
  c.stroke();
}

export function createBackdrop(canvas) {
  if (!canvas) return { start() {}, stop() {} };
  const ctx = canvas.getContext('2d', { alpha: false });
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  const brandTiles = document.getElementById('brand-tiles');
  const brandTitle = document.querySelector('.brand h1');

  // Mẫu: mỗi chủ đề góp vài emoji, xếp ngẫu nhiên
  const per = Math.ceil(UNIQUE / THEMES.length);
  const pool = THEMES.flatMap((t) => shuffle([...t.emojis]).slice(0, per));
  const cells = shuffle(Array.from({ length: N * N }, (_, i) => pool[i % pool.length]));
  const imgs = new Map(); // emoji -> { img, ok }

  let w = 0;
  let h = 0;
  let dpr = 1;
  let pat = null;
  let patCtx = null;
  let wanted = false;
  let raf = 0;
  let last = 0;
  let pair = null;
  let nextPair = 0;
  const t0 = performance.now();
  const sx0 = Math.random() * PW;
  const sy0 = Math.random() * PW;

  // emoji ở ô (gx, gy) của bàn cờ vô tận (các hàng mẫu xếp lệch nhau như gạch)
  const cellAt = (gx, gy) => cells[mod(gy, N) * N + mod(gx - Math.floor(gy / N) * SKEW, N)];

  function drawEmoji(c, ch, x, y, size) {
    const rec = imgs.get(ch);
    if (rec?.ok) {
      c.drawImage(rec.img, x, y, size, size);
    } else if (rec?.failed) {
      c.font = `${Math.round(size * 0.86)}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(ch, x + size / 2, y + size / 2 + 1);
    }
  }

  function drawCell(i) {
    const x = (i % N) * CELL + INSET;
    const y = Math.floor(i / N) * CELL + INSET;
    const c = patCtx;
    c.globalAlpha = 1;
    c.fillStyle = BG;
    c.fillRect(x - INSET, y - INSET, CELL, CELL);
    roundRect(c, x, y, TILE, TILE, RADIUS);
    c.fillStyle = 'rgba(255, 255, 255, 0.03)';
    c.fill();
    roundRect(c, x + 0.5, y + 0.5, TILE - 1, TILE - 1, RADIUS - 0.5);
    c.strokeStyle = 'rgba(255, 255, 255, 0.035)';
    c.lineWidth = 1;
    c.stroke();
    c.globalAlpha = DIM;
    drawEmoji(c, cells[i], x + 8, y + 8, TILE - 16);
    c.globalAlpha = 1;
  }

  function buildPattern() {
    pat = document.createElement('canvas');
    pat.width = pat.height = Math.round(PW * dpr);
    patCtx = pat.getContext('2d', { alpha: false });
    patCtx.scale(dpr, dpr);
    for (let i = 0; i < cells.length; i++) drawCell(i);
  }

  // Tải ảnh emoji (dùng chung bộ nhớ đệm với ảnh trong game); ảnh nào về thì vẽ ngay vào mẫu
  for (const ch of new Set(cells)) {
    const img = new Image();
    const rec = { img, ok: false, failed: false };
    imgs.set(ch, rec);
    img.decoding = 'async';
    img.onload = () => {
      rec.ok = true;
      if (!patCtx) return;
      cells.forEach((c, i) => c === ch && drawCell(i));
      if (reduce.matches && wanted) draw(performance.now());
    };
    img.onerror = () => {
      rec.failed = true;
      if (patCtx) cells.forEach((c, i) => c === ch && drawCell(i));
    };
    img.src = emojiUrl(ch);
  }

  function resize() {
    const nd = Math.min(2, window.devicePixelRatio || 1);
    const nw = canvas.clientWidth;
    const nh = canvas.clientHeight;
    if (nd !== dpr || !pat) {
      dpr = nd;
      buildPattern();
    }
    if (nw !== w || nh !== h || canvas.width !== Math.round(nw * dpr)) {
      w = nw;
      h = nh;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
  }

  // Độ dời của bàn cờ, làm tròn theo điểm ảnh thật để emoji luôn nét và các mẫu ghép không lộ đường nối
  function shift(now) {
    const t = reduce.matches ? 0 : (now - t0) / 1000;
    return [Math.round((sx0 + t * VX) * dpr) / dpr, Math.round((sy0 + t * VY) * dpr) / dpr];
  }

  // Khoảng lặng sau logo và tên game để chữ luôn nằm trên nền yên
  function calmBrand() {
    if (!brandTiles || !brandTitle) return;
    const a = brandTiles.getBoundingClientRect();
    const b = brandTitle.getBoundingClientRect();
    if (b.bottom < -40 || a.width === 0) return;
    const cx = a.left + a.width / 2;
    const cy = (a.top - 16 + b.bottom) / 2;
    const rx = a.width / 2 + 56;
    const ry = (b.bottom - a.top + 16) / 2 + 48;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / rx);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
    g.addColorStop(0, `rgba(${BG_RGB}, 0.94)`);
    g.addColorStop(0.6, `rgba(${BG_RGB}, 0.78)`);
    g.addColorStop(1, `rgba(${BG_RGB}, 0)`);
    ctx.fillStyle = g;
    ctx.fillRect(-rx, -rx, rx * 2, rx * 2);
    ctx.restore();
  }

  // Chọn chỗ cho một cặp: nằm trọn trong màn hình và không đè lên logo, thẻ, chữ
  function spawn(now, sx, sy) {
    const avoid = [];
    const grow = (r) => ({ l: r.left - 12, t: r.top - 12, r: r.right + 12, b: r.bottom + 12 });
    if (brandTiles) avoid.push(grow(brandTiles.getBoundingClientRect()));
    if (brandTitle) avoid.push(grow(brandTitle.getBoundingClientRect()));
    for (const node of document.querySelectorAll('.start-inner > :not(.brand)')) avoid.push(grow(node.getBoundingClientRect()));
    const hits = (x0, y0, x1, y1) => avoid.some((a) => x0 < a.r && x1 > a.l && y0 < a.b && y1 > a.t);

    for (let tries = 0; tries < 30; tries++) {
      const gx = Math.floor((Math.random() * w - sx) / CELL);
      const gy = Math.floor((Math.random() * h - sy) / CELL);
      const d = 2 + Math.floor(Math.random() * 3); // cách nhau 2–4 ô
      const across = Math.random() < 0.65;
      const side = Math.random() < 0.5 ? 0 : 1; // nối phía trên/trái hay dưới/phải
      const bx = across ? gx + d : gx;
      const by = across ? gy : gy + d;
      const ch = cellAt(gx, gy);
      if (!imgs.get(ch)?.ok) continue;
      // khung bao cả hai quân trên màn hình (đường nối chạy theo khe nên cũng nằm trong khung này)
      const x0 = Math.min(gx, bx) * CELL + sx;
      const y0 = Math.min(gy, by) * CELL + sy;
      const x1 = (Math.max(gx, bx) + 1) * CELL + sx;
      const y1 = (Math.max(gy, by) + 1) * CELL + sy;
      if (x0 < 8 || y0 < 8 || x1 > w - 8 || y1 > h - 8 - VY * 3) continue;
      if (hits(x0, y0, x1, y1)) continue;
      const c = (g) => g * CELL + CELL / 2;
      const pts = across
        ? [[c(gx), c(gy)], [c(gx), (gy + side) * CELL], [c(bx), (gy + side) * CELL], [c(bx), c(by)]]
        : [[c(gx), c(gy)], [(gx + side) * CELL, c(gy)], [(gx + side) * CELL, c(by)], [c(bx), c(by)]];
      pair = { start: now, a: [gx, gy], b: [bx, by], pts, ch };
      return;
    }
  }

  function drawTile(gx, gy, ch, alpha) {
    if (alpha <= 0) return;
    const x = gx * CELL + INSET;
    const y = gy * CELL + INSET;
    ctx.globalAlpha = alpha;
    roundRect(ctx, x, y, TILE, TILE, RADIUS);
    const g = ctx.createLinearGradient(0, y, 0, y + TILE);
    g.addColorStop(0, '#303034');
    g.addColorStop(1, '#242427');
    ctx.fillStyle = g;
    ctx.fill();
    roundRect(ctx, x + 1, y + 1, TILE - 2, TILE - 2, RADIUS - 1);
    ctx.strokeStyle = `rgb(${ACCENT})`;
    ctx.lineWidth = 2;
    ctx.stroke();
    drawEmoji(ctx, ch, x + 8, y + 8, TILE - 16);
  }

  function drawPair(now, sx, sy) {
    const e = now - pair.start;
    if (e >= OUT) {
      pair = null;
      return;
    }
    const fade = e < HOLD ? 1 : 1 - easeOut((e - HOLD) / (OUT - HOLD));
    const aOn = easeOut(clamp01(e / A_ON)) * fade;
    const bOn = easeOut(clamp01((e - A_ON) / (B_ON - A_ON))) * fade;
    const link = easeOut(clamp01((e - B_ON) / (LINK - B_ON)));
    ctx.save();
    ctx.translate(sx, sy);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (link > 0) {
      ctx.globalAlpha = fade;
      ctx.strokeStyle = `rgba(${ACCENT}, 0.28)`;
      ctx.lineWidth = 6;
      strokePartial(ctx, pair.pts, link);
      ctx.strokeStyle = `rgb(${ACCENT})`;
      ctx.lineWidth = 2;
      strokePartial(ctx, pair.pts, link);
    }
    drawTile(pair.a[0], pair.a[1], pair.ch, aOn);
    drawTile(pair.b[0], pair.b[1], pair.ch, bOn);
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  function draw(now) {
    const [sx, sy] = shift(now);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalAlpha = 1;
    for (let k = Math.floor(-sy / PW); k * PW + sy < h; k++) {
      const y = k * PW + sy;
      const ox = mod(sx + k * SKEW * CELL, PW) - PW;
      for (let x = ox; x < w; x += PW) ctx.drawImage(pat, x, y, PW, PW);
    }
    if (!reduce.matches) {
      if (!pair && now >= nextPair) {
        nextPair = now + PAIR_EVERY;
        spawn(now, sx, sy);
      }
      if (pair) drawPair(now, sx, sy);
    }
    calmBrand();
  }

  function loop(now) {
    raf = requestAnimationFrame(loop);
    if (now - last < FRAME_MS - 1) return;
    last = now;
    draw(now);
  }

  function run() {
    cancelAnimationFrame(raf);
    raf = 0;
    if (!wanted || document.hidden) return;
    resize();
    nextPair = Math.max(nextPair, performance.now() + 1600); // cặp đầu tiên đến sau khi logo vẽ xong
    draw(performance.now());
    if (!reduce.matches) raf = requestAnimationFrame(loop);
  }

  document.addEventListener('visibilitychange', run);
  reduce.addEventListener?.('change', run);
  new ResizeObserver(() => {
    if (!wanted) return;
    resize();
    draw(performance.now());
  }).observe(canvas);
  // trang chủ cuộn thì khoảng lặng sau logo đi theo (khi đứng yên vì giảm chuyển động)
  canvas.parentElement?.addEventListener(
    'scroll',
    () => {
      if (wanted && reduce.matches) draw(performance.now());
    },
    { passive: true }
  );

  return {
    start() {
      wanted = true;
      run();
    },
    stop() {
      wanted = false;
      pair = null;
      run();
    },
  };
}
