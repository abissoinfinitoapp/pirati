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

// 1) Il torneo nasce con lo tsunami programmato (uno solo) e parte solo quando è il momento.
fresh();
assert.equal(run('arena.tsunami.target'),1);
run('arena.exchange=0');assert.equal(run('arenaShouldTsunami()'),false,'troppo presto');
run('arena.exchange=9');
assert.equal(run('arenaBeginTsunami()'),true);
assert.equal(run('arena.stage'),'tsunami');
assert.deepEqual(sfx,['storm-coming']);
run('renderArena()');assert.match(root.innerHTML,/TSUNAMI/);assert.match(root.innerHTML,/4 O MENO: SEI MORTO/);

// 2) Nessun KO prima dell'ultimo tiro; 1-4 morto (anche con scudo), 5-6 salvo.
run('arena.players.forEach(p=>{p.shield=200})');
run('arenaTsunamiInput(1)');
assert.equal(run('arena.players[0].hp'),100,'nessun danno prima dell\'ultimo tiro');
run('arenaTsunamiInput(4);arenaTsunamiInput(5)');
assert.equal(run('arena.stage'),'tsunami');
run('arenaTsunamiInput(6)');
assert.equal(run('arena.stage'),'tsunami-result');
assert.equal(run('arena.players.map(p=>p.hp).join()'),'0,0,100,100');
run('renderArena()');assert.match(root.innerHTML,/TRAVOLTO/);assert.match(root.innerHTML,/SALVO/);

// 3) Dado fuori range ignorato.
fresh();run('arenaBeginTsunami()');
run('arenaTsunamiInput(0);arenaTsunamiInput(7);arenaTsunamiInput(2.5)');
assert.equal(run('arena.tsunami.rolls.length'),0);

// 4) Anche gli animali tirano e muoiono con 1-4; con 5-6 restano.
fresh();
run('arena.animals.fighters.push({id:"animal-1-puma",species:"puma",name:"Puma",icon:"x",animal:true,maxHp:70,hp:70,shield:0,attacks:0,defends:0,lastMatch:0},{id:"animal-1-lupo",species:"lupo",name:"Lupo",icon:"x",animal:true,maxHp:65,hp:65,shield:0,attacks:0,defends:0,lastMatch:0})');
run('arenaBeginTsunami()');
run('renderArena()');assert.match(root.innerHTML,/animali compresi/);
run('arenaTsunamiInput(6);arenaTsunamiInput(6);arenaTsunamiInput(6);arenaTsunamiInput(6)');
assert.equal(run('arena.stage'),'tsunami',"tirano anche i 2 animali");
run('arenaTsunamiInput(2);arenaTsunamiInput(5)');
assert.equal(run('arena.stage'),'tsunami-result');
assert.equal(run('arena.animals.fighters.map(a=>a.hp).join()'),'0,65');
assert.equal(run('arena.players.every(p=>p.hp===100)'),true);
// Tutti morti (giocatori e animali): vince lo Tsunami.
fresh();
run('arena.animals.fighters.push({id:"animal-1-puma",species:"puma",name:"Puma",icon:"x",animal:true,maxHp:70,hp:70,shield:0,attacks:0,defends:0,lastMatch:0})');
run('arenaBeginTsunami()');
run('arenaTsunamiInput(1);arenaTsunamiInput(2);arenaTsunamiInput(3);arenaTsunamiInput(4);arenaTsunamiInput(1)');
assert.equal(run('arenaAlive().length'),0);
run('arenaFinishTsunami()');
assert.equal(run('arena.stage'),'tsunami-winner');
// Muoiono i giocatori ma un animale si salva: vincono gli animali.
fresh();
run('arena.animals.fighters.push({id:"animal-1-puma",species:"puma",name:"Puma",icon:"x",animal:true,maxHp:70,hp:70,shield:0,attacks:0,defends:0,lastMatch:0})');
run('arenaBeginTsunami()');
run('arenaTsunamiInput(1);arenaTsunamiInput(2);arenaTsunamiInput(3);arenaTsunamiInput(4);arenaTsunamiInput(6)');
run('arenaFinishTsunami()');
assert.equal(run('arena.stage'),'animal-winner');

// 5) Con un compagno vivo, con 1-4 muore la creatura al posto del padrone; con 5-6 resta.
fresh();
run('arena.players[0].pet={species:"gatto-fulminante",name:"Gatto Fulminante",icon:"x",hp:60,maxHp:60,bought:true,attackBonus:2}');
run('arena.players[1].pet={species:"gatto-fulminante",name:"Gatto Fulminante",icon:"x",hp:60,maxHp:60,bought:true,attackBonus:2}');
run('arenaBeginTsunami()');
run('renderArena()');assert.match(root.innerHTML,/4 O MENO: SEI MORTO/);assert.match(root.innerHTML,/morirà al posto tuo/);
run('arenaTsunamiInput(6);arenaTsunamiInput(1);arenaTsunamiInput(1);arenaTsunamiInput(6)');
assert.equal(run('arena.players[0].pet.hp'),60,'5-6: il compagno resta');
assert.equal(run('arena.players[1].hp'),100,'il padrone si salva');
assert.equal(run('arena.players[1].pet'),null,'la creatura muore al posto suo');
assert.equal(run('arena.players[2].hp'),0,'senza compagno muore il giocatore');
run('renderArena()');assert.match(root.innerHTML,/muore al posto suo/);

// 6) Tutti travolti e nessun animale: vince lo tsunami, nessun premio, vittorie contate.
saved.delete('fortress-army-arena-tsunami-wins-v1');fresh();run('arenaBeginTsunami()');
run('arenaTsunamiInput(1);arenaTsunamiInput(1);arenaTsunamiInput(1);arenaTsunamiInput(1)');
run('arenaFinishTsunami()');
assert.equal(run('arena.stage'),'tsunami-winner');
assert.equal(run('arena.winner'),null);
assert.equal(saved.get('fortress-army-arena-tsunami-wins-v1'),'1');
run('renderArena()');assert.match(root.innerHTML,/LO TSUNAMI VINCE/);

// 7) Un solo sopravvissuto = campione; altrimenti si continua e non si ripete.
fresh();run('arenaBeginTsunami()');
run('arenaTsunamiInput(1);arenaTsunamiInput(1);arenaTsunamiInput(1);arenaTsunamiInput(5)');
run('arenaFinishTsunami()');
assert.equal(run('arena.stage'),'winner');assert.equal(run('arena.winner'),'p3');
fresh();run('arenaBeginTsunami()');
run('arenaTsunamiInput(6);arenaTsunamiInput(5);arenaTsunamiInput(1);arenaTsunamiInput(6)');
run('arenaFinishTsunami()');
assert.equal(run('arena.stage'),'ready');
assert.equal(run('arenaShouldTsunami()'),false,'una sola volta per torneo');

// 8) Salvataggio vecchio senza programmazione: niente tsunami, niente errori.
fresh();run('delete arena.tsunami');
assert.equal(run('arenaShouldTsunami()'),false);assert.equal(run('arenaBeginTsunami()'),false);

console.log('V76: Tsunami: 5-6 salvo, 1-4 morto, animali compresi, compagni muoiono col padrone, vittorie OK');
