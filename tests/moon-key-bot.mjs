// 実際のゲーム処理を Node.js 上で動かすボット。位置を見て操作し、入力をフレーム単位で記録する。
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../moon-key',import.meta.url));
const {createGame}=await import(root+'/game.js');
const noop=()=>{},g=()=>({addColorStop:noop});
const ctx=new Proxy({},{get:(t,k)=>k in t?t[k]:(String(k).startsWith('create')?g:noop),set:(t,k,v)=>(t[k]=v,true)});
const canvas=()=>Object.assign(new EventTarget(),{getContext:()=>ctx});
globalThis.document={createElement:canvas};globalThis.matchMedia=()=>({matches:false});
globalThis.fetch=async()=>({ok:true,json:async()=>[]});
globalThis.window=new EventTarget();globalThis.requestAnimationFrame=()=>1;globalThis.cancelAnimationFrame=noop;
export const scene=JSON.parse(readFileSync(root+'/scene.json','utf8'));
export async function session(){
  const game=createGame(canvas(),scene,{manual:true});await game.ready;game.play();
  const log=[];const held={};let frames=0;
  const ev=(code,down)=>{if(!!held[code]===down)return;held[code]=down;
    window.dispatchEvent(Object.assign(new Event(down?'keydown':'keyup'),{code}));log.push({type:'key',code,down})};
  const step=n=>{game.step(n);frames+=n;const l=log.at(-1);if(l?.type==='step')l.frames+=n;else log.push({type:'step',frames:n})};
  const st=()=>game.getState();
  const dir=d=>{ev('ArrowRight',d>0);ev('ArrowLeft',d<0)};
  // go(x): walk/steer so that player.x reaches x
  const go=(x,limit=600)=>{const s=Math.sign(x-st().player.x),d0=st().deaths;dir(s);
    while((x-st().player.x)*s>0&&limit-->0&&st().status==='playing'&&st().deaths===d0)step(1);return st()};
  const jump=()=>{ev('Space',true);step(1);ev('Space',false)};
  const land=(limit=200)=>{while(!st().player.grounded&&limit-->0)step(1)};
  const halt=()=>{dir(0);let n=60;while(Math.abs(st().player.vx)>0&&n-->0)step(1)};
  return {game,st,go,jump,land,halt,step,dir,ev,log,frames:()=>frames};
}
