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

/** Le temps, en une ligne tout en haut ; la toucher montre les heures. */
function bandeauCiel(temps) {
  const ciel = faire('<button type="button" class="pli-m ciel-m" data-pli="temps" data-seul aria-expanded="false"><b></b><span></span></button>');
    ciel.prepend(temps[0].i.cloneNode(true)); ciel.querySelector('b').textContent = temps[0].t.split(',')[0]; ciel.querySelector('span').textContent = `demain : ${temps[1].t.split(',')[0].toLowerCase()}`; lier(ciel, 'temps');
  const cielP = faire('<div class="dedans-m cadre-r" id="pli-temps" hidden></div>'); cielP.append(...temps.map((x) => x.l));
  return [ciel, cielP];
}

window.VARIANTES = {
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
      if (presse.length) bloc(`Ce qui presse (${presse.length})`, presse.map((x) => x.l), 'manque', true);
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
