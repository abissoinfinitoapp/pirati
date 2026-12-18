const test = require("node:test");
const assert = require("node:assert/strict");
const skins = require("../engine/fortress-skins-core.js");
const lottery = require("../engine/fortress-lottery-core.js");

const start = () => Object.assign(skins.defaultState(), { ticketsByCharacter: {}, lotteryLog: [] });
const COMPANIONS = { companionIds: ["gatto", "troll", "dragone"] };
const money = lottery.PRIZES.filter((p) => p.kind !== "companion");

test("la tabella premi vale 100% e il valore medio resta tra 17€ e 21€", () => {
  const total = lottery.PRIZES.reduce((s, p) => s + p.weight, 0);
  assert.ok(Math.abs(total - 100) < 1e-9, "somma pesi " + total);
  assert.ok(lottery.averagePrize() > 17 && lottery.averagePrize() < 21, "media " + lottery.averagePrize());
  assert.ok(money.every((p) => Number.isInteger(p.amount) && p.amount > 0));
  assert.equal(lottery.PRIZES.filter((p) => p.kind === "companion").length, 1);
});

test("drawPrize rispetta i confini dei pesi (compagno possibile)", () => {
  const amount = (r) => { const p = lottery.drawPrize(() => r, COMPANIONS); return p.kind === "companion" ? "compagno" : p.amount; };
  assert.equal(amount(0), 1);
  assert.equal(amount(0.0001), 1);
  assert.equal(amount(0.1199), 1);
  assert.equal(amount(0.1201), 2);
  assert.equal(amount(0.2799), 2);
  assert.equal(amount(0.2801), 5);
  assert.equal(amount(0.5349), 5);
  assert.equal(amount(0.5351), 10);
  assert.equal(amount(0.7349), 10);
  assert.equal(amount(0.7351), 20);
  assert.equal(amount(0.8449), 20);
  assert.equal(amount(0.8451), 50);
  assert.equal(amount(0.9099), 50);
  assert.equal(amount(0.9101), 100);
  assert.equal(amount(0.9499), 100);
  assert.equal(amount(0.9501), 200);
  assert.equal(amount(0.9649), 200);
  assert.equal(amount(0.9651), 500);
  assert.equal(amount(0.9689), 500);
  assert.equal(amount(0.9691), 1000);
  assert.equal(amount(0.9699), 1000);
  assert.equal(amount(0.9701), "compagno");
  assert.equal(amount(0.99999), "compagno");
});

test("senza compagni disponibili il premio compagno non esce mai", () => {
  for (const opts of [undefined, {}, { companionIds: [] }]) {
    for (const r of [0, 0.5, 0.96, 0.97, 0.99, 0.99999]) {
      assert.notEqual(lottery.drawPrize(() => r, opts).kind, "companion", `r=${r}`);
    }
  }
  assert.equal(lottery.drawPrize(() => 0.99999).amount, 1000);
});

test("su molte estrazioni la frequenza dei premi segue la tabella", () => {
  let seed = 12345;
  const rng = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
  const counts = {};
  const N = 100000;
  for (let i = 0; i < N; i++) {
    const p = lottery.drawPrize(rng, COMPANIONS);
    const key = p.kind === "companion" ? "compagno" : p.amount;
    counts[key] = (counts[key] || 0) + 1;
  }
  for (const p of lottery.PRIZES) {
    const got = (counts[p.kind === "companion" ? "compagno" : p.amount] || 0) / N * 100;
    assert.ok(Math.abs(got - p.weight) < 0.6, `premio ${p.label}: atteso ${p.weight}% trovato ${got.toFixed(2)}%`);
  }
});

test("addTickets: solo interi positivi; lo stato di partenza non cambia", () => {
  const s = start();
  const t = lottery.addTickets(s, "duck", 2);
  assert.equal(lottery.getTickets(t, "duck"), 2);
  assert.equal(lottery.getTickets(s, "duck"), 0);
  for (const bad of [0, -1, 1.5, "x", null, NaN]) assert.equal(lottery.addTickets(s, "duck", bad), s, String(bad));
  assert.equal(lottery.addTickets(s, "", 1), s);
});

test("fine torneo: un biglietto a testa, una volta sola anche con doppioni", () => {
  const s = lottery.addTickets(start(), "duck", 1);
  const t = lottery.awardTournamentTickets(s, ["duck", "cat", "cat", "", null, "ghost"]);
  assert.equal(lottery.getTickets(t, "duck"), 2);
  assert.equal(lottery.getTickets(t, "cat"), 1);
  assert.equal(lottery.getTickets(t, "ghost"), 1);
  assert.equal(lottery.totalTickets(t), 4);
});

test("il campione guadagna un biglietto in più; chi non è tra i presenti non conta", () => {
  const t = lottery.awardTournamentTickets(start(), ["duck", "cat", "ghost"], ["cat"]);
  assert.equal(lottery.getTickets(t, "duck"), 1);
  assert.equal(lottery.getTickets(t, "cat"), 2);
  assert.equal(lottery.getTickets(t, "ghost"), 1);
  const fuori = lottery.awardTournamentTickets(start(), ["duck"], ["cat"]);
  assert.equal(lottery.getTickets(fuori, "cat"), 0);
  assert.equal(lottery.getTickets(fuori, "duck"), 1);
  const doppio = lottery.awardTournamentTickets(start(), ["cat", "cat"], ["cat", "cat"]);
  assert.equal(lottery.getTickets(doppio, "cat"), 2);
  assert.equal(lottery.TICKETS_FOR_CHAMPION, 1);
});

test("playTicket consuma un solo biglietto e accredita il premio", () => {
  const s = lottery.addTickets(lottery.addTickets(start(), "duck", 3), "cat", 1);
  const { state, prize } = lottery.playTicket(s, "duck", () => 0.2, "2026-12-10T10:00:00Z");
  assert.equal(prize.amount, 2);
  assert.equal(lottery.getTickets(state, "duck"), 2);
  assert.equal(lottery.getTickets(state, "cat"), 1);
  assert.equal(skins.getBalance(state, "duck"), 2);
  assert.equal(skins.getBalance(state, "cat"), 0);
  assert.deepEqual(state.lotteryLog[0], { characterId: "duck", amount: 2, label: "Piccola vincita", at: "2026-12-10T10:00:00Z" });
  assert.equal(lottery.getTickets(s, "duck"), 3, "lo stato di partenza non cambia");
});

test("premio compagno: biglietto consumato, nessun euro, il compagno è scelto tra quelli disponibili", () => {
  const s = lottery.addTickets(start(), "duck", 2);
  const { state, prize } = lottery.playTicket(s, "duck", () => 0.99, "t1", COMPANIONS);
  assert.equal(prize.kind, "companion");
  assert.equal(prize.companionId, "dragone");
  assert.equal(lottery.getTickets(state, "duck"), 1);
  assert.equal(skins.getBalance(state, "duck"), 0);
  assert.deepEqual(state.lotteryLog[0], { characterId: "duck", amount: 0, label: "Un compagno!", at: "t1", kind: "companion", companionId: "dragone" });
  // sequenza di rng: prima il premio, poi il compagno
  const seq = [0.9701, 0.0]; let i = 0;
  const r2 = lottery.playTicket(s, "duck", () => seq[i++], "t2", COMPANIONS);
  assert.equal(r2.prize.companionId, "gatto");
});

test("chi non può ricevere un compagno non lo vince: il biglietto paga in euro", () => {
  const s = lottery.addTickets(start(), "duck", 1);
  const r = lottery.playTicket(s, "duck", () => 0.99999, "t", { companionIds: [] });
  assert.equal(r.prize.amount, 1000);
  assert.equal(skins.getBalance(r.state, "duck"), 1000);
});

test("senza biglietti non si gioca e non si guadagna nulla", () => {
  const s = lottery.addTickets(start(), "cat", 1);
  const r = lottery.playTicket(s, "duck", () => 0);
  assert.equal(r.prize, null);
  assert.equal(r.state, s);
  assert.equal(lottery.playTicket(s, "", () => 0).state, s);
});

test("un biglietto giocato è consumato: il secondo tentativo non paga", () => {
  let s = lottery.addTickets(start(), "duck", 1);
  s = lottery.playTicket(s, "duck", () => 0.99).state;
  assert.equal(lottery.getTickets(s, "duck"), 0);
  const again = lottery.playTicket(s, "duck", () => 0.99);
  assert.equal(again.prize, null);
  assert.equal(skins.getBalance(again.state, "duck"), skins.getBalance(s, "duck"));
});

test("il registro tiene solo le ultime estrazioni e non tocca skin e portafoglio degli altri", () => {
  let s = Object.assign(lottery.addTickets(start(), "duck", 30), { ownedSkinIds: ["x"], equippedByCharacter: { duck: "x" } });
  for (let i = 0; i < 25; i++) s = lottery.playTicket(s, "duck", () => 0, "t" + i).state;
  assert.equal(s.lotteryLog.length, lottery.LOG_SIZE);
  assert.equal(s.lotteryLog[0].at, "t24");
  assert.deepEqual(s.ownedSkinIds, ["x"]);
  assert.deepEqual(s.equippedByCharacter, { duck: "x" });
  assert.equal(skins.getBalance(s, "duck"), 25);
  assert.equal(lottery.getTickets(s, "duck"), 5);
});
