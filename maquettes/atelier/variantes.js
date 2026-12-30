/* Les propositions à comparer, menu par menu : VARIANTES['nom du menu'] = { B(jeu, outils) { … } }. La version A est toujours le jeu tel qu'il est. */
/** Ce morceau montre aussi ces choses-là : c'est lui que l'on éclaire quand on les choisit dans l'autre version. */
const lier = (e, ...ids) => { if (e) e.dataset.l = [...new Set([...(e.dataset.l || '').split(' '), ...ids.join(' ').split(' ')])].filter(Boolean).join(' '); };
const TRACES = {
  manger: 'M4 11h16a8 8 0 0 1-16 0zM8 7.500c0-1.500 1.500-1.500 1.500-3M13 7.500c0-1.500 1.500-1.500 1.500-3',
  dormir: 'M3 20V6M3 16h18v4M21 16v-3a3 3 0 0 0-3-3h-7v6M3 10h4.500a2 2 0 0 1 2 2v4',
  ranger: 'M3.500 8.500L12 4l8.500 4.500v10h-17zM3.500 8.500h17M7.500 18.500v-6h9v6M7.500 15.500h9',
  argent: 'M9 5.500a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM15.500 9.300a5 5 0 1 1-5 7.700M9 8.500v4',
  gens: 'M8.500 5a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM2.500 19.500c0-3.800 2.500-6 6-6s6 2.200 6 6M16 6a2.600 2.600 0 1 1 0 5.200M17 13.700c2.700.4 4.500 2.500 4.500 5.800',
  travaux: 'M13.5 10.5L5 19a1.8 1.8 0 0 1-2.5-2.5L11 8M9.5 6.500l3-3h4l4.500 4.500-3.500 3.500-2-2-2.500 1.500z',
  toi: 'M12 4a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7zM5 20.500c0-4.500 3-7 7-7s7 2.500 7 7',
  messages: 'M3.500 6h17v12.500h-17zM3.500 7l8.500 6.500L20.500 7',
};
const picto = (n) => `<svg viewBox="0 0 24 24" aria-hidden="true" class="icone"><path d="${TRACES[n]}"/></svg>`;
const faire = (html) => { const d = document.createElement('div'); d.innerHTML = html; return d.firstElementChild; };
const propre = (e) => (e ? e.textContent.replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim() : '');
const sansArticle = (t) => t.replace(/^(le |la |les |l’)/, '');
const majuscule = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const enListe = (l) => (l.length < 2 ? l[0] || '' : l.slice(0, -1).join(', ') + ' et ' + l.at(-1));

/** Les phrases du jeu, en plus court : l'essentiel sur une ligne ou deux, le reste se lit en touchant le bouton. */
const BREF = [
  [/^Une lettre t’attend.*/, 'Une lettre t’attend'], [/^Le marchand est là jusqu’à (\d+ h).*/, 'Le marchand est là jusqu’à $1'], [/^Te voilà paysan libre.*couleurs.*/, 'Choisis tes couleurs'],
  [/^(Les .+?) ont trop d’ouvrage\..*prêterais-tu (.+?) (\d+ jours?).*donnerions (\d+) pièces.*/, '$1 veulent $2 $3, pour $4 pièces'], [/^Ta fortune baisse : tes toits vieillissent.*/, 'Ta fortune baisse : répare tes toits'],
  [/^Tu as (un fils|une fille).*prénom.*/, 'Tu as $1 : son prénom ?'], [/^(.+) a (\d+) ans\. Que va-t-il apprendre.*/, '$1, $2 ans : son métier ?'], [/^(.+) a (\d+) ans\. Que va-t-elle apprendre.*/, '$1, $2 ans : son métier ?'],
];
const enBref = (t) => { const x = BREF.find(([m]) => m.test(t)); return x ? t.replace(x[0], x[1]) : t; };

/** Lit la page « Aujourd'hui » du jeu : ses sections, et ses problèmes regroupés, chacun avec le bouton qui le règle. */
function lireAujourdhui(jeu, { D, k }) {
  const c = jeu.querySelector('.contenu');
  if (!c?.querySelector('.resume-r')) return null;
  const T = D.ecrans[k].av ? D.avance : D;
  const vers = (n) => T.cles['ecran/' + n] || D.cles['ecran/' + n];
  const sec = {};
  for (const s of c.querySelectorAll('section[data-l]')) sec[s.dataset.l] = s;
  const lignes = (n) => [...(sec[n]?.querySelectorAll('.ligne-r') || [])];
  const cases = [...c.querySelectorAll('.resume-r > div')].map((d) => ({ d, n: propre(d.querySelector('b')), mal: !!d.querySelector('.manque-r') }));
  const probleme = (theme, titre, suite, bouton, va, dit, ls) => {
    const l = faire('<div class="ligne-r attention"><p><b></b><span class="doux"></span></p><button type="button" class="regler-m"></button></div>');
    l.prepend(ls[0].querySelector('.icone').cloneNode(true));
    l.querySelector('b').textContent = titre; l.querySelector('.doux').textContent = suite;
    const b = l.querySelector('button'); b.textContent = bouton; b.dataset.va = va; if (dit) b.dataset.dit = dit;
    lier(l, ...ls.map((x) => x.dataset.l));
    return { theme, titre, suite, l, b };
  };
  const reste = lignes('manque'), presse = [];
  const prendre = (motif) => { const g = []; for (const l of [...reste]) { const m = motif.exec(propre(l.querySelector('p'))); if (m) { g.push([l, m]); reste.splice(reste.indexOf(l), 1); } } return g; };
  for (const [l, m] of prendre(/^L’hiver arrive dans (\d+) jours? : il faut (\d+) jours .*Tu en as (\d+)\. (.*)$/)) presse.push(Object.assign(probleme('manger', `L’hiver arrive dans ${m[1]} jours`, `Il manque ${m[2] - m[3]} jours de nourriture`, 'Ramasser', D.depart.agir, 'Tiens le doigt sur un buisson pour cueillir ses baies.', [l]), { faut: +m[2] }));
  const dehors = prendre(/^(.+) dort dehors .* dans (\d+) jours?/), lit = prendre(/^Il manque (\d+) lits?/);
  if (dehors.length || lit.length) {
    const j = Math.min(...dehors.map(([, m]) => +m[2]));
    presse.push(probleme('dormir', dehors.length ? `${dehors.length > 1 ? dehors.length + ' ouvriers dorment' : dehors[0][1][1] + ' dort'} dehors` : `Il manque ${lit[0][1][1]} lit`, dehors.length ? `Un lit ou une hutte avant ${j} jour${j > 1 ? 's' : ''}` : 'Pose un lit sous un toit', 'Loger', D.depart.meubler, 'Choisis un lit, puis pose-le sous un toit. Une hutte va aussi : Jardin, Abris.', [...dehors, ...lit].map(([l]) => l)));
  }
  const plein = prendre(/^Plus de place pour (.+?) : pose encore (.+)\.$/), sans = prendre(/^Pas de réserve pour (.+?) : pose (.+)\.$/);
  if (plein.length) presse.push(probleme('ranger', `Plus de place : ${enListe(plein.map(([, m]) => sansArticle(m[1])))}`, `Pose ${enListe([...new Set(plein.map(([, m]) => m[2]))])}`, 'Poser', D.depart.jardin, 'Les rangements sont ici : Abris, Réserves.', plein.map(([l]) => l)));
  if (sans.length) presse.push(probleme('ranger', `Pas de réserve : ${enListe(sans.map(([, m]) => sansArticle(m[1])))}`, `Pose ${enListe(sans.map(([, m]) => m[2]))}`, 'Poser', D.depart.meubler, '', sans.map(([l]) => l)));
  for (const l of reste) presse.push({ theme: 'autre', titre: propre(l.querySelector('p')), l });
  // « Il n'y a rien à faire » répète ce que « Toi » dit déjà.
  const savoir = lignes('savoir').filter((l) => { if (!/^Il n’y a rien à faire/.test(propre(l))) return true; lier(sec.toi, l.dataset.l); return false; });
  for (const l of savoir) {
    const b = l.querySelector('.voir'); if (!b) continue;
    const t = propre(l.querySelector('p'));
    // « lis-la » ne se coupe pas en deux lignes.
    l.querySelector('p').textContent = enBref(t).replace(/ ([:;!?»])/g, '\u00a0$1').replace(/(\d) (h|jours?|pièces)\b/g, '$1\u00a0$2').replace(/« /g, '«\u00a0').replace(/(\p{L})-(\p{L})/gu, '$1\u2011$2');
    b.classList.add('regler-m', 'discret');
    b.textContent = /lettre/.test(t) ? 'Lire' : /marchand/.test(t) ? 'Y aller' : /couleurs/.test(t) ? 'Choisir' : /prénom|apprendre/.test(t) ? 'Choisir' : /prêterais-tu/.test(t) ? 'Répondre' : 'Voir';
  }
  const temps = lignes('temps').map((l) => ({ l, t: propre(l.querySelector('.doux')), i: l.querySelector('.icone') }));
  const plaintes = lignes('habitants').filter((l) => l.querySelector('.etat-r:is(.gene, .mal)')).length;
  return { c, sec, lignes, cases, presse, savoir, temps, plaintes, vers };
}
/** Une rangée qui se déplie. */
const pli = (cle, titre, resume, dedans, ids) => {
  const f = document.createDocumentFragment();
  const b = faire(`<button type="button" class="pli-m" data-pli="${cle}" aria-expanded="false"><b></b><span></span></button>`);
  b.querySelector('b').textContent = titre; b.querySelector('span').textContent = resume; lier(b, ...ids);
  const p = faire(`<div class="dedans-m" id="pli-${cle}" hidden></div>`); p.append(...dedans.filter(Boolean));
  f.append(b, p);
  return f;
};

/** Le standard de toutes les pages : ce qui est à faire, une rangée dans un cadre rouge, avec le nombre ; fermée, sauf dans Aujourd'hui. */
const aFaire = (lignes, ouverte) => {
  const s = faire('<section><div class="cadre-r plis-m alerte-r urgent-m"></div></section>');
  s.firstChild.append(pli('afaire', 'À faire', String(lignes.length), lignes, ['afaire']));
  if (ouverte) { s.querySelector('[data-pli]').setAttribute('aria-expanded', 'true'); s.querySelector('#pli-afaire').hidden = false; }
  return s;
};

/** Le temps, en une ligne tout en haut ; la toucher montre les heures. */
function bandeauCiel(temps) {
  const ciel = faire('<button type="button" class="pli-m ciel-m" data-pli="temps" data-seul aria-expanded="false"><b></b><span></span></button>');
    ciel.prepend(temps[0].i.cloneNode(true)); ciel.querySelector('b').textContent = temps[0].t.split(',')[0]; ciel.querySelector('span').textContent = `demain : ${temps[1].t.split(',')[0].toLowerCase()}`; lier(ciel, 'temps');
  const cielP = faire('<div class="dedans-m cadre-r" id="pli-temps" hidden></div>'); cielP.append(...temps.map((x) => x.l));
  return [ciel, cielP];
}

/** Lit la page « Réserves » : ce que l'on a, où c'est, ce que l'on veut garder, et ce qui est plein. */
function lireReserves(jeu, { D, k, lien }) {
  const c = jeu.querySelector('.contenu');
  if (!c?.querySelector('.resume-r.trois') || !c.querySelector('.stock-r')) return null;
  const nombre = (t) => +t.replace(/\D/g, '') || 0;
  const rangements = [...c.querySelectorAll('.garde-r')].map((l) => {
    const contenu = propre(l.querySelector('.doux')).split(' · ').map((x) => /^(.+?) ([\d\s\u202f]+|moins de 1)(?:, (.*))?$/.exec(x)).filter(Boolean).map((m) => ({ nom: m[1], n: m[2].trim(), garde: m[3] }));
    return { l, nom: propre(l.querySelector('b')), chez: l.closest('section').querySelector('h2').textContent, contenu, total: propre(l.querySelector('.total-garde')), plein: !!l.querySelector('.plein-r'), va: lien(l.querySelector('.voir')) || D.depart.accueil };
  });
  const familles = [...c.querySelectorAll('.cadre-r.deux')].map((x) => ({ nom: x.parentElement.querySelector('h2').textContent, res: [...x.querySelectorAll('.stock-r')] }));
  const [jours] = [...c.querySelectorAll('.resume-r b')].map((b) => propre(b));
  const lieux = [...c.querySelectorAll('.lieux-r .ligne-r')], autre = c.querySelector('[data-cle="entrepot/tous"]');
  const regles = lieux.filter((l) => !/Rien de réglé/.test(l.textContent)).length;
  const table = [...c.querySelectorAll('section')].find((s) => s.querySelector('h2')?.textContent === 'Où va quoi ?');
  const tas = rangements.filter((r) => r.nom === 'Tas'), pleins = rangements.filter((r) => r.plein);

  /** Ce qui ne va pas, avec son bouton. */
  const soucis = () => {
    const l = [];
    const un = (titre, suite, bouton, va, dit, rs) => { const x = faire(`<div class="ligne-r attention">${ALERTE}<p><b></b><span class="doux"></span></p><button type="button" class="regler-m"></button></div>`); x.querySelector('b').textContent = titre; x.querySelector('.doux').textContent = suite; const b = x.querySelector('button'); b.textContent = bouton; b.dataset.va = va; b.dataset.dit = dit; return l.push(x); };
    if (pleins.length) un(`Plein : ${enListe(pleins.map((r) => r.nom.toLowerCase()))}`, pleins.length > 1 ? 'Pose d’autres rangements' : 'Pose un autre rangement', 'Poser', D.depart.jardin, 'Les rangements sont ici : Abris, Réserves.');
    if (tas.length) un(`${tas.length} tas par terre`, majuscule(enListe([...new Set(tas.flatMap((r) => r.contenu.map((x) => x.nom.toLowerCase())))])), 'Ranger', k, 'Ton personnage va tout rentrer.');
    if (!l.length) return null;
    const s = faire('<section><h2>À ranger</h2><div class="cadre-r alerte-r"></div></section>'); s.lastChild.append(...l); return s;
  };
  /** Les ressources en petites cases ; en toucher une dit où elle est. */
  const grille = () => familles.map((f) => {
    const s = faire('<section><h2></h2><div class="grille-m"></div></section>'), g = s.lastChild;
    const court = { 'Ressources primaires': 'Matières', 'Matériaux de construction': 'Matériaux', 'Nourriture et boissons': 'À manger', 'Biens et outils': 'Biens et outils' }[f.nom] || f.nom;
    s.firstChild.textContent = court === 'À manger' ? `À manger : ${jours}` : court;
    if (court === 'À manger') lier(s.firstChild, 'case-0');
    for (const r of f.res) {
      const nom = propre(r.querySelector('span').firstChild), cle = 'res-' + r.dataset.l;
      const b = faire(`<button type="button" class="res-m" data-pli="${cle}" data-seul aria-expanded="false"><span><b></b><em></em></span></button>`);
      b.prepend(r.querySelector('img')); b.querySelector('b').textContent = propre(r.querySelector(':scope > b')); b.querySelector('em').textContent = nom; lier(b, r.dataset.l);
      if (r.classList.contains('aucun')) b.classList.add('vide');
      const p = faire(`<div class="dedans-m cadre-r" id="pli-${cle}" hidden></div>`);
      const la = rangements.flatMap((x) => x.contenu.filter((y) => y.nom === nom).map((y) => ({ ...y, x })));
      for (const { n, garde, x } of la) {
        const li = faire('<div class="ligne-r"><p><b></b><span class="doux"></span></p><b class="total-garde"></b><button type="button" class="regler-m discret">Voir</button></div>');
        li.querySelector('b').textContent = x.nom === 'Tas' ? 'Tas par terre' : x.nom;
        li.querySelector('.doux').textContent = [x.chez === 'Dehors' ? 'dehors' : x.chez, garde && (/années|ans/.test(garde) ? `se garde ${garde}` : `encore ${garde}`)].filter(Boolean).join(', ');
        li.querySelector('.total-garde').textContent = n; li.querySelector('button').dataset.va = x.va; p.append(li);
      }
      if (!la.length) p.append(faire('<p class="vide-r">Nulle part pour le moment.</p>'));
      g.append(b, p);
    }
    return s;
  });
  /** Un rangement par ligne ; les tas à terre n'en font qu'une. */
  const lignesRangements = () => {
    const l = rangements.filter((r) => r.nom !== 'Tas').map((r) => {
      const chez = r.chez === 'Dehors' ? '' : r.chez;
      if (chez) r.l.querySelector('b').textContent = `${r.nom}, ${chez}`;
      r.l.querySelector('.voir').classList.add('regler-m', 'discret');
      return r.l;
    });
    if (tas.length) {
      const somme = {}; for (const x of tas.flatMap((r) => r.contenu)) somme[x.nom] = (somme[x.nom] || 0) + nombre(x.n);
      const t = tas[0].l; t.querySelector('b').textContent = `${tas.length} tas par terre`; t.querySelector('.doux').textContent = Object.entries(somme).map(([a, n]) => `${a} ${n}`).join(' · ');
      t.querySelector('.total-garde').textContent = Object.values(somme).reduce((a, n) => a + n, 0); t.querySelector('.voir').classList.add('regler-m', 'discret');
      lier(t, ...tas.map((r) => r.l.dataset.l)); l.push(t);
    }
    return l;
  };
  const nR = rangements.filter((r) => r.nom !== 'Tas').length;
  return { c, D, soucis, grille, lignesRangements, lieux, autre, regles, table, pleins, nR, toutes: c.querySelector('[data-cle="toutes"]') };
}
const ALERTE = '<svg viewBox="0 0 24 24" aria-hidden="true" class="icone"><path d="M12 4L2.500 20h19zM12 10v5M12 17.500v0"/></svg>';

window.VARIANTES = {
  'Royaume · Réserves': {
    /** Une seule page : ce qui ne va pas, les ressources en petites cases, puis les rangements et les quantités, repliés. */
    B(jeu, o) {
      const A = lireReserves(jeu, o); if (!A) return;
      const { c, soucis, grille, lignesRangements, lieux, autre, regles, table, pleins, nR, toutes } = A;
      const page = faire('<div class="essentiel-m reserves-m"></div>');
      const s = soucis(); if (s) page.append(aFaire([...s.querySelectorAll('.ligne-r')]));
      for (const b of [toutes, table?.querySelector('button')]) b?.classList.add('bouton-m');
      page.append(...grille(), toutes);
      const r = faire('<section><h2>Où et combien</h2><div class="cadre-r plis-m"></div></section>');
      r.lastChild.append(pli('rangements', 'Rangements', `${nR}${pleins.length ? `, dont ${pleins.length} plein${pleins.length > 1 ? 's' : ''}` : ''}`, lignesRangements(), ['rangements']),
        pli('garder', 'Quantités à garder', regles ? `${regles} réglée${regles > 1 ? 's' : ''}` : 'Rien de réglé', [...lieux, autre], ['garder']));
      page.append(r); if (table) page.append(table);
      c.replaceChildren(page);
    },
    /** Trois volets : un seul sujet à la fois à l'écran. */
    C(jeu, o) {
      const A = lireReserves(jeu, o); if (!A) return;
      const { c, soucis, grille, lignesRangements, lieux, autre, regles, table, toutes } = A;
      const page = faire('<div class="essentiel-m reserves-m"></div>');
      const n = faire('<div class="segments volets-m" role="group" aria-label="Que montrer"></div>');
      const s = soucis(); if (s) page.append(s);
      page.append(n);
      const volet = (cle, nom, ouvert, ...dedans) => {
        const b = faire(`<button type="button" data-pli="${cle}" data-volet aria-expanded="${ouvert}"></button>`); b.textContent = nom; n.append(b);
        const p = faire(`<div class="dedans-m" id="pli-${cle}"></div>`); p.hidden = !ouvert; p.append(...dedans.filter(Boolean)); page.append(p);
      };
      const cadre = (l) => { const x = faire('<div class="cadre-r"></div>'); x.append(...l); return x; };
      volet('v-res', 'Ressources', true, ...grille(), toutes);
      volet('v-rang', 'Rangements', false, cadre(lignesRangements()), table);
      volet('v-garder', 'À garder', false, faire('<p class="mot-m">Ce que tu veux toujours avoir, lieu par lieu. Tes gens regarnissent jusque-là.</p>'), cadre(lieux), autre);
      c.replaceChildren(page);
    },
  },
  'Royaume · Aujourd’hui': {
    /** Retenu par le créateur : une phrase par sorte de problème, et plus rien de ce qui a déjà son onglet. */
    R(jeu, { D, k }) {
      const T = D.ecrans[k].av ? D.avance : D;
      const vers = (c) => T.cles[c] || D.cles[c];
      const c = jeu.querySelector('.contenu');
      if (!c?.querySelector('.resume-r')) return;
      const section = (nom) => [...c.querySelectorAll('section')].find((s) => s.querySelector('h2')?.textContent === nom);
      for (const nom of ['Réserves', 'Habitants', 'Logements']) section(nom)?.remove();
      [['habitants'], ['logements'], ['reserves'], []].forEach((x, i) => lier(c.querySelectorAll('.resume-r > div')[i], ...x));
      const colonnes = c.querySelector('.colonnes-r');
      for (const x of [...colonnes.children]) if (!x.children.length) x.remove();
      // Sur grand écran, la seconde colonne reçoit de quoi se remplir ; au téléphone, l'ordre ne bouge pas.
      if (innerWidth >= 1000) for (const nom of ['À savoir', 'Lettres']) { const s = section(nom); if (s) colonnes.lastElementChild.append(s); }
      colonnes.style.setProperty('--n', colonnes.children.length);
      colonnes.classList.add('courtes');
      // Les quatre cases du haut remplacent les sections parties : chacune ouvre son onglet.
      const ou = ['ecran/Gens', 'ecran/Logements', 'ecran/Réserves', 'ecran/Commerce'];
      [...c.querySelectorAll('.resume-r > div')].forEach((d, i) => { d.dataset.va = vers(ou[i]); d.classList.add('ouvre-m'); d.setAttribute('role', 'button'); d.tabIndex = 0; });
      // Une seule ligne pour la même plainte, ou le même rangement plein.
      const lignes = [...(section('Ce qui manque')?.querySelectorAll('.ligne-r') || [])];
      const texte = (l) => l.querySelector('p').textContent.replace(/\u00a0/g, ' ');
      const liste = (l) => (l.length < 2 ? l[0] : l.slice(0, -1).join(', ') + ' et ' + l.at(-1));
      const grouper = (motif, ecrire, cle) => {
        const g = lignes.filter((l) => motif.test(texte(l)));
        if (g.length < 2) return;
        const [titre, suite] = ecrire(g.map((l) => motif.exec(texte(l))));
        const p = g[0].querySelector('p');
        p.innerHTML = '<b></b><span class="doux"></span>';
        p.firstChild.textContent = titre; p.lastChild.textContent = suite;
        const b = g[0].querySelector('.voir');
        if (b) { b.dataset.va = vers(cle); b.setAttribute('aria-label', 'Voir : ' + titre); }
        lier(g[0], ...g.map((l) => l.dataset.l));
        g.slice(1).forEach((l) => l.remove());
      };
      grouper(/^(.+) dort dehors et travaille mal.* dans (\d+) jours?/, (m) => {
        const j = Math.min(...m.map((x) => +x[2]));
        return [`${m.length} ouvriers dorment dehors`, `Un lit sous un toit, ou une hutte, sinon ils partent dans ${j} jour${j > 1 ? 's' : ''}.`];
      }, 'ecran/Gens');
      grouper(/^Plus de place pour (.+) : pose encore (.+)\.$/, (m) => [`Plus de place pour ${liste(m.map((x) => x[1]))}`, `Pose encore ${liste([...new Set(m.map((x) => x[2]))])}.`], 'ecran/Réserves');
    },
    /** L'essentiel d'abord : ce qui presse avec le bouton qui le règle, ce qui attend une réponse, puis le reste replié. */
    B(jeu, o) {
      const A = lireAujourdhui(jeu, o); if (!A) return;
      const { c, sec, presse, savoir, temps } = A;
      const page = faire('<div class="essentiel-m"></div>');
      const bloc = (titre, ls, id, alerte) => { const s = faire(`<section data-l="${id}"><h2></h2><div class="cadre-r"></div></section>`); s.querySelector('h2').textContent = titre; if (alerte) s.lastChild.classList.add('alerte-r'); s.lastChild.append(...ls); page.append(s); };
      page.append(...bandeauCiel(temps));
      if (presse.length) { const s = aFaire(presse.map((x) => x.l), true); s.dataset.l = 'manque'; page.append(s); }
      else page.append(faire('<p class="rien-m" data-l="manque">Rien ne presse aujourd’hui.</p>'));
      if (savoir.length) bloc('On t’attend', savoir, 'savoir');
      // « Toi » garde sa section et son contenu d'aujourd'hui.
      page.append(sec.toi);
      const travaux = [...sec.travaux.querySelectorAll('.ligne-r')], lettres = [...sec.lettres?.querySelectorAll('.ligne-r') || []];
      const r = faire('<section><h2>Le reste</h2><div class="cadre-r plis-m"></div></section>'), z = r.lastChild;
      for (const l of [...travaux, ...lettres]) l.querySelector('.voir')?.classList.add('regler-m', 'discret');
      const enCours = pli('travaux', 'Travaux en cours', travaux.length ? String(travaux.length) : '', travaux.length ? travaux : [sec.travaux.querySelector('.vide-r')], ['travaux']);
      // Les travaux restent ouverts : on les voit sans rien toucher.
      enCours.firstChild.setAttribute('aria-expanded', 'true'); enCours.lastChild.hidden = false;
      z.append(enCours, ...(lettres.length ? [pli('lettres', 'Lettres', String(lettres.length), lettres, ['lettres'])] : []));
      page.append(r);
      c.replaceChildren(page);
    },
    /** Le tableau de bord : de grandes cases, toujours à la même place, rouges quand ça va mal ; le détail s'ouvre dessous. */
    C(jeu, o) {
      const A = lireAujourdhui(jeu, o); if (!A) return;
      const { c, sec, cases, presse, savoir, temps, plaintes, vers } = A;
      const de = (t) => presse.filter((x) => x.theme === t);
      const travaux = [...sec.travaux.querySelectorAll('.ligne-r')], lettres = [...sec.lettres?.querySelectorAll('.ligne-r') || []];
      const [manger, dormir, ranger, autre] = ['manger', 'dormir', 'ranger', 'autre'].map(de);
      const marchand = savoir.filter((l) => /marchand|fortune/.test(propre(l))), messages = savoir.filter((l) => !marchand.includes(l));
      const court = { dormir: /^(\d+) ouvriers/.exec(dormir[0]?.titre || '') };
      const tuiles = [
        ['manger', 'Manger', cases[2].n, manger.length ? (manger[0].faut ? `il en faut ${manger[0].faut} pour l’hiver` : 'il en manque') : 'de réserves', manger.length, manger.map((x) => x.l), ['Réserves', 'Ouvrir Réserves'], ['case-2', 'reserves']],
        ['dormir', 'Dormir', dormir.length ? (court.dormir ? `${court.dormir[1]} dehors` : '1 dehors') : 'Tous logés', `${cases[1].n} lits pour ${cases[0].n}`, dormir.length, dormir.map((x) => x.l), ['Logements', 'Ouvrir Maisons'], ['case-1', 'logements']],
        ['ranger', 'Ranger', ranger.length ? 'Plein' : 'De la place', ranger.length ? ranger.map((x) => x.titre.replace(/^.* : /, '')).join(', ') : 'partout', ranger.length, ranger.map((x) => x.l), ['Réserves', 'Ouvrir Réserves'], []],
        ['argent', 'Argent', cases[3].n, marchand.some((l) => /marchand/.test(propre(l))) ? 'le marchand est là' : 'pièces', 0, marchand, ['Commerce', 'Ouvrir Commerce'], ['case-3']],
        ['gens', 'Gens', cases[0].n, plaintes ? `${plaintes} se plaignent` : 'tous vont bien', plaintes, [...sec.habitants.querySelectorAll('.ligne-r')], ['Gens', 'Ouvrir Gens'], ['case-0', 'habitants']],
        ['travaux', 'Travaux', travaux.length ? `${travaux.length} en cours` : 'Aucun', travaux.length ? propre(travaux[0].querySelector('b')) : 'rien de désigné', autre.length, [...autre.map((x) => x.l), ...(travaux.length ? travaux : [sec.travaux.querySelector('.vide-r')])], null, ['travaux']],
        ['toi', 'Toi', 'Toi', propre(sec.toi.querySelector('.maintenant-file')).toLowerCase(), 0, [sec.toi.querySelector('.file-joueur')], null, [sec.toi.dataset.l]],
        ['messages', 'Messages', String(messages.length), messages.some((l) => /lettre/.test(propre(l))) ? 'dont une lettre' : 'à lire', 0, [...messages, ...lettres], null, ['savoir', 'lettres']],
      ];
      const page = faire('<div class="tableau-m"></div>');
      const [ciel, cielP] = bandeauCiel(temps);
      const g = faire('<div class="tuiles-m"></div>');
      for (const [cle, nom, gros, petit, mal, ls, onglet, ids] of tuiles) {
        const b = faire(`<button type="button" class="tuile-m${mal ? ' mal' : ''}" data-pli="${cle}" data-seul aria-expanded="false"><i>${picto(cle)}<em></em></i><b></b><span></span></button>`);
        b.querySelector('em').textContent = nom; b.querySelector('b').textContent = cle === 'toi' ? (/Attend/i.test(petit) ? 'Libre' : 'Au travail') : gros; b.querySelector('span').textContent = petit;
        const p = faire(`<div class="dedans-m cadre-r${mal ? ' alerte-r' : ''}" id="pli-${cle}" hidden></div>`);
        lier(b, ...ids, ...ls.map((l) => l?.dataset?.l || ''));
        p.append(...ls.filter(Boolean));
        if (onglet) { const l = faire('<button type="button" class="ligne-r lien-m"></button>'); l.textContent = onglet[1]; l.dataset.va = vers(onglet[0]); p.append(l); }
        g.append(b, p);
      }
      page.append(ciel, cielP, g); if (sec.plus) page.append(sec.plus);
      c.replaceChildren(page);
    },
  },
};

// ───────── Biens : comment on y entre, et comment on passe de l'un à l'autre
const BIENS = [['Réserves', 'Réserves', TRACES.ranger], ['Outils', 'Outils', 'M13 8L5 19.500M9.500 5.500l8 5.500M9.500 5.500c2-2 4.500-2.500 7-1M17.500 11l3-4'], ['Bêtes', 'Bêtes', 'M3 9c0 6 3.500 9.500 8.500 9.500 4.500 0 6.500-3.500 6.500-8.500V7.500a2.500 2.500 0 0 0-5 0c0 2.500-2.500 3.500-4.500 3.500C6.500 11 4.500 10.500 3 9zM18 7l3 1.500-3 1M15.500 5l-.8-2M10 18.500V21M13.500 18V21M15.500 7.500v0'],
  ['Chasse', 'Chasse', 'M6 3c9 2 13 6 15 15M6 3l15 15M3.500 20.500L15 9M15 9l-4 .5M15 9l-.5 4M3.500 20.500l3-.5M3.500 20.500l.5-3'], ['Logements', 'Maisons', 'M3.500 11.500L12 4l8.500 7.500M6 10v10h12V10M10 20v-5h4v5']];
/** L'essentiel de chaque page de Biens, lu dans la page elle-même : [gros, petit, ça va mal]. */
function etatDesBiens({ D, k }) {
  const T = D.ecrans[k].av ? D.avance : D;
  const page = (n) => { const x = document.createElement('div'); x.innerHTML = D.ecrans[T.cles['ecran/' + n]].html; return x.querySelector('.contenu'); };
  const [r, o, b, c, m] = BIENS.map(([n]) => page(n));
  const noms = (l) => l.map((x) => propre(x.querySelector('b')));
  const pleins = [...r.querySelectorAll('.garde-r')].filter((x) => x.querySelector('.plein-r')).map((x) => propre(x.querySelector('b')).toLowerCase());
  const outils = [...o.querySelector('.cadre-r').querySelectorAll('.ligne-r')], uses = outils.filter((x) => !/Neu/.test(x.querySelector('.doux')?.textContent || ''));
  const betes = [...b.querySelectorAll('.cadre-r .ligne-r')], malB = betes.map((x) => propre(x.querySelector('.manque-r'))).filter(Boolean);
  const equip = [...c.querySelector('.cadre-r').querySelectorAll('.ligne-r')].filter((x) => x.querySelector('.jauge-r'));
  const [gens, lits] = [...m.querySelectorAll('.resume-r b')].map((x) => +propre(x)), maisons = m.querySelectorAll('.ouvrage').length;
  return {
    Réserves: [propre(r.querySelector('.resume-r b')) + ' à manger', pleins.length ? `Plein : ${enListe(pleins)}` : 'De la place partout', pleins.length > 0],
    Outils: [`${outils.length} outils`, uses.length ? `${uses.length} à réparer` : 'Tous neufs', uses.length > 0],
    Bêtes: [enListe(noms(betes)) || 'Aucune', malB.length ? malB[0].replace(/\.$/, '') : 'Tout va bien', malB.length > 0],
    Chasse: [equip.length ? `${equip.length} armes prêtes` : 'Pas d’arme', equip.length ? enListe(noms(equip).map((x) => x.toLowerCase().split(' ')[0])) : 'Rien pour chasser', false],
    Logements: [`${maisons} maisons`, `${lits} lits pour ${gens}`, lits < gens],
  };
}
const trace = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true" class="icone"><path d="${d}"/></svg>`;
window.VARIANTES['Royaume · Biens'] = {
  /** Une page d'accueil : une case par sorte de biens. */
  B(jeu, o) {
    const c = jeu.querySelector('.contenu'); if (!/biens$/.test(o.k)) return;
    const T = o.D.ecrans[o.k].av ? o.D.avance : o.D, etat = etatDesBiens(o);
    const g = faire('<div class="accueil-m"></div>');
    for (const [n, nom, d] of BIENS) {
      const [gros, petit, mal] = etat[n];
      const b = faire(`<button type="button" class="tuile-m${mal ? ' mal' : ''}"><i>${trace(d)}<em></em></i><b></b><span></span></button>`);
      b.querySelector('em').textContent = nom; b.querySelector('b').textContent = gros; b.querySelector('span').textContent = petit; b.dataset.va = T.cles['ecran/' + n];
      if (n === 'Réserves') lier(b, 'res', 'garde', 'lieu', 'case');
      g.append(b);
    }
    c.replaceChildren(g);
  },
  C() {}, D() {}, E() {}, F() {},
};
/** Les cinq pages de Biens portent la présentation choisie ou essayée pour « Biens ». */
window.HABILLER = (jeu, o, choix) => {
  const v = choix['Royaume · Biens'], e = jeu.querySelector('.ecrans-r[role="tablist"]'), deBiens = e?.getAttribute('aria-label') === 'Biens';
  if (!e || !v || v === 'A' || (!deBiens && v !== 'F')) return;
  // En entrant dans Biens, on voit derrière la page Réserves telle que le créateur l'a retenue.
  if (/biens$/.test(o.k) && 'CEF'.includes(v) && 'BR'.includes(choix['Royaume · Réserves'] || '-')) window.VARIANTES['Royaume · Réserves'][choix['Royaume · Réserves']](jeu, o);
  const c = jeu.querySelector('.contenu');
  if (v === 'B') {
    e.hidden = true;
    if (/biens$/.test(o.k) || c.querySelector('.ecran-r')) return;
    const actif = propre(e.querySelector('[aria-selected="true"]'));
    const b = faire('<button type="button" class="vers-biens"><svg viewBox="0 0 24 24" aria-hidden="true" class="icone"><path d="M15 5l-7 7 7 7"/></svg><span></span><b></b></button>');
    b.querySelector('span').textContent = 'Biens'; b.querySelector('b').textContent = actif; b.dataset.va = o.D.ecrans[o.k].av ? 'av_biens' : 'biens';
    c.prepend(b);
    return;
  }
  const accueil = /biens$/.test(o.k), T = o.D.ecrans[o.k].av ? o.D.avance : o.D, monAccueil = o.D.ecrans[o.k].av ? 'av_biens' : 'biens';
  const actif = accueil ? '' : propre(e.querySelector('[aria-selected="true"]'));
  if (v === 'D') {
    e.hidden = true;
    if (c.querySelector('.ecran-r')) return;
    // Une seule liste : la rangée touchée s'ouvre sur place, les autres se referment.
    const dedans = [...c.childNodes], etats = etatDesBiens(o), l = faire('<div class="liste-m"></div>');
    let ouverte = null;
    for (const [n, nom, d] of BIENS) {
      const [gros, petit, mal] = etats[n], ici = nom === actif;
      const b = faire(`<button type="button" class="rang-m${mal ? ' mal' : ''}" aria-expanded="${ici}">${trace(d)}<span><b></b><em></em></span></button>`);
      b.querySelector('b').textContent = nom; b.querySelector('em').textContent = mal ? petit : `${gros} · ${petit.charAt(0).toLowerCase()}${petit.slice(1)}`;
      b.dataset.va = ici ? monAccueil : T.cles['ecran/' + n];
      if (n === 'Réserves' && accueil) lier(b, 'res', 'garde', 'lieu', 'case');
      l.append(b);
      if (ici) { ouverte = b; const p = faire('<div class="ouvert-m"></div>'); p.append(...dedans); l.append(p); }
    }
    c.replaceChildren(l);
    if (ouverte) requestAnimationFrame(() => { c.scrollTop = ouverte.offsetTop - c.offsetTop - 4; });
    return;
  }
  if (v === 'F') {
    e.hidden = true;
    if (!c.querySelector('.ecran-r')) {
      const nom = propre(e.querySelector('[aria-selected="true"]'));
      const b = faire('<button type="button" class="vers-biens ou-m" data-bulle><b></b><svg viewBox="0 0 24 24" aria-hidden="true" class="icone"><path d="M5 9l7 7 7-7"/></svg></button>');
      b.querySelector('b').textContent = nom; b.setAttribute('aria-label', `${nom}. Changer`); c.prepend(b);
    }
    if (accueil) window.BULLE(jeu, o, 'Biens');
    return;
  }
  if (v === 'E') {
    e.hidden = true;
    if (!accueil && !c.querySelector('.ecran-r')) {
      const b = faire('<button type="button" class="vers-biens ou-m"><b></b><svg viewBox="0 0 24 24" aria-hidden="true" class="icone"><path d="M5 9l7 7 7-7"/></svg></button>');
      b.querySelector('b').textContent = actif; b.setAttribute('aria-label', `${actif}. Changer`); b.dataset.va = monAccueil; c.prepend(b);
    }
    if (accueil) {
      const etats = etatDesBiens(o), fond = faire('<div class="voile-m"></div>'), m = faire('<div class="menu-biens" role="menu" aria-label="Biens"></div>');
      for (const [n, nom, d] of BIENS) {
        const [gros, petit, mal] = etats[n];
        const b = faire(`<button type="button" role="menuitem" class="rang-m${mal ? ' mal' : ''}">${trace(d)}<span><b></b><em></em></span></button>`);
        b.querySelector('b').textContent = nom; b.querySelector('em').textContent = mal ? petit : gros; b.dataset.va = T.cles['ecran/' + n];
        if (n === 'Réserves') lier(b, 'res', 'garde', 'lieu', 'case');
        m.append(b);
      }
      fond.dataset.va = T.cles['ecran/Réserves'];
      c.append(fond, m);
      // Juste au-dessus du bouton Biens ; à côté, quand la barre est sur le côté.
      const z = [...jeu.querySelectorAll('.onglets button')].find((b) => propre(b) === 'Biens').getBoundingClientRect(), cote = innerWidth > innerHeight;
      const L = m.offsetWidth, H = m.offsetHeight;
      m.style.left = (cote ? z.left - L - 14 : Math.max(8, Math.min(innerWidth - L - 8, z.left + z.width / 2 - L / 2))) + 'px';
      m.style.top = (cote ? Math.max(8, Math.min(innerHeight - H - 8, z.top + z.height / 2 - H / 2)) : z.top - H - 12) + 'px';
    }
    return;
  }
  const etat = etatDesBiens(o);
  e.classList.add('images-m');
  [...e.querySelectorAll('button')].forEach((b, i) => {
    const [n, , d] = BIENS[i];
    b.innerHTML = trace(d) + `<span>${b.textContent}</span>` + (etat[n][2] ? '<i class="point-m"></i>' : '');
    if (etat[n][2]) b.setAttribute('aria-label', `${b.textContent}. ${etat[n][1]}`);
  });
};

/** Ce que chaque bouton de la barre du bas ouvre : [page, nom dans la bulle, dessin, pourquoi un point rouge]. « Aujourd'hui » n'a qu'une page : il l'ouvre tout de suite. */
const RUBRIQUES = {
  'Mon rang': [['Mon rang', 'Rang', 'M4.500 19h15M4.500 16L3 6.500l5 4 4-6.500 4 6.500 5-4L19.500 16z', (c) => (/Ta fortune baisse/.test(c.textContent) ? 'Ta fortune baisse' : '')],
    ['Échelle', 'Niveaux', 'M12 20V5M6 11l6-6 6 6'], ['Estime et réputation', 'Réputation', 'M12 3.500l2.600 5.500 6 .8-4.400 4.100 1.100 6L12 17l-5.300 2.900 1.100-6-4.400-4.100 6-.8z'],
    ['Chronique', 'Chronique', 'M20 4c-7 0-12 4-14 11l-2 5M6 15c5 1 11-1 14-11M9 12l5-2.500M4 20h7']],
  Gens: [['Gens', 'Mes gens', TRACES.toi, (c) => { const n = c.querySelectorAll('.etat-r:is(.gene, .mal)').length; return n ? `${n} se plaignent` : ''; }], ['Métiers', 'Métiers', BIENS[1][2]], ['Familles', 'Voisins', TRACES.gens],
    ['Ma famille', 'Ma famille', 'M12 20.500C7 17 3.500 13.300 3.500 9.200A4.500 4.500 0 0 1 12 7a4.500 4.500 0 0 1 8.500 2.200c0 4.100-3.500 7.800-8.500 11.300z', (c) => (c.querySelector('.question-r') ? 'Ta famille attend une réponse' : '')]],
  Biens: BIENS.map(([n, nom, d]) => [n, nom, d]),
  Argent: [['Commerce', 'Commerce', TRACES.argent], ['Impôts', 'Impôts', 'M3.500 11V8.500a3 3 0 0 1 3-3h11a3 3 0 0 1 3 3V11zM3.500 11h17v8h-17zM10 9.500h4v4.500h-4z'], ['Prêts', 'Prêts', 'M4 7h16v11H4zM4 7l3-3h10l3 3M8 12.500h8']],
};
window.RUBRIQUES = RUBRIQUES;
/** Version F : une bulle étroite, posée sur le bouton touché, par-dessus la page où l'on est. Rien ne change tant qu'on n'a pas choisi. */
window.BULLE = (jeu, o, rubrique) => {
  const T = o.D.ecrans[o.k].av ? o.D.avance : o.D, biens = rubrique === 'Biens' ? etatDesBiens(o) : null;
  const la = jeu.querySelector('.ecrans-r [aria-selected="true"]')?.dataset.cle;
  const m = faire('<div class="bulle-biens" role="menu"><i class="pointe-m"></i></div>'); m.dataset.rubrique = rubrique; m.setAttribute('aria-label', rubrique);
  for (const [n, nom, d, mal] of RUBRIQUES[rubrique]) {
    const va = T.cles['ecran/' + n] || o.D.cles['ecran/' + n];
    let raison = biens && biens[n][2] ? biens[n][1] : '';
    if (avecReponses()) raison = aFaireDans(o.D, va) ? 'À faire' : '';
    else if (mal) { const x = document.createElement('div'); x.innerHTML = o.D.ecrans[va].html; raison = mal(x.querySelector('.contenu')); }
    const b = faire(`<button type="button" role="menuitem"${'ecran/' + n === la ? ' aria-current="page"' : ''}>${trace(d)}<span></span>${raison ? '<i class="point-m"></i>' : ''}</button>`);
    b.querySelector('span').textContent = nom; if (raison) b.setAttribute('aria-label', `${nom}. ${raison}`);
    b.dataset.va = va; m.append(b);
  }
  if (avecReponses() && rubrique === 'Mon rang') { const b = faire(`<button type="button" role="menuitem" class="venir-m" disabled>${trace('M12 3l7.500 3v5.500c0 4.500-3 7.700-7.500 9.500-4.500-1.800-7.500-5-7.500-9.500V6z')}<span>Vassaux</span></button>`); m.append(b); }
  if (avecReponses() && rubrique === 'Argent') m.append(faire(`<button type="button" role="menuitem" class="venir-m" disabled>${trace('M4 10l1.500-5h13L20 10M4 10v9h16v-9M4 10h16M9 19v-5h6v5')}<span>Marché</span></button>`));
  jeu.querySelector('.royaume').append(m);
  const z = [...jeu.querySelectorAll('.onglets button')].find((b) => (b.dataset.rub || propre(b)) === rubrique).getBoundingClientRect(), cote = innerWidth > innerHeight, L = m.offsetWidth, H = m.offsetHeight, p = m.firstChild;
  const x = cote ? z.left - L - 12 : Math.max(8, Math.min(innerWidth - L - 8, z.left + z.width / 2 - L / 2)), y = cote ? Math.max(8, Math.min(innerHeight - H - 8, z.top + z.height / 2 - H / 2)) : z.top - H - 10;
  m.style.left = x + 'px'; m.style.top = y + 'px';
  if (cote) { p.style.left = L - 8 + 'px'; p.style.top = z.top + z.height / 2 - y - 7 + 'px'; } else { p.style.left = z.left + z.width / 2 - x - 7 + 'px'; p.style.top = H - 8 + 'px'; }
};

// ───────── Outils
const SERT = { hache: 'Pour couper les arbres', marteau: 'Pour bâtir', pelle: 'Pour la terre et les champs', faux: 'Pour faucher et moissonner', pioche: 'Pour casser la roche' };
const MIEUX = { hache: 'acier', faux: 'acier', pioche: 'acier', pelle: 'bronze', marteau: 'bronze' };
/** Lit la page « Outils » : les cinq outils, la ligne et les collets. */
function lireOutils(jeu) {
  const c = jeu.querySelector('.contenu'), [s1, s2] = c.querySelectorAll('section');
  if (!s1 || !s2 || !s1.querySelector('.image-outil')) return null;
  const outils = [...s1.querySelectorAll('.ligne-r')].map((l) => {
    const noms = propre(l.querySelector('b')).split(', '), [nom, , de = ''] = /^(\S+)(?: (?:de |d’)(.+))?$/.exec(noms[0]) ? [noms[0].split(' ')[0], 0, noms[0].replace(/^\S+ ?(de |d’)?/, '')] : [noms[0]];
    const manque = !!l.querySelector('.manque-r'), jauge = l.querySelector('.jauge-r'), etat = manque ? 0 : parseFloat(jauge.querySelector('i').style.width), cle = nom.toLowerCase();
    const use = !manque && etat < 20;
    const suite = noms.slice(1).map((x) => 'et ' + (cle === 'marteau' ? 'un' : 'une') + x.replace(/^\S+/, ''));
    return { l, id: l.dataset.l, img: l.querySelector('img'), nom, de, cle, manque, use, etat, mal: manque || use, suite: suite.join(', '),
      phrase: manque ? 'Il en manque' : use ? 'Presque fini' : propre(l.querySelector('.doux')), mieux: manque || de === MIEUX[cle] ? '' : de === 'bois' ? 'Un forgeron en fait en fer' : `Un forgeron en fait en ${MIEUX[cle]}` };
  });
  return { c, outils, autres: [...s2.querySelectorAll('.ligne-r')] };
}
const geste = (x) => { const b = faire('<button type="button" class="regler-m"></button>'); b.textContent = x.manque ? 'Tailler' : 'Réparer'; b.dataset.rester = x.manque ? 'Il s’y met tout de suite : deux bûches et trois heures.' : 'Ton personnage va le réparer.'; if (!x.mal) b.classList.add('discret'); return b; };
const jaugeM = (x) => `<span class="jauge-r ${x.etat < 20 ? 'mal' : x.etat < 40 ? 'gene' : ''}"><i style="width:${x.etat}%"></i></span>`;
/** Une ligne serrée : l'image, le nom, l'état, et le bouton s'il sert. */
const ligneOutil = (x, bouton) => {
  const l = faire(`<div class="ligne-r${x.mal ? ' attention' : ''}"><div class="texte-r"><p><b></b><span class="doux"></span></p>${x.manque ? '' : jaugeM(x)}</div></div>`);
  l.prepend(x.img); l.querySelector('b').textContent = x.nom + (x.de ? (/^[aeiou]/.test(x.de) ? ' d’' : ' de ') + x.de : ''); l.querySelector('.doux').textContent = x.manque ? 'Il en manque : deux bûches et trois heures' : [x.phrase, x.suite].filter(Boolean).join(', '); lier(l, x.id);
  if (bouton) l.append(geste(x)); return l;
};
const lignesPeche = (l) => l.map((x) => { x.querySelector('.voir')?.classList.add('regler-m', 'discret'); const d = x.querySelector('.doux'); if (/Il la noue avant de partir/.test(d.textContent)) d.textContent = 'Se fait seule, avec bois et osier'; return x; });
const sectionM = (titre, ls, mal) => { const s = faire('<section><h2></h2><div class="cadre-r"></div></section>'); s.firstChild.textContent = titre; if (mal) s.lastChild.classList.add('alerte-r'); s.lastChild.append(...ls); return s; };
/** Le détail d'un outil choisi. */
const detailOutil = (x) => {
  const p = faire('<div class="detail-outil"><p><b></b><span></span></p></div>');
  p.querySelector('b').textContent = x.nom + (x.de ? (/^[aeiou]/.test(x.de) ? ' d’' : ' de ') + x.de : ''); p.querySelector('span').textContent = SERT[x.cle] || '';
  const l = [x.manque ? 'Il en manque : deux bûches et trois heures' : `${x.phrase}${x.suite ? ', ' + x.suite : ''}`, x.mieux].filter(Boolean);
  for (const t of l) { const e = faire('<span class="fait-m"></span>'); e.textContent = t; p.append(e); }
  if (x.mal || x.etat < 90) p.append(geste(x)); return p;
};
window.VARIANTES['Royaume · Outils'] = {
  /** Ce qu'il faut faire d'abord, puis ce qui va bien en petites cases. */
  B(jeu) {
    const A = lireOutils(jeu); if (!A) return;
    const { c, outils, autres } = A, page = faire('<div class="essentiel-m outils-m"></div>'), mal = outils.filter((x) => x.mal), bien = outils.filter((x) => !x.mal);
    if (mal.length) page.append(aFaire(mal.map((x) => ligneOutil(x, true))));
    const s = faire(`<section><h2>${mal.length ? 'En bon état' : 'Tous en bon état'}</h2><div class="grille-m"></div></section>`);
    for (const x of bien) { const b = faire(`<div class="res-m"><span><b></b><em></em>${jaugeM(x)}</span></div>`); b.prepend(x.img); b.querySelector('b').textContent = x.nom; b.querySelector('em').textContent = x.de; lier(b, x.id); s.lastChild.append(b); }
    if (bien.length) page.append(s);
    const peche = lignesPeche(autres).filter((x) => propre(x.querySelector('b')) !== 'Collets'); // les collets sont dans Chasse
    if (peche.length) page.append(sectionM('Pêche', peche)); c.replaceChildren(page);
  },
  /** De grandes cases, une par outil ; en toucher une ouvre son détail dessous. */
  C(jeu) {
    const A = lireOutils(jeu); if (!A) return;
    const { c, outils, autres } = A, page = faire('<div class="essentiel-m outils-m"></div>'), g = faire('<div class="etabli-m"></div>');
    for (const x of outils) {
      const b = faire(`<button type="button" class="case-outil${x.mal ? ' mal' : ''}" data-pli="o-${x.cle}" data-seul aria-expanded="false"><b></b><em></em>${x.manque ? '' : jaugeM(x)}</button>`);
      b.prepend(x.img); b.querySelector('b').textContent = x.nom; b.querySelector('em').textContent = x.mal ? x.phrase : x.de; lier(b, x.id);
      const p = faire(`<div class="dedans-m cadre-r" id="pli-o-${x.cle}" hidden></div>`); p.append(detailOutil(x)); g.append(b, p);
    }
    page.append(g, sectionM('Pêche et collets', lignesPeche(autres))); c.replaceChildren(page);
  },
  /** La ceinture : les cinq outils sur une rangée, et le détail de celui que l'on touche. */
  D(jeu) {
    const A = lireOutils(jeu); if (!A) return;
    const { c, outils, autres } = A, page = faire('<div class="essentiel-m outils-m"></div>'), r = faire('<div class="ceinture-m"></div>'), dessous = [];
    const pire = outils.find((x) => x.manque) || [...outils].sort((a, b) => a.etat - b.etat)[0];
    for (const x of outils) {
      const la = x === pire;
      const b = faire(`<button type="button" class="${x.mal ? 'mal' : ''}" data-pli="c-${x.cle}" data-volet aria-expanded="${la}"><em></em>${x.manque ? '<i class="point-m"></i>' : jaugeM(x)}</button>`);
      b.prepend(x.img); b.querySelector('em').textContent = x.nom; lier(b, x.id); r.append(b);
      const p = faire(`<div class="dedans-m cadre-r${x.mal ? ' alerte-r' : ''}" id="pli-c-${x.cle}"></div>`); p.hidden = !la; p.append(detailOutil(x)); dessous.push(p);
    }
    page.append(r, ...dessous, sectionM('Pêche et collets', lignesPeche(autres))); c.replaceChildren(page);
  },
  /** La même liste qu'aujourd'hui, serrée, tout au même endroit. */
  E(jeu) {
    const A = lireOutils(jeu); if (!A) return;
    const { c, outils, autres } = A, page = faire('<div class="essentiel-m outils-m"></div>');
    const s = sectionM('', [...outils.map((x) => ligneOutil(x, x.mal)), ...lignesPeche(autres)]); s.firstChild.remove(); page.append(s); c.replaceChildren(page);
  },
};

// ───────── Bêtes
const TETES = {
  vache: 'M7 8C5 8 3 7 3 5M17 8c2 0 4-1 4-3M7 8c0-2 2-3 5-3s5 1 5 3v5c0 4-2 7-5 7s-5-3-5-7zM9.500 10.500v.5M14.500 10.500v.5M8.500 15h7M10.500 17.500v0M13.500 17.500v0',
  mouton: 'M12 4.500c-1.800 0-3 .8-3.500 2C6 6.500 4.800 8.500 6 10.500c-1.200 2 0 4 2 4 .2 3 1.800 5.500 4 5.500s3.800-2.500 4-5.500c2 0 3.200-2 2-4 1.200-2 0-4-2.500-4-.5-1.200-1.700-2-3.500-2zM10 12v.5M14 12v.5M11 16h2',
  cochon: 'M6 4.500l3.500 2h5l3.500-2V10c1 5-2 10-6 10S5 15 6 10zM9 10.500v.5M15 10.500v.5M9 15a3 2.200 0 0 1 6 0 3 2.200 0 0 1-6 0zM11 15v0M13 15v0',
  chevre: 'M9 8C6 7 5 5 6 2.500M15 8c3-1 4-3 3-5.500M9 8l-4 2M15 8l4 2M9 8h6l-1 8-2 5-2-5zM10.500 11v.5M13.500 11v.5',
  poule: BIENS[2][2],
  oie: 'M6 8a2.500 2.500 0 1 1 5 0c0 3-2 4-2 7 0 3 2 4 5 4 4 0 6-2 7-6-3 1-6 0-8-1M6 8l-3 1 3 .8M8.500 7.500v0M12.500 19v2M15.500 19v2',
  cheval: 'M8 21c0-5 1-7 1-10L7 7l5-4 1 2c4 1 6 5 6 10v6M9 11l-4 4 2 3 4-2M11.500 8v0',
  ane: 'M8 21c0-5 1-6 1-9L7 8.500 7.500 2 10 6l2.500-4 .5 4.500c4 1 6 4 6 8.500v6M9 12l-4 4 2 3 4-2M11.500 9v0',
  sabot: 'M7 20c-3-4-4-15 1-16.500 2-.5 3 .5 4 .5s2-1 4-.5c5 1.500 4 12.500 1 16.500h-3c2-5 2-10-2-10s-4 5-2 10z',
};
const VOLAILLE = /poule|oie/;
/** Lit la page « Bêtes » : chaque sorte, sa santé, et ce qui manque à tout un enclos. */
function lireBetes(jeu, o) {
  const c = jeu.querySelector('.contenu'), ls = [...c.querySelectorAll('.cadre-r .ligne-r')];
  if (!ls.length) return null;
  const betes = ls.map((l) => {
    const nom = propre(l.querySelector('b')), m = /^(\d+) (.+)$/.exec(nom), sorte = m ? m[2].replace(/s$/, '').replace('è', 'e') : { Basile: 'ane', Bayard: 'cheval' }[nom] || 'sabot';
    const dit = propre(l.querySelector('p span')), refus = !!l.querySelector('.manque-r'), i = l.querySelector('.jauge-r i'), part = i ? parseFloat(i.style.width) : 100, cle = l.querySelector('.voir')?.dataset.cle || '';
    const malade = /^Malade/.test(dit), faim = /faim/.test(dit) || (!refus && part < 30), place = /^(\d+) sans place (au poulailler|à l’étable)/.exec(dit);
    return { l, id: l.dataset.l, nom, n: m ? +m[1] : 1, quoi: m ? m[2] : nom, seul: !m, sorte, part, malade, faim, mal: malade || faim, place, enclos: /enclos-\d+/.exec(cle)?.[0] || '', phrase: malade ? 'Malades' : faim ? (m ? 'Ont faim' : 'A faim') : place ? 'En forme' : m ? 'En forme' : dit.replace(/\.$/, ''), va: o.D.depart.accueil };
  });
  const elle = (x) => /vache|poule|oie|chevre/.test(x.sorte);
  // Un poulailler trop petit se dit une fois, pas une fois par sorte d'oiseau.
  const places = []; for (const b of betes) if (b.place && !places.some((p) => p.enclos === b.enclos)) places.push({ enclos: b.enclos, n: +b.place[1], poulailler: /poulailler/.test(b.place[2]), ids: betes.filter((x) => x.place && x.enclos === b.enclos).map((x) => x.id) });
  // Une étable trop petite aussi vaut pour tout l'enclos, même si une bête malade cache la phrase.
  const soucis = [];
  for (const b of betes) if (b.mal) soucis.push({ sorte: b.sorte, titre: b.malade ? `${b.nom} malade${b.n > 1 ? 's' : ''}` : `${b.nom} ${b.n > 1 ? 'ont' : 'a'} faim`, suite: b.malade ? (elle(b) ? 'Elles ne donnent plus rien' : 'Ils ne donnent plus rien') : b.seul ? 'Donne-lui à manger' : 'Donne-leur à manger', bouton: b.malade ? 'Soigner' : 'Nourrir', dit: 'Il y va.', ids: [b.id], enclos: b.enclos });
  for (const p of places) soucis.push({ sorte: p.poulailler ? 'poule' : 'sabot', titre: p.poulailler ? `${p.n} volailles dorment dehors` : p.n > 1 ? `${p.n} bêtes auront froid l’hiver` : '1 bête aura froid l’hiver', suite: p.poulailler ? 'Il faut un poulailler' : p.n > 1 ? 'Bâtis-leur une étable' : 'Bâtis-lui une étable', bouton: 'Bâtir', va: p.poulailler ? o.D.depart.jardin : o.D.depart.batir, dit: p.poulailler ? 'Le poulailler est dans Champs.' : 'Une étable : une pièce couverte contre l’enclos, avec un râtelier à foin.', ids: p.ids, enclos: p.enclos });
  return { c, betes, soucis };
}
const jaugeB = (x) => `<span class="jauge-r ${x.part < 30 ? 'mal' : x.part < 50 ? 'gene' : ''}"><i style="width:${Math.max(3, x.part)}%"></i></span>`;
const boutonB = (s) => { const b = faire('<button type="button" class="regler-m"></button>'); b.textContent = s.bouton; if (s.va) { b.dataset.va = s.va; b.dataset.dit = s.dit; } else b.dataset.rester = s.dit; return b; };
const ligneSouci = (s) => { const l = faire(`<div class="ligne-r attention">${trace(TETES[s.sorte] || TETES.sabot)}<p><b></b><span class="doux"></span></p></div>`); l.querySelector('b').textContent = s.titre; l.querySelector('.doux').textContent = s.suite; l.append(boutonB(s)); lier(l, ...s.ids); return l; };
const voirB = (x) => { const v = x.l.querySelector('.voir'); v?.classList.add('regler-m', 'discret'); return v || ''; };
const ligneBete = (x, bouton) => { const l = faire(`<div class="ligne-r${x.mal ? ' attention' : ''}">${trace(TETES[x.sorte] || TETES.sabot)}<div class="texte-r"><p><b></b><span class="doux"></span></p>${jaugeB(x)}</div></div>`); l.querySelector('b').textContent = x.nom; l.querySelector('.doux').textContent = x.phrase; lier(l, x.id); l.append(bouton || voirB(x)); return l; };
window.VARIANTES['Royaume · Bêtes'] = {
  /** Ce qu'il faut faire d'abord, une ligne par souci ; puis toutes les bêtes en petites cases. */
  B(jeu, o) {
    const A = lireBetes(jeu, o); if (!A) return;
    const { c, betes, soucis } = A, page = faire('<div class="essentiel-m outils-m betes-m"></div>');
    if (soucis.length) page.append(sectionM(`À faire (${soucis.length})`, soucis.map(ligneSouci), true));
    const s = faire('<section><h2></h2><div class="grille-m"></div></section>'); s.firstChild.textContent = soucis.length ? 'Tes bêtes' : 'Tes bêtes vont bien';
    for (const x of betes) { const b = faire(`<button type="button" class="res-m${x.mal ? ' mal' : ''}">${trace(TETES[x.sorte] || TETES.sabot)}<span><b></b><em></em>${jaugeB(x)}</span></button>`); b.querySelector('b').textContent = x.seul ? x.nom : x.n; b.querySelector('em').textContent = x.seul ? { ane: 'âne', cheval: 'cheval' }[x.sorte] || '' : x.quoi; b.dataset.va = x.va; b.setAttribute('aria-label', `${x.nom}. ${x.phrase}. Voir sur la carte`); lier(b, x.id); s.lastChild.append(b); }
    page.append(s); c.replaceChildren(page);
  },
  /** De grandes cases, une par sorte ; en toucher une ouvre son détail. */
  C(jeu, o) {
    const A = lireBetes(jeu, o); if (!A) return;
    const { c, betes, soucis } = A, page = faire('<div class="essentiel-m outils-m betes-m"></div>'), g = faire('<div class="etabli-m"></div>');
    betes.forEach((x, i) => {
      const siens = soucis.filter((s) => s.ids.includes(x.id));
      const b = faire(`<button type="button" class="case-outil${siens.length ? ' mal' : ''}" data-pli="b-${i}" data-seul aria-expanded="false">${trace(TETES[x.sorte] || TETES.sabot)}<b></b><em></em>${jaugeB(x)}</button>`);
      b.querySelector('b').textContent = x.nom; b.querySelector('em').textContent = x.mal ? x.phrase : x.place ? 'Sans abri' : x.seul ? 'Va bien' : x.phrase; lier(b, x.id);
      const p = faire(`<div class="dedans-m cadre-r" id="pli-b-${i}" hidden></div>`); p.append(...siens.map(ligneSouci), ligneBete(x)); g.append(b, p);
    });
    page.append(g); c.replaceChildren(page);
  },
  /** Choisie : « Urgent » tout en haut, seulement ce qui ne peut pas attendre ; puis chaque enclos à part, avec ses gestes à lui. */
  D(jeu, o) {
    const A = lireBetes(jeu, o); if (!A) return;
    const { c, betes, soucis } = A, page = faire('<div class="essentiel-m outils-m betes-m"></div>');
    const lieux = [...new Set(betes.map((b) => b.enclos))].map((e) => { const l = betes.filter((b) => b.enclos === e); return { e, l, sorte: !e ? 'Au piquet' : l.every((b) => VOLAILLE.test(b.sorte)) ? 'Basse-cour' : 'Enclos' }; });
    // Un numéro seulement quand il y en a plusieurs de la même sorte.
    for (const x of lieux) { const pareils = lieux.filter((y) => y.sorte === x.sorte); x.nom = pareils.length > 1 ? `${x.sorte} ${pareils.indexOf(x) + 1}` : x.sorte; }
    const urgent = soucis.filter((s) => s.bouton !== 'Bâtir');
    if (urgent.length) {
      const rangs = urgent.map((q) => { const l = ligneSouci(q); l.querySelector('.doux').textContent = lieux.find((x) => x.e === q.enclos).nom; return l; });
      page.append(aFaire(rangs));
    }
    for (const { e, l, nom } of lieux) {
      const batir = soucis.filter((x) => x.enclos === e && x.bouton === 'Bâtir');
      const s = sectionM(e ? `${nom} : ${l.reduce((a, b) => a + b.n, 0)} bêtes` : nom, [...batir.map(ligneSouci), ...l.map((x) => { const q = soucis.find((y) => y.ids[0] === x.id && y.bouton === 'Soigner'); return ligneBete(x, q && boutonB(q)); })]);
      page.append(s);
    }
    c.replaceChildren(page);
  },
  /** La liste d'aujourd'hui, serrée, ce qui va mal en premier. */
  E(jeu, o) {
    const A = lireBetes(jeu, o); if (!A) return;
    const { c, betes, soucis } = A, page = faire('<div class="essentiel-m outils-m betes-m"></div>');
    const s = sectionM('', [...betes].sort((a, b) => b.mal - a.mal || !!b.place - !!a.place).map((x) => { const q = soucis.find((y) => y.ids.includes(x.id)), l = ligneBete(x, q && boutonB(q)); if (q && !x.mal) { l.classList.add('attention'); l.querySelector('.doux').textContent = q.bouton === 'Bâtir' && VOLAILLE.test(x.sorte) ? 'Dorment dehors' : 'Sans étable'; } return l; }));
    s.firstChild.remove(); page.append(s); c.replaceChildren(page);
  },
};

// ───────── Chasse
/** Lit la page « Chasse » : l'équipement, ce qui aide, et chaque gibier avec l'arme qu'il demande et où il est. */
function lireChasseM(jeu, o) {
  const c = jeu.querySelector('.contenu'), sec = (n) => [...c.querySelectorAll('section')].find((s) => s.querySelector('h2')?.textContent === n), ls = (n) => [...(sec(n)?.querySelectorAll('.ligne-r') || [])];
  if (!sec('Ton équipement')) return null;
  const court = (t) => t.replace(/^Pour faire .*?, il manque /, 'Il manque ').replace(/^(Il faut un \S+) pour faire.*$/, '$1').replace(/\.$/, '');
  const equip = ls('Ton équipement').map((l) => { const b = l.querySelector('.plat-r'), pret = !!l.querySelector('.jauge-r'); return { l, id: l.dataset.l, nom: propre(l.querySelector('b')), pret, dit: court(propre(l.querySelector('p span'))), part: pret ? parseFloat(l.querySelector('.jauge-r i').style.width) : 0, b, i: l.querySelector('.icone') }; });
  const gibier = (l, noble) => { const dit = propre(l.querySelector('p span')), et = propre(l.querySelector('.etat-gibier')), m = /à (\d+) m/.exec(et), faut = /^Il te faut : (.+)$/.exec(dit); return { l, rare: /^Rare/.test(et), id: l.dataset.l, nom: propre(l.querySelector('b')), img: l.querySelector('img'), pret: !faut && !noble, arme: (faut ? faut[1] : dit), loin: m ? +m[1] : null, ou: m ? `à ${m[1]} m` : /automne/.test(et) ? 'dès l’automne' : 'aucun en vue', noble, va: o.D.depart.accueil }; };
  const tous = ls('Permis à tous').map((l) => gibier(l, false)), nobles = ls('Avec un titre').map((l) => gibier(l, true));
  const aide = ls('Ce qui aide'); for (const l of aide) { const s = l.querySelector('p span'); s.textContent = court(propre(s)).replace(/^Aucun\. En Agir, tiens le doigt sur l’herbe.*/, 'Aucun. En Agir, tiens le doigt sur l’herbe'); }
  return { c, equip, tous, nobles, aide };
}
const caseGibier = (g, sous) => { const b = faire(`<button type="button" class="res-m gibier-m${g.pret ? '' : ' pas-pret'}"><span><b></b><em></em></span></button>`); if (g.img) b.prepend(g.img); b.querySelector('b').textContent = g.nom; b.querySelector('em').textContent = sous || g.ou; if (g.rare) b.dataset.rare = ''; b.dataset.va = g.va; b.setAttribute('aria-label', `${g.nom}, ${g.ou}. ${g.pret ? 'Avec' : 'Il te faut'} : ${g.arme}. Voir sur la carte`); lier(b, g.id); return b; };
const grilleG = (titre, l, sous) => { const s = faire('<section><h2></h2><div class="grille-m"></div></section>'); s.firstChild.textContent = titre; s.lastChild.append(...l.map((g) => caseGibier(g, sous?.(g)))); return s; };
const ligneArme = (e) => { const l = faire(`<div class="ligne-r"><div class="texte-r"><p><b></b><span class="doux"></span></p>${e.pret ? `<span class="jauge-r"><i style="width:${e.part}%"></i></span>` : ''}</div></div>`); l.prepend(e.i.cloneNode(true)); l.querySelector('b').textContent = e.nom; l.querySelector('.doux').textContent = e.pret ? 'Prêt' : e.dit; lier(l, e.id); if (!e.pret) { const b = faire('<button type="button" class="regler-m">Faire</button>'); b.dataset.rester = `${e.dit} : tu ne peux pas encore le faire.`; b.classList.add('pas-encore'); l.append(b); } return l; };
const armeDe = (equip, nom) => equip.find((e) => e.nom === nom || e.nom.split(' ').slice(0, nom.split(' ').length).join(' ') === nom);
const parDistance = (a, b) => (a.loin ?? 9e9) - (b.loin ?? 9e9);
/** Ce qui sert moins souvent, replié en bas. */
const resteChasse = (A, avecArmes) => { const s = faire('<section><h2>Le reste</h2><div class="cadre-r plis-m"></div></section>'), n = A.equip.filter((e) => e.pret).length, z = s.lastChild; if (avecArmes) z.append(pli('armes', 'Ton équipement', `${n} sur ${A.equip.length}`, A.equip.map(ligneArme), ['armes'])); const g = faire('<div class="grille-m"></div>'); g.append(...A.nobles.map((x) => caseGibier(x, x.arme.split(',')[0]))); z.append(pli('aide', 'Chien et collets', '', A.aide, ['aide'])); if (A.nobles.length) z.append(pli('nobles', 'Gros gibier', 'dès Écuyer, niveau 21', [g], ['nobles'])); return s; };
const pageChasse = () => faire('<div class="essentiel-m outils-m chasse-m"></div>');
/** Avant le titre : une rangée repliée, juste sous le gibier. */
const grosGibier = (A) => { if (!A.nobles.length) return []; const s = faire('<section class="suite-m"><div class="cadre-r plis-m"></div></section>'), g = faire('<div class="grille-m"></div>'); g.append(...A.nobles.map((x) => caseGibier(x, `il faut : ${x.arme.split(',')[0].toLowerCase()}`))); s.firstChild.append(pli('nobles', 'Gros gibier', 'dès Écuyer, niveau 21', [g], ['nobles'])); return [s]; };
function chasseEnCases(A) {
  const { c, equip, tous } = A, page = pageChasse(), r = faire('<div class="ceinture-m armes-m"></div>');
  const dessous = equip.map((e, i) => { const b = faire(`<button type="button" class="${e.pret ? '' : 'absente'}" data-pli="a-${i}" data-seul aria-expanded="false"><em></em></button>`); b.prepend(e.i.cloneNode(true)); b.querySelector('em').textContent = e.nom.replace(/ (à oiseaux|de chasse|de fer|ferré)$/, ''); lier(b, e.id); r.append(b); const p = faire(`<div class="dedans-m cadre-r" id="pli-a-${i}" hidden></div>`); p.append(ligneArme(e)); return p; });
  page.append(r, ...dessous, grilleG('Gibier', [...tous].sort((a, b) => b.pret - a.pret || parDistance(a, b)), (g) => (g.pret ? g.ou : `il faut : ${g.arme.split(',')[0].toLowerCase()}`)), ...grosGibier(A), sectionM('Ce qui aide', A.aide)); c.replaceChildren(page);
}
window.VARIANTES['Royaume · Chasse'] = {
  /** Ce que tu peux chasser maintenant, le plus près d'abord ; puis ce qu'il te manque, arme par arme. */
  B(jeu, o) {
    const A = lireChasseM(jeu, o); if (!A) return;
    const { c, equip, tous } = A, page = pageChasse(), oui = tous.filter((g) => g.pret).sort(parDistance), non = tous.filter((g) => !g.pret);
    page.append(oui.length ? grilleG(`Tu peux chasser (${oui.length})`, oui) : faire('<p class="rien-m">Tu n’as pas encore d’arme : fais-en une.</p>'));
    const armes = [...new Set(non.map((g) => g.arme))].map((nom) => {
      const e = armeDe(equip, nom), l = non.filter((g) => g.arme === nom), x = faire('<div class="ligne-r attention-douce"><p><b></b><span class="doux"></span></p></div>');
      if (e) x.prepend(e.i.cloneNode(true)); else x.prepend(faire(trace(TETES.sabot)));
      x.querySelector('b').textContent = `${e ? e.nom : nom} : ${enListe(l.map((g) => g.nom.toLowerCase()))}`; x.querySelector('.doux').textContent = e ? e.dit : 'Quatre bûches et trois heures'; lier(x, ...l.map((g) => g.id), e?.id || '');
      if (e) { const b = faire('<button type="button" class="regler-m pas-encore">Faire</button>'); b.dataset.rester = `${e.dit} : tu ne peux pas encore le faire.`; x.append(b); } return x;
    });
    if (armes.length) page.append(sectionM('Il te manque', armes));
    page.append(resteChasse(A, true)); c.replaceChildren(page);
  },
  /** Tout le gibier en cases ; la rangée du haut montre tes armes. */
  C(jeu, o) { const A = lireChasseM(jeu, o); if (A) chasseEnCases(A); },
  /** Exemple : le même joueur devenu Écuyer, avec un arc long. Le gros gibier rejoint les autres cases. */
  G(jeu, o) {
    const A = lireChasseM(jeu, o); if (!A) return;
    for (const e of A.equip) if (e.nom === 'Arc long') Object.assign(e, { pret: true, part: 100 });
    for (const g of A.nobles) Object.assign(g, { noble: false, pret: g.arme === 'Arc long' });
    A.tous.push(...A.nobles.splice(0)); chasseEnCases(A);
  },
  /** Par arme : chaque arme avec le gibier qu'elle permet. */
  D(jeu, o) {
    const A = lireChasseM(jeu, o); if (!A) return;
    const { c, equip, tous, nobles, aide } = A, page = pageChasse(), groupes = new Map();
    for (const g of [...tous, ...nobles]) { const k = g.arme.split(',')[0]; groupes.set(k, [...(groupes.get(k) || []), g]); }
    const noms = [...groupes.keys()].sort((a, b) => groupes.get(a)[0].noble - groupes.get(b)[0].noble || groupes.get(b)[0].pret - groupes.get(a)[0].pret);
    for (const k of noms) {
      const e = armeDe(equip, k), l = groupes.get(k), noble = l[0].noble, s = faire('<section><div class="cadre-r arme-groupe"></div></section>'), z = s.lastChild;
      const tete = e ? ligneArme(e) : faire(`<div class="ligne-r">${trace(TETES.sabot)}<p><b></b><span class="doux"></span></p></div>`);
      if (!e) { tete.querySelector('b').textContent = k; tete.querySelector('.doux').textContent = k === 'Affût' ? 'Quatre bûches et trois heures' : 'Un forgeron, et le niveau 17'; }
      if (noble) { tete.querySelector('.doux').textContent += '. Pour les nobles, dès Écuyer'; z.classList.add('noble-m'); }
      const g = faire('<div class="grille-m"></div>'); g.append(...l.sort(parDistance).map((x) => caseGibier(x))); z.append(tete, g); page.append(s);
    }
    const reste = equip.filter((e) => !noms.some((k) => armeDe(equip, k) === e)).map(ligneArme);
    page.append(sectionM('Ce qui aide', [...reste, ...aide])); c.replaceChildren(page);
  },
  /** La même page qu'aujourd'hui, serrée : le gibier d'abord, l'équipement ensuite. */
  E(jeu, o) {
    const A = lireChasseM(jeu, o); if (!A) return;
    const { c, equip, tous, nobles, aide } = A, page = pageChasse();
    const ligne = (g) => { const l = faire('<div class="ligne-r"><p><b></b><span class="doux"></span></p></div>'); l.prepend(g.img); l.querySelector('b').textContent = `${g.nom}, ${g.ou}`; l.querySelector('.doux').textContent = g.pret ? g.arme : `Il te faut : ${g.arme}`; if (!g.pret) l.classList.add('pas-pret'); const b = g.l.querySelector('.plat-r'); if (b) { b.classList.add('regler-m', 'discret'); l.append(b); } lier(l, g.id); return l; };
    page.append(sectionM('Permis à tous', [...tous].sort((a, b) => b.pret - a.pret || parDistance(a, b)).map(ligne)), sectionM('Ton équipement', equip.map(ligneArme)), sectionM('Ce qui aide', aide), sectionM('Dès Écuyer, niveau 21', nobles.map(ligne))); c.replaceChildren(page);
  },
};

/** Lit la page « Maisons » : chaque logement, son toit, ses lits ; puis les lieux communs et la zone. */
function lireMaisonsM(jeu, o) {
  const c = jeu.querySelector('.contenu'), n = [...(c?.querySelectorAll('.resume-r.deux > div > b') || [])].map((b) => +propre(b)); if (n.length < 2) return null;
  const [cadre] = c.querySelectorAll('.une-r > .cadre-r'), commun = [...c.querySelectorAll('.une-r > section .ligne-r')];
  const part = (l) => { const i = l.querySelector('.jauge-r i'); return i ? parseFloat(i.style.width) || 0 : null; };
  const maisons = [...(cadre?.querySelectorAll('.ligne-r') || [])].map((l) => {
    const nom = propre(l.querySelector('b')), detail = propre(l.querySelector('p .doux')), t = propre(l.querySelector('.toit-r p')), chantier = /^En chantier/.test(detail), etat = part(l), lits = +(/^(\d+) (lit|place)/.exec(detail)?.[1] || 0);
    const abri = /dort mal/.test(detail), demande = /réparation est demandée/.test(t), mal = !chantier && !!t && etat <= 45;
    const toit = !t ? '' : demande ? 'Toit : réparation demandée' : /brûlé/.test(t) ? 'Toit brûlé' : /tempête/.test(t) ? 'Toit abîmé par la tempête' : etat < 25 ? 'Toit troué' : etat <= 45 ? 'Toit qui vieillit' : 'Bon toit';
    return { id: l.dataset.l, nom, court: nom.replace(/^Hutte de branches$/, 'Hutte'), etat, lits, chantier, abri, demande, mal, toit, repare: !!l.querySelector('.toit-r button'), dit: chantier ? majuscule(detail.replace(/^En chantier : /, '')) : abri ? `${lits} place${lits > 1 ? 's' : ''}, on y dort mal` : lits ? `${lits} lit${lits > 1 ? 's' : ''}` : 'Aucun lit', va: o.D.depart.accueil };
  });
  const lieux = commun.filter((l) => !/zone/i.test(propre(l.querySelector('b')))).map((l) => { const d = propre(l.querySelector('p span')), f = /^(\d+) familles?/.exec(d), g = /Au tour des (.+?) de/.exec(d); return { id: l.dataset.l, zone: l.dataset.zone, nom: propre(l.querySelector('b')), i: l.querySelector('.icone'), panne: /^En panne/.test(d), etat: part(l), dit: /^En panne/.test(d) ? 'En panne' : [f && f[0], g && `au tour des ${g[1]}`].filter(Boolean).join(', ') || 'Aucune famille assez près', va: o.D.depart.accueil }; });
  const zones = commun.filter((l) => /zone/i.test(propre(l.querySelector('b')))).map((l, i, t) => ({ id: l.dataset.l, nom: t.length > 1 ? `Zone commune ${i + 1}` : 'Zone commune', dit: propre(l.querySelector('p span')), i: l.querySelector('.icone'), va: o.D.depart.accueil, dedans: lieux.filter((x) => +x.zone === i + 1) }));
  // Un numéro seulement pour deux pareils dans la même zone ; ceux en panne d'abord.
  for (const z of zones) { const memes = z.dedans.map((l) => l.nom); z.dedans.forEach((l, i) => { l.ou = z.nom; if (memes.filter((x) => x === memes[i]).length > 1) l.nom = `${majuscule(sansArticle(memes[i].toLowerCase()))} ${memes.slice(0, i + 1).filter((x) => x === memes[i]).length}`; }); z.dedans.sort((a, b) => b.panne - a.panne); }
  return { c, habitants: n[0], lits: n[1], sans: Math.max(0, n[0] - n[1]), maisons, lieux, zones, meubler: o.D.depart.meubler };
}
const pageMaisons = () => faire('<div class="essentiel-m outils-m maisons-m"></div>');
const TOIT_M = 'M3.500 11.500L12 4l8.500 7.500M6 10v10h12V10M10 20v-5h4v5', LIT_M = TRACES.dormir;
const boutonM = (texte, x, discret) => { const b = faire('<button type="button" class="regler-m"></button>'); b.textContent = texte; if (discret) b.classList.add('discret'); if (x.va) { b.dataset.va = x.va; if (x.dit) b.dataset.dit = x.dit; } else b.dataset.rester = x.reste; return b; };
const rangM = (i, titre, suite, bouton, ids, mal, etat, chantier) => { const l = faire(`<div class="ligne-r${mal ? ' attention' : ''}"><div class="texte-r"><p><b></b><span class="doux"></span></p></div></div>`); l.prepend(typeof i === 'string' ? faire(trace(i)) : i.cloneNode(true)); l.querySelector('b').textContent = titre; const d = l.querySelector('.doux'); if (suite) d.textContent = suite; else d.remove(); if (etat != null) l.lastChild.append(barreM(etat, chantier)); if (bouton) l.append(bouton); lier(l, ...ids); return l; };
const barreM = (e, chantier) => { const j = faire('<span class="jauge-r"><i></i></span>'); if (chantier) j.classList.add('fait'); else if (e < 25) j.classList.add('mal'); else if (e <= 45) j.classList.add('gene'); j.firstChild.style.width = e + '%'; return j; };
const reparerM = (x) => boutonM('Réparer', { reste: `${x.nom} : ton personnage va s’en occuper.` });
/** Ce qu'il y a à faire : un lit qui manque, un toit abîmé, un lieu commun en panne. */
const aFaireM = (A) => [
  ...(A.sans ? [(() => { const v = A.maisons.find((m) => !m.lits && !m.chantier); return rangM(LIT_M, `${A.sans} habitant${A.sans > 1 ? 's' : ''} sans lit`, v ? `Place libre dans ${v.nom}` : 'Pose un lit de plus', boutonM('Poser', { va: A.meubler, dit: 'Les lits sont dans Dormir.' }), ['habite-0', 'habite-1', ...(v ? [v.id] : [])], true); })()] : []),
  ...A.maisons.filter((m) => m.mal && m.repare).map((m) => rangM(TOIT_M, m.toit, m.nom, reparerM(m), [m.id], true)),
  ...A.lieux.filter((l) => l.panne).map((l) => rangM(l.i, `${l.nom} est en panne`, l.ou || 'Quatre bûches et quatre pierres', boutonM('Réparer', { reste: `${l.nom} est remis en état.` }), [l.id], true)),
];
const urgentM = (A) => { const l = aFaireM(A); return l.length ? [aFaire(l)] : []; };
const PLACE_M = 'M12 21s-6-6-6-11a6 6 0 0 1 12 0c0 5-6 11-6 11zM12 7.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5z';
/** Une section par zone commune, avec ce qu'elle contient ; son terrain en dernière ligne. */
const communsM = (A, dejaDit) => (A.zones.length ? A.zones.map((z) => sectionM(z.nom, [
  ...(z.dedans.length ? z.dedans.map((l) => rangM(l.i, l.nom, l.dit, l.panne && !dejaDit ? boutonM('Réparer', { reste: `${l.nom} est remis en état.` }) : boutonM('Voir', { va: l.va, dit: l.nom }, true), [l.id], l.panne, l.panne ? null : l.etat)) : [rangM(TOIT_M, 'Rien encore', 'Bâtis-y un puits, un four ou un fumoir', boutonM('Bâtir', { reste: 'Construire, Jardin.' }), [])]),
  (() => { const l = rangM(z.i, 'Le terrain', z.dit, boutonM('Retirer', { reste: `${z.nom} : elle est retirée.` }, true), [z.id]); l.append(boutonM('Voir', { va: z.va, dit: z.nom }, true)); return l; })(),
])) : [sectionM('Lieux communs', [rangM(PLACE_M, 'Aucun pour le moment', 'Un puits ou un four pour toutes les familles', boutonM('Tracer', { va: null, reste: 'Construire, Terrain, Commun.' }), [])])]);
const litsM = (A) => { if (!A.sans) return []; const s = sectionM('', aFaireM(A).slice(0, 1), true); s.firstChild.remove(); return [s]; };
const titreM = (A) => `Maisons : ${A.lits} lit${A.lits > 1 ? 's' : ''} pour ${A.habitants}`;
/** Une petite maison dessinée : le toit dit son état, les fenêtres allumées sont les lits prêts. */
const dessinMaison = (m) => {
  const paille = m.etat != null && !m.chantier && m.etat < 25 ? '#8f3423' : m.mal ? '#c08a3c' : '#a9823f', trou = !m.chantier && m.etat != null && m.etat < 25, lits = Array.from({ length: Math.min(4, m.lits) }, (_, i) => `<rect x="${32 - Math.min(4, m.lits) * 6 + i * 12 + 2}" y="31" width="8" height="8" rx="1" fill="#f0b93f" stroke="#2a1a16" stroke-width="1.2"/>`).join('');
  if (m.abri) return '<svg viewBox="0 0 64 52" class="dessin-m" aria-hidden="true"><path d="M8 47L32 9l24 38z" fill="#7f8a4a" stroke="#2a1a16" stroke-width="1.8" stroke-linejoin="round"/><path d="M26 47l6-15 6 15z" fill="#2a1a16"/><path d="M29 7l6 9M35 7l-6 9M20 38l6-9M44 38l-6-9" stroke="#2a1a16" stroke-width="1.4" stroke-linecap="round"/></svg>';
  if (m.chantier) return '<svg viewBox="0 0 64 52" class="dessin-m" aria-hidden="true"><path d="M12 47V34h40v13z" fill="#d9c08c" stroke="#2a1a16" stroke-width="1.8"/><path d="M12 34V22M52 34V22M8 24L32 8l24 16" fill="none" stroke="#2a1a16" stroke-width="1.6" stroke-dasharray="3 3"/><path d="M12 40h40M22 34v6M36 34v6M29 40v7M44 40v7" stroke="#2a1a16" stroke-width="1"/></svg>';
  return `<svg viewBox="0 0 64 52" class="dessin-m" aria-hidden="true"><path d="M12 24h40v23H12z" fill="#ead5a2" stroke="#2a1a16" stroke-width="1.8"/><path d="M5 27L18 7h28l13 20z" fill="${paille}" stroke="#2a1a16" stroke-width="1.8" stroke-linejoin="round"/>${trou ? '<path d="M24 13l7-2 5 6-4 6-8-2z" fill="#2a1a16"/><path d="M44 17l4 1 1 5-5-1z" fill="#2a1a16"/>' : '<path d="M19 12l-4 10M27 11l-2 12M36 11l2 12M44 12l5 10" stroke="#2a1a16" stroke-width=".9" opacity=".55"/>'}${lits || '<path d="M27 47V34h10v13z" fill="#6b4a2c" stroke="#2a1a16" stroke-width="1.4"/>'}</svg>`;
};
const gesteMaison = (m) => (m.mal && m.repare ? reparerM(m) : !m.lits && !m.chantier ? boutonM('Meubler', { va: m.meubler, dit: 'Les lits sont dans Dormir.' }) : boutonM('Voir', { va: m.va, dit: m.nom }, true));
const ligneMaison = (m, simple) => rangM(TOIT_M, m.nom, m.chantier ? m.dit : [m.dit, m.toit && m.toit !== 'Bon toit' ? m.toit.replace(/^T/, 't') : ''].filter(Boolean).join(', '), simple ? boutonM('Voir', { va: m.va, dit: m.nom }, true) : gesteMaison(m), [m.id], !simple && (m.mal && m.repare || !m.lits && !m.chantier), m.etat, m.chantier);
window.VARIANTES['Royaume · Maisons'] = {
  /** Ce qui est à faire, replié comme « Urgent » ; puis les maisons en petites cases, et les lieux communs. */
  B(jeu, o) {
    const A = lireMaisonsM(jeu, o); if (!A) return;
    const page = pageMaisons(), s = faire('<section><h2></h2><div class="grille-m deux-m"></div></section>'); s.firstChild.textContent = titreM(A); lier(s.firstChild, 'habite-0', 'habite-1');
    for (const m of A.maisons) { const b = faire(`<button type="button" class="res-m case-maison"><span><b></b><em></em></span></button>`); b.prepend(faire(trace(TOIT_M))); b.querySelector('b').textContent = m.court; b.querySelector('em').textContent = m.chantier ? m.dit : m.abri ? 'On y dort mal' : m.dit; if (m.etat != null) b.lastChild.append(barreM(m.etat, m.chantier)); b.dataset.va = m.va; b.dataset.dit = m.nom; b.setAttribute('aria-label', `${m.nom}, ${m.dit}${m.toit ? ', ' + m.toit : ''}. Voir sur la carte`); lier(b, m.id); s.lastChild.append(b); }
    page.append(...urgentM(A), s, ...communsM(A, true)); A.c.replaceChildren(page);
  },
  /** Le village dessiné : le toit montre son état, une fenêtre allumée par lit. Toucher une maison ouvre sa ligne dessous. */
  C(jeu, o) {
    const A = lireMaisonsM(jeu, o); if (!A) return;
    const page = pageMaisons(), s = faire('<section><h2></h2><div class="grille-m rue-m"></div></section>'), g = s.lastChild; s.firstChild.textContent = titreM(A); lier(s.firstChild, 'habite-0', 'habite-1');
    A.maisons.forEach((m, i) => { m.meubler = A.meubler; const b = faire(`<button type="button" class="res-m maison-dessin" data-pli="h-${i}" data-seul aria-expanded="false">${dessinMaison(m)}<b></b><em></em></button>`); if (m.mal && m.repare || !m.lits && !m.chantier) b.append(faire('<i class="point-m"></i>')); b.querySelector('b').textContent = m.court; b.querySelector('em').textContent = m.chantier ? 'En chantier' : m.abri ? '1 place' : m.dit; lier(b, m.id); const p = faire(`<div class="dedans-m cadre-r" id="pli-h-${i}" hidden></div>`); p.append(ligneMaison(m)); g.append(b, p); });
    page.append(...litsM(A), s, ...communsM(A)); A.c.replaceChildren(page);
  },
  /** Une ligne par maison, avec le seul bouton utile ; « À faire » tout en haut, replié. */
  D(jeu, o) {
    const A = lireMaisonsM(jeu, o); if (!A) return;
    const page = pageMaisons(); for (const m of A.maisons) m.meubler = A.meubler;
    const poids = (m) => (m.mal && m.repare || !m.lits && !m.chantier ? 0 : 1), s = sectionM(titreM(A), [...A.maisons].sort((a, b) => poids(a) - poids(b)).map((m) => ligneMaison(m))); lier(s.firstChild, 'habite-0', 'habite-1');
    page.append(...urgentM(A), s, ...communsM(A)); A.c.replaceChildren(page);
  },
  /** Par besoin : les lits, les toits, les chantiers, chacun sa section. */
  E(jeu, o) {
    const A = lireMaisonsM(jeu, o); if (!A) return;
    const page = pageMaisons(), v = A.maisons.find((m) => !m.lits && !m.chantier), manque = A.sans ? [rangM(LIT_M, `Il manque ${A.sans} lit${A.sans > 1 ? 's' : ''}`, v ? `Place libre dans ${v.nom}` : '', boutonM('Poser', { va: A.meubler, dit: 'Les lits sont dans Dormir.' }), ['habite-0', 'habite-1'], true)] : [];
    const puces = faire('<div class="puces-m"></div>'); for (const m of A.maisons.filter((x) => !x.chantier)) { const b = faire('<button type="button" class="puce-m"><b></b> <span></span></button>'); b.querySelector('b').textContent = m.lits; b.querySelector('span').textContent = m.court; b.dataset.va = m.va; b.dataset.dit = m.nom; lier(b, m.id); puces.append(b); }
    const lits = sectionM(`Lits : ${A.lits} pour ${A.habitants}`, [...manque, puces]); lier(lits.firstChild, 'habite-0', 'habite-1');
    const toits = A.maisons.filter((m) => m.toit).sort((a, b) => a.etat - b.etat);
    page.append(lits, sectionM('Toits', toits.map((m) => rangM(TOIT_M, m.nom, m.toit, m.mal && m.repare ? reparerM(m) : boutonM('Voir', { va: m.va, dit: m.nom }, true), [m.id], m.mal && m.repare, m.etat))));
    const ch = A.maisons.filter((m) => m.chantier); if (ch.length) page.append(sectionM('En chantier', ch.map((m) => ligneMaison(m, true))));
    page.append(...communsM(A)); A.c.replaceChildren(page);
  },
};

/** Lit la page « Ouvriers » : chacun de mes gens, qui se présente, le babillard, ceux de passage. */
function lireGensM(jeu, o) {
  const c = jeu.querySelector('.contenu'); if (!c || c.querySelector('.ecran-r') || !c.querySelector('.personne-r')) return null;
  const sec = (t) => [...c.querySelectorAll('section')].filter((s) => propre(s.querySelector('h2')).startsWith(t));
  const bouton = (b, texte, classe) => { if (!b) return null; b.className = `regler-m ${classe || 'discret'}`; if (!b.hasAttribute('aria-label')) b.setAttribute('aria-label', propre(b)); b.textContent = texte; return b; };
  const gens = [...c.querySelectorAll('.personne-r:not(.candidat-r)')].map((a) => {
    const nom = propre(a.querySelector('b')), plainte = propre(a.querySelector('.manque-r')), dl = {};
    for (const t of a.querySelectorAll('dt')) { const d = t.nextElementSibling; dl[propre(t)] = d.querySelector('li') ? [...d.querySelectorAll('li')].map(propre).join(', puis ').replace(/, puis (.)/g, (_, x) => ', puis ' + x.toLowerCase()) : propre(d).replace(/\.$/, ''); }
    const du = /Tu lui dois (.+? pièces?)/.exec(dl.Salaire || '')?.[1], part = /ou (il|elle) partira dans (\d+) (jours?)/.exec(plainte), de = (q) => a.querySelector(`[data-cle^="${q}/"]`);
    const mal = /dort dehors/.test(plainte) ? 'Dort dehors' : /pas payée?/.test(plainte) ? (/payée/.test(plainte) ? 'Pas payée' : 'Pas payé') : /a faim/.test(plainte) ? 'A faim' : /trop froid/.test(plainte) ? 'A trop froid' : /à bout/.test(plainte) ? 'À bout de forces' : '';
    return { id: a.dataset.l, nom, img: a.querySelector('.portrait'), metier: propre(a.querySelector('p .doux')), fait: propre(a.querySelector('.fait-r span')), jauges: a.querySelector('.jauges-r'), dl, du, mal, part: part && `${majuscule(part[1])} partira dans ${part[2]} ${part[3]}`,
      boutons: [bouton(de('travaux'), 'Travaux'), bouton(de('payer'), 'Payer', 'fort'), bouton(de('salaire'), 'Salaire'), bouton(de('renvoyer'), 'Renvoyer'), bouton(a.querySelector('.voir'), 'Voir')].filter(Boolean) };
  });
  const t = [...c.querySelectorAll('.resume-r b')].map(propre), accueil = c.querySelector('.accueil-r');
  return { c, gens, n: +t[0] || 0, jour: t[1] || '0', candidats: [...c.querySelectorAll('.candidat-r')], accueil: propre(accueil), panneaux: sec('Babillard'), passage: sec('De passage')[0], dormir: Object.entries(o.D.ecrans).find(([, e]) => e.nom === 'meubler › Dormir')?.[0] || o.D.depart.meubler, carte: o.D.depart.accueil, bouton };
}
const ligneG = (img, titre, suite, b, ids, mal) => { const l = faire(`<div class="ligne-r${mal ? ' attention' : ''}"><p><b></b><span class="doux"></span></p></div>`); if (img) l.prepend(img.cloneNode(true)); l.querySelector('b').textContent = titre; l.querySelector('.doux').textContent = suite; if (b) l.append(b); lier(l, ...ids); return l; };
/** Ceux qui se plaignent : un même souci, une seule ligne. */
const plaintesM = (A) => {
  const dehors = A.gens.filter((g) => g.mal === 'Dort dehors'), l = [], loger = () => boutonM('Loger', { va: A.dormir, dit: 'Un lit sous un toit, ou une hutte.' });
  if (dehors.length > 1) l.push(ligneG(dehors[0].img, `${dehors.length} ouvriers dorment dehors`, dehors[0].part.replace(/^(Il|Elle) partira/, 'Ils partiront'), loger(), dehors.map((g) => g.id), true));
  for (const g of A.gens) if (g.mal && !(g.mal === 'Dort dehors' && dehors.length > 1)) l.push(ligneG(g.img, `${g.nom} ${g.mal === 'Dort dehors' ? 'dort dehors' : /payé/.test(g.mal) ? 'n’est ' + g.mal.toLowerCase() : g.mal === 'À bout de forces' ? 'est à bout de forces' : g.mal.toLowerCase()}`, g.du ? `Tu lui dois ${g.du}` : g.part, g.mal === 'Dort dehors' ? loger() : g.du ? boutonM('Payer', { reste: `${g.nom} est payé.` }) : boutonM('Voir', { va: A.carte, dit: g.nom }), [g.id], true));
  return l.length ? [aFaire(l)] : [];
};
/** Qui se présente : son salaire et « Engager » sur deux lignes. */
const candidatsM = (A) => (A.candidats.length ? [sectionM(A.candidats.length > 1 ? 'Ils cherchent du travail' : 'Cherche du travail', A.candidats.map((a) => {
  const metier = propre(a.querySelector('p .doux')).split('.')[0], habituel = A.bouton(a.querySelector('.lien-r'), `Habituel : ${/(\d+) pièces/.exec(propre(a.querySelector('.lien-r')))?.[1] || ''}`), x = faire('<div class="candidat-m"></div>'), r = faire('<div class="offre-m"></div>');
  x.append(ligneG(a.querySelector('.portrait'), `${propre(a.querySelector('b'))}, ${metier.toLowerCase()}`, 'Son salaire, en pièces par jour :', A.bouton(a.querySelector('[data-cle^="engager/"]'), 'Engager', 'fort'), []));
  r.append(a.querySelector('.compteur-r')); if (habituel) r.append(habituel); r.append(A.bouton(a.querySelector('.voir'), 'Voir')); x.append(r); lier(x, a.dataset.l); return x;
}))] : []);
const accueilM = (A) => (!A.accueil || A.candidats.length ? [] : [ligneG(faire(trace('M12 5v14M5 12h14')), 'Engager quelqu’un', /pose un lit/.test(A.accueil) ? 'Il faut un lit de plus' : A.accueil, /pose un lit/.test(A.accueil) ? boutonM('Poser', { va: A.dormir, dit: 'Un lit sous un toit, ou une hutte.' }, true) : null, ['accueil'])]);
/** Le babillard et ceux de passage, repliés en bas. */
const resteGens = (A) => {
  const s = faire('<section><h2>Le reste</h2><div class="cadre-r plis-m"></div></section>'), z = s.lastChild;
  A.panneaux.forEach((p, i) => {
    const avis = [...p.querySelectorAll('.papier-r')], nouvel = p.querySelector('[data-cle^="avis/"]'), dedans = avis.map((a) => { const [quand, qui] = [...a.querySelectorAll('span')].map(propre); return ligneG(null, propre(a.querySelector('b')), `${quand} : ${qui.replace(/^P(ersonne)/, 'p$1')}`, A.bouton(a.querySelector('.oter-r'), 'Retirer'), []); });
    if (nouvel) dedans.push(ligneG(null, avis.length ? 'Un autre travail ?' : 'Aucun avis', 'Tes gens lisent le panneau', A.bouton(nouvel, 'Écrire', ''), [])); else dedans.push(ligneG(null, 'Pas encore de babillard', 'Tes gens y liront les travaux à faire', boutonM('Poser', { va: null, reste: 'Construire, Jardin.' }), []));
    const vp = p.querySelector('.titre-r .voir'); if (vp) dedans.at(-1).append(A.bouton(vp, 'Voir'));
    const tient = p.querySelector('.choix-r'); if (tient) { const t = faire('<div class="tient-m"><span class="doux">Qui le tient ?</span></div>'); t.append(tient); dedans.push(t); }
    z.append(pli('babillard-' + i, propre(p.querySelector('h2')), nouvel ? (avis.length ? `${avis.length} avis` : 'Aucun avis') : 'À poser', dedans, ['babillard']));
  });
  if (A.passage) { const l = [...A.passage.querySelectorAll('.ligne-r')]; z.append(pli('passage', 'De passage', String(l.length), l, ['passage'])); }
  return s;
};
const faitG = (g) => g.mal || g.fait;
/** La fiche d'une personne : ses six jauges, son contrat, ses boutons. */
const ficheG = (g, sansFait) => {
  const x = faire('<div class="fiche-m"></div>'); if (!sansFait) { const f = faire('<p class="doux"></p>'); f.textContent = g.fait + (g.part ? `. ${g.part}` : ''); x.append(f); }
  x.append(g.jauges);
  const e = Object.entries(g.dl); if (e.length) { const d = faire('<dl class="contrat-m"></dl>'); for (const [k, t] of e) { const a = document.createElement('dt'), b = document.createElement('dd'); a.textContent = k; b.textContent = t; d.append(a, b); } x.append(d); }
  const r = faire('<div class="gestes-m"></div>'); r.append(...g.boutons); x.append(r); return x;
};
const titreGens = (A) => `Au travail${+A.jour.replace(/\s/g, '') ? ` : ${A.jour} pièces par jour` : ''}`;
const pageGens = () => faire('<div class="essentiel-m gens-m"></div>');
/** Trop loin pour s'entendre : on le dit, avec le bouton qui y mène. */
const loinM = (bouton, nom) => { const l = ligneG(null, 'Trop loin pour t’entendre', `Va d’abord voir ${nom}`, bouton, [], true); return l; };
/** Les pages intérieures : ses travaux, son salaire, le renvoyer, un nouvel avis. Serrées, sans « De passage ». */
const interieurGens = (jeu) => {
  const c = jeu.querySelector('.contenu'), e = c?.querySelector('.ecran-r'), titre = propre(e?.querySelector('h2')); if (!titre) return false;
  const page = faire('<div class="essentiel-m gens-m dedans-page"></div>'), retour = e.querySelector('.retour-r'), de = (q) => e.querySelector(q), nom = /(?:de|Renvoyer) (.+?)(?: \?)?$/.exec(titre)?.[1] || '';
  retour.className = 'retour-r titre-int'; retour.setAttribute('aria-label', `${titre}. Revenir à Mes gens`); retour.querySelector('span:last-child').textContent = titre.replace(/^Les travaux/, 'Travaux').replace(/^Le salaire/, 'Salaire'); page.append(retour);
  const petit = (b, texte, classe) => { if (!b) return null; b.className = `regler-m ${classe || 'discret'}${b.disabled ? ' pas-encore' : ''}`; if (!b.hasAttribute('aria-label')) b.setAttribute('aria-label', propre(b)); b.textContent = texte; return b; };
  const loin = de('[data-cle^="rejoindre/"]'), final = de('.principal'), reglage = (t, x) => { const l = faire('<div class="reglage-m"><b></b></div>'); l.firstChild.textContent = t; l.append(x); return l; };
  const groupe = (q) => de(`[data-cle="${q}/0"]`)?.closest('.choix-r');
  const puces = (x) => { x.classList.add('puces-serrees'); return x; };
  const precis = de('.precis-r');
  if (/travaux/.test(titre)) {
    const l = [...e.querySelectorAll('.liste-r > li')].map((li) => { const x = ligneG(null, propre(li.querySelector('p b')), propre(li.querySelector('.ou-r .doux')), null, []); x.prepend(li.querySelector('.rang-r')); const [coin, partout] = li.querySelectorAll('.lien-r'); x.append(petit(coin, 'Coin')); if (partout) x.append(petit(partout, 'Partout')); x.append(...li.querySelectorAll('.petit-r')); x.classList.add('ordre-m'); return x; });
    page.append(sectionM('Dans l’ordre, chaque jour', l.length ? l : [ligneG(null, 'Rien de prévu', 'Il prend ce qu’il y a à faire', null, [])]));
    const a = sectionM('Ajouter', [puces(de('.puces-r')), precis]); page.append(a);
    const fin = groupe('autonome'), f = sectionM('Quand c’est fini', [fin, de('.case-file')].filter(Boolean)); page.append(f);
    const note = de('.note-r'); if (note) { note.textContent = 'Trop loin pour t’entendre : il le saura en te croisant.'; page.append(note); }
    final.classList.add('grand-m'); page.append(final);
  } else if (/salaire/.test(titre)) {
    const combien = propre(de('.salaire-r p b')), x = faire('<div class="paie-m"><p><b></b><span class="doux"></span></p></div>'); x.prepend(de('.compteur-r')); x.querySelector('b').textContent = combien; x.querySelector('.doux').textContent = propre(de('.note-r')).replace(/\.$/, ''); x.append(petit(final, 'Fixer', 'fort'));
    page.append(sectionM('', [x, ...(loin ? [loinM(petit(loin, 'Y aller', 'fort'), nom)] : [])])); page.lastChild.firstChild.remove();
  } else if (/^Renvoyer/.test(titre)) {
    const l = ligneG(null, propre(de('p')).replace(/\.$/, ''), '', null, []); l.querySelector('.doux').remove();
    const g = faire('<div class="gestes-m"></div>'); g.append(petit(de('[data-cle="garder"]'), 'Garder'), petit(final, 'Renvoyer', 'fort')); const x = faire('<div></div>'); x.append(l, g);
    page.append(sectionM('', [x, ...(loin ? [loinM(petit(loin, 'Y aller', 'fort'), nom)] : [])])); page.lastChild.firstChild.remove();
  } else {
    page.append(sectionM('Quel travail ?', [puces(de('.puces-r')), precis]));
    const ou = [...e.querySelectorAll('.champ-r')].at(-1), liens = [...ou.querySelectorAll('.lien-r')], o = ligneG(null, 'Où', propre(ou.querySelector('.ou-r span')), null, []); o.append(petit(liens[0], 'Coin')); if (liens[1]) o.append(petit(liens[1], 'Partout'));
    page.append(sectionM('Comment ?', [reglage('Combien de fois', groupe('permanent')), reglage('Pressé ?', groupe('presse')), reglage('Personnes', de('.compteur-r')), o]));
    const note = de('.note-r'); if (note) page.append(note); final.classList.add('grand-m'); page.append(final);
  }
  if (precis) { const s = precis.querySelector('summary'); s.textContent = 'Un travail précis'; precis.querySelector('.puces-r')?.classList.add('puces-serrees'); }
  c.replaceChildren(page); return true;
};
/** Salaire et Renvoyer s'ouvrent dans la fiche même, sous les boutons. */
const dansLaFiche = (p, g, i) => {
  const r = p.querySelector('.gestes-m'), ouvrir = (texte, cle, dedans) => { const b = [...r.children].find((x) => x.textContent === texte); if (!b) return; const n = faire('<button type="button" class="regler-m discret" aria-expanded="false"></button>'), z = faire(`<div class="sur-place" id="pli-${cle}-${i}" hidden></div>`); n.textContent = texte; n.dataset.pli = `${cle}-${i}`; n.dataset.groupe = 'g-' + i; b.replaceWith(n); z.append(...dedans); r.after(z); };
  const v = +(/^(\d+) pièces?/.exec(g.dl.Salaire || '')?.[1] || 0), direS = (n) => (n ? `${n} pièce${n > 1 ? 's' : ''} par jour` : 'Nourri et logé');
  const paie = faire(`<div class="paie-m"><div class="compteur-r"><button type="button" data-compte="-1" aria-label="Moins">−</button><b data-valeur="${v}">${v}</b><button type="button" data-compte="1" aria-label="Plus">+</button></div><p><b>${direS(v)}</b><span class="doux">Tu as 1 240 pièces</span></p></div>`);
  // Exemple : le premier ouvrier est trop loin pour entendre, les autres sont tout près.
  const loin = i === 1, oter = (b) => { if (loin) { b.classList.add('discret', 'pas-encore'); b.disabled = true; } return b; }, trop = () => (loin ? [loinM(boutonM('Y aller', { reste: `Ton personnage va voir ${g.nom}.` }), g.nom)] : []);
  const fixer = oter(boutonM('Fixer', { reste: '' })); delete fixer.dataset.rester; fixer.dataset.fixer = `${g.nom} : c’est dit.`; paie.append(fixer); ouvrir('Salaire', 'salaire', [paie, ...trop()]);
  const x = ligneG(null, `Renvoyer ${g.nom} ?`, 'Il pose ce qu’il porte et s’en va', oter(boutonM('Oui', { reste: `${g.nom} s’en va.` })), []); ouvrir('Renvoyer', 'renvoi', [x, ...trop()]);
};
/** Une ligne par personne ; la toucher ouvre sa fiche dessous. */
const lignesGens = (jeu, o, surPlace) => {
  const A = lireGensM(jeu, o); if (!A) return; const page = pageGens(), s = sectionM(titreGens(A), []); s.lastChild.classList.add('plis-m'); lier(s.firstChild, 'equipe-0', 'equipe-1', 'equipe-2');
  A.gens.forEach((g, i) => { const b = faire(`<button type="button" class="pli-m qui-m${g.mal ? ' mal' : ''}" data-pli="g-${i}" data-seul aria-expanded="false"><span class="texte-m"><b></b><em></em></span></button>`); b.prepend(g.img); b.querySelector('b').textContent = `${g.nom}, ${g.metier.toLowerCase()}`; b.querySelector('em').textContent = faitG(g); lier(b, g.id); const p = faire(`<div class="dedans-m" id="pli-g-${i}" hidden></div>`); p.append(ficheG(g, !g.mal)); if (surPlace) dansLaFiche(p, g, i); s.lastChild.append(b, p); });
  page.append(...plaintesM(A), ...candidatsM(A), s); s.lastChild.append(...accueilM(A)); page.append(resteGens(A)); A.c.replaceChildren(page);
};
window.VARIANTES['Royaume · Ouvriers'] = {
  /** Travaux, Salaire, Renvoyer et Nouvel avis : chacun sa page, serrée. */
  B(jeu, o) { if (!interieurGens(jeu)) lignesGens(jeu, o, false); },
  /** Salaire et Renvoyer s'ouvrent dans la fiche ; Travaux et Nouvel avis gardent leur page. */
  C(jeu, o) {
    // Dans l'autre version, c'est une page à part : ici, on montre la même chose dans la fiche.
    const c = jeu.querySelector('.contenu'), m = /^(Le salaire de|Renvoyer) (.+?)(?: \?)?$/.exec(propre(c.querySelector('.ecran-r h2')));
    if (m) {
      remettreListe(c, listeGens());
    } else if (interieurGens(jeu)) return;
    lignesGens(jeu, o, true);
    if (!m) return;
    const qui = [...c.querySelectorAll('.qui-m')].find((b) => propre(b.querySelector('b')).startsWith(m[2] + ',')); if (!qui) return;
    deplierPli(qui, true); const p = qui.nextElementSibling, b = p.querySelector(`[data-pli^="${m[1] === 'Renvoyer' ? 'renvoi' : 'salaire'}-"]`); if (b) deplierPli(b, true);
    requestAnimationFrame(() => { c.scrollTop += qui.getBoundingClientRect().top - c.getBoundingClientRect().top - 8; });
  },
};

/** Ce que dit chaque métier quand on l'ouvre : pièces par jour, ce qu'il fait, de combien. Tiré du jeu (`donnees/metiers.ts`). */
const METIERS_M = {"paysan":[10,"",""],"eleveur":[11,"",""],"pecheur":[11,"",""],"bucheron":[12,"",""],"vannier":[12,"",""],"jardinier":[12,"",""],"apiculteur":[12,"",""],"carrier":[13,"",""],"meunier":[14,"",""],"boulanger":[14,"",""],"tanneur":[14,"",""],"cirier":[14,"",""],"mineur":[15,"",""],"brasseur":[15,"",""],"vigneron":[16,"",""],"potier":[16,"",""],"tisserand":[16,"",""],"tailleur":[18,"",""],"menuisier":[18,"",""],"charpentier":[18,"",""],"macon":[18,"",""],"tailleur_pierre":[20,"",""],"forgeron":[20,"",""],"tapissier":[22,"",""],"verrier":[22,"",""],"fondeur":[24,"",""],"copiste":[25,"",""],"ebeniste":[26,"",""],"marbrier":[26,"",""],"brodeur":[28,"",""],"doreur":[32,"",""],"orfevre":[40,"",""],"cuisinier":[14,"réussit les meilleurs plats, et en tire plus de rations","un cinquième de rations en plus, au moins"],"couvreur":[18,"couvre et répare les toits plus vite, et ils vieillissent moins","un tiers plus vite, un quart moins d’usure"],"charbonnier":[12,"tire plus de charbon de bois de la même meule","26 paniers au lieu de 20"],"chaufournier":[14,"tire plus de chaux de chaque fournée","8 sacs au lieu de 6"],"tuilier":[15,"tire plus de briques et de tuiles de chaque fournée","12 piles au lieu de 9"],"terrassier":[12,"creuse et remblaie plus vite","un tiers plus vite"],"puisatier":[16,"creuse deux fois plus vite les puits, d’eau ou de mine","deux fois plus vite"],"charretier":[13,"charge et décharge plus vite, et en emporte davantage","deux fois plus vite, une charge de plus"],"transporteur":[11,"remplit tes entrepôts et range tout ce qui traîne, ce qui s’abîme d’abord","jusqu’à trois sortes de choses par voyage"],"marechal_ferrant":[19,"ferre le cheval, qui va plus vite","un dixième de temps en moins"],"charron":[18,"fabrique une charrette, et l’araire plus vite","deux fois plus vite"],"bourrelier":[16,"coud des outres plus grandes et de meilleurs harnais","outre de 6 gorgées, un quart de fatigue en moins"],"tonnelier":[17,"fait tonneaux, baquets et seaux deux fois plus vite","deux fois plus vite"],"boucher":[14,"tire plus de viande de chaque prise et de chaque bête","un tiers de viande en plus"],"saunier":[12,"sale la viande et le poisson, qui se gardent plus longtemps","un quart plus longtemps"],"cordier":[13,"fait des collets et des lignes qui durent plus longtemps","deux fois plus longtemps"],"fileuse":[12,"tire plus de tissu du lin, et file la laine au rouet","un quart de tissu en plus, 10 pelotes au lieu de 8"],"herboriste":[14,"cueille plus d’herbes, et l’on guérit plus vite","un tiers d’herbes en plus, guérison un quart plus vite"],"soigneur":[20,"guérit un malade deux fois plus vite","deux fois plus vite"],"menestrel":[16,"donne plus d’entrain à la fête","deux fois plus d’entrain"],"intendant":[24,"tient le babillard à ta place et dit ce qui manque","tous les panneaux tenus"],"armurier":[26,"forge des outils d’acier et de bronze qui durent plus longtemps","un quart plus longtemps"],"berger":[11,"soigne et tond moutons et chèvres plus vite","deux fois plus vite"],"chasseur":[14,"revient plus souvent avec une prise, et chasse le petit gibier de lui-même","un tiers de prises en plus"],"fromager":[13,"fait le fromage tout seul, sans rien perdre du lait","2 fromages au lieu de 1,6"],"cordonnier":[16,"",""],"barbier":[15,"rase et soigne les petites blessures ; les familles à moins de 100 m sont plus contentes","2 points de bonheur, guérison un quart plus vite"],"sage_femme":[16,"",""],"maitre_ecole":[20,"",""],"cure":[18,"",""],"aubergiste":[18,"",""],"boutiquier":[18,"tient boutique : les prix du village sont plus doux, et il fait venir ce que personne ne fait ici","prix deux fois moins loin de la valeur"],"colporteur":[13,"",""],"banquier":[30,"prête sans attendre de lettre, jusqu’à la valeur de ta garantie","réponse tout de suite, au lieu de trois jours"],"garde":[16,"",""],"prevot":[28,"",""],"veneur":[20,"",""],"fauconnier":[22,"",""],"heraut":[18,"",""]};
const BESOINS_M = [['Nourrir', 'paysan eleveur pecheur jardinier apiculteur meunier boulanger brasseur vigneron cuisinier boucher berger fromager chasseur saunier'], ['Bâtir', 'bucheron carrier charpentier couvreur macon tailleur_pierre terrassier puisatier chaufournier tuilier verrier marbrier mineur'], ['Transporter', 'charretier transporteur marechal_ferrant charron bourrelier'], ['Soigner et servir', 'soigneur herboriste barbier menestrel intendant boutiquier banquier'], ['Fabriquer', '']];
function lireMetiersM(jeu) {
  const c = jeu.querySelector('.contenu'), secs = [...(c?.querySelectorAll('section') || [])]; if (!c?.querySelector('.metiers-r')) return null;
  const de = (t) => { const s = secs.find((x) => propre(x.querySelector('h2')) === t); return [...(s?.querySelectorAll('.metiers-r .ligne-r') || [])].map((l) => { const id = (l.dataset.cle || '').slice(7), [salaire, dit, chiffre] = METIERS_M[id] || [0, '', '']; return { id, l: l.dataset.l, nom: propre(l.querySelector('b')), gens: propre(l.querySelector('.doux')), salaire, dit, chiffre }; }); };
  return { c, chez: de('Chez toi'), utiles: de('Utiles en ce moment'), autres: de('Les autres métiers'), tard: de('Plus tard'), intendant: secs.find((x) => propre(x.querySelector('h2')) === 'Ton intendant') };
}
/** Le détail d'un métier : ce qu'il fait, de combien, qui le sait, son salaire habituel. */
const detailMetier = (m) => { const x = faire('<div class="metier-m"></div>'); for (const [t, cl] of [[m.dit && majuscule(m.dit), ''], [m.chiffre && majuscule(m.chiffre), 'doux'], [m.gens && `Chez toi : ${m.gens}`, 'doux'], [m.salaire && `Salaire habituel : ${m.salaire} pièces par jour`, 'doux']]) if (t) { const p = document.createElement('p'); p.className = cl; p.textContent = t; x.append(p); } return x; };
let numeroM = 0;
const caseMetier = (m, sous) => { const n = 'm-' + numeroM++, b = faire(`<button type="button" class="res-m metier-case" data-pli="${n}" data-seul aria-expanded="false"><span><b></b><em></em></span></button>`), p = faire(`<div class="dedans-m cadre-r" id="pli-${n}" hidden></div>`); b.querySelector('b').textContent = m.nom; if (sous) b.querySelector('em').textContent = sous; else b.querySelector('em').remove(); lier(b, m.l); p.append(detailMetier(m)); return [b, p]; };
const rangMetier = (m, sous) => { const n = 'm-' + numeroM++, b = faire(`<button type="button" class="pli-m qui-m" data-pli="${n}" data-seul aria-expanded="false"><span class="texte-m"><b></b><em></em></span></button>`), p = faire(`<div class="dedans-m" id="pli-${n}" hidden></div>`); b.querySelector('b').textContent = m.nom; b.querySelector('em').textContent = sous || ''; lier(b, m.l); p.append(detailMetier(m)); return [b, p]; };
const grilleMetiers = (l, sous) => { const g = faire('<div class="grille-m"></div>'); g.append(...l.flatMap((m) => caseMetier(m, sous?.(m)))); return g; };
const secMetiers = (titre, dedans, plis) => { const s = faire(`<section><h2></h2>${plis ? '<div class="cadre-r plis-m"></div>' : ''}</section>`); s.firstChild.textContent = titre; (plis ? s.lastChild : s).append(...dedans); return s; };
const tardMetiers = (A) => (A.tard.length ? [pli('m-tard', 'Plus tard', String(A.tard.length), A.tard.map((m) => { const l = ligneG(null, m.nom, m.gens, null, [m.l]); l.classList.add('pas-pret'); return l; }), [])] : []);
const pageMetiers = (A) => { numeroM = 0; const p = faire('<div class="essentiel-m gens-m metiers-m"></div>'); if (A.intendant) p.append(A.intendant); return p; };
const court1 = (m) => majuscule((m.dit || '').split(/ ; |, (?:et|ce|jus|à|d’|qui|de|du|sans|puis)/)[0]);
window.VARIANTES['Royaume · Métiers'] = {
  /** Ceux de chez toi en cases ; ceux qui serviraient, avec ce qu'ils apportent ; les autres repliés. */
  B(jeu) {
    const A = lireMetiersM(jeu); if (!A) return; const p = pageMetiers(A);
    p.append(secMetiers('Chez toi', [grilleMetiers(A.chez, (m) => m.gens)])); if (A.utiles.length) p.append(secMetiers('Te seraient utiles', A.utiles.flatMap((m) => rangMetier(m, court1(m))), true));
    p.append(secMetiers('Le reste', [pli('m-autres', 'Les autres métiers', String(A.autres.length), [grilleMetiers(A.autres)], []), ...tardMetiers(A)], true)); A.c.replaceChildren(p);
  },
  /** Rangés par besoin : nourrir, bâtir, transporter, soigner, fabriquer. */
  C(jeu) {
    const A = lireMetiersM(jeu); if (!A) return; const p = pageMetiers(A), tous = [...A.chez, ...A.utiles, ...A.autres], connus = BESOINS_M.flatMap(([, l]) => l.split(' '));
    const plis = BESOINS_M.map(([nom, l], i) => { const ici = tous.filter((m) => (l ? l.split(' ').includes(m.id) : !connus.includes(m.id))), la = ici.filter((m) => m.gens).length, ut = ici.filter((m) => A.utiles.includes(m)).length, f = pli('besoin-' + i, nom, [`${la} chez toi`, ut && `${ut} utile${ut > 1 ? 's' : ''}`].filter(Boolean).join(', '), [grilleMetiers(ici, (m) => m.gens || (A.utiles.includes(m) ? 'Utile' : ''))], []); return f; });
    p.append(secMetiers('Pour quoi faire ?', [...plis, ...tardMetiers(A)], true)); for (const b of p.querySelectorAll('.metier-case')) { const t = propre(b.querySelector('em')); if (t === 'Utile') b.classList.add('utile-m'); else if (t) b.classList.add('chez-m'); }
    p.querySelector('[data-pli=besoin-0]').setAttribute('aria-expanded', 'true'); p.querySelector('#pli-besoin-0').hidden = false; A.c.replaceChildren(p);
  },
  /** Par personne : ce que chacun sait faire ; puis ce qui manque. */
  D(jeu) {
    const A = lireMetiersM(jeu); if (!A) return; const p = pageMetiers(A), qui = [...new Set(A.chez.flatMap((m) => m.gens.split(', ')))];
    p.append(sectionM('Ce que chacun sait faire', qui.map((n) => { const l = A.chez.filter((m) => m.gens.split(', ').includes(n)); return ligneG(faire(trace(TRACES.toi)), n, majuscule(l.map((m) => m.nom.toLowerCase()).join(', ')), null, l.map((m) => m.l)); })));
    if (A.utiles.length) p.append(secMetiers('Te seraient utiles', [grilleMetiers(A.utiles)]));
    p.append(secMetiers('Le reste', [pli('m-autres', 'Les autres métiers', String(A.autres.length), [grilleMetiers(A.autres)], []), ...tardMetiers(A)], true)); A.c.replaceChildren(p);
  },
  /** La même liste qu'aujourd'hui, serrée ; seul « Chez toi » est ouvert. */
  E(jeu) {
    const A = lireMetiersM(jeu); if (!A) return; const p = pageMetiers(A);
    p.append(secMetiers('Chez toi', A.chez.flatMap((m) => rangMetier(m, m.gens)), true));
    p.append(secMetiers('Les autres', [...(A.utiles.length ? [pli('m-utiles', 'Utiles en ce moment', String(A.utiles.length), A.utiles.flatMap((m) => rangMetier(m, court1(m))), [])] : []), pli('m-autres', 'Tous les autres', String(A.autres.length), A.autres.flatMap((m) => rangMetier(m, court1(m))), []), ...tardMetiers(A)], true)); A.c.replaceChildren(p);
  },
};

/** Exemple de ce que le jeu sait déjà d'une famille (sa petite carte) : bonheur sur 100, ce qui pèse le plus, bourse, jours de vivres, terre, loyer par an, les membres. */
const FICHES_F = { Noël: [72, 'Ils sont bien logés', 85, 21, 'Terre louée, 400 m²', 48, 'Étienne, Yolande, Mahaut, Isabeau'], Huet: [66, 'Ils se servent des lieux communs', 240, 34, 'Terre louée, 120 m²', 60, 'Gautier, Agnès, Odile'], Caron: [24, 'Leur toit fuit', 12, 5, 'Terre louée, 120 m²', 40, 'Robin, Aude, Perrine'] };
const ANNONCES_F = 'paysan bucheron boulanger tisserand potier menuisier charpentier macon forgeron meunier brasseur boutiquier barbier banquier'.split(' ');
const NOMS_F = { bucheron: 'Bûcheron', macon: 'Maçon' };
function lireFamillesM(jeu, o) {
  const c = jeu.querySelector('.contenu'); if (!c?.querySelector('[data-cle="annonce-famille"]')) return null;
  const sec = (t) => [...c.querySelectorAll('section')].find((s) => propre(s.querySelector('h2')) === t), lignes = (t) => [...(sec(t)?.querySelectorAll('.ligne-r') || [])];
  const famille = (l) => { const d = propre(l.querySelector('.doux')).split('. '), [metier, fortune, ames] = d[0].split(', '), nom = propre(l.querySelector('b')).replace(/^Les /, ''), humeur = d.length > 2 ? d[1] : '', dit = d.at(-1).replace(/\.$/, ''); return { l: l.dataset.l, img: l.querySelector('.portrait'), nom, metier, fortune, ames, humeur, dit, mal: humeur === 'Malheureux' || /fuit|manque/.test(dit), fuit: /fuit/.test(dit), pain: /manque/.test(dit), f: FICHES_F[nom], voir: l.querySelector('.voir') }; };
  const [titre, ...notes] = [...c.querySelectorAll('.note-r')].map(propre), b = c.querySelector('[data-cle="annonce-famille"]'), attente = propre(sec('Qui voudrait venir')?.querySelector('.vide-r'));
  return { c, combien: /^(\d+) familles? sur (\d+)/.exec(titre)?.slice(1) || ['0', '0'], vide: notes.some((t) => /maisons? vides?/.test(t)), familles: lignes('Sur tes terres').map(famille), demandes: lignes('Qui voudrait venir').map(famille), laissees: lignes('Maisons laissées'), attente, bloque: b.disabled ? notes.at(-1) : '', carte: o.D.depart.accueil };
}
const voirF = (f) => { f.voir.className = 'regler-m discret'; return f.voir; };
const jaugeF = (n) => { const x = faire('<span class="jauge-r"><i></i></span>'); if (n < 30) x.classList.add('mal'); else if (n < 60) x.classList.add('gene'); x.firstChild.style.width = n + '%'; return x; };
const ficheF = (f, sansJoie) => {
  const x = faire('<div class="fiche-m"></div>'), [joie, cause, bourse, vivres, terre, loyer, membres] = f.f || [60, '', 0, 0, '', 0, ''];
  if (!sansJoie) { const j = faire('<div class="joie-m"><p><b></b><span class="doux"></span></p></div>'); j.querySelector('b').textContent = `Bonheur : ${f.humeur.toLowerCase()}`; j.querySelector('.doux').textContent = cause; j.append(jaugeF(joie)); x.append(j); }
  const d = faire('<dl class="contrat-m"></dl>'); for (const [k, t] of [['Bourse', `${bourse} pièces`], ['Vivres', `${vivres} jours`], ['Terre', terre.replace(/^Terre /, '').replace(/^./, (a) => a.toUpperCase())], ['Loyer', `${loyer} pièces par an`], ['Famille', membres]]) { const a = document.createElement('dt'), b = document.createElement('dd'); a.textContent = k; b.textContent = t; if (k === 'Vivres' && vivres < 8) b.className = 'mal-m'; d.append(a, b); } x.append(d);
  const r = faire('<div class="gestes-m"></div>'); if (f.fuit) r.append(boutonM('Aider', { reste: 'Leur toit sera réparé.' })); r.append(boutonM('Offrir', { reste: `Un cadeau pour les ${f.nom}.` }, true), boutonM('Renvoyer', { reste: `Renvoyer les ${f.nom} ? Ils auront douze jours pour partir.` }, true), voirF(f)); x.append(r); return x;
};
const afaireF = (A) => { const l = A.familles.filter((f) => f.mal).map((f) => ligneG(f.img, `Les ${f.nom} sont malheureux`, f.dit, f.fuit ? boutonM('Aider', { reste: 'Leur toit sera réparé.' }) : f.pain ? boutonM('Donner', { reste: 'Tu leur donnes du pain.' }) : boutonM('Voir', { va: A.carte, dit: `Les ${f.nom}` }), [f.l], true)); return l.length ? [aFaire(l)] : []; };
/** Qui veut venir : répondre sans quitter la page. */
const demandesF = (A) => (A.demandes.length ? [sectionM(A.demandes.length > 1 ? 'Veulent venir' : 'Veut venir', A.demandes.map((f) => { const x = faire('<div class="candidat-m"></div>'), r = faire('<div class="offre-m"></div>'), reste = /encore (\d+ jours?)/.exec(f.dit)?.[1]; x.append(ligneG(f.img, `Les ${f.nom}, ${f.metier}`, `${majuscule(f.fortune)}, ${f.ames}${reste ? `, encore ${reste}` : ''}`, boutonM('Placer', { va: A.carte, dit: 'Choisis où ils vivront.' }), [])); r.append(boutonM('Refuser', { reste: `Tu refuses les ${f.nom}.` }, true), voirF(f)); x.append(r); lier(x, f.l); return x; }))] : []);
const maisonsF = (A) => A.laissees.map((l) => { const [, de, prix] = /des (.+), (.+)$/.exec(propre(l.querySelector('b'))) || [], j = /encore (\d+ jours?)/.exec(propre(l))?.[1], x = ligneG(l.querySelector('.icone'), `Maison des ${de}`, `${prix}${j ? `, encore ${j}` : ''}`, boutonM('Racheter', { reste: `La maison des ${de} est à toi.` }, true), [l.dataset.l]); const v = l.querySelector('.voir'); v.className = 'regler-m discret'; x.append(v); return x; });
const venirF = (A) => { const dedans = A.bloque ? [ligneG(null, 'Pas encore possible', A.bloque, null, [])] : [faire('<p class="doux petit-mot">Une annonce au babillard. Tu paies les frais de route.</p>'), (() => { const g = faire('<div class="grille-m"></div>'); g.append(...ANNONCES_F.map((id) => { const b = faire('<button type="button" class="res-m metier-case"><span><b></b><em></em></span></button>'), nom = NOMS_F[id] || majuscule(id); b.querySelector('b').textContent = nom; b.querySelector('em').textContent = `${METIERS_M[id][0] * 10} pièces`; b.dataset.rester = `Une annonce est clouée : on cherche un ${nom.toLowerCase()}.`; return b; })); return g; })()]; return pli('annonce', 'Faire venir une famille', A.demandes.length ? '' : (/(\d+) jours/.exec(A.attente)?.[1] < 100 ? `une dans ${/(\d+) jours/.exec(A.attente)[1]} jours` : ''), dedans, ['annonce']); };
const resteF = (A) => { const s = faire('<section><h2>Le reste</h2><div class="cadre-r plis-m"></div></section>'), z = s.lastChild, m = maisonsF(A); if (A.vide) m.push(ligneG(faire(trace(TOIT_M)), 'Une maison à toi, vide', 'Une famille pourrait y vivre', null, [])); if (m.length) z.append(pli('maisons-f', 'Maisons vides', String(m.length), m, ['laissees'])); z.append(venirF(A)); return s; };
const titreF = (A) => `Sur tes terres : ${A.combien[0]} sur ${A.combien[1]}`;
const videF = () => ligneG(faire(trace(TRACES.gens)), 'Personne encore', 'Une famille bâtit sa maison elle-même', null, []);
const pageF = () => faire('<div class="essentiel-m gens-m metiers-m"></div>');
window.VARIANTES['Royaume · Familles'] = {
  /** Comme Ouvriers : une ligne par famille ; la toucher ouvre sa fiche. */
  B(jeu, o) {
    const A = lireFamillesM(jeu, o); if (!A) return; const p = pageF(), s = sectionM(titreF(A), A.familles.length ? [] : [videF()]); s.lastChild.classList.add('plis-m');
    A.familles.forEach((f, i) => { const b = faire(`<button type="button" class="pli-m qui-m${f.mal ? ' mal' : ''}" data-pli="f-${i}" data-seul aria-expanded="false"><span class="texte-m"><b></b><em></em></span></button>`), z = faire(`<div class="dedans-m" id="pli-f-${i}" hidden></div>`); b.prepend(f.img); b.querySelector('b').textContent = `Les ${f.nom}, ${f.metier}`; b.querySelector('em').textContent = f.mal ? f.dit : `${f.humeur}, ${f.fortune}, ${f.ames}`; lier(b, f.l); z.append(ficheF(f)); s.lastChild.append(b, z); });
    p.append(...afaireF(A), ...demandesF(A), s, resteF(A)); A.c.replaceChildren(p);
  },
  /** Une case par famille, avec son bonheur ; la toucher ouvre sa fiche. */
  C(jeu, o) {
    const A = lireFamillesM(jeu, o); if (!A) return; const p = pageF(), s = faire('<section><h2></h2><div class="grille-m"></div></section>'); s.firstChild.textContent = titreF(A);
    A.familles.forEach((f, i) => { const b = faire(`<button type="button" class="res-m visage-m${f.mal ? ' mal' : ''}" data-pli="f-${i}" data-seul aria-expanded="false"><b></b><em></em></button>`), z = faire(`<div class="dedans-m cadre-r" id="pli-f-${i}" hidden></div>`); b.prepend(f.img); b.querySelector('b').textContent = f.nom; b.querySelector('em').textContent = f.mal ? f.humeur : majuscule(f.metier); b.append(jaugeF(f.f?.[0] ?? 60)); if (f.mal) b.append(faire('<i class="point-m"></i>')); lier(b, f.l); z.append(ficheF(f)); s.lastChild.append(b, z); });
    if (!A.familles.length) { const x = sectionM('', [videF()]); s.lastChild.replaceWith(x.lastChild); }
    p.append(...afaireF(A), ...demandesF(A), s, resteF(A)); A.c.replaceChildren(p);
  },
  /** Tout est visible : bonheur, vivres et bourse de chaque famille, sans rien toucher. */
  D(jeu, o) {
    const A = lireFamillesM(jeu, o); if (!A) return; const p = pageF(), s = sectionM(titreF(A), A.familles.length ? A.familles.map((f) => { const x = faire('<div class="bilan-m"></div>'), [joie, , bourse, vivres] = f.f || [60, '', 0, 0]; x.append(ligneG(f.img, `Les ${f.nom}, ${f.metier}`, f.mal ? f.dit : `${f.humeur}, ${f.ames}`, f.fuit ? boutonM('Aider', { reste: 'Leur toit sera réparé.' }) : voirF(f), [], f.mal)); const j = faire('<div class="trois-m"><span>Bonheur</span><span>Vivres <b></b></span><span>Bourse <b></b></span></div>'); j.children[0].append(jaugeF(joie)); j.children[1].lastChild.textContent = `${vivres} jours`; if (vivres < 8) j.children[1].lastChild.className = 'mal-m'; j.children[2].lastChild.textContent = `${bourse} p.`; x.append(j); lier(x, f.l); return x; }) : [videF()]);
    p.append(...afaireF(A), ...demandesF(A), s, resteF(A)); A.c.replaceChildren(p);
  },
};

/** Lit la page « Ma famille » : ce qui attend une réponse, chacun, puis les projets de la maison. */
function lireMaFamilleM(jeu, o) {
  const c = jeu.querySelector('.contenu'); if (!c?.querySelector('.arbre-r') || c.querySelector('.ecran-r')) return null;
  const secs = [...c.querySelectorAll('section')], sec = (t) => secs.find((s) => propre(s.querySelector('h2')) === t), phrases = {};
  for (const l of sec('Tes enfants')?.querySelectorAll('.ligne-r') || []) phrases[l.querySelector('.voir').dataset.cle.slice(5)] = { dit: propre(l.querySelector('.doux')).replace(/\.$/, ''), l: l.dataset.l };
  const pages = Object.entries(o.D.ecrans).filter(([, e]) => e.menu === 'Royaume · Ma famille' && e.html.includes('chronique-r') && !!e.av === !!o.D.ecrans[o.k].av);
  const rangs = [...c.querySelectorAll('.rang-arbre')].map((r) => [...r.querySelectorAll('.tete-r')].map((b) => {
    const id = b.dataset.cle.slice(5), x = document.createElement('div'), p = pages.find(([, e]) => e.html.includes(`data-cle="nom/${id}"`)); if (p) x.innerHTML = o.deplier(p[1].html); const f = x.querySelector('.ecran-r');
    const qui = propre(f?.querySelector('.personne-r .ligne-r .doux')).replace(/\.$/, ''), parents = propre(f?.querySelector('.personne-r > .doux'));
    return { id, l: b.dataset.l, nom: propre(b.querySelector('b')), age: propre(b.querySelector('.doux')), img: b.querySelector('.portrait') || b.querySelector('img'), attend: b.classList.contains('attend'), dit: (phrases[id]?.dit || qui).replace(/^Attend que tu lui choisisses un métier$/, 'Attend un métier'), l2: phrases[id]?.l, parents, metier: !!f?.querySelector('[data-cle^="changer/"]'), voir: !!f?.querySelector('.voir'), chronique: [...(f?.querySelectorAll('.chronique-r .ligne-r') || [])].map((l) => [propre(l.querySelector('.an-r')), propre(l.querySelector('p'))]) };
  }));
  const ligne = (t) => sec(t)?.querySelector('.ligne-r');
  return { c, rangs, tous: rangs.flat(), questions: [...c.querySelectorAll('.question-r')], titre: propre(sec('Ma famille')?.querySelector('h2')) || propre(c.querySelector('.titre-r h2')), enfant: ligne('Un enfant'), suite: ligne('Plus tard'), couleurs: ligne('Tes couleurs'), plait: sec('Qui te plaît ?'), maison: c.querySelector('[data-cle="nom/maison"]')?.value || '', carte: o.D.depart.accueil, metiers: Object.entries(o.D.ecrans).find(([, e]) => /Le métier de /.test(e.html) && e.menu === 'Royaume · Ma famille')?.[0] };
}
/** Un nom à écrire, sur une seule ligne. */
const nommerM = (valeur, genre, merci) => { const x = faire(`<div class="nommer-m"><input type="text" maxlength="20" aria-label="Le nom"><button type="button" class="regler-m discret" data-hasard="${genre}">Au hasard</button></div>`), g = boutonM('Garder', { reste: merci }); x.querySelector('input').value = valeur; x.append(g); return x; };
/** Une petite rangée de boutons ; ceux qui ont un contenu l'ouvrent juste dessous, un seul à la fois. */
const surPlaceM = (cle, l) => { const x = faire('<div></div>'), r = faire('<div class="gestes-m"></div>'); x.append(r); for (const [texte, quoi, vers] of l) { if (vers) { r.append(boutonM(texte, vers, !vers.fort)); continue; } const n = `${cle}-${texte}`.normalize('NFD').replace(/[^\w-]/g, ''), b = faire('<button type="button" class="regler-m discret" aria-expanded="false"></button>'), z = faire(`<div class="sur-place" id="pli-${n}" hidden></div>`); b.textContent = texte; b.dataset.pli = n; b.dataset.groupe = cle; z.append(...quoi); r.append(b); x.append(z); } return x; };
const ficheP = (p, A) => {
  const x = faire('<div class="fiche-m"><p class="doux"></p></div>'); x.firstChild.textContent = [p.age, p.dit.replace(/^\p{Lu}(?=\p{Ll})/u, (a) => a.toLowerCase()), p.parents.replace(/\.$/, '').replace(/^E/, 'e')].filter(Boolean).join(', ').replace(/^./, (a) => a.toUpperCase());
  x.append(surPlaceM('p-' + p.id, [...(p.metier ? [['Métier', null, { va: A.metiers, fort: p.attend }]] : []), ['Prénom', [nommerM(p.nom === 'Toi' ? '' : p.nom, 'prenom', 'C’est noté.')]], ...(p.chronique.length ? [['Chronique', p.chronique.map(([an, t]) => { const l = faire('<p class="an-m"><b></b><span></span></p>'); l.firstChild.textContent = an; l.lastChild.textContent = t; return l; })]] : []), ...(p.voir ? [['Voir', null, { va: A.carte, dit: p.nom }]] : [])])); return x;
};
const questionsP = (A) => { const l = A.questions.map((q) => { const t = propre(q.querySelector('b')), d = propre(q.querySelector('p')).replace(/\.$/, ''), champ = q.querySelector('input'), p = A.tous.find((x) => (champ ? champ.dataset.cle === 'nom/' + x.id : t.startsWith(x.nom + ' '))), x = faire('<div></div>'); x.append(ligneG(p?.img, t, d, champ ? null : boutonM('Choisir', { va: A.metiers }), [q.dataset.l], true)); if (champ) x.append(nommerM(champ.value, 'prenom', 'Bienvenue !')); return x; }); return l.length ? [aFaire(l)] : []; };
/** Les projets de la maison : une ligne chacun. */
const maisonP = (A) => {
  const l = [], mets = (li, titre, dit) => { if (!li) return; const b = li.querySelector('.voir'); b.className = `regler-m discret${b.disabled ? ' pas-encore' : ''}`; b.setAttribute('aria-label', `${titre} : ${propre(b)}`); if (b.dataset.cle === 'ne-plus') b.textContent = 'Changer'; l.push(ligneG(null, titre || propre(li.querySelector('b')), dit(propre(li.querySelector('.doux'))), b, [li.dataset.l])); };
  mets(A.enfant, '', (d) => d.replace(/\.$/, '').split('. ')[0]); mets(A.suite, 'Passer la main', (d) => d.split('. ')[0].replace(/ prendrait ta suite/, ' te suivrait')); mets(A.couleurs, 'Tes couleurs', () => propre(A.couleurs.querySelector('b')));
  const s = sectionM('Ta maison', l); s.lastChild.classList.add('plis-m'); s.lastChild.append(pli('nom-maison', 'Nom de ta maison', A.maison || 'Pas encore', [nommerM(A.maison, 'maison', 'Ta maison a un nom.')], ['nom-maison'])); if (A.plait) s.lastChild.append(pli('plait', 'Qui te plaît ?', A.plait.querySelector('.personne-r') ? '' : 'Personne pour le moment', [ligneG(null, 'Personne de libre près de chez toi', 'Engage quelqu’un, ou attends une lettre', null, [])], ['plait'])); return s;
};
const pageP = () => faire('<div class="essentiel-m gens-m metiers-m famille-m"></div>');
const idP = (p) => p.id.replace(/\W/g, '');
/** Le fanion, redessiné à chaque touche. */
const FANIONS_M = { moities: '<path d="M40 0H80V100H40z"/>', bandes: '<path d="M0 16H80V34H0zM0 56H80V74H0z"/>', croix: '<path d="M32 0H48V100H32zM0 28H80V44H0z"/>', uni: '' };
const interieurFamille = (jeu, o) => {
  const c = jeu.querySelector('.contenu'), e = c?.querySelector('.ecran-r'), titre = propre(e?.querySelector('h2')); if (!titre) return false;
  const p = faire('<div class="essentiel-m gens-m metiers-m dedans-page"></div>'), r = e.querySelector('.retour-r'); r.className = 'retour-r titre-int'; r.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" class="icone"><path d="M15 5l-7 7 7 7"/></svg><span></span>'; r.lastChild.textContent = titre.replace(/^Le métier/, 'Métier'); r.setAttribute('aria-label', `${titre}. Revenir à Ma famille`); p.append(r);
  const note = (t) => { const x = faire('<p class="doux note-r"></p>'); x.textContent = t; return x; };
  if (/^Le métier/.test(titre)) {
    const nom = titre.replace(/^Le métier de /, ''), x = document.createElement('div'); x.innerHTML = o.D.ecrans[o.D.avance.cles['ecran/Métiers']].html; const sait = {}; for (const b of x.querySelectorAll('[data-cle^="metier/"]')) sait[b.dataset.cle.slice(7)] = propre(b.querySelector('.doux')).split(', ').filter((n) => n && n !== nom);
    const l = [...e.querySelectorAll('.puce-r')].map((b) => ({ id: b.dataset.cle.slice(7), nom: propre(b), doue: /doué/.test(b.textContent) })).map((m) => ({ ...m, qui: (/^\p{L}/u.test((sait[m.id] || [''])[0] || '') && sait[m.id][0].match(/^\p{Lu}\p{L}+$/u) ? sait[m.id] : []) })).sort((a, b) => b.qui.length - a.qui.length);
    const g = faire('<div class="grille-m"></div>'); g.append(...l.map((m) => { const b = faire('<button type="button" class="res-m metier-case"><span><b></b><em></em></span></button>'); b.querySelector('b').textContent = m.nom; if (m.qui.length) { b.querySelector('em').textContent = m.qui.join(', '); b.classList.add('chez-m'); } else b.querySelector('em').remove(); b.dataset.rester = `${nom} apprend maintenant : ${m.nom.toLowerCase()}.`; return b; }));
    const s = faire('<section><h2>Que va-t-il apprendre ?</h2></section>'); s.append(g); p.append(s, note('En vert, quelqu’un chez toi le sait : il l’apprendra mieux.'), note('On peut changer plus tard, mais tout est à reprendre.'));
  } else if (/héritier/.test(titre)) {
    const l = [...e.querySelectorAll('section .ligne-r')].map((x) => { const oui = x.classList.contains('choisi-r'), y = ligneG(x.querySelector('img') || faire(trace(TRACES.toi)), propre(x.querySelector('b')), majuscule(propre(x.querySelector('.doux'))), null, []); if (oui) y.append(faire('<span class="etat-r bien">Choisi</span>')); else { const b = x.querySelector('button'); if (b) { b.className = 'regler-m discret'; y.append(b); } } return y; });
    p.append(sectionM('Qui te suivra ?', l), note('Il garde tes terres, ton rang, ton nom, et les deux tiers de ton estime.')); const b = e.querySelector('.principal'), raison = propre([...e.querySelectorAll('.note-r')].at(-1)); if (b.disabled) p.append(note(raison)); b.textContent = 'Passer la main'; b.classList.add('grand-m'); p.append(b);
  } else {
    const f = e.querySelector('.fanion-r'), etat = { a: '#a8322a', b: '#dfae3e', dessin: 'moities' }, haut = faire('<div class="fanion-m"><p class="doux">Sur ton fanion, à tes portes et sur l’habit de tes gens.</p></div>'), peindre = () => { f.querySelector('g').innerHTML = `<path d="M0 0H80V100H0z" fill="${etat.a}"/><g fill="${etat.b}">${FANIONS_M[etat.dessin]}</g>`; }; haut.prepend(f);
    const seg = e.querySelector('.choix-r'), pots = [...e.querySelectorAll('.pots-r')], seconde = sectionM('Seconde couleur', []); seconde.lastChild.replaceWith(pots[1]); const premiere = sectionM('Première couleur', []); premiere.lastChild.replaceWith(pots[0]); const h = sectionM('', [haut, seg]); h.firstChild.remove();
    const choix = (l, faireLe) => { for (const b of l) b.addEventListener('click', (ev) => { ev.stopPropagation(); for (const x of l) x.setAttribute('aria-pressed', String(x === b)); faireLe(b); seconde.hidden = etat.dessin === 'uni'; peindre(); }); };
    choix([...seg.children], (b) => { etat.dessin = b.dataset.cle.slice(7); }); choix([...pots[0].children], (b) => { etat.a = b.firstChild.style.background; }); choix([...pots[1].children], (b) => { etat.b = b.firstChild.style.background; });
    const b = e.querySelector('.principal'); b.classList.add('grand-m'); b.dataset.rester = 'Ce sont tes couleurs.'; p.append(h, premiere, seconde, b);
  }
  c.replaceChildren(p); return true;
};
/** Dans l'autre version, la page d'une personne est à part : ici, c'est sa fiche, ouverte dans la page. */
const versFamille = (jeu, o, dessiner) => {
  const c = jeu.querySelector('.contenu'), champ = c?.querySelector('.ecran-r [data-cle^="nom/"]'), id = champ?.dataset.cle.slice(4);
  if (id) remettreListe(c, listeDe('Royaume · Ma famille', D.ecrans[o.k].av ? D.avance.cles['ecran/Ma famille'] : D.cles['ecran/Ma famille'])); else if (interieurFamille(jeu, o)) return;
  dessiner(); if (!id) return; const b = c.querySelector(`[data-pli="q-${id.replace(/\W/g, '')}"]`); if (b) { deplierPli(b, true); requestAnimationFrame(() => { c.scrollTop += b.getBoundingClientRect().top - c.getBoundingClientRect().top - 8; }); }
};
window.VARIANTES['Royaume · Ma famille'] = {
  /** Comme Ouvriers et Familles : une ligne par personne, sa fiche dessous. */
  B(jeu, o) { versFamille(jeu, o, () => {
    const A = lireMaFamilleM(jeu, o); if (!A) return; const p = pageP(), s = sectionM(A.titre || 'Ma famille', []); s.lastChild.classList.add('plis-m');
    for (const q of A.tous) { const b = faire(`<button type="button" class="pli-m qui-m${q.attend ? ' mal' : ''}" data-pli="q-${idP(q)}" data-seul aria-expanded="false"><span class="texte-m"><b></b><em></em></span></button>`), z = faire(`<div class="dedans-m" id="pli-q-${idP(q)}" hidden></div>`); b.prepend(q.img); b.querySelector('b').textContent = `${q.nom}, ${q.age}`; b.querySelector('em').textContent = q.dit; lier(b, q.l, q.l2 || ''); z.append(ficheP(q, A)); s.lastChild.append(b, z); }
    p.append(...questionsP(A), s, maisonP(A)); A.c.replaceChildren(p);
  }); },
  /** L'arbre seul : toucher un portrait ouvre sa fiche dessous. */
  C(jeu, o) { versFamille(jeu, o, () => {
    const A = lireMaFamilleM(jeu, o); if (!A) return; const p = pageP(), s = faire('<section><h2></h2><div class="cadre-r arbre-m"></div></section>'), dessous = []; s.firstChild.textContent = A.titre || 'Ma famille';
    A.rangs.forEach((r, i) => { const x = faire(`<div class="gen-m${i ? ' enfants-m' : ''}"></div>`); for (const q of r) { const b = faire(`<button type="button" class="${q.attend ? 'mal' : ''}" data-pli="q-${idP(q)}" data-seul aria-expanded="false"><b></b><em></em></button>`); b.prepend(q.img); b.querySelector('b').textContent = q.nom; b.querySelector('em').textContent = q.age.replace('moins d’un an', 'bébé'); if (q.attend) b.append(faire('<i class="point-m"></i>')); lier(b, q.l, q.l2 || ''); x.append(b); const z = faire(`<div class="dedans-m cadre-r" id="pli-q-${idP(q)}" hidden></div>`), t = faire('<p class="nom-m"><b></b></p>'); t.firstChild.textContent = q.nom; z.append(t, ficheP(q, A)); dessous.push(z); } s.lastChild.append(x); });
    s.append(...dessous); p.append(...questionsP(A), s, maisonP(A)); A.c.replaceChildren(p);
  }); },
  /** Des portraits en cases, comme les outils et le gibier. */
  D(jeu, o) { versFamille(jeu, o, () => {
    const A = lireMaFamilleM(jeu, o); if (!A) return; const p = pageP(), s = faire('<section><h2></h2><div class="grille-m"></div></section>'); s.firstChild.textContent = A.titre || 'Ma famille';
    for (const q of A.tous) { const b = faire(`<button type="button" class="res-m visage-m${q.attend ? ' mal' : ''}" data-pli="q-${idP(q)}" data-seul aria-expanded="false"><b></b><em></em></button>`), z = faire(`<div class="dedans-m cadre-r" id="pli-q-${idP(q)}" hidden></div>`); b.prepend(q.img); b.querySelector('b').textContent = q.nom; b.querySelector('em').textContent = q.age; if (q.attend) b.append(faire('<i class="point-m"></i>')); lier(b, q.l, q.l2 || ''); z.append(ficheP(q, A)); s.lastChild.append(b, z); }
    p.append(...questionsP(A), s, maisonP(A)); A.c.replaceChildren(p);
  }); },
};

/** Ce que dit chaque rangée de la page « Rang » quand on l'ouvre, relevé dans le jeu. */
const RANG_D = {"rang/avoir/maisons":["Tes maisons, tes demeures creusées, tes clôtures, tes ponts, tes sols, et tout ce que tu as posé dehors.","Une maison en chantier compte pour ce qui est déjà bâti. Une mine ou une carrière ne compte pas.","L’usure des toits t’ôte 61 pièces : répare, et tu les retrouves."],"rang/avoir/meubles":["6 meubles dans ton pays. Ceux que tu as rangés comptent aussi.","Un meuble plus beau vaut plus."],"rang/avoir/terres":["Ta terre du départ : 1 600 m².","Acheter une terre ne change pas ton avoir : ses pièces deviennent de la terre."],"rang/avoir/betes":["7 bêtes et 0 charrette.","Une bête fatiguée vaut moins : nourris-la et laisse-la se reposer."],"rang/avoir/reserves":["Outils, métaux, or et pierres : tout compte.","Matériaux : les trois quarts. Vivres qui se gardent : la moitié.","Le frais ne compte pas : il sera bientôt mangé.","Matériaux et vivres ne font jamais plus d’un cinquième de ton avoir."],"rang/avoir/pieces":["Les pièces de ta bourse, une par une."],"rang/ensuite/meuble":["Banc à coussins","Coffre à serrure","Maie à grain","Évier de grès","Buffet","Fourneau de brique"],"rang/ensuite/dehors":["Guirlande de lanternes","Dépôt de pierre"],"rang/ensuite/cloture":["Haie"],"rang/ensuite/nature":["Tulipes","Pommier"],"rang/ensuite/outil":["Outils de bronze"],"rang/ensuite/finition":["Finition « bois ciré, ferrures de laiton »"],"rang/ici/meuble":["Métier à tisser","Instrument de musique","Coutellerie d’acier","Plan de travail carrelé","Fauteuil","Rayonnage de cellier","Lit à colonnes"],"rang/ici/dehors":["Rucher de planches"],"rang/ici/sol":["Pavés de pierre"],"rang/ici/toit":["Toit de tuiles plates brunes"]};
const COULEURS_R = { maisons: '#8f3423', meubles: '#c08a3c', terres: '#6f8f3a', betes: '#6b4a2c', reserves: '#4a6f8f', pieces: '#d9ae3e' };
const enNombre = (t) => +t.replace(/\D/g, '') || 0;
function lireRangM(jeu, o) {
  const c = jeu.querySelector('.contenu'), n = c?.querySelector('.niveau-r'); if (!n) return null;
  const T = o.D.ecrans[o.k].av ? o.D.avance : o.D, vers = (x) => T.cles['ecran/' + x] || o.D.cles['ecran/' + x];
  const lot = (q) => [...c.querySelectorAll(`[data-cle^="rang/${q}/"]`)].map((b) => ({ cle: b.dataset.cle, id: b.dataset.cle.split('/')[2], l: b.dataset.l, i: b.querySelector('.icone'), nom: propre(b.querySelector('.texte-r')), n: propre(b.querySelector('b')) }));
  const x = document.createElement('div'); x.innerHTML = o.D.ecrans[vers('Échelle')].html; const echelle = [...x.querySelectorAll('.echelle-r .ligne-r')].map((l) => ({ n: +propre(l.querySelector('.rond-r')), nom: propre(l.querySelector('p')), seuil: propre(l.querySelector('b')).replace(/ · toi/, ''), toi: l.classList.contains('toi-r') })).reverse();
  const [avoir, suivant] = [...n.querySelectorAll('.bornes-r span')].map(propre), h2 = [...c.querySelectorAll('h2')].map(propre);
  return { c, l: n.dataset.l, img: n.querySelector('img'), nom: propre(n.querySelector('p b')), groupe: propre(n.querySelector('p span')), niveau: propre(n.querySelector('.doux')), part: parseFloat(n.querySelector('.jauge-r i').style.width) || 0, avoir, suivant, encore: propre(n.querySelector('.encore-r')).replace(/\.$/, ''), avis: [...c.querySelectorAll('.avis-r')], triche: [...c.querySelectorAll('.note-r')].map(propre).find((t) => /^Triche/.test(t)), avoirs: lot('avoir'), ensuite: lot('ensuite'), ici: lot('ici'), titreE: h2.find((t) => /^Ensuite/.test(t)) || '', titreI: h2.find((t) => /^(Ce que ton niveau|Le bon moment)/.test(t)) || '', tard: [...c.querySelectorAll('.gris-r')], echelle, versE: vers('Échelle'), versM: vers('Logements') };
}
const avisR = (A) => { const l = A.avis.map((a) => { const t = propre(a.querySelector('b')), d = propre(a.querySelector('p span')), i = a.querySelector('.icone'), b = a.querySelector('button'), j = /dans (\d+ jours?), tu descends/.exec(d); if (b) { b.className = 'regler-m'; b.setAttribute('aria-label', propre(b)); b.textContent = /fête|repas/.test(propre(b)) ? 'Fêter' : propre(b).split(' ')[0]; } return ligneG(i, t, j ? `Tu descends d’un niveau dans ${j[1]}` : /fête/.test(d) ? 'Donne une fête à tes gens' : d.split('. ')[0].replace(/\.$/, ''), b || (/toits/.test(d) ? boutonM('Réparer', { va: A.versM }) : null), [a.dataset.l], true); }); return l.length ? [aFaire(l)] : []; };
const manqueR = (A) => { const m = A.avis.map((a) => /Il te manque ([\d\s]+ pièces) pour rester (.+?)\./.exec(propre(a))).find(Boolean); return m ? `Il te manque ${m[1]} pour le rester` : ''; };
/** La carte du niveau, en court. */
const niveauR = (A) => { const x = faire('<section><div class="cadre-r niveau-m"><div class="ligne-r"><p><b></b><span class="doux"></span></p></div><span class="jauge-r"><i></i></span><p class="doux bas-m"></p></div></section>'), z = x.firstChild; z.querySelector('.ligne-r').prepend(A.img); z.querySelector('b').textContent = A.nom; z.querySelector('.doux').textContent = `${A.groupe}, ${A.niveau.toLowerCase()}`; z.querySelector('i').style.width = A.part + '%'; z.lastChild.textContent = manqueR(A) || A.encore; lier(z, A.l); return x; };
const detailR = (e, cl) => { const t = RANG_D[e.cle] || [], x = faire('<div class="metier-m"></div>'); if (/avoir/.test(e.cle)) for (const s of t) { const p = document.createElement('p'); p.className = 'doux'; p.textContent = s; x.append(p); } else { const p = document.createElement('p'); p.textContent = t.join(', '); x.append(p); } return x; };
const total = (l) => l.reduce((a, e) => a + enNombre(e.n), 0);
/** Ce qui s'ouvre au prochain niveau, et ce que celui-ci a ouvert : une rangée chacun, les noms dedans. */
const lotsR = (A) => { const s = faire('<section><h2>À poser</h2><div class="cadre-r plis-m"></div></section>'), z = s.lastChild; const un = (cle, titre, l, note) => { if (!l.length) return; const d = l.map((e) => { const x = ligneG(e.i, `${e.nom} : ${e.n}`, (RANG_D[e.cle] || []).join(', '), null, [e.l]); return x; }); if (note) d.push(faire(`<p class="doux petit-mot">${note}</p>`)); z.append(pli(cle, titre, String(total(l)), d, [])); }; un('r-ici', /^Le bon moment/.test(A.titreI) ? 'Le bon moment pour…' : `Ouvert par ton niveau`, A.ici); un('r-ensuite', A.titreE.replace(/^Ensuite, /, 'Ensuite : '), A.ensuite, 'Tu peux déjà les poser, si tu as de quoi payer.'); if (A.tard.length) z.append(pli('r-tard', 'Plus tard', String(A.tard.length), A.tard.map((t) => { const x = ligneG(null, propre(t), 'Pas encore dans le jeu', null, [t.dataset.l]); x.classList.add('pas-pret'); return x; }), [])); return s; };
const finR = (A) => (A.triche ? [faire(`<p class="doux note-r">${A.triche}</p>`)] : []);
const pageR = () => faire('<div class="essentiel-m gens-m metiers-m rang-page"></div>');
/** L'avoir, en cases. */
const avoirR = (A) => { const s = faire('<section><h2></h2><div class="grille-m"></div></section>'); s.firstChild.textContent = `Ton avoir : ${A.avoir}`;
    A.avoirs.forEach((e, i) => { const b = faire(`<button type="button" class="res-m avoir-m" data-pli="av-${i}" data-seul aria-expanded="false"><span><b></b><em></em></span></button>`), z = faire(`<div class="dedans-m cadre-r" id="pli-av-${i}" hidden></div>`); b.prepend(e.i); b.querySelector('b').textContent = e.n; b.querySelector('em').textContent = e.nom.replace('Maisons et ouvrages', 'Maisons').replace('Bêtes et charrettes', 'Bêtes').replace('Réserves et outils', 'Réserves'); lier(b, e.l); z.append(detailR(e)); s.lastChild.append(b, z); }); return s; };
/** L'escalier des niveaux ; le toucher ouvre l'échelle. */
/** Exemple de ce que vaut chaque chose : le nom, le compte, sa part de la case. La dernière ligne prend le reste. */
const VAUT_R = { maisons: [['Maison 1', '2 pièces, toit de chaume', .45], ['Maison 2', '1 pièce, toit de chaume', .39], ['Dehors', 'Puits, clôtures, bûcher', .19], ['Usure des toits', 'À réparer', 0]], meubles: [['Dormir', '4 lits, 1 berceau', .36], ['Ranger', '2 coffres, 1 étagère', .27], ['Manger et s’asseoir', '1 table, 4 tabourets', .17], ['Chauffer et cuisiner', '2 foyers', 0]], terres: [['Terre du départ', '1 600 m²', 0]], betes: [['4 moutons', '', .47], ['1 âne', '', .4], ['4 poules', '', 0]], reserves: [['Outils', '5 outils', .4], ['Matériaux', 'Comptés aux trois quarts', .44], ['Vivres', 'Ceux qui se gardent, pour moitié', 0]], pieces: [] };
const escalierR = (A) => { const la = A.echelle.findIndex((x) => x.toi), vus = A.echelle.slice(Math.max(0, la - 2), la + 3);
    const s = faire('<section><button type="button" class="cadre-r marches-m"><span class="tete-m"><b></b><em></em></span><span class="esc-m"></span><span class="doux bas-m"></span></button></section>'), m = s.firstChild; m.dataset.va = A.versE; m.setAttribute('aria-label', `${A.nom}, ${A.niveau}. Voir l’échelle`); m.querySelector('.tete-m').prepend(A.img); m.querySelector('b').textContent = A.nom; m.querySelector('em').textContent = `${A.groupe}, ${A.niveau.toLowerCase()}`; lier(m, A.l);
    vus.forEach((x, i) => { const e = faire(`<span class="${x.toi ? 'toi-m' : x.n > A.echelle[la].n ? 'apres-m' : ''}"><small></small><i style="height:${18 + i * 11}px"></i><small class="nom-e"></small></span>`); e.firstChild.textContent = x.n; e.lastChild.textContent = x.nom.replace('Franc-tenancier', 'Tenancier').replace('Maître artisan', 'Maître'); m.querySelector('.esc-m').append(e); }); m.querySelector('.bas-m').textContent = manqueR(A) || A.encore; return s; };
window.VARIANTES['Royaume · Rang'] = {
  /** Ta fortune en cases ; en toucher une dit ce qui compte. */
  B(jeu, o) {
    const A = lireRangM(jeu, o); if (!A) return; const p = pageR(), s = avoirR(A);
    p.append(...avisR(A), niveauR(A), s, lotsR(A), ...finR(A)); A.c.replaceChildren(p);
  },
  /** L'escalier : d'où tu viens, où tu es, où tu vas ; et ta fortune en une seule barre. */
  C(jeu, o) {
    const A = lireRangM(jeu, o); if (!A) return; const p = pageR(), s = escalierR(A);
    const f = faire('<section><h2></h2><div class="cadre-r plis-m"><div class="fortune-m"></div></div></section>'), t = total(A.avoirs) || 1; f.firstChild.textContent = `Ton avoir : ${A.avoir}`;
    for (const e of A.avoirs) { const i = document.createElement('i'); i.style.cssText = `flex:${Math.max(.02, enNombre(e.n) / t)};background:${COULEURS_R[e.id]}`; f.querySelector('.fortune-m').append(i); }
    A.avoirs.forEach((e, i) => { const [b, z] = pli('av-' + i, e.nom, e.n, [detailR(e)], [e.l]).children; b.dataset.seul = ''; const pt = faire('<i class="pastille-c"></i>'); pt.style.background = COULEURS_R[e.id]; b.prepend(pt); f.lastChild.append(b, z); });
    p.append(...avisR(A), s, f, lotsR(A), ...finR(A)); A.c.replaceChildren(p);
  },
  /** L'escalier de C, et les cases de B. */
  F(jeu, o) {
    const A = lireRangM(jeu, o); if (!A) return; const p = pageR(), s = avoirR(A), t = total(A.avoirs) || 1, barre = faire('<div class="fortune-m"></div>'); A.tard = [];
    for (const e of A.avoirs) { const i = document.createElement('i'); i.style.cssText = `flex:${Math.max(.02, enNombre(e.n) / t)};background:${COULEURS_R[e.id]}`; barre.append(i); } s.firstChild.after(barre);
    A.avoirs.forEach((e, i) => {
      const b = s.querySelector(`[data-pli="av-${i}"]`), z = s.querySelector(`#pli-av-${i}`), n = enNombre(e.n); b.style.setProperty('--part', COULEURS_R[e.id]); b.classList.add('part-m');
      let reste = n; const lignes = (VAUT_R[e.id] || []).map(([nom, dit, part], q, l) => { const x = q === l.length - 1 ? reste : Math.round(n * part); reste -= x; const y = faire('<div class="vaut-m"><p><b></b><span class="doux"></span></p><b></b></div>'); y.querySelector('b').textContent = nom; y.querySelector('.doux').textContent = dit; y.lastChild.textContent = x.toLocaleString('fr-FR').replace(/\u202f/g, ' '); if (x < 0) y.classList.add('moins-m'); return y; });
      const note = z.querySelector('.metier-m'); while (note.children.length > 1) note.lastChild.remove(); note.firstChild.textContent = { maisons: 'Répare tes toits, et tu retrouves ces pièces.', meubles: 'Un meuble plus beau vaut plus. Ceux que tu as rangés comptent aussi.', terres: 'Une terre achetée compte ce que tu l’as payée.', betes: 'Une bête fatiguée vaut moins : nourris-la.', reserves: 'Le frais ne compte pas : il sera bientôt mangé.', pieces: 'Les pièces de ta bourse, une par une.' }[e.id]; z.prepend(...lignes);
    });
    p.append(...avisR(A), escalierR(A), s, lotsR(A), ...finR(A)); A.c.replaceChildren(p);
  },
  E(jeu, o) { const A = lireRangM(jeu, o); if (!A) return; const p = pageR(); p.append(...avisR(A), escalierR(A), avoirR(A), lotsR(A), ...finR(A)); A.c.replaceChildren(p); },
  /** La même page qu'aujourd'hui, serrée. */
  D(jeu, o) {
    const A = lireRangM(jeu, o); if (!A) return; const p = pageR(), f = sectionM(`Ton avoir : ${A.avoir}`, []); f.lastChild.classList.add('plis-m');
    A.avoirs.forEach((e, i) => { const [b, z] = pli('av-' + i, e.nom, e.n, [detailR(e)], [e.l]).children; b.dataset.seul = ''; b.prepend(e.i); f.lastChild.append(b, z); });
    p.append(...avisR(A), niveauR(A), f, lotsR(A), ...finR(A)); A.c.replaceChildren(p);
  },
};

// ───── Les réponses du créateur aux questions de la session principale ─────
const avecReponses = () => choixVariantes['Royaume · Réserves'] === 'R';
/** Cette page a-t-elle quelque chose dans « À faire » ? On la dessine à part pour le savoir. */
function aFaireDans(D, k) {
  const N = D.ecrans[k], f = window.VARIANTES[N?.menu]?.[choixVariantes[N?.menu]]; if (!f) return false;
  const x = document.createElement('div'); x.innerHTML = deplier(N.html); try { f(x, { D, k, deplier, montrer() {}, aller() {}, lien: () => '' }); } catch { return false; } return !!x.querySelector('[data-pli=afaire]');
}
const compter = (s) => { const z = s.querySelector('#pli-afaire'); s.querySelector('[data-pli=afaire] > span').textContent = z.children.length; };
Object.assign(window.VARIANTES['Royaume · Réserves'], { R0(jeu, o) {
  const c = jeu.querySelector('.contenu'), dou = {}; for (const r of c.querySelectorAll('.stock-r.aucun')) dou[propre(r.querySelector('span').firstChild)] = propre(r.querySelector('small')).replace(' · ', ', ').replace(/, (\p{Lu})/gu, (_, a) => ', ' + a.toLowerCase());
  window.VARIANTES['Royaume · Réserves'].B(jeu, o); if (!c.querySelector('.reserves-m')) return;
  const cases = [...c.querySelectorAll('.res-m')], de = (n) => cases.find((b) => propre(b.querySelector('em')) === n), page = c.querySelector('.reserves-m');
  // Ce qui se gâte : une ligne dans « À faire ».
  const f = de('Fromage'); if (f) { const l = ligneG(f.querySelector('img'), 'Fromage : encore 3 jours', 'À manger avant qu’il se gâte', boutonM('Ranger', { reste: 'Ton personnage le met au frais.' }), [f.dataset.l], true); let s = c.querySelector('#pli-afaire')?.closest('section'); if (s) { s.querySelector('#pli-afaire').prepend(l); compter(s); } else page.prepend(aFaire([l])); }
  // D'où vient ce que l'on n'a pas.
  for (const b of cases.filter((x) => x.classList.contains('vide'))) { const n = propre(b.querySelector('em')), z = c.querySelector('#pli-' + CSS.escape(b.dataset.pli)); if (dou[n]) z.replaceChildren(ligneG(null, 'D’où cela vient', dou[n], null, [])); }
  const t = c.querySelector('[data-cle="toutes"]'), tout = Object.entries(o.D.ecrans).find(([, e]) => e.nom === 'royaume › Biens › Tout montrer')?.[0]; if (t && /Tout/.test(propre(t)) && tout) t.dataset.va = tout;
  // La mine, en rangée repliée.
  const g = c.querySelector('[data-pli="garder"]')?.parentElement; if (g) g.append(pli('mine', 'Mine et pierres', '3 filons', [['Fer, étage −1', 'Il reste 140 sur 200', 70], ['Charbon, étage −1', 'Il reste 60 sur 180', 33], ['Cuivre, étage −2', 'Il reste 96 sur 100', 96]].map(([a, b, n]) => rangM('M4 19l6-11 4 6 2-3 4 8zM14 4l5 5M16.500 3.500l4 4', a, b, null, [], false, n)).concat(rangM('M12 4l7 6-7 10L5 10zM5 10h14', 'Saphirs à tailler', '5 morceaux bruts, il en faut 3 pour une pierre', null, [], false)), []));
} });
/** Ce qui manque, dit partout de la même façon : « 9 / 21 » et une barre rouge. */
const manqueM = (jeu, o, dire) => {
  window.VARIANTES['Royaume · Réserves'].R0(jeu, o); const c = jeu.querySelector('.contenu');
  for (const [nom, manque] of [['Bois', 416], ['Blé', 1159], ['Planches', 12], ['Clous', 3]]) {
    const b = [...c.querySelectorAll('.res-m')].find((x) => propre(x.querySelector('em').firstChild) === nom); if (!b) continue;
    const n = parseInt(propre(b.querySelector('b')).replace(/\s/g, ''), 10) || 0, faut = n + manque, z = c.querySelector('#pli-' + CSS.escape(b.dataset.pli));
    b.querySelector('em').textContent = nom; b.classList.remove('vide'); b.classList.add('manque-s'); dire(b, n, manque, faut);
    b.setAttribute('aria-label', `${nom} : ${n} sur ${faut}, il en manque ${manque}`);
    z?.prepend(ligneG(null, `Il en manque ${manque.toLocaleString('fr-FR')}`, `Pour tes chantiers, il en faut ${faut.toLocaleString('fr-FR')}`, boutonM('Voir', { va: o.D.depart.ch_construire || o.D.depart.accueil, dit: 'Le chantier qui attend.' }), [], true));
  }
};
Object.assign(window.VARIANTES['Royaume · Réserves'], {
  /** Ce qu'on a sur ce qu'il faut, et une barre rouge. */
  R: (jeu, o) => manqueM(jeu, o, (b, n, m, f) => { const e = (x) => x.toLocaleString('fr-FR').replace(/\s/g, '\u00a0'), t = b.querySelector('b'); t.innerHTML = `${e(n)}<small> / ${e(f)}</small>`; b.classList.toggle('large-s', Math.max(n, f) > 999); b.lastChild.append(faire(`<span class="jauge-r mal"><i style="width:${Math.max(4, n / f * 100)}%"></i></span>`)); }),
});
Object.assign(window.VARIANTES['Royaume · Maisons'], { R(jeu, o) {
  const c = jeu.querySelector('.contenu'); window.VARIANTES['Royaume · Maisons'].D(jeu, o); const page = c.querySelector('.maisons-m'); if (!page) return;
  const ligne = (n) => [...page.querySelectorAll('section:not(:has(#pli-afaire)) .ligne-r')].find((l) => propre(l.querySelector('b')) === n), m3 = ligne('Maison 3');
  if (m3) { // Une maison prêtée à une famille : ses lits ne sont pas pour tes gens.
    m3.querySelector('.doux').textContent = 'Les Noël y vivent, toit : réparation demandée'; const h = [...page.querySelectorAll('h2')].find((x) => /^Maisons :/.test(propre(x))); h.textContent = 'Maisons : 6 lits pour 9'; const a = [...page.querySelectorAll('#pli-afaire b')].find((x) => /sans lit/.test(propre(x))); if (a) a.textContent = '3 habitants sans lit';
  }
  // Une halle n'a pas de ligne dans la page : son toit n'y paraît que lorsqu'il presse.
  const f = page.querySelector('#pli-afaire'); if (f) { const t = [...f.querySelectorAll('.ligne-r')], ou = t.filter((l) => /^Toit/.test(propre(l.querySelector('b')))).at(-1) || t[0], n = page.querySelector('[data-pli="afaire"] > span'); ou.after(rangM(TOIT_M, 'Toit troué', 'Halle 2', reparerM({ nom: 'Halle 2' }), ['afaire'], true)); n.textContent = t.length + 1; }
  for (const l of page.querySelectorAll('.ligne-r')) { const j = l.querySelector('.jauge-r.gene, .jauge-r.mal'), b = l.querySelector('.regler-m'); if (/^(Le |Puits|Four|Fumoir)/.test(propre(l.querySelector('b'))) && j && b && propre(b) === 'Voir') l.querySelector('.regler-m').before(boutonM('Réparer', { reste: `${propre(l.querySelector('b'))} est remis en état.` }, true)); }
  [...page.querySelectorAll('.regler-m')].filter((b) => propre(b) === 'Retirer').forEach((b, i) => { const l = b.closest('.ligne-r'), n = faire(`<button type="button" class="regler-m discret" data-pli="retirer-${i}" aria-expanded="false">Retirer</button>`), z = faire(`<div class="dedans-m" id="pli-retirer-${i}" hidden></div>`); z.append(ligneG(null, 'Retirer la zone ?', 'Les lieux restent, mais ne servent plus à tous', boutonM('Oui', { reste: b.dataset.rester }), [])); b.replaceWith(n); l.after(z); });
} });
Object.assign(window.VARIANTES['Royaume · Aujourd’hui'], { R(jeu, o) {
  const c = jeu.querySelector('.contenu'); window.VARIANTES['Royaume · Aujourd’hui'].B(jeu, o); const z = c.querySelector('[data-l="savoir"] .cadre-r'), l = [...(z?.children || [])]; if (l.length <= 7) return;
  z.classList.add('plis-m'); z.append(pli('autres', `Et ${l.length - 6} autres`, '', l.slice(6), []));
} });
Object.assign(window.VARIANTES['Royaume · Chasse'], { R(jeu, o) {
  const c = jeu.querySelector('.contenu'); window.VARIANTES['Royaume · Chasse'].C(jeu, o); const cases = [...c.querySelectorAll('.gibier-m')], de = (n) => cases.find((b) => propre(b.querySelector('b')) === n); if (!cases.length) return;
  for (const b of cases) if (/aucun en vue/.test(propre(b.querySelector('em')))) { delete b.dataset.va; b.dataset.rester = `Aucun ${propre(b.querySelector('b')).toLowerCase().replace(/s$/, '')} en vue pour le moment.`; }
  const k = de('Canards'), f = cases.find((b) => b.classList.contains('pas-pret')); if (k && k.dataset.rare !== undefined) { k.querySelector('em').textContent = 'rare, 3 jours'; k.classList.add('rare-m'); delete k.dataset.va; k.dataset.rester = 'Les canards sont rares : il en reviendra dans 3 jours.'; if (f) f.before(k); }
  const e = [...c.querySelectorAll('.armes-m button')].find((b) => propre(b) === 'Épieu'), z = e && c.querySelector('#pli-' + e.dataset.pli); if (z) z.append(ligneG(e.querySelector('.icone'), 'Épieu d’acier', 'Dès le niveau 14 : pour le loup et l’ours', null, []));
} });

// ───── Mon rang : Échelle, Estime, Chronique ─────
function lireEchelleM(jeu) {
  const c = jeu.querySelector('.contenu'), z = c?.querySelector('.echelle-r'); if (!z) return null; const groupes = [];
  for (const e of z.children) if (e.matches('h2')) { const [nom, de] = [...e.children].map(propre); groupes.push({ nom, de, cl: 'teinte-' + (/rang-(\d)/.exec(e.className)?.[1] || 1), l: e.dataset.l, niveaux: [] }); } else groupes.at(-1).niveaux.push({ l: e.dataset.l, n: +propre(e.querySelector('.rond-r')), nom: propre(e.querySelector('p')), seuil: propre(e.querySelector('b')).replace(/ · toi/, ''), toi: e.classList.contains('toi-r'), apres: e.classList.contains('apres-r') });
  return { c, groupes, tous: groupes.flatMap((g) => g.niveaux), suite: !!c.querySelector('.note-r') };
}
const marcheE = (x) => { const l = faire(`<div class="ligne-r marche-l${x.toi ? ' toi-l' : x.apres ? ' apres-l' : ''}"><span class="rond-m"></span><p><b></b></p><b class="seuil-m"></b></div>`); l.firstChild.textContent = x.n; l.querySelector('p b').textContent = x.nom; if (x.toi) l.querySelector('p').append(faire('<span class="doux">Tu es ici</span>')); l.lastChild.textContent = x.seuil; lier(l, x.l); return l; };
const butE = (A) => { const s = [...A.tous].reverse().find((x) => x.apres), moi = A.tous.find((x) => x.toi), p = faire('<section><div class="cadre-r but-m"><div class="ligne-r"><p><b></b><span class="doux"></span></p></div></div></section>'); p.querySelector('b').textContent = moi ? `${moi.nom}, niveau ${moi.n}` : ''; p.querySelector('.doux').textContent = s ? `Ensuite, ${s.nom} : ${s.seuil} pièces` : 'Tu es tout en haut'; return p; };
const suiteE = (A) => (A.suite ? [faire('<p class="doux note-r">La suite se découvre en montant.</p>')] : []);
/** Toi : ton portrait et ton avoir, pris de la page Rang. */
const moiE = (o) => { const T = o.D.ecrans[o.k].av ? o.D.avance : o.D, x = document.createElement('div'); x.innerHTML = o.D.ecrans[T.cles['ecran/Mon rang'] || o.D.cles['ecran/Mon rang']].html; const m = x.querySelector('.niveau-r img')?.dataset.m, img = m && o.D.images[m] ? new Image() : null; if (img) { img.src = o.D.images[m]; img.alt = ''; } return { img, avoir: propre(x.querySelector('.bornes-r span')) }; };
window.VARIANTES['Royaume · Échelle'] = {
  /** Ton rang ouvert, les autres repliés. */
  B(jeu) {
    const A = lireEchelleM(jeu); if (!A) return; const p = faire('<div class="essentiel-m gens-m echelle-m"></div>'); p.append(butE(A));
    for (const [i, g] of A.groupes.entries()) { const la = g.niveaux.some((x) => x.toi), s = faire(`<section><div class="cadre-r plis-m groupe-m ${g.cl}"></div></section>`), [b, z] = pli('e-' + i, g.nom, `niveaux ${g.de}`, g.niveaux.map(marcheE), [g.l]).children; if (la) { b.setAttribute('aria-expanded', 'true'); z.hidden = false; } s.firstChild.append(b, z); p.append(s); }
    p.append(...suiteE(A)); A.c.replaceChildren(p);
  },
  /** Un vrai escalier : chaque marche est plus longue que celle du dessous. */
  C(jeu, o) {
    const A = lireEchelleM(jeu); if (!A) return; const p = faire('<div class="essentiel-m gens-m echelle-m"></div>'), n = A.tous.length; p.append(butE(A));
    for (const g of A.groupes) { const s = faire(`<section><h2></h2><div class="monte-m ${g.cl}"></div></section>`); s.firstChild.textContent = g.nom; lier(s.firstChild, g.l); for (const x of g.niveaux) { const b = faire(`<div class="${x.toi ? 'toi-l' : x.apres ? 'apres-l' : ''}"><span></span><b></b><em></em></div>`); b.style.width = `${58 + 42 * (n - A.tous.indexOf(x)) / n}%`; b.children[0].textContent = x.n; b.children[1].textContent = x.nom; b.children[2].textContent = x.seuil; lier(b, x.l); if (x.toi) { b.classList.add('avec-toi'); const m = moiE(o), t = faire('<p class="moi-l"><span></span></p>'); if (m.img) t.prepend(m.img); t.lastChild.textContent = `Toi, ${m.avoir}`; b.append(t); } s.lastChild.append(b); } p.append(s); }
    p.append(...suiteE(A)); A.c.replaceChildren(p);
  },
  /** Tous les niveaux, en petites cases. */
  D(jeu) {
    const A = lireEchelleM(jeu); if (!A) return; const p = faire('<div class="essentiel-m gens-m echelle-m"></div>'); p.append(butE(A));
    for (const g of [...A.groupes].reverse()) { const s = faire(`<section><h2></h2><div class="grille-m ${g.cl}"></div></section>`); s.firstChild.textContent = `${g.nom}, ${g.de}`; lier(s.firstChild, g.l); for (const x of [...g.niveaux].reverse()) { const b = faire(`<div class="res-m ${x.toi ? 'toi-l' : x.apres ? 'apres-l' : 'fait-l'}"><span><b></b><em></em></span></div>`); b.querySelector('b').textContent = `${x.n}. ${x.nom}`; b.querySelector('em').textContent = x.seuil; lier(b, x.l); s.lastChild.append(b); } p.append(s); }
    p.append(...suiteE(A)); A.c.replaceChildren(p);
  },
};
function lireEstimeM(jeu, o) {
  const c = jeu.querySelector('.contenu'), secs = [...(c?.querySelectorAll('section') || [])]; if (!c?.querySelector('.cadran-r')) return null; const T = o.D.ecrans[o.k].av ? o.D.avance : o.D;
  const lire = (s, nom, qui) => ({ nom, qui, l: s.querySelector('.cadran-r').dataset.l, n: +propre(s.querySelector('.cadran-r > b')), note: propre(s.querySelector('.note-r')), causes: [...s.querySelectorAll('.ligne-r')].map((x) => ({ l: x.dataset.l, i: x.querySelector('.icone'), quoi: propre(x.querySelector('p').firstChild), quand: propre(x.querySelector('.doux')), pts: propre(x.querySelector('b')), bon: !!x.querySelector('.gagne-r') })) });
  return { c, deux: [lire(secs[0], 'Estime', 'Ceux qui vivent chez toi'), lire(secs[1], 'Réputation', 'Ce qu’on dit au loin')], effets: [...secs[2].querySelectorAll('.ligne-r')], maisons: T.cles['ecran/Logements'], impots: T.cles['ecran/Impôts'] };
}
const motE = (n) => (n >= 75 ? 'Très bonne' : n >= 55 ? 'Bonne' : n >= 45 ? 'Ordinaire' : n >= 25 ? 'Mauvaise' : 'Très mauvaise');
const bandeE = (n) => { const x = faire('<span class="bande-m"><i></i></span>'); x.firstChild.style.left = `${Math.max(1, Math.min(99, n))}%`; return x; };
const causesE = (x, A) => (x.causes.length ? x.causes.map((k) => { const va = /en panne/.test(k.quoi) ? A.maisons : /Impôts lourds/.test(k.quoi) ? A.impots : null, l = ligneG(k.i, k.quoi, [k.pts, k.quand].filter(Boolean).join(', '), va ? boutonM('Voir', { va }, true) : null, [k.l], !k.bon); if (k.bon) l.classList.add('bon-l'); return l; }) : [ligneG(null, 'Rien ne la fait bouger', x.note || 'Pour le moment', null, [])]);
const effetsE = (A) => sectionM('Ce que cela change', A.effets.map((e) => { const [a, b] = propre(e.querySelector('p')).replace(/\.$/, '').split(' : '); const l = ligneG(e.querySelector('.icone'), a, b ? majuscule(b) : '', null, [e.dataset.l]); if (!b) l.querySelector('.doux').remove(); return l; }));
window.VARIANTES['Royaume · Estime et réputation'] = {
  /** Un cadre chacune : la note, la bande, puis ce qui la fait bouger. */
  B(jeu, o) { const A = lireEstimeM(jeu, o); if (!A) return; const p = faire('<div class="essentiel-m gens-m estime-m"></div>'); for (const x of A.deux) { const s = sectionM(x.nom, []), t = faire('<div class="note-e"><p><b></b><span class="doux"></span></p><strong></strong></div>'); t.querySelector('b').textContent = motE(x.n); t.querySelector('.doux').textContent = x.qui; t.lastChild.textContent = x.n; lier(t, x.l); s.lastChild.append(t, bandeE(x.n), ...causesE(x, A)); p.append(s); } p.append(effetsE(A)); A.c.replaceChildren(p); },
  /** Deux grandes notes côte à côte ; en toucher une dit pourquoi. */
  C(jeu, o) { const A = lireEstimeM(jeu, o); if (!A) return; const p = faire('<div class="essentiel-m gens-m estime-m"></div>'), s = faire('<section><div class="deux-e"></div></section>'), z = []; A.deux.forEach((x, i) => { const b = faire(`<button type="button" class="cadre-r" data-pli="es-${i}" data-volet aria-expanded="${!i}"><strong></strong><b></b><em></em></button>`), d = faire(`<div class="dedans-m cadre-r" id="pli-es-${i}"></div>`); b.children[0].textContent = x.n; b.children[1].textContent = x.nom; b.children[2].textContent = motE(x.n); b.append(bandeE(x.n)); lier(b, x.l); d.hidden = !!i; const q = faire('<p class="doux petit-mot"></p>'); q.textContent = x.qui; d.append(q, ...causesE(x, A)); s.firstChild.append(b); z.push(d); }); s.append(...z); p.append(s, effetsE(A)); A.c.replaceChildren(p); },
};
function lireChroniqueM(jeu) {
  const c = jeu.querySelector('.contenu'), choix = c?.querySelector('[data-cle="chronique/maison"]')?.closest('.choix-r'); if (!choix) return null; const ans = [];
  for (const l of c.querySelectorAll('.chronique-r .ligne-r')) { const a = propre(l.querySelector('.an-r')); if (a && ans.at(-1)?.an !== a) ans.push({ an: a, faits: [] }); ans.at(-1)?.faits.push({ t: propre(l.querySelector('p')).replace(/\.$/, ''), l: l.dataset.l }); }
  return { c, choix, ans, suite: c.querySelector('[data-cle="chronique/suite"]'), titre: propre(c.querySelector('h2')) };
}
const signeC = (t) => (/^Naissance/.test(t) ? 'M12 20.500C7 17 3.500 13.300 3.500 9.200A4.500 4.500 0 0 1 12 7a4.500 4.500 0 0 1 8.500 2.200c0 4.100-3.500 7.800-8.500 11.300z' : /épouse/.test(t) ? 'M9 8a5 5 0 1 0 0 10A5 5 0 0 0 9 8zM15 6a5 5 0 1 0 0 10 5 5 0 0 0 0-10z' : /^Te voilà/.test(t) ? 'M4.500 19h15M4.500 16L3 6.500l5 4 4-6.500 4 6.500 5-4L19.500 16z' : /toit|maison/.test(t) ? TOIT_M : /service|installent|huit ans/.test(t) ? TRACES.toi : 'M20 4c-7 0-12 4-14 11l-2 5M6 15c5 1 11-1 14-11');
const faitC = (f) => { const l = faire(`<div class="ligne-r">${trace(signeC(f.t))}<p></p></div>`); l.lastChild.textContent = f.t; lier(l, f.l); return l; };
const pageC = (A) => { const p = faire('<div class="essentiel-m gens-m chronique-m"></div>'); p.append(A.choix); if (!A.ans.length) p.append(sectionM(A.titre, [ligneG(null, 'Rien encore', 'Cela s’écrira tout seul', null, [])])); return p; };
const finC = (A) => { if (!A.suite) return []; A.suite.className = 'regler-m discret large-m'; return [A.suite]; };
window.VARIANTES['Royaume · Chronique'] = {
  /** Une rangée par année ; la dernière est ouverte. */
  B(jeu) { const A = lireChroniqueM(jeu); if (!A) return; const p = pageC(A); if (A.ans.length) { const s = sectionM(A.titre, []); s.lastChild.classList.add('plis-m'); A.ans.forEach((a, i) => { const [b, z] = pli('an-' + i, a.an, String(a.faits.length), a.faits.map(faitC), []).children; if (!i) { b.setAttribute('aria-expanded', 'true'); z.hidden = false; } s.lastChild.append(b, z); }); p.append(s); } p.append(...finC(A)); A.c.replaceChildren(p); },
  /** Un fil : les années en titres, un dessin par moment. */
  C(jeu) { const A = lireChroniqueM(jeu); if (!A) return; const p = pageC(A); for (const a of A.ans) { const s = faire('<section><h2></h2><div class="fil-m"></div></section>'); s.firstChild.textContent = a.an; s.lastChild.append(...a.faits.map(faitC)); p.append(s); } p.append(...finC(A)); A.c.replaceChildren(p); },
};

// ───── Les nouveaux noms, choisis par le créateur le 30 décembre ─────
const NOMS_CHOISIS = { Ouvriers: 'Mes gens', Familles: 'Voisins', 'Échelle': 'Niveaux', 'Estime et réputation': 'Réputation' };
window.RENOMMER = (jeu) => {
  for (const b of jeu.querySelectorAll('.onglets button')) if (propre(b) === 'Biens') { b.dataset.rub = 'Biens'; b.querySelector('span').textContent = 'Domaine'; }
  if (choixVariantes['Royaume · Biens'] !== 'F') return;
  for (const b of jeu.querySelectorAll('[data-bulle], .ecrans-r button')) { const t = b.querySelector('b, span') || b, n = NOMS_CHOISIS[propre(t)]; if (n) t.textContent = n; }
};

// ───── Argent : Commerce, Impôts, Prêts ─────
const pieces = (n) => `${(n < 10 ? Math.round(n * 10) / 10 : Math.round(n)).toLocaleString('fr-FR').replace(/\u202f/g, ' ')} pièce${n >= 2 ? 's' : ''}`;
/** Un compteur qui marche : moins, le nombre, plus. */
const compteurA = (n, min, max, pas, change, nom) => { const x = faire('<div class="compteur-r compte-a"><button type="button">−</button><b></b><button type="button">+</button></div>'), [m, b, p] = x.children, dire = () => { b.textContent = n.toLocaleString('fr-FR').replace(/\u202f/g, ' '); m.disabled = n <= min; p.disabled = n >= max; }; m.setAttribute('aria-label', `${nom} : moins`); p.setAttribute('aria-label', `${nom} : plus`); const va = (d) => (e) => { e.stopPropagation(); n = Math.max(min, Math.min(max, n + d)); dire(); change(n); }; m.addEventListener('click', va(-pas)); p.addEventListener('click', va(pas)); x.regler = (k) => { n = Math.max(min, Math.min(max, k)); dire(); change(n); }; dire(); return x; };
/** Des boutons côte à côte, un seul choisi. */
const segmentsA = (noms, actif, choisir) => { const s = faire('<div class="segments choix-r"></div>'); noms.forEach((n, i) => { const b = faire('<button type="button"></button>'); b.textContent = n; b.setAttribute('aria-pressed', String(i === actif)); b.addEventListener('click', (e) => { e.stopPropagation(); [...s.children].forEach((x) => x.setAttribute('aria-pressed', String(x === b))); choisir(i); }); s.append(b); }); return s; };
function lireCommerceM(jeu, o) {
  const c = jeu.querySelector('.contenu'), z = c?.querySelector('.commerce-r'); if (!z) return null; const T = o.D.ecrans[o.k].av ? o.D.avance : o.D, prix = (t) => parseFloat(t.replace(/\s/g, '').replace(',', '.')) || 0;
  const haut = c.querySelector('[data-cle="commerce/marchand"]')?.closest('.choix-r'), village = !!c.querySelector('[data-cle="volet/acheter"]'), m = c.querySelector('.marchand-r');
  const offres = [...c.querySelectorAll('.offre-r')].map((l) => { const [p, a] = [...l.querySelectorAll('p .doux')].map(propre); return { l: l.dataset.l, img: l.querySelector('img'), nom: propre(l.querySelector('p b')), prix: prix(p), unite: /par ([^,]+)/.exec(p)?.[1] || '', dit: p.split(', ').slice(1).join(', ').replace(/^\d.*?, /, ''), max: prix(a.replace(/[^\d]/g, '')) }; });
  const veut = [...c.querySelectorAll('.stock-r')].map((l) => ({ l: l.dataset.l, img: l.querySelector('img'), nom: propre(l.querySelector('span')), prix: prix(propre(l.querySelector('b'))) }));
  const betes = [...c.querySelectorAll('.cage-r, .ligne-r:has([data-cle^="bete/"])')].map((l) => { const bs = [...l.querySelectorAll('button')], n = propre(l.querySelector('p b')).replace(/^Une? /, ''), r = propre(l.querySelector('.manque-r')).replace(/\.$/, ''); return { l: l.dataset.l, i: l.querySelector('.icone'), nom: majuscule(n), prix: enNombre(propre(bs[0]).split(',').at(-1)), lot: bs[1] && { n: /^Quatre/.test(propre(bs[1])) ? 4 : 2, prix: enNombre(propre(bs[1]).split(',').at(-1)) }, raison: r }; });
  return { c, haut, village, la: z.classList.contains('ouvert'), quand: propre(m?.querySelector('.doux')), portrait: m?.querySelector('img'), lm: m?.dataset.l, offres, veut, betes, bras: c.querySelector('.avis-r'), carte: o.D.depart.accueil, voisins: T.cles['ecran/Familles'] || o.D.cles['ecran/Familles'] };
}
const pageA = (cl) => faire(`<div class="essentiel-m gens-m argent-m ${cl || ''}"></div>`);
const marchandA = (A) => { const loin = A.la && A.betes.some((b) => /Approche-toi/.test(b.raison)), s = sectionM('', [ligneG(A.portrait, A.la ? 'Le marchand est là' : 'Le marchand est en route', A.la ? A.quand.replace(/^Il est là /, 'Il reste ') + ', avec 120 pièces' : A.quand.replace(' : ', ', '), A.la ? boutonM('Y aller', { va: A.carte, dit: 'Ton personnage va le voir.' }, !loin) : null, [A.lm], loin)]); if (loin) s.querySelector('.doux').textContent += '. Approche-toi pour échanger'; s.firstChild.remove(); return s; };
/** Le compte, en bas : ce que l'on reçoit ou paie. */
const compteA = () => { const f = faire('<div class="total-a"><p><b>Ton panier est vide</b><span class="doux">Touche ce que tu veux échanger</span></p><button type="button" class="regler-m discret">Vider</button><button type="button" class="regler-m">Conclure</button></div>'), panier = new Map(), vides = []; const refaire = () => { let s = 0, q = 0; for (const [x, n] of panier) { q += n; s += x.sens * (x.sens > 0 ? x.prix * Math.min(n, 20) + x.prix / 2 * Math.max(0, n - 20) : x.prix * n); } const [b, d] = f.querySelector('p').children; b.textContent = !q ? 'Ton panier est vide' : s >= 0 ? `Tu reçois ${pieces(s)}` : `Tu paies ${pieces(-s)}`; d.textContent = q ? [...panier].filter(([, n]) => n).map(([x, n]) => `${n} ${x.nom.toLowerCase()}`).slice(0, 2).join(', ') + ([...panier].filter(([, n]) => n).length > 2 ? '…' : '') : 'Touche ce que tu veux échanger'; d.classList.toggle('mal-m', s > 120); if (s > 120) d.textContent = 'Il n’a que 120 pièces'; for (const x of f.querySelectorAll('button')) x.disabled = !q; }; f.children[1].addEventListener('click', (e) => { e.stopPropagation(); vides.forEach((g) => g(0)); }); f.children[2].addEventListener('click', (e) => { e.stopPropagation(); vides.forEach((g) => g(0)); dire('Affaire conclue.'); }); refaire(); return { f, mettre: (x, n) => { panier.set(x, n); refaire(); }, vides }; };
/** Exemple : ce que vend le marchand, au prix du jeu (un quart de plus que la valeur). */
const VEND_A = [['Fer', 10, 'barre', 12], ['Clous', 4.3, 'poignée', 30], ['Laine', 6.3, 'toison', 8], ['Fromage', 15.3, 'meule', 4], ['Planches', 2.7, 'planche', 40]];
const imageDe = (nom) => { for (const e of Object.values(D.ecrans)) { const m = new RegExp(`<img class="image-res" data-m="([^"]+)"[^>]*><span>${nom}<`).exec(e.html); if (m) { const i = new Image(); i.className = 'image-res'; i.alt = ''; i.src = D.images[m[1]]; return i; } } return faire('<i></i>'); };
const casesA = (l, C, sens, cle) => { const g = faire('<div class="grille-m"></div>'); l.forEach((x, i) => { x.sens = sens; const b = faire(`<button type="button" class="res-m prix-a" data-pli="${cle}-${i}" data-seul aria-expanded="false"><span><b></b><em></em></span><i class="combien-a" hidden></i></button>`), z = faire(`<div class="dedans-m cadre-r" id="pli-${cle}-${i}" hidden><div class="paie-m"><p><b></b><span class="doux"></span></p></div></div>`), q = b.querySelector('.combien-a'); b.prepend(x.img); b.querySelector('b').textContent = x.nom; b.querySelector('em').textContent = pieces(x.prix); lier(b, x.l || ''); z.querySelector('b').textContent = `${pieces(x.prix)} par ${x.unite}`; z.querySelector('.doux').textContent = sens > 0 ? `Tu en as ${x.max}` : `Il en a ${x.max}`; const k = compteurA(0, 0, x.max, 1, (n) => { q.textContent = n; q.hidden = !n; C.mettre(x, n); }, x.nom), d = faire('<button type="button" class="regler-m discret">+ 10</button>'); let v = 0; d.addEventListener('click', (e) => { e.stopPropagation(); v = +k.children[1].textContent.replace(/\D/g, ''); k.regler(v + 10); }); C.vides.push(k.regler); z.firstChild.append(k, d); g.append(b, z); }); return g; };
const lignesA = (l, C, sens) => { const c = faire('<div class="cadre-r"></div>'); for (const x of l) { x.sens = sens; const y = ligneG(x.img, x.nom, `${pieces(x.prix)}, ${sens > 0 ? 'tu en as' : 'il en a'} ${x.max}`, null, [x.l || '']), k = compteurA(0, 0, x.max, 1, (n) => C.mettre(x, n), x.nom); C.vides.push(k.regler); y.append(k); c.append(y); } return c; };
const betesA = (A) => { const c = faire('<div class="cadre-r"></div>'); for (const x of A.betes) { const r = /Approche-toi|passage/.test(x.raison) ? '' : /enclos par/.test(x.raison) ? 'Plus de place dans l’enclos' : /d’abord un enclos/.test(x.raison) ? 'Il faut un enclos' : x.raison, y = ligneG(x.i, x.nom, `${pieces(x.prix)}${r ? '. ' + r : ''}`, null, [x.l], !!r); if (A.la) { const un = boutonM('Acheter', { reste: `${x.nom} : c’est à toi.` }, true); if (x.lot) { const p = boutonM(`Par ${x.lot.n}`, { reste: `${x.lot.n} pour ${pieces(x.lot.prix)}.` }, true); p.classList.add('court-a'); if (r) p.classList.add('pas-encore'); y.append(p); } if (r) un.classList.add('pas-encore'); y.append(un); } c.append(y); } return c; };
const vendA = () => VEND_A.map(([nom, prix, unite, max]) => ({ nom, prix, unite, max, img: imageDe(nom) }));
const absentA = (A) => { const s = faire('<section><h2>Il t’achèterait</h2><div class="grille-m"></div></section>'); for (const x of A.veut) { const b = faire('<div class="res-m prix-a"><span><b></b><em></em></span></div>'); b.prepend(x.img); b.querySelector('b').textContent = x.nom; b.querySelector('em').textContent = pieces(x.prix); lier(b, x.l); s.lastChild.append(b); } const t = faire('<section><h2>Il vendra</h2><div class="cadre-r plis-m"></div></section>'); t.lastChild.append(pli('a-betes', 'Des bêtes et une charrette', String(A.betes.length), [...betesA(A).children], [])); return [s, faire('<p class="doux note-r">Prix d’une unité. Il a 120 pièces à chaque passage.</p>'), t]; };
/** Au village : acheter aux familles, leur vendre, commander un meuble. */
const villageA = (A, p) => {
  if (A.bras) { const t = propre(A.bras.querySelector('p')), m = /Les (.+?) ont trop d’ouvrage : ils voudraient (.+?) pendant (\d+ jours), pour (\d+ pièces)/.exec(t) || [], [non, oui] = A.bras.querySelectorAll('button'), l = ligneG(A.bras.querySelector('.icone'), `Les ${m[1]} veulent ${m[2]}`, `${m[3]}, pour ${m[4]}`, null, [A.bras.querySelector('.ligne-r').dataset.l], true); non.className = 'regler-m discret'; oui.className = 'regler-m'; oui.textContent = 'Oui'; non.textContent = 'Non'; oui.setAttribute('aria-label', 'Accepter'); non.setAttribute('aria-label', 'Refuser'); oui.dataset.rester = `${m[2]} part chez les ${m[1]}.`; non.dataset.rester = 'Tu refuses.'; non.classList.add('court-a'); oui.classList.add('court-a'); l.append(non, oui); p.append(aFaire([l])); }
  const z = [0, 1, 2].map(() => faire('<div></div>')), montre = (i) => z.forEach((x, j) => { x.hidden = i !== j; }), seg = segmentsA(['Acheter', 'Leur vendre', 'Commander'], 0, montre); seg.classList.add('sens-a');
  const c = faire('<div class="cadre-r"></div>'); for (const x of A.offres) { const y = ligneG(x.img, x.nom, `${pieces(x.prix)}, ils en ont ${x.max}`, null, [x.l]), b = boutonM('Acheter', { reste: '' }); b.hidden = true; const k = compteurA(0, 0, x.max, 1, (n) => { b.hidden = !n; b.textContent = `Payer ${Math.max(1, Math.round(n * x.prix))}`; b.dataset.rester = `${n} pour ${pieces(Math.max(1, Math.round(n * x.prix)))}.`; }, x.nom); y.append(k); c.append(y); const w = faire('<div class="payer-a"></div>'); w.append(b); c.append(w); } z[0].append(c);
  const e = faire('<div class="cadre-r"></div>'); for (const [n, a, voisin] of [['Pain', 78, 'chez les Huet : 1,4 pièce'], ['Légumes', 23, 'chez les Noël : 2,1 pièces'], ['Bois', 124, 'Personne d’autre n’en vend']]) { const x = faire('<div class="etal-a"></div>'), y = ligneG(imageDe(n), n, `Tu en as ${a}, ${voisin.toLowerCase().replace('huet', 'Huet').replace('noël', 'Noël')}`, null, []); x.append(y, segmentsA(['Non', 'Bas', 'Juste', 'Haut'], 0, () => {})); e.append(x); } z[1].append(e, faire('<p class="doux note-r">Choisis un prix : ils viendront en chercher tous les six jours, si tu n’es pas plus cher que le voisin.</p>'));
  z[2].append(sectionM('', [ligneG(faire(trace(TRACES.travaux)), 'Personne ne fait de meubles ici', 'Il faut un menuisier ou un forgeron', boutonM('Chercher', { va: A.voisins, dit: 'Faire venir une famille, en bas.' }), [])]).lastChild); montre(0); p.append(seg, ...z);
};
const commerceA = (jeu, o, vue) => { const A = lireCommerceM(jeu, o); if (!A) return; const p = pageA(A.la ? 'avec-total' : ''); if (A.haut) { A.haut.classList.add('haut-a'); p.append(A.haut); } if (A.village) villageA(A, p); else { p.append(marchandA(A)); if (!A.la) p.append(...absentA(A)); else vue(A, p, compteA()); } A.c.replaceChildren(p); };
window.VARIANTES['Royaume · Commerce'] = {
  /** Des cases avec les prix ; en toucher une ouvre son compteur. */
  B(jeu, o) { commerceA(jeu, o, (A, p, C) => { const z = [casesA(A.offres, C, 1, 've'), casesA(vendA(), C, -1, 'ac'), betesA(A)], m = (i) => z.forEach((x, j) => { x.hidden = i !== j; }), s = segmentsA(['Vendre', 'Acheter', 'Bêtes'], 0, m); z.forEach((x, i) => { x.dataset.panneau = ''; x.ouvrir = () => s.children[i].click(); }); s.classList.add('sens-a'); m(0); p.append(s, ...z, faire('<p class="doux note-r">Plus de 20 de la même chose : moitié prix.</p>'), C.f); }); },
  /** Une ligne par chose, avec son compteur, comme aujourd'hui mais serrée. */
  C(jeu, o) { commerceA(jeu, o, (A, p, C) => { const z = [lignesA(A.offres, C, 1), lignesA(vendA(), C, -1), betesA(A)], m = (i) => z.forEach((x, j) => { x.hidden = i !== j; }), s = segmentsA(['Vendre', 'Acheter', 'Bêtes'], 0, m); z.forEach((x, i) => { x.dataset.panneau = ''; x.ouvrir = () => s.children[i].click(); }); s.classList.add('sens-a'); m(0); p.append(s, ...z, faire('<p class="doux note-r">Plus de 20 de la même chose : moitié prix.</p>'), C.f); }); },
};
function lireImpotsM(jeu) {
  const c = jeu.querySelector('.contenu'), l = [...(c?.querySelectorAll('.impot-r') || [])]; if (!l.length) return null;
  return { c, impots: l.map((x) => ({ l: x.dataset.l, nom: propre(x.querySelector('p b')), parAn: enNombre(propre(x.querySelector('p .doux'))), taux: +x.querySelector('input').value, porte: propre(x.lastElementChild).replace(/\.$/, '') })), effets: [...c.querySelectorAll('section:last-of-type .ligne-r')].map((e) => ({ l: e.dataset.l, i: e.querySelector('.icone') })), estime: enNombre(propre([...c.querySelectorAll('.ligne-r p')].find((p) => /^Estime/.test(propre(p))))) };
}
const motT = (t) => (t === 0 ? ['Aucun', 'bien'] : t <= 25 ? ['Supportable', 'bien'] : t <= 40 ? ['Lourd', 'gene'] : ['Insoutenable', 'mal']);
/** Exemple de ce que fait un taux ; dans le jeu, c'est `essayerImpots`. */
const effetT = (x, t) => ({ parAn: Math.round((x.parAn / Math.max(1, x.taux)) * t), va: t === 0 ? 'Très bien' : t <= 25 ? 'Bien' : t <= 40 ? 'Difficilement' : 'Mal', estime: Math.round(8 - 0.3 * t) });
const effetsA = (A, forme) => { const x = A.impots[0], noms = ['Pièces par an', 'Les familles', `Estime : ${A.estime}`]; let boite, cases; if (forme === 'cases') { boite = faire('<section><h2>Ce que cela fait</h2><div class="grille-m trois-a"></div></section>'); cases = noms.map((n, i) => { const b = faire('<div class="res-m"><span><b></b><em></em></span></div>'); b.querySelector('em').textContent = n; lier(b, A.effets[i]?.l || ''); boite.lastChild.append(b); return b.querySelector('b'); }); } else { boite = sectionM('Ce que cela fait', noms.map((n, i) => { const l = ligneG(A.effets[i]?.i, ['Rentre par an', 'Les familles s’en sortent', `Estime : ${A.estime}`][i], '', faire('<b class="vaut-a"></b>'), [A.effets[i]?.l || '']); l.querySelector('.doux').remove(); return l; })); cases = [...boite.querySelectorAll('.vaut-a')]; } return { boite, peindre: (t) => { const e = effetT(x, t); [`${e.parAn}`, e.va, `${e.estime > 0 ? '+' : e.estime < 0 ? '−' : ''}${Math.abs(e.estime)} par saison`].forEach((s, i) => { cases[i].textContent = i || forme === 'cases' ? s : s + ' pièces'; cases[i].className = `${forme === 'cases' ? '' : 'vaut-a '}${i === 1 ? motT(t)[1] : i === 2 && e.estime < 0 ? 'mal' : 'bien'}-t`; }); } }; };
const finImpots = (A, depart) => { const g = faire('<div class="gestes-m deux-a"></div>'), a = boutonM('Appliquer', { reste: 'C’est dit : tout le monde le sait au village.' }); g.append(boutonM('Faire grâce', { reste: 'Personne ne te doit rien pendant 12 jours.' }, true), a); return { boite: [g, faire('<p class="doux note-r">Chaque famille porte sa part tous les six jours. Faire grâce arrête tout 12 jours, et l’estime monte de 15.</p>')], peindre: (t) => { a.disabled = t === depart; a.classList.toggle('pas-encore', t === depart); } }; };
window.VARIANTES['Royaume · Impôts'] = {
  /** Le curseur d'aujourd'hui, serré, et trois cases pour ce que cela fait. */
  B(jeu) { const A = lireImpotsM(jeu); if (!A) return; const p = pageA(), E = effetsA(A, 'cases'), F = finImpots(A, A.impots[0].taux); for (const x of A.impots) { const s = sectionM('', [faire('<div class="impot-a"><p><b></b><strong></strong></p><input type="range" min="0" max="60"><p class="doux"></p></div>')]), i = s.querySelector('input'), [h, , b] = s.querySelector('.impot-a').children, k = compteurA(x.taux, 0, 100, 1, (n) => { i.value = n; peindre(n); }, x.nom); s.firstChild.remove(); h.firstChild.textContent = x.nom; b.textContent = x.porte; lier(s.lastChild, x.l); i.value = x.taux; i.setAttribute('aria-label', x.nom); const peindre = (t) => { const [m, c] = motT(t); h.lastChild.textContent = `${t} %, ${m.toLowerCase()}`; h.lastChild.className = c + '-t'; i.style.setProperty('--t', `${(t / 60) * 100}%`); E.peindre(t); F.peindre(t); }; i.addEventListener('input', () => k.regler(+i.value)); const r = faire('<div class="rang-a"></div>'); i.replaceWith(r); r.append(i, k); peindre(x.taux); p.append(s); } p.append(E.boite, ...F.boite); A.c.replaceChildren(p); },
  /** Quatre choix tout faits, et un compteur pour ajuster. */
  C(jeu) { const A = lireImpotsM(jeu); if (!A) return; const p = pageA(), E = effetsA(A, 'lignes'), F = finImpots(A, A.impots[0].taux), T = [0, 10, 25, 40]; for (const x of A.impots) { const z = faire('<div class="impot-a"><p><b></b><strong></strong></p></div>'), h = z.firstChild, seg = segmentsA(['Aucun', 'Léger', 'Moyen', 'Lourd'], T.indexOf(x.taux), (i) => k.regler(T[i])); h.firstChild.textContent = x.nom; const peindre = (t) => { const [m, c] = motT(t); h.lastChild.textContent = m; h.lastChild.className = c + '-t'; [...seg.children].forEach((b, i) => b.setAttribute('aria-pressed', String(T[i] === t))); E.peindre(t); F.peindre(t); }; const k = compteurA(x.taux, 0, 100, 1, (n) => peindre(n), x.nom), l = faire('<div class="reglage-m"><b>Pour cent</b></div>'); l.append(k); z.append(seg, l); const s = sectionM('', [z]); s.firstChild.remove(); lier(s.lastChild, x.l); peindre(x.taux); p.append(s); } p.append(E.boite, ...F.boite); A.c.replaceChildren(p); },
};
function lirePretsM(jeu) {
  const c = jeu.querySelector('.contenu'), l = [...(c?.querySelectorAll('[data-cle^="preteur/"]') || [])]; if (!l.length) return null;
  const dettes = [...c.querySelectorAll('.avis-r')].map((d) => { const [q, n] = propre(d.querySelector('.ligne-r b')).split(' : '), note = propre(d.querySelector('.note-r')), del = d.querySelector('[data-cle^="delai/"]'); return { l: d.querySelector('.ligne-r').dataset.l, l2: d.querySelectorAll('.ligne-r')[1]?.dataset.l, i: d.querySelector('.icone'), qui: q, du: enNombre(n), jours: enNombre(propre(d.querySelector('.ligne-r span'))), gage: /garantie : (.+?)\./.exec(note)?.[1] || '', delai: del && enNombre(propre(del).split('+')[1]) }; });
  return { c, dettes, preteurs: l.map((b) => ({ l: b.dataset.l, id: b.dataset.cle.slice(8), i: b.querySelector('.icone'), nom: propre(b.querySelector('b')), dit: propre(b.querySelector('span')).replace(/\.$/, '').replace('Par lettre : réponse en', 'Par lettre, réponse en'), non: b.disabled, max: propre(b.lastElementChild) })) };
}
const GAGES_A = [['Armoire', 120], ['Âne', 180], ['Lit à colonnes', 90], ['Maison 2', 812]];
const detteA = (d, forme) => {
  const pres = d.jours <= 12, x = faire('<div class="dette-a"></div>'); let n = d.du; const rendre = boutonM('Rendre', { reste: '' }), dire2 = () => { rendre.dataset.rester = `${n} pièces rendues.`; }; dire2(); x.append(ligneG(d.i, `${d.qui} : ${d.du} pièces`, `À rendre dans ${d.jours} jours`, null, [d.l], pres));
  if (forme === 'barre') { const j = faire('<div class="temps-a"><span class="jauge-r"><i></i></span></div>'); j.querySelector('i').style.width = `${Math.min(100, (d.jours / 48) * 100)}%`; x.append(j); }
  const r = faire('<div class="paie-m"><p><b>Combien ?</b><span class="doux">Tout, ou une partie</span></p></div>'); r.append(compteurA(d.du, 1, d.du, 10, (k) => { n = k; dire2(); }, 'Combien rendre'), rendre); lier(r, d.l2 || ''); x.append(r);
  if (d.delai) x.append(ligneG(null, '12 jours de plus', `Pour ${d.delai} pièces`, boutonM('Demander', { reste: 'Tu as 12 jours de plus.' }, true), [])); x.append(ligneG(null, `En garantie : ${d.gage}`, 'Si tu ne rends pas, il la prend, et ne te prête plus pendant un an', null, [])); return x;
};
/** Emprunter : combien, contre quoi, et ce que l'on rendra. */
const emprunterA = (q) => {
  const x = faire('<div class="emprunt-a"></div>'), max = enNombre(q.max) || 1200; let somme = 100; const pris = new Set(), total = faire('<div class="paie-m"><p><b></b><span class="doux"></span></p></div>'), b = boutonM(/lettre/.test(q.dit) ? 'Écrire' : 'Emprunter', { reste: '' }); total.append(b);
  const peindre = () => { const g = GAGES_A.filter(([n]) => pris.has(n)).reduce((a, [, v]) => a + v, 0), ok = g >= somme; total.querySelector('b').textContent = `Tu rendras ${pieces(Math.round(somme * 1.1))}`; const d = total.querySelector('.doux'); d.textContent = ok ? 'Dans un an ; moins si tu rends plus tôt' : `Il manque ${pieces(somme - g)} de garantie`; d.classList.toggle('mal-m', !ok); b.disabled = !ok; b.classList.toggle('pas-encore', !ok); b.dataset.rester = /lettre/.test(q.dit) ? 'Ta lettre est en route.' : `Tu reçois ${somme} pièces.`; };
  const r = faire('<div class="reglage-m"><b>Tu reçois</b></div>'); r.append(compteurA(100, 20, max, 20, (k) => { somme = k; peindre(); }, 'Somme')); const g = faire('<div class="grille-m deux-g"></div>'); for (const [n, v] of GAGES_A) { const c = faire('<button type="button" class="res-m" aria-pressed="false"><span><b></b><em></em></span></button>'); c.querySelector('b').textContent = n; c.querySelector('em').textContent = pieces(v); c.addEventListener('click', (e) => { e.stopPropagation(); if (!pris.delete(n)) pris.add(n); c.setAttribute('aria-pressed', String(pris.has(n))); peindre(); }); g.append(c); }
  x.append(r, faire('<p class="sous-a">Ta garantie : touche ce que tu mets en jeu</p>'), g, total); peindre(); return x;
};
const pageP2 = (A, forme) => { const p = pageA(); const pres = A.dettes.filter((d) => d.jours <= 12); if (pres.length) p.append(aFaire(pres.map((d) => ligneG(d.i, `Rends ${d.du} pièces`, `Dans ${d.jours} jours`, boutonM('Rendre', { reste: 'C’est rendu.' }), [d.l], true)))); if (A.dettes.length) p.append(sectionM(A.dettes.length > 1 ? 'Tes dettes' : 'Ta dette', A.dettes.map((d) => detteA(d, forme)))); return p; };
window.VARIANTES['Royaume · Prêts'] = {
  /** Une ligne par prêteur ; la toucher ouvre la demande dessous. */
  B(jeu) { const A = lirePretsM(jeu); if (!A) return; const p = pageP2(A, ''), s = sectionM('Emprunter', []); s.lastChild.classList.add('plis-m'); A.preteurs.forEach((q, i) => { const b = faire(`<button type="button" class="pli-m qui-m${q.non ? ' pas-pret' : ''}" data-pli="pr-${i}" data-seul aria-expanded="false"><span class="texte-m"><b></b><em></em></span><small></small></button>`), z = faire(`<div class="dedans-m" id="pli-pr-${i}" hidden></div>`); b.prepend(q.i); b.querySelector('b').textContent = q.nom; b.querySelector('em').textContent = q.dit; b.querySelector('small').textContent = q.max; lier(b, q.l); z.append(q.non ? ligneG(null, 'Pas maintenant', q.dit, null, []) : emprunterA(q)); s.lastChild.append(b, z); }); p.append(s); A.c.replaceChildren(p); },
  /** Trois cases pour choisir à qui ; la dette avec le temps qui reste. */
  C(jeu) { const A = lirePretsM(jeu); if (!A) return; const p = pageP2(A, 'barre'), s = faire('<section><h2>Emprunter à qui ?</h2><div class="grille-m trois-a"></div></section>'); A.preteurs.forEach((q, i) => { const b = faire(`<button type="button" class="res-m preteur-a${q.non ? ' pas-pret' : ''}" data-pli="pr-${i}" data-seul aria-expanded="false"><b></b><em></em></button>`), z = faire(`<div class="dedans-m cadre-r" id="pli-pr-${i}" hidden></div>`); b.prepend(q.i); b.querySelector('b').textContent = q.nom.replace('Le seigneur du pays', 'Le seigneur'); b.querySelector('em').textContent = q.max; lier(b, q.l); const t = faire('<p class="doux petit-mot"></p>'); t.textContent = q.dit; z.append(t); if (!q.non) z.append(emprunterA(q)); s.lastChild.append(b, z); }); p.append(s); A.c.replaceChildren(p); },
};

// ───── Le Menu : la feuille, l'Aide, la sauvegarde ─────
const ALLURES_M = [0, 5, 10, 20];
const etatMenu = { reglages: false, triche: false, vite: 0, choix: 'Bois', combien: 10 };
const REGLER_M = 'M4 7h8M16 7h4M4 17h4M12 17h8M14 4.500v5M10 14.500v5', TRICHE_M = 'M5 19.500L15 9.500M13 7.500l3.500 3.500M18 3v4M16 5h4M20 12v3M18.500 13.500h3M8.500 4v3M7 5.500h3';
/** Lit la feuille du Menu : ses boutons gardent le rang qu'ils ont dans le jeu, c'est lui qui dit où ils mènent. */
function lireMenuM(jeu, o) {
  const m = jeu.querySelector('.tiroir .menu'); if (!m) return null;
  const tous = [...jeu.querySelectorAll('button,summary,input')], vers = (n, nom, id) => { const b = [...m.querySelectorAll('.grille-menu button')].find((x) => n.test(propre(x))); return { id, nom: nom || propre(b), i: b.querySelector('svg'), renvoi: id === 'pays' ? '' : `${o.k}:${tous.indexOf(b)}` }; };
  if (!o.meme) etatMenu.reglages = false;
  const [apparence] = m.querySelectorAll('.apparence'), pluie = m.querySelector('.reglage-ciel .segments'), actif = (s) => propre(s.querySelector('[aria-pressed="true"]'));
  return { m, tiroir: jeu.querySelector('.tiroir'), date: propre(m.querySelector('.calendrier')), apparence, pluie, ditPluie: actif(pluie), ditApparence: ['Clair', 'Sombre', 'Selon l’heure'][reglage ?? 2],
    aide: vers(/^Aide/, '', 'aide'), sauver: vers(/^Sauvegarder/, 'Sauvegarder', 'sauver'), pays: vers(/^Changer/, '', 'pays'), toits: vers(/toits/, '', 'toits') };
}
const menerM = (b, x) => { if (x.renvoi) b.dataset.renvoi = x.renvoi; else b.dataset.rester = 'Dans le jeu, la liste de tes pays s’ouvre ici.'; b.setAttribute('aria-label', x.nom); lier(b, x.id); return b; };
const boutonMenu = (texte, x) => { const b = boutonM(texte, { reste: '' }, true); delete b.dataset.rester; menerM(b, x); delete b.dataset.l; return b; };
const reglageM = (titre, segments, id, sous) => { const d = faire('<div class="regle-menu"><p><b></b><span class="doux"></span></p></div>'); d.querySelector('b').textContent = titre; if (sous) d.querySelector('.doux').textContent = sous; else d.querySelector('.doux').remove(); d.append(segments); lier(d, id); return d; };
const PLUIE_M = 'Si le jeu ralentit, choisis Légères ou Coupées';
/** Les ressources du jeu, avec leur image : relevées dans les pages Réserves. */
let ressourcesM = null;
const lireRessources = (o) => (ressourcesM ||= (() => { const l = new Map(), x = document.createElement('div'); for (const e of Object.values(o.D.ecrans)) if (/Réserves$/.test(e.menu)) { x.innerHTML = e.html; for (const s of x.querySelectorAll('.stock-r')) { const i = s.querySelector('img[data-m]'), n = propre(s.querySelector('span')?.firstChild); if (i && n && !l.has(n)) l.set(n, o.D.images[i.dataset.m]); } } return l; })());
const basculeM = (texte, oui) => { const b = faire(`<button type="button" class="bascule-triche" role="switch" aria-checked="${!!oui}"><span></span><i></i></button>`); b.firstChild.textContent = texte; return b; };
/** La triche : éteinte, une ligne ; allumée, trois petits blocs. */
function tricheM(o) {
  const z = faire('<div class="triche-m"></div>');
  const dessiner = () => {
    const dire1 = z.closest('.dedans-m')?.previousElementSibling?.querySelector('span'); if (dire1) dire1.textContent = etatMenu.triche ? 'Allumée' : 'Éteinte';
    if (!etatMenu.triche) {
      const l = ligneG(null, 'Pour essayer', 'Des ressources, aller plus vite, plus de besoins', null, []), b = faire('<button type="button" class="regler-m discret">Allumer</button>'); l.append(b);
      b.addEventListener('click', (e) => { e.stopPropagation(); const s = ligneG(null, 'Allumer la triche ?', 'Ton pays en gardera la marque. Tu peux l’éteindre quand tu veux.', null, []), oui = faire('<button type="button" class="regler-m">Oui</button>'); oui.addEventListener('click', (f) => { f.stopPropagation(); etatMenu.triche = true; dessiner(); mesurer(); }); s.append(oui); if (l.nextSibling) l.nextSibling.remove(); else l.after(s); });
      return z.replaceChildren(l);
    }
    const R = lireRessources(o), tous = [...new Set(['Bois', 'Pierre', 'Pain', 'Pièces', 'Planches', 'Paille', 'Clous', ...R.keys()])], grille = faire('<div class="puces-m"></div>'), cherche = faire('<input type="search" class="cherche-m" placeholder="Chercher une ressource" aria-label="Chercher une ressource">');
    const donner = faire('<button type="button" class="regler-m donner-m"></button>'), dire2 = () => { donner.textContent = `Donner ${etatMenu.combien}`; donner.setAttribute('aria-label', `Donner : ${etatMenu.choix}, ${etatMenu.combien}`); };
    const montrerP = () => { const q = cherche.value.trim().toLowerCase(), l = q ? tous.filter((n) => n.toLowerCase().includes(q)).slice(0, 8) : tous.slice(0, 7); grille.replaceChildren(...(l.length ? l.map((n) => { const b = faire('<button type="button"><span></span></button>'); if (R.get(n)) b.prepend(faire(`<img alt="" src="${R.get(n)}">`)); b.lastChild.textContent = n; b.setAttribute('aria-pressed', String(n === etatMenu.choix)); b.addEventListener('click', (e) => { e.stopPropagation(); etatMenu.choix = n; montrerP(); dire2(); }); return b; }) : [faire('<p class="doux">Rien de ce nom.</p>')])); };
    cherche.addEventListener('input', montrerP);
    const c = compteurA(etatMenu.combien, 1, 9999, 1, (n) => { etatMenu.combien = n; dire2(); }, 'Quantité'), plus = [10, 100].map((n) => { const b = faire(`<button type="button" class="regler-m discret court-m">+${n}</button>`); b.addEventListener('click', (e) => { e.stopPropagation(); c.regler((etatMenu.combien === 1 ? 0 : etatMenu.combien) + n); }); return b; });
    donner.addEventListener('click', (e) => { e.stopPropagation(); dire(`${etatMenu.choix} : ${etatMenu.combien} de plus.`); });
    const ligne = faire('<div class="combien-m"></div>'); ligne.append(c, ...plus, donner);
    const ouvriers = basculeM('Mes ouvriers aussi'); ouvriers.hidden = !etatMenu.vite;
    const vite = segmentsA(ALLURES_M.map((v) => (v ? `×${v}` : 'Normal')), etatMenu.vite, (i) => { etatMenu.vite = i; ouvriers.hidden = !i; });
    const eteindre = faire('<button type="button" class="regler-m discret">Éteindre</button>'); eteindre.addEventListener('click', (e) => { e.stopPropagation(); etatMenu.triche = false; dessiner(); mesurer(); });
    const h = (t) => { const x = faire('<h3></h3>'); x.textContent = t; return x; }, fin = faire('<div class="combien-m fin-m"></div>'); fin.append(boutonM('Tout remplir', { reste: 'Tout le monde est rassasié, reposé et au chaud.' }, true), eteindre);
    z.replaceChildren(h('Donner'), grille, cherche, ligne, h('Je travaille plus vite'), vite, ouvriers, h('Sans faim, ni froid, ni sommeil'), basculeM('Mon personnage'), basculeM('Mes gens et mes bêtes'), fin); montrerP(); dire2();
  };
  dessiner(); return z;
}
const pliTriche = (o) => pli('menu-triche', 'Triche', etatMenu.triche ? 'Allumée' : 'Éteinte', [tricheM(o)], ['triche']);
const pageMenuM = (A, ...l) => { const p = faire('<div class="essentiel-m menu-m"></div>'); if (A.date) { const d = faire('<p class="date-m"></p>'); d.textContent = A.date; p.append(d); } p.append(...l); return p; };
window.VARIANTES['Menu'] = {
  /** Des lignes, dans les mêmes cadres que Royaume. */
  B(jeu, o) {
    const A = lireMenuM(jeu, o); if (!A) return;
    const rang = (x, titre, suite, mot) => rangM(x.i.cloneNode(true), titre, suite, boutonMenu(mot, x), [x.id]), s = sectionM('À l’écran', [reglageM('Apparence', A.apparence, 'apparence'), reglageM('Pluie et neige', A.pluie, 'pluie', PLUIE_M), rang(A.toits, 'Les toits', 'Pour voir dans les maisons', propre(A.toits.i.parentNode).split(' ')[0])]), t = faire('<section><div class="cadre-r plis-m"></div></section>'); t.firstChild.append(pliTriche(o));
    A.m.replaceChildren(pageMenuM(A, sectionM('Ta partie', [rang(A.sauver, 'Sauvegarder', 'Une copie, pour un autre appareil', 'Copier'), rang(A.pays, 'Changer de pays', 'Celui-ci t’attendra', 'Changer'), rang(A.aide, 'Aide', 'Tous les gestes, par sujet', 'Ouvrir')]), s, t));
  },
  /** Quatre cases, puis les réglages repliés, chacun avec ce qui est choisi. */
  C(jeu, o) {
    const A = lireMenuM(jeu, o); if (!A) return;
    const g = faire('<div class="cases-menu"></div>'); for (const x of [A.aide, A.sauver, A.toits, A.pays]) { const b = faire('<button type="button" class="case-menu"><span></span></button>'); b.prepend(x.i.cloneNode(true)); b.lastChild.textContent = x.nom; g.append(menerM(b, x)); }
    const t = faire('<section><div class="cadre-r plis-m"></div></section>'); t.firstChild.append(pli('menu-apparence', 'Apparence', A.ditApparence, [reglageM('', A.apparence, 'apparence')], ['apparence']), pli('menu-pluie', 'Pluie et neige', A.ditPluie, [reglageM('', A.pluie, 'pluie', PLUIE_M)], ['pluie']), pliTriche(o));
    A.m.replaceChildren(pageMenuM(A, g, t));
  },
  /** La même petite bulle que Royaume ; « Réglages » ouvre une petite feuille. */
  D(jeu, o) {
    const A = lireMenuM(jeu, o); if (!A) return;
    const s = faire('<section><div class="cadre-r"></div></section>'); s.firstChild.append(reglageM('Apparence', A.apparence, 'apparence'), reglageM('Pluie et neige', A.pluie, 'pluie', PLUIE_M)); const t = faire('<section><div class="cadre-r plis-m"></div></section>'); t.firstChild.append(pliTriche(o));
    const p = pageMenuM({ date: 'Réglages' }, s, t); p.firstChild.classList.add('titre-menu'); A.m.replaceChildren(p);
    const m = faire('<div class="bulle-menu" role="menu" aria-label="Menu" data-panneau><i class="pointe-m"></i></div>'); A.tiroir.dataset.panneau = '';
    for (const x of [A.aide, A.sauver, A.toits, { nom: 'Réglages', id: 'reglages' }, A.pays]) { const b = faire('<button type="button" role="menuitem"><span></span></button>'); b.prepend(x.i ? x.i.cloneNode(true) : faire(trace(REGLER_M))); b.lastChild.textContent = x.nom; if (x.i) menerM(b, x); else b.addEventListener('click', (e) => { e.stopPropagation(); A.tiroir.ouvrir(); }); m.append(b); }
    jeu.append(m);
    A.tiroir.ouvrir = () => { etatMenu.reglages = true; A.tiroir.hidden = false; m.hidden = true; mesurer(); };
    m.ouvrir = () => { etatMenu.reglages = false; A.tiroir.hidden = true; m.hidden = false; mesurer(); };
    if (etatMenu.reglages) return A.tiroir.ouvrir(); m.ouvrir();
    const z = jeu.querySelector('.outils [data-commande="menu"]').getBoundingClientRect(), cote = innerWidth > innerHeight, L = m.offsetWidth, H = m.offsetHeight, q = m.firstChild, x = cote ? z.left - L - 12 : Math.max(8, Math.min(innerWidth - L - 8, z.left + z.width / 2 - L / 2)), y = cote ? Math.max(8, Math.min(innerHeight - H - 8, z.top + z.height / 2 - H / 2)) : z.top - H - 10;
    m.style.left = x + 'px'; m.style.top = y + 'px'; if (cote) { q.style.left = L - 8 + 'px'; q.style.top = z.top + z.height / 2 - y - 7 + 'px'; } else { q.style.left = z.left + z.width / 2 - x - 7 + 'px'; q.style.top = H - 8 + 'px'; }
  },
};
window.VARIANTES['Menu · Sauvegarder'] = {
  /** Deux phrases et un bouton : le long texte ne se montre que si la copie échoue. */
  B(jeu) {
    const d = jeu.querySelector('.dialogue'); if (!d) return; const [p] = d.querySelectorAll('p'), fait = propre(d.querySelector('.mot'));
    d.classList.add('sauver-m'); d.querySelector('h2').textContent = 'Sauvegarder'; p.textContent = 'Ta partie s’enregistre toute seule sur cet appareil. Fais une copie pour la reprendre ailleurs.'; d.querySelector('textarea').hidden = true;
    if (fait) { d.querySelector('.mot').textContent = 'C’est copié. Colle-la dans une note ou un message à toi-même.'; d.querySelector('.principal').textContent = 'Copier encore'; }
  },
};
// L'Aide, rangée par sujet : chaque geste garde son dessin et son texte.
const SUJETS = [
  ['Commander', 'M12 21v-6M8 13V6.500a1.500 1.500 0 0 1 3 0V11V4.500a1.500 1.500 0 0 1 3 0V11V6a1.500 1.500 0 0 1 3 0v8a7 7 0 0 1-7 7c-3 0-4.500-1.500-6-4l-2-3.500a1.500 1.500 0 0 1 2.500-1.500L8 14', /^(Agir|Pendant qu|Récolter|Paille, osier|Le temps$|Le royaume|Revenir)/],
  ['La carte', 'M3.500 6l6-2.500 5 2.500 6-2.500V18l-6 2.500-5-2.500-6 2.500zM9.500 3.500V18M14.500 6v14.500', /^(Se repérer|Bouger la carte|Zoomer|Visiter|Portes et volets)/],
  ['Bâtir et meubler', TRACES.travaux, /^(Bâtir ta maison|Tracer des murs|Fermer une maison|Tirer un mur|Retoucher|Halle|Peindre un sol|Agrandir, couper|Aimant|Porte ou|Poser un meuble|À quoi sert|Bouger toute|Tourner|Modifier|Écrire une)/],
  ['Terrain et clôtures', 'M4 20V8l2-2 2 2v12M16 20V8l2-2 2 2v12M8 11h8M8 16h8', /^(Agrandir ton|Débroussailler|Bâtir un pont|Une zone commune|Tracer une clôture|Portails)/],
  ['Manger et cultiver', TRACES.manger, /^(Manger|Cultiver|Garder au sec|Farine|Faire du foin|La gelée|Les ruches|Le temps qu|Un rhume)/],
  ['Bêtes et chasse', BIENS[2][2], /^(Élever|Ce que donnent|Le cuir|Chasser|Le gros gibier)/],
  ['Ouvriers et réserves', TRACES.ranger, /^(Engager|Le babillard|Un entrepôt|Fabriquer|Les transporteurs)/],
  ['Voisins', TRACES.gens, /^(Une famille se|Leur donner|Tes voisins|Ce que vivent|Artisans|Leur maison|Une maison laissée|Boutiquier|Un ouvrier fonde|Le village vit)/],
  ['Ma famille', RUBRIQUES.Gens[3][2], /^(Faire sa cour|Les noces|Les enfants|L’âge|Passer la main)/],
  ['Argent et rang', TRACES.argent, /^(Vendre|Les impôts|Emprunter|Prêter|L’argent|Ta caravane|Tes couleurs|Estime)/],
];
function lireAideM(jeu) {
  const c = jeu.querySelector('.aide .contenu'), l = [...(c?.querySelectorAll('.si-doigt .geste') || [])].map((g) => ({ g, l: g.dataset.l, nom: propre(g.querySelector('h2')) })); if (!l.length) return null;
  const sujets = SUJETS.map(([nom, i, m]) => ({ nom, i, l: l.filter((x) => m.test(x.nom)) })), reste = l.filter((x) => !sujets.some((s) => s.l.includes(x))); if (reste.length) sujets.push({ nom: 'Le reste', i: TRACES.toi, l: reste });
  if (document.documentElement.dataset.format === 'ordinateur') sujets.push({ nom: 'Clavier et souris', i: 'M3.500 7h17v10.500h-17zM7 10.500h.2M10.300 10.500h.2M13.600 10.500h.2M17 10.500h.2M8 14h8', touches: true, l: [...c.querySelectorAll('.si-clavier section')].map((s) => ({ g: s, nom: propre(s.querySelector('h2')) })) });
  return { c, l, sujets };
}
let numeroG = 0;
const gesteM = (x, copie) => { const n = 'geste-' + numeroG++, d = x.g.cloneNode(true); d.querySelector('h2').remove(); delete d.dataset.l; if (d.matches('.geste')) d.classList.add('geste-m'); return pli(n, x.nom, '', [d], x.l && !copie ? [x.l] : []); };
function pageAideM(jeu, A, dedans) {
  numeroG = 0; jeu.querySelectorAll('.aide h1').forEach((h) => { h.textContent = 'Aide'; });
  const p = faire('<div class="essentiel-m aide-m"><input type="search" class="cherche-m" placeholder="Chercher : clôture, pain, impôts" aria-label="Chercher dans l’Aide"><div></div><div hidden></div></div>'), [q, z, r] = p.children, simple = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  z.append(...dedans());
  q.addEventListener('input', () => { const m = simple(q.value.trim()); z.hidden = !!m; r.hidden = !m; if (!m) return; const l = A.sujets.flatMap((s) => s.l).map((x) => [simple(x.nom).includes(m) ? 0 : simple(propre(x.g)).includes(m) ? 1 : 2, x]).filter(([k]) => k < 2).sort((a, b) => a[0] - b[0]); const s = faire('<section><h2></h2></section>'); s.firstChild.textContent = l.length ? `${l.length} réponse${l.length > 1 ? 's' : ''}` : 'Rien de ce nom'; if (l.length) { const f = faire('<div class="cadre-r plis-m"></div>'); f.append(...l.map(([, x]) => gesteM(x, true))); s.append(f); } r.replaceChildren(s); });
  A.c.replaceChildren(p);
}
window.VARIANTES['Aide'] = {
  /** Une rangée par sujet ; dedans, une rangée par geste. */
  B(jeu) { const A = lireAideM(jeu); if (!A) return; pageAideM(jeu, A, () => { const f = faire('<div class="cadre-r plis-m sujets-m"></div>'); A.sujets.forEach((s, i) => { const x = pli('sujet-' + i, s.nom, String(s.l.length), s.l.map((g) => gesteM(g)), []); x.firstChild.prepend(faire(trace(s.i))); f.append(x); }); return [f]; }); },
  /** Une case par sujet ; la toucher ouvre ses gestes dessous. */
  C(jeu) { const A = lireAideM(jeu); if (!A) return; pageAideM(jeu, A, () => { const g = faire('<div class="grille-m deux-g sujets-g"></div>'); A.sujets.forEach((s, i) => { const b = faire(`<button type="button" class="res-m" data-pli="sujet-${i}" data-seul aria-expanded="false"><span><b></b><em></em></span></button>`), z = faire(`<div class="dedans-m cadre-r plis-m" id="pli-sujet-${i}" hidden></div>`); b.prepend(faire(trace(s.i))); b.querySelector('b').textContent = s.nom; b.querySelector('em').textContent = `${s.l.length} ${s.touches ? 'listes' : s.l.length > 1 ? 'gestes' : 'geste'}`; z.append(...s.l.map((x) => gesteM(x))); g.append(b, z); }); return [g]; }); },
};

// ───── Le temps qu'il fait : la petite fiche sous l'heure ─────
/** Lit la fiche : aujourd'hui, demain, et ce qu'il faut savoir en plus. */
function lireCielM(jeu) {
  const f = jeu.querySelector('.fiche-ciel'); if (!f) return null;
  const haut = propre(jeu.querySelector('.haut')) || propre(jeu), h = +(/(\d+) h \d\d/.exec(haut)?.[1] ?? 9), [, saison, n] = /(Printemps|Été|Automne|Hiver), jour (\d+)/.exec(haut) || [];
  const jours = [...f.querySelectorAll('.jour-ciel')].map((d) => { const t = propre(d.querySelector('span:not(.doux)')), m = /^(.*?), de (\d+) h à (\d+) h$/.exec(t); return { l: d.dataset.l, i: d.querySelector('svg'), nom: propre(d.querySelector('b')), dit: m ? m[1] : t, court: (m ? m[1] : t).replace(/ (le matin|l’après-midi|le soir|la nuit|toute la journée)$/, ''), de: m && +m[2], a: m && +m[3], effet: propre(d.querySelector('.doux')) }; });
  jours.forEach((j, i) => { j.quand = j.a == null ? '' : i === 0 && h >= j.a ? 'c’est fini' : i === 0 && h >= j.de ? `jusqu’à ${j.a} h` : `de ${j.de} h à ${j.a} h`; j.titre = [j.a == null ? j.dit : j.court, j.quand].filter(Boolean).join(' '); });
  const plus = [...f.querySelectorAll('.plus-ciel')].map((p) => { const t = propre(p), i = p.querySelector('svg'), l = p.dataset.l, g = /^Il va geler (.*?) :/.exec(t), c = /^Encore (\d+) jours? tranquilles?/.exec(t); return g ? { l, i, mal: true, titre: `Il va geler ${g[1]}`, suite: 'Les jeunes pousses craignent', bouton: boutonM('Couvrir', { reste: 'Il va couvrir tes champs de paille.' }) } : /^La terre colle/.test(t) ? { l, i, titre: 'La terre colle', suite: 'Sentiers et charrettes plus lents, sauf sur gravier et pavés' } : c ? { l, i, titre: c[0], suite: 'Ni pluie ni gros temps' } : { l, i, titre: t.split(/ : |\. /)[0], suite: t.split(/ : |\. /).slice(1).join('. ') }; });
  const apres = { Printemps: 'l’été', Été: 'l’automne', Automne: 'l’hiver', Hiver: 'le printemps' }[saison], reste = 13 - n;
  return { f, h, jours, plus: plus.sort((a, b) => !!b.mal - !!a.mal), saison: saison ? `${saison}, jour ${n}, an ${/, an(?:née)? (\d+)/.exec(haut)?.[1] || 1}` : '', apres: saison ? `${apres} ${reste > 1 ? `dans ${reste} jours` : 'demain'}` : '' };
}
const pageCielM = (A, ...l) => { const p = faire('<div class="essentiel-m ciel-f"><p class="saison-f"></p></div>'); p.firstChild.textContent = A.saison; const q = faire('<span></span>'); q.textContent = A.apres; p.firstChild.append(' ', q); p.append(...l.filter(Boolean)); A.f.replaceChildren(A.f.querySelector('.fermer-ciel'), p); };
const lignePlusM = (x) => rangM(x.i.cloneNode(true), x.titre, x.suite, x.bouton, [x.l], x.mal);
const cadrePlusM = (A) => { if (!A.plus.length) return null; const c = faire('<div class="cadre-r"></div>'); if (A.plus[0].mal) c.classList.add('alerte-r'); c.append(...A.plus.map(lignePlusM)); return c; };
/** Ce que le temps change, en quelques mots : une seule ligne. */
const EFFETS_F = [[/^Les champs boivent/, 'Bon pour les champs, ouvrage ralenti'], [/orage/, 'On s’abrite, sentiers boueux après'], [/chaume/, 'On s’abrite, gare aux toits de chaume'], [/foin/, 'Le foin sèche deux fois plus vite'], [/^Dehors/, 'Ouvrage ralenti dehors']];
window.VARIANTES['Le temps qu’il fait'] = {
  /** Des lignes serrées, sans cadre : une par jour, puis une par chose à savoir. */
  B(jeu) {
    const A = lireCielM(jeu); if (!A) return; const c = faire('<div class="lignes-f"></div>');
    c.append(...A.jours.map((j) => rangM(j.i.cloneNode(true), `${j.nom} : ${j.titre.charAt(0).toLowerCase() + j.titre.slice(1)}`, EFFETS_F.find(([m]) => m.test(j.effet))?.[1] || j.effet, null, [j.l])), ...A.plus.map((x) => { const l = lignePlusM(x), b = l.querySelector('.regler-m'); if (/^La terre/.test(x.titre)) l.querySelector('.doux').textContent = 'Reste sur le gravier et les pavés'; if (b) b.classList.add('petit-f'); return l; }));
    pageCielM(A, c); A.f.classList.add('serree-f');
  },
  /** Deux cases côte à côte : aujourd'hui, demain. */
  C(jeu) { const A = lireCielM(jeu); if (!A) return; const g = faire('<div class="jours-f"></div>'); for (const j of A.jours) { const b = faire('<div class="jour-f"><span class="doux"></span><b></b><em></em></div>'); b.firstChild.textContent = j.nom; b.firstChild.after(j.i.cloneNode(true)); b.querySelector('b').textContent = j.a == null ? j.dit : j.court; b.querySelector('em').textContent = majuscule(j.quand); lier(b, j.l); g.append(b); } const e = A.jours[0].effet ? faire('<p class="doux effet-f"></p>') : null; if (e) { e.textContent = A.jours[0].effet; lier(e, A.jours[0].l); } pageCielM(A, g, e, cadrePlusM(A)); },
  /** La journée dessinée : la nuit, la pluie, et l'heure qu'il est. */
  D(jeu) {
    const A = lireCielM(jeu); if (!A) return; const c = faire('<div class="cadre-r frises-f"></div>'), part = (n) => `${n / 24 * 100}%`;
    A.jours.forEach((j, i) => { const d = faire('<div class="frise-f"><p><b></b><span></span></p><div class="bande-f"><i class="nuit-f" style="left:0;width:25%"></i><i class="nuit-f" style="left:83.3%;width:16.7%"></i></div></div>'), z = d.lastChild; d.querySelector('b').textContent = j.nom; d.querySelector('span').textContent = j.titre; d.firstChild.prepend(j.i.cloneNode(true)); if (j.a != null) z.append(faire(`<i class="pluie-f" style="left:${part(j.de)};width:${part(j.a - j.de)}"></i>`)); if (!i) z.append(faire(`<i class="ici-f" style="left:${part(A.h)}"></i>`)); lier(d, j.l); c.append(d); });
    c.append(faire('<p class="heures-f" aria-hidden="true"><span style="left:25%">6 h</span><span style="left:50%">midi</span><span style="left:75%">18 h</span></p>'));
    const e = A.jours[0].effet ? faire('<p class="doux effet-f"></p>') : null; if (e) { e.textContent = A.jours[0].effet; lier(e, A.jours[0].l); } pageCielM(A, c, e, cadrePlusM(A));
  },
};

// ───── Lire une lettre ─────
/** Derrière la lettre, la page « Aujourd'hui » telle que le créateur l'a retenue. */
const derriereLettre = (jeu, o) => { const v = window.VARIANTES['Royaume · Aujourd’hui'].R; if (v && jeu.querySelector('.resume-r')) try { v(jeu, o); } catch { /* La page du jeu reste derrière. */ } };
const lireLettreM = (jeu) => { const p = jeu.querySelector('.parchemin'); return p && { p, titre: p.querySelector('h2'), recue: p.querySelector('header p'), texte: p.querySelector('.texte-lettre'), bon: p.querySelector('.bon-r'), oui: p.querySelector('footer .principal'), tard: p.querySelector('footer .plus-tard') }; };
window.VARIANTES['Lettre'] = {
  /** Le même parchemin, plus serré : le cadeau et les deux boutons sur une ligne chacun. */
  B(jeu, o) {
    derriereLettre(jeu, o); const A = lireLettreM(jeu); if (!A) return; A.p.classList.add('lettre-b');
    if (A.bon) { const s = A.bon.querySelector('p > span'); s.textContent = 'Un carré de 10 mètres sur 10'; }
    if (A.tard) A.tard.textContent = 'Plus tard';
  },
  /** Ce que la lettre donne d'abord ; le texte se déplie. */
  C(jeu, o) {
    derriereLettre(jeu, o); const A = lireLettreM(jeu); if (!A) return; A.p.classList.add('lettre-b', 'lettre-c');
    const l = [...A.texte.querySelectorAll('p')], signe = A.texte.querySelector('.signature-r');
    if (A.recue) A.recue.textContent = [signe ? propre(signe) : '', propre(A.recue).replace(/^Reçue : /, '').toLowerCase()].filter(Boolean).join(', ');
    if (A.bon) { A.bon.querySelector('p > span').textContent = 'Un carré de 10 mètres sur 10'; A.texte.before(A.bon); }
    const b = faire('<button type="button" class="pli-m" data-pli="lettre" aria-expanded="false"><b>Lire la lettre</b><span></span></button>'), z = faire('<div class="dedans-m" id="pli-lettre" hidden></div>');
    // « Mon arrivée » n'est pas une lettre : le récit du début reste ouvert, en entier.
    if (!A.bon && !signe) return;
    if (!A.bon) { const q = faire('<p class="resume-l"></p>'), d = /salut\.$/.test(propre(l[0])) ? l[1] : l[0]; q.textContent = propre(d).split(/[.:] /)[0].replace(/\s*[.:]?$/, '.'); A.texte.before(q); }
    A.texte.before(b, z); z.append(A.texte); if (A.tard) A.tard.textContent = 'Plus tard';
  },
};

// ───── Régler les quantités à garder, lieu par lieu ─────
const lieuxG = new Map(), nbG = (n) => Math.floor(n).toLocaleString('fr-FR').replace(/\s/g, '\u00a0');
/** Lit la page d'un lieu ; ce que l'on y change reste, le temps de la visite. */
function lireGarderM(jeu, o) {
  const e = jeu.querySelector('.entrepot-r'); if (!e) return null;
  const nom = propre(e.querySelector('h2')).split(' : ')[0], [, pris, place] = (/Place prise : ([\d ]+) sur ([\d ]+)/.exec(propre(e.querySelector('.doux'))) || [0, '0', '1']).map((x) => parseInt(String(x).replace(/\D/g, ''), 10) || 0);
  if (!lieuxG.has(nom)) {
    const choix = new Map(), puces = (r) => { for (const p of r.querySelectorAll('.ajout-r')) { const i = p.querySelector('img'), t = p.querySelector('span'), n = propre(t.firstChild); if (!choix.has(n)) choix.set(n, { nom: n, src: o.D.images[i.dataset.m] || i.src, a: parseInt(propre(t.querySelector('small')).replace(/\D/g, ''), 10) || 0 }); } };
    puces(e); for (const x of Object.values(o.D.ecrans)) if (x.menu === 'Royaume · Quantités à garder' && x.html.includes(`${nom} : quantités`)) { const d = document.createElement('div'); d.innerHTML = x.html; puces(d); for (const q of d.querySelectorAll('.quantite-r')) { const n = propre(q.querySelector('b')); if (!choix.has(n)) choix.set(n, { nom: n, src: o.D.images[q.querySelector('img').dataset.m], a: 0 }); } }
    const lignes = [...e.querySelectorAll('.quantite-r')].map((q) => { const [a, g] = /([\d ]+) sur ([\d ]+) à garder/.exec(propre(q.querySelector('.doux')))?.slice(1).map((x) => parseInt(x.replace(/\D/g, ''), 10)) || [0, 0], n = propre(q.querySelector('b')), c = choix.get(n); if (c) c.a = a; return { nom: n, src: q.querySelector('img').src, a, garder: g, max: null }; });
    lieuxG.set(nom, { nom, pris, place, lignes, choix: [...choix.values()], ordre: 1 });
  }
  return { e, c: jeu.querySelector('.contenu'), retour: e.querySelector('.retour-r'), voir: e.querySelector('.titre-r .voir'), L: lieuxG.get(nom) };
}
const imgG = (src) => faire(`<img class="image-res" alt="" src="${src}">`);
const nombreG = (b, x) => { b.replaceChildren(nbG(x.a)); if (x.a < x.garder) b.append(faire(`<small> / ${nbG(x.garder)}</small>`)); };
const barreG = (x) => (x.a < x.garder ? faire(`<span class="jauge-r mal"><i style="width:${Math.max(4, x.a / x.garder * 100)}%"></i></span>`) : null);
/** Le réglage d'une ressource : combien, au plus, ne plus garder. */
function reglerG(x, L, refaire, court) {
  const z = document.createDocumentFragment(), sur = (texte, f, cl = 'discret') => { const b = faire(`<button type="button" class="regler-m ${cl}"></button>`); b.textContent = texte; b.addEventListener('click', (e) => { e.stopPropagation(); f(); }); return b; };
  const rang = (titre, suite, ...b) => { const l = ligneG(null, titre, suite, null, []); l.classList.add('regle-g'); l.append(...b); if (!suite) l.querySelector('.doux').remove(); return l; };
  if (!court) z.append(rang('À garder', x.a < x.garder ? `Il en manque ${nbG(x.garder - x.a)}` : 'Il y a ce qu’il faut', compteurA(x.garder, 1, L.place, 1, (n) => { x.garder = n; if (x.max != null && x.max < n) x.max = n; refaire(); }, `${x.nom} à garder`), sur('+10', () => { x.garder = Math.min(L.place, x.garder + 10); refaire(); }, 'discret court-m')));
  z.append(x.max == null ? rang('Au plus', 'Sans limite', sur('Limiter', () => { x.max = Math.max(x.garder, x.a); refaire(); })) : rang('Au plus', 'Le reste va ailleurs', compteurA(x.max, x.garder, L.place, 1, (n) => { x.max = n; refaire(); }, `${x.nom}, au plus`), sur('Libre', () => { x.max = null; refaire(); }, 'discret court-m')));
  z.append(rang('Ne plus garder', 'Ce qui est là reste là', sur('Retirer', () => { L.lignes = L.lignes.filter((y) => y !== x); refaire(); })));
  return z;
}
function pageGarderM(jeu, o, corps) {
  const A = lireGarderM(jeu, o); if (!A) return; const { L } = A;
  const refaire = () => {
    const ouverts = new Set([...A.c.querySelectorAll('[data-pli][aria-expanded="true"]')].map((b) => b.dataset.pli)), p = faire('<div class="essentiel-m reserves-m garder-m ecran-r"></div>'), tete = faire('<div class="tete-g"><h2></h2></div>');
    tete.prepend(A.retour); tete.querySelector('h2').textContent = L.nom; A.voir.className = 'regler-m discret'; tete.append(A.voir);
    const place = faire('<div class="place-g"><p></p><span class="jauge-r"><i></i></span></div>'), trop = L.pris >= L.place; place.firstChild.textContent = trop ? `Plein : ${nbG(L.pris)} pour ${nbG(L.place)}` : `Place prise : ${nbG(L.pris)} sur ${nbG(L.place)}`; place.querySelector('i').style.width = Math.min(100, L.pris / L.place * 100) + '%'; if (trop) place.querySelector('.jauge-r').classList.add('mal'); lier(place, 'place');
    const libres = L.choix.filter((x) => !L.lignes.some((y) => y.nom === x.nom)).sort((a, b) => b.a - a.a);
    const puces = () => { const g = faire('<div class="puces-m"></div>'); for (const x of libres) { const b = faire('<button type="button"><span></span></button>'); b.prepend(imgG(x.src)); b.lastChild.textContent = x.a ? `${x.nom}, ${nbG(x.a)}` : x.nom; b.addEventListener('click', (e) => { e.stopPropagation(); L.lignes.push({ ...x, garder: Math.min(L.place, x.a || 5), max: null }); const a = A.c.querySelector('[data-pli="ajouter"]'); if (a) a.setAttribute('aria-expanded', 'false'); refaire(); }); g.append(b); } return g; };
    const manque = L.lignes.some((x) => x.a < x.garder), gestes = faire('<div class="gestes-m gestes-g"></div>'), geste = (t, f, cl) => { const b = faire(`<button type="button" class="regler-m ${cl}"></button>`); b.textContent = t; b.addEventListener('click', (e) => { e.stopPropagation(); f(); }); gestes.append(b); };
    if (manque) geste('Remplir maintenant', () => dire('Ton personnage s’en charge.'), ''); geste('Garder ce qu’il y a', () => { for (const x of L.lignes) if (x.a) x.garder = x.a; for (const x of libres) if (x.a) L.lignes.push({ ...x, garder: Math.min(L.place, x.a), max: null }); refaire(); dire('C’est noté : ces quantités seront regarnies.'); }, 'discret'); lier(gestes, 'tout');
    const bas = faire('<section><div class="cadre-r plis-m"></div></section>'), ordre = ['En dernier', 'Normal', 'En premier'], s = segmentsA(ordre, L.ordre, (i) => { L.ordre = i; refaire(); });
    bas.firstChild.append(pli('ordre-g', 'Remplir ce lieu', ordre[L.ordre], [s], ['prio']), pli('note-g', 'Comment ça marche', '', [faire('<div class="note-g"><p>Un transporteur regarnit jusqu’au nombre voulu. Sans lui, tes gens le font à leurs moments libres.</p><p>S’il n’y en a nulle part, tes gens du métier en fabriquent.</p><p>Tes chantiers, tes ateliers et tes repas peuvent quand même y prendre.</p></div>')], ['note']));
    p.append(tete, place, ...corps({ L, refaire, puces, libres }), gestes, bas); A.c.replaceChildren(p);
    for (const b of p.querySelectorAll('[data-pli]')) if (ouverts.has(b.dataset.pli)) { b.setAttribute('aria-expanded', 'true'); const z = p.querySelector('#pli-' + CSS.escape(b.dataset.pli)); if (z) z.hidden = false; }
  };
  refaire();
}
const cleG = (x) => 'q-' + x.nom.normalize('NFD').replace(/[^a-z]/gi, '').toLowerCase();
const corpsLignesG = ({ L, refaire, puces, libres }) => {
      const s = faire('<section><h2>À garder</h2><div class="cadre-r plis-m"></div></section>'), c = s.lastChild;
      if (!L.lignes.length) c.append(faire('<p class="doux petit-mot">Rien de réglé. Choisis ce que tu veux toujours avoir ici.</p>'));
      L.lignes.forEach((x, i) => { const l = faire(`<div class="ligne-r ligne-g"><button type="button" class="nom-g" data-pli="${cleG(x)}" data-seul aria-expanded="false"><span><b></b><em></em></span></button></div>`), b = l.firstChild, z = faire(`<div class="dedans-m" id="pli-${cleG(x)}" hidden></div>`); b.prepend(imgG(x.src)); b.querySelector('b').textContent = x.nom; nombreG(b.querySelector('em'), x); const j = barreG(x); if (j) b.querySelector('span').append(j); l.append(compteurA(x.garder, 1, L.place, 1, (n) => { x.garder = n; if (x.max != null && x.max < n) x.max = n; refaire(); }, `${x.nom} à garder`)); lier(l, 'q-' + i); z.append(reglerG(x, L, refaire, true)); c.append(l, z); });
      if (libres.length) c.append(pli('ajouter', 'Ajouter', String(libres.length), [puces()], ['ajout']));
      return s;
};
window.VARIANTES['Royaume · Quantités à garder'] = {
  /** Une ligne par ressource, le compteur tout de suite ; la toucher montre le reste. */
  B(jeu, o) {
    pageGarderM(jeu, o, (x) => [corpsLignesG(x)]);
  },
  /** Des cases, comme dans Réserves ; en toucher une ouvre son réglage dessous. */
  C(jeu, o) {
    pageGarderM(jeu, o, ({ L, refaire, puces, libres }) => {
      const s = faire('<section><h2>À garder</h2><div class="grille-m"></div></section>'), g = s.lastChild;
      L.lignes.forEach((x, i) => { const b = faire(`<button type="button" class="res-m${x.a < x.garder ? ' manque-s' : ''}${Math.max(x.a, x.garder) > 999 ? ' large-s' : ''}" data-pli="${cleG(x)}" data-seul aria-expanded="false"><span><b></b><em></em></span></button>`), z = faire(`<div class="dedans-m cadre-r" id="pli-${cleG(x)}" hidden></div>`); b.prepend(imgG(x.src)); nombreG(b.querySelector('b'), x); b.querySelector('em').textContent = x.nom; const j = barreG(x); if (j) b.lastChild.append(j); lier(b, 'q-' + i); z.append(reglerG(x, L, refaire)); g.append(b, z); });
      if (libres.length) { const b = faire('<button type="button" class="res-m ajout-g" data-pli="ajouter" data-seul aria-expanded="false"><span><b>Ajouter</b></span></button>'), z = faire('<div class="dedans-m cadre-r" id="pli-ajouter" hidden></div>'); b.prepend(faire(trace('M12 5v14M5 12h14'))); lier(b, 'ajout'); z.append(puces()); g.append(b, z); }
      return [s];
    });
  },
};

// ───── Les rangements à cases : quoi dans chaque case ─────
/** Lit les cases de ce lieu ; elles restent telles qu'on les règle, le temps de la visite. */
const lireCasesG = (e, L) => (L.cases ||= [...e.querySelectorAll('.case-r')].map((b) => { const [, nom, a, par] = /^Case \d+ : (.+), (\d+) sur (\d+)$/.exec(b.getAttribute('aria-label')), i = b.querySelector('img'); return { nom: i ? i.dataset.nom : '', src: i?.src || '', a: +a, par: +par, choisie: nom !== 'Libre' }; }));
const choisirCaseG = (L, o, c, refaire, libre) => { const g = faire('<div class="puces-m"></div>'), tous = new Map(L.choix.map((x) => [x.nom, x.src])); for (const x of L.cases) if (x.nom) tous.set(x.nom, x.src); if (libre) { const b = faire('<button type="button"><span>Libre</span></button>'); b.setAttribute('aria-pressed', String(!c.choisie)); b.addEventListener('click', (e) => { e.stopPropagation(); c.choisie = false; if (!c.a) c.nom = c.src = ''; refaire(); }); g.append(b); } for (const [n, src] of tous) { const b = faire('<button type="button"><span></span></button>'); b.prepend(imgG(src)); b.lastChild.textContent = n; b.setAttribute('aria-pressed', String(c?.choisie && c.nom === n)); b.addEventListener('click', (e) => { e.stopPropagation(); const v = c || L.cases.find((x) => !x.nom); if (!v) return dire('Aucune case libre.'); if (v.nom !== n) v.a = 0; Object.assign(v, { nom: n, src, choisie: true }); refaire(); }); g.append(b); } return g; };
const titreCasesG = (L) => { const n = L.cases.filter((x) => !x.nom).length; return `${L.cases.length} cases${n ? `, ${n} libre${n > 1 ? 's' : ''}` : ''}`; };
const petitesCases = (L) => { const g = faire('<div class="mini-cases" aria-hidden="true"></div>'); for (const c of L.cases) { const x = faire('<i></i>'); if (c.nom) { x.append(imgG(c.src)); x.style.setProperty('--p', c.a / c.par * 100 + '%'); } else x.className = 'libre-c'; g.append(x); } return g; };
window.VARIANTES['Royaume · Rangement à cases'] = {
  /** La page que le créateur a choisie, avec les cases du jeu telles quelles. */
  A(jeu, o) { const v = jeu.querySelector('.cases-r'); if (!v) return; pageGarderM(jeu, o, (x) => { lier(v, 'cases'); return [v, corpsLignesG(x)]; }); },
  /** Une ligne par ressource : combien de cases elle a. */
  B(jeu, o) {
    const e = jeu.querySelector('.entrepot-r'); if (!e) return; const { L } = lireGarderM(jeu, o); lireCasesG(e, L);
    pageGarderM(jeu, o, (x) => {
      const s = faire('<section data-l="cases"><h2></h2><div class="cadre-r plis-m"></div></section>'), z = s.lastChild, libres = () => L.cases.filter((c) => !c.nom); s.firstChild.textContent = titreCasesG(L); z.append(petitesCases(L));
      for (const n of [...new Set(L.cases.filter((c) => c.nom).map((c) => c.nom))]) {
        const l = L.cases.filter((c) => c.nom === n), a = l.reduce((t, c) => t + c.a, 0), r = faire('<div class="ligne-r ligne-g"><span class="nom-g"><span><b></b><em></em></span></span></div>'); r.firstChild.prepend(imgG(l[0].src)); r.querySelector('b').textContent = n; r.querySelector('em').textContent = `${nbG(a)} sur ${nbG(l.length * l[0].par)}`; if (L.attend === n) r.querySelector('em').after(faire('<span class="attend-c">Une case sera libre quand elle sera vide</span>'));
        const c = compteurA(l.length, 0, l.length + libres().length, 1, (k) => { if (k > l.length) Object.assign(libres()[0], { nom: n, src: l[0].src, choisie: true }); else { const v = [...l].sort((p, q) => p.a - q.a)[0]; if (v.a) { L.attend = n; } else Object.assign(v, { nom: '', src: '', a: 0, choisie: false }); } x.refaire(); }, `${n}, cases`); r.append(c); z.append(r);
      }
      if (libres().length) z.append(pli('case-neuve', 'Donner une case', `${libres().length} libre${libres().length > 1 ? 's' : ''}`, [choisirCaseG(L, o, null, x.refaire)], []));
      return [s, corpsLignesG(x)];
    });
  },
  /** La grille du rangement, plus serrée ; toucher une case ouvre le choix dessous. */
  C(jeu, o) {
    const e = jeu.querySelector('.entrepot-r'); if (!e) return; const { L } = lireGarderM(jeu, o); lireCasesG(e, L);
    pageGarderM(jeu, o, (x) => {
      const s = faire('<section data-l="cases"><h2></h2><div class="grille-c"></div></section>'), g = s.lastChild; s.firstChild.textContent = titreCasesG(L);
      L.cases.forEach((c, i) => { const b = faire(`<button type="button" class="case-c${c.choisie ? ' choisie-c' : ''}" data-pli="case-${i}" data-seul aria-expanded="false"><span></span></button>`), z = faire(`<div class="dedans-m cadre-r" id="pli-case-${i}" hidden></div>`); if (c.nom) b.prepend(imgG(c.src)); b.lastChild.textContent = c.nom ? `${c.a}/${c.par}` : 'libre'; b.setAttribute('aria-label', `Case ${i + 1} : ${c.nom || 'libre'}, ${c.a} sur ${c.par}`); const t = faire('<p class="titre-c"><b></b></p>'); t.firstChild.textContent = `Case ${i + 1} : ${c.nom ? c.nom + (c.choisie ? '' : ', arrivé tout seul') : 'libre'}`; z.append(t, choisirCaseG(L, o, c, x.refaire, true)); g.append(b, z); });
      return [s, corpsLignesG(x)];
    });
  },
};

// ───── Le Menu de l'Atelier, là où l'on dessine une maison sans pays ─────
window.VARIANTES['Menu · Atelier'] = {
  /** Les mêmes lignes que le Menu d'un pays. */
  B(jeu, o) {
    const m = jeu.querySelector('.tiroir .menu'), q = (s) => m.querySelector(s); if (!m) return;
    const heure = q('.temps label'), vit = q('[aria-label="Vitesse du temps"]'), app = q('.apparence'), tous = [...jeu.querySelectorAll('button,summary,input')], g = [...m.querySelectorAll('.grille-menu button')], b = (n) => { const x = g.find((y) => n.test(propre(y))); return { id: x.dataset.l, nom: propre(x), i: x.querySelector('svg'), renvoi: o.D.ecrans[o.k].liens[tous.indexOf(x)] ? `${o.k}:${tous.indexOf(x)}` : '' }; };
    const rang = (x, titre, suite, mot, dit) => { const k = boutonM(mot, { reste: dit || '' }, true); if (x.renvoi) { delete k.dataset.rester; k.dataset.renvoi = x.renvoi; } k.setAttribute('aria-label', x.nom); return rangM(x.i.cloneNode(true), titre, suite, k, [x.id]); };
    const h = reglageM('Heure du jour', heure, 'heure'); h.classList.add('heure-a');
    m.replaceChildren(pageMenuM({}, sectionM('Le temps', [h, reglageM('Vitesse', vit, 'vitesse', 'En pause pendant que tu construis')]),
      sectionM('Ta partie', [rang(b(/^Catalogue/), 'Catalogue', 'Tout ce que tu peux poser', 'Ouvrir', 'Dans le jeu, le catalogue s’ouvre ici.'), rang(b(/^Nouveau/), 'Nouveau terrain', 'Vide celui-ci, tes plans restent', 'Vider', 'Dans le jeu, on te demande d’abord si tu es sûr.'), rang(b(/^Mes pays/), 'Mes pays', 'Ton terrain t’attendra', 'Ouvrir', 'Dans le jeu, la liste de tes pays s’ouvre ici.'), rang(b(/^Sauvegarder/), 'Sauvegarder', 'Une copie, pour un autre appareil', 'Copier'), rang(b(/^Aide/), 'Aide', 'Tous les gestes, par sujet', 'Ouvrir')]),
      sectionM('À l’écran', [reglageM('Apparence', app, 'apparence'), rang(b(/toits/), 'Les toits', 'Pour voir dans les maisons', 'Ouvrir', 'Dans le jeu, tous les toits s’ouvrent.')])));
  },
};

// ───── Les dessins de l'Aide : trois genres à comparer ─────
const MAIN_D = '<g class="main-d"><path d="M0 0c-1.600-1-3.600.2-3.400 2.200L-1.800 13l-3-2.500c-1.700-1.200-3.800.8-2.600 2.600L-2 21.500c1.700 2.500 4 3.800 7 3.800 5 0 8.200-3.300 8.200-8.300V10.500c0-2.600-3.700-2.700-3.900-.3-.2-2.500-3.900-2.600-4.100-.2-.2-2.200-3.200-2.500-3.700-.4L.9 1.600C.8.900.500.300 0 0z"/></g>';
const mainD = (x, y) => `<circle class="onde-d" cx="${x}" cy="${y}" r="6"/><g transform="translate(${x + 1.5} ${y - 1}) scale(.92)">${MAIN_D}</g>`;
const SCENES = {
  murs: `<path class="sol-d" d="M22 14h50v42H22z"/><path class="mur-d" d="M19 11h56v6H25v36h-6z"/><path class="futur-d" d="M25 56h50V20"/><g class="coin-d"><rect x="16" y="8" width="11" height="11" rx="1.500"/><rect x="69" y="8" width="11" height="11" rx="1.500"/><rect x="16" y="49" width="11" height="11" rx="1.500"/></g>${mainD(74, 40)}`,
  poules: `<path class="bois-d" d="M8 22h84v3.500H8zM8 30h84v3.500H8z"/><path class="bois-d" d="M12 17h5v20h-5zM32 17h5v20h-5zM62 17h5v20h-5zM83 17h5v20h-5z"/><path class="paille-d" d="M9 40l15-15 15 15z"/><path class="mur-d" d="M13 40h22v18H13z"/><path class="trou-d" d="M20 58v-8a4 4 0 0 1 8 0v8z"/>${[[50, 44], [68, 53]].map(([x, y]) => `<g transform="translate(${x} ${y})"><path class="patte-d" d="M-1 6v5M3 6v5"/><path class="poule-d" d="M-8-3c0 7 4 10 9 10s8-4 8-9V-5a3.200 3.200 0 0 0-6.400 0c0 3-2 4-4.600 4C-5-1-7-1.500-8-3z"/><path class="crete-d" d="M4-7.500l1-2.500 1.500 1.500L8-10l.5 3z"/><path class="bec-d" d="M9-4.500l4 1.500-4 1.200z"/></g>`).join('')}`,
  tenir: `<path class="bois-d" d="M23 40h8l2 20H21z"/><path class="feuille-d" d="M27 6c7-3 14 2 13 8 6 2 7 11 1 14 0 7-9 10-14 6-5 4-14 1-14-6-6-3-5-12 1-14-1-6 6-11 13-8z"/><path class="ombre-d" d="M18 20c2-2 5-2 7 0M31 17c2-2 5-1 6 1M22 30c3 2 6 2 8 0"/><rect class="papier-d" x="58" y="9" width="36" height="50" rx="4"/><path class="choix-d" d="M60.500 24.500h31v14h-31z"/><path class="ligne-d" d="M65 17h22M65 31.500h22M65 46h16M65 52h12"/>${mainD(31, 30)}`,
  champ: `<path class="terre-d" d="M20 14h60l14 46H6z"/><path class="sillon-d" d="M32 14L24 60M50 14v46M68 14l8 46"/>${[[26, 26], [22, 42], [41, 24], [38, 40], [59, 24], [62, 40], [74, 26], [79, 42]].map(([x, y]) => `<g transform="translate(${x} ${y})"><path class="tige-d" d="M0 8V-3M0 4l-4-4M0 4l4-4"/><path class="ble-d" d="M0-9c2.200 1.800 2.200 5.500 0 7.500-2.200-2-2.200-5.700 0-7.500z"/></g>`).join('')}${mainD(50, 40)}`,
};
/** Un morceau de la vraie carte du jeu : [gauche, haut, largeur], en points de l'image ; et ce qu'on pose dessus. */
const MORCEAUX = { murs: [812, 484, 250, '<path class="trace-d" d="M14 74V14H74"/><path class="trace-d pointille-d" d="M74 14V52"/><circle class="point-d" cx="14" cy="62" r="3"/><circle class="point-d" cx="14" cy="14" r="3"/><circle class="point-d" cx="74" cy="14" r="3"/>', 74, 42], poules: [1072, 726, 262, '', 38, 34], tenir: [246, 556, 250, '<rect class="papier-d" x="64" y="8" width="32" height="46" rx="4"/><path class="choix-d" d="M66 21.500h28v12.500H66z"/><path class="ligne-d" d="M70 15h20M70 28h20M70 41h14M70 47h10"/>', 42, 32], champ: [820, 690, 118, '', 48, 36] };
const dessinerD = (genre) => (jeu, o) => {
  ['murs', 'poules', 'tenir', 'champ'].forEach((n, i) => {
    const z = jeu.querySelectorAll('.geste-m .schema')[i]; if (!z) return; z.className = 'schema dessin-' + genre;
    if (genre !== 'carte') { z.innerHTML = `<svg viewBox="0 0 100 70" aria-hidden="true">${SCENES[n]}</svg>`; return; }
    const [x, y, l, dessus, a, b] = MORCEAUX[n], e = 100 / l; z.innerHTML = `<svg viewBox="0 0 100 70" aria-hidden="true"><image href="${o.D.fonds.large}" x="${-x * e}" y="${-y * e}" width="${2100 * e}" height="${1350 * e}"/>${dessus}${mainD(a, b)}</svg>`;
  });
};
window.VARIANTES['Aide · Dessins'] = { D: dessinerD('carte'), B: dessinerD('couleur'), C: dessinerD('encre') };

/** Plus de vingt personnes : ceux qui ont un souci, puis une rangée par métier. */
const VILLE_M = [['Paysans', 62, ['Alix', 'Bertin', 'Clément', 'Denis', 'Eudes']], ['Bûcherons', 24, ['Robin', 'Firmin', 'Gontran']], ['Transporteurs', 31, ['Hervé', 'Isabeau', 'Josse']], ['Maçons', 12, ['Lambert', 'Mahaut']], ['Boulangers', 5, ['Nicole', 'Oudin']], ['Sans métier', 9, ['Pernelle', 'Raoul']]];
function grandeVilleM(jeu, o) {
  const sec = [...jeu.querySelectorAll('.essentiel-m > section')].find((s) => /^Au travail/.test(propre(s.querySelector('h2')))), c = sec?.querySelector('.cadre-r'); if (!c) return;
  const mals = [...c.querySelectorAll('.qui-m.mal')], img = [...c.querySelectorAll('.qui-m img')].map((i) => i.cloneNode()), garde = mals.flatMap((b) => [b, c.querySelector('#pli-' + b.dataset.pli)]);
  const qui = (nom, dit, i, mal) => { const l = ligneG(img[i % img.length], nom, dit, boutonM('Voir', { va: o.D.depart.accueil, dit: nom }, true), []); if (mal) l.classList.add('attention'); return l; };
  sec.querySelector('h2').textContent = 'Ceux qui ont un souci : 3'; c.replaceChildren(...garde, qui('Margot, paysanne', 'A pris froid', 2, true));
  const s = faire('<section><h2>Au travail : 143, pour 412 pièces par jour</h2><div class="cadre-r plis-m"></div></section>');
  VILLE_M.forEach(([m, n, l], i) => s.lastChild.append(pli('ville-' + i, m, String(n), [...l.map((x, j) => qui(x, x === 'Robin' ? 'Prêté aux Noël, encore 3 jours' : 'Travaille', i + j)), faire(`<p class="doux petit-mot">Et ${n - l.length} autres</p>`)], [])));
  sec.after(s); const z = jeu.querySelector('#pli-afaire'); if (z) { z.prepend(rangM(TRACES.argent, 'Plus assez pour les salaires', '412 pièces par jour, tu en as 240', boutonM('Vendre', { va: o.D.avance.cles['ecran/Commerce'] }), ['afaire'], true)); compter(z.closest('section')); }
}
// ───── Les réponses du créateur qui changent un mot ou une phrase dans une page déjà choisie ─────
window.REPONDRE = (jeu, menu, o) => {
  // Une grosse dépense demande « Oui », juste dessous.
  if (/Commerce$/.test(menu)) [...jeu.querySelectorAll('.ligne-r .regler-m:not(.pas-encore)')].filter((b) => propre(b) === 'Acheter').forEach((b, i) => { const l = b.closest('.ligne-r'), prix = parseInt(propre(l.querySelector('.doux')).replace(/(\d) (?=\d)/g, '$1'), 10); if (!(prix >= 100)) return; const nom = propre(l.querySelector('b')), n = faire(`<button type="button" class="regler-m discret" data-pli="achat-${i}" data-seul aria-expanded="false">Acheter</button>`), z = faire(`<div class="dedans-m oui-m" id="pli-achat-${i}" hidden></div>`); z.append(ligneG(null, `Payer ${prix} pièces ?`, `${nom} : cela ne s’annule pas`, boutonM('Oui', { reste: b.dataset.rester }), [])); b.replaceWith(n); l.after(z); });
  // Une grande ville : une ligne par sorte.
  if (o?.k === 'auj_ville') { const z = jeu.querySelector('#pli-afaire'), v = (va, dit) => boutonM('Voir', { va, dit }); if (z) { z.prepend(rangM(TRACES.manger, '14 personnes ont faim', 'Colin, Margot, Robin et 11 autres', v('gens_ville', 'Ceux qui ont un souci sont en haut.'), ['afaire'], true), rangM(TRACES.gens, '3 familles sont malheureuses', 'Leur toit fuit', v('familles_variees'), ['afaire'], true), rangM(TRACES.manger, '5 champs à récolter', 'Du blé et des légumes', v(o.D.depart.accueil, 'Le premier champ.'), ['afaire'], true), rangM(TRACES.travaux, '58 bûches manquent', 'Pour tes chantiers', v(o.D.avance.cles['ecran/Réserves']), ['afaire'], true)); compter(z.closest('section')); } }
  if (o?.k === 'gens_ville') grandeVilleM(jeu, o);
  if (/Prêts$/.test(menu)) {
    for (const l of jeu.querySelectorAll('.dette-a .ligne-r')) { const b = propre(l.querySelector('b')), d = l.querySelector('.doux'); if (b === '12 jours de plus') d.textContent = '9 pièces de plus à rendre'; if (/^En garantie : armoire/.test(b)) d.textContent = 'Si tu ne rends pas : d’abord les pièces de ta bourse (pas le coffre), puis l’armoire'; }
    for (const z of jeu.querySelectorAll('.emprunt-a > .paie-m')) { const t = faire('<p class="aussi-m">Il peut aussi prendre des marchandises.</p>'); z.before(t); }
  }
  if (/réputation$/.test(menu)) { const p = jeu.querySelector('.note-e .doux'); if (p) p.textContent = 'Ceux qui vivent chez toi : la barre jaune'; }
};

// ───── Les petits menus de la carte ─────
/** « Donne 7 bûches · 12 h de travail » devient « 7 bûches, 12 h ». */
const courtP = (t) => { let x = t.replace(/^Donne /, '').replace(/ · /g, ', ').replace(/ de travail/, '').replace(/\u00a0/g, ' ').trim(); const p = x.split(/(?<=\.) /); if (x.length > 46 && p.length > 1) x = p.at(-1).length < 40 && /\d/.test(p.at(-1)) ? p.at(-1) : p[0]; return majuscule(x.replace(/\.$/, '')); };
/** Lit le petit menu : son titre, ses lignes, ses gestes simples ; chaque bouton garde son rang. */
function lirePetitM(jeu, o) {
  const r = jeu.querySelector('.roulette'); if (!r) return null; const tous = [...jeu.querySelectorAll('button,summary,input')];
  const lire = (b) => { const v = b.getAttribute('aria-label') || '', i = v.indexOf(' : '), nom = i < 0 ? v : v.slice(0, i), s = b.querySelector('small'), note = propre(b.querySelector('.etat-cran')), j = b.querySelector('.jauge-recolte i'); return { id: b.dataset.cran, nom: nom || propre(b.querySelector('b')), bref: propre(b.querySelector('b')), detail: s ? propre(s) : i < 0 ? '' : v.slice(i + 3), note, sorte: b.dataset.sorte, manque: !!b.querySelector('.etat-cran.manque'), jauge: j ? parseFloat(j.style.width) : null, i: b.querySelector('img, svg, canvas'), suite: !!b.querySelector('.suite-cran'), section: b.classList.contains('section-cran'), renvoi: `${o.k}:${tous.indexOf(b)}` }; };
  const t = r.querySelector('.tete-crans'), lignes = [...r.querySelectorAll('.crans > .cran')].map(lire), gestes = [...r.querySelectorAll('.actions-meuble .cran')].map(lire), haut = Object.fromEntries([...t.querySelectorAll('.titre-cran')].map(lire).map((x) => [x.id, x]));
  const dit = propre(t.querySelector('p > span')).split(' · ').map((x) => x.replace(/\.$/, '')), age = dit.find((x) => /^\d+ ans$/.test(x)), [metier, fait] = (dit[0] || '').split('. ');
  return { r, titre: propre(t.querySelector('b')), dit: age ? [`${metier}, ${age}`, fait].filter(Boolean) : dit.filter(Boolean), suite: propre(r.querySelector('.suite-tete p')), materiaux: r.querySelector('.materiaux-crans'), pause: propre(t.querySelector('.marque-crans')), lignes, gestes, haut };
}
const actP = (x, cl, html) => { const b = faire(`<button type="button" class="${cl}${x.sorte === 'refusee' ? ' non-p' : ''}">${html}</button>`); b.dataset.renvoi = x.renvoi; b.setAttribute('aria-label', x.detail ? `${x.nom} : ${x.detail}` : x.nom); if (x.i && b.querySelector('i.dessin-p')) b.querySelector('i.dessin-p').replaceWith(x.i.cloneNode(true)); lier(b, 'cran-' + x.id); return b; };
const jaugeP = (x) => (x.jauge == null ? '' : `<span class="jauge-r${x.jauge < 25 ? ' mal' : x.jauge <= 45 ? ' gene' : ''}"><i style="width:${x.jauge}%"></i></span>`);
const titreP = (A, sansCroix) => { const t = faire('<div class="tete-p"><p><b></b></p></div>'), p = t.firstChild; p.firstChild.textContent = A.titre; for (const d of [...A.dit, A.suite].filter(Boolean)) { const s = faire('<span></span>'); s.textContent = d; p.append(s); } if (A.pause) { const s = faire('<em></em>'); s.textContent = 'Le jeu est en pause'; p.append(s); } for (const id of ['+retour', '+details', ...(sansCroix ? [] : ['+annuler'])]) if (A.haut[id]) { const b = actP(A.haut[id], 'rond-p', '<i class="dessin-p"></i>'); id === '+retour' ? t.prepend(b) : t.append(b); } return t; };
/** Quelques phrases du jeu, dites en une ligne. */
const COURT_P = { salaire: '5 pièces par jour', quantites: 'Ce que tes gens regarnissent', montrer: 'Puis touche la chose', maison: 'Puis touche l’endroit', conduire: 'Puis touche l’endroit', lit: 'Pose-le où tu veux', changer: 'Ce qui poussera ici', travaux: 'Ses travaux habituels', soif: '', carriere: 'Sa spécialité', trousse: 'Ses outils', renvoyer: 'Il quitte ton service' };
/** Ce que dit une ligne, en dessous de son nom. */
const sousP = (x) => { if (COURT_P[x.id] && x.sorte !== 'refusee' && x.jauge == null) return COURT_P[x.id]; if (/étal/.test(x.detail)) return 'Son étal s’ouvrira'; if (x.sorte === 'refusee') return x.note || courtP(x.detail); if (x.jauge != null) return x.note || courtP(x.detail); const d = courtP(x.detail); return /\d/.test(x.note) && !/\d/.test(d) ? x.note.replace(' · ', ', ') : d; };
const PREMIERS_P = ['montrer', 'travaux', 'salaire', 'soif'];
/** Plus de cinq lignes : les quatre premières, puis « Le reste ». */
const trierP = (l) => { if (l.length <= 5) return [l, []]; const a = l.filter((x) => PREMIERS_P.includes(x.id)), tete = a.length > 2 ? a : l.slice(0, 4); return [tete, l.filter((x) => !tete.includes(x))]; };
const poserP = (A, largeur, cl, ...l) => { A.r.style.height = ''; A.r.style.width = largeur + 'px'; A.r.className = 'roulette petit-p ' + cl; A.r.replaceChildren(...l.filter(Boolean)); };
const gestesP = (A) => { if (!A.gestes.length) return null; const g = faire('<div class="gestes-p"></div>'); g.append(...A.gestes.map((x) => { const b = actP(x, 'geste-p', '<i class="dessin-p"></i><span></span>'); b.lastChild.textContent = x.bref; return b; })); return g; };
const listeP = (A, ligne) => { const [a, b] = trierP(A.lignes), l = faire('<div class="liste-p"></div>'); l.append(...a.map(ligne)); if (b.length) { const p = pli('petit-reste', 'Le reste', String(b.length), b.map(ligne), []); l.append(p); } return l; };
window.VARIANTES['Petit menu d’une chose'] = {
  /** Chaque action sur deux lignes : ce qu'on fait, puis ce que cela donne et combien de temps. */
  B(jeu, o) { const A = lirePetitM(jeu, o); if (!A) return; poserP(A, 236, 'clair-p', titreP(A), listeP(A, (x) => { const b = actP(x, 'act-p', `<i class="dessin-p"></i><span><b></b><em></em>${jaugeP(x)}</span>${x.suite ? '<i class="va-p"></i>' : ''}`), d = sousP(x); b.querySelector('b').textContent = x.bref; if (d) b.querySelector('em').textContent = d; else b.querySelector('em').remove(); return b; }), gestesP(A)); },
  /** La bulle de Royaume : une ligne par action, sans croix ; toucher la carte la ferme. */
  C(jeu, o) { const A = lirePetitM(jeu, o); if (!A) return; poserP(A, 214, 'bulle-p', titreP(A, true), listeP(A, (x) => { const b = actP(x, 'act-p une-p', `<i class="dessin-p"></i><b></b><em></em>${x.suite ? '<i class="va-p"></i>' : ''}${jaugeP(x)}`), n = x.sorte === 'refusee' || x.jauge != null ? x.note : (/\d+ h\b/.exec(x.note) || [x.note])[0]; b.querySelector('b').textContent = x.bref; b.querySelector('em').textContent = n; return b; }), gestesP(A)); },
  /** Des cases : tout se voit d'un coup, sans faire glisser. */
  D(jeu, o) { const A = lirePetitM(jeu, o); if (!A) return; const g = faire('<div class="cases-p"></div>'), l = [...A.lignes, ...A.gestes]; g.append(...l.map((x) => { const b = actP(x, 'case-p', `<i class="dessin-p"></i><b></b><em></em>${jaugeP(x)}`); b.querySelector('b').textContent = x.bref; const n = A.gestes.includes(x) ? '' : x.note ? x.note.replace(' · ', ', ') : ''; if (n) b.querySelector('em').textContent = n; else b.querySelector('em').remove(); return b; })); if (l.length < 3) g.style.gridTemplateColumns = `repeat(${l.length}, 1fr)`; poserP(A, l.length < 3 ? 190 : 252, 'cases-m-p', titreP(A), g); },
};

// ───── Le haut de l'écran : l'heure, les réserves, les petites barres, les messages ─────
const HAUT_M = 'Haut de l’écran', MOTS_VIE = ['Estime', 'Humeur', 'Faim', 'Soif', 'Fatigue', 'Froid', 'Santé'];
/** Lit le haut ; tous les boutons du jeu restent les mêmes, on les range autrement. */
function lireHautM(jeu, cl) {
  const h = jeu.querySelector('.haut'), vie = jeu.querySelector('.vie'); if (!h || !vie) return null; jeu.dataset.haut = cl;
  const date = h.querySelector('.date'), an = /année (\d+)/.exec(h.querySelector('.heure')?.getAttribute('aria-label') || '')?.[1] || 1; if (date) date.textContent = propre(date).replace(/, an \d+$/, '').replace(', jour ', ' ') + `, an ${an}`;
  const m = jeu.querySelector('.messages-vie'), a = m?.querySelector('.annonce-visiteur'), s = m?.querySelector('.autres-annonces'), n = /(\d+) sur (\d+)/.exec(propre(s)); if (s && n) { s.textContent = `${n[1]}/${n[2]}`; s.setAttribute('aria-label', `Message suivant, ${n[0]}`); }
  return { h, vie, barres: [...vie.querySelectorAll('.barres-vie > span')], m, a, s, n };
}
const messageM = (A) => { if (!A.m || !A.a) return; A.vie.classList.add('sans-mot-h'); A.a.classList.add('un-h'); A.m.classList.add('ligne-h'); if (A.s) A.m.append(A.s); };
window.VARIANTES[HAUT_M] = {
  /** Deux rangées : le message prend la place libre à droite des petites barres. */
  B(jeu) { const A = lireHautM(jeu, 'B'); if (A) messageM(A); },
  /** La carte d'abord : seulement ce qui baisse, et les messages derrière un bouton rond. */
  C(jeu, o) {
    const A = lireHautM(jeu, 'C'); if (!A) return;
    A.barres.forEach((b, i) => { const v = parseFloat(b.querySelector('i').style.height); if (i && v >= 50) b.remove(); else if (i) { const t = faire('<b class="mot-h"></b>'); t.textContent = MOTS_VIE[i]; b.append(t); b.classList.add('dit-h'); } });
    if (!A.a) return; const n = A.n ? +A.n[2] : 1, r = faire(`<button type="button" class="rond-h" data-l="h-msg h-suivant" data-pli="messages-h" aria-expanded="false" aria-label="${n} message${n > 1 ? 's' : ''}">${trace(TRACES.messages)}<i>${n}</i></button>`), z = faire('<div class="messages-h dedans-m cadre-r" id="pli-messages-h" hidden></div>');
    const l = [[TRACES.gens, 'Les Noël voudraient un de tes ouvriers', '4 jours, pour 50 pièces', 'Répondre', o.D.depart.familles_variees], [TRACES.dormir, '3 ouvriers dorment dehors', 'Un lit ou une hutte avant 3 jours', 'Loger', o.D.depart.meubler], [TRACES.manger, 'L’hiver arrive dans 3 jours', 'Il manque 5 jours de nourriture', 'Ramasser', o.D.depart.agir]].slice(0, n);
    z.append(...l.map(([i, t, d, b, va], k) => rangM(i, t, d, boutonM(b, { va }, !k), [], k > 0))); A.m.replaceChildren(r); jeu.append(z);
  },
  /** Une seule carte : les petites barres sous l'heure et les réserves, sur toute la largeur. */
  D(jeu) { const A = lireHautM(jeu, 'D'); if (!A) return; messageM(A); for (const b of A.barres) { const i = b.querySelector('i'); i.style.setProperty('--v', i.style.height); } },
};

// ───── La barre des réserves, en haut : un tiroir sous la barre, sur les deux rangées déjà choisies ─────
/** Ce que l'on a dans l'exemple d'automne. */
const STOCKS_H = [['Bois', '124'], ['Pierre', '73'], ['Pain', '22 j'], ['Pièces', nbG(1240)], ['Planches', '9'], ['Paille', '32'], ['Blé', '41'], ['Légumes', '23'], ['Fromage', '3'], ['Outils', '5'], ['Laine', '0'], ['Fer', '0']];
const imageH = (n, o) => { const s = n !== 'Pièces' && lireRessources(o).get(n); return s ? imgG(s) : faire('<span class="piece-or"></span>'); };
function lireBandeM(jeu, v) { window.VARIANTES[HAUT_M].B(jeu); const b = jeu.querySelector('.haut > .bande-res'); if (b) jeu.dataset.res = v; return b; }
const caseH = (x, o) => { const c = faire('<span class="case-res"><span class="nombre"></span></span>'); c.prepend(imageH(x[0], o)); c.querySelector('.nombre').textContent = x[1]; return c; };
Object.assign(window.VARIANTES[HAUT_M], {
  /** Les quatre mêmes ; toucher ouvre tout le reste juste dessous, sans quitter la carte. */
  H(jeu, o) {
    const b = lireBandeM(jeu, 'H'); if (!b) return; const va = o.D.cles['ecran/Réserves'], vus = [...b.querySelectorAll('.nombre')].map((n) => n.textContent);
    b.dataset.pli = 'res-h'; b.setAttribute('aria-expanded', 'false'); b.append(faire('<i class="fleche-h"></i>'));
    const z = faire('<div class="tiroir-h dedans-m" id="pli-res-h" hidden><div class="cases-h"></div></div>');
    z.firstChild.append(...STOCKS_H.map(([n, q], i) => [n, vus[i] || q]).map((x) => { const c = caseH(x, o), n = faire('<em></em>'); n.textContent = x[0] === 'Pain' ? 'Nourriture' : x[0]; c.append(n); if (x[1] === '0') c.classList.add('zero-h'); return c; }));
    const t = faire('<button type="button" class="tout-h">Voir les réserves</button>'); t.dataset.va = va; z.append(t); jeu.append(z);
  },
});

// ───── « Ce que je fais » : on y arrive en touchant les petites barres ─────
const FILE_M = 'Ce que je fais';
/** Lit la carte du jeu : le travail du moment, les ordres, ce qu'il fait de lui-même. */
function lireFileM(jeu, o) {
  const c = jeu.querySelector('.carte-file'); if (!c) return null;
  const m = c.querySelector('.maintenant-file'), dessin = (e) => e.querySelector('.image-res, .icone'), part = (e) => parseInt(e.querySelector('.jauge-recolte i')?.style.width, 10) || 0;
  const lignes = [...c.querySelectorAll('.ligne-file:not(.case-file)')].map((l, i) => { const z = l.nextElementSibling?.matches('.file-ouverte') ? l.nextElementSibling : null; return { id: 'h-f-' + (l.dataset.pli?.slice(3) || i), i: dessin(l), nom: propre(l.querySelector('b')), part: part(l), detail: propre(z?.querySelector('.raison-file')).replace(/\.$/, ''), ordre: !!propre(l.querySelector('.rang-file')) }; });
  const cases = [...c.querySelectorAll('.case-file')].map((x) => x.getAttribute('aria-checked') === 'true'), L = o.D.ecrans[o.D.depart.vie].liens;
  const v = (/humeur (\d+).*repas (\d+).*eau (\d+).*fatigue (\d+).*chaleur (\d+).*santé (\d+)/.exec(jeu.querySelector('.vie').getAttribute('aria-label')) || []).slice(1).map(Number), estime = +/estime (\d+)/.exec(jeu.querySelector('.vie').getAttribute('aria-label'))?.[1] || 0;
  return { c, m: { i: dessin(m), nom: propre(m.querySelector('b')), part: part(m) }, lignes, range: cases[0], fabrique: cases[1], vie: [estime, ...v], icones: [...jeu.querySelectorAll('.barres-vie .icone')], va: { besoins: L[17], outils: L[18] }, sortir: o.D.depart.agir };
}
/** Un geste de la file : il se fait ici, tout de suite. */
const gesteF = (html, faire1, dit) => { const b = faire(html); b.addEventListener('click', (e) => { e.stopPropagation(); faire1(); if (dit) dire(dit); }); return b; };
const enTeteF = (A) => { const t = faire(`<div class="tete-f" data-l="h-f-ici"><span class="texte-f"><b></b><em></em></span><button type="button" class="croix-f" aria-label="Fermer" data-va="${A.sortir}">${trace('M6 6l12 12M18 6L6 18')}</button></div>`); t.prepend(A.m.i.cloneNode(true)); t.querySelector('b').textContent = A.m.nom; const e = t.querySelector('em'); if (A.m.part) { e.textContent = `${A.m.part} %`; e.before(barreM(A.m.part, true)); } else if (/^Attend/.test(A.m.nom)) e.textContent = 'Tiens le doigt sur un arbre ou un champ'; else e.remove(); return t; };
/** Les boutons d'une ligne : les mêmes que dans le jeu. */
const outilsF = (A, l, refaire) => {
  const ordres = A.lignes.filter((x) => x.ordre), k = ordres.indexOf(l), z = faire('<div class="outils-f"></div>'), bouger = (a) => () => { const r = A.lignes.filter((x) => x !== l); r.splice(a, 0, l); A.lignes = r; refaire(l.id); };
  z.append(gesteF('<button type="button">Voir</button>', () => {}, 'La carte va montrer l’endroit.')); if (!l.ordre) return z;
  const av = gesteF('<button type="button">Plus tôt</button>', bouger(k - 1), 'Il le fera plus tôt.'), ap = gesteF('<button type="button">Plus tard</button>', bouger(k + 1), 'Il le fera plus tard.'); av.disabled = !k; ap.disabled = k === ordres.length - 1;
  z.append(av, ap, gesteF('<button type="button" class="oter-f">Oublier</button>', () => { A.lignes = A.lignes.filter((x) => x !== l); refaire(); }, 'C’est oublié.')); return z;
};
const momentF = (A, refaire) => {
  const t = enTeteF(A); if (!A.m.part) return [t];
  const z = faire('<div class="outils-f" hidden></div>'), f = faire('<i class="va-p bas-p"></i>'), b = t.querySelector('.texte-f'); b.after(f); b.setAttribute('role', 'button'); b.setAttribute('tabindex', '0');
  const suivant = () => { const k = A.lignes.findIndex((x) => x.ordre), l = A.lignes[k]; if (k < 0) A.m = { ...A.m, nom: 'Attend du travail', part: 0, i: faire(trace(TRACES.toi)) }; else { A.lignes.splice(k, 1); A.m = { i: l.i, nom: l.nom, part: 1 }; } refaire(); };
  z.append(gesteF('<button type="button">Voir</button>', () => {}, 'La carte va montrer l’endroit.'), gesteF('<button type="button">Plus tard</button>', () => { const m = { id: 'h-f-avant', i: A.m.i, nom: A.m.nom, part: 0, detail: '', ordre: true }; const k = A.lignes.findIndex((x) => x.ordre); if (k >= 0) A.lignes.splice(k + 1, 0, m); suivant(); }, 'Il le fera plus tard.'), gesteF('<button type="button" class="oter-f">Oublier</button>', suivant, 'C’est oublié.'));
  for (const e of [b, f]) e.addEventListener('click', (ev) => { ev.stopPropagation(); z.hidden = !z.hidden; f.classList.toggle('haut-p', !z.hidden); }); return [t, z];
};
const lignesF = (A, refaire, ouverte) => { const z = faire('<div class="lignes-f2"></div>'); let n = A.m.part ? 1 : 0; for (const l of A.lignes) { const cle = 'f-' + l.id, b = faire(`<button type="button" class="ligne-f2" data-pli="${cle}" data-seul aria-expanded="${l.id === ouverte}" data-l="${l.id}"><i class="rang-f"></i><span class="texte-f"><b></b><em></em></span><i class="va-p"></i></button>`), d = faire(`<div class="dedans-m" id="pli-${cle}"></div>`); d.hidden = l.id !== ouverte; b.querySelector('.rang-f').textContent = l.ordre ? ++n : ''; b.querySelector('.rang-f').after(l.i.cloneNode(true)); b.querySelector('b').textContent = l.nom; const e = b.querySelector('em'); if (l.detail) { e.textContent = l.detail; e.className = 'mal-f'; } else e.textContent = l.part ? `${l.part} %, de lui-même` : l.ordre ? '' : 'De lui-même'; if (!e.textContent) e.remove(); d.append(outilsF(A, l, refaire)); z.append(b, d); } return z; };
const basculesF = (A, refaire) => { const z = faire('<div class="bascules-f"></div>'); for (const [k, t, oui, non] of [['range', 'Ranger ce qui traîne', 'Il rangera ce qui traîne.', 'Il ne rangera plus de lui-même.'], ['fabrique', 'Fabriquer ce qui manque', 'Il fabriquera ce qui manque.', 'Il ne fabriquera plus de lui-même.']]) { const b = basculeM(t, A[k]); b.dataset.l = 'h-f-' + k; b.addEventListener('click', (e) => { e.stopPropagation(); A[k] = !A[k]; b.setAttribute('aria-checked', String(A[k])); dire(A[k] ? oui : non); }); z.append(b); } return z; };
const piedF = (A, refaire, l) => { const z = faire('<div class="pied-f"></div>'); for (const [t, va] of l) { const b = faire('<button type="button"></button>'); b.textContent = t; b.dataset.va = va; z.append(b); } if (A.lignes.some((x) => x.ordre)) z.append(gesteF('<button type="button" class="oter-f">Tout arrêter</button>', () => { A.lignes = A.lignes.filter((x) => !x.ordre); refaire(); }, 'Il oublie tous ses ordres.')); return z; };
/** Pose la carte, et la refait après chaque geste. */
const poserF = (jeu, o, cl, contenu) => { const A = lireFileM(jeu, o); if (!A) return; const refaire = (ouverte) => { A.c.className = 'carte-file file-m ' + cl; A.c.replaceChildren(...contenu(A, refaire, ouverte).filter(Boolean)); }; refaire(); };
window.VARIANTES[FILE_M] = {
  /** La petite bulle : tout est replié, la carte reste visible. */
  D(jeu, o) {
    poserF(jeu, o, 'bulle-f', (A, r, l) => { const n = A.lignes.length, va = (t, k, i) => { const b = faire('<button type="button" class="ligne-f2"><span class="texte-f"><b></b></span><i class="va-p"></i></button>'); b.prepend(faire(trace(i))); b.querySelector('b').textContent = t; b.dataset.va = k; return b; }, p = pli('f-suite', 'Ensuite', n ? String(n) : 'Rien', n ? [lignesF(A, r, l)] : [faire('<p class="doux petit-mot">Aucun ordre pour le moment</p>')], ['h-f-suite']), q = pli('f-seul', 'De lui-même', [A.range && 'Range', A.fabrique && 'Fabrique'].filter(Boolean).join(', ') || 'Rien', [basculesF(A, r)], ['h-f-seul']); if (l !== undefined) { p.firstChild.setAttribute('aria-expanded', 'true'); p.lastChild.hidden = false; } return [...momentF(A, r), faireZoneF(p, q, va('Besoins', A.va.besoins, TRACES.toi), va('Outils', A.va.outils, TRACES.travaux)), n ? piedF(A, r, []) : null]; });
  },
};
function faireZoneF(...l) { const z = faire('<div class="zone-f"></div>'); z.append(...l.filter(Boolean)); return z; }

// ───── Un chantier que l'on touche ─────
/** Le petit menu du chantier, avec ce que « Détails » en dit. */
function lireChantierM(jeu, o) {
  const A = lirePetitM(jeu, o); if (!A) return null;
  const d = faire('<div></div>'), t = jeu.querySelector('[data-cran="+details"]'); d.innerHTML = o.D.ecrans[o.lien(t)]?.html || '';
  const nom = propre(d.querySelector('.avance-fiche b')), n = /Étape (\d+) sur 10 : (.*)/.exec(nom);
  A.part = parseInt(propre(d.querySelector('.avance-fiche p span')), 10) || 0; A.etape = n ? +n[1] : 0; A.fait = n ? majuscule(n[2]) : nom;
  A.reste = n ? `Étape ${n[1]} sur 10, 6 jours` : 'Encore 3 jours environ';
  const piste = /: (.*?)\.?$/.exec(A.suite)?.[1];
  A.mat = [...(A.materiaux?.children || [])].map((s, i) => { const [, r, a, q, e] = /^(.*?) : ([\d\s]+)\/([\d\s]+), (.*)$/.exec(s.getAttribute('aria-label')) || [], v = (x) => parseInt(x.replace(/\s/g, ''), 10), manque = s.className === 'manque'; return { id: 'cran-mat-' + i, i: s.querySelector('img'), nom: r, a: v(a), q: v(q), manque, dit: manque ? majuscule(piste || e) : { 'sur place': 'Sur place', 'en route': 'Quelqu’un l’apporte', 'en réserve': 'Dans tes réserves' }[e] || majuscule(e) }; });
  A.l = Object.fromEntries([...A.lignes, ...A.gestes].map((x) => [x.id, x])); return A;
}
const demiC = (n) => (n % 1 ? n.toLocaleString('fr-FR', { maximumFractionDigits: 2 }) : nbG(n));
const nombreC = (m) => { const b = faire('<b class="nombre-c"></b>'); b.textContent = demiC(m.a >= m.q ? m.q : m.a); if (m.a < m.q) b.append(faire(`<small> / ${demiC(m.q)}</small>`)); return b; };
const caseC = (m) => { const c = faire('<div class="mat-c"></div>'); c.dataset.l = m.id; if (m.manque) c.classList.add('faute-c'); c.append(m.i.cloneNode(true), nombreC(m)); if (m.a < m.q) { const j = barreM(m.manque ? 10 : 100, !m.manque); j.firstChild.style.width = (100 * m.a) / m.q + '%'; c.append(j); } else c.append(faire('<em>Sur place</em>')); return c; };
window.VARIANTES['Un chantier'] = {
  /** La version du jeu, dans le même ordre, avec les standards : le dessin et le nom de l'action, sans texte dessous, « 29 / 40 », le chiffre en rouge s'il en manque. */
  B(jeu, o) {
    const A = lireChantierM(jeu, o); if (!A) return; A.suite = ''; A.pause = '';
    const t = titreP(A), ou = faire('<em></em>'); ou.textContent = A.etape ? `Étape ${A.etape} sur 10` : `${A.fait}, ${A.part} %`; t.querySelector('p').append(ou);
    const g = faire('<div class="mats-c"></div>');  g.append(...A.mat.map(caseC));
    poserP(A, 236, 'clair-p chantier-p', t, g, listeP(A, (x) => { const b = actP(x, 'act-p', '<i class="dessin-p"></i><span><b></b><em></em></span>'); b.querySelector('b').textContent = x.bref; const e = b.querySelector('em'); if (x.sorte === 'refusee') e.textContent = sousP(x); else e.remove(); return b; }), gestesP(A));
  },
};

// ───── Construire, à refaire en entier : trois idées qui s'essaient (choisir, voir le prix, placer, bâtir) ─────
const STOCK_K = { 'Graines et plants': 8, 'Légumes': 23, 'Blé': 41, Bois: 124, Pierre: 73, Paille: 32, Planches: 9, Clous: 0, Fer: 0, Argile: 0 };
/** Nom, image, prix, durée, modèles. Les prix sont des exemples, sauf les plans de maison et « dans ta caravane ». */
const CHOSES_K = {
  Maison: [['Maison', 'g2jm0u1dck6lk', {}, '', 4], ['Mur', '1rk2gqe1uikv2w', {}, '', 4], ['Sol', 'uettsx1q5wthb', {}, '', 5], ['Toit', 'd6hjo4r7adku', {}, '', 4], ['Porte', 'fyhpfr1d29olx', {}, '', 2], ['Fenêtre', 'xt9vm51yu1g53', {}, '', 3]],
  Meubles: [['Lit', 'aormpo2x4gqc', {}, '1 heure', 6, 'Dans ta caravane'], ['Berceau', 'rb5sca1mae7qq', { Bois: 4 }, '4 heures', 1], ['Table', '10bs7v51fc4511', { Bois: 2 }, '2 heures', 5], ['Chaise', 'jgfy6bxpyg85', { Bois: 1 }, '1 heure', 5], ['Banc', 'cgb0v51vjsrfn', { Bois: 3, Clous: 1 }, '3 heures', 2], ['Coffre', '1w55juiitd4q4', { Bois: 4 }, '4 heures', 4], ['Foyer', '1xf0sthlvkafr', { Pierre: 12 }, '4 heures', 2], ['Cuisine', 'i2ha241wbjahu', { Bois: 4 }, '3 heures', 6], ['Bureau', 'auq79yf45qy6', { Bois: 5 }, '5 heures', 4], ['Meule', 'zmjh5o1p4qoli', { Pierre: 8 }, '1 jour', 6], ['Bougie', '1jmlwgp19vn5wj', {}, '1 heure', 4], ['Chien', 'p61f3u1hx15ww', {}, 'Tout de suite', 3]],
  Abris: [['Bûcher', '1igj38c107o3rc', { Bois: 14 }, '1 jour', 7], ['Hutte', 'ye2e2xm884nb', { Bois: 8 }, '1 jour', 1], ['Dépôt', 'gsyb8y195inbw', { Bois: 6 }, '4 heures', 4], ['Fumoir', 'ra0uzqr5ab1y', { Bois: 18, Clous: 4 }, '3 jours', 1], ['Fours', '15k2xtz1e0pj15', { Bois: 10 }, '1 jour', 6]],
  Champs: [['Champ', '1jd5aah1hxiagl', {}, 'Selon sa taille', 2], ['Potager', '1wa5w8hsjvsb3', {}, '4 heures', 1], ['Poules', '8w7zmikpqwe', { Bois: 6, Clous: 1 }, '1 jour', 2], ['Ruche', 'rsdhsgjkkamu', { Paille: 3 }, '3 heures', 3], ['Épouvantail', 'l434ug1eioams', { Bois: 2, Paille: 1 }, '1 heure', 1], ['Chêne', '18qy33b1m3q6gn', {}, '1 heure', 1], ['Bouleau', 'w03n6f5kywmh', {}, '1 heure', 1], ['Sapin', '1b31abyyep1um', {}, '1 heure', 1]],
  Dehors: [['Clôture', '4n970x1yo77y3', { Bois: 2 }, '1 heure le mètre', 4], ['Haie', 'je17nyjlijwc', {}, '1 heure', 1], ['Allée', 'coolyf3zu4s1', {}, '1 heure la case', 2], ['Fleurs', '17mar641223z1k', {}, '1 heure', 7], ['Buisson', '13b0l8lo3zri7', {}, '1 heure', 1], ['Rocher', '100i37xhbek1v', {}, '1 heure', 1], ['Lumière', 'zwdh0r1q8frfb', {}, '1 heure', 6], ['Pancarte', 'je7mta1ql69vo', { Bois: 1 }, '1 heure', 7]],
  Terrain: [['Agrandir', null, {}, 'Des pièces, selon la taille', 1], ['Débroussailler', null, {}, '1 heure la case', 1], ['Creuser', null, {}, '3 heures la case', 1], ['Pont', null, { Bois: 20 }, '2 jours', 1]],
};
const ICONES_K = { Zones: 'M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M11 4h2M11 20h2M4 11v2M20 11v2', Récents: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 8v4.500l3 2', Dormir: 'M3 20V6M3 16h18v4M21 16v-3a3 3 0 0 0-3-3h-7v6M3 10h4.500a2 2 0 0 1 2 2v4', Manger: 'M4 11h16a8 8 0 0 1-16 0zM8 7.500c0-1.500 1.500-1.500 1.500-3M13 7.500c0-1.500 1.500-1.500 1.500-3', Ranger: 'M4 9.500c0-3 2-4.500 8-4.500s8 1.500 8 4.500v9H4zM4 11.500h16M10.500 11.500v3h3v-3', Cuisiner: 'M12 3.500c1 3.500 5.500 5 5.500 10a5.500 5.500 0 0 1-11 0c0-2.500 1.500-3.500 2-5.500 1.500.500 2 1.500 2.500 2.500.500-2 .500-4.500 1-7z', Travailler: 'M5 19L15 9M12.500 6.500l3-3 5 5-3 3zM5 19l-1 1', Décorer: 'M9 4h6l-1.500 5h-3zM10.500 9c-3 2-4 4-4 6.500a5.500 5.500 0 0 0 11 0c0-2.500-1-4.500-4-6.500', Ateliers: 'M4 20h16M6 20V10h12v10M8.500 10V5h3v5M10 20v-4.500a2 2 0 0 1 4 0V20', Arbres: 'M12 21v-7M12 14a5.500 5.500 0 1 1 0-11 5.500 5.500 0 0 1 0 11z', Fleurs: 'M12 21v-9M12 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM12 8c0-4 3-4 3-2s-1.500 2.500-3 2c-1.500.500-3 0-3-2s3-2 3 2zM12 12c0 3 3 3 3 1M12 17c2 0 4-1 4-3', Clôtures: 'M4 20V8l2-2 2 2v12M10 20V8l2-2 2 2v12M16 20V8l2-2 2 2v12M2 12h20M2 17h20', Village: 'M12 21s-6-6-6-11a6 6 0 0 1 12 0c0 5-6 11-6 11zM12 7.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5z', Maison: 'M3.5 11.5L12 4l8.5 7.5M6 10v10h12V10M10 20v-5h4v5', Meubles: 'M3 20V6M3 16h18v4M21 16v-3a3 3 0 0 0-3-3h-7v6M3 10h4.5a2 2 0 0 1 2 2v4', Abris: 'M3.5 8.5L12 4l8.5 4.5v10h-17zM7.500 18.500v-6h9v6', Champs: 'M12 21V9M12 13c-4 0-5-2-5-5 4 0 5 2 5 5zM12 10c4 0 5-2 5-5-4 0-5 2-5 5zM5 21h14', Dehors: 'M4 20V8l2-2 2 2v12M10 20V8l2-2 2 2v12M16 20V8l2-2 2 2v12M2 12h20M2 17h20', Terrain: 'M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14' };
const aK = (r) => STOCK_K[r] || 0, MANQUE_K = (x) => Object.entries(x[2]).filter(([r, n]) => aK(r) < n);
/** L'image d'une ressource, prise dans le jeu. */
const resK = (r, o) => { const u = o.D.images[o.D.catalogue.images[r]]; return u ? imgG(u) : imageH(r, o); };
/** Le nom de la chose dans les menus du jeu, quand il diffère. */
const JEU_K = { Cuisine: 'Plan de travail', Meule: 'Ateliers', Bougie: 'Éclairer', Chien: 'Animaux', 'Bûcher': 'Réserves', 'Dépôt': 'Dépôts', Poules: 'Basse-cour' };
const METIERS_K = /^(Menuisier|Maçon|Forgeron|Fondeur|Tapissier|Tanneur|Charpentier)$/;
/** Les modèles d'une chose, avec leur vrai prix. */
const modelesK = (x, o) => x.l || (o.D.catalogue.modeles[JEU_K[x[0]] || x[0]]?.l || []).map(([id, nom, im, etat, mal]) => { const [prix, jours] = o.D.catalogue.recettes[id] || [{}, 0], don = /^Caravane/.test(etat), j = jours * 1.27, m = [nom, im, don || /Gratuit/.test(etat) ? {} : prix, !jours ? '' : typeof jours === 'string' ? jours : j < 0.9 ? `${Math.max(1, Math.round(j * 9))} heures` : `${Math.round(j)} jour${Math.round(j) > 1 ? 's' : ''}`, 1, don ? 'Dans ta caravane' : '']; m.f = familleK(x); m.metier = METIERS_K.test(etat) ? etat.toLowerCase() : ''; m.id = id; m.etat = etat; m.mal = mal; return m; });
const imageK = (x, o, f) => (x[1] && o.D.images[x[1]] ? faire(`<img class="im-k" alt="" src="${o.D.images[x[1]]}">`) : faire(`<span class="im-k sans-k">${trace(ICONES_K[f] || ICONES_K.Terrain)}</span>`));
const familleK = (x) => x.f || Object.keys(CHOSES_K).find((f) => CHOSES_K[f].includes(x));
/** Le premier catalogue : une petite case, ce qui manque dessous. */
const chose1K = (x, o, choisir1) => { const m = MANQUE_K(x), b = gesteF('<button type="button" class="chose-k"><b></b></button>', () => choisir1(x)); b.prepend(imageK(x, o, familleK(x))); b.querySelector('b').textContent = x[0]; if (m.length) { b.classList.add('faute-k'); const e = faire('<em></em>'); e.textContent = m.length > 1 ? `Manque ${m.length}` : `Manque ${m[0][0].toLowerCase()}`; b.append(e); } else if (x[5]) { const e = faire('<em class="don-k">Caravane</em>'); b.append(e); } return b; };
/** Tout le catalogue du jeu, une famille par onglet ; ce qui est trop haut pour le joueur dit son niveau. */
let toutK0 = null; const recentsK = [];
const toutK = (o) => (toutK0 ||= (() => {
  const T = { Récents: recentsK }, metier = (e) => /(ier|on|eur|iste|cier|teur)$/i.test(e) && !o.D.catalogue.images[e];
  for (const [f, sortes] of o.D.tout) T[f] = sortes.map((s) => {
    const l = s.l.map((v) => { const don = /^Caravane/.test(v.etat), j = v.jours * 1.27, h = Math.max(1, Math.round(j * 9)), m = [v.nom, v.im, don || v.etat === 'Gratuit' ? {} : v.prix, typeof v.jours === 'string' ? v.jours : !v.jours ? '' : v.par ? `${h} heure${h > 1 ? 's' : ''} ${v.par}` : j < 0.9 ? `${h} heure${h > 1 ? 's' : ''}` : `${Math.round(j)} jour${Math.round(j) > 1 ? 's' : ''}`, 1, don ? 'Dans ta caravane' : '']; Object.assign(m, { f, id: v.id, sert: v.sert, etat: v.vu ? v.etat : `Niveau ${v.niveau}`, mal: v.vu && v.mal, metier: v.vu && v.mal && metier(v.etat) ? v.etat.toLowerCase() : '', loin: !v.vu, niveau: v.niveau }); return m; });
    const de = (/^(Champ|Mon terrain)$/.test(s.nom) && l[0]) || l.find((m) => m[5]) || l.filter((m) => !m.loin && !m.mal && !MANQUE_K(m).length).at(-1) || l[0], x = [s.nom, de[1], {}, '', l.length]; return Object.assign(x, { l, f, de: de[0] });
  });
  T.Champs[0][1] = '1jd5aah1hxiagl'; const un = (f, n) => T[f].find((x) => x[0] === n); recentsK.push(...[['Dormir', 'Lit'], ['Clôtures', 'Clôture'], ['Abris', 'Réserves'], ['Ranger', 'Coffre']].map(([f, n]) => un(f, n)).filter(Boolean)); return T;
})());
/** Le nom du modèle qui s'ouvre d'abord, et ses couvertures. */
const premierK = (x, o) => { const M = o.D.catalogue.modeles[JEU_K[x[0]] || x[0]]; return x.l ? { de: x.de, teintes: M && M.de === x.de && x[0] === 'Lit' ? M.teintes : [] } : M; };
/** Ce que dit une chose sous son nom : « Caravane : 1 », « Possible », ou ce qui manque. */
const etatK = (x) => { if (x.loin) return [x.etat, false]; const l = MANQUE_K(x).map(([r]) => r); if (x.etat) return x.metier || !l.length ? [x.etat, x.mal] : [`Manque ${l[0].toLowerCase()}`, true]; if (x[5]) return ['Caravane', false]; const m = MANQUE_K(x); return m.length ? [`Manque ${m[0][0].toLowerCase()}`, true] : ['Possible', false]; };
/** La case du jeu : une grande image, le nombre de modèles dans le coin. */
const choseK = (x, o, choisir1) => { const M = premierK(x, o), l = modelesK(x, o), y = l.find((m) => m[0] === M?.de) || l[0] || x, [dit, mal] = etatK(y), b = gesteF('<button type="button" class="carte-k"><span class="cadre-k"></span><b></b><em></em></button>', () => choisir1(x, b)); b.dataset.l = 'h-ch-' + x[0]; b.firstChild.append(imageK(x, o, familleK(x))); if (l.length > 1) { const n = faire('<i></i>'); n.textContent = l.length; b.firstChild.append(n); } b.querySelector('b').textContent = x[0]; const e = b.querySelector('em'); e.remove(); b.setAttribute('aria-label', `${x[0]}, ${dit}`); if (x[0].length > 14) b.classList.add('deux-k'); else if (x[0].length > 11) b.classList.add('long-k'); if (y.loin) b.classList.add('plus-tard-k'); return b; };
/** Ce qu'il faut : les mêmes cases que sur un chantier. */
const prixK = (x, o) => { const l = Object.entries(x[2]), g = faire('<div class="mats-c"></div>'); if (!l.length) { const p = faire('<p class="doux rien-k"></p>'); p.textContent = x[5] ? 'Rien à payer, c’est dans ta caravane' : 'Rien à payer'; return p; } g.append(...l.map(([r, n]) => { const a = aK(r), m = { a: Math.min(a, n), q: n, manque: a < n }, c = faire('<div class="mat-c"></div>'); c.title = r; c.append(resK(r, o), nombreC(m)); if (l.length > 4) g.classList.add('serre-k'); if (m.manque) { c.classList.add('faute-c'); const j = barreM(10); j.firstChild.style.width = (100 * a) / n + '%'; c.append(j); } else { const e = faire('<em></em>'); e.textContent = r; c.append(e); } return c; })); return g; };
/** Glisser de gauche à droite sur une page du tiroir : la page d'avant. Elle suit le doigt, et reprend sa place si l'on n'est pas allé assez loin. */
const reculerK = (t, retour) => {
  let d = null, dx = 0, fini = 0; const ou = (e) => (e.touches ? e.touches[0] : e);
  const debut = (e) => { if (e.target.closest('input')) return; const q = ou(e); d = { x: q.clientX, y: q.clientY, sens: 0 }; dx = 0; };
  const bouge = (e) => { if (!d || (!e.touches && !e.buttons)) return void (d = null); const q = ou(e), y = Math.abs(q.clientY - d.y); dx = q.clientX - d.x; if (!d.sens && Math.max(Math.abs(dx), y) > 8) d.sens = dx > 0 && dx > 1.5 * y ? 1 : -1; if (d.sens === 1) { if (e.cancelable) e.preventDefault(); t.lastChild.style.transform = `translateX(${Math.max(0, dx)}px)`; t.lastChild.style.opacity = Math.max(0.4, 1 - dx / 400); } };
  const fin = () => { if (d?.sens === 1) { fini = Date.now(); t.lastChild.style.transform = ''; t.lastChild.style.opacity = ''; if (dx > 60) retour(); } d = null; };
  t.addEventListener('touchstart', debut, { passive: true }); t.addEventListener('touchmove', bouge, { passive: false }); t.addEventListener('touchend', fin); t.addEventListener('touchcancel', () => { dx = 0; fin(); });
  t.addEventListener('mousedown', debut); t.addEventListener('mousemove', bouge); t.addEventListener('mouseup', fin); t.addEventListener('dragstart', (e) => e.preventDefault());
  t.addEventListener('click', (e) => { if (Date.now() - fini < 300) { e.stopPropagation(); e.preventDefault(); } }, true);
};
/** Le mode en entier. `ouvrir(E)` dessine l'accueil de chaque idée ; le prix et le placement sont les mêmes partout. */
function modeK(jeu, o, accueil) {
  const bas = jeu.querySelector('.bas'), tire = jeu.querySelector('.outils'); if (!bas || !tire) return;
  jeu.dataset.k = '1'; const E = { jeu, o, bas, nav: tire, vu: null };
  const principale = faire('<div></div>'); principale.innerHTML = o.deplier(o.D.ecrans[o.D.depart.accueil].html); const barre = principale.querySelector('.outils .rangee');
  for (const b of barre.querySelectorAll('.bi')) b.setAttribute('aria-pressed', String(b.dataset.commande === 'construire'));
  barre.querySelector('[data-commande="construire"]').dataset.commande = 'fermer-k'; barre.querySelector('[data-commande="fermer-k"]').dataset.va = o.D.depart.agir;
  const cinq = [...barre.children], calque = faire('<div class="calque-k"></div>'); jeu.querySelector('.fond-m').after(calque); E.calque = calque; E.jeu = jeu; E.bas = bas;
  E.poserNav = (l) => { const r = tire.querySelector('.rangee'); r.replaceChildren(...(l || cinq)); jeu.toggleAttribute('data-outil', !!l && !E.premier); };
  E.fermer = () => { for (const x of jeu.querySelectorAll('.k-m')) x.remove(); calque.replaceChildren(...[...calque.children].filter((c) => /bati-k|peint-fait-k|garde-k|pose-k/.test(c.className))); calque.onclick = null; };
  E.tiroir = (titre, retour, ...l) => { const t = faire('<section class="tiroir k-m"><div class="tete-k"><h2></h2></div><div class="corps-k"></div></section>'), h = t.querySelector('.tete-k'); h.querySelector('h2').textContent = titre; if (retour) h.prepend(gesteF(`<button type="button" class="rond-k" aria-label="Retour">${trace('M14.5 5L8 12l6.500 7')}</button>`, retour)); h.append(gesteF(`<button type="button" class="rond-k" aria-label="Fermer">${trace('M6 6l12 12M18 6L6 18')}</button>`, () => { E.fermer(); E.attendre(); })); t.lastChild.append(...l.filter(Boolean)); if (retour) reculerK(t, retour); bas.prepend(t); if (!E.premier) calque.onclick = E.dehors; return t; };
  /** Tiroir fermé : la carte entière. Toucher ce qui existe ouvre son petit menu. */
  E.attendre = () => { E.poserNav(E.onglets?.()); const r = gesteF('<button type="button" class="rouvrir-k k-m">Choisir</button>', () => E.accueil()); bas.prepend(r); calque.onclick = (e) => E.toucher(e); };
  E.toucher = (e) => { if (E.premier) E.petitMenu(e.offsetX, e.offsetY); else E.dehors(e); };
  /** Le petit menu de ce qui est déjà bâti. */
  E.petitMenu = (x, y) => { for (const p of jeu.querySelectorAll('.pop-k')) p.remove(); const p = faire('<div class="pop-k k-m roulette petit-p"><div class="tete-p"><p><b>Maison</b><span>Une pièce, murs de bois</span></p></div><div class="liste-p"></div></div>'); for (const [t, s, d] of [['Modèle', 'Murs, sol, toit, portes', ICONES_K.Maison], ['Agrandir', 'Tire un mur ou un coin', 'M4 10V4h6M20 14v6h-6M4 4l7 7M20 20l-7-7'], ['Déplacer', 'Avec ce qu’il y a dedans', 'M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3'], ['Démolir', 'Annuler la fait revenir', 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13']]) { const b = gesteF('<button type="button" class="act-p"><span><b></b><em></em></span></button>', () => {}, 'Dans le jeu, cela s’ouvre ici.'); b.prepend(faire(trace(d))); b.querySelector('b').textContent = t; b.querySelector('em').textContent = s; if (t === 'Démolir') b.classList.add('oter-k'); p.lastChild.append(b); } E.poserPop(p, x, y, 220); };
  E.poserPop = (p, x, y, w) => { p.style.width = w + 'px'; jeu.append(p); const W = jeu.clientWidth, b = tire.getBoundingClientRect(), H = b.width > b.height ? b.top : jeu.clientHeight, R = b.width > b.height ? W : b.left; p.style.left = Math.max(6, Math.min(R - w - 6, x - w / 2)) + 'px'; p.style.top = Math.max(100, Math.min(H - p.offsetHeight - 8, y + 26)) + 'px'; };
  /** Le premier catalogue : la fiche dans le tiroir. */
  E.prix1 = (x) => {
    const l = modelesK(x, o); if (l.length > 1) return E.modeles(x, l); if (l.length) { l[0][0] = x[0]; l[0][1] ||= x[1]; x = l[0]; }
    E.fermer(); E.poserNav(E.onglets?.()); const t = faire('<div class="fiche-k"><div class="titre-k"><p><b></b><span></span></p></div></div>'); t.querySelector('.titre-k').prepend(imageK(x, o, familleK(x))); t.querySelector('b').textContent = x[5] || (x[4] > 1 ? `${x[4]} modèles` : 'Un seul modèle'); t.querySelector('span').textContent = /^\d/.test(x[3]) ? `${x[3]} environ` : x[3];
    const g = faire('<div class="gestes-p"></div>'); if (x[4] > 1) g.append(gesteF('<button type="button" class="geste-p">Autre modèle</button>', () => {}, 'Dans le jeu, les modèles s’ouvrent ici, avec leur image et leur prix.')); g.append(gesteF('<button type="button" class="geste-p fort-k">Placer</button>', () => E.placer(x))); t.append(prixK(x, o), g); E.tiroir(x[0], () => E.accueil(), t);
  };
  /** Tous les modèles en cases ; celui que l'on touche montre son prix juste dessous. */
  E.modeles = (x, l) => {
    E.fermer(); E.poserNav(E.onglets?.()); const g = faire('<div class="choses-k modeles-k"></div>'), d = faire('<div class="fiche-k choisi-k"></div>'), M = o.D.catalogue.modeles[JEU_K[x[0]] || x[0]]; let vu = l.find((m) => m[5]) || l.find((m) => !m.metier && !MANQUE_K(m).length) || l[0], teinte = 0;
    const dessiner = () => {
      g.replaceChildren(...l.map((m) => { const b = chose1K(m, o, () => { vu = m; teinte = 0; dessiner(); }); b.setAttribute('aria-pressed', String(m === vu)); if (m.metier) { b.classList.add('faute-k'); b.querySelector('em')?.remove(); const e = faire('<em></em>'); e.textContent = majuscule(m.metier); b.append(e); } return b; }));
      const t = faire('<div class="titre-k"><p><b></b><span></span></p></div>'), dit = o.D.catalogue.dits[vu[0]]; t.querySelector('b').textContent = vu[0]; t.querySelector('span').textContent = vu.metier ? `Il faut un ${vu.metier}` : vu[5] || (vu[3] ? `${vu[3]} environ` : 'Possible'); if (vu.metier) t.querySelector('span').className = 'mal-k';
      if (M.de === vu[0] && M.teintes.length > 1) { const z = faire('<div class="teintes-k"></div>'); z.append(...M.teintes.map(([n, im], i) => { const b = gesteF('<button type="button"></button>', () => { teinte = i; dessiner(); }); b.setAttribute('aria-label', n); b.setAttribute('aria-pressed', String(i === teinte)); b.append(faire(`<img alt="" src="${o.D.images[im]}">`)); return b; })); t.append(z); }
      const p = dit && faire('<p class="dit-k" hidden></p>'); if (p) { p.textContent = dit; t.append(gesteF('<button type="button" class="info-k" aria-label="À quoi il sert"><i>i</i></button>', () => { p.hidden = !p.hidden; })); }
      const v = gesteF('<button type="button" class="geste-p fort-k">Placer</button>', () => { const y = [...vu]; y.f = vu.f; if (M.de === vu[0]) y[1] = M.teintes[teinte]?.[1] || y[1]; E.placer(y); }), z = faire('<div class="gestes-p"></div>'); v.disabled = !!vu.metier; z.append(v); d.replaceChildren(t, ...(p ? [p] : []), prixK(vu, o), z);
    };
    dessiner(); const z = faire('<div class="rayon-k"></div>'); z.append(g); E.tiroir(x[0], () => E.accueil(), z, d).classList.add('haut-k');
  };
  /** La petite liste du jeu, dans le tiroir, à la place des cases : une ligne par modèle. La ligne touchée montre son prix au bas, avec « Placer ». */
  E.prix = (x, carte) => {
    E.glisse = jeu.querySelector('.cartes-k')?.scrollLeft || 0;
    E.chose = x; const M = premierK(x, o), l = modelesK(x, o), une = [...x]; une.f = familleK(x); const lignes = (l.length ? l : [une]).map((m) => { const c = E.change; if (!c?.dit) return m; const n = Object.assign([...m], { f: m.f, id: m.id, sert: m.sert, etat: m.etat, mal: m.mal, metier: m.metier, loin: m.loin, niveau: m.niveau }); if (!m[5]) n[3] = c.dit; if (c.fois) n[2] = Object.fromEntries(Object.entries(m[2]).map(([r, q]) => [r, Math.ceil(q * c.fois - 1e-9)])); return n; }), vise = lignes.find((m) => m[0] === M?.de) || lignes[0]; let vu = vise, teinte = 0, haut = null;
    const p = faire('<div class="petit-menu large liste-k"></div>'); let retour = null;
    const prendre = (m, im) => { if (m.loin) return dire(`Il faut le niveau ${m.niveau}.`); if (m.metier) return dire(`Il faut un ${m.metier}.`); const y = [...m]; y.f = m.f; if (im) y[1] = im; y[1] ||= x[1]; if (E.change) { const c = E.change; E.change = null; return c.faire(y); } y.don = m.etat; if (x[0] === 'Mon terrain') return peindreK(E, y, PEINDRE_K[y[0]]); if (TRACER_K[x[0]]) return tracerK(E, y, TRACER_K[x[0]]); if (PEINDRE_K[x[0]]) return peindreK(E, y, PEINDRE_K[x[0]]); E.placer(y); };
    const MOT = E.change ? E.change.mot : TRACER_K[x[0]] ? 'Tracer' : x[0] === 'Mon terrain' ? 'Peindre' : !PEINDRE_K[x[0]] ? 'Placer' : PEINDRE_K[x[0]].coins ? 'Tracer' : 'Peindre';
    const vignette = (m) => { const i = imageK(m[1] ? m : [0, x[1] && lignes.length === 1 ? x[1] : null], o, familleK(x)); i.classList.add('vignette'); return i; };
    const liste = () => {
      const z = faire('<div class="fenetre-crans"></div>'); retour = null; T.querySelector('h2').textContent = x[0];
      for (const m of lignes) { const [dit, mal] = etatK(m), r = faire('<div class="rang-cran"></div>'), b = gesteF('<button class="cran" type="button"><b></b><span class="etat-cran"></span></button>', () => { vu = m; teinte = 0; haut = p.querySelector('.fenetre-crans').scrollTop; liste(); }), i = gesteF('<button class="info-menu info-cran" type="button"><i>i</i></button>', () => infos(m)); if (m === vu) { b.classList.add('vise'); b.setAttribute('aria-current', 'true'); } b.prepend(vignette(m)); b.querySelector('b').textContent = m[0]; const e = b.querySelector('.etat-cran'); e.textContent = dit; e.classList.add(m.loin ? 'loin-k' : mal ? 'manque' : 'bon'); i.setAttribute('aria-label', `À quoi sert : ${m[0]}`); r.append(b, i); z.append(r); }
      const f = faire('<div class="prix-l"><div class="titre-k"><p><b></b><span></span></p></div></div>'), t = f.firstChild, dit = t.querySelector('span'); t.querySelector('b').textContent = vu[0]; dit.textContent = vu.loin ? `Il faut le niveau ${vu.niveau}` : vu.metier ? `Il faut un ${vu.metier}` : vu[5] || (/^\d+ \S+$/.test(vu[3]) ? `${vu[3]} environ` : vu[3] || 'Possible'); if (vu.metier) dit.className = 'mal-k';
      if (M?.de === vu[0] && M.teintes.length > 1) { const q = faire('<div class="teintes-k"></div>'); q.append(...M.teintes.map(([n, im], i) => { const b = gesteF('<button type="button"></button>', () => { teinte = i; haut = z.scrollTop; liste(); }); b.setAttribute('aria-label', n); b.setAttribute('aria-pressed', String(i === teinte)); b.append(faire(`<img alt="" src="${o.D.images[im]}">`)); return b; })); t.append(q); }
      const g = gesteF(`<button type="button" class="geste-p fort-k">${MOT}</button>`, () => prendre(vu, M?.de === vu[0] ? M.teintes[teinte]?.[1] : null)), w = faire('<div class="gestes-p"></div>'); g.disabled = !!vu.metier || !!vu.loin; w.append(fleche(), g); if (Object.keys(vu[2]).length) f.append(prixK(vu, o)); f.append(w); p.replaceChildren(z, f); loger();
    };
    const infos = (m) => {
      const z = faire('<div class="fenetre-crans infos-k"></div>'), dit = o.D.catalogue.dits[m[0]] || m.sert, titre = (n) => { const h = faire('<h3></h3>'); h.textContent = n; return h; }, texte = (n, c) => { const q = faire('<p></p>'); q.textContent = n; if (c) q.className = c; return q; };
      haut = p.querySelector('.fenetre-crans')?.scrollTop ?? null; retour = liste; T.querySelector('h2').textContent = m[0];
      if (dit) z.append(titre('Ce qu’il change'), texte(dit)); z.append(titre('Pour le faire'), prixK(m, o)); if (m[3] && !m[5]) z.append(texte(/^\d+ \S+$/.test(m[3]) ? `${m[3]} environ` : m[3])); if (m.metier) z.append(texte(`Il faut un ${m.metier}`, 'manque')); const w = faire('<div class="gestes-p infos-b"></div>'), g = gesteF(`<button type="button" class="geste-p fort-k">${MOT}</button>`, () => prendre(m)); g.disabled = !!m.metier || !!m.loin; w.append(fleche(), g); const h = faire('<b class="nom-i"></b>'); h.textContent = m[0]; z.prepend(h); p.replaceChildren(z, w);
    };
    const loger = () => { const garde = haut; requestAnimationFrame(() => { const z = p.querySelector('.fenetre-crans:not(.infos-k)'), c = p.querySelector('.vise'); if (z && c) { if (garde !== null) z.scrollTop = garde; const y = c.parentNode.offsetTop; if (y < z.scrollTop) z.scrollTop = y; else if (y + 40 > z.scrollTop + z.clientHeight) z.scrollTop = y + 40 - z.clientHeight; } }); };
    E.fermer(); E.poserNav(); const reculer = () => (retour ? retour() : E.change ? E.change.retour() : E.accueil()), T = E.tiroir(x[0], reculer, p); T.classList.add('haut-k', 'sans-tete-k'); T.setAttribute('role', 'dialog'); T.setAttribute('aria-label', x[0]); T.prepend(faire('<i class="prise-k"></i>')); const fleche = () => gesteF(`<button type="button" class="retour-b" aria-label="Retour">${trace('M14.5 5L8 12l6.500 7')}</button>`, reculer); liste();
  };
  /** La carte entière ; trois boutons, toujours les mêmes. */
  E.placer = (x, ou) => {
    E.fermer(); const f = faire('<div class="fantome-k"></div>'), r = calque.getBoundingClientRect(); let tour = 0; f.append(imageK(x, o, familleK(x))); calque.append(f);
    const mettre = (px, py) => { f.style.left = px + 'px'; f.style.top = py + 'px'; f.p = [px, py]; }; mettre(...(ou || E.point || [r.width * 0.5, r.height * 0.5])); calque.onclick = (e) => { if (e.target === calque) mettre(e.offsetX, e.offsetY); };
    f.onpointerdown = (e) => { f.setPointerCapture(e.pointerId); f.onpointermove = (m) => { const q = calque.getBoundingClientRect(); mettre(m.clientX - q.left, m.clientY - q.top); }; }; f.onpointerup = () => { f.onpointermove = null; };
    const m = MANQUE_K(x), l = faire('<p class="ligne-prix-k k-m"><b></b><span></span></p>'); l.firstChild.textContent = x[0]; for (const [n, q] of Object.entries(x[2])) { const s = faire('<i></i>'); s.append(resK(n, o), nombreC({ a: Math.min(aK(n), q), q })); if (aK(n) < q) s.classList.add('faute-c'); l.lastChild.append(s); } if (!Object.keys(x[2]).length) l.lastChild.textContent = x[5] || 'Rien à payer'; bas.prepend(l);
    const bouton1 = (mot, d, faire1, cl) => gesteF(`<button type="button" class="bi ${cl || ''}">${trace(d)}<span>${mot}</span></button>`, faire1);
    E.poserNav([bouton1('Annuler', 'M6 6l12 12M18 6L6 18', () => { E.point = null; E.accueil(); }), bouton1('Tourner', 'M19 12a7 7 0 1 1-2.500-5.400M19 3v4.500h-4.500', () => { tour += 90; f.firstChild.style.transform = `rotate(${tour}deg)`; }), bouton1('Bâtir', 'M5 12.500l4.500 4.500L19 7.500', () => { const b = faire('<div class="bati-k"></div>'); b.append(f.firstChild.cloneNode(true)); b.style.left = f.style.left; b.style.top = f.style.top; b.firstChild.style.transform = f.firstChild.style.transform; calque.append(b); if (!E.premier) { const q = calque.getBoundingClientRect(); E.garder({ g: 'objet', nom: x[0], b: [f.p[0] - q.width / 2 - 38, f.p[1] - q.height / 2 - 38, 76, 76], c: [E.chose.f, E.chose[0]], el: b }); } if (E.chose?.l) { const i = recentsK.indexOf(E.chose); if (i >= 0) recentsK.splice(i, 1); recentsK.unshift(E.chose); recentsK.length = Math.min(8, recentsK.length); } E.point = null; dire(m.length ? `C’est noté. Il manque encore : ${m.map(([n]) => n.toLowerCase()).join(', ')}.` : 'C’est noté : il va s’y mettre.'); E.fermer(); E.attendre(); }, 'fort-k')]);
  };
  modifierK(E);
  E.accueil = () => { E.change = null; E.fermer(); E.poserNav(E.onglets?.()); accueil(E); }; E.accueil(); return E;
}
// ───── Modifier ce qui existe : on le touche, son petit menu s'ouvre à côté ─────
const D_K = { bouger: 'M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3', oter: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13', agrandir: 'M4 10V4h6M20 14v6h-6M4 4l7 7M20 20l-7-7', copier: 'M8 8h12v12H8zM16 8V4H4v12h4', plan: 'M5 3h11l3 3v15H5zM8 9h8M8 13h8M8 17h5', porte: 'M6 21V4h12v17M3 21h18M14.500 12.500v1', fenetre: 'M4 5h16v14H4zM12 5v14M4 12h16', passage: 'M5 21V4M19 21V4M5 4h14M9 21v-2M15 21v-2', plier: 'M3 17l9-9 9 9M12 8v0', mur: 'M3 6h18v12H3zM3 12h18M9 6v6M15 12v6', sol: 'M4 4h16v16H4zM4 12h16M12 4v16', toit: 'M2.500 14L12 5l9.500 9M6 11v8h12v-8', modele: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z', portail: 'M4 20V6M20 20V6M4 9h16M4 15h16M12 7v11', couper: 'M4 20L15 9M12 6c3-3 6-3 8-1-1 4-3 6-6 6z', peindre: 'M20 3.500L11 13M9.500 12l2.700 2.700c.4 3.300-2.200 5.800-8.200 5.300 1.500-1 1.600-2 1.800-3.700.2-2 1.500-3.600 3.700-4.300z' };
/** Ce que la carte montre déjà, en points depuis le milieu : `b` la boîte, `c` sa place au catalogue. */
const BATIS_K = [
  { g: 'porte', nom: 'Porte', dit: 'Un mètre de large', b: [-104, -32, 32, 18], c: ['Maison', 'Porte'] },
  { g: 'mur', nom: 'Mur de bois', dit: '5 m', b: [-134, -110, 92, 13] }, { g: 'mur', nom: 'Mur de bois', dit: '5 m', b: [-134, -30, 92, 13] }, { g: 'mur', nom: 'Mur de bois', dit: '5 m', b: [-134, -110, 13, 93] }, { g: 'mur', nom: 'Mur de bois', dit: '5 m', b: [-55, -110, 13, 93] },
  { g: 'maison', nom: 'Maison', dit: '5 × 5 m, une pièce', b: [-134, -110, 92, 93], coins: [[-8, -7], [-3, -7], [-3, -2], [-8, -2]], l: 20, s: 25 }, { g: 'maison', nom: 'Maison', dit: '6 × 5 m, une pièce', b: [-90, 50, 98, 77], coins: [[-5.5, 2.75], [0.5, 2.75], [0.5, 7.4], [-5.5, 7.4]], l: 21, s: 28 },
  { g: 'objet', nom: 'Puits', b: [81, -57, 30, 31], c: ['Champs', 'Puits'] }, { g: 'objet', nom: 'Grenier', b: [63, -146, 48, 50], c: ['Abris', 'Réserves'] }, { g: 'objet', nom: 'Bûcher', b: [-4, -100, 40, 23], c: ['Abris', 'Réserves'] }, { g: 'objet', nom: 'Babillard', b: [124, -22, 40, 27], c: ['Village', 'Babillard'] },
  { g: 'arbre', nom: 'Arbres', b: [-158, -184, 92, 84] },
  ...[[-150, 6, 86, 12], [-44, 6, 62, 12], [-150, 6, 13, 134], [7, 6, 13, 134], [-150, 126, 170, 14]].map((b) => ({ g: 'cloture', nom: 'Clôture', b, tour: [-150, 6, 170, 134], c: ['Clôtures', 'Clôture'] })), ...[[27, 42, 62, 11], [106, 42, 60, 11], [27, 42, 11, 116], [153, 42, 12, 116], [27, 146, 138, 12]].map((b) => ({ g: 'cloture', nom: 'Clôture', b, tour: [27, 42, 138, 116], c: ['Clôtures', 'Clôture'] })),
];
const modifierK = (E) => {
  const { calque, jeu, o } = E, centre = () => { const r = calque.getBoundingClientRect(); return [r.width / 2, r.height / 2, r]; }, cat = ([f, n]) => toutK(o)[f].find((x) => x[0] === n), batis = E.batis ||= BATIS_K.map((x) => ({ ...x })), carte = () => jeu.querySelector('.fond-m .large-m');
  /** La chose sous le doigt : la plus petite d'abord. Les minces se prennent à quelques points près. */
  E.viser = (e) => { const [cx, cy, r] = centre(), X = e.clientX - r.left - cx, Y = e.clientY - r.top - cy; return batis.filter((x) => { if (x.oter) return false; if (x.cases) return x.cases.has(Math.floor(X / M_K) + ',' + Math.floor((Y - 8) / M_K)); const [a, b, w, h] = x.b, m = x.g === 'objet' ? 6 : 4; return X > a - m && X < a + w + m && Y > b - m && Y < b + h + m; }).sort((a, b) => a.b[2] * a.b[3] - b.b[2] * b.b[3])[0]; };
  const cadre = (x, cl) => { const [cx, cy] = centre(), [a, b, w, h] = x.tour || x.b, d = faire(`<div class="vise-m-k ${cl || ''}"></div>`); Object.assign(d.style, { left: cx + a - 3 + 'px', top: cy + b - 3 + 'px', width: w + 6 + 'px', height: h + 6 + 'px' }); calque.append(d); return d; };
  /** Un morceau de la carte, pour porter la chose elle-même ; ou de l'herbe, pour cacher sa place. */
  const morceau = ([a, b, w, h], herbe) => { const k = document.createElement('canvas'), i = carte(), q = i.naturalWidth / 1400, [u, v] = herbe ? [a - Math.floor((a + 150) / 160) * 160 - 160 + 160, 176 + ((b % 16) + 16) % 16] : [a, b]; k.width = w * 2; k.height = h * 2; k.style.width = w + 'px'; k.style.height = h + 'px'; const g = k.getContext('2d'); if (herbe) { for (let y = 0; y < h; y += 96) g.drawImage(i, (700 + u) * q, (450 + v) * q, w * q, Math.min(96, h - y) * q, 0, y * 2, w * 2, Math.min(96, h - y) * 2); } else g.drawImage(i, (700 + u) * q, (450 + v) * q, w * q, h * q, 0, 0, w * 2, h * 2); return k; };
  const cacher = (x) => { if (x.el) return x.el.remove(); const [cx, cy] = centre(), k = morceau(x.b, true); k.className = 'garde-k'; k.style.left = cx + x.b[0] + 'px'; k.style.top = cy + x.b[1] + 'px'; calque.append(k); return k; };
  /** Fini : le petit message, « Annuler » en haut qui défait, et la carte. */
  const fini = (mot, defaire) => { dire(mot); E.fermer(); E.attendre(); for (const b of jeu.querySelectorAll('.haut [data-commande="annuler"]')) { b.disabled = false; b.onclick = (e) => { e.stopPropagation(); b.disabled = true; defaire?.(); dire('C’est annulé.'); }; } };
  const oter = (x) => { if (x.el) { const p = x.el.parentNode; x.el.remove(); x.oter = true; return fini('C’est enlevé.', () => { p.append(x.el); x.oter = false; }); } const tous = x.tour ? batis.filter((y) => y.tour?.join() === x.tour.join()) : [x], c = cadre(x, 'garde-k ote-k'); for (const y of tous) y.oter = true; fini(/maison|mur/.test(x.g) ? 'La moitié des matériaux te revient.' : x.g === 'arbre' ? 'C’est noté : il va les couper.' : 'C’est noté : il va l’enlever.', () => { c.remove(); for (const y of tous) y.oter = false; }); };
  /** Choisir une matière ou un modèle : la même liste que pour bâtir, avec le prix pour toute la chose. */
  const changer = (x, x1, mot, fois, dit, fin) => { E.change = { mot, fois, dit, retour: () => E.modifier(x), faire: (m) => (fin ? fin(m) : fini('C’est noté : il va s’y mettre.')) }; E.prix(x1); };
  /** Déplacer, et copier : la chose suit le doigt. Les trois mêmes boutons que pour bâtir. */
  const porter = (x, copie) => {
    E.fermer(); const [cx, cy] = centre(), [a, b, w, h] = x.b, dessin = () => (x.el ? x.el.firstChild.cloneNode(true) : morceau(x.b)), place = copie ? null : x.el ? (x.el.style.visibility = 'hidden', null) : cacher(x), f = faire('<div class="porte-k"></div>'); let tour = 0, p = copie ? [a + w + 12, b] : [a, b]; f.append(dessin()); f.style.width = w + 'px'; f.style.height = h + 'px'; calque.append(f);
    const mettre = () => { p = [Math.max(-cx, Math.min(cx - w, p[0])), p[1]]; f.style.left = cx + p[0] + 'px'; f.style.top = cy + p[1] + 'px'; }; mettre();
    f.onpointerdown = (e) => { f.setPointerCapture(e.pointerId); const d = [e.clientX - p[0], e.clientY - p[1]]; f.onpointermove = (m) => { p = [m.clientX - d[0], m.clientY - d[1]]; mettre(); }; f.onpointerup = () => { f.onpointermove = null; }; }; calque.onclick = null;
    const l = faire('<p class="ligne-prix-k k-m peint-k"><b></b><span></span></p>'); l.firstChild.textContent = x.nom; l.lastChild.textContent = 'Glisse où tu veux'; E.bas.prepend(l);
    const rendre = () => { place?.remove(); if (x.el) x.el.style.visibility = ''; };
    E.poserNav([boutonK('Annuler', 'M6 6l12 12M18 6L6 18', () => { rendre(); E.modifier(x); }), ...(x.g === 'maison' ? [] : [boutonK('Tourner', 'M19 12a7 7 0 1 1-2.500-5.400M19 3v4.500h-4.500', () => { tour += 90; f.firstChild.style.transform = `rotate(${tour}deg)`; })]), boutonK(copie ? 'Bâtir' : 'Poser', 'M5 12.500l4.500 4.500L19 7.500', () => { const n = { g: x.g === 'maison' ? 'maison' : 'objet', nom: x.nom, dit: x.dit, l: x.l, s: x.s, c: x.c, b: [p[0], p[1], w, h], coins: x.coins && x.coins.map(([u, v]) => [u + (p[0] - a) / M_K, v + (p[1] - b) / M_K]), el: f }; f.className = 'pose-k' + (copie ? ' neuf-k' : ''); f.onpointerdown = null; batis.push(n); if (!copie) x.oter = true; if (x.el && !copie) x.el.remove(); fini(copie ? 'C’est noté : il va s’y mettre.' : 'C’est déplacé.', () => { f.remove(); n.oter = true; if (!copie) { x.oter = false; if (x.el) calque.append(x.el); rendre(); } }); }, 'fort-k')]);
  };
  /** Agrandir et plier : on tire les points. Un coin bouge seul, le milieu d'un mur bouge tout le mur. */
  const tirer = (x, plie) => {
    E.fermer(); const [cx, cy0, r] = centre(), cy = cy0 + 8, t = document.createElement('canvas'), g = t.getContext('2d'), depart = plie ? plie.map((q) => [...q]) : x.coins.map((q) => [...q]); let P = depart.map((q) => [...q]), pris = null, ici = null, d0 = null; t.className = 'toile-k'; t.width = r.width * 2; t.height = r.height * 2; calque.append(t);
    const ferme = !plie, S = (q) => q.reduce((s, [a, b], i) => { const [c, d] = q[(i + 1) % q.length]; return s + a * d - c * b; }, 0) / 2, L = (q) => q.reduce((s, a, i) => (i === q.length - 1 && !ferme ? s : s + Math.hypot(a[0] - q[(i + 1) % q.length][0], a[1] - q[(i + 1) % q.length][1])), 0), E1 = ([a, b]) => [cx + a * M_K, cy + b * M_K];
    const poignees = () => [...P.map((q, i) => (plie && i !== 1 ? null : [q, [i]])), ...(ferme ? P.map((q, i) => { const n = (i + 1) % P.length; return [[(q[0] + P[n][0]) / 2, (q[1] + P[n][1]) / 2], [i, n]]; }) : [])].filter(Boolean);
    const l = faire('<p class="ligne-prix-k k-m peint-k"><b></b><span></span></p>'); E.bas.prepend(l);
    const maj = () => {
      g.setTransform(2, 0, 0, 2, 0, 0); g.clearRect(0, 0, r.width, r.height); const trait = (q) => { g.beginPath(); q.forEach((a, i) => g[i ? 'lineTo' : 'moveTo'](...E1(a))); if (ferme) g.closePath(); }; g.lineJoin = 'round';
      trait(P); if (ferme) { g.fillStyle = '#c89a5a77'; g.fill(); } for (const [e, c] of [[9, '#2a1a16'], [6, '#8a5a34']]) { g.lineWidth = e; g.strokeStyle = c; g.stroke(); }
      for (const [q, i] of poignees()) { const [X, Y] = E1(q); g.beginPath(); g.arc(X, Y, i.length > 1 ? 6 : 9, 0, 7); g.fillStyle = i.length > 1 ? '#fff6e0' : '#ffe28a'; g.fill(); g.lineWidth = 2.500; g.strokeStyle = '#2a1a16'; g.stroke(); }
      const n = (v) => (Math.round(v * 10) / 10).toLocaleString('fr-FR'), ds = Math.abs(S(P)) - Math.abs(S(depart)), dl = L(P) - L(depart), z = l.lastChild; l.firstChild.textContent = x.nom; z.replaceChildren(); const change = P.some((q, i) => q.join() !== depart[i].join());
      if (!change) z.textContent = plie ? 'Tire le point' : 'Tire un coin ou un mur'; else { if (ferme) z.append(morceauK(null, `${n(Math.abs(S(P)))} m²`, false, o)); else z.append(morceauK(null, `${n(L(P))} m`, false, o)); const b = Math.ceil(Math.max(0, dl) * 4 - 1e-9), p = Math.ceil(Math.max(0, dl) - 1e-9); for (const [m, q] of [['Bois', b], ['Pierre', p]]) if (q) z.append(morceauK(m, aK(m) < q ? `${aK(m)} / ${q}` : String(q), aK(m) < q, o)); if (ferme && ds < -1e-6) z.append(morceauK(null, 'Plus petite', false, o)); }
      fin.disabled = !change;
    };
    const fin = boutonK('Bâtir', 'M5 12.500l4.500 4.500L19 7.500', () => { t.className = 'toile-k peint-fait-k'; const avant = [x.b, x.coins, x.dit]; if (ferme) { const X = P.map((q) => q[0]), Y = P.map((q) => q[1]), x0 = Math.min(...X), y0 = Math.min(...Y), x1 = Math.max(...X), y1 = Math.max(...Y); x.coins = P; x.b = [x0 * M_K - 6, y0 * M_K + 2, (x1 - x0) * M_K + 12, (y1 - y0) * M_K + 12]; x.dit = `${Math.round(Math.abs(S(P)))} m²`; x.s = Math.round(Math.abs(S(P))); x.l = Math.round(L(P)); } fini('C’est noté : il va s’y mettre.', () => { t.remove(); [x.b, x.coins, x.dit] = avant; }); }, 'fort-k');
    E.poserNav([boutonK('Annuler', 'M6 6l12 12M18 6L6 18', () => E.modifier(x)), fin]);
    const ou = (e) => [(e.clientX - r.left - cx) / M_K, (e.clientY - r.top - cy) / M_K];
    t.onpointerdown = (e) => { const q = ou(e), l1 = poignees().map(([a, i]) => [Math.hypot(a[0] - q[0], a[1] - q[1]), i]).sort((a, b) => a[0] - b[0])[0]; if (l1[0] > 1.8) return; t.setPointerCapture(e.pointerId); pris = l1[1]; d0 = q; ici = P.map((a) => [...a]); };
    t.onpointermove = (e) => { if (!pris) return; const q = ou(e); let d = [q[0] - d0[0], q[1] - d0[1]]; if (pris.length > 1) { const [a, b] = pris.map((i) => ici[i]); d = Math.abs(a[0] - b[0]) > Math.abs(a[1] - b[1]) ? [0, d[1]] : [d[0], 0]; } const N = ici.map((a, i) => (pris.includes(i) ? [Math.round((a[0] + d[0]) * 2) / 2, Math.round((a[1] + d[1]) * 2) / 2] : a)); if (ferme && Math.abs(S(N)) < 4) return; P = N; maj(); };
    t.onpointerup = t.onpointercancel = () => { pris = null; }; maj();
  };
  /** Une ouverture dans un mur, là où l'on a touché. */
  const ouvrir = (x, quoi) => { const [cx, cy] = centre(), [a, b, w, h] = x.b, long = w > h, q = E.touche || [a + w / 2, b + h / 2], c = [long ? Math.max(a + 24, Math.min(a + w - 24, q[0])) : a + w / 2, long ? b + h / 2 : Math.max(b + 24, Math.min(b + h - 24, q[1]))], n = [long ? 18 : 11, long ? 11 : 18], poser1 = () => { const d = faire(`<div class="ouverture-k garde-k ${quoi}"></div>`); Object.assign(d.style, { left: cx + c[0] - n[0] / 2 + 'px', top: cy + c[1] - n[1] / 2 + 'px', width: n[0] + 'px', height: n[1] + 'px' }); calque.append(d); const y = { g: 'porte', nom: quoi, b: [c[0] - n[0] / 2, c[1] - n[1] / 2, ...n], c: ['Maison', quoi === 'Fenêtre' ? 'Fenêtre' : 'Porte'], el: d }; batis.push(y); fini('C’est noté : il va s’y mettre.', () => { d.remove(); y.oter = true; }); }; if (quoi === 'Passage') return poser1(); changer(x, cat(['Maison', quoi]), 'Poser', 0, '', poser1); };
  const reprendre = (x) => { const y = x.fiche; E.chose = x.chose; if (TRACER_K[x.chose[0]]) tracerK(E, y, TRACER_K[x.chose[0]]); else peindreK(E, y, PEINDRE_K[x.chose[0] === 'Mon terrain' ? y[0] : x.chose[0]]); };
  const gestes = (x) => {
    const C = x.c && cat(x.c), modele = C && C.l.length > 1 ? [['Modèle', D_K.modele, () => changer(x, C, 'Changer', x.tour ? Math.round((x.tour[2] + x.tour[3]) / 8) : 0, x.tour ? 'Pour tout le tour' : '')]] : [], ote = [x.g === 'arbre' ? 'Couper' : /maison|mur/.test(x.g) ? 'Démolir' : 'Enlever', x.g === 'arbre' ? D_K.couper : D_K.oter, () => oter(x), true];
    if (x.g === 'maison') return [['Murs', D_K.mur, () => changer(x, cat(['Maison', 'Mur']), 'Changer', x.l, `${x.l} m de mur`)], ['Sol', D_K.sol, () => changer(x, cat(['Maison', 'Sol']), 'Changer', x.s, `${x.s} m² de sol`)], ['Toit', D_K.toit, () => changer(x, cat(['Maison', 'Toit']), 'Changer', x.s, `${x.s} m² de toit`)], ['Volets', D_K.fenetre, () => dire('Dans le jeu : quand ouvrir les portes et les volets.')], ['Agrandir', D_K.agrandir, () => tirer(x)], ['Copier', D_K.copier, () => porter(x, true)], ['Plan', D_K.plan, () => dire('Le plan est gardé : il est dans Maison.')], ote];
    if (x.g === 'mur') return [['Porte', D_K.porte, () => ouvrir(x, 'Porte')], ['Fenêtre', D_K.fenetre, () => ouvrir(x, 'Fenêtre')], ['Passage', D_K.passage, () => ouvrir(x, 'Passage')], ['Plier', D_K.plier, () => { const [a, b, w, h] = x.b, long = w > h, u = (v) => Math.round((v / M_K) * 2) / 2, m = long ? b + h / 2 - 8 : a + w / 2; tirer(x, long ? [[u(a + 6), u(m)], [u(a + w / 2), u(m)], [u(a + w - 6), u(m)]] : [[u(m), u(b - 2)], [u(m), u(b + h / 2 - 8)], [u(m), u(b + h - 14)]]); }], ['Matière', D_K.mur, () => changer(x, cat(['Maison', 'Mur']), 'Changer', 5, '5 m de mur')], ote];
    if (x.g === 'porte') return [...(x.nom === 'Passage' ? [] : modele), ...(x.nom === 'Porte' ? [['Sans porte', D_K.passage, () => fini('La porte est enlevée, le passage reste.')]] : []), ote];
    if (x.g === 'cloture') return [...modele, ['Portail', D_K.portail, () => { const [cx, cy] = centre(), q = E.touche, d = faire('<div class="ouverture-k garde-k Portail"></div>'), long = x.b[2] > x.b[3], n = long ? [26, 9] : [9, 26], c = long ? [q[0], x.b[1] + x.b[3] / 2] : [x.b[0] + x.b[2] / 2, q[1]]; Object.assign(d.style, { left: cx + c[0] - n[0] / 2 + 'px', top: cy + c[1] - n[1] / 2 + 'px', width: n[0] + 'px', height: n[1] + 'px' }); calque.append(d); const y = { g: 'porte', nom: 'Portail', b: [c[0] - n[0] / 2, c[1] - n[1] / 2, ...n], el: d }; batis.push(y); fini('C’est noté : il va s’y mettre.', () => { d.remove(); y.oter = true; }); }], ote];
    if (x.g === 'arbre') return [ote];
    if (x.g === 'surface') return [['Continuer', TRACER_K[x.chose[0]] ? D_K.agrandir : D_K.peindre, () => reprendre(x)], ote];
    return [['Déplacer', D_K.bouger, () => porter(x)], ...modele, ['Copier', D_K.copier, () => porter(x, true)], ote];
  };
  /** Le petit menu : le nom, puis des cases avec une image et un mot. */
  E.modifier = (x, e) => {
    E.change = null; E.fermer(); E.poserNav(); const [cx, cy, r] = centre(); if (e) E.touche = [e.clientX - r.left - cx, e.clientY - r.top - cy]; cadre(x, 'k-m');
    const p = faire('<div class="pop-k k-m petit-p modif-k" role="dialog"><div class="tete-p"><p><b></b></p></div><div class="cases-p"></div></div>'), l = gestes(x); p.setAttribute('aria-label', x.nom); p.querySelector('b').textContent = x.nom; if (x.dit) { const s = faire('<span></span>'); s.textContent = x.dit; p.querySelector('p').append(s); }
    p.firstChild.append(gesteF(`<button type="button" class="rond-k" aria-label="Fermer">${trace('M6 6l12 12M18 6L6 18')}</button>`, () => E.accueil())); const c = p.lastChild; if (l.length === 4) c.classList.add('deux-c'); if (l.length > 6) c.classList.add('quatre-c'); if (l.length < 3) c.classList.add('rang-c');
    for (const [n, d, f, mal] of l) { const b = gesteF('<button type="button" class="case-p"><b></b></button>', f); b.prepend(faire(trace(d))); b.lastChild.textContent = n; if (mal) b.classList.add('oter-k'); c.append(b); }
    const [a, b, w, h] = x.tour || x.b, W = l.length < 3 ? 190 : l.length === 4 ? 190 : l.length > 6 ? 272 : 236; p.style.width = W + 'px'; jeu.append(p); const H = p.offsetHeight, bas = E.bas.getBoundingClientRect(), fin = (bas.width > bas.height ? bas.top : r.bottom) - r.top - 8, dessous = cy + b + h + 10, dessus = cy + b - H - 10, y = dessous + H < fin ? dessous : dessus > 100 ? dessus : Math.max(100, fin - H); p.style.left = Math.max(6, Math.min(r.width - W - 6, cx + a + w / 2 - W / 2)) + 'px'; p.style.top = y + 'px';
    calque.onclick = E.dehors;
  };
  /** Toucher la carte : une chose ouvre son petit menu ; l'herbe revient en Agir. */
  E.dehors = (e) => { const x = E.viser(e); if (x) E.modifier(x, e); else o.aller(o.D.depart.agir); };
  E.garder = (x) => batis.push(x);
};
/** Un bouton de la barre du bas, un morceau de la ligne du prix, et ce que coûte `n` mètres. */
const boutonK = (mot, d, f, cl) => gesteF(`<button type="button" class="bi ${cl || ''}">${trace(d)}<span>${mot}</span></button>`, f);
const morceauK = (r, txt, mal, o) => { const s = faire('<i></i>'); if (r) s.append(resK(r, o)); s.append(txt); if (mal) s.classList.add('faute-c'); return s; };
const payerK = (z, x, n, unite, o, fois = 1) => { const d = /^Caravane\s:\s(\d+)/.exec(x.don || '')?.[1], N = Math.round(n * 10) / 10, dit = N.toLocaleString('fr-FR'); if (d) { z.append(morceauK(null, N > d ? `${d} / ${dit} ${unite}` : `${dit} ${unite}`, N > d, o), morceauK(null, 'Dans ta caravane', false, o)); return; } z.append(morceauK(null, `${dit} ${unite}`, false, o)); for (const [r, q] of Object.entries(x[2])) { const b = Math.ceil(q * n * fois - 1e-9), m = aK(r) < b; z.append(morceauK(r, m ? `${aK(r)} / ${nbG(b)}` : nbG(b), m, o)); } };
const boiteK = (l, un) => { const X = l.map((q) => q[0]), Y = l.map((q) => q[1]), x0 = Math.min(...X), y0 = Math.min(...Y), m = un ? 0 : 5; return [x0 * M_K - m, y0 * M_K + 8 - m, (Math.max(...X) - x0 + un) * M_K + 2 * m, (Math.max(...Y) - y0 + un) * M_K + 2 * m]; };
const recentK = (E) => { const i = recentsK.indexOf(E.chose); if (i >= 0) recentsK.splice(i, 1); recentsK.unshift(E.chose); recentsK.length = Math.min(8, recentsK.length); };
/** « Annuler », en haut, défait le dernier coup. */
const reculerHautK = (E, t, f) => { const h = [...E.jeu.querySelectorAll('.haut [data-commande="annuler"]')]; for (const b of h) b.onclick = (e) => { if (!t.isConnected || t.classList.contains('peint-fait-k')) return; e.stopPropagation(); f(); }; return h; };
/** Ce qui se tire en ligne : on glisse d'un coin à l'autre, ou l'on touche chaque coin. `ep` : épaisseur en points ; `im` : le morceau de l'image du modèle qui se répète le long du trait. */
const TRACER_K = { Mur: { ep: 9, im: [0.19, 0.5, 0.19, 0.42] }, Clôture: { ep: 8, im: [0.1, 0.4, 0.13, 0.3] }, Haie: { ep: 13, im: [0.1, 0.4, 0.21, 0.35] }, Bordure: { ep: 8, im: [0.1, 0.4, 0.13, 0.3] }, Vigne: { ep: 9, im: [0.1, 0.35, 0.14, 0.35] }, Pont: { ep: 32, im: [0.25, 0.42, 0.5, 0.155], pont: true } };
const tracerK = (E, x, R) => {
  const { calque, o } = E; E.fermer(); const r = calque.getBoundingClientRect(), W = r.width, Ht = r.height, cx = W / 2, cy = Ht / 2 + 8, t = document.createElement('canvas'), g = t.getContext('2d'); t.className = 'toile-k'; let ep = R.ep, larg = 2; t.width = W * 2; t.height = Ht * 2; calque.append(t);
  // Les traits, en mètres ; `bout` : le coin d'où part le prochain.
  let traits = [], bout = null, vif = null, d0 = null; const im = new Image(); im.onload = () => dessiner(); if (x[1]) im.src = o.D.images[x[1]];
  const caler = (e) => { const q = calque.getBoundingClientRect(), p = [Math.round((e.clientX - q.left - cx) / M_K), Math.round((e.clientY - q.top - cy) / M_K)]; for (const u of traits.flat()) if (u !== p && Math.hypot(u[0] - p[0], u[1] - p[1]) < 1.3) return [...u]; return p; }, long = ([a, b]) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const MAISONS = [PRIS_K[0], PRIS_K[1], [-86, 50, 96, 76]], faute = (s) => { const [a, b] = s, n = Math.ceil(long(s) * 3); let eau = false; for (let i = 1; i < n; i++) { const X = a[0] + ((b[0] - a[0]) * i) / n, Y = a[1] + ((b[1] - a[1]) * i) / n, px = X * M_K, py = Y * M_K + 8; if (px < TERRE_K.x0 || py < TERRE_K.y0) return 'Ce n’est pas ta terre'; if (E.creuses?.has(Math.floor(X) + ',' + Math.floor(Y))) eau = true; else if (!R.pont && MAISONS.some(([u, v, w, h]) => px > u + 4 && px < u + w - 4 && py > v + 4 && py < v + h - 4)) return 'La place est prise'; } return R.pont && long(s) > 30 ? '30 m au plus' : R.pont && !eau ? 'Passe au-dessus de l’eau' : !R.pont && eau ? 'Il faut un pont ici' : ''; };
  const dessiner = () => {
    g.setTransform(2, 0, 0, 2, 0, 0); g.clearRect(0, 0, W, Ht); const P = (p) => [cx + p[0] * M_K, cy + p[1] * M_K];
    for (const s of [...traits, ...(vif && long(vif) ? [vif] : [])]) {
      const [a, b] = s.map(P), L = Math.hypot(b[0] - a[0], b[1] - a[1]), mal = faute(s); g.save(); g.translate(...a); g.rotate(Math.atan2(b[1] - a[1], b[0] - a[0])); g.shadowColor = '#0008'; g.shadowBlur = 4; g.shadowOffsetY = 3; g.fillStyle = '#5a3d24'; if (ep < 20) g.fillRect(0, -ep / 2 + 1, L, ep - 2); g.shadowColor = 'transparent';
      if (im.naturalWidth) { const n = im.naturalWidth, [u, v, w, h] = R.im.map((q) => q * n); if (R.pont) g.drawImage(im, u, v, w, h, 0, -ep / 2, L, ep); else { const pas = (ep * h) / w; for (let q = 0; q < L; q += pas) { const k = Math.min(1, (L - q) / pas); g.save(); g.translate(q, 0); g.rotate(-Math.PI / 2); g.drawImage(im, u, v, w, h * k, -ep / 2, 0, ep, pas * k + 0.4); g.restore(); } } }
      if (mal) { g.fillStyle = '#c0271bb0'; g.fillRect(0, -ep / 2 - 1, L, ep + 2); } g.restore();
    }
    for (const p of new Map([...traits.flat(), ...(vif || []), ...(bout ? [bout] : [])].map((q) => [q.join(), q])).values()) { const [X, Y] = P(p); g.beginPath(); g.arc(X, Y, bout && p.join() === bout.join() ? 7 : 4.500, 0, 7); g.fillStyle = '#ffe28a'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#2a1a16'; g.stroke(); }
    if (vif && long(vif)) { const [a, b] = vif.map(P), dit = nombreL(long(vif)) + ' m', X = Math.max(26, Math.min(W - 26, (a[0] + b[0]) / 2)), Y = (a[1] + b[1]) / 2 - ep / 2 - 14; g.font = '700 13px system-ui'; const w = g.measureText(dit).width + 14; g.fillStyle = '#2a1a16'; g.beginPath(); g.roundRect(X - w / 2, Y - 11, w, 22, 8); g.fill(); g.fillStyle = '#fff6e0'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(dit, X, Y + 1); }
  };
  const nombreL = (n) => (Math.round(n * 10) / 10).toLocaleString('fr-FR'), l = faire('<p class="ligne-prix-k k-m peint-k"><b></b><span></span></p>'); E.bas.prepend(l);
  const ligne = () => {
    const tous = [...traits, ...(vif && long(vif) ? [vif] : [])], n = tous.reduce((s, q) => s + long(q), 0), z = l.lastChild, mal = tous.map(faute).find(Boolean); l.firstChild.textContent = x[0]; z.replaceChildren();
    if (!tous.length) z.textContent = bout ? 'Touche le coin suivant' : 'Glisse, ou touche chaque coin';
    else if (mal) z.append(morceauK(null, mal, true, o)); else { payerK(z, x, n, 'm', o, R.pont ? larg / 2 : 1); }
    fin.disabled = !traits.length || !!mal; for (const b of haut) b.disabled = !traits.length && !bout;
  };
  const maj = () => { dessiner(); ligne(); }, fin = boutonK('Bâtir', 'M5 12.500l4.500 4.500L19 7.500', () => { bout = vif = null; const g0 = traits; dessinerFin(g0); recentK(E); for (const s of g0) E.garder({ g: 'surface', nom: x[0], dit: `${nombreL(g0.reduce((q, z) => q + long(z), 0))} m`, chose: E.chose, fiche: x, el: t, b: boiteK(s, 0) }); dire('C’est noté : il va s’y mettre.'); E.fermer(); E.attendre(); }, 'fort-k'), dessinerFin = () => { dessiner(); t.classList.add('peint-fait-k'); for (const b of haut) b.disabled = true; };
  const haut = reculerHautK(E, t, () => { const s = traits.pop(); bout = s && traits.length ? s[0] : null; maj(); });
  const lar = R.pont && boutonK('Largeur 2 m', 'M12 9.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5zM12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16z', () => { larg = larg % 4 + 1; ep = larg * M_K; lar.lastChild.textContent = `Largeur ${larg} m`; maj(); });
  E.poserNav([boutonK('Annuler', 'M6 6l12 12M18 6L6 18', () => E.accueil()), ...(lar ? [lar] : []), fin]);
  t.onpointerdown = (e) => { t.setPointerCapture(e.pointerId); d0 = caler(e); vif = [bout || d0, d0]; maj(); };
  t.onpointermove = (e) => { if (!d0) return; const p = caler(e); vif = long([d0, p]) > 1 ? [d0, p] : [bout || d0, p]; maj(); };
  t.onpointerup = t.onpointercancel = () => { if (vif && long(vif)) { traits.push(vif); const tour = traits.length > 2 && traits[0][0].join() === vif[1].join(); bout = tour || R.pont ? null : vif[1]; if (tour) (E.cours ||= []).push(traits.flat().map((q) => q)); } else if (d0) bout = d0; vif = d0 = null; maj(); };
  maj();
};
// ───── Le pinceau : ce qui couvre du sol se peint avec le doigt, comme dans le jeu ─────
/** Un carreau de la carte fait 16 points et vaut un mètre. Repères comptés depuis le milieu de l'écran. */
const M_K = 16, TERRE_K = { x0: -192, y0: -184 };
/** Ce qui occupe déjà le sol sur cette carte : x, y, largeur, hauteur. Les arbres à part : on peut les couper. */
const PRIS_K = [[-134, -110, 92, 94], [65, -146, 48, 52], [-4, -100, 40, 24], [1, -38, 52, 30], [80, -58, 32, 34], [124, -23, 42, 30], [128, -106, 74, 68], [-146, 4, 164, 138], [28, 42, 138, 116], [172, 4, 170, 138], [-102, -24, 28, 34]], ARBRES_K = [[-158, -184, 92, 84], [170, -110, 40, 80]];
/** Largeurs du pinceau, mot du bouton, et règles : `chez` faux = la terre des autres ; `roche` = au pied d'une montagne. */
const PEINDRE_K = {
  Champ: { l: [1, 3, 7], mot: 'Semer', dit: 'peindre ton champ', max: 400, min: 4 }, Sol: { l: [1, 2, 3, 4], mot: 'Bâtir', dit: 'peindre ton sol', cour: true }, Agrandir: { l: [1, 3, 7], mot: 'Acheter', dit: 'peindre la terre à acheter', ailleurs: true }, Rendre: { l: [1, 3, 7], mot: 'Rendre', dit: 'peindre la terre à rendre' },
  Défricher: { l: [1, 3, 7], mot: 'Couper', dit: 'peindre ce qu’il faut couper', arbres: true }, Creuser: { l: [1, 2, 3, 5], mot: 'Creuser', dit: 'peindre ton fossé', heures: 0.5, max: 400 }, Combler: { l: [1, 2, 3, 5], mot: 'Combler', dit: 'peindre ce qu’il faut combler', heures: 0.3, creux: true },
  Mine: { l: [1], mot: 'Creuser', dit: 'tracer ta mine', roche: true }, Carrière: { l: [1, 2, 3], mot: 'Creuser', dit: 'peindre ta carrière', roche: true }, 'Demeure creusée': { l: [1, 2, 3], mot: 'Creuser', dit: 'peindre ta demeure', roche: true },
  'Zone commune': { l: [1], mot: 'Tracer', dit: 'tracer la zone', coins: true, cour: true, max: 400, min: 4 },
};
/** Par mètre carré : graines, ce que l'on récolte, combien ; et si cela se sème à l'automne. */
const CULTURE_K = { Légumes: [0.05, 'Légumes', 0.45], Raves: [0.05, 'Légumes', 0.4, 1], Choux: [0.05, 'Légumes', 0.55], Pois: [0.05, 'Légumes', 0.42], Oignons: [0.05, 'Légumes', 0.5], Herbes: [0.04, 'Légumes', 0.15], Blé: [0.05, 'Blé', 0.25], Seigle: [0.05, 'Blé', 0.22], Orge: [0.05, 'Blé', 0.24], Avoine: [0.05, 'Blé', 0.18], Lin: [0.06, 'Tissu', 0.06] };
const peindreK = (E, x, R) => {
  const { calque, o } = E, nom = E.chose[0] === 'Mon terrain' ? x[0] : E.chose[0], bas = E.bas, H = PRIS_K.map((r) => r), dans = (l, X, Y) => l.some(([a, b, w, h]) => X > a && X < a + w && Y > b && Y < b + h);
  E.fermer(); const r = calque.getBoundingClientRect(), W = r.width, Ht = r.height, cx = W / 2, cy = Ht / 2 + 8, dpr = 2, t = document.createElement('canvas'), g = t.getContext('2d'); t.className = 'toile-k'; t.width = W * dpr; t.height = Ht * dpr; calque.append(t);
  let larg = R.l[Math.min(1, R.l.length - 1)], gomme = false, remplir = false, trait = null, ici = null, depart = null; const peintes = new Map(), traits = [], im = new Image(); im.onload = () => dessiner(); if (x[1]) im.src = o.D.images[x[1]];
  const creux = E.creuses ||= new Set(), semes = E.semes ||= new Set();
  /** Vrai si la case se prend. */
  const bonne = (i, j) => { const X = (i + 0.5) * M_K, Y = (j + 0.5) * M_K + 8, k = i + ',' + j, moi = (X > TERRE_K.x0 && Y > TERRE_K.y0) || E.achats?.has(k); if (R.roche) return false; if (R.ailleurs) return !moi; if (!moi) return false; if (nom === 'Rendre') return !dans(H, X, Y); if (R.creux) return creux.has(k); if (R.arbres) return dans(ARBRES_K, X, Y); if (R.cour) return true; return !dans(H, X, Y) && !dans(ARBRES_K, X, Y) && !creux.has(k) && !semes.has(k); };
  const refus = () => (R.roche ? 'Pars du pied de la montagne' : R.ailleurs ? 'C’est déjà ta terre' : R.arbres ? 'Aucun arbre ici' : R.creux ? 'Rien à combler ici' : 'La place est prise');
  const poser = (k) => { if (gomme ? !peintes.has(k) : peintes.has(k)) return; if (gomme) peintes.delete(k); else { const [i, j] = k.split(',').map(Number); peintes.set(k, bonne(i, j)); } trait.push(k); };
  const tampon = (px, py) => { const q = larg % 2 ? [Math.floor((px - cx) / M_K) + 0.5, Math.floor((py - cy) / M_K) + 0.5] : [Math.round((px - cx) / M_K), Math.round((py - cy) / M_K)], n = Math.ceil(larg / 2); for (let i = Math.floor(q[0]) - n; i <= q[0] + n; i++) for (let j = Math.floor(q[1]) - n; j <= q[1] + n; j++) { const a = i + 0.5 - q[0], b = j + 0.5 - q[1]; if (larg < 4 ? Math.max(Math.abs(a), Math.abs(b)) < larg / 2 : Math.hypot(a, b) < larg / 2 + 0.1) poser(i + ',' + j); } };
  const rect = (a, b) => { peintes.clear(); trait = []; const [x0, x1] = [a[0], b[0]].map((v) => Math.floor((v - cx) / M_K)).sort((p, q) => p - q), [y0, y1] = [a[1], b[1]].map((v) => Math.floor((v - cy) / M_K)).sort((p, q) => p - q); for (let i = x0; i <= x1; i++) for (let j = y0; j <= y1; j++) poser(i + ',' + j); };
  const bonnes = () => [...peintes].filter(([, v]) => v).map(([k]) => k);
  const dessiner = () => {
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, Ht); const ok = bonnes(), S = new Set(ok), c = (k) => { const [i, j] = k.split(',').map(Number); return [cx + i * M_K, cy + j * M_K, i, j]; };
    for (const k of ok) {
      const [X, Y, i, j] = c(k), s = im.naturalWidth;
      if (nom === 'Champ') { g.fillStyle = '#5a3d24'; g.fillRect(X, Y, M_K + 0.3, M_K + 0.3); g.fillStyle = '#3f2917'; g.fillRect(X, Y + 12, M_K + 0.3, 3); if (s) g.drawImage(im, s * 0.15, s * 0.15, s * 0.35, s * 0.35, X + 0.5, Y - 1, M_K - 1, M_K - 1); }
      else if (nom === 'Sol' && s) { const q = s / 4; g.drawImage(im, ((i % 4) + 4) % 4 * q, ((j % 4) + 4) % 4 * q, q, q, X, Y, M_K + 0.3, M_K + 0.3); }
      else { g.fillStyle = { Creuser: '#4a321dcc', Combler: '#8a6a42dd', Défricher: '#c9812d88', Rendre: '#8f3a2677', 'Zone commune': '#6fae4a55' }[nom] || '#ffe9a866'; g.fillRect(X, Y, M_K + 0.3, M_K + 0.3); }
    }
    g.fillStyle = '#c0271baa'; for (const [k, v] of peintes) if (!v) { const [X, Y] = c(k); g.globalAlpha = 0.55; g.fillRect(X, Y, M_K + 0.3, M_K + 0.3); g.globalAlpha = 1; }
    for (const [ep, teinte] of [[4, '#2a1a16aa'], [2, nom === 'Zone commune' ? '#b8e08a' : '#ffe28a']]) { g.lineWidth = ep; g.strokeStyle = teinte; g.beginPath(); for (const k of ok) { const [X, Y, i, j] = c(k); for (const [a, b, u] of [[i, j - 1, [0, 0, 1, 0]], [i, j + 1, [0, 1, 1, 1]], [i - 1, j, [0, 0, 0, 1]], [i + 1, j, [1, 0, 1, 1]]]) if (!S.has(a + ',' + b)) { g.moveTo(X + u[0] * M_K, Y + u[1] * M_K); g.lineTo(X + u[2] * M_K, Y + u[3] * M_K); } } g.stroke(); }
    if (ici && !R.coins) for (const [ep, teinte] of [[4, '#2a1a16'], [2, gomme ? '#fff' : '#ffe28a']]) { g.lineWidth = ep; g.strokeStyle = teinte; g.beginPath(); g.arc(ici[0], ici[1], Math.max(8, (larg * M_K) / 2), 0, 7); g.stroke(); }
  };
  const l = faire('<p class="ligne-prix-k k-m peint-k"><b></b><span></span></p>'); bas.prepend(l);
  const morceau = (r, txt, mal) => morceauK(r, txt, mal, o);
  const ligne = () => {
    const n = bonnes().length, z = l.lastChild, C = nom === 'Champ' && CULTURE_K[x[0]], gr = C && Math.ceil(n * C[0] - 1e-9); l.firstChild.textContent = x[0]; z.replaceChildren(); let non = !n;
    if (!peintes.size) z.textContent = remplir ? 'Touche une pièce ou une cour' : gomme ? 'La gomme efface' : `Glisse le doigt pour ${R.dit}`;
    else if (!n) z.append(morceau(null, refus(), true));
    else if (R.max && n > R.max) { non = true; z.append(morceau(null, `Trop grand : ${R.max} m² au plus`, true)); } else if (R.min && n < R.min) { non = true; z.append(morceau(null, `Trop petit : ${R.min} m² au moins`, true)); }
    else {
      z.append(morceau(null, `${n} m²`));
      if (C) { const m = gr > aK('Graines et plants'); z.append(morceau('Graines et plants', m ? `${aK('Graines et plants')} / ${gr}` : `${gr}`, m)); const d = morceau(C[1], `+${Math.max(1, Math.round(n * C[2]))}`); d.classList.add('gain-k'); z.append(d); }
      else if (nom === 'Agrandir') { const p = Math.round(n * 3.9), m = p > 1240; z.append(morceau('Pièces', m ? `1 240 / ${nbG(p)}` : nbG(p), m)); non = m; }
      else if (R.heures) { const h = Math.max(1, Math.round(n * R.heures)); z.append(morceau(null, `${h} heure${h > 1 ? 's' : ''}`)); }
      else if (nom === 'Sol') { z.replaceChildren(); payerK(z, x, n, 'm²', o); }
    }
    fin.disabled = non; for (const b of haut) b.disabled = !traits.length;
    const v = nom === 'Creuser' ? [...peintes.keys()].filter((k) => { const [i, j] = k.split(',').map(Number); return (i + 0.5) * M_K < TERRE_K.x0 || ((j + 0.5) * M_K + 8 < TERRE_K.y0 && !E.achats?.has(k)); }) : []; ach.hidden = !v.length; ach.v = v; ach.lastChild.textContent = "Acheter";
  };
  const bouton1 = boutonK, PIN = 'M20 3.500L11 13M9.500 12l2.700 2.700c.4 3.300-2.200 5.800-8.200 5.300 1.500-1 1.600-2 1.800-3.700.2-2 1.500-3.600 3.700-4.300z';
  const maj = () => { dessiner(); ligne(); };
  const fin = bouton1(x[0] === 'Pré à foin' ? 'Garder' : R.mot, 'M5 12.500l4.500 4.500L19 7.500', () => {
    const ok = bonnes(); ici = null; for (const [k, v] of [...peintes]) if (!v) peintes.delete(k); dessiner(); t.classList.add('peint-fait-k'); for (const k of ok) if (nom === 'Champ') semes.add(k); else if (nom === 'Creuser') creux.add(k); else if (nom === 'Combler') creux.delete(k);
    recentK(E); for (const b of haut) b.disabled = true;
    if (!/Agrandir|Rendre|Défricher|Combler/.test(nom)) E.garder({ g: 'surface', nom: x[0], dit: `${ok.length} m²`, cases: new Set(ok), chose: E.chose, fiche: x, el: t, b: boiteK(ok.map((k) => k.split(',').map(Number)), 1) });
    dire(nom === 'Champ' && CULTURE_K[x[0]] && !CULTURE_K[x[0]][3] ? 'C’est noté : il le sèmera au printemps.' : /Agrandir|Rendre|Zone/.test(nom) ? 'C’est fait.' : 'C’est noté : il va s’y mettre.'); E.fermer(); E.attendre();
  }, 'fort-k');
  const pin = bouton1('', PIN, () => { larg = R.l[(R.l.indexOf(larg) + 1) % R.l.length]; dire1(); }), dire1 = () => { pin.lastChild.textContent = `${larg} m`; }; dire1();
  const gom = bouton1('Gomme', 'M9 19.500l-5-5L14 4.500l6 6-9 9zM9 9.500l6 6M9 19.500h11', () => { gomme = !gomme; gom.setAttribute('aria-pressed', String(gomme)); ligne(); }); gom.setAttribute('aria-pressed', 'false');
  const ach = bouton1('', 'M4 4h9v9H4zM17 14v7M13.500 17.500h7M16 4h4v4M4 16v4h4', () => { E.achats ||= new Set(); for (const k of ach.v) { E.achats.add(k); peintes.set(k, bonne(...k.split(',').map(Number))); } dire(`Acheté : ${ach.v.length} m² pour ${nbG(Math.round(ach.v.length * 3.9))} pièces.`); maj(); });
  const rem = bouton1('Remplir', 'M4 12.500L11.500 5l8 8-6.500 6.500a2 2 0 0 1-3 0zM8 3l5 5M4.500 13h14M21 16.500c-1 1.300-1.500 2.200-1.500 3a1.500 1.500 0 0 0 3 0c0-.8-.5-1.700-1.500-3z', () => { remplir = !remplir; rem.setAttribute('aria-pressed', String(remplir)); ligne(); }); rem.setAttribute('aria-pressed', 'false');
  const haut = reculerHautK(E, t, () => { const d = traits.pop(); if (!d) return; for (const k of d.l) if (d.g) peintes.set(k, bonne(...k.split(',').map(Number))); else peintes.delete(k); maj(); });
  E.poserNav([bouton1('Annuler', 'M6 6l12 12M18 6L6 18', () => E.accueil()), ...(R.coins ? [] : [...(R.l.length > 1 ? [pin] : []), gom, ...(nom === 'Sol' ? [rem] : nom === 'Creuser' ? [ach] : [])]), fin]);
  /** Remplir : toute la pièce, ou toute la cour fermée, d'un toucher. */
  const combler = () => { const X = ici[0] - cx, Y = ici[1] - cy, C = [[-128, -112, 80, 80], [-140, 0, 152, 128], [36, 40, 124, 104], ...(E.cours || []).map((l) => { const a = l.map((q) => q[0] * M_K), b = l.map((q) => q[1] * M_K), x0 = Math.min(...a), y0 = Math.min(...b); return [x0, y0, Math.max(...a) - x0, Math.max(...b) - y0]; })].filter(([a, b, w, h]) => X > a && X < a + w && Y > b && Y < b + h).sort((a, b) => a[2] * a[3] - b[2] * b[3])[0]; if (!C) dire('Touche une pièce, ou une cour fermée.'); else for (let i = Math.floor(C[0] / M_K); i * M_K < C[0] + C[2]; i++) for (let j = Math.floor(C[1] / M_K); j * M_K < C[1] + C[3]; j++) if ((i + 0.5) * M_K > C[0] && (i + 0.5) * M_K < C[0] + C[2] && (j + 0.5) * M_K > C[1] && (j + 0.5) * M_K < C[1] + C[3]) poser(i + ',' + j); if (trait.length) traits.push({ l: trait, g: gomme }); trait = null; ici = null; maj(); };
  const ou = (e) => { const q = calque.getBoundingClientRect(); return [e.clientX - q.left, e.clientY - q.top]; };
  t.onpointerdown = (e) => { t.setPointerCapture(e.pointerId); ici = ou(e); trait = []; depart = ici; if (remplir) return combler(); if (R.coins) rect(ici, ici); else tampon(...ici); maj(); };
  t.onpointermove = (e) => { if (!trait) return; const a = ici; ici = ou(e); if (R.coins) rect(depart, ici); else { const n = Math.max(1, Math.ceil(Math.hypot(ici[0] - a[0], ici[1] - a[1]) / 6)); for (let i = 1; i <= n; i++) tampon(a[0] + ((ici[0] - a[0]) * i) / n, a[1] + ((ici[1] - a[1]) * i) / n); } maj(); };
  t.onpointerup = t.onpointercancel = () => { if (trait?.length) { if (R.coins) traits.length = 0; traits.push({ l: trait, g: gomme }); } trait = null; ici = null; maj(); };
  maj();
};
/** Deux rangées qui glissent de droite à gauche ; à la souris, on les tire ou l'on tourne la molette. */
const glisserK = (E, g) => {
  let x0 = null, s0 = 0, tire = false;
  g.addEventListener('wheel', (e) => { if (g.scrollWidth > g.clientWidth && !e.shiftKey && Math.abs(e.deltaY) > Math.abs(e.deltaX)) { e.preventDefault(); g.scrollLeft += e.deltaY; } }, { passive: false });
  g.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse') { x0 = e.clientX; s0 = g.scrollLeft; tire = false; } });
  g.addEventListener('pointermove', (e) => { if (x0 === null || !e.buttons) return void (x0 = null); if (Math.abs(e.clientX - x0) > 5) tire = true; if (tire) g.scrollLeft = s0 - (e.clientX - x0); });
  g.addEventListener('click', (e) => { x0 = null; if (tire) { e.stopPropagation(); e.preventDefault(); tire = false; } }, true); g.addEventListener('dragstart', (e) => e.preventDefault());
};
const grilleK = (E, l) => { const g = faire(`<div class="${E.premier ? 'choses-k' : 'cartes-k'}"></div>`); g.append(...l.map((x) => (E.premier ? chose1K(x, E.o, E.prix1) : choseK(x, E.o, E.prix)))); if (!E.premier) glisserK(E, g); if (!l.length) g.append(faire('<p class="doux rien-k">Rien de ce nom</p>')); return g; };
/** Le catalogue : six familles, une recherche, et ce qui presse en haut. */
const catalogueK = (E, sans) => {
  const f = faire('<div class="familles-k" role="tablist"></div>'), z = faire('<div class="rayon-k"></div>'), C = E.premier ? CHOSES_K : toutK(E.o); E.famille ||= 'Maison'; if (!E.premier) f.classList.add('longue-k');
  const montrerF = () => { [...f.children].forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.f === E.famille))); z.replaceChildren(grilleK(E, C[E.famille])); const a = f.querySelector('[aria-pressed="true"]'); if (!E.premier) requestAnimationFrame(() => { f.scrollLeft = a.offsetLeft - (f.clientWidth - a.offsetWidth) / 2; }); z.scrollTop = 0; const g = z.querySelector('.cartes-k'), s = E.glisse; E.glisse = 0; if (g && s) requestAnimationFrame(() => { g.scrollLeft = s; }); };
  for (const n of Object.keys(C)) { const b = gesteF(`<button type="button">${trace(ICONES_K[n])}<span>${n}</span></button>`, () => { E.famille = n; montrerF(); }); b.dataset.f = n; f.append(b); } if (!E.premier) glisserK(E, f);
  const lit = E.premier ? CHOSES_K.Meubles[0] : C.Dormir.find((x) => x[0] === 'Lit'), buch = E.premier ? CHOSES_K.Abris[0] : C.Abris.find((x) => x[0] === 'Réserves'), ligne = (x, t, s) => { const l = rangM(imageK(x, E.o, familleK(x)), t, s, null, [], true); l.append(gesteF('<button type="button" class="regler-m">Poser</button>', () => { if (E.premier) return E.prix1(x); E.famille = familleK(x); montrerF(); [...z.querySelectorAll('.carte-k')].find((b) => b.querySelector('b').textContent === x[0]).click(); })); return l; };
  const a = sans ? null : aFaire([ligne(lit, 'Un lit de plus', 'Colin dort dehors'), ligne(buch, 'Un bûcher de plus', 'Le tien est plein')]); if (a) a.className = 'essentiel-m presse-k';
  const t = E.tiroir('Construire', null, a, f, z), c = faire('<input type="search" class="cherche-k" placeholder="Chercher" aria-label="Chercher" hidden>'), h = t.querySelector('h2');
  c.addEventListener('input', () => { const q = c.value.trim().toLowerCase(); if (!q) return montrerF(); z.replaceChildren(grilleK(E, [...new Set(Object.values(C).flat())].filter((x, i, t) => t.findIndex((y) => y[0] === x[0] && y[1] === x[1]) === i && (x[0].toLowerCase().includes(q) || (x.l || []).some((m) => m[0].toLowerCase().includes(q)))))); });
  if (!E.premier) {
    // Ni titre ni croix : la loupe est à droite de « À faire » ; ouverte, on écrit à la place de « À faire ».
    const croix = trace('M6 6l12 12M18 6L6 18'), loupe = `${trace('M10.500 4a6.500 6.500 0 1 0 0 13 6.500 6.500 0 0 0 0-13zM15.500 15.500L20 20')}`, r = faire('<div class="haut-t"></div>'), ouvrir = (oui) => { c.hidden = !oui; if (a) a.hidden = oui; b.innerHTML = oui ? croix : loupe; b.setAttribute('aria-label', oui ? 'Fermer' : 'Chercher'); if (oui) c.focus(); else c.value = ''; }, b = gesteF(`<button type="button" class="loupe-k" aria-label="Chercher">${loupe}</button>`, () => { const oui = c.hidden; ouvrir(oui); if (!oui) montrerF(); });
    f.before(r); if (a) r.append(a); r.append(c, b); f.addEventListener('click', () => ouvrir(false), true); t.classList.add('sans-tete-k'); t.setAttribute('role', 'dialog'); t.setAttribute('aria-label', 'Construire'); t.prepend(faire('<i class="prise-k"></i>')); return montrerF();
  }
  h.after(c, gesteF(`<button type="button" class="rond-k" aria-label="Chercher">${trace('M10.500 4a6.500 6.500 0 1 0 0 13 6.500 6.500 0 0 0 0-13zM15.500 15.500L20 20')}</button>`, () => { c.hidden = !c.hidden; h.hidden = !c.hidden; if (!c.hidden) c.focus(); else { c.value = ''; montrerF(); } })); montrerF();
};
window.VARIANTES['Le mode Construire'] = {
  /** Un seul catalogue : choisir, placer, confirmer. La barre du bas ne change pas tant qu'on choisit. */
  B(jeu, o) { modeK(jeu, o, (E) => { E.premier = true; catalogueK(E); }); },
  /** La version du créateur : les grandes cases du jeu sur deux rangées, la petite liste par-dessus, et le prix dedans. */
  F(jeu, o) { modeK(jeu, o, (E) => catalogueK(E)); },
};

// ───── La carte d'une famille, quand on la touche sur la carte ─────
/** Lit la carte du jeu : ce qu'elle dit, et ce qu'elle demande. */
const lireFam = (jeu) => {
  const c = jeu.querySelector('.carte-famille'); if (!c) return null;
  const l = [...c.querySelectorAll('.ligne-famille')].map((x) => ({ i: x.firstElementChild, t: propre(x.querySelector('span')), v: propre(x.querySelector('b')) })), de = (r) => l.find((x) => r.test(x.t)) || {}, mot = propre(c.querySelector('.mot-famille')), m = /voudraient (\S+) pendant (\d+) jours, et te donneraient (\d+) pièces/.exec(mot);
  return { c, nom: propre(c.querySelector('.tete-crans b')), portrait: l[0].i, dit: `${l[0].t.split(', ')[0]}, ${l[0].v}`, fortune: majuscule(l[0].t.split(', ')[1] || 'bourse'), coeur: de(/^Bonheur/), part: c.querySelector('.jauge-recolte i').style.width, cause: l[2].t, bourse: de(/bourse/), vivres: de(/vivres/), terre: de(/^Terre/), loyer: de(/^Loyer/), haut: [...c.querySelectorAll('.tete-crans button')], veut: m && { qui: m[1], jours: m[2], prix: m[3] } };
};
const F_K = { Donner: 'M5 12h14v8H5zM3.500 8h17v4h-17zM12 8v12M12 8c-4 0-5-4-2.500-4S12 8 12 8c0-4 5-4 2.500-4S16 8 12 8', Offrir: 'M12 20S4 15 4 9.500A4.200 4.200 0 0 1 12 7.500 4.200 4.200 0 0 1 20 9.500C20 15 12 20 12 20z', Renvoyer: 'M14 4h5v16h-5M4 12h11M8 8l-4 4 4 4', Suivre: 'M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z', Toit: 'M2.500 14L12 5l9.500 9M6 11v8h12v-8', Nommer: 'M4 20l4-1L19 8l-3-3L5 16zM14 7l3 3', coffre: 'M4 9.500c0-3 2-4.500 8-4.500s8 1.500 8 4.500v9H4zM4 11.500h16M10.500 11.500v3h3v-3', terre: 'M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14', maison: 'M3.500 11.500L12 4l8.500 7.500M6 10v10h12V10M10 20v-5h4v5', gens: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4.500 20c.5-4 3.500-6 7.500-6s7 2 7.500 6' };
/** Les autres cas de la même carte, avec les mots du jeu : une famille qui veut venir, une qui va mal, une maison laissée. */
const CAS_F = {
  fam_veut: { nom: 'Les Moreau', dit: 'Menuisier, 5 âmes', veut: ['Ils veulent s’installer', 'Encore 3 jours'], non: ['Refuser', 'Ils repartent.'], oui: ['Choisir où', 'Dans le jeu : tu traces leur terre sur la carte.'], ligne: ['gens', 'Travailleur', '3 enfants'], cases: [['coffre', '140', 'Modeste'], ['terre', '150 m²', 'Voulus'], ['loyer', '120', 'Loyer/an', 'bon']], seul: true },
  fam_mal: { nom: 'Les Caron', dit: 'Paysan, 3 âmes', veut: ['Il leur manque 3 jours de pain', 'Tu en as pour 22 jours'], non: ['Refuser', 'C’est refusé.'], oui: ['Donner', 'Tu leur donnes 3 jours de vivres.'], joie: ['Malheureux', 'Leur toit fuit', 22, ['Aider', 'C’est noté : il va réparer leur toit.']], cases: [['coffre', '4', 'Pauvre'], ['vivres', '1 j', 'Vivres', 'mal'], ['terre', '80 m²', 'Louée'], ['loyer', '12', 'Dette', 'mal']] },
  fam_vide: { nom: 'Maison des Huet', dit: 'Ils sont partis', im: 'maison', veut: ['La racheter ?', '140 pièces, encore 6 jours'], non: ['Plus tard', ''], oui: ['Racheter', 'La maison est à toi.'], ligne: ['maison', 'Elle s’abîme', '', 72], cases: [], seul: true },
};
const carteFam = (jeu, o) => {
  const A = lireFam(jeu); if (!A) return; const { c } = A, X = CAS_F[o.k], mot = (n) => A.veut && `${A.veut.qui} ${A.veut.jours} jours`, ic = { coffre: A.bourse.i, vivres: A.vivres.i, terre: A.terre.i, loyer: A.loyer.i }, icF = (n) => (ic[n] ? ic[n].cloneNode(true) : faire(trace(F_K[n])));
  const V = X || { nom: A.nom, dit: A.dit, veut: A.veut && [`Ils veulent ${mot()}`, `Contre ${A.veut.prix} pièces`], non: ['Refuser', 'C’est refusé.'], oui: ['Accepter', `${A.veut?.qui} ira les aider ${A.veut?.jours} jours.`], joie: [A.coeur.v, A.cause, parseInt(A.part, 10)], cases: [['coffre', A.bourse.v.replace(/ pièces?/, ''), A.fortune], ['vivres', A.vivres.v.replace(/ jours?/, ' j'), 'Vivres'], ['terre', (/\d+ m²/.exec(A.terre.t) || [''])[0], /louée/.test(A.terre.t) ? 'Louée' : 'À eux'], ['loyer', A.loyer.v.replace(/ pièces?/, ''), 'Loyer/an']] };
  const h = faire('<div class="tete-fam"><p><b></b><span></span></p></div>'); if (V.im) h.prepend(faire(`<span class="portrait vide-f">${trace(F_K[V.im])}</span>`)); else { A.portrait.classList.add('portrait'); h.prepend(A.portrait); } h.querySelector('b').textContent = V.nom; h.querySelector('p span').textContent = V.dit;
  const info = gesteF(`<button type="button" aria-label="En savoir plus" aria-pressed="false">${A.haut[0].innerHTML}</button>`, () => { plus = !plus; info.setAttribute('aria-pressed', String(plus)); dessiner(); }); let plus = false, repondu = false; if (V !== CAS_F.fam_vide) h.append(info); h.append(A.haut[1]);
  const geste = (n, dit) => { const b = gesteF('<button type="button" class="geste-p"><span></span></button>', () => {}, dit); b.prepend(faire(trace(F_K[n]))); b.lastChild.textContent = n; return b; }, pied = (...l) => { const p = faire('<div class="gestes-p"></div>'); p.append(...l); return p; };
  const demande = () => { const v = faire('<div class="veut-f"><p><b></b><span></span></p><div></div></div>'), r = (dit) => () => { if (dit) dire(dit); if (V.seul) return; repondu = true; dessiner(); }; v.querySelector('b').textContent = V.veut[0]; v.querySelector('span').textContent = V.veut[1]; const n = gesteF('<button type="button"></button>', r(V.non[1])), y = gesteF('<button type="button" class="oui-f"></button>', r(V.oui[1])); n.textContent = V.non[0]; y.textContent = V.oui[0]; v.lastChild.append(n, y); return v; };
  const rangee = (i, a, b, part, bouton, cl) => { const j = faire('<div class="joie-f"><p><b></b><span></span></p></div>'); j.prepend(i); j.querySelector('b').textContent = a; j.querySelector('b').className = cl || ''; j.querySelector('p span').textContent = b; if (part != null) { const g = faire('<span class="jauge-recolte"><i></i></span>'); g.firstChild.style.width = part + '%'; if (cl === 'mal') g.firstChild.style.background = 'var(--accent)'; j.append(g); } if (bouton) { const k = gesteF('<button type="button" class="soin-f"></button>', () => {}, bouton[1]); k.textContent = bouton[0]; j.classList.add('avec-f'); j.append(k); } return j; };
  /** Derrière le « i » : trois rangées repliées, une seule ouverte à la fois. */
  const details = () => {
    const z = faire('<div class="plus-f"></div>'), l = X === CAS_F.fam_mal ? [['Famille', '3', [['Adam, 31 ans', 'Au champ'], ['Odile, 28 ans', 'À la maison'], ['Robin, 6 ans', 'Il joue']]], ['Leur bonheur', '22', [['Leur toit fuit', '−15', 'mal'], ['Ils ont faim', '−20', 'mal'], ['Ils ont du travail', '+10', 'bon']]], ['Leur argent', '4', [['Gagné en un an', '210'], ['Dépensé en un an', '232'], ['Dernier loyer', '0']]]] : X ? [['Famille', '5', [['Gautier, 34 ans', 'Menuisier'], ['Alix, 30 ans', 'Au jardin'], ['3 enfants', '4, 7 et 9 ans']]], ['Leurs goûts', '', [['Caractère', 'Travailleur'], ['Ils aiment', 'Le jardin']]]] : [['Famille', '4', [['Hugues, 36 ans', 'Au champ'], ['Cécile, 33 ans', 'À la maison'], ['Martin, 11 ans', 'Au champ'], ['Emma, 5 ans', 'Elle joue']]], ['Leur bonheur', '86', [['Ils mangent bien', '+15', 'bon'], ['Ils ont du travail', '+10', 'bon'], ['Ils t’estiment', '+3', 'bon'], ['L’impôt', '−2', 'mal']]], ['Leur argent', '119', [['Gagné en un an', '412'], ['Dépensé en un an', '305'], ['Dernier loyer', '11']]], ['Leurs goûts', '', [['Caractère', 'Patient'], ['Ils aiment', 'Les fleurs']]]];
    for (const [t, r, k] of l) { const b = gesteF('<button type="button" aria-expanded="false"><b></b><span></span></button>', () => { const oui = d.hidden; for (const y of z.querySelectorAll('.dans-f')) y.hidden = true; for (const y of z.querySelectorAll('[aria-expanded]')) y.setAttribute('aria-expanded', 'false'); d.hidden = !oui; b.setAttribute('aria-expanded', String(oui)); }), d = faire('<div class="dans-f" hidden></div>'); b.querySelector('b').textContent = t; b.querySelector('span').textContent = r; b.append(faire(trace('M6 9l6 6 6-6'))); for (const [n, v, m] of k) { const q = faire('<p><span></span><b></b></p>'); q.firstChild.textContent = n; q.lastChild.textContent = v; if (m) q.lastChild.className = m; d.append(q); } z.append(b, d); }
    if (V.seul) return [z]; const oter = geste('Renvoyer', ''), p = pied(geste('Offrir', 'Un cadeau à leur goût : des fleurs.'), oter); oter.classList.add('mal-f'); oter.onclick = (e) => { e.stopPropagation(); const q = faire('<div class="veut-f"><p><b>Renvoyer cette famille ?</b><span>Ton estime baissera beaucoup</span></p><div></div></div>'); q.lastChild.append(gesteF('<button type="button">Non</button>', () => dessiner()), gesteF('<button type="button" class="oui-f">Oui</button>', () => dessiner(), 'Ils ont douze jours pour partir.')); p.replaceWith(q); q.classList.add('bas-f'); }; return [z, p];
  };
  const dessiner = () => {
    const l = [h]; if (plus) l.push(...details()); else { if (V.veut && !repondu) l.push(demande()); if (V.joie) l.push(rangee(A.coeur.i, V.joie[0], V.joie[1], V.joie[2], V.joie[3], V.joie[2] >= 60 ? 'bon' : V.joie[2] < 30 ? 'mal' : '')); if (V.ligne) l.push(rangee(icF(V.ligne[0]), V.ligne[1], V.ligne[2], V.ligne[3])); if (V.cases.length) { const g = faire('<div class="cases-f"></div>'); g.style.gridTemplateColumns = `repeat(${V.cases.length}, 1fr)`; for (const [i, v, n, m] of V.cases) { const b = faire('<div class="case-f"><b></b><em></em></div>'); b.prepend(icF(i)); b.querySelector('b').textContent = v; if (m) b.classList.add(m + '-f'); b.querySelector('em').textContent = n; g.append(b); } l.push(g); } if (!V.seul && (repondu || !V.veut)) l.push(pied(geste('Donner', 'Dans le jeu : des vivres, pour quelques jours.'), geste('Suivre', 'Dans le jeu : la carte les suit.'), geste('Toit', 'Dans le jeu : on voit dedans.'), geste('Nommer', 'Dans le jeu : tu changes leur nom.'))); }
    c.replaceChildren(...l);
  };
  c.className = 'carte-famille famille-m'; dessiner();
};
window.VARIANTES['Carte d’une famille'] = {
  /** Tout se voit : la demande en haut, le bonheur, puis quatre cases. */
  B(jeu, o) { carteFam(jeu, o); },
};

// ───── La carte d'une rencontre : quelqu'un que tu pourrais épouser ─────
const R_K = { Promener: 'M8 20l2-6 3 2v5M10 14l1-5 3 3h3M12.500 4a1.800 1.800 0 1 0 0 3.600 1.800 1.800 0 0 0 0-3.600z', Offrir: F_K.Donner, Demander: F_K.Offrir };
/** Trois moments. Les seuils sont ceux du jeu : 55 pour oser, 70 pour être sûr. */
const CAS_R = {
  renc: { v: 48, mot: 'Vous vous entendez bien', gestes: { Promener: ['+8, une heure'], Offrir: ['+12, à son goût'], Demander: ['Dès 55', true] } },
  renc_sur: { v: 74, mot: 'Vous vous plaisez beaucoup', gestes: { Promener: ['+8, une heure'], Offrir: ['+12, à son goût'], Demander: ['Elle dira oui'] } },
  renc_attend: { v: 58, mot: 'Vous vous plaisez', gestes: { Promener: ['Demain', true], Offrir: ['Dans 2 jours', true], Demander: ['Elle peut dire non'] } },
};
const carteRen = (jeu, o, cases) => {
  const c = jeu.querySelector('.carte-rencontre'), X = CAS_R[o.k] || CAS_R.renc; if (!c) return; const im = c.querySelector('.portrait'), croix = c.querySelector('.fermer'); let v = X.v, demande = false;
  const h = faire('<div class="tete-fam"><p><b>Margot Caron</b><span>Tisserande, 24 ans</span></p></div>'); h.prepend(im); h.append(croix);
  const dessiner = () => {
    const pret = X.gestes.Demander[1] !== true, j = faire(`<div class="amour-r"><p><b></b><span></span></p><span class="barre-r"><i style="width:${v}%"></i><em style="left:55%"></em><em style="left:70%"></em></span></div>`); j.querySelector('b').textContent = X.mot; j.querySelector('p span').textContent = v;
    const qui = faire('<div class="qui-r"><span></span><span></span></div>'); [['Fille des Caron', F_K.gens], ['Aime les fleurs', F_K.Offrir]].forEach(([t, d], i) => { const s = qui.children[i]; s.textContent = t; s.prepend(faire(trace(d))); });
    const faits = { Promener: () => dire('Tu pars te promener avec Margot.'), Offrir: () => dire('C’est tout à fait à son goût.'), Demander: () => { demande = true; dessiner(); } }, l = faire(`<div class="${cases ? 'gestes-r' : 'liste-r'}"></div>`);
    for (const [n, [dit, non]] of Object.entries(X.gestes)) { const b = gesteF('<button type="button"><span><b></b><em></em></span></button>', faits[n]); b.prepend(faire(trace(R_K[n]))); b.querySelector('b').textContent = n === 'Promener' ? 'Se promener' : n; b.querySelector('em').textContent = cases ? { 'Elle peut dire non': 'Pas certain' }[dit] || dit.split(',')[0] : dit; b.disabled = !!non; if (n === 'Demander' && pret) b.classList.add('oui-r'); l.append(b); }
    let bas = l; if (demande) { bas = faire('<div class="veut-f bas-f"><p><b>Demander Margot en mariage ?</b><span></span></p><div></div></div>'); bas.querySelector('span').textContent = v >= 70 ? 'Vous vous plaisez beaucoup' : 'Un non : douze jours d’attente'; bas.lastChild.append(gesteF('<button type="button">Pas encore</button>', () => { demande = false; dessiner(); }), gesteF('<button type="button" class="oui-f">Demander</button>', () => { demande = false; dessiner(); }, v >= 70 ? 'Margot dit oui ! Choisis le jour des noces.' : '« Laisse-moi le temps », répond Margot.')); }
    c.replaceChildren(h, j, qui, bas);
  };
  c.className = 'carte-rencontre famille-m'; dessiner();
};
window.VARIANTES['Carte d’une rencontre'] = {
  /** Trois cases côte à côte, comme les petits boutons d'une famille. */
  B(jeu, o) { carteRen(jeu, o, true); },
};

// ───── L'alerte grave : elle reste à côté des petites barres tant que cela presse ─────
/** Phrase du jeu, version courte en deux lignes, bouton. */
const CAS_G = {
  grave: { t: 'Colin', s: 'À bout, il a faim', b: 'Voir', long: 'Colin est à bout de forces et travaille très lentement. La cause : la faim.', dit: 'Dans le jeu : la carte va à Colin.' },
  grave_feu: { t: 'Pas de feu', s: 'Hiver dans 2 jours', b: 'Poser', long: 'L’hiver arrive dans 2 jours et ta maison n’a pas de feu : pose un foyer.', dit: 'Dans le jeu : le foyer est en main, tu touches où le poser.' },
  grave_lettre: { t: 'Les Caron', s: 'Partent dans 2 jours', b: 'Voir', long: 'Les Caron partiront dans 2 jours : ils ont faim.', dit: 'Dans le jeu : leur carte s’ouvre.', lettre: true },
};
/** Toutes les alertes graves du jeu, en court : le sujet, ce qui presse, le bouton. */
const TOUT_G = [['Rien à manger', 'Cherche des vivres', 'Voir'], ['1 jour de vivres', 'Il en faut vite', 'Voir'], ['Peu de vivres', '9 / 27 jours', 'Voir'], ['Peu de bois', '9 / 40 bûches', 'Voir'], ['Pas de toit', 'Hiver dans 2 jours', 'Voir'], ['Pas de porte', 'Hiver dans 2 jours', 'Voir'], ['Toit pas fini', '12 / 24 paille', 'Voir'], ['Pas de feu', 'Hiver dans 2 jours', 'Poser'], ['Le feu s’éteint', 'Plus de bois', 'Voir'], ['Moissonne vite', 'Gel dans 2 jours', 'Voir'], ['Guillaume', 'À bout, il a froid', 'Voir'], ['Colin', 'Faible, il a sommeil', 'Voir'], ['Colin', 'Il a très soif', 'Boire'], ['Toi', 'Soif, pas d’eau', 'Creuser'], ['Toi', 'Faim, loin de tout', 'Rentrer'], ['Colin', 'Enfermé, sans porte', 'Voir'], ['Guillaume', 'Part demain : paie-le', 'Voir'], ['Les Charpentier', 'Partent dans 2 jours', 'Voir'], ['Dette : 120 pièces', 'À rendre demain', 'Voir']];
const graveM = (jeu, o, court) => {
  const m = jeu.querySelector('.messages-vie'), X = CAS_G[o.k] || CAS_G.grave; if (!m) return; let ouvert = false; m.className = 'messages-vie grave-h';
  const dessiner = () => {
    const a = faire('<div class="boite-g" role="status"></div>'), va = (n) => { const b = gesteF('<button type="button" class="va-g"></button>', () => {}, X.dit); b.textContent = n; return b; }, icone = () => faire(trace('M12 4L2.500 20h19zM12 10v4.500M12 17v.5'));
    if (court && !ouvert) { const t = gesteF('<button type="button" class="mot-g" aria-expanded="false"><span><b></b><em></em></span></button>', () => { ouvert = true; dessiner(); }); t.prepend(icone()); t.querySelector('b').textContent = X.t; t.querySelector('em').textContent = X.s; t.setAttribute('aria-label', X.long); a.append(t, va(X.b)); }
    else { a.classList.add('long-g'); const p = faire('<p></p>'); p.textContent = X.long; p.prepend(icone()); const g = faire('<div></div>'); g.append(va(X.b)); if (ouvert) g.append(gesteF('<button type="button" class="moins-g">Réduire</button>', () => { ouvert = false; dessiner(); })); a.append(p, g); }
    if (o.k === 'grave_tout') { m.classList.add('tout-g'); m.replaceChildren(...TOUT_G.map(([t, s1, b]) => { const x = faire('<div class="boite-g"><span class="mot-g"><span><b></b><em></em></span></span></div>'); x.firstChild.prepend(icone()); x.querySelector('b').textContent = t; x.querySelector('em').textContent = s1; const v = faire('<span class="va-g"></span>'); v.textContent = b; x.append(v); return x; })); return; }
    m.classList.toggle('large-g', ouvert); const l = X.lettre && gesteF('<button type="button" class="lettre-g"><b>Une lettre t’attend</b></button>', () => {}, 'Dans le jeu : la lettre s’ouvre.'); if (l) l.prepend(faire(trace('M3.500 6h17v12.500h-17zM3.500 7l8.500 6.500L20.500 7'))); m.replaceChildren(a, ...(l ? [l] : []));
  };
  dessiner();
};
window.VARIANTES['Alerte grave'] = {
  /** Deux lignes courtes et un vrai bouton, à la hauteur des petites barres ; toucher la phrase l'ouvre en entier. */
  B(jeu, o) { graveM(jeu, o, true); },
};

// ───── Les questions en attente : la même page deux fois, mon conseil et l'autre choix ─────
/** Montre la page telle qu'elle est choisie, puis ce que la question y change ; l'endroit est entouré. */
const questionM = (id, a, b) => { const faireQ = (f) => (jeu, o) => { const N = o.D.ecrans[o.k], c = choixVariantes[N.base]; window.VARIANTES[N.base]?.[c]?.(jeu, o); const q = f(jeu, o); for (const x of [].concat(q || []).filter(Boolean)) x.classList.add('ici-q'); }; window.VARIANTES['Question · ' + id] = { A: faireQ(a), B: faireQ(b) }; };

