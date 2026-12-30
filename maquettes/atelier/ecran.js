/* Dans le téléphone : montre un écran relevé du jeu, et suit les touchers d'un écran à l'autre. */
const jeu = document.getElementById('jeu');
let D = null, format = 'telephone', ici = null, pile = [], moment = 'jour', choixVariantes = {}, minuteur = 0;
const $ = (s, r = jeu) => r.querySelector(s), $$ = (s, r = jeu) => [...r.querySelectorAll(s)];
const deplier = (t) => t.replace(/‹(\d+)›/g, (_, n) => D.icones[n]);
const net = (e) => e.dataset?.rub || e.textContent.replace(/\s+/g, ' ').trim();
const paysage = () => innerWidth > innerHeight;

function mesurer() {
  const o = $('.outils'), haut = $('.haut'), t = $('.tiroir');
  const w = innerWidth, h = innerHeight, l = paysage();
  const ro = o && o.getBoundingClientRect();
  let fixe = 0;
  if (ro) { const v0 = o.style.display; if (!o.offsetParent && !$('.plein')) o.style.setProperty('display', 'flex', 'important'); const r = o.getBoundingClientRect(); fixe = r.width ? (l ? w - r.left : h - r.top) : 0; o.style.display = v0; }
  const carte = l ? w : h - (haut ? haut.getBoundingClientRect().bottom : 0) - fixe;
  const s = (n, v) => jeu.style.setProperty(n, v + 'px');
  s('--tiroir-max', Math.floor(carte * (t && $('.menu', t) && !l ? 0.66 : 0.395)));
  s('--vignette-cote', Math.max(40, Math.min(88, Math.floor(carte * 0.395) - 178)));
  const v = t ? (l ? Math.max(0, t.getBoundingClientRect().width - fixe) : t.getBoundingClientRect().height) : 0;
  s('--bas', fixe + (l ? 0 : v)); s('--cote', l ? fixe + v : 0); s('--clavier', 0);
  const c = $('.consigne');
  s('--sous-consigne', c && c.offsetParent ? Math.ceil(c.getBoundingClientRect().bottom) + 8 : 0);
  const b = $('.barres-vie'); if (b) jeu.style.setProperty('--barres', String(b.children.length));
}
/** Les petits menus sont placés au pixel dans le téléphone : ailleurs, ils suivent la carte, centrée. */
function placer() {
  const [w, h] = [innerWidth, innerHeight];
  for (const e of $$('.roulette, .petit-menu')) {
    let x = parseFloat(e.style.left) || 0, y = parseFloat(e.style.top) || 0;
    const t = $('.tiroir');
    if (paysage() && e.matches('.petit-menu') && t) { x = t.getBoundingClientRect().left - e.offsetWidth - 10; y = 70; }
    else { x += (w - 360) / 2; y += (h - 780) / 2; }
    const o = $('.outils')?.getBoundingClientRect();
    const [mx, my] = [paysage() && o ? o.left : w, paysage() || !o ? h : o.top];
    e.style.left = Math.max(8, Math.min(mx - e.offsetWidth - 8, x)) + 'px';
    e.style.top = Math.max(8, Math.min(my - e.offsetHeight - 8, y)) + 'px';
  }
}
/** Sur ordinateur, le créateur veut tout voir : ce qui est derrière « Plus » vient dans la barre. */
function sansPlus() {
  if (format !== 'ordinateur') return;
  const plus = $$('.rangee .bi').find((b) => net(b) === 'Plus');
  if (!plus) return;
  const but = cible(ici, rang(plus));
  const N = but && D.ecrans[but];
  if (!N) return;
  const x = document.createElement('div');
  x.innerHTML = deplier(N.html);
  const tous = [...x.querySelectorAll('button,summary,input')];
  const autres = [...x.querySelectorAll('.tiroir .bi, .tiroir button')].filter((b, i, l) => !b.matches('.fermer,.loupe') && l.indexOf(b) === i && !b.querySelector('button'));
  for (const b of autres) { b.dataset.renvoi = but + ':' + tous.indexOf(b); b.className = 'bi'; plus.before(b); }
  plus.remove();
}
const boutons = () => $$('button,summary,input').filter((b) => !b.dataset.renvoi && !b.dataset.va);
let ordre = [];
const rang = (b) => ordre.indexOf(b);
const cible = (k, i) => { const l = D.ecrans[k]?.liens[i]; return Array.isArray(l) ? l[0] : l; };

function montrer(k, dit) {
  const N = D.ecrans[k];
  if (!N) return dire('Cet écran n’est pas dans la maquette.');
  const meme = D.ecrans[ici]?.menu === N.menu, ouverts = meme && N.menu === 'Menu' ? $$('.pli-m[aria-expanded="true"]').map((b) => b.dataset.pli) : [];
  ici = k;
  clearTimeout(minuteur);
  const fond = document.createElement('div');
  fond.className = 'fond-m' + (N.loin ? ' loin' : '');
  fond.innerHTML = `<img class="large-m" alt="" src="${D.fonds[N.grille ? 'grille' : 'large']}">${N.fond ? `<img class="propre-m" alt="" src="${D.fonds[N.fond]}">` : ''}`;
  jeu.innerHTML = deplier(N.html); delete jeu.dataset.haut; delete jeu.dataset.res; delete jeu.dataset.k;
  for (const i of $$('img[data-m]')) { const u = D.images[i.dataset.m]; if (u) i.src = u; }
  jeu.prepend(fond);
  ordre = $$('button,summary,input');
  sansPlus();
  reperer();
  const outils = { montrer, aller, deplier, D, k, meme, lien: (b) => cible(k, rang(b)) };
  const v = D.variantes?.[N.menu]?.[choixVariantes[N.menu] || 'A'];
  if (v) v(jeu, outils);
  for (const n of ouverts) { const b = $(`[data-pli="${n}"]`); if (b) deplierPli(b, true); }
  if (v && choixVariantes[N.menu] && choixVariantes[N.menu] !== 'A') window.REPONDRE(jeu, N.menu, outils);
  // Le haut choisi se voit partout où il y a la carte.
  const HAUT = 'Haut de l’écran', vh = choixVariantes[HAUT]; if (N.menu !== HAUT && vh && vh !== 'A' && $('.haut')) window.VARIANTES[HAUT][vh](jeu, outils);
  window.HABILLER?.(jeu, outils, choixVariantes);
  window.RENOMMER(jeu);
  const b = $('.bulle');
  if (b) { if (dit) { b.textContent = dit; b.classList.add('visible'); } else if (!N.bulle) b.classList.remove('visible'); minuteur = setTimeout(() => b.classList.remove('visible'), 5000); }
  if (dit && $('.plein')) dire(dit);
  mesurer(); placer();
  for (const e of $$('.ecrans-r [aria-selected="true"]')) e.scrollIntoView({ inline: 'center', block: 'nearest' });
  document.documentElement.dataset.moment = moment;
  if ($('.apparence')) $$('.apparence button').forEach((x, i) => x.setAttribute('aria-pressed', String(i === (reglage ?? 2))));
  parent.postMessage({ quoi: 'ici', k, menu: N.menu, nom: N.nom, groupe: $('.ecrans-r[role="tablist"]') ? 'Royaume · Biens' : '' }, '*');
}
let reglage = null, duo = false;
/** Un repère sur chaque morceau d'« Aujourd'hui », le même dans toutes les versions : c'est ce qui les relie. */
const NOMS = { Toi: 'toi', 'Ce qui manque': 'manque', 'Le temps': 'temps', 'À savoir': 'savoir', Lettres: 'lettres', 'Travaux en cours': 'travaux', Réserves: 'reserves', Habitants: 'habitants', Logements: 'logements', 'Plus tard': 'plus' };
function reperer() {
  const menuIci = D.ecrans[ici].base || D.ecrans[ici].menu;
  if ($('.haut')) for (const [q, n] of [['.haut > .heure', 'heure'], ['.haut > .vitesse', 'pause'], ['.bande-res', 'res'], ['.vie', 'vie'], ['.annonce-visiteur', 'msg'], ['.autres-annonces', 'suivant']]) { const e = $(q); if (e) e.dataset.l = 'h-' + n; }
  const c = $('.contenu');
  if (menuIci === 'Menu · Atelier') { for (const b of $$('.grille-menu button')) b.dataset.l = 'm-' + b.getAttribute('aria-label').split(' ')[0]; for (const [q, n] of [['.apparence', 'apparence'], ['.temps label', 'heure'], ['[aria-label="Vitesse du temps"]', 'vitesse']]) { const e = $('.menu ' + q); if (e) e.dataset.l = n; } return; }
  if (menuIci === 'Menu') { for (const b of $$('.grille-menu button')) b.dataset.l = { A: 'aide', S: 'sauver', C: 'pays' }[net(b)[0]] || 'toits'; for (const [q, n] of [['.apparence', 'apparence'], ['.reglage-ciel', 'pluie'], ['.triche', 'triche']]) { const e = $('.menu ' + q); if (e) e.dataset.l = n; } return; }
  if ($('.roulette')) { for (const b of $$('.roulette .cran')) b.dataset.l = 'cran-' + b.dataset.cran; return; }
  if ($('.fiche-ciel')) { $$('.jour-ciel').forEach((e, i) => { e.dataset.l = 'jour-' + i; }); $$('.plus-ciel').forEach((e, i) => { e.dataset.l = 'plus-' + i; }); return; }
  if ($('.entrepot-r')) { $$('.quantite-r').forEach((e, i) => { e.dataset.l = 'q-' + i; }); for (const [q, n] of [['.entrepot-r > .doux:not(.note-r)', 'place'], ['.entrepot-r > section', 'ajout'], ['.champ-r', 'prio'], ['.actions-r', 'tout'], ['.entrepot-r > .note-r', 'note'], ['.cases-r', 'cases']]) { const e = $(q); if (e) e.dataset.l = n; } return; }
  if (/^Aide/.test(menuIci)) return $$('.contenu .geste').forEach((e, i) => { e.dataset.l = 'geste-' + i; });
  if (c && $('.resume-r.trois', c) && $('.stock-r', c)) {
    for (const [q, n] of [['.resume-r > div', 'case'], ['.stock-r', 'res'], ['.lieu-r', 'lieu'], ['.garde-r', 'garde']]) $$(q, c).forEach((e, i) => { e.dataset.l = n + '-' + i; });
    return;
  }
  if (c && menuIci.endsWith('Ouvriers')) {
    for (const [q, n] of [['.resume-r > div', 'equipe'], ['.personne-r:not(.candidat-r)', 'gens'], ['.candidat-r', 'candidat']]) $$(q, c).forEach((e, i) => { e.dataset.l = n + '-' + i; });
    for (const s of $$('section', c)) { const t = net(s.querySelector('h2') || s); if (/^Babillard/.test(t)) s.dataset.l = 'babillard'; if (t === 'De passage') s.dataset.l = 'passage'; }
    const a = $('.accueil-r', c); if (a) a.dataset.l = 'accueil'; return;
  }
  if (c && /(Commerce|Impôts|Prêts)$/.test(menuIci)) { for (const [q, n] of [['.marchand-r', 'marchand'], ['.impot-r', 'impot'], ['.stock-r', 'prix'], ['.ligne-r:not(.marchand-r .ligne-r, .gris-r)', 'argent']]) $$(q, c).forEach((e, i) => { e.dataset.l = n + '-' + i; }); return; }
  if (c && /(Échelle|réputation|Chronique)$/.test(menuIci)) { $$('.titre-rang-r', c).forEach((e, i) => { e.dataset.l = 'groupe-' + i; }); $$('.cadran-r', c).forEach((e, i) => { e.dataset.l = 'cadran-' + i; }); $$('.ligne-r', c).forEach((e, i) => { e.dataset.l = 'moment-' + i; }); return; }
  if (c && menuIci.endsWith('· Rang')) { for (const [q, n] of [['.niveau-r', 'niveau'], ['.avis-r', 'avis'], ['.depliant-r', 'rang'], ['.gris-r', 'tard']]) $$(q, c).forEach((e, i) => { e.dataset.l = n + '-' + i; }); return; }
  if (c && menuIci.endsWith('Ma famille')) {
    for (const [q, n] of [['.question-r', 'question'], ['.tete-r', 'tete'], ['section .ligne-r', 'maison-f']]) $$(q, c).forEach((e, i) => { e.dataset.l = n + '-' + i; });
    const m = $('[data-cle="nom/maison"]', c)?.closest('.nommer-r'); if (m) m.dataset.l = 'nom-maison'; const q = $$('section', c).find((s) => net(s).startsWith('Qui te plaît')); if (q) q.dataset.l = 'plait'; return;
  }
  if (c && menuIci.endsWith('Familles')) { const s = $('[data-cle="annonce-famille"]', c)?.closest('.actions-r'); if (s) s.dataset.l = 'annonce'; return $$('.ligne-r', c).forEach((e, i) => { e.dataset.l = 'famille-' + i; }); }
  if (c && menuIci.endsWith('Métiers')) return $$('.metiers-r .ligne-r', c).forEach((e, i) => { e.dataset.l = 'metier-' + i; });
  if (c && /(Outils|Bêtes|Chasse|Maisons)$/.test(menuIci)) return $$('.resume-r > div', c).forEach((e, i) => { e.dataset.l = 'habite-' + i; }), $$('.ligne-r', c).forEach((e, i) => { e.dataset.l = { O: 'outil-', B: 'bete-', C: 'chasse-', M: 'maison-' }[menuIci.slice(10, 11)] + i; });
  if (!c || !/(Aujourd’hui|Lettre)$/.test(menuIci) || !$('.colonnes-r', c)) return;
  $$('.resume-r > div', c).forEach((d, i) => { d.dataset.l = 'case-' + i; });
  for (const s of $$('section', c)) { const n = NOMS[s.querySelector('h2')?.textContent]; if (!n) continue; s.dataset.l = n; $$('.ligne-r, .stock-r, .case-file, .maintenant-file', s).forEach((l, i) => { l.dataset.l = n + '-' + i; }); }
}
function deplierPli(b, oui) {
  if (b.hasAttribute('data-volet')) { if (!oui) return; for (const x of $$('[data-volet]')) if (x !== b) { x.setAttribute('aria-expanded', 'false'); document.getElementById('pli-' + x.dataset.pli).hidden = true; } }
  if (oui && b.hasAttribute('data-seul')) for (const x of $$('[data-seul][aria-expanded="true"]')) if (x !== b) deplierPli(x, false);
  if (oui && b.dataset.groupe) for (const x of $$(`[data-groupe="${b.dataset.groupe}"][aria-expanded="true"]`)) if (x !== b) deplierPli(x, false);
  b.setAttribute('aria-expanded', String(oui));
  if (b.dataset.mots) b.textContent = b.dataset.mots.split('|')[oui ? 1 : 0];
  const p = document.getElementById('pli-' + b.dataset.pli); if (p) p.hidden = !oui;
}
/** Éclaire ces choses ; faux si cette version ne les montre nulle part. */
function eclairer(ids) {
  if (/^h-mod-/.test(ids[0])) { const x = $(`[data-l="${ids[0]}"]`); x?.prendre?.(); return !!x; }
  for (const e of $$('.choisi-m')) e.classList.remove('choisi-m');
  const tous = $$('.contenu [data-l], .menu [data-l], .bulle-menu [data-l], .fiche-ciel [data-l], .roulette [data-l], [data-l^="h-"]').map((e) => [e, e.dataset.l.split(' ')]);
  const chercher = (i) => { const l = tous.filter(([, x]) => x.includes(i)).map(([e]) => e); return l.length ? l : /-\d+$/.test(i) ? chercher(i.replace(/-\d+$/, '')) : []; };
  const vus = new Set();
  for (const i of ids) {
    const l = chercher(i);
    for (const e of l) {
      e.closest('[data-panneau][hidden]')?.ouvrir?.();
      if (e.dataset.pli) deplierPli(e, true);
      for (let d = e.closest('.dedans-m[hidden]'); d; d = d.parentElement.closest('.dedans-m[hidden]')) deplierPli($(`[data-pli="${d.id.slice(4)}"]`), true);
    }
    // Le plus précis : une ligne plutôt que la rangée qui la contient.
    const visibles = l.filter((e) => e.getClientRects().length);
    const fins = visibles.filter((e) => !e.dataset.pli && !visibles.some((x) => x !== e && e.contains(x)));
    for (const e of fins.length ? fins : visibles) vus.add(e);
  }
  for (const e of vus) e.classList.add('choisi-m');
  const [premier] = vus;
  const z = premier?.closest('.contenu, .place'); if (z) { const a = premier.getBoundingClientRect(), b = z.getBoundingClientRect(); z.scrollTop += a.top - b.top - Math.max(12, (b.height - a.height) / 3); }
  return !!premier;
}
function choisir(e) {
  const plein = e.dataset.l.split(' ');
  if (!e.dataset.pli) for (const x of $$('.choisi-m')) x.classList.remove('choisi-m');
  for (const x of $$('.choisi-m')) x.classList.remove('choisi-m');
  e.classList.add('choisi-m');
  parent.postMessage({ quoi: 'choisi', ids: plein }, '*');
}
const suivi = (k, dit) => { if (duo) parent.postMessage({ quoi: 'geste', k, dit }, '*'); };
/** La liste des ouvriers d'où l'on vient : une page intérieure y ramène, plutôt qu'à un autre exemple. */
const listeDe = (menu, defaut) => [...pile].reverse().find((k) => D.ecrans[k]?.menu === menu && !D.ecrans[k].html.includes('ecran-r')) || defaut;
const listeGens = () => listeDe('Royaume · Ouvriers', 'gens_varies');
/** Remet la liste à la place d'une page intérieure, sans perdre où mènent ses boutons. */
function remettreListe(c, k) {
  const x = document.createElement('div'); x.innerHTML = deplier(D.ecrans[k].html);
  [...x.querySelectorAll('button,summary,input')].forEach((b, i) => { b.dataset.renvoi = `${k}:${i}`; });
  for (const i of x.querySelectorAll('img[data-m]')) if (D.images[i.dataset.m]) i.src = D.images[i.dataset.m];
  c.replaceChildren(...x.querySelector('.contenu').childNodes); reperer();
}
function aller(k, dit, muet) { if (k && k !== ici) { pile.push(ici); if (pile.length > 60) pile.shift(); } montrer(k || ici, dit); if (!muet) suivi(ici, dit); }
function reculer() { const k = pile.pop(); montrer(k || D.depart.accueil); suivi(ici); }

let toast = 0;
function dire(t) {
  let e = document.querySelector('.dit-m');
  if (!e) { e = document.createElement('p'); e.className = 'dit-m'; document.body.append(e); }
  e.textContent = t; e.hidden = false; clearTimeout(toast); toast = setTimeout(() => { e.hidden = true; }, 2600);
}
const GLOBAL = { 'outil.regarder': 'accueil', 'outil.agir': 'agir', construire: 'construire', royaume: 'royaume', menu: 'menu', heure: 'heure', 'onglet.batir': 'batir', 'onglet.meubler': 'meubler', 'onglet.jardin': 'jardin', 'onglet.terrain': 'terrain' };

// Glisser le doigt de côté : la page voisine, d'une rubrique à l'autre aussi.
let depuis = null, glisse = 0;
const suite = () => { const T = D.ecrans[ici].av ? D.avance : D; return [T.cles['ecran/Aujourd’hui'] || (D.ecrans[ici].av ? D.depart.av_auj : D.depart.royaume), ...['Mon rang', 'Gens', 'Biens', 'Argent'].flatMap((r) => window.RUBRIQUES[r].map(([n]) => T.cles['ecran/' + n] || D.cles['ecran/' + n]))]; };
const glisser = (x, y) => {
  const [dx, dy] = [x - depuis.x, y - depuis.y]; depuis = null; if (Math.abs(dx) < 60 || Math.abs(dx) < 2 * Math.abs(dy)) return;
  const l = suite(), i = l.findIndex((k) => D.ecrans[k]?.menu === D.ecrans[ici].menu), k = i < 0 ? null : l[i + (dx < 0 ? 1 : -1)]; if (k) { glisse = Date.now(); aller(k); }
};
const debut = (e, x, y) => { depuis = avecReponses() && e.target.closest('.royaume .contenu') && !$('.ecran-r, .dedans-page') && !e.target.closest('input') ? { x, y } : null; };
jeu.addEventListener('touchstart', (e) => debut(e, e.touches[0].clientX, e.touches[0].clientY), { passive: true });
jeu.addEventListener('touchend', (e) => depuis && glisser(e.changedTouches[0].clientX, e.changedTouches[0].clientY));
jeu.addEventListener('mousedown', (e) => debut(e, e.clientX, e.clientY)); jeu.addEventListener('mouseup', (e) => depuis && glisser(e.clientX, e.clientY));
jeu.addEventListener('click', (e) => { if (Date.now() - glisse < 300) { e.stopPropagation(); e.preventDefault(); } }, true);

jeu.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches('.ouvre-m')) e.target.click(); });
jeu.addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-va],button,summary,input,label');
  // La bulle des boutons du bas s'ouvre et se ferme sur place, sans changer de page.
  if (choixVariantes['Royaume · Biens'] === 'F') {
    // Retoucher le bouton de la rubrique où l'on est : la carte, en Agir. Une bulle ouverte se ferme d'abord.
    if (!$('.bulle-biens') && b?.closest('.onglets') && $('.royaume') && b.getAttribute('aria-pressed') === 'true') return aller(D.depart.agir);
    const bulle = $('.bulle-biens'), titre = b?.hasAttribute('data-bulle');
    const rub = titre ? $('.ecrans-r').getAttribute('aria-label') : b?.closest('.onglets') && window.RUBRIQUES[net(b)] ? net(b) : '';
    if (bulle && !bulle.contains(ev.target)) { const meme = bulle.dataset.rubrique === rub; bulle.remove(); if (meme || !b?.closest('.onglets')) return; }
    if (rub) return window.BULLE(jeu, { D, k: ici }, rub);
  }
  // Le tiroir des réserves : toucher à côté le ferme.
  const tiroir = $('[data-pli="res-h"][aria-expanded="true"]'); if (tiroir && b !== tiroir && !ev.target.closest('.tiroir-h')) { deplierPli(tiroir, false); if (!b) return; }
  if (b?.dataset.cle === 'retour-gens') return aller(listeGens());
  if (b?.dataset.cle === 'retour-famille') return aller(listeDe('Royaume · Ma famille', D.ecrans[ici].av ? D.avance.cles['ecran/Ma famille'] : D.cles['ecran/Ma famille']));
  if (b?.dataset.hasard) { const i = b.parentNode.querySelector('input'), l = b.dataset.hasard === 'maison' ? ['Beaupré', 'Hautbois', 'Clairval', 'Longpont'] : ['Gautier', 'Aubry', 'Mahaut', 'Robin', 'Aude']; i.value = l[(l.indexOf(i.value) + 1) % l.length]; return; }
  if (b?.dataset.fixer) { const f = b.closest('.fiche-m'), n = +f.querySelector('[data-valeur]').dataset.valeur; f.querySelector('.contrat-m dd').textContent = n ? `${n} pièce${n > 1 ? 's' : ''} par jour` : 'Nourri et logé'; deplierPli(f.querySelector('[data-pli^="salaire-"]'), false); return dire(b.dataset.fixer); }
  // Le compteur d'un salaire, réglé sur place.
  if (b?.dataset.compte) { const v = b.parentNode.querySelector('[data-valeur]'), n = Math.max(0, Math.min(50, +v.dataset.valeur + +b.dataset.compte)); v.dataset.valeur = v.textContent = n; b.closest('.paie-m').querySelector('p b').textContent = n ? `${n} pièce${n > 1 ? 's' : ''} par jour` : 'Nourri et logé'; return; }
  if (b?.dataset.pli) { deplierPli(b, b.getAttribute('aria-expanded') !== 'true'); if (duo && b.dataset.l) choisir(b); return; }
  // Côte à côte : toucher un morceau, sans toucher son bouton, le montre dans l'autre version.
  const morceau = duo && ev.target.closest('.contenu [data-l], .menu [data-l], .fiche-ciel [data-l], .roulette [data-l]');
  if (morceau && (!b || !morceau.contains(b) || b === morceau && !b.dataset.va && !b.matches('.lien-m, .case-file') && !b.closest('.menu, .roulette'))) return choisir(morceau);
  if (!b) return surLaCarte(ev);
  // Dans le Menu, un bouton agit, et se montre aussi dans l'autre version.
  const vu = duo && b.closest('.menu [data-l], .roulette [data-l], [data-l^="h-"]')?.dataset.l; if (vu) setTimeout(() => { const e = $(`.menu [data-l="${vu}"], .roulette [data-l="${vu}"], [data-l="${vu}"][data-l^="h-"]`); if (e) choisir(e); }, 0);
  if (b.dataset.commande === 'menu' && D.ecrans[ici].menu === 'Menu' && (choixVariantes.Menu || 'A') !== 'A') return aller(D.depart.agir);
  if (b.tagName === 'LABEL') return;
  if (b.dataset.rester) return dire(b.dataset.rester);
  if (b.closest('.onglets') && net(b) === 'Biens') return aller(D.ecrans[ici].av ? 'av_biens' : 'biens');
  if (b.dataset.va) return aller(b.dataset.va, b.dataset.dit);
  if (b.tagName === 'INPUT' && b.type !== 'checkbox') return;
  let l;
  if (b.dataset.renvoi) { const [k, i] = b.dataset.renvoi.split(':'); l = D.ecrans[k].liens[i]; } else l = D.ecrans[ici].liens[rang(b)];
  const cmd = b.dataset.commande;
  if (b.closest('.apparence')) { reglage = $$('.apparence button').indexOf(b); if (duo) parent.postMessage({ quoi: 'ton', n: reglage }, '*'); moment = reglage === 1 ? 'nuit' : 'jour'; document.documentElement.dataset.moment = moment; return $$('.apparence button').forEach((x, i) => x.setAttribute('aria-pressed', String(i === reglage))); }
  if (b.type === 'checkbox') return;
  if (cmd && GLOBAL[cmd] && D.depart[GLOBAL[cmd]]) return cmd === 'heure' && $('.fiche-ciel') ? reculer() : aller(D.depart[GLOBAL[cmd]]);

  if (b.tagName === 'SUMMARY') ev.preventDefault();
  if (Array.isArray(l)) return l[0] ? aller(l[0], l[1]) : l[1] ? montrer(ici, l[1]) : dire('Dans le jeu, ce bouton ne change rien ici.');
  if (l) return aller(l);
  if (b.matches('.vie')) return aller(D.depart.vie);
  const T = D.ecrans[ici].av ? D.avance : D;
  if (b.matches('.bande-res')) return aller(T.cles['ecran/Réserves']);
  if (b.dataset.cle && (T.cles[b.dataset.cle] || D.cles[b.dataset.cle])) return aller(T.cles[b.dataset.cle] || D.cles[b.dataset.cle]);
  if (b.closest('.onglets') && T.rubriques[net(b)]) return aller(T.rubriques[net(b)]);
  if (b.matches('.fermer,.retour,.revenir') || /^(Fermer|Retour|Annuler|Revenir|Plus tard|Non)$/.test(net(b) || b.getAttribute('aria-label') || '')) return reculer();
  if (b.getAttribute('role') === 'switch') return b.setAttribute('aria-checked', String(b.getAttribute('aria-checked') !== 'true'));
  if (b.hasAttribute('aria-pressed')) { for (const x of b.parentElement.children) if (x.hasAttribute('aria-pressed')) x.setAttribute('aria-pressed', String(x === b)); return; }
  dire(b.closest('.petit-menu') ? 'La maquette suit seulement les premiers choix de cette liste.' : 'Ce bouton marche dans le jeu, pas dans la maquette.');
});
/** Toucher une chose de la carte. Dans le jeu, il faut tenir le doigt ; ici, un toucher suffit. */
function surLaCarte(ev) {
  if (ev.target.closest('.plein,.voile,.voile-lettre')) return;
  if (!ev.target.closest('.fond-m')) return;
  const N = D.ecrans[ici];
  if (N.menu === 'Menu' && (choixVariantes.Menu || 'A') !== 'A') return aller(D.depart.agir);
  if ($('.roulette,.petit-menu,.carte-file,.fiche-ciel,.carte-famille')) return aller($('[data-commande="outil.agir"]') ? D.depart[$('[data-commande="outil.agir"][aria-pressed="true"]') ? 'agir' : 'accueil'] : pile.at(-1));
  const x = (ev.clientX - innerWidth / 2) / 16 + 10, y = (ev.clientY - innerHeight / 2) / 16 + 8.5;
  const actif = (c) => !!$(`[data-commande="${c}"][aria-pressed="true"]`);
  const mode = actif('outil.agir') ? 'agir' : actif('outil.regarder') ? 'regarder' : actif('onglet.meubler') ? 'meubler' : actif('onglet.jardin') ? 'jardin' : $('.outils') ? 'batir' : '';
  if (N.loin || !mode) return;
  const z = D.zones.filter((q) => q[0] === mode && Math.abs(x - q[1]) <= q[3] && Math.abs(y - q[2]) <= q[4]).sort((a, b) => a[3] * a[4] - b[3] * b[4])[0];
  if (z && D.depart[z[5]]) return aller(D.depart[z[5]]);
  if (mode === 'regarder') dire('En Regarder, on ne fait que regarder. Passe en Agir pour ouvrir le petit menu d’une chose.');
}
addEventListener('message', (e) => {
  const m = e.data || {};
  if (m.quoi === 'donnees') { D = m.D; D.variantes = window.VARIANTES; choixVariantes = m.choix || {}; duo = !!m.duo; format = document.documentElement.dataset.format = m.format; montrer(D.depart[m.ou] || m.ou || D.depart.accueil); }
  if (!D) return;
  if (m.quoi === 'format') { format = document.documentElement.dataset.format = m.format; setTimeout(() => montrer(ici), 60); }
  if (m.quoi === 'aller') aller(D.depart[m.ou] || m.ou);
  if (m.quoi === 'suivre') aller(m.k, m.dit, true);
  if (m.quoi === 'duo') duo = m.oui;
  if (m.quoi === 'ton') { reglage = m.n; moment = m.n === 1 ? 'nuit' : 'jour'; montrer(ici); }
  if (m.quoi === 'eclairer' && !eclairer(m.ids)) $('.ecran-r') || dire('Cette version ne le montre plus ici.');
  if (m.quoi === 'variantes') { choixVariantes = m.choix; montrer(ici); }
});
let l0 = innerWidth;
addEventListener('resize', () => { if (D && (innerWidth !== l0 || $('.bulle-biens, .menu-biens, .bulle-menu'))) { l0 = innerWidth; montrer(ici); } });
parent.postMessage({ quoi: 'pret' }, '*');
