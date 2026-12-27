// 月夜の鍵を最後まで解く。 node tests/moon-key-solve.mjs good|wrong [入力の保存先.json]
// good は正しい順番、wrong は高い鍵を先に取って一度落ちる順番。
import {session} from './moon-key-bot.mjs';
import {writeFileSync} from 'node:fs';
const mode=process.argv[2]??'good';
const s=await session();
let bad=0;
const say=(m,want={})=>{const t=s.st(),v={y:Math.round(t.player.y),x:Math.round(t.player.x),score:t.score,deaths:t.deaths,cp:t.checkpoint,status:t.status};
  const ok=Object.entries(want).every(([k,w])=>v[k]===w);if(!ok)bad++;console.log(ok?'ok ':'NG ',m.padEnd(16),JSON.stringify(v))};
// from まで歩いて踏み切り、x の上で止まる。
const hop=(x,from)=>{if(from!==undefined&&(from-s.st().player.x)*(x-s.st().player.x)>0)s.go(from);s.dir(Math.sign(x-s.st().player.x));s.jump();s.go(x-Math.sign(x-s.st().player.x)*8);s.halt();s.land()};
const up=()=>{s.jump();s.step(3);s.land()};
const toPath1=()=>{hop(730,665);hop(868,740)};
const lowRoute=()=>{s.go(900);s.go(1025);s.halt();s.land();say('low',{y:260});up();say('key4',{y:260});
  hop(948,1010);say('step',{y:222});hop(868,942);say('path1 again',{y:184})};
hop(300,165);say('bridge1',{y:232,score:1});
s.go(560);s.halt();hop(640,575);say('key2',{score:2,cp:'camp1'});
toPath1();say('path1',{y:184});
const wrong=mode==='wrong';
if(!wrong)lowRoute();
hop(1030,888);say('path2',{y:148});
up();say('key3',{y:148,score:wrong?3:4});
if(wrong){s.go(960);s.dir(1);s.step(20);s.dir(0);s.step(120);say('low is gone',{deaths:1,cp:'camp1'});
  toPath1();lowRoute();hop(1030,888);say('path2 again',{y:148,score:4});}
s.go(1400);s.halt();say('camp2',{cp:'camp2',y:203});
hop(1500,1440);say('stoneB',{y:175});
hop(1650,1520);say('swap1',{y:168});
up();say('key5',{score:5});
hop(1810,1680);say('swap2',{y:133});
up();say('key6',{score:6});
if(wrong){ // 最後の丘から一度落ちても、camp2 から再開してクリアできること
  hop(1965,1840);s.go(1880);s.dir(0);s.step(150);say('left the hill',{deaths:2,cp:'camp2'});
  s.go(1400);s.halt();hop(1500,1440);hop(1650,1520);hop(1810,1680);say('swap2 again',{y:133});}
hop(1965,1840);say('moon',{y:213});
hop(2140,2016);say('key7',{score:7,y:213});
hop(2215,2160);up();say('key8',{score:8});
s.go(2340);say('gate',{status:'won'});
console.log(bad?'FAILED '+bad:'PASS',{actions:s.log.length,frames:s.frames()});
if(process.argv[3])writeFileSync(process.argv[3],JSON.stringify(s.log));
process.exitCode=bad?1:0;
