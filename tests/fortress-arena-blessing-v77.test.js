const assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm');
const source=fs.readFileSync(__dirname+'/../fortress-game-ui.js','utf8');
const start=source.indexOf('  const ARENA_KEY =');
const code=source.slice(start,source.indexOf('  /* =========================================================================\n     AVVIO',start));
const sfx=[],saved=new Map(), root={hidden:false,innerHTML:'',addEventListener(){}};
const ctx={localStorage:{getItem:k=>saved.get(k)||null,setItem:(k,v)=>saved.set(k,String(v)),removeItem:k=>saved.delete(k)},
 ARMI:Array.from({length:12},(_,i)=>({id:'w'+i,name:'W'+i,rarity:'C'})),MAX_PLAYERS:10,
 CHARACTERS:Array.from({length:10},(_,i)=>({id:'a'+i,name:'A'+i})),
 setupPlayers:Array.from({length:4},(_,i)=>({id:'p'+i,name:'P'+i,avatarId:'a'+i,present:true})),setupCount:4,
 defaultSetupPlayers:()=>Array.from({length:10},(_,i)=>({id:'p'+i,name:'P'+i,avatarId:'a'+i,present:i<4})),
 weaponsApi:{},imgTag:()=>'',escapeHtml:String,renderSetup(){},playSfx(id){sfx.push(id)},
 document:{createElement(){return root},body:{appendChild(){}}},$(){return null},Math};
vm.createContext(ctx);vm.runInContext(code,ctx);
const run=s=>vm.runInContext(s,ctx);
const fresh=()=>run('arenaLoadRoster();arena=null;arenaNewTournament();arena.stage="ready";arena.exchange=9');
const hurt=()=>run('arena.players.forEach((p,i)=>{p.hp=30;p.shield=0})');

// 1) Sempre 3 numeri su 6, anche ai bordi (1 e 6 sono vicini).
for(let n=1;n<=6;n++){const l=run(`arenaBlessingNumbers(${n})`);assert.equal(new Set(l).size,3);assert.ok(l.includes(n));}
assert.equal(run('arenaBlessingNumbers(1).slice().sort().join()'),'1,2,6');
assert.equal(run('arenaBlessingNumbers(6).slice().sort().join()'),'1,5,6');
assert.equal(run('arenaBlessingNumbers(3).slice().sort().join()'),'2,3,4');

// 2) Programmata una volta per torneo; parte solo al momento giusto.
fresh();assert.equal(run('arena.blessing.target'),1);
run('arena.exchange=0');assert.equal(run('arenaShouldBlessing()'),false);
run('arena.exchange=9');assert.equal(run('arenaBeginBlessing()'),true);
assert.equal(run('arena.stage'),'blessing');
const n=run('arena.blessing.number');assert.ok(n>=1&&n<=6);
run('renderArena()');assert.match(root.innerHTML,/BENEDIZIONE/);assert.match(root.innerHTML,/VITA E SCUDO AL MASSIMO/);

// 3) Chi tira N-1, N o N+1 riceve HP e scudo completi; gli altri non cambiano. Nessun effetto prima dell'ultimo tiro.
fresh();hurt();run('arenaBeginBlessing();arena.blessing.number=3');
run('arenaBlessingInput(3)');
assert.equal(run('arena.players[0].hp'),30,'nessun effetto prima dell\'ultimo tiro');
run('arenaBlessingInput(2);arenaBlessingInput(6)');
assert.equal(run('arena.stage'),'blessing');
run('arenaBlessingInput(4)');
assert.equal(run('arena.stage'),'blessing-result');
assert.equal(run('arena.players.map(p=>p.hp).join()'),'100,100,30,100');
assert.equal(run('arena.players.map(p=>p.shield).join()'),'40,40,0,40');
run('renderArena()');assert.match(root.innerHTML,/BENEDETTO/);assert.match(root.innerHTML,/niente/);

// 4) Chi ha HP e scudo massimi maggiorati (potenziamenti/skill) li riporta al suo massimo.
fresh();run('arena.players[0].maxHp=150;arena.players[0].hp=20;arena.players[0].maxShield=60;arena.players[0].shield=0');
run('arenaBeginBlessing();arena.blessing.number=5');
run('arenaBlessingInput(5);arenaBlessingInput(1);arenaBlessingInput(1);arenaBlessingInput(1)');
assert.equal(run('arena.players[0].hp'),150);assert.equal(run('arena.players[0].shield'),60);

// 5) Dado fuori range ignorato; gli animali non tirano e non guariscono.
fresh();
run('arena.animals.fighters.push({id:"animal-1-puma",species:"puma",name:"Puma",icon:"x",animal:true,maxHp:70,hp:10,shield:0,attacks:0,defends:0,lastMatch:0})');
run('arenaBeginBlessing()');
run('arenaBlessingInput(0);arenaBlessingInput(7);arenaBlessingInput(1.5)');
assert.equal(run('arena.blessing.rolls.length'),0);
run('arenaBlessingInput(1);arenaBlessingInput(2);arenaBlessingInput(3);arenaBlessingInput(4)');
assert.equal(run('arena.stage'),'blessing-result','tirano solo i 4 giocatori');
assert.equal(run('arena.animals.fighters[0].hp'),10);

// 6) Fine: si torna a "ready" e non si ripete.
run('arenaFinishBlessing()');
assert.equal(run('arena.stage'),'ready');
assert.equal(run('arenaShouldBlessing()'),false,'una sola volta per torneo');

// 7) Salvataggio vecchio senza programmazione: niente errori.
fresh();run('delete arena.blessing');
assert.equal(run('arenaShouldBlessing()'),false);assert.equal(run('arenaBeginBlessing()'),false);

console.log('V77: Benedizione: numero casuale ±1 (3 su 6), vita e scudo completi, animali esclusi, una volta per torneo OK');
