import {FIGHTERS,FIXED_STEP,random} from "./fighters.js";
import {Effects} from "./effects.js";
import {PhysicsEngine} from "./physics.js";
import {AbilitySystem} from "./abilities.js";
import {ArenaRenderer} from "./renderer.js";
import {ArenaUI} from "./ui.js";
const canvas=document.getElementById("arena"),effects=new Effects();
let running=false,over=false,raf=0,last=0,accumulator=0;
const engine=new PhysicsEngine(effects,msg=>ui.feed(msg),winner=>finish(winner));
const abilities=new AbilitySystem(effects,msg=>ui.feed(msg));engine.setAbilitySystem(abilities);
const renderer=new ArenaRenderer(canvas,effects,engine);
const ui=new ArenaUI(engine,renderer,start,pause,reset,randomDuel);
function selectedFighters(){return ui.selected.map(id=>FIGHTERS.find(f=>f.id===id))}
function updateClock(){const t=engine.elapsed;document.getElementById("timer").textContent=String(Math.floor(t/60)).padStart(2,"0")+":"+String(Math.floor(t%60)).padStart(2,"0")}
function reset(){running=false;effects.clear();over=false;cancelAnimationFrame(raf);accumulator=0;engine.reset(selectedFighters());ui.setStatus("Waiting for fighters","READY FOR DUEL");document.getElementById("startBtn").disabled=false;document.getElementById("pauseBtn").disabled=true;document.getElementById("pauseBtn").textContent="Ⅱ PAUSE";document.getElementById("timer").textContent="00:00";ui.updateHud();renderer.draw();ui.feedItems=[];ui.feed(engine.balls[0].fighter.name+" and "+engine.balls[1].fighter.name+" enter the arena.")}
function finish(winner){if(over)return;over=true;running=false;cancelAnimationFrame(raf);document.getElementById("startBtn").disabled=false;document.getElementById("pauseBtn").disabled=true;ui.setStatus(winner?winner.fighter.name+" wins!":"Draw!","DUEL COMPLETE");ui.feed(winner?"🏆 "+winner.fighter.name+" wins the duel.":"Both fighters are knocked out — draw!");renderer.draw()}
function frame(now){if(!running)return;const dt=Math.min(.05,(now-last)/1000);last=now;accumulator+=dt;let steps=0;while(accumulator>=FIXED_STEP&&steps<12){engine.step(FIXED_STEP);accumulator-=FIXED_STEP;steps++}if(steps===12)accumulator=0;renderer.draw();updateClock();if(Math.floor(engine.elapsed*4)!==Math.floor((engine.elapsed-dt)*4))ui.updateHud();if(running)raf=requestAnimationFrame(frame)}
function start(){if(over||running)return;running=true;last=performance.now();accumulator=0;ui.setStatus("Battle in progress","FIGHT IN PROGRESS");document.getElementById("startBtn").disabled=true;document.getElementById("pauseBtn").disabled=false;document.getElementById("pauseBtn").textContent="Ⅱ PAUSE";ui.feed("FIGHT! "+engine.balls[0].fighter.name+" vs "+engine.balls[1].fighter.name+".");raf=requestAnimationFrame(frame)}
function pause(){if(running){running=false;cancelAnimationFrame(raf);document.getElementById("pauseBtn").textContent="▶ RESUME";ui.setStatus("Paused")}else if(!over){document.getElementById("pauseBtn").textContent="Ⅱ PAUSE";start()}}
function randomDuel(){const a=Math.floor(Math.random()*FIGHTERS.length);let b;do{b=Math.floor(Math.random()*FIGHTERS.length)}while(a===b);ui.selected=[FIGHTERS[a].id,FIGHTERS[b].id];ui.activeSlot=0;ui.refreshPicks();reset()}
ui.init();reset();document.addEventListener("visibilitychange",()=>{if(document.hidden&&running)pause()});window.addEventListener("resize",()=>renderer.draw());
