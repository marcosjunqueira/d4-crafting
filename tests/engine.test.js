const test = require("node:test");
const assert = require("node:assert");
const E = require("../engine.js");

const goal = [
  { type: "Sapphire", tier: "fhoradric", qty: 5 },
  { type: "Ruby", tier: "fhoradric", qty: 1 },
  { type: "Emerald", tier: "fhoradric", qty: 3 },
];

test("exemplo: 9 Flawless Horadric = 225 Grand", () => {
  const p = E.planGems(goal, {});
  assert.deepStrictEqual(p.fragNeed, { Sapphire: 125e6, Ruby: 25e6, Emerald: 75e6 });
  assert.strictEqual(p.soul, 225 * 300);
  assert.strictEqual(p.gold, 225 * 1e7);
  assert.strictEqual(p.crafts[0].tier.id, "grand");
});

test("estoque de gemas abate em cascata", () => {
  const p = E.planGems([{ type: "Ruby", tier: "fhoradric", qty: 1 }],
    { gems: { "Ruby:horadric": 4, "Ruby:grand": 2 } });
  assert.strictEqual(p.fragNeed.Ruby, 3e6);
});

test("converte sobras, direto e em cadeia", () => {
  const direct = E.convertFragments({ Emerald: 200000 }, { Ruby: 150000, Sapphire: 150000 });
  assert.strictEqual(direct.stock.Emerald, 200000);
  const chain = E.convertFragments({ Emerald: 200000 }, { Topaz: 150000, Sapphire: 300000 });
  assert.strictEqual(chain.stock.Emerald, 200000);
});

test("não converte o que as metas já consomem", () => {
  const r = E.convertFragments({ Emerald: 200000, Ruby: 150000 }, { Ruby: 150000, Sapphire: 150000 });
  assert.deepStrictEqual(r.steps, {});
  // sem lote inteiro, não converte
  assert.deepStrictEqual(E.convertFragments({ Emerald: 200000 }, { Ruby: 149999, Sapphire: 900000 }).steps, {});
});

test("runas: falta e fabricação com a base", () => {
  const r = E.planRunes([{ slot: "ring", qty: 1 }], { runes: { Mot: 3, Yax: 1, Ner: 2 } });
  const by = Object.fromEntries(r.rows.map(x => [x.rune, x]));
  assert.strictEqual(by.Tam.craftable, 2);
  assert.strictEqual(by.Mot.missing, 0);
  assert.strictEqual(by.Yax.missing, 2);
  assert.strictEqual(r.spark, 3);
});

test("rota de bosses agrupa itens", () => {
  const p = E.planBosses([
    { name: "A", pool: "dedicated", bosses: ["Duriel"] },
    { name: "B", pool: "dedicated", bosses: ["Andariel", "Duriel"] },
    { name: "C", pool: "shared", bosses: [] },
  ]);
  assert.deepStrictEqual(p.route, { Duriel: ["A", "B"] });
  assert.deepStrictEqual(p.shared, ["C"]);
});

test("escolhe o prisma com menos opções", () => {
  const pool = { Ring: { Big: ["x", "y", "z"], Small: ["x", "y"] } };
  assert.strictEqual(E.bestPrism(pool.Ring, "x").prism, "Small");
  const p = E.planAffixes({ slot: "Ring", qty: 1, affixes: [{ affix: "x", mode: "swap" }] }, pool);
  assert.strictEqual(p.mats["Refined Primordial Dust"], 1);
});

test("fases: junta o que já está no estoque primeiro", () => {
  const ph = E.planPhases([{ type: "Ruby", tier: "fhoradric", qty: 1 }], { gems: { "Ruby:horadric": 5 } });
  assert.deepStrictEqual(ph.map(p => [p.crafts, p.combines, p.grands, p.ready]), [[0, 1, 0, true]]);
});

const mine = { frags: { Sapphire: 2297000, Ruby: 946000, Emerald: 833000, Topaz: 11800000 },
  gems: { "Ruby:horadric": 1, "Emerald:horadric": 1, "Sapphire:grand": 5 },
  mats: { soul: 5902, gold: 193185497 } };

test("fases: prioridade para a Safira, convertendo os outros fragmentos", () => {
  const first = E.planPhases(goal, mine)[0];
  assert.deepStrictEqual([first.type, first.grands, first.partial], ["Sapphire", 4, 3]);
  assert.strictEqual(first.missing.frag, 4e6 - 2297000 - 5 * 200000);
});

test("fases: o Rubi engastado só muda quando der para virar Impecável", () => {
  const ruby = E.planPhases(goal, mine).filter(p => p.type === "Ruby");
  assert.deepStrictEqual(ruby.map(p => [p.crafts, p.combines, p.grands]), [[4, 1, 20]]);
});

test("fases: nenhum espaço piora e o total fecha", () => {
  const ph = E.planPhases(goal, mine);
  const slots = { Sapphire: 5, Ruby: 1, Emerald: 3 };
  const now = { Sapphire: [0, 0, 5], Ruby: [0, 1, 0], Emerald: [0, 1, 0] };
  const sock = (t, [f, h, g]) =>
    [...Array(f).fill(3), ...Array(h).fill(2), ...Array(g).fill(1), 0, 0, 0, 0, 0].slice(0, slots[t]);
  for (const p of ph) {
    const next = [p.after.fhoradric, p.after.horadric, p.after.grand];
    const before = sock(p.type, now[p.type]);
    sock(p.type, next).forEach((q, i) => assert.ok(q >= before[i]));
    now[p.type] = next;
  }
  assert.deepStrictEqual(now, { Sapphire: [5, 0, 0], Ruby: [1, 0, 0], Emerald: [3, 0, 0] });
  assert.strictEqual(ph.reduce((n, p) => n + p.grands, 0), 120 + 20 + 70);
});

test("alma esquecida: fabrica em cadeia com 70 para 10", () => {
  const mats = { soul: 1, "Iron Chunk": 490, Rawhide: 0 }; // 7 transmutações de ferro
  assert.strictEqual(E.available(mats, "soul"), 1); // 70 cristais → 10 fragmentos, ainda sem alma
  mats["Iron Chunk"] = 3430; // 490 cristais → 70 fragmentos → 10 almas
  assert.strictEqual(E.available(mats, "soul"), 11);
  const steps = {};
  assert.strictEqual(E.take(mats, "soul", 5, steps), 5);
  assert.deepStrictEqual([mats.soul, mats["Iron Chunk"], steps["Baleful Fragment>soul"]], [6, 0, 1]);
});

test("alma esquecida: estoque do jogador rende 17592", () => {
  assert.strictEqual(E.available({ soul: 5902, "Iron Chunk": 16100, Rawhide: 10900,
    "Veiled Crystal": 106000, "Baleful Fragment": 66200 }, "soul"), 17592);
});

test("reforja: só com a sobra, como no jogo", () => {
  const groups = E.planReforge({ Ohm: 10, Yul: 1, Tam: 7 }, { Tam: 3 });
  const rows = groups.flatMap(g => g.rows);
  assert.deepStrictEqual(rows.map(r => [r.rune, r.times]), [["Tam", 1], ["Ohm", 3]]);
});

test("fases: mantém as 5 engastadas", () => {
  const goalS = [{ type: "Sapphire", tier: "fhoradric", qty: 5 }];
  const inv = { gems: { "Sapphire:grand": 5 }, frags: { Sapphire: 2297000 }, mats: { soul: 5902, gold: 193185497 } };
  const ph = E.planPhases(goalS, inv);
  assert.strictEqual(ph[0].grands, 4);
  assert.strictEqual(ph[0].ready, false);
  assert.strictEqual(ph[0].partial, 2);
  for (const p of ph) assert.ok(p.after.grand + p.after.horadric + p.after.fhoradric >= 5);
  // no fim não sobra Grandiosa: 125 no total, 5 já existiam
  assert.strictEqual(ph.reduce((n, p) => n + p.grands, 0), 120);
  const end = ph[ph.length - 1].after;
  assert.deepStrictEqual([end.grand, end.horadric, end.fhoradric], [0, 0, 5]);
});

test("topázio: vira Safira com a Esmeralda que ainda vai ser farmada", () => {
  const t = E.planTopaz(E.planPhases(goal, mine), mine);
  // 78 lotes no estoque, 5 já usados nas fases
  assert.deepStrictEqual(t.routes, [{ from: "Emerald", to: "Sapphire", lots: 73, next: 150000 - 83000 }]);
  assert.strictEqual(t.saved, 73 * 50000);
  assert.strictEqual(t.missing.Sapphire - t.farm.Sapphire, 73 * 200000);
  assert.strictEqual(t.farm.Emerald - t.missing.Emerald, 73 * 150000);
});

test("marcar: lotes e depois Grandiosas avançam o plano", () => {
  const inv = structuredClone({ runes: {}, ...mine });
  E.applyConvert(inv, "Sapphire", 5);
  assert.deepStrictEqual([inv.frags.Sapphire, inv.frags.Emerald, inv.frags.Topaz], [3297000, 83000, 11050000]);
  const p = E.planPhases(goal, inv)[0];
  assert.deepStrictEqual([p.partial, p.conversions], [3, {}]);
  E.applyGrands(inv, "Sapphire", 3);
  assert.deepStrictEqual([inv.gems["Sapphire:grand"], inv.frags.Sapphire, inv.mats.soul, inv.mats.gold],
    [8, 297000, 5002, 163185497]);
  assert.strictEqual(E.planPhases(goal, inv)[0].grands, 1);
});

test("marcar: mítico só com tudo em mãos", () => {
  const inv = { runes: { Vex: 3, Thul: 3, Kry: 4 }, mats: { spark: 3, gold: 6e6 } };
  assert.ok(E.canMythic(inv, "boots"));
  E.applyMythic(inv, "boots");
  assert.deepStrictEqual([inv.runes.Kry, inv.mats.spark, inv.mats.gold], [1, 0, 1e6]);
  assert.ok(!E.canMythic(inv, "boots"));
});

test("transmutação: fragmento nefasto custa 175 mil de ouro, como na tela do jogo", () => {
  const steps = { "Veiled Crystal>Baleful Fragment": 77 };
  assert.strictEqual(E.refineGold(steps), 13475000);
  const mats = { "Veiled Crystal": 55300, gold: 83543031 };
  E.applyRefine(mats, steps);
  assert.deepStrictEqual(mats, { "Veiled Crystal": 49910, "Baleful Fragment": 770, gold: 70068031 });
});

test("transmutação: ouro de cada receita", () => {
  assert.strictEqual(E.refineGold({ "Iron Chunk>Veiled Crystal": 1, "Rawhide>Veiled Crystal": 1,
    "Veiled Crystal>Baleful Fragment": 1, "Baleful Fragment>soul": 1 }), 385000);
});

test("almas: transmuta só o que o ouro atual paga, já contando as gemas", () => {
  const mats = { gold: 212035156, "Baleful Fragment": 200000 };
  const p = E.planSouls(mats, 190 * 300);
  assert.strictEqual(p.grands, 13); // cada uma: 10M da gema + 5,25M das almas
  assert.ok(p.gold <= mats.gold);
  assert.deepStrictEqual(p.steps, { "Baleful Fragment>soul": 390 });
  assert.deepStrictEqual(E.planSouls({ gold: 212035156, soul: 5902 }, 190 * 300).steps, {});
});
