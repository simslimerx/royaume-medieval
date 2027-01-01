'use strict';
/* Un téléphone de la maquette : l'établi d'orfèvre, avec les mêmes éléments et les mêmes mots que le jeu en ligne (`tiroirs/atelier.ts`).
   Tout se passe ici : réserves, file, temps. Rien n'est lu ni envoyé ailleurs. */
const { IMG, COQUE, FOND } = window.DONNEES, NEUF = window.COTE === 'apres';
const $ = (q) => document.querySelector(q), nb = (s) => s.replace(/ ([:?!;»])/g, '\u00a0$1').replace(/(\d) /g, '$1\u00a0');
const petit = (s) => s.charAt(0).toLowerCase() + s.slice(1);
// nom, un, plusieurs, pièces
const R = {
  cuivre: ['Cuivre', 'barre de cuivre', 'barres de cuivre', 12], argent: ['Argent', 'barre d’argent', 'barres d’argent', 45], or: ['Or', 'pépite d’or', 'pépites d’or', 120],
  lapis_lazuli: ['Lapis-lazuli', 'pierre de lapis-lazuli', 'pierres de lapis-lazuli', 90], emeraude: ['Émeraude', 'émeraude', 'émeraudes', 180], diamant: ['Diamant', 'diamant', 'diamants', 350],
  lapis_brut: ['Lapis-lazuli brut', 'lapis brut', 'lapis bruts', 15], emeraude_brute: ['Émeraude brute', 'émeraude brute', 'émeraudes brutes', 15], diamant_brut: ['Diamant brut', 'diamant brut', 'diamants bruts', 15],
  x_cercle_ag: ['Cercle d’argent', 'cercle d’argent', 'cercles d’argent', 90], x_monture: ['Monture d’anneau', 'monture d’anneau', 'montures d’anneau', 120], x_chaine: ['Chaîne d’or', 'chaîne d’or', 'chaînes d’or', 120], x_cercle: ['Cercle d’or', 'cercle d’or', 'cercles d’or', 120],
};
const NOMS = { cercle: ['Cercle d’or', 'cercle d’or', 'cercles d’or'], jonc: ['Jonc d’or', 'jonc d’or', 'joncs d’or'], bandeau: ['Bandeau d’or', 'bandeau d’or', 'bandeaux d’or'] };
// Niveau où la ligne paraît (celui de l'objet, moins trois), section, matières d'aujourd'hui, heures ; puis avec les pièces.
const b = (n, sec, nom, m, h, m2, h2) => ({ n, sec, nom, m, h, m2, h2 });
const BIJOUX = {
  bijoux_diamant: b(27, 'Tête', 'Diadème au diamant', { or: 1, diamant: 1 }, 50, { x_cercle: 1, diamant: 1 }, 42), bijoux_diademe_lapis: b(19, 'Tête', 'Diadème au lapis-lazuli', { argent: 2, lapis_lazuli: 1 }, 25, { x_cercle_ag: 1, lapis_lazuli: 1 }, 17), bijoux_couronne: b(26, 'Tête', 'Couronne à l’émeraude', { or: 3, emeraude: 2 }, 60, { x_cercle: 3, emeraude: 2 }, 36),
  bijoux_collier_argent: b(16, 'Cou', 'Collier d’argent', { argent: 3 }, 20), bijoux_emeraude: b(25, 'Cou', 'Collier à l’émeraude', { or: 1, emeraude: 1 }, 30, { x_chaine: 1, emeraude: 1 }, 20), bijoux_collier_lapis: b(22, 'Cou', 'Collier de lapis-lazuli', { or: 2, lapis_lazuli: 2 }, 30, { x_chaine: 2, lapis_lazuli: 2 }, 10),
  bijoux_bracelet_cuivre: b(9, 'Poignet', 'Bracelet de cuivre', { cuivre: 2 }, 10), bijoux_bracelet_argent: b(15, 'Poignet', 'Bracelet d’argent', { argent: 2 }, 15), bijoux_bracelet_or: b(18, 'Poignet', 'Bracelet d’or', { or: 2 }, 20), bijoux_bracelet_emeraude: b(24, 'Poignet', 'Bracelet à l’émeraude', { or: 2, emeraude: 1 }, 30, { x_cercle: 2, emeraude: 1 }, 14),
  bijoux_anneau_cuivre: b(7, 'Doigt', 'Anneau de cuivre', { cuivre: 1 }, 5), bijoux_argent: b(15, 'Doigt', 'Anneau d’argent', { argent: 1 }, 10), bijoux_anneau_or: b(17, 'Doigt', 'Anneau d’or', { or: 1 }, 10), bijoux: b(20, 'Doigt', 'Anneau au lapis-lazuli', { or: 1, lapis_lazuli: 1 }, 20, { x_monture: 1, lapis_lazuli: 1 }, 12),
};
const PIECES = {
  x_cercle_ag: b(19, 'Montures', '', { argent: 2 }, 8), x_monture: b(20, 'Montures', '', { or: 1 }, 8), x_chaine: b(22, 'Montures', '', { or: 1 }, 10), x_cercle: b(24, 'Montures', '', { or: 1 }, 8),
  lapis_lazuli: b(19, 'Pierres à tailler', '', { lapis_brut: 6 }, 4), emeraude: b(19, 'Pierres à tailler', '', { emeraude_brute: 12 }, 4), diamant: b(20, 'Pierres à tailler', '', { diamant_brut: 23 }, 4),
};
const SECTIONS = ['Tête', 'Cou', 'Poignet', 'Doigt', 'Montures', 'Pierres à tailler'], PAR = 9;
let cfg = { niv: 24, cas: 'tout', v: 'un', cercle: 'oui', nom: 'cercle', vise: 'bijou' }, REC, S, U, A = {};
const VISE = { 19: 'bijoux_diademe_lapis', 20: 'bijoux', 22: 'bijoux_collier_lapis', 24: 'bijoux_bracelet_emeraude', 27: 'bijoux_couronne' };
const nomDe = (id) => REC[id]?.nom || R[id][0], a = (r) => S.st[r] ?? 0;
const compte = (r, n) => `${n} ${R[r] ? R[r][n > 1 ? 2 : 1] : petit(nomDe(r))}`;
const enumerer = (l) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} et ${l.at(-1)}`);
const duree = (h) => { if (h < 20) return `${Math.ceil(h)} h`; const d = Math.max(2, Math.round(h / 5)), j = d >> 1; return `${j === 1 ? 'un jour' : `${j} jours`}${d % 2 ? ' et demi' : ''}`; };
const valeur = (m, n) => Object.entries(m).reduce((v, [r, q]) => v + R[r][3] * q, 0) * n;

function depart() {
  R.x_cercle.splice(0, 3, ...NOMS[cfg.nom]);
  const trait = (x) => !NEUF || !x.m2 || (cfg.cercle === 'non' && x.m2.x_cercle);
  REC = Object.fromEntries(Object.entries(BIJOUX).filter(([, x]) => x.n <= cfg.niv).map(([id, x]) => [id, trait(x) ? x : { ...x, m: x.m2, h: x.h2 }]));
  if (NEUF) for (const [id, x] of Object.entries(PIECES)) if (!(id === 'x_cercle' && cfg.cercle === 'non') && (x.n <= cfg.niv || (cfg.v === 'toutes' && x.sec === 'Montures'))) REC[id] = { ...x, piece: true };
  const st = { cuivre: 4, argent: 10, or: 12, lapis_lazuli: 4, emeraude: 4, diamant: 2, lapis_brut: 12, emeraude_brute: 24, diamant_brut: 46 };
  if (cfg.cas === 'rien') Object.assign(st, { lapis_lazuli: 0, emeraude: 0, diamant: 0 });
  // Les mêmes matières des deux côtés : à droite, une part de l'or est déjà en montures.
  if (cfg.cas === 'tout') for (const [r, n] of [['x_cercle_ag', 1], ['x_monture', 1], ['x_chaine', 2], ['x_cercle', 3]]) if (REC[r]) { for (const [k, q] of Object.entries(REC[r].m)) st[k] -= q * n; st[r] = n; }
  S = { st, file: [], cours: null, garde: {}, h: 10, n: 0 };
  U = { ouvert: null, n: 1, oui: null, suite: false, ouvrage: null };
}
/** Ce qui manque, et que l'établi sait faire. `ok` : tout le reste est là. Null : rien ne manque. */
function dabord(id, n) {
  const m = Object.entries(REC[id].m).filter(([r, q]) => a(r) < q * n).map(([r, q]) => [r, q * n - a(r)]);
  if (!m.length) return null;
  const st = { ...S.st };
  let ok = NEUF;
  for (const [r, q] of Object.entries(REC[id].m)) if (!m.some(([x]) => x === r)) st[r] -= q * n;
  for (const [r, q] of m) { if (!REC[r] || q > PAR) { ok = false; continue; } for (const [k, x] of Object.entries(REC[r].m)) if ((st[k] = (st[k] ?? 0) - x * q) < 0) ok = false; }
  return { ok, l: m, h: m.reduce((t, [r, q]) => t + (REC[r]?.h ?? 0) * q, 0), v: m.reduce((t, [r, q]) => t + (REC[r] ? valeur(REC[r].m, q) : 0), 0) };
}
const foisDe = (id) => [S.cours, ...S.file].reduce((t, x) => t + (x?.id === id ? x.fois : 0), 0);
/** Neuf de chaque au plus, et neuf pièces à la fois : sans chaîne d'avance, quatre colliers. */
function max(id) { let n = PAR - foisDe(id); while (n > 1 && NEUF && Object.entries(REC[id].m).some(([r, q]) => REC[r]?.piece && q * n - a(r) > PAR)) n--; return Math.max(1, n); }
function commander(id, n, d) {
  const l = d ? [...d.l, [id, n]] : [[id, n]];
  if (l.some(([r, q]) => foisDe(r) + q > PAR)) return dire('Neuf de chaque, au plus.');
  if (S.file.length + l.length > PAR) return dire('La file est pleine : neuf lignes au plus.');
  const avant = [];
  for (const [r, q] of l) { const x = { k: ++S.n, id: r, fois: q, ...(r !== id ? { afin: nomDe(id) } : { apres: avant.slice() }) }; if (r !== id) avant.push(x.k); S.file.push(x); }
  const libre = !S.cours;
  avancer();
  dire(d ? `C’est noté : d’abord ${enumerer(d.l.map(([r]) => petit(nomDe(r))))}, puis ${petit(nomDe(id))}.` : libre && S.cours?.id === id ? `Aubin s’y met${n > 1 ? `, ${n} fois` : ''}.` : S.file.some((x) => x.id === id && attente(x).startsWith('Attend')) ? 'C’est noté : il attendra ce qui manque.' : 'C’est ajouté à la suite.');
}
function attente(x) {
  const y = [S.cours, ...S.file].find((z) => z && x.apres?.includes(z.k));
  if (y) return `Après : ${petit(nomDe(y.id))}`;
  const m = Object.entries(REC[x.id].m).filter(([r, q]) => a(r) < q).map(([r]) => petit(R[r][0]));
  return m.length ? `Attend : ${enumerer(m)}` : 'À son tour';
}
function avancer() {
  if (S.cours) return;
  const i = S.file.findIndex((x) => attente(x) === 'À son tour');
  if (i < 0) return;
  const [x] = S.file.splice(i, 1);
  for (const [r, q] of Object.entries(REC[x.id].m)) S.st[r] -= q;
  S.cours = { ...x, reste: REC[x.id].h };
}
function passer(h) {
  const faits = {};
  S.h = (S.h + h) % 24;
  for (let t = h; t > 0; t--) {
    avancer();
    if (!S.cours) for (const [r, n] of Object.entries(S.garde)) if (!S.cours && a(r) < n) { const m = Object.entries(REC[r].m).find(([k, q]) => a(k) < q); const fait = m && REC[m[0]] && Object.entries(REC[m[0]].m).every(([k, q]) => a(k) >= q) ? m[0] : m ? null : r; if (fait) { S.file.push({ k: ++S.n, id: fait, fois: 1 }); avancer(); } }
    const c = S.cours;
    if (!c || --c.reste > 0) continue;
    S.st[c.id] = a(c.id) + 1; faits[c.id] = (faits[c.id] ?? 0) + 1; S.cours = null;
    if (c.fois > 1) { const { reste: _r, ...x } = c; S.file.unshift({ ...x, fois: c.fois - 1 }); }
  }
  avancer();
  const l = Object.entries(faits);
  dire(l.length ? `Fini : ${enumerer(l.map(([r, q]) => (R[r] ? compte(r, q) : `${q} ${petit(nomDe(r))}`)))}.` : S.cours ? 'Aubin travaille.' : 'Rien en cours.');
}

// ───────── Dessiner ─────────
const cle = (c, f) => { A[c] = f; return `data-cle="${c}"`; };
const img = (r) => `<img class="image-res" alt="" src="${IMG[r]}">`;
const ic = (i, c = 'idee-atelier') => `<span class="${c}" data-idee="${i}">${COQUE.icones[i]}</span>`;
const geste = (t, c, f, { clair, tout, non, dit = t } = {}) => `<button type="button" class="geste-r${clair ? ' clair' : ''}${tout ? ' tout' : ''}" ${cle(c, f)} aria-label="${dit}"${non ? ' disabled' : ''}>${t}</button>`;
const compteur = (c, nom, n, moins, plus) => `<div class="compteur-std"><button type="button" ${cle(`${c}/-`, moins)} aria-label="${nom} : moins"${moins ? '' : ' disabled'}>−</button><b>${n}</b><button type="button" ${cle(`${c}/+`, plus)} aria-label="${nom} : plus"${plus ? '' : ' disabled'}>+</button></div>`;
const chiffre = (r, q) => (a(r) >= q ? `×${q}` : `${a(r)}<small>\u00a0/\u00a0${q}</small>`);
const infos = (t) => `<span class="infos-atelier"><span>${ic('duree')}${nb(t)}</span><span>${ic('artisan')}Aubin</span></span>`;
const donne = (id, c) => `<span class="donne-atelier" role="img" aria-label="1 ${petit(nomDe(id))}">${img(id)}<b>×1</b></span>`;
const phrase = (d) => `Il faut ${enumerer(d.l.map(([r, q]) => compte(r, q)))} : ${d.l.length > 1 || d.l[0][1] > 1 ? 'les' : /^(monture|chaîne|pierre|émeraude)/.test(R[d.l[0][0]][1]) ? 'la' : 'le'} faire d’abord`;
/** Le bouton, et la question « Oui » dès cent pièces. */
function acte(id, n, d, ouvert) {
  const suite = d?.ok, v = valeur(REC[id].m, n), c = `commander${ouvert ? '-n' : ''}/${id}`;
  const quoi = suite ? (d.l.length > 1 ? 'le tout' : 'les deux') : '';
  const texte = suite ? (ouvert ? `Commander ${quoi}` : quoi.replace('l', 'L')) : ouvert && n > 1 ? `Commander ${n}` : 'Commander';
  const faire = () => { U.oui = null; commander(id, n, suite ? d : null); U.n = 1; if (suite) { U.ouvert = null; U.suite = true; U.haut = true; } };
  const q = U.oui === c ? `<div class="ligne-r question-std"><div class="texte-r"><p><b>${suite ? `Commander ${quoi} ?` : n > 1 ? `Commander ${n} fois ?` : 'Commander ?'}</b><span class="doux">Pour ${v} pièces de matières</span></p></div>${geste('Oui', `oui/${c}`, faire)}</div>` : '';
  return [geste(texte, c, v >= 100 ? () => { U.oui = U.oui === c ? null : c; } : faire, { clair: !!d && !suite, tout: ouvert, non: foisDe(id) + n > PAR, dit: `${texte} : ${nomDe(id)}` }), nb(q)];
}
const D_OU = { or: 'fonds d’abord du minerai d’or', argent: 'fonds d’abord du minerai d’argent', cuivre: 'fonds d’abord du minerai de cuivre', lapis_lazuli: 'taille six lapis bruts', emeraude: 'taille douze émeraudes brutes', diamant: 'taille vingt-trois diamants bruts', lapis_brut: 'un mineur en trouve sous la montagne', emeraude_brute: 'un mineur en trouve sous la montagne', diamant_brut: 'un mineur en trouve sous la montagne' };
function detail(id) {
  const x = REC[id], n = U.n, d = dabord(id, n), m = max(id), [bt, q] = acte(id, n, d, true);
  const limite = n >= m && m < PAR - foisDe(id) ? Object.keys(x.m).find((r) => REC[r]?.piece && x.m[r] * (n + 1) - a(r) > PAR) : null;
  const manque = d && !d.ok ? d.l[0][0] : null, g = S.garde[id] ?? 0;
  return `<div class="detail-atelier"><div class="cases-atelier">${Object.entries(x.m).map(([r, k]) => `<button type="button" class="${a(r) >= k * n ? '' : 'non'}" ${cle(`m/${r}`, () => dire(REC[r]?.piece ? `${R[r][0]} : Aubin en fait ici même.` : `${R[r][0]} : ${D_OU[r]}.`))}>${img(r)}<span><b>${chiffre(r, k * n)}</b>${nb(`${R[r][0]}${a(r) >= k * n ? `, tu en as ${a(r)}` : ''}`)}</span></button>`).join('')}</div>
  ${d?.ok ? `<p class="sous-atelier"><b>${nb(phrase(d))}</b><br>${nb(`${enumerer(d.l.map(([r, k]) => `${nomDe(r)}${k > 1 ? `, ${k} fois` : ''}`))}, ${duree(d.h)} de plus`)}</p>` : manque ? `<p class="sous-atelier">${nb(`${R[manque][0]} : ${D_OU[manque] ?? 'Aubin en fait ici même'}.`)}</p>` : ''}
  <div class="qui-atelier"><div class="segments mains-atelier" role="group" aria-label="Qui le fera"><button type="button" aria-pressed="true" ${cle('qui', () => {})}><b>Aubin</b><span>${nb(duree(x.h * n))}, ×${n}</span></button></div><p class="sous-atelier">${nb(`1 ${petit(nomDe(id))} : ${duree(x.h)} de travail`)}</p></div>
  <div class="acte-atelier">${compteur('combien', 'Combien', n, n > 1 ? () => { U.n--; } : null, n < m ? () => { U.n++; } : null)}${bt}</div>${q}
  ${limite ? `<p class="sous-atelier">${nb(`${n} au plus d’un coup : l’établi fait neuf ${R[limite][2]} à la fois.`)}</p>` : ''}${d && !d.ok ? '<p class="sous-atelier">Commandé, il attendra ce qui manque. Le reste passe avant.</p>' : ''}
  <div class="ligne-r garde-atelier">${ic('garder', 'nul-atelier')}<p><b>Toujours en garder</b><span class="doux">${nb(`Tu en as ${a(id)}${g ? ' : coffre, Maison 1' : ''}`)}</span></p>${compteur('garder', 'En garder', g, g ? () => { S.garde[id] = g - 1; } : null, g < 20 ? () => { S.garde[id] = g + 1; } : null)}</div></div>`;
}
function ligne(id) {
  const x = REC[id], la = U.ouvert === id, d = dabord(id, 1), [bt, q] = la ? ['', ''] : acte(id, 1, d, false);
  return `<div class="ligne-r chose-atelier${d && !la ? ' pale-atelier' : ''}">${donne(id)}<button type="button" class="nom-atelier" ${cle(`chose/${id}`, () => { U.ouvert = la ? null : id; U.n = 1; U.oui = null; U.voir = '.detail-atelier'; })} aria-expanded="${la}"><b>${nomDe(id)}</b><span class="mats-atelier">${Object.entries(x.m).map(([r, k]) => `<span class="${a(r) >= k ? 'oui' : 'non'}" role="img" aria-label="${compte(r, k)}, tu en as ${a(r)}">${img(r)}${chiffre(r, k)}</span>`).join('')}</span>${infos(duree(x.h))}${d?.ok && !la ? `<span class="doux">${nb(phrase(d))}</span>` : ''}</button>${bt}</div>${q}${la ? detail(id) : ''}`;
}
const cadre = (s, c = '') => `<div class="cadre-r ${c}">${s}</div>`;
function encours() {
  const c = S.cours, tot = S.file.reduce((t, x) => t + x.fois, 0), la = U.suite || (!c && tot);
  let s = c ? `<div class="ligne-r cours-atelier">${donne(c.id)}<button type="button" class="nom-atelier" ${cle('cours', () => { U.ouvrage = !U.ouvrage; })} aria-expanded="${!!U.ouvrage}"><b>${nomDe(c.id)}${c.fois > 1 ? `, ${c.fois} fois` : ''}</b><span class="etat-atelier">${ic('travail')}${nb(`Au travail${c.afin ? `, pour : ${petit(c.afin)}` : ''}`)}</span><span class="jauge-r"><i style="width:${Math.round((1 - c.reste / REC[c.id].h) * 100)}%"></i></span>${infos(duree(c.reste))}</button></div>${U.ouvrage ? `<div class="petits-atelier">${geste('Y renoncer', 'renoncer', () => { for (const [r, q] of Object.entries(REC[c.id].m)) S.st[r] += q; S.cours = null; U.ouvrage = null; avancer(); dire('C’est arrêté : les matières sont à terre, à côté.'); }, { clair: true })}</div>` : ''}`
    : `<div class="ligne-r cours-atelier">${ic('travail', 'nul-atelier')}<p><b>Rien en cours</b><span class="doux">Choisis dessous ce qu’il faut faire</span></p></div>`;
  if (tot) s += `<button type="button" class="rangee-r" ${cle('suite', () => { U.suite = !U.suite; })} aria-expanded="${!!la}"><b>${c ? 'Ensuite' : 'En attente'}</b><span>${tot}</span></button>${la ? `<div class="dedans-std">${S.file.map((x) => `<div class="ligne-r">${donne(x.id)}<button type="button" class="nom-atelier" ${cle(`f/${x.k}`, () => { S.file = S.file.filter((y) => y !== x); avancer(); dire('C’est oublié.'); })} aria-label="Oublier : ${nomDe(x.id)}"><b>${nomDe(x.id)}${x.fois > 1 ? `, ${x.fois} fois` : ''}</b><span class="doux">${nb(`${attente(x)}${x.afin ? `, pour : ${petit(x.afin)}` : ''}`)}</span></button></div>`).join('')}</div>` : ''}`;
  return cadre(s, 'rangees-r');
}
const fenetre = () => encours() + '<h2 class="titre-atelier">À ciseler</h2>' + SECTIONS.map((s) => { const l = Object.keys(REC).filter((id) => REC[id].sec === s); return l.length ? `<section data-sec="${s}"><h2>${s}</h2>${cadre(l.map(ligne).join(''))}</section>` : ''; }).join('')
  + cadre('<button class="seul-atelier" type="button" disabled role="switch" aria-checked="false"><span><b>Travaille sans ordre</b><small>Ici, toujours sur ton ordre</small></span><i></i></button>') + `<div class="pied-atelier">${geste('Aller', 'aller', () => dire('Il y va.'), { clair: true })}${geste('Modifier', 'modifier', () => dire('Construire s’ouvrirait ici.'), { clair: true })}</div>`;
function peindre(vise) {
  const place = $('.tiroir > .place'), y = place.scrollTop;
  A = {};
  $('.corps-atelier').innerHTML = fenetre();
  $('.moment > span').textContent = `${S.h} h 00`;
  place.scrollTop = U.haut ? 0 : y; U.haut = false;
  const tete = $('.tete-atelier').offsetHeight, haut = (e) => e.getBoundingClientRect().top - place.getBoundingClientRect().top + place.scrollTop - tete - 6;
  if (vise) { const e = cfg.vise === 'bijou' ? $(`[data-cle="chose/${VISE[cfg.niv]}"]`)?.closest('.ligne-r') : $('[data-sec="Montures"]') ?? $('[data-sec="Doigt"]'); place.scrollTop = e ? haut(e) : 0; }
  if (U.voir) { const e = $(U.voir); U.voir = null; if (e) { const k = e.getBoundingClientRect(), p = place.getBoundingClientRect(); if (k.bottom > p.bottom) place.scrollTop += Math.min(k.bottom - p.bottom + 8, k.top - p.top - tete - 56); } }
}
let T = 0;
function dire(t) { const z = $('#bulle-m'); z.textContent = nb(t); z.hidden = false; clearTimeout(T); T = setTimeout(() => { z.hidden = true; }, 3800); }
document.body.innerHTML = COQUE.html + '<p id="bulle-m" role="status" hidden></p>';
$('.scene').src = FOND;
document.addEventListener('click', (e) => {
  const x = e.target.closest('button'), c = x?.dataset.cle;
  if (!x) { const n = e.target.closest('.donne-atelier')?.nextElementSibling; return n?.click(); }
  if (c && A[c]) { if (U.oui && c !== U.oui && c !== `oui/${U.oui}`) U.oui = null; A[c](); return peindre(); }
  if (!c) dire('Pas dans cette maquette.');
});
addEventListener('message', ({ data: d }) => { if (d?.cfg) { cfg = d.cfg; Object.assign(IMG, cfg.img); depart(); peindre(true); $('#bulle-m').hidden = true; } if (d?.heures) { passer(d.heures); peindre(); } });
window.ETAT = () => ({ S, U, REC, cfg });
parent.postMessage({ pret: window.COTE }, '*');
