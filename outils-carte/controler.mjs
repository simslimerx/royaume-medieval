/**
 * Aucun lien ne manque : node outils-carte/controler.mjs
 * On demande au JEU LUI-MÊME ses devis (`besoinDe`, `planDe`, `ouvrageDe`, `src/simulation`), sans passer par `extraire.mjs`, et l'on compare à ce que la page
 * transporte, puis aux flèches qu'elle trace vraiment. Le chapitre 6 et tous les niveaux sont montrés.
 */
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { ouvrirJeu } from './extraire.mjs';
const require = createRequire(import.meta.url); let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node-tools/node_modules/playwright')); }
const racine = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const jeu = await ouvrirJeu(racine); const L = (p) => jeu.lire(`/src/${p}.ts`);
const [REC, MEU, MOB, EXT, PLA, SC, TR, F, CHT, MON, RAN, OUT, CHA, PEC, SOI, ATT, CUI, USU, RES] = await Promise.all(['donnees/recettes', 'donnees/meubles', 'donnees/mobilier', 'donnees/exterieur', 'donnees/plans', 'simulation/chantiers', 'simulation/troncons', 'simulation/donnees/fours', 'simulation/donnees/chantiers', 'simulation/donnees/montagne', 'simulation/donnees/rangement', 'simulation/donnees/outils', 'simulation/donnees/chasse', 'simulation/donnees/peche', 'simulation/donnees/soif', 'simulation/donnees/attelage', 'simulation/donnees/cuisine', 'simulation/donnees/usure', 'donnees/ressources'].map(L));

/** Ce que le jeu demande : but de la carte -> { ressource: quantité }. */
const reel = {}; const demander = (but, m) => { reel[but] ??= {}; for (const [r, q] of Object.entries(m)) if (q > 0) reel[but][`r:${r}`] = q; };
const monde = (x) => ({ maisons: [], enceintes: [], meubles: [], exterieurs: [], traces: [], dallages: [], ponts: [], simulation: {}, ...x });
const devis = (genre, etat, type, mesure) => SC.besoinDe(etat, { id: 'x', genre, etape: 'ouvrage', fait: 0, total: 0, type, mesure, apporte: {}, x: 0, y: 0, soin: 0, heures: 0, tarif: 2 })?.materiaux;
const objet = { id: 'x', x: 0, y: 0, angle: 0, graine: 1, modele: 0, tarif: 2 };
for (const [t, f] of Object.entries(MEU.MEUBLES)) if (!MEU.TROPHEES.has(t) && !MEU.D_ATELIER.has(t)) demander(`m:${t}`, devis('meuble', monde({ meubles: [{ ...objet, type: t, maisonId: null, ...(t === 'tapis' && { l: 1, h: 1 }) }] }), t));
for (const [t, r] of Object.entries(REC.RECETTES_EXTERIEUR)) {
  const f = MOB.MOBILIER[t] ?? EXT.EXTERIEUR[t]; if (!f || f.categorie === 'route') continue;
  demander(`e:${t}`, r.par === 'metre' ? TR.ouvrageDe(`trace/${t}`).materiaux : devis('exterieur', monde({ exterieurs: [{ ...objet, type: t }] }), t));
}
// Murs, sols, toits, portes, fenêtres : une maison de deux pièces par matériau, au devis du chantier.
const carre = (x) => [{ x, y: 0 }, { x: x + 4, y: 0 }, { x: x + 4, y: 4 }, { x, y: 4 }];
const poste = (plan, nom, mat) => { const m = {}; for (const [cle, p] of SC.planDe({ id: 'p', x: 0, y: 0, angle: 0, graine: 1, ...plan })) if (cle.endsWith(`/${nom}/${mat}`)) for (const [r, q] of Object.entries(p.materiaux)) m[r] = (m[r] ?? 0) + q; return m; };
const deux = (mur, sol, toit, ouvertures = []) => ({ toit, pieces: [{ id: 'a', contour: carre(0), sol, mur }, { id: 'b', contour: carre(4), sol, mur }], ouvertures });
for (const m of Object.keys(REC.RECETTES_MURS)) { demander(`mur:${m}`, poste(deux(m, 'terre_battue', 'chaume'), 'mur', m)); demander(`cloison:${m}`, poste(deux(m, 'terre_battue', 'chaume'), 'cloison', m)); }
for (const s of Object.keys(REC.RECETTES_SOLS)) demander(`sol:${s}`, poste(deux('bois', s, 'chaume'), 'sol', s));
for (const t of Object.keys(REC.RECETTES_TOITS)) demander(`toit:${t}`, poste(deux('bois', 'terre_battue', t), 'toit', t));
for (const o of Object.keys(REC.RECETTES_OUVERTURES)) demander(`ouv:${o}`, TR.ouvrageDe(`${/^(porte|portillon|grille)/.test(o) ? 'porte' : 'fenetre'}/${o}`).materiaux);
for (const p of Object.keys(REC.RECETTES_PORTAILS)) demander(`portail:${p}`, TR.ouvrageDe(`portail/${p}`).materiaux);
for (const p of ['bois', 'pierre']) demander(`pont:${p}`, TR.ouvrageDe(`pont/${p}/1`).materiaux);
for (const p of PLA.PLANS) { const m = {}; for (const x of SC.planDe({ id: p.id, x: 0, y: 0, angle: 0, graine: 1, ...p.maison }).values()) for (const [r, q] of Object.entries(x.materiaux)) m[r] = (m[r] ?? 0) + q * x.quantite; demander(`maison:${p.id}`, m); }
demander('ouv:passage', REC.RECETTE_PASSAGE.materiaux);
for (const [f, r] of Object.entries(REC.RECETTES_FINITIONS)) demander(`fin:${f}`, r.materiaux);
for (const [f, l] of Object.entries(REC.RECETTES_GARNITURES)) for (const [c, r] of Object.entries(l)) demander(`gar:${f}/${c}`, r.materiaux);
for (const [m, l] of Object.entries(REC.RECETTES_GARNITURES_ROYALES)) l.forEach((r, i) => demander(`roy:${m}/${i}`, r.materiaux));
for (const [o, m] of Object.entries(OUT.MIEUX)) { demander(`o:${o}/bois`, OUT.FACONS.bois.materiaux); for (const q of ['fer', m]) demander(`o:${o}/${q}`, { ...OUT.FACONS_AUX_BARRES[q].materiaux, charbon_bois: OUT.FACONS_AUX_BARRES[q].chaleur }); }
const union = (l) => Object.assign({}, ...l);
for (const [e, f] of Object.entries(CHA.EQUIPEMENTS_CHASSE)) demander(`c:${e}`, union(f.recettes)); demander('c:ligne', union(PEC.PECHE.recettes)); demander('c:collet', union(PEC.COLLETS.recettes)); demander('q:outre', union(SOI.OUTRE.recettes)); for (const [e, f] of Object.entries(ATT.EQUIPEMENTS)) demander(`q:${e}`, f.materiaux);
for (const [t, u] of Object.entries(USU.TOITS_USES)) demander(`ent:toit/${t}`, { [u.ressource]: u.parMetre }); demander('ent:cloture', { bois: 1 }); demander('ent:carriere', { bois: 1 }); demander('ent:demeure', { bois: 1 }); demander('ent:puits', SOI.EQUIPEMENT_PUITS.materiaux); for (const [e, f] of Object.entries(MON.ETAGES_MINE)) demander(`ent:mine/${-e}`, { bois: f.etais, ...f.lumiere?.materiaux });
// Dans les ateliers : matière et feu ; puis le devis de l'atelier lui-même.
const dedans = {}; const y = (at, m, feu) => { dedans[`a:${at}`] ??= {}; for (const r of Object.keys(m)) dedans[`a:${at}`][`r:${r}`] = 1; if (feu) dedans[`a:${at}`]['r:charbon_bois'] = dedans[`a:${at}`]['r:charbon'] = 1; };
for (const r of Object.values(F.RECETTES_FOUR)) y(r.atelier, r.materiaux, r.chaleur); y('scier', { bois: 2 }); y('tailler', { pierre: 3 }); for (const p of Object.values(F.PIERRES)) y('degrossir', { [p.brute]: 1 }); y('fumoir', { poisson: 1, bois: RAN.FOURNEES.fumoir.bois }); y('enclume', { bois: 1, fer: 1, bronze: 1, acier: 1 }, true);
const bati = {}; for (const a of Object.keys(F.ATELIERS)) bati[`a:${a}`] = reel[`m:${a}`] ?? reel[`e:${a}`]; bati['a:fumoir'] = reel['e:fumoir']; bati['a:scier'] = reel['e:chevalet_sciage'];
// Les plats : chaque ingrédient permis, au feu qu'il leur faut.
const vers = { legume: ['legumes', 'legumes_serre'], grain: ['ble'], froment: ['ble'], seigle: ['ble'], orge: ['ble'], avoine: ['ble'], raves: ['legumes'], choux: ['legumes'], pois: ['legumes'], oignons: ['legumes'], herbes: ['legumes', 'herbes'] }; const plats = [];
for (const [id, r] of Object.entries(CUI.RECETTES_CUISINE)) for (const l of r.ingredients) for (const c of l.choix) for (const x of vers[c] ?? [c]) plats.push([`r:${x}`, r.feu === 'aucun' ? `p:${id}` : `a:feu_${r.feu}`, `p:${id}`]);
await jeu.fermer();

// ───────────── Ce que la page transporte, et ce qu'elle trace ─────────────
const fichier = process.argv.find((a) => a.endsWith('.html')) ?? 'carte-fabrications.html'; const nav = await chromium.launch(); const page = await nav.newPage({ viewport: { width: 1366, height: 768 } }); await page.goto(new URL(fichier, import.meta.url).href); await page.waitForTimeout(300);
const { choses, recettes, liens } = await page.evaluate(() => ({ choses: carte.donnees.choses, recettes: carte.donnees.recettes, liens: carte.liens() }));
const fautes = []; const direct = {}; for (const r of Object.values(recettes)) { const m = (direct[r.p] ??= {}); for (const [x, q] of r.mat) m[x] = q / (r.sorte === 'batir' ? 1 : r.qp); if (r.chaleur) m['r:charbon_bois'] ??= r.chaleur; }
let couples = 0; const conso = {};
for (const [but, m] of Object.entries(reel)) { if (!choses[but]) { fautes.push(`absent de la carte : ${but}`); continue; } for (const [r, q] of Object.entries(m)) { couples++; (conso[r] ??= new Set()).add(but); const la = direct[but]?.[r]; if (la === undefined) fautes.push(`lien manquant : ${r} → ${but}`); else if (!/^(o|c|q|ent):/.test(but) && Math.abs(la - q) > 1e-6) fautes.push(`quantité : ${r} → ${but}, ${la} sur la carte, ${q} dans le jeu`); } for (const r of Object.keys(direct[but] ?? {})) if (!(r in m)) fautes.push(`lien en trop : ${r} → ${but}`); }
const trace = new Map(); for (const [a, b, s] of liens) { const k = `${a}→${b}`; if (!trace.has(k)) trace.set(k, new Set()); trace.get(k).add(s); }
for (const [but, m] of Object.entries(reel)) for (const r of Object.keys(m)) if (!/^(o|c):/.test(but) && !trace.has(`${r}→${but}`)) fautes.push(`flèche non tracée : ${r} → ${but}`);
let nDedans = 0; let nBati = 0;
for (const [a, m] of Object.entries(dedans)) for (const r of Object.keys(m)) { nDedans++; (conso[r] ??= new Set()).add(`${a} (dedans)`); const s = trace.get(`${r}→${a}`); if (!s || !(s.has('faire') || s.has('feu'))) fautes.push(`flèche non tracée (dedans) : ${r} → ${a}`); }
for (const [a, m] of Object.entries(bati)) for (const r of Object.keys(m)) { nBati++; (conso[r] ??= new Set()).add(`${a} (bâtir)`); if (!trace.get(`${r}→${a}`)?.has('batir')) fautes.push(`flèche non tracée (bâtir) : ${r} → ${a}`); }
for (const [r, but, plat] of plats) { (conso[r] ??= new Set()).add(plat); if (!trace.has(`${r}→${but}`)) fautes.push(`flèche non tracée (plat) : ${r} → ${plat}`); const f = Object.values(recettes).find((x) => x.p === plat); if (!f.mat.some(([m]) => m === r) && !f.ou.includes(r)) fautes.push(`plat : ${r} → ${plat}`); }
// Les sept liens vus à la main.
const A_LA_MAIN = [['r:planches', 'cloison:pierre', 'batir'], ['r:planches', 'a:cuve_biere', 'batir'], ['r:bois', 'a:cuve_biere', 'feu'], ['r:paille', 'm:lit_planches', 'batir'], ['r:clous', 'm:lit_bois', 'batir'], ['r:tuiles', 'toit:tuiles', 'batir'], ['r:verre', 'ouv:fenetre_croisillons', 'batir'], ['r:fer', 'a:enclume', 'batir'], ['r:fer', 'a:enclume', 'faire'], ['r:planches', 'maison:maison_artisan', 'batir'], ['r:planches', 'ouv:porte_cloutee', 'batir'], ['r:planches', 'toit:bardeaux', 'batir']];
for (const [a, b, s] of A_LA_MAIN) if (!trace.get(`${a}→${b}`)?.has(s)) fautes.push(`à la main : ${a} → ${b} (${s})`);
// Un filet de plus : aucun fichier de règles ne nomme des quantités de ressources sans être connu d'ici.
const CONNUS = new Set('fours chantiers chasse peche montagne outils attelage soif rangement usure cuisine roles cultures travaux elevage commerce habits marche village lignee besoins meteo niveaux-objets ressources vin vigne depart caravane prets richesse eau'.split(' ')); const ids = Object.keys(RES.RESSOURCES).join('|');
for (const f of readdirSync(resolve(racine, 'src/simulation/donnees'))) { const t = readFileSync(resolve(racine, 'src/simulation/donnees', f), 'utf8'); if (statSync(resolve(racine, 'src/simulation/donnees', f)).isFile() && new RegExp(`\\{[^{}]*\\b(${ids}): ?[0-9.]+[^{}]*\\}`).test(t) && !CONNUS.has(f.replace('.ts', ''))) fautes.push(`table inconnue : ${f}`); }
await nav.close();
const inter = Object.keys(choses).filter((id) => choses[id].genre === 'fait' && conso[id]);
console.log(`${couples} liens vers des ouvrages, ${nDedans} vers un atelier pour y fabriquer ou le chauffer, ${nBati} vers un atelier pour le bâtir : ${couples + nDedans + nBati} demandés par le jeu, et ${plats.length} ingrédients de plats`);
console.log(`Flèches de la page : ${liens.length} liens montrés, dont ${liens.filter((x) => x[2] === 'batir').length} pour bâtir, ${liens.filter((x) => x[2] === 'feu').length} pour le feu`);
console.log(`Intermédiaires et emplois : ${inter.map((id) => `${choses[id].nom} ${conso[id].size}`).join(', ')}`);
if (process.argv.includes('--tout')) for (const [r, l] of Object.entries(conso)) console.log(`${r} : ${[...l].join(', ')}`);
console.log(`${fautes.length} faute${fautes.length > 1 ? 's' : ''}`); for (const f of fautes.slice(0, 60)) console.log(' -', f); process.exitCode = fautes.length ? 1 : 0;
