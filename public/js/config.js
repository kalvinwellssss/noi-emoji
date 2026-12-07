import { THEMES } from './emoji-data.js';

export const TOTAL_ROUNDS = 30;
export const ROUND_SECONDS = 480; // 480 giây (8 phút) mỗi vòng, đếm ngược theo giây
export const START_SHUFFLES = 5; // vòng 1 có 5 lượt đổi, mỗi vòng sau +1 (cộng dồn)
export const HINTS_PER_ROUND = 1;
export const MILESTONES = [5, 10, 15, 20, 25, 30];

// Điểm: mỗi cặp 10 × số vòng, xong sớm được 2 điểm mỗi giây còn dư
export const POINTS_PER_PAIR = 10;
export const POINTS_PER_SECOND_LEFT = 2;

export const HELPS = {
  time: {
    id: 'time',
    icon: '⏱️',
    name: '+60 giây',
    desc: 'Cộng ngay 60 giây vào đồng hồ.',
    action: 'Bấm để cộng 60 giây',
  },
  bomb: {
    id: 'bomb',
    icon: '💣',
    name: 'Bom emoji',
    desc: 'Chạm vào 1 emoji: toàn bộ emoji cùng loại trên bàn nổ tung.',
    action: 'Bấm rồi chạm vào 1 emoji',
  },
  shield: {
    id: 'shield',
    icon: '🛡️',
    name: 'Khiên',
    desc: 'Tự bật trong vòng này: cứu bạn 1 lần khi hết giờ (+60 giây) hoặc khi bàn kẹt mà hết lượt đổi (đổi miễn phí).',
    action: 'Đang bảo vệ bạn',
  },
  xray: {
    id: 'xray',
    icon: '🔍',
    name: 'Soi bàn',
    desc: 'Sáng lên mọi quân đang nối được trong 5 giây.',
    action: 'Bấm để soi 5 giây',
  },
  free: {
    id: 'free',
    icon: '🎯',
    name: 'Nối tự do',
    desc: 'Chọn 2 emoji giống nhau bất kỳ, ăn luôn mà không cần đường nối.',
    action: 'Bấm rồi chọn 2 emoji giống nhau',
  },
};
export const HELP_IDS = Object.keys(HELPS);

// Hướng dồn quân theo màn hình người chơi nhìn thấy
export const GRAVITY_LABELS = {
  none: { icon: '⏸️', text: 'Bàn đứng yên' },
  down: { icon: '⬇️', text: 'Dồn xuống' },
  up: { icon: '⬆️', text: 'Dồn lên' },
  left: { icon: '⬅️', text: 'Dồn sang trái' },
  right: { icon: '➡️', text: 'Dồn sang phải' },
  centerH: { icon: '↔️', text: 'Dồn vào giữa (ngang)' },
  outH: { icon: '↔️', text: 'Tách sang hai bên' },
  centerV: { icon: '↕️', text: 'Dồn vào giữa (dọc)' },
  outV: { icon: '↕️', text: 'Tách lên trên – xuống dưới' },
  center: { icon: '🎯', text: 'Dồn về tâm' },
};

const SIMPLE = ['down', 'up', 'left', 'right'];
const ALL = ['down', 'centerH', 'up', 'outH', 'left', 'centerV', 'right', 'outV'];

export function gravityFor(round) {
  if (round <= 1) return 'none';
  if (round <= 9) return SIMPLE[(round - 2) % SIMPLE.length];
  if (round < TOTAL_ROUNDS) return ALL[(round - 10) % ALL.length];
  return 'center'; // vòng boss
}

export function typeCountFor(round) {
  if (round <= 5) return 24;
  if (round <= 10) return 28;
  if (round <= 15) return 32;
  if (round <= 25) return 36;
  if (round < TOTAL_ROUNDS) return 40;
  return 48; // vòng boss: 48 loại mặt cười na ná nhau
}

export function themeFor(round) {
  return THEMES[Math.min(THEMES.length - 1, Math.floor((round - 1) / 5))];
}

export function isMilestone(round) {
  return MILESTONES.includes(round);
}

export function roundConfig(round) {
  return {
    round,
    theme: themeFor(round),
    typeCount: typeCountFor(round),
    gravity: gravityFor(round),
    isBoss: round === TOTAL_ROUNDS,
    milestone: isMilestone(round),
  };
}
