// Adapted from Artin Bahmani's Tower Defense (MIT). See LICENSE and README.md.
'use strict';
function cellCenter(col, row, tile) {
  return { x: col * tile + tile / 2, y: row * tile + tile / 2 };
}

// Convert waypoints (grid coords) into a pixel-space polyline of centers.
function buildPathPoints(waypoints, tile) {
  return waypoints.map(function (w) { return cellCenter(w[0], w[1], tile); });
}

// Precompute per-segment lengths + cumulative total for fast lookup.
function buildPath(waypoints, tile) {
  const points = buildPathPoints(waypoints, tile);
  const segLens = [];
  let total = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const dx = points[i + 1].x - points[i].x;
    const dy = points[i + 1].y - points[i].y;
    const len = Math.sqrt(dx * dx + dy * dy);
    segLens.push(len);
    total += len;
  }
  return { points: points, segLens: segLens, total: total };
}

// Return {x,y,done,angle} for a creep that has travelled `d` px along path.
function pointAtDistance(path, d) {
  const points = path.points, segLens = path.segLens;
  if (d <= 0) {
    const a = Math.atan2(points[1].y - points[0].y, points[1].x - points[0].x);
    return { x: points[0].x, y: points[0].y, done: false, angle: a };
  }
  if (d >= path.total) {
    const n = points.length - 1;
    const a = Math.atan2(points[n].y - points[n - 1].y, points[n].x - points[n - 1].x);
    return { x: points[n].x, y: points[n].y, done: true, angle: a };
  }
  let acc = 0;
  for (let i = 0; i < segLens.length; i++) {
    if (acc + segLens[i] >= d) {
      const t = (d - acc) / segLens[i];
      const a = points[i], b = points[i + 1];
      return {
        x: a.x + (b.x - a.x) * t,
        y: a.y + (b.y - a.y) * t,
        done: false,
        angle: Math.atan2(b.y - a.y, b.x - a.x)
      };
    }
    acc += segLens[i];
  }
  const n = points.length - 1;
  return { x: points[n].x, y: points[n].y, done: true, angle: 0 };
}

// Tower definitions. Each tier is a full stat set. `up` is the gold cost to
// reach that tier from the previous one (tier 1 has no up cost).
const TOWER_TYPES = {
  rapid: {
    name: '速射炮', cost: 55, color: '#4de2e7', priorityDefault: 'first',
    tiers: [
      { dmg: 5,  range: 96,  rate: 5.0, pierce: 0, splash: 0, slow: 0, slowDur: 0, pspeed: 520, up: 0 },
      { dmg: 9,  range: 112, rate: 6.5, pierce: 1, splash: 0, slow: 0, slowDur: 0, pspeed: 560, up: 55 },
      { dmg: 15, range: 128, rate: 8.2, pierce: 2, splash: 0, slow: 0, slowDur: 0, pspeed: 600, up: 100 }
    ]
  },
  cannon: {
    name: '榴弹炮', cost: 90, color: '#ffb43f', priorityDefault: 'first',
    tiers: [
      { dmg: 26, range: 108, rate: 0.9,  pierce: 3, splash: 44, slow: 0, slowDur: 0, pspeed: 300, up: 0 },
      { dmg: 46, range: 120, rate: 1.05, pierce: 5, splash: 54, slow: 0, slowDur: 0, pspeed: 320, up: 90 },
      { dmg: 78, range: 136, rate: 1.25, pierce: 8, splash: 66, slow: 0, slowDur: 0, pspeed: 340, up: 155 }
    ]
  },
  frost: {
    name: '冰冻塔', cost: 70, color: '#91c3ff', priorityDefault: 'first',
    tiers: [
      { dmg: 3,  range: 100, rate: 1.6, pierce: 0, splash: 32, slow: 0.35, slowDur: 1.4, pspeed: 360, up: 0 },
      { dmg: 6,  range: 116, rate: 1.8, pierce: 0, splash: 42, slow: 0.46, slowDur: 1.7, pspeed: 380, up: 70 },
      { dmg: 11, range: 132, rate: 2.0, pierce: 0, splash: 56, slow: 0.58, slowDur: 2.0, pspeed: 400, up: 125 }
    ]
  },
  sniper: {
    name: '轨道炮', cost: 110, color: '#e0a4ff', priorityDefault: 'strongest',
    tiers: [
      { dmg: 62,  range: 232, rate: 0.55, pierce: 8,  splash: 0, slow: 0, slowDur: 0, pspeed: 900,  up: 0 },
      { dmg: 118, range: 262, rate: 0.68, pierce: 15, splash: 0, slow: 0, slowDur: 0, pspeed: 1000, up: 110 },
      { dmg: 210, range: 300, rate: 0.82, pierce: 26, splash: 0, slow: 0, slowDur: 0, pspeed: 1150, up: 195 }
    ]
  }
};

/* ------------------------------------------------------------------ */
/* Economy                                                             */
/* ------------------------------------------------------------------ */

// Total gold invested in a tower at a given tier (for sell refunds).
function totalInvested(towerType, tierIndex) {
  const def = TOWER_TYPES[towerType];
  let sum = def.cost;
  for (let i = 1; i <= tierIndex; i++) sum += def.tiers[i].up;
  return sum;
}

function sellValue(towerType, tierIndex) {
  return Math.floor(totalInvested(towerType, tierIndex) * 0.6);
}

// Flat armor reduction, partially bypassed by pierce. Always >= 1 damage.
function effectiveDamage(raw, armor, pierce) {
  const reduction = Math.max(0, armor - (pierce || 0));
  return Math.max(1, Math.round(raw - reduction));
}

// Flat list of {type, at} spawn events (seconds from wave start) for the sim.
function expandWave(wave) {
  const groups = generateWave(wave);
  const events = [];
  for (const g of groups) {
    for (let i = 0; i < g.count; i++) {
      events.push({ type: g.type, at: g.delay + i * g.gap });
    }
  }
  events.sort(function (a, b) { return a.at - b.at; });
  return events;
}

// Human-readable summary of a wave for the preview UI.
function wavePreview(wave) {
  const groups = generateWave(wave);
  const counts = {};
  for (const g of groups) counts[g.type] = (counts[g.type] || 0) + g.count;
  return counts;
}

/* ------------------------------------------------------------------ */
/* Targeting helper (pure)                                             */
/* ------------------------------------------------------------------ */

// Given candidate creeps in range, pick one by priority mode.
// creeps: [{dist, progress, hp}] where dist = px from tower.
function pickTarget(creeps, mode) {
  if (creeps.length === 0) return -1;
  let best = 0;
  for (let i = 1; i < creeps.length; i++) {
    const c = creeps[i], b = creeps[best];
    if (mode === 'strongest') { if (c.hp > b.hp) best = i; }
    else if (mode === 'closest') { if (c.dist < b.dist) best = i; }
    else if (mode === 'last') { if (c.progress < b.progress) best = i; }
    else { if (c.progress > b.progress) best = i; } // 'first' = furthest along
  }
  return best;
}

// Coordinates in the 960 × 600 sea chart. Round each corner using a
// quadratic arc so the route, range tests and wake animation agree.
const harbor = [[-20,150],[277,150],[277,427],[555,427],[555,153],[783,153],[783,380],[904,380]];
const berths = [[167,234],[185,359],[366,231],[448,338],[647,240],[690,365],[433,515],[865,248],[417,85]];
function channel(points) {
  const result = [points[0]];
  for (let i=1;i<points.length-1;i++) {
    const b=points[i];
    const side=p=>b.map((v,k)=>v+42*Math.sign(p[k]-v));
    const a=side(points[i-1]), c=side(points[i+1]);
    for(let n=0;n<=10;n++){
      const t=n/10, u=1-t;
      result.push(b.map((v,k)=>u*u*a[k]+2*u*t*v+t*t*c[k]));
    }
  }
  result.push(points.at(-1));
  return buildPath(result.map(p=>p.map(x=>x-.5)),1);
}
const lane=channel(harbor);
const fleets=[
  ['前哨试探',['normal',8,.92,0]],
  ['快艇突袭',['normal',5,1.15,0],['fast',9,.46,3.8]],
  ['铁甲先遣',['armored',6,1.6,0],['normal',8,.64,3]],
  ['前后夹击',['fast',9,.45,0],['armored',5,1.2,3],['fast',10,.38,9]],
  ['旗舰压境',['armored',4,1.2,0],['boss',1,1,3],['fast',10,.48,7]]
];
function generateWave(n) {
  return fleets[n-1].slice(1).map(([type,count,gap,delay])=>({type,count,gap,delay}));
}
const ships={
  normal:{name:'巡逻艇', hp:46, speed:106, armor:0, reward:6, hit:1},
  fast:{name:'快艇', hp:32, speed:182, armor:0, reward:4, hit:1},
  armored:{name:'装甲舰', hp:128, speed:83, armor:7, reward:9, hit:2},
  boss:{name:'旗舰', hp:1500, speed:63, armor:11, reward:45, hit:6}
};
const stats=t=>TOWER_TYPES[t.type].tiers[t.level];
const radius=t=>stats(t).range*1.5;
const gap=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const HZ=60;
class Defense {
  constructor(){
    this.gold=155; this.hp=6; this.wave=1; this.phase='prep';
    this.towers=berths.map(()=>null); this.units=[]; this.tick=0;
    this.loan=null; this.kills=0; this.leaks=0; this.records=[]; this.log=[];
    this.effect=()=>{};
  }
  note(event){
    this.log.push({wave:this.wave,seconds:this.tick/HZ,event,gold:this.gold,hp:this.hp});
  }
  get open(){return this.phase==='prep'||this.phase==='fight'}
  get frozen(){return !!this.loan?.late}
  get canBorrow(){return this.phase==='prep' && this.wave<fleets.length && !this.loan}
  borrow(){
    if(!this.canBorrow)return false;
    this.loan={due:this.wave+1,late:false};
    this.gold+=100; this.note('借入 100');
    return true;
  }
  credit(amount){
    this.gold+=amount;
    if(this.frozen && this.gold>=120){
      this.gold-=120; this.loan=null; this.note('还清 120');
      this.effect('message','已还款 120，解除建造限制');
    }
  }
  build(i,type){
    const def=TOWER_TYPES[type];
    if(!this.open||this.frozen||!berths[i]||this.towers[i]||!def?.tiers||this.gold<def.cost)return false;
    const [x,y]=berths[i];
    this.gold-=def.cost;
    this.towers[i]={x,y,i,type,level:0,wait:0,cycle:0,angle:-.55,damage:0};
    this.note(`建造 ${i+1} 号${def.name}`);
    return true;
  }
  upgrade(i){
    const t=this.towers[i];
    if(!this.open||!t||t.cycle||t.level===2||this.frozen)return false;
    const cost=TOWER_TYPES[t.type].tiers[t.level+1].up;
    if(this.gold<cost)return false;
    this.gold-=cost; t.level++; this.note(`升级 ${i+1} 号塔`);
    return true;
  }
  sell(i){
    const t=this.towers[i];
    if(!this.open||!t||t.cycle)return false;
    this.towers[i]=null;
    this.credit(sellValue(t.type,t.level)); this.note(`出售 ${i+1} 号塔`);
    return true;
  }
  boost(i){
    const t=this.towers[i];
    if(this.phase!=='fight'||!t||t.cycle)return false;
    t.cycle=20*HZ; t.wait*=.5;
    this.note(`过载 ${i+1} 号塔`);
    return true;
  }
  start(){
    if(this.phase!=='prep')return false;
    this.phase='fight'; this.tick=0; this.schedule=expandWave(this.wave);
    this.note('开战'); return true;
  }
  bonus(wave){return 65+wave*3;}
  finish(lost){
    if(!lost){
      this.credit(this.bonus(this.wave));
      if(this.loan && this.wave>=this.loan.due && !this.frozen){
        this.loan.late=true; this.credit(0);
        if(this.frozen){this.note('逾期');this.effect('message','还款不足，暂时无法建造或升级');}
      }
    }
    this.records.push({wave:this.wave,hp:this.hp,gold:this.gold,due:this.loan?120:0,
      late:this.frozen,kills:this.kills,leaks:this.leaks,seconds:+(this.tick/HZ).toFixed(2)});
    if(lost||this.wave===fleets.length){
      this.phase=lost?'lost':'won'; this.note(lost?'失守':'守住港口');
    }else{
      this.wave++; this.phase='prep';
    }
  }
  fire(t){
    const s=stats(t), def=TOWER_TYPES[t.type];
    const targets=this.units.filter(u=>u.hp>0 && u.x>0 && gap(t,u)<=radius(t));
    if(!targets.length)return;
    const aim=targets[pickTarget(targets,def.priorityDefault)];
    t.angle=Math.atan2(aim.y-t.y,aim.x-t.x);
    t.wait+=HZ/s.rate/(t.cycle>12*HZ?2:1);
    this.effect('shot',t,aim);
    for(const u of this.units){
      if(u.hp<=0 || (u!==aim && (!s.splash || gap(u,aim)>s.splash*1.45)))continue;
      const damage=effectiveDamage(s.dmg,u.armor,s.pierce);
      t.damage+=Math.min(u.hp,damage); u.hp-=damage;
      if(s.slow && (s.slow>=u.slow || !u.chill)){
        u.chill=Math.round(s.slowDur*HZ); u.slow=s.slow;
      }
      if(u.hp<=0){this.credit(u.reward); this.kills++; this.effect('kill',u);}
    }
  }
  step(){
    if(this.phase!=='fight')return;
    while(this.schedule.length && this.schedule[0].at*HZ<=this.tick){
      const type=this.schedule.shift().type, ship=ships[type];
      const hp=Math.round(ship.hp*Math.pow(1.13,this.wave-1));
      this.units.push({...ship,type,hp,max:hp,progress:0,chill:0,slow:0});
    }
    for(const u of this.units){
      u.progress+=u.speed*(u.chill?1-u.slow:1)/HZ;
      if(u.chill)u.chill--;
      Object.assign(u,pointAtDistance(lane,u.progress));
      if(u.done){
        this.hp=Math.max(0,this.hp-u.hit);this.leaks++;this.effect('leak',u);
        if(!this.hp){this.finish(true);return;}
      }
    }
    this.units=this.units.filter(u=>!u.done);
    for(const t of this.towers){
      if(!t)continue;
      if(t.wait>0)t.wait--;
      if(t.wait<=0 && (!t.cycle||t.cycle>12*HZ))this.fire(t);
      if(t.cycle)t.cycle--;
    }
    this.units=this.units.filter(u=>u.hp>0);
    this.tick++;
    if(!this.units.length&&!this.schedule.length)this.finish(false);
  }
}
if(typeof module!=='undefined')module.exports={Defense,berths,TOWER_TYPES,HZ,ships,lane};




