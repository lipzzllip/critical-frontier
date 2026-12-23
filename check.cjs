'use strict';
const assert=require('node:assert/strict');
const {Defense,HZ}=require('./engine.js');
let count=0;
function test(title,run){
  run(); count++;
  console.log('PASS',title);
}
function play(g,action){
  assert(g.start());
  while(g.phase==='fight'){
    if(action)action(g);
    g.step();
    assert(g.tick<60*HZ);
  }
}
function plan(boost,{base,borrow=true,frost=true}={}){
  const g=new Defense();
  if(base!==undefined)g.bonus=n=>base+3*n;
  assert(g.build(2,'rapid')&&g.build(3,'cannon'));
  if(borrow)assert(g.borrow()&&g.build(4,'sniper'));
  play(g);
  if(!borrow)assert(g.upgrade(2));
  play(g,board=>{
    if(board.tick===4*HZ)for(const number of boost)assert(board.boost(number-1));
  });
  if(g.open){
    g.upgrade(3);
    if(!borrow)g.build(4,'sniper');
    play(g);
  }
  if(g.open){g.upgrade(4);if(frost)g.build(5,'frost');play(g);}
  if(g.open){g.upgrade(4);play(g);}
  return g;
}
test('A1 部署期到账，拒绝重复贷款',()=>{
  const g=new Defense();assert(g.borrow());assert(!g.borrow());assert.equal(g.gold,255);assert.equal(g.loan.due,2);
});
test('A2 战斗期及最后一波拒贷',()=>{
  const g=new Defense();g.start();assert(!g.borrow());
  const last=new Defense();last.wave=5;assert(!last.borrow());
});
test('A3 两波之后扣款，含清波奖励且只扣一次',()=>{
  const g=plan([3]);assert.equal(g.records[0].due,120);
  assert.deepEqual(g.records.slice(0,2).map(r=>r.gold),[116,133]);
  assert.equal(g.loan,null);assert.equal(g.log.filter(r=>r.event==='还清 120').length,1);
});
test('A4 余额差一金时禁止建造和升级，收入到账后解锁',()=>{
  const g=new Defense();g.borrow();g.build(2,'rapid');g.wave=2;
  g.gold=119-g.bonus(2);g.finish(false);assert(g.frozen);assert.equal(g.gold,119);
  assert(!g.build(1,'rapid'));assert(!g.upgrade(2));assert(!g.borrow());
  g.credit(1);assert(!g.frozen);assert.equal(g.gold,0);g.credit(55);assert(g.build(1,'rapid'));
});
test('A5 欠款期间旧塔开火，击杀奖励可以结清',()=>{
  const g=new Defense();g.borrow();g.build(2,'rapid');g.build(3,'cannon');
  g.wave=2;g.gold=119-g.bonus(2);g.finish(false);assert(g.frozen);g.start();
  for(let i=0;i<20*HZ&&g.frozen;i++)g.step();
  assert(g.kills>0);assert.equal(g.loan,null);
});
test('B1 过载 8 秒后停机 12 秒，期间禁止升级、出售与再次过载',()=>{
  const g=new Defense();g.build(2,'rapid');assert(!g.boost(2));g.start();
  g.schedule=[{at:50,type:'normal'}];assert(g.boost(2));
  for(let i=0;i<20*HZ;i++){
    assert.equal(g.towers[2].cycle>12*HZ,i<8*HZ);
    assert(!g.upgrade(2));assert(!g.sell(2));assert(!g.boost(2));g.step();
  }
  assert.equal(g.towers[2].cycle,0);assert(g.upgrade(2));
});
test('B2 停机跨波保留，部署期不会消耗倒计时',()=>{
  const g=new Defense();g.build(2,'rapid');g.build(3,'cannon');
  play(g,s=>{if(s.tick===4*HZ)s.boost(2);});
  const left=g.towers[2].cycle;assert(left>0);
  g.step();assert.equal(g.towers[2].cycle,left);g.start();g.step();assert.equal(g.towers[2].cycle,left-1);
});
test('C1 无塔失守，结束后不可继续建塔',()=>{
  const g=new Defense();play(g);assert.equal(g.phase,'lost');assert(!g.build(1,'rapid'));assert(!g.start());
});
test('C2 禁止重复建造，满级封顶，出售按总投入的 60% 返还',()=>{
  const g=new Defense();g.borrow();assert(g.build(2,'rapid'));assert(!g.build(2,'rapid'));
  assert(g.upgrade(2)&&g.upgrade(2));assert(!g.upgrade(2));assert(g.sell(2));assert.equal(g.gold,171);
});
test('C3 固定策略对照，两版同操作，仅改变清波奖励',()=>{
  const old=plan([3],{base:15}),now=plan([3]);
  assert.equal(old.phase,'lost');assert.equal(old.records[1].gold,33);assert.equal(old.records.length,3);
  assert.equal(now.phase,'won');assert.equal(now.hp,6);assert.equal(now.kills,75);
});
test('C4 过载选择改变战果，无贷款也能通关',()=>{
  const none=plan([]),double=plan([4,5]),debtFree=plan([3],{borrow:false});
  assert.equal(none.hp,4);assert.equal(none.phase,'won');assert.equal(double.phase,'lost');
  assert.equal(double.records.length,3);assert.equal(debtFree.phase,'won');
});
for(const [title,g] of [['初版',plan([3],{base:15})],['当前版',plan([3])],['不开过载',plan([])],['双主炮过载',plan([4,5])],['无借款',plan([3],{borrow:false})]]){
  console.log(title,g.phase,g.records.map(r=>`${r.wave}波 ${r.hp}耐久 ${r.gold}金`).join(' / '));
}
console.log(`${count} 项测试通过`);

// 只在本地测试实例中修改奖励，保持线上关卡不变。
if(process.argv.includes('--balance')){
  const routes=[
    ['借款，3 号过载',[3],true],
    ['借款，不开过载',[],true],
    ['借款，4、5 号过载',[4,5],true],
    ['不借款，3 号过载',[3],false]
  ];
  for(const [label,boost,borrow] of routes){
    const wins=[];
    for(let base=15;base<=65;base++){
      if(plan(boost,{base,borrow}).phase==='won')wins.push(base);
    }
    console.log(label,'可通关的奖励基数',wins.join('、')||'无');
  }
  // 同一档奖励下单独改变是否建冰冻塔，观察末波升级预算。
  for(const [base,frost,gold,outcome] of [
    [51,true,251,'won'],[52,true,185,'lost'],[52,false,255,'won'],[65,true,237,'won']
  ]){
    const g=plan([3],{base,frost});
    assert.equal(g.records[3].gold,gold);
    assert.equal(g.phase,outcome);
    const built=g.towers[5]?.type==='frost';
    console.log(`基数 ${base}，${built?'已建':'未建'}冰冻塔，第五波前 ${gold} 金，${outcome==='won'?'通关':'失守'}`);
  }
}
