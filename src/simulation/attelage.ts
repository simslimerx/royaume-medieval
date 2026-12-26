import { JOURS_ANNEE, SOLS, type Sol } from '../carte/contrat';
import type { EtatJeu } from '../jeu/contrat';
import { carteDe, contoursMonde, lieuSous } from '../modele';
import { projeter } from '../modele/geometrie';
import type { Vec } from '../rendu/contrat';
import { estCouverte, estFait } from './bati';
import { type But, type Trajet, chercherChemin, longueurChemin } from './chemin';
import type { Activite, Attelage, Bete, Contenu, EspeceBete, Mene, Personne } from './contrat';
import { ABRIS } from './donnees/chantiers';
import { ACHAT_CHEVAL, ALLURES, ATTELAGE, BETES, EQUIPEMENTS, NOMS_BETES, SOINS, TRAIN } from './donnees/attelage';
import { CAPACITE_PORTAGE, FROIDEUR_FEU } from './donnees/besoins';
import { ID_JOUEUR } from './donnees/depart';
import { MARCHE } from './donnees/travaux';
import { LIBRE_CARAVANE, pasEncoreVide } from './caravane';
import { type Grille, caseLibre, coutEn, coutSurPlace, grilleDe, voieLibre } from './grille';
import { DT, type Monde, changer, entrees, coucher, estVide, froideur, grille, remplacer, retirer, nouvelId, noter, quantite, vue } from './monde';
import { type Porte, portes } from './portes';
import { guesOuverts } from '../carte/gues';
import { chargeDe, poidsDe, poserASol, prendre } from './stocks';
import { type ResultatTache, commander } from './taches';

/**
 * L'âne, le cheval et la charrette au travail. Rien ne tourne tant que `simulation.attelage` est absent. La charge reste dans les bras de
 * celui qui mène (`Personne.porte`) : les comptes ne changent pas, il en porte seulement davantage. On sort la bête tout seul, quand on y gagne.
 */
const PAS_ACTIF = 'L’âne ne travaille pas encore.';
const maj = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
export const ecrireAttelage = (m: Monde, o: Partial<Attelage>): void => {
  // Rien ne le lit par `m.etat` : l'état n'a donc pas « changé », et rien ne se recalcule quand une bête fait un pas.
  m.sim.attelage = { ...m.sim.attelage!, ...o };
};
const changerBete = (m: Monde, id: string, o: Partial<Bete>): void => ecrireAttelage(m, { betes: m.sim.attelage!.betes.map((b) => (b.id === id ? { ...b, ...o } : b)) });
export const beteDe = (sim: { attelage?: Attelage }, id: string | undefined): Bete | undefined => sim.attelage?.betes.find((b) => b.id === id);

/** RÉGLAGE. L'état lui-même si c'est déjà fait. À appeler une fois, après `commencer`. Va aux pays déjà créés. */
export const activerAttelage = (etat: EtatJeu): ResultatTache =>
  etat.simulation?.attelage ? { ok: true, etat } : commander(etat, (m) => {
    if (m.sim.seulement) return { raison: PAS_ACTIF };
    // Là où attend la caravane ; sinon, un pays déjà commencé les trouve près de sa maison.
    const h = m.etat.maisons.find((x) => estCouverte(m.etat, x));
    const c = m.etat.exterieurs.some((e) => e.id === m.sim.caravane?.objetId) || !h ? m.sim.caravane : undefined;
    const o: Vec = c ?? (h ? contoursMonde(h)[0]![0]! : m.sim.personnes.find((p) => p.id === ID_JOUEUR)!);
    const g = grille(m);
    const dehors = (p: Vec, d: number): Vec => { for (let k = 0; k < 24; k++) { const r_ = d + Math.floor(k / 8) * 2; const q = caseLibre(g, { x: p.x + Math.cos((k * Math.PI) / 4) * r_, y: p.y + Math.sin((k * Math.PI) / 4) * r_ }, 2); if (q && lieuSous(m.etat, q) === 'dehors') return q; } return caseLibre(g, p, 12) ?? p; };
    const ici = dehors(o, 3);
    const chariot = c ?? dehors(o, 6);
    m.sim.attelage = { betes: [], charrette: { x: chariot.x, y: chariot.y, angle: -Math.PI / 2 } };
    ecrireAttelage(m, { betes: [neuve(m, 'ane', ici)] });
    return undefined;
  });
function neuve(m: Monde, espece: EspeceBete, ou: Vec): Bete {
  const id = nouvelId(m, 'bete');
  const noms = NOMS_BETES[espece];
  return { id, espece, nom: noms[(m.etat.carte?.graine ?? 0) % noms.length]!, x: ou.x, y: ou.y, angle: 0, faim: 0.1, fatigue: 0, etat: 1, piquet: { x: ou.x, y: ou.y } };
}

// ───────────── Ce qu'elle porte, où elle passe, à quelle allure ─────────────

/** Ce que quelqu'un porte en un voyage, avec la bête qu'il mène. */
export function portage(m: Pick<Monde, 'sim'>, p: Personne): number {
  const b = beteDe(m.sim, p.mene?.bete);
  return CAPACITE_PORTAGE * (1 + (b && (p.mene!.avec === 'bat' || p.mene!.avec === 'charrette') ? BETES[b.espece].charges[p.mene!.avec] : 0));
}
/** Peut-il encore prendre de cette sorte ? Quatre sur la charrette, deux au bât ; dans les bras, comme avant. */
export const prendSorte = (p: Personne, porte: Contenu, r: string): boolean => {
  const avec = p.mene?.avec;
  return (avec !== 'bat' && avec !== 'charrette') || Object.hasOwn(porte, r) || Object.keys(porte).length < ATTELAGE.sortes[avec];
};
/** Une bête lasse ou mal soignée traîne. */
const entrain = (b: Bete): number => (b.etat < SOINS.las || b.fatigue > 0.7 ? 1.4 : 1);
/** Ce que coûte un mètre à qui mène ou monte une bête, par rapport à quelqu'un à pied. */
export function lenteur(sim: { attelage?: Attelage }, p: Personne, cout: number): number {
  const b = beteDe(sim, p.mene?.bete);
  return b ? ALLURES[p.mene!.avec][b.espece][cout <= MARCHE.pave + 1e-6 ? 0 : 1] * entrain(b) : 1;
}
/** Ni roue ni cavalier dans les bois, sur la glace, ni par une porte de maison ; la charrette veut un portail assez large et pas de gué. */
export const trainDe = (p: Personne): 'roues' | 'selle' | undefined => (p.mene?.avec === 'charrette' ? 'roues' : p.mene?.avec === 'selle' ? 'selle' : undefined);
export function passeAvec(m: Pick<Monde, 'etat' | 'heure'>, p: Personne, train: ReturnType<typeof trainDe>, porte: Porte): boolean {
  if (p.mene && porte.maisonId) return false;
  if (train === 'roues') for (const t of m.etat.traces) for (const q of t.portails ?? []) if (q.id === porte.ouvertureId && q.largeur < ATTELAGE.largeur) return false;
  return portes().peutPasser(vue(m as Monde), p.id, porte, m.heure);
}
const chemin = (m: Monde, p: Personne, avec: Mene['avec'] | 'pied', de: Vec, but: But, max = avec === 'pied' ? 12_000 : 8000): Trajet => {
  const { mene: _mene, ...pied } = p;
  const q: Personne = avec === 'pied' ? pied : { ...pied, mene: { bete: '', avec } };
  const train = trainDe(q);
  const r = chercherChemin(grille(m), de, but, (x) => passeAvec(m, q, train, x), m.climat.neige, { gues: train !== 'roues' && guesOuverts(m.climat), ...(train && { train }) }, max);
  m.budget -= r.cases;
  return r;
};

const longueur = (de: Vec, t: Trajet): number => (t.points ? longueurChemin(de, t.points) : Infinity);

/** Pourquoi cette bête ne travaillera pas ; null si elle est prête. */
export function refusDe(m: Pick<Monde, 'etat' | 'sim' | 'climat'>, b: Bete, avec?: Mene['avec'], p?: Personne): string | null {
  const dit = maj(BETES[b.espece].dit);
  if (b.meneur !== undefined && b.meneur !== p?.id) return `${dit} est déjà au travail.`;
  if (b.etat < SOINS.refus) return `${dit} est trop faible pour travailler : du foin, un abri, et il reprendra des forces.`;
  if (b.faim >= 0.95) return `${dit} a trop faim : mets du foin ou de la paille près de son piquet.`;
  if (b.fatigue >= SOINS.fatigue) return `${dit} est épuisé : laisse-le se reposer.`;
  if (avec === 'charrette') {
    if (!m.sim.attelage?.charrette) return 'Tu n’as pas de charrette.';
    if (pasEncoreVide(m.etat, m.sim)) return 'La charrette porte encore les pièces de ta maison : elle sera libre quand la maison sera montée.';
    if (m.climat.neige > ATTELAGE.neige) return 'Il y a trop de neige pour la charrette.';
    if (m.sim.personnes.some((q) => q.id !== p?.id && q.mene?.avec === 'charrette')) return 'La charrette est déjà prise.';
  }
  if (avec === 'araire' && !m.sim.attelage?.araire) return 'Il te faut un araire : six bûches, et une journée d’ouvrage.';
  if (avec === 'selle' && b.espece === 'ane') return 'Ton âne ne se laisse pas monter.';
  return null;
}

// ───────────── La prendre, la laisser ─────────────

export type Rejoindre = (m: Monde, p: Personne, but: But) => { ou: 'la' | 'route' | 'impossible'; p: Personne };
type Attele = Exclude<NonNullable<Activite['attele']>, 'non'>;
const dehorsIci = (m: Monde, p: Vec): boolean => lieuSous(m.etat, p) !== 'dedans';
type Quai = NonNullable<Attele['quai']>;
/** Une réserve dans la maison : la bête s'arrête devant la porte, et l'on finit à bras. */
function quaiSur(m: Monde, de: Vec, pas: readonly Vec[], vers: Vec): Quai | undefined {
  const seuil = pas.findIndex((x) => !dehorsIci(m, x));
  if (seuil < 0 && dehorsIci(m, vers)) return undefined;
  const k = (seuil < 0 ? pas.length : seuil) - 1;
  const q = k < 0 ? { x: de.x, y: de.y } : pas[k]!;
  return { x: q.x, y: q.y, portee: 2.5, reste: longueurChemin(q, pas.slice(k + 1)) };
}
/** Une seconde livraison du même voyage : où s'arrêter pour celle-ci. */
export function suiteDuVoyage(m: Monde, p: Personne, vers: But): Attele {
  const pas = chemin(m, p, 'pied', p, vers).points;
  const quai = pas ? quaiSur(m, p, pas, vers) : undefined;
  return { bete: p.mene!.bete, avec: p.mene!.avec, ...(quai && { quai }) };
}
/** Vaut-il la peine de sortir une bête pour ce transport ? `charges` : charges d'homme en tout. */
export function pourPorter(m: Monde, p: Personne, de: But, vers: But, charges: number): NonNullable<Activite['attele']> {
  const a = m.sim.attelage;
  if (!a || a.seul === false || charges < ATTELAGE.min || m.budget <= 0) return 'non';
  if (!a.betes.some((b) => !refusDe(m, b, 'bat', p)) || !dehorsIci(m, de)) return 'non';
  const pas = chemin(m, p, 'pied', de, vers).points;
  if (!pas) return 'non';
  const pied = longueurChemin(de, pas);
  const quai = quaiSur(m, de, pas, vers);
  const [but, dedans] = [quai ?? vers, quai?.reste ?? 0];
  let mieux: Attele | null = null;
  let duree = 2 * pied * Math.ceil(charges - 1e-6) * (1 - ATTELAGE.gain);
  const parMinute = 0.5;
  for (const b of a.betes) for (const avec of ['bat', 'charrette'] as const) {
    if (refusDe(m, b, avec, p)) continue;
    const menee = p.mene?.bete === b.id;
    const attelee = menee && p.mene!.avec === avec;
    const chercher = menee ? 0 : Math.hypot(b.x - p.x, b.y - p.y);
    if (chercher > ATTELAGE.loin) continue;
    const c = avec === 'charrette' && !attelee ? a.charrette! : null;
    const detour = c ? Math.hypot(b.x - c.x, b.y - c.y) + Math.hypot(c.x - de.x, c.y - de.y) : Math.hypot(b.x - de.x, b.y - de.y);
    const voyages = Math.ceil(charges / (1 + BETES[b.espece].charges[avec]) - 1e-6);
    const allure = ((ALLURES[avec][b.espece][0] + ALLURES[avec][b.espece][1]) / 2) * entrain(b);
    const temps = chercher + detour * 1.1 + (attelee ? 0 : ATTELAGE.minutes[avec] * parMinute) + 2 * ATTELAGE.charger * charges * parMinute + 2 * Math.max(0, pied - dedans) * voyages * allure + 2 * dedans * Math.ceil(charges - 1e-6);
    if (temps >= duree) continue;
    // Passe-t-elle vraiment, de là où elle est jusqu'au tas, puis du tas à la réserve ?
    const depuis = c ?? (menee ? p : b);
    const la = chemin(m, p, avec, caseLibre(grille(m), depuis) ?? depuis, { ...de, portee: Math.max(de.portee, avec === 'charrette' ? 2.2 : 1.2) });
    if (!la.points || !chemin(m, p, avec, la.points.at(-1) ?? depuis, but).points) continue;
    [mieux, duree] = [{ bete: b.id, avec, ...(quai && { quai }) }, temps];
  }
  return mieux ?? 'non';
}
/** Une minute pour aller chercher la bête, la harnacher. `pret` : c'est fait. */
export function prendreBete(m: Monde, p: Personne, voulu: Attele, rejoindre: Rejoindre): { p: Personne; pret: boolean } {
  const rate = (q: Personne): { p: Personne; pret: boolean } => ({ p: { ...detacher(m, q), chemin: [], activite: { ...sansReste(q.activite), attele: 'non' } }, pret: false });
  if (p.mene?.bete === voulu.bete && p.mene.avec === voulu.avec) return { p, pret: true };
  const b = beteDe(m.sim, voulu.bete);
  if (!b || refusDe(m, b, voulu.avec, p)) return rate(p);
  const a = p.activite;
  if (a.reste !== undefined && a.reste > 0) {
    if (a.reste > DT) return { p: { ...p, activite: { ...a, reste: a.reste - DT } }, pret: false };
    changerBete(m, b.id, { meneur: p.id });
    if (voulu.avec === 'charrette') atteler(m, b);
    return { p: { ...p, activite: sansReste(a), mene: { bete: b.id, avec: voulu.avec } }, pret: false };
  }
  // La charrette et l'araire restent où on les a laissés : il y mène la bête d'abord.
  if (voulu.avec === 'charrette') libererCharrette(m);
  const la = voulu.avec === 'charrette' ? m.sim.attelage!.charrette! : voulu.avec === 'araire' ? m.sim.attelage!.araire! : null;
  if (p.mene?.bete !== b.id) {
    if (p.mene) p = detacher(m, p);
    const r = rejoindre(m, p, { x: b.x, y: b.y, portee: 1.3 });
    if (r.ou === 'impossible') return rate(p);
    if (r.ou === 'route') return { p: r.p, pret: false };
    p = r.p;
    if (la) {
      changerBete(m, b.id, { meneur: p.id });
      return { p: { ...p, chemin: [], mene: { bete: b.id, avec: 'bat' } }, pret: false };
    }
  }
  if (la) {
    const devant = voulu.avec === 'charrette' ? devantLaCharrette(m, p, b.espece) : { x: la.x, y: la.y, portee: 1.6 };
    if (!devant) return rate(p);
    const r = rejoindre(m, p, devant);
    if (r.ou === 'impossible') return rate(p);
    if (r.ou === 'route') return { p: r.p, pret: false };
    p = r.p;
  }
  return { p: { ...p, chemin: [], activite: { ...p.activite, reste: ATTELAGE.minutes[voulu.avec] / 60 } }, pret: false };
}
/** Là où il se tient, la bête derrière lui, quand elle entre à reculons entre les brancards. On tourne la charrette à la main si le devant est pris. */
function devantLaCharrette(m: Monde, p: Personne, espece: EspeceBete): But | null {
  const c = m.sim.attelage!.charrette!;
  const d = TRAIN.pivot + TRAIN.brancards[espece] + TRAIN.menee[espece];
  const g = grille(m);
  for (const k of [0, 1, -1, 2, -2, 3, -3, 4]) {
    const angle = c.angle + (k * Math.PI) / 4;
    const la = { x: c.x + u(angle).x * d, y: c.y + u(angle).y * d };
    if (!coutEn(g, la) || !voieLibre(g, c, la) || !chemin(m, p, 'bat', p, { ...la, portee: 0.45 }).points) continue;
    if (k) ecrireAttelage(m, { charrette: { ...c, angle } });
    return { ...la, portee: 0.45 };
  }
  return null;
}
const sansReste = ({ reste: _reste, ...a }: Activite): Activite => a;
/** La caravane enfin vide devient sa charrette : ce qu'elle gardait au sec reste là, sous sa bâche. */
function libererCharrette(m: Monde): void {
  const o = m.etat.exterieurs.find((e) => e.id === m.sim.caravane?.objetId);
  if (!o) return;
  const s = m.sim.stocks.find((x) => x.objetId === o.id);
  if (s && !estVide(s.contenu)) {
    const la = caseLibre(grille(m), { x: o.x + LIBRE_CARAVANE.x, y: o.y + LIBRE_CARAVANE.y }, 6) ?? o;
    m.sim.stocks.push({ id: nouvelId(m, 'bache'), genre: 'sol', x: la.x, y: la.y, contenu: s.contenu, baluchon: true });
    remplacer(m.sim.stocks, { ...s, contenu: {} });
  }
  m.etat = { ...m.etat, exterieurs: m.etat.exterieurs.filter((e) => e !== o) };
  ecrireAttelage(m, { charrette: { x: o.x, y: o.y, angle: o.angle - Math.PI / 2 } });
}
const u = (a: number): Vec => ({ x: Math.cos(a), y: Math.sin(a) });
/** La bête prend sa place entre les brancards. */
function atteler(m: Monde, b: Bete): void {
  const c = m.sim.attelage!.charrette!;
  const d = TRAIN.pivot + TRAIN.brancards[b.espece];
  changerBete(m, b.id, { x: c.x + u(c.angle).x * d, y: c.y + u(c.angle).y * d, angle: c.angle });
}
/** Il l'attache là où elle est, et laisse là ce qu'elle tirait. Ce qui ne tient pas dans ses bras reste à terre. */
export function detacher(m: Monde, p: Personne): Personne {
  if (p.monture !== undefined) p = oublierMonture(m, p);
  if (!p.mene) return p;
  const { mene, ...libre } = p;
  const g = grille(m);
  const b = beteDe(m.sim, mene.bete);
  if (b) {
    const bonne = coutEn(g, b) > 0 && Math.hypot(b.x - p.x, b.y - p.y) < 6 && (mene.avec !== 'bat' || voieLibre(g, p, b)) ? b : (caseLibre(g, p, 3) ?? p);
    changerBete(m, mene.bete, { meneur: undefined, x: bonne.x, y: bonne.y });
  }
  const c = m.sim.attelage!.charrette;
  if (mene.avec === 'charrette' && c && !coutEn(g, c)) ecrireAttelage(m, { charrette: { x: p.x, y: p.y, angle: c.angle } });
  let { porte } = libre;
  for (const [r, q] of entrees(porte)) {
    const trop = Math.min(q, (chargeDe(porte) - CAPACITE_PORTAGE) / poidsDe(r));
    if (trop <= 1e-6) continue;
    poserASol(m, r, trop, p.x, p.y);
    porte = changer(porte, r, -trop);
  }
  let ici: Vec = p;
  if (mene.avec === 'selle' && b) {
    const q = { x: p.x + u(b.angle).y * TRAIN.flanc, y: p.y - u(b.angle).x * TRAIN.flanc };
    if (coutSurPlace(g, q) && voieLibre(g, p, q)) ici = q;
  }
  return { ...libre, porte, x: ici.x, y: ici.y };
}

// ───────────── À cheval ─────────────

/** Le chemin à cheval vers cet endroit, ou jusqu'au plus près où il passe : devant la porte, à la lisière. Null : à pied, cela vaut mieux. */
export function cheminMonte(m: Monde, p: Personne, but: But, min = ATTELAGE.trajet / 2): Vec[] | null {
  const pas = chemin(m, p, 'pied', p, but).points;
  const pied = pas ? longueurChemin(p, pas) : 0;
  if (!pas || pied < min) return null;
  const gagne = (l: Vec[], reste: number): boolean => l.length > 0 && longueurChemin(p, l) * ALLURES.selle.cheval[1] + reste < pied * 0.9;
  if (dehorsIci(m, but)) {
    const r = chemin(m, p, 'selle', p, but, 6000).points;
    if (r && gagne(r, 0)) return r;
  }
  // Une maison, un bois au bout : il suit le même chemin qu'à pied, et descend là où le cheval ne passe plus.
  const g = grille(m);
  const barre = (q: Vec): boolean => { const c = coutEn(g, q); return !c || Math.abs(c - MARCHE.foret) < 0.03 || Math.abs(c - MARCHE.glace) < 0.03 || !dehorsIci(m, q); };
  const la: Vec[] = [];
  let de: Vec = p;
  for (const q of pas) {
    const l = Math.hypot(q.x - de.x, q.y - de.y);
    const n = Math.ceil(l);
    let bon = 0;
    while (bon < n && !barre({ x: de.x + ((q.x - de.x) * (bon + 1)) / n, y: de.y + ((q.y - de.y) * (bon + 1)) / n })) bon++;
    if (bon < n) {
      if (bon > 1) la.push({ x: de.x + ((q.x - de.x) * (bon - 1)) / n, y: de.y + ((q.y - de.y) * (bon - 1)) / n });
      break;
    }
    la.push(q);
    de = q;
  }
  return gagne(la, pied - longueurChemin(p, la)) ? la : null;
}
/** Un cheval prêt tout près, pour un long trajet : il va d'abord à lui. Null : il part à pied. */
export function enSelle(m: Monde, p: Personne, but: But): Personne | null {
  const a = m.sim.attelage;
  if (!a || a.seul === false || p.mene || p.monture !== undefined || p.aDeux || p.perche || p.visite || p.etal || Math.hypot(but.x - p.x, but.y - p.y) < ATTELAGE.trajet * 0.7 || chargeDe(p.porte) > CAPACITE_PORTAGE + 1e-6) return null;
  const b = a.betes.find((x) => x.espece === 'cheval' && !refusDe(m, x, 'selle', p) && Math.hypot(x.x - p.x, x.y - p.y) <= ATTELAGE.montoir);
  if (!b || !cheminMonte(m, { ...p, x: b.x, y: b.y }, but, ATTELAGE.trajet)) return null;
  const la = chemin(m, p, 'pied', p, { x: b.x, y: b.y, portee: 1.1 }).points;
  if (!la) return null;
  changerBete(m, b.id, { meneur: p.id });
  const q = { ...p, monture: b.id, chemin: la };
  return la.length ? q : aSaMonture(m, q);
}
export function oublierMonture(m: Monde, p: Personne): Personne {
  const { monture, ...q } = p;
  if (monture !== undefined && beteDe(m.sim, monture)?.meneur === p.id) changerBete(m, monture, { meneur: undefined });
  return q;
}
/** Il est arrivé à son cheval : il monte. S'il n'y est pas, il y renonce. */
export function aSaMonture(m: Monde, p: Personne): Personne {
  const b = beteDe(m.sim, p.monture);
  if (!b || Math.hypot(b.x - p.x, b.y - p.y) > 1.5 || refusDe(m, b, 'selle', p)) return oublierMonture(m, p);
  const { monture: _monture, ...q } = p;
  return { ...q, x: b.x, y: b.y, chemin: [], mene: { bete: b.id, avec: 'selle', geste: ATTELAGE.minutes.selle } };
}
export const descendre = (p: Personne): Personne => ({ ...p, chemin: [], mene: { ...p.mene!, geste: ATTELAGE.minutes.selle, descend: true } });
/** Une minute à monter, ou à mettre pied à terre. */
export function gesteDeSelle(m: Monde, p: Personne): Personne {
  const { geste, descend, ...mene } = p.mene!;
  if (geste! > 1) return { ...p, mene: { ...p.mene!, geste: geste! - 1 } };
  return descend ? detacher(m, { ...p, mene }) : { ...p, mene };
}

// ───────────── Ce qui suit, derrière lui ou devant ─────────────

interface Pose3 { x: number; y: number; angle: number }
const tourner = (de: number, vers: number, max: number): number => de + Math.max(-max, Math.min(max, Math.atan2(Math.sin(vers - de), Math.cos(vers - de))));
/** Où sont la bête et ce qu'elle tire quand son meneur arrive en `p`, après `minutes` (0..1) : elle suit à la longe, la charrette suit la bête, sans jamais glisser de côté. */
export function suivreMeneur(avec: Mene['avec'], espece: EspeceBete, b: Pose3, c: Pose3 | undefined, p: Vec, minutes: number): { bete: Pose3; charrette?: Pose3; araire?: Pose3 } {
  if (avec === 'selle' || avec === 'araire') {
    const d = avec === 'selle' ? 0 : TRAIN.soc + TRAIN.araire[espece];
    const avant = { x: b.x - u(b.angle).x * d, y: b.y - u(b.angle).y * d };
    const l = Math.hypot(p.x - avant.x, p.y - avant.y);
    const angle = l > 0.005 && l < 3 ? tourner(b.angle, Math.atan2(p.y - avant.y, p.x - avant.x), TRAIN.virage[avec] * minutes) : b.angle;
    return { bete: { x: p.x + u(angle).x * d, y: p.y + u(angle).y * d, angle }, ...(avec === 'araire' && { araire: { x: p.x + u(angle).x * TRAIN.soc, y: p.y + u(angle).y * TRAIN.soc, angle } }) };
  }
  const longe = TRAIN.menee[espece];
  const loin = Math.hypot(p.x - b.x, p.y - b.y);
  // Elle tourne à son rythme, puis avance : elle ne recule ni ne glisse, et rattrape son retard en allongeant le pas.
  const vers = Math.atan2(p.y - b.y, p.x - b.x);
  const angle = loin > 0.5 ? tourner(b.angle, vers, TRAIN.virage[avec] * minutes) : b.angle;
  const pas = Math.min(Math.max(0, loin - longe) * Math.max(0, Math.cos(vers - angle)), TRAIN.pas * minutes);
  const bete = { x: b.x + u(angle).x * pas, y: b.y + u(angle).y * pas, angle };
  if (avec !== 'charrette' || !c) return { bete };
  const br = TRAIN.brancards[espece];
  const pivot = { x: bete.x - u(angle).x * br, y: bete.y - u(angle).y * br };
  let caisse = Math.hypot(pivot.x - c.x, pivot.y - c.y) > 0.3 ? Math.atan2(pivot.y - c.y, pivot.x - c.x) : c.angle;
  caisse = angle + Math.max(-TRAIN.braquage, Math.min(TRAIN.braquage, Math.atan2(Math.sin(caisse - angle), Math.cos(caisse - angle))));
  return { bete, charrette: { x: pivot.x - u(caisse).x * TRAIN.pivot, y: pivot.y - u(caisse).y * TRAIN.pivot, angle: caisse } };
}
/** À la fin de sa minute, la bête et la charrette l'ont suivi. */
export function trainer(m: Monde, p: Personne): void {
  const b = beteDe(m.sim, p.mene?.bete);
  if (!b || p.mene!.geste) return;
  const s = suivreMeneur(p.mene!.avec, b.espece, b, m.sim.attelage!.charrette, p, 1);
  if (s.bete.x !== b.x || s.bete.y !== b.y || s.bete.angle !== b.angle || b.meneur !== p.id) changerBete(m, b.id, { ...s.bete, meneur: p.id });
  if (s.charrette) ecrireAttelage(m, { charrette: s.charrette });
  if (s.araire) ecrireAttelage(m, { araire: s.araire });
}
/** Il lâche la bête dès qu'il fait autre chose que ce pour quoi il l'a prise. */
export function gardeLaBete(p: Personne, laboure: boolean): boolean {
  const { avec } = p.mene!;
  const a = p.activite;
  if (avec === 'selle') return p.chemin.length > 0 || p.cherche !== undefined || a.etape !== 'faire';
  if (a.genre === 'oisif') return !a.halte;
  if (a.genre === 'porter') return a.attele !== 'non' && a.cle?.[0] !== 'c';
  return a.genre === 'travailler' && (a.cle?.[0] === 'z' || (a.attele !== undefined && a.attele !== 'non' && laboure));
}
/** Labourer à l'araire : seulement s'il reste de l'ouvrage. */
export function pourLabourer(m: Monde, p: Personne, heures: number): NonNullable<Activite['attele']> {
  const a = m.sim.attelage;
  if (!a?.araire || a.seul === false || heures < ATTELAGE.labour) return 'non';
  const b = a.betes.filter((x) => !refusDe(m, x, 'araire', p) && Math.hypot(x.x - p.x, x.y - p.y) <= ATTELAGE.loin).sort((x, y) => BETES[y.espece].labour - BETES[x.espece].labour)[0];
  return b ? { bete: b.id, avec: 'araire' } : 'non';
}
export const rendementAraire = (m: Pick<Monde, 'sim'>, p: Personne): number => { const b = p.mene?.avec === 'araire' ? beteDe(m.sim, p.mene.bete) : undefined; return b ? BETES[b.espece].labour / entrain(b) : 1; };

// ───────────── La soigner ─────────────

/** Une maison couverte, une halle ou une hutte tout près. */
export function abritee(etat: EtatJeu, p: Vec): boolean {
  const pres = (c: readonly Vec[]): boolean => c.some((a, i) => projeter(p, a, c[(i + 1) % c.length]!).d <= SOINS.abri);
  return etat.maisons.some((h) => estCouverte(etat, h) && contoursMonde(h).some(pres)) || etat.exterieurs.some((e) => Object.hasOwn(ABRIS, e.type) && estFait(etat, e.id) && Math.hypot(e.x - p.x, e.y - p.y) <= SOINS.abri + 1);
}
const dansLHerbe = (m: Pick<Monde, 'etat' | 'climat'>, p: Vec): boolean => {
  const c = carteDe(m.etat);
  return !!c && m.climat.neige < 0.2 && m.climat.saison !== 'hiver' && SOINS.herbe.includes(SOLS[c.sols[Math.floor(p.y) * c.cote + Math.floor(p.x)]!] as Sol);
};
const foinDans = (c: Contenu): number => quantite(c, 'fourrage') + quantite(c, 'paille') * SOINS.paille;
const foin = (m: Pick<Monde, 'sim'>, b: Vec) => m.sim.stocks.filter((s) => s.genre !== 'foyer' && foinDans(s.contenu) > 0.05 && Math.hypot(s.x - b.x, s.y - b.y) <= SOINS.longe).sort((x, y) => Number(quantite(y.contenu, 'fourrage') > 0.05) - Number(quantite(x.contenu, 'fourrage') > 0.05) || Math.hypot(x.x - b.x, x.y - b.y) - Math.hypot(y.x - b.x, y.y - b.y))[0];
/** Les places contre un mur couvert, dehors, la plus proche d'abord. */
function abris(m: Monde, o: Vec): Vec[] {
  const g = grille(m);
  return m.etat.maisons.filter((h) => estCouverte(m.etat, h)).flatMap((h) => contoursMonde(h).flatMap((c) => c.flatMap((p, i) => {
    const q = c[(i + 1) % c.length]!;
    const l = Math.hypot(q.x - p.x, q.y - p.y) || 1;
    return [1.8, -1.8].map((d) => ({ x: (p.x + q.x) / 2 - ((q.y - p.y) / l) * d, y: (p.y + q.y) / 2 + ((q.x - p.x) / l) * d }));
  }))).filter((p) => coutEn(g, p) > 0 && dehorsIci(m, p)).sort((p, q) => Math.hypot(p.x - o.x, p.y - o.y) - Math.hypot(q.x - o.x, q.y - o.y));
}
/** L'hiver, ou là où il n'y a pas d'herbe : son piquet va de lui-même près du foin et d'un mur. Celui que tu as choisi ne bouge pas. */
function hiverner(m: Monde, b: Bete): Bete {
  if (b.choisi || dansLHerbe(m, b.piquet) || (foin(m, b.piquet) && abritee(m.etat, b.piquet))) return b;
  const l = abris(m, b.piquet).slice(0, 12);
  const tas = m.sim.stocks.filter((s) => s.genre !== 'foyer' && foinDans(s.contenu) > 1).sort((x, y) => Math.hypot(x.x - b.x, x.y - b.y) - Math.hypot(y.x - b.x, y.y - b.y))[0];
  const la = l.find((p) => foin(m, p)) ?? (tas && !foin(m, b.piquet) ? caseLibre(grille(m), { x: tas.x + 2, y: tas.y }, 6) : undefined) ?? (abritee(m.etat, b.piquet) || foin(m, b.piquet) ? undefined : l[0]);
  return la && dehorsIci(m, la) && Math.hypot(la.x - b.piquet.x, la.y - b.piquet.y) > 1 ? { ...b, piquet: { x: la.x, y: la.y }, demande: true } : b;
}
/** La place libre la plus proche, hors des maisons. */
function dehorsPres(m: Monde, p: Vec): Vec | null {
  const g = grille(m);
  for (let r = 1; r <= 20; r++) for (let i = 0; i < 16; i++) { const q = { x: p.x + Math.cos((i * Math.PI) / 8) * r, y: p.y + Math.sin((i * Math.PI) / 8) * r }; if (coutEn(g, q) > 0 && dehorsIci(m, q)) return q; }
  return null;
}
/** Une fois par heure : l'herbe, le foin, la fatigue, le froid. */
export function soigner(m: Monde): void {
  if (!m.sim.attelage) return;
  // La bâche s'en va une fois vide.
  for (const s of m.sim.stocks.filter((x) => x.id.startsWith('bache-') && estVide(x.contenu))) retirer(m.sim.stocks, s.id);
  // On a bâti là où elles attendaient : elles se rangent à côté.
  const g = grille(m);
  const ranger = <T extends Vec>(x: T): T => { const la = coutEn(g, x) > 0 && dehorsIci(m, x) ? null : dehorsPres(m, x); return la ? { ...x, x: la.x, y: la.y } : x; };
  const { charrette } = m.sim.attelage;
  if (charrette && !m.sim.personnes.some((p) => p.mene?.avec === 'charrette') && ranger(charrette) !== charrette) ecrireAttelage(m, { charrette: ranger(charrette) });
  for (const b0 of m.sim.attelage.betes) {
    let b: Bete = b0.meneur === undefined ? ranger(b0) : b0;
    if (!coutEn(g, b.piquet) || !dehorsIci(m, b.piquet)) b = { ...b, piquet: { x: b.x, y: b.y } };
    const meneur = m.sim.personnes.find((p) => p.id === b.meneur);
    if (b.meneur !== undefined && meneur?.mene?.bete !== b.id && meneur?.monture !== b.id) { const { meneur: _meneur, ...libre } = b; b = libre; }
    const mene = meneur?.mene?.bete === b.id;
    const f = BETES[b.espece];
    let { faim, fatigue, etat } = b;
    if (mene) [faim, fatigue] = [faim + SOINS.faimOuvrage, fatigue + f.peine];
    else {
      fatigue -= SOINS.repos;
      if (dansLHerbe(m, b)) faim -= SOINS.brouter;
      else {
        faim += SOINS.faim;
        const s = faim > 0.3 ? foin(m, b) : undefined;
        if (s) {
          const r = quantite(s.contenu, 'fourrage') > 0.05 ? 'fourrage' as const : 'paille' as const;
          // Une journée à ne rien faire creuse de 24 × `faim` : c'est ce que rendent ses bottes du jour.
          const parBotte = ((24 * SOINS.faim) / f.bottes) * (r === 'paille' ? SOINS.paille : 1);
          const q = Math.min(quantite(s.contenu, r), faim / parBotte);
          prendre(m, s, r, q);
          noter(m, 'mange', r, q);
          faim -= q * parBotte;
        }
      }
    }
    [faim, fatigue] = [Math.max(0, Math.min(1, faim)), Math.max(0, Math.min(1, fatigue))];
    const froid = froideur(m) >= FROIDEUR_FEU && !mene && !abritee(m.etat, b);
    etat = Math.max(SOINS.plancher, Math.min(1, etat + (faim >= 1 || froid ? -(faim >= 1 ? SOINS.perte.faim : 0) - (froid ? SOINS.perte.froid * froideur(m) : 0) : SOINS.reprise) / 24));
    b = { ...b, faim, fatigue, etat };
    if (Math.floor(m.heure) === 6) b = hiverner(m, b);
    ecrireAttelage(m, { betes: m.sim.attelage!.betes.map((x) => (x.id === b.id ? b : x)) });
  }
}
/** Ce qu'il faut savoir de ses bêtes, bien avant qu'elles ne s'affaiblissent. */
export function alertesBetes(m: Monde): { id: string; niveau: 'info' | 'attention'; phrase: string; ou: Vec }[] {
  const l: { id: string; niveau: 'info' | 'attention'; phrase: string; ou: Vec }[] = [];
  const garde = m.sim.stocks.reduce((s, x) => s + foinDans(x.contenu), 0);
  const jour = m.jour % JOURS_ANNEE;
  for (const b of m.sim.attelage?.betes ?? []) {
    const [ou, dit] = [{ x: b.x, y: b.y }, maj(BETES[b.espece].dit)];
    const dire = (id: string, niveau: 'info' | 'attention', phrase: string): void => void l.push({ id: `${id}:${b.id}`, niveau, phrase, ou });
    if (b.etat < SOINS.las) dire('bete', 'attention', `${dit} s’affaiblit et travaille moins : ${b.faim > 0.6 ? 'donne-lui du foin' : 'mets-le à l’abri'}.`);
    else if (b.faim > 0.6) dire('bete', 'attention', `${dit} a faim : ${garde > 1 ? 'attache-le près du foin' : 'fauche des herbes hautes, ou garde de la paille'}.`);
    else if (froideur(m) >= FROIDEUR_FEU && b.meneur === undefined && !abritee(m.etat, b)) dire('bete', 'info', `${dit} a froid dehors : attache-le contre un mur, sous un toit.`);
    else if (jour >= SOINS.hiver.prevenir && jour < 36 && garde < BETES[b.espece].bottes * SOINS.hiver.jours) dire('foin', 'info', `${dit} mangera ${Math.ceil(BETES[b.espece].bottes * SOINS.hiver.jours)} bottes de fourrage cet hiver : fauche des herbes hautes, ou garde de la paille.`);
  }
  return l;
}
/** Le soir, ou quand elle a faim, elle rentre à son piquet : quelqu'un la ramène. */
export function aRamener(m: Monde, b: Bete): boolean {
  return b.meneur === undefined && Math.hypot(b.x - b.piquet.x, b.y - b.piquet.y) > (b.demande ? 1.5 : 4) && (m.heure >= coucher(m) - 2 || b.faim > 0.6 || b.demande === true);
}
/** Une minute pour ramener la bête à son piquet ; null : c'est fait, ou impossible. */
export function ramener(m: Monde, p: Personne, id: string, rejoindre: Rejoindre): Personne | null {
  const b = beteDe(m.sim, id);
  if (!b || (b.meneur !== undefined && b.meneur !== p.id)) return null;
  // Il n'y a pas moyen d'y aller : son piquet est là où elle est.
  const rester = (): null => (changerBete(m, id, { piquet: { x: b.x, y: b.y }, demande: undefined }), null);
  if (p.mene?.bete !== id || p.mene.avec !== 'bat') {
    if (p.mene) p = detacher(m, p);
    const r = rejoindre(m, p, { x: b.x, y: b.y, portee: 1.3 });
    if (r.ou === 'impossible') return rester();
    if (r.ou === 'route') return r.p;
    changerBete(m, id, { meneur: p.id });
    return { ...r.p, chemin: [], mene: { bete: id, avec: 'bat' } };
  }
  const r = rejoindre(m, p, { x: b.piquet.x, y: b.piquet.y, portee: 1.5 });
  if (r.ou === 'route') return r.p;
  const q = detacher(m, r.p);
  if (r.ou !== 'la') return rester();
  changerBete(m, id, { x: b.piquet.x, y: b.piquet.y, demande: undefined });
  return { ...q, activite: { genre: 'oisif', etape: 'faire' } };
}

// ───────────── Les gestes du joueur ─────────────

/** « Attache-le ici », « Mets-le à l'abri » : son piquet. Quelqu'un l'y mène. */
export const placerPiquet = (etat: EtatJeu, id: string, point: Vec): ResultatTache =>
  commander(etat, (m) => {
    const b = beteDe(m.sim, id);
    if (!b) return { raison: 'Cette bête n’est plus là.' };
    const g = grille(m);
    const p = Number.isFinite(point.x) && Number.isFinite(point.y) && coutEn(g, point) > 0 ? point : null;
    if (!p) return { raison: 'On ne peut pas planter de piquet ici.' };
    changerBete(m, id, { piquet: { x: p.x, y: p.y }, choisi: true, demande: true });
    return dansLHerbe(m, p) || abritee(m.etat, p) || foin(m, p) ? undefined : { avis: 'Ni herbe, ni foin, ni abri ici : il n’y restera pas longtemps en bonne santé.' };
  });
/** Vrai : on sort la bête de soi-même quand on y gagne. Faux : elle reste à son piquet. */
export const reglerAttelage = (etat: EtatJeu, seul: boolean): ResultatTache => commander(etat, (m) => (m.sim.attelage ? (ecrireAttelage(m, { seul }), undefined) : { raison: PAS_ACTIF }));
export const fabriquerEquipement = (etat: EtatJeu, quoi: keyof typeof EQUIPEMENTS): ResultatTache =>
  commander(etat, (m) => {
    if (!m.sim.attelage) return { raison: PAS_ACTIF };
    if (!Object.hasOwn(EQUIPEMENTS, quoi)) return { raison: 'On ne sait pas fabriquer cela.' };
    if (m.sim.attelage.araire) return { raison: 'Tu as déjà un araire.' };
    if (m.sim.attelage.ouvrage) return { raison: 'On y travaille déjà.' };
    ecrireAttelage(m, { ouvrage: { quoi, fait: 0 } });
    return undefined;
  });
/** Pourquoi on ne peut pas acheter de cheval aujourd'hui ; null : on le peut. */
export function refusCheval(m: Monde): string | null {
  if (!m.sim.attelage) return PAS_ACTIF;
  if (m.sim.attelage.betes.some((b) => b.espece === 'cheval')) return 'Tu as déjà un cheval.';
  if (!m.sim.personnes.some((p) => p.etal?.etape === 'tenir')) return 'Seul le marchand ambulant en vend : attends son passage.';
  if (m.sim.pieces < ACHAT_CHEVAL.prix) return `Il te manque ${ACHAT_CHEVAL.prix - Math.floor(m.sim.pieces)} pièces.`;
  if (!m.etat.maisons.some((h) => estCouverte(m.etat, h))) return 'Il lui faut un abri : une maison couverte ou une halle.';
  const bottes = m.sim.stocks.reduce((s, x) => s + quantite(x.contenu, 'fourrage') + quantite(x.contenu, 'paille') * SOINS.paille, 0);
  return bottes < ACHAT_CHEVAL.bottes ? `Il lui faut de quoi manger : garde au moins ${ACHAT_CHEVAL.bottes} bottes de fourrage, ou ${Math.ceil(ACHAT_CHEVAL.bottes / SOINS.paille)} de paille.` : null;
}
export const acheterCheval = (etat: EtatJeu): ResultatTache =>
  commander(etat, (m) => {
    const raison = refusCheval(m);
    if (raison) return { raison };
    const vendeur = m.sim.personnes.find((p) => p.etal?.etape === 'tenir')!;
    const b = neuve(m, 'cheval', caseLibre(grille(m), { x: vendeur.x + 1.5, y: vendeur.y + 1.5 }, 6) ?? vendeur);
    m.sim.pieces -= ACHAT_CHEVAL.prix;
    ecrireAttelage(m, { betes: [...m.sim.attelage!.betes, { ...b, piquet: m.sim.attelage!.betes[0]?.piquet ?? b.piquet, demande: true }] });
    return undefined;
  });

// ───────────── Lire ─────────────

export interface VueBete {
  id: string;
  espece: EspeceBete;
  nom: string;
  /** Son milieu, et où elle regarde. À la longe et `broute` : c'est le piquet ; dessine-la avec `creerBeteAuPiquet`. */
  x: number;
  y: number;
  angle: number;
  /** À passer tel quel à `creerBete` ; `attele` : `creerCharretteAttelee` la dessine déjà. */
  dessin: 'marche' | 'arret' | 'broute' | 'couche' | 'attele' | 'bate' | 'selle' | 'araire';
  allure: 'arret' | 'marche' | 'trot';
  /** Avancement du pas (1 : un cycle), d'après les mètres vraiment faits. */
  phase: number;
  /** Quelqu'un est dessus. */
  monte: boolean;
  avec: Mene['avec'] | 'longe';
  piquet?: Vec;
  /** Qui la mène, ou la monte. */
  meneur?: string;
  /** Ce qu'elle porte au bât : une ou deux sortes. `charges` : 0 à 3, pour le dessin. */
  charge: { ressource: string; quantite: number }[];
  charges: number;
  /** 0..1, 1 au pire ; `etat` : 1 au mieux. */
  faim: number;
  fatigue: number;
  etat: number;
  /** « Broute près de son piquet ». */
  phrase: string;
  /** Pourquoi elle ne travaillera pas. */
  refus?: string;
}
export interface VueAttelage {
  betes: VueBete[];
  /** Null : c'est encore la caravane, pleine de sa maison. `charge`, `plein` (quantité totale d'une charrette pleine), `braquage`, `chemin` (m) : à passer tels quels à `creerCharretteAttelee`. `bete` null : dételée. */
  charrette: { x: number; y: number; angle: number; bete: EspeceBete | null; beteId?: string; roule: boolean; braquage: number; chemin: number; charge: { ressource: string; quantite: number }[]; plein: number; /** Part remplie, 0..1. */ part: number } | null;
  /** Pourquoi la charrette ne sert pas en ce moment. */
  refusCharrette?: string;
  /** `null` : pas encore fait. `x`, `y` : la pointe du soc ; `bete` : l'espèce attelée, absente au repos. */
  araire: { x: number; y: number; angle: number; bete?: EspeceBete; chemin: number } | null;
  /** Part faite, pendant qu'on le fabrique. */
  araireEnCours?: number;
  seul: boolean;
  cheval: { prix: number; possible: boolean; raison?: string };
}
/** L'angle de qui monte ou laboure, et le geste de monter : ils viennent de la bête. Null : rien à changer. */
export function dessinDuMeneur(m: Pick<Monde, 'sim'>, p: Personne, ou: Vec, minutes: number, bouge: boolean, metres: number): { angle?: number; pose: 'mener_bete' | 'labourer_araire' | 'cavalier' | 'monter_en_selle'; phase?: number } | null {
  const b = beteDe(m.sim, p.mene?.bete);
  if (!b) return null;
  const { avec, geste, descend } = p.mene!;
  if (geste) {
    const t = Math.min(1, (ATTELAGE.minutes.selle - geste + minutes) / ATTELAGE.minutes.selle);
    return { angle: b.angle, pose: 'monter_en_selle', phase: descend ? 1 - t : t };
  }
  if (avec === 'bat' || avec === 'charrette') return bouge ? { pose: 'mener_bete' } : null;
  const { angle } = suivreMeneur(avec, b.espece, b, undefined, ou, minutes).bete;
  const f = TRAIN.foulee[b.espece];
  return avec === 'araire' ? (p.activite.etape === 'faire' || bouge ? { angle, pose: 'labourer_araire' } : null) : { angle, pose: 'cavalier', phase: bouge ? (metres / (trotte(b) ? f.trot : f.marche)) % 1 : 0 };
}
const trotte = (b: Bete): boolean => b.espece === 'cheval' && entrain(b) === 1;
/** `gens` : ceux que l'on dessine à cet instant. La bête suit le sien ; attelée, la charrette suit la bête. */
export function attelage(m: Monde, gens: readonly { id: string; x: number; y: number }[], metresDe: (p: Personne) => { bouge: boolean; metres: number }): VueAttelage | null {
  const a = m.sim.attelage;
  if (!a) return null;
  const caravane = m.etat.exterieurs.some((e) => e.id === m.sim.caravane?.objetId);
  const liste = (c: Contenu): { ressource: string; quantite: number }[] => entrees(c).map(([ressource, q]) => ({ ressource, quantite: q }));
  let charrette: VueAttelage['charrette'] = a.charrette && !caravane ? { ...a.charrette, bete: null, roule: false, braquage: 0, chemin: 0, charge: [], plein: 1, part: 0 } : null;
  let araire: VueAttelage['araire'] = a.araire ? { ...a.araire, chemin: 0 } : null;
  const minute = m.etat.horloge.heure * 60;
  const t = Math.max(0, minute - Math.floor(minute + 1e-6));
  const betes = a.betes.map((b): VueBete => {
    const p = m.sim.personnes.find((q) => q.id === b.meneur && q.mene?.bete === b.id);
    const g = p && gens.find((x) => x.id === p.id);
    const nuit = m.heure < 5 || m.heure >= 22;
    if (!p || !g) {
      const dessin = nuit || b.fatigue > 0.7 || b.etat < SOINS.refus ? 'couche' : dansLHerbe(m, b) || (b.faim > 0.3 && foin(m, b)) ? 'broute' : 'arret';
      const refus = refusDe(m, b);
      const phrase = dessin === 'couche' ? 'Se repose' : dessin === 'arret' ? 'Attend à son piquet' : dansLHerbe(m, b) ? 'Broute près de son piquet' : 'Mange son foin';
      return { id: b.id, espece: b.espece, nom: b.nom, x: b.x, y: b.y, angle: b.angle, dessin, allure: 'arret', phase: 0, monte: false, avec: 'longe', piquet: { x: b.x, y: b.y }, charge: [], charges: 0, faim: b.faim, fatigue: b.fatigue, etat: b.etat, phrase, ...(refus && { refus }) };
    }
    const { avec, geste } = p.mene!;
    const { bouge, metres } = metresDe(p);
    const s = geste ? { bete: { x: b.x, y: b.y, angle: b.angle } } : suivreMeneur(avec, b.espece, b, a.charrette, g, t);
    // Elle marche un peu à la droite de son meneur : c'est là qu'il tient la longe.
    if (avec === 'bat' || avec === 'charrette') for (const x of [s.bete, s.charrette]) if (x) [x.x, x.y] = [x.x - Math.sin(s.bete.angle) * TRAIN.droite, x.y + Math.cos(s.bete.angle) * TRAIN.droite];
    const charge = avec === 'bat' || avec === 'charrette' ? liste(p.porte) : [];
    if (s.charrette && charrette) {
      const plein = portage(m, p);
      const part = Math.min(1, chargeDe(p.porte) / plein);
      const q = charge.reduce((n, x) => n + x.quantite, 0);
      charrette = { ...s.charrette, bete: b.espece, beteId: b.id, roule: bouge, braquage: s.bete.angle - s.charrette.angle, chemin: metres, charge, plein: part > 0 ? q / part : 1, part };
    }
    if (s.araire && araire) araire = { ...s.araire, bete: b.espece, chemin: metres };
    const allure = !bouge ? 'arret' : avec === 'selle' && trotte(b) ? 'trot' : 'marche';
    return {
      id: b.id, espece: b.espece, nom: b.nom, ...s.bete, dessin: ({ bat: 'bate', charrette: 'attele', araire: 'araire', selle: 'selle' } as const)[avec], allure, phase: metres / TRAIN.foulee[b.espece][allure === 'trot' ? 'trot' : 'marche'], monte: avec === 'selle' && !geste, avec, meneur: p.id,
      charge: avec === 'bat' ? charge : [], charges: avec === 'bat' ? Math.min(3, Math.ceil(chargeDe(p.porte) / CAPACITE_PORTAGE - 1e-6)) : 0, faim: b.faim, fatigue: b.fatigue, etat: b.etat,
      phrase: { charrette: 'Tire la charrette', bat: charge.length ? 'Porte sur son dos' : 'Suit à la longe', araire: 'Tire l’araire', selle: 'Porte son cavalier' }[avec],
    };
  });
  const refusC = a.betes[0] && refusDe(m, a.betes[0], 'charrette');
  const raison = refusCheval(m);
  return {
    betes, charrette, ...(refusC && !a.betes[0]!.meneur && { refusCharrette: refusC }), araire, ...(a.ouvrage && { araireEnCours: a.ouvrage.fait / EQUIPEMENTS[a.ouvrage.quoi].heures }),
    seul: a.seul !== false, cheval: { prix: ACHAT_CHEVAL.prix, possible: !raison, ...(raison && { raison }) },
  };
}
export interface DemandeBete {
  id: 'attacher' | 'abri' | 'foin';
  nom: string;
  possible: boolean;
  raison?: string;
  /** Pour `abri` et `foin` : où planter son piquet (`placerPiquet`). Pour `attacher` : le joueur touche l'endroit. */
  ou?: Vec;
}
/** Ce qu'on peut demander pour cette bête, et pourquoi pas. */
export function demandesBete(m: Monde, id: string): DemandeBete[] {
  const b = beteDe(m.sim, id);
  if (!b) return [];
  const de = (x: DemandeBete['id'], nom: string, raison: string | null, ou?: Vec): DemandeBete => ({ id: x, nom, possible: !raison, ...(raison && { raison }), ...(ou && { ou }) });
  const l = abris(m, b);
  const abri = l.find((p) => foin(m, p)) ?? l[0];
  const tas = m.sim.stocks.filter((s) => foinDans(s.contenu) > 1 && s.genre !== 'foyer').sort((p, q) => Math.hypot(p.x - b.x, p.y - b.y) - Math.hypot(q.x - b.x, q.y - b.y))[0];
  const pres = tas && caseLibre(grille(m), { x: tas.x + 2, y: tas.y }, 6);
  return [
    de('attacher', 'L’attacher ailleurs', null),
    de('abri', 'Le mettre à l’abri', abri ? null : 'Il lui faut un mur sous un toit : finis d’abord ta maison.', abri),
    de('foin', 'Le mener au foin', pres ? null : 'Tu n’as ni fourrage ni paille : fauche des herbes hautes, ou moissonne du blé.', pres ?? undefined),
  ];
}
