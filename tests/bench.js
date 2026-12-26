const e = require("../engine.js");
for (const [label, moves] of [
  ["平手", []],
  ["角道を開けた局面", ["7g7f", "3c3d"]],
  [
    "飛車先の歩を交換",
    ["2g2f", "8c8d", "2f2e", "8d8e", "2e2d", "2c2d", "2h2d", "4a3b"],
  ],
]) {
  const g = e.parse();
  for (const move of moves) e.play(g, move);
  for (const ordering of [false, true]) {
    const { score, move, nodes, cuts, ms, depth } = e.search(g, {
      ms: 30000,
      maxDepth: 3,
      qDepth: 2,
      ordering,
    });
    console.log({ label, ordering, score, move, nodes, cuts, ms, depth });
  }
}
