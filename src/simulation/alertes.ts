import { alertesDesTerres } from './terres';
import { alertesDesAbsents } from './listes-laissees';
import { alertesDesListes, miettes } from './ses-travaux';
import { sansBesoins } from './triche-etat';
import { JOURS_ANNEE } from '../carte/contrat';
import { MEUBLES } from '../donnees/meubles';
import { contoursMonde } from '../modele';
import { centreDeGravite } from '../modele/geometrie';
import { type IdRessource, RESSOURCES } from '../donnees/ressources';
import type { EtatJeu } from '../jeu/contrat';
import type { Vec } from '../rendu/contrat';
import type { Chantier, IdEtape, Personne } from './contrat';
import { A_BOUT, SANTE } from './donnees/besoins';
import { CHAMP } from './donnees/travaux';
import { cultureVivriere } from './cultures';
import { TOUTES_CULTURES } from './donnees/cultures';
import { arbreDeLaCle, arbresAccessibles, cleArbre, jeunesNommes } from './arbres-eau';
import { secheresseDe } from './eau';
import { alerteEntrepots } from './entrepots';
import { alerteRangement, alerteToutRanger, estGardee } from './rangement';
import { RAPPEL_REFUS } from './donnees/vocations';
import { aUnePorte } from './grille';
import { SORTI, prison } from './evasion';
import { maisonOu } from './gens';
import { estCouverte, estFait } from './bati';
import { reste as reste_ } from './caravane';
import { boucheLaPorte } from '../modele/regles';
import { bientotCoupe } from './autre-rive';
import { trouvaille } from './montagne';
import { trouvailles } from './sous-sols';
import { alertesTerre } from './terrassement';
import { creuseDe, logementDe } from './roche';
import { OUTILS } from './donnees/chantiers';
import { quantiteEnClair } from '../economie';
import { chantiersArretes, devisChantier, maisonConseillee, manquePour } from './chantiers';
import { DEBUT_HIVER, provisions } from './provisions';
import { trouverOu } from './lieux';
import { direDette, fermeture, prochainPassage } from './commerce';
import { MARCHAND } from './donnees/commerce';
import { estFemme, joursAvantDepart, metierDit, phrasePlainte, plainteEnCourt } from './embauche';
import { lettres } from './visites';
import { deLuiMeme } from './collecte';
import { aDuFeu, aDuTravail, bloques, boisDeChauffage, joursDeNourriture, lire, quantiteDe } from './lecture';
import { MINUTES_JOUR, type grille, parEtat } from './monde';
import { alertesNature, conseilFacile } from './nature';
import { joursAvantGel, perduAuGel, pillages, resteAMurir, semable } from './champs';
import { alertesBetes } from './attelage';
import { alertesFamilles } from './familles';
import { alertesLecon } from './lecons';
import { alertesLignee } from './lignee-lire';
import type { IdOutil } from './donnees/outils';
import { alertesOutils, raisonOutil } from './outils';
import { horsDesFeux } from './stocks';
import { lieuFerme } from './atteindre';
import { type Travail, estInaccessible, nomCulture, nombreOutils, raisonBlocage, rangementFerme, tousLesTravaux, travailDe } from './travaux';
import { ID_JOUEUR } from './donnees/depart';
import { enAttente } from './ordres';
import { alertesRichesse } from './richesse';
import { alertesEtages, devantSaMine } from './etages';
import { alertesElevage } from './elevage';
import { alertesPrets } from './prets';
import { alertesTenue } from './tenue';
import { alertesMeteo } from './meteo';
import { alertesFours, ouTrouver } from './fours';
import { type RemedeSoif, alertesSoif } from './soif';
import { loinDeSesVivres } from './voyage';
import { alertesVin } from './vin';

/** Prévenir tôt, dire la cause, dire quoi faire (cahier des charges, section 12). Des phrases prêtes à afficher. */

export type NiveauAlerte = 'info' | 'attention' | 'grave';
/** La même alerte en deux lignes courtes, pour le haut de la carte : le sujet, puis ce qui presse. La phrase entière reste à lire et à la voix. */
export interface Court { titre: string; etat: string }
export interface Alerte {
  /** Stable d'une image à l'autre tant que la cause dure. */
  id: string;
  niveau: NiveauAlerte;
  phrase: string;
  /** Celles qui peuvent être graves, en court. Sans elle, la phrase entière se montre. */
  court?: Court;
  /** Ce qui ne va pas, en un mot, quand la phrase change de détails d'une heure à l'autre : écartée, l'alerte ne revient que si la cause change. */
  cause?: string;
  /** Les lieux dont elle parle (`lireEntrepots`) : elle s'ouvre sur leurs quantités à garder. */
  entrepots?: readonly string[];
  /** Endroit à montrer. */
  ou?: Vec;
  personneId?: string;
  /** La famille dont on parle : sa petite carte s'ouvre (`lireFamilles`). */
  familleId?: string;
  /** Elle mène à Royaume, Gens, Ma famille. */
  maFamille?: true;
  /** Un bouton qui y remédie : `taillerOutilDeBois(etat, outil)`. S'il est possible, et ce qu'il coûte : `tailleOutil(etat, outil)`. */
  action?: { genre: 'tailler_outil'; outil: IdOutil; nom: string };
  /** Un bouton contre la soif, ou pour rentrer manger, à part de `action` : la commande de chaque genre est dite avec `RemedeSoif` (`soif.ts`). */
  remede?: RemedeSoif;
  /** Un bouton qui met un meuble en main : `type` à poser dans `maisonId`, `nom` à écrire dessus (« Poser un foyer »). À part d'`action`, que l'écran lit déjà pour les outils. */
  poser?: { type: string; nom: string; maisonId?: string };
}
/** Le feu le plus simple : celui que l'on propose à qui n'en a pas. */
const FOYER = 'foyer';

/** On parle de l'hiver tant de jours d'avance. */
const AVANT_HIVER = 20;
/** Sans feu, c'est grave dès tant de jours avant l'hiver : le temps de trouver des pierres et de le bâtir. */
const FEU_PRESSE = 12;
/** Santé (0..1) sous laquelle on prévient, même quand rien ne l'affaiblit à cet instant. */
const SANTE_BASSE = 0.5;
/** Jours de nourriture sous lesquels on prévient, puis on s'alarme. */
const NOURRITURE = { attention: 6, grave: 2 };
/** Bûches à avoir pour passer l'hiver au chaud. */
const BOIS_HIVER = 20;

/** Aucune sortie, même par une porte tenue fermée ou par-dessus une clôture basse. */
const enferme = (m: Parameters<typeof grille>[0], p: Personne): boolean => prison(m, p) !== null;
const majuscule = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
const jours = (n: number): string => `${n} jour${n > 1 ? 's' : ''}`;
/** « Tu as faim » pour le joueur, « Aubin a faim » pour un autre. */
const dire = (p: Personne, tu: string, il: string): string => (p.id === ID_JOUEUR ? `Tu ${tu}` : `${p.nom} ${il}`);

/** Le même, en court : « Toi » ou son nom, puis son état. */
const courtDe = (p: Personne, tu: string, il: string): Court => (p.id === ID_JOUEUR ? { titre: 'Toi', etat: tu } : { titre: p.nom, etat: il });
/** Un besoin, en court : « il a froid », « tu as froid ». */
const BESOINS_COURTS = { 'la faim': 'faim', 'le froid': 'froid', 'la soif': 'soif', 'le manque de sommeil': 'sommeil' } as const;
/** Une matière, en court : « 12 / 24 paille ». */
const matiereCourte = (r: IdRessource): string => (r === 'bois' ? 'bûches' : RESSOURCES[r].nom.toLowerCase());

/** Tout ce que le joueur doit savoir, du plus grave au plus léger. À demander une fois par seconde, pas à chaque image. */
export const alertes = parEtat((recu: EtatJeu): readonly Alerte[] => {
  const m = lire(recu);
  if (!m) return [];
  // Ce qu'on vient de poser compte déjà.
  const { etat } = m;
  const res: Alerte[] = [];
  const dit = (id: string, niveau: NiveauAlerte, phrase: string, plus: Pick<Alerte, 'ou' | 'personneId' | 'poser' | 'remede' | 'court'> = {}): void => void res.push({ id, niveau, phrase, ...plus });

  // Sans besoins (premiers morceaux du chapitre 3), on compte la nourriture mais personne n'a faim ni froid : rien à craindre de l'hiver.
  const vit = !m.sim.seulement;
  if (m.sim.seulement === 'deplacements') return res;

  const vivres = provisions(m);
  // Ce qu'on conseille de semer pour manger : toujours le plus simple.
  const facile = TOUTES_CULTURES[cultureVivriere(m)];
  const nourrit = (p: { culture: keyof typeof TOUTES_CULTURES }): boolean => TOUTES_CULTURES[p.culture].vivriere === true;
  // Manger. Le conseil dépend de ce qui est possible aujourd'hui.
  const conseil = (): { dire: string; ou?: Vec } => {
    if (m.sim.parcelles.some((p) => p.phase === 'mure')) return { dire: 'récolte ce qui est mûr' };
    const legumes = m.sim.parcelles.filter((p) => nourrit(p) && p.phase === 'pousse' && !perduAuGel(p, m.jour));
    // Seulement ce qu'il y a vraiment à toucher quelque part.
    const [fruits, racines] = [trouverOu(m.etat, 'fruits'), trouverOu(m.etat, 'legumes')];
    // Pêcher ou tendre un collet : le plus facile avant la première récolte (`nature.ts`), et quand il n'y a rien d'autre.
    const geste = !m.sim.moissonne || (!fruits && !racines) ? conseilFacile(m) : null;
    const ou = geste?.ou ?? fruits ?? racines;
    const cueillir = geste ? geste.dire : fruits ? 'ramasse des baies en tenant le doigt sur un buisson' : racines ? 'déterre des racines en tenant le doigt sur une fougère' : null;
    if (legumes.length) return { dire: `${legumes.length === 1 ? TOUTES_CULTURES[legumes[0]!.culture].mots.ton : 'tes légumes'} seront ${legumes.length === 1 ? TOUTES_CULTURES[legumes[0]!.culture].mots.pasMur.split(' ').at(-1) : 'mûrs'} dans ${jours(Math.min(...legumes.map((p) => resteAMurir(p, m.jour))))}${cueillir ? ` ; d’ici là, ${cueillir}` : ''}`, ...(ou && { ou }) };
    const attend = m.sim.parcelles.find((p) => nourrit(p) && (p.phase === 'friche' || p.phase === 'bechee') && semable(p, m.jour));
    if (attend) return { dire: `ton champ ${TOUTES_CULTURES[attend.culture].mots.de} n’est pas encore semé, ${attend.priorite > 1 ? 'il s’en occupe avant le reste' : 'remets-le en priorité normale'}${cueillir ? ` ; d’ici là, ${cueillir}` : ''}`, ou: ou ?? attend };
    if (vivres.semable) return { dire: `trace un champ ${facile.mots.de} de ${Math.max(20, vivres.aSemer)} m², ${facile.mots.pasMur.split(' ')[0]} poussent en ${facile.jours === 10 ? 'dix' : facile.jours} jours${cueillir ? ` ; d’ici là, ${cueillir}` : ''}`, ...(ou && { ou }) };
    return cueillir && ou ? { dire: cueillir, ou } : { dire: 'plus rien ne pousse avant le printemps, repose-toi près du feu' };
  };
  const nourriture = (niveau: NiveauAlerte, debut: string, court?: Court): void => {
    const { dire: quoi, ou } = conseil();
    dit('nourriture', niveau, `${debut} : ${quoi}.`, { ...(ou && { ou: { x: ou.x, y: ou.y } }), ...(court && { court }) });
  };
  /** Ce qui comblerait ce manque, en quantités : semer s'il est encore temps, sinon cueillir, sinon acheter ou se restreindre. */
  const quoiFaire = (manque: number, aSemer: number): string => {
    const bouches = Math.max(1, m.sim.personnes.filter((p) => p.statut !== 'libre').length);
    const paniers = Math.ceil((manque * bouches) / 0.8);
    const [fruits, racines] = [trouverOu(m.etat, 'fruits'), trouverOu(m.etat, 'legumes')];
    const cueillir = fruits || racines ? `ramasse ${paniers} paniers de ${fruits ? 'baies' : 'racines'}` : null;
    if (aSemer > 0) return `sème encore ${aSemer} m² ${facile.mots.de} d’ici ${jours(Math.max(1, vivres.delai))}${cueillir ? `, ou ${cueillir}` : ''}`;
    if (cueillir) return cueillir;
    const { dans } = prochainPassage(m.jour, m.sim.familles?.village?.reputation);
    return Number.isFinite(dans) && dans < 20 && m.sim.visiteurs ? `achète du pain au marchand, il passe dans ${jours(Math.max(1, dans))}` : 'dès le printemps, déterre des racines et sème des légumes';
  };
  // Ressemer : la première récolte ne suffit pas à passer l'hiver, et le jeu doit le dire à temps.
  if (vit && vivres.aSemer >= 20 && m.sim.moissonne && m.climat.saison !== 'hiver' && m.climat.saison !== 'printemps') {
    const vide = m.sim.parcelles.find((p) => nourrit(p) && p.phase === 'friche');
    dit('ressemer', vivres.delai <= 5 ? 'attention' : 'info', vide
      ? `Ton champ moissonné peut encore donner une récolte avant l’hiver : laisse-le ressemer d’ici ${jours(Math.max(1, vivres.delai))}.`
      : `Sème encore ${vivres.aSemer} m² ${facile.mots.de} d’ici ${jours(Math.max(1, vivres.delai))}, pour passer l’hiver.`, vide && { ou: { x: vide.x, y: vide.y } });
  }
  const reste = joursDeNourriture(etat);
  const n = Math.floor(reste);
  if (!vit) void 0;
  else if (reste < 0.05) nourriture('grave', 'Il n’y a plus rien à manger', { titre: 'Rien à manger', etat: 'Cherche des vivres' });
  else if (n < NOURRITURE.grave) nourriture('grave', `Il reste ${n < 1 ? 'moins d’un jour' : jours(n)} de nourriture`, n < 1 ? { titre: 'Fin des vivres', etat: 'Moins d’un jour' } : { titre: `${jours(n)} de vivres`, etat: 'Il en faut vite' });
  else if (n < NOURRITURE.attention) nourriture('attention', `Il reste ${jours(n)} de nourriture`);

  // Sa maison couverte, et le feu qui lui manque : on le dit dès le toit posé, bien avant l'hiver.
  const logis = m.etat.maisons.filter((h) => aUnePorte(h) && estCouverte(m.etat, h));
  const feuEnProjet = m.sim.chantiers.find((c) => c.genre === 'meuble' && MEUBLES[c.type ?? '']?.categorie === 'cuisson');
  const aPoser = feuEnProjet ? {} : { poser: { type: FOYER, nom: 'Poser un foyer', ...(logis[0] && { maisonId: logis[0].id }) }, ...(logis[0] && { ou: centreDeGravite(contoursMonde(logis[0])) }) };
  const cru = vit && !aDuFeu(etat) && ['ble', 'riz', 'farine', 'viande', 'poisson'].some((r) => quantiteDe(etat, r as 'ble') > 1);
  if (cru) dit('cuire', 'attention', feuEnProjet ? 'Tu as de quoi cuisiner, mais ton feu n’est pas encore fait. Le blé et la viande ne se mangent pas crus.' : 'Tu as de quoi cuisiner, mais pas de feu : pose un foyer. Le blé et la viande ne se mangent pas crus.', aPoser);
  const messager = m.sim.personnes.find((p) => p.visite?.etape === 'aller');
  // Il ne descend pas sous la montagne : il attend en haut.
  const auFond = m.sim.personnes.some((p) => p.id === ID_JOUEUR && devantSaMine(m, p));
  if (messager) dit('messager', 'info', auFond ? 'Un messager t’attend à l’entrée de la mine.' : 'Le messager du seigneur te cherche : il a une lettre pour toi.', { ou: { x: messager.x, y: messager.y } });
  if (lettres(etat).some((l) => !l.lue)) dit('lettre', 'info', 'Une lettre t’attend : lis-la.');
  const repit = Math.ceil(((m.sim.grace ?? 0) - m.sim.pas) / MINUTES_JOUR);
  if (repit > 0) dit('repit', 'info', `Tu as encore ${jours(repit)} pour t’installer : d’ici là, ni la faim ni le froid ne t’affaiblissent.`);
  const o = m.sim.outillage;
  if (m.sim.outils) res.push(...alertesOutils(m, tousLesTravaux(m)), ...alertesLecon(m));
  const seul = !m.sim.outils && nombreOutils(m) === 1;
  if (seul && (o.fortune ? o.usureFortune > OUTILS.fortune.duree * OUTILS.alerte : o.usureFer > OUTILS.fer.duree * OUTILS.alerte)) dit('outil', 'attention', 'Ton dernier outil va bientôt casser : garde deux bûches pour en tailler un en bois.');

  // La maison en pièces attend dans la caravane.
  const chariot = m.sim.caravane;
  if (vit && chariot && !m.etat.maisons.length && reste_(chariot).mur >= 10) dit('caravane', 'info', 'Ta caravane porte une maison en pièces, avec son lit : trace-la où tu veux, elle sera montée en deux ou trois jours.', { ou: { x: chariot.x, y: chariot.y } });

  // Et le lit, une fois la maison couverte. Une halle n'en est pas une : sans porte, on y dort comme dehors.
  if (vit && chariot && reste_(chariot).lit >= 1 && logis.length && !m.etat.meubles.some((f) => MEUBLES[f.type]?.categorie === 'lit')) dit('poser_lit', 'info', 'Ta maison a un toit : pose ton lit, il t’attend tout monté dans ta caravane.', { ou: { x: chariot.x, y: chariot.y } });

  // L'hiver.
  const dansLAnnee = m.jour % JOURS_ANNEE;
  const avant = Math.ceil(DEBUT_HIVER - dansLAnnee);
  const enHiver = m.climat.saison === 'hiver';
  if (vit && !enHiver && avant > AVANT_HIVER && !feuEnProjet && !cru && logis.length && !aDuFeu(etat)) dit('feu', 'info', 'Ta maison n’a pas encore de feu : pose un foyer. Il sert à cuisiner, et sans lui l’hiver est très dur.', aPoser);
  if (vit && (enHiver || avant <= AVANT_HIVER)) {
    const quand = enHiver ? 'C’est l’hiver' : `L’hiver arrive dans ${jours(avant)}`;
    const quandCourt = enHiver ? 'C’est l’hiver' : `Hiver dans ${jours(avant)}`;
    const niveau: NiveauAlerte = enHiver || avant <= 6 ? 'grave' : 'attention';
    const maisons = logis;
    const { demeures } = creuseDe(m.etat);
    const dans = (test: (type: string) => boolean): boolean => m.etat.meubles.some((f) => test(f.type) && estFait(m.etat, f.id) && ((ou) => maisons.some((h) => h.id === ou) || demeures.some((d) => d.id === ou))(logementDe(m.etat, f)));
    /** Où en est ce chantier dont on a besoin avant l'hiver : ce qui manque vraiment, et non toujours « mets-le en priorité ». */
    const presser = (id: 'toit' | 'feu', debut: string, c: Chantier, jusqua?: IdEtape): void => {
      const titre = id === 'toit' ? 'Toit pas fini' : 'Feu pas fini';
      const manque = manquePour(m.etat, c, jusqua);
      const ici = { ou: { x: c.x, y: c.y } };
      if (manque.length) {
        const premier = manque[0]!;
        const comment = ouTrouver(m.etat, premier.ressource);
        const ou = trouverOu(m.etat, premier.ressource);
        const reste = devisChantier(m.etat, c.id)?.jours ?? 0;
        const { l, h } = maisonConseillee(m.etat);
        const trop = c.genre === 'maison' && !enHiver && reste > avant && m.etat.maisons.some((x) => x.id === c.id);
        return dit(id, niveau, `${debut} : il manque ${manque.slice(0, 2).map((x) => quantiteEnClair(x.ressource, x.manque)).join(' et ')}${trop ? `. Elle ne sera pas prête à temps, une maison de ${l} mètres sur ${h} le serait.` : comment ? `. ${comment.charAt(0).toUpperCase()}${comment.slice(1)}.` : '.'}`, { ...(ou ? { ou: { x: ou.x, y: ou.y } } : ici), court: { titre, etat: `${premier.faut - premier.manque} / ${premier.faut} ${matiereCourte(premier.ressource)}` } });
      }
      const encore = jours(Math.max(1, Math.ceil(devisChantier(m.etat, c.id)?.jours ?? 1)));
      dit(id, niveau, c.priorite < 3 ? `${debut} : mets ce chantier en priorité, pour qu’on le finisse d’abord.` : `${debut} : tout est là, encore ${encore} d’ouvrage.`, { ...ici, court: { titre, etat: c.priorite < 3 ? 'Mets-le en priorité' : `Encore ${encore}` } });
    };
    const enCours = m.sim.chantiers.find((c) => c.genre === 'maison' && m.etat.maisons.some((h) => h.id === c.id && aUnePorte(h) && !estCouverte(m.etat, h)));
    const foyer = feuEnProjet;
    const chezSoi = maisons.length > 0 || demeures.length > 0;
    if (!chezSoi && enCours) presser('toit', `${quand} et ta maison n’a pas encore de toit`, enCours, 'toit');
    else if (!chezSoi) dit('toit', niveau, m.etat.maisons.some((h) => !aUnePorte(h)) ? `${quand} et ta maison n’a pas de porte : ajoute-en une.` : `${quand} et tu n’as pas de toit : trace une petite maison de ${maisonConseillee(m.etat).l} mètres sur ${maisonConseillee(m.etat).h}, avec une porte.`, { court: { titre: m.etat.maisons.some((h) => !aUnePorte(h)) ? 'Pas de porte' : 'Pas de toit', etat: quandCourt } });
    else if (!dans((t) => MEUBLES[t]?.categorie === 'cuisson')) foyer ? presser('feu', `${quand} et ton feu n’est pas encore fait`, foyer) : dit('feu', avant <= FEU_PRESSE ? 'grave' : niveau, `${quand} et ta maison n’a pas de feu : pose un foyer.`, { ...aPoser, court: { titre: 'Pas de feu', etat: quandCourt } });
    else if (boisDeChauffage(etat) < BOIS_HIVER / (enHiver ? 4 : 1)) dit('bois', enHiver ? 'grave' : 'attention', `${quand} : garde au moins ${BOIS_HIVER} bûches pour le feu, tu en as ${Math.floor(boisDeChauffage(etat))}.`, { court: { titre: 'Peu de bois', etat: `${Math.floor(boisDeChauffage(etat))} / ${BOIS_HIVER} bûches` } });
    const { voulu, manque, enTerre, aSemer } = vivres;
    if (manque > 1 && n >= NOURRITURE.attention) {
      const champs = enTerre >= 1 ? ` et tes champs en donneront ${Math.floor(enTerre)}` : '';
      dit('provisions', !enHiver && avant > 6 ? 'attention' : n < voulu / 2 ? 'grave' : 'attention', `${quand} : il faut ${jours(Math.ceil(voulu))} de nourriture pour tenir jusqu’aux récoltes. Tu en as ${n}${champs}. ${majuscule(quoiFaire(manque, aSemer))}.`, { court: { titre: 'Peu de vivres', etat: `${n} / ${jours(Math.ceil(voulu))}` } });
    }
  }

  const roche = trouvaille(m);
  for (const x of alertesTerre(m)) dit(x.id, 'info', x.phrase, { ou: x.ou });
  if (roche) dit('roche', 'info', roche.phrase, { ou: roche.ou });
  for (const t of trouvailles(m)) dit(`trouve-${t.ressource}`, 'info', t.phrase, { ou: t.ou });
  if (vit && m.sim.visiteurs && prochainPassage(m.jour, m.sim.familles?.village?.reputation).dans === 1) dit('marchand', 'info', 'Le marchand passe demain : prépare ce que tu veux vendre.');

  // Les gens.
  const litPose = vit && m.etat.meubles.some((f) => MEUBLES[f.type]?.categorie === 'lit' && !estFait(m.etat, f.id));
  for (const p of m.sim.personnes) {
    // Au féminin pour une femme.
    const e = estFemme(p) ? 'e' : '';
    const la = { personneId: p.id, ou: { x: p.x, y: p.y } };
    if (m.sim.visiteurs && p.etal?.etape === 'tenir') dit('marchand', 'info', `Le marchand est là jusqu’à ${fermeture(m, p.etal)} h : ${m.sim.marchandDoit || p.etal.rendu ? `${direDette(m.sim.marchandDoit, p.etal.rendu)}.` : 'va le voir pour vendre et acheter.'}`, la);
    if (m.sim.visiteurs && p.venue?.etape === 'attendre') dit(`journalier:${p.id}`, 'info', `${p.nom}, ${metierDit(p).toLowerCase()}, cherche du travail : va lui parler.`, la);
    if (m.sim.visiteurs && p.venue?.etape === 'repartir' && p.venue.motif) dit(`depart:${p.id}`, 'info', p.venue.motif, la);
    const plainte = phrasePlainte(m, p);
    if (plainte) dit(`plainte:${p.id}`, joursAvantDepart(m, p) <= 1 ? 'grave' : 'attention', plainte, { ...la, court: { titre: p.nom, etat: plainteEnCourt(m, p) } });
    if (p.statut === 'libre') continue;
    const plus = { personneId: p.id, ou: { x: p.x, y: p.y } };
    const b = p.besoins;
    if (p.refus && m.sim.pas - p.refus.pas < RAPPEL_REFUS * 60) dit(`ordre:${p.id}`, 'attention', p.refus.phrase, plus);
    if (enAttente(p)) dit(`voix:${p.id}`, 'info', `${p.nom} n’a pas entendu ton ordre : approche-toi, ou ${e ? 'elle' : 'il'} le recevra à son retour.`, plus);
    const coupe = bientotCoupe(m, p);
    if (coupe) dit(`gue:${p.id}`, 'attention', dire(p, 'es de l’autre côté du gué', 'est de l’autre côté du gué') + ` : l’hiver le ferme ${coupe.jours === 1 ? 'demain' : `dans ${coupe.jours} jours`}.`, { ...plus, remede: { genre: 'passer_le_gue' as const, nom: 'Faire rentrer', personneId: p.id } });
    const maison = maisonOu(m, p);
    // Une chose posée devant la porte, un mur refermé : ce dont il a besoin est dehors. Il s'ouvre un passage de lui-même ; on dit pourquoi, jusqu'à ce que le joueur y remédie.
    const geole = p.sorti && prison(m, p.sorti) ? p.sorti : null;
    const sans = maison && !aUnePorte(maison);
    if (geole || sans || p.activite.genre === 'se_frayer' || (p.etage === undefined && Math.max(b.faim, b.froid, b.soif ?? 0) >= 0.5 && enferme(m, p))) {
      const close = geole ? maisonOu(m, geole) : maison;
      const { objet, porte } = close && aUnePorte(close) ? boucheLaPorte(m.etat, close) : { objet: null, porte: null };
      const remede = close && !aUnePorte(close) ? 'perce une porte dans cette maison.' : objet ? 'quelque chose bouche la sortie. Déplace ce qui est devant la porte.' : close ? 'des murs ou une clôture ferment la sortie. Ouvre un passage devant la porte.' : null;
      // Elle mène à ce qu'il faut déplacer, pas à celui qui attend derrière.
      const ou = objet ?? porte ?? geole;
      const passage = geole ? ['ouvre un passage dans ce qui ferme cet endroit.', 'ouvre un passage dans ce qui ferme cet endroit.'] as const : ['ouvre un passage dans ce qui t’entoure.', 'ouvre un passage dans ce qui l’entoure.'] as const;
      const [toi, lui] = geole ? [`étais enfermé : tu es sorti ${SORTI[geole.par]}. `, `était enfermé${e} : ${e ? 'elle est sortie' : 'il est sorti'} ${SORTI[geole.par]}. `] : ['es enfermé : ', `est enfermé${e} : `];
      const suite = (x: string): string => (geole ? majuscule(x) : x);
      const court = courtDe(p, ...((fin: string) => [`Enfermé, ${fin}`, `Enfermé${e}, ${fin}`] as const)(close && !aUnePorte(close) ? 'sans porte' : objet ? 'porte bouchée' : 'sans passage'));
      dit(`enferme:${p.id}`, geole ? 'attention' : 'grave', dire(p, toi + suite(remede ?? passage[0]), lui + suite(remede ?? passage[1])), { ...plus, ...(!geole && { court }), ...(ou && { ou: { x: ou.x, y: ou.y } }) });
    }
    const cause = b.faim >= SANTE.bout ? 'la faim' : b.froid >= SANTE.bout ? 'le froid' : (b.soif ?? 0) >= SANTE.bout ? 'la soif' : b.sommeil >= SANTE.bout && p.activite.genre !== 'dormir' ? 'le manque de sommeil' : null;
    const sansFeu = cause === 'le froid' && !aDuFeu(etat) && logis.length > 0 && !feuEnProjet;
    const avecFoyer = sansFeu ? { ...plus, poser: { type: FOYER, nom: 'Poser un foyer', maisonId: logis[0]!.id } } : plus;
    // Perdu loin de tout : « la faim » ne dirait pas qu'il y a de quoi manger chez lui.
    const chez = loinDeSesVivres(m, p);
    if (chez) {
      dit(`loin:${p.id}`, 'grave', dire(p, 'as faim, trop loin de tes vivres : rentre manger.', `a faim, trop loin de ses vivres : rappelle-${e ? 'la' : 'le'} près de toi.`), { ...plus, court: courtDe(p, 'Faim, loin de tout', 'Faim, loin de tout'), ...(p.id === ID_JOUEUR && { remede: { genre: 'rentrer' as const, nom: 'Rentrer' } }) });
      if (!cause || cause === 'la faim') continue;
    }
    const sent = cause && BESOINS_COURTS[cause];
    const etatCourt = (debut: string): Court => courtDe(p, `${debut}, tu as ${sent}`, `${debut}, ${e ? 'elle' : 'il'} a ${sent}`);
    if (p.alite !== undefined || p.sante <= A_BOUT.plancher) dit(`sante:${p.id}`, 'grave', dire(p, 'es à bout : tu gardes le lit.', `est à bout : ${e ? 'elle' : 'il'} garde le lit.`) + (cause ? ` La cause : ${cause}.${sansFeu ? ' Pose un foyer dans ta maison.' : ''}` : ''), { ...avecFoyer, court: sent ? etatCourt('À bout') : courtDe(p, 'À bout de forces', 'À bout de forces') });
    else if (cause) dit(`sante:${p.id}`, 'grave', dire(p, `t’affaiblis. La cause : ${cause}.`, `s’affaiblit. La cause : ${cause}.`) + (sansFeu ? ' Pose un foyer dans ta maison.' : ''), { ...avecFoyer, court: etatCourt('Faible') });
    else if (p.sante < SANTE_BASSE) dit(`sante:${p.id}`, 'attention', dire(p, 'es affaibli et travailles lentement : mange, dors dans un lit et reste au chaud, la santé revient en quelques jours.', `est affaibli${e} et travaille lentement : ${e ? 'qu’elle' : 'qu’il'} mange, dorme dans un lit et reste au chaud, la santé revient en quelques jours.`), plus);
    if (b.faim >= 0.5 && b.faim < SANTE.bout) dit(`faim:${p.id}`, 'attention', dire(p, 'as faim et travailles moins vite.', 'a faim et travaille moins vite.'), plus);
    if (b.froid >= 0.5 && b.froid < SANTE.bout) dit(`froid:${p.id}`, 'attention', dire(p, 'as froid : il faut un toit et un feu.', 'a froid : il faut un toit et un feu.'), plus);
    if (p.moral < 0.42) dit(`moral:${p.id}`, 'info', dire(p, 'te lasses de manger toujours la même chose : varie et cuisine.', 'se lasse de manger toujours la même chose : varie et cuisine.'), plus);
    if (p.activite.genre === 'dormir' && p.activite.etape === 'faire' && !p.activite.meubleId) {
      // Un lit posé, pas encore installé : inutile d'en réclamer un autre.
      if (litPose) dit(`lit:${p.id}`, 'info', dire(p, 'dors encore par terre. Ton lit est posé : il sera installé bientôt.', 'dort encore par terre. Ton lit est posé : il sera installé bientôt.'), plus);
      else dit(`lit:${p.id}`, 'info', maison ? dire(p, 'dors par terre : un lit te reposerait mieux.', `dort par terre : un lit ${e ? 'la' : 'le'} reposerait mieux.`) : dire(p, 'dors dehors et te reposes mal : il te faut un toit et un lit.', 'dort dehors et se repose mal : il lui faut un toit et un lit.'), plus);
    } else if (b.sommeil >= 0.85) dit(`sommeil:${p.id}`, 'attention', dire(p, 'manques de sommeil et travailles moins vite.', 'manque de sommeil et travaille moins vite.'), plus);
  }

  // Les champs qui vont se perdre.
  const sec = vit ? secheresseDe(m) : null;
  if (sec && (!sec.enCours || sec.champs.length)) {
    const champ = m.sim.parcelles.find((p) => p.id === (sec.champs.find((x) => x.eau) ?? sec.champs[0])?.parcelleId);
    dit('secheresse', sec.enCours ? 'attention' : 'info', sec.phrase, champ && { ou: { x: champ.x, y: champ.y } });
  }
  // Rien de grave, ils poussent seulement moins vite : à savoir, quand personne ne le fera sans que le joueur le demande.
  const secs = vit && !m.sim.personnes.some((p) => p.statut === 'solde' || p.ordres.some((o) => arbreDeLaCle(o.cle) !== undefined)) ? arbresAccessibles(m) : [];
  if (secs.length) dit('arbres_soif', 'info', secs.length > 1 ? `${secs.length} jeunes arbres ont soif et grandissent moins vite : tiens le doigt sur l’un d’eux pour l’arroser.` : `${majuscule(jeunesNommes(m, cleArbre(secs[0]!.id)))} a soif et grandit moins vite : tiens le doigt dessus pour l’arroser.`, { ou: { x: secs[0]!.x, y: secs[0]!.y } });
  const pilles = new Map(pillages(etat).map((x) => [x.parcelleId, x]));
  for (const p of m.sim.parcelles) {
    const ou = { ou: { x: p.x, y: p.y } };
    const { mots } = TOUTES_CULTURES[p.culture];
    const gel = joursAvantGel(m.jour, p.culture);
    const pousse = p.phase === 'pousse';
    if (!pousse && p.phase !== 'mure') continue;
    const attente = CHAMP.attente - (m.sim.pas - p.depuis) / MINUTES_JOUR;
    if (pousse && perduAuGel(p, m.jour)) dit(`gel:${p.id}`, 'attention', `${majuscule(mots.ton)} ${mots.pasMur.split(' ').slice(1).join(' ')} avant le gel : ${mots.perdu}.`, ou);
    else if (gel <= CHAMP.avertirGel && !pousse) dit(`gel:${p.id}`, gel <= 3 ? 'grave' : 'attention', `Moissonne ${mots.ton} avant le gel : il arrive dans ${jours(Math.max(1, Math.floor(gel)))}.`, { ...ou, court: { titre: 'Moissonne vite', etat: `Gel dans ${jours(Math.max(1, Math.floor(gel)))}` } });
    else if (!pousse && attente < 5) dit(`champ:${p.id}`, 'attention', `${nomCulture(p.culture)} : la récolte est mûre et sera perdue dans ${jours(Math.max(1, Math.ceil(attente)))}.`, ou);
    if ((pilles.get(p.id)?.part ?? 0) > 0.3) dit(`oiseaux:${p.id}`, 'attention', pousse ? 'Les oiseaux mangent ton semis : pose un épouvantail.' : `Les oiseaux mangent ${mots.ton} ${mots.pasMur.split(' ').at(-1)} : moissonne vite, ou pose un épouvantail.`, ou);
  }

  // Le travail arrêté : une phrase par raison.
  const dites = new Set<string>();
  const perdu = vit ? alerteRangement(m) : null;
  if (perdu) dit('ranger', 'info', perdu.phrase, { ou: perdu.ou });
  // Il range de lui-même quand il n'a rien d'autre à faire (`rangerAuRepos`) ; occupé, trop loin, ou la case décochée, l'ordre « Tout ranger » reste utile : on le rappelle doucement.
  const attend = vit ? alerteToutRanger(m) : null;
  if (attend) dit('tout_ranger', 'info', attend.phrase, { ou: attend.ou });
  const manque = vit ? alerteEntrepots(m) : null;
  if (manque) res.push({ id: 'entrepots', niveau: 'info', phrase: manque.phrase, cause: manque.cause, entrepots: manque.lieux.map((l) => l.cle), ou: { x: manque.lieux[0]!.x, y: manque.lieux[0]!.y } });
  for (const { travail: t, raison } of bloques(m)) {
    if (deLuiMeme(m, t.cle) || miettes(m, t)) continue;
    // L'outil qui manque a déjà sa phrase, avec son bouton.
    if (dites.has(raison) || (m.sim.outils && raisonOutil(m, t) === raison)) continue;
    // Un tas de vivres n'est pas un ennui : l'alerte `ranger` en parle, doucement, et seulement s'il se perd. Sauf quand sa réserve est là, mais enfermée.
    if (m.sim.cuisine && t.genre === 'ranger' && Object.keys(m.sim.stocks.find((s) => t.cle === `g:${s.id}`)?.contenu ?? {}).every((r) => estGardee(r as IdRessource)) && !rangementFerme(m, t)) continue;
    dites.add(raison);
    dit(`travail:${t.cle}`, t.genre === 'garnir_feu' ? 'grave' : t.genre === 'semer' || t.genre === 'glaner' ? 'info' : 'attention', raison, { ou: { x: t.x, y: t.y }, ...(t.cle[0] === 'b' && { court: feuEnCourt(m, t) }) });
  }
  for (const c of vit ? chantiersArretes(m, (cle) => { const t = travailDe(m, cle); return t && raisonBlocage(m, t); }) : []) dit(`arret:${c.id}`, 'attention', c.phrase, { ou: { x: c.x, y: c.y } });
  if (vit) res.push(...alertesDesListes(m, dites), ...alertesDesAbsents(m), ...alertesDesTerres(m));
  const { tasDegage } = m.sim;
  if (tasDegage && m.sim.pas - tasDegage.pas < MINUTES_JOUR / 2) dit('tas_degage', 'info', 'Un tas s’était trouvé pris sous un mur : le voilà remis à côté, à portée de main.', { ou: { x: tasDegage.x, y: tasDegage.y } });
  // Un arbre choisi, son personnage au repos, et personne qui coupe : sans liste, ses gens n'abattent pas.
  const aAbattre = m.sim.taches.filter((t) => t.genre === 'abattre' && t.pour === undefined).length;
  const [moi, eux] = [m.sim.personnes.find((p) => p.id === ID_JOUEUR), m.sim.personnes.filter((p) => p.statut === 'solde')];
  const nulNeCoupe = vit && aAbattre > 0 && eux.length > 0 && !(moi?.autonome && m.sim.travailSeul !== false) && !eux.some((p) => p.consignes.some((c) => c.travaux.includes('abattre')));
  if (nulNeCoupe) dit('abattre', 'attention', `${aAbattre > 1 ? `${aAbattre} arbres attendent` : 'Un arbre attend'} d’être coupé${aAbattre > 1 ? 's' : ''}, et personne n’a « Couper du bois » dans ses travaux : ajoute-le dans Gens.`);
  if (!nulNeCoupe && m.sim.travailSeul !== false && !aDuTravail(m) && !m.sim.personnes.some((p) => p.activite.halte || p.activite.genre === 'se_deplacer')) dit('oisif', 'info', 'Il n’y a rien à faire : tiens le doigt sur un arbre à couper, trace un champ à semer, ou fauche des herbes hautes.');

  const rang = { grave: 0, attention: 1, info: 2 };
  if (m.sim.prets) res.push(...alertesPrets(m));
  if (m.sim.roles?.tenue) res.push(...alertesTenue(m));
  if (vit) res.push(...alertesLignee(m));
  res.push(...alertesFamilles(m), ...alertesNature(m), ...alertesBetes(m));
  if (m.sim.richesse) res.push(...alertesRichesse(m));
  if (m.sim.soif) res.push(...alertesSoif(m));
  if (m.sim.montagne?.filons) res.push(...alertesEtages(m));
  if (m.sim.fours) res.push(...alertesFours(m));
  if (m.sim.elevage) res.push(...alertesElevage(m));
  if (m.sim.meteo) res.push(...alertesMeteo(m));
  if (m.sim.vin) res.push(...alertesVin(m));
  return (nulBesoin(m) ? res.filter((a) => !DES_BESOINS.test(a.id)) : res).sort((a, b) => rang[a.niveau] - rang[b.niveau]);
});
/** Un feu que l'on ne peut pas garnir : ce qu'il en reste, et la vraie cause. Plus une bûche ailleurs ; du bois, mais nul ne peut le prendre ; ou nul chemin jusqu'au feu. */
function feuEnCourt(m: NonNullable<ReturnType<typeof lire>>, t: Travail): Court {
  const reste = m.sim.stocks.find((s) => `b:${s.id}` === t.cle)?.contenu.bois ?? 0;
  return { titre: reste > 0.01 ? 'Le feu s’éteint' : 'Le feu est éteint', etat: estInaccessible(m, t.cle) || lieuFerme(m, t) ? 'Aucun chemin' : horsDesFeux(m, 'bois') > 0.01 ? 'Bois hors d’atteinte' : 'Plus de bois' };
}
/** Triche : plus personne ici n'a faim, soif, sommeil ni froid. Rien de ce qui les annonce n'a donc à se dire. */
const nulBesoin = (m: NonNullable<ReturnType<typeof lire>>): boolean => !!m.sim.triche?.allumee && m.sim.personnes.every((p) => p.statut === 'libre' || sansBesoins(m.sim, p));
const DES_BESOINS = /^(nourriture|ressemer|cuire|repit|feu|toit|bois|provisions|soif|eau|lit|faim|froid|sommeil|sante|loin)(_|:|$)/;
