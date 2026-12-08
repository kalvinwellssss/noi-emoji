import { THEMES } from './emoji-data.js?v=20261208-2';

export const TOTAL_ROUNDS = 30;
export const ROUND_SECONDS = 500; // vòng 1–19: 500 giây mỗi vòng, đếm ngược theo giây
export const LATE_ROUND_FROM = 20;
export const LATE_ROUND_SECONDS = 600; // từ vòng 20 đến 30: 600 giây mỗi vòng
export const MILESTONE_BONUS_SECONDS = 30; // vòng mốc (rối tung) được thêm 30 giây: 530, từ vòng 20 là 630
export const START_SHUFFLES = 5; // vòng 1 có 5 lượt đổi, mỗi vòng sau +1 (cộng dồn)
export const MILESTONES = [5, 10, 15, 20, 25, 30]; // vòng rối tung, +30 giây, có trợ giúp
export const EXTRA_HELP_ROUNDS = [8, 13, 18, 21, 27]; // chỉ được thêm trợ giúp (không rối tung, không cộng giây)
export const HELP_ROUND_LIST = [...MILESTONES, ...EXTRA_HELP_ROUNDS].sort((a, b) => a - b);
export const HELP_ROUNDS = 3; // trợ giúp giữ được 3 vòng, tính cả vòng nhận (nhận ở vòng 5 → dùng đến hết vòng 7)
export const MAX_HELPS = 2; // giữ cùng lúc tối đa 2 trợ giúp, bấm nút thì chọn cái muốn dùng
export const ROBOT_PAIRS = 4;

// Điểm: mỗi cặp 10 × số vòng, xong sớm được 2 điểm mỗi giây còn dư
export const POINTS_PER_PAIR = 10;
export const POINTS_PER_SECOND_LEFT = 2;

export const HELPS = {
  time: {
    id: 'time',
    icon: '⏱️',
    name: '+60 giây',
    desc: 'Cộng ngay 60 giây vào đồng hồ',
    action: 'Bấm để cộng 60 giây',
  },
  bomb: {
    id: 'bomb',
    icon: '💣',
    name: 'Bom emoji',
    desc: 'Chạm vào 1 emoji: toàn bộ emoji cùng loại trên bàn nổ tung',
    action: 'Bấm rồi chạm vào 1 emoji',
  },
  shield: {
    id: 'shield',
    icon: '🛡️',
    name: 'Khiên',
    desc: 'Tự bật suốt 3 vòng: cứu bạn 1 lần khi hết giờ (+60 giây) hoặc khi bàn kẹt mà hết lượt đổi (đổi miễn phí)',
    action: 'Đang bảo vệ bạn',
  },
  xray: {
    id: 'xray',
    icon: '🔍',
    name: 'Soi bàn',
    desc: 'Sáng lên mọi quân đang nối được trong 5 giây',
    action: 'Bấm để soi 5 giây',
  },
  free: {
    id: 'free',
    icon: '🎯',
    name: 'Nối tự do',
    desc: 'Chọn 2 emoji giống nhau bất kỳ, ăn luôn mà không cần đường nối',
    action: 'Bấm rồi chọn 2 emoji giống nhau',
  },
  robot: {
    id: 'robot',
    icon: '🤖',
    name: 'Robot tự ăn',
    short: 'Robot ăn', // chữ ngắn trên nút (điện thoại hẹp)
    desc: 'Robot tự tìm và ăn giúp bạn 4 cặp, hiện đường nối từng cặp. Điểm vẫn tính cho bạn.',
    action: 'Bấm để robot ăn 4 cặp',
  },
  freeze: {
    id: 'freeze',
    icon: '🧱',
    name: 'Tắt dồn quân',
    short: 'Tắt dồn',
    desc: 'Bàn ngừng dồn quân đến hết vòng đang chơi: ăn cặp nào, các quân khác đứng yên tại chỗ',
    action: 'Bấm để tắt dồn quân',
  },
};
export const HELP_IDS = Object.keys(HELPS);

// Hướng dồn quân theo màn hình người chơi nhìn thấy
export const GRAVITY_LABELS = {
  none: { icon: 'pause', text: 'Bàn đứng yên' },
  down: { icon: 'arrow-down', text: 'Dồn xuống' },
  up: { icon: 'arrow-up', text: 'Dồn lên' },
  left: { icon: 'arrow-left', text: 'Dồn sang trái' },
  right: { icon: 'arrow-right', text: 'Dồn sang phải' },
  centerH: { icon: 'fold-h', text: 'Dồn vào giữa (ngang)' },
  outH: { icon: 'unfold-h', text: 'Tách sang hai bên' },
  centerV: { icon: 'fold-v', text: 'Dồn vào giữa (dọc)' },
  outV: { icon: 'unfold-v', text: 'Tách lên trên – xuống dưới' },
  center: { icon: 'shrink', text: 'Dồn về tâm' },
  chaos: { icon: 'tornado', text: 'Rối tung' },
};

const SIMPLE = ['down', 'up', 'left', 'right'];
const ALL = ['down', 'centerH', 'up', 'outH', 'left', 'centerV', 'right', 'outV'];

// Vòng mốc 5, 10, 15, 20, 25, 30 là vòng "rối tung": sau mỗi lần ăn, bàn dồn về 1 hướng ngẫu
// nhiên (không trùng hướng vừa dồn), không báo trước.
export function gravityFor(round) {
  if (isMilestone(round)) return 'chaos';
  if (round <= 1) return 'none';
  if (round <= 9) return SIMPLE[(round - 2) % SIMPLE.length];
  return ALL[(round - 10) % ALL.length];
}

// Các hướng có thể rơi vào ở vòng rối tung; vòng boss có thêm "dồn về tâm"
export function chaosDirsFor(round) {
  return round === TOTAL_ROUNDS ? [...SIMPLE, 'center'] : SIMPLE;
}

// Gợi ý mỗi vòng, phát lại từ đầu mỗi vòng (dư không mang sang vòng sau)
export function hintsFor(round) {
  if (round <= 9) return 1;
  if (round <= 15) return 2;
  return 3;
}

export function baseSeconds(round) {
  return round >= LATE_ROUND_FROM ? LATE_ROUND_SECONDS : ROUND_SECONDS;
}

export function roundSeconds(round) {
  return baseSeconds(round) + (isMilestone(round) ? MILESTONE_BONUS_SECONDS : 0);
}

// Số loại emoji trên bàn (càng nhiều loại càng khó tìm cặp). Đã tăng 10% so với bản đầu:
// 24→26, 28→31, 32→35, 36→40, 40→44, boss 48→53.
export function typeCountFor(round) {
  if (round <= 5) return 26;
  if (round <= 10) return 31;
  if (round <= 15) return 35;
  if (round <= 25) return 40;
  if (round < TOTAL_ROUNDS) return 44;
  return 53; // vòng boss: 53 loại mặt cười na ná nhau
}

// Mỗi vòng một chủ đề, lần lượt theo thứ tự rồi lặp lại (vòng 30 rơi đúng vào Mặt cười)
export function themeFor(round) {
  return THEMES[(round - 1) % THEMES.length];
}

export function isMilestone(round) {
  return MILESTONES.includes(round);
}

export function isHelpRound(round) {
  return HELP_ROUND_LIST.includes(round);
}

export function roundConfig(round) {
  return {
    round,
    theme: themeFor(round),
    typeCount: typeCountFor(round),
    gravity: gravityFor(round),
    chaosDirs: chaosDirsFor(round),
    seconds: roundSeconds(round),
    hints: hintsFor(round),
    helpRound: isHelpRound(round),
    isBoss: round === TOTAL_ROUNDS,
    milestone: isMilestone(round),
  };
}
