const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const core=require('../engine/fortress-skins-core.js');

// 1) Motore: il totale non cambia, i casi non validi lasciano tutto com'è.
let s=core.addMoney(core.addMoney(core.defaultState(),'duck',100),'cat',20);
const t=core.transferMoney(s,'duck','cat',30);
assert.equal(core.getBalance(t,'duck'),70);assert.equal(core.getBalance(t,'cat'),50);
assert.equal(core.totalBalance(t),core.totalBalance(s));
assert.equal(core.getBalance(s,'duck'),100,'lo stato di partenza non si modifica');
for(const bad of [[ 'duck','cat',101],['duck','cat',0],['duck','cat',-5],['duck','cat',2.5],['duck','cat','abc'],['duck','duck',10],['','cat',10],['duck','',10],['ghost','cat',1]]){
  assert.equal(core.transferMoney(s,...bad),s,JSON.stringify(bad));
}
assert.equal(core.getBalance(core.transferMoney(s,'duck','nuovo',100),'duck'),0);
assert.equal(core.getBalance(core.transferMoney(s,'duck','nuovo',100),'nuovo'),100);

// 2) Arena.
const source=fs.readFileSync(__dirname+'/../fortress-game-ui.js','utf8');
const start=source.indexOf('  const ARENA_KEY =');
const code=source.slice(start,source.indexOf('  /* =========================================================================\n     AVVIO',start));
const saved=new Map(),root={hidden:false,innerHTML:'',addEventListener(){}};
let wallet=core.defaultState();
const walletApi={getBalance:id=>core.getBalance(wallet,id),
 addMoney(id,n){wallet=core.addMoney(wallet,id,n);return core.getBalance(wallet,id);},
 spend(id,n){const next=core.spendMoney(wallet,id,n);if(next===wallet)return false;wallet=next;return true;},
 transfer(a,b,n){const next=core.transferMoney(wallet,a,b,n);if(next===wallet)return false;wallet=next;return true;}};
const ctx={localStorage:{getItem:k=>saved.get(k)||null,setItem:(k,v)=>saved.set(k,String(v)),removeItem:k=>saved.delete(k)},
 ARMI:[],MAX_PLAYERS:10,CHARACTERS:Array.from({length:10},(_,i)=>({id:'a'+i,name:'Eroe '+i})),
 setupPlayers:Array.from({length:3},(_,i)=>({id:'p'+i,name:'P'+i,avatarId:'a'+i,present:true})),setupCount:3,
 defaultSetupPlayers:()=>Array.from({length:10},(_,i)=>({id:'p'+i,name:'P'+i,avatarId:'a'+i,present:i<3})),
 walletApi,skinsCoreApi:core,
 weaponsApi:{},imgTag:()=>'',escapeHtml:String,renderSetup(){},playSfx(){},document:{createElement(){return root},body:{appendChild(){}}},$(){return null},Math};
vm.createContext(ctx);vm.runInContext(code,ctx);
const run=x=>vm.runInContext(x,ctx);
const html=()=>root.innerHTML;
run('arenaLoadRoster();arenaNewTournament();arena.stage="ready";renderArena()');
wallet=core.addMoney(wallet,'a0',50);
run('renderArena()');

// Il pannello c'è solo tra uno scontro e l'altro.
assert.ok(html().includes('id="fa-donate-from"')&&html().includes('data-arena="donate"'));
assert.ok(html().includes('P0 · 50€')&&html().includes('P1 · 0€'));

// Dono riuscito: i soldi passano, il totale resta, c'è il messaggio.
run('arenaDonate("p0","p1",20)');
assert.equal(core.getBalance(wallet,'a0'),30);assert.equal(core.getBalance(wallet,'a1'),20);
assert.equal(core.totalBalance(wallet),50);
assert.ok(html().includes('P0 ha donato 20€ a P1'));
assert.equal(run('arena.donated.p0'),20);

// Dono rifiutato: nessun soldo si muove e il motivo è chiaro.
for(const [args,msg] of [['"p0","p1",31','ha solo 30€'],['"p0","p0",5','due giocatori diversi'],['"p0","p1",0','importo intero'],['"p0","p1",2.5','importo intero'],['"p0","nessuno",5','due giocatori diversi']]){
  run(`arenaDonate(${args})`);
  assert.ok(html().includes(msg),msg);
  assert.equal(core.getBalance(wallet,'a0'),30);assert.equal(core.getBalance(wallet,'a1'),20);
}

// Chi è stato eliminato può ancora ricevere e donare.
run('arena.players[1].hp=0');
run('arenaDonate("p0","p1",10)');
assert.equal(core.getBalance(wallet,'a1'),30);
run('arenaDonate("p1","p2",30)');
assert.equal(core.getBalance(wallet,'a1'),0);assert.equal(core.getBalance(wallet,'a2'),30);

// Chi non gioca oggi (p3..p9 nella lista) può ricevere: il portafoglio è del suo personaggio.
run('arena.stage="ready";renderArena()');
assert.ok(html().includes('P5 · 0€ (non gioca oggi)'));
wallet=core.addMoney(wallet,'a2',10);
run('arenaDonate("p2","p5",10)');
assert.equal(core.getBalance(wallet,'a5'),10);assert.equal(core.getBalance(wallet,'a2'),30);
assert.ok(html().includes('P2 ha donato 10€ a P5'));
// ...ma non può donare lui (non è nel torneo), e i nomi sconosciuti restano rifiutati.
run('arenaDonate("p5","p0",5)');
assert.equal(core.getBalance(wallet,'a5'),10);
run('arenaDonate("p2","zzz",5)');
assert.ok(html().includes('due giocatori diversi'));
assert.equal(core.totalBalance(wallet),60);

// Si dona solo tra gli scontri, e il messaggio sparisce al combattimento successivo.
run('arena.stage="attack"');
assert.equal(run('arenaDonate("p0","p2",5)'),null);
assert.equal(core.getBalance(wallet,'a0'),20);
run('arena.stage="ready";arena.players[1].hp=100;arenaChoosePair()');
assert.equal(run('arena.donateNotice'),null);

// Il campione vede i doni del torneo.
run('arena.stage="ready";arena.players[1].hp=0;arena.players[2].hp=0;arenaWinnerStage();renderArena()');
assert.ok(html().includes('Doni del torneo')&&html().includes('P0 30€'));
console.log('V71: dono di soldi tra i giocatori, totale invariato, rifiuti chiari OK');
