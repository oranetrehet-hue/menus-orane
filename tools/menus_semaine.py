"""Les recettes que HelloFresh et Quitoque publient EN CE MOMENT, lues en direct (rien n'est gardé en local).

Usage : python tools/menus_semaine.py [minutes_max]      (25 par défaut)
Affiche pour chaque recette : temps total, nom, ingrédients, lien. Jow n'a pas de menu de la semaine : recherche web.
"""
from __future__ import annotations

import json
import re
import sys
import urllib.request
from concurrent.futures import ThreadPoolExecutor

PAGES = {
    "HelloFresh": ("https://www.hellofresh.fr", ["/menus"], r"/recipes/[a-z0-9-]+-[0-9a-f]{24}"),
    "Quitoque": ("https://www.quitoque.fr", ["/au-menu", "/", "/recettes", "/recettes/recettes-rapides"], r"/recettes/(?!recettes-)[a-z0-9-]{8,}"),
}


def lire(url: str) -> str:
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0", "Accept-Language": "fr-FR"})
        with urllib.request.urlopen(req, timeout=20) as r:
            return r.read().decode("utf-8", "replace")
    except Exception:
        return ""


def recette(noeud):
    if isinstance(noeud, list):
        return next((r for r in map(recette, noeud) if r), None)
    if isinstance(noeud, dict):
        return noeud if noeud.get("@type") == "Recipe" else recette(list(noeud.values()))
    return None


def fiche(url: str):
    for bloc in re.findall(r"<script[^>]*ld\+json[^>]*>(.*?)</script>", lire(url), re.S):
        try:
            r = recette(json.loads(bloc))
        except ValueError:
            continue
        if r:
            t = re.fullmatch(r"PT(?:(\d+)H)?(?:(\d+)M)?", r.get("totalTime") or "")
            minutes = int(t[1] or 0) * 60 + int(t[2] or 0) if t else 0
            return minutes, r.get("name", ""), r.get("recipeIngredient") or [], url
    return None


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    maxi = int(sys.argv[1]) if len(sys.argv) > 1 else 25
    for site, (base, pages, motif) in PAGES.items():
        liens = sorted({base + l for p in pages for l in re.findall(motif, lire(base + p))})
        with ThreadPoolExecutor(12) as ex:
            fiches = [f for f in ex.map(fiche, liens) if f]
        ok = sorted((f for f in fiches if 0 < f[0] <= maxi), key=lambda f: f[0])
        print(f"\n## {site} : {len(liens)} recettes en ligne en ce moment, {len(fiches)} lues, {len(ok)} en {maxi} min ou moins")
        if not fiches:
            print("  ! site illisible aujourd'hui : le dire dans le message, ne pas tout prendre chez Jow sans le signaler")
        for m, nom, ing, url in ok:
            print(f"- {m} min · {nom}\n    {', '.join(ing)}\n    {url}")


if __name__ == "__main__":
    main()
