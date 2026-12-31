'use strict';
/* Un téléphone de la maquette. Tout se passe ici : réserves, files, gens, temps. Rien n'est lu ni envoyé ailleurs.
   Reçoit de la page : { cfg: { cote, v, cas, lieu } }, { heures: 5 }. */
const { IMG, FONDS, COQUE } = window.DONNEES;
const $ = (q) => document.querySelector(q);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const nb = (s) => String(s).replace(/ (\d)|(\d) /g, (m, a, b) => (a ? '\u00a0' + a : b + '\u00a0')).replace(/ ([:?!;])/g, '\u00a0$1');
const petit = (s) => s.charAt(0).toLowerCase() + s.slice(1), maj = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// ───────── Les matières : nom, un, plusieurs, valeur en pièces, famille dans Réserves, d'où cela vient ─────────
const N = {
  bois: ['Bois', 'bûche', 'bûches', 2, 0, 'abats un arbre'], pierre: ['Pierre', 'bloc de pierre', 'blocs de pierre', 2, 0, 'ouvre une carrière'],
  fer: ['Fer', 'barre de fer', 'barres de fer', 8, 0, 'fonds d’abord du minerai de fer'], cuivre: ['Cuivre', 'barre de cuivre', 'barres de cuivre', 12, 0, 'fonds d’abord du minerai de cuivre'],
  etain: ['Étain', 'barre d’étain', 'barres d’étain', 14, 0, 'fonds d’abord du minerai d’étain'], bronze: ['Bronze', 'barre de bronze', 'barres de bronze', 14, 0, 'fonds du cuivre et de l’étain'],
  argent: ['Argent', 'barre d’argent', 'barres d’argent', 45, 0, 'fonds d’abord du minerai d’argent'], or: ['Or', 'pépite d’or', 'pépites d’or', 120, 0, 'fonds d’abord du minerai d’or'],
  lapis_lazuli: ['Lapis-lazuli', 'pierre de lapis-lazuli', 'pierres de lapis-lazuli', 90, 0, 'taille six lapis bruts'], lapis_brut: ['Lapis-lazuli brut', 'lapis brut', 'lapis bruts', 15, 0, 'un mineur en trouve sous la montagne'],
  minerai_fer: ['Minerai de fer', 'morceau de minerai', 'morceaux de minerai', 1.5, 0, 'un mineur en trouve sous la montagne'], minerai_or: ['Minerai d’or', 'morceau de minerai', 'morceaux de minerai', 9, 0, 'il faut creuser très profond sous la montagne'],
  charbon_bois: ['Charbon de bois', 'panier de charbon', 'paniers de charbon', 1.5, 0, 'fais-en dans une meule à charbon'],
  planches: ['Planches', 'planche', 'planches', 3, 1, 'scie des bûches'], pierre_taillee: ['Pierre taillée', 'bloc taillé', 'blocs taillés', 6, 1, 'taille des blocs de pierre'], clous: ['Clous', 'poignée de clous', 'poignées de clous', 4, 1, 'forge-en à l’enclume'],
  cire: ['Cire', 'pain de cire', 'pains de cire', 6, 3, 'relève tes ruches'], cuir: ['Cuir', 'pièce de cuir', 'pièces de cuir', 8, 3, 'tanne des peaux'], pain: ['Pain', 'pain', 'pains', 1, 2, 'cuis-en au four'],
  bijoux_anneau_cuivre: ['Anneau de cuivre', 'anneau de cuivre', 'anneaux de cuivre', 20, 3], bijoux_bracelet_cuivre: ['Bracelet de cuivre', 'bracelet de cuivre', 'bracelets de cuivre', 40, 3], bijoux_argent: ['Anneau d’argent', 'anneau d’argent', 'anneaux d’argent', 60, 3], bijoux_bracelet_argent: ['Bracelet d’argent', 'bracelet d’argent', 'bracelets d’argent', 120, 3],
  bijoux_anneau_or: ['Anneau d’or', 'anneau d’or', 'anneaux d’or', 140, 3], bijoux_collier_argent: ['Collier d’argent', 'collier d’argent', 'colliers d’argent', 170, 3], bijoux_bracelet_or: ['Bracelet d’or', 'bracelet d’or', 'bracelets d’or', 270, 3],
  bijoux: ['Anneau au lapis-lazuli', 'anneau au lapis', 'anneaux au lapis', 240, 3], bijoux_diademe_lapis: ['Diadème au lapis-lazuli', 'diadème au lapis', 'diadèmes au lapis', 220, 3], bijoux_collier_lapis: ['Collier de lapis-lazuli', 'collier de lapis', 'colliers de lapis', 470, 3],
  // Les composants proposés (rien de tout cela n'est dans le jeu)
  x_monture: ['Monture d’anneau', 'monture d’anneau', 'montures d’anneau', 120, 4, 'l’orfèvre en fait à son établi, avec une pépite d’or'], x_chaine: ['Chaîne d’or', 'chaîne d’or', 'chaînes d’or', 120, 4, 'l’orfèvre en fait à son établi, avec une pépite d’or'], x_cercle_ag: ['Cercle d’argent', 'cercle d’argent', 'cercles d’argent', 90, 4, 'l’orfèvre en fait à son établi, avec deux barres d’argent'],
  x_panneau: ['Panneau', 'panneau', 'panneaux', 18, 4, 'le menuisier en fait à son établi, avec six planches'], x_pied: ['Pied tourné', 'pied tourné', 'pieds tournés', 3, 4, 'le menuisier en fait à son établi, avec une planche'], x_ferrure: ['Ferrure', 'ferrure', 'ferrures', 12, 4, 'le forgeron en fait à l’enclume, avec une barre de cuivre'],
};
const MASC = /^(bloc|bijou|anneau|bracelet|collier|diadème|cercle|panneau|pied|panier|pain|morceau|lapis)/;
const compte = (r, n) => `${n} ${N[r][n > 1 ? 2 : 1]}`;

// ───────── Les ateliers : nom, titre de section, métier obligatoire ou non, la personne, durée sans le métier ─────────
const AT = {
  orfevre: { nom: 'Établi d’orfèvre', qui: ['Aubin', 'orfèvre', 'orfevre'], oblige: true, un: 'un orfèvre', de: 'd’orfèvre', met: 'orfevre' },
  menuisier: { nom: 'Établi de menuisier', qui: ['Colin', 'ébéniste', 'menuisier'], oblige: true, un: 'un ébéniste', de: 'd’ébéniste', met: 'menuisier' },
  enclume: { nom: 'Enclume', qui: ['Gautier', 'forgeron', 'forgeron'], oblige: false, un: 'un forgeron', de: 'de forgeron', met: 'forgeron' },
  chevalet: { nom: 'Chevalet de sciage', qui: ['Colin', 'menuisier', 'menuisier'], oblige: false, un: 'un menuisier', de: 'de menuisier', met: 'menuisier' },
  taille: { nom: 'Banc de taille', qui: ['Perrin', 'tailleur de pierre', 'tailleur_pierre'], oblige: true, un: 'un tailleur de pierre', de: 'de tailleur de pierre', met: 'tailleur' },
  four: { nom: 'Four de fondeur', qui: ['Thibaut', 'fondeur', 'fondeur'], oblige: true, un: 'un fondeur', de: 'de fondeur', met: 'fondeur' },
  terre: { nom: 'À terre, près des pierres brutes', qui: ['Aubin', 'orfèvre', 'orfevre'], oblige: true, un: 'un orfèvre', de: 'd’orfèvre', met: 'orfevre' },
};
// Une recette : atelier, section, matières, heures d'un homme du métier, ce qui en sort et combien (moins sans le métier).
const J = (sec, m, h) => ({ at: 'orfevre', sec, m, h, q: 1 });
const COMMUNES = {
  bijoux_diademe_lapis: J('Tête', { argent: 2, lapis_lazuli: 1 }, 25), bijoux_collier_lapis: J('Cou', { or: 2, lapis_lazuli: 2 }, 30), bijoux_collier_argent: J('Cou', { argent: 3 }, 20),
  bijoux_bracelet_or: J('Poignet', { or: 2 }, 20), bijoux_bracelet_argent: J('Poignet', { argent: 2 }, 15), bijoux_bracelet_cuivre: J('Poignet', { cuivre: 2 }, 10),
  bijoux: J('Doigt', { or: 1, lapis_lazuli: 1 }, 20), bijoux_anneau_or: J('Doigt', { or: 1 }, 10), bijoux_argent: J('Doigt', { argent: 1 }, 10), bijoux_anneau_cuivre: J('Doigt', { cuivre: 1 }, 5),
  clous: { at: 'enclume', sec: 'À forger', m: { fer: 2, charbon_bois: 4 }, h: 10, q: 12, q0: 9 },
};
const MONTURES = {
  bijoux_diademe_lapis: J('Tête', { x_cercle_ag: 1, lapis_lazuli: 1 }, 17), bijoux_collier_lapis: J('Cou', { x_chaine: 2, lapis_lazuli: 2 }, 10), bijoux: J('Doigt', { x_monture: 1, lapis_lazuli: 1 }, 12),
  x_chaine: { ...J('Montures', { or: 1 }, 10), piece: true }, x_monture: { ...J('Montures', { or: 1 }, 8), piece: true }, x_cercle_ag: { ...J('Montures', { argent: 2 }, 8), piece: true },
  lapis_lazuli: { ...J('Pierres à tailler', { lapis_brut: 6 }, 4), piece: true },
};
const M = (nom, img, m, h) => ({ at: 'menuisier', sec: 'Beaux meubles', nom, img, m, h, q: 1, meuble: true });
const MENUISERIE = {
  commode: M('Commode', 'm_commode', { x_panneau: 4, x_pied: 4, x_ferrure: 3, planches: 2, argent: 1, clous: 5, cire: 3 }, 77), secretaire: M('Secrétaire', 'm_secretaire', { x_panneau: 4, x_pied: 4, x_ferrure: 2, planches: 2, argent: 2, clous: 5, cire: 3, cuir: 3 }, 42),
  table_ronde: M('Table ronde', 'm_table_ronde', { x_panneau: 2, x_pied: 4, x_ferrure: 1, planches: 4, clous: 4, cire: 3 }, 48), buffet: M('Buffet', 'm_buffet', { x_panneau: 3, x_pied: 4, x_ferrure: 2, planches: 4, etain: 2, clous: 5, cire: 2 }, 50), armoire: M('Armoire', 'm_armoire', { x_panneau: 3, planches: 2, bronze: 1, clous: 4 }, 36),
  x_panneau: { at: 'menuisier', sec: 'Pièces', m: { planches: 6 }, h: 8, q: 1, piece: true }, x_pied: { at: 'menuisier', sec: 'Pièces', m: { planches: 1 }, h: 4, q: 1, piece: true }, x_ferrure: { at: 'enclume', sec: 'Pièces', m: { cuivre: 1 }, h: 5, q: 1, piece: true },
};
const SOURCES = {
  planches: { at: 'chevalet', sec: 'À scier', m: { bois: 2 }, h: 2, q: 4, q0: 3 }, pierre_taillee: { at: 'taille', sec: 'À tailler', m: { pierre: 3 }, h: 5, q: 3 },
  fer: { at: 'four', sec: 'À fondre', m: { minerai_fer: 12, charbon_bois: 3 }, h: 15, q: 4 }, or: { at: 'four', sec: 'À fondre', m: { minerai_or: 24, charbon_bois: 4 }, h: 15, q: 2 }, lapis_lazuli: { at: 'terre', sec: '', m: { lapis_brut: 6 }, h: 4, q: 1 },
};

// ───────── L'état ─────────
let cfg = { cote: 'apres', v: 'A', cas: 'tout', lieu: 'bijoux' };
let S, REC, U; // les réserves et les files ; les recettes de cette version ; ce qui est ouvert à l'écran
const neuf = () => cfg.cote === 'apres';
const ver = (x) => neuf() && cfg.v === x;
const pieces = () => ver('A') || ver('B');
function depart() {
  REC = { ...COMMUNES, ...(pieces() ? MONTURES : {}), ...(ver('B') ? MENUISERIE : {}), ...(ver('C') ? SOURCES : {}) };
  const st = { pain: 120, bois: 40, pierre: 30, fer: 8, charbon_bois: 30, or: 9, argent: 8, cuivre: 14, etain: 3, bronze: 2, lapis_lazuli: 6, lapis_brut: 12, minerai_fer: 24, minerai_or: 24, planches: 68, clous: 24, cire: 8, cuir: 4 };
  // Les mêmes matières des deux côtés : ce qui est déjà en pièces à droite est encore en or ou en planches à gauche.
  const deja = (r, n) => { if (!REC[r]) return; for (const [k, q] of Object.entries(REC[r].m)) st[k] -= q * n; st[r] = (st[r] ?? 0) + n; };
  if (cfg.cas === 'tout' || cfg.cas === 'sans') { if (pieces()) { deja('x_chaine', 2); deja('x_monture', 1); deja('x_cercle_ag', 1); } if (ver('B')) { deja('x_panneau', 4); deja('x_pied', 4); deja('x_ferrure', 3); } }
  if (cfg.cas === 'manque') Object.assign(st, { lapis_lazuli: 1, fer: 1, planches: 30 });
  if (cfg.cas === 'trois' && pieces()) deja('x_chaine', 1);
  if (cfg.cas === 'debut') { for (const k in st) delete st[k]; Object.assign(st, { pain: 30, bois: 14, pierre: 12, planches: 3 }); }
  const la = cfg.cas !== 'sans' && cfg.cas !== 'debut';
  S = { st, gens: new Set(la ? Object.values(AT).map((a) => a.met) : []), avis: {}, file: [], cours: {}, garde: {}, meubles: {}, heure: 8, jour: 9, n: 0, chantier: { part: 0, mis: false, presse: false }, scie: [] };
  U = { ouvert: null, combien: 1, parle: null, choisi: null, oui: null, ouvrage: null, suite: false, pieces: false, page: null, caseR: null, fenetre: true };
  if (cfg.cas === 'trois' && cfg.lieu === 'bijoux') { U.ouvert = 'bijoux_collier_lapis'; U.combien = 3; }
  bulle(null);
}
const nomDe = (id) => REC[id]?.nom ?? N[id][0];
const imgDe = (id) => IMG[REC[id]?.img ?? id];
const a = (r) => Math.floor((S.st[r] ?? 0) + 1e-6);
const valeurDe = (id, n = 1) => Math.round(Object.entries(REC[id].m).reduce((v, [r, q]) => v + N[r][3] * q, 0) * n);
const homme = (at) => S.gens.has(AT[at].met);
const mains = (at) => [...(homme(at) ? [{ id: 'lui', nom: AT[at].qui[0], k: 1 }] : []), ...(AT[at].oblige ? [] : [{ id: 'toi', nom: 'Toi', k: 1.5 }])];
const main = (at, id) => mains(at).find((m) => m.id === id) ?? mains(at)[0] ?? null;
const sortie = (id, m) => (m && m.id === 'toi' && REC[id].q0) || REC[id].q;
function duree(h) { const r = Math.max(1, Math.round(h * 2) / 2); if (r < 20) return `${Math.ceil(r)} h`; const j = Math.round(r / 5) / 2; return `${Math.floor(j)} jours${j % 1 ? ' et demi' : ''}`; }
const heures = (id, qui) => REC[id].h * (main(REC[id].at, qui)?.k ?? 1);

/** Ce qu'il faut faire d'abord pour n fois cette chose. `null` : rien ne manque. `l` vide : le jeu ne sait pas le faire (ou ne le propose pas dans cette version). */
function dabord(id, n) {
  const st = { ...S.st }, l = [], manque = [];
  let ok = true;
  const sait = (r) => REC[r] && r !== id && (ver('C') || REC[r].at === REC[id].at || (ver('B') && REC[r].piece));
  const prendre = (r, q, haut) => {
    const la = Math.floor((st[r] ?? 0) + 1e-6);
    if (la >= q) { st[r] = la - q; return; }
    if (haut) manque.push([r, q - la]);
    if (!sait(r)) { ok = false; st[r] = 0; return; }
    const m = main(REC[r].at), parTour = sortie(r, m), f = Math.ceil((q - la) / parTour);
    for (const [k, x] of Object.entries(REC[r].m)) prendre(k, x * f, false);
    st[r] = la + f * parTour - q;
    const deja = l.find((x) => x[0] === r);
    if (deja) deja[1] += f; else l.push([r, f]);
  };
  for (const [r, q] of Object.entries(REC[id].m)) prendre(r, q * n, true);
  if (!manque.length) return null;
  // Aujourd'hui (règle arrêtée) : une seule matière à la fois.
  return { ok: ok && (neuf() || manque.length === 1), l, manque, temps: Math.max(0, ...Object.keys(AT).map((at) => l.filter(([r]) => REC[r].at === at).reduce((h, [r, f]) => h + heures(r) * f, 0))) };
}
const enumerer = (l) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} et ${l.at(-1)}`);
const phraseDabord = (d) => { const t = d.manque.reduce((n, [, q]) => n + q, 0), [r] = d.manque[0]; return `Il faut ${enumerer(d.manque.map(([r2, q]) => compte(r2, q)))} : ${t > 1 ? 'les' : MASC.test(N[r][1]) ? 'le' : 'la'} faire d’abord`; };

// ───────── Commander, et le temps qui passe ─────────
const PLACES = 9;
const deCelui = (at) => S.file.filter((x) => x.at === at).length + (S.cours[at] ? 1 : 0);
const foisDe = (id) => S.file.reduce((n, x) => n + (x.id === id ? x.fois : 0), 0) + Object.values(S.cours).reduce((n, x) => n + (x && x.id === id ? x.fois : 0), 0);
const encore = (id) => PLACES - foisDe(id);
function commander(id, n, d, pour, muet) {
  const besoin = [...(d ? d.l : []), [id, n]];
  for (const [r, f] of besoin) { if (encore(r) < f && !(d && f > PLACES && !foisDe(r))) return dire('Neuf de chaque, au plus.'); if (deCelui(REC[r].at) + besoin.filter(([x]) => REC[x].at === REC[r].at).length > PLACES) return dire('La file est pleine : neuf lignes au plus.'); }
  const apres = [];
  for (const [r, f] of besoin) {
    const dernier = r === id;
    const x = { k: ++S.n, at: REC[r].at, id: r, fois: f, pour: dernier ? pour : undefined, ...(dernier ? { apres: apres.slice() } : { afin: nomDe(id) }) };
    // Une pièce attend celles qu'elle demande elle-même (planches, puis panneau).
    if (!dernier) { x.apres = S.file.concat(Object.values(S.cours).filter(Boolean)).filter((y) => y.afin === x.afin && REC[r].m[y.id]).map((y) => y.k); apres.push(x.k); }
    S.file.push(x);
  }
  lancer();
  if (muet) return;
  const at = REC[id].at, m = main(at, pour);
  if (d && d.l.length) dire(`C’est noté : d’abord ${enumerer(d.l.map(([r]) => petit(nomDe(r))))}, puis ${petit(nomDe(id))}.`);
  else if (!m) dire(`C’est noté : ${AT[at].un} s’y mettra en arrivant.`);
  else if (S.cours[at]?.id === id) dire(`${m.id === 'toi' ? 'Tu t’y mets' : `${m.nom} s’y met`}${n > 1 ? `, ${n} fois` : ''}.`);
  else dire(attente(S.file.at(-1)).startsWith('Attend') ? 'C’est noté : il attendra ce qui manque.' : 'C’est ajouté à la suite.');
}
const vivant = (k) => S.file.some((x) => x.k === k) || Object.values(S.cours).some((x) => x && x.k === k);
function attente(x) {
  if (!main(x.at, x.pour)) return `En attente d’${AT[x.at].un}`;
  const av = (x.apres ?? []).filter(vivant);
  if (av.length) { const y = [...S.file, ...Object.values(S.cours).filter(Boolean)].find((z) => z.k === av[0]); return `Après : ${petit(nomDe(y.id))}`; }
  const m = Object.entries(REC[x.id].m).filter(([r, q]) => a(r) < q).map(([r]) => petit(N[r][0]));
  return m.length ? `Attend : ${enumerer(m)}` : 'À son tour';
}
function lancer() {
  for (const at of Object.keys(AT)) {
    if (S.cours[at]) continue;
    const i = S.file.findIndex((x) => x.at === at && attente(x) === 'À son tour');
    if (i < 0) continue;
    const [x] = S.file.splice(i, 1);
    demarrer(at, x);
  }
}
function demarrer(at, x) { for (const [r, q] of Object.entries(REC[x.id].m)) S.st[r] -= q; const h = heures(x.id, x.pour); S.cours[at] = { ...x, reste: h, total: h }; }
function passer(h) {
  const faits = {};
  for (let i = 0; i < h * 2; i++) {
    S.heure += 0.5; if (S.heure >= 24) { S.heure -= 24; S.jour++; }
    for (const at of Object.keys(AT)) {
      const c = S.cours[at];
      if (!c) continue;
      c.reste -= 0.5;
      if (c.reste > 0) continue;
      S.cours[at] = null;
      const q = sortie(c.id, main(at, c.pour));
      if (REC[c.id].meuble) S.meubles[c.id] = (S.meubles[c.id] ?? 0) + 1; else S.st[c.id] = (S.st[c.id] ?? 0) + q;
      faits[c.id] = (faits[c.id] ?? 0) + q;
      if (c.fois > 1) { const x = { ...c, fois: c.fois - 1 }; delete x.reste; delete x.total; S.file.unshift(x); }
    }
    for (const met of Object.keys(S.avis)) if (S.avis[met] && (S.avis[met] -= 0.5) <= 0) { delete S.avis[met]; S.gens.add(met); dire(`${Object.values(AT).find((x) => x.met === met).qui[0]} est arrivé. Il se met au travail.`); }
    const [sc] = S.scie;
    if (sc && (sc.reste -= 0.5) <= 0) { S.st.planches = a('planches') + 3; faits.planches = (faits.planches ?? 0) + 3; if (--sc.fois > 0 && a('bois') >= 2) { S.st.bois -= 2; sc.reste = 3; } else S.scie.shift(); }
    const ch = S.chantier;
    if (ch.mis && ch.part < 1) { ch.part = Math.min(1, ch.part + 0.5 / 140); if (ch.part === 1) dire('La commode est finie, à sa place.'); }
    lancer();
    // « Toujours en garder » : quand l'atelier est libre et qu'il y a de quoi.
    for (const [r, n] of Object.entries(S.garde)) if (REC[r] && a(r) < n && !S.cours[REC[r].at] && !S.file.some((x) => x.at === REC[r].at) && main(REC[r].at) && Object.entries(REC[r].m).every(([k, q]) => a(k) >= q)) { S.file.push({ k: ++S.n, at: REC[r].at, id: r, fois: 1 }); lancer(); }
  }
  const l = Object.entries(faits);
  if (l.length) dire(`Fini : ${enumerer(l.map(([r, q]) => (REC[r]?.meuble ? `1 ${petit(nomDe(r))}` : compte(r, q))))}.`);
}

// ───────── Dessiner : les classes et l'ordre sont ceux du jeu (`tiroirs/atelier.ts`) ─────────
const A = new Map();
const cle = (c, f) => { A.set(c, f); return `data-cle="${esc(c)}"`; };
const res = (r) => `<img class="image-res" alt="" src="${IMG[r]}">`;
const geste = (texte, c, dit, f, { clair, inactif, tout, ouvert } = {}) => `<button type="button" class="geste-r${clair ? ' clair' : ''}${tout ? ' tout' : ''}" ${cle(c, f)} aria-label="${esc(dit)}"${inactif ? ' disabled' : ''}${ouvert === undefined ? '' : ` aria-expanded="${ouvert}"`}>${texte}</button>`;
const jauge = (p, ton = '') => `<span class="jauge-r ${ton}"><i style="width:${Math.round(Math.max(0, Math.min(1, p)) * 100)}%"></i></span>`;
const ligne = (dessin, titre, sous, boutons = '', plus = '') => `<div class="ligne-r">${dessin}<p><b>${nb(esc(titre))}</b>${sous ? `<span class="doux">${nb(esc(sous))}</span>` : ''}${plus}</p>${boutons}</div>`;
const compteur = (c, nom, texte, moins, plus) => `<div class="compteur-std"><button type="button" ${cle(`${c}/-`, moins ?? (() => {}))} aria-label="${esc(nom)} : moins"${moins ? '' : ' disabled'}>−</button><b>${texte}</b><button type="button" ${cle(`${c}/+`, plus ?? (() => {}))} aria-label="${esc(nom)} : plus"${plus ? '' : ' disabled'}>+</button></div>`;
const chiffre = (r, q) => (a(r) >= q ? `${q}` : `${a(r)}<small>\u00a0/\u00a0${q}</small>`);
const mats = (m, temps) => `<span class="mats-atelier">${Object.entries(m).map(([r, q]) => `<span class="${a(r) >= q ? 'oui' : 'non'}" role="img" aria-label="${esc(`${compte(r, q)}, tu en as ${a(r)}`)}">${res(r)}${chiffre(r, q)}</span>`).join('')}<span>${nb(temps)}</span></span>`;
const portrait = (at) => (homme(at) ? `<img class="portrait" alt="" src="${IMG['p_' + AT[at].qui[2]]}">` : AT[at].oblige ? `<span class="nul-atelier">${COQUE.icones.moi}</span>` : `<img class="portrait" alt="" src="${IMG.p_paysan}">`);

/** Le bouton d'une ligne et, dès 100 pièces de matières, la question « Oui » dessous. */
function acte(id, n, d, c, ouvert) {
  const suite = d && d.ok;
  const valeur = valeurDe(id, n);
  const plein = encore(id) < n;
  const seul = ver('B');
  const texte = suite && !seul ? (d.l.length > 1 ? (ouvert ? 'Commander le tout' : 'Le tout') : ouvert ? 'Commander les deux' : 'Les deux') : ouvert && n > 1 ? `Commander ${n}` : 'Commander';
  const faire = () => { U.oui = null; const pour = U.ouvert === id ? U.choisi : undefined; commander(id, n, suite ? d : null, pour ?? undefined); U.combien = 1; if (suite) { U.ouvert = null; U.suite = true; } haut(); };
  const question = valeur >= 100;
  const quoi = suite ? `D’abord ${enumerer(d.l.map(([r, f]) => (N[r] ? compte(r, f * sortie(r, main(REC[r].at))) : nomDe(r))))}` : '';
  const b = geste(texte, c, `${texte} : ${nomDe(id)}`, question ? () => { U.oui = U.oui === c ? null : c; } : faire, { clair: !!d && !suite, inactif: plein, tout: ouvert, ouvert: question ? U.oui === c : undefined });
  const q = U.oui === c ? `<div class="ligne-r question-std"><div class="texte-r"><p><b>${suite && !seul ? 'Commander le tout ?' : n > 1 ? `Commander ${n} fois ?` : 'Commander ?'}</b><span class="doux">${nb(`Pour ${valeur} pièces de matières${quoi && seul ? `. ${quoi}` : ''}`)}</span></p></div>${geste('Oui', `oui/${c}`, `Oui, commander : ${nomDe(id)}`, faire)}</div>` : '';
  return [b, q];
}
const dOu = (r) => `${N[r][0]} : ${N[r][5]}.`;
function detail(id) {
  const x = REC[id], n = U.combien, d = dabord(id, n), at = x.at;
  const manque = Object.keys(x.m).find((r) => a(r) < x.m[r] * n);
  const parle = U.parle && x.m[U.parle] ? U.parle : manque;
  const cases = `<div class="cases-atelier">${Object.entries(x.m).map(([r, q]) => `<button type="button" class="${a(r) >= q * n ? '' : 'non'}${ver('C') && parle === r ? ' choisie-m' : ''}" ${cle(`matiere/${r}`, () => { U.parle = r; })} aria-label="${esc(`${N[r][0]} : il en faut ${q * n}, tu en as ${a(r)}`)}">${res(r)}<span><b>${chiffre(r, q * n)}</b>${nb(`${N[r][0]}${a(r) >= q * n ? `, tu en as ${a(r)}` : ''}`)}</span></button>`).join('')}</div>`;
  const [b, q] = acte(id, n, d, `commander-n/${id}`, true);
  const m = mains(at), pris = main(at, U.choisi);
  const qui = m.length > 1 ? `<div class="segments mains-atelier" role="group" aria-label="Qui le fera">${m.map((y) => `<button type="button" ${cle(`qui/${y.id}`, () => { U.choisi = y.id; })} aria-pressed="${y === pris || y.id === pris.id}"><b>${y.nom}</b><span>${nb(`${duree(x.h * y.k)}, ${sortie(id, y)}`)}</span></button>`).join('')}</div>`
    : `<div class="ligne-r qui-atelier">${portrait(at)}<p><b>${pris ? (pris.id === 'toi' ? 'Tu le feras' : `${pris.nom} le fera`) : `Il faut ${AT[at].un}`}</b><span class="doux">${nb(`${duree(heures(id))}, ${x.meuble ? `1 ${petit(x.nom)}` : compte(id, sortie(id, pris))}`)}</span></p></div>`;
  let milieu = '';
  if (ver('C') && parle) milieu = source(id, parle, n);
  else if (d && d.ok && !ver('B')) milieu = `<p class="sous-atelier"><b>${nb(phraseDabord(d))}</b><br>${nb(`${maj(enumerer(d.l.map(([r, f]) => `${petit(nomDe(r))}${f > 1 ? `, ${f} fois` : ''}`)))}, ${duree(d.temps)} de plus`)}</p>`;
  else if (parle && !(ver('B') && N[parle][4] === 4)) milieu = `<p class="sous-atelier">${nb(esc(dOu(parle)))}</p>`;
  if (ver('B')) milieu += sesPieces(id, n);
  const garder = x.meuble ? '<p class="sous-atelier">Fini, il ira en réserve\u00a0: tu le placeras quand tu veux, dans Construire.</p>'
    : `<div class="ligne-r"><p><b>Toujours en garder</b><span class="doux">Tu en as ${a(id)}</span></p>${compteurGarde(id, 'garder')}</div>${S.garde[id] && !pris ? `<p class="sous-atelier manque-r">Il faudra ${AT[at].un}.</p>` : ''}`;
  return `<div class="detail-atelier">${cases}${milieu}${qui}<div class="acte-atelier">${compteur('combien', `Combien, ${nomDe(id)}`, n, n > 1 ? () => { U.combien--; } : null, n < encore(id) ? () => { U.combien++; } : null)}${b}</div>${q}${d && !d.ok ? '<p class="sous-atelier">Commandé, il attendra ce qui manque. Le reste passe avant.</p>' : ''}${garder}</div>`;
}
const compteurGarde = (r, c) => { const g = S.garde[r] ?? 0, pas = REC[r]?.q ?? 1; return compteur(c, `En garder, ${nomDe(r)}`, g, g > 0 ? () => { S.garde[r] = g - pas; } : null, g < 36 ? () => { S.garde[r] = g + pas; dire(`On en gardera toujours ${g + pas}.`); } : null); };
/** Version C : la matière touchée dit d'où elle vient, et se commande d'ici. */
function source(id, r, n) {
  const q = REC[id].m[r] * n, manque = Math.max(0, q - a(r)), x = REC[r];
  if (!x) return `<p class="sous-atelier">${nb(esc(dOu(r)))}</p>`;
  const m = main(x.at), f = Math.max(1, Math.ceil(manque / sortie(r, m))), d = dabord(r, f);
  return `<div class="source-m">${ligne(res(r), `${AT[x.at].nom}`, `${enumerer(Object.entries(x.m).map(([k, v]) => compte(k, v * f)))} : ${compte(r, sortie(r, m) * f)}, ${duree(heures(r) * f)}`, geste(`En faire ${sortie(r, m) * f}`, `source/${r}`, `En faire d’avance : ${N[r][0]}`, () => { commander(r, f, d && d.ok ? d : null); }, { clair: true, inactif: encore(r) < f }))}</div>`;
}
/** Version B : les pièces de l'ouvrage, en retrait dessous. */
function sesPieces(id, n) {
  const l = Object.entries(REC[id].m).filter(([r]) => REC[r]?.piece);
  if (!l.length) return '';
  return `<div class="pieces-m"><p class="sous-atelier"><b>Ses pièces</b>, faites d’abord s’il en manque</p>${l.map(([r, q]) => { const f = Math.max(1, q * n - a(r)), manque = a(r) < q * n; return ligne(res(r), `${N[r][0]}`, `${manque ? `${a(r)} sur ${q * n}` : `Tu en as ${a(r)}`}, ${REC[r].at === REC[id].at ? '' : 'à l’enclume, '}${duree(REC[r].h)} chaque`, geste(manque && f > 1 ? `En faire ${f}` : 'En faire 1', `piece/${r}`, `En faire d’avance : ${N[r][0]}`, () => commander(r, f, null), { clair: true, inactif: encore(r) < f })); }).join('')}</div>`;
}
function chose(id, seule) {
  const x = REC[id], ouverte = seule || U.ouvert === id, d = dabord(id, 1);
  const [b, q] = ouverte ? ['', ''] : acte(id, 1, d, `commander/${id}`, false);
  const sous = !ouverte && d && d.ok ? (ver('B') ? `Avec ses pièces : ${duree(d.temps + heures(id))}` : phraseDabord(d)) : '';
  const pale = d && !(ver('B') && d.ok) && !ouverte;
  return `<div class="ligne-r${pale ? ' pale-atelier' : ''}"><img class="${x.meuble ? 'vignette' : 'image-res'}" alt="" src="${imgDe(id)}"><button type="button" class="nom-atelier" ${cle(`chose/${id}`, () => { if (seule) return; U.ouvert = U.ouvert === id ? null : id; U.combien = 1; U.parle = null; U.choisi = null; U.oui = null; voir = '.detail-atelier'; })}${seule ? '' : ` aria-expanded="${ouverte}"`}><b>${nb(esc(nomDe(id)))}</b>${mats(x.m, duree(heures(id)))}${sous ? `<span class="doux">${nb(sous)}</span>` : ''}</button>${b}</div>${q}${ouverte ? detail(id) : ''}`;
}
const cadre = (s, c = '') => `<div class="cadre-r ${c}">${s}</div>`;
const fois = (x) => `${nomDe(x.id)}${x.fois > 1 ? `, ${x.fois} fois` : ''}`;
const imgO = (id) => `<img class="${REC[id].meuble ? 'vignette' : 'image-res'}" alt="" src="${imgDe(id)}">`;
function enCours(at) {
  const c = S.cours[at], l = S.file.filter((x) => x.at === at), total = l.reduce((n, x) => n + x.fois, 0);
  if (!c && !l.length) return '';
  let s = '';
  if (c) {
    const la = U.ouvrage === c.k, m = main(at, c.pour);
    s += `<div class="ligne-r">${imgO(c.id)}<button type="button" class="nom-atelier" ${cle('ouvrage/cours', () => { U.ouvrage = la ? null : c.k; })} aria-expanded="${la}"><b>${nb(esc(fois(c)))}</b><span class="doux">${nb(`Encore ${duree(c.reste)}, par ${m?.id === 'toi' ? 'toi' : m?.nom ?? 'quelqu’un'}${c.afin ? `, pour : ${petit(c.afin)}` : ''}`)}</span>${jauge(1 - c.reste / c.total)}</button></div>`;
    if (la) s += `<div class="petits-atelier">${geste(c.presse ? 'Prioritaire' : 'Priorité', 'cours/priorite', 'Mettre en priorité', () => { c.presse = !c.presse; dire(c.presse ? 'Ce sera fait avant les autres travaux.' : 'Ce n’est plus une priorité.'); }, { clair: true })}${geste('Y renoncer', 'cours/annuler', 'Y renoncer : ce qui est dedans revient à terre', () => { for (const [r, q] of Object.entries(REC[c.id].m)) S.st[r] = (S.st[r] ?? 0) + q; S.cours[at] = null; U.ouvrage = null; lancer(); dire('C’est arrêté : les matières sont à terre, à côté.'); }, { clair: true })}</div>`;
  }
  if (l.length) {
    const la = U.suite || !c;
    s += `<button type="button" class="rangee-r" ${cle('rangee/suite', () => { U.suite = !U.suite; })} aria-expanded="${la}"><b>${c ? 'Ensuite' : 'En attente'}</b><span>${total}</span></button>`;
    if (la) s += `<div class="dedans-std">${l.map((x, i) => { const o = U.ouvrage === x.k; return `<div class="ligne-r">${imgO(x.id)}<button type="button" class="nom-atelier" ${cle(`suite/${x.k}`, () => { U.ouvrage = o ? null : x.k; })} aria-expanded="${o}"><b>${nb(esc(fois(x)))}</b><span class="doux">${nb(`${attente(x)}${x.afin ? `, pour : ${petit(x.afin)}` : ''}`)}</span></button></div>${o ? `<div class="petits-atelier">${geste('Plus tôt', `suite/${x.k}/tot`, 'Faire plus tôt', () => { const j = S.file.indexOf(x), k = S.file.indexOf(l[i - 1]); [S.file[j], S.file[k]] = [S.file[k], S.file[j]]; dire('Ce sera fait plus tôt.'); }, { clair: true, inactif: i < 1 })}${geste('Oublier', `suite/${x.k}/oublier`, 'Oublier', () => { S.file.splice(S.file.indexOf(x), 1); U.ouvrage = null; lancer(); dire('C’est oublié.'); }, { clair: true })}</div>` : ''}`; }).join('')}</div>`;
  }
  return cadre(s, 'rangees-r');
}
function sansLui(at) {
  if (homme(at)) return '';
  const { un, de, met, oblige } = AT[at];
  const avis = S.avis[met] !== undefined;
  const debut = cfg.cas === 'debut';
  return cadre(`<div class="ligne-r"><span class="nul-atelier">${COQUE.icones.moi}</span><p><b>${avis ? 'L’avis est cloué' : oblige ? `Pas ${de} chez toi` : `${maj(un)} ferait mieux`}</b><span class="doux">${nb(avis ? `${maj(un)} viendra` : debut ? 'Pose un babillard pour en faire venir un' : oblige ? 'Cloue un avis au babillard pour le faire venir' : at === 'chevalet' ? '4 planches au lieu de 3, et plus vite' : '12 poignées au lieu de 9, et plus vite')}</span></p>${avis ? geste('Retirer', 'avis/retirer', 'Retirer cet avis', () => { delete S.avis[met]; dire('L’avis sera retiré.'); }, { clair: true }) : debut ? geste('Poser', 'avis/poser', 'Poser un babillard', () => dire('Construire s’ouvrirait sur le babillard.'), { clair: !oblige }) : geste('Clouer', 'avis/clouer', `Clouer un avis au babillard : on cherche ${un}`, () => { S.avis[met] = 10; dire('L’avis est au babillard. Passe dix heures : il viendra.'); }, { clair: !oblige })}</div>`);
}
function fenetreAtelier(at) {
  const m = main(at), ids = Object.keys(REC).filter((id) => REC[id].at === at && REC[id].sec);
  const occupe = S.cours[at] || S.file.some((x) => x.at === at);
  const dit = !m ? 'Personne n’y travaille' : m.id === 'toi' ? `Toi, à défaut d’${AT[at].un}` : `${m.nom}, ${AT[at].qui[1]}${occupe ? '' : ', attend tes ordres'}`;
  const secs = [...new Set(ids.map((id) => REC[id].sec))];
  const vues = ver('B') ? secs.filter((s) => !ids.some((id) => REC[id].sec === s && REC[id].piece)) : secs;
  let corps = sansLui(at) + enCours(at) + vues.map((s) => { const l = ids.filter((id) => REC[id].sec === s); return `<section><h2>${s}</h2>${cadre(l.map((id) => chose(id, ids.length === 1)).join(''))}</section>`; }).join('');
  if (ver('B')) {
    const p = ids.filter((id) => REC[id].piece);
    if (p.length) corps += `<div style="height:8px"></div>${cadre(`<button type="button" class="rangee-r" ${cle('rangee/pieces', () => { U.pieces = !U.pieces; voir = '.dedans-pieces'; })} aria-expanded="${U.pieces}"><b>Pièces d’avance</b><span>${p.reduce((n, id) => n + a(id), 0)}</span></button>${U.pieces ? `<div class="dedans-std dedans-pieces">${p.map((id) => chose(id)).join('')}</div>` : ''}`, 'rangees-r')}`;
    if (at === 'menuisier') corps += '<p class="sous-atelier">Les meubles simples se bâtissent à leur place, comme aujourd’hui.</p>';
  }
  corps += `<div class="pied-atelier">${geste('Aller', 'aller', 'Aller à côté', () => dire('Il y va.'), { clair: true })}${geste('Modifier', 'modifier', 'Modifier : ouvrir Construire', () => dire('Construire s’ouvrirait ici.'), { clair: true })}</div>`;
  return `<section class="tiroir"><div class="tete"><span class="prise"></span></div><div class="place" data-sens="y"><div class="atelier std-r hors-r"><header class="tete-atelier">${portrait(at)}<div><h2>${AT[at].nom}</h2><p>${nb(dit)}</p></div></header><div class="corps-atelier">${corps}</div></div></div></section>`;
}
// ───────── Les petits menus d'aujourd'hui (relevés dans le jeu) ─────────
function menu(titre, dits, crans, gestes, cases = '', note = '') {
  const t = 33 + 16 * dits.length, st = cases ? (note ? 132 : 100) : 0, hc = cases ? 44 : 44, hh = crans.length * hc;
  const total = t + st + hh + 52 + 2;
  return `<div class="roulette" role="group" aria-label="${esc(titre)}" style="left:62px;top:252px;width:236px;height:${total}px"><div class="tete-roulette" style="height:${t}px"><div class="boutons-crans"></div><div class="mots-tete"><b>${titre}</b><div class="dits-crans">${dits.map((d) => `<span>${nb(d)}</span>`).join('')}</div></div><div class="boutons-crans"></div></div>${cases ? `<div class="sous-tete" style="height:${st}px"><div class="cases-crans">${cases}</div>${note ? `<p>${nb(note)}</p>` : ''}</div>` : ''}<div class="fenetre-crans" style="height:${hh}px"><div class="crans" role="menu">${crans.map(([ic, nom, sous, f], i) => `<button type="button" class="cran action-cran${i ? '' : ' vise'}" role="menuitem" style="height:${hc}px" ${cle(`cran/${i}`, f)}>${ic}<span class="mots-cran"><b>${nb(nom)}</b>${sous ? `<span class="sous-cran">${nb(sous)}</span>` : ''}</span></button>`).join('')}</div></div><div class="gestes-crans" style="height:52px">${gestes.map(([ic, nom, f]) => `<button type="button" class="cran geste-cran" ${cle(`geste/${nom}`, f)}>${ic}<b>${nom}</b></button>`).join('')}</div></div>`;
}
const I = COQUE.icones;
const aller = [I.ici, 'Aller', () => dire('Il y va.')], modifier = [I['+modifier'], 'Modifier', () => dire('Construire s’ouvrirait ici.')];
function menuPlanches() {
  const scier = (f) => () => { if (a('bois') < 2) return dire('Il faut deux bûches pour scier des planches : abats un arbre.'); S.st.bois -= 2; S.scie.push({ fois: f, reste: 3 }); dire('C’est noté : il va scier.'); };
  const n = S.scie.reduce((k, x) => k + x.fois, 0);
  return menu('Chevalet de sciage', [n ? `Scie des planches, encore ${n * 3}` : '3 planches dans 2 bûches, 3 h', `Tu as ${a('planches')} planches, ${a('bois')} bûches`], [[I['scier-3'], '3 planches', '2 bûches, 3 h', scier(1)], [I['scier-6'], '6 planches', '4 bûches, 6 h', scier(2)], [I['scier-12'], '12 planches', '8 bûches, 12 h', scier(4)], [I['scier-tout'], 'Tant qu’il y a du bois', 'Sauf le bois de ton feu', scier(Math.max(1, Math.floor(a('bois') / 2) - 2))]], [modifier]);
}
const menuPierre = () => menu('Pierre, à terre', [compte('pierre', a('pierre'))], [[res('pierre'), 'Ranger', 'Il le porte dans une réserve', () => dire('Il va le ranger.')], [I['scier-tout'], 'Tout ranger', 'Le plus proche d’abord', () => dire('Il range tout, le plus proche d’abord.')]], [aller]);
const COMMODE = { planches: 30, clous: 5, cuivre: 3, argent: 1, cire: 3 };
function menuCommode() {
  const c = S.chantier, manque = Object.entries(COMMODE).filter(([r, q]) => !c.mis && a(r) < q).map(([r]) => petit(N[r][0])), la = S.gens.has('menuisier');
  const cases = Object.entries(COMMODE).map(([r, q]) => `<span class="${!c.mis && a(r) < q ? 'manque' : ''}" role="img" aria-label="${esc(`${N[r][0]} : ${c.mis ? q : 0} sur ${q}`)}">${res(r)}<b>${c.mis ? q : 0}<small> / ${q}</small></b><span class="jauge-recolte"><i style="width:${c.mis ? 100 : 0}%"></i></span></span>`).join('');
  const note = !la ? 'Il faut un ébéniste pour cet ouvrage.' : manque.length ? `Il manque : ${enumerer(manque)}.` : '';
  return menu('Commode', [`Fabrication, ${Math.floor(c.part * 100)} %`], [[I.batir, 'Y travailler', '', () => { if (c.mis) return dire('Colin y travaille déjà.'); if (!la) return dire('Il faut un ébéniste pour cet ouvrage.'); if (manque.length) return dire(`Il manque : ${enumerer(manque)}.`); for (const [r, q] of Object.entries(COMMODE)) S.st[r] -= q; c.mis = true; dire('Colin apporte ce qu’il faut, puis il fabrique : 14 jours.'); }], [I.priorite, c.presse ? 'En priorité' : 'Priorité', '', () => { c.presse = !c.presse; dire(c.presse ? 'Ce sera fait en premier.' : 'Ce n’est plus une priorité.'); }], [I.abandonner, 'Abandonner', '', () => { if (c.mis) for (const [r, q] of Object.entries(COMMODE)) S.st[r] += q; S.chantier = { part: 0, mis: false }; dire('Chantier abandonné. Annuler le fait revenir.'); }]], [aller, modifier], cases, note);
}

// ───────── Réserves ─────────
function reserves() {
  const groupes = [['Matières', 0], ['Matériaux', 1], ...(ver('A') ? [['Montures', 4]] : ver('B') ? [['Pièces d’atelier', 4]] : []), ['À manger', 2], ['Biens et outils', 3]];
  const une = (r) => { const la = U.caseR === r; const fait = REC[r]; return `<button type="button" class="case-std" ${cle(`reserve/${r}`, () => { U.caseR = la ? null : r; })} aria-expanded="${la}">${res(r)}<span><b>${a(r)}</b><em>${N[r][0]}</em></span></button>${la ? `<div class="cadre-r detail-std">${ligne(res(r), N[r][4] === 0 ? 'À terre, près de la maison' : 'Coffre, Maison 1', compte(r, a(r)), geste('Voir', `voir/${r}`, 'Voir sur la carte', () => { U.page = null; }, { clair: true }))}${fait ? `<div class="ligne-r"><p><b>Toujours en garder</b><span class="doux">${nb(`Fait ${/^[ÉE]/.test(AT[fait.at].nom) ? 'à l’' : 'au '}${petit(AT[fait.at].nom)}`).replace('À l’à', 'À l’')}</span></p>${compteurGarde(r, `garderR/${r}`)}</div>` : ''}</div>` : ''}`; };
  const bloc = ([t, g]) => { const l = Object.keys(N).filter((r) => N[r][4] === g && a(r) > 0); return l.length ? `<section><h2>${t}</h2><div class="cases-std">${l.map(une).join('')}</div></section>` : ''; };
  const mb = Object.entries(S.meubles);
  return `<div class="plein royaume">${COQUE.royaume_tete}${COQUE.onglets}<div class="contenu" id="royaume-ecran"><div><button class="nom-page-r" type="button" ${cle('nom-page', () => dire('Pas dans cette maquette.'))}><b>Réserves</b>${I.chevron}</button><div class="std-r reserves-r">${groupes.map(bloc).join('')}${mb.length ? `<section><h2>Meubles à placer</h2>${cadre(mb.map(([id, n]) => ligne(`<img class="vignette" alt="" style="width:28px;height:28px" src="${imgDe(id)}">`, `${nomDe(id)}${n > 1 ? `, ${n}` : ''}`, 'En réserve', geste('Placer', `placer/${id}`, `Placer : ${nomDe(id)}`, () => dire('Construire s’ouvrirait, le meuble en main.')))).join(''))}</section>` : ''}</div></div></div></div>`;
}

// ───────── L'écran entier ─────────
let voir = null, monte = false;
const haut = () => { monte = true; };
const LIEUX = { bijoux: ['orfevre', 'Établi d’orfèvre', 10], meubles: ['commode', 'Établi de menuisier', 12], planches: ['chevalet', '', 1], pierre: ['pierre', '', 1], forge: ['enclume', 'Enclume', 6] };
function ouvrage() {
  const { lieu, cas } = cfg;
  if (cas === 'debut' && !['planches', 'pierre'].includes(lieu)) return { fond: 'chevalet', vide: lieu === 'meubles' ? 'Pas encore de beaux meubles : les premiers viennent au niveau 12.' : `Pas encore d’${petit(LIEUX[lieu][1])} : ${lieu === 'forge' ? 'elle' : 'il'} vient au niveau ${LIEUX[lieu][2]}.` };
  if (lieu === 'bijoux') return { fond: 'orfevre', html: () => fenetreAtelier('orfevre') };
  if (lieu === 'forge') return { fond: 'enclume', html: () => fenetreAtelier('enclume') };
  if (lieu === 'meubles') return ver('B') ? { fond: 'menuisier', html: () => fenetreAtelier('menuisier') } : { fond: 'commode', menu: true, html: menuCommode };
  if (lieu === 'planches') return ver('C') ? { fond: 'chevalet', html: () => fenetreAtelier('chevalet') } : { fond: 'chevalet', menu: true, html: menuPlanches };
  return ver('C') ? { fond: 'pierre', html: () => fenetreAtelier('taille') } : { fond: 'pierre', menu: true, html: menuPierre };
}
function peindre() {
  const o = ouvrage(), ouvert = U.fenetre && !U.page && !!o.html, tiroir = ouvert && !o.menu;
  const pos = $('.tiroir .place')?.scrollTop ?? 0, pr = $('.contenu')?.scrollTop ?? 0, foyer = document.activeElement?.dataset?.cle;
  A.clear();
  const jeu = $('#jeu');
  if (tiroir) jeu.dataset.tiroir = 'atelier'; else delete jeu.dataset.tiroir;
  $('#fond').src = FONDS[o.fond];
  $('#dessus').innerHTML = `<button type="button" class="toucher-m" ${cle('carte', () => { U.fenetre = false; })} aria-label="La carte"></button>${o.html ? `<button type="button" class="lieu-m" ${cle('lieu', () => { U.fenetre = true; })} aria-label="Toucher ${esc(o.menu ? 'ici' : 'l’atelier')}"></button>` : ''}`;
  $('#bas').innerHTML = `${tiroir ? o.html() : ''}${COQUE.outils}`;
  $('#menu').innerHTML = ouvert && o.menu ? o.html() : '';
  $('#page').innerHTML = U.page ? reserves() : '';
  for (const [id, n] of [['bois', a('bois')], ['pierre', a('pierre')]]) { const e = $(`.bande-res [data-id="${id}"] .nombre`); if (e) e.textContent = n; }
  const hh = `${Math.floor(S.heure)} h ${S.heure % 1 ? '30' : '00'}`;
  $('.moment > span').textContent = hh; $('.moment .date').textContent = `Été ${S.jour}, an 1`;
  const dr = document.querySelectorAll('.date-royaume > span'); if (dr.length) { dr[0].textContent = `Été ${S.jour}, an 1`; dr[1].textContent = hh; }
  if (o.vide) bulle(o.vide, true); else if (B.fixe) bulle(null);
  const place = $('.tiroir .place');
  if (place) {
    place.scrollTop = monte ? 0 : pos;
    const v = voir && $(voir);
    if (v) { const x = v.getBoundingClientRect(), y = place.getBoundingClientRect(); if (x.bottom > y.bottom) place.scrollTop += Math.min(x.bottom - y.bottom + 8, Math.max(0, x.top - y.top - 116)); }
  }
  const c = $('.contenu'); if (c) c.scrollTop = pr;
  voir = null; monte = false;
  if (foyer) [...document.querySelectorAll('[data-cle]')].find((x) => x.dataset.cle === foyer)?.focus({ preventScroll: true });
}
const B = { fixe: false, t: 0 };
function bulle(texte, fixe = false) { clearTimeout(B.t); const b = $('#bulle'); b.hidden = !texte; b.textContent = texte ? nb(texte) : ''; B.fixe = fixe; if (texte && !fixe) B.t = setTimeout(() => { b.hidden = true; if (S && ouvrage().vide) peindre(); }, 3600); }
const dire = (t) => { bulle(t); };
document.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b || b.disabled) return;
  const c = b.dataset.cle;
  if (c !== undefined && A.has(c)) { if (U.oui && c !== U.oui && c !== `oui/${U.oui}`) U.oui = null; A.get(c)(); return peindre(); }
  if (b.closest('.outils')) { const q = b.dataset.commande; if (q === 'royaume') { U.page = 'reserves'; return peindre(); } if (q === 'outil.agir') { U.fenetre = true; return peindre(); } return dire('Pas dans cette maquette.'); }
  if (b.matches('.retour') || (b.closest('.onglets') && b.getAttribute('aria-pressed') === 'true')) { U.page = null; return peindre(); }
  if (b.matches('.bande-res')) { U.page = 'reserves'; return peindre(); }
  dire('Pas dans cette maquette.');
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { if (U.page) U.page = null; else U.fenetre = false; peindre(); } });
document.body.innerHTML = `<div id="jeu" data-outil="agir" style="--clavier:0px;--sous-consigne:0px;--sous-rangee:94px;--tiroir-max:470px;--vignette-cote:86px;--cote:0px"><img id="fond" alt=""><div id="dessus"></div>${COQUE.haut}<div class="rangee-vie">${COQUE.vie}</div>${COQUE.carte}<div class="bas" id="bas"></div><div id="menu"></div><div id="page"></div><p class="bulle-m" id="bulle" role="status" hidden></p></div>`;
addEventListener('message', (e) => {
  const d = e.data;
  if (!d || typeof d !== 'object') return;
  if (d.cfg) { cfg = d.cfg; depart(); haut(); if (U.ouvert) voir = '.detail-atelier'; peindre(); }
  if (d.heures) { passer(d.heures); peindre(); }
});
window.ETAT = () => ({ S, U, cfg, REC });
parent.postMessage({ pret: window.DONNEES.cote }, '*');
