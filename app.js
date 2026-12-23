'use strict';
const $=id=>document.getElementById(id);
const types=Object.keys(TOWER_TYPES);
const hints={rapid:'连续射击，拦截快艇',cannon:'范围爆破，对付密集船队',frost:'范围减速，延长集火时间',sniper:'远程穿甲，优先攻击高血量目标'};
let g,armed,selected,hover=-1,paused=false,speed=1,fx=[],clock=0,carry=0,previous=performance.now();
let sound=false,audio,hideTimer;
const padButtons=[],options={};
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const icon=path=>`<svg viewBox="0 0 24 24"><path d="${path}"/></svg>`;
function soundIcon(){
  $('sound').innerHTML=icon('M3 9h4l5-4v14l-5-4H3Z'+(sound?'M16 8Q20 12 16 16M19 5Q25 12 19 19':'M16 10l5 5m0-5-5 5'));
  $('sound').title=sound?'关闭音效':'开启音效';
  $('sound').setAttribute('aria-label',$('sound').title);
}
function tone(freq,duration=.08){
  if(!sound||!audio)return;
  const osc=audio.createOscillator(),gain=audio.createGain();
  osc.frequency.value=freq;osc.type='triangle';gain.gain.value=.065;
  gain.gain.exponentialRampToValueAtTime(.0001,audio.currentTime+duration);
  osc.connect(gain);gain.connect(audio.destination);osc.start();osc.stop(audio.currentTime+duration);
}
function toast(msg){
  clearTimeout(hideTimer);$('toast').textContent=msg;
  hideTimer=setTimeout(()=>$('toast').textContent='',2400);
}
function effect(kind,a,b){
  if(kind==='message')return toast(a);
  if(kind==='shot'){
    fx.push({kind,x:b.x,y:b.y,type:a.type,x0:a.x+Math.cos(a.angle)*20,y0:a.y+Math.sin(a.angle)*20,
      splash:stats(a).splash*1.45,left:1,life:stats(a).splash ? .2 : .12});
    tone(a.type==='cannon'?96:305,.045);
  }else{
    fx.push({kind,x:Math.min(a.x,896),y:a.y,text:kind==='kill'?`+${a.reward}`:`−${a.hit}`,left:1,life:.65});
    tone(kind==='kill'?680:115,.16);
  }
}
function restart(){
  g=new Defense();g.effect=effect;armed=null;selected=-1;hover=-1;fx=[];paused=false;
  carry=clock=0;speed=1;toast('');update();
}
function modal(title,body,buttons){
  $('heading').textContent=title;$('detail').innerHTML=body;
  $('actions').replaceChildren();
  buttons.forEach(([text,callback],index)=>{
    const b=document.createElement('button');b.textContent=text;
    if(index===buttons.length-1)b.className='gold';
    b.onclick=()=>{$('panel').close();if(callback)callback();};
    $('actions').append(b);
  });
  $('panel').showModal();
}
function choose(type){
  if(!g.open||paused)return;
  const target=selected;
  if(target>=0&&!g.towers[target]){armed=type;return onPad(target);}
  selected=-1;armed=armed===type?null:type;update();
}
function onPad(i){
  if(!g.open||paused)return;
  if(!g.towers[i]&&armed){
    if(!g.build(i,armed)){toast(g.frozen?'还清欠款后才能建造':'金币不足，可在部署期申请贷款');return;}
    tone(540);selected=i;
  }else selected=i===selected?-1:i;
  armed=null;update();
}
function menu(){
  berths.forEach(([x,y],i)=>{
    const b=document.createElement('button');
    b.style.left=x/960*100+'%';b.style.top=y/600*100+'%';b.id=`pad${i+1}`;
    b.onpointerenter=()=>hover=i;b.onpointerleave=()=>hover=-1;
    b.onclick=()=>onPad(i);padButtons.push(b);$('pads').append(b);
  });
  types.forEach(type=>{
    const b=document.createElement('button'),def=TOWER_TYPES[type];
    b.id=type;b.title=hints[type];b.innerHTML=`<canvas width="112" height="112"></canvas><b>${def.name}</b><span class="price"><i></i>${def.cost}</span>`;
    turret(b.firstChild.getContext('2d'),type,52,60,-.65,1.56);
    b.onclick=()=>choose(type);options[type]=b;$('shop').append(b);
  });
}
function context(){
  const t=g.towers[selected];
  if(!t){
    const heading=armed?TOWER_TYPES[armed].name:selected>=0?`${selected+1} 号炮位`:
      g.phase==='fight'?'点击防御塔可启动过载':g.wave===1?'在海峡转弯处布防':`第 ${g.wave-1} 波已清除`;
    const help=armed?hints[armed]+'。点击地图上的 ＋ 建造。':selected>=0?'选择右侧或下方的防御塔即可建造。':
      g.phase==='fight'?'攻速翻倍 8 秒，随后停机 12 秒。':g.wave===1?'先在 3 号位造速射炮，再在 4 号位造榴弹炮。':
      ['','','快艇速度高，可在敌人进入射程时过载速射炮。','装甲舰抵挡小伤害，升级榴弹炮或建造轨道炮。','快艇分两批到达，给后半段留些火力。','旗舰抵港会扣除 6 点耐久，优先升级轨道炮。'][g.wave];
    return `<div><b>${heading}</b><small>${help}</small></div><div class="spacer"></div>`+
      (armed||selected>=0?'<button data-do="cancel">取消</button>':
      (g.wave===1&&g.phase==='prep'&&!g.towers.some(Boolean)?'<button data-do="quick" class="accent">推荐布防 · 145</button>':''));
  }
  const def=TOWER_TYPES[t.type],up=def.tiers[t.level+1],active=t.cycle>12*HZ;
  const text=t.cycle?`${active?'过载':'停机'} ${Math.ceil(t.cycle/HZ-(active?12:0))}s`:'启动过载';
  const lock=paused||t.cycle>0;
  return `<div class="inspect"><b>${selected+1} 号 ${def.name}　Lv.${t.level+1}</b><small>${t.cycle?'计时跨波保留，部署期暂停':`伤害 ${stats(t).dmg}　射程 ${Math.round(radius(t))}　累计 <span id="damage"></span>`}</small></div>
    <div class="spacer"></div>
    <button data-do="boost" class="accent" ${lock||g.phase!=='fight'?'disabled':''}>${text}</button>
    <button data-do="upgrade" ${lock||!up||g.gold<up.up||g.frozen?'disabled':''}>${up?'升级 '+up.up:'已满级'}</button>
    <button data-do="sell" ${lock?'disabled':''}>出售 +${sellValue(t.type,t.level)}</button>
    <button data-do="cancel" aria-label="取消选择">×</button>`;
}
$('context').onclick=e=>{
  if(paused||!g.open)return;
  const act=e.target.closest('button')?.dataset.do;
  if(act==='quick'&&g.gold>=145&&!g.towers.some(Boolean)&&!g.frozen){
    g.build(2,'rapid');g.build(3,'cannon');tone(490);toast('已建造 3 号速射炮和 4 号榴弹炮');
  }
  if(act==='cancel'){selected=-1;armed=null;}
  if(act==='boost'&&g.boost(selected)){tone(750);toast('攻速翻倍 8 秒，随后停机 12 秒');}
  if(act==='upgrade'&&g.upgrade(selected))tone(635);
  if(act==='sell'){
    const i=selected;
    modal('出售这座塔？',`<p>回收 ${sellValue(g.towers[i].type,g.towers[i].level)} 金，炮位变为空地。</p>`,[['取消'],['确认出售',()=>{if(g.sell(i)){selected=-1;update();}}]]);
  }
  update();
};
function html(id,markup){
  const el=$(id);
  if(el.cached!==markup){el.cached=markup;el.innerHTML=markup;}
}
function text(id,str){const el=$(id);if(el.textContent!==String(str))el.textContent=str;}
function update(){
  const battle=g.phase==='fight';
  text('money',g.gold);text('hp',g.hp);text('number','0'+g.wave);text('speed',speed+'×');
  text('phase',!g.open?'已结束':battle?paused?'已暂停':'交战中':'部署中');
  text('mission',fleets[g.wave-1][0]);
  html('progress',fleets.map((_,i)=>`<span class="${i+1===g.wave?'now':i<g.wave?'on':''}"></span>`).join(''));
  html('incoming',Object.entries(wavePreview(g.wave)).map(([k,n])=>`<span style="--ship:${shipColors[k]}">${ships[k].name} ×${n}</span>`).join(''));
  text('preview',battle?'本波敌军':'来袭预报');
  text('launch',battle?`剩余 ${g.schedule.length+g.units.length} 艘`:(g.open?`▶　开始第 ${g.wave} 波`:'查看战报'));
  $('launch').disabled=battle;$('pause').disabled=!battle;$('resume').hidden=!paused;
  html('pause',icon(paused?'M7 4L20 12 7 20Z':'M8 5V19M16 5V19'));
  $('pause').setAttribute('aria-label',paused?'继续':'暂停');
  padButtons.forEach((b,i)=>{
    const name=`${i+1} 号${g.towers[i]?TOWER_TYPES[g.towers[i].type].name:'炮位'}`;
    if(b.title!==name){b.title=name;b.setAttribute('aria-label',name);}
    b.disabled=paused||!g.open;
  });
  types.forEach(k=>{
    const b=options[k];
    b.disabled=!g.open||paused||g.frozen||g.gold<TOWER_TYPES[k].cost;
    b.classList.toggle('active',armed===k);
  });
  const l=g.loan;
  text('debt',g.frozen?'已逾期':l?'待还 120 金':g.wave===5?'末波停贷':'无负债');
  text('terms',g.frozen?'暂停建造和升级，攒够 120 金自动还款。':l?`第 ${l.due} 波结束自动还款，余额不足将限制建造。`:
    g.wave===5?'剩余波次不足两波，停止发放新贷款。':'借 100 金，两波后还 120 金。逾期限制建造。');
  text('borrow',l?g.frozen?`还差 ${120-g.gold} 金`:`第 ${l.due} 波结算`:battle?'部署期可借款':g.wave===5?'借款已关闭':'借入 100 金');
  $('borrow').disabled=!g.canBorrow;
  html('context',context());
  if($('damage'))text('damage',g.towers[selected].damage);
}
$('borrow').onclick=()=>{if(g.borrow()){tone(460);toast(`已到账 100 金，第 ${g.loan.due} 波末还款`);update();}};
function launch(){
  if(!g.open)return result();
  if(g.start()){armed=null;selected=-1;carry=0;toast('');tone(360,.3);update();}
}
$('launch').onclick=()=>g.phase==='prep'&&!g.towers.some(Boolean)?
  modal('防线尚未部署','<p>尚无防御塔。敌舰抵港会扣除耐久。</p>',[['返回建造'],['仍然开战',launch]]):launch();
$('speed').onclick=()=>{speed=speed===1?2:1;update();};
$('pause').onclick=$('resume').onclick=()=>{if(g.phase==='fight'){paused=!paused;update();}};
$('restart').onclick=()=>modal('重新开始？','<p>本局的布防、债务和战报会清空。</p>',[['继续本局'],['重新开始',restart]]);
$('sound').onclick=()=>{
  try{audio??=new AudioContext();audio.resume();sound=!sound;soundIcon();tone(650);}
  catch{toast('浏览器暂不支持音效');}
};
$('rules').onclick=()=>modal('暮湾海峡 · 作战规则',`
<p><b>守住港口</b>　敌舰从左向右沿虚线航行。守完五波且耐久大于零即获胜。普通船漏过扣 1 点，装甲舰扣 2 点，旗舰扣 6 点。</p>
<p><b>建造</b>　点选防御塔，再点地图上的加号。速射拦快艇，榴弹打船群，冰冻结合轨道炮压制装甲。选中已建塔可以升级或以总价 60% 出售。</p>
<p><b>贷款</b>　前四波部署期可借 100 金，同时只能有一笔。完成两波后先发清波奖励再扣 120 金。逾期暂停建造和升级，原塔继续开火，收入够时自动偿还。</p>
<p><b>过载</b>　交战时选塔启动，攻速翻倍 8 秒，再停机 12 秒。期间不能升级或出售。计时按战斗时间计算，跨波保留。</p>
<p>空格暂停，数字键 1–4 选塔，F 切换倍速。战报只在本机生成。</p>`,[['了解']]);
$('about').onclick=()=>modal('制作与许可',`<p>《临界防线》是一款 AI 辅助开发的网页塔防原型。暮湾海峡地图、美术、五波关卡、借款与过载规则为本作新增内容。</p>
<p>路径计算、防御塔数值和目标选择等逻辑改编自 Artin Bahmani 的 <a href="https://github.com/artinbahmani/tower-defense" target="_blank" rel="noopener">Tower Defense</a>，按 <a href="LICENSE" download>MIT 许可</a> 使用。</p>`,[['关闭']]);
function download(){
  const blob=new Blob([JSON.stringify({phase:g.phase,records:g.records,events:g.log},null,2)],{type:'application/json'});
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=`暮湾海峡-战报-${Date.now()}.json`;
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}
$('export').onclick=download;
function result(){
  modal(g.phase==='won'?'防守成功':'港口失守',`<p>击沉 ${g.kills} 艘　漏过 ${g.leaks} 艘　剩余耐久 ${g.hp} / 6</p>
  <table><thead><tr><th>波次</th><th>耐久</th><th>金币</th><th>欠款</th><th>用时</th></tr></thead><tbody>${g.records.map(r=>`<tr><td>${r.wave}</td><td>${r.hp}</td><td>${r.gold}</td><td>${r.due}</td><td>${Math.round(r.seconds)} 秒</td></tr>`).join('')}</tbody></table>
  <p>${g.hp?'已守住全部五波。试试减少借款或保持满耐久。':'试试把榴弹炮放在 4 号弯道，在第三波前升级。'}</p>`,[['导出战报',download],['再来一局',restart]]);
}
document.addEventListener('keydown',e=>{
  if($('panel').open||e.repeat||e.ctrlKey||e.altKey||e.metaKey)return;
  if(e.code==='Space'&&g.phase==='fight'&&!e.target.matches('button:focus-visible')){e.preventDefault();$('pause').click();}
  if(e.key.toLowerCase()==='f')$('speed').click();
  if(e.key==='Escape'){armed=null;selected=-1;update();}
  if(/^[1-4]$/.test(e.key))options[types[e.key-1]].click();
});
document.addEventListener('visibilitychange',()=>{
  if(document.hidden&&g.phase==='fight'){paused=true;update();}
});
function frame(stamp){
  const dt=Math.min(.12,(stamp-previous)/1000);previous=stamp;
  if(!paused&&!$('panel').open){
    if(!reduced)clock+=dt;
    if(g.phase==='fight'){
      carry+=dt*HZ*speed;
      while(carry>=1&&g.phase==='fight'){g.step();carry--;}
      if(g.phase!=='fight'){
        selected=-1;armed=null;
        if(!g.open){tone(g.hp?820:100,.5);result();}
        else if(!$('toast').textContent)toast(`第 ${g.wave-1} 波已守住，清波奖励 +${g.bonus(g.wave-1)} 金`);
      }
      update();
    }
    for(const f of fx)f.left-=dt/f.life;
    fx=fx.filter(f=>f.left>0);
  }
  render(g,clock,armed?hover:selected,armed,fx);
  requestAnimationFrame(frame);
}
menu();soundIcon();restart();requestAnimationFrame(frame);
