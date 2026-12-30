#!/usr/bin/env python3
"""Regenera data/items.js (drops de boss e afixos por slot) a partir do Cliptis."""
import json, re, html, pathlib, urllib.request
from html.parser import HTMLParser

ROOT = pathlib.Path(__file__).resolve().parent.parent
BASE = "https://www.cliptis.com/"

def fetch(path):
    req = urllib.request.Request(BASE + path, headers={"User-Agent": "Mozilla/5.0"})
    return urllib.request.urlopen(req, timeout=30).read().decode("utf-8", "replace")

def text(s):
    return html.unescape(re.sub(r"<[^>]+>", "", s)).strip()

def parse_items(page):
    items = {}
    for attrs, body in re.findall(r'<tr class="lt-row"([^>]*)>(.*?)</tr>', page, re.S):
        a = dict(re.findall(r'data-([a-z]+)="([^"]*)"', attrs))
        name = text(re.search(r'class="lt-name lt-card"[^>]*>(.*?)</span>', body, re.S).group(1))
        boss = re.search(r'class="lt-boss">(.*?)</span>', body, re.S)
        gear = re.search(r'class="lt-gear">(.*?)</span>', body, re.S)
        it = items.setdefault(name, {"name": name, "slot": a["slot"], "type": text(gear.group(1)),
                                     "classes": a["class"].split(), "pool": a["pool"], "bosses": []})
        if boss and text(boss.group(1)) not in it["bosses"]:
            it["bosses"].append(text(boss.group(1)))
    return sorted(items.values(), key=lambda i: i["name"])

def parse_names(locale):
    """Mapa id interno -> nome, da base diablo4.th.gl."""
    req = urllib.request.Request(f"https://diablo4.th.gl/{locale}db/uniques", headers={"User-Agent": "Mozilla/5.0"})
    page = urllib.request.urlopen(req, timeout=30).read().decode("utf-8", "replace")
    out = {}
    arr = r'\[((?:\\"(?:[^\\]|\\[^"])*\\",?)*)\]'
    for ids, names in re.findall(r'\\"ids\\":' + arr + r',\\"names\\":' + arr, page):
        def load(x):  # o trecho é um JSON dentro de uma string JS
            return json.loads(json.loads('"[' + x + ']"'))
        out.update(zip(load(ids), load(names)))
    return out

def norm(n):
    return re.sub(r"[^a-z0-9]", "", n.lower().removeprefix("the "))

def add_portuguese(items):
    en, pt = parse_names(""), parse_names("pt-BR/")
    table = {norm(name): pt[i] for i, name in en.items() if i in pt}
    for it in items:
        it["pt"] = table.get(norm(it["name"]), "")
    return [i["name"] for i in items if not i["pt"]]

class Tables(HTMLParser):
    """Coleta cada <table> como lista de linhas, com o título h2/h3 anterior."""
    def __init__(self):
        super().__init__(); self.tables = []; self.cell = None; self.head = None; self.title = ""
    def handle_starttag(self, t, a):
        if t == "table": self.tables.append((self.title, []))
        elif t == "tr" and self.tables: self.tables[-1][1].append([])
        elif t in ("td", "th"): self.cell = []
        elif t in ("h2", "h3"): self.head = []
    def handle_endtag(self, t):
        if t in ("td", "th") and self.cell is not None:
            self.tables[-1][1][-1].append("".join(self.cell).strip()); self.cell = None
        elif t in ("h2", "h3") and self.head is not None:
            self.title = "".join(self.head).strip(); self.head = None
    def handle_data(self, d):
        if self.cell is not None: self.cell.append(d)
        if self.head is not None: self.head.append(d)

def parse_affixes(page):
    p = Tables(); p.feed(page)
    slots = {}
    for title, rows in p.tables:
        if not rows or "Kullean" not in rows[0][0]:
            continue
        cats = {}
        for i, cat in enumerate(rows[0]):
            if cat == "Kullean": continue
            vals = [r[i] for r in rows[1:] if i < len(r)]
            vals = [v for v in vals if v not in ("—", "") and v.lower() != "cannot use"]
            same = {"Dodge chance": "Dodge Chance", "Healing Percent": "Healing %",
                    "Resource On Kill": "Resource on Kill", "All Resistances": "Resistance to all Elements"}
            cats[cat.replace("’", "'")] = list(dict.fromkeys(same.get(v, v) for v in vals))
        slots[title] = cats
    return slots

if __name__ == "__main__":
    items = parse_items(fetch("d4-boss-loot-table"))
    affixes = parse_affixes(fetch("horadric-cube-cheat-sheet"))
    assert len(items) > 200 and len(affixes) >= 8, (len(items), list(affixes))
    print("sem nome pt-BR:", add_portuguese(items))
    out = "// Gerado por tools/update_data.py — não editar à mão.\n"
    out += "window.D4_ITEMS = " + json.dumps(items, ensure_ascii=False) + ";\n"
    out += "window.D4_AFFIXES = " + json.dumps(affixes, ensure_ascii=False) + ";\n"
    (ROOT / "data" / "items.js").write_text(out, encoding="utf-8")
    print(len(items), "itens;", {k: {c: len(v) for c, v in s.items()} for k, s in affixes.items()})
