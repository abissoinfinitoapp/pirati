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

// 1) Il torneo nasce con la sua programmazione e l'orda parte solo quando e' il momento.
fresh();
assert.ok(run('arena.zombies.target')>=1 && run('arena.zombies.target')<=2);
run('arena.exchange=0');
assert.equal(run('arenaShouldZombies()'),false,'troppo presto');
run('arena.exchange=9');
assert.equal(run('arenaBeginZombies()'),true);
assert.equal(run('arena.stage'),'zombies');
assert.deepEqual(sfx,['zombie'],'suono zombie all inizio dell orda');
assert.ok(fs.existsSync(__dirname+'/../sound/zombie.mp3'));
run('renderArena()');assert.match(root.innerHTML,/ORDA DI ZOMBIE/);
assert.match(root.innerHTML,/4–6: salvo/);

// 2) Nessun danno finche' tutti non hanno tirato; poi 4-6 salvo, 3 = -40, 2 = -80, 1 = mangiato.
run('arena.players.forEach(p=>{p.shield=0})');
run('arenaZombiesInput(1)');
assert.equal(run('arena.players[0].hp'),100,'nessun danno prima dell\'ultimo tiro');
run('arenaZombiesInput(2)');run('arenaZombiesInput(3)');
assert.equal(run('arena.stage'),'zombies');
run('arenaZombiesInput(5)');
assert.equal(run('arena.stage'),'zombies-result');
assert.equal(run('arena.players[0].hp'),0,'1 = mangiato');
assert.equal(run('arena.players[1].hp'),20,'2 = -80 HP');
assert.equal(run('arena.players[2].hp'),60,'3 = -40 HP');
assert.equal(run('arena.players[3].hp'),100,'5 = salvo');
run('renderArena()');
assert.match(root.innerHTML,/MANGIATO/);assert.match(root.innerHTML,/−80 HP/);assert.match(root.innerHTML,/−40 HP/);assert.match(root.innerHTML,/SALVO/);

// 3) 4 e 6 sono salvi, e il dado fuori range viene ignorato.
fresh();run('arenaBeginZombies()');
run('arenaZombiesInput(0);arenaZombiesInput(7);arenaZombiesInput(1.5)');
assert.equal(run('arena.zombies.rolls.length'),0);
run('arenaZombiesInput(4);arenaZombiesInput(6);arenaZombiesInput(4);arenaZombiesInput(6)');
assert.equal(run('arena.players.map(p=>p.hp).join()'),'100,100,100,100');

// 4) Lo scudo para i morsi 2-3 ma non salva da chi e' mangiato.
fresh();run('arenaBeginZombies()');
run('arena.players[0].shield=40;arena.players[1].shield=40;arena.players[2].shield=40');
run('arenaZombiesInput(3);arenaZombiesInput(2);arenaZombiesInput(1);arenaZombiesInput(6)');
assert.equal(run('arena.players[0].hp'),100,'scudo 40 assorbe -40');
assert.equal(run('arena.players[0].shield'),0);
assert.equal(run('arena.players[1].hp'),60,'scudo 40 su -80: ne passano 40');
assert.equal(run('arena.players[2].hp'),0,'mangiato nonostante lo scudo');

// 5) Gli animali non subiscono danno.
fresh();
run('arena.animals.fighters.push({id:"animal-1-puma",species:"puma",name:"Puma",icon:"x",animal:true,maxHp:70,hp:70,shield:0,attacks:0,defends:0,lastMatch:0})');
run('arenaBeginZombies()');
run('arenaZombiesInput(1);arenaZombiesInput(1);arenaZombiesInput(1);arenaZombiesInput(1)');
assert.equal(run('arena.animals.fighters[0].hp'),70);
run('renderArena()');assert.match(root.innerHTML,/ignorano gli animali/);
// Tutti i giocatori mangiati ma l'animale resta: vincono gli animali, non gli zombie.
run('arenaFinishZombies()');
assert.equal(run('arena.stage'),'animal-winner');
assert.equal(run('arena.winner'),null);

// 6) Il compagno non si sacrifica: resta intero se il padrone sopravvive, muore con lui se e' mangiato.
fresh();
run('arena.players[0].pet={species:"gatto-fulminante",name:"Gatto Fulminante",icon:"x",hp:60,maxHp:60,bought:true,attackBonus:2}');
run('arena.players[1].pet={species:"gatto-fulminante",name:"Gatto Fulminante",icon:"x",hp:60,maxHp:60,bought:true,attackBonus:2}');
run('arenaWriteCompanionBook({a0:"gatto-fulminante",a1:"dragone-di-lava"})');
run('arena.players.forEach(p=>{p.shield=0})');
run('arenaBeginZombies()');
run('arenaZombiesInput(2);arenaZombiesInput(1);arenaZombiesInput(6);arenaZombiesInput(6)');
assert.equal(run('arena.players[0].hp'),20);
assert.equal(run('arena.players[0].pet.hp'),60,'il compagno non prende i colpi al posto del padrone');
assert.equal(run('arena.players[1].hp'),0);
assert.equal(run('arena.players[1].pet'),null,'muore con il padrone');
assert.equal(run('arenaCompanionBook().a1'),undefined,'tolto dal libretto: non torna col reset');
assert.equal(run('arenaCompanionBook().a0'),'gatto-fulminante');
run('renderArena()');assert.match(root.innerHTML,/muore con il padrone/);

// 7) Tutti mangiati e niente animali: vincono gli zombie, nessun premio, vittorie contate.
fresh();run('arenaBeginZombies()');
run('arenaZombiesInput(1);arenaZombiesInput(1);arenaZombiesInput(1);arenaZombiesInput(1)');
run('arenaFinishZombies()');
assert.equal(run('arena.stage'),'zombie-winner');
assert.equal(run('arena.winner'),null);
assert.equal(saved.get('fortress-army-arena-zombie-wins-v1'),'1');
assert.equal(saved.get('fortress-army-arena-prizes-v1'),undefined);
run('renderArena()');assert.match(root.innerHTML,/GLI ZOMBIE VINCONO/);

// 8) Un solo sopravvissuto = campione; altrimenti si continua; l'orda non scatta due volte nello stesso scambio.
fresh();run('arenaBeginZombies()');
run('arenaZombiesInput(1);arenaZombiesInput(1);arenaZombiesInput(1);arenaZombiesInput(6)');
run('arenaFinishZombies()');
assert.equal(run('arena.stage'),'winner');
assert.equal(run('arena.winner'),'p3');
fresh();run('arenaBeginZombies()');
run('arenaZombiesInput(6);arenaZombiesInput(6);arenaZombiesInput(1);arenaZombiesInput(6)');
run('arenaFinishZombies()');
assert.equal(run('arena.stage'),'ready');
assert.equal(run('arena.zombies.count'),1);
assert.ok(run('arena.zombies.nextAt')>run('arena.exchange'),'prossima orda piu\' avanti');
assert.equal(run('arenaShouldZombies()'),false);

// 9) Un salvataggio vecchio senza programmazione non rompe nulla.
fresh();run('delete arena.zombies');
assert.equal(run('arenaShouldZombies()'),false);
assert.equal(run('arenaBeginZombies()'),false);

console.log('V74: Orda di Zombie: 4-6 salvo, 3 -40, 2 -80, 1 mangiato, animali illesi, compagni non sacrificabili, vittorie OK');
