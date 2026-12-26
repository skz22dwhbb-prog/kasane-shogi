"use strict";
const $ = (id) => document.getElementById(id),
  e = createEngine();
const human = (s) => !mode || mode === s;
const player = (s) => (s === 1 ? "▲ 先手" : "△ 後手");
const el = (tag, cls = "", text = "") => {
  const n = document.createElement(tag);
  n.className = cls;
  n.textContent = text;
  return n;
};
let mode = 1,
  flip = false,
  frames = [],
  cursor = 0,
  g,
  selected = null,
  choices = [],
  legal = [],
  outcome = null,
  analysis = null,
  hint = null,
  busy = "",
  worker = null;
const live = () => cursor === frames.length - 1;
const done = () => live() && outcome;
const turn = () => live() && !outcome && human(g.s) && !busy;
function piece(p) {
  const id = Math.abs(p);
  return el(
    "span",
    "piece" +
      (p < 0 !== flip ? " rev" : "") +
      (id > 8 ? " prom" : "") +
      (id === 8 ? " big" : id === 1 ? " small" : ""),
    p === 8 ? "王" : e.names[id],
  );
}
function hand(id, s) {
  const bar = $(id),
    name = mode ? (human(s) ? "あなた" : "AI") : "";
  bar.replaceChildren(
    el(
      "span",
      "player" + (g.s === s && !done() ? " active" : ""),
      player(s) + "　" + name,
    ),
  );
  const bag = el("div", "bag");
  const h = g.h[s === 1 ? 0 : 1];
  for (let i = 7; i; i--)
    if (h[i]) {
      const btn = el("button", selected === -i ? "picked" : "");
      btn.setAttribute(
        "aria-label",
        "持ち駒 " + e.names[i] + " " + h[i] + "枚",
      );
      btn.append(piece(s * i));
      if (h[i] > 1) btn.append(el("small", "", h[i]));
      btn.disabled =
        !turn() || g.s !== s || !legal.some((m) => m.from < 0 && m.p === i);
      btn.onclick = () => select(-i);
      bag.append(btn);
    }
  if (!bag.children.length) bag.textContent = "持ち駒なし";
  bar.append(bag);
}
function select(i) {
  selected = selected === i ? null : i;
  hint = null;
  render();
}
function matching(m) {
  return (
    selected !== null &&
    (selected < 0 ? m.from === -1 && m.p === -selected : m.from === selected)
  );
}
function cell(i) {
  if (!turn()) return;
  if (g.b[i] * g.s > 0) return select(i);
  choices = legal.filter((m) => matching(m) && m.to === i);
  if (choices.length > 1) $("promote").showModal();
  else if (choices.length) commit(choices[0]);
  else select(null);
}
function render() {
  const rev = flip ? -1 : 1,
    f = frames[cursor],
    inCheck = f.check;
  hand("upper", -rev);
  hand("lower", rev);
  $("files").replaceChildren();
  $("ranks").replaceChildren();
  for (let n = 0; n < 9; n++) {
    const i = flip ? 8 - n : n;
    $("files").append(el("span", "", 9 - i));
    $("ranks").append(el("span", "", "一二三四五六七八九"[i]));
  }
  const board = $("board");
  board.replaceChildren();
  for (let j = 0; j < 81; j++) {
    const i = flip ? 80 - j : j,
      p = g.b[i],
      b = el("button", "cell");
    b.setAttribute(
      "aria-label",
      9 -
        (i % 9) +
        "一二三四五六七八九"[Math.floor(i / 9)] +
        (p ? player(Math.sign(p)) + e.names[Math.abs(p)] : ""),
    );
    if (p) b.append(piece(p));
    if ([20, 23, 47, 50].includes(j)) b.classList.add("star");
    if (f.move && (f.move.to === i || f.move.from === i))
      b.classList.add("last");
    if (selected === i) b.classList.add("picked");
    if (hint && (hint.to === i || hint.from === i)) b.classList.add("hinted");
    if (legal.some((m) => matching(m) && m.to === i)) b.classList.add("target");
    if (inCheck && p === g.s * 8) b.classList.add("alarm");
    b.onclick = () => cell(i);
    board.append(b);
  }
  $("count").textContent =
    cursor + " 手目" + (!live() ? " ／ " + (frames.length - 1) + " 手" : "");
  $("seat").textContent = mode ? "あなた " + player(mode) : "検討モード";
  $("status").textContent = done()
    ? outcome.winner
      ? player(outcome.winner) + "の勝ち"
      : "引き分け"
    : !live()
      ? "棋譜を検討中"
      : busy
        ? "AIが思考中…"
        : mode
          ? "あなたの番です"
          : player(g.s) + "の番です";
  $("guide").textContent = done()
    ? outcome.reason
    : !live()
      ? "棋譜を選ぶか、この局面から再開できます。"
      : busy
        ? "読み筋を探索しています。"
        : hint
          ? "候補　" + e.label(hint, g.s) + "　" + e.usi(hint)
          : selected !== null
            ? "緑の印のマスに指せます。"
            : inCheck
              ? "王手です。王手を解消してください。"
              : "動かす駒を選んでください。";
  const v = e.evaluate(g);
  $("score").textContent =
    (Math.abs(v) < 80 ? "互角" : v > 0 ? "先手寄り" : "後手寄り") +
    "  " +
    (v > 0 ? "+" : "") +
    v;
  $("meter").style.width = 50 + 47 * Math.tanh(v / 1300) + "%";
  const a = analysis || f.analysis;
  $("analysis").textContent = analysis ? "候補の読み筋" : "AIの読み筋";
  $("line").textContent = a
    ? a.line.slice(0, 6).join("　")
    : "AIが読んだ手順をここに表示します。";
  $("stats").textContent = a
    ? "深さ " +
      a.depth +
      "　" +
      a.nodes.toLocaleString() +
      " 局面　" +
      (a.ms / 1000).toFixed(2) +
      "秒"
    : "「次の一手」で候補を確認できます。";
  $("hint").disabled = !turn();
  $("undo").disabled =
    cursor === 0 || !live() || (mode === -1 && cursor === 1) || !!outcome;
  $("prev").disabled = !cursor;
  $("next").disabled = live();
  $("save").disabled = frames.length === 1;
  $("resume").hidden = live();
  $("resign").disabled = !turn() || mode === 0;
  const hist = $("moves");
  hist.replaceChildren();
  frames.slice(1).forEach((f, i) => {
    const b = el("button", cursor === i + 1 ? "active" : "");
    b.append(el("small", "", i + 1), f.label);
    b.title = f.code;
    b.onclick = () => review(i + 1);
    hist.append(b);
  });
  if (!hist.children.length) hist.append(el("p", "", "まだ指し手はありません"));
  const active = hist.querySelector(".active");
  if (active) hist.scrollTop = active.offsetTop - hist.offsetTop - 40;
}
function frame(g, m = null, a = null) {
  return {
    ...e.entry(g),
    board: e.sfen(g),
    move: m,
    code: m ? e.usi(m) : "",
    label: m ? e.label(m, -g.s) : "",
    analysis: a,
  };
}
function stop() {
  if (worker) worker.terminate();
  worker = null;
  busy = "";
  analysis = null;
  selected = null;
  hint = null;
}
function review(n, proceed = false) {
  stop();
  cursor = n;
  g = e.parse(frames[n].board);
  legal = e.legal(g);
  if (proceed) {
    frames.length = n + 1;
    outcome = e.result(g, frames);
  }
  if (live() && !outcome && !human(g.s)) think("play");
  else render();
}
function commit(m, a = null) {
  e.make(g, m);
  frames.push(frame(g, m, a));
  review(frames.length - 1, true);
}
function think(task) {
  busy = task;
  render();
  const src =
    createEngine.toString() +
    ";onmessage=({data:d})=>{const e=createEngine();postMessage(e.search(e.parse(d.sfen),d))}";
  const url = URL.createObjectURL(new Blob([src], { type: "text/javascript" }));
  const w = new Worker(url);
  worker = w;
  URL.revokeObjectURL(url);
  w.onmessage = ({ data: a }) => {
    if (w !== worker) return;
    stop();
    const m = legal.find((m) => e.usi(m) === a?.move);
    if (!m) {
      render();
      return;
    }
    if (task === "play") commit(m, a);
    else {
      analysis = a;
      hint = m;
      selected = m.from < 0 ? -m.p : m.from;
      render();
    }
  };
  w.onerror = () => {
    if (worker === w) {
      stop();
      render();
      $("status").textContent = "探索を開始できません";
      $("guide").textContent =
        "別のブラウザで開くか、検討モードをお試しください。";
    }
  };
  w.postMessage({
    sfen: e.sfen(g),
    ms: Number($("speed").value),
    history: frames.map(({ id, s, check }) => ({ id, s, check })),
  });
}
function start(text, seat) {
  const [base, moves = ""] = text
    .trim()
    .replace(/^position\s+/, "")
    .split(/\s+moves\s+/);
  const pos = e.parse(
    base === "startpos" ? e.initial : base.replace(/^sfen\s+/, ""),
  );
  if (e.check(pos, -pos.s)) throw Error("手番でない側の玉が王手です。");
  const list = [frame(pos)];
  if (moves)
    for (const code of moves.trim().split(/\s+/)) {
      if (e.result(pos, list)) throw Error("終局後の手があります。");
      const m = e.play(pos, code);
      list.push(frame(pos, m));
    }
  mode = seat;
  flip = mode === -1;
  frames = list;
  review(list.length - 1, true);
}
$("yes").onclick = () => {
  $("promote").close();
  commit(choices.find((m) => m.up));
};
$("no").onclick = () => {
  $("promote").close();
  commit(choices.find((m) => !m.up));
};
$("flip").onclick = () => {
  flip = !flip;
  render();
};
$("prev").onclick = () => review(cursor - 1);
$("next").onclick = () => review(cursor + 1);
$("resume").onclick = () => review(cursor, true);
$("hint").onclick = () => think("hint");
$("undo").onclick = () => {
  let n = cursor - 1;
  while (n > 0 && !human(frames[n].s)) n--;
  review(n, true);
};
$("resign").onclick = () => $("giveup").showModal();
$("keep").onclick = () => $("giveup").close();
$("end").onclick = () => {
  $("giveup").close();
  stop();
  outcome = { winner: -g.s, reason: "投了" };
  render();
};
$("new").onclick = () => {
  $("err").textContent = "";
  $("setup").showModal();
};
$("cancel").onclick = () => $("setup").close();
$("preset").onchange = () => {
  $("input").hidden = $("preset").value !== "custom";
};
$("start").onsubmit = (ev) => {
  ev.preventDefault();
  try {
    const preset = $("preset").value;
    start(
      preset === "start"
        ? "startpos"
        : preset === "mate"
          ? "3lkl3/9/4G4/9/9/9/9/9/4K4 b G 1"
          : $("input").value,
      Number($("mode").value),
    );
    $("setup").close();
  } catch (error) {
    $("err").textContent = error.message;
  }
};
$("save").onclick = () => {
  const first = frames[0].board;
  const cmd =
    "position " +
    (first === e.initial ? "startpos" : "sfen " + first) +
    " moves " +
    frames
      .slice(1)
      .map((f) => f.code)
      .join(" ");
  const a = el("a");
  a.href = URL.createObjectURL(new Blob([cmd + "\n"], { type: "text/plain" }));
  a.download = "kasane-" + (frames.length - 1) + ".txt";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
$("help").onclick = () => $("manual").showModal();
$("close").onclick = () => $("manual").close();
start("startpos", 1);
