const assert=require('node:assert/strict'),fs=require('fs'),path=require('path');
const root=path.join(__dirname,'..');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
const dm=read('deathmatch.html'), army=read('fortress-army.html'), ui=read('fortress-game-ui.js'), hub=read('index.html');
// Gli script e gli stili devono essere gli stessi della pagina principale: se ne aggiungi uno li' manca qui.
const assets=h=>[...h.matchAll(/<(?:script|link)[^>]+(?:src|href)="([^"]+)"/g)].map(m=>m[1]).filter(u=>!/^https?:/.test(u)&&u!=='/');
assert.deepEqual(assets(dm),assets(army),'deathmatch.html carica gli stessi file di fortress-army.html');
// Stesse finestre (overlay) di appoggio, cosi' il JS trova tutti gli elementi.
const ids=h=>[...h.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]).sort();
assert.deepEqual(ids(dm),ids(army),'stessi id nella pagina');
assert.match(dm,/window\.FORTRESS_DEATHMATCH_ONLY\s*=\s*true/);
assert.ok(dm.indexOf('FORTRESS_DEATHMATCH_ONLY')<dm.indexOf('fortress-game-ui.js'),'il flag precede lo script di gioco');
assert.ok(!/FORTRESS_DEATHMATCH_ONLY/.test(army),'la pagina Fortress Army resta com\'e\'');
assert.match(dm,/<title>Fortress Deathmatch<\/title>/);
// La schermata iniziale isolata offre solo Deathmatch e Lotteria.
const i=ui.indexOf('window.FORTRESS_DEATHMATCH_ONLY');
const block=ui.slice(i,ui.indexOf('ensureSetupPlayers();',i));
assert.match(block,/id="fa-open-arena"/);assert.match(block,/id="fa-open-lottery"/);
assert.ok(!/fa-setup-start|INIZIA PARTITA/.test(block));
// Accesso dalla hub.
assert.match(hub,/location\.href='\/deathmatch'/);
console.log('V75: accesso dedicato al Deathmatch: pagina, flag, lobby isolata, link dalla hub OK');
