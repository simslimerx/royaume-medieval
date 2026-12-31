/**
 * Lit les tables du jeu et en tire la carte des fabrications : les choses, les ateliers, les recettes RÉELLES. Rien n'est écrit de mémoire ici :
 * chaque nombre vient d'un fichier de `src/`. Une table absente (une branche plus ancienne) est sautée.
 */
import { createServer } from 'vite';

export async function ouvrirJeu(racine) {
  const s = await createServer({ root: racine, configFile: false, logLevel: 'error', server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] } });
  return { lire: (p) => s.ssrLoadModule(p).catch((e) => { if (/Failed to load|does not exist|Cannot find/.test(e.message)) return {}; throw e; }), fermer: () => s.close() };
}
const maj = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const entrees = (o) => Object.entries(o ?? {});
const nb = (x, d = 2) => String(Number(x.toFixed(d))).replace('.', ',');
const SAISON = { printemps: 'printemps', ete: 'été', automne: 'automne', hiver: 'hiver' };
/** Des noms de prix qui ne sont pas de vraies choses : les vrais outils et les vrais meubles ont chacun leur ligne. */
const ABSTRAITES = new Set(['outils', 'meubles']);

export async function extraire(racine) {
  const jeu = await ouvrirJeu(racine);
  const D = '/src/donnees/'; const S = '/src/simulation/donnees/';
  const [F, R, RES, MEU, MOB, EXT, MAT, OUV, MET, FIN, TRA, CUL, ELE, CHA, PEC, MON, CUI, OUT, COM, CHT, NIV, HAB, VIG, SOI, ATT, RAN, NOU, MAR, VIL, ROL, SCOM, SCHT, PLA, USU] = await Promise.all([
    S + 'fours.ts', D + 'recettes.ts', D + 'ressources.ts', D + 'meubles.ts', D + 'mobilier.ts', D + 'exterieur.ts', D + 'materiaux.ts', D + 'ouvertures.ts', D + 'metiers.ts', D + 'finitions.ts',
    S + 'travaux.ts', S + 'cultures.ts', S + 'elevage.ts', S + 'chasse.ts', S + 'peche.ts', S + 'montagne.ts', S + 'cuisine.ts', S + 'outils.ts', S + 'commerce.ts', S + 'chantiers.ts', S + 'niveaux-objets.ts',
    S + 'habits.ts', S + 'vigne.ts', S + 'soif.ts', S + 'attelage.ts', S + 'rangement.ts', S + 'ressources.ts', S + 'marche.ts', S + 'village.ts', S + 'roles.ts', '/src/simulation/commerce.ts', '/src/simulation/chantiers.ts', D + 'plans.ts', S + 'usure.ts',
  ].map((p) => jeu.lire(p)));
  const HJ = TRA.HEURES_JOURNEE;
  const N = NIV.NIVEAUX_OBJETS;
  const niveauDe = (...cles) => { for (const c of cles) { const i = c.indexOf('/'); const o = N[c.slice(0, i)]?.[c.slice(i + 1)]; if (o) return { niv: o.niveau, libre: !!o.libre, attend: !!o.attend, nomNiv: o.nom }; } return { niv: 1, libre: true, sansNiveau: true }; };
  const metier = (m) => MET.METIERS[m].nom;
  const nomRes = (r) => RES.RESSOURCES[r].nom;

  /** @type {Record<string, any>} */ const choses = {};
  /** @type {Record<string, any>} */ const recettes = {};
  /** @type {Record<string, any>} */ const ateliers = {};
  const r_ = (c) => entrees(c).map(([k, q]) => [`r:${k}`, q]);

  // ───────────── Les ateliers, et les travaux faits à la main ─────────────
  for (const [id, a] of entrees(F.ATELIERS)) {
    const n = niveauDe(`meuble/${id}`, `dehors/${id}`);
    ateliers[`a:${id}`] = { nom: a.nom, objet: MEU.MEUBLES[id] ? `m:${id}` : `e:${id}`, dedans: !!a.dedans, ...n, img: [MEU.MEUBLES[id] ? 'meuble' : 'dehors', id],
      veut: [a.eau && `de l’eau à moins de ${a.eau} m`, a.feu && `un feu à moins de ${a.feu} m, ${a.raisonDuFeu}`, a.loinDesToits && `à ${a.loinDesToits} m des toits`, a.roue && 'les pieds dans l’eau', a.vent && `aucun arbre à moins de ${a.vent} m`].filter(Boolean) };
  }
  if (ateliers['a:enclume']) ateliers['a:enclume'].avec = ['m:soufflet_forge'];
  if (ateliers['a:enclume']) ateliers['a:enclume'].veut.push('un soufflet, pour forger soi-même les outils');
  const main = (id, nom, img, plus) => (ateliers[`a:${id}`] = { nom, main: true, veut: [], ...niveauDe(''), img, ...plus });
  main('scier', 'Scier', ['dehors', 'chevalet_sciage'], { objet: 'e:chevalet_sciage', ...niveauDe('dehors/chevalet_sciage'), veut: ['un chevalet de sciage et une hache'] });
  main('tailler', 'Tailler la pierre', ['outil', 'pioche', 'fer'], { veut: ['une pioche, à la carrière'] });
  main('degrossir', 'Dégrossir les pierres', ['ressource', 'lapis_brut'], { veut: ['rien : cela se fait par terre, là où sont les pierres brutes'], niv: N.matiere.lapis_lazuli.niveau, libre: false });
  ateliers['a:fumoir'] = { nom: 'Fumoir', objet: 'e:fumoir', veut: [], ...niveauDe('dehors/fumoir'), img: ['dehors', 'fumoir'] };
  const FEUX = { feu: ['Foyer', 'foyer'], atre: ['Âtre', 'atre_pierre'], four: ['Four à pain', 'four_pain'], fourneau: ['Fourneau de cuisine', 'fourneau_brique'] };
  for (const [f, [nom, m]] of entrees(FEUX)) ateliers[`a:feu_${f}`] = { nom, objet: `m:${m}`, feuDeCuisine: true, veut: [`du bois : ${entrees(CUI.FEUX).filter(([, l]) => l.includes(f)).map(([t]) => MEU.MEUBLES[t].nom.toLowerCase()).join(', ')}`], ...niveauDe(`meuble/${m}`), img: ['meuble', m] };

  // ───────────── Les recettes des ateliers ─────────────
  const base = { chaleur: 0, h: 0, feu: 0, metiers: [], casse: 0 };
  for (const [id, r] of entrees(F.RECETTES_FOUR)) {
    // Les herbes de serre se comptent avec les légumes (`culture`) : ici, elles ont leur case, pour ne pas les confondre avec ceux des champs.
    recettes[id] = { ...base, p: r.meuble ? `m:${r.meuble}` : `r:${r.culture ?? r.produit.ressource}`, qp: r.produit.quantite, at: `a:${r.atelier}`, nom: r.nom, mat: r_(r.materiaux), chaleur: r.chaleur, h: r.ouvrage + r.visites * r.visite + r.sortir, feu: r.cuisson, metiers: r.metiers.map(metier), oblig: !!r.metierObligatoire, casse: r.casse, ouvre: r.ouvre, sansFeu: r.cuisson && F.ATELIERS[r.atelier].mots?.attente };
  }
  recettes.planches = { ...base, p: 'r:planches', qp: CHT.SCIAGE.planches, at: 'a:scier', nom: 'Planches', mat: r_({ bois: CHT.SCIAGE.bois }), h: CHT.SCIAGE.heures, metiers: ['menuisier'], casse: 1 - CHT.SCIAGE.sansMetier / CHT.SCIAGE.planches };
  recettes.pierre_taillee = { ...base, p: 'r:pierre_taillee', qp: MON.TAILLE.produit, at: 'a:tailler', nom: 'Pierre taillée', mat: r_({ pierre: MON.TAILLE.pierre }), h: MON.TAILLE.heures, metiers: ['tailleur de pierre'] };
  for (const [id, p] of entrees(F.PIERRES)) recettes[`pierre_${id}`] = { ...base, p: `r:${id}`, qp: 1, at: 'a:degrossir', nom: nomRes(id), mat: r_({ [p.brute]: p.nombre }), h: p.heures, metiers: F.METIERS_PIERRES.map(metier) };
  const fum = RAN.FOURNEES.fumoir;
  recettes.poisson_fume = { ...base, p: 'r:poisson_fume', qp: fum.parFournee, at: 'a:fumoir', nom: 'Poisson fumé', mat: r_({ poisson: fum.parFournee, bois: fum.bois }), h: fum.heures };

  // ───────────── D'où viennent les matières brutes ─────────────
  /** @type {Record<string, { g: string, t: string }[]>} */ const origines = {};
  const venir = (r, g, t) => (origines[r] ??= []).push({ g, t });
  for (const [id, c] of entrees(CUL.TOUTES_CULTURES)) {
    const n = N.culture[id]?.niveau;
    for (const [r, q] of entrees(c.recolte)) {
      if (r === 'graines_plants') continue;
      if (id === 'lin') { venir('lin', 'cultiver', `Un champ de lin : ${nb(q * CUL.LIN_A_FILER * 100)} bottes pour 100 m², si l’on a un métier à tisser`); continue; }
      venir(r, 'cultiver', `Un champ de ${c.nom.toLowerCase()}${n > 1 ? ` (niveau ${n})` : ''} : ${nb(q * 100)} pour 100 m²`);
    }
  }
  venir('graines_plants', 'cultiver', 'Chaque récolte en rend : de quoi ressemer');
  if (VIG.VIGNE) venir('raisin', 'cultiver', `Un rang de vigne : ${nb(VIG.VIGNE.paniers)} panier par mètre et par an, davantage sur un coteau`);
  venir('fourrage', 'cultiver', `Un pré que l’on fauche : ${nb(ELE.PRE.botte * 100)} bottes pour 100 m², ${ELE.PRE.coupes} coupes par an`);
  for (const [a, f] of entrees(TRA.FRUITIERS)) venir('fruits', 'cultiver', `Un ${EXT.EXTERIEUR[a].nom.toLowerCase()} : ${f.paniers} paniers par an, en ${SAISON[f.saison]}`);
  venir('bois', 'ramasser', `Abattre un arbre : ${TRA.ABATTAGE.min} bûches au moins`);
  venir('pierre', 'ramasser', 'Casser un rocher, ou creuser la montagne');
  for (const [r, g] of entrees(TRA.GLANAGE)) venir(r, 'ramasser', `À la main, ${g.parJour > 1 ? `${nb(g.parJour)} par jour` : 'peu à la fois'} (${g.saisons.map((s) => SAISON[s]).join(', ')})`);
  for (const [e, f] of entrees(ELE.ELEVAGE)) {
    if (!f.allumee) continue;
    const un = `${f.feminin ? 'Une' : 'Un'} ${f.nom}`;
    if (f.parJour) { const q = Object.values(f.parJour.quantite); venir(f.parJour.ressource, 'elever', `${un} : jusqu’à ${nb(Math.max(...q))} par jour`); }
    if (f.parAn) venir(f.parAn.ressource, 'elever', `${un} : ${nb(f.parAn.quantite)} par an`);
    for (const [r, q] of entrees(f.boucherie)) venir(r, 'elever', `${un}, chez le boucher : ${nb(q)}`);
  }
  for (const [t, f] of entrees(ELE.RUCHES)) for (const [r, q] of entrees(f.main)) venir(r, 'elever', `${(MOB.MOBILIER[t] ?? EXT.EXTERIEUR[t]).nom} : ${nb(q)} par an`);
  for (const f of Object.values(CHA.FICHES_GIBIER)) for (const [r, q] of entrees(f.donne)) venir(r, 'chasser', `${maj(f.un)} : ${nb(q)}${f.titre ? ' (il faut un titre)' : ''}`);
  for (const [r, q] of entrees(PEC.COLLETS.donne)) venir(r, 'chasser', `Un lapin pris au collet : ${nb(q)}`);
  venir('poisson', 'chasser', `La pêche à la ligne : ${nb(PEC.PECHE.prise[0])} à ${nb(PEC.PECHE.prise[1])} panier par poisson`);
  for (const f of MON.FILONS_MINE) venir(f.ressource, 'creuser', f.des === -1 ? 'La mine, dès le premier étage' : `La mine, à partir de l’étage ${-f.des} sous terre`);
  for (const [roche, r] of entrees(MON.BELLE_PIERRE.massifs)) venir(r, 'creuser', `Une carrière dans un massif de ${roche === 'gres_rouge' ? 'grès rouge' : roche} : un bloc sur trois`);
  for (const r of ['marbre', 'ardoise']) venir(r, 'creuser', r === 'marbre' ? 'Un filon, dans un massif de calcaire' : 'Un filon, surtout dans un massif d’ardoise');

  // Ce que vend le marchand, et depuis quel niveau.
  const marchand = {};
  for (const [r, q] of [...COM.COFFRE, ...COM.COFFRE_METAL, ...COM.COFFRE_RARE]) marchand[r] = { q: Math.max(q, marchand[r]?.q ?? 0), des: 1 };
  for (const [r, paliers] of COM.COFFRE_ATTENDU) marchand[r] = { q: paliers.at(-1)[1], des: paliers[0][0] };

  // ───────────── Les ressources du jeu ─────────────
  const faites = new Set(Object.values(recettes).map((r) => r.p));
  const NIV_BRUT = { minerai_fer: 'fer', minerai_cuivre: 'cuivre', minerai_etain: 'etain', minerai_plomb: 'plomb', minerai_argent: 'argent', minerai_or: 'or', lapis_brut: 'lapis_lazuli', emeraude_brute: 'emeraude', diamant_brut: 'diamant' };
  const minCulture = (r) => Math.min(99, ...entrees(CUL.TOUTES_CULTURES).filter(([id, c]) => (id === 'lin' ? r === 'lin' : c.recolte[r])).map(([id]) => N.culture[id].niveau));
  const minBete = (r) => Math.min(99, ...entrees(ELE.ELEVAGE).filter(([, f]) => f.allumee && (f.parJour?.ressource === r || f.parAn?.ressource === r || f.boucherie[r])).map(([e]) => N.bete[e].niveau));
  const seuils = Object.create(null);
  const abstraites = [];
  for (const [id, f] of entrees(RES.RESSOURCES)) {
    if (ABSTRAITES.has(id)) { abstraites.push(id); continue; }
    const nid = `r:${id}`; const seFait = faites.has(nid);
    if (!seFait && !origines[id] && !marchand[id]) { abstraites.push(id); continue; }
    let niv; let libre = true;
    if (!seFait) {
      const m = N.matiere[NIV_BRUT[id] ?? id];
      if (m) ({ niveau: niv, libre } = m);
      else if (id in TRA.GLANAGE) niv = 1;
      else if (id === 'raisin') ({ niveau: niv, libre } = N.nature.rang_vigne);
      else if (id === 'cire' || id === 'miel') niv = N.dehors.ruche_paille.niveau;
      else if (id === 'fourrures') niv = CHA.EQUIPEMENTS_CHASSE.pointes.niveau;
      else if (id === 'viande' || id === 'peaux') niv = N.outil.collet.niveau;
      else if (id === 'poisson') niv = N.outil.ligne_peche.niveau;
      else if (id === 'fourrage') niv = 1;
      else if (id === 'plumes') niv = CHA.EQUIPEMENTS_CHASSE.fronde.niveau;
      else niv = Math.min(minCulture(id), minBete(id), !origines[id] ? marchand[id]?.des ?? 99 : 99);
      if (niv === 99) niv = 1;
      libre = !!libre;
    }
    const seul = !seFait && !origines[id];
    const groupe = seFait ? null : seul ? 'acheter' : ['cultiver', 'ramasser', 'elever', 'chasser', 'creuser'].find((g) => origines[id].some((o) => o.g === g));
    choses[nid] = {
      nom: f.nom, compte: f.compte, genre: seFait ? 'fait' : 'brut', groupe, niv, libre, img: ['ressource', id],
      ...(origines[id] && { origines: origines[id].map((o) => o.t) }), ...(marchand[id] && { marchand: marchand[id] }),
      ...(SCOM.ilAchete(id, true) && { vend: Number(SCOM.prixAchat(id).toFixed(2)) }), ...(MAR.COURSES[id] && { village: true }),
    };
    seuils[id] = f.niveau;
  }

  if (faites.has('r:herbes')) choses['r:herbes'] = { nom: 'Herbes de serre', compte: ['panier d’herbes', 'paniers d’herbes'], genre: 'fait', groupe: null, img: ['ressource', 'legumes'], usages: ['Donnent du goût aux plats ; le jeu les compte avec les légumes'] };

  // ───────────── Ce que l'on fabrique ou bâtit, sans atelier ─────────────
  /** Comme `cheviller` (`src/simulation/chantiers.ts`) : sur un ouvrage simple, une demi-bûche remplace chaque clou. */
  const ecartsClous = []; const autresEcarts = [];
  const cheviller = (m, niveau, nom) => {
    if (!m.clous || niveau > CHT.SANS_METIER.niveau) return m;
    const { clous, ...reste } = m; ecartsClous.push(nom);
    return { ...reste, bois: (reste.bois ?? 0) + clous * CHT.CHEVILLES };
  };
  /** `sorte` : « batir », le devis d'un chantier ; « faire », une recette. */
  const batir = (id, chose, rec, { niveau = 1, rythme = 1, matiere = 1, chevilles = true, qp = 1, heures, at = null, ...plus } = {}) => {
    const m0 = chevilles ? cheviller(rec.materiaux, niveau, chose.nom) : rec.materiaux;
    const m = Object.fromEntries(entrees(m0).map(([k, q]) => [k, q * matiere]));
    choses[id] = { genre: 'fini', ...chose };
    recettes[plus.cle ?? `f:${id}`] = { ...base, p: id, qp, at, nom: chose.nom, mat: r_(m), h: heures ?? rec.jours * HJ * rythme, metiers: [metier(rec.metier)], facile: niveau <= CHT.SANS_METIER.niveau, sorte: at ? 'faire' : 'batir', ...plus };
  };
  const CATS = { lit: 'Lits', rangement: 'Rangements', tresor: 'Trésor', reserve: 'Réserves', cuisson: 'Feux et fours de cuisine', preparation: 'Plans de travail', table: 'Tables', siege: 'Sièges', bureau: 'Bureaux', lumiere: 'Lumières de la maison', bain: 'Bain', decor: 'Décor' };
  const estAtelier = (t) => !!F.ATELIERS[t] || ['soufflet_forge', 'chevalet_sciage', 'fumoir', 'ratelier_foin', 'poulailler', 'mangeoire', 'meule_affuter'].includes(t);
  const inutiles = [];
  for (const [id, f] of entrees(MEU.MEUBLES)) {
    const n = niveauDe(`meuble/${id}`);
    const chose = { nom: f.nom, ...n, img: ['meuble', id], sous: estAtelier(id) ? 'Ateliers et outillage' : CATS[f.categorie] ?? f.categorie, fam: estAtelier(id) ? ['dehors'] : ['meubles'], meuble: true, richesse: f.niveau,
      ...(f.utilite && { sert: f.utilite }), ...(COM.SE_VENDENT?.includes(id) && { decorVendu: true }) };
    const trophee = MEU.TROPHEES.has(id);
    if (trophee || !R.RECETTES_MEUBLES[id]) { choses[`m:${id}`] = { genre: 'fini', ...chose, trouve: trophee ? 'On ne le fait pas : on le rapporte de la grande chasse.' : 'Aucune recette.' }; continue; }
    if (MEU.D_ATELIER?.has(id) || faites.has(`m:${id}`)) { choses[`m:${id}`] = { genre: 'fini', ...chose }; continue; }
    const r = R.RECETTES_MEUBLES[id];
    batir(`m:${id}`, { ...chose, ...(r.par && { par: 'm²' }) }, r, { niveau: f.niveau });
  }
  // Dehors.
  const DEHORS = { arbre: 'Arbres et plantes', vegetation: 'Arbres et plantes', fleurs: 'Arbres et plantes', cloture: 'Clôtures', lumiere: 'Lumières du dehors', mobilier: 'Dehors' };
  for (const [id, r] of entrees(R.RECETTES_EXTERIEUR)) {
    const f = MOB.MOBILIER[id] ?? EXT.EXTERIEUR[id];
    if (!f || f.categorie === 'route') continue;
    const cle = `${f.mode === 'trace' ? 'trace' : 'x'}/${id}`; const matiere = CHT.OUVRAGES.matiere[cle] ?? 1;
    if (matiere !== 1) autresEcarts.push(`${f.nom} : au chantier, on n’en demande qu’une part (${nb(matiere)} fois la recette de prix)`);
    const abri = /^(depot_|aire_|bucher|meule_foin|grenier|tas_|parc_|appentis|hutte)/.test(id);
    batir(`e:${id}`, { nom: f.nom, ...niveauDe(`dehors/${id}`, `cloture/${id}`, `nature/${id}`), img: ['dehors', id], sous: estAtelier(id) ? 'Ateliers et outillage' : abri ? 'Dépôts et abris' : DEHORS[f.categorie] ?? 'Dehors', fam: [f.categorie === 'cloture' ? 'batir' : 'dehors'], ...(r.par === 'metre' && { par: 'mètre' }), ...(f.notice && { sert: f.notice }) },
      r, { niveau: f.niveau ?? 1, matiere, rythme: f.mode === 'trace' && f.categorie === 'cloture' ? CHT.OUVRAGES.rythme.trace : 1 });
  }
  // La maison.
  const RY = CHT.RYTHME_MAISON;
  for (const [id, r] of entrees(R.RECETTES_MURS)) {
    const f = MAT.MURS[id]; const n = niveauDe(`mur/${id}`);
    batir(`mur:${id}`, { nom: f.nom, par: 'mètre', sous: 'Murs', fam: ['batir'], ...n, img: ['mur', id], sert: 'Un muret en prend le tiers, une rangée de poteaux le quart.' }, r.exterieur, { niveau: f.niveau, rythme: RY });
    batir(`cloison:${id}`, { nom: `Cloison, ${f.nom.toLowerCase()}`, par: 'mètre', sous: 'Murs', fam: ['batir'], ...n, img: ['mur', id] }, r.cloison, { niveau: f.niveau, rythme: RY });
  }
  for (const [id, r] of entrees(R.RECETTES_SOLS)) batir(`sol:${id}`, { nom: MAT.SOLS[id].nom, par: 'm²', sous: 'Sols', fam: ['batir'], ...niveauDe(`sol/${id}`), img: ['sol', id] }, r, { niveau: MAT.SOLS[id].niveau, rythme: RY });
  for (const [id, r] of entrees(R.RECETTES_TOITS)) batir(`toit:${id}`, { nom: MAT.TOITS[id].nom, par: 'm²', sous: 'Toits', fam: ['batir'], ...niveauDe(`toit/${id}`), img: ['toit', id] }, r, { niveau: MAT.TOITS[id].niveau, rythme: RY });
  for (const [id, r] of entrees(R.RECETTES_OUVERTURES)) batir(`ouv:${id}`, { nom: OUV.OUVERTURES[id].nom, sous: OUV.OUVERTURES[id].type === 'porte' ? 'Portes' : 'Fenêtres', fam: ['batir'], ...niveauDe(`ouverture/${id}`), img: ['ouverture', id] }, r, { niveau: OUV.OUVERTURES[id].niveau, rythme: RY, chevilles: false });
  batir('ouv:passage', { nom: 'Passage sans porte', sous: 'Portes', fam: ['batir'], ...niveauDe('structure/passage'), img: ['structure', 'passage'] }, R.RECETTE_PASSAGE, { rythme: RY });
  const PORTAIL = { perches: ['cloture_piquets', 0], lattes: ['cloture_piquets', 1], planches: ['cloture_piquets', 2], barreaux: ['muret_pierre', 1], grille: ['muret_pierre', 2], pieux: ['palissade', 0], claie: ['cloture_tressee', 0] };
  for (const [id, r] of entrees(R.RECETTES_PORTAILS)) batir(`portail:${id}`, { nom: N.cloture[id].nom, sous: 'Portails', fam: ['batir'], ...niveauDe(`cloture/${id}`), img: ['structure', `portail_${PORTAIL[id][0]}`, PORTAIL[id][1]] }, r, { rythme: CHT.OUVRAGES.rythme.portail, chevilles: false });
  for (const [id, r] of entrees(R.RECETTES_PONTS)) {
    // Comme `chiffrer` (`src/simulation/troncons.ts`) : jamais de clous, et un pont de bois ne prend qu'une part de la recette de prix.
    const { clous = 0, bois = 0, ...reste } = r.materiaux; const matiere = CHT.OUVRAGES.matiere[`pont/${id}`] ?? 1;
    if (matiere !== 1) autresEcarts.push(`Pont de ${id} : au chantier, ${nb(matiere)} fois la recette de prix, et des chevilles au lieu des clous`);
    batir(`pont:${id}`, { nom: N.structure[`pont_${id}`].nom, par: 'm²', sous: 'Ponts', fam: ['batir'], ...niveauDe(`structure/pont_${id}`), img: ['structure', 'pont', id === 'bois' ? 1 : 2] }, { ...r, materiaux: { ...reste, ...(bois + clous > 0 && { bois: bois + clous * CHT.CHEVILLES }) } }, { matiere, rythme: CHT.OUVRAGES.rythme.pont, chevilles: false });
  }
  // Embellir.
  for (const [id, r] of entrees(R.RECETTES_FINITIONS)) batir(`fin:${id}`, { nom: maj(FIN.FINITIONS[id].nom), par: 'part d’ouvrage', sous: 'Finitions des meubles', fam: ['meubles'], ...niveauDe(`finition/${id}`), img: ['finition', id], sert: 'Une part d’ouvrage vaut un coffre ; un grand lit en compte jusqu’à cinq.' }, r, { chevilles: false });
  const FAMG = { cuisson: ['cuisine', 'cuisiniere_pierre'], bain: ['bain', 'baignoire_cuivre'], lumiere: ['lampe', 'candelabre'], tresor: ['coffre-fort', 'coffre_fort'] };
  const CRANS = ['sculpte', 'marquete', 'dore', 'serti'];
  for (const [fam, l] of entrees(R.RECETTES_GARNITURES)) for (const [c, r] of entrees(l)) batir(`gar:${fam}/${c}`, { nom: r.nom, par: 'part d’ouvrage', sous: 'Garnitures', fam: ['meubles'], ...niveauDe(`garniture/${fam}/${c}`), img: ['garniture', FAMG[fam][1], c], sert: `Garniture de ${FAMG[fam][0]} : elle embellit un meuble de pierre ou de métal.` }, r, { chevilles: false });
  for (const [m, l] of entrees(R.RECETTES_GARNITURES_ROYALES)) l.forEach((r, i) => { const n = niveauDe(`prestige/${m}/${i}`); batir(`roy:${m}/${i}`, { nom: r.nom, sous: 'Garnitures', fam: ['meubles'], ...(n.sansNiveau ? { ...niveauDe(`meuble/${m}`) } : n), img: ['royale', m, i + 1], sert: `Pour embellir encore : ${MEU.MEUBLES[m].nom.toLowerCase()}.` }, r, { chevilles: false }); });

  // Les cinq outils.
  for (const [o, f] of entrees(OUT.OUTILS_VRAIS)) for (const q of ['bois', 'fer', OUT.MIEUX[o]]) {
    const forge = q !== 'bois'; const { materiaux, chaleur = 0 } = forge ? OUT.FACONS_AUX_BARRES[q] : OUT.FACONS.bois;
    batir(`o:${o}/${q}`, { nom: `${f.nom} ${OUT.QUALITES[q].de}`, sous: 'Outils', fam: ['outils', ...(forge ? ['metal'] : [])], ...niveauDe(`outil/${q}`), img: ['outil', o, q], sert: `${f.sert} Il dure ${OUT.QUALITES[q].duree} heures.` }, { ...OUT.FACONS[q], materiaux }, { chaleur, sorte: 'faire', at: forge ? 'a:enclume' : null, chevilles: false, oblig: ['bronze', 'acier'].includes(q), facile: !['bronze', 'acier'].includes(q) });
  }
  // Les maisons toutes faites, au devis que calcule le chantier (`planDe`), sans leurs meubles.
  for (const p of PLA.PLANS) {
    const mat = {}; let h = 0; const plan = { id: p.id, x: 0, y: 0, angle: 0, graine: 1, ...p.maison };
    for (const x of SCHT.planDe(plan).values()) { h += x.heures * x.quantite; for (const [k, q] of entrees(x.materiaux)) mat[k] = (mat[k] ?? 0) + q * x.quantite; }
    batir(`maison:${p.id}`, { nom: p.nom, sous: 'Maisons', fam: ['batir'], ...niveauDe(`structure/${p.id}`), img: ['toit', p.maison.toit], sert: 'Un plan tout fait, compté sans ses meubles.' }, { materiaux: mat, jours: 0, metier: 'charpentier' }, { heures: h, chevilles: false, facile: p.niveau <= CHT.SANS_METIER.niveau });
  }
  // Entretenir, et creuser la montagne.
  const soin = (id, nom, par, img, mat, h, sert, niv = 1) => batir(`ent:${id}`, { nom, par, sous: 'Réparer et creuser', fam: ['batir'], niv, libre: true, img, sert }, { materiaux: mat, jours: 0, metier: 'paysan' }, { heures: h, chevilles: false, entretien: true, metiers: [] });
  for (const [id, t] of entrees(USU.TOITS_USES)) soin(`toit/${id}`, `Réparer : ${MAT.TOITS[id].nom.toLowerCase()}`, 'm²', ['toit', id], { [t.ressource]: t.parMetre }, USU.ENTRETIEN.heures, `Quand il est tout usé, au bout de ${t.jours} jours.`, N.toit[id].niveau);
  soin('cloture', 'Redresser une clôture de bois', 'mètre', ['dehors', 'cloture_piquets'], { bois: USU.CLOTURES_USEES.bois }, USU.CLOTURES_USEES.heures, 'Clôture de piquets ou d’osier.', 3);
  soin('carriere', 'Creuser une carrière', 'mètre carré', ['ressource', 'pierre'], { bois: MON.ROCHE.carriere.bois / MON.ROCHE.carriere.tous }, MON.ROCHE.carriere.heures, 'Le bois fait les rampes.');
  soin('demeure', 'La porte d’une demeure creusée', undefined, ['ouverture', 'porte_planches'], { bois: MON.PORTE_ROCHE.bois }, MON.PORTE_ROCHE.heures, 'Comprise dans la première case.');
  for (const [e, f] of entrees(MON.ETAGES_MINE).sort(([a], [b]) => b - a)) {
    const m = { bois: f.etais / MON.ROCHE.galerie.tous }; for (const [k, q] of entrees(f.lumiere?.materiaux)) m[k] = (m[k] ?? 0) + q / f.lumiere.tous;
    soin(`mine/${-e}`, `Creuser la mine, étage ${-e}`, 'mètre carré', ['ressource', 'charbon'], m, f.heures, f.lumiere ? `Des étais, et une ${f.lumiere.sorte} toutes les ${f.lumiere.tous} cases.` : 'Des étais de bois.', 3);
  }
  if (SOI.EQUIPEMENT_PUITS) soin('puits', 'Équiper un puits', undefined, ['dehors', 'puits_fortune'], SOI.EQUIPEMENT_PUITS.materiaux, 0, 'Quand le personnage le bâtit lui-même pour boire.');

  // La chasse, la pêche, l'attelage, l'eau.
  const alternatives = (id, chose, liste, o) => { choses[id] = { genre: 'fini', ...chose }; liste.forEach((m, i) => (recettes[`f:${id}${i ? `/${i}` : ''}`] = { ...base, p: id, qp: 1, at: null, nom: chose.nom, mat: r_(m), sorte: 'faire', ...o })); };
  for (const [id, f] of entrees(CHA.EQUIPEMENTS_CHASSE)) alternatives(`c:${id}`, { nom: f.nom, sous: 'Chasse et pêche', fam: ['outils'], niv: f.niveau, libre: false, img: ['chasse', id], sert: f.sert }, f.recettes, { h: f.heures, metiers: f.metier ? [metier(f.metier)] : [], oblig: !!f.requis, facile: !f.requis, at: f.forge ? 'a:enclume' : null });
  alternatives('c:ligne', { nom: 'Ligne de pêche', sous: 'Chasse et pêche', fam: ['outils'], ...niveauDe('outil/ligne_peche'), img: ['outil', 'ligne_peche', 'bois'], sert: OUT.OBJETS_A_PART.ligne_peche.sert }, PEC.PECHE.recettes, { h: PEC.PECHE.facon, facile: true });
  alternatives('c:collet', { nom: 'Collet', sous: 'Chasse et pêche', fam: ['outils'], ...niveauDe('outil/collet'), img: ['outil', 'collet', 'bois'], sert: OUT.OBJETS_A_PART.collet.sert }, PEC.COLLETS.recettes, { h: PEC.COLLETS.facon, qp: PEC.COLLETS.lot, facile: true });
  for (const [id, f] of entrees(ATT.EQUIPEMENTS)) alternatives(`q:${id}`, { nom: id === 'charrette' ? 'Charrette à atteler' : f.nom, sous: 'Porter et labourer', fam: ['outils'], ...(id === 'araire' ? niveauDe('outil/araire') : id === 'charrette' ? niveauDe('dehors/charrette') : niveauDe('')), img: id === 'charrette' ? ['dehors', 'charrette'] : ['equipement', id], sert: { araire: 'Labourer avec l’âne ou le cheval.', brouette: 'Porter deux charges de plus.', charrette: 'Porter beaucoup, avec une bête.' }[id] }, [f.materiaux], { h: f.heures, facile: id !== 'charrette', metiers: id === 'araire' || id === 'charrette' ? ['charron'] : [] });
  alternatives('q:outre', { nom: 'Outre', sous: 'Porter et labourer', fam: ['outils'], ...niveauDe(''), img: ['soif', 'outre'], sert: 'Emporter de l’eau.' }, SOI.OUTRE.recettes, { h: SOI.OUTRE.heures, facile: true, metiers: ['bourrelier-sellier'] });

  // Les plats : pour quatre rations, sans cuisinier (`rassembler`, `src/simulation/cuisine.ts`).
  const cultureDe = (i) => { const c = CUL.TOUTES_CULTURES[i]; return c && Object.keys(c.recolte).find((k) => ['ble', 'legumes', 'riz'].includes(k)); };
  const vues = {}; // L'image d'un plat : le pain, sinon celui de ses ingrédients que l'on a le moins montré.
  const imageDe = (id, l) => { if (id.startsWith('pain')) return 'pain'; const x = l.map((i) => ressourceDe(i.choix[0])).sort((a, b) => (vues[a] ?? 0) - (vues[b] ?? 0))[0]; vues[x] = (vues[x] ?? 0) + 1; return x; };
  const FAMI = { legume: 'legumes', grain: 'ble', froment: 'ble' };
  const ressourceDe = (i) => FAMI[i] ?? (RES.RESSOURCES[i] && !['legumes'].includes(i) && NOU.NOURRITURE[i] ? i : RES.RESSOURCES[i] && !CUL.TOUTES_CULTURES[i] ? i : cultureDe(i) ?? i);
  const ration = (r) => { const n = NOU.NOURRITURE[r]; return n ? Math.max(n.cru, n.cuit) : 0; };
  for (const [id, r] of entrees(CUI.RECETTES_CUISINE)) {
    if (!r.ingredients.length) continue;
    const q = (l, i) => (l.parRation ? l.parRation * 4 : (l.part * 4) / ration(ressourceDe(i)));
    const mat = {}; const dit = [];
    for (const l of r.ingredients) { const i = l.choix[0]; const x = ressourceDe(i); mat[x] = (mat[x] ?? 0) + q(l, i); dit.push(l.choix.map((c) => CUI.NOMS_INGREDIENTS[c]).join(' ou ')); }
    const lignes = r.ingredients.map((l) => l.choix.map((i) => [`r:${ressourceDe(i)}`, q(l, i)]));
    const ou = [...new Set(r.ingredients.flatMap((l) => l.choix.flatMap((c) => (c === 'legume' ? ['legumes', 'legumes_serre'] : c === 'herbes' && faites.has('r:herbes') ? ['legumes', 'herbes'] : [ressourceDe(c)]))))].filter((x) => !(x in mat)).map((x) => `r:${x}`);
    const chef = r.palier >= 4;
    choses[`p:${id}`] = { genre: 'fini', nom: r.nom, compte: ['ration', 'rations'], sous: 'Plats', fam: ['nourriture'], ...niveauDe(`plat/${id}`), img: ['ressource', imageDe(id, r.ingredients)], sert: `${CUI.PALIERS[r.palier].nom}. ${CUI.PALIERS[r.palier].phrase}`, ingredients: dit };
    recettes[`plat:${id}`] = { ...base, p: `p:${id}`, qp: 4, at: r.feu === 'aucun' ? null : `a:feu_${r.feu}`, nom: r.nom, mat: r_(mat), lignes, ou, h: r.heures, metiers: ['cuisinier'], oblig: chef, facile: !chef };
  }

  // ───────────── Niveaux, familles, usages des choses qui sortent d'un atelier ─────────────
  for (const r of Object.values(recettes)) { const a = r.at && ateliers[r.at]; const o = r.ouvre && niveauDe(r.ouvre); r.niv = Math.max(a?.niv ?? 1, o?.niv ?? 1); }
  for (const [id, c] of entrees(choses)) {
    if (c.niv !== undefined) continue;
    const l = Object.values(recettes).filter((r) => r.p === id); const mat = N.matiere[id.slice(2)];
    const r = l.reduce((a, b) => (b.niv < a.niv ? b : a)); c.niv = Math.max(r.niv, mat?.niveau ?? 1); c.libre = !!(ateliers[r.at]?.libre && !r.ouvre && (!mat || mat.libre));
  }
  const PORTE = HAB.PORTABLES ?? {}; const BIJ = R.BIJOUX ?? {};
  for (const [id, c] of entrees(choses)) {
    const r = id.slice(2);
    if (!id.startsWith('r:')) continue;
    const g = RES.RESSOURCES[r]?.groupe ?? 'nourriture'; const usages = c.usages ?? [];
    if (BIJ[r]) { c.fam = ['bijoux']; c.sous = 'Bijoux'; } else if (PORTE[r] || r === 'vetements') { c.fam = ['habits']; c.sous = 'Habits et coiffes'; } else if (g === 'nourriture' || NOU.NOURRITURE[r]) { c.fam = ['nourriture']; c.sous = 'À manger et à boire'; } else c.sous = 'Autres ouvrages';
    if (PORTE[r]) usages.push(`Se porte (${HAB.PLACES[PORTE[r].place].toLowerCase()})${PORTE[r].froid ? ` et arrête ${nb(PORTE[r].froid * 100)} % du froid` : ''}`);
    if (BIJ[r]) usages.push('S’offre à une famille du village');
    if (NOU.NOURRITURE[r]) usages.push('Se mange');
    if (r === 'biere' || r === 'vin') usages.push('Se boit, et se sert à la fête');
    if (F.CHALEUR[r]) usages.push(`Chauffe les fours : un panier en vaut ${F.CHALEUR[r]} de charbon de bois`);
    if (r === 'livres' && ROL.LIVRES) usages.push('Se range chez soi et fait la réputation ; un rang en demande');
    if (r === 'bois') usages.push('Chauffe la maison ; étaie la mine');
    if (r === 'graines_plants') usages.push('Se sème dans les champs');
    if (r === 'fourrage' || r === 'ble') usages.push('Nourrit les bêtes');
    if (r === 'paille') usages.push('Couvre les champs avant le gel');
    if (r === 'bougies' || r === 'fer') { const e = Object.values(MON.ETAGES_MINE).find((x) => x.lumiere?.materiaux[r]); if (e) usages.push('Éclaire les étages profonds de la mine'); }
    if (r === 'sel') usages.push('Au saloir, garde la viande et le poisson plus longtemps');
    for (const o of Object.values(VIL.OFFRIR ?? {})) if (o.ressource === r) usages.push(`Cadeau que certaines familles aiment (${o.quantite})`);
    if (c.village) usages.push('Les familles du village en achètent');
    if (usages.length) c.usages = [...new Set(usages)];
  }

  // Le bois que l'on brûle : le jeu le compte avec les matières, mais il finit au feu. Celui de la meule à charbon devient du charbon, celui de la cuve de tanneur tanne.
  for (const [id, r] of entrees(recettes)) if (['briques', 'tuiles', 'pain', 'biere', 'poterie', 'poisson_fume'].includes(id)) r.brule = ['r:bois'];
  for (const r of Object.values(recettes)) r.sorte ??= 'faire';

  // ───────────── Prix ou réalité : les écarts ─────────────
  const ecarts = [];
  const chaleurEn = (m) => { const { charbon = 0, charbon_bois = 0, ...x } = m; return { ...x, ...(charbon * 2 + charbon_bois > 0 && { feu: charbon * 2 + charbon_bois }) }; };
  const parUn = (m, n) => Object.fromEntries(entrees(m).map(([k, q]) => [k, q / n]));
  const direM = (m) => entrees(m).map(([k, q]) => `${nb(q)} ${RES.RESSOURCES[k === 'feu' ? 'charbon_bois' : k].compte[q >= 2 ? 1 : 0]}`).join(' + ') || 'rien';
  const prixDe = { ...R.TRANSFORMATIONS };
  for (const [res, t] of entrees(prixDe)) {
    const l = entrees(recettes).filter(([, r]) => r.p === `r:${res}`); if (!l.length) continue;
    const memes = l.map(([, r]) => { const reel = chaleurEn({ ...Object.fromEntries(r.mat.map(([k, q]) => [k.slice(2), q])), ...(r.chaleur && { charbon_bois: r.chaleur }) });
      return parUn(reel, r.qp); });
    const a = memes[0]; const b = parUn(chaleurEn(t.materiaux), t.produit);
    if (memes.every((x) => [...new Set([...Object.keys(x), ...Object.keys(b)])].some((k) => Math.abs((x[k] ?? 0) - (b[k] ?? 0)) > 1e-6))) ecarts.push({ id: `r:${res}`, nom: nomRes(res), reel: direM(a), prix: direM(b) });
  }
  const valeursFixes = entrees(RES.RESSOURCES).filter(([res, f]) => f.valeur !== undefined && faites.has(`r:${res}`)).map(([res]) => `r:${res}`);
  await jeu.fermer();
  return { choses, recettes, ateliers, ecarts, valeursFixes, ecartsClous, autresEcarts, abstraites, seuilMarchand: COM.MARCHAND.niveau };
}
