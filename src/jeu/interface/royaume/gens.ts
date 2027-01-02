import { de } from '../../../economie/elision';
import { nomDePage } from './rubriques';
import { type VueLumiere, placeLumiere, lireDepotConfie, lireDepotsAConfier, CATEGORIES_TRAVAUX, SE_PEINT, donnerListeLaissee, type ZoneDeTravail, NOM_QUALITE, OUTILS_VRAIS, donnerOutil, reglerQualite, nombreDeCases, sesOutils as lireSesOutils, travauxAConfier, travauxIci, travauxSansMetier, BABILLARD, BOUQUETS, type Consigne, type GenreTravail, type IdOutil, type IdQualite, ID_JOUEUR, TRAVAUX, type VuePlaces, TRAVAUX_A_CONFIER, allerA, donnerConsignes, engager, lirePlaces, nommerIntendant, ordonner, payer, preparerAvis, rappelerBras, reglerAutonomie, reglerCollecte, reglerFabrication, reglerSalaire, renvoyer, retirerAvis } from '../lectures';
import { METIERS } from '../../../donnees/metiers';
import type { EtatJeu } from '../../contrat';
import { bouton, h, presser } from '../dom';
import { icone } from '../icones';
import { insecables } from '../mode';
import { caseDeLui } from '../carteFile';
import type { Habitant, VueRoyaume } from './donnees';
import { type Candidat, type Ouvrier, type Panneau, type VueGens, direTravaux, lireGens } from './donnees-gens';
import { iconeRoyaume } from './icones';
import type { Outils, Rubrique, SujetGens } from './outils';
import { aDeQuoiSHabiller, bijouxEnGage, nomCourt } from './donnees-habits';
import { creerHabiller } from './habiller';
import { creerQui } from './qui';
import { type CaseStandard, QUESTION, type RangeeStandard, tonDe } from './standard';

/** La page « Mes gens » : ce qui presse, qui cherche du travail, une ligne par personne et sa fiche dessous, le babillard, les passants. Deux pages intérieures : ses travaux, un nouvel avis. */

const SALAIRE_MAX = 50;
const LIT_OU_HUTTE = 'Un lit sous un toit, ou une hutte.';
const pluriel = (n: number, mot: string): string => `${n} ${mot}${n > 1 ? 's' : ''}`;
const enPhrase = (t: string): string => t.charAt(0).toLowerCase() + t.slice(1);
const majuscule = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);

type Souci = NonNullable<Ouvrier['souci']>['raison'];
/** Sur sa ligne, en deux mots ; et dans « À faire », après son nom. */
const SOUCIS: Readonly<Record<Souci, readonly [court: string, dit: string]>> = {
  sans_toit: ['Dort dehors', 'dort dehors'], impaye: ['Pas payé', 'n’est pas payé'], faim: ['A faim', 'a faim'], froid: ['A trop froid', 'a trop froid'], epuise: ['À bout de forces', 'est à bout de forces'],
};
type Ecran = { genre: 'liste' } | { genre: 'travaux'; id: string; liste: Consigne[]; autonome: boolean; /** Une zone peinte, à qui il reste à dire son travail. */ neuve?: ZoneDeTravail } | { genre: 'avis'; id: string; travaux: readonly GenreTravail[] | null; permanent: boolean; priorite: 1 | 2 | 3; bras: number; zone?: Consigne['zone'] };
/** Sous un travail de la barre déroulante : une ligne, jamais deux (demande du créateur). Absent : son nom suffit. Par bouquet, puis par travail. */
export const PRECISION: Readonly<Record<string, string>> = {
  bois: 'Abat des arbres et range les bûches', champs: 'Bêche, sème, désherbe et récolte', ateliers: 'Fours, tissage, fumoir, pierres', chantiers: 'Apporte les matériaux et construit', pierre: 'Casse des rochers, range les pierres', feux: 'Met du bois au feu et range',
  collets: 'Pose des collets et relève les prises', pecher: 'Peins d’abord où, au bord de l’eau', poser_collet: 'Dans les herbes, au bord des bois', chasser: 'Le petit gibier, hors du printemps',
  soins: 'Arrose, protège du gel, met le fumier', betes: 'Nourrit, soigne et tond', foin: 'Fauche les prés et fait les bottes', vigne: 'Taille en hiver, vendange en automne', mine: 'Creuse, sonde et exploite les filons', terre: 'Fossés, canaux et remblais', entretien: 'Les toits, les clôtures et les outils',
  arroser: 'Les champs et les jeunes arbres', pailler: 'Protège du gel', fumer_champ: 'Le fumier nourrit la terre', puiser: 'Remplit les cruches et les outres', prospecter: 'Cherche les filons', extraire: 'Sort le minerai', tailler: 'Des blocs pour bâtir',
  replanter: 'Un arbre pour chaque arbre coupé', approvisionner: 'Jusqu’à tes quantités à garder',
  planches: 'Deux bûches donnent des planches', cuisine: 'Prépare les repas de tout le monde',
  apporter_graines: 'Les porte au champ avant de semer', cueillir: 'Les fruits de tes arbres', apporter_materiaux: 'Sans construire', ranger: 'Ce qui traîne par terre', glaner: 'Branches, pierres et paille par terre', debroussailler: 'Enlève les buissons',
  conserver: 'Le poisson et les herbes', ouvrager: 'Tissage, cuir, chandelles', fondre: 'Pain, métaux, briques, charbon', trier: 'Pour les bijoux', forger_outil: 'Les outils que tu commandes',
};
/** Les petits panneaux qui s'ouvrent dans une fiche, l'un refermant l'autre. */
const GESTE = 'gens-geste';
const FICHE = 'gens-fiche';
/** Au-delà, ceux qui vont bien se rangent par métier, dans des rangées repliées. */
const FOULE = 20;
/** « Paysanne » va avec les paysans. */
const metierCommun = (nom: string): string => { const n = nom.toLowerCase(); return majuscule(Object.values(METIERS).find((m) => [m.nom, m.lui, m.elle].includes(n))?.nom ?? n); };

export function creerGens(o: Outils, page: { /** Ses six jauges ; null : personne n'a encore de besoins. */ jauges(p: Habitant): HTMLElement | null; habitants(): readonly Habitant[]; passants(): VueRoyaume['passants']; /** L'image d'un outil ; `ou` : une clé à elle. */ outil(ou: string, outil: IdOutil, qualite: IdQualite): HTMLElement }): Rubrique {
  const { nombre, std } = o;
  const qui = creerQui(o);
  let vue: VueGens | null = null;
  let ecran: Ecran = { genre: 'liste' };
  /** Ce que porte celui dont la fiche est ouverte ; null : ni habit ni bijou dans la partie. */
  let porte: VuePlaces | null = null;
  /** Sa place « Lumière », avec les autres. */
  let lumiere: VueLumiere | null = null;
  let lu: EtatJeu | null = null;
  const lirePorte = (): void => { const id = std.plis.choisi(FICHE); lumiere = lu && id !== null ? placeLumiere(lu, id) : null; porte = lu && id !== null && (aDeQuoiSHabiller(lu) || lumiere) ? lirePlaces(lu, id) ?? (lumiere && { id, places: [], froid: 0, estime: 0 }) : null; };
  const habiller = creerHabiller(o);
  /** L'écran demandé à l'ouverture, avant d'avoir lu qui est là. */
  let voulu: SujetGens | undefined;
  const offres = new Map<string, number>();
  /** Le salaire que l'on règle, tant qu'on n'a pas fixé. */
  const reglages = new Map<string, number>();
  /** Où l'on en était dans la liste, avant d'entrer dans une page intérieure. */
  let hauteur = 0;
  const defiler = (haut?: number): number => {
    const c = document.querySelector?.('.royaume .contenu');
    if (c && haut !== undefined) c.scrollTop = haut;
    return c?.scrollTop ?? 0;
  };
  const aller = (e: Ecran): void => {
    const [avant, apres] = [ecran.genre, e.genre];
    if (avant === 'liste' && apres !== 'liste') hauteur = defiler();
    ecran = e;
    o.peindre();
    if (avant !== apres) defiler(apres === 'liste' ? hauteur : 0);
  };
  const fermer = (): void => aller({ genre: 'liste' });
  const bout = (cle: string, classe: string, texte: string, faire: () => void, inactif = false): HTMLButtonElement => {
    const b = bouton(classe, faire, texte);
    b.dataset.cle = cle;
    b.disabled = inactif;
    return b;
  };
  /** Un choix parmi quelques-uns, sur une ligne. */
  const segments = <T>(cle: string, titre: string, choix: readonly (readonly [T, string])[], actuel: T, choisir: (v: T) => void): HTMLElement => {
    const s = h('div', 'segments choix-r', ...choix.map(([v, texte], i) => {
      const b = bout(`${cle}/${i}`, '', texte, () => { choisir(v); o.peindre(); });
      presser(b, v === actuel);
      return b;
    }));
    s.setAttribute('role', 'group');
    s.setAttribute('aria-label', titre);
    return s;
  };
  const etroit = (b: HTMLButtonElement): HTMLButtonElement => { b.classList.add('auto-r'); return b; };
  const direSalaire = (n: number, femme = false): string => (n ? `${nombre(n)} pièce${n > 1 ? 's' : ''} par jour` : femme ? 'Nourrie et logée' : 'Nourri et logé');
  const il = (x: { femme: boolean }): string => (x.femme ? 'elle' : 'il');
  const partira = (x: Ouvrier): string => `${majuscule(il(x))} partira dans ${pluriel(x.souci!.jours, 'jour')}`;
  const court = (x: Ouvrier): string => `${SOUCIS[x.souci!.raison][0]}${x.femme && x.souci!.raison === 'impaye' ? 'e' : ''}`;
  const loger = (cle: string, dit: string, clair = false): HTMLElement | null => (o.mener ? std.bouton({ texte: clair ? 'Poser' : 'Loger', cle, dit, clair, faire: () => o.mener!('dormir', LIT_OU_HUTTE) }) : null);
  /** Un retard de cent pièces ou plus demande « Oui ». */
  const lePayer = (x: Ouvrier, ou: string): ReturnType<typeof std.demanderOui> => {
    const jours = Math.max(1, Math.round(x.du / x.salaire));
    return std.demanderOui({ question: `Payer ${x.nom} ?`, cout: jours * x.salaire, bouton: { texte: 'Payer', cle: `${ou}/${x.id}`, dit: `Payer ${nombre(x.du)} pièces à ${x.nom}`, faire: () => void o.agir((e) => payer(e, x.id, jours), `${x.nom} est payé${x.femme ? 'e' : ''}.`) } });
  };
  const portrait = (ou: string, id: string): Element | null => { const p = page.habitants().find((x) => x.id === id); return p ? o.dessinGens(ou, p) : icone('moi'); };

  // ── À faire
  function aFaire(v: VueGens): HTMLElement[] {
    const dehors = v.ouvriers.filter((x) => x.souci?.raison === 'sans_toit');
    const jours = Math.min(...dehors.map((x) => x.souci!.jours));
    const [un] = dehors;
    return [
      ...(v.parJour > v.pieces ? [std.ligne({ dessin: icone('commerce'), titre: 'Plus assez pour les salaires', sous: `${pluriel(v.parJour, 'pièce')} par jour, tu en as ${nombre(v.pieces)}`, mal: true })] : []),
      ...(!un ? [] : [std.ligne({ dessin: portrait('a-faire', un.id), titre: dehors.length > 1 ? `${dehors.length} ouvriers dorment dehors` : `${un.nom} dort dehors`, mal: true,
        sous: { court: dehors.length > 1 ? `Ils partiront dans ${pluriel(jours, 'jour')}` : partira(un), entier: dehors.length > 1 ? `Ils partiront dans ${pluriel(jours, 'jour')} au plus tôt. ${dehors.map((x) => x.nom).join(', ')}.` : un.plainte! }, boutons: [loger('a-faire/loger', 'Poser un lit ou une hutte')] })]),
      // Parti : sa liste reste, et se donne à un autre.
      ...v.laissees.flatMap((l) => [std.ligne({ titre: `${l.nom} n’est plus là : à qui sa liste ?`, sous: l.consignes.map((c, i) => (i ? enPhrase(direConsigne(c)) : direConsigne(c))).join(', puis '), mal: true }),
        ...(o.peutAgir ? [h('div', 'deroulante-std laissee-std', std.rangees([{ cle: `laissee/${l.id}`, titre: 'Choisir à qui la donner', dedans: () => [h('div', 'deroule-std',
          ...v.ouvriers.map((x) => { const b = bout(`laissee/${l.id}/${x.id}`, 'choix-std', '', () => void o.agir((s) => donnerListeLaissee(s, l.id, x.id), `${x.nom} reprend la liste ${de(l.nom)}, à la place de la sienne.`)); b.append(h('span', '', h('b', '', x.nom), h('span', 'doux', x.consignes.length ? `Remplace ${x.consignes.length > 1 ? `ses ${x.consignes.length} travaux` : 'son travail'}` : 'N’a pas encore de liste')), iconeRoyaume('engager')); return b; }),
          ((b) => { b.append(h('span', '', h('b', '', 'Personne'), h('span', 'doux', 'Oublier cette liste'))); return b; })(bout(`laissee/${l.id}/oublier`, 'choix-std', '', () => void o.agir((s) => donnerListeLaissee(s, l.id), 'Liste oubliée.'))))] }]))] : [])]),
      ...v.ouvriers.filter((x) => x.souci && x.souci.raison !== 'sans_toit').flatMap((x) => {
        const paie = x.souci!.raison === 'impaye' && !x.proche && o.peutAgir ? lePayer(x, 'a-faire/payer') : null;
        return [std.ligne({ dessin: portrait('a-faire', x.id), titre: `${x.nom} ${SOUCIS[x.souci!.raison][1]}${x.femme && x.souci!.raison === 'impaye' ? 'e' : ''}`, mal: true,
        sous: { court: x.souci!.raison === 'impaye' ? `Tu lui dois ${nombre(x.du)} pièces` : partira(x), entier: x.plainte! }, boutons: [paie?.bouton ?? std.voir(`a-faire/voir/${x.id}`, x.nom, x.ou)] }), ...(paie?.question ?? [])];
      }),
    ];
  }

  // ── Qui cherche du travail
  function candidat(c: Candidat): HTMLElement {
    const offre = offres.get(c.id) ?? 0;
    const regle = c.attend && o.peutAgir;
    const voir = std.voir(`candidat/${c.id}`, c.nom, c.ou);
    const note = !c.attend ? '' : c.raison ?? (c.enRoute ? 'Ton personnage va lui parler, et l’engagera en arrivant.' : c.loin ? `Ton personnage ira d’abord lui parler.` : '');
    const engage = std.bouton({ texte: 'Engager', cle: `engager/${c.id}`, dit: `Engager ${c.nom} : ${enPhrase(direSalaire(offre, c.femme))}`, inactif: !!c.raison || c.enRoute, faire() { if (o.agir((e) => engager(e, c.id, { salaire: offre, aller: true }), `${c.nom} travaille maintenant pour toi.`)?.ok) offres.delete(c.id); } });
    return h('div', 'candidat-std', std.ligne({ dessin: o.dessinGens('candidat', c), titre: `${c.nom}, ${c.metier.toLowerCase()}`, sous: regle ? 'Son salaire, en pièces par jour :' : c.phrase, boutons: [regle ? engage : voir] }),
      regle ? h('div', 'offre-std', o.compteur({ cle: `offre/${c.id}`, nom: `Salaire ${de(c.nom)}`, valeur: offre, min: 0, max: SALAIRE_MAX, regler: (n) => { offres.set(c.id, n); o.peindre(); } }),
        etroit(std.bouton({ texte: `Habituel : ${c.habituel}`, cle: `offre/${c.id}/habituel`, dit: `Mettre le salaire habituel : ${c.habituel} pièces`, clair: true, faire: () => { offres.set(c.id, c.habituel); o.peindre(); } })), voir) : null,
      note ? h('p', 'doux', insecables(note)) : null);
  }

  // ── Chacun, et sa fiche
  const direConsigne = (c: Consigne): string => {
    if (c.depot) { const d = lu && lireDepotConfie(lu, c.depot); return !d ? 'Remplir un dépôt' : `${d.transit ? 'Vider' : 'Remplir'} : ${d.nom}`; }
    const b = BOUQUETS.find((q) => q.travaux.length === c.travaux.length && q.travaux.every((t, i) => t === c.travaux[i]));
    return `${b?.nom ?? direTravaux(c.travaux)}${c.zone ? ', dans sa zone' : ''}`;
  };
  /** Trop loin pour se parler : le personnage peut le rejoindre. */
  const tropLoin = (x: Ouvrier): HTMLElement | null => (x.aPortee ? null : std.ligne({ titre: 'Trop loin pour t’entendre', sous: `Va d’abord voir ${x.nom}`, mal: true, boutons: [std.bouton({ texte: 'Y aller', cle: `rejoindre/${x.id}`, dit: `Aller voir ${x.nom}`, faire: () => void o.agir((s) => allerA(s, x.ou), `Ton personnage va voir ${x.nom}.`) })] }));
  const pousser = (x: Ouvrier): HTMLElement => {
    const cle = `salaire/${x.id}`;
    return std.bouton({ texte: 'Salaire', cle, dit: `Le salaire ${de(x.nom)}`, clair: true, ouvert: std.plis.choisi(GESTE) === cle, faire() { reglages.clear(); std.oublierQuestion(cle); std.plis.choisir(GESTE, cle); o.peindre(); } });
  };
  /** « Équipement » : ses outils, puis ses habits, comme la page du même nom ; pour ton personnage, elle s'ouvre. */
  const equiper = (p: Habitant): HTMLElement | null => {
    const habits = porte?.id === p.id;
    const sesOutilsLa = p.id !== ID_JOUEUR && !!lu && !!lireSesOutils(lu, p.id);
    if (!o.peutAgir || (!habits && !sesOutilsLa)) return null;
    const cle = `equipement/${p.id}`;
    if (p.id === ID_JOUEUR) return std.bouton({ texte: 'Équipement', cle, dit: `Habiller ton personnage, dans ${nomDePage('Équipement')}`, clair: true, faire: () => o.aller('Équipement', { ecran: 'habit', id: p.id }) });
    return std.bouton({ texte: 'Équipement', cle, dit: `Les outils et les habits ${de(p.nom)}`, clair: true, ouvert: std.plis.choisi(GESTE) === cle, faire() { std.oublierQuestion(cle); std.plis.choisir(GESTE, cle); o.peindre(); } });
  };
  /** « Le reste » : ce qui ne sert pas tous les jours, sous la rangée. Plus de quatre boutons ne tiennent pas sur une ligne (standard des petits menus). */
  const RESTE = 'geste-reste';
  const resteOuvert = (x: Ouvrier): boolean => std.plis.choisi(RESTE) === `reste/${x.id}`;
  const sonReste = (x: Ouvrier): HTMLElement => std.bouton({ texte: 'Le reste', cle: `reste/${x.id}`, dit: `Salaire et renvoi ${de(x.nom)}`, clair: true, ouvert: resteOuvert(x), faire() { refermer(`salaire/${x.id}`); std.plis.choisir(RESTE, `reste/${x.id}`); o.peindre(); } });
  const partir = (x: Ouvrier): ReturnType<typeof std.demanderOui> => std.demanderOui({ question: `Renvoyer ${x.nom} ?`, sous: `${majuscule(il(x))} pose ce qu’${il(x)} porte et s’en va${x.du ? `. Tu lui paies ses ${nombre(x.du)} pièces` : ''}`, sansRetour: true, empeche: !x.aPortee,
    bouton: { texte: 'Renvoyer', cle: `renvoyer/${x.id}`, dit: `Renvoyer ${x.nom}`, clair: true, faire: () => void o.agir((s) => renvoyer(s, x.id), `${x.nom} s’en va.`) } });
  /** « Ses outils » : les siens, jusqu'où il se sert seul, et ce qu'on peut lui donner. */
  function sesOutils(x: Ouvrier): HTMLElement[] | null {
    const v = lu && lireSesOutils(lu, x.id);
    if (!v) return null;
    /** Une petite tuile par outil : son image, sa matière, et ce qu'il lui reste ; la toucher ouvre ce qu'on peut en faire (demande du créateur). */
    const tuile = (q: (typeof v.siens)[number], sous: string, geste: HTMLElement): CaseStandard => ({ cle: `tuile/${q.id}`, dit: `${q.nom}. ${q.phrase}. ${Math.round(q.etat * 100)} %.`, dessin: page.outil(`gens/${q.id}`, q.outil, q.qualite), gros: OUTILS_VRAIS[q.outil].nom, petit: NOM_QUALITE[q.qualite].toLowerCase(), jauge: [q.etat, tonDe(q.etat)], detail: () => [std.ligne({ titre: q.nom, sous, boutons: [geste] })] });
    return [
      h('h3', '', 'Ses outils'), v.siens.length ? std.cases(`outils-de/${x.id}`, v.siens.map((q) => tuile(q, q.phrase, std.bouton({ texte: 'Reprendre', cle: `reprendre/${q.id}`, dit: `Reprendre : ${q.nom}`, clair: true, faire: () => void o.agir((s) => donnerOutil(s, q.id), `${q.nom} : à qui en a besoin.`) }))), 'tuiles-outil') : h('p', 'doux', `Aucun encore. ${majuscule(il(x))} s’en taille un en bois quand ${il(x)} en a besoin.`),
      h('h3', '', `${majuscule(il(x))} prend seul${x.femme ? 'e' : ''} un outil libre, jusqu’à`), segments(`qualite/${x.id}`, 'La meilleure qualité', (['bois', 'fer', 'bronze', 'acier'] as const).map((q) => [q, NOM_QUALITE[q]] as const), v.jusqua, (q) => void o.agir((s) => reglerQualite(s, x.id, q), `C’est dit à ${x.nom}.`)),
      ...(v.libres.length ? [h('h3', '', 'Libres'), std.cases(`libres/${x.id}`, v.libres.map((q) => tuile(q, q.prendra ? `${majuscule(il(x))} ${OUTILS_VRAIS[q.outil].feminin ? 'la' : 'le'} prendra au besoin` : q.ferme ? `Dans tes affaires : ${il(x)} n’y touche pas` : q.phrase, std.bouton({ texte: 'Lui donner', cle: `donner/${x.id}/${q.id}`, dit: `Donner à ${x.nom} : ${q.nom}`, clair: true, faire: () => void o.agir((s) => donnerOutil(s, q.id, x.id), `${q.nom} : c’est à ${x.nom} maintenant.`) }))), 'tuiles-outil')] : []),
    ];
  }
  const refermer = (cle: string): void => { if (std.plis.choisi(GESTE) === cle) std.plis.choisir(GESTE, cle); };
  function sousGestes(x: Ouvrier): HTMLElement | null {
    const cle = std.plis.choisi(GESTE);
    if (cle === `equipement/${x.id}`) return h('div', 'sous-gestes outils-std', ...(sesOutils(x) ?? []), ...(porte?.id === x.id ? [h('h3', '', lumiere ? 'Ses habits, ses bijoux, sa lumière' : 'Ses habits et bijoux'), habiller(porte, { groupe: `places/${x.id}`, toi: false, gages: lu ? bijouxEnGage(lu) : [], lumiere })] : []));
    if (cle === `salaire/${x.id}`) {
      const n = reglages.get(x.id) ?? x.salaire;
      return h('div', 'sous-gestes', h('div', 'paie-std', o.compteur({ cle: `regler/${x.id}`, nom: `Salaire ${de(x.nom)}`, valeur: n, min: 0, max: SALAIRE_MAX, regler: (v) => { reglages.set(x.id, v); o.peindre(); } }),
        h('p', '', h('b', '', direSalaire(n, x.femme)), h('span', 'doux', `Tu as ${nombre(vue!.pieces)} pièce${vue!.pieces > 1 ? 's' : ''}`)),
        std.bouton({ texte: 'Fixer', cle: 'fixer', dit: `Fixer ce salaire : ${enPhrase(direSalaire(n, x.femme))}`, inactif: n === x.salaire || !x.aPortee, faire() { if (o.agir((s) => reglerSalaire(s, x.id, n), `${x.nom} : ${enPhrase(direSalaire(n, x.femme))}.`)?.ok) refermer(cle); } })), tropLoin(x));
    }
    return null;
  }
  /** Sa liste, dans l'ordre : le numéro prend la couleur, et la phrase la dit toujours. */
  const sesTravaux = (x: Ouvrier): HTMLElement | null => (!x.consignes.length ? null : h('div', 'suivi-std', h('p', 'doux', `Ses travaux, dans l’ordre${x.attend ? `. ${majuscule(il(x))} n’a pas encore entendu` : ''}`),
    h('ol', '', ...x.consignes.map((c, i) => h('li', x.suivi[i]?.couleur ?? 'gris', h('b', '', String(i + 1)), h('p', '', h('b', '', direConsigne(c)), h('span', '', insecables(x.suivi[i]?.phrase ?? ''))))))));
  function fiche(p: Habitant, x: Ouvrier | undefined): (HTMLElement | null)[] {
    const voir = std.voir(`gens/${p.id}`, p.nom, p.ou);
    const mal = vue!.maux[p.id];
    const soin = mal ? h('p', 'manque-r', insecables(`${mal.phrase}. ${mal.conseil}`)) : null;
    if (!x) return [soin, page.jauges(p), qui.gestes(equiper(p), voir)];
    // La question du renvoi referme le salaire.
    const renvoi = !x.proche && o.peutAgir ? partir(x) : null;
    const paie = x.du && !x.proche && o.peutAgir ? lePayer(x, 'payer') : null;
    if (renvoi?.question.length) for (const g of ['salaire', 'equipement']) refermer(`${g}/${x.id}`);
    const habit = porte?.id === p.id ? porte.places.find((l) => l.place === 'habit')?.porte : undefined;
    const jour = x.consignes.length ? x.consignes.map((c, i) => (i ? enPhrase(direConsigne(c)) : direConsigne(c))).join(', puis ') : `Les travaux simples${x.proche || x.attend ? '' : '. Donne-lui une liste'}`;
    return [
      soin, x.souci ? h('p', 'doux', `${p.phrase}. ${partira(x)}`) : null, page.jauges(p),
      qui.faits([x.proche ? ['Famille', x.proche] : ['Salaire', x.salaire ? `${direSalaire(x.salaire)}${(([, n]) => (n ? `, payé${x.femme ? 'e' : ''} ${n}` : `. ${x.femme ? x.paie.replace(/^Payé\b/, 'Payée') : x.paie}`))(/^Payé pour encore (.+)$/.exec(x.paie) ?? [])}` : direSalaire(0, x.femme)], ['Dort', x.lit ?? (x.femme ? 'Pas encore de lit à elle' : 'Pas encore de lit à lui')], x.consignes.length ? null : ['Chaque jour', `${jour}${x.attend ? `. ${majuscule(il(x))} n’a pas encore entendu` : ''}`], habit && std.plis.choisi(GESTE) !== `equipement/${p.id}` ? ['Habit', nomCourt(habit.objet).nom] : null]),
      sesTravaux(x),
      qui.gestes(...(o.peutAgir ? [
        std.bouton({ texte: 'Travaux', cle: `travaux/${x.id}`, dit: `Les travaux ${de(x.nom)}`, clair: true, faire: () => aller({ genre: 'travaux', id: x.id, liste: [...x.consignes], autonome: x.autonome }) }),
        equiper(p),
        x.prete ? std.bouton({ texte: 'Rappeler', cle: `rappeler/${x.id}`, dit: `Rappeler ${x.nom} de chez les ${x.prete.chez}`, clair: true, faire: () => void o.agir(rappelerBras) }) : null,
        x.attend ? std.bouton({ texte: 'Dire', cle: `prevenir/${x.id}`, dit: `Aller dire ses ordres à ${x.nom}`, faire: () => void o.agir((e) => ordonner(e, ID_JOUEUR, { genre: 'prevenir', personneId: x.id }), `Ton personnage va parler à ${x.nom}.`) }) : null,
        paie?.bouton ?? null,
      ] : []), voir, o.peutAgir && !x.proche ? sonReste(x) : null),
      o.peutAgir && !x.proche && (resteOuvert(x) || renvoi!.question.length || std.plis.choisi(GESTE) === `salaire/${x.id}`) ? qui.gestes(paie ? null : pousser(x), renvoi!.bouton) : null,
      renvoi?.question.length ? h('div', 'sous-gestes', ...renvoi.question, tropLoin(x)) : paie?.question.length ? h('div', 'sous-gestes', ...paie.question) : o.peutAgir ? sousGestes(x) : null,
    ];
  }
  function chacun(v: VueGens): HTMLElement | null {
    const miens = new Map(v.ouvriers.map((x) => [x.id, x]));
    const tous = page.habitants();
    const souciDe = (p: Habitant): string => { const x = miens.get(p.id); return x?.souci ? court(x) : v.maux[p.id] ? 'A pris froid' : p.va === 'mal' ? p.etat : ''; };
    const ligne = (p: Habitant): HTMLElement[] => {
      const x = miens.get(p.id);
      const mal = souciDe(p);
      const fait = x?.prete ? `Prêté${x.femme ? 'e' : ''} aux ${x.prete.chez}, encore ${pluriel(x.prete.jours, 'jour')}` : p.phrase;
      // Un souci plus léger se dit à la suite de ce qu'il fait ; « Va bien » ne se dit pas.
      return qui.ligne({ groupe: FICHE, id: p.id, dessin: o.dessinGens('fiche', p), nom: `${p.nom}, ${enPhrase(p.metier)}`, mal: !!mal, ...(x?.suivi.some((s) => s.couleur === 'rouge') && { pastille: 'Un de ses travaux est arrêté.' }), ...(x?.rien !== undefined && { droite: `Libre ${x.rien}\u00a0%` }), sous: mal ? { court: mal, entier: `${mal}. ${fait}` } : { court: fait, entier: p.va === 'bien' ? fait : `${fait}. ${p.etat}` }, fiche: () => fiche(p, x) });
    };
    const foule = tous.length > FOULE;
    // Toi, puis ceux qui ont un souci ; les autres, par métier.
    const devant = foule ? [...tous.filter((p) => p.id === ID_JOUEUR), ...tous.filter((p) => p.id !== ID_JOUEUR && souciDe(p))] : tous;
    const lignes = devant.flatMap(ligne);
    const { accueil } = v;
    const engager = accueil && !v.candidats.length ? (accueil.places > 0 ? h('div', 'ligne-r', h('p', 'doux', insecables(accueil.phrase))) : std.ligne({ dessin: iconeRoyaume('engager'), titre: 'Engager quelqu’un', sous: { court: 'Il faut un lit de plus', entier: accueil.phrase }, boutons: [loger('poser-lit', 'Poser un lit de plus', true)] })) : null;
    const titre = v.parJour ? `Au travail : ${pluriel(v.parJour, 'pièce')} par jour` : 'Au travail';
    /** « Carte des zones », à droite du titre, dès qu'un employé a la sienne. */
    const tete = (s: HTMLElement | null): HTMLElement | null => {
      const h2 = s?.querySelector('h2');
      if (!s || !h2 || !o.zones || !v.ouvriers.some((x) => x.consignes.some((c) => c.zone))) return s;
      const ligneTitre = h('div', 'titre-zones');
      h2.replaceWith(ligneTitre);
      ligneTitre.append(h2, etroit(std.bouton({ texte: 'Carte des zones', cle: 'carte-zones', dit: 'Voir sur la carte les zones de tes employés', clair: true, faire: o.zones })));
      return s;
    };
    if (!foule) return tete(std.section(titre, [...lignes, ...(engager ? [engager] : [])]));
    const la = new Set(devant);
    const metiers = new Map<string, Habitant[]>();
    for (const p of tous) if (!la.has(p)) { const nom = metierCommun(p.metier); metiers.set(nom, [...(metiers.get(nom) ?? []), p]); }
    const ouverte = std.plis.choisi(FICHE);
    const cadre = std.rangees([...metiers].sort(([a], [b]) => a.localeCompare(b, 'fr')).map(([nom, l]) => ({ cle: `metier/${nom}`, titre: nom, droite: nombre(l.length), dAvance: l.some((p) => p.id === ouverte), dedans: () => l.flatMap(ligne) })));
    cadre.prepend(...lignes);
    if (engager) cadre.append(engager);
    return tete(h('section', '', h('h2', '', titre), cadre));
  }

  // ── Le reste : le babillard, les passants
  function babillard(p: Panneau, v: VueGens): HTMLElement[] {
    const voir = std.voir(`panneau/${p.id}`, p.nom, p.ou);
    if (!p.bati) return [std.ligne({ titre: 'Pas encore bâti', sous: 'Tes gens y liront les travaux à faire', boutons: [voir] })];
    const tenu = p.intendant === undefined ? 'Ton personnage' : (v.ouvriers.find((x) => x.id === p.intendant)?.nom ?? 'Quelqu’un');
    const noms: (readonly [string | null, string])[] = [[null, 'Toi'], ...v.ouvriers.map((x) => [x.id, x.nom] as const)];
    return [
      ...p.avis.map((a) => {
        const nom = BOUQUETS.find((q) => direTravaux(q.travaux) === a.travaux)?.nom ?? a.travaux;
        const ou = a.etat === 'a_afficher' ? 'à clouer' : a.etat === 'a_retirer' ? 'à retirer' : a.cherche ? 'il fera venir quelqu’un' : a.pris.length ? a.pris.join(', ') : 'personne encore';
        return std.ligne({ titre: nom, sous: a.cherche ? `${ou.charAt(0).toUpperCase()}${ou.slice(1)}` : `${a.permanent ? 'Chaque jour' : 'Une fois'}${a.bras > 1 ? `, à ${a.bras}` : ''}${a.priorite === 3 ? ', en premier' : ''} : ${ou}`, boutons: [
          o.peutAgir && a.etat !== 'a_retirer' ? std.bouton({ texte: 'Retirer', cle: `oter/${a.id}`, dit: `Retirer l’avis : ${nom}`, clair: true, faire: () => void o.agir((e) => retirerAvis(e, a.id), a.etat === 'a_afficher' ? 'Avis oublié.' : 'L’avis sera retiré.') }) : null] });
      }),
      ...(p.aClouer ? [std.ligne({ titre: p.aClouer > 1 ? `${p.aClouer} feuilles attendent` : 'Une feuille attend', sous: `${tenu} ira s’en occuper`, boutons: [
        o.peutAgir && p.intendant === undefined ? std.bouton({ texte: 'Afficher', cle: `clouer/${p.id}`, dit: 'Aller l’afficher', clair: true, faire: () => void o.agir((e) => ordonner(e, ID_JOUEUR, { genre: 'afficher', babillardId: p.id }), 'Ton personnage y va.') }) : null] })] : []),
      std.ligne({ titre: 'Un autre travail ?', sous: 'Tes gens lisent le panneau', boutons: [
        o.peutAgir ? std.bouton({ texte: 'Écrire', cle: `avis/${p.id}`, dit: 'Nouvel avis', clair: true, faire: () => aller({ genre: 'avis', id: p.id, travaux: null, permanent: false, priorite: 2, bras: 1 }) }) : null, voir] }),
      ...(o.peutAgir && v.ouvriers.length && v.ouvriers.length < 4 ? [h('div', 'tient-std', h('span', 'doux', 'Qui le tient ?'), segments(`tient/${p.id}`, 'Qui tient le panneau ?', noms, p.intendant ?? null, (id) => void o.agir((e) => nommerIntendant(e, p.id, id), id === null ? 'Tu tiens le panneau.' : 'C’est entendu.')))] : []),
    ];
  }
  function leReste(v: VueGens): HTMLElement | null {
    const passants = page.passants().filter((p) => !p.candidat);
    const l = [
      ...v.panneaux.map((p) => ({ cle: `babillard/${p.id}`, titre: p.nom, droite: !p.bati ? 'Pas encore bâti' : p.avis.length ? `${p.avis.length} avis` : 'Aucun avis', dedans: () => babillard(p, v) })),
      ...(v.ouvert && !v.panneaux.length ? [{ cle: 'babillard', titre: 'Babillard', droite: 'À poser', dedans: () => [std.ligne({ titre: 'Pas encore de babillard', sous: { court: 'Tes gens y liront les travaux à faire', entier: `Tes gens y liront les travaux à faire, à ${BABILLARD.zone} mètres à la ronde.` }, boutons: [o.poser ? std.bouton({ texte: 'Poser', cle: 'poser-babillard', dit: 'Poser un babillard', faire: () => o.poser!(BABILLARD.type) }) : null] })] }] : []),
      ...(passants.length ? [{ cle: 'passage', titre: 'De passage', droite: nombre(passants.length), dedans: () => passants.map((p) => std.ligne({ titre: p.nom, sous: p.phrase })) }] : []),
    ];
    return l.length ? h('section', '', h('h2', '', 'Le reste'), std.rangees(l)) : null;
  }
  const liste = (v: VueGens): HTMLElement => std.page('gens-r', std.aFaire(aFaire(v)),
    std.colonnes([std.section(v.candidats.length > 1 ? 'Ils cherchent du travail' : 'Cherche du travail', v.candidats.map(candidat)), chacun(v)], [leReste(v)]));

  // ── Les pages intérieures
  const dedans = (titre: string, ...corps: (HTMLElement | null)[]): HTMLElement => qui.dedans({ cle: 'retour-gens', titre, dit: `${titre}. Revenir à ${nomDePage('Gens')}`, retour: fermer }, ...corps);
  const direOu = (z: Consigne['zone'], sinon: string): string => (z ? (z.cases ? `Dans sa zone, ${nombre(nombreDeCases(z))}\u00a0m²` : `À ${Math.round(z.rayon)} mètres à la ronde`) : sinon);
  const coin = (cle: string, choisir: () => void, inactif = false): HTMLElement | null => (o.zoner ? etroit(std.bouton({ texte: 'Zone', cle, dit: 'Peindre sa zone sur la carte', clair: true, inactif, faire: choisir })) : null);
  /** Des bouquets de travaux, puis « Un travail précis », replié. */
  function choix(bouquets: readonly HTMLElement[], precis: () => readonly HTMLElement[], dAvance: boolean): HTMLElement {
    const r = std.rangees([{ cle: 'travail-precis', titre: 'Un travail précis', dAvance, dedans: () => [h('div', 'puces-r', ...precis())] }]);
    r.prepend(h('div', 'puces-r', ...bouquets));
    return r;
  }
  const grand = (cle: string, texte: string, faire: () => void, inactif = false): HTMLElement => bout(cle, 'principal grand-r', texte, faire, inactif);

  function travaux(e: Extract<Ecran, { genre: 'travaux' }>, x: Ouvrier): HTMLElement {
    const bouger = (i: number, d: number): void => { const l = [...e.liste]; [l[i], l[i + d]] = [l[i + d]!, l[i]!]; aller({ ...e, liste: l }); };
    const petit = (cle: string, nom: string, dire: string, faire: () => void, inactif = false): HTMLElement => { const b = bout(cle, `petit-r ${nom}`, '', faire, inactif); b.append(icone(nom === 'oter' ? 'croix' : 'retour')); b.setAttribute('aria-label', dire); return b; };
    const ajouter = (t: readonly GenreTravail[], depot?: Consigne['depot']): void => { const { neuve, ...r } = e; aller({ ...r, liste: [...e.liste, { travaux: t, ...(neuve && { zone: neuve }), ...(depot && { depot }) }] }); };
    /** Un dépôt ne se met qu'une fois dans sa liste. */
    const depots = lu ? lireDepotsAConfier(lu).filter((d) => !e.liste.some((c) => c.depot && lireDepotConfie(lu!, c.depot)?.cle === d.cle)) : [];
    const placer = (i: number, zone?: Consigne['zone']): Consigne[] => e.liste.map((c, j) => { if (j !== i) return c; const { zone: _avant, ...reste } = c; return zone ? { ...reste, zone } : reste; });
    const confiables = new Set(lu ? travauxAConfier(lu, x.id) : TRAVAUX_A_CONFIER);
    /** La zone d'abord : une fois peinte, seuls les travaux possibles à cet endroit se proposent. */
    const dAbord = (): void => o.zoner!(TRAVAUX_A_CONFIER, undefined, (z) => { const r = { ...e }; delete r.neuve; aller(z ? { ...r, neuve: z } : r); });
    const ici = e.neuve && lu ? new Set(travauxIci(lu, e.neuve).filter((t) => confiables.has(t))) : null;
    const choisir = (i: number): void => o.zoner!(e.liste[i]!.travaux, e.liste[i]!.zone, (z) => aller(z ? { ...e, liste: placer(i, z) } : e));
    interface Choix { cle: string; nom: string; sous?: string; travaux: readonly GenreTravail[]; depot?: Consigne['depot']; /** Il lui faudrait ce métier : en gris, et la raison dessous. */ metier?: string }
    /** Un travail par ligne, qui s'ajoute à la fin de sa liste. Dehors, on peint d'abord où (demandes du créateur). */
    const choixDe = (pli: string, dAvance: boolean, t: Choix): HTMLElement => {
      const sous = t.metier ?? t.sous ?? PRECISION[t.cle.slice(t.cle.indexOf('/') + 1)];
      const dedans = h('span', '', h('b', '', t.nom), sous ? h('span', 'doux', sous) : null);
      if (t.metier) return h('div', 'choix-std sans-metier-std', dedans);
      const b = bout(t.cle, 'choix-std', '', () => {
        if (std.plis.ouvert(pli, dAvance)) std.plis.basculer(pli, dAvance);
        if (!e.neuve && o.zoner && !t.depot && t.travaux.some((g) => SE_PEINT.has(g))) o.zoner(t.travaux, undefined, (z) => aller(z ? { ...e, liste: [...e.liste, { travaux: t.travaux, zone: z }] } : e));
        else ajouter(t.travaux, t.depot);
      });
      b.append(dedans, iconeRoyaume('engager'));
      return b;
    };
    const deroulante = (cle: string, titre: string, l: readonly Choix[], dAvance = false): RangeeStandard => ({ cle: `choisir/${cle}`, titre, dAvance, dedans: () => [h('div', 'deroule-std', ...l.map((t) => choixDe(`choisir/${cle}`, dAvance, t)))] });
    /** La même barre, rangée par catégorie : on touche une catégorie, puis un travail. */
    const parCategorie = (titre: string, l: readonly Choix[], dAvance = false): RangeeStandard => {
      const place = (t: Choix): string => (CATEGORIES_TRAVAUX.find((c) => c.travaux.includes(t.travaux[0]!)) ?? CATEGORIES_TRAVAUX.at(-1)!).id;
      return { cle: 'choisir/travail', titre, dAvance, dedans: () => [h('div', 'categories-std', std.rangees(CATEGORIES_TRAVAUX.flatMap((c) => {
        const siens = l.filter((t) => place(t) === c.id);
        return siens.length ? [{ cle: `categorie/${c.id}`, titre: c.nom, droite: nombre(siens.filter((t) => !t.metier).length), dedans: () => [h('div', 'deroule-std', ...siens.map((t) => choixDe(`categorie/${c.id}`, false, t)))] }] : [];
      })))] };
    };
    /** Ce qui demande un métier qu'il n'a pas, là où l'on a de quoi y travailler. */
    const sansMetier = (): Choix[] => (lu ? travauxSansMetier(lu, x.id, e.neuve).filter((t) => t.travail !== 'relever_collet').map((t) => ({ cle: `metier/${t.travail}`, nom: TRAVAUX[t.travail].nom, travaux: [t.travail], metier: `Il faut être ${METIERS[t.metier].nom}` })) : []);
    /** Ceux dont on peut copier la liste. */
    const autres = vue!.ouvriers.filter((y) => y.id !== x.id && y.consignes.length);
    const ordres = e.liste.map((c, i) => {
      const nom = direConsigne({ travaux: c.travaux, ...(c.depot && { depot: c.depot }) });
      return h('li', 'ligne-r', h('b', 'rang-r', String(i + 1)), h('p', '', h('b', '', nom), ((ou) => (ou ? h('span', 'doux', ou) : null))(c.depot ? 'Ce dépôt seulement' : c.zone ? direOu(c.zone, '') : c.travaux.every((t) => t === 'approvisionner') ? 'Tous, le plus vide d’abord' : '')), c.travaux.every((t) => t === 'approvisionner') ? null : coin(`zone/${i}`, () => choisir(i)),
        petit(`monter/${i}`, 'monter', `Monter : ${nom}`, () => bouger(i, -1), !i), petit(`descendre/${i}`, 'descendre', `Descendre : ${nom}`, () => bouger(i, 1), i === e.liste.length - 1), petit(`oter/${i}`, 'oter', `Enlever : ${nom}`, () => aller({ ...e, liste: e.liste.filter((_, j) => j !== i) })));
    });
    return dedans(`Travaux ${de(x.nom)}`, std.colonnes([
      h('section', '', h('h2', '', 'Dans l’ordre, chaque jour'), ordres.length ? h('ol', 'cadre-r liste-r', ...ordres) : h('div', 'cadre-r', std.ligne({ titre: 'Rien de prévu', sous: { court: 'Seulement les travaux simples', entier: `Sans liste, ${il(x)} aide aux champs et aux chantiers, ramasse et range. Pour couper du bois, scier, cuisiner ou tenir un atelier, ajoute-le ici.` } }))),
      ici
        ? h('section', '', h('h2', '', 'Ajouter dans cette zone'), h('div', 'cadre-r neuve-std', h('p', 'doux', `${nombre(nombreDeCases(e.neuve!))}\u00a0m² peints. ${ici.size ? 'Ce qui peut s’y faire :' : 'Rien ne peut s’y faire : peins ailleurs.'}`),
          ici.size || sansMetier().length ? h('div', 'deroulante-std', std.rangees([parCategorie('Choisir un travail', [...TRAVAUX_A_CONFIER.filter((t) => ici.has(t)).map((t) => ({ cle: `ici/${t}`, nom: TRAVAUX[t].nom, travaux: [t] })), ...sansMetier()], true)])) : null,
          h('div', 'partout-std', std.bouton({ texte: 'Repeindre', cle: 'neuve/repeindre', dit: 'Repeindre cette zone', clair: true, faire: () => o.zoner!(TRAVAUX_A_CONFIER, e.neuve, (z) => aller(z ? { ...e, neuve: z } : e)) }), std.bouton({ texte: 'Annuler', cle: 'neuve/annuler', dit: 'Laisser cette zone', clair: true, faire: () => { const { neuve: _n, ...r } = e; aller(r); } }))))
        : h('section', '', h('h2', '', 'Ajouter'), h('div', 'ajouter-std', std.rangees([
          parCategorie('Choisir un travail', [
            ...BOUQUETS.filter((g) => g.travaux.some((t) => confiables.has(t)) && (g.id !== 'mine' || confiables.has('creuser')) && !e.liste.some((c) => !c.zone && direTravaux(c.travaux) === direTravaux(g.travaux))).map((g) => ({ cle: `plus/${g.id}`, nom: g.nom, travaux: g.travaux })),
            ...[...confiables].filter((t) => !BOUQUETS.some((g) => g.travaux.length === 1 && g.travaux[0] === t) && !e.liste.some((c) => !c.zone && !c.depot && c.travaux.length === 1 && c.travaux[0] === t)).map((t) => ({ cle: `seul/${t}`, nom: TRAVAUX[t].nom, travaux: [t] })),
            ...sansMetier(),
          ]), ...(depots.length ? [deroulante('depot', 'Remplir un dépôt', depots.map((d) => ({ cle: `depot/${d.cle}`, nom: `${d.transit ? 'Vider' : 'Remplir'} : ${d.nom}`, sous: d.transit ? 'Porte tout vers les autres dépôts' : d.atelier ? 'Ses coffres, pour l’artisan qui y travaille' : 'Jusqu’à tes quantités à garder', travaux: ['approvisionner' as const], depot: d.depot })))] : []), ...(autres.length ? [{ cle: 'copier-liste', titre: 'Copier une liste', dedans: () => [h('p', 'doux copie-std', insecables('La liste copiée remplace la sienne.')), ...autres.map((y) => std.ligne({ titre: `La liste ${de(y.nom)}`, sous: y.consignes.map((c, i) => (i ? enPhrase(direConsigne(c)) : direConsigne(c))).join(', puis '),
        boutons: [std.bouton({ texte: 'Copier', cle: `copier/${y.id}`, dit: `Copier la liste ${de(y.nom)}, à la place de la sienne`, clair: true, faire: () => { std.plis.basculer('copier-liste'); aller({ ...e, liste: [...y.consignes] }); } })] }))] }] : []),
        ], '', o.zoner ? [std.ligne({ titre: 'Peindre une zone', sous: { court: 'Puis choisir son travail', entier: 'Peins l’endroit sur la carte : seuls les travaux possibles là se proposent ensuite.' }, boutons: [std.bouton({ texte: 'Peindre', cle: 'zone-dabord', dit: `Peindre une zone pour ${x.nom}`, faire: dAbord })] })] : []))),
    ], [
      std.section('Quand c’est fini', [segments('autonome', 'Quand rien de cela n’est à faire', [[true, x.femme ? 'Elle aide ailleurs' : 'Il aide ailleurs'], [false, x.femme ? 'Elle se repose' : 'Il se repose']], e.autonome, (a) => { e.autonome = a; }),
        caseDeLui(`collecter/${x.id}`, 'Collecter tout seul : branches, pierres, paille', x.collecte, (oui) => void o.agir((s) => reglerCollecte(s, x.id, oui), oui ? `${x.nom} ramassera dehors ce qui manque.` : `${x.nom} ne ramassera plus dehors.`)),
        caseDeLui(`fabriquer/${x.id}`, 'Produire tout seul ce qui manque', x.fabrique, (oui) => void o.agir((s) => reglerFabrication(s, x.id, oui), oui ? `${x.nom} produira tout seul ce qui manque.` : `${x.nom} ne produira que ce qui est dans sa liste.`))]),
      x.aPortee ? null : h('p', 'doux note-r', `Trop loin pour t’entendre : ${il(x)} le saura en te croisant.`),
      grand('donner', 'Donner ces ordres', () => {
        const r = o.agir((s) => donnerConsignes(s, x.id, e.liste), `C’est dit à ${x.nom}.`);
        if (!r?.ok) return;
        if (e.autonome !== x.autonome) o.agir((s) => reglerAutonomie(s, x.id, e.autonome), r.avis ?? `C’est dit à ${x.nom}.`);
        fermer();
      }),
    ]));
  }
  function avis(e: Extract<Ecran, { genre: 'avis' }>, p: Panneau): HTMLElement {
    const memes = (t: readonly GenreTravail[]): boolean => !!e.travaux && direTravaux(t) === direTravaux(e.travaux);
    const puce = (cle: string, nom: string, t: readonly GenreTravail[]): HTMLElement => { const b = bout(cle, 'puce-r', nom, () => aller({ ...e, travaux: t })); presser(b, memes(t)); return b; };
    const reglage = (nom: string, choisir: HTMLElement): HTMLElement => h('div', 'reglage-std', h('b', '', nom), choisir);
    return dedans('Nouvel avis', std.colonnes([
      h('section', '', h('h2', '', 'Quel travail ?'), choix(BOUQUETS.filter((b) => !lu || b.travaux.some((t) => travauxAConfier(lu!).includes(t))).map((b) => puce(`avis-plus/${b.id}`, b.nom, b.travaux)), () => (lu ? travauxAConfier(lu) : TRAVAUX_A_CONFIER).map((t) => puce(`avis-seul/${t}`, TRAVAUX[t].nom, [t])), !!e.travaux && !BOUQUETS.some((b) => memes(b.travaux)))),
    ], [
      std.section('Comment ?', [
        reglage('Combien de fois', segments('permanent', 'Combien de fois ?', [[false, 'Une fois'], [true, 'Chaque jour']], e.permanent, (x) => { e.permanent = x; })),
        reglage('Pressé ?', segments('presse', 'Est-ce pressé ?', [[1, 'Pas pressé'], [2, 'Normal'], [3, 'En premier']] as const, e.priorite, (x) => { e.priorite = x; })),
        reglage('Personnes', o.compteur({ cle: 'bras', nom: 'Personnes', valeur: e.bras, min: 1, max: 10, regler: (n) => aller({ ...e, bras: n }) })),
        ...(o.zoner ? [std.ligne({ titre: 'Où', sous: direOu(e.zone, `À ${BABILLARD.zone} mètres autour du babillard`), boutons: [
          e.zone ? etroit(std.bouton({ texte: 'Autour', cle: 'avis-partout', dit: 'Autour du babillard', clair: true, faire: () => { const { zone: _z, ...reste } = e; aller(reste); } })) : null,
          coin('avis-zone', () => o.zoner!(e.travaux!, e.zone, (z) => aller(z ? { ...e, zone: z } : e)), !e.travaux)] })] : []),
      ]),
      h('p', 'doux note-r', `${p.intendant === undefined ? 'Ton personnage' : 'La personne qui tient le panneau'} ira clouer la feuille.`),
      grand('preparer', 'Afficher cet avis', () => {
        if (o.agir((s) => preparerAvis(s, p.id, { travail: { travaux: e.travaux!, ...(e.zone && { zone: e.zone }) }, permanent: e.permanent, priorite: e.priorite, bras: e.bras }), 'L’avis est prêt à être cloué.')?.ok) fermer();
      }, !e.travaux),
    ]));
  }
  return {
    lire(etat) {
      vue = lireGens(etat);
      if (voulu) {
        const { ecran: genre, id } = voulu;
        const x = vue?.ouvriers.find((q) => q.id === id);
        voulu = undefined;
        if (genre === 'avis') ecran = { genre, id, travaux: null, permanent: false, priorite: 2, bras: 1 };
        else if (x && genre === 'travaux') ecran = { genre, id, liste: [...x.consignes], autonome: x.autonome };
      }
      lu = etat;
      lirePorte();
      return [vue, porte];
    },
    presse(etat) {
      const v = lireGens(etat);
      return v ? aFaire(v).length : 0;
    },
    corps() {
      if (!vue) return h('div');
      // Une fiche s'ouvre entre deux lectures.
      lirePorte();
      const e = ecran;
      if (e.genre === 'avis') {
        const p = vue.panneaux.find((x) => x.id === e.id);
        if (p) return avis(e, p);
      } else if (e.genre === 'travaux') {
        const x = vue.ouvriers.find((q) => q.id === e.id);
        if (x) return travaux(e, x);
      }
      // La personne ou le panneau a disparu pendant qu'on choisissait.
      ecran = { genre: 'liste' };
      return liste(vue);
    },
    reculer() {
      if (ecran.genre === 'liste') return false;
      fermer();
      return true;
    },
    ouvrir(sujet) {
      ecran = { genre: 'liste' };
      hauteur = 0;
      reglages.clear();
      voulu = undefined;
      if (!sujet) return;
      if (sujet.ecran === 'travaux' || sujet.ecran === 'avis') voulu = sujet;
      // Sa fiche, déjà ouverte sur ce qu'on voulait.
      if (sujet.ecran === 'travaux' || sujet.ecran === 'salaire' || sujet.ecran === 'renvoyer') std.plis.choisir(FICHE, sujet.id);
      if (sujet.ecran !== 'salaire' && sujet.ecran !== 'renvoyer') return;
      std.plis.choisir(sujet.ecran === 'salaire' ? GESTE : QUESTION, `${sujet.ecran}/${sujet.id}`);
      qui.amener(`${FICHE}/${sujet.id}`);
    },
  };
}
