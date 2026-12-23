// Original vector artwork for the strait. Cache the static coastline at
// the same resolution as the battle layer for smooth mobile rendering.
'use strict';
const TAU=Math.PI*2;
const sea=document.getElementById('sea'), ink=sea.getContext('2d');
const atlas=document.createElement('canvas');
atlas.width=sea.width; atlas.height=sea.height;
const shipColors={normal:'#ff9262',fast:'#ffdc75',armored:'#c5d6ea',boss:'#ff6268'};
function paint(c,fill,line,width=1){
  if(fill){c.fillStyle=fill;c.fill();}
  if(line){c.lineWidth=width;c.strokeStyle=line;c.stroke();}
}
function poly(c,p,fill,line,width){
  c.beginPath();for(const [x,y] of p)c.lineTo(x,y);
  if(fill)c.closePath();paint(c,fill,line,width);
}
function disk(c,x,y,r,fill,line,w,ry=r){
  c.beginPath(); c.ellipse(x,y,r,ry,0,0,TAU); paint(c,fill,line,w);
}
function rect(c,x,y,w,h,fill,round=1,line,weight){
  c.beginPath();c.roundRect(x,y,w,h,round);paint(c,fill,line,weight);
}
function ring(c,x,y,r,n,fill,line,w=1){
  poly(c,Array.from({length:n},(_,i)=>[x+r*Math.cos(TAU*i/n+TAU/n/2),y+r*Math.sin(TAU*i/n+TAU/n/2)]),fill,line,w);
}
function label(c,text,x,y,size,color){
  c.font=`700 ${size}px "Microsoft YaHei",sans-serif`;c.textAlign='center';c.textBaseline='middle';
  c.fillStyle=color;c.fillText(text,x,y);
}
let seed=7593;
function rnd(){seed=(1664525*seed+1013904223)>>>0;return seed/4294967296}
function pine(c,x,y,s){
  c.save();c.translate(x,y);c.scale(s,s);
  disk(c,4,0,9,'#103a3e85',null,0,4);
  rect(c,-1,-9,3,10,'#483f39');
  for(let j=0;j<3;j++){
    const w=9-1.6*j,h=-3-j*6;
    poly(c,[[-w,h],[0,h-15],[w,h],[0,h+3]],['#1b4943','#246254','#287662'][j]);
    poly(c,[[-w,h],[0,h-15],[0,h+2]],['#328361','#4da96f','#8fcc77'][j]);
  }
  c.restore();
}
function rock(c,x,y,r){
  poly(c,[[x-r,y],[x-r*.6,y-r*.8],[x+r*.2,y-r],[x+r,y],[x+r*.55,y+r*.43],[x-r*.6,y+r*.4]],'#375c60');
  poly(c,[[x-r,y],[x-r*.6,y-r*.8],[x+r*.2,y-r],[x+r*.45,y-r*.45],[x,y]],'#a3bdab');
}
function island(c,x,y,rx,ry,size=1){
  c.save();c.translate(x,y);
  const N=32, coast=Array.from({length:N},(_,i)=>{
    const a=TAU*i/N,r=.89+rnd()*.17;
    return [Math.cos(a)*rx*r,Math.sin(a)*ry*r];
  });
  const rim=(f,dy)=>coast.map(([a,b])=>[a*f,b*f+dy]);
  poly(c,rim(1.14,9),'#13b6b644','#7cfff03d',2);
  poly(c,rim(1.07,8),'#3fc2b8','#befbea9c',2);
  poly(c,rim(1.026,7),'#f0d6a0','#fff2c0',2);
  poly(c,rim(1,10),'#354e53');
  for(let i=0;i<N/2;i++){
    const a=coast[i],b=coast[i+1];
    poly(c,[a,b,[b[0],b[1]+9],[a[0],a[1]+9]],i%2?'#435b59':'#65796a');
  }
  poly(c,coast,'#63865d','#93a86a',2);
  poly(c,rim(.945,-2),'#87ad67');
  poly(c,rim(.77,-3),'#79a562');
  for(let i=0;i<rx*ry/115;i++){
    let a=rnd()*TAU,d=.9*Math.sqrt(rnd()),u=Math.cos(a)*rx*d,v=Math.sin(a)*ry*d;
    disk(c,u,v,1+rnd()*6,rnd()<.48?'#3e795244':'#cee27d66',null,0,2);
  }
  const items=[];
  for(let i=0;i<rx*ry/240*size;i++){
    const a=rnd()*TAU,d=.84*Math.sqrt(rnd()),u=Math.cos(a)*rx*d,v=Math.sin(a)*ry*d;
    if(berths.some(([bx,by])=>Math.hypot(x+u-bx,y+v-by)<44))continue;
    items.push([u,v]);
  }
  items.sort((a,b)=>a[1]-b[1]).forEach(([u,v])=>{
    if(rnd()<.21)rock(c,u,v,4+rnd()*9);
    else pine(c,u,v,.57+1.05*rnd());
  });
  c.restore();
}
function lighthouse(c,x,y){
  c.save();c.translate(x,y);
  disk(c,5,0,23,'#223b4699',null,0,7);
  ring(c,0,-1,17,8,'#465967','#263c4b',2);
  poly(c,[[-11,0],[-7,-39],[7,-39],[11,0]],'#f7ead5','#243d4a',2);
  for(let yy of [-10,-28])rect(c,-9,yy,18,8,'#dd6345');
  rect(c,-12,-40,24,4,'#293b4a');rect(c,-8,-51,16,11,'#ffec92',1,'#213d45',2);
  poly(c,[[-12,-51],[0,-61],[12,-51]],'#ef663c','#1d4049',2);
  disk(c,0,-46,17,'#ffe67329'); c.restore();
}
function drawBase(){
  const c=atlas.getContext('2d');c.scale(1.5,1.5);c.lineJoin='round';c.lineCap='round';
  const water=c.createLinearGradient(0,0,250,600);
  water.addColorStop(0,'#1c8195');water.addColorStop(.58,'#14617e');water.addColorStop(1,'#123f60');
  rect(c,0,0,960,600,water);
  for(let i=0;i<2500;i++){
    const x=rnd()*960,y=rnd()*600;
    poly(c,[[x,y],[x+5,y-1],[x+7+rnd()*16,y]],null,rnd()<.65?'#79f8ff20':'#06244822',.6+rnd()*2.2);
  }
  for(let x=0;x<=960;x+=48)for(let y=0;y<=600;y+=48){
    poly(c,[[x,y],[x+48,y],[x+48,y+48]],null,'#b7fff916',.7);
    disk(c,x,y,1,'#cffffc38');
  }
  for(const [x,y,rx,ry,f] of [
    [61,-24,196,104],[312,-5,83,50],[646,-34,185,118],[962,5,95,134],
    [43,369,141,177],[150,299,84,129],[140,460,85,81],
    [421,134,85,193],[419,276,95,114],[652,380,67,182],
    [678,282,76,108],[732,574,108,115],[335,603,222,102],
    [435,548,86,74],[940,235,118,92],[948,461,100,153,.28]
  ])island(c,x,y,rx,ry,f);
  for(const [x,y,r] of [[88,221,15],[244,24,18],[200,75,10],[709,82,18],[538,69,9],[344,365,16],[514,549,13],[267,496,14],[576,530,15],[826,49,15],[847,118,21],[910,121,7],[73,567,16],[818,466,14],[595,361,9],[25,195,9]]){
    disk(c,x+3,y+1,r*1.35,'#38a2a3','#96d6c9',1,r*.81); rock(c,x,y,r);
  }
  lighthouse(c,96,424);lighthouse(c,713,502);
  // Dock, seawall and shield beacon.
  for(let y=351;y<=409;y+=11)rect(c,890,y,66,9,'#8e9288',1,'#3a5052',1);
  for(let y of [345,416])rect(c,880,y,69,6,'#ebd7a4',2,'#213d4a',2);
  const path=lane.points.map(p=>[p.x,p.y]);
  poly(c,path,null,'#062b4888',40);poly(c,path,null,'#135371aa',32);
  c.setLineDash([11,10]);poly(c,path,null,'#b6f7edb5',2.4);c.setLineDash([]);
  for(const [x,y] of [[234,122],[307,218],[246,328],[357,456],[511,399],[581,272],[644,121],[748,184],[812,303]]){
    disk(c,x,y+2,7,'#102e46aa',null,0,3);
    rect(c,x-4,y-8,8,10,'#f16a45',2,'#462834',1);
    rect(c,x-4,y-5,8,3,'#fff5b4');
  }
  for(const [x,y,t,color] of [[48,108,'入侵','#ff9874'],[901,449,'港口','#82f4ea']]){
    rect(c,x-32,y-15,64,30,'#102433e8',5,color,1.3);
    label(c,t,x,y+1,16,color);
  }
  for(let i=0;i<3;i++)poly(c,[[12+i*13,139],[20+i*13,150],[12+i*13,161]],null,'#ff946c',6);
  ring(c,904,381,36,8,'#143d4d','#8aaeb0',4);ring(c,904,380,29,8,'#176667','#66f2e1',2);
  poly(c,[[904,361],[919,368],[916,384],[904,397],[892,384],[889,368]],'#6df0dc');
  poly(c,[[904,367],[914,372],[912,382],[904,391]],'#239e9c');
  // A numbered, physical build pad forms the hit target behind each turret.
  berths.forEach(([x,y],i)=>{
    disk(c,x+4,y+11,38,'#10252b65',null,0,27);
    for(let d of [6,0])ring(c,x,y+d,36,8,d?'#334d58':'#98acac','#233f4a',2);
    ring(c,x,y,29,8,'#304d55','#cedbca',1.6);
    for(let j=0;j<4;j++)disk(c,x+Math.cos(j*TAU/4)*30,y+Math.sin(j*TAU/4)*30,2,'#dfd99c');
    rect(c,x-12,y+30,24,19,'#132f38',5,'#adc7bb',1);label(c,String(i+1),x,y+40,13,'#fff9d8');
  });
}
function turret(c,type,x,y,angle,scale=1){
  const color=TOWER_TYPES[type].color;
  c.save();c.translate(x,y);c.scale(scale,scale);c.rotate(angle);
  const steel='#1a2e3e';
  ring(c,0,0,26,8,'#4c6877',steel,3);ring(c,0,0,22,8,'#24394a',color,2);
  if(type==='frost'){
    for(let j=0;j<6;j++){
      c.rotate(TAU/6);poly(c,[[3,-5],[18,-7],[28,0],[18,7],[3,5]],'#659ecb',steel,2);
      poly(c,[[10,-2],[20,-3],[25,0],[12,1]],'#e4f9ff');
    }
    disk(c,0,0,13,'#264e7a',steel,2);ring(c,0,0,10,6,'#98eaff','#f5fbfb',2);
  }else{
    const w=type==='sniper'?39:type==='rapid'?31:30;
    for(const dy of type==='rapid'?[-7,7]:[0]){
      const h=type==='cannon'?9:5;
      rect(c,5,dy-h,w-3,h*2,'#8ea6b4',2,steel,3);
      rect(c,10,dy-h+1,w-11,3,'#e4f0e9');
      rect(c,w-6,dy-h-2,9,h*2+4,'#456373',2,steel,2);
      rect(c,w-6,dy-h,3,h*2,color,1);
    }
    rect(c,-18,-16,30,32,color,7,steel,3);rect(c,-16,-13,22,26,'#49647a',5,steel,2);
    rect(c,-13,-10,5,20,steel);
    for(let j=-1;j<2;j++)rect(c,-13,j*6-1,5,3,color);
    rect(c,-4,-10,7,20,color,2);rect(c,-4,-10,5,8,'#fff8',1);
  }
  c.restore();
}
function boat(c,u){
  const {x,y,type}=u, s={fast:.8,normal:1,armored:1.16,boss:1.65}[type],tint=u.chill?'#76efff':shipColors[type];
  c.save();c.translate(x,y);c.rotate(u.angle);c.scale(s,s);
  for(const dir of [-1,1]){
    poly(c,[[-9,dir*8],[-36,dir*15],[-22,dir*7],[3,dir*8]],'#ddfff68c');
    poly(c,[[0,dir*10],[-28,dir*16]],null,'#8ce9fdb8',1.5);
  }
  poly(c,[[-16,-10],[5,-10],[20,0],[5,10],[-16,10],[-20,0]],'#233a49','#081c2e',2);
  poly(c,[[-13,-8],[4,-8],[16,0],[4,8],[-13,8]],tint);
  rect(c,-11,-6,16,12,'#405669',2,'#2b2c3b',1.5);
  rect(c,-4,-5,6,10,'#c4d2cc',1);rect(c,-15,-6,3,12,'#fc633f');
  if(type==='boss'||type==='armored'){
    disk(c,3,0,5,'#495f73','#162432',1.5);rect(c,3,-2,11,4,'#213247');
    rect(c,-11,-5,4,10,'#ff583f');
  }
  c.restore();
  const w=30*s,top=y-22*s;
  rect(c,x-w/2-1,top-1,w+2,6,'#061b2b',2);
  rect(c,x-w/2,top,w*u.hp/u.max,4,tint,2);
}
drawBase();
function render(g,time,focus,armed,fx){
  const c=ink;c.setTransform(1.5,0,0,1.5,0,0);c.lineCap='round';c.lineJoin='round';
  c.drawImage(atlas,0,0,960,600);
  const pulse=.5+.5*Math.sin(time*3);
  disk(c,904,380,34+pulse*5,null,'#98ffeb85',2);
  for(let n=0;n<12;n++){
    const p=pointAtDistance(lane,(n*125+time*28)%1500+70);
    c.save();c.translate(p.x,p.y);c.rotate(p.angle);
    poly(c,[[-5,-6],[2,0],[-5,6]],null,'#dcfff5dc',3);c.restore();
  }
  berths.forEach(([x,y],i)=>{
    const t=g.towers[i];
    if(i===focus && (t||armed)){
      const sample=t||{type:armed,level:0};
      c.setLineDash([7,5]);
      disk(c,x,y,radius(sample),'#b2f6d817','#d1ffeca8',2);c.setLineDash([]);
    }
    if(i===focus)disk(c,x,y,39,null,'#fff5a6',3);
    if(!t){
      disk(c,x,y,22,(armed?'#29cabd50':'#173b48'),armed?'#86ffeb':'#a8cdc4',1.6);
      const color=armed?'#abfff1':'#c3dcd4';
      rect(c,x-11,y-2,22,4,color,1);rect(c,x-2,y-11,4,22,color,1);
    }else{
      turret(c,t.type,x,y,t.angle);
      for(let j=0;j<=t.level;j++)disk(c,x+(j-t.level/2)*8,y+24,3,'#ffcf6e','#21333f',1);
      if(t.cycle){
        const active=t.cycle>12*HZ,color=active?'#ffbf57':'#ffa49e';
        disk(c,x,y,35,active?'#ffc74624':'#131e32a6',color,3);
        rect(c,x-37,y-55,74,22,'#142d40',5,color);
        label(c,(active?'过载 ':'停机 ')+Math.ceil(t.cycle/HZ-(active?12:0))+'s',x,y-43,14,color);
      }
    }
  });
  for(const u of g.units)boat(c,u);
  for(const f of fx){
    c.globalAlpha=Math.min(1,f.left*2);
    const {x,y}=f;
    if(f.kind==='shot'){
      const color=TOWER_TYPES[f.type].color;
      poly(c,[[f.x0,f.y0],[x,y]],null,color,f.type==='sniper'?5:2.5);
      disk(c,x,y,5*f.left+2,'#fffbcf');
      if(f.splash)disk(c,x,y,Math.max(1,f.splash*(1-f.left)),color+'33',color,2);
    }else{
      const k=1-f.left;
      for(let i=0;i<7;i++)disk(c,x+Math.cos(i*TAU/7)*k*26,y+Math.sin(i*TAU/7)*k*26,3*f.left,'#ffe4ac');
      label(c,f.text,x,y-k*42-14,18,f.kind==='kill'?'#ffdf84':'#ffb1a3');
    }
  }
  c.globalAlpha=1;
}
