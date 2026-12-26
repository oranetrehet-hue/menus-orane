"""Les recettes que HelloFresh, Quitoque et Jow publient EN CE MOMENT, lues en direct (rien n'est gardé en local).

Usage : python tools/menus_semaine.py [minutes_max]      (25 par défaut)
        python tools/menus_semaine.py 15 pinsa "pois chiches"   (autres mots cherchés chez Jow)
Affiche pour chaque recette : temps total, nombre d'ingrédients, nom, ingrédients, lien.
Jow : filtre « moins de X minutes » (demande d'Orane, 26/12/2026) appliqué ici aux temps que donne sa recherche, pour 4 parts.
"""
from __future__ import annotations

import json
import re
import sys
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta

PAGES = {
    "HelloFresh": ("https://www.hellofresh.fr", ["/menus"], r"/recipes/[a-z0-9-]+-[0-9a-f]{24}"),
    "Quitoque": ("https://www.quitoque.fr", ["/au-menu", "/", "/recettes", "/recettes/recettes-rapides"], r"/recettes/(?!recettes-)[a-z0-9-]{8,}"),
}
JOW_RECHERCHES = ["gnocchi", "pinsa", "pizza", "nouilles", "pâtes", "tortellini", "ravioli", "riz", "semoule", "boulgour", "quinoa",
                  "polenta", "pommes de terre", "tortilla", "tartine", "poulet", "bœuf", "porc", "jambon", "lardons", "thon", "curry"]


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


def jow(mot: str):
    """Recettes trouvées par la recherche de Jow : (minutes pour 4, nom, ingrédients, lien)."""
    req = urllib.request.Request(
        "https://api.jow.fr/public/recipe/quicksearch?availabilityZoneId=FR&limit=60&query=" + urllib.parse.quote(mot),
        data=b"{}", headers={"User-Agent": "Mozilla/5.0", "Content-Type": "application/json", "Accept-Language": "fr"})
    try:
        with urllib.request.urlopen(req, timeout=20) as rep:
            trouvees = json.load(rep).get("content") or []
    except Exception:
        return []
    return [((x.get("preparationTime") or 0) + (x.get("cookingTime") or 0) + (x.get("restingTime") or 0)
             + 4 * (x.get("preparationExtraTimePerCover") or 0),
             x.get("title", ""), (x.get("composition") or "").split(", "), f"https://jow.fr/recipes/{x['id']}") for x in trouvees]


def afficher(site: str, nb: int, fiches: list, maxi: int) -> None:
    ok = sorted((f for f in fiches if 0 < f[0] <= maxi), key=lambda f: (f[0], len(f[2])))
    print(f"\n## {site} : {nb} recettes trouvées en ce moment, {len(fiches)} lues, {len(ok)} en {maxi} min ou moins")
    if not fiches:
        print("  ! site illisible aujourd'hui : le dire dans le message")
    for m, nom, ing, url in ok:
        print(f"- {m} min · {len(ing)} ingrédients · {nom}\n    {', '.join(ing)}\n    {url}")


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    maxi = int(sys.argv[1]) if len(sys.argv) > 1 else 25
    for site, (base, pages, motif) in PAGES.items():
        liens = sorted({base + l for p in pages for l in re.findall(motif, lire(base + p))})
        with ThreadPoolExecutor(12) as ex:
            fiches = [f for f in ex.map(fiche, liens) if f]
        afficher(site, len(liens), fiches, maxi)
    with ThreadPoolExecutor(6) as ex:
        fiches = list({f[3]: f for lot in ex.map(jow, sys.argv[2:] or JOW_RECHERCHES) for f in lot}.values())
    afficher("Jow", len(fiches), fiches, maxi)


if __name__ == "__main__":
    main()
