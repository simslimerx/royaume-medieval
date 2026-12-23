/**
 * Écrit docs/COUTS.md : tous les coûts du jeu, calculés à partir des recettes, en tableaux lisibles sur un téléphone.
 *   npm run couts
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'vite';

const serveur = await createServer({ configFile: false, logLevel: 'error', appType: 'custom', server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true } });
try {
  const charger = (chemin) => serveur.ssrLoadModule(chemin);
  const [eco, { RESSOURCES, GROUPES, TERRAINS }, { METIERS }, R, { MEUBLES }, { EXTERIEUR }, { MOBILIER }, { MURS, SOLS, TOITS }, { PLANS }, { NIVEAUX }] = await Promise.all([
    '/src/economie/index.ts', '/src/donnees/ressources.ts', '/src/donnees/metiers.ts', '/src/donnees/recettes.ts', '/src/donnees/meubles.ts',
    '/src/donnees/exterieur.ts', '/src/donnees/mobilier.ts', '/src/donnees/materiaux.ts', '/src/donnees/plans.ts', '/src/donnees/niveaux.ts',
  ].map(charger));
  const { pieces, nombre, recetteEnClair, coutRessource, coutRecette, coutMeuble, coutExterieur, devisMaison, additionner, materiauxEnClair, joursEnClair, valeurDemolition } = eco;

  const lignes = [];
  const ecrire = (...l) => lignes.push(...l, '');
  /** Une colonne dont le titre finit par « : » est alignée à droite. */
  const tableau = (titres, rangs) => ecrire(
    `| ${titres.map((t) => t.replace(/:$/, '')).join(' | ')} |`,
    `|${titres.map((t) => (t.endsWith(':') ? '---:' : '---')).join('|')}|`,
    ...rangs.map((r) => `| ${r.join(' | ')} |`),
  );
  const majuscule = (t) => t.charAt(0).toUpperCase() + t.slice(1);
  const parNiveau = (a, b) => a.niveau - b.niveau || a.cout - b.cout;
  const enJours = (total) => total / METIERS.paysan.salaire;
  const duree = (total) => {
    const j = enJours(total);
    if (j < 1) return 'moins d’un jour';
    if (j < 60) return j < 1.5 ? '1 jour' : `${nombre(j, 0)} jours`;
    return `environ ${nombre(j / 30, 0)} mois`;
  };

  ecrire('# Combien ça coûte ?');
  ecrire('> **Tous ces nombres sont des propositions à valider.** Ils se règlent dans trois fichiers de données : `ressources.ts`, `metiers.ts` et `recettes.ts` (dossier `src/donnees`). Ce tableau se refait tout seul avec la commande `npm run couts`.');
  ecrire('**La règle** : le coût d’une chose, ce sont ses matériaux plus les jours de travail payés à l’artisan. Aucun prix n’est écrit à la main : si le bois devient rare, tout ce qui est en bois coûte plus cher.');
  ecrire(`**Pour s’y retrouver** : un paysan gagne **${METIERS.paysan.salaire} pièces par jour**. Les coûts sont en pièces, arrondis (un total peut donc sembler décalé d’une pièce) ; « Niv. » est le niveau de richesse, de 1 (${NIVEAUX[0].nom}) à ${NIVEAUX.length} (${NIVEAUX.at(-1).nom}).`);

  // ------------------------------------------------------------ Repères
  const devis = PLANS.map((plan) => ({ plan, d: devisMaison(plan.maison), meubles: additionner(plan.meubles.map((m) => coutMeuble(m.type))) }));
  ecrire('## Quelques repères', 'En jours de salaire d’un paysan, s’il ne dépensait rien d’autre :');
  const reperes = [
    ['Une miche de pain', coutRessource('pain')],
    ...['paillasse', 'coffre', 'table_bois', 'lit_bois', 'lit_sculpte'].filter((id) => MEUBLES[id]).map((id) => [MEUBLES[id].nom, coutMeuble(id).total]),
    ['Planter un chêne', coutExterieur('chene').total],
    ['Clôture de piquets, 20 m', coutExterieur('cloture_piquets', 20).total],
    ...devis.map(({ plan, d }) => [plan.nom, d.total]),
    ['Un bijou', coutRessource('bijoux')],
  ];
  tableau(['Achat', 'Coût:', 'Travail d’un paysan:'], reperes.map(([nom, c]) => [nom, pieces(c), duree(c)]));

  // ------------------------------------------------------------ Ressources
  ecrire('## Les 46 ressources', 'La valeur est celle d’**une** unité : une bûche, un sac, une planche…');
  const ressources = Object.values(RESSOURCES).map((r) => ({ ...r, cout: coutRessource(r.id) }));
  for (const [groupe, titre] of Object.entries(GROUPES)) {
    const liste = ressources.filter((r) => r.groupe === groupe).sort(parNiveau);
    ecrire(`### ${titre} (${liste.length})`);
    if (groupe === 'primaire') {
      ecrire('Ce sont les seules valeurs choisies à la main : elles représentent le travail de récolte.');
      tableau(['Ressource', 'Vient de', 'Niv.:', 'Valeur:'], liste.map((r) => [`${r.nom} (${r.unite})`, majuscule(TERRAINS[r.terrain]), r.niveau, pieces(r.cout)]));
    } else tableau(['Ressource', 'Niv.:', 'Valeur:'], liste.map((r) => [`${r.nom} (${r.unite})`, r.niveau, pieces(r.cout)]));
  }

  // ------------------------------------------------------------ Chaînes
  ecrire('## Qui fabrique quoi', 'Ce qu’il faut pour obtenir chaque produit, et où il se fabrique.');
  tableau(['On obtient', 'Avec', 'Lieu'], Object.entries(R.TRANSFORMATIONS).map(([id, t]) => [eco.quantiteEnClair(id, t.produit), recetteEnClair(t), t.atelier]));

  ecrire('## Les salaires', 'En pièces par jour.');
  tableau(['Métier', 'Salaire:'], Object.values(METIERS).map((m) => [majuscule(m.nom), m.salaire]));

  // ------------------------------------------------------------ Meubles et extérieur
  const FAMILLES = {
    lit: 'Lits', rangement: 'Rangements', cuisson: 'Cuisson', table: 'Tables', siege: 'Sièges', bureau: 'Bureaux', bain: 'Bain', lumiere: 'Lumières', decor: 'Décor',
    arbre: 'Arbres', vegetation: 'Végétation', fleurs: 'Fleurs', cloture: 'Clôtures', mobilier: 'Mobilier de rue et de jardin',
  };
  const familles = (fiches, chiffrer) => {
    const presentes = [...new Set(fiches.map((f) => f.categorie))].sort((a, b) => Object.keys(FAMILLES).indexOf(a) - Object.keys(FAMILLES).indexOf(b));
    for (const c of presentes) {
      ecrire(`### ${FAMILLES[c] ?? majuscule(c)}`);
      const rangs = fiches.filter((f) => f.categorie === c).map((f) => ({ ...f, ...chiffrer(f) })).sort(parNiveau);
      tableau(['Objet', 'Niv.:', 'Recette', 'Coût:'], rangs.map((f) => [f.nom, f.niveau, f.texte, pieces(f.cout)]));
    }
  };
  ecrire('## Les meubles', 'Tous les modèles d’un même meuble ont le même coût.');
  familles(Object.values(MEUBLES), (f) => ({ texte: recetteEnClair(eco.recetteMeuble(f.id)), cout: coutMeuble(f.id).total }));

  ecrire('## L’extérieur', 'Les objets marqués « le mètre » se tracent au doigt : leur coût est celui d’un mètre. Pour les plantes, le temps du jardinier comprend celui passé à élever le jeune plant.');
  familles(Object.entries({ ...EXTERIEUR, ...MOBILIER }).map(([id, f]) => ({ ...f, id })), (f) => {
    const r = eco.recetteExterieur(f.id);
    return { nom: r.par === 'metre' ? `${f.nom} (le mètre)` : f.nom, texte: recetteEnClair(r), cout: coutExterieur(f.id).total };
  });

  // ------------------------------------------------------------ Maison
  ecrire('## Construire une maison');
  const materiaux = (titre, note, fiches, recettes) => {
    ecrire(`### ${titre}`, note);
    tableau(['Matériau', 'Niv.:', 'Recette', 'Coût:'], recettes.map(([id, suffixe, r]) => [`${fiches[id].nom}${suffixe}`, fiches[id].niveau, recetteEnClair(r), pieces(coutRecette(r).total)]));
  };
  materiaux('Murs', 'Au mètre. Un mur entre deux pièces est plus mince, et ne se paie qu’une fois.', MURS, Object.entries(R.RECETTES_MURS).flatMap(([id, r]) => [[id, ', dehors', r.exterieur], [id, ', entre deux pièces', r.cloison]]));
  materiaux('Sols', 'Au mètre carré.', SOLS, Object.entries(R.RECETTES_SOLS).map(([id, r]) => [id, '', r]));
  materiaux('Toits', 'Au mètre carré de maison couverte, charpente comprise.', TOITS, Object.entries(R.RECETTES_TOITS).map(([id, r]) => [id, '', r]));
  ecrire('### Portes et fenêtres', 'À la pièce.');
  tableau(['Ouverture', 'Recette', 'Coût:'], [['Porte', R.RECETTES_OUVERTURES.porte], ['Fenêtre', R.RECETTES_OUVERTURES.fenetre]].map(([nom, r]) => [nom, recetteEnClair(r), pieces(coutRecette(r).total)]));

  // ------------------------------------------------------------ Devis
  ecrire('## Devis des maisons toutes faites', `Durées avec ${R.OUVRIERS_HABITUELS} ouvriers : plus d’ouvriers vont plus vite, pour le même coût. Démolir rend ${nombre(R.TAUX_DEMOLITION * 100)} % des matériaux.`);
  const NOMS = { porte: ['Porte', 'Portes'], fenetre: ['Fenêtre', 'Fenêtres'] };
  const nomPoste = (p) => {
    if (p.poste === 'mur') return MURS[p.materiau].nom;
    if (p.poste === 'cloison') return `${MURS[p.materiau].nom}, entre pièces`;
    if (p.poste === 'sol') return `Sol : ${SOLS[p.materiau].nom.toLowerCase()}`;
    if (p.poste === 'toit') return `Toit : ${TOITS[p.materiau].nom.toLowerCase()}`;
    return NOMS[p.poste][p.quantite >= 2 ? 1 : 0];
  };
  for (const { plan, d, meubles } of devis) {
    ecrire(`### ${plan.nom}`, `Niveau ${plan.niveau}, ${nombre(d.surface, 0)} m², chantier de ${joursEnClair(d.joursChantier)}.`);
    tableau(['Poste', 'Quantité:', 'Coût:'], [
      ...d.postes.map((p) => [nomPoste(p), p.unite === 'pièce' ? nombre(p.quantite) : `${nombre(p.quantite, 1)} ${p.unite}`, pieces(p.total)]),
      ['**Maison vide**', '', `**${pieces(d.total)}**`],
      ['Ses meubles', plan.meubles.length, pieces(meubles.total)],
      ['**Maison meublée**', '', `**${pieces(d.total + meubles.total)}**`],
    ]);
    const arrondis = Object.fromEntries(Object.entries(d.materiaux).map(([id, q]) => [id, Math.ceil(q - 1e-6)]));
    ecrire(`**À livrer sur le chantier** (maison vide) : ${materiauxEnClair(arrondis).join(', ')}.`, '', `**Si on la démolit** : ${pieces(valeurDemolition(d).valeur)} pièces de matériaux récupérés.`);
  }

  mkdirSync('docs', { recursive: true });
  writeFileSync('docs/COUTS.md', `${lignes.join('\n').trim()}\n`);
  console.log('docs/COUTS.md écrit.');
} finally {
  await serveur.close();
}
