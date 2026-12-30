(function () {
  const D = window.D4, PT = window.PT, E = window.D4Engine, ITEMS = window.D4_ITEMS, AFF = window.D4_AFFIXES;
  const KEY = "d4-planner-v1";
  const $ = s => document.querySelector(s);
  const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const fmt = n => (Math.ceil(n - 1e-9) || 0).toLocaleString("pt-BR");
  const byName = new Map(ITEMS.flatMap(i => [[i.name.toLowerCase(), i], [(i.pt || i.name).toLowerCase(), i]]));
  const itemName = n => (byName.get(n.toLowerCase()) || {}).pt || n;
  const icon = f => (f ? `<img class="ic" src="icons/${f}.png" alt="">` : `<span class="ic"></span>`);
  const CLASSES = ["barbarian", "druid", "necromancer", "rogue", "sorcerer", "spiritborn", "paladin", "warlock"];
  const PRISMS = ["Adept's", "Chromatic", "Aggressive", "Pragmatic", "Protector's", "Resourceful"];
  // mesma ordem e cores (raridade) da aba Engastáveis do jogo
  const RUNES = D.RUNE_GROUPS.flatMap(g => g.runes.map(name => ({ name, rarity: g.rarity })));

  const blank = () => ({ cls: "", tab: "goals", gems: [], items: [], mythics: [], affixes: [],
    inv: { frags: {}, gems: {}, runes: {}, mats: {} } });
  function normalize(s) {
    const b = blank(), out = Object.assign(b, s);
    out.inv = Object.assign(blank().inv, s && s.inv);
    // descarta metas e estoque de níveis que o app não usa mais (salvos por versões antigas)
    const tiers = new Set(D.GEM_TIERS.map(t => t.id));
    out.gems = out.gems.filter(g => tiers.has(g.tier));
    out.inv.gems = Object.fromEntries(Object.entries(out.inv.gems || {}).filter(([k]) => tiers.has(k.split(":")[1])));
    return out;
  }
  let state;
  try { state = normalize(JSON.parse(localStorage.getItem(KEY))); } catch { state = blank(); }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {} };

  const options = (el, list) => (el.innerHTML = list.map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`).join(""));
  const gemName = (tier, type) => PT.gem(tier, type);

  const gemIcon = type => `<i class="gem ${esc(type)}" aria-hidden="true"></i>`;

  // ---------- formulários ----------
  options($("#cls"), [["", "Todas"], ...CLASSES.map(c => [c, PT.cls(c)])]);
  $("#cls").value = state.cls;
  options($("#gemForm [name=tier]"), D.GEM_TIERS.map(t => [t.id, PT.tier(t.id)]));
  $("#gemForm [name=tier]").value = "fhoradric";
  options($("#gemForm [name=type]"), PT.gemOrder.map(t => [t, PT.gemType(t)]));
  options($("#mythicForm [name=slot]"), Object.entries(D.MYTHIC_SLOTS).map(([k, s]) => [k, `${PT.mythicSlot(k)} (${s.runes.join(", ")})`]));
  options($("#affixForm [name=slot]"), Object.keys(AFF).map(s => [s, PT.slot(s)]));

  function fillItemNames() {
    $("#itemNames").innerHTML = ITEMS
      .filter(i => !state.cls || i.classes[0] === "any" || i.classes.includes(state.cls))
      .map(i => `<option value="${esc(i.pt || i.name)}">${esc(PT.type(i.type))} · ${esc(i.name)}${i.pool === "mythic" ? " · Mítico" : ""}</option>`).join("");
  }

  function affixRow() {
    const slot = $("#affixForm [name=slot]").value;
    const all = [...new Set(Object.values(AFF[slot]).flat())].sort((a, b) => PT.affix(a).localeCompare(PT.affix(b), "pt-BR"));
    const div = document.createElement("div");
    div.className = "row affix";
    div.innerHTML = `<select class="a" aria-label="Atributo"></select>
      <select class="m" aria-label="Modo"><option value="add">adicionar em espaço livre</option><option value="swap">trocar um atributo atual</option></select>
      <button type="button" class="ghost" aria-label="Remover atributo">×</button>`;
    options(div.querySelector(".a"), all.map(a => [a, PT.affix(a)]));
    div.querySelector("button").onclick = () => div.remove();
    $("#affixRows").append(div);
  }
  const resetAffixRows = () => { $("#affixRows").innerHTML = ""; affixRow(); };
  $("#addAffix").onclick = affixRow;
  $("#affixForm [name=slot]").onchange = resetAffixRows;

  const submit = (id, fn) => ($(id).onsubmit = ev => {
    ev.preventDefault();
    if (fn(new FormData(ev.target), ev.target) !== false) { save(); render(); }
  });
  submit("#gemForm", f => state.gems.push({ type: f.get("type"), tier: f.get("tier"), qty: +f.get("qty") }));
  submit("#mythicForm", f => state.mythics.push({ slot: f.get("slot"), qty: +f.get("qty") }));
  submit("#itemForm", (f, form) => {
    const item = byName.get(f.get("name").trim().toLowerCase());
    $("#itemError").textContent = item ? "" : "Item não encontrado. Escolha um nome da lista.";
    if (!item) return false;
    const method = item.pool === "mythic" ? "drop" : f.get("method");
    if (item.pool === "mythic" && f.get("method") === "upgrade")
      $("#itemError").textContent = `${item.pt || item.name} já é mítico: adicionado como drop.`;
    state.items.push({ name: item.name, method });
    form.reset();
  });
  submit("#affixForm", (f, form) => {
    const affixes = [...form.querySelectorAll(".affix")].map(r => ({ affix: r.querySelector(".a").value, mode: r.querySelector(".m").value }));
    if (new Set(affixes.map(a => a.affix)).size !== affixes.length) { alert("Há atributos repetidos."); return false; }
    state.affixes.push({ label: f.get("label").trim(), slot: f.get("slot"), qty: +f.get("qty"), affixes,
      upgrade: f.has("upgrade"), values: f.has("values"), transfigure: f.has("transfigure") });
    form.reset();
    resetAffixRows();
  });

  $("#cls").onchange = e => { state.cls = e.target.value; save(); fillItemNames(); };
  $("#tabs").onclick = e => { if (e.target.dataset.tab) { state.tab = e.target.dataset.tab; save(); render(); } };

  // ---------- inventário ----------
  // "51,2K", "8,5M" ou "193.185.497"
  function parseQty(text) {
    const m = String(text).trim().toUpperCase().match(/^([\d.,]+)\s*([KM])?$/);
    if (!m) return null;
    const n = Number(m[1].replace(/\./g, "").replace(",", "."));
    return Number.isFinite(n) ? Math.round(n * ({ K: 1e3, M: 1e6 }[m[2]] || 1)) : null;
  }
  const numInput = (group, key, label) => {
    const v = state.inv[group][key];
    return `<input type="text" inputmode="decimal" autocomplete="off" data-inv="${group}" data-key="${esc(key)}" value="${v ? v.toLocaleString("pt-BR") : ""}" aria-label="${esc(label)}">`;
  };
  const line = (img, group, key, label) => `<label class="mat">${icon(img)}<span>${esc(label)}</span>${numInput(group, key, label)}</label>`;
  const matLine = k => line(PT.icon(k), "mats", k, PT.material(k));

  function renderInventory() {
    $("#invMats").innerHTML = PT.materialOrder.map(matLine).join("") + "<h3>Fragmentos de Gema</h3>" +
      PT.gemOrder.map(t => line("frag-" + t.toLowerCase(), "frags", t, PT.fragment(t))).join("") +
      "<h3>Prismas, na ordem do jogo</h3>" + PT.prisms.map(p => line(PT.prismIcon(p), "mats", p, PT.prism(p))).join("");
    $("#invOther").innerHTML = ["gold", "Iron Chunk", "Rawhide", "Veiled Crystal", "Baleful Fragment", "soul"].map(matLine).join("");
    $("#invGems").innerHTML = `<table><tr><th>Tipo</th>${D.GEM_TIERS.map(t => `<th>${PT.tier(t.id)}</th>`).join("")}</tr>` +
      PT.gemOrder.map(type => `<tr><td>${gemIcon(type)}${PT.gemType(type)}</td>${D.GEM_TIERS.map(t =>
        `<td>${numInput("gems", type + ":" + t.id, gemName(t.id, type))}</td>`).join("")}</tr>`).join("") + "</table>";
    $("#invRunes").innerHTML = RUNES.map(({ name, rarity }) =>
      `<label class="rune ${rarity}">${icon("rune-" + name)}<span>${name}</span>${numInput("runes", name, name)}</label>`).join("");
  }
  $("#inv").addEventListener("input", e => {
    const { inv, key } = e.target.dataset;
    if (!inv) return;
    const n = e.target.value.trim() ? parseQty(e.target.value) : 0;
    e.target.classList.toggle("bad", n === null);
    if (n === null) return; // mantém o último valor válido
    state.inv[inv][key] = n;
    state.undo = [];
    save();
  });
  $("#inv").addEventListener("keydown", e => {
    if (e.key !== "Enter" || !e.target.dataset.inv) return;
    e.preventDefault();
    const all = [...document.querySelectorAll("#inv input[data-inv]")];
    all[all.indexOf(e.target) + 1]?.focus();
  });

  $("#export").onclick = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(state, null, 2)], { type: "application/json" }));
    a.download = "d4-planner.json";
    a.click();
  };
  $("#import").onchange = async e => {
    try {
      const data = JSON.parse(await e.target.files[0].text());
      // arquivo só com inventário: soma às metas atuais em vez de substituir tudo
      if (data.inv && !data.gems) {
        for (const [group, values] of Object.entries(data.inv)) Object.assign(state.inv[group], values);
      } else state = normalize(data);
      state.undo = [];
      save(); renderInventory(); render(); }
    catch { alert("Arquivo inválido."); }
    e.target.value = "";
  };
  $("#clear").onclick = () => {
    if (!confirm("Apagar todas as metas e o inventário?")) return;
    state = blank(); save(); renderInventory(); render();
  };

  // ---------- listas e plano ----------
  function list(id, arr, label) {
    const ul = $(id);
    ul.innerHTML = arr.map((x, i) => `<li><span>${label(x)}</span><button type="button" data-i="${i}" aria-label="Remover">×</button></li>`).join("");
    ul.onclick = e => { if (e.target.dataset.i !== undefined) { arr.splice(+e.target.dataset.i, 1); save(); render(); } };
  }

  const table = (head, rows) =>
    `<div class="scroll"><table><tr>${head.map(h => `<th>${h}</th>`).join("")}</tr>${rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join("")}</tr>`).join("")}</table></div>`;
  const card = (title, body) => `<div class="card"><h2>${title}</h2>${body}</div>`;
  const needRow = (name, need, have) => {
    const miss = Math.max(0, Math.ceil(need - 1e-9) - have);
    return [name, fmt(need), fmt(have), miss ? `<span class="missing">${fmt(miss)}</span>` : `<span class="ok">ok</span>`];
  };

  const inK = n => fmt(n / 1000) + "K";
  const convLine = (t, a, b, n) => `<b>${n} lote(s) de ${PT.gemType(t)}</b> (${inK(n * D.CONVERSION.out)}): ` +
    `${inK(n * D.CONVERSION.in)} ${PT.gemType(a)} + ${inK(n * D.CONVERSION.in)} ${PT.gemType(b)}`;
  const refineLines = steps => Object.entries(steps).map(([id, n]) => {
    const [from, to] = id.split(">");
    const gold = E.refineGold({ [id]: n });
    return `<b>Quantidade ${fmt(n)}</b>: ${fmt(n * D.REFINE_COST)} ${esc(PT.material(from))} → ${fmt(n * D.REFINE_YIELD)} ${esc(PT.material(to))}` +
      (gold ? ` (${fmt(gold)} de ouro)` : "");
  });

  // Só manda transmutar o que o ouro atual consegue virar em Grandiosa.
  function soulsBlock(soulNeed) {
    const p = E.planSouls(state.inv.mats, soulNeed);
    if (!p.wanted) return "";
    const n = `${fmt(p.grands)} Grandiosa(s)`;
    let html = "<h3>Alma Esquecida, dentro do seu ouro</h3>";
    if (!p.grands) return html + `<p class="hint">Seu ouro e materiais não fecham nenhuma Grandiosa agora. Não transmute ainda.</p>`;
    if (!Object.keys(p.steps).length) return html + `<p class="ok">Suas almas já bastam para ${n}, o que seu ouro paga agora. Não transmute nada.</p>`;
    return html + `<p>Para ${n} de ${fmt(p.wanted)}: ${fmt(p.gold)} de ouro, já contando as gemas.</p>
      <ul>${refineLines(p.steps).map(l => `<li><span>${l}</span></li>`).join("")}</ul>
      <button type="button" data-act="souls">Fiz essas conversões</button>`;
  }

  function phaseCard() {
    const phases = E.planPhases(state.gems, state.inv);
    if (!phases.length) return "";
    const list = (o) => [o.frag && `${fmt(o.frag)} fragmentos`, o.soul && `${fmt(o.soul)} ${PT.material("soul")}`,
      o.gold && `${fmt(o.gold)} de ouro`].filter(Boolean).join("<br>");
    const rows = phases.map((p, i) => {
      // só a primeira fase pode ser marcada como feita, e só se já der
      const done = i === 0 && p.ready ? `<button type="button" data-act="phase">Fiz a fase toda</button>` : "";
      const convs = Object.entries(p.conversions).sort(([a], [b]) => (a === p.type) - (b === p.type))
        .map(([t, n]) => {
          const [a, b] = D.CONVERSIONS[t];
          return convLine(t, a, b, n);
        });
      let before = [...convs, ...refineLines(p.refine)].join("<br>") || "—";
      if (i === 0 && convs.length) before += `<br><button type="button" data-act="lots">Fiz os lotes</button>`;
      const status = p.ready ? `<span class="ok">dá para fazer</span> ${done}`
        : `<span class="missing">${list(p.missing)}</span>` + (p.partial ? `<br><span class="ok">já dá ${p.partial} Grandiosa(s)</span>` : "") +
          (p.partial && !convs.length ? ` <button type="button" data-act="grands">Criei ${p.partial}</button>` : "");
      const tier = p.combines ? "fhoradric" : "horadric";
      const how = [p.grands && `criar ${p.grands} Grandiosa(s)`, p.crafts && `fazer ${p.crafts} Horádrica(s) no Cubo`,
        p.combines && `juntar 5 Horádricas em Impecável${p.combines > 1 ? ` (${p.combines}x)` : ""}`].filter(Boolean).join(", ");
      const after = [["fhoradric", p.after.fhoradric], ["horadric", p.after.horadric], ["grand", p.after.grand]]
        .filter(([, n]) => n).map(([t, n]) => `${n} ${PT.tier(t)}`).join(" + ");
      return [i + 1, `${gemIcon(p.type)}<b>${gemName(tier, p.type)}</b><br><span class="hint">${how}<br>fica: ${after}</span>`, before, status];
    });
    const head = ["#", "Fazer", "Converter antes", "Falta farmar"];
    const rest = rows.slice(8);
    return card("Plano de gemas em fases",
      `<p class="hint">Prioridade para a gema que mais falta. Uma fase só aparece quando melhora o que está engastado sem piorar nenhum espaço.</p>` +
      table(head, rows.slice(0, 8)) +
      (rest.length ? `<details><summary>Mais ${rest.length} fases</summary>${table(head, rest)}</details>` : "") +
      `<p class="hint">Cadastre em Inventário as gemas que estão engastadas.</p>
      <p class="hint">Cada linha mostra o que falta além das anteriores. Os botões da primeira fase atualizam o inventário.</p>`);
  }

  function topazCard() {
    const t = E.planTopaz(E.planPhases(state.gems, state.inv), state.inv);
    if (!t) return "";
    const routes = t.routes.map(r => `<li><span><b>${r.lots} lote(s) de ${PT.gemType(r.to)}</b> (${inK(r.lots * D.CONVERSION.out)}): a cada ` +
      `${inK(D.CONVERSION.in)} de ${PT.gemType(r.from)} + ${inK(D.CONVERSION.in)} de ${PT.gemType("Topaz")}, faça 1 lote. ` +
      `Próximo lote: faltam ${fmt(r.next)} de ${PT.gemType(r.from)}.</span>` +
      `<span class="mark"><input type="number" min="1" max="${r.lots}" value="1" aria-label="Lotes feitos"> <button type="button" data-act="topaz" data-to="${r.to}">Fiz</button></span></li>`).join("");
    const rows = Object.keys(t.farm).filter(k => t.farm[k] || t.missing[k])
      .map(k => [`${gemIcon(k)}${PT.gemType(k)}`, fmt(t.missing[k] || 0), fmt(t.farm[k])]);
    return card("Gastar o Topázio",
      `<ul>${routes}</ul>${table(["Fragmento", "Farmar sem converter", "Farmar usando o Topázio"], rows)}
      <p class="hint">Usando ${t.lots} lote(s) de Topázio, você farma ${fmt(t.saved)} fragmentos a menos no total.
      As fases acima ainda não contam essa rota. Depois de converter, atualize os fragmentos no Inventário.</p>`);
  }

  // Guarda o estado antes de cada marcação para poder desfazer.
  function record(label, change) {
    state.undo = [...(state.undo || []), { label, inv: structuredClone(state.inv), mythics: structuredClone(state.mythics) }].slice(-20);
    change();
    save(); renderInventory(); render();
  }
  const acts = {
    phase() {
      const p = E.planPhases(state.gems, state.inv)[0];
      if (!p || !p.ready) return;
      record(`fase de ${gemName(p.combines ? "fhoradric" : "horadric", p.type)}`, () => {
        Object.assign(state.inv.frags, p.after.frags);
        Object.assign(state.inv.mats, p.after.mats, { gold: p.after.gold });
        for (const t of ["grand", "horadric", "fhoradric"]) state.inv.gems[p.type + ":" + t] = p.after[t];
      });
    },
    lots() {
      const p = E.planPhases(state.gems, state.inv)[0];
      if (!p) return;
      // o alvo da fase por último: os outros podem ser ingrediente dele
      const list = Object.entries(p.conversions).sort(([a], [b]) => (a === p.type) - (b === p.type));
      record(list.map(([t, n]) => `${n} lote(s) de ${PT.gemType(t)}`).join(", "),
        () => list.forEach(([t, n]) => E.applyConvert(state.inv, t, n)));
    },
    grands() {
      const p = E.planPhases(state.gems, state.inv)[0];
      if (!p || !p.partial) return;
      record(`${p.partial}× ${gemName("grand", p.type)}`, () => E.applyGrands(state.inv, p.type, p.partial));
    },
    topaz(btn) {
      const n = Math.floor(+btn.parentElement.querySelector("input").value);
      if (!(n > 0)) return;
      const to = btn.dataset.to;
      record(`${n} lote(s) de ${PT.gemType(to)}`, () => E.applyConvert(state.inv, to, n));
    },
    mythic(btn) {
      const slot = btn.dataset.slot, m = state.mythics.find(x => x.slot === slot);
      if (!m || !E.canMythic(state.inv, slot)) return;
      record(`mítico de ${PT.mythicSlot(slot)}`, () => {
        E.applyMythic(state.inv, slot);
        if (--m.qty < 1) state.mythics.splice(state.mythics.indexOf(m), 1);
      });
    },
    souls() {
      const { steps } = E.planSouls(state.inv.mats, E.planGems(state.gems, state.inv).soul);
      record("Alma Esquecida fabricada", () => E.applyRefine(state.inv.mats, steps));
    },
    undo() {
      const last = (state.undo || []).pop();
      if (!last) return;
      state.inv = last.inv; state.mythics = last.mythics;
      save(); renderInventory(); render();
    },
  };
  $("#plan").addEventListener("click", e => { const b = e.target.closest("[data-act]"); if (b) acts[b.dataset.act](b); });

  function reforgeCard() {
    const reserved = {};
    for (const x of E.planRunes(state.mythics, state.inv).rows) {
      reserved[x.rune] = (reserved[x.rune] || 0) + x.need;
      if (x.base && x.craftable) reserved[x.base] = (reserved[x.base] || 0) + x.craftable;
    }
    const groups = E.planReforge(state.inv.runes, reserved);
    if (!groups.length) return "";
    const kind = { ritual: "Ritual", invocacao: "Invocação" };
    const rarity = { lend: "Lendárias", rare: "Raras", magic: "Mágicas" };
    const one = { lend: "lendária", rare: "rara", magic: "mágica" };
    const body = groups.map(g => {
      const total = g.rows.reduce((n, r) => n + r.times, 0);
      const odds = D.REFORGE[g.rarity].map(([to, p]) => `${Math.round(p * 100)}% ${one[to]}`).join(", ");
      return `<details><summary>Reforjar Runas de ${kind[g.kind]} ${rarity[g.rarity]}: <b>${total}</b> vez(es) <span class="hint">${odds}</span></summary><ul>` +
        g.rows.map(r => `<li><span>${icon("rune-" + r.rune)}(${r.times}) <b>${r.rune}</b> (3) → Runa aleatória</span></li>`).join("") + "</ul></details>";
    }).join("");
    return card("Reforjar runas",
      `<p class="hint">Só com o que sobra depois das suas metas. O jogo não informa a chance de cada runa específica.</p>${body}
      <p class="hint">Para subir de raridade, o Cubo rende mais: 5 raras quaisquer → 1 lendária garantida. Na reforja, são 3 raras para 15% de chance.
      O mesmo vale para 5 mágicas → 1 rara.</p>`);
  }

  function renderPlan() {
    const inv = state.inv, mats = inv.mats;
    const total = {}, prisms = {};
    const addTo = (o, k, v) => { if (v) o[k] = (o[k] || 0) + v; };
    let html = "";

    const gems = E.planGems(state.gems, inv);
    if (state.gems.length) {
      addTo(total, "soul", gems.soul); addTo(total, "gold", gems.gold);
      let body = "";
      const types = Object.keys(gems.fragNeed);
      if (types.length) body += "<h3>Fragmentos</h3>" + table(["Fragmento", "Preciso", "Tenho", "Converter", "Falta farmar"],
        types.map(t => [icon("frag-" + t.toLowerCase()) + PT.fragment(t), fmt(gems.fragNeed[t]), fmt(inv.frags[t] || 0),
          gems.conversions[t] ? "+" + fmt(gems.conversions[t] * D.CONVERSION.out) : "—",
          gems.fragMissing[t] ? `<span class="missing">${fmt(gems.fragMissing[t])}</span>` : `<span class="ok">ok</span>`]));
      const conv = Object.entries(gems.conversions);
      if (conv.length) body += "<h3>1. Converter fragmentos (Joalheiro)</h3><ul>" + conv.map(([t, n]) => {
        const [a, b] = D.CONVERSIONS[t];
        return `<li><span>${convLine(t, a, b, n)}</span></li>`;
      }).join("") + "</ul>";
      body += "<h3>Craftar, nesta ordem</h3>" + (gems.crafts.length ? table(["Qtd", "Gema", "Onde", "Consome"],
        gems.crafts.map(c => [fmt(c.qty), gemIcon(c.type) + gemName(c.tier.id, c.type), c.tier.from ? "Cubo (5:1)" : "Joalheiro",
          c.tier.from ? `${fmt(c.input)}× ${gemName(c.tier.from, c.type)}` : `${fmt(c.input)} fragmentos`]))
        : `<p class="ok">Você já tem todas essas gemas.</p>`);
      html += phaseCard() + topazCard() + card("Total das gemas", body);
    }

    if (state.mythics.length) {
      const r = E.planRunes(state.mythics, inv);
      addTo(total, "spark", r.spark); addTo(total, "gold", r.gold);
      html += card("Runas para míticos por slot", table(["Runa", "Preciso", "Tenho", "Falta", "Como obter"], r.rows.map(x => {
        let how = "—";
        if (x.missing) {
          how = x.base
            ? `Cubo: 1 ${x.base} + 5 raras + 5 lendárias, por runa (${x.craftable} de ${x.missing} com o seu ${x.base})`
            : "Farmar/trocar; ou 5 raras → 1 lendária aleatória no Cubo";
          if (D.RUNE_NOTES[x.rune]) how += `<br><span class="hint">${D.RUNE_NOTES[x.rune]}</span>`;
        }
        return [x.rune, x.need, x.have, x.missing ? `<span class="missing">${x.missing}</span>` : `<span class="ok">ok</span>`, how];
      })) + "<h3>Criar no Joalheiro</h3><ul>" + state.mythics.map(m => `<li><span>${m.qty}× ${esc(PT.mythicSlot(m.slot))}</span>` +
        (E.canMythic(inv, m.slot) ? `<button type="button" data-act="mythic" data-slot="${esc(m.slot)}">Fiz 1</button>`
          : `<span class="hint">faltam materiais</span>`) + "</li>").join("") + "</ul>");
    }

    html += reforgeCard();

    if (state.items.length) {
      const wanted = state.items.map(w => Object.assign({ method: w.method }, byName.get(w.name.toLowerCase()))).filter(i => i.name);
      const b = E.planBosses(wanted);
      const ups = wanted.filter(i => i.method === "upgrade");
      addTo(total, "spark", 5 * ups.length);
      let body = "";
      const route = Object.entries(b.route);
      if (route.length) body += table(["Boss", "Invocação", "Itens que você quer"],
        route.map(([boss, names]) => [esc(PT.boss(boss)), esc(PT.summon(boss, D.BOSSES[boss] || "?")), names.map(n => esc(itemName(n))).join("<br>")]));
      if (b.shared.length) body += `<p><b>Pool geral</b> (dropa em qualquer Lair Boss): ${b.shared.map(n => esc(itemName(n))).join(", ")}</p>`;
      if (b.unknown.length) body += `<p><b>Sem boss dedicado publicado</b>: ${b.unknown.map(n => esc(itemName(n))).join(", ")}</p>`;
      if (ups.length) body += `<h3>Depois de dropar: tornar mítico no Cubo</h3>` +
        `<p class="${ups.length > 1 ? "missing" : "hint"}">Fica marcado como item Criado, e só dá para equipar 1 por vez${ups.length > 1 ? `: suas metas têm ${ups.length}` : ""}.</p><ul>` +
        ups.map(i => `<li>${esc(i.pt || i.name)}: precisa ser Ancestral 900 + 5 Faíscas Resplandecentes</li>`).join("") + "</ul>";
      body += `<p class="hint">Alternativa: 5 troféus do mesmo boss → 1 único aleatório dele.</p>`;
      html += card("Rota de bosses", body);
    }

    if (state.affixes.length) {
      let body = "";
      for (const c of state.affixes) {
        const p = E.planAffixes(c, AFF);
        Object.entries(p.mats).forEach(([k, v]) => addTo(total, k, v));
        Object.entries(p.prisms).forEach(([k, v]) => addTo(prisms, k, v));
        body += `<h3>${c.qty}× ${esc(c.label || PT.slot(c.slot))} (${esc(PT.slot(c.slot))})</h3><ul>` + p.steps.map(s => `<li><span>${s.text
          ? esc(s.text)
          : `${s.mode === "add" ? "Add Affix" : "Focused Reroll"}: <b>${esc(PT.affix(s.affix))}</b> com ${esc(PT.prism(s.prism))} (1 em ${s.size}, ~${fmt(s.rerolls)} reroll${fmt(s.rerolls) === "1" ? "" : "s"})`}</span></li>`).join("") + "</ul>";
      }
      body += `<p class="hint">Estimativa média, supondo a mesma chance para cada opção do prisma. O jogo não publica os pesos, então o gasto real pode ser bem maior. Afixos do mesmo prisma no mesmo item podem se sobrescrever: proteja um no Ocultista (Enchant).</p>`;
      html += card("Atributos (Cubo)", body);
    }

    const rows = [];
    // Alma Esquecida: "Tenho" inclui o que dá para fabricar
    const refine = {};
    if (total.soul) E.take(Object.assign({}, mats), "soul", total.soul, refine);
    addTo(total, "gold", E.refineGold(refine));
    const haveOf = k => (k === "soul" ? E.available(mats, k) : mats[k] || 0); // conta o que dá para fabricar
    Object.entries(total).forEach(([k, v]) => rows.push(needRow(icon(PT.icon(k)) + esc(PT.material(k)), v, haveOf(k))));
    Object.entries(prisms).forEach(([k, v]) => rows.push(needRow(icon(PT.prismIcon(k)) + esc(PT.prism(k)), v, mats[k] || 0)));
    if (rows.length) html = card("Resumo de materiais", table(["Material", "Preciso", "Tenho", "Falta"], rows) +
      soulsBlock(gems.soul)) + html;
    const last = (state.undo || []).at(-1);
    if (last) html = `<p class="undo"><button type="button" data-act="undo">Desfazer: ${esc(last.label)}</button></p>` + html;

    $("#plan").innerHTML = html || card("Plano", "<p>Adicione alguma meta na aba Metas.</p>");
  }

  function render() {
    document.querySelectorAll("section").forEach(s => s.classList.toggle("on", s.id === state.tab));
    document.querySelectorAll("nav button").forEach(b => b.classList.toggle("on", b.dataset.tab === state.tab));
    list("#gemList", state.gems, g => `${gemIcon(g.type)}${g.qty}× ${esc(gemName(g.tier, g.type))}`);
    list("#itemList", state.items, i => `${esc(itemName(i.name))} <span class="hint">${i.method === "upgrade" ? "dropar + tornar mítico (Criado)" : "dropar"}</span>`);
    list("#mythicList", state.mythics, m => `${m.qty}× ${esc(PT.mythicSlot(m.slot))}`);
    list("#affixList", state.affixes, c => `${c.qty}× ${esc(c.label || PT.slot(c.slot))}: ${c.affixes.map(a => esc(PT.affix(a.affix))).join(", ")}`);
    if (state.tab === "plan") renderPlan();
  }

  fillItemNames();
  resetAffixRows();
  renderInventory();
  render();
})();
