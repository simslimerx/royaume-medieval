import type { Vec } from '../rendu/contrat';
import { estAMoi } from '../modele';
import { estBuisson, sauvagesPres } from '../modele/monde';
import type { Activite, Consigne, Ordre, Personne } from './contrat';
import { SOMMEIL } from './donnees/besoins';
import { VOIX } from './donnees/vocations';
import { voieLibre } from './grille';
import { type Monde, RIEN, grille, quantite } from './monde';
import { phraseSansPlace, placePour, stockDe } from './stocks';
import { type Designation, ajouterTache, preparer } from './designation';
import { type Travail, choisirTravail, estInaccessible, estTransport, lePlusUtile, raisonBlocage, repondA, reservePour, travailDe } from './travaux';

/**
 * Entendre et suivre les ordres. La hiérarchie de chacun :
 * besoins vitaux, ordre direct, ordres permanents, babillard, tâches désignées, vocation.
 * Un besoin interrompt un ordre sans l'oublier : on y revient ensuite.
 */

/** Peut-on s'entendre d'un point à l'autre ? Moins loin à travers un mur ou une porte. */
export function sEntendent(m: Monde, a: Vec, b: Vec): boolean {
  const d = Math.hypot(a.x - b.x, a.y - b.y);
  return d <= VOIX.portee * VOIX.mur || (d <= VOIX.portee && voieLibre(grille(m), a, b));
}
/** Celui qui a donné l'ordre se fait-il entendre ? On s'entend toujours soi-même. */
export function entend(m: Monde, p: Personne, donnePar: string): boolean {
  const de = m.sim.personnes.find((q) => q.id === donnePar);
  return !de || de.id === p.id || sEntendent(m, de, p);
}
export const enAttente = (p: Personne): boolean => p.consignesEnAttente !== undefined || p.ordres.some((o) => !o.transmis);

/** Les ordres en attente parviennent à qui peut les entendre. */
export function transmettre(m: Monde, p: Personne): Personne {
  if (!enAttente(p)) return p;
  let ordres = p.ordres;
  for (const o of p.ordres) {
    if (o.transmis || !entend(m, p, o.donnePar)) continue;
    const { remplace, ...recu } = o;
    const i = ordres.indexOf(o);
    ordres = [...(remplace ? [] : ordres.slice(0, i)), { ...recu, transmis: true }, ...ordres.slice(i + 1)];
  }
  const q = ordres === p.ordres ? p : { ...p, ordres };
  if (!q.consignesEnAttente || !entend(m, p, q.consignesEnAttente.donnePar)) return q;
  const { consignesEnAttente, ...reste } = q;
  return { ...reste, consignes: consignesEnAttente.liste };
}
export const ordreActif = (p: Personne): Ordre | undefined => p.ordres.find((o) => o.transmis);

/** Où en est cet ordre : une occupation à prendre, `fini`, ou la phrase qui dit pourquoi il est impossible. */
export function etapeOrdre(m: Monde, p: Personne, o: Ordre, manger: () => Activite | null, dormir: () => Activite): Activite | 'fini' | { raison: string } {
  const suivi = p.activite.ordre === o.id;
  switch (o.genre) {
    case 'aller': return suivi ? p.activite : { genre: 'se_deplacer', etape: 'aller', lieu: { ...o.lieu!, portee: 0.75 }, ordre: o.id };
    case 'prevenir': {
      const q = m.sim.personnes.find((x) => x.id === o.personneId);
      if (!q || !enAttente(q) || sEntendent(m, p, q)) return 'fini';
      // Celui qu'on cherche bouge aussi : on change de but quand il s'est trop éloigné.
      const but = p.activite.lieu;
      return suivi && but && Math.hypot(but.x - q.x, but.y - q.y) < 6 ? p.activite : { genre: 'se_deplacer', etape: 'aller', lieu: { x: q.x, y: q.y, portee: 3 }, ordre: o.id };
    }
    case 'travailler': {
      const id = o.cle!.slice(2);
      const parcelle = o.cle![0] === 'p' ? m.sim.parcelles.find((x) => x.id === id) : undefined;
      if (o.cle![0] === 'p' && parcelle?.phase !== o.phase) return 'fini';
      const t = travailDe(m, o.cle) ?? (parcelle ? travailDe(m, `s:${id}`) : o.cle![0] === 'c' ? travailDe(m, `a:${id}`) : null);
      if (!t) return 'fini';
      if (suivi && p.activite.cle === t.cle) return p.activite;
      const raison = raisonBlocage(m, t, p.id);
      return raison ? { raison } : { ...debuter(t), ordre: o.id };
    }
    case 'porter': {
      if (suivi && p.activite.genre === 'porter') return p.activite;
      const r = o.ressource!;
      const main = quantite(p.porte, r);
      const de = stockDe(m, o.de);
      if (main <= RIEN && (!de || quantite(de.contenu, r) <= RIEN)) return 'fini';
      const choisi = stockDe(m, o.vers);
      const vers = o.vers === undefined ? reservePour(m, r, main || quantite(de!.contenu, r), p) : choisi && placePour(m.etat, choisi, r) > 0.01 ? choisi : null;
      if (!vers) return { raison: o.vers !== undefined ? 'Il n’y a plus de place là où tu voulais porter cela.' : phraseSansPlace(m.etat, m.sim.stocks, r) };
      if (vers.id === de?.id && main <= RIEN) return 'fini';
      return { genre: 'porter', etape: main > RIEN ? 'livrer' : 'aller', de: o.de!, vers: vers.id, ressource: r, ordre: o.id };
    }
    case 'manger': {
      if (o.entame) return suivi && p.activite.genre === 'manger' ? p.activite : 'fini';
      if (p.besoins.faim < 0.05) return 'fini';
      const a = manger();
      return a ? { ...a, ordre: o.id } : { raison: 'Il n’y a rien à manger.' };
    }
    case 'dormir':
      if (o.entame) return suivi && p.activite.genre === 'dormir' ? p.activite : 'fini';
      return p.besoins.sommeil < SOMMEIL.eveil ? { raison: 'Pas besoin de dormir maintenant.' } : { ...dormir(), ordre: o.id };
  }
}
/** L'occupation par laquelle commence un travail. */
export const debuter = (t: Travail): Activite =>
  t.genre === 'poser'
    ? { genre: 'porter', etape: 'aller', cle: t.cle }
    : t.transport
    ? { genre: 'porter', etape: 'aller', cle: t.cle, de: t.transport.de, vers: t.transport.vers, ressource: t.transport.ressource }
    : { genre: estTransport(t.genre) ? 'oisif' : 'travailler', etape: 'aller', cle: t.cle };

/** Le travail que demandent les ordres permanents : la première consigne qui a quelque chose de faisable. */
export function travailPermanent(m: Monde, p: Personne): Travail | null {
  for (const c of p.consignes) {
    const t = lePlusUtile(m, p, (x) => repondA(x, c)) ?? choisirDansLaZone(m, p, c);
    if (t) return t;
  }
  return null;
}
/**
 * Point d'accroche du BABILLARD (étape 3) : l'avis le plus utile du babillard le plus proche, pour qui n'a plus d'ordre à suivre.
 * Les avis existent dans le contrat (`Avis`), mais rien ne les affiche ni ne les prend encore.
 */
export const travailAffiche = (_m: Monde, _p: Personne): Travail | null => null;
/** Hors des ordres directs : ordres permanents, puis babillard, puis tâches désignées. */
export const prochainTravail = (m: Monde, p: Personne): Travail | null => travailPermanent(m, p) ?? travailAffiche(m, p) ?? choisirTravail(m, p);
const SORTES = { abattre: 'arbre', enlever_rocher: 'rocher', debroussailler: 'buisson' } as const;
/** « Coupe du bois ici chaque jour » : rien n'est désigné dans la zone, on y désigne soi-même le plus proche. */
function choisirDansLaZone(m: Monde, p: Personne, c: Consigne): Travail | null {
  const { zone } = c;
  if (!zone) return null;
  const { x, y, rayon } = zone;
  for (const genre of ['abattre', 'enlever_rocher', 'debroussailler'] as const) {
    if (!c.travaux.includes(genre)) continue;
    const loin = (s: Vec): number => Math.hypot(s.x - p.x, s.y - p.y);
    const s = sauvagesPres(m.etat, { x0: x - rayon, y0: y - rayon, x1: x + rayon, y1: y + rayon }, 0)
      .filter((q) => q.sorte === SORTES[genre] && (genre !== 'debroussailler' || estBuisson(q)) && Math.hypot(q.x - x, q.y - y) <= rayon && estAMoi(m.etat, q.x, q.y) && !m.sim.taches.some((t) => t.sauvageId === q.id))
      .sort((a, b) => loin(a) - loin(b))[0];
    const n = s && preparer(m.etat, { genre, sauvageId: s.id } as Designation);
    if (!n || 'raison' in n) continue;
    // D'abord vérifier que c'est faisable, sans quoi on désignerait toute la forêt.
    const cle = `t:${ajouterTache(m, n, 2)}`;
    const t = travailDe(m, cle)!;
    if (!estInaccessible(m, cle) && !raisonBlocage(m, t, p.id)) return t;
    m.sim.taches.pop();
  }
  return null;
}
