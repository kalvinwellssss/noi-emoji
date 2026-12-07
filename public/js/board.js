// Logic bàn cờ: luật nối (tối đa 2 lần gấp khúc), dồn quân, đổi vị trí.
// Toạ độ "logic": hàng 1..rows, cột 1..cols. Hàng/cột 0 và rows+1/cols+1
// là viền trống bên ngoài, đường nối được phép đi qua đó.

export const ROWS = 9;
export const COLS = 16;

export function shuffleArray(arr, rng = Math.random) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

const smartTries = (gravity) => (Array.isArray(gravity) ? 30 : 80);

const pathLength = (pts) => {
  let len = 0;
  for (let i = 1; i < pts.length; i++) {
    len += Math.abs(pts[i].r - pts[i - 1].r) + Math.abs(pts[i].c - pts[i - 1].c);
  }
  return len;
};

export class Board {
  constructor(rows = ROWS, cols = COLS) {
    this.rows = rows;
    this.cols = cols;
    this.grid = Array.from({ length: rows + 2 }, () => Array(cols + 2).fill(null));
    this.nextId = 1;
  }

  // Tạo bàn mới: `typeCount` loại emoji, mỗi loại xuất hiện số chẵn lần.
  static generate(typeCount, rng = Math.random, rows = ROWS, cols = COLS) {
    const total = rows * cols;
    const pairs = total / 2;
    for (let attempt = 0; attempt < 50; attempt++) {
      const b = new Board(rows, cols);
      const types = [];
      for (let p = 0; p < pairs; p++) {
        const t = p % typeCount;
        types.push(t, t);
      }
      shuffleArray(types, rng);
      let i = 0;
      for (let r = 1; r <= rows; r++) {
        for (let c = 1; c <= cols; c++) {
          b.grid[r][c] = { id: b.nextId++, type: types[i++] };
        }
      }
      if (b.findAnyMove()) return b;
    }
    throw new Error('Không tạo được bàn cờ có nước đi');
  }

  get(r, c) {
    return this.grid[r]?.[c] ?? null;
  }

  inGrid(r, c) {
    return r >= 0 && r <= this.rows + 1 && c >= 0 && c <= this.cols + 1;
  }

  isFree(r, c) {
    return this.inGrid(r, c) && this.grid[r][c] === null;
  }

  count() {
    let n = 0;
    for (let r = 1; r <= this.rows; r++)
      for (let c = 1; c <= this.cols; c++) if (this.grid[r][c]) n++;
    return n;
  }

  // Danh sách quân đang có: [{ r, c, tile }]
  tiles() {
    const out = [];
    for (let r = 1; r <= this.rows; r++)
      for (let c = 1; c <= this.cols; c++) {
        const tile = this.grid[r][c];
        if (tile) out.push({ r, c, tile });
      }
    return out;
  }

  positionOf(id) {
    for (let r = 1; r <= this.rows; r++)
      for (let c = 1; c <= this.cols; c++) if (this.grid[r][c]?.id === id) return { r, c };
    return null;
  }

  // Đoạn thẳng giữa 2 điểm cùng hàng/cột có trống không (không tính 2 đầu mút).
  lineClear(r1, c1, r2, c2) {
    if (r1 === r2) {
      const [a, b] = c1 < c2 ? [c1, c2] : [c2, c1];
      for (let c = a + 1; c < b; c++) if (!this.isFree(r1, c)) return false;
      return true;
    }
    if (c1 === c2) {
      const [a, b] = r1 < r2 ? [r1, r2] : [r2, r1];
      for (let r = a + 1; r < b; r++) if (!this.isFree(r, c1)) return false;
      return true;
    }
    return false;
  }

  // Tìm đường nối ngắn nhất giữa a và b (tối đa 3 đoạn). Trả về mảng điểm hoặc null.
  // ignoreType = true dùng cho kiểm tra hình học thuần.
  findPath(a, b, ignoreType = false) {
    if (a.r === b.r && a.c === b.c) return null;
    const ta = this.get(a.r, a.c);
    const tb = this.get(b.r, b.c);
    if (!ta || !tb) return null;
    if (!ignoreType && ta.type !== tb.type) return null;

    const A = { r: a.r, c: a.c };
    const B = { r: b.r, c: b.c };

    // 0 lần gấp
    if ((A.r === B.r || A.c === B.c) && this.lineClear(A.r, A.c, B.r, B.c)) return [A, B];

    // 1 lần gấp
    let best = null;
    const consider = (pts) => {
      if (!best || pathLength(pts) < pathLength(best)) best = pts;
    };
    for (const k of [{ r: A.r, c: B.c }, { r: B.r, c: A.c }]) {
      if (
        this.isFree(k.r, k.c) &&
        this.lineClear(A.r, A.c, k.r, k.c) &&
        this.lineClear(k.r, k.c, B.r, B.c)
      )
        consider([A, k, B]);
    }
    if (best) return best;

    // 2 lần gấp: A -> P (thẳng) -> Q (thẳng) -> B (thẳng)
    for (const dir of [-1, 1]) {
      // A đi ngang
      for (let c = A.c + dir; this.isFree(A.r, c); c += dir) {
        const P = { r: A.r, c };
        const Q = { r: B.r, c };
        if (P.r === Q.r) continue;
        if (this.isFree(Q.r, Q.c) && this.lineClear(P.r, P.c, Q.r, Q.c) && this.lineClear(Q.r, Q.c, B.r, B.c))
          consider([A, P, Q, B]);
      }
      // A đi dọc
      for (let r = A.r + dir; this.isFree(r, A.c); r += dir) {
        const P = { r, c: A.c };
        const Q = { r, c: B.c };
        if (P.c === Q.c) continue;
        if (this.isFree(Q.r, Q.c) && this.lineClear(P.r, P.c, Q.r, Q.c) && this.lineClear(Q.r, Q.c, B.r, B.c))
          consider([A, P, Q, B]);
      }
    }
    return best;
  }

  groupsByType() {
    const groups = new Map();
    for (const t of this.tiles()) {
      if (!groups.has(t.tile.type)) groups.set(t.tile.type, []);
      groups.get(t.tile.type).push({ r: t.r, c: t.c });
    }
    return groups;
  }

  // Một nước đi bất kỳ (thứ tự ngẫu nhiên nếu truyền rng) hoặc null.
  findAnyMove(rng = null) {
    let groups = [...this.groupsByType().values()];
    if (rng) groups = shuffleArray(groups, rng);
    for (const cells of groups) {
      for (let i = 0; i < cells.length; i++)
        for (let j = i + 1; j < cells.length; j++) {
          const path = this.findPath(cells[i], cells[j]);
          if (path) return { a: cells[i], b: cells[j], path };
        }
    }
    return null;
  }

  // Tất cả quân đang có ít nhất 1 cặp nối được.
  findAllMovableCells() {
    const out = new Set();
    for (const cells of this.groupsByType().values()) {
      for (let i = 0; i < cells.length; i++)
        for (let j = i + 1; j < cells.length; j++) {
          if (this.findPath(cells[i], cells[j])) {
            out.add(`${cells[i].r},${cells[i].c}`);
            out.add(`${cells[j].r},${cells[j].c}`);
          }
        }
    }
    return out;
  }

  remove(...cells) {
    for (const p of cells) this.grid[p.r][p.c] = null;
  }

  removeType(type) {
    const removed = [];
    for (const t of this.tiles()) {
      if (t.tile.type === type) {
        removed.push(t);
        this.grid[t.r][t.c] = null;
      }
    }
    return removed;
  }

  // Dồn các quân trên một "dòng" ô về phía đầu dòng (cells[0] là đích).
  compact(cells) {
    const tiles = cells.map((p) => this.grid[p.r][p.c]).filter(Boolean);
    cells.forEach((p, i) => {
      this.grid[p.r][p.c] = tiles[i] ?? null;
    });
  }

  // mode (theo toạ độ logic): none | down | up | left | right |
  // centerH | outH | centerV | outV | center
  applyGravity(mode) {
    const R = this.rows;
    const C = this.cols;
    const hc = Math.floor(C / 2);
    const hr = Math.floor(R / 2);
    const range = (from, to) => {
      const out = [];
      const step = from <= to ? 1 : -1;
      for (let x = from; step > 0 ? x <= to : x >= to; x += step) out.push(x);
      return out;
    };
    const col = (c, rs) => rs.map((r) => ({ r, c }));
    const row = (r, cs) => cs.map((c) => ({ r, c }));

    switch (mode) {
      case 'down':
        for (let c = 1; c <= C; c++) this.compact(col(c, range(R, 1)));
        break;
      case 'up':
        for (let c = 1; c <= C; c++) this.compact(col(c, range(1, R)));
        break;
      case 'right':
        for (let r = 1; r <= R; r++) this.compact(row(r, range(C, 1)));
        break;
      case 'left':
        for (let r = 1; r <= R; r++) this.compact(row(r, range(1, C)));
        break;
      case 'centerH':
        for (let r = 1; r <= R; r++) {
          this.compact(row(r, range(hc, 1)));
          this.compact(row(r, range(hc + 1, C)));
        }
        break;
      case 'outH':
        for (let r = 1; r <= R; r++) {
          this.compact(row(r, range(1, hc)));
          this.compact(row(r, range(C, hc + 1)));
        }
        break;
      case 'centerV':
        for (let c = 1; c <= C; c++) {
          this.compact(col(c, range(hr, 1)));
          this.compact(col(c, range(hr + 1, R)));
        }
        break;
      case 'outV':
        for (let c = 1; c <= C; c++) {
          this.compact(col(c, range(1, hr)));
          this.compact(col(c, range(R, hr + 1)));
        }
        break;
      case 'center':
        this.applyGravity('centerH');
        this.applyGravity('centerV');
        break;
      default:
        break;
    }
  }

  // Vòng "rối tung" (dùng khi chơi thật): chọn 1 hướng khác hướng vừa dồn. Hướng nào làm bàn
  // hết sạch nước đi thì bỏ; trong các hướng còn lại, chọn ngẫu nhiên nhưng nghiêng về hướng
  // để lại nhiều quân nối được hơn. Người chơi vẫn không đoán trước được hướng.
  pickChaosGravity(dirs, prev, rng = Math.random) {
    const scored = shuffleArray(dirs.filter((d) => d !== prev), rng).map((d) => {
      const b = this.clone();
      b.applyGravity(d);
      return { d, n: b.count() === 0 ? Infinity : b.findAllMovableCells().size };
    });
    const alive = scored.filter((x) => x.n > 0);
    if (!alive.length) return scored[0].d;
    const best = Math.max(...alive.map((x) => x.n));
    return (alive.find((x) => x.n >= best * 0.75) ?? alive[0]).d;
  }

  clone() {
    const b = new Board(this.rows, this.cols);
    b.grid = this.grid.map((row) => row.slice());
    b.nextId = this.nextId;
    return b;
  }

  // Giả lập người chơi ăn cặp ngẫu nhiên đến hết bàn (có dồn quân).
  // gravity là 1 hướng, hoặc 1 danh sách hướng cho vòng "rối tung" (mỗi lần ăn dồn 1 hướng
  // ngẫu nhiên khác lần trước, tránh hướng làm bàn hết nước). Trả về số quân còn lại khi
  // bị kẹt (0 = ăn hết không kẹt).
  simulateGreedy(gravity, rng = Math.random) {
    let b = this.clone();
    const chaos = Array.isArray(gravity);
    let prev = null;
    let m = b.findAnyMove(rng);
    while (m) {
      b.remove(m.a, m.b);
      if (b.count() === 0) return 0;
      if (!chaos) {
        b.applyGravity(gravity);
        m = b.findAnyMove(rng);
        continue;
      }
      // Thử lần lượt các hướng (thứ tự ngẫu nhiên), giữ luôn nước đi tìm được để khỏi tìm lại
      m = null;
      for (const d of shuffleArray(gravity.filter((x) => x !== prev), rng)) {
        const nb = b.clone();
        nb.applyGravity(d);
        const nm = nb.findAnyMove(rng);
        prev = d;
        if (nm) {
          b = nb;
          m = nm;
          break;
        }
        if (!m) b = nb; // hướng nào cũng kẹt: giữ bàn của hướng cuối cùng
      }
    }
    return b.count();
  }

  // Độ "kẹt" của bàn: lấy kết quả xấu nhất của vài lần giả lập.
  stuckScore(gravity, rng, sims = 2) {
    let worst = 0;
    for (let i = 0; i < sims; i++) worst = Math.max(worst, this.simulateGreedy(gravity, rng));
    return worst;
  }

  // Tạo bàn "thông thoáng": thử nhiều bàn, ưu tiên bàn ít bị kẹt khi chơi.
  // 80 lần thử: đủ để bàn 44–53 loại emoji kẹt không nhiều hơn bàn cũ (đo bằng giả lập 30 vòng).
  // Vòng "rối tung" chỉ thử 30 lần: hướng dồn ngẫu nhiên nên thử nhiều hơn cũng không đoán
  // chính xác hơn, mà điện thoại phải chờ lâu hơn.
  static generateSmart(typeCount, gravity, rng = Math.random, tries = smartTries(gravity)) {
    let best = null;
    let bestScore = Infinity;
    for (let i = 0; i < tries; i++) {
      const b = Board.generate(typeCount, rng);
      const s = b.stuckScore(gravity, rng);
      if (s === 0) return b;
      if (s < bestScore) {
        bestScore = s;
        best = b;
      }
    }
    return best;
  }

  // Đổi vị trí thông minh: chọn cách xếp ít bị kẹt lại nhất.
  smartShuffle(gravity, rng = Math.random, tries = smartTries(gravity)) {
    let bestGrid = null;
    let bestScore = Infinity;
    for (let i = 0; i < tries; i++) {
      if (!this.shuffle(rng)) continue;
      const s = this.stuckScore(gravity, rng);
      if (s === 0) return true;
      if (s < bestScore) {
        bestScore = s;
        bestGrid = this.grid.map((row) => row.slice());
      }
    }
    if (bestGrid) {
      this.grid = bestGrid;
      return true;
    }
    return this.shuffle(rng);
  }

  // Đổi vị trí: hoán đổi ngẫu nhiên các quân còn lại trên đúng những ô đang có quân,
  // đảm bảo sau khi đổi có ít nhất 1 nước đi. Trả về true nếu tìm được.
  shuffle(rng = Math.random) {
    const cells = this.tiles().map(({ r, c }) => ({ r, c }));
    const tiles = cells.map((p) => this.grid[p.r][p.c]);
    if (tiles.length === 0) return true;
    for (let attempt = 0; attempt < 300; attempt++) {
      shuffleArray(tiles, rng);
      cells.forEach((p, i) => {
        this.grid[p.r][p.c] = tiles[i];
      });
      if (this.findAnyMove()) return true;
    }
    return false;
  }
}

// Chuyển hướng dồn "theo màn hình" sang hướng logic.
// Ở màn dọc, bàn được vẽ chuyển vị: cột màn hình = hàng logic, hàng màn hình = cột logic.
const PORTRAIT_MAP = {
  down: 'right',
  up: 'left',
  right: 'down',
  left: 'up',
  centerH: 'centerV',
  centerV: 'centerH',
  outH: 'outV',
  outV: 'outH',
  center: 'center',
  none: 'none',
};

export function toLogicalGravity(screenMode, portrait) {
  return portrait ? PORTRAIT_MAP[screenMode] ?? 'none' : screenMode;
}
