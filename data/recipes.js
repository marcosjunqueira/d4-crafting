// Receitas transcritas do Maxroll (consultado em 2026-12-26):
//   /d4/resources/crafting-cheat-sheet, /horadric-cube, /jeweler-gems-socketing
// Se um patch mudar um custo, edite aqui.
(function (root) {
  const GEM_TYPES = ["Ruby", "Sapphire", "Emerald", "Topaz", "Amethyst", "Diamond", "Skull"];

  // Níveis abaixo de Grandiosa ficam de fora: viram fragmentos direto no jogo.
  const GEM_TIERS = [
    { id: "grand", name: "Grand", frag: 1e6, soul: 300, gold: 1e7 },
    { id: "horadric", name: "Horadric", from: "grand", n: 5 },
    { id: "fhoradric", name: "Flawless Horadric", from: "horadric", n: 5 },
  ];

  // Joalheiro: 150 de A + 150 de B = 200 de C, feito só em lotes de 1000 (150K + 150K = 200K)
  const CONVERSION = { in: 150000, out: 200000 }; // um lote
  const CONVERSIONS = {
    Emerald: ["Ruby", "Sapphire"], Ruby: ["Topaz", "Sapphire"],
    Sapphire: ["Emerald", "Topaz"], Topaz: ["Emerald", "Ruby"],
    Amethyst: ["Diamond", "Skull"], Diamond: ["Amethyst", "Skull"],
    Skull: ["Amethyst", "Diamond"],
  };

  // Joalheiro: 3 Resplendent Spark + 3 de cada runa + 5M de ouro = mítico aleatório do slot
  const MYTHIC_SLOTS = {
    "1h": { runes: ["Eom", "Lac", "Ceh"] },
    "2h": { runes: ["Igni", "Zan", "Teb"] },
    amulet: { runes: ["Yul", "Noc", "Qua"] },
    boots: { runes: ["Vex", "Thul", "Kry"] },
    chest: { runes: ["Yom", "Nagu", "Tzic"] },
    gloves: { runes: ["Bac", "Noc", "Moni"] },
    helm: { runes: ["Jah", "Que", "Gar"] },
    pants: { runes: ["Ohm", "Wat", "Cem"] },
    ring: { runes: ["Tam", "Mot", "Yax"] },
  };

  // Cubo: 1 runa base + 5 raras quaisquer + 5 lendárias quaisquer
  const RUNE_CRAFT = {
    Bac: "Prid", Igni: "Teb", Tam: "Ner", Yul: "Moni", Eom: "Tzic",
    Jah: "Cem", Ohm: "Qua", Vex: "Gar", Yom: "Kry",
  };
  const RUNE_NOTES = {
    Yul: "As fontes divergem: o guia do Cubo usa Moni, o cheat sheet usa Ur. Confira no jogo.",
  };

  // Receitas informadas pelo jogador: 70 de qualquer origem listada = 10 do produto.
  const REFINE_COST = 70, REFINE_YIELD = 10;
  // ouro por transmutação, pelo produto
  const REFINE_GOLD = { "Veiled Crystal": 17500, "Baleful Fragment": 175000, soul: 175000 };
  const REFINE = {
    soul: ["Baleful Fragment"],
    "Baleful Fragment": ["Veiled Crystal"],
    "Veiled Crystal": ["Iron Chunk", "Rawhide"],
  };

  // Joalheiro: 3 runas iguais = 1 runa aleatória (chance por raridade do resultado).
  const REFORGE = {
    lend: [["lend", 1]],
    rare: [["rare", 0.85], ["lend", 0.15]],
    magic: [["magic", 0.85], ["rare", 0.15]],
  };
  // Mesma ordem da aba Engastáveis. "ritual" = laranja, "invocacao" = roxo.
  const RUNE_GROUPS = [
    ["ritual", "lend", "Bac Igni Tam Yul"], ["ritual", "rare", "Nagu Neo Noc Poc Zan"], ["ritual", "magic", "Cem Cir Moni Yax"],
    ["invocacao", "lend", "Eom Jah Ohm Vex Yom"], ["invocacao", "rare", "Kel Lac Mot Que Thul Wat"],
    ["invocacao", "magic", "Ceh Gar Kry Ner Prid Qua Teb Tzic"],
  ].map(([kind, rarity, list]) => ({ kind, rarity, runes: list.split(" ") }));

  const BOSSES = {
    "Andariel": "1 Greater Lair Key", "Astaroth": "Escalation Sigil (5 Nightmare Sigils no Cubo)",
    "Bartuc": "Infernal Compass, 666 Aether", "Beast in the Ice": "1 Lair Key",
    "Butcher": "1 Greater Lair Key", "Duriel": "1 Greater Lair Key",
    "Echo of Varshan": "1 Lair Key", "Grigoire": "1 Lair Key",
    "Harbinger of Hatred": "1 Greater Lair Key", "Lord Zir": "1 Greater Lair Key",
    "Reaper Council": "1 Superior Lair Key", "Urivar": "1 Lair Key",
    "Belial": "Belial (escolhe o baú de qualquer boss)",
  };

  const data = { GEM_TYPES, GEM_TIERS, CONVERSION, CONVERSIONS, MYTHIC_SLOTS, RUNE_CRAFT, RUNE_NOTES, REFINE, REFINE_COST, REFINE_YIELD, REFINE_GOLD, REFORGE, RUNE_GROUPS, BOSSES };
  if (typeof module !== "undefined") module.exports = data;
  else root.D4 = data;
})(typeof window !== "undefined" ? window : globalThis);
