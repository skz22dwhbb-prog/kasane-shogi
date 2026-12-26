// Minimal USI adapter for local analysis. The Web UI uses the same search function.
const {
  Worker,
  isMainThread,
  parentPort,
  workerData,
} = require("node:worker_threads");
const e = require("./engine.js");
if (!isMainThread) {
  const { sfen, ms, history, maxDepth } = workerData;
  parentPort.postMessage(e.search(e.parse(sfen), { ms, history, maxDepth }));
} else {
  let pos = e.parse(),
    history = [e.entry(pos)],
    running = null,
    defaultTime = 1000;
  function stop(output = false) {
    if (!running) return;
    const job = running;
    running = null;
    job.worker.terminate();
    if (output) console.log("bestmove " + job.fallback);
  }
  function setPosition(str) {
    stop();
    const [p, moves = ""] = str.trim().split(/\s+moves\s+/);
    const g = e.parse(p === "startpos" ? e.initial : p.replace(/^sfen\s+/, ""));
    const h = [e.entry(g)];
    if (moves)
      for (const c of moves.trim().split(/\s+/)) {
        e.play(g, c);
        h.push(e.entry(g));
      }
    pos = g;
    history = h;
  }
  function go(line) {
    stop();
    const read = (n) =>
      Number(line.match(new RegExp("(?:^| )" + n + " ([0-9]+)"))?.[1] || 0);
    const remain = read(pos.s === 1 ? "btime" : "wtime");
    const ms = Math.max(
      10,
      Math.min(
        30000,
        (read("movetime") ||
          read("byoyomi") ||
          Math.floor(remain / 40) ||
          defaultTime) - 40,
      ),
    );
    const first = e.legal(pos)[0];
    if (!first || e.repetition(history)) {
      console.log("bestmove resign");
      return;
    }
    const worker = new Worker(__filename, {
      workerData: {
        sfen: e.sfen(pos),
        history,
        ms,
        maxDepth: read("depth") || 12,
      },
    });
    running = { worker, fallback: e.usi(first) };
    worker.on("message", (r) => {
      if (running?.worker !== worker) return;
      running = null;
      const score = pos.s * r.score;
      const display =
        Math.abs(score) > 29000
          ? "mate " + Math.sign(score) * (30000 - Math.abs(score))
          : "cp " + score;
      console.log(
        "info depth " +
          r.depth +
          " time " +
          r.ms +
          " nodes " +
          r.nodes +
          " score " +
          display +
          " pv " +
          r.pv.join(" "),
      );
      console.log("bestmove " + r.move);
    });
    worker.on("error", () => {
      if (running?.worker === worker) stop(true);
    });
  }
  require("node:readline")
    .createInterface({ input: process.stdin })
    .on("line", (line) => {
      const cmd = line.trim().split(/\s+/)[0];
      try {
        if (cmd === "usi")
          console.log(
            "id name Kasane 1.0\nid author skz22dwhbb-prog\noption name ThinkTime type spin default 1000 min 50 max 30000\nusiok",
          );
        if (cmd === "isready") console.log("readyok");
        if (
          cmd === "setoption" &&
          /^setoption name ThinkTime value \d+$/.test(line)
        )
          defaultTime = Math.min(
            30000,
            Math.max(50, Number(line.split(" ").at(-1))),
          );
        if (cmd === "usinewgame") setPosition("startpos");
        if (cmd === "position") setPosition(line.slice(9));
        if (cmd === "go") go(line);
        if (cmd === "stop") stop(true);
        if (cmd === "gameover") stop();
        if (cmd === "quit") {
          stop();
          process.exit();
        }
      } catch (error) {
        console.log("info string " + error.message);
      }
    });
}
