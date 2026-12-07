// Kho emoji theo chủ đề. Mỗi chủ đề dùng cho 5 vòng.
// Quân cờ chỉ dùng emoji 1 mã ký tự (không ghép ZWJ). Tên file ảnh Apple trên CDN
// là mã hex các ký tự nối bằng '-', giữ cả FE0F (vd. 🛡️ -> 1f6e1-fe0f.png).

export const EMOJI_CDN =
  'https://cdn.jsdelivr.net/npm/emoji-datasource-apple@15.1.2/img/apple/64/';

export function emojiUrl(char) {
  const hex = Array.from(char)
    .map((ch) => ch.codePointAt(0).toString(16))
    .join('-');
  return `${EMOJI_CDN}${hex}.png`;
}

const split = (s) => Array.from(s.replace(/\s+/g, ''));

// rgb: màu chủ đạo của chủ đề, rgb2: màu phụ (dùng cho nền loang)
export const THEMES = [
  {
    name: 'Động vật',
    icon: '🐶',
    rgb: '255, 159, 10',
    rgb2: '255, 55, 95',
    emojis: split(`
      🐶🐱🐭🐹🐰🦊🐻🐼🐨🐯🦁🐮🐷🐸🐵🐔🐧🐤🦆🦅🦉🦇🐺🐗🐴🦄
      🐝🐛🦋🐌🐞🐢🐍🦖🐙🦀🐠🐬🐳🦈🐊🦓🦒🐘🦛🐪🦘🦥🦦🦩🦚🦜
    `),
  },
  {
    name: 'Đồ ăn',
    icon: '🍔',
    rgb: '255, 69, 58',
    rgb2: '255, 159, 10',
    emojis: split(`
      🍔🍟🍕🌭🥪🌮🌯🍳🥞🧇🥓🍗🍖🍝🍜🍲🍛🍣🍱🥟🍤🍙🍚🍥🥠🍡
      🍧🍨🍦🥧🧁🍰🎂🍮🍭🍬🍫🍿🍩🍪🥨🥐🥯🍞🧀🥚🥛🍯☕🍵🧃🥤🧋
    `),
  },
  {
    name: 'Trái cây & cây cỏ',
    icon: '🍎',
    rgb: '48, 209, 88',
    rgb2: '64, 200, 224',
    emojis: split(`
      🍎🍐🍊🍋🍌🍉🍇🍓🫐🍈🍒🍑🥭🍍🥥🥝🍅🍆🥑🥦🥬🥒🌽🥕🧄🧅
      🥔🍠🌰🥜🍄🌵🌲🌳🌴🌱🌿🍀🍁🍂🌷🌹🌻🌼🌸💐🌺
    `),
  },
  {
    name: 'Thể thao & giải trí',
    icon: '⚽',
    rgb: '10, 132, 255',
    rgb2: '94, 92, 230',
    emojis: split(`
      ⚽⚾🏀🏐🏈🏉🎾🥏🎳🏏🏑🏒🥍🏓🏸🥊🥋🥅⛳🎣🤿🎽🎿🛷🥌🎯
      🪀🪁🎱🔮🎮🎰🎲🧩🧸🎨🎬🎤🎧🎹🥁🎷🎺🎸🪕🎻🏆🥇🥈🥉🏅🎪🛹
    `),
  },
  {
    name: 'Xe cộ & đồ vật',
    icon: '🚗',
    rgb: '191, 90, 242',
    rgb2: '255, 55, 95',
    emojis: split(`
      🚗🚕🚙🚌🚎🚓🚑🚒🚐🛻🚚🚛🚜🛵🚲🛴🚨🚔🚍🚘🚖🚡🚠🚃🚋🚝
      🚄🚅🚂🚆🚇🛫🛬🚀🛸🚁🛶⛵🚤🚢⚓💡🔦📱💻⌚⏰📷📺📻🔋🔑🔒🎁🎈📚
    `),
  },
  {
    name: 'Mặt cười',
    icon: '😀',
    rgb: '255, 214, 10',
    rgb2: '255, 159, 10',
    emojis: split(`
      😀😃😄😁😆😅🤣😂🙂🙃😉😊😇🥰😍🤩😘😗😚😙😋😛😜🤪😝🤑
      🤗🤭🤫🤔🤐🤨😐😑😶😏😒🙄😬🤥😌😔😪🤤😴😷🤒🤕🤢🤮🤧🥵
      🥶🥴😵🤯🤠🥳😎🤓🧐😕😟🙁😮😯😲😳🥺😦😧😨😰😥😢😭😱😖
      😣😞😓😩😫🥱😤😡😠🤬😈👿
    `),
  },
];

export const ALL_EMOJIS = THEMES.flatMap((t) => t.emojis);
