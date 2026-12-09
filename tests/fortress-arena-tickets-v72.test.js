const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(__dirname+'/../fortress-game-ui.js','utf8');
const start=source.indexOf('  const ARENA_KEY =');
const code=source.slice(start,source.indexOf('  /* =========================================================================\n     AVVIO',start));
const saved=new Map(),root={hidden:false,innerHTML:'',addEventListener(){}};
const awarded=[];
const lotteryApi={awardTournament(ids,champions){awarded.push([[...ids],[...(champions||[])]]);return true;},totalTickets:()=>0};
const ctx={localStorage:{getItem:k=>saved.get(k)||null,setItem:(k,v)=>saved.set(k,String(v)),removeItem:k=>saved.delete(k)},
 ARMI:[],MAX_PLAYERS:10,CHARACTERS:Array.from({length:10},(_,i)=>({id:'a'+i,name:'Eroe '+i})),
 setupPlayers:Array.from({length:3},(_,i)=>({id:'p'+i,name:'P'+i,avatarId:'a'+i,present:true})),setupCount:3,
 defaultSetupPlayers:()=>Array.from({length:10},(_,i)=>({id:'p'+i,name:'P'+i,avatarId:'a'+i,present:i<3})),
 lotteryApi,weaponsApi:{},imgTag:()=>'',escapeHtml:String,renderSetup(){},playSfx(){},document:{createElement(){return root},body:{appendChild(){}}},$(){return null},Math};
vm.createContext(ctx);vm.runInContext(code,ctx);
const run=x=>vm.runInContext(x,ctx);
const html=()=>root.innerHTML;
const fresh=()=>{awarded.length=0;run('arena=null;arenaLoadRoster();arenaNewTournament();arena.stage="ready"');};

// 1) Un torneo che si gioca ma non si conclude non dà biglietti, e nemmeno un RESET.
fresh();
run('arena.players[1].hp=0;arenaWinnerStage()'); // ne restano 2 vivi: il torneo continua
assert.equal(awarded.length,0);
run('arenaResetTournament()');
assert.equal(awarded.length,0);

// 2) Campione: tutti i partecipanti (anche gli eliminati) guadagnano un biglietto, il campione ne ha uno in più. Una volta sola.
fresh();
run('arena.players[1].hp=0;arena.players[2].hp=0;arenaWinnerStage();renderArena()');
assert.deepEqual(awarded,[[['a0','a1','a2'],['a0']]]);
assert.ok(html().includes('guadagnato <strong>1 biglietto</strong>'));
assert.ok(html().includes('il campione, ne guadagna <strong>2</strong>'));
run('arenaWinnerStage();arenaWinnerStage();renderArena()');
assert.equal(awarded.length,1,'nessun secondo biglietto per lo stesso torneo');
assert.equal(run('arena.ticketsAwarded'),true);

// 3) Chi entra a torneo iniziato partecipa e riceve il biglietto; le creature no.
fresh();
run('arena.players.push({id:"p5",name:"P5",avatarId:"a5",hp:100,maxHp:100,shield:40,attacks:0,defends:0,skill:null,skillUsed:{}})');
run('arena.animals.fighters=[{id:"animal-1-lupo",species:"lupo",name:"Lupo",icon:"🐺",animal:true,maxHp:65,hp:0,shield:0,attacks:0,defends:0,lastMatch:0}]');
run('arena.players[0].hp=0;arena.players[1].hp=0;arena.players[2].hp=0;arenaWinnerStage()');
assert.deepEqual(awarded,[[['a0','a1','a2','a5'],['a5']]]);

// 4) Splatter House e Animal Battle: nessun campione, ma i biglietti arrivano lo stesso.
fresh();
run('arena.players.forEach(p=>p.hp=0);arenaWinnerStage("splatter");renderArena()');
assert.equal(run('arena.stage'),'splatter-winner');
assert.deepEqual(awarded,[[['a0','a1','a2'],[]]]);
assert.ok(html().includes('guadagnato <strong>1 biglietto</strong>'));
fresh();
run('arena.players.forEach(p=>p.hp=0);arena.animals.fighters=[{id:"animal-1-orso",species:"orso",name:"Orso",icon:"🐻",animal:true,maxHp:120,hp:120,shield:0,attacks:0,defends:0,lastMatch:0}];arenaWinnerStage();renderArena()');
assert.equal(run('arena.stage'),'animal-winner');
assert.deepEqual(awarded,[[['a0','a1','a2'],[]]]);
assert.ok(html().includes('guadagnato <strong>1 biglietto</strong>'));

// 5) Senza modulo lotteria il torneo si conclude normalmente.
fresh();
run('lotteryApi=undefined;arena.players[1].hp=0;arena.players[2].hp=0;arenaWinnerStage();renderArena()');
assert.equal(run('arena.stage'),'winner');
assert.ok(!html().includes('biglietto'));
console.log('V72: un biglietto a testa a torneo concluso, una volta sola, nessuno con il RESET OK');
