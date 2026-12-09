const test = require("node:test");
const assert = require("node:assert/strict");
const skins = require("../engine/fortress-skins-core.js");
const lottery = require("../engine/fortress-lottery-core.js");

const start = () => Object.assign(skins.defaultState(), { ticketsByCharacter: {}, lotteryLog: [] });

test("la tabella premi vale 100% e il valore medio resta sotto i 6€", () => {
  const total = lottery.PRIZES.reduce((s, p) => s + p.weight, 0);
  assert.ok(Math.abs(total - 100) < 1e-9, "somma pesi " + total);
  assert.ok(lottery.averagePrize() > 3 && lottery.averagePrize() < 6, "media " + lottery.averagePrize());
  assert.ok(lottery.PRIZES.every((p) => Number.isInteger(p.amount) && p.amount > 0));
});

test("drawPrize rispetta i confini dei pesi", () => {
  assert.equal(lottery.drawPrize(() => 0).amount, 1);
  assert.equal(lottery.drawPrize(() => 0.3599).amount, 1);
  assert.equal(lottery.drawPrize(() => 0.36).amount, 2);
  assert.equal(lottery.drawPrize(() => 0.9949).amount, 50);
  assert.equal(lottery.drawPrize(() => 0.995).amount, 100);
  assert.equal(lottery.drawPrize(() => 0.99999).amount, 100);
});

test("su molte estrazioni la frequenza dei premi segue la tabella", () => {
  let seed = 12345;
  const rng = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
  const counts = {};
  const N = 100000;
  for (let i = 0; i < N; i++) { const a = lottery.drawPrize(rng).amount; counts[a] = (counts[a] || 0) + 1; }
  for (const p of lottery.PRIZES) {
    const got = (counts[p.amount] || 0) / N * 100;
    assert.ok(Math.abs(got - p.weight) < 0.6, `premio ${p.amount}€: atteso ${p.weight}% trovato ${got.toFixed(2)}%`);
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

test("playTicket consuma un solo biglietto e accredita il premio", () => {
  const s = lottery.addTickets(lottery.addTickets(start(), "duck", 3), "cat", 1);
  const { state, prize } = lottery.playTicket(s, "duck", () => 0.4, "2026-12-10T10:00:00Z");
  assert.equal(prize.amount, 2);
  assert.equal(lottery.getTickets(state, "duck"), 2);
  assert.equal(lottery.getTickets(state, "cat"), 1);
  assert.equal(skins.getBalance(state, "duck"), 2);
  assert.equal(skins.getBalance(state, "cat"), 0);
  assert.deepEqual(state.lotteryLog[0], { characterId: "duck", amount: 2, label: "Piccola vincita", at: "2026-12-10T10:00:00Z" });
  assert.equal(lottery.getTickets(s, "duck"), 3, "lo stato di partenza non cambia");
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
