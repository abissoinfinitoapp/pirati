const assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm'),path=require('path');
const root=path.join(__dirname,'..');
const auth=fs.readFileSync(path.join(root,'auth.js'),'utf8'), hub=fs.readFileSync(path.join(root,'index.html'),'utf8');
// Senza sessione, il gioco ricorda da dove si veniva prima di mandare al login.
assert.match(auth,/sessionStorage\.setItem\("pirati-dopo-login",\s*location\.pathname\)/);
assert.match(auth,/location\.replace\("\/\?login=1"\)/,'indirizzo di ritorno Google invariato');
// La hub riporta al gioco ricordato, ma solo se e' uno dei giochi noti.
const src=hub.slice(hub.indexOf('const GIOCHI'),hub.indexOf('function enterHub'));
const mk=value=>{const store={ 'pirati-dopo-login':value };
  const ctx={sessionStorage:{getItem:k=>store[k]??null,removeItem:k=>{delete store[k]}}};
  vm.createContext(ctx);vm.runInContext(src,ctx);return {go:()=>vm.runInContext('paginaDopoLogin()',ctx),store};};
assert.equal(mk('/deathmatch').go(),'/deathmatch');
assert.equal(mk('/fortress-army').go(),'/fortress-army');
assert.equal(mk('/fortress-army.html').go(),'/fortress-army');
assert.equal(mk('/gioco').go(),'/gioco');
assert.equal(mk('').go(),'/gioco','nessun ricordo: come prima');
assert.equal(mk('//evil.example/x').go(),'/gioco','mai indirizzi esterni');
assert.equal(mk('/admin').go(),'/gioco','solo giochi noti');
const m=mk('/deathmatch');m.go();assert.equal(m.store['pirati-dopo-login'],undefined,'si usa una volta sola');
assert.equal((hub.match(/paginaDopoLogin\(\)/g)||[]).length,3,'definizione + login Google/sessione + login password');
assert.ok(!/location\.href = "\/gioco";\s*\n\s*return;/.test(hub));
console.log('V76: il login riporta al gioco da cui si era partiti OK');
