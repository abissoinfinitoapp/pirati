/* =============================================================================
   Fortress Army — Libreria Armi (sola consultazione) + Guardaroba (skin
   cosmetiche). Il gameplay vero (mappa a zone, Turn Director, combattimento
   a dadi fisici) vive in fortress-game-ui.js, un modulo separato apposta per
   non far crescere questo file oltre le sue due sezioni indipendenti dalla
   partita.

   Il vecchio scheletro v0 (castelli/battaglia a monete/roster libero) è
   stato rimosso: non era mai stato collegato al loop/Director reali.
   ========================================================================= */

const STORAGE_KEY = "fortress-army-state-v2";

/* Catalogo Armi vero (100 voci, schema v2.4) in catalog/fortress-armi.js,
   caricato prima di questo file. Usato qui solo dalla Libreria (consultazione). */
const ARMI = window.FORTRESS_ARMI || [];

/* Catalogo Skin vero (50 voci, 10 personaggi x 5 tier) in
   catalog/fortress-skins.js. 100% estetico: nessun campo di gameplay letto
   o scritto da questo file. Motore puro in engine/fortress-skins-core.js. */
const SKINS = window.FORTRESS_SKINS || [];
const SKIN_RARITY_ORDER = (window.FORTRESS_SKINS_CATALOG && window.FORTRESS_SKINS_CATALOG.RARITY_ORDER) || [];
const CHARACTERS_FOR_SKINS = window.FORTRESS_CHARACTERS || [];
const skinsCore = window.FORTRESS_SKINS_CORE;
const arsenalCore = window.FORTRESS_ARSENAL_CORE;
const lotteryCore = window.FORTRESS_LOTTERY_CORE;

/* --- stato: Guardaroba (skin possedute/equipaggiata per personaggio) e
   portafoglio in € per personaggio (walletByCharacter), alimentato dai
   guadagni del Deathmatch. Il vecchio campo "money" (fixture di test da 2000)
   non esiste più: viene ignorato nei salvataggi vecchi. --- */
function defaultAppState() {
  return Object.assign({}, skinsCore.defaultState(), { arsenalByCharacter: {}, ticketsByCharacter: {}, lotteryLog: [] });
}

let state = defaultAppState();

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const saved = JSON.parse(raw);
    state = Object.assign(defaultAppState(), saved);
    delete state.money;
    if (!state.walletByCharacter || typeof state.walletByCharacter !== "object" || Array.isArray(state.walletByCharacter)) state.walletByCharacter = {};
    if (!state.arsenalByCharacter || typeof state.arsenalByCharacter !== "object") state.arsenalByCharacter = {};
    if (!state.ticketsByCharacter || typeof state.ticketsByCharacter !== "object" || Array.isArray(state.ticketsByCharacter)) state.ticketsByCharacter = {};
    if (!Array.isArray(state.lotteryLog)) state.lotteryLog = [];
  } catch (e) { state = defaultAppState(); /* salvataggio corrotto: si riparte da zero */ }
}

function saveState() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) {}
}

/* =========================================================================
   ARSENALE PER PERSONAGGIO — persistenza locale minima.
   Il core resta puro; qui salviamo solo ID scoperti/sbloccati. Lo starter non
   ha bisogno di essere "sbloccato": la UI di setup lo rende sempre disponibile.
   Questa API serve sia alla futura schermata Arsenale sia, da subito, alla
   scelta dell'arma di partenza in fortress-game-ui.js.
   ========================================================================= */
function characterArsenalState(characterId) {
  if (!arsenalCore || !characterId) return { discoveredWeaponIds: [], unlockedWeaponIds: [] };
  const stored = state.arsenalByCharacter && state.arsenalByCharacter[characterId];
  return stored || arsenalCore.createArsenalState();
}

function writeCharacterArsenalState(characterId, next) {
  if (!characterId || !next) return next;
  state = Object.assign({}, state, {
    arsenalByCharacter: Object.assign({}, state.arsenalByCharacter || {}, { [characterId]: next })
  });
  saveState();
  window.dispatchEvent(new CustomEvent("fortress-arsenal-changed", { detail: { characterId } }));
  return next;
}

window.FORTRESS_ARSENAL_API = {
  getState(characterId) {
    const a = characterArsenalState(characterId);
    return {
      discoveredWeaponIds: (a.discoveredWeaponIds || []).slice(),
      unlockedWeaponIds: (a.unlockedWeaponIds || []).slice()
    };
  },
  getUnlockedWeaponIds(characterId) {
    return (characterArsenalState(characterId).unlockedWeaponIds || []).slice();
  },
  getStatus(characterId, weaponId) {
    return arsenalCore ? arsenalCore.getWeaponCollectionStatus(characterArsenalState(characterId), weaponId) : "sconosciuta";
  },
  discoverWeapon(characterId, weaponId) {
    if (!arsenalCore) return characterArsenalState(characterId);
    return writeCharacterArsenalState(characterId, arsenalCore.discoverWeapon(characterArsenalState(characterId), weaponId));
  },
  unlockWeapon(characterId, weaponId) {
    if (!arsenalCore) return characterArsenalState(characterId);
    return writeCharacterArsenalState(characterId, arsenalCore.unlockWeapon(characterArsenalState(characterId), weaponId));
  }
};

/* --- helper --- */
const $ = (id) => document.getElementById(id);
const arma = (id) => ARMI.find((a) => a.id === id);

/* placeholder immagine: se il file non c'è, l'elemento sparisce da solo */
function imgOrNothing(src, alt, cls) {
  return `<img class="${cls}" src="${src}" alt="${alt}" onerror="this.remove()">`;
}

/* =========================================================================
   GUARDAROBA (skin cosmetiche) — 100% estetico: nessuna di queste funzioni
   legge o scrive poteri, statistiche, loot o stato di combattimento.
   ========================================================================= */

/* API pubblica per la mappa/token (fortress-game-ui.js) e per qualunque
   altra UI futura: deve solo chiedere "che immagine mostro per X". */
window.FORTRESS_SKINS_API = {
  getEquippedSkin: (characterId) => skinsCore.getEquippedSkin(state, SKINS, characterId),
  getCharacterDisplayImage: (characterId) => skinsCore.getCharacterDisplayImage(state, SKINS, CHARACTERS_FOR_SKINS, characterId)
};

/* Portafoglio: l'Arena (fortress-game-ui.js) accredita qui i guadagni di ogni
   scontro. Salva subito, così un reset del torneo non fa perdere i soldi. */
window.FORTRESS_WALLET_API = {
  getBalance: (characterId) => skinsCore.getBalance(state, characterId),
  addMoney(characterId, amount) {
    const next = skinsCore.addMoney(state, characterId, amount);
    if (next === state) return skinsCore.getBalance(state, characterId);
    state = next;
    saveState();
    if (typeof renderWardrobe === "function" && $("fa-wardrobe-grid")) renderWardrobe();
    return skinsCore.getBalance(state, characterId);
  },
  /* V67: spesa nel negozio dell'Arena. true se il saldo bastava e il prezzo è stato scalato. */
  spend(characterId, amount) {
    const next = skinsCore.spendMoney(state, characterId, amount);
    if (next === state) return false;
    state = next;
    saveState();
    if (typeof renderWardrobe === "function" && $("fa-wardrobe-grid")) renderWardrobe();
    return true;
  },
  /* V71: dono tra due personaggi, in un solo salvataggio. true se i soldi sono passati. */
  transfer(fromId, toId, amount) {
    const next = skinsCore.transferMoney(state, fromId, toId, amount);
    if (next === state) return false;
    state = next;
    saveState();
    if (typeof renderWardrobe === "function" && $("fa-wardrobe-grid")) renderWardrobe();
    return true;
  }
};

/* =========================================================================
   LOTTERIA — biglietti per personaggio, guadagnati a fine Deathmatch.
   Motore puro in engine/fortress-lottery-core.js. Qui: salvataggio, API per
   l'Arena e la sezione 🎟️ LOTTERIA (si apre dalla schermata iniziale).
   ========================================================================= */
window.FORTRESS_LOTTERY_API = {
  getTickets: (characterId) => lotteryCore.getTickets(state, characterId),
  totalTickets: () => lotteryCore.totalTickets(state),
  /* Fine torneo: un biglietto a ogni personaggio. true se è stato assegnato qualcosa. */
  awardTournament(characterIds, championIds) {
    const next = lotteryCore.awardTournamentTickets(state, characterIds, championIds);
    if (next === state) return false;
    state = next;
    saveState();
    return true;
  }
};

const LOTTERY_SPIN_MS = 2600;
let lotteryBusy = false;       /* un solo biglietto alla volta: finché c'è un'estrazione in corso non se ne gioca un altro */
let lotteryDraw = null;        /* ultima estrazione mostrata: { characterId, prize, done } */
let lotterySpinTimer = null;

function lotteryRosterName(characterId) {
  try {
    const roster = JSON.parse(localStorage.getItem("fortress-army-arena-roster-v1") || "[]");
    const hit = Array.isArray(roster) ? roster.find((r) => r && r.avatarId === characterId && r.name && String(r.name).trim()) : null;
    return hit ? String(hit.name).trim() : "";
  } catch (e) { return ""; }
}

function lotteryPlayerLabel(characterId) {
  const character = CHARACTERS_FOR_SKINS.find((c) => c.id === characterId);
  const kid = lotteryRosterName(characterId);
  const name = character ? character.name : characterId;
  return kid ? `${escapeLottery(kid)} <small>(${escapeLottery(name)})</small>` : escapeLottery(name);
}

function escapeLottery(text) {
  return String(text).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function lotteryPlainName(characterId) {
  const kid = lotteryRosterName(characterId);
  const character = CHARACTERS_FOR_SKINS.find((c) => c.id === characterId);
  return kid || (character ? character.name : characterId);
}

function lotteryResultHtml() {
  if (!lotteryDraw) return "";
  const who = escapeLottery(lotteryPlainName(lotteryDraw.characterId));
  if (!lotteryDraw.done) {
    return `<section class="fa-lottery-result is-drawing" role="status" aria-live="polite"><p>🎟️ Estrazione di <strong>${who}</strong>…</p><div class="fa-lottery-spin" id="fa-lottery-spin">?€</div></section>`;
  }
  const p = lotteryDraw.prize;
  if (p.kind === "companion") {
    const c = window.FORTRESS_COMPANIONS_API ? window.FORTRESS_COMPANIONS_API.info(p.companionId) : null;
    const name = c ? c.name : "un compagno";
    return `<section class="fa-lottery-result is-done is-jackpot" role="status" aria-live="polite"><p>🎉 <strong>${who}</strong> ha vinto un compagno!</p>${c && c.image ? `<img class="fa-lottery-companion" src="${escapeLottery(c.image)}" alt="">` : ""}<div class="fa-lottery-spin is-name">${c ? escapeLottery(c.icon) + " " : ""}${escapeLottery(name)}</div>${c ? `<p>❤️ ${c.maxHp} HP · +${c.attackBonus} attacco</p>` : ""}<p>Lo trova in arena: resta con lui finché non viene eliminato.</p></section>`;
  }
  return `<section class="fa-lottery-result is-done ${p.amount >= 50 ? "is-jackpot" : ""}" role="status" aria-live="polite"><p>🎉 <strong>${who}</strong> ha vinto</p><div class="fa-lottery-spin">${p.amount}€</div><p>${escapeLottery(p.label)} · già nel portafoglio</p></section>`;
}

function renderLottery() {
  const root = $("fa-lottery-overlay");
  if (!root) return;
  const holders = CHARACTERS_FOR_SKINS
    .map((c) => ({ c, tickets: lotteryCore.getTickets(state, c.id) }))
    .filter((x) => x.tickets > 0)
    .sort((x, y) => y.tickets - x.tickets);
  const rows = holders.length
    ? holders.map(({ c, tickets }) => {
        const img = window.FORTRESS_SKINS_API ? window.FORTRESS_SKINS_API.getCharacterDisplayImage(c.id) : c.image;
        return `<div class="fa-lottery-row"><img src="${escapeLottery(img || c.image || "")}" alt="" class="fa-lottery-thumb" onerror="this.style.opacity='.2'"><div class="fa-lottery-who"><strong>${lotteryPlayerLabel(c.id)}</strong><span>🎟️ ${tickets} ${tickets === 1 ? "biglietto" : "biglietti"} · 💶 ${skinsCore.getBalance(state, c.id)}€</span></div><button type="button" class="fa-btn fa-btn-primary fa-lottery-play" data-lottery-play="${escapeLottery(c.id)}" ${lotteryBusy ? "disabled" : ""}>🎟️ GIOCA UN BIGLIETTO</button></div>`;
      }).join("")
    : `<p class="fa-lottery-empty">Nessun biglietto per ora. Ogni giocatore che arriva alla fine di un Deathmatch ne guadagna uno.</p>`;
  const prizes = lotteryCore.PRIZES.map((p) => `<tr><td><strong>${p.kind === "companion" ? "🐾" : p.amount + "€"}</strong></td><td>${escapeLottery(p.label)}${p.kind === "companion" ? " <small>(solo se non ne hai già uno)</small>" : ""}</td><td>${p.weight}%</td></tr>`).join("");
  const logName = (e) => { const c = e.kind === "companion" && window.FORTRESS_COMPANIONS_API ? window.FORTRESS_COMPANIONS_API.info(e.companionId) : null; return e.kind === "companion" ? "🐾 " + (c ? c.name : "compagno") : (Number(e.amount) || 0) + "€"; };
  const log = (state.lotteryLog || []).slice(0, 8).map((e) => `<li>${escapeLottery(lotteryPlainName(e.characterId))}: <strong>${escapeLottery(logName(e))}</strong></li>`).join("");
  root.innerHTML = `<div class="fa-lottery-panel">
    <header class="fa-arena-header"><strong>🎟️ LOTTERIA</strong><div class="fa-arena-header-actions"><button type="button" class="fa-btn fa-btn-ghost" id="fa-lottery-close">✕ CHIUDI</button></div></header>
    <p>A fine Deathmatch ogni giocatore che ha partecipato guadagna <strong>1 biglietto</strong>, il campione <strong>2</strong>. Si gioca <strong>un biglietto alla volta</strong>, quando si vuole: l'estrazione lo consuma e il premio va subito nel portafoglio del personaggio.</p>
    ${lotteryResultHtml()}
    <section class="fa-lottery-list" aria-label="Biglietti dei giocatori">${rows}</section>
    <details class="fa-lottery-info"><summary>🎰 PREMI POSSIBILI</summary><table><thead><tr><th>Premio</th><th></th><th>Probabilità</th></tr></thead><tbody>${prizes}</tbody></table></details>
    ${log ? `<details class="fa-lottery-info"><summary>📜 ULTIME ESTRAZIONI</summary><ul>${log}</ul></details>` : ""}
  </div>`;
}

function openLottery() {
  const root = $("fa-lottery-overlay");
  if (!root) return;
  if (!lotteryBusy) lotteryDraw = null;
  renderLottery();
  root.hidden = false;
}

function closeLottery() {
  const root = $("fa-lottery-overlay");
  if (root) root.hidden = true;
}

/* Gioca UN biglietto: viene consumato e il premio accreditato subito (e salvato);
   l'animazione serve solo a mostrare l'esito. Finché dura, gli altri biglietti restano fermi. */
function playLotteryTicket(characterId) {
  if (lotteryBusy || lotteryCore.getTickets(state, characterId) < 1) return;
  /* Il compagno si può vincere solo se non ne hai già uno. */
  const companions = window.FORTRESS_COMPANIONS_API;
  const companionIds = companions && !companions.owned(characterId) ? companions.ids() : [];
  const result = lotteryCore.playTicket(state, characterId, Math.random, undefined, { companionIds });
  if (!result.prize) return;
  lotteryBusy = true;
  state = result.state;
  saveState();
  if (result.prize.kind === "companion") companions.give(characterId, result.prize.companionId);
  if (typeof renderWardrobe === "function" && $("fa-wardrobe-grid")) renderWardrobe();
  lotteryDraw = { characterId, prize: result.prize, done: false };
  renderLottery();
  const amounts = lotteryCore.PRIZES.map((p) => p.amount);
  let tick = 0;
  clearInterval(lotterySpinTimer);
  lotterySpinTimer = setInterval(() => {
    const el = $("fa-lottery-spin");
    if (el) el.textContent = amounts[tick++ % amounts.length] + "€";
  }, 90);
  setTimeout(() => {
    clearInterval(lotterySpinTimer);
    lotterySpinTimer = null;
    lotteryDraw.done = true;
    lotteryBusy = false;
    renderLottery();
  }, LOTTERY_SPIN_MS);
}

document.addEventListener("click", (ev) => {
  if (ev.target.closest("#fa-open-lottery")) { openLottery(); return; }
  if (ev.target.closest("#fa-lottery-close")) { closeLottery(); return; }
  const play = ev.target.closest("[data-lottery-play]");
  if (play) playLotteryTicket(play.dataset.lotteryPlay);
});

document.addEventListener("keydown", (ev) => {
  if (ev.key === "Escape" && $("fa-lottery-overlay") && !$("fa-lottery-overlay").hidden) closeLottery();
});

/* Notifica UI-only (nessuno stato di gioco coinvolto): permette a
   fortress-game-ui.js di ridisegnare subito il token sulla mappa dopo un
   equip/unequip, senza aspettare la prossima azione di gioco. */
function notifySkinChanged(characterId) {
  window.dispatchEvent(new CustomEvent("fortress-skin-changed", { detail: { characterId } }));
}

const wardrobeState = { rarity: "all", characterId: "all" };

function populateWardrobeFilters() {
  const raritySel = $("fa-wardrobe-rarity");
  raritySel.innerHTML = ['<option value="all">Tutte</option>']
    .concat(SKIN_RARITY_ORDER.map((r) => `<option value="${r}">${RARITY_LABELS[r] || r}</option>`))
    .join("");

  const charSel = $("fa-wardrobe-character");
  charSel.innerHTML = ['<option value="all">Tutti</option>']
    .concat(CHARACTERS_FOR_SKINS.map((c) => `<option value="${c.id}">${c.name}</option>`))
    .join("");
}

function getFilteredSkins() {
  return SKINS.filter((s) =>
    (wardrobeState.rarity === "all" || s.rarity === wardrobeState.rarity) &&
    (wardrobeState.characterId === "all" || s.characterId === wardrobeState.characterId)
  );
}

/* stato visuale della card: "unavailable" | "equipped" | "owned" | "buyable" */
function skinCardState(skin) {
  if (!skin.assetReady) return "unavailable";
  const equippedId = skinsCore.getEquippedSkinId(state, skin.characterId);
  if (equippedId === skin.id) return "equipped";
  if (skinsCore.ownsSkin(state, skin)) return "owned";
  return "buyable";
}

function wardrobeCardMarkup(skin) {
  const character = CHARACTERS_FOR_SKINS.find((c) => c.id === skin.characterId);
  const cardState = skinCardState(skin);
  const rarityLabel = RARITY_LABELS[skin.rarity] || skin.rarity;

  let stateTag = "";
  let actionHtml = "";
  if (cardState === "unavailable") {
    stateTag = `<span class="fa-skin-tag fa-skin-tag-inarrivo">In arrivo</span>`;
  } else if (cardState === "equipped") {
    stateTag = `<span class="fa-owned-tag">Equipaggiata</span>`;
    actionHtml = `<button type="button" class="fa-btn fa-btn-ghost" data-unequip-skin="${skin.characterId}">Torna alla Base</button>`;
  } else if (cardState === "owned") {
    actionHtml = `<button type="button" class="fa-btn fa-btn-ghost" data-equip-skin="${skin.id}">Equipaggia</button>`;
  } else {
    const balance = skinsCore.getBalance(state, skin.characterId);
    const canAfford = balance >= skin.price;
    actionHtml = `<button type="button" class="fa-btn fa-btn-primary" data-buy-skin="${skin.id}" ${canAfford ? "" : "disabled"}>Compra · ${skin.price}€</button>` +
      (canAfford ? "" : `<small class="fa-skin-missing">Ti mancano ${skin.price - balance}€</small>`);
  }

  return `<article class="fa-shop-card ${cardState === "equipped" ? "is-equipped" : ""} ${cardState === "unavailable" ? "is-unavailable" : ""}">
    <div class="fa-shop-img-wrap">${imgOrNothing(skin.image, skin.name, "fa-shop-img")}</div>
    <h3>${skin.name}</h3>
    <div class="fa-shop-meta">
      <span class="fa-rarity-tag rarity-${skin.rarity}">${rarityLabel}</span>
      <span class="fa-skin-character">${character ? character.name : skin.characterId}</span>
    </div>
    ${stateTag}
    ${actionHtml}
  </article>`;
}

function renderWardrobe() {
  $("fa-money").textContent = skinsCore.totalBalance(state);
  const wallets = CHARACTERS_FOR_SKINS
    .map((c) => ({ c, b: skinsCore.getBalance(state, c.id) }))
    .filter((x) => x.b > 0 || wardrobeState.characterId === x.c.id);
  $("fa-wallets").innerHTML = wallets.length
    ? wallets.map((x) => `<span class="fa-wallet-chip">${x.c.name}: <strong>${x.b}€</strong></span>`).join("")
    : `<span class="fa-wallet-chip">Combatti nel Deathmatch per guadagnare €</span>`;
  const list = getFilteredSkins();
  $("fa-wardrobe-count").textContent = `${list.length} di ${SKINS.length} skin`;
  $("fa-wardrobe-grid").innerHTML = list.length
    ? list.map(wardrobeCardMarkup).join("")
    : `<p class="fa-lib-empty">Nessuna skin trovata.</p>`;
}

function renderAll() { renderWardrobe(); }

function bindEvents() {
  /* Il Guardaroba vive nel Centro Utilità (fa-utility-overlay), che è FUORI da
     #fortress-app: ascoltare su document, altrimenti Compra/Equipaggia non scattano. */
  document.addEventListener("click", (ev) => {
    const buy = ev.target.closest("[data-buy-skin]");
    if (buy) {
      state = skinsCore.buySkin(state, SKINS, buy.dataset.buySkin);
      saveState(); renderWardrobe();
      return;
    }
    const equip = ev.target.closest("[data-equip-skin]");
    if (equip) {
      const skin = skinsCore.findSkin(SKINS, equip.dataset.equipSkin);
      state = skinsCore.equipSkin(state, SKINS, equip.dataset.equipSkin);
      saveState(); renderWardrobe();
      if (skin) notifySkinChanged(skin.characterId);
      return;
    }
    const unequip = ev.target.closest("[data-unequip-skin]");
    if (unequip) {
      const characterId = unequip.dataset.unequipSkin;
      state = skinsCore.unequipSkin(state, characterId);
      saveState(); renderWardrobe();
      notifySkinChanged(characterId);
    }
  });

  $("fa-wardrobe-rarity").addEventListener("change", (ev) => {
    wardrobeState.rarity = ev.target.value;
    renderWardrobe();
  });
  $("fa-wardrobe-character").addEventListener("change", (ev) => {
    wardrobeState.characterId = ev.target.value;
    renderWardrobe();
  });
}

/* =========================================================================
   LIBRERIA ARMI — sola consultazione.
   Legge esclusivamente window.FORTRESS_ARMI (già la vista arricchita, mai
   mutata qui: filtro/ordino sempre su copie). Nessuna azione di gioco:
   niente acquisto, equip, loot o modifica di stato da questa sezione.
   ========================================================================= */

const RARITY_LABELS = {
  comune: "Comune", "non-comune": "Non comune", rara: "Rara",
  epica: "Epica", leggendaria: "Leggendaria", mitica: "Mitica"
};
const RANGE_LABELS = { vicino: "Vicino", medio: "Medio", lontano: "Lontano" };

/* Testo leggibile per ogni special, centralizzato in un solo posto (non
   ripetuto su card + dettaglio): rispecchia le regole reali applicate da
   engine/fortress-combat.js, mai inventato. */
const SPECIAL_INFO = {
  none: { label: "Nessuno", text: () => "Nessun effetto speciale." },
  rangeless: { label: "Gittata universale", text: () => "Nessun bonus né malus di gittata: funziona sempre allo stesso modo." },
  ignoreShield: {
    label: (n) => `Perfora Scudo (${n === 2 ? 2 : 1})`,
    text: (n) => (n === 2 ? "2 danni ignorano lo Scudo." : "1 danno ignora lo Scudo.")
  },
  critOnSix: { label: "Critico sul 6", text: () => "Con un 6 il dado vale 12." },
  rerollOnes: { label: "Rilancia gli 1", text: () => "Rilancia una volta ogni dado che mostra 1." },
  areaDamage: { label: "Danno ad area", text: () => "Colpisce anche fino a 2 nemici vicini al 50% del danno." },
  suppress: { label: "Marchia il bersaglio", text: () => "Il prossimo alleato che colpisce questo nemico tira un dado in più." },
  silent: { label: "Silenzioso", text: () => "Questo attacco non genera Rumore." },
  chainStrike: { label: "Colpo in catena", text: () => "Colpisce anche un secondo nemico vicino al 50% del danno." },
  executionerStrike: { label: "Colpo di grazia", text: () => "Contro un nemico già ferito (sotto metà vita) infligge danno extra." },
  silentKill: { label: "Uccisione silenziosa", text: () => "Se elimina il bersaglio: azzera il Rumore e blocca i Rinforzi per il resto dello scontro." }
};

function specialInfo(special) {
  const s = special || { type: "none" };
  const info = SPECIAL_INFO[s.type] || SPECIAL_INFO.none;
  return {
    label: typeof info.label === "function" ? info.label(s.n) : info.label,
    text: info.text(s.n)
  };
}

function capitalize(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }

/* Uniche fonti di verità per etichette categoria/rarità: quelle già esposte
   dal catalogo, mai un secondo elenco duplicato. */
const libraryCategories = () => window.FORTRESS_CATEGORIE_ARMI || {};
const libraryRarityOrder = () => (window.FORTRESS_ARMI_API && window.FORTRESS_ARMI_API.RARITY_ORDER) || Object.keys(RARITY_LABELS);

const libraryState = { search: "", category: "all", rarity: "all", sort: "catalogo" };

function populateLibraryFilters() {
  const catSel = $("fa-library-category");
  catSel.innerHTML = ['<option value="all">Tutte</option>']
    .concat(Object.entries(libraryCategories()).map(([key, label]) => `<option value="${key}">${label}</option>`))
    .join("");

  const raritySel = $("fa-library-rarity");
  raritySel.innerHTML = ['<option value="all">Tutte</option>']
    .concat(libraryRarityOrder().map((r) => `<option value="${r}">${RARITY_LABELS[r] || r}</option>`))
    .join("");

  const sortSel = $("fa-library-sort");
  sortSel.innerHTML = [
    ["catalogo", "Ordine catalogo"],
    ["name-asc", "Nome A-Z"],
    ["potenza-asc", "POTENZA crescente"],
    ["potenza-desc", "POTENZA decrescente"],
    ["rarity-asc", "Rarità crescente"],
    ["rarity-desc", "Rarità decrescente"]
  ].map(([value, label]) => `<option value="${value}">${label}</option>`).join("");
}

/* Ricerca globale e tollerante: non solo nome. Normalizza accenti e
   punteggiatura così "mitraglietta", "smg", "mina prossimita" e termini
   presenti in descrizione/ruolo trovano la stessa arma. */
function normalizeLibraryText(value) {
  return String(value || "")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}
function weaponSearchText(w) {
  const sp = specialInfo(w.special);
  const categoryLabel = libraryCategories()[w.category] || w.category;
  const rarityLabel = RARITY_LABELS[w.rarity] || w.rarity;
  return normalizeLibraryText([
    w.id, w.name, w.category, categoryLabel, w.rarity, rarityLabel,
    w.archetype, w.description, w.role, sp.label, sp.text,
    w.range, w.power, w.potenza
  ].join(" "));
}

/* Filtra e ordina SEMPRE su una copia: ARMI (window.FORTRESS_ARMI) non viene
   mai mutato da questa sezione. */
function getFilteredWeapons() {
  const q = normalizeLibraryText(libraryState.search);
  const filtered = ARMI.filter((w) => {
    if (libraryState.category !== "all" && w.category !== libraryState.category) return false;
    if (libraryState.rarity !== "all" && w.rarity !== libraryState.rarity) return false;
    if (q && !weaponSearchText(w).includes(q)) return false;
    return true;
  });

  const rarityOrder = libraryRarityOrder();
  switch (libraryState.sort) {
    case "name-asc": filtered.sort((a, b) => a.name.localeCompare(b.name, "it")); break;
    case "potenza-asc": filtered.sort((a, b) => a.potenza - b.potenza); break;
    case "potenza-desc": filtered.sort((a, b) => b.potenza - a.potenza); break;
    case "rarity-asc": filtered.sort((a, b) => rarityOrder.indexOf(a.rarity) - rarityOrder.indexOf(b.rarity)); break;
    case "rarity-desc": filtered.sort((a, b) => rarityOrder.indexOf(b.rarity) - rarityOrder.indexOf(a.rarity)); break;
    default: break; // "catalogo": ARMI.filter() preserva già l'ordine originale delle 100 armi
  }
  return filtered;
}

function libraryCardMarkup(w) {
  const sp = specialInfo(w.special);
  return `<article class="fa-lib-card" data-open-weapon="${w.id}" tabindex="0" role="button" aria-label="Dettagli di ${w.name}">
    <div class="fa-lib-card-img">${imgOrNothing(w.image, w.name, "fa-lib-img")}</div>
    <h3 class="fa-lib-name">${w.name}</h3>
    <span class="fa-rarity-tag rarity-${w.rarity}">${RARITY_LABELS[w.rarity] || w.rarity}</span>
    <div class="fa-lib-potenza">POTENZA <b>${w.potenza}</b></div>
    <div class="fa-lib-meta">
      <span>🎲 ${w.baseDice}</span>
      <span>📏 ${RANGE_LABELS[w.range] || w.range}</span>
      <span>${libraryCategories()[w.category] || w.category}</span>
    </div>
    <div class="fa-lib-special">${sp.label}</div>
  </article>`;
}

function renderLibraryGrid() {
  const list = getFilteredWeapons();
  const filtersActive = Boolean(libraryState.search) || libraryState.category !== "all" || libraryState.rarity !== "all";
  $("fa-library-count").textContent = filtersActive ? `${list.length} di ${ARMI.length} armi` : `${ARMI.length} armi`;
  $("fa-library-grid").innerHTML = list.length
    ? list.map(libraryCardMarkup).join("")
    : `<p class="fa-lib-empty">Nessuna arma trovata.</p>`;
}

function openWeaponDetail(id) {
  const w = arma(id);
  if (!w) return;
  const sp = specialInfo(w.special);
  $("fa-weapon-detail-content").innerHTML = `
    <button type="button" class="fa-btn fa-btn-ghost fa-modal-close" id="fa-weapon-detail-close">✕ Chiudi</button>
    <div class="fa-detail-img">${imgOrNothing(w.image, w.name, "fa-detail-img-el")}</div>
    <h2>${w.name}</h2>
    <span class="fa-rarity-tag rarity-${w.rarity}">${RARITY_LABELS[w.rarity] || w.rarity}</span>
    <p class="fa-detail-desc">${w.description || ""}</p>
    <div class="fa-detail-stats">
      <div><span>Categoria</span><b>${libraryCategories()[w.category] || w.category}</b></div>
      <div><span>Archetipo</span><b>${capitalize(w.archetype)}</b></div>
      <div><span>POTENZA</span><b>${w.potenza}</b></div>
      <div><span>Power</span><b>+${w.power}</b></div>
      <div><span>Dadi base</span><b>🎲 ${w.baseDice}</b></div>
      <div><span>Gittata</span><b>📏 ${RANGE_LABELS[w.range] || w.range}</b></div>
      ${Number.isFinite(w.demolitionBonus) && w.demolitionBonus > 0 ? `<div><span>Demolizione</span><b>💥 +${w.demolitionBonus}</b></div>` : ""}
    </div>
    <div class="fa-detail-special">
      <h3>${sp.label}</h3>
      <p>${sp.text}</p>
    </div>
    <button type="button" class="fa-btn fa-btn-primary" data-library-focus="${w.id}">VEDI NELL'INDICE ARMI</button>
  `;
  $("fa-weapon-detail").hidden = false;
}

function closeWeaponDetail() {
  $("fa-weapon-detail").hidden = true;
  $("fa-weapon-detail-content").innerHTML = "";
}

function focusWeaponInLibrary(id) {
  const w = arma(id);
  if (!w) return;
  libraryState.search = w.name;
  libraryState.category = "all";
  libraryState.rarity = "all";
  const search = $("fa-library-search"); if (search) search.value = w.name;
  const category = $("fa-library-category"); if (category) category.value = "all";
  const rarity = $("fa-library-rarity"); if (rarity) rarity.value = "all";
  renderLibraryGrid();
}

window.FORTRESS_LIBRARY_API = {
  openWeaponDetail,
  closeWeaponDetail,
  focusWeaponInLibrary,
  renderLibraryGrid,
  resetFilters() {
    libraryState.search = ""; libraryState.category = "all"; libraryState.rarity = "all";
    const search = $("fa-library-search"); if (search) search.value = "";
    const category = $("fa-library-category"); if (category) category.value = "all";
    const rarity = $("fa-library-rarity"); if (rarity) rarity.value = "all";
    renderLibraryGrid();
  }
};

function openLibrary() {
  $("fa-library").hidden = false;
  renderLibraryGrid();
}

function closeLibrary() {
  $("fa-library").hidden = true;
  closeWeaponDetail();
}

function bindLibraryEvents() {
  $("fa-open-library").addEventListener("click", openLibrary);
  $("fa-library-close").addEventListener("click", closeLibrary);

  $("fa-library-search").addEventListener("input", (ev) => {
    libraryState.search = ev.target.value;
    renderLibraryGrid();
  });
  $("fa-library-category").addEventListener("change", (ev) => {
    libraryState.category = ev.target.value;
    renderLibraryGrid();
  });
  $("fa-library-rarity").addEventListener("change", (ev) => {
    libraryState.rarity = ev.target.value;
    renderLibraryGrid();
  });
  $("fa-library-sort").addEventListener("change", (ev) => {
    libraryState.sort = ev.target.value;
    renderLibraryGrid();
  });

  $("fa-library-grid").addEventListener("click", (ev) => {
    const card = ev.target.closest("[data-open-weapon]");
    if (card) openWeaponDetail(card.dataset.openWeapon);
  });
  $("fa-library-grid").addEventListener("keydown", (ev) => {
    if (ev.key !== "Enter" && ev.key !== " ") return;
    const card = ev.target.closest("[data-open-weapon]");
    if (!card) return;
    ev.preventDefault();
    openWeaponDetail(card.dataset.openWeapon);
  });

  $("fa-library").addEventListener("click", (ev) => {
    if (ev.target === $("fa-library")) closeLibrary();
  });
  $("fa-weapon-detail").addEventListener("click", (ev) => {
    const focus = ev.target.closest("[data-library-focus]");
    if (focus) {
      const id = focus.dataset.libraryFocus;
      closeWeaponDetail();
      focusWeaponInLibrary(id);
      if (window.FORTRESS_GAME_UI_API && typeof window.FORTRESS_GAME_UI_API.openUtility === "function") {
        window.FORTRESS_GAME_UI_API.openUtility("armi");
      } else {
        openLibrary();
      }
      return;
    }
    if (ev.target === $("fa-weapon-detail") || ev.target.closest("#fa-weapon-detail-close")) closeWeaponDetail();
  });

  document.addEventListener("keydown", (ev) => {
    if (ev.key !== "Escape") return;
    if (!$("fa-weapon-detail").hidden) closeWeaponDetail();
    else if (!$("fa-library").hidden) closeLibrary();
  });
}

/* =========================================================================
   AVVIO
   ========================================================================= */

loadState();
bindEvents();
populateWardrobeFilters();
populateLibraryFilters();
bindLibraryEvents();
renderAll();
