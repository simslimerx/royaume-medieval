import { toutCommun } from './commun';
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
  if (cases.length) { const r = M.agrandirTerrain(e, cases); if (r.ok) e = toutCommun(r.etat); }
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
  e = ok(M.poserMeuble(e, { type: 'paillasse', point: { x: o.x + 6.3, y: o.y + 5.4 }, angle: 0 })).etat;
  e = batiTout(e);
  const s = e.simulation!;
  const alix: S.Personne = {
    id: ALIX, nom: 'Alix', statut: 'solde', vocation: 'menuisier', ordres: [], consignes: [], autonome: true, x: o.x + 12, y: o.y + 10, metiers: { menuisier: 1, paysan: 0.7 }, porte: {}, besoins: { faim: 0, sommeil: 0, froid: 0, repos: 0 }, moral: 0.6, regime: [], sante: 1,
    activite: { genre: 'oisif', etape: 'faire' }, chemin: [], contrat: { salaire: 0, payeJusqua: s.pas, depuis: s.pas, abrite: s.pas },
  };
  const lit = e.meubles.find((m) => m.type === 'grande_paillasse')!.id;
  // Aucune famille ne vient frapper à la porte pendant l'essai.
  e = avecSim(e, { numero: 900, familles: { ...s.familles!, prochaine: 9e6, annonce: s.pas }, personnes: [...s.personnes.map((p) => (p.id === S.ID_JOUEUR ? { ...p, lit } : p)), alix], stocks: [...s.stocks, { id: 'sol-900', genre: 'sol', x: o.x + 9, y: o.y + 9, contenu: { pain: 1500, planches: 60 }, baluchon: true }] });
  return (foyer = S.avancer(e, (((33 - e.horloge.heure) % 24) + 24) % 24));
}
const AN = 48 * 1440;
/** Fait passer des années sur les enfants, sans rejouer le temps : on recule leur naissance. `tous` : sur les parents aussi. */
export function vieillir(e: EtatJeu, ans: number, tous = true): EtatJeu {
  const s = e.simulation!;
  return avecSim(e, {
    personnes: s.personnes.map((p) => (p.vie?.ne !== undefined && (tous || p.parente?.parents) ? { ...p, vie: { ...p.vie, ne: p.vie.ne - Math.round(ans * AN) } } : p)),
    lignee: { ...s.lignee!, enfants: s.lignee!.enfants.map((x) => ({ ...x, ne: x.ne - Math.round(ans * AN) })) },
  });
}
/** La cour est presque faite : la barre est à `barre`. */
export const plait = (e: EtatJeu, barre: number): EtatJeu => avecSim(e, { lignee: { enfants: [], nes: 0, livre: [], ...e.simulation!.lignee, cours: { [ALIX]: { barre, maj: e.simulation!.pas } } } });
/** Souhaite un enfant, et le fait naître sous deux jours. */
export function faireNaitre(e0: EtatJeu): EtatJeu {
  const e = ok(S.souhaiterUnEnfant(e0)).etat;
  const s = e.simulation!;
  const n = s.lignee!.naissance!;
  const pres = avecSim(e, { lignee: { ...s.lignee!, naissance: { ...n, pas: n.pas - 1440 * (Math.floor((n.pas - s.pas) / 1440) - 1) } } });
  return jusqua(pres, (x) => x.simulation!.lignee!.nes > s.lignee!.nes, 24 * 4);
}
export const maries = (e: EtatJeu): EtatJeu => jusqua(ok(S.demanderEnMariage(plait(e, 90), ALIX)).etat, (x) => x.simulation!.lignee?.conjoint !== undefined, 24 * 8);
let famille: EtatJeu | null = null;
/** Une famille de six : douze ans et sans métier, huit ans, quatre ans, et un nouveau-né qui attend son prénom ; à dix heures du matin. */
export function uneFamille(): EtatJeu {
  if (famille) return famille;
  let e = maries(unFoyer());
  for (const [nom, ans] of [['Thomas', 4.1], ['Lise', 4.1], ['Jean', 4.2], ['', 0]] as const) {
    e = faireNaitre(e);
    const id = `enfant-${e.simulation!.lignee!.nes}`;
    if (nom) e = ok(S.renommer(e, id, nom)).etat;
    if (ans) e = S.avancer(vieillir(e, ans, false), 26);
  }
  return (famille = S.avancer(e, (((34 - e.horloge.heure) % 24) + 24) % 24));
}
let vieux: EtatJeu | null = null;
/** La même maison, douze ans plus tard : l'aîné a vingt-quatre ans et son métier, et toi quarante-deux. */
export function uneVieilleFamille(): EtatJeu {
  if (vieux) return vieux;
  const e = ok(S.choisirMetierEnfant(uneFamille(), 'enfant-1', 'menuisier')).etat;
  return (vieux = S.avancer(vieillir(e, 12.1), 48));
}
/** Fixe l'âge de quelqu'un, en années. */
export const donnerLAge = (e: EtatJeu, id: string, ans: number): EtatJeu => avecSim(e, { personnes: e.simulation!.personnes.map((p) => (p.id === id ? { ...p, vie: { ...p.vie, ne: e.simulation!.pas - Math.round(ans * AN) } } : p)) });
/** Un pays de paysan libre, le jour où la lettre d'un parti attend sa réponse. */
export function uneLettre(): EtatJeu {
  const e = unFoyer();
  return jusqua(avecSim(e, { richesse: { ...e.simulation!.richesse!, rang: 2, niveau: 6 } }), (x) => !!S.lireLignee(x)!.lettre && x.horloge.heure >= 9 && x.horloge.heure < 12, 24 * 60);
}
/** Mariés depuis longtemps, sans enfant, à trente-trois ans : on peut adopter. */
export const deQuoiAdopter = (): EtatJeu => S.avancer(vieillir(maries(unFoyer()), 13), 20);
/** La vieille famille, la veille de ta dernière nuit. */
export function laVeille(): EtatJeu {
  const e = S.avancer(donnerLAge(uneVieilleFamille(), S.ID_JOUEUR, 79), 24);
  return avecSim(e, { personnes: e.simulation!.personnes.map((p) => (p.id === S.ID_JOUEUR ? { ...p, vie: { ...p.vie, fin: e.simulation!.pas + 1200 } } : p)) });
}
/** La maisonnée d'un paysan libre : il peut choisir ses couleurs. */
export const familleLibre = (): EtatJeu => { const e = uneFamille(); return avecSim(e, { richesse: { ...e.simulation!.richesse!, rang: 2, niveau: 6 } }); };
