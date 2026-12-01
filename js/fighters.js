export const FIGHTERS=[
{id:"ember",name:"Ember",tag:"Molten core · aggressive",color:"#ff713d",dark:"#a92722",accent:"#ffd16a",abilities:[["Flame Rush","Burst forward with a blazing speed trail."],["Solar Flare","A close-range ring of fire deals bonus damage."]],glyph:"✦"},
{id:"frost",name:"Frost",tag:"Glacial shell · defensive",color:"#75d9ff",dark:"#2678b9",accent:"#e0fbff",abilities:[["Ice Armour","A faceted ice shield absorbs incoming damage."],["Frost Pulse","A freezing wave briefly slows the rival."]],glyph:"❄"},
{id:"volt",name:"Volt",tag:"Live wire · high velocity",color:"#ffe04f",dark:"#c18a16",accent:"#fff6a6",abilities:[["Overcharge","Electric energy launches a sudden dash."],["Arc Strike","The next collision carries an electric shock."]],glyph:"ϟ"},
{id:"moss",name:"Moss",tag:"Ancient growth · resilient",color:"#80d66b",dark:"#347b43",accent:"#d7ff9c",abilities:[["Regrowth","Restores a portion of lost health."],["Thorn Guard","A living barrier reduces the next hit."]],glyph:"✿"},
{id:"phantom",name:"Phantom",tag:"Spectral drift · elusive",color:"#c1a2ff",dark:"#6846a9",accent:"#f0dcff",abilities:[["Phase Shift","Briefly phases through a dangerous moment."],["Blink","A short spectral reposition with a burst."]],glyph:"◈"},
{id:"comet",name:"Comet",tag:"Cosmic speed · impact",color:"#ff9bd4",dark:"#a13e91",accent:"#fff0fc",abilities:[["Meteor Drive","Accelerates into a comet-like charge."],["Starburst","A radiant impact wave knocks the rival back."]],glyph:"☄"},
{id:"titan",name:"Titan",tag:"Heavy shell · powerhouse",color:"#c2a17b",dark:"#70523d",accent:"#ffe1ad",abilities:[["Quake","A ground pulse disrupts the opponent."],["Heavy Impact","Powers up the next collision."]],glyph:"⬟"},
{id:"venom",name:"Venom",tag:"Toxic glow · attrition",color:"#b9f04b",dark:"#527d22",accent:"#efffa5",abilities:[["Toxic Mist","Leaves a lingering damaging cloud."],["Venom Strike","The next hit applies poison damage."]],glyph:"☣"},
{id:"abyss",name:"Abyss",tag:"Void matter · control",color:"#8a8cff",dark:"#343b91",accent:"#d7d8ff",abilities:[["Gravity Well","Pulls the rival inward, then bursts."],["Void Shell","A dark shield absorbs an incoming strike."]],glyph:"◉"},
{id:"prism",name:"Prism",tag:"Refraction · radiant",color:"#70f0d3",dark:"#258b91",accent:"#d9fff6",abilities:[["Refraction","A prismatic dash bends across the arena."],["Spectrum Burst","A multicolour pulse adds impact damage."]],glyph:"◇"},
{id:"solar",name:"Solar",tag:"Stellar furnace · radiant",color:"#ffc14f",dark:"#c75a25",accent:"#fff0a6",abilities:[["Corona","A solar aura boosts movement."],["Sunspot","A hot pulse burns the opponent."]],glyph:"☀"},
{id:"gear",name:"Gear",tag:"Clockwork · calculated",color:"#aeb9c9",dark:"#536276",accent:"#f0f5ff",abilities:[["Spring Launch","A coiled spring releases stored speed."],["Overdrive","A short burst increases collision power."]],glyph:"⚙"}];
export const ARENA=Object.freeze({x:28,y:28,w:664,h:664,size:720});
export const FIXED_STEP=1/120;
export const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
export const random=(min,max)=>min+Math.random()*(max-min);