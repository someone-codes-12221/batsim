import {random,clamp} from "./fighters.js";
export class Effects{
 constructor(){this.particles=[];this.rings=[];this.labels=[]}
 burst(x,y,color,count=12,power=150,size=3){for(let i=0;i<count;i++){const a=random(0,Math.PI*2),s=random(power*.25,power);this.particles.push({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,life:random(.25,.65),max:.65,color,size:random(size*.5,size*1.5),drag:random(.91,.98)})}}
 ring(x,y,color,max=100,width=5){this.rings.push({x,y,color,r:8,max,w:width,life:.42,maxLife:.42})}
 label(x,y,text,color){this.labels.push({x,y,text,color,life:.9,max:.9})}
 clear(){this.particles=[];this.rings=[];this.labels=[]}
 update(dt){for(const p of this.particles){p.x+=p.vx*dt;p.y+=p.vy*dt;p.vx*=Math.pow(p.drag,dt*60);p.vy*=Math.pow(p.drag,dt*60);p.life-=dt}this.particles=this.particles.filter(p=>p.life>0);for(const r of this.rings){r.r+=(r.max/r.maxLife)*dt;r.life-=dt}this.rings=this.rings.filter(r=>r.life>0);for(const t of this.labels){t.y-=24*dt;t.life-=dt}this.labels=this.labels.filter(t=>t.life>0)}
 draw(ctx){for(const p of this.particles){ctx.globalAlpha=clamp(p.life/p.max,0,1);ctx.fillStyle=p.color;ctx.shadowColor=p.color;ctx.shadowBlur=8;ctx.beginPath();ctx.arc(p.x,p.y,p.size,0,Math.PI*2);ctx.fill()}ctx.globalAlpha=1;ctx.shadowBlur=0;for(const r of this.rings){ctx.globalAlpha=clamp(r.life/r.maxLife,0,1);ctx.strokeStyle=r.color;ctx.lineWidth=r.w*(r.life/r.maxLife);ctx.beginPath();ctx.arc(r.x,r.y,r.r,0,Math.PI*2);ctx.stroke()}ctx.globalAlpha=1;for(const t of this.labels){ctx.globalAlpha=clamp(t.life/t.max,0,1);ctx.fillStyle=t.color;ctx.font="900 13px system-ui";ctx.textAlign="center";ctx.shadowColor="#000";ctx.shadowBlur=7;ctx.fillText(t.text,t.x,t.y)}ctx.globalAlpha=1;ctx.shadowBlur=0}
}