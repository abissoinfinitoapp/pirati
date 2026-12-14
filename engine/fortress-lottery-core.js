/* =============================================================================
   MOTORE PURO — Lotteria
   -----------------------------------------------------------------------------
   Ogni giocatore che partecipa a un Deathmatch fino alla fine guadagna un
   biglietto. I biglietti sono del personaggio (come il portafoglio) e si
   giocano uno alla volta, quando si vuole: l'estrazione consuma il biglietto
   e accredita subito il premio in € nel portafoglio del personaggio.

   Lo stato non muta mai in place: ogni funzione ritorna un nuovo oggetto
   stato (o lo stesso, invariato, se l'azione non è permessa). Il sorteggio
   riceve l'rng dal chiamante, così i test sono deterministici.

   Premi: euro nel portafoglio, oppure (raro) un compagno dell'Arena. I biglietti
   guadagnati: 1 a testa, 2 al campione.
   Campi aggiunti allo stato dell'app: ticketsByCharacter, lotteryLog.
   Tutti i numeri da ritoccare sono nella tabella PRIZES.
   ========================================================================== */
(function (root, factory) {
  const skinsCore = typeof module === "object" && module.exports
    ? require("./fortress-skins-core.js")
    : root.FORTRESS_SKINS_CORE;
  const api = factory(skinsCore);
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.FORTRESS_LOTTERY_CORE = api;
})(typeof window !== "undefined" ? window : (typeof globalThis !== "undefined" ? globalThis : null), function (skinsCore) {
  "use strict";

  /* Premi in €: weight = probabilità in %, la somma deve fare 100.
     Valore medio circa 11,5€ a biglietto (prima 4,7€: nei test con 10 giocatori non si
     vinceva mai più di 5€). Taglie medie fino a 1000€ ultrararo (1 su 2000): niente limiti. */
  const PRIZES = Object.freeze([
    Object.freeze({ amount: 1,    weight: 21.25, label: "Un pensierino" }),
    Object.freeze({ amount: 2,    weight: 21,    label: "Piccola vincita" }),
    Object.freeze({ amount: 5,    weight: 25,    label: "Bella vincita" }),
    Object.freeze({ amount: 10,   weight: 15,    label: "Ottima vincita" }),
    Object.freeze({ amount: 20,   weight: 8,     label: "Gran vincita" }),
    Object.freeze({ amount: 50,   weight: 4,     label: "Super vincita" }),
    Object.freeze({ amount: 100,  weight: 2,     label: "JACKPOT" }),
    Object.freeze({ amount: 200,  weight: 0.5,   label: "MEGA JACKPOT" }),
    Object.freeze({ amount: 500,  weight: 0.2,   label: "JACKPOT LEGGENDARIO" }),
    Object.freeze({ amount: 1000, weight: 0.05,  label: "IL TESORO DEL RE PIRATA" }),
    /* Un compagno a sorpresa (nessun €). Esce solo a chi può riceverlo: chi ne ha già uno
       non lo pesca (vedi options.companionIds), gli altri premi restano con gli stessi pesi relativi. */
    Object.freeze({ kind: "companion", amount: 0, weight: 3, label: "Un compagno!" })
  ]);

  const TICKETS_PER_TOURNAMENT = 1;
  const TICKETS_FOR_CHAMPION = 1;   /* in più, al campione del torneo */
  const LOG_SIZE = 20;

  function getTickets(state, characterId) {
    const t = state && state.ticketsByCharacter;
    return Math.max(0, Math.floor(Number(t && t[characterId]) || 0));
  }

  function totalTickets(state) {
    const t = (state && state.ticketsByCharacter) || {};
    return Object.keys(t).reduce((sum, id) => sum + getTickets(state, id), 0);
  }

  /* amount intero > 0; qualunque altro valore lascia lo stato invariato */
  function addTickets(state, characterId, amount) {
    const n = Number(amount);
    if (!characterId || !Number.isInteger(n) || n <= 0) return state;
    return Object.assign({}, state, {
      ticketsByCharacter: Object.assign({}, state.ticketsByCharacter, { [characterId]: getTickets(state, characterId) + n })
    });
  }

  /* Fine torneo: un biglietto a ciascun personaggio presente (anche se compare due volte),
     più uno extra ai campioni (che devono essere tra i presenti). */
  function awardTournamentTickets(state, characterIds, championIds) {
    let next = state;
    const seen = new Set();
    const champions = new Set(championIds || []);
    for (const id of characterIds || []) {
      if (!id || seen.has(id)) continue;
      seen.add(id);
      next = addTickets(next, id, TICKETS_PER_TOURNAMENT + (champions.has(id) ? TICKETS_FOR_CHAMPION : 0));
    }
    return next;
  }

  function hasCompanions(options) {
    return !!(options && Array.isArray(options.companionIds) && options.companionIds.length);
  }

  /* rng() in [0,1): sceglie un premio secondo i pesi.
     Il compagno è estraibile solo se options.companionIds non è vuoto. */
  function drawPrize(rng, options) {
    const pool = hasCompanions(options) ? PRIZES : PRIZES.filter((p) => p.kind !== "companion");
    const total = pool.reduce((s, p) => s + p.weight, 0);
    let r = (typeof rng === "function" ? rng() : Math.random()) * total;
    for (const p of pool) {
      if (r < p.weight) return p;
      r -= p.weight;
    }
    return pool[pool.length - 1];
  }

  /* Valore medio in € a biglietto (il compagno conta zero). */
  function averagePrize() {
    const total = PRIZES.reduce((s, p) => s + p.weight, 0);
    return PRIZES.reduce((s, p) => s + p.amount * p.weight, 0) / total;
  }

  /* Gioca UN biglietto del personaggio: lo consuma e accredita il premio.
     Senza biglietti lo stato resta invariato e prize è null. */
  function playTicket(state, characterId, rng, now, options) {
    if (!characterId || getTickets(state, characterId) < 1) return { state, prize: null };
    const rand = typeof rng === "function" ? rng : Math.random;
    let prize = drawPrize(rand, options);
    const extra = {};
    let credited = state;
    if (prize.kind === "companion") {
      /* il chiamante consegna il compagno: qui si sceglie solo quale */
      const ids = options.companionIds;
      const companionId = ids[Math.min(ids.length - 1, Math.floor(rand() * ids.length))];
      prize = Object.assign({}, prize, { companionId });
      extra.kind = "companion";
      extra.companionId = companionId;
    } else {
      credited = skinsCore.addMoney(state, characterId, prize.amount);
    }
    const entry = Object.assign({ characterId, amount: prize.amount, label: prize.label, at: now || new Date().toISOString() }, extra);
    const next = Object.assign({}, credited, {
      ticketsByCharacter: Object.assign({}, credited.ticketsByCharacter, { [characterId]: getTickets(state, characterId) - 1 }),
      lotteryLog: [entry].concat(Array.isArray(state.lotteryLog) ? state.lotteryLog : []).slice(0, LOG_SIZE)
    });
    return { state: next, prize };
  }

  return { PRIZES, TICKETS_PER_TOURNAMENT, TICKETS_FOR_CHAMPION, LOG_SIZE, getTickets, totalTickets, addTickets, awardTournamentTickets, drawPrize, averagePrize, playTicket };
});
