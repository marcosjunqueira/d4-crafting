// Cálculo puro (sem DOM): recebe metas + inventário e devolve o plano.
(function (root) {
  const D = typeof module !== "undefined" ? require("./data/recipes.js") : root.D4;
  const add = (o, k, v) => { if (v) o[k] = (o[k] || 0) + v; };

  // Converte sobras de fragmentos para cobrir faltas. have/need por tipo.
  function convertFragments(need, have) {
    const { in: IN, out: OUT } = D.CONVERSION;
    const stock = {};
    D.GEM_TYPES.forEach(t => (stock[t] = have[t] || 0));
    const surplus = t => stock[t] - (need[t] || 0);
    const steps = {};
    const run = (out) => {
      const [a, b] = D.CONVERSIONS[out];
      stock[a] -= IN; stock[b] -= IN; stock[out] += OUT;
      add(steps, out, 1);
    };
    const can = out => D.CONVERSIONS[out].every(t => surplus(t) >= IN);
    let changed = true;
    while (changed) {
      changed = false;
      // 1) conversão direta
      for (const t of D.GEM_TYPES) {
        while (surplus(t) < 0 && can(t)) { run(t); changed = true; }
      }
      // 2) em cadeia: produz um ingrediente que falta a partir de outras sobras
      for (const t of D.GEM_TYPES) {
        if (surplus(t) >= 0) continue;
        const [a, b] = D.CONVERSIONS[t];
        for (const [x, y] of [[a, b], [b, a]]) {
          if (surplus(x) < IN && surplus(y) >= 2 * IN && can(x)) { run(x); changed = true; break; }
        }
      }
    }
    return { stock, steps };
  }

  function planGems(targets, inv) {
    const demand = {}; // tipo -> tier -> qtd
    for (const g of targets) {
      demand[g.type] = demand[g.type] || {};
      add(demand[g.type], g.tier, g.qty);
    }
    const crafts = [], fragNeed = {};
    let soul = 0, gold = 0;
    // do tier mais alto para o mais baixo, para consumir o estoque na ordem certa
    for (const tier of [...D.GEM_TIERS].reverse()) {
      for (const type of Object.keys(demand)) {
        const wanted = demand[type][tier.id] || 0;
        if (!wanted) continue;
        const owned = (inv.gems && inv.gems[type + ":" + tier.id]) || 0;
        const make = Math.max(0, wanted - owned);
        if (!make) continue;
        if (tier.from) {
          add(demand[type], tier.from, make * tier.n);
          crafts.push({ type, tier, qty: make, input: make * tier.n });
        } else {
          add(fragNeed, type, make * tier.frag);
          soul += make * tier.soul;
          gold += make * tier.gold;
          crafts.push({ type, tier, qty: make, input: make * tier.frag });
        }
      }
    }
    const conv = convertFragments(fragNeed, inv.frags || {});
    const fragMissing = {};
    for (const t of D.GEM_TYPES) add(fragMissing, t, Math.max(0, (fragNeed[t] || 0) - conv.stock[t]));
    crafts.reverse(); // ordem de execução: tiers baixos primeiro
    return { crafts, fragNeed, conversions: conv.steps, fragMissing, soul, gold };
  }

  // Plano em fases. Cada fase é o menor conjunto de crafts que melhora as gemas engastadas sem
  // piorar nenhum espaço (Impecável > Horádrica > Grandiosa > vazio). Quem tem 1 Rubi Horádrico
  // engastado, por exemplo, só mexe nele quando puder fazer os outros 4 e juntar em Impecável.
  // Prioridade: o tipo que mais falta farmar; ele pode converter os fragmentos dos outros.
  // Os custos saem de um estoque simulado; "missing" é o que ainda falta farmar em cada fase.
  function planPhases(targets, inv) {
    const grand = D.GEM_TIERS.find(t => t.id === "grand");
    const own = (type, tier) => (inv.gems && inv.gems[type + ":" + tier]) || 0;
    const want = {};
    for (const g of targets) {
      if (g.tier !== "horadric" && g.tier !== "fhoradric") continue;
      want[g.type] = want[g.type] || { horadric: 0, fhoradric: 0 };
      want[g.type][g.tier] += g.qty;
    }
    const st = {};
    for (const [type, w] of Object.entries(want)) {
      const pending = Math.max(0, w.fhoradric - own(type, "fhoradric"));
      st[type] = { slots: w.horadric + w.fhoradric, keepH: w.horadric, pending,
        g: own(type, "grand"), h: own(type, "horadric"), f: own(type, "fhoradric"),
        todo: Math.max(0, pending * 5 + w.horadric - own(type, "horadric")) };
    }
    let frags = Object.assign({}, inv.frags);
    let mats = Object.assign({}, inv.mats), gold = (inv.mats && inv.mats.gold) || 0;

    // qualidade de cada espaço engastado, do melhor para o pior (0 = vazio)
    const socketed = (x, f, h, g) =>
      [...Array(f).fill(3), ...Array(h).fill(2), ...Array(g).fill(1), ...Array(x.slots).fill(0)].slice(0, x.slots);

    // menor upgrade de um tipo: "crafts" Horádricas novas e "combines" junções em Impecável
    const nextUpgrade = type => {
      const x = st[type], before = socketed(x, x.f, x.h, x.g);
      for (let crafts = 0; crafts <= x.todo; crafts++) {
        const h = x.h + crafts;
        for (let combines = Math.max(0, Math.min(x.pending, Math.floor((h - x.keepH) / 5))); combines >= 0; combines--) {
          if (!crafts && !combines) continue;
          const f = x.f + combines, hh = h - 5 * combines;
          const filled = before.filter(q => q > 0).length;
          const needGrand = Math.max(0, filled - f - hh); // Grandiosas para não deixar espaço vazio
          const g = Math.max(x.g - 5 * crafts, needGrand);
          const after = socketed(x, f, hh, g);
          if (after.every((q, i) => q >= before[i]) && after.some((q, i) => q > before[i])) {
            return { type, crafts, combines, make: Math.max(0, 5 * crafts + g - x.g), g, h: hh, f };
          }
        }
      }
      return null;
    };

    const simulate = (type, make) => {
      const need = { [type]: make * grand.frag };
      const conv = convertFragments(need, make ? frags : {});
      const left = make ? conv.stock : Object.assign({}, frags);
      const stock = Object.assign({}, mats), refine = {};
      const gotSoul = take(stock, "soul", make * grand.soul, refine);
      const missing = {
        frag: Math.max(0, need[type] - (left[type] || 0)),
        soul: make * grand.soul - gotSoul,
        gold: Math.max(0, make * grand.gold + refineGold(refine) - gold),
      };
      left[type] = Math.max(0, (left[type] || 0) - need[type]);
      return { left, missing, conversions: make ? conv.steps : {}, stock, refine,
        ready: !missing.frag && !missing.soul && !missing.gold };
    };

    // fragmentos que ainda faltam para terminar um tipo
    const lacking = type => st[type].todo * 5 * grand.frag - st[type].g * grand.frag - (frags[type] || 0);

    const phases = [];
    for (;;) {
      let up = null;
      for (const type of Object.keys(st).sort((a, b) => lacking(b) - lacking(a))) {
        up = nextUpgrade(type);
        if (up) break;
      }
      if (!up) break;
      const sim = simulate(up.type, up.make);
      let partial = 0;
      if (!sim.ready && !phases.some(p => !p.ready)) {
        for (let n = up.make - 1; n > 0 && !partial; n--) if (simulate(up.type, n).ready) partial = n;
      }
      const x = st[up.type];
      frags = sim.left;
      mats = sim.stock;
      gold = Math.max(0, gold - up.make * grand.gold - refineGold(sim.refine));
      x.pending -= up.combines;
      x.todo -= up.crafts;
      Object.assign(x, { g: up.g, h: up.h, f: up.f });
      phases.push({ type: up.type, crafts: up.crafts, combines: up.combines, grands: up.make,
        conversions: sim.conversions, refine: sim.refine, missing: sim.missing, ready: sim.ready, partial,
        after: { frags, mats, gold, grand: up.g, horadric: up.h, fhoradric: up.f } });
    }
    return phases;
  }

  // Topázio sobrando: converte junto com o que ainda vai ser farmado. Cada lote poupa out - in
  // fragmentos. Primeiro vira Safira (com Esmeralda); se sobrar Topázio, vira Rubi (com Safira).
  function planTopaz(phases, inv) {
    if (!phases.length || phases.some(p => p.type === "Topaz")) return null;
    const { in: IN, out: OUT } = D.CONVERSION;
    const stock = phases[phases.length - 1].after.frags; // sobra depois das conversões das fases
    const missing = {};
    phases.forEach(p => add(missing, p.type, p.missing.frag));
    const farm = Object.assign({}, missing), left = Object.assign({}, stock);
    let lots = Math.floor((stock.Topaz || 0) / IN);
    const topazLots = lots, routes = [];
    for (const [from, to] of [["Emerald", "Sapphire"], ["Sapphire", "Ruby"]]) {
      const n = Math.min(lots, Math.ceil((farm[to] || 0) / OUT));
      if (!n) continue;
      lots -= n;
      const fromStock = Math.min(left[from] || 0, n * IN);
      left[from] = (left[from] || 0) - fromStock;
      farm[to] = Math.max(0, farm[to] - n * OUT);
      farm[from] = (farm[from] || 0) + n * IN - fromStock;
      // o que está na mão depois do primeiro passo já conta para o próximo lote
      routes.push({ from, to, lots: n, next: IN - (phases[0].after.frags[from] || 0) % IN });
    }
    if (!routes.length) return null;
    const used = topazLots - lots;
    return { routes, lots: used, saved: used * (OUT - IN), missing, farm };
  }

  // ---------- marcar o que foi feito: cada função altera "inv" ----------
  const sub = (o, k, v) => (o[k] = Math.max(0, (o[k] || 0) - v));

  // Fragmento farmado e não anotado no inventário não deixa o saldo negativo.
  function applyConvert(inv, to, lots) {
    for (const from of D.CONVERSIONS[to]) sub(inv.frags, from, lots * D.CONVERSION.in);
    add(inv.frags, to, lots * D.CONVERSION.out);
  }
  function applyGrands(inv, type, n) {
    const grand = D.GEM_TIERS.find(t => t.id === "grand");
    sub(inv.frags, type, n * grand.frag);
    const steps = {};
    take(inv.mats, "soul", n * grand.soul, steps);
    sub(inv.mats, "gold", n * grand.gold + refineGold(steps));
    add(inv.gems, type + ":grand", n);
  }
  function applyRefine(mats, steps) {
    sub(mats, "gold", refineGold(steps));
    for (const [id, n] of Object.entries(steps)) {
      const [from, to] = id.split(">");
      sub(mats, from, n * D.REFINE_COST);
      add(mats, to, n * D.REFINE_YIELD);
    }
  }
  const canMythic = (inv, slot) => (inv.mats.spark || 0) >= 3 && (inv.mats.gold || 0) >= 5e6 &&
    D.MYTHIC_SLOTS[slot].runes.every(r => (inv.runes[r] || 0) >= 3);
  function applyMythic(inv, slot) {
    for (const r of D.MYTHIC_SLOTS[slot].runes) sub(inv.runes, r, 3);
    sub(inv.mats, "spark", 3);
    sub(inv.mats, "gold", 5e6);
  }

  // Quanto de um material dá para ter, contando o que se fabrica a partir de outros.
  function available(mats, key) {
    return (D.REFINE[key] || []).reduce((sum, src) => sum + Math.floor(available(mats, src) / D.REFINE_COST) * D.REFINE_YIELD, mats[key] || 0);
  }

  // Consome até "qty" de "mats" (altera o objeto), fabricando o que faltar. Devolve quanto conseguiu.
  function take(mats, key, qty, steps) {
    const use = Math.min(qty, mats[key] || 0);
    mats[key] = (mats[key] || 0) - use;
    let rest = qty - use;
    for (const src of D.REFINE[key] || []) {
      // n = número de transmutações; a sobra do último lote fica no estoque
      const n = Math.min(Math.ceil(rest / D.REFINE_YIELD), Math.floor(available(mats, src) / D.REFINE_COST));
      if (!n) continue;
      take(mats, src, n * D.REFINE_COST, steps);
      const id = src + ">" + key;
      steps[id] = (steps[id] || 0) + n;
      const used = Math.min(rest, n * D.REFINE_YIELD);
      mats[key] += n * D.REFINE_YIELD - used;
      rest -= used;
    }
    return qty - rest;
  }

  const refineGold = steps => Object.entries(steps)
    .reduce((sum, [id, n]) => sum + n * (D.REFINE_GOLD[id.split(">")[1]] || 0), 0);

  // Almas só para as Grandiosas que o ouro atual paga (transmutação + os 10M de cada gema).
  function planSouls(mats, soulNeed) {
    const grand = D.GEM_TIERS.find(t => t.id === "grand");
    const gold = mats.gold || 0;
    const wanted = Math.floor(soulNeed / grand.soul);
    for (let n = Math.min(wanted, Math.floor(gold / grand.gold)); n > 0; n--) {
      const steps = {}, got = take(Object.assign({}, mats), "soul", n * grand.soul, steps);
      const refine = refineGold(steps);
      if (got === n * grand.soul && n * grand.gold + refine <= gold)
        return { grands: n, wanted, steps, refineGold: refine, gold: n * grand.gold + refine };
    }
    return { grands: 0, wanted, steps: {}, refineGold: 0, gold: 0 };
  }

  // Runas necessárias para os míticos por slot.
  function planRunes(mythicCrafts, inv) {
    const need = {};
    let spark = 0, gold = 0;
    for (const m of mythicCrafts) {
      for (const r of D.MYTHIC_SLOTS[m.slot].runes) add(need, r, 3 * m.qty);
      spark += 3 * m.qty;
      gold += 5e6 * m.qty;
    }
    const stock = Object.assign({}, inv.runes || {});
    const rows = [];
    // reserva primeiro o que é usado direto, depois fabrica o que falta
    const missing = {};
    for (const [r, q] of Object.entries(need)) {
      const use = Math.min(q, stock[r] || 0);
      stock[r] = (stock[r] || 0) - use;
      missing[r] = q - use;
      rows.push({ rune: r, need: q, have: use });
    }
    for (const row of rows) {
      const miss = missing[row.rune];
      row.missing = miss;
      const base = D.RUNE_CRAFT[row.rune];
      row.base = base || null;
      row.craftable = base ? Math.min(miss, stock[base] || 0) : 0;
      if (base) stock[base] = (stock[base] || 0) - row.craftable;
    }
    return { rows, spark, gold };
  }

  // Reforjas possíveis com as runas que sobram depois do que as metas reservam.
  function planReforge(runes, reserved = {}) {
    return D.RUNE_GROUPS.map(g => ({
      kind: g.kind, rarity: g.rarity,
      rows: g.runes.map(rune => {
        const free = Math.max(0, ((runes && runes[rune]) || 0) - (reserved[rune] || 0));
        return { rune, free, times: Math.floor(free / 3) };
      }).filter(r => r.times),
    })).filter(g => g.rows.length);
  }

  // Menor conjunto de bosses que cobre os itens (guloso).
  function planBosses(items) {
    const route = {};
    const shared = [], unknown = [];
    let open = [];
    for (const it of items) {
      if (it.pool === "shared") shared.push(it.name);
      else if (!it.bosses.length) unknown.push(it.name);
      else open.push(it);
    }
    while (open.length) {
      const count = {};
      open.forEach(it => it.bosses.forEach(b => add(count, b, 1)));
      const best = Object.keys(count).sort((a, b) => count[b] - count[a] || a.localeCompare(b))[0];
      route[best] = open.filter(it => it.bosses.includes(best)).map(it => it.name);
      open = open.filter(it => !it.bosses.includes(best));
    }
    return { route, shared, unknown };
  }

  // Prisma com o menor conjunto de opções que contém o afixo.
  function bestPrism(pool, affix) {
    return Object.entries(pool || {})
      .filter(([, list]) => list.includes(affix))
      .map(([prism, list]) => ({ prism, size: list.length }))
      .sort((a, b) => a.size - b.size)[0] || null;
  }

  // Custo esperado, supondo chance igual entre as opções do prisma.
  function planAffixes(craft, pools) {
    const mats = {}, prisms = {}, steps = [];
    let gold = 0;
    const q = craft.qty || 1;
    if (craft.upgrade) {
      add(mats, "Pure Primordial Dust", q); add(mats, "Raw Primordial Dust", 10 * q);
      steps.push({ text: "Upgrade to Legendary (Rare → Legendary)" });
    }
    for (const a of craft.affixes) {
      const p = bestPrism(pools[craft.slot], a.affix);
      if (!p) { steps.push({ text: `${a.affix}: nenhum prisma cobre neste slot` }); continue; }
      let adds = 0, rerolls;
      if (a.mode === "add") {
        adds = 1;
        rerolls = (1 - 1 / p.size) * Math.max(1, p.size - 1);
        if (p.size === 1) rerolls = 0;
      } else {
        rerolls = Math.max(1, p.size - 1);
      }
      add(mats, "Coarse Primordial Dust", adds * q);
      add(mats, "Refined Primordial Dust", rerolls * q);
      add(mats, "Raw Primordial Dust", (adds * 5 + rerolls * 15) * q);
      add(prisms, p.prism, (adds + rerolls) * q);
      steps.push({ affix: a.affix, mode: a.mode, prism: p.prism, size: p.size, rerolls });
    }
    if (craft.values) {
      add(mats, "Attuned Primordial Dust", q); add(mats, "Raw Primordial Dust", 100 * q);
      steps.push({ text: "Affix Value Reroll (re-sorteia os valores; repita se quiser)" });
    }
    if (craft.transfigure) {
      add(mats, "Volatile Primordial Dust", q);
      steps.push({ text: "Transfigure por ÚLTIMO (normalmente bloqueia o item)" });
    }
    return { mats, prisms, steps, gold };
  }

  const api = { planSouls, refineGold, applyConvert, applyGrands, applyRefine, canMythic, applyMythic, planTopaz, planReforge, available, take, convertFragments, planGems, planPhases, planRunes, planBosses, bestPrism, planAffixes };
  if (typeof module !== "undefined") module.exports = api;
  else root.D4Engine = api;
})(typeof window !== "undefined" ? window : globalThis);
