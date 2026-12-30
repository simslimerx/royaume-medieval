/**
 * Écrit docs/COUTS.md : tous les coûts du jeu, calculés à partir des recettes, en tableaux lisibles sur un téléphone.
 *   npm run couts
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'vite';

const serveur = await createServer({ configFile: false, logLevel: 'error', appType: 'custom', server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true } });
try {
  const charger = (chemin) => serveur.ssrLoadModule(chemin);
  const [eco, { RESSOURCES, GROUPES, TERRAINS }, { METIERS }, R, { MEUBLES }, { EXTERIEUR }, { MOBILIER }, { MURS, SOLS, TOITS }, { OUVERTURES }, { PLANS }, { NIVEAUX }, { FINITIONS }, { PALIERS, materiauCaracteristique }] = await Promise.all([
    '/src/economie/index.ts', '/src/donnees/ressources.ts', '/src/donnees/metiers.ts', '/src/donnees/recettes.ts', '/src/donnees/meubles.ts',
    '/src/donnees/exterieur.ts', '/src/donnees/mobilier.ts', '/src/donnees/materiaux.ts', '/src/donnees/ouvertures.ts', '/src/donnees/plans.ts', '/src/donnees/niveaux.ts', '/src/donnees/finitions.ts', '/src/donnees/richesse.ts',
  ].map(charger));
  const { pieces, nombre, recetteEnClair, coutRessource, coutRecette, coutMeuble, coutExterieur, coutBijou, coutAmelioration, devisMaison, additionner, materiauxEnClair, joursEnClair, valeurDemolition } = eco;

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
    return j < 600 ? `environ ${nombre(j / 30, 0)} mois` : `environ ${nombre(j / 365, 1)} ${j < 730 ? 'an' : 'ans'}`;
  };

  ecrire('# Combien ça coûte ?');
  ecrire('> **L’échelle générale est validée** (un jour de paysan vaut 10 pièces, une paillasse 3 jours, une chaumière vide 2 mois) ; le détail s’ajustera en jouant. Les nombres se règlent dans trois fichiers de données : `ressources.ts`, `metiers.ts` et `recettes.ts` (dossier `src/donnees`). Ce tableau se refait tout seul avec la commande `npm run couts`.');
  ecrire('**La règle** : le coût d’une chose, ce sont ses matériaux plus les jours de travail payés à l’artisan. Aucun prix n’est écrit à la main : si le bois devient rare, tout ce qui est en bois coûte plus cher.');
  ecrire(`**Pour s’y retrouver** : un paysan gagne **${METIERS.paysan.salaire} pièces par jour**. Les coûts sont en pièces, arrondis (un total peut donc sembler décalé d’une pièce) ; « Niv. » est le niveau de richesse, de 1 (${NIVEAUX[0].nom}) à ${NIVEAUX.length} (${NIVEAUX.at(-1).nom}).`);

  // ------------------------------------------------------------ Repères
  const devis = PLANS.map((plan) => ({ plan, d: devisMaison(plan.maison), meubles: additionner(plan.meubles.map((m) => coutMeuble(m.type, m))) }));
  const bijoux = Object.entries(R.SORTES_BIJOUX).map(([id, b]) => ({ ...b, cout: coutBijou(id).total }));
  ecrire('## Quelques repères', 'En jours de salaire d’un paysan, s’il ne dépensait rien d’autre :');
  const SERRES = R.TRANSFORMATIONS.legumes_serre.objets;
  const reperes = [
    ['Une miche de pain', coutRessource('pain')],
    ...['paillasse', 'coffre', 'table_bois', 'lit_bois', 'lit_sculpte', 'trone', 'baldaquin_dore'].filter((id) => MEUBLES[id]).map((id) => [MEUBLES[id].nom, coutMeuble(id).total]),
    ['Planter un chêne', coutExterieur('chene').total],
    ['Clôture de piquets, 20 m', coutExterieur('cloture_piquets', 20).total],
    ...devis.map(({ plan, d }) => [plan.nom, d.total]),
    ...SERRES.map((id) => [MOBILIER[id].nom, coutExterieur(id).total]),
    ...bijoux.map((b) => [b.nom, b.cout]),
  ];
  tableau(['Achat', 'Coût:', 'Travail d’un paysan:'], reperes.map(([nom, c]) => [nom, pieces(c), duree(c)]));

  // ------------------------------------------------------------ Ressources
  // Celles que rien ne donne encore (`attend`) n'y sont pas.
  const presentes = Object.values(RESSOURCES).filter((r) => !r.attend);
  ecrire(`## Les ${presentes.length} ressources`, 'La valeur est celle d’**une** unité : une bûche, un sac, une planche…');
  const calcule = (r) => (r.valeur === undefined ? ' *' : '');
  const ressources = presentes.map((r) => ({ ...r, cout: coutRessource(r.id) }));
  for (const [groupe, titre] of Object.entries(GROUPES)) {
    const liste = ressources.filter((r) => r.groupe === groupe).sort(parNiveau);
    ecrire(`### ${titre} (${liste.length})`);
    if (groupe === 'primaire') {
      ecrire('Ces valeurs sont choisies à la main : elles représentent le travail de récolte. L’étoile * marque les exceptions, calculées elles aussi par une recette : ce qui sort d’une moisson, et ce que donnent des bêtes à nourrir.');
      tableau(['Ressource', 'Vient de', 'Niv.:', 'Valeur:'], liste.map((r) => [`${r.nom} (${r.unite})`, majuscule(TERRAINS[r.terrain]), r.niveau, `${pieces(r.cout)}${calcule(r)}`]));
    } else if (groupe === 'importee') {
      ecrire('Ce genre de ressource ne pousse pas au village et ne s’y fabrique pas : on l’**achète aux caravanes**. Sa valeur est ce prix d’achat, choisi à la main. Il pourra changer selon la ville et la saison.');
      tableau(['Ressource', 'Vient de', 'Niv.:', 'Prix d’achat:'], liste.map((r) => [`${r.nom} (${r.unite})`, 'Caravanes', r.niveau, pieces(r.cout)]));
    } else tableau(['Ressource', 'Niv.:', 'Valeur:'], liste.map((r) => [`${r.nom} (${r.unite})`, r.niveau, pieces(r.cout)]));
  }

  // ------------------------------------------------------------ Richesse
  ecrire('## Minerais, métaux et richesse', 'Plus une famille est riche, plus ses meubles demandent des matériaux rares. **Le bois, l’argile et la pierre suffisent pour vivre.** Un meuble ne demande jamais un matériau d’un rang plus haut que le sien : ce qu’on tire de la montagne décide donc de ce qu’on peut offrir. Le bronze se fond avec quatre parts de cuivre et une d’étain ; l’acier est du fer longtemps travaillé au charbon ; le grès et le calcaire viennent des carrières.');
  const nomsDe = (l) => l.map((id) => RESSOURCES[id].nom.toLowerCase()).join(', ');
  tableau(['Rang', 'Niveaux', 'Matériaux', 'Ce qu’on en fait'], PALIERS.map((p) => [p.nom, p.niveaux[0] === p.niveaux[1] ? p.niveaux[0] : `${p.niveaux[0]} à ${p.niveaux[1]}`, nomsDe(p.materiaux), p.usage]));
  ecrire('Les meubles de chaque niveau, avec le matériau qui fait leur rang :');
  tableau(['Niveau:', 'Meubles'], NIVEAUX.map((n) => [n.numero, Object.values(MEUBLES).filter((f) => f.niveau === n.numero).flatMap((f) => { const c = materiauCaracteristique(eco.recetteMeuble(f.id).materiaux); return c ? [`${f.nom.toLowerCase()} (${RESSOURCES[c.materiau].nom.toLowerCase()})`] : []; }).join(', ')]));

  // ------------------------------------------------------------ Chaînes
  ecrire('## Qui fabrique quoi', 'Ce qu’il faut pour obtenir chaque produit, et où il se fabrique.');
  tableau(['On obtient', 'Avec', 'Lieu'], Object.entries(R.TRANSFORMATIONS).filter(([id]) => !id.startsWith('bijoux')).map(([id, t]) => [eco.quantiteEnClair(id, t.produit), recetteEnClair(t), t.atelier]));

  const pourCent = (part) => `${nombre(part * 100, 0)} %`;
  ecrire('### Ce qui s’obtient ensemble', 'Certains travaux donnent plusieurs produits à la fois : chacun porte une part fixe de la dépense commune, et les parts font toujours 100 %.');
  for (const c of Object.values(R.COPRODUCTIONS)) {
    ecrire(`**${c.nom}** (${c.atelier.toLowerCase()}) : ${recetteEnClair(c)}, soit ${pieces(coutRecette(c).total)} pièces.`);
    tableau(['On obtient', 'Part:', 'Valeur d’une unité:'], Object.entries(c.produits).map(([id, p]) => [eco.quantiteEnClair(id, p.quantite), pourCent(p.part), pieces(coutRessource(id))]));
  }

  ecrire('### Les quatre sortes de bijoux', 'Chacune est une chose à part, que l’on range, que l’on offre et que l’on vend.');
  tableau(['Bijou', 'Niv.:', 'Recette', 'Coût:'], bijoux.map((b) => [b.nom, b.niveau, recetteEnClair(b), pieces(b.cout)]));

  ecrire('### Les serres', 'Deux serres à poser d’un bloc, une petite et une grande. Il en faut au moins une pour cultiver des légumes de serre, toute l’année.');
  const serres = SERRES.map((id) => ({ ...MOBILIER[id], id, ...eco.bilanSerre(id) }));
  const [champs, revient] = [coutRessource('legumes'), coutRessource('legumes_serre')];
  tableau(['Serre', 'Coût:', 'Paniers par an:', 'Gain par an:'], serres.map((s) => [`${s.nom} (niv. ${s.niveau}, ${nombre(s.surface, 0)} m²)`, pieces(s.construction), nombre(s.paniers, 0), pieces(s.gainParAn)]));
  ecrire(`**Bien tenue, la petite se rembourse en ${nombre(serres[0].annees, 1)} ans environ, la grande en ${nombre(serres[1].annees, 1)} ans.** Le gain est ce qui reste une fois payés les graines, le chauffage, les vitres à remplacer et le jardinier. Un panier revient à ${pieces(revient)} pièces, contre ${pieces(champs)} aux champs, mais la serre produit aussi l’hiver, quand les champs ne donnent rien.`);
  ecrire('Les récoltes et les gains, saison par saison, pour 10 m² de serre :');
  tableau(['Saison', 'Paniers:', 'Prix de vente:', 'Gain:'], Object.values(R.CULTURE_SERRE).map((s) => {
    const paniers = s.rendement * 10;
    return [s.nom, nombre(paniers), nombre(s.prixVente * champs, 1), pieces(paniers * (s.prixVente * champs - revient))];
  }));
  ecrire('Les récoltes et les prix de vente par saison sont des propositions : on les validera à l’étape 3, quand les prix suivront l’offre et la demande.');

  ecrire('## Les salaires', 'En pièces par jour.');
  tableau(['Métier', 'Salaire:'], Object.values(METIERS).map((m) => [majuscule(m.nom), m.salaire]));

  // ------------------------------------------------------------ Meubles et extérieur
  const FAMILLES = {
    lit: 'Lits', rangement: 'Rangements', cuisson: 'Cuisson', preparation: 'Plans de travail de cuisine', table: 'Tables', siege: 'Sièges', bureau: 'Bureaux', bain: 'Bain', lumiere: 'Lumières', decor: 'Décor', tresor: 'Trésor', reserve: 'Réserves',
    arbre: 'Arbres', vegetation: 'Végétation', fleurs: 'Fleurs', cloture: 'Clôtures', route: 'Routes', mobilier: 'Mobilier de rue et de jardin',
  };
  const familles = (fiches, chiffrer) => {
    const presentes = [...new Set(fiches.map((f) => f.categorie))].sort((a, b) => Object.keys(FAMILLES).indexOf(a) - Object.keys(FAMILLES).indexOf(b));
    for (const c of presentes) {
      ecrire(`### ${FAMILLES[c] ?? majuscule(c)}`);
      const rangs = fiches.filter((f) => f.categorie === c).map((f) => ({ ...f, ...chiffrer(f) })).sort(parNiveau);
      tableau(['Objet', 'Niv.:', 'Recette', 'Coût:'], rangs.map((f) => [f.nom, f.niveau, f.texte, pieces(f.cout)]));
    }
  };
  const montee = Object.keys(FAMILLES).filter((c) => !['decor', 'tresor', 'reserve'].includes(c) && Object.values(MEUBLES).some((f) => f.categorie === c));
  ecrire('## Meubles par famille, du paysan au roi', 'Chaque famille de meubles monte du niveau 1 au niveau 9, et le prix monte à chaque niveau. Le trésor et les réserves ont leurs propres tableaux, plus bas. La dernière colonne dit combien de temps un paysan devrait travailler, sans rien dépenser d’autre.');
  for (const c of montee) {
    ecrire(`### ${FAMILLES[c]}, du niveau 1 au niveau 9`);
    if (c === 'preparation') ecrire('Les plans de travail vont tous avoir la même profondeur, pour s’aligner le long d’un mur. Leur largeur pourra bouger un peu, mais pas leur prix.');
    tableau(['Meuble', 'Niv.:', 'Coût:', 'Travail d’un paysan:'], Object.values(MEUBLES).filter((f) => f.categorie === c).map((f) => ({ ...f, cout: coutMeuble(f.id).total })).sort(parNiveau).map((f) => [f.nom, f.niveau, pieces(f.cout), duree(f.cout)]));
  }

  // ------------------------------------------------------------ Améliorer
  ecrire('## Améliorer ou acheter', 'Quand une famille peut monter d’un niveau, elle choisit pour chaque meuble : acheter le neuf, garder le sien et l’améliorer, ou faire les deux. **Améliorer coûte toujours moins cher qu’acheter**, même si la famille revend son ancien meuble. Dans ces exemples, le meuble gardé est resté comme à l’achat.');
  tableau(['Meuble gardé', 'Nouvelle finition', 'L’améliorer:', 'Acheter neuf:'], [['coffre', 'peint', 'etagere'], ['lit_bois', 'verni', 'lit_sculpte'], ['chaise', 'verni', 'banc_coussins'], ['lit_sculpte', 'cire', 'lit_colonnes'], ['commode', 'marquete', 'cabinet_tiroirs'], ['table_marquetee', 'dore', 'table_marbre'], ['fauteuil_brode', 'serti', 'trone']].map(([id, vers, neuf]) => {
    const [a, n] = [coutAmelioration(id, eco.finitionNeuve(id), vers).total, coutMeuble(neuf).total];
    return [MEUBLES[id].nom, FINITIONS[vers].nom, `${pieces(a)} (${nombre((a / n) * 100, 0)} %)`, `${pieces(n)} (${MEUBLES[neuf].nom.toLowerCase()})`];
  }));
  ecrire('### Ce que demande chaque finition', `Voici le prix pour un coffre. Un meuble plus grand en demande plus : un lit à colonnes compte comme ${nombre(eco.recetteMeuble('lit_colonnes').ouvrage)} coffres, une chaise comme ${nombre(eco.recetteMeuble('chaise').ouvrage)}. Pour sauter une finition, on paie toutes les étapes.`);
  tableau(['Finition', 'Niv.:', 'Recette', 'Coût:'], Object.entries(R.RECETTES_FINITIONS).map(([id, r]) => [FINITIONS[id].nom, FINITIONS[id].niveau, recetteEnClair(r), pieces(coutRecette(r).total)]));
  const figes = Object.values(MEUBLES).filter((f) => f.niveau > 1 && f.niveau < 9 && (eco.recetteMeuble(f.id).ouvrage === undefined || f.finitionVisible === false)).sort((a, b) => a.niveau - b.niveau).map((f) => f.nom.toLowerCase());
  ecrire(
    `- Un meuble amélioré compte pour **${nombre(R.POIDS_MEUBLE_AMELIORE)}** quand un meuble neuf compte pour 1 : pour faire monter sa maison, une famille doit donc aussi acheter du neuf.`,
    `- Un meuble d’occasion se revend **${nombre(R.TAUX_REVENTE * 100)} %** de son prix.`,
    '- Les améliorations commencent au niveau 2. Ensuite, chaque niveau apporte une finition nouvelle, jusqu’au niveau 9.',
    `- Les objets du niveau 1 ne s’améliorent pas, ni ceux-ci : ${figes.join(', ')}. Les meubles du niveau 9 ont déjà la plus belle finition.`,
    '- Les meubles de pierre et de métal reçoivent des accessoires à la place : voir « Garnitures ».',
  );

  // ------------------------------------------------------------ Garnitures
  ecrire('## Garnitures', 'On ne cire pas une cheminée et on ne sculpte pas une baignoire de cuivre. Les meubles de pierre et de métal s’améliorent en recevant des **accessoires**, de plus en plus riches. La règle reste la même : moins cher qu’un meuble neuf.');
  const garnis = Object.values(MEUBLES).filter((f) => f.amelioration === 'garniture');
  tableau(['Meuble gardé', 'Garniture', 'L’améliorer:', 'Acheter neuf:'], [['fourneau_brique', 'cuisiniere_pierre'], ['baignoire_cuivre', 'baignoire_etain'], ['coffre_fort', 'coffre_fort_scelle'], ['torchere', 'lustre'], ['grande_cheminee', 'cuisine_marbre']].map(([id, neuf]) => {
    const vers = MEUBLES[neuf].finition;
    const [a, n] = [coutAmelioration(id, eco.finitionNeuve(id), vers).total, coutMeuble(neuf).total];
    return [MEUBLES[id].nom, R.RECETTES_GARNITURES[MEUBLES[id].categorie][vers].nom, `${pieces(a)} (${nombre((a / n) * 100, 0)} %)`, `${pieces(n)} (${MEUBLES[neuf].nom.toLowerCase()})`];
  }));
  for (const [famille, crans] of Object.entries(R.RECETTES_GARNITURES)) {
    const tailles = garnis.filter((f) => f.categorie === famille && f.niveau < 9).map((f) => `${f.nom.toLowerCase()} ${nombre(eco.recetteMeuble(f.id).ouvrage)}`);
    ecrire(`### Garnitures : ${FAMILLES[famille].toLowerCase()}`, `Prix à multiplier par la taille du meuble : ${tailles.join(', ')}.`);
    tableau(['Garniture', 'Niv.:', 'Recette', 'Coût:'], Object.entries(crans).map(([id, r]) => [r.nom, FINITIONS[id].niveau, recetteEnClair(r), pieces(coutRecette(r).total)]));
  }
  ecrire('### Garnitures royales', 'Quatre meubles du roi peuvent encore s’embellir, en quatre fois. C’est un luxe de fin de partie : le meuble reste de niveau 9 et la maison ne monte pas plus haut. Prix pour le meuble entier.');
  for (const [id, crans] of Object.entries(R.RECETTES_GARNITURES_ROYALES)) {
    ecrire(`**${MEUBLES[id].nom}** (${pieces(coutMeuble(id).total)} pièces) : tout ajouter coûte ${pieces(eco.coutGarnitureRoyale(id, crans.length).total)} pièces de plus.`);
    tableau(['Embellissement', 'Recette', 'Coût:'], crans.map((r) => [r.nom, recetteEnClair(r), pieces(coutRecette(r).total)]));
  }

  // ------------------------------------------------------------ Trésor et réserves
  const deLaFamille = (c) => Object.values(MEUBLES).filter((f) => f.categorie === c).map((f) => ({ ...f, cout: coutMeuble(f.id).total })).sort(parNiveau);
  ecrire('## Trésor', 'Pour garder l’or de la famille. Le prix est celui du **meuble vide**. Les capacités sont des propositions : le jeu ne s’en sert pas encore.');
  tableau(['Meuble', 'Niv.:', 'Coût:', 'Or gardé:'], deLaFamille('tresor').map((f) => [f.nom, f.niveau, pieces(f.cout), `${nombre(f.capacite.or)} pièces`]));
  ecrire('## Réserves', 'Pour garder les ressources. Là aussi, le prix est celui du **meuble vide**, et les capacités sont des propositions.');
  const contenu = (c) => [...(c.groupes ?? []).map((g) => `tout le groupe « ${GROUPES[g]} »`), ...c.ressources.map((id) => RESSOURCES[id].nom.toLowerCase())].join(', ');
  tableau(['Meuble', 'Coût:', 'Capacité:', 'On y range'], deLaFamille('reserve').map((f) => [`${f.nom} (niv. ${f.niveau})`, pieces(f.cout), `${nombre(f.capacite.quantite)} unités`, contenu(f.capacite)]));

  ecrire('## La recette de chaque meuble', 'Le travail est compté au nom de l’artisan qui en fait la plus grande part. Tous les modèles d’un même meuble ont le même coût. Un tapis se paie au mètre carré.');
  familles(Object.values(MEUBLES), (f) => {
    const r = eco.recetteMeuble(f.id);
    return r.par === 'metre_carre' ? { nom: `${f.nom} (le m²)`, texte: recetteEnClair(r), cout: coutRecette(r).total } : { texte: recetteEnClair(r), cout: coutMeuble(f.id).total };
  });

  const dehors = (fiches) => familles(Object.entries(fiches).map(([id, f]) => ({ ...f, id })), (f) => {
    const r = eco.recetteExterieur(f.id);
    return { nom: r.par === 'metre' ? `${f.nom} (le mètre)` : f.nom, texte: recetteEnClair(r), cout: coutExterieur(f.id).total };
  });
  const TRACES = 'Les objets marqués « le mètre » se tracent au doigt : leur coût est celui d’un mètre.';
  const jardin = ([, f]) => ['arbre', 'vegetation', 'fleurs'].includes(f.categorie);
  const bati = ([, f]) => !jardin([, f]);
  const tout = Object.entries({ ...EXTERIEUR, ...MOBILIER });
  // Une haie est une clôture qui pousse. Une serre consomme aussi des plants, mais c'est une construction.
  const estHaie = ([id, f]) => f.categorie === 'cloture' && R.RECETTES_EXTERIEUR[id].materiaux.graines_plants;
  ecrire('## La végétation', `Chaque plante posée consomme des graines ou des plants. ${TRACES}`);
  dehors(Object.fromEntries(tout.filter((e) => jardin(e) || estHaie(e))));
  // Les anciennes routes ne se posent plus : un chemin est un sol peint.
  const estRoute = ([, f]) => f.categorie === 'route';
  ecrire('## Le mobilier urbain, les lumières et les clôtures', TRACES);
  dehors(Object.fromEntries(tout.filter((e) => bati(e) && !estHaie(e) && !estRoute(e))));

  // ------------------------------------------------------------ Chemins, ponts et portails
  ecrire('## Chemins, ponts et portails');
  ecrire('### Chemins', 'Un chemin est un sol peint dehors. Il se paie au mètre carré, au même prix que dans la maison : voir « Sols », plus bas.');
  ecrire('### Ponts', 'Le pont se paie au mètre carré de tablier, et **le sol qu’il porte s’ajoute**. La terre, le gravier et les planchers passent sur un pont de bois, les autres sols sur un pont de pierre.');
  tableau(['Pont (le m²)', 'Recette', 'Coût:'], Object.entries(R.RECETTES_PONTS).map(([id, r]) => [`Pont de ${id}`, recetteEnClair(r), pieces(coutRecette(r).total)]));
  ecrire('Avec son sol, pour un pont de 2 mètres de large :');
  tableau(['Sol', 'Pont', 'Le mètre:', '8 m de long:'], Object.values(SOLS).map((m) => ({ m, un: eco.coutPont(m.id, 1, 2).total })).sort((a, b) => a.un - b.un).map(({ m, un }) => [m.nom, eco.structureDuPont(m.id), pieces(un), pieces(un * 8)]));
  ecrire('### Portails de clôture', 'À la pièce, poteaux compris, quelle que soit la largeur. Le premier dessin est celui de la clôture.');
  const FACONS = { perches: 'À perches', lattes: 'À lattes', planches: 'En planches', barreaux: 'À barreaux', grille: 'En fer forgé', pieux: 'En pieux', claie: 'En claie' };
  tableau(['Façon', 'Recette', 'Coût:'], Object.entries(R.RECETTES_PORTAILS).map(([id, r]) => ({ id, r, c: coutRecette(r).total })).sort((a, b) => a.c - b.c).map(({ id, r, c }) => [FACONS[id], recetteEnClair(r), pieces(c)]));

  // ------------------------------------------------------------ Maison
  ecrire('## Construire une maison');
  const materiaux = (titre, note, fiches, recettes) => {
    ecrire(`### ${titre}`, note);
    tableau([/^(Portes|Fenêtres)$/.test(titre) ? 'Modèle' : 'Matériau', 'Niv.:', 'Recette', 'Coût:'], recettes.map((x) => ({ x, niveau: fiches[x[0]].niveau, cout: coutRecette(x[1]).total })).sort(parNiveau).map(({ x: [id, r] }) => [fiches[id].nom, fiches[id].niveau, recetteEnClair(r), pieces(coutRecette(r).total)]));
  };
  materiaux('Murs extérieurs', 'Au mètre. Le mur se compte plein, même derrière une porte ou une fenêtre.', MURS, Object.entries(R.RECETTES_MURS).map(([id, r]) => [id, r.exterieur]));
  materiaux('Murs entre deux pièces', 'Au mètre. Ils sont plus minces, et ne se paient qu’une fois pour les deux pièces.', MURS, Object.entries(R.RECETTES_MURS).map(([id, r]) => [id, r.cloison]));
  ecrire('### Murets et rangées de poteaux', 'Au mètre. Un muret coûte le tiers du mur du dehors, une rangée de poteaux le quart. Un mur libre, qui ne ferme aucune pièce, coûte le prix d’un mur du dehors.');
  tableau(['Matériau', 'Niv.:', 'Muret:', 'Poteaux:'], Object.values(MURS).map((m) => ({ ...m, a: coutRecette(eco.recetteMur(m.id, 'muret')).total, b: coutRecette(eco.recetteMur(m.id, 'poteaux')).total })).sort((x, y) => x.niveau - y.niveau || x.a - y.a).map((m) => [m.nom, m.niveau, pieces(m.a), pieces(m.b)]));
  ecrire('### Passage sans porte', `À la pièce : ${recetteEnClair(R.RECETTE_PASSAGE)}, soit ${pieces(coutRecette(R.RECETTE_PASSAGE).total)} pièces. C’est le linteau et ses montants ; le mur se compte plein.`);
  materiaux('Sols', 'Au mètre carré, le même prix dans la maison et dehors.', SOLS, Object.entries(R.RECETTES_SOLS));
  materiaux('Toits', 'Au mètre carré de maison couverte, charpente comprise.', TOITS, Object.entries(R.RECETTES_TOITS));
  for (const [type, titre] of [['porte', 'Portes'], ['fenetre', 'Fenêtres']]) {
    const choix = Object.values(OUVERTURES).filter((o) => o.type === type);
    materiaux(titre, `À la pièce : un prix fixe par modèle, quelle que soit la largeur. Sans modèle choisi, on compte : ${OUVERTURES[R.OUVERTURES_PAR_DEFAUT[type]].nom.toLowerCase()}.`, OUVERTURES, choix.map((o) => [o.id, R.RECETTES_OUVERTURES[o.id]]));
  }

  // ------------------------------------------------------------ Devis
  ecrire('## Devis des maisons toutes faites', `Durées avec ${R.OUVRIERS_HABITUELS} ouvriers : plus d’ouvriers vont plus vite, pour le même coût. Démolir rend ${nombre(R.TAUX_DEMOLITION * 100)} % des matériaux.`);
  const nomPoste = (p) => {
    if (p.poste === 'mur') return MURS[p.materiau].nom;
    if (p.poste === 'cloison') return `${MURS[p.materiau].nom}, entre pièces`;
    if (p.poste === 'sol') return `Sol : ${SOLS[p.materiau].nom.toLowerCase()}`;
    if (p.poste === 'toit') return `Toit : ${TOITS[p.materiau].nom.toLowerCase()}`;
    return p.materiau === eco.PASSAGE ? 'Passage sans porte' : OUVERTURES[p.materiau].nom;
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

  ecrire('**Pas de vitres chez les plus pauvres** : la première chaumière a des volets de bois, la seconde des fenêtres de toile cirée. Le verre arrive avec la maison d’artisan.');

  // ------------------------------------------------------------ Questions
  ecrire('## Ce qui reste à décider', 'Rien pour le moment : toutes les questions posées ont reçu une réponse. Les nombres s’ajusteront en jouant.');

  mkdirSync('docs', { recursive: true });
  writeFileSync('docs/COUTS.md', `${lignes.join('\n').trim()}\n`);
  console.log('docs/COUTS.md écrit.');
} finally {
  await serveur.close();
}
