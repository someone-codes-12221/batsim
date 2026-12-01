import {clamp,random,ARENA} from "./fighters.js";
export class AbilitySystem{
 constructor(effects,notify){this.fx=effects;this.notify=notify}
 activate(ball,index,engine){if(ball.dead||ball.cooldowns[index]>0)return;const rival=engine.opponent(ball),id=ball.id,name=ball.fighter.abilities[index][0];ball.cooldowns[index]=index===0?random(5.5,8):random(8,11);ball.abilityPulse=.5;this.fx.label(ball.x,ball.y-43,name.toUpperCase(),ball.fighter.accent);this.fx.ring(ball.x,ball.y,ball.fighter.accent,75,4);this.fx.burst(ball.x,ball.y,ball.fighter.accent,18,160,3);this.notify(ball.fighter.name+" activates "+name+".");
 const dash=(amount,duration,color)=>{const mag=Math.hypot(ball.vx,ball.vy)||1;ball.vx=ball.vx/mag*(mag+amount);ball.vy=ball.vy/mag*(mag+amount);ball.boost=Math.max(ball.boost,duration);ball.trailColor=color};
 const pulse=(target,damage,color,knock=0)=>{if(!target)return;engine.damage(target,damage,color);if(knock){const a=Math.atan2(target.y-ball.y,target.x-ball.x);target.vx+=Math.cos(a)*knock;target.vy+=Math.sin(a)*knock}this.fx.ring(target.x,target.y,color,120,7)};
 if(id==="ember"){if(index===0){dash(180,1.25,"#ff6b32")}else if(rival&&Math.hypot(rival.x-ball.x,rival.y-ball.y)<190)pulse(rival,10,"#ff9b4c")}
 else if(id==="frost"){if(index===0)ball.shield=Math.min(34,ball.shield+34);else if(rival){rival.slow=2.1;this.fx.ring(rival.x,rival.y,"#a9eeff",100,6);this.fx.burst(rival.x,rival.y,"#b5f2ff",22,120,3)}}
 else if(id==="volt"){if(index===0)dash(220,.95,"#fff06a");else{ball.power=1;this.fx.burst(ball.x,ball.y,"#fff06a",22,180,3)}}
 else if(id==="moss"){if(index===0){const heal=Math.min(19,100-ball.hp);ball.hp+=heal;this.fx.label(ball.x,ball.y-30,"+"+Math.ceil(heal),"#a8ff86");this.fx.burst(ball.x,ball.y,"#9df28a",18,100,3)}else ball.shield=Math.min(27,ball.shield+27)}
 else if(id==="phantom"){if(index===0){ball.phase=.75;ball.trailColor="#c4a5ff"}else if(rival){const a=Math.atan2(ball.y-rival.y,ball.x-rival.x);ball.x=clamp(ball.x+Math.cos(a)*85,ARENA.x+ball.r,ARENA.x+ARENA.w-ball.r);ball.y=clamp(ball.y+Math.sin(a)*85,ARENA.y+ball.r,ARENA.y+ARENA.h-ball.r);dash(85,.45,"#c4a5ff");this.fx.burst(ball.x,ball.y,"#c4a5ff",25,150,3)}}
 else if(id==="comet"){if(index===0)dash(250,1.3,"#ff9bd4");else pulse(rival,7,"#ffb4e5",150)}
 else if(id==="titan"){if(index===0&&rival){rival.slow=1.2;const a=Math.atan2(rival.y-ball.y,rival.x-ball.x);rival.vx+=Math.cos(a)*150;rival.vy+=Math.sin(a)*150;this.fx.ring(ball.x,ball.y,"#d9b58c",130,8)}else ball.power=1}
 else if(id==="venom"){if(index===0){ball.poison=4;this.fx.label(ball.x,ball.y-30,"TOXIC TRAIL","#caff68")}else if(rival){rival.poison=Math.max(rival.poison,3.5);engine.damage(rival,5,"#caff68")}}
 else if(id==="abyss"){if(index===0&&rival){const a=Math.atan2(ball.y-rival.y,ball.x-rival.x);rival.vx+=Math.cos(a)*175;rival.vy+=Math.sin(a)*175;this.fx.ring(rival.x,rival.y,"#9697ff",105,7)}else ball.shield=Math.min(28,ball.shield+28)}
 else if(id==="prism"){if(index===0)dash(160,.8,"#75f0dc");else pulse(rival,9,"#9ffff0")}
 else if(id==="solar"){if(index===0){dash(120,1.5,"#ffc14f");ball.glow=.5}else if(rival&&Math.hypot(rival.x-ball.x,rival.y-ball.y)<210)pulse(rival,12,"#ffd06d")}
 else if(id==="gear"){if(index===0)dash(190,.8,"#c6d0df");else ball.power=1}
 }
 update(ball,dt,engine){for(let i=0;i<2;i++){ball.cooldowns[i]=Math.max(0,ball.cooldowns[i]-dt);if(ball.cooldowns[i]===0)this.activate(ball,i,engine)}if(ball.poison>0){ball.poison=Math.max(0,ball.poison-dt);ball.poisonTick=(ball.poisonTick||0)+dt;if(ball.poisonTick>=.4){ball.poisonTick=0;engine.damage(ball,.65,"#b9f04b")}}ball.shield=Math.max(0,ball.shield-dt*.35);ball.phase=Math.max(0,ball.phase-dt);ball.slow=Math.max(0,ball.slow-dt);ball.boost=Math.max(0,ball.boost-dt);ball.glow=Math.max(0,ball.glow-dt);ball.abilityPulse=Math.max(0,ball.abilityPulse-dt)}
}