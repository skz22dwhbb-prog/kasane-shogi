const test = require("node:test"),
  assert = require("node:assert/strict");
const e = require("../engine.js");
const options = (s) => e.legal(e.parse(s)).map(e.usi);
function perft(g, d) {
  if (!d) return 1;
  let n = 0;
  for (const m of e.legal(g)) {
    e.make(g, m);
    n += perft(g, d - 1);
    e.unmake(g, m);
  }
  return n;
}
test("initial position and perft to depth 3", () => {
  const g = e.parse();
  assert.deepEqual(
    [1, 2, 3].map((d) => perft(g, d)),
    [30, 900, 25470],
  );
  assert.equal(e.sfen(g), e.initial);
});
test("pins constrain movement", () => {
  const m = options("k3r4/9/9/9/9/9/9/4G4/4K4 b - 1");
  assert(!m.includes("5h4h"));
  assert(m.includes("5h5g"));
});
test("promotion on entry and on exit, mandatory for dead ranks", () => {
  const m = options("4k4/P8/2S6/9/9/9/9/9/4K4 b - 1");
  for (const s of ["9b9a+", "7c6d", "7c6d+"]) assert(m.includes(s));
  assert(!m.includes("9b9a"));
  const n = options("4k4/9/9/9/9/9/9/9/4K4 b NL 1");
  assert(!n.includes("N*2b"));
  assert(n.includes("N*2c"));
  assert(!n.includes("L*2a"));
});
test("nifu and tokin", () => {
  const m = options("4k4/9/9/4P+P3/9/9/9/9/4K4 b P 1");
  assert(!m.includes("P*5f"));
  assert(m.includes("P*4f"));
});
test("uchi-fuzume is forbidden, checking pawn with escape is legal", () => {
  const s = "3lkl3/9/4G4/9/9/9/9/9/4K4 b P 1";
  assert(!options(s).includes("P*5b"));
  assert(options(s.replace("3lkl3", "3lk4")).includes("P*5b"));
});
test("capture demotes and undo restores exactly", () => {
  const g = e.parse("4k4/9/9/4+p4/4R4/9/9/9/4K4 b - 32"),
    s = e.sfen(g);
  const m = e.play(g, "5e5d");
  assert.equal(g.h[0][1], 1);
  e.unmake(g, m);
  assert.equal(e.sfen(g), s);
});
test("fourfold repetition and continuous check", () => {
  function repeat(s, moves) {
    const g = e.parse(s),
      h = [e.entry(g)];
    for (let i = 0; i < 3; i++)
      for (const m of moves) {
        e.play(g, m);
        h.push(e.entry(g));
      }
    assert.equal(e.repetition(h.slice(0, -1)), null);
    return e.result(g, h).winner;
  }
  assert.equal(
    repeat("4k4/9/9/9/9/9/9/9/4K4 b - 1", ["5i6i", "5a6a", "6i5i", "6a5a"]),
    0,
  );
  assert.equal(
    repeat("4k4/5R3/9/9/9/9/9/9/4K4 b - 1", ["4b5b", "5a4a", "5b4b", "4a5a"]),
    -1,
  );
});
test("mate in one by gold drop", () => {
  const g = e.parse("3lkl3/9/4G4/9/9/9/9/9/4K4 b G 1");
  const r = e.search(g, { ms: 1500, maxDepth: 2 });
  e.play(g, r.move);
  assert.equal(e.result(g, [e.entry(g)]).winner, 1);
});
test("timeout leaves the original board intact, PV replays", () => {
  const g = e.parse();
  const r = e.search(g, { ms: 55 });
  assert.equal(e.sfen(g), e.initial);
  assert(r.pv.length > 0);
  for (const s of r.pv) e.play(g, s);
});
test("invalid SFEN and illegal moves fail", () => {
  assert.throws(() => e.parse("9/9/9/9/9/9/9/9/9 b - 1"));
  assert.throws(() => e.play(e.parse(), "5g5a"));
});
test("ordering preserves minimax value in the opening", () => {
  const g = e.parse(),
    opts = { ms: 5000, maxDepth: 3, qDepth: 2 };
  const a = e.search(g, { ...opts, ordering: false }),
    b = e.search(g, opts);
  assert.equal(a.depth, b.depth);
  assert.equal(a.score, b.score);
  assert(b.nodes < a.nodes);
});
test("minimal USI exchange plays a legal response", () => {
  const { execFileSync } = require("node:child_process");
  const output = execFileSync(
    process.execPath,
    [require.resolve("../usi.js")],
    {
      input: "usi\nisready\nposition startpos moves 7g7f\ngo byoyomi 250\n",
      encoding: "utf8",
      timeout: 5000,
    },
  );
  assert.match(output, /usiok\nreadyok/);
  const g = e.parse();
  e.play(g, "7g7f");
  e.play(g, output.match(/bestmove (\S+)/)[1]);
});
