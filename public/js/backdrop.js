// Nền đốm màu loang chuyển động ở trang chủ, mỗi đốm mang màu của một chủ đề.
// Vẽ trên một canvas rất nhỏ (1/10 kích thước màn hình) rồi để CSS phóng to:
// trình duyệt tự làm mềm khi phóng to nên đốm màu mịn như đã làm mờ,
// mà mỗi khung hình chỉ phải vẽ vài trăm điểm ảnh. Chạy 30 khung/giây,
// tự dừng khi rời trang chủ hoặc khi tab bị ẩn.
import { THEMES } from './emoji-data.js';

const SCALE = 1 / 10;
const FRAME_MS = 1000 / 30;

// Quỹ đạo riêng cho từng đốm: tâm (cx, cy), biên độ (ax, ay), tốc độ (fx, fy), bán kính r.
const ORBITS = [
  { cx: 0.18, cy: 0.14, ax: 0.16, ay: 0.1, fx: 0.11, fy: 0.08, r: 0.5 },
  { cx: 0.86, cy: 0.22, ax: 0.12, ay: 0.14, fx: 0.07, fy: 0.1, r: 0.46 },
  { cx: 0.12, cy: 0.62, ax: 0.14, ay: 0.12, fx: 0.09, fy: 0.06, r: 0.44 },
  { cx: 0.84, cy: 0.66, ax: 0.15, ay: 0.12, fx: 0.06, fy: 0.09, r: 0.48 },
  { cx: 0.5, cy: 0.94, ax: 0.22, ay: 0.08, fx: 0.08, fy: 0.07, r: 0.5 },
  { cx: 0.5, cy: 0.42, ax: 0.2, ay: 0.16, fx: 0.05, fy: 0.06, r: 0.36 },
];

export function createBackdrop(canvas) {
  if (!canvas) return { start() {}, stop() {} };
  const ctx = canvas.getContext('2d', { alpha: false });
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  const blobs = THEMES.map((t, i) => ({
    rgb: t.rgb,
    ...ORBITS[i % ORBITS.length],
    px: Math.random() * Math.PI * 2,
    py: Math.random() * Math.PI * 2,
  }));
  let w = 0;
  let h = 0;
  let wanted = false;
  let raf = 0;
  let last = 0;
  const t0 = performance.now();

  function resize() {
    const nw = Math.max(16, Math.round(canvas.clientWidth * SCALE));
    const nh = Math.max(16, Math.round(canvas.clientHeight * SCALE));
    if (nw !== w || nh !== h) {
      w = canvas.width = nw;
      h = canvas.height = nh;
    }
  }

  function draw(now) {
    const t = (now - t0) / 1000;
    const m = Math.max(w, h);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'screen'; // màu chồng lên nhau thì hoà sáng, không bị đục
    for (const b of blobs) {
      const x = (b.cx + b.ax * Math.sin(t * b.fx + b.px)) * w;
      const y = (b.cy + b.ay * Math.cos(t * b.fy + b.py)) * h;
      const r = m * b.r * (1 + 0.1 * Math.sin(t * 0.13 + b.px));
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(${b.rgb}, 0.5)`);
      g.addColorStop(0.45, `rgba(${b.rgb}, 0.2)`);
      g.addColorStop(1, `rgba(${b.rgb}, 0)`);
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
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

  return {
    start() {
      wanted = true;
      run();
    },
    stop() {
      wanted = false;
      run();
    },
  };
}
