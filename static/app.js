/* app.js — ce qui se passe sur le téléphone, sans réseau :
   - « Ce soir » : la première recette pas encore faite (on ne suit pas toujours les jours) ;
     les gestes « À anticiper » du jour ; dans la semaine, « Aujourd'hui » et les recettes faites en retrait ;
   - « C'est fait » sur une recette : partagé entre les téléphones (service « coches », semaine « faits ») ;
   - cases « Fait » des astuces et ingrédients cochés (mémorisés sur ce téléphone) ;
   - onglets Ingrédients / Étapes et mode cuisine (écran qui reste allumé) ;
   - filtres des favoris ; bouton retour qui revient vraiment à l'écran d'avant.
   Le partagé (profil, liste du drive, ♡, remarques) est dans boite.js, la semaine suivante dans plan.js. */

(function () {
  var JOURS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
  var MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août",
    "septembre", "octobre", "novembre", "décembre"];

  function lire(cle) {
    try { return localStorage.getItem(cle) || ""; } catch (_e) { return ""; }
  }
  function ecrire(cle, valeur) {
    try {
      if (valeur) localStorage.setItem(cle, valeur);
      else localStorage.removeItem(cle);
    } catch (_e) { /* ignore */ }
  }
  function isoDuJour(d) {
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }
  function majuscule(t) { return t.charAt(0).toUpperCase() + t.slice(1); }

  /* ---------- Ce soir ---------- */
  var maintenant = new Date();
  var aujourdhui = isoDuJour(maintenant);
  var demain = isoDuJour(new Date(maintenant.getFullYear(), maintenant.getMonth(), maintenant.getDate() + 1));
  var dateDuJour = document.querySelector("[data-aujourdhui]");
  if (dateDuJour) {
    dateDuJour.textContent = majuscule(JOURS[maintenant.getDay()]) + " " + maintenant.getDate() + " " + MOIS[maintenant.getMonth()];
  }

  /* ---------- Recettes faites : cochées « C'est fait », partagées entre les deux téléphones ---------- */
  // Ce qui grise une recette et fait passer à la suivante, c'est « C'est fait », pas la date :
  // on ne suit pas toujours les jours (Orane, 01/12).
  var API = lire("menus-api") || "https://menus-orane.lirelivre.workers.dev";
  var CLE_FAITS = "recettes-faites";
  function faitsLocaux() {
    var t = lire(CLE_FAITS);
    return t ? t.split("|").filter(Boolean) : [];
  }
  function estFaite(page) { return !!page && faitsLocaux().indexOf(page) !== -1; }
  function marquer(page, fait) {
    var l = faitsLocaux().filter(function (p) { return p !== page; });
    if (fait) l.push(page);
    ecrire(CLE_FAITS, l.join("|"));
  }
  function appelFaits(methode, corps) {
    var code = lire("menus-code");
    if (!code || !window.fetch) return Promise.reject();
    var url = API + "/api/coches" + (methode === "GET" ? "?semaine=faits" : "");
    return fetch(url, {
      method: methode,
      headers: { "content-type": "application/json", "x-code": code },
      body: corps ? JSON.stringify(corps) : undefined,
      cache: "no-store"
    }).then(function (r) { if (!r.ok) throw r.status; return r.json(); });
  }

  var jours = Array.prototype.slice.call(document.querySelectorAll("[data-jour]"));
  var h1 = document.querySelector("[data-titre-jour]");
  function choisirRepas() {
    if (!h1) return;
    // La première recette pas encore faite. Un repas sans recette (resto, restes) suit encore la date.
    var choix = jours.filter(function (j) {
      var page = j.getAttribute("data-page");
      if (page) return !estFaite(page);
      var iso = j.getAttribute("data-jour");
      if (iso > aujourdhui) return true;
      if (iso < aujourdhui) return false;
      return !(j.getAttribute("data-moment") === "midi" && maintenant.getHours() >= 15);
    })[0] || null;
    jours.forEach(function (j) { j.hidden = j !== choix; });
    if (choix) {
      var iso = choix.getAttribute("data-jour");
      var moment = choix.getAttribute("data-moment") || "soir";
      var titre;
      // En retard sur le planning : c'est quand même pour aujourd'hui.
      if (iso <= aujourdhui) titre = moment === "midi" ? "Ce midi" : "Ce soir";
      else if (iso === demain) titre = "Demain " + moment;
      else titre = majuscule(choix.getAttribute("data-nom-jour") || "") + " " + moment;
      h1.textContent = titre;
      choix.querySelectorAll("[data-midi-label]").forEach(function (l) {
        l.textContent = iso === aujourdhui ? "Ce midi" : "Le midi";
      });
    } else {
      // Plus rien de prévu cette semaine : place à la semaine suivante.
      h1.textContent = "Semaine prochaine";
    }
  }
  document.querySelectorAll("[data-astuce-jour]").forEach(function (a) {
    a.hidden = a.getAttribute("data-astuce-jour") !== aujourdhui;
  });
  // La semaine en photos : « Aujourd'hui » sur le bon jour, les recettes faites en retrait.
  function griserTuiles() {
    document.querySelectorAll("[data-tuile-jour]").forEach(function (t) {
      var iso = t.getAttribute("data-tuile-jour");
      var page = t.getAttribute("data-page");
      if (iso === aujourdhui) {
        t.classList.add("aujourdhui");
        var label = t.querySelector("[data-jour-label]");
        if (label) label.textContent = "Aujourd'hui";
      }
      // Sans recette (resto, restes) : en retrait une fois le jour passé, comme avant.
      t.classList.toggle("passe", page ? estFaite(page) : !!iso && iso < aujourdhui);
    });
  }
  // Le bouton « C'est fait » de la page d'une recette.
  var boutonsFait = document.querySelectorAll("[data-recette-fait]");
  function majBoutons() {
    boutonsFait.forEach(function (b) {
      var fait = estFaite(b.getAttribute("data-recette-fait"));
      b.setAttribute("aria-pressed", String(fait));
      b.textContent = fait ? "Fait ✓" : "C'est fait";
    });
  }
  boutonsFait.forEach(function (b) {
    b.addEventListener("click", function () {
      var page = b.getAttribute("data-recette-fait");
      var fait = !estFaite(page);
      marquer(page, fait);
      majBoutons();
      appelFaits("POST", { semaine: "faits", item: page, coche: fait, par: lire("menus-qui") }).catch(function () { /* hors ligne : gardé sur ce téléphone */ });
    });
  });
  function toutAfficher() { choisirRepas(); griserTuiles(); majBoutons(); }
  toutAfficher();
  // Ce que l'autre téléphone a coché : le service fait foi.
  appelFaits("GET").then(function (d) {
    var pages = (d.coches || []).map(function (c) { return c.item; });
    ecrire(CLE_FAITS, pages.join("|"));
    toutAfficher();
  }).catch(function () { /* pas de réseau ou pas de code : ce téléphone seulement */ });

  // La semaine en photos : celle en cours ; une fois finie, la suivante si elle est déjà prête.
  var grilles = Array.prototype.slice.call(document.querySelectorAll("[data-grille]"));
  if (grilles.length) {
    var grille = grilles.filter(function (g) { return g.getAttribute("data-au") >= aujourdhui; })[0] || grilles[grilles.length - 1];
    grilles.forEach(function (g) { g.hidden = g !== grille; });
  }

  /* ---------- Cases mémorisées sur ce téléphone ---------- */
  document.querySelectorAll("input[data-fait], input[data-ingredient]").forEach(function (c) {
    var cle = "case:" + (c.getAttribute("data-fait") || c.getAttribute("data-ingredient"));
    c.checked = lire(cle) === "1";
    c.addEventListener("change", function () { ecrire(cle, c.checked ? "1" : ""); });
  });

  /* ---------- Onglets Ingrédients / Étapes ---------- */
  var onglets = document.querySelectorAll("[data-onglet]");
  function montrer(nom) {
    onglets.forEach(function (b) { b.setAttribute("aria-selected", String(b.getAttribute("data-onglet") === nom)); });
    document.querySelectorAll("[data-panneau]").forEach(function (p) { p.hidden = p.getAttribute("data-panneau") !== nom; });
  }
  onglets.forEach(function (b) {
    b.addEventListener("click", function () { montrer(b.getAttribute("data-onglet")); });
  });

  /* ---------- Mode cuisine ---------- */
  var cuisine = document.querySelector("[data-mode-cuisine]");
  var verrou = null;
  if (cuisine) {
    cuisine.addEventListener("click", function () {
      var actif = !document.body.classList.contains("mode-cuisine");
      document.body.classList.toggle("mode-cuisine", actif);
      cuisine.setAttribute("aria-pressed", String(actif));
      if (actif) {
        montrer("etapes");
        if (navigator.wakeLock) {
          navigator.wakeLock.request("screen").then(function (v) { verrou = v; }).catch(function () { /* refusé */ });
        }
      } else if (verrou) {
        verrou.release().catch(function () { /* déjà relâché */ });
        verrou = null;
      }
    });
    document.addEventListener("visibilitychange", function () {
      if (!document.hidden && document.body.classList.contains("mode-cuisine") && navigator.wakeLock) {
        navigator.wakeLock.request("screen").then(function (v) { verrou = v; }).catch(function () { /* refusé */ });
      }
    });
  }

  /* ---------- Filtres des favoris ---------- */
  var filtres = document.querySelectorAll("[data-filtre]");
  filtres.forEach(function (b) {
    b.addEventListener("click", function () {
      var tag = b.getAttribute("data-filtre");
      filtres.forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); });
      document.querySelectorAll(".favori[data-tags]").forEach(function (f) {
        f.classList.toggle("filtre-cache", !!tag && f.getAttribute("data-tags").split("|").indexOf(tag) === -1);
      });
    });
  });

  /* ---------- Retour : revient à l'écran d'avant (favoris, semaine…) ---------- */
  document.querySelectorAll("[data-retour-auto]").forEach(function (a) {
    a.addEventListener("click", function (ev) {
      if (document.referrer && document.referrer.indexOf(location.origin) === 0 && history.length > 1) {
        ev.preventDefault();
        history.back();
      }
    });
  });

  /* ---------- Toujours la dernière version, et « tirer vers le bas pour actualiser » ---------- */
  var RACINE = document.currentScript ? new URL(".", document.currentScript.src).href : "";
  var MA_VERSION = document.documentElement.getAttribute("data-version") || "";

  // Recharge la page en allant vraiment la chercher sur le site (pas dans la mémoire du téléphone).
  function actualiser() {
    fetch(location.href, { cache: "reload" })
      .catch(function () { /* hors ligne : on recharge quand même */ })
      .then(function () { location.reload(); });
  }

  // Dès qu'une nouvelle version de l'appli est publiée, le téléphone la prend tout seul.
  function verifierVersion() {
    if (!MA_VERSION || !window.fetch) return;
    fetch(RACINE + "version.json?t=" + Date.now(), { cache: "no-store" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        if (!d || !d.version || d.version === MA_VERSION) return;
        // Une seule tentative par version ; sans mémoire de session, pas de rechargement automatique (jamais de boucle).
        var cle = "maj-" + d.version;
        var deja = true;
        try {
          deja = !!sessionStorage.getItem(cle);
          if (!deja) sessionStorage.setItem(cle, "1");
        } catch (_e) { deja = true; }
        if (!deja) actualiser();
      })
      .catch(function () { /* pas de réseau : on garde la version actuelle */ });
  }
  verifierVersion();
  document.addEventListener("visibilitychange", function () { if (!document.hidden) verifierVersion(); });

  // Le geste habituel : tirer l'écran vers le bas, en haut de page, puis lâcher.
  (function () {
    var rond = document.createElement("div");
    rond.className = "actualiser";
    rond.setAttribute("aria-hidden", "true");
    rond.innerHTML = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 12a8 8 0 1 1-2.34-5.66"></path><path d="M20 4v5h-5"></path></svg>';
    document.body.appendChild(rond);
    var SEUIL = 70;
    var depart = null;
    var tire = 0;
    function feuilleOuverte() {
      return Array.prototype.some.call(document.querySelectorAll(".feuille"), function (f) { return !f.hidden; });
    }
    function placer(d) {
      rond.style.transform = "translate(-50%, " + d + "px) rotate(" + Math.round(d * 4) + "deg)";
    }
    window.addEventListener("touchstart", function (e) {
      depart = null;
      if (window.scrollY > 0 || e.touches.length !== 1 || feuilleOuverte() || document.body.classList.contains("mode-cuisine")) return;
      depart = e.touches[0].clientY;
      tire = 0;
    }, { passive: true });
    window.addEventListener("touchmove", function (e) {
      if (depart === null) return;
      tire = Math.min(Math.max(0, (e.touches[0].clientY - depart) * 0.5), 110);
      if (!tire || window.scrollY > 0) {
        rond.classList.remove("visible", "pret");
        rond.style.transform = "";
        return;
      }
      rond.classList.add("visible");
      rond.classList.toggle("pret", tire >= SEUIL);
      placer(tire);
    }, { passive: true });
    window.addEventListener("touchend", function () {
      if (depart === null) return;
      depart = null;
      if (tire >= SEUIL) {
        rond.classList.add("charge");
        placer(SEUIL);
        actualiser();
      } else {
        rond.classList.remove("visible", "pret");
        rond.style.transform = "";
      }
      tire = 0;
    });
  })();

  /* ---------- Appli installable ---------- */
  if ("serviceWorker" in navigator && document.currentScript) {
    navigator.serviceWorker.register(new URL("sw.js", document.currentScript.src)).catch(function () { /* ignore */ });
  }
})();
