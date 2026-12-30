// Resolve os nomes de exibição a partir de i18n/pt-BR.js, caindo no inglês quando vazio.
// Os ids internos continuam em inglês, então traduzir não perde dados salvos.
(function () {
  const t = (section, key, english = key) => ((window.I18N || {})[section] || {})[key] || english;
  const cap = s => s[0].toUpperCase() + s.slice(1);
  const TIER = { crude: "Crude", chipped: "Chipped", normal: "", flawless: "Flawless", royal: "Royal", grand: "Grand",
    horadric: "Horadric", fhoradric: "Flawless Horadric" };
  const SLOT = { "1h": "1-Handed Weapon", "2h": "2-Handed Weapon", amulet: "Amulet", boots: "Boots", chest: "Chest",
    gloves: "Gloves", helm: "Helm", pants: "Pants", ring: "Ring" };
  const ICONS = { spark: ["Resplendent Spark", "spark"], resin: ["Infused Horadric Resin", "resin"], gold: ["Gold", "gold"],
    soul: ["Forgotten Soul", "soul"],
    "Iron Chunk": ["Iron Chunk", "iron"], Rawhide: ["Rawhide", "rawhide"], "Veiled Crystal": ["Veiled Crystal", "crystal"],
    "Baleful Fragment": ["Baleful Fragment", "baleful"] };
  for (const [kind, file] of [["Raw", "raw"], ["Coarse", "coarse"], ["Refined", "refined"], ["Volatile", "volatile"],
    ["Pure", "pure"], ["Enhanced", "enhanced"], ["Attuned", "attuned"]]) {
    ICONS[kind + " Primordial Dust"] = [kind + " Primordial Dust", "dust-" + file];
  }

  window.PT = {
    gem: (tier, type) => t("gem", type + ":" + tier, [TIER[tier], type].filter(Boolean).join(" ")),
    gemType: k => t("gemType", k),
    tier: k => t("tier", k, TIER[k] || "Normal"),
    fragment: k => t("fragment", k, k + " Fragment"),
    material: k => t("material", k, ICONS[k][0]),
    icon: k => ICONS[k][1],
    affix: k => t("affix", k),
    prism: k => (t("prism", k, "") ? "Prisma: " + t("prism", k) : k + " Prism"),
    slot: k => t("type", k === "Chest" ? "Chest Armor" : k, k),
    type: k => t("type", k),
    mythicSlot: k => t("mythicSlot", k, SLOT[k]),
    cls: k => t("cls", k, cap(k)),
    boss: k => t("boss", k),
    summon: (k, english) => t("summon", k, english),
    // ordem em que o jogo lista os materiais
    materialOrder: ["spark", "resin", "Raw Primordial Dust", "Coarse Primordial Dust", "Refined Primordial Dust",
      "Volatile Primordial Dust", "Pure Primordial Dust", "Enhanced Primordial Dust", "Attuned Primordial Dust"],
    prisms: ["Kullean", "Entropic", "Adept's", "Chromatic", "Aggressive", "Pragmatic", "Protector's", "Resourceful"],
    prismIcon: k => "prism-" + k.split("'")[0].toLowerCase(),
    gemOrder: ["Amethyst", "Skull", "Diamond", "Emerald", "Ruby", "Sapphire", "Topaz"],
  };
})();
