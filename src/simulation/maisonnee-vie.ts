import type { EtatJeu } from '../jeu/contrat';
import { pieceSous, poseMonde } from '../modele';
import { METIERS } from '../donnees/metiers';
import { graineTexte } from '../rendu/alea';
import type { Vec } from '../rendu/contrat';
import type { Personne as Apparence } from '../rendu/personnages/apparence';
import { POSES, type Pose as PoseDessin } from '../rendu/personnages/poses';
import { annees } from './ages';
import { estFait } from './bati';
import type { Simulation } from './contrat';
import { paliers } from './dessin';
import { ID_JOUEUR } from './donnees/depart';
import { AGES_VIE, NOCES } from './donnees/lignee';
import type { Famille, Membre } from './familles-etat';
import { PAR_MINUTE, apparenceDuMembre, gensDUneMaisonnee, longueurDe, surLeTrajet } from './familles-vie';
import type { Gens } from './lecture';
import type { Enfant, EtatLignee } from './lignee-etat';

/**
 * Ceux de la maisonnée qui ne sont pas dans `personnes` : les enfants de moins de huit ans, et l'invité venu par lettre. Leur place est une formule, comme
 * celle des familles du village (`familles-vie.ts`) : regarder ne change jamais rien, et ils ne coûtent aucune recherche de chemin.
 */

export const MAISONNEE = 'maisonnee';
/** Le jour de ses noces, on porte des fleurs. */
export const enNoces = (sim: Pick<Simulation, 'lignee' | 'pas'>, id: string): boolean => { const f = sim.lignee?.fete; return !!f && (id === ID_JOUEUR || id === f.avec) && sim.pas - f.pas < NOCES.duree * 60; };
let derniere: { de: readonly unknown[]; f: Famille } | null = null;
/** Tes petits, vus comme une famille logée dans ta maison : leur journée s'écrit alors avec les mêmes règles que celle des enfants du village. */
export function maisonnee(etat: EtatJeu): Famille | null {
  const l = etat.simulation?.lignee;
  if (!l?.enfants.length) return null;
  const moi = etat.simulation!.personnes.find((p) => p.id === ID_JOUEUR);
  const de = [l.enfants, l.chemins, l.maisonId, etat.meubles];
  if (derniere && derniere.de.every((x, i) => x === de[i])) return derniere.f;
  const ici = { x: moi?.x ?? 0, y: moi?.y ?? 0 };
  const f: Famille = {
    id: MAISONNEE, numero: 0, nom: '', metier: 'paysan', caractere: 'econome', gouts: { couleur: 'rouge', aime: 'jardin' }, bourse: 0, surface: 0, membres: l.enfants, etape: 'installee', depuis: 0, sortie: l.chemins?.['entree']?.[0] ?? ici,
    ...(l.maisonId !== undefined && { terre: { facon: 'maison' as const, maisonId: l.maisonId, depuis: 0 } }), ...(l.chemins && { chemins: l.chemins }),
  };
  derniere = { de, f };
  return f;
}
const visages = new Map<string, Apparence>();
export function apparenceEnfant(e: Pick<Enfant, 'id' | 'nom' | 'sexe' | 'ne' | 'visage'>, pas: number): Apparence {
  const age = paliers(annees(e.ne, pas));
  const cle = `${e.id}/${e.visage}/${e.sexe}/${age}`;
  let a = visages.get(cle);
  if (!a) visages.set(cle, (a = { graine: e.visage, role: 'enfant', sexe: e.sexe, age, civil: true, niveau: 2 }));
  return a;
}
const phaseLente = (pose: PoseDessin, etat: EtatJeu): number => ((etat.horloge.heure * 20) / POSES[pose].duree) % 1;
/** Un nourrisson : dans son berceau s'il en a un ; sinon dans les bras de l'un de ses parents, ou contre lui la nuit. */
function auBerceau(etat: EtatJeu, e: Enfant, rang: number, vus: readonly Gens[], nuit: 0 | 1): Gens {
  const l = etat.simulation!.lignee!;
  const berceaux = etat.meubles.filter((m) => m.type === 'berceau' && m.maisonId === l.maisonId && estFait(etat, m.id));
  const b = berceaux[rang];
  const q = b && poseMonde(etat, b);
  const parent = vus.find((g) => g.id === l.conjoint) ?? vus.find((g) => g.id === ID_JOUEUR);
  const dort = nuit === 1 || Math.floor(etat.horloge.heure) % 3 !== 0;
  const u = parent?.angle ?? 0;
  const ou = q ? { x: q.x + 0.13 * Math.sin(q.angle), y: q.y - 0.13 * Math.cos(q.angle), angle: q.angle - Math.PI / 2 }
    : { x: (parent?.x ?? 0) + Math.cos(u) * 0.24, y: (parent?.y ?? 0) + Math.sin(u) * 0.24, angle: u - Math.PI / 2 };
  const dedans = pieceSous(etat, ou)?.maison.id;
  const phrase = q ? (dort ? 'Dort dans son berceau' : 'Gazouille dans son berceau') : parent ? `Dans les bras de ${parent.id === ID_JOUEUR ? 'son parent' : parent.nom}` : 'Dort';
  return {
    id: e.id, nom: e.nom, statut: 'libre', vocation: 'paysan', ordres: [], consignes: [], enAttente: false, aPortee: false, ...ou, porte: {}, personne: apparenceEnfant(e, etat.simulation!.pas),
    dessin: { ...ou, pose: 'dormir', phase: phaseLente('dormir', etat), nuit }, pose: 'dort', metier: 'Nourrisson', phrase, lieu: dedans ? 'dedans' : (parent?.lieu ?? 'dehors'), ...(dedans && { maisonId: dedans }), ...(!q && parent?.etage !== undefined ? { etage: parent.etage } : {}),
  };
}
const instant = (etat: EtatJeu): number => { const minute = etat.horloge.heure * 60; return etat.simulation!.pas + Math.max(0, minute - Math.floor(minute + 1e-6)); };
/** L'invité : il vient à pied, se tient devant chez toi le jour, dort sous ton toit, puis s'en retourne. */
function lInvite(etat: EtatJeu, i: NonNullable<EtatLignee['invite']>, nuit: 0 | 1): Gens[] {
  const pas = instant(etat);
  if (i.etape === 'vient' && pas < i.trajet.depuis) return [];
  const h = etat.horloge.heure;
  let [ou, pose, phrase, metres]: [Vec & { angle: number | null }, PoseDessin, string, number | null] = [{ ...i.coin[0]!, angle: null }, 'attendre', 'Se repose devant chez toi', null];
  if (i.etape !== 'la') {
    const d = Math.min(longueurDe(i.trajet.points), (pas - i.trajet.depuis) * PAR_MINUTE);
    [ou, pose, phrase, metres] = [surLeTrajet(i.trajet.points, d), 'marcher', i.etape === 'vient' ? 'Vient te voir' : 'Rentre dans son pays', d];
  } else {
    const tout = longueurDe(i.coin);
    const rentre = h >= 20.5 ? (h - 20.5) * 60 * PAR_MINUTE : h < 7 ? tout : tout - (h - 7) * 60 * PAR_MINUTE;
    const d = Math.max(0, Math.min(tout, rentre));
    if (d > 0) ou = surLeTrajet(i.coin, d);
    if (d > 0 && d < tout) [pose, phrase, metres] = ['marcher', h > 12 ? 'Va se coucher' : 'Sort de chez toi', h > 12 ? d : tout - d];
    else if (d >= tout) [pose, phrase] = ['dormir', 'Dort chez toi'];
    else [pose, phrase] = Math.floor(h) % 4 === 1 ? ['assis_sol', 'Prend le soleil'] : Math.floor(h) % 4 === 2 ? ['cueillir', 'Cueille des fleurs'] : ['attendre', 'Regarde ton domaine'];
    if (pose === 'marcher' && h < 12 && ou.angle !== null) ou = { ...ou, angle: ou.angle + Math.PI };
  }
  return [enGens(etat, i.membre, ou, ou.angle ?? Math.PI / 2, pose, phrase, metres, nuit)];
}
function enGens(etat: EtatJeu, m: Membre, ou: Vec, angle: number, pose: PoseDessin, phrase: string, metres: number | null, nuit: 0 | 1): Gens {
  const maison = pieceSous(etat, ou)?.maison.id;
  const f = METIERS[m.metier ?? 'paysan'];
  const metier = (m.sexe === 'femme' ? f.elle : f.lui) ?? f.nom;
  return {
    id: m.id, nom: m.nom, statut: 'libre', vocation: m.metier ?? 'paysan', ordres: [], consignes: [], enAttente: false, aPortee: false, x: ou.x, y: ou.y, angle, porte: {}, personne: apparenceDuMembre({ id: m.id, bourse: 200 }, m, etat.simulation!.pas),
    dessin: { x: ou.x, y: ou.y, angle, pose, phase: metres !== null && POSES[pose].avance ? (metres / (POSES[pose].avance! * 1.25)) % 1 : phaseLente(pose, etat), nuit, ...(pose === 'dormir' && { teteNue: true }) },
    pose: pose === 'marcher' ? 'marche' : pose === 'dormir' ? 'dort' : 'debout', metier: metier.charAt(0).toUpperCase() + metier.slice(1), phrase, lieu: maison ? 'dedans' : 'dehors', ...(maison && { maisonId: maison }),
  };
}
/** Les petits et l'invité, à la suite des autres. */
export function gensDeLaMaisonnee(etat: EtatJeu, vus: readonly Gens[]): Gens[] {
  const s = etat.simulation!;
  const l = s.lignee!;
  if (!etat.carte || (!l.enfants.length && !l.invite)) return [];
  const nuit = etat.horloge.heure >= 20 || etat.horloge.heure < 6 ? 1 : 0;
  const res: Gens[] = [];
  const f = maisonnee(etat);
  if (f) {
    const parId = new Map(l.enfants.map((e) => [e.id, e]));
    const grands = gensDUneMaisonnee(etat, f, (m) => apparenceEnfant(parId.get(m.id)!, s.pas));
    let rang = 0;
    l.enfants.forEach((e, i) => {
      if (annees(e.ne, s.pas) < AGES_VIE.berceau) return void res.push(auBerceau(etat, e, rang++, vus, nuit));
      const { famille: _f, ...g } = grands[i]!;
      res.push({ ...g, nom: e.nom, metier: 'Enfant' });
    });
  }
  if (l.invite) res.push(...lInvite(etat, l.invite, nuit));
  return res;
}
/** En promenade avec toi, quelqu'un d'une famille ou l'invité quitte sa journée ordinaire : il t'attend, puis marche à ton côté. */
export function enPromenade(etat: EtatJeu, g: readonly Gens[]): readonly Gens[] {
  const p = etat.simulation!.lignee?.promenade;
  if (!p || etat.simulation!.personnes.some((x) => x.id === p.avec)) return g;
  const pas = instant(etat);
  if (pas >= p.fin) return g;
  return g.map((x) => {
    if (x.id !== p.avec) return x;
    const tout = longueurDe(p.points);
    const d = Math.max(0, Math.min(tout, (pas - p.rejoint) * PAR_MINUTE));
    const q = surLeTrajet(p.points, d);
    const angle = q.angle ?? 0;
    const e = 0.55 * Math.min(1, d);
    const ou = { x: q.x - Math.sin(angle) * e, y: q.y + Math.cos(angle) * e };
    const marche = d > 0 && d < tout;
    const pose: PoseDessin = marche ? 'marcher' : d > 0 ? 'parler' : 'attendre';
    const { maisonId: _m, abri: _a, meubleId: _l, ...reste } = x;
    return { ...reste, ...ou, angle, lieu: 'dehors' as const, pose: marche ? ('marche' as const) : ('debout' as const), phrase: marche ? 'Se promène avec toi' : 'T’attend', dessin: { ...ou, angle, pose, phase: marche ? (d / (POSES.marcher.avance! * 1.25)) % 1 : phaseLente(pose, etat), nuit: x.dessin.nuit ?? 0 } };
  });
}
export const graineDuMembre = (m: Membre): number => graineTexte(`${m.id}/${m.nom}`);
