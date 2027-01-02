import { MEUBLES } from '../donnees/meubles';
import { type IdRessource, RESSOURCES } from '../donnees/ressources';
import { IDS_BIJOUX, estBijou } from '../donnees/recettes';
import { coutRessource, nombre, quantiteEnClair } from '../economie';
import type { EtatJeu } from '../jeu/contrat';
import { type Case, prixCase, rendreTerrain } from '../modele';
import { boiteMaison } from '../modele/etat';
import type { Alerte } from './alertes';
import { detacher } from './attelage';
import { valeurDeLaMaison } from './avoir';
import { bijouxLibres, gardeEnGage, saisirUnBijou, unBijou } from './bijoux';
import { estFait, faitDe } from './bati';
import { finitionDe } from './chantiers';
import { marchandDe } from './commerce';
import { ACHATS } from './donnees/attelage';
import { ID_JOUEUR } from './donnees/depart';
import { PRET, PRETEURS, type IdPreteur } from './donnees/prets';
import { REPUTATION_EVENEMENTS } from './donnees/estime';
import { maisonsVides, terresLibres } from './familles';
import { metierAuVillage } from './familles-compte';
import { lire } from './lecture';
import { MOBILIER } from './donnees/commerce';
import { oterMeuble, valeur as valeurMeuble } from './mobilier';
import { MINUTES_JOUR, type Monde, entrees, memoire, mettre, noter, nouvelId, parEtat, quantite } from './monde';
import { devantLEtal } from './ordres';
import { type EtatPrets, type Gage, type Pret, type Rect, SANS_PRET, detteDe, detteTotale, sorteDuGage } from './prets-etat';
import { reprendrePieces } from './fours';
import { piecesALAbri, saisissable } from './roles';
import { estNourriture, prendre } from './stocks';
import { type ResultatTache, commander } from './taches';
import { auCoffre } from './tresors';
import { type Regard, LE_BANQUIER, deplaire, leSeigneur, malusDe, refusDeTenue } from './tenue';

/**
 * Emprunter (chapitre 5, lot A9). Trois prêteurs ; un dixième par an, compté au jour ; des garanties choisies ; si elles ne suffisent pas, des marchandises. Une chose en gage ne se vend pas, ne se
 * démolit pas, et l'on ne bâtit pas sur une terre engagée (`toucheAuGage`). `simulation.prets` n'existe qu'à partir du premier emprunt : sans lui, rien ne tourne.
 */
const etat = (m: Pick<Monde, 'sim'>): EtatPrets => m.sim.prets ?? SANS_PRET;
const ecrire = (m: Monde, e: Partial<EtatPrets>): void => void (m.sim.prets = { ...etat(m), ...e });
const rangDe = (m: Pick<Monde, 'sim'>): number => m.sim.richesse?.rang ?? 1;
const s = (n: number): string => (n > 1 ? 's' : '');
const enPieces = (n: number): string => `${nombre(n)} pièce${s(n)}`;

// ───────────── Ce que l'on peut mettre en gage ─────────────

export interface VueGage { cle: string; genre: Gage['genre']; nom: string; valeur: number; ou?: { x: number; y: number }; rect?: Rect }
const cleDe = (g: Gage): string => (g.genre === 'terre' ? `terre/${g.rect.x}/${g.rect.y}/${g.rect.l}/${g.rect.h}` : `${g.genre}/${g.id}`);
const engages = (m: Pick<Monde, 'sim'>): Gage[] => [...etat(m).liste, ...etat(m).demandes].flatMap((p) => p.gages);
const casesDe = (r: Rect): Case[] => Array.from({ length: r.l * r.h }, (_, i) => ({ x: r.x + (i % r.l), y: r.y + Math.floor(i / r.l) }));
const prixTerre = (e: EtatJeu, r: Rect): number => Math.round(casesDe(r).reduce((n, c) => n + prixCase(e, c.x, c.y), 0));
const terresVues = memoire<readonly Rect[]>();
/** Des rectangles de terre nue, que l'on pourrait rendre sans couper son terrain en deux. */
function terres(m: Pick<Monde, 'etat' | 'sim'>): readonly Rect[] {
  const e: EtatJeu = { ...m.etat, simulation: m.sim as never };
  return terresVues([m.etat.carte?.possede, m.etat.maisons, m.etat.exterieurs, m.etat.traces, m.sim.parcelles.length, m.sim.familles?.familles.length, m.sim.prets, m.etat.meubles.length], () => {
    const pris = engages(m).flatMap((g) => (g.genre === 'terre' ? [g.rect] : []));
    return terresLibres(e, PRET.terres.cotes, PRET.terres.nombre, pris).filter((r) => rendreTerrain(e, casesDe(r)).ok);
  });
}
function gagesPossibles(m: Monde): { gage: Gage; vue: VueGage }[] {
  const pris = new Set(engages(m).map(cleDe));
  const res: { gage: Gage; vue: VueGage }[] = [];
  const mettre = (gage: Gage, vue: Omit<VueGage, 'cle' | 'genre'>): void => { const cle = cleDe(gage); if (!pris.has(cle) && vue.valeur >= PRET.gageMin) res.push({ gage, vue: { cle, genre: gage.genre, ...vue, valeur: Math.floor(vue.valeur) } }); };
  const joueur = m.sim.personnes.find((p) => p.id === ID_JOUEUR);
  const lits = m.etat.meubles.filter((x) => MEUBLES[x.type]?.categorie === 'lit' && estFait(m.etat, x.id));
  const plein = (id: string): boolean => m.sim.stocks.some((x) => x.objetId === id && Object.keys(x.contenu).length > 0);
  const deFamille = new Set((m.sim.familles?.familles ?? []).flatMap((f) => (f.terre?.maisonId ? [f.terre.maisonId] : [])));
  const meubles: { gage: Gage; vue: Omit<VueGage, 'cle' | 'genre'> }[] = [];
  for (const x of m.etat.meubles) {
    const [fiche, f] = [MEUBLES[x.type], faitDe(m.etat, x.id)];
    // Ni feu, ni lit où l'on dort, ni dernier lit, ni vivres : on ne met pas en gage de quoi vivre.
    if (!fiche || !f || MOBILIER.fixes.includes(fiche.categorie) || MOBILIER.vivants.includes(x.type) || plein(x.id) || (x.maisonId && deFamille.has(x.maisonId))) continue;
    if (fiche.categorie === 'lit' && (lits.length < 2 || joueur?.lit === x.id || m.sim.personnes.some((p) => p.lit === x.id || p.litReserve === x.id))) continue;
    meubles.push({ gage: { genre: 'meuble', id: x.id }, vue: { nom: fiche.nom, valeur: valeurMeuble({ type: x.type, finition: finitionDe(m.etat, x), ...(x.l !== undefined && { l: x.l }), ...(x.h !== undefined && { h: x.h }) }) * (0.5 + 0.5 * f.qualite) } });
  }
  for (const r of m.sim.ranges ?? []) if (!m.etat.meubles.some((x) => x.id === r.id)) meubles.push({ gage: { genre: 'meuble', id: r.id }, vue: { nom: `${MEUBLES[r.type]?.nom ?? 'Meuble'}, rangé`, valeur: valeurMeuble(r) * (0.5 + 0.5 * r.qualite) } });
  for (const x of meubles.sort((a, b) => b.vue.valeur - a.vue.valeur).slice(0, PRET.meubles)) mettre(x.gage, x.vue);
  // Un bijou par ligne : on en engage un, pas tout le coffret.
  for (const r of IDS_BIJOUX) for (let n = 1, reste = Math.min(PRET.bijoux, bijouxLibres(m, r)); reste > 0; n++) {
    const gage: Gage = { genre: 'bijou', id: `${r}/${n}` };
    if (pris.has(cleDe(gage))) continue;
    mettre(gage, { nom: majuscule(RESSOURCES[r].compte[0]), valeur: coutRessource(r) });
    reste--;
  }
  for (const b of m.sim.attelage?.betes ?? []) mettre({ genre: 'bete', id: b.id }, { nom: `${b.nom}, ${b.espece === 'ane' ? 'ton âne' : 'ton cheval'}`, valeur: ACHATS.prix[b.espece] * (0.5 + 0.5 * b.etat), ou: { x: b.x, y: b.y } });
  // Une maison saisie passe à d'autres : il faut des familles pour la reprendre.
  if (m.sim.familles) for (const { maisonId } of maisonsVides(m.etat)) { const h = m.etat.maisons.find((x) => x.id === maisonId)!; const b = boiteMaison(h); mettre({ genre: 'maison', id: maisonId }, { nom: 'Maison vide', valeur: valeurDeLaMaison(m.etat, maisonId), ou: { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 } }); }
  for (const r of terres(m)) mettre({ genre: 'terre', rect: r }, { nom: `Terre nue, ${nombre(r.l * r.h)} m²`, valeur: prixTerre(m.etat, r), ou: { x: r.x + r.l / 2, y: r.y + r.h / 2 }, rect: r });
  return res;
}
const decrire = (m: Pick<Monde, 'etat' | 'sim'>, g: Gage): string => {
  if (g.genre === 'terre') return `${nombre(g.rect.l * g.rect.h)} m² de terre`;
  if (g.genre === 'maison') return 'la maison vide';
  if (g.genre === 'bete') return m.sim.attelage?.betes.find((b) => b.id === g.id)?.nom ?? 'la bête';
  if (g.genre === 'bijou') return unBijou(sorteDuGage(g.id)!);
  const type = m.etat.meubles.find((x) => x.id === g.id)?.type ?? m.sim.ranges?.find((x) => x.id === g.id)?.type;
  return (type && MEUBLES[type]?.nom.toLowerCase()) ?? 'le meuble';
};
const majuscule = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);
const liste = (l: readonly string[]): string => (l.length > 1 ? `${l.slice(0, -1).join(', ')} et ${l.at(-1)}` : (l[0] ?? ''));
/** Ce geste toucherait-il à une chose engagée ? La phrase à dire, ou null. On ne regarde que ce qui a changé. */
export function toucheAuGage(avant: EtatJeu, apres: EtatJeu): string | null {
  const p = avant.simulation?.prets;
  if (!p || avant === apres) return null;
  const DIT = 'C’est en garantie d’un prêt : rends d’abord ce que tu dois.';
  const la = (e: EtatJeu, id: string): boolean => e.meubles.some((x) => x.id === id) || !!e.simulation?.ranges?.some((x) => x.id === id) || e.maisons.some((x) => x.id === id);
  for (const g of [...p.liste, ...p.demandes].flatMap((x) => x.gages)) {
    if (g.genre === 'meuble' || g.genre === 'maison') { if (la(avant, g.id) && !la(apres, g.id)) return DIT; }
    else if (g.genre === 'bijou') { const r = sorteDuGage(g.id)!; const tous = (e: EtatJeu): number => [...(e.simulation?.stocks ?? []).map((x) => x.contenu), ...(e.simulation?.personnes ?? []).map((x) => x.porte)].reduce((n, c) => n + quantite(c, r), 0); if (tous(apres) < Math.min(tous(avant), gardeEnGage({ sim: avant.simulation! } as unknown as Pick<Monde, 'sim'>, r)) - 1e-6) return DIT; }
    else if (g.genre === 'terre') {
      const r = g.rect;
      const sur = (x: { x: number; y: number }): boolean => x.x > r.x - 0.5 && x.x < r.x + r.l + 0.5 && x.y > r.y - 0.5 && x.y < r.y + r.h + 0.5;
      const compte = (e: EtatJeu): number => e.exterieurs.filter(sur).length + e.maisons.filter((h) => { const b = boiteMaison(h); return b.x1 > r.x && b.x0 < r.x + r.l && b.y1 > r.y && b.y0 < r.y + r.h; }).length + e.traces.filter((t) => t.trace.some(sur)).length;
      if ((avant.exterieurs !== apres.exterieurs || avant.maisons !== apres.maisons || avant.traces !== apres.traces) && compte(apres) > compte(avant)) return 'Cette terre est en garantie d’un prêt : on n’y bâtit pas.';
      if (avant.carte?.possede !== apres.carte?.possede && casesDe(r).some((c) => !contient(apres, c))) return DIT;
    }
  }
  return null;
}
const contient = (e: EtatJeu, c: Case): boolean => { const l = e.carte?.possede.lignes[c.y] ?? []; for (let i = 0; i < l.length; i += 2) if (c.x >= l[i]! && c.x < l[i + 1]!) return true; return false; };

// ───────────── Emprunter ─────────────

const duA = (m: Pick<Monde, 'sim'>, p: IdPreteur): number => [...etat(m).liste.filter((x) => x.preteur === p).map((x) => x.capital), ...etat(m).demandes.filter((x) => x.preteur === p).map((x) => x.somme)].reduce((a, b) => a + b, 0);
/** Le marchand ne regarde pas l'habit ; un banquier qui travaille pour toi non plus. */
const regardDe = (m: Monde, p: IdPreteur): Regard | null => (p === 'suzerain' ? leSeigneur(m) : p === 'banquier' && metierAuVillage(m, 'banquier') !== 'toi' ? LE_BANQUIER : null);
/** Pourquoi il ne prêterait pas aujourd'hui ; null : il prête. */
function refusDuPreteur(m: Monde, p: IdPreteur): string | null {
  const f = PRETEURS[p];
  if (rangDe(m) < f.rang) return f.rang === 2 ? 'Il ne prête qu’aux paysans libres, au niveau 6.' : 'Il ne prête qu’aux gens de métier, au niveau 11.';
  const colere = etat(m).rancunes?.[p];
  if (colere !== undefined && colere > m.sim.pas) return `Il a dû prendre ta garantie : il ne prêtera plus avant ${Math.ceil((colere - m.sim.pas) / MINUTES_JOUR)} jours.`;
  if (p === 'marchand') {
    const la = marchandDe(m);
    if (la?.etal?.etape !== 'tenir') return 'Il prête quand il est là, à son étal.';
    if (!devantLEtal(m, la)) return 'Approche-toi du marchand.';
  }
  const tenue = refusDeTenue(m, regardDe(m, p));
  if (tenue) return tenue;
  return duA(m, p) >= f.max ? 'Il t’a déjà prêté tout ce qu’il peut.' : null;
}
/** Un banquier vit ici, ou travaille pour toi : plus besoin d'attendre une lettre. */
const parLettre = (m: Monde, p: IdPreteur): number => (p === 'banquier' && metierAuVillage(m, 'banquier') ? 0 : (PRETEURS[p].lettre ?? 0));
export interface DevisPret { /** Un an d'intérêts, et `plus`. */ interets: number; /** Ce que coûte en plus un habit qui n'est pas au niveau : dû dès le premier jour. */ plus?: number; total: number; valeur: number; /** Jours avant d'avoir les pièces. */ lettre: number; raison?: string }
function examiner(m: Monde, p: IdPreteur, somme: number, cles: readonly string[]): DevisPret & { gages: Gage[] } {
  const possibles = gagesPossibles(m);
  const choisis = cles.flatMap((c) => possibles.find((x) => x.vue.cle === c) ?? []);
  const valeur = choisis.reduce((n, x) => n + x.vue.valeur, 0);
  const plus = Math.ceil(somme * malusDe(m, regardDe(m, p)) - 1e-9);
  const interets = Math.ceil(somme * PRET.interet - 1e-9) + plus;
  const reste = PRETEURS[p].max - duA(m, p);
  const raison = refusDuPreteur(m, p) ?? (!Number.isInteger(somme) || somme < PRET.min ? `On ne prête pas moins de ${PRET.min} pièces.` : somme > reste ? `Il ne prête que ${enPieces(reste)} de plus.`
    : choisis.length !== cles.length ? 'Une de ces garanties n’est plus libre : choisis-en une autre.' : !choisis.length ? 'Choisis ce que tu mets en garantie.' : somme > valeur ? `Ta garantie ne vaut que ${enPieces(valeur)} : ajoute quelque chose, ou emprunte moins.` : undefined);
  // Deux morceaux de terre qui se touchent couperaient peut-être le terrain : on les essaie ensemble.
  const ensemble = !raison && choisis.filter((x) => x.gage.genre === 'terre').length > 1 && !rendreTerrain(m.etat, choisis.flatMap((x) => (x.gage.genre === 'terre' ? casesDe(x.gage.rect) : []))).ok ? 'Ces terres ensemble couperaient ton domaine en deux : gardes-en une.' : undefined;
  return { interets, ...(plus > 0 && { plus }), total: somme + interets, valeur, lettre: parLettre(m, p), gages: choisis.map((x) => x.gage), ...((raison ?? ensemble) && { raison: raison ?? ensemble! }) };
}
export const devisPret = (recu: EtatJeu, p: IdPreteur, somme: number, cles: readonly string[]): DevisPret | null => { const m = recu.simulation && lire(recu); if (!m) return null; const { gages: _g, ...r } = examiner(m, p, somme, cles); return r; };
function accorder(m: Monde, preteur: IdPreteur, somme: number, gages: readonly Gage[], plus = 0): void {
  m.sim.pieces += somme;
  const e = etat(m);
  ecrire(m, { liste: [...e.liste, { id: nouvelId(m, 'pret'), preteur, capital: somme, prete: somme, courus: plus, maj: m.sim.pas, fin: m.sim.pas + PRET.jours * MINUTES_JOUR, gages, delais: 0 }], livre: { ...e.livre, recu: e.livre.recu + somme } });
}
/** « Emprunter » : les pièces tout de suite, ou une lettre part et la réponse vient dans trois jours. */
export const emprunter = (recu: EtatJeu, preteur: IdPreteur, somme: number, cles: readonly string[]): ResultatTache =>
  commander(recu, (m) => {
    if (m.sim.seulement) return { raison: 'Personne ne prête encore ici.' };
    const d = examiner(m, preteur, somme, cles);
    if (d.raison) return { raison: d.raison };
    deplaire(m, regardDe(m, preteur));
    const habit = d.plus ? ` Ton habit n’est pas au niveau : cela te coûte ${enPieces(d.plus)} de plus.` : '';
    if (d.lettre) {
      ecrire(m, { demandes: [...etat(m).demandes, { id: nouvelId(m, 'pret'), preteur, somme, gages: d.gages, pas: m.sim.pas + d.lettre * MINUTES_JOUR, ...(d.plus && { plus: d.plus }) }] });
      return { avis: `Ta lettre est partie. La réponse vient dans ${d.lettre} jours.${habit}` };
    }
    accorder(m, preteur, somme, d.gages, d.plus);
    return { avis: `Tu reçois ${enPieces(somme)}. À rendre dans un an : ${enPieces(d.total)}.${habit}` };
  });
/** « Rendre » : l'intérêt d'abord, puis la somme. Tout rendre libère les garanties. */
export const rendrePret = (recu: EtatJeu, id: string, somme: number): ResultatTache =>
  commander(recu, (m) => {
    const p = etat(m).liste.find((x) => x.id === id);
    if (!p) return { raison: 'Ce prêt est déjà rendu.' };
    const tout = Math.ceil(detteDe(p, m.sim.pas) - 1e-9);
    const n = Math.min(Math.floor(somme), tout);
    if (!(n >= 1)) return { raison: 'Choisis combien tu rends.' };
    if (n > m.sim.pieces) return { raison: `Tu n’as que ${enPieces(Math.floor(m.sim.pieces))}.` };
    payer(m, p, n);
    return { avis: n >= tout ? 'Ta dette est rendue. Ce que tu avais mis en garantie est de nouveau à toi.' : `Tu dois encore ${enPieces(tout - n)}.` };
  });
function payer(m: Monde, p: Pret, n: number): void {
  const du = detteDe(p, m.sim.pas);
  m.sim.pieces -= n;
  const e = etat(m);
  const livre = { ...e.livre, rendu: e.livre.rendu + n };
  if (n >= du - 1e-9) return ecrire(m, { liste: e.liste.filter((x) => x.id !== p.id), livre });
  const courus = du - p.capital;
  ecrire(m, { livre, liste: e.liste.map((x) => (x.id === p.id ? { ...p, maj: m.sim.pas, courus: Math.max(0, courus - n), capital: p.capital - Math.max(0, n - courus) } : x)) });
}
const prixDuDelai = (p: Pret): number => Math.ceil(p.prete * PRET.delai.part - 1e-9);
/** « Plus de temps » : douze jours contre un vingtième de la somme prêtée, deux fois au plus. */
export const prolongerPret = (recu: EtatJeu, id: string): ResultatTache =>
  commander(recu, (m) => {
    const e = etat(m);
    const p = e.liste.find((x) => x.id === id);
    if (!p) return { raison: 'Ce prêt est déjà rendu.' };
    if (p.delais >= PRET.delai.fois) return { raison: 'Il t’a déjà laissé plus de temps deux fois.' };
    ecrire(m, { liste: e.liste.map((x) => (x === p ? { ...p, fin: p.fin + PRET.delai.jours * MINUTES_JOUR, courus: p.courus + prixDuDelai(p), delais: p.delais + 1 } : x)) });
    return { avis: `Tu as ${PRET.delai.jours} jours de plus, contre ${enPieces(prixDuDelai(p))}.` };
  });

// ───────────── Le temps ─────────────

/** Une fois par heure, tant que l'on doit quelque chose ou que l'on attend une réponse. */
export function tenirPrets(m: Monde): void {
  const { pas } = m.sim;
  for (const d of etat(m).demandes) if (pas >= d.pas) {
    ecrire(m, { demandes: etat(m).demandes.filter((x) => x.id !== d.id) });
    accorder(m, d.preteur, d.somme, d.gages, d.plus);
    ecrire(m, { dit: { pas, quoi: `${PRETEURS[d.preteur].nom} accepte : voici ${enPieces(d.somme)}, à rendre dans un an.` } });
  }
  if (Math.floor(m.heure) !== PRET.heure) return;
  for (const p of etat(m).liste) if (Math.floor(p.fin / MINUTES_JOUR) <= Math.floor(pas / MINUTES_JOUR)) {
    const du = Math.ceil(detteDe(p, pas) - 1e-9);
    // Les pièces promises à des lingots que l'on n'a pas encore fondus sont à lui d'abord : commander n'est pas cacher.
    const fondues = m.sim.pieces < du && reprendrePieces(m, du);
    const lingots = fondues ? ' Tu les avais promises à des lingots : cette commande est oubliée.' : '';
    // De quoi rendre : il le prend dans la bourse, et rien d'autre.
    if (m.sim.pieces >= du) { payer(m, p, du); ecrire(m, { dit: { pas, quoi: `C’était le jour de rendre ta dette : ${enPieces(du)} sont parties de ta bourse.${lingots}` } }); }
    else saisir(m, p);
  }
}
/** Il prend ce qui était en garantie, le moins possible, puis des marchandises ; ce qui vaut plus que la dette est rendu en pièces. */
function saisir(m: Monde, p: Pret): void {
  const tous = p.gages.map((g) => ({ g, valeur: valeurDuGage(m, g) }));
  // D'abord ce que l'on a en poche.
  // Ce que gardent les cachettes et les coffres-forts, il n'y touche pas.
  const poche = Math.floor(Math.max(0, m.sim.pieces - piecesALAbri(m)));
  if (poche > 0) payer(m, p, poche);
  let du = Math.ceil(detteDe(etat(m).liste.find((x) => x.id === p.id)!, m.sim.pas) - 1e-9);
  // Un coffre en gage part sans ce qu'il tenait : posé à terre, cela reste à l'abri de cette saisie.
  const proteges = new Map<IdRessource, number>();
  for (const { g } of tous) if (g.genre === 'meuble' && auCoffre(m, g.id)) for (const [r, q] of entrees(m.sim.stocks.find((x) => x.objetId === g.id)?.contenu ?? {})) proteges.set(r, (proteges.get(r) ?? 0) + q);
  const seul = tous.filter((x) => x.valeur >= du).sort((a, b) => a.valeur - b.valeur)[0];
  // On ne dit que ce qui a vraiment été pris ; une garantie introuvable laisse la place aux autres.
  const pris: string[] = [];
  for (const x of [...(seul ? [seul] : []), ...tous.filter((y) => y !== seul).sort((a, b) => b.valeur - a.valeur)]) {
    if (du <= 0) break;
    const nom = decrire(m, x.g);
    if (prendreLeGage(m, x.g)) { du -= x.valeur; pris.push(nom); }
  }
  const garantie = pris.length > 0;
  // La garantie n'y suffit pas : il se sert dans les marchandises, sauf au coffre. Seulement pour un prêt demandé depuis que cette règle existe.
  if (du > 0 && prendAussi(m, p)) du = prendreDesMarchandises(m, du, pris, p.id, proteges);
  const e = etat(m);
  const rendu = Math.max(0, Math.floor(-du));
  m.sim.pieces += rendu;
  ecrire(m, { liste: e.liste.filter((x) => x.id !== p.id), livre: { ...e.livre, recu: e.livre.recu + rendu }, rancunes: { ...e.rancunes, [p.preteur]: m.sim.pas + PRET.rancune * MINUTES_JOUR }, dit: { pas: m.sim.pas, quoi: `Ta dette n’est pas rendue : ${PRETEURS[p.preteur].nom.toLowerCase()} ${garantie ? `a pris ta garantie, ${liste(pris)}` : `n’a pas trouvé ta garantie ${pris.length ? `et a pris à la place ${liste(pris)}` : poche > 0 ? `et a pris ${enPieces(poche)} dans ta bourse` : 'et n’a rien pris'}`}${rendu ? `, et te rend ${enPieces(rendu)}` : ''}.`, grave: true } });
  const v = m.sim.familles?.village;
  if (v) m.sim.familles = { ...m.sim.familles!, village: { ...v, reputation: Math.max(0, v.reputation + REPUTATION_EVENEMENTS.dette), journal: [...v.journal, { pas: m.sim.pas, quoi: 'saisie' as const, reputation: REPUTATION_EVENEMENTS.dette }].slice(-12) } };
}
/** Ce prêt fut-il demandé depuis que le prêteur se sert aussi dans les marchandises ? */
const prendAussi = (m: Pick<Monde, 'sim'>, p: Pret): boolean => !!m.sim.roles && p.fin - (PRET.jours + p.delais * PRET.delai.jours) * MINUTES_JOUR > m.sim.roles.depuis;
/** Les marchandises les moins chères d'abord, par unités entières, et rien de plus une fois la dette couverte. Rend ce qui reste dû, négatif s'il a pris de trop (`saisir` le rend en pièces) ; jamais de quoi vivre ni de quoi travailler. */
function prendreDesMarchandises(m: Monde, du: number, pris: string[], pret: string, proteges: ReadonlyMap<IdRessource, number>): number {
  const l = m.sim.stocks.flatMap((s) => entrees(s.contenu).filter(([r]) => !auCoffre(m, s.objetId) && saisissable(m, s, r, estNourriture(r))).map(([r, q]) => ({ s, r, q: Math.floor(q + 1e-6), prix: coutRessource(r) }))).filter((x) => x.q >= 1 && x.prix > 0);
  const compte = new Map<IdRessource, number>();
  const aPrendre = (r: IdRessource): number => (proteges.has(r) ? Math.max(0, Math.floor(l.reduce((n, y) => n + (y.r === r ? y.q : 0), 0) - proteges.get(r)! + 1e-6) - (compte.get(r) ?? 0)) : Infinity);
  for (const x of l.sort((a, b) => a.prix - b.prix || (a.s.id < b.s.id ? -1 : 1))) {
    if (du <= 0) break;
    // Un bijou en gage d'un autre prêt n'est pas à prendre.
    const n = Math.min(x.q, aPrendre(x.r), Math.ceil(du / x.prix), estBijou(x.r) ? bijouxLibres(m, x.r, pret) : Infinity);
    if (n < 1) continue;
    prendre(m, m.sim.stocks.find((s) => s.id === x.s.id)!, x.r, n);
    noter(m, 'vendu', x.r, n);
    compte.set(x.r, (compte.get(x.r) ?? 0) + n);
    du -= n * x.prix;
  }
  pris.push(...[...compte].map(([r, n]) => quantiteEnClair(r, n)));
  return du;
}
function valeurDuGage(m: Monde, g: Gage): number {
  if (g.genre === 'bijou') return Math.floor(coutRessource(sorteDuGage(g.id)!));
  if (g.genre === 'terre') return prixTerre(m.etat, g.rect);
  if (g.genre === 'bete') { const b = m.sim.attelage?.betes.find((x) => x.id === g.id); return b ? Math.floor(ACHATS.prix[b.espece] * (0.5 + 0.5 * b.etat)) : 0; }
  if (g.genre === 'maison') return Math.floor(valeurDeLaMaison(m.etat, g.id));
  const pose = m.etat.meubles.find((x) => x.id === g.id);
  const r = m.sim.ranges?.find((x) => x.id === g.id);
  return Math.floor(r ? valeurMeuble(r) * (0.5 + 0.5 * r.qualite) : pose ? valeurMeuble({ type: pose.type, finition: finitionDe(m.etat, pose), ...(pose.l !== undefined && { l: pose.l }), ...(pose.h !== undefined && { h: pose.h }) }) * (0.5 + 0.5 * (faitDe(m.etat, g.id)?.qualite ?? 1)) : 0);
}
function prendreLeGage(m: Monde, g: Gage): boolean {
  if (g.genre === 'meuble') return oterMeuble(m, g.id);
  if (g.genre === 'bijou') { const r = sorteDuGage(g.id)!; const la = saisirUnBijou(m, r); if (la) noter(m, 'vendu', r, 1); return la; }
  if (g.genre === 'bete') {
    if (!m.sim.attelage?.betes.some((b) => b.id === g.id)) return false;
    // Qui la menait la dételle : ce que portait la charrette y reste. Qui l'attendait, ou l'avait reçue en confiance, n'y compte plus : la charrette confiée avec elle sert de nouveau à tous.
    m.sim.personnes.forEach((p, i) => {
      if (![p.mene?.bete, p.monture, p.cheval, p.confie?.bete].includes(g.id)) return;
      const { cheval, confie, ...q } = p.mene?.bete === g.id || p.monture === g.id ? detacher(m, p) : p;
      mettre(m.sim.personnes, i, { ...q, ...(cheval !== undefined && cheval !== g.id && { cheval }), ...(confie && confie.bete !== g.id && { confie }) });
    });
    const { confie, ...a } = m.sim.attelage;
    m.sim.attelage = { ...a, ...(confie && m.sim.personnes.some((p) => p.confie) && { confie }), betes: a.betes.filter((b) => b.id !== g.id) };
    return true;
  }
  if (g.genre === 'terre') {
    const r = rendreTerrain(m.etat, casesDe(g.rect));
    if (!r.ok) return false;
    m.etat = r.etat;
    return true;
  }
  // La maison passe au prêteur : elle est à racheter à son prix, et passé un an une famille peut la prendre.
  const h = m.etat.maisons.find((x) => x.id === g.id);
  if (!h || !m.sim.familles) return false;
  const numero = -1 - (m.sim.familles.laissees?.length ?? 0);
  m.sim.familles = { ...m.sim.familles, laissees: [...(m.sim.familles.laissees ?? []), { id: `laissee-saisie-${g.id}`, numero, de: 'prêteurs', terre: { facon: 'maison', maisonId: g.id, vendue: true, prix: Math.floor(valeurDeLaMaison(m.etat, g.id)), depuis: m.sim.pas }, maison: h, meubles: [], exterieurs: [], traces: [], depuis: m.sim.pas, saisie: true }] };
  return true;
}

// ───────────── L'écran ─────────────

export interface VuePreteur { id: IdPreteur; nom: string; /** Ce qu'il peut encore prêter ; null : jusqu'à la valeur de la garantie. */ reste: number | null; lettre: number; raison?: string }
export interface VuePret { id: string; nom: string; prete: number; du: number; jours: number; gages: readonly string[]; delai?: number; /** Ce qui manque dans la bourse. */ manque: number; attend?: number; /** La garantie n'y suffit pas : il prendra aussi des marchandises. */ marchandises?: true }
export interface VuePrets { preteurs: readonly VuePreteur[]; gages: readonly VueGage[]; prets: readonly VuePret[]; dette: number; pieces: number; /** Un prêt demandé maintenant : si la garantie n'y suffit pas, des marchandises aussi. */ marchandises?: true }
export const lirePrets = parEtat((recu: EtatJeu): VuePrets | null => {
  const m = recu.simulation && !recu.simulation.seulement ? lire(recu) : null;
  if (!m) return null;
  const e = etat(m);
  return {
    preteurs: (Object.keys(PRETEURS) as IdPreteur[]).map((id) => { const raison = refusDuPreteur(m, id); const { max, nom } = PRETEURS[id]; return { id, nom, reste: Number.isFinite(max) ? Math.max(0, max - Math.ceil(duA(m, id))) : null, lettre: parLettre(m, id), ...(raison && { raison }) }; }),
    gages: gagesPossibles(m).map((x) => x.vue), dette: Math.ceil(detteTotale(m.sim)), pieces: Math.floor(m.sim.pieces), ...(m.sim.roles && { marchandises: true as const }),
    prets: [
      ...e.liste.map((p): VuePret => { const du = Math.ceil(detteDe(p, m.sim.pas) - 1e-9); return { id: p.id, nom: PRETEURS[p.preteur].nom, prete: p.prete, du, jours: joursQuiRestent(m, p), gages: p.gages.map((g) => decrire(m, g)), manque: Math.max(0, du - Math.floor(m.sim.pieces)), ...(p.delais < PRET.delai.fois && { delai: prixDuDelai(p) }), ...(prendAussi(m, p) && { marchandises: true as const }) }; }),
      ...e.demandes.map((d): VuePret => ({ id: d.id, nom: PRETEURS[d.preteur].nom, prete: d.somme, du: 0, jours: PRET.jours, gages: d.gages.map((g) => decrire(m, g)), manque: 0, attend: Math.max(1, Math.ceil((d.pas - m.sim.pas) / MINUTES_JOUR)) })),
    ],
  };
});
const joursQuiRestent = (m: Pick<Monde, 'sim'>, p: Pret): number => Math.max(0, Math.floor(p.fin / MINUTES_JOUR) - Math.floor(m.sim.pas / MINUTES_JOUR));
/** Les prêts dont il faut parler aujourd'hui : douze, six et un jour avant, puis le jour même ; ce qui vient d'arriver, un jour durant. */
export function alertesPrets(m: Monde): Alerte[] {
  const e = m.sim.prets;
  if (!e) return [];
  const res: Alerte[] = [];
  if (e.dit && m.sim.pas - e.dit.pas < MINUTES_JOUR) res.push({ id: `pret_dit:${e.dit.pas}`, niveau: e.dit.grave ? 'attention' : 'info', phrase: e.dit.quoi });
  for (const p of e.liste) {
    const j = joursQuiRestent(m, p);
    if (j > PRET.rappels[0]) continue;
    const palier = PRET.rappels.filter((x) => j <= x).at(-1)!;
    const du = Math.ceil(detteDe(p, m.sim.pas) - 1e-9);
    const pauvre = m.sim.pieces < du;
    res.push({ id: `pret:${p.id}:${j ? palier : 0}`, niveau: j <= 1 && pauvre ? 'grave' : pauvre || j <= 6 ? 'attention' : 'info', phrase: `Ta dette de ${enPieces(du)} est à rendre ${j ? `dans ${j} jour${s(j)}` : 'aujourd’hui, avant 18 h'}.${pauvre ? ` Sinon, il prendra ta garantie : ${liste(p.gages.map((g) => decrire(m, g)))}.` : ''}`, court: { titre: `Dette : ${enPieces(du)}`, etat: j > 1 ? `À rendre dans ${j} jours` : j ? 'À rendre demain' : 'À rendre avant 18 h' } });
  }
  return res;
}
