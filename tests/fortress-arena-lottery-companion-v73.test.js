const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(__dirname+'/../fortress-game-ui.js','utf8');
const start=source.indexOf('  const ARENA_KEY =');
const code=source.slice(start,source.indexOf('  /* =========================================================================\n     AVVIO',start));
const saved=new Map(),root={hidden:false,innerHTML:'',addEventListener(){}};
const win={};
const ctx={window:win,localStorage:{getItem:k=>saved.get(k)||null,setItem:(k,v)=>saved.set(k,String(v)),removeItem:k=>saved.delete(k)},
 ARMI:[],MAX_PLAYERS:10,CHARACTERS:Array.from({length:10},(_,i)=>({id:'a'+i,name:'Eroe '+i})),
 setupPlayers:Array.from({length:3},(_,i)=>({id:'p'+i,name:'P'+i,avatarId:'a'+i,present:true})),setupCount:3,
 defaultSetupPlayers:()=>Array.from({length:10},(_,i)=>({id:'p'+i,name:'P'+i,avatarId:'a'+i,present:i<3})),
 weaponsApi:{},imgTag:()=>'',escapeHtml:String,renderSetup(){},playSfx(){},document:{createElement(){return root},body:{appendChild(){}}},$(){return null},Math};
vm.createContext(ctx);vm.runInContext(code,ctx);
const run=x=>vm.runInContext(x,ctx);
const book=()=>JSON.parse(saved.get('fortress-army-arena-companions-v1')||'{}');
const api=win.FORTRESS_COMPANIONS_API;

// 1) L'API per la Lotteria: catalogo, informazioni, consegna una sola volta.
assert.ok(api,'API compagni assente');
assert.deepEqual(JSON.parse(JSON.stringify(api.ids())),['gatto-fulminante','cincilla-allegro','pungitopo-rotante','ragno-velenoso','stupido-troll','dragone-di-lava']);
const info=api.info('dragone-di-lava');
assert.equal(info.name,'Dragone di Lava');assert.equal(info.attackBonus,2);assert.equal(info.image,'assets/fortress/enemy/dragone-di-lava.webp');
assert.equal(api.info('inesistente'),null);
assert.equal(api.owned('a0'),false);
assert.equal(api.give('a0','ragno-velenoso'),true);
assert.equal(api.owned('a0'),true);
assert.equal(book().a0,'ragno-velenoso');
assert.equal(api.give('a0','dragone-di-lava'),false,'chi ha già un compagno non ne riceve un secondo');
assert.equal(api.give('a1','inesistente'),false);
assert.equal(api.give('','gatto-fulminante'),false);
assert.equal(book().a0,'ragno-velenoso');

// 2) Torneo nuovo: chi ha vinto il compagno lo trova con tutti gli HP.
run('arenaLoadRoster();arenaNewTournament();arena.stage="ready";arenaStore()');
assert.equal(run('arena.players[0].pet.name'),'Ragno Velenoso');
assert.equal(run('arena.players[0].pet.hp'),90);

// 3) Torneo già aperto: un compagno vinto nel frattempo arriva ai giocatori in gioco che non ne hanno uno.
assert.equal(api.give('a1','dragone-di-lava'),true);
assert.equal(api.give('a2','stupido-troll'),true);
run('arena.players[2].hp=0;arenaStore()');
run('arenaOpen()');
assert.equal(run('arena.players[1].pet.name'),'Dragone di Lava');
assert.equal(run('arena.players[1].pet.hp'),120);
assert.equal(run('arena.players[2].pet'),null,'un giocatore eliminato non lo riceve');
assert.equal(run('arena.players[0].pet.name'),'Ragno Velenoso','chi ce l\'ha già non cambia');
// Il compagno già in gioco, anche ferito o esausto, non viene ripristinato.
run('arena.players[1].pet.hp=0;arenaStore();arenaOpen()');
assert.equal(run('arena.players[1].pet.hp'),0);
console.log('V73: compagni vinti alla lotteria: API, consegna unica, arrivo nel torneo aperto OK');
