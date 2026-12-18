const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(__dirname+'/../fortress-game-ui.js','utf8');
const start=source.indexOf('  const ARENA_KEY =');
const code=source.slice(start,source.indexOf('  /* =========================================================================\n     AVVIO',start));
const saved=new Map(),root={hidden:false,innerHTML:'',addEventListener(){}};
const bal={a0:50,a1:0};
const walletApi={getBalance:id=>bal[id]||0,spend(id,n){if((bal[id]||0)<n)return false;bal[id]-=n;return true;}};
const ctx={localStorage:{getItem:k=>saved.get(k)||null,setItem:(k,v)=>saved.set(k,String(v)),removeItem:k=>saved.delete(k)},
 ARMI:[],MAX_PLAYERS:10,CHARACTERS:Array.from({length:10},(_,i)=>({id:'a'+i,name:'Eroe '+i,image:`img/a${i}.webp`})),
 setupPlayers:Array.from({length:4},(_,i)=>({id:'p'+i,name:'P'+i,avatarId:'a'+i,present:true})),setupCount:4,
 defaultSetupPlayers:()=>Array.from({length:10},(_,i)=>({id:'p'+i,name:'P'+i,avatarId:'a'+i,present:i<4})),
 weaponsApi:{},imgTag:()=>'',escapeHtml:String,renderSetup(){},playSfx(){},walletApi,
 document:{createElement(){return root},body:{appendChild(){}}},$(){return null},Math};
vm.createContext(ctx);vm.runInContext(code,ctx);
const run=s=>vm.runInContext(s,ctx);
const html=()=>root.innerHTML;
const setup=(extra='')=>run(`arenaLoadRoster();arenaNewTournament();arena.exchange=2;arena.players.forEach(p=>{p.hp=100;p.shield=40;p.maxHp=100;p.skill=null;p.boost=false});arena.stage="ready";${extra}renderArena()`);

// 1) Il negozio compare tra i combattenti in "ready" con i 4 oggetti, chiuso di default.
bal.a0=50;bal.a1=0;
setup();
assert.ok(html().includes('<details class="fa-arena-damage-guide fa-arena-shop"'));
assert.ok(!/fa-arena-shop"\s+open/.test(html()),'negozio chiuso di default');
for(const id of ['potion-small','potion-large','shield','dice','hp-boost','shield-boost','weapon-boost','triple-dice']) assert.ok(html().includes(`data-item="${id}"`),'manca '+id);
// 2) Il portafoglio appare nella scheda giocatore.
assert.ok(html().includes('Portafoglio: <strong>50€</strong>'));

// 3) Pozione piccola: scala 10€ e cura 40 HP (fino al massimo).
setup('arena.players[0].hp=70;');
run('arenaBuyItem(arena.players[0].id,"potion-small")');
assert.equal(bal.a0,40);
assert.equal(run('arena.players[0].hp'),100,'cura limitata al max');

// 4) Saldo insufficiente: niente acquisto né cura.
bal.a0=5; setup('arena.players[0].hp=50;');
run('arenaBuyItem(arena.players[0].id,"potion-small")');
assert.equal(bal.a0,5);assert.equal(run('arena.players[0].hp'),50);
assert.ok(html().includes('Soldi insufficienti'));

// 5) Pozione a HP pieni: bloccata senza spendere.
bal.a0=50; setup('arena.players[0].hp=100;');
run('arenaBuyItem(arena.players[0].id,"potion-large")');
assert.equal(bal.a0,50);

// 6) Scudo: +30 e costa 8€.
bal.a0=50; setup('arena.players[0].shield=10;');
run('arenaBuyItem(arena.players[0].id,"shield")');
assert.equal(bal.a0,42);assert.equal(run('arena.players[0].shield'),40);

// 7) Dado in più: imposta il boost, che il prossimo attacco consuma; non si ricompra due volte.
bal.a0=50; setup();
run('arenaBuyItem(arena.players[0].id,"dice")');
assert.equal(run('arena.players[0].boost'),true);assert.equal(bal.a0,35);
run('arenaBuyItem(arena.players[0].id,"dice")');
assert.equal(bal.a0,35,'il dado non si compra due volte');

// 8) Fuori dal tabellone "ready" non si compra nulla.
bal.a0=50; setup(); run('arena.stage="attack";arenaBuyItem(arena.players[0].id,"shield")');
assert.equal(bal.a0,50);

// 9) Il motore puro scala solo con saldo sufficiente.
const core=require('../engine/fortress-skins-core.js');
let st=core.addMoney(core.defaultState(),'a0',20);
assert.equal(core.getBalance(core.spendMoney(st,'a0',15),'a0'),5);
assert.equal(core.spendMoney(st,'a0',25),st,'spesa oltre il saldo: stato invariato');
assert.equal(core.spendMoney(st,'a0',0),st);

// 10) Potenziamenti per tutto il torneo: +50% HP / scudo (50€), arma +50% (100€), 3 dadi sempre (200€).
bal.a0=500; setup();
run('arenaBuyItem(arena.players[0].id,"hp-boost")');
assert.equal(bal.a0,450);assert.equal(run('arena.players[0].maxHp'),150);assert.equal(run('arena.players[0].hp'),150);
run('arenaBuyItem(arena.players[0].id,"hp-boost")');assert.equal(bal.a0,450,'HP boost una volta sola');
run('arenaBuyItem(arena.players[0].id,"shield-boost")');
assert.equal(bal.a0,400);assert.equal(run('arena.players[0].maxShield'),60);assert.equal(run('arena.players[0].shield'),60);
run('arenaBuyItem(arena.players[0].id,"shield-boost")');assert.equal(bal.a0,400);
run('arenaBuyItem(arena.players[0].id,"weapon-boost")');assert.equal(bal.a0,400,'senza arma non si compra');
run('arena.players[0].giftWeapon={id:"x",name:"Arma",rarity:"rara"};');
const base=run('arenaGiftBonus(arena.players[0])');
if(base>0){
  run('arenaBuyItem(arena.players[0].id,"weapon-boost")');
  assert.equal(bal.a0,300);
  assert.equal(run('arenaBonusParts(arena.players[0],[3,3],true)[0].value'),Math.round(base*1.5));
}
assert.equal(run('arenaSkillDice(arena.players[0],true)'),2);
run('arenaBuyItem(arena.players[0].id,"triple-dice")');
const left=bal.a0;
assert.equal(run('arenaSkillDice(arena.players[0],true)'),3);assert.equal(run('arenaSkillDice(arena.players[0],false)'),2,'in difesa restano 2');
run('arena.players[0].boost=false;');assert.equal(run('arenaSkillDice(arena.players[0],true)'),3,'3 dadi anche dopo un attacco');
run('arenaBuyItem(arena.players[0].id,"triple-dice")');assert.equal(bal.a0,left,'3 dadi una volta sola');
// 3 dadi non costa se il saldo non basta
bal.a0=199; setup(); run('arenaBuyItem(arena.players[1].id,"triple-dice")'); 
run('arenaBuyItem(arena.players[0].id,"triple-dice")'); assert.equal(bal.a0,199);
// 11) Negozio compatto: un solo acquirente alla volta, schede oggetti/compagni, resta aperto dopo l'acquisto
bal.a0=500; setup();
run('arena.shopBuyer=arena.players[1].id;renderArena()');
assert.ok(html().includes(`data-player="${run('arena.players[1].id')}" data-item="hp-boost"`));
assert.ok(!html().includes(`data-player="${run('arena.players[0].id')}" data-item="hp-boost"`),'solo l\'acquirente scelto');
assert.ok(!html().includes('data-arena="buy-companion"'),'compagni in un\'altra scheda');
run('arenaShopUi.open=false;arena.shopBuyer=arena.players[0].id;arenaBuyItem(arena.players[0].id,"dice")');
assert.ok(/fa-arena-shop"\s+open/.test(html()),'dopo un acquisto il negozio resta aperto');
run('arena.exchange+=1;renderArena()');
assert.ok(!/fa-arena-shop"\s+open/.test(html()),'allo scontro dopo il negozio e\' di nuovo chiuso');
assert.ok(!/shopOpen/.test(run('JSON.stringify(arena)')),'lo stato aperto/chiuso non si salva');

// 12) Pozioni per i compagni: solo quelli comprati/vinti (bought), non le creature catturate.
bal.a0=100; setup('arena.players[0].pet={species:"gatto-fulminante",name:"Gatto",icon:"x",hp:20,maxHp:60,bought:true,attackBonus:2};arena.shopTab="pets";');
assert.ok(html().includes('data-item="pet-potion-small"'));
run('arenaBuyItem(arena.players[0].id,"pet-potion-small")');
assert.equal(bal.a0,90);assert.equal(run('arena.players[0].pet.hp'),60);
run('arenaBuyItem(arena.players[0].id,"pet-potion-large")');assert.equal(bal.a0,90,'compagno gia\' al massimo: nessuna spesa');
bal.a0=100; setup('arena.players[0].pet={species:"puma",name:"Puma",icon:"x",hp:10,maxHp:70,bought:false};arena.shopTab="pets";');
run('arenaBuyItem(arena.players[0].id,"pet-potion-small")');
assert.equal(bal.a0,100,'creatura catturata: niente pozioni');assert.equal(run('arena.players[0].pet.hp'),10);
bal.a0=100; setup('arena.players[0].pet={species:"gatto-fulminante",name:"Gatto",icon:"x",hp:0,maxHp:60,bought:true,attackBonus:2};');
run('arenaBuyItem(arena.players[0].id,"pet-potion-small")');assert.equal(bal.a0,100,'compagno esausto non si cura');
bal.a0=100; setup();run('arenaBuyItem(arena.players[0].id,"pet-potion-small")');assert.equal(bal.a0,100,'senza compagno niente');

console.log('V67: negozio arena (pozioni, scudo, dado) con saldo e prezzi OK');
