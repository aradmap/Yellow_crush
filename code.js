(()=>{
'use strict';

// Telegram Mini App integration (safe fallback in a normal browser).
const tg = window.Telegram && window.Telegram.WebApp;
if (tg) {
  tg.ready();
  tg.expand();
  try { tg.disableVerticalSwipes && tg.disableVerticalSwipes(); } catch (e) {}
}

const canvas=document.getElementById('game'),ctx=canvas.getContext('2d');
const shell=document.getElementById('shell'),scoreEl=document.getElementById('score'),bestEl=document.getElementById('best');
const overlay=document.getElementById('overlay'),headline=document.getElementById('headline'),message=document.getElementById('message'),startBtn=document.getElementById('start'),levelTag=document.getElementById('levelTag'),levelToast=document.getElementById('levelToast'),menuBest=document.getElementById('menuBest'),recordBadge=document.getElementById('recordBadge');
let W=480,H=854,dpr=1,road={x:38,w:404},player={x:240,y:720,w:33,h:66,target:240,damaged:false};
let running=false,score=0,best=Number(localStorage.getItem('yellowCarBest')||0),speed=195,roadOffset=0,spawnTimer=0,rows=[],particles=[],last=0,shake=0,pointerDown=false,level=1,levelToastTimer=0,previousGap=null,previousGapIndex=3,previousGapPattern=[],rowSpacing=440;
let nightMix=0,nightTarget=0,weatherPhase=0;
const weatherTag=document.getElementById('weatherTag');
bestEl.textContent=toFa(best);menuBest.textContent=toFa(best);
const colors=['#e96a61','#568fc4','#55aaa1','#668d69','#987db6','#d88a55','#e9e4d7','#914e58','#647d91','#bd765e','#7196a0','#8c8b72'];
const types=['hatch','sedan','old','suv','vintage'];
function toFa(n){return Math.floor(n).toLocaleString('en-US')}
function resize(){
 const r=shell.getBoundingClientRect();dpr=Math.min(2,window.devicePixelRatio||1);W=r.width;H=r.height;
 canvas.width=Math.round(W*dpr);canvas.height=Math.round(H*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);
 road.x=W*.045;road.w=W*.91;player.y=H*.835;player.x=Math.max(road.x+player.w*.55,Math.min(road.x+road.w-player.w*.55,player.x));player.target=player.x;
}
window.addEventListener('resize',resize);resize();bestEl.textContent=toFa(best);menuBest.textContent=toFa(best);
function roundedRect(c,x,y,w,h,r){c.beginPath();c.roundRect(x,y,w,h,r)}
function drawRoad(){
 ctx.fillStyle='#555b61';ctx.fillRect(0,0,W,H);
 // outer shoulder and layered road edges
 ctx.fillStyle='#30363d';roundedRect(ctx,road.x-5,-10,road.w+10,H+20,10);ctx.fill();
 ctx.fillStyle='#737b82';ctx.fillRect(road.x-2,0,3,H);ctx.fillRect(road.x+road.w-1,0,3,H);
 const grad=ctx.createLinearGradient(road.x,0,road.x+road.w,0);grad.addColorStop(0,'#383e44');grad.addColorStop(.48,'#454c53');grad.addColorStop(1,'#363c42');
 ctx.fillStyle=grad;ctx.fillRect(road.x,0,road.w,H);
 // subtle asphalt speckles
 for(let i=0;i<24;i++){let x=road.x+((i*73+19)%road.w),y=((i*137+roadOffset*.23)%H);ctx.fillStyle=i%2?'#252b31':'#555e66';ctx.globalAlpha=.10;roundedRect(ctx,x,y,8+(i%4)*3,5+(i%3)*2,3);ctx.fill();}
 // Damp asphalt: faint elongated reflections, not distracting from the cars.
 for(let i=0;i<17;i++){let x=road.x+((i*97+31)%road.w),y=((i*181+roadOffset*.36)%H);ctx.globalAlpha=.10;ctx.fillStyle='#d5dadd';roundedRect(ctx,x,y,18+(i%4)*7,2,2);ctx.fill();}
 ctx.globalAlpha=1;
 // lane markings: two broken separators
 const dashH=54,gap=42,period=dashH+gap;
 ctx.fillStyle='#e8e8e4';
 for(let lane=1;lane<=2;lane++){let x=road.x+road.w*lane/3-4;for(let y=-period+(roadOffset%period);y<H+period;y+=period){roundedRect(ctx,x,y,8,dashH,2);ctx.fill();}}
 // shoulder glints
 ctx.fillStyle='#8b9298';ctx.globalAlpha=.18;ctx.fillRect(road.x+5,0,2,H);ctx.fillRect(road.x+road.w-7,0,2,H);ctx.globalAlpha=1;
 if(nightMix>.001){ctx.fillStyle='rgba(8,15,34,'+(nightMix*.48)+')';ctx.fillRect(road.x,0,road.w,H);}
}
function carShape(c,x,y,w,h,color,kind,damage=0,tilt=0,playerCar=false){
 c.save();c.translate(x,y);c.rotate(tilt);c.scale(w/60,h/108);
 // ground shadow
 c.fillStyle='#171c22';c.globalAlpha=.35;roundedRect(c,-28,-48,60,104,17);c.fill();c.globalAlpha=1;
 // tires behind body
 c.fillStyle='#25282d';
 for(const yy of [-31,27])for(const xx of [-27,22]){roundedRect(c,xx,yy,7,18,3);c.fill();c.fillStyle='#454b52';roundedRect(c,xx+1,yy+3,2,12,1);c.fill();c.fillStyle='#25282d';}
 // body outline / shadow
 c.fillStyle='#30363d';roundedRect(c,-25,-52,50,104,17);c.fill();
 c.fillStyle=color;roundedRect(c,-24,-53,48,101,16);c.fill();
 // body highlights and hood
 c.fillStyle='rgba(255,255,255,.19)';roundedRect(c,-19,-47,8,35,5);c.fill();
 c.fillStyle='rgba(30,38,44,.10)';roundedRect(c,12,-43,7,76,4);c.fill();
 c.fillStyle=lighten(color,.22);roundedRect(c,-18,-46,36,27,10);c.fill();
 // front windshield
 c.fillStyle='#27343d';roundedRect(c,-18,-19,36,24,8);c.fill();
 c.fillStyle='rgba(155,203,215,.48)';c.beginPath();c.moveTo(-14,-16);c.lineTo(13,-16);c.lineTo(8,-7);c.lineTo(-12,-7);c.closePath();c.fill();
 // rear glass
 c.fillStyle='#293740';roundedRect(c,-17,27,34,22,7);c.fill();
 c.fillStyle='rgba(155,203,215,.22)';roundedRect(c,-13,30,26,4,2);c.fill();
 // roof / center detail
 c.fillStyle='rgba(255,255,255,.10)';roundedRect(c,-15,7,30,17,7);c.fill();
 // lights front and rear
 c.fillStyle='#f6e5ad';roundedRect(c,-20,-51,9,4,2);c.fill();roundedRect(c,11,-51,9,4,2);c.fill();
 c.fillStyle='#e65c54';roundedRect(c,-18,43,9,4,2);c.fill();roundedRect(c,9,43,9,4,2);c.fill();
 // model details
 if(kind==='suv'){c.fillStyle='rgba(35,42,49,.24)';roundedRect(c,-21,-1,42,5,2);c.fill();roundedRect(c,-21,23,42,4,2);c.fill();}
 if(kind==='old'||kind==='vintage'){c.strokeStyle='rgba(50,45,40,.35)';c.lineWidth=1.5;c.beginPath();c.moveTo(-16,2);c.lineTo(16,2);c.stroke();}
 if(damage===1){ // cracked glass
   c.strokeStyle='#e8edf0';c.lineWidth=1.2;c.beginPath();c.moveTo(0,-18);c.lineTo(-5,-10);c.lineTo(3,-7);c.lineTo(-2,1);c.moveTo(-5,-10);c.lineTo(-12,-13);c.moveTo(3,-7);c.lineTo(11,-12);c.stroke();
 }else if(damage===2){ // open hood: raised panel and engine
   c.fillStyle='#252c33';roundedRect(c,-17,-65,34,18,5);c.fill();c.fillStyle=lighten(color,.1);roundedRect(c,-16,-63,32,12,4);c.fill();
   c.fillStyle='#59636b';roundedRect(c,-9,-59,18,5,2);c.fill();c.fillStyle='#242a30';roundedRect(c,-4,-58,8,3,1);c.fill();
 }else if(damage===3){ // open side door
   c.save();c.rotate(-.08);c.fillStyle='#30363d';roundedRect(c,20,-7,22,32,5);c.fill();c.fillStyle=color;roundedRect(c,22,-9,20,29,5);c.fill();c.fillStyle='#293740';roundedRect(c,25,-5,13,10,3);c.fill();c.restore();
 }else if(damage===4){ // dented bumper
   c.fillStyle='#3b4148';c.beginPath();c.moveTo(-19,-51);c.lineTo(-8,-47);c.lineTo(0,-51);c.lineTo(10,-47);c.lineTo(19,-51);c.lineTo(18,-45);c.lineTo(-18,-45);c.closePath();c.fill();
   c.strokeStyle='#f2d1bd';c.lineWidth=1.3;c.beginPath();c.moveTo(-9,-47);c.lineTo(-3,-42);c.lineTo(5,-48);c.stroke();
 }
 if(damage===5){ // smoke/dark hood marks
   c.fillStyle='#414950';roundedRect(c,-13,-45,26,11,4);c.fill();c.strokeStyle='#747d84';c.lineWidth=1;c.beginPath();c.moveTo(-8,-42);c.lineTo(7,-35);c.moveTo(8,-43);c.lineTo(-5,-35);c.stroke();
 }
 if(playerCar&&playerCar.damaged){c.strokeStyle='#5a4240';c.lineWidth=2;c.beginPath();c.moveTo(-14,-46);c.lineTo(-5,-39);c.lineTo(4,-48);c.moveTo(3,-39);c.lineTo(12,-44);c.stroke();c.fillStyle='#555';roundedRect(c,-13,-51,26,6,2);c.fill();}
 c.restore();
}
function lighten(hex,amt){let n=parseInt(hex.slice(1),16),r=(n>>16)&255,g=(n>>8)&255,b=n&255;return '#'+[r,g,b].map(v=>Math.min(255,Math.round(v+(255-v)*amt)).toString(16).padStart(2,'0')).join('')}
function spawnRow(){
  // Obstacle cars are deliberately larger than the yellow player car.
  const carW=Math.min(45,Math.max(42,W*.088));
  const carH=carW*1.8;
  const slotCount=8;
  const left=road.x+carW*.58;
  const usable=road.w-2*carW*.58;
  const pitch=usable/slotCount;
  const y=-carH-24;

  // Eight obstacle lanes create a much denser traffic field. The number of
  // random openings falls as levels rise, while adjacent rows remain reachable.
  const holeRanges = level<=5 ? [2,3] :
                     level<=12 ? [2,3] :
                     level<=20 ? [1,2] : [1,2];
  // The outside lanes are never open: traffic always blocks both road edges.
  const innerSlots=Array.from({length:slotCount-2},(_,i)=>i+1);
  const holeCount=Math.min(innerSlots.length,
    holeRanges[0]+Math.floor(Math.random()*(holeRanges[1]-holeRanges[0]+1)));
  let candidates=[];
  function chooseCombos(start,chosen){
    if(chosen.length===holeCount){candidates.push(chosen.slice());return;}
    for(let i=start;i<innerSlots.length;i++){
      chosen.push(innerSlots[i]);chooseCombos(i+1,chosen);chosen.pop();
    }
  }
  chooseCombos(0,[]);
  let valid=candidates.filter(pattern=>{
    if(!previousGapPattern.length)return true;
    return pattern.some(g=>previousGapPattern.some(old=>Math.abs(g-old)<=2));
  });
  if(!valid.length)valid=candidates;
  let openSlots=valid[Math.floor(Math.random()*valid.length)].slice().sort((a,b)=>a-b);
  previousGapPattern=openSlots.slice();
  previousGapIndex=openSlots[Math.floor(Math.random()*openSlots.length)];

  for(let i=0;i<slotCount;i++){
    if(openSlots.includes(i)) continue;
    const centerX=left+pitch*(i+.5);
    const px=centerX+(Math.random()-.5)*Math.min(2,carW*.04);
    const damage=[1,2,3,4,5][Math.floor(Math.random()*5)];
    const col=colors[Math.floor(Math.random()*colors.length)];
    const kind=types[Math.floor(Math.random()*types.length)];
    rows.push({
      x:px,y:y+(Math.random()-.5)*2,
      w:carW*(.96+Math.random()*.04),h:carH,
      color:col,kind,damage,tilt:(Math.random()-.5)*.10,signalSide:Math.random()<.5?-1:1,signalOffset:Math.random()*1.2,collisionResolved:false
    });
  }

  // Rows get closer as the run progresses, with a firm playable minimum.
  const thisSpacing=rowSpacing;
  rowSpacing=Math.max(310,rowSpacing-2.8);
  spawnTimer=(thisSpacing/speed)*(0.99+Math.random()*.035);
}
function drawObstacle(o){
 carShape(ctx,o.x,o.y,o.w,o.h,o.color,o.kind,o.damage,o.tilt,false);
 const blink=(Math.sin(performance.now()/185+o.signalOffset*6)+1)/2;
 if(blink>.52){
   ctx.save();ctx.globalAlpha=.35+blink*.65;ctx.fillStyle='#ffad24';
   ctx.shadowColor='#ff9d1c';ctx.shadowBlur=nightMix>.08?15:7;
   roundedRect(ctx,o.x+o.signalSide*o.w*.31-3,o.y-o.h*.43-2,6,5,2);ctx.fill();ctx.restore();
 }
 if(o.damage===5){
  for(let i=0;i<3;i++){let t=(performance.now()/700+i*.37)%1;ctx.globalAlpha=(1-t)*.24;ctx.fillStyle='#d5d9dc';ctx.beginPath();ctx.arc(o.x-8+i*7,o.y-o.h*.55-t*20,4+t*8,0,Math.PI*2);ctx.fill();}ctx.globalAlpha=1;
 }
}
function addCrash(){
 for(let i=0;i<22;i++){let a=Math.random()*Math.PI*2,s=40+Math.random()*190;particles.push({x:player.x,y:player.y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,life:.45+Math.random()*.6,r:2+Math.random()*5,color:i%3?'#aeb6bb':'#e5c17a'});}
}
function drawParticles(dt){
 for(let p of particles){p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=80*dt;p.life-=dt;ctx.globalAlpha=Math.max(0,p.life);ctx.fillStyle=p.color;ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,Math.PI*2);ctx.fill();}
 ctx.globalAlpha=1;particles=particles.filter(p=>p.life>0);
}
function collisionType(a,b){
 const ox=(a.w+b.w)/2-Math.abs(a.x-b.x),oy=(a.h+b.h)/2-Math.abs(a.y-b.y);
 if(ox<=0||oy<=0)return null;
 return (ox<Math.min(a.w,b.w)*.48||oy<Math.min(a.h,b.h)*.42)?'minor':'major';
}
function addScrape(){
 for(let i=0;i<9;i++){let a=Math.random()*Math.PI*2,s=25+Math.random()*90;particles.push({x:player.x,y:player.y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,life:.18+Math.random()*.25,r:1+Math.random()*2.5,color:'#ffd36b'});}
}

// Sound effects: SFXMint CC0 1.0 clips (free for commercial use).
// Multiple crash variations prevent the impact from sounding repetitive.
const crashSfx=[
  new Audio('https://sfxmint.com/dl/car-crash-01.mp3'),
  new Audio('https://sfxmint.com/dl/car-crash-05.mp3'),
  new Audio('https://sfxmint.com/dl/car-crash-08.mp3'),
  new Audio('https://sfxmint.com/dl/car-crash-02.mp3')
];
crashSfx.forEach(a=>{a.preload='auto';a.volume=.48;});
const recordSfx=new Audio('https://sfxmint.com/dl/achievement-bell-01.mp3');
recordSfx.preload='auto';recordSfx.volume=.45;
const passSfx=new Audio('sfxmint-arrow-flyby-02.wav');
passSfx.preload='auto';passSfx.volume=.24;
const engineStartSfx=new Audio('https://sfxmint.com/dl/car-engine-start-01.mp3');
engineStartSfx.preload='auto';engineStartSfx.volume=.30;
let audioCtx=null,engineOsc=null,engineGain=null,lastPassAt=0;
function startGameAudio(){
 try{
  if(!audioCtx)audioCtx=new (window.AudioContext||window.webkitAudioContext)();
  if(audioCtx.state==='suspended')audioCtx.resume();
  if(engineOsc){try{engineOsc.stop()}catch(e){}}
  engineOsc=audioCtx.createOscillator();engineGain=audioCtx.createGain();
  const filter=audioCtx.createBiquadFilter();filter.type='lowpass';filter.frequency.value=420;
  engineOsc.type='sawtooth';engineOsc.frequency.value=92;
  engineGain.gain.value=.0001;engineOsc.connect(filter);filter.connect(engineGain);engineGain.connect(audioCtx.destination);engineOsc.start();
  engineGain.gain.setTargetAtTime(.012,audioCtx.currentTime,.30);
  engineStartSfx.currentTime=0;engineStartSfx.play().catch(()=>{});
 }catch(e){}
}
function stopGameAudio(){
 try{if(engineGain&&audioCtx)engineGain.gain.setTargetAtTime(.0001,audioCtx.currentTime,.08);if(engineOsc){engineOsc.stop(audioCtx.currentTime+.35);engineOsc=null;}}catch(e){}
}
function playPassSound(){
 const now=performance.now();if(now-lastPassAt<420)return;lastPassAt=now;
 try{passSfx.currentTime=0;passSfx.play().catch(()=>playWhooshFallback());}catch(e){playWhooshFallback();}
}
function playWhooshFallback(){
 if(!audioCtx)return;
 try{
  const n=Math.floor(audioCtx.sampleRate*.22),buf=audioCtx.createBuffer(1,n,audioCtx.sampleRate),d=buf.getChannelData(0);
  for(let i=0;i<n;i++)d[i]=(Math.random()*2-1)*(1-i/n);
  const src=audioCtx.createBufferSource(),f=audioCtx.createBiquadFilter(),g=audioCtx.createGain();
  src.buffer=buf;f.type='bandpass';f.frequency.value=850;g.gain.setValueAtTime(.0001,audioCtx.currentTime);
  g.gain.linearRampToValueAtTime(.055,audioCtx.currentTime+.045);g.gain.exponentialRampToValueAtTime(.0001,audioCtx.currentTime+.22);
  src.connect(f);f.connect(g);g.connect(audioCtx.destination);src.start();
 }catch(e){}
}
function playCrashFallback(){
 if(!audioCtx)return;
 try{
  const now=audioCtx.currentTime;
  const osc=audioCtx.createOscillator(),gain=audioCtx.createGain(),filter=audioCtx.createBiquadFilter();
  osc.type='sawtooth';osc.frequency.setValueAtTime(145,now);osc.frequency.exponentialRampToValueAtTime(38,now+.42);
  filter.type='lowpass';filter.frequency.setValueAtTime(520,now);filter.frequency.exponentialRampToValueAtTime(90,now+.4);
  gain.gain.setValueAtTime(.0001,now);gain.gain.linearRampToValueAtTime(.22,now+.018);gain.gain.exponentialRampToValueAtTime(.0001,now+.46);
  osc.connect(filter);filter.connect(gain);gain.connect(audioCtx.destination);osc.start(now);osc.stop(now+.48);
 }catch(e){}
}
function playCrashSound(){
 stopGameAudio();
 const s=crashSfx[Math.floor(Math.random()*crashSfx.length)];
 try{s.currentTime=0;s.play().catch(()=>playCrashFallback());}catch(e){playCrashFallback();}
}
function playNewRecordSound(){
 try{recordSfx.currentTime=0;recordSfx.play().catch(()=>playRecordFallback());}
 catch(e){playRecordFallback();}
}
function playRecordFallback(){
 if(!audioCtx)return;
 try{
  const now=audioCtx.currentTime;
  [784,1046,1318].forEach((freq,i)=>{
   const o=audioCtx.createOscillator(),g=audioCtx.createGain();
   o.type='sine';o.frequency.value=freq;
   const t=now+i*.105;
   g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(.12,t+.018);g.gain.exponentialRampToValueAtTime(.0001,t+.48);
   o.connect(g);g.connect(audioCtx.destination);o.start(t);o.stop(t+.5);
  });
 }catch(e){}
}
function update(dt){
 if(!running)return;
 score+=dt*10;
 const nextLevel=Math.min(30,1+Math.floor(score/140));
 if(nextLevel!==level){
   level=nextLevel;levelTag.textContent='LEVEL '+level;
   levelToast.textContent='LEVEL '+level;levelToast.classList.add('show');levelToastTimer=1.65;
 }
 if(levelToastTimer>0){levelToastTimer-=dt;if(levelToastTimer<=0)levelToast.classList.remove('show');}
 // Finish cleanly after completing all thirty stages.
 if(level===30 && score>=30*140){
  running=false;stopGameAudio();
  best=Math.max(best,Math.floor(score));localStorage.setItem('yellowCarBest',best);
  bestEl.textContent=toFa(best);menuBest.textContent=toFa(best);
  headline.textContent='YOU WIN!';
  message.hidden=false;message.textContent='You conquered all 30 levels!';
  document.querySelector('#panel .stats').innerHTML=
   '<div class="stat"><span>FINAL SCORE</span><strong>'+toFa(score)+'</strong></div><div class="stat"><span>LEVELS CLEARED</span><strong>30 / 30</strong></div>';
  startBtn.textContent='PLAY AGAIN';overlay.style.display='grid';
  return;
 }
 speed=Math.min(535,285+(level-1)*8.5);
 roadOffset=(roadOffset+speed*dt)%96;
 player.x+=(player.target-player.x)*Math.min(1,dt*12);
 spawnTimer-=dt;if(spawnTimer<=0)spawnRow();
 for(let o of rows){o.y+=speed*dt;
    if(!o.passPlayed && o.y>player.y-o.h*.45 && o.y<player.y+o.h*.45 && Math.abs(o.x-player.x)<player.w*2.7){o.passPlayed=true;playPassSound();}
    if(!o.collisionResolved){
      const impact=collisionType(player,o);
      if(impact==='minor'){
        o.collisionResolved=true;score=Math.max(0,score-35);shake=Math.max(shake,2.5);addScrape();
      }else if(impact==='major'){
        o.collisionResolved=true;running=false;player.damaged=true;shake=12;addCrash();playCrashSound();const isNewRecord=Math.floor(score)>best;if(isNewRecord){best=Math.floor(score);playNewRecordSound();}localStorage.setItem('yellowCarBest',best);bestEl.textContent=toFa(best);menuBest.textContent=toFa(best);showEnd(isNewRecord);break;
      }
    }
  }
 rows=rows.filter(o=>o.y<H+130);
}
function render(dt){
 ctx.save();if(shake>0){ctx.translate((Math.random()-.5)*shake,(Math.random()-.5)*shake);shake=Math.max(0,shake-35*dt);}
 drawRoad();
 for(let o of rows)drawObstacle(o);
 carShape(ctx,player.x,player.y,player.w,player.h,'#ffd43b','hatch',0,0,{damaged:player.damaged});
 drawParticles(dt);
 ctx.restore();scoreEl.textContent=toFa(score);
}
function loop(t){let dt=Math.min(.035,(t-last)/1000||0);last=t;update(dt);render(dt);requestAnimationFrame(loop)}
requestAnimationFrame(loop);
function start(){
 rows=[];particles=[];score=0;level=1;speed=285;spawnTimer=.36;previousGap=null;previousGapIndex=3;previousGapPattern=[];rowSpacing=420;levelToastTimer=1.6;nightMix=0;nightTarget=0;weatherPhase=0;if(weatherTag)weatherTag.textContent='☀️ DAY';
 headline.textContent='YELLOW CRUSH';message.hidden=true;message.textContent='';recordBadge.hidden=true;
 document.querySelector('#panel .stats').innerHTML='<div class="stat"><span>BEST SCORE</span><strong id="menuBest">'+toFa(best)+'</strong></div><div class="stat"><span>LEVELS</span><strong>30</strong></div>';
 player.x=W/2;player.target=W/2;player.damaged=false;running=true;startGameAudio();
 levelTag.textContent='LEVEL 1';levelToast.textContent='LEVEL 1';levelToast.classList.add('show');
 overlay.style.display='none';
}
function showEnd(isNewRecord=false){
 headline.textContent=isNewRecord?'NEW RECORD!':'NICE TRY!';
 recordBadge.hidden=!isNewRecord;
 message.hidden=false;
 message.textContent=isNewRecord?'Amazing driving! You beat your personal best.':'Personal best: '+toFa(best)+'  •  Try again and beat it!';
 const stats=document.querySelector('#panel .stats');
 stats.innerHTML='<div class="stat"><span>YOUR SCORE</span><strong>'+toFa(score)+'</strong></div><div class="stat"><span>PERSONAL BEST</span><strong>'+toFa(best)+'</strong></div>';
 startBtn.textContent='PLAY AGAIN';overlay.style.display='grid';
}
startBtn.addEventListener('click',start);
function setTarget(clientX){let r=canvas.getBoundingClientRect(),x=clientX-r.left;player.target=Math.max(road.x+player.w*.54,Math.min(road.x+road.w-player.w*.54,x));}
canvas.addEventListener('pointerdown',e=>{pointerDown=true;canvas.setPointerCapture(e.pointerId);setTarget(e.clientX);});
canvas.addEventListener('pointermove',e=>{if(pointerDown)setTarget(e.clientX);});
canvas.addEventListener('pointerup',()=>pointerDown=false);canvas.addEventListener('pointercancel',()=>pointerDown=false);
window.addEventListener('keydown',e=>{if(!running)return;if(e.key==='ArrowLeft'||e.key==='a')player.target-=54;if(e.key==='ArrowRight'||e.key==='d')player.target+=54;player.target=Math.max(road.x+player.w*.55,Math.min(road.x+road.w-player.w*.55,player.target));});
})();
