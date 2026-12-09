/* =============================================================================
   MOTORE PURO — Guardaroba (skin cosmetiche)
   -----------------------------------------------------------------------------
   Nessun dado, nessun combattimento, nessuna regola di gioco qui: solo lo
   stato del possesso/equip delle skin, che sono e restano 100% estetiche.

   La Base di un personaggio non è una skin e non appartiene a questo stato:
   vive nel catalogo personaggi (catalog/fortress-characters.js) ed è il
   fallback automatico quando equippedByCharacter non ha nulla per quel
   characterId (nessuna skin equipaggiata, o skin rimossa).

   Lo stato non muta mai in place: ogni funzione ritorna un nuovo oggetto
   stato (o lo stesso, invariato, se l'azione non è permessa).
   ========================================================================== */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.FORTRESS_SKINS_CORE = api;
})(typeof window !== "undefined" ? window : (typeof globalThis !== "undefined" ? globalThis : null), function () {
  "use strict";

  /* ---------------------------------------------------------------------
     ECONOMIA — un portafoglio (in euro interi) per ogni personaggio.
     Si guadagna combattendo nel Deathmatch e si spende solo in skin del
     proprio personaggio. Tutti i numeri da ritoccare sono qui sotto.
     --------------------------------------------------------------------- */
  const PAYOUT = {
    win: 5,            /* vittoria normale di uno scontro (attacco > difesa) */
    epicWin: 8,        /* vittoria epica: scarto a proprio favore >= epicMargin */
    epicMargin: 4,
    perfectParry: 5,   /* parata perfetta: difesa supera l'attacco di almeno perfectMargin */
    perfectMargin: 4,
    capture: 3,        /* cattura di una creatura (bonus, in aggiunta allo scontro) */
    theft: 5,          /* furto riuscito di una creatura catturata */
    tournamentWin: 15  /* campione: vince l'intero Deathmatch */
  };

  /* Quanto guadagna ciascun combattente in UNO scontro. Gli animali/creature
     non guadagnano: passare isHuman=false. delta = attacco - difesa.
     Chi vince lo scontro (attacco > difesa) prende 5€, 8€ se epico.
     Chi para perfettamente (difesa >= attacco + 4) prende 5€. */
  function exchangePayout(delta, attackerIsHuman, defenderIsHuman) {
    const d = Number(delta) || 0;
    const attacker = attackerIsHuman && d > 0
      ? (d >= PAYOUT.epicMargin ? PAYOUT.epicWin : PAYOUT.win) : 0;
    const defender = defenderIsHuman && d <= -PAYOUT.perfectMargin ? PAYOUT.perfectParry : 0;
    return { attacker, defender };
  }

  function defaultState() {
    return { walletByCharacter: {}, ownedSkinIds: [], equippedByCharacter: {} };
  }

  function getBalance(state, characterId) {
    const w = state && state.walletByCharacter;
    return Math.max(0, Math.floor(Number(w && w[characterId]) || 0));
  }

  function totalBalance(state) {
    const w = (state && state.walletByCharacter) || {};
    return Object.keys(w).reduce((sum, id) => sum + getBalance(state, id), 0);
  }

  /* amount intero > 0; qualunque altro valore lascia lo stato invariato */
  function addMoney(state, characterId, amount) {
    const n = Math.floor(Number(amount));
    if (!characterId || !Number.isFinite(n) || n <= 0) return state;
    return Object.assign({}, state, {
      walletByCharacter: Object.assign({}, state.walletByCharacter, { [characterId]: getBalance(state, characterId) + n })
    });
  }

  /* V67: spesa dal portafoglio di un personaggio (negozio dell'Arena).
     Se il saldo non basta, o l'importo non è un intero positivo, lo stato resta invariato. */
  function spendMoney(state, characterId, amount) {
    const n = Math.floor(Number(amount));
    if (!characterId || !Number.isFinite(n) || n <= 0) return state;
    const balance = getBalance(state, characterId);
    if (balance < n) return state;
    return Object.assign({}, state, {
      walletByCharacter: Object.assign({}, state.walletByCharacter, { [characterId]: balance - n })
    });
  }

  /* V71: dono da un personaggio a un altro. I soldi passano interi e restano nel totale:
     se mancano soldi, l'importo non è un intero positivo (niente arrotondamenti) o i due personaggi coincidono,
     lo stato resta invariato. */
  function transferMoney(state, fromId, toId, amount) {
    const n = Number(amount);
    if (!fromId || !toId || fromId === toId || !Number.isInteger(n) || n <= 0) return state;
    const balance = getBalance(state, fromId);
    if (balance < n) return state;
    return Object.assign({}, state, {
      walletByCharacter: Object.assign({}, state.walletByCharacter, {
        [fromId]: balance - n,
        [toId]: getBalance(state, toId) + n
      })
    });
  }

  function findSkin(catalog, id) {
    return (catalog || []).find((s) => s.id === id) || null;
  }

  function ownsSkin(state, skin) {
    if (!skin) return false;
    return Array.isArray(state.ownedSkinIds) && state.ownedSkinIds.indexOf(skin.id) !== -1;
  }

  function canBuy(state, skin) {
    if (!skin || !skin.assetReady) return false;
    if (ownsSkin(state, skin)) return false;
    return getBalance(state, skin.characterId) >= skin.price;
  }

  function buySkin(state, catalog, skinId) {
    const skin = findSkin(catalog, skinId);
    if (!canBuy(state, skin)) return state;
    return Object.assign({}, state, {
      walletByCharacter: Object.assign({}, state.walletByCharacter, {
        [skin.characterId]: getBalance(state, skin.characterId) - skin.price
      }),
      ownedSkinIds: state.ownedSkinIds.concat(skin.id)
    });
  }

  function canEquip(state, skin) {
    if (!skin || !skin.assetReady) return false;
    return ownsSkin(state, skin);
  }

  function equipSkin(state, catalog, skinId) {
    const skin = findSkin(catalog, skinId);
    if (!canEquip(state, skin)) return state;
    return Object.assign({}, state, {
      equippedByCharacter: Object.assign({}, state.equippedByCharacter, { [skin.characterId]: skin.id })
    });
  }

  /* rimuove la skin equipaggiata per quel personaggio: la UI torna a
     mostrare automaticamente la Base (getCharacterDisplayImage) */
  function unequipSkin(state, characterId) {
    if (!getEquippedSkinId(state, characterId)) return state;
    const equippedByCharacter = Object.assign({}, state.equippedByCharacter);
    delete equippedByCharacter[characterId];
    return Object.assign({}, state, { equippedByCharacter });
  }

  function getEquippedSkinId(state, characterId) {
    return (state.equippedByCharacter && state.equippedByCharacter[characterId]) || null;
  }

  /* null quando il personaggio è alla Base (mai equipaggiato, o rimosso) */
  function getEquippedSkin(state, catalog, characterId) {
    const id = getEquippedSkinId(state, characterId);
    if (!id) return null;
    const skin = findSkin(catalog, id);
    return (skin && skin.characterId === characterId) ? skin : null;
  }

  /* unica funzione che la UI (schede personaggio, token mappa, setup) deve
     interrogare per sapere quale immagine mostrare: skin equipaggiata, o
     in sua assenza la Base canonica del personaggio */
  function getCharacterDisplayImage(state, catalog, characters, characterId) {
    const skin = getEquippedSkin(state, catalog, characterId);
    if (skin) return skin.image;
    const character = (characters || []).find((c) => c.id === characterId);
    return character ? character.image : "";
  }

  return {
    PAYOUT, exchangePayout, getBalance, totalBalance, addMoney, spendMoney, transferMoney,
    capturePayout: () => PAYOUT.capture, theftPayout: () => PAYOUT.theft, tournamentWinPayout: () => PAYOUT.tournamentWin,
    defaultState, findSkin, ownsSkin,
    canBuy, buySkin, canEquip, equipSkin, unequipSkin,
    getEquippedSkinId, getEquippedSkin, getCharacterDisplayImage
  };
});
