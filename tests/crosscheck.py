"""Optional reference check: python -m pip install python-shogi==1.2.2"""
import json,random,subprocess,shogi
from pathlib import Path
randomizer=random.Random(537)
samples=[]
for _ in range(12):
    board=shogi.Board()
    for ply in range(115):
        legal=list(board.legal_moves)
        samples.append([board.sfen(),sorted(m.usi() for m in legal)])
        if not legal:break
        board.push(randomizer.choice(legal))
program="""const e=require('./engine.js');
for(const [sfen,expected] of JSON.parse(require('fs').readFileSync(0,'utf8'))){
const g=e.parse(sfen),got=e.legal(g).map(e.usi).sort()
if(JSON.stringify(got)!==JSON.stringify(expected)||e.sfen(g)!==sfen){
console.error(sfen,'extra',got.filter(x=>!expected.includes(x)),'missing',expected.filter(x=>!got.includes(x)));process.exit(1)
}}"""
subprocess.run(['node','-e',program],cwd=Path(__file__).resolve().parent.parent,input=json.dumps(samples),text=True,check=True)
print(len(samples),'positions,',sum(len(m) for _,m in samples),'legal moves agree')
