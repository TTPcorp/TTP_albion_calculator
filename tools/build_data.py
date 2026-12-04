#!/usr/bin/env python3
"""Genera data/items-data.js a partir del volcado oficial del cliente del juego.

Fuente: https://github.com/ao-data/ao-bin-dumps (se actualiza con cada parche).
  - items.json            -> recetas, tiers, encantamientos, valor de objeto
  - formatted/items.json  -> nombres traducidos (ES-ES)

Uso:
  python3 tools/build_data.py            # descarga los ficheros y genera data/items-data.js
  python3 tools/build_data.py DIR        # usa items.json y formatted_items.json ya descargados en DIR
"""
import json
import os
import re
import sys
import urllib.request
from datetime import date

RAW = "https://raw.githubusercontent.com/ao-data/ao-bin-dumps/master/"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "data", "items-data.js")

# Categorías de tienda que tienen sentido en la calculadora
SKIP_CATEGORIES = {"other", "token", "furniture", "luxurygoods", "trophies", "skillbooks",
                   "labourers", "farmables", "products", "cityresources", "melee", "magic",
                   "ranged", "vanity", "unknown"}
CATEGORY_NAMES = {
    "crafting": "Recursos", "weapons": "Armas", "armor": "Armaduras", "accessories": "Accesorios",
    "offhand": "Mano secundaria", "consumables": "Consumibles", "gatherergear": "Equipo de recolector",
    "tools": "Herramientas", "mounts": "Monturas", "artefacts": "Artefactos", "materials": "Materiales",
    "magic": "Mágico", "melee": "Cuerpo a cuerpo", "ranged": "A distancia", "bags": "Bolsas",
    "capes": "Capas", "farmables": "Granja", "products": "Productos", "armors": "Armaduras",
    "head": "Cascos", "shoes": "Calzado", "offhands": "Mano secundaria",
    "gathering": "Equipo de recolector", "farming": "Granja",
}
SUBCATEGORY_NAMES = {
    "resources": "Recursos en bruto", "refinedresources": "Recursos refinados",
    "bag": "Bolsas", "bags": "Bolsas", "cape": "Capas", "capes": "Capas",
    "cloth_armor": "Armadura de tela", "cloth_helmet": "Capucha de tela", "cloth_shoes": "Sandalias de tela",
    "leather_armor": "Armadura de cuero", "leather_helmet": "Capucha de cuero", "leather_shoes": "Zapatos de cuero",
    "plate_armor": "Armadura de placas", "plate_helmet": "Casco de placas", "plate_shoes": "Botas de placas",
    "unique_armor": "Armadura única", "unique_helmet": "Casco único", "unique_shoes": "Calzado único",
    "potion": "Pociones", "food": "Comida", "fish": "Pescado", "cooked": "Cocinado",
    "book": "Libros", "orb": "Orbes", "shield": "Escudos", "torch": "Antorchas", "totem": "Tótems",
    "horn": "Cuernos", "arcanestaff": "Bastón arcano", "axe": "Hachas", "bow": "Arcos",
    "crossbow": "Ballestas", "cursestaff": "Bastón maldito", "dagger": "Dagas", "firestaff": "Bastón de fuego",
    "froststaff": "Bastón de escarcha", "hammer": "Martillos", "holystaff": "Bastón sagrado",
    "knuckles": "Guanteletes de guerra", "mace": "Mazas", "naturestaff": "Bastón de naturaleza",
    "quarterstaff": "Bastones de combate", "spear": "Lanzas", "sword": "Espadas",
    "shapeshifterstaff": "Bastón cambiaformas", "gatheringtools": "Herramientas de recolección",
    "fishing": "Pesca", "fishingbait": "Cebo", "armor": "Armaduras", "weapons": "Armas",
    "offhands": "Mano secundaria", "rune": "Runas", "soul": "Almas", "relic": "Reliquias",
    "shard": "Fragmentos", "essence": "Esencias", "other": "Otros", "mount": "Monturas",
    "armoredhorse": "Caballos acorazados", "ox": "Bueyes", "horse": "Caballos", "rare_mount": "Monturas raras",
    "battle_mount": "Monturas de batalla", "gatherer_fiber": "Recolector de fibra",
    "gatherer_hide": "Recolector de pieles", "gatherer_ore": "Recolector de mineral",
    "gatherer_rock": "Recolector de piedra", "gatherer_wood": "Recolector de madera",
    "gatherer_fish": "Pescador", "trackingtool": "Rastreo", "demolitionhammer": "Martillos de demolición",
    "pickaxe": "Picos", "sickle": "Hoces", "skinningknife": "Cuchillos de desollar",
    "stonehammer": "Martillos de cantero", "woodaxe": "Hachas de leñador", "fishing_rod": "Cañas de pescar",
    "satchels": "Morrales", "booktype": "Libros", "shieldtype": "Escudos", "torchtype": "Antorchas",
    "basemounts": "Monturas básicas", "raremounts": "Monturas raras", "tomes": "Tomos",
    "alchemy": "Alquimia", "fragments": "Fragmentos", "head": "Cabeza", "shoes": "Calzado",
    "fiber": "Fibra", "hide": "Piel", "ore": "Mineral", "rock": "Piedra", "wood": "Madera",
    "tracking": "Rastreo", "farmingproducts": "Productos de granja", "cityresources": "Recursos de ciudad",
    "accessoires_capes_capes": "Capas", "accessoires_capes_avalon": "Capas de Avalon",
    "accessoires_capes_brecilien": "Capas de Brecilien", "accessoires_capes_bridgewatch": "Capas de Bridgewatch",
    "accessoires_capes_caerleon": "Capas de Caerleon", "accessoires_capes_demon": "Capas demoníacas",
    "accessoires_capes_fortsterling": "Capas de Fort Sterling", "accessoires_capes_heretic": "Capas herejes",
    "accessoires_capes_keeper": "Capas de guardián", "accessoires_capes_lymhurst": "Capas de Lymhurst",
    "accessoires_capes_martlock": "Capas de Martlock", "accessoires_capes_morgana": "Capas de Morgana",
    "accessoires_capes_smuggler": "Capas de contrabandista", "accessoires_capes_thetford": "Capas de Thetford",
    "accessoires_capes_undead": "Capas no muertas",
}


def load(dirpath):
    files = {"items.json": "items.json", "formatted_items.json": "formatted/items.json"}
    out = {}
    for local, remote in files.items():
        if dirpath:
            path = os.path.join(dirpath, local)
            with open(path, encoding="utf-8") as fh:
                out[local] = json.load(fh)
        else:
            print("Descargando", RAW + remote)
            with urllib.request.urlopen(RAW + remote) as resp:
                out[local] = json.loads(resp.read().decode("utf-8"))
    return out["items.json"], out["formatted_items.json"]


def as_list(x):
    if x is None:
        return []
    return x if isinstance(x, list) else [x]


def variant_id(uid, ench):
    return uid if not ench else f"{uid}@{ench}"


def parse_recipes(reqs):
    recipes = []
    for req in as_list(reqs):
        btn = req.get("@craftbuttonlocaoverride", "")
        if "TRANSMUTE" in btn:
            continue  # transmutaciones de recursos en bruto: no son recetas de crafteo/refinado
        res = []
        for c in as_list(req.get("craftresource")):
            rid = c["@uniquename"]
            ench = int(c.get("@enchantmentlevel", "0") or 0)
            # los recursos refinados/brutos encantados ya llevan _LEVELn en su id
            if ench and "_LEVEL" not in rid:
                rid = variant_id(rid, ench)
            noret = 1 if c.get("@maxreturnamount") == "0" else 0
            res.append([rid, float(c["@count"]), noret])
        if not res:
            continue
        rec = {"r": res, "n": int(float(req.get("@amountcrafted", "1") or 1))}
        focus = int(float(req.get("@craftingfocus", "0") or 0))
        if focus:
            rec["f"] = focus  # coste de foco base por lote, sin especialización
        recipes.append(rec)
    return recipes


def family_of(uid):
    base = re.sub(r"^T\d+_", "", uid)
    m = re.search(r"_LEVEL(\d)$", base)
    lvl = int(m.group(1)) if m else 0
    base = re.sub(r"_LEVEL\d$", "", base)
    return base, lvl


def common_name(names):
    names = [n for n in names if n]
    if not names:
        return ""
    if len(names) == 1:
        return names[0]
    pre = os.path.commonprefix(names).rstrip()
    pre = re.sub(r"\s+(de|del|de la|de los|de las)$", "", pre).strip()
    return pre if len(pre) >= 4 else names[0]


def main():
    dirpath = sys.argv[1] if len(sys.argv) > 1 else None
    items, formatted = load(dirpath)
    names = {}
    for e in formatted:
        ln = e.get("LocalizedNames") or {}
        nm = ln.get("ES-ES") or ln.get("EN-US")
        if nm:
            names[e["UniqueName"]] = nm

    variants = {}   # id -> dict
    for key, lst in items["items"].items():
        if not isinstance(lst, list):
            continue
        for o in lst:
            uid = o.get("@uniquename")
            if not uid or not re.match(r"^T\d+_", uid):
                continue
            cat = o.get("@shopcategory", "")
            sub = o.get("@shopsubcategory1", "")
            tier = int(o.get("@tier", "0") or 0)
            fam, lvl = family_of(uid)
            base_ench = int(o.get("@enchantmentlevel", lvl) or lvl)
            iv = o.get("@itemvalue")
            variants[uid] = {
                "id": uid, "t": tier, "e": base_ench, "f": fam, "c": cat, "s": sub,
                "v": float(iv) if iv else None,
                "rc": parse_recipes(o.get("craftingrequirements")),
                "nm": names.get(uid) or names.get(uid + "@" + str(base_ench)) if base_ench else names.get(uid),
            }
            for en in as_list((o.get("enchantments") or {}).get("enchantment")):
                lv = int(en["@enchantmentlevel"])
                vid = variant_id(uid, lv)
                variants[vid] = {
                    "id": vid, "t": tier, "e": lv, "f": fam, "c": cat, "s": sub, "v": None,
                    "rc": parse_recipes(en.get("craftingrequirements")),
                    "nm": names.get(vid) or names.get(uid),
                }

    # Se conservan los objetos fabricables y todo lo que aparece como ingrediente
    needed = set()
    keep = set()
    for vid, v in variants.items():
        if v["rc"] and v["c"] not in SKIP_CATEGORIES:
            keep.add(vid)
            for rc in v["rc"]:
                for rid, _, _ in rc["r"]:
                    needed.add(rid)
    # recursos en bruto/refinados siempre (para facturas), aunque no se fabriquen
    for vid, v in variants.items():
        if v["s"] in ("resources", "refinedresources") and v["c"] == "crafting":
            keep.add(vid)
    keep |= {n for n in needed if n in variants}

    families = {}
    for vid in keep:
        v = variants[vid]
        fam = families.setdefault(v["f"], {"c": v["c"], "s": v["s"], "names": {}, "craft": False})
        fam["names"].setdefault(v["t"], v["nm"])
        if v["e"] == 0 and v["nm"]:
            fam["names"][v["t"]] = v["nm"]
        if v["rc"] and v["c"] not in SKIP_CATEGORIES:
            fam["craft"] = True

    out_items = {}
    for vid in sorted(keep):
        v = variants[vid]
        rec = {"t": v["t"], "e": v["e"], "f": v["f"], "n": v["nm"] or vid}
        if v["v"] is not None:
            rec["v"] = v["v"]
        if v["rc"]:
            rec["r"] = v["rc"]
        out_items[vid] = rec

    out_fams = {}
    for f, d in sorted(families.items()):
        ordered = [d["names"][t] for t in sorted(d["names"]) if d["names"][t]]
        out_fams[f] = {
            "n": common_name(ordered) or f,
            "c": d["c"], "s": d["s"], "k": 1 if d["craft"] else 0,
        }

    # Granja: semillas (cultivos y hierbas) y crías (pasto y criadero)
    farm = {}
    # productos que dan los animales adultos (huevos, leche) además de la carne al llevarlos a la carnicería
    grown_products = {}
    for o in as_list(items["items"].get("farmableitem")):
        prods = (o.get("products") or {}).get("product")
        if not prods:
            continue
        t = o.get("@tier", "")
        out = []
        for pr in as_list(prods):
            act = pr.get("@actionname", "")
            for key in ("EGG", "MILK"):
                cand = "T%s_%s" % (t, key)
                if key in act and cand in names:
                    out.append(cand)
        grown_products[o.get("@uniquename", "")] = out
    for o in as_list(items["items"].get("farmableitem")):
        uid = o.get("@uniquename", "")
        sub1 = o.get("@shopsubcategory1")
        if o.get("@shopsubcategory2") not in ("seeds", "babys"):
            continue
        h = o.get("harvest") or {}
        g = o.get("grownitem") or {}
        if h:
            prod = (h.get("@lootlist") or "").replace("_LOOT", "")
            chance = float((h.get("seed") or {}).get("@chance", 0) or 0)
        else:
            prod = g.get("@uniquename", "")
            chance = float((g.get("offspring") or {}).get("@chance", 0) or 0)
        farm[uid] = {
            "n": names.get(uid) or uid,
            "t": int(o.get("@tier", "0") or 0),
            "k": {"farm": "cultivo", "herbgarden": "hierba", "pasture": "pasto", "kennel": "criadero"}.get(sub1, sub1),
            "c": round(chance, 4),                                    # semilla / cría devuelta sin foco
            "b": round(float(o.get("@activefarmbonus", 0) or 0), 4),  # bonus al usar foco
            "p": prod,
            "pn": names.get(prod) or prod,
        }
        if not h:
            extra = list(grown_products.get(prod, []))
            meat = "T%s_MEAT" % o.get("@tier", "")
            if o.get("@shopsubcategory3") in ("chicken", "goat", "goose", "sheep", "pig", "cow") and meat in names:
                extra.append(meat)
            if extra:
                farm[uid]["x"] = [names[x] for x in extra]                # huevos, leche, carne…

    payload = {
        "generated": date.today().isoformat(),
        "farm": farm,
        "source": "ao-data/ao-bin-dumps",
        "categories": CATEGORY_NAMES,
        "subcategories": SUBCATEGORY_NAMES,
        "families": out_fams,
        "items": out_items,
    }
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w", encoding="utf-8") as fh:
        fh.write("// Generado por tools/build_data.py - no editar a mano\n")
        fh.write("window.ALBION_DATA = ")
        json.dump(payload, fh, ensure_ascii=False, separators=(",", ":"))
        fh.write(";\n")
    print(f"{len(out_items)} variantes, {len(out_fams)} familias -> {OUT} "
          f"({os.path.getsize(OUT) / 1e6:.1f} MB)")


if __name__ == "__main__":
    main()
