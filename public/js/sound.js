// Hiệu ứng âm thanh tổng hợp bằng Web Audio (không cần file âm thanh).
const KEY = 'noi-emoji-muted';
let ctx = null;
let muted = localStorage.getItem(KEY) === '1';

function audio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

// Gọi trong lần chạm đầu tiên để iOS cho phép phát âm thanh.
export function unlockAudio() {
  const a = audio();
  if (!a) return;
  const b = a.createBuffer(1, 1, 22050);
  const s = a.createBufferSource();
  s.buffer = b;
  s.connect(a.destination);
  s.start(0);
}

export const isMuted = () => muted;
export function setMuted(v) {
  muted = v;
  localStorage.setItem(KEY, v ? '1' : '0');
}

function tone(freq, start, dur, { type = 'sine', vol = 0.18, to = null } = {}) {
  const a = audio();
  if (!a) return;
  const t0 = a.currentTime + start;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(a.destination);
  o.start(t0);
  o.stop(t0 + dur + 0.02);
}

function noise(start, dur, vol = 0.2, filterFreq = 1200) {
  const a = audio();
  if (!a) return;
  const t0 = a.currentTime + start;
  const len = Math.floor(a.sampleRate * dur);
  const buf = a.createBuffer(1, len, a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const s = a.createBufferSource();
  s.buffer = buf;
  const f = a.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = filterFreq;
  const g = a.createGain();
  g.gain.value = vol;
  s.connect(f).connect(g).connect(a.destination);
  s.start(t0);
}

// Tiếng gió "vút" mềm: nhiễu trắng qua bộ lọc dải hẹp quét từ trầm lên bổng,
// lên tiếng và tắt dần từ từ (không có tiếng "xè" đột ngột như nhiễu thường).
function whoosh(start, dur, vol = 0.03, from = 500, to = 2200) {
  const a = audio();
  if (!a) return;
  const t0 = a.currentTime + start;
  const len = Math.floor(a.sampleRate * dur);
  const buf = a.createBuffer(1, len, a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const s = a.createBufferSource();
  s.buffer = buf;
  const f = a.createBiquadFilter();
  f.type = 'bandpass';
  f.Q.value = 0.9;
  f.frequency.setValueAtTime(from, t0);
  f.frequency.exponentialRampToValueAtTime(to, t0 + dur);
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + dur * 0.4);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  s.connect(f).connect(g).connect(a.destination);
  s.start(t0);
  s.stop(t0 + dur + 0.02);
}

// ---------------------------------------------------------------- tiếng ăn quân: hộp nhạc
// Mỗi lần ăn 1 cặp phát nốt kế tiếp của một giai điệu ngũ cung 16 nốt (lặp lại),
// nên người chơi như đang tự chơi một bản nhạc nhỏ. Ăn nhanh liên tiếp thì có thêm
// tiếng "ting" lấp lánh cao hơn một quãng tám. Tiếng vọng nhẹ cho cảm giác mơ màng.
const mtof = (m) => 440 * 2 ** ((m - 69) / 12);
const MELODY = [76, 79, 81, 84, 81, 79, 76, 79, 74, 76, 79, 81, 79, 76, 74, 72]; // Mi Son La Đô …
const BASS = { 0: 60, 4: 57, 8: 55, 12: 60 }; // Đô – La – Son – Đô: nốt trầm đỡ mỗi 4 nốt
const QUICK_MS = 1300;
let melodyStep = 0;
let lastMatchAt = -Infinity;

// Tiếng vọng dùng chung: trễ 0,23 giây, lặp nhỏ dần, cắt bớt âm cao cho mềm
let echoIn = null;
function echoBus(a) {
  if (echoIn) return echoIn;
  echoIn = a.createGain();
  const delay = a.createDelay(1);
  delay.delayTime.value = 0.23;
  const feedback = a.createGain();
  feedback.gain.value = 0.34;
  const soften = a.createBiquadFilter();
  soften.type = 'lowpass';
  soften.frequency.value = 2200;
  const wet = a.createGain();
  wet.gain.value = 0.3;
  echoIn.connect(delay);
  delay.connect(soften);
  soften.connect(feedback);
  feedback.connect(delay);
  soften.connect(wet);
  wet.connect(a.destination);
  return echoIn;
}

function partial(a, out, freq, t0, peak, attack, decay) {
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = 'sine';
  o.frequency.setValueAtTime(freq, t0);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(peak, t0 + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + attack + decay);
  o.connect(g).connect(out);
  o.start(t0);
  o.stop(t0 + attack + decay + 0.05);
}

// Một nốt hộp nhạc: âm gốc + bè lệch rất nhẹ (lung linh) + hoạ âm quãng tám + tiếng "tink" kim loại tắt nhanh
function musicBox(freq, start = 0, vol = 0.085, decay = 1.3) {
  const a = audio();
  if (!a) return;
  const t0 = a.currentTime + start;
  const out = a.createGain();
  out.connect(a.destination);
  out.connect(echoBus(a));
  partial(a, out, freq, t0, vol, 0.004, decay);
  partial(a, out, freq * 1.004, t0, vol * 0.35, 0.004, decay * 0.9);
  partial(a, out, freq * 2, t0, vol * 0.2, 0.003, decay * 0.4);
  partial(a, out, freq * 4.2, t0, vol * 0.06, 0.002, 0.12);
}

function softBass(freq, vol = 0.05) {
  const a = audio();
  if (!a) return;
  const out = a.createGain();
  out.connect(a.destination);
  out.connect(echoBus(a));
  partial(a, out, freq, a.currentTime, vol, 0.02, 1.6);
  partial(a, out, freq * 2, a.currentTime, vol * 0.3, 0.02, 0.9);
}

function playMelodyNote() {
  const now = performance.now();
  const quick = now - lastMatchAt < QUICK_MS;
  lastMatchAt = now;
  const i = melodyStep % MELODY.length;
  melodyStep++;
  musicBox(mtof(MELODY[i]));
  if (BASS[i] != null) softBass(mtof(BASS[i]));
  if (quick) musicBox(mtof(MELODY[i] + 12), 0.07, 0.03, 0.7);
}

// Mỗi vòng mới, giai điệu bắt đầu lại từ nốt đầu
export function resetMelody() {
  melodyStep = 0;
  lastMatchAt = -Infinity;
}

// Thang ngũ cung (Đô – Rê – Mi – Son – La): chọn nốt nào cũng hoà hợp, nghe như chuông gió
const CHIME_NOTES = [1047, 1175, 1319, 1568, 1760, 2093, 2349];

const SOUNDS = {
  select: () => tone(880, 0, 0.06, { type: 'triangle', vol: 0.12 }),
  deselect: () => tone(520, 0, 0.05, { type: 'triangle', vol: 0.08 }),
  match: playMelodyNote,
  wrong: () => tone(220, 0, 0.12, { type: 'square', vol: 0.06 }),
  shuffle: () => {
    whoosh(0, 0.42, 0.028);
    // 4 nốt chuông gió đi lên, chọn ngẫu nhiên mỗi lần để không bị nhàm
    const notes = shuffleNotes().slice(0, 4).sort((x, y) => x - y);
    notes.forEach((f, i) => tone(f, 0.06 + i * 0.075, 0.55, { type: 'sine', vol: 0.045 }));
  },
  hint: () => {
    tone(1200, 0, 0.08, { vol: 0.1 });
    tone(1600, 0.08, 0.1, { vol: 0.1 });
  },
  tick: () => tone(1400, 0, 0.03, { type: 'square', vol: 0.05 }),
  bomb: () => {
    noise(0, 0.6, 0.35, 700);
    tone(120, 0, 0.4, { type: 'sine', vol: 0.3, to: 40 });
  },
  power: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.06, 0.12, { type: 'triangle', vol: 0.12 })),
  roundClear: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, i * 0.09, 0.18, { type: 'triangle', vol: 0.15 })),
  gameOver: () => [392, 330, 262, 196].forEach((f, i) => tone(f, i * 0.16, 0.25, { type: 'sawtooth', vol: 0.07 })),
  victory: () => {
    [523, 523, 523, 698, 880, 784, 880, 1047].forEach((f, i) =>
      tone(f, i * 0.13, 0.22, { type: 'triangle', vol: 0.16 })
    );
  },
};

function shuffleNotes() {
  const a = [...CHIME_NOTES];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function play(name) {
  if (muted) return;
  try {
    SOUNDS[name]?.();
  } catch {
    /* thiết bị không hỗ trợ âm thanh */
  }
}

// Rung nhẹ (chỉ Android hỗ trợ; iOS bỏ qua).
export function buzz(ms = 12) {
  if (muted || !navigator.vibrate) return;
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
  navigator.vibrate(ms);
}
