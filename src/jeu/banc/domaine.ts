import type { EtatJeu } from '../contrat';
import { peupler } from '../interface/morceaux';
import * as M from '../../modele';
import * as S from '../../simulation';
import { type P, avecSim, batiTout, batirPiece } from './ferme';

/**
 * Un domaine de niveau 3, prêt à recevoir sa première famille, pour les essais (`tests/`, `scripts/essai-jeu.mjs`, `scripts/mesure-familles.mjs`) : ta maison et son lit, un
 * puits, une maison vide avec deux lits, et un pré dégagé. Le jeu lui-même ne s'en sert pas.
 */
export interface Domaine { e: EtatJeu; o: P; /** Un rectangle dégagé de 36 m sur 22. */ pre: { x: number; y: number; l: number; h: number }; maison: string; vide: string; puits: P }
function ok<T extends { ok: boolean }>(r: T): Extract<T, { ok: true }> {
  if (!r.ok) throw new Error(`refusé : ${(r as unknown as { raison: string }).raison}`);
  return r as Extract<T, { ok: true }>;
}
const connus = new Map<string, Domaine>();
export function domaine({ taille = 'petite' as 'petite' | 'moyenne' | 'grande', graine = 1 } = {}): Domaine {
  const cle = `${taille}/${graine}`;
  const connu = connus.get(cle);
  if (connu) return connu;
  let e = peupler(M.nouvellePartieCarte({ taille, graine }));
  const d = M.carteDe(e)!.depart;
  const o = { x: Math.floor(d.x) + 2, y: Math.floor(d.y) + 3 };
  const cases: M.Case[] = [];
  for (let y = o.y; y <= o.y + 36; y++) for (let x = o.x; x <= o.x + 36; x++) if (!M.estAMoi(e, x, y)) cases.push({ x, y });
  if (cases.length) { const r = M.agrandirTerrain(e, cases); if (r.ok) e = r.etat; }
  const zone = { x0: o.x - 2, y0: o.y - 2, x1: o.x + 38, y1: o.y + 38 };
  for (const { bx, by } of M.blocsVisibles(e, zone)) for (const s of M.sauvagesDuBloc(e, bx, by)) if (s.x > zone.x0 && s.x < zone.x1 && s.y > zone.y0 && s.y < zone.y1) { const r = M.enleverSauvage(e, s.id); if (r.ok) e = r.etat; }
  const logis = (a: P, l: number, h: number, lits: number): string => {
    e = batirPiece(e, a, { x: a.x + l, y: a.y + h });
    const id = e.maisons.at(-1)!.id;
    e = ok(M.poserOuvertureAuPoint(e, 'porte', { x: a.x + l / 2, y: a.y + h }, 1)).etat;
    e = ok(M.poserMeuble(e, { type: 'foyer', point: { x: a.x + l / 2, y: a.y + 0.9 }, angle: 0 })).etat;
    for (let i = 0; i < lits; i++) e = ok(M.poserMeuble(e, { type: 'paillasse', point: { x: a.x + (i ? l - 0.8 : 0.8), y: a.y + 1.6 }, angle: 0 })).etat;
    return id;
  };
  const maison = logis({ x: o.x + 2, y: o.y + 2 }, 5, 5, 1);
  const vide = logis({ x: o.x + 26, y: o.y + 2 }, 6, 5, 2);
  const puits = { x: o.x + 16, y: o.y + 6 };
  e = ok(M.poserExterieur(e, { type: 'puits', point: puits })).etat;
  e = batiTout(e);
  // On a gagné son troisième niveau, et l'on dort chez soi.
  const lit = e.meubles.find((m) => m.type === 'paillasse' && m.maisonId === maison)!;
  const s = e.simulation!;
  e = avecSim(e, { pieces: 4000, personnes: s.personnes.map((p) => (p.id === S.ID_JOUEUR ? { ...p, lit: lit.id, x: o.x + 10, y: o.y + 9 } : p)) });
  const r: Domaine = { e, o, pre: { x: o.x + 1, y: o.y + 13, l: 34, h: 21 }, maison, vide, puits };
  connus.set(cle, r);
  return r;
}
/** Le temps passe jusqu'à ce que `quand` soit vrai, `max` heures au plus. */
export function jusqua(e: EtatJeu, quand: (e: EtatJeu) => boolean, max = 24 * 40, pas = 1): EtatJeu {
  let q = e;
  for (let h = 0; h < max && !quand(q); h += pas) q = S.avancer(q, pas);
  if (!quand(q)) throw new Error(`Toujours pas après ${max} heures.`);
  return q;
}
export const familles = (e: EtatJeu): readonly S.Famille[] => e.simulation!.familles!.familles;
/** La première famille est là, et attend la réponse. */
export const quandIlsAttendent = (e: EtatJeu): EtatJeu => jusqua(e, (x) => familles(x).some((f) => f.etape === 'attend'));

/** L'ouvrière du foyer d'essai. */
export const ALIX = 'journalier-900';
let foyer: EtatJeu | null = null;
/** Le même domaine à neuf heures du matin, avec un lit pour deux, un berceau, Alix qui travaille pour toi, et de quoi manger longtemps : de quoi essayer « Ma famille ». */
export function unFoyer(): EtatJeu {
  if (foyer) return foyer;
  const { e: e0, o, maison } = domaine();
  let e: EtatJeu = { ...e0, meubles: e0.meubles.filter((m) => !(m.maisonId === maison && m.type === 'paillasse')) };
  e = ok(M.poserMeuble(e, { type: 'grande_paillasse', point: { x: o.x + 3.1, y: o.y + 3.4 }, angle: 0 })).etat;
  e = ok(M.poserMeuble(e, { type: 'berceau', point: { x: o.x + 6.2, y: o.y + 3 }, angle: 0 })).etat;
  e = batiTout(e);
  const s = e.simulation!;
  const alix: S.Personne = {
    id: ALIX, nom: 'Alix', statut: 'solde', vocation: 'menuisier', ordres: [], consignes: [], autonome: true, x: o.x + 12, y: o.y + 10, metiers: { menuisier: 1, paysan: 0.7 }, porte: {}, besoins: { faim: 0, sommeil: 0, froid: 0, repos: 0 }, moral: 0.6, regime: [], sante: 1,
    activite: { genre: 'oisif', etape: 'faire' }, chemin: [], contrat: { salaire: 0, payeJusqua: s.pas, depuis: s.pas, abrite: s.pas },
  };
  const lit = e.meubles.find((m) => m.type === 'grande_paillasse')!.id;
  e = avecSim(e, { numero: 900, personnes: [...s.personnes.map((p) => (p.id === S.ID_JOUEUR ? { ...p, lit } : p)), alix], stocks: [...s.stocks, { id: 'sol-900', genre: 'sol', x: o.x + 9, y: o.y + 9, contenu: { pain: 1500, planches: 60 }, baluchon: true }] });
  return (foyer = S.avancer(e, (((33 - e.horloge.heure) % 24) + 24) % 24));
}
