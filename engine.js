// Kasane: board index 0 is 9a, positive pieces move toward rank a.
function createEngine() {
  const initial =
    "lnsgkgsnl/1r5b1/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL b - 1";
  const codes = " PLNSGBRK",
    names = [
      "",
      "歩",
      "香",
      "桂",
      "銀",
      "金",
      "角",
      "飛",
      "玉",
      "と",
      "杏",
      "圭",
      "全",
      "",
      "馬",
      "龍",
    ];
  const worth = [
    0, 100, 305, 335, 455, 525, 800, 970, 0, 550, 550, 560, 570, 0, 1030, 1210,
  ];
  const side = (s) => (s === 1 ? 0 : 1),
    rank = (i) => Math.floor(i / 9),
    file = (i) => i % 9;
  const home = (s, i) => (s === 1 ? rank(i) : 8 - rank(i)),
    plain = (p) => (p > 8 ? p - 8 : p);
  const cross = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ],
    diag = [
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1],
    ];
  const gold = [...cross, [1, -1], [-1, -1]];
  const jumps = [
    [],
    [[0, -1]],
    [],
    [
      [1, -2],
      [-1, -2],
    ],
    [...diag, [0, -1]],
    gold,
    [],
    [],
    [...cross, ...diag],
    gold,
    gold,
    gold,
    gold,
    [],
    cross,
    diag,
  ];
  const slides = { 2: [[0, -1]], 6: diag, 7: cross, 14: diag, 15: cross };
  // Precompute unobstructed paths. Each direction stops at the first occupied square.
  const rays = [1, -1].map((s) =>
    jumps.map((steps, p) =>
      Array.from({ length: 81 }, (_, i) => {
        let paths = [];
        for (const [set, count] of [
          [steps, 1],
          [slides[p] || [], 8],
        ])
          for (const [dx, dy] of set) {
            let path = [];
            for (let n = 1; n <= count; n++) {
              const x = file(i) + n * dx,
                y = rank(i) + n * dy * s;
              if (x < 0 || x > 8 || y < 0 || y > 8) break;
              path.push(y * 9 + x);
            }
            if (path.length) paths.push(path);
          }
        return paths;
      }),
    ),
  );
  function parse(sfen = initial) {
    const [placement, player, reserve, no = "1"] = sfen.trim().split(/\s+/);
    const b = [],
      h = [new Uint8Array(8), new Uint8Array(8)];
    const rows = placement.split("/");
    function valid(ok) {
      if (!ok) throw Error("SFENの形式を確認してください");
    }
    valid(
      rows.length === 9 &&
        ["b", "w"].includes(player) &&
        reserve &&
        /^\d+$/.test(no) &&
        +no > 0,
    );
    for (const row of rows) {
      let plus = 0,
        old = b.length;
      for (const c of row) {
        if (c === "+") {
          valid(!plus);
          plus = 8;
          continue;
        }
        if (/[1-9]/.test(c)) {
          valid(!plus);
          b.push(...Array(+c).fill(0));
          continue;
        }
        let p = codes.indexOf(c.toUpperCase());
        valid(p > 0 && (!plus || ![5, 8].includes(p)));
        b.push((p + plus) * (c === c.toUpperCase() ? 1 : -1));
        plus = 0;
      }
      valid(!plus && b.length === old + 9);
    }
    valid(
      b.filter((p) => p === 8).length === 1 &&
        b.filter((p) => p === -8).length === 1,
    );
    if (reserve !== "-") {
      valid(/^(?:[1-9]?\d?[PLNSGBRplnsgbr])+$/.test(reserve));
      for (const [, qty, c] of reserve.matchAll(/(\d*)([PLNSGBRplnsgbr])/g)) {
        let i = codes.indexOf(c.toUpperCase()),
          bag = h[c === c.toUpperCase() ? 0 : 1];
        valid(!bag[i] && (!qty || (+qty > 0 && +qty <= 18)));
        bag[i] = +(qty || 1);
      }
    }
    for (let p = 1; p < 8; p++)
      valid(
        b.filter((x) => plain(Math.abs(x)) === p).length + h[0][p] + h[1][p] <=
          [0, 18, 4, 4, 4, 4, 2, 2][p],
      );
    return { b: Int8Array.from(b), h, s: player === "b" ? 1 : -1, no: +no };
  }
  function sfen(g) {
    let r = [];
    for (let y = 0; y < 9; y++) {
      let row = "",
        n = 0;
      for (let p of g.b.slice(9 * y, 9 * y + 9)) {
        if (!p) {
          n++;
          continue;
        }
        if (n) row += n;
        n = 0;
        let c = codes[plain(Math.abs(p))];
        row += (Math.abs(p) > 8 ? "+" : "") + (p > 0 ? c : c.toLowerCase());
      }
      r.push(row + (n || ""));
    }
    let h = "";
    for (const k of [0, 1])
      for (const p of [7, 6, 5, 4, 3, 2, 1]) {
        let n = g.h[k][p];
        if (n) h += (n > 1 ? n : "") + (k ? codes[p].toLowerCase() : codes[p]);
      }
    return [r.join("/"), g.s === 1 ? "b" : "w", h || "-", g.no].join(" ");
  }
  function key(g) {
    return String.fromCharCode(g.s, ...g.b, ...g.h[0], ...g.h[1]);
  }
  function attacked(g, i, s) {
    // Is side s threatened at i? Inspect reverse rays with s as the defending side.
    const b = g.b,
      r = rays[side(s)];
    for (const path of r[7][i]) {
      for (const j of path) {
        if (!b[j]) continue;
        const p = -b[j] * s;
        if (
          p === 7 ||
          p === 15 ||
          (p === 2 && (j - i) * s === -Math.abs(j - i) && file(j) === file(i))
        )
          return true;
        break;
      }
    }
    for (const path of r[6][i])
      for (const j of path) {
        if (!b[j]) continue;
        const p = -b[j] * s;
        if (p === 6 || p === 14) return true;
        break;
      }
    for (const [j] of r[3][i]) if (b[j] === -3 * s) return true;
    for (const [j] of r[8][i]) {
      const p = -b[j] * s;
      if (p <= 0) continue;
      const fwd = (j - i) * s < 0 && rank(j) !== rank(i),
        d = file(j) !== file(i) && rank(j) !== rank(i);
      if (
        p === 8 ||
        p >= 14 ||
        (p === 1 && j - i === -9 * s) ||
        (p === 4 && (d || fwd)) ||
        ((p === 5 || p >= 9) && (!d || fwd))
      )
        return true;
    }
    return false;
  }
  const check = (g, s = g.s) => attacked(g, g.b.indexOf(8 * s), s);
  const sq = (i) => String(9 - file(i)) + "abcdefghi"[rank(i)];
  const usi = (m) =>
    (m.from < 0 ? codes[m.p] + "*" : sq(m.from)) + sq(m.to) + (m.up ? "+" : "");
  function label(m, s) {
    return (
      (s === 1 ? "▲" : "△") +
      "９８７６５４３２１"[file(m.to)] +
      "一二三四五六七八九"[rank(m.to)] +
      names[m.p] +
      (m.from < 0 ? "打" : m.up ? "成" : "")
    );
  }
  function make(g, m) {
    const bag = g.h[side(g.s)];
    if (m.from < 0) bag[m.p]--;
    else g.b[m.from] = 0;
    if (m.take) bag[plain(m.take)]++;
    g.b[m.to] = (m.p + (m.up ? 8 : 0)) * g.s;
    g.s = -g.s;
    g.no++;
  }
  function unmake(g, m) {
    g.s = -g.s;
    g.no--;
    const bag = g.h[side(g.s)];
    if (m.from < 0) bag[m.p]++;
    else g.b[m.from] = m.p * g.s;
    if (m.take) bag[plain(m.take)]--;
    g.b[m.to] = -m.take * g.s;
  }
  const stuck = (p, y) =>
    (y === 0 && (p === 1 || p === 2)) || (y < 2 && p === 3);
  function legal(g, one = false) {
    const { s, b } = g,
      r = rays[side(s)],
      king = b.indexOf(8 * s),
      enemy = b.indexOf(-8 * s),
      out = [];
    function tryMove(from, to, p, take, up) {
      const m = { from, to, p, take, up };
      make(g, m);
      let ok = !attacked(g, p === 8 ? to : king, s);
      // A pawn giving immediate check cannot be interposed against.
      if (
        ok &&
        from < 0 &&
        p === 1 &&
        to - s * 9 === enemy &&
        !legal(g, true).length
      )
        ok = false;
      unmake(g, m);
      if (ok) out.push(m);
      return one && ok;
    }
    let pawnFiles = 0;
    for (let from = 0; from < 81; from++) {
      const p = s * b[from];
      if (p <= 0) continue;
      if (p === 1) pawnFiles |= 1 << file(from);
      for (const path of r[p][from])
        for (const to of path) {
          const take = -b[to] * s;
          if (take < 0 || take === 8) break;
          const y = home(s, to);
          if (
            p < 8 &&
            p !== 5 &&
            (home(s, from) < 3 || y < 3) &&
            tryMove(from, to, p, take, true)
          )
            return out;
          if (!stuck(p, y) && tryMove(from, to, p, take, false)) return out;
          if (take) break;
        }
    }
    const bag = g.h[side(s)];
    for (let p = 1; p < 8; p++)
      if (bag[p])
        for (let to = 0; to < 81; to++) {
          if (
            b[to] ||
            stuck(p, home(s, to)) ||
            (p === 1 && pawnFiles & (1 << file(to)))
          )
            continue;
          if (tryMove(-1, to, p, 0, false)) return out;
        }
    return out;
  }
  function play(g, code) {
    const m = legal(g).find((m) => usi(m) === code);
    if (!m) throw Error("合法手ではありません: " + code);
    make(g, m);
    return m;
  }
  function entry(g) {
    return { id: key(g), s: g.s, check: check(g) };
  }
  function repetition(hist) {
    const last = hist.at(-1);
    if (!last) return null;
    let count = 0;
    for (let i = hist.length - 1; i >= 0; i--)
      if (hist[i].id === last.id && ++count === 4) {
        for (const s of [last.s, -last.s]) {
          let all = true;
          for (let j = i + 1; j < hist.length; j++)
            if (hist[j].s === -s && !hist[j].check) {
              all = false;
              break;
            }
          if (all) return { winner: -s, reason: "連続王手の千日手" };
        }
        return { winner: 0, reason: "千日手" };
      }
    return null;
  }
  function result(g, hist) {
    if (!legal(g, true).length)
      return { winner: -g.s, reason: check(g) ? "詰み" : "合法手なし" };
    return repetition(hist);
  }
  // Evaluation in sente's perspective; one pawn = 100.
  function evaluate(g) {
    let v = 0;
    for (const s of [1, -1]) {
      const bag = g.h[side(s)],
        k = g.b.indexOf(8 * s);
      for (let p = 1; p < 8; p++) v += s * bag[p] * (worth[p] + 14);
      for (const [a] of rays[side(s)][8][k])
        if (s * g.b[a] > 0) v += s * ([4, 5].includes(s * g.b[a]) ? 23 : 6);
    }
    for (let i = 0; i < 81; i++)
      if (g.b[i]) {
        const s = Math.sign(g.b[i]),
          p = Math.abs(g.b[i]),
          y = home(s, i),
          x = Math.abs(file(i) - 4);
        let bonus = 0;
        if (p === 1) bonus = (6 - y) * (11 - x) + (y === 5 && x === 2 ? 24 : 0);
        else if (p === 8) bonus = 10 * x - 14 * (8 - y);
        else if (p === 4 || p === 5)
          bonus = (8 - y) * (p === 4 ? 6 : 2) - x * 3;
        else if (p === 3) bonus = y < 8 ? 11 : 0;
        if (slides[p])
          for (const path of rays[side(s)][p][i])
            for (const j of path) {
              if (g.b[j] * s > 0) break;
              bonus += p === 2 ? 1 : 4;
              if (g.b[j]) break;
            }
        v += s * (worth[p] + bonus);
      }
    return v;
  }
  // Iterative deepening with history-sensitive repetition. Cache ordering, never reuse
  // a score from a position that may have a different continuous-check history.
  function search(
    g,
    {
      ms = 900,
      maxDepth = 12,
      qDepth = 3,
      history = [entry(g)],
      ordering = true,
    } = {},
  ) {
    const start = performance.now(),
      deadline = start + ms,
      timeout = Symbol("timeout"),
      mate = 30000;
    const hist = history.slice(),
      pvMoves = new Map(),
      killer = [],
      counts = new Map();
    for (const e of hist) counts.set(e.id, (counts.get(e.id) || 0) + 1);
    let nodes = 0,
      cuts = 0,
      completed = 0;
    const fallback = legal(g)[0];
    if (!fallback || repetition(hist)) return null;
    let answer = { score: evaluate(g) * g.s, line: [fallback] };
    function visit(depth, alpha, beta, ply) {
      nodes++;
      if ((nodes & 63) === 0 && performance.now() >= deadline) throw timeout;
      const current = hist.at(-1);
      if (counts.get(current.id) >= 4) {
        const rep = repetition(hist);
        if (rep) return { score: rep.winner * g.s * (mate - ply), line: [] };
      }
      const quiet = depth <= 0 && !current.check;
      let best = { score: -Infinity, line: [] };
      if (quiet || depth <= -qDepth) {
        const stand = evaluate(g) * g.s;
        if (depth <= -qDepth || stand >= beta) {
          if (!legal(g, true).length) return { score: ply - mate, line: [] };
          return { score: stand, line: [] };
        }
        best.score = stand;
        alpha = Math.max(alpha, stand);
      }
      let moves = legal(g);
      if (!moves.length) return { score: ply - mate, line: [] };
      if (quiet) moves = moves.filter((m) => m.take || m.up);
      if (ordering && moves.length > 1) {
        const first = pvMoves.get(current.id);
        for (const m of moves) {
          const id = usi(m);
          m.priority =
            id === first
              ? 100000
              : (m.take ? worth[m.take] * 10 - worth[m.p] : 0) +
                (m.up ? 850 : 0) +
                (id === killer[ply] ? 620 : 0);
        }
        moves.sort((a, b) => b.priority - a.priority);
      }
      for (const m of moves) {
        make(g, m);
        const child = entry(g);
        hist.push(child);
        counts.set(child.id, (counts.get(child.id) || 0) + 1);
        let next;
        try {
          next = visit(depth - 1, -beta, -alpha, ply + 1);
        } finally {
          hist.pop();
          const k = counts.get(child.id) - 1;
          if (k) counts.set(child.id, k);
          else counts.delete(child.id);
          unmake(g, m);
        }
        const score = -next.score;
        if (score > best.score) best = { score, line: [m, ...next.line] };
        alpha = Math.max(alpha, score);
        if (alpha >= beta) {
          cuts++;
          if (!m.take) killer[ply] = usi(m);
          break;
        }
      }
      if (ordering && depth > 0 && best.line.length && pvMoves.size < 50000)
        pvMoves.set(current.id, usi(best.line[0]));
      return best;
    }
    for (let d = 1; d <= maxDepth; d++) {
      try {
        answer = visit(d, -Infinity, Infinity, 0);
        completed = d;
      } catch (e) {
        if (e !== timeout) throw e;
        break;
      }
      if (Math.abs(answer.score) > 29000 || performance.now() >= deadline)
        break;
    }
    return {
      move: usi(answer.line[0]),
      pv: answer.line.map(usi),
      line: answer.line.map((m, i) => label(m, i % 2 ? -g.s : g.s)),
      score: answer.score * g.s,
      depth: completed,
      nodes,
      cuts,
      ms: Math.round(performance.now() - start),
    };
  }
  return {
    initial,
    parse,
    sfen,
    key,
    legal,
    check,
    make,
    unmake,
    play,
    usi,
    label,
    names,
    evaluate,
    search,
    result,
    entry,
    repetition,
  };
}
if (typeof module !== "undefined") module.exports = createEngine();
