import type { EtatJeu } from '../../src/jeu/contrat';
import { ficheExterieur } from '../../src/donnees/exterieur';
import { climatPour, generateur } from '../../src/carte';
import { toutEstFait } from '../../src/simulation/chantiers';
import { fermer, ouvrir } from '../../src/simulation/monde';
import { accorder } from '../../src/simulation/temps';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { tracerPiece } from '../modele/outils';

/** Un joueur qui s'y prend correctement, pour vérifier l'équilibre d'une première année. Il ne fait que ce que le vrai joueur peut faire. */

/** Sa fiche est dans le catalogue des objets du dehors. */
export const EPOUVANTAIL_CONNU = ficheExterieur('epouvantail') !== undefined;

export const brancher = (): void => M.brancherCarte(generateur, climatPour);
export function ok<T extends { ok: boolean }>(r: T): Extract<T, { ok: true }> {
  if (!r.ok) throw new Error(`refusé : ${(r as unknown as { raison: string }).raison}`);
  return r as Extract<T, { ok: true }>;
}
export const nouvelle = (graine: number, taille: 'petite' | 'moyenne' | 'grande' = 'petite'): EtatJeu => ok(S.commencer(M.nouvellePartieCarte({ taille, graine }))).etat;
export const heureDe = (e: EtatJeu): number => M.jourDe(e) * 24;
export const rect = (x: number, y: number, l: number, h: number): M.Case[] => Array.from({ length: l * h }, (_, i) => ({ x: x + (i % l), y: y + Math.floor(i / l) }));

export const jours = (e: EtatJeu, n: number): EtatJeu => S.avancer(e, 24 * n);
export const phrases = (e: EtatJeu): string[] => S.alertes(e).map((a) => a.phrase);
export function refus(r: S.ResultatTache): string {
  if (r.ok) throw new Error('aurait dû être refusé');
  if (!/^[A-ZÀ-Ü].*\.$/.test(r.raison)) throw new Error(`phrase mal écrite : ${r.raison}`);
  return r.raison;
}
export function avec(graine = 1): { e: EtatJeu; d: { x: number; y: number } } {
  const e = nouvelle(graine);
  return { e, d: M.carteDe(e)!.depart };
}
export function designerProche(e: EtatJeu, sorte: 'arbre' | 'rocher', genre: 'abattre' | 'enlever_rocher') {
  const s = proches(e, sorte, 1)[0]!;
  const r = ok(S.designer(rallier(e, s), { genre, sauvageId: s.id } as S.Designation));
  return { e: r.etat, s, tacheId: r.tacheId! };
}

/** Les sauvages d'une sorte les plus proches de chez soi. */
export function proches(e: EtatJeu, sorte: 'arbre' | 'rocher' | 'buisson', n: number, rayon = 95) {
  const c = M.carteDe(e)!;
  const o = { x: c.depart.x + 20, y: c.depart.y + 20 };
  return M.blocsVisibles(e, { x0: o.x - rayon, y0: o.y - rayon, x1: o.x + rayon, y1: o.y + rayon })
    .flatMap(({ bx, by }) => M.sauvagesDuBloc(e, bx, by))
    .filter((s) => s.sorte === sorte && M.constructible(c, Math.floor(s.x), Math.floor(s.y)) && (sorte !== 'buisson' || M.estBuisson(s)))
    .sort((a, b) => Math.hypot(a.x - o.x, a.y - o.y) - Math.hypot(b.x - o.x, b.y - o.y))
    .slice(0, n);
}
/** Agrandit le terrain jusqu'à un point, en ligne droite. */
export function rallier(e: EtatJeu, p: { x: number; y: number }): EtatJeu {
  const c = M.carteDe(e)!;
  const r = M.agrandirTerrain(e, M.casesDuPinceau(e, [{ x: c.depart.x + 20, y: c.depart.y + 20 }, p], 2));
  return r.ok ? r.etat : e;
}

export interface Annee {
  etat: EtatJeu;
  journal: string[];
  /** Plus petite santé et plus grands besoins vus. */
  santeMin: number;
  /** Premier jour où chaque alerte a été dite. */
  alertes: Map<string, { jour: number; phrase: string; niveau: string }>;
  jourAbri: number | null;
  jourHutte: number | null;
  jourFoyer: number | null;
}

/** Joue `jours` jours. `agir` est appelé chaque matin à 5 h et rend l'état après les ordres du joueur. */
export function jouer(depart: EtatJeu, jours: number, agir: (e: EtatJeu, a: Annee) => EtatJeu): Annee {
  const a: Annee = { etat: depart, journal: [], santeMin: 1, alertes: new Map(), jourAbri: null, jourHutte: null, jourFoyer: null };
  const fin = M.jourDe(depart) + jours;
  a.etat = agir(a.etat, a);
  while (M.jourDe(a.etat) < fin - 1e-6) {
    const h = a.etat.horloge.heure;
    a.etat = S.avancer(a.etat, h < 5 ? 5 - h : 29 - h < 6 ? 29 - h : 6);
    for (const p of a.etat.simulation!.personnes) if (!p.visite) a.santeMin = Math.min(a.santeMin, p.sante);
    for (const x of S.alertes(a.etat)) if (!a.alertes.has(x.id)) a.alertes.set(x.id, { jour: Math.floor(M.jourDe(a.etat)), phrase: x.phrase, niveau: x.niveau });
    if (Math.abs(a.etat.horloge.heure - 5) < 0.01) a.etat = agir(a.etat, a);
  }
  return a;
}

/** Finit d'un coup tout ce qui est posé : pour les essais qui ne portent pas sur les chantiers. */
export function pret(e: EtatJeu): EtatJeu {
  const m = ouvrir(e);
  toutEstFait(m);
  accorder(m);
  return fermer(m);
}

/** Le bon joueur : il désigne, trace et pose, comme le vrai ; les gens font le reste, aux vrais prix et aux vraies durées. */
export function bonJoueur(): (e: EtatJeu, a: Annee) => EtatJeu {
  const faits = new Set<string>();
  const unefois = (cle: string, oui: boolean): boolean => oui && !faits.has(cle) && !!faits.add(cle);
  return (e, a) => {
    const d = M.carteDe(e)!.depart;
    const jour = Math.floor(M.jourDe(e));
    const noter = (quoi: string): void => void a.journal.push(`jour ${jour + 1} : ${quoi}`);
    const essayer = (r: { ok: boolean; etat?: EtatJeu }): boolean => (r.ok ? ((e = r.etat!), true) : false);
    const camp = { x: d.x + 20, y: d.y + 20 };
    const coin = { x: d.x + 24, y: d.y + 14 };
    const glaner = (ressource: 'bois' | 'pierre' | 'graines_plants' | 'fruits' | 'legumes', quantite: number, priorite: 1 | 2 | 3 = 2): boolean => {
      if (e.simulation!.taches.some((t) => t.genre === 'glaner' && t.produit[ressource])) return false;
      const c = M.carteDe(e)!;
      // Le terrain le plus proche où cela se trouve.
      for (let r = 6; r < 90; r += 3) for (let k = 0; k < 16; k++) {
        const p = { x: Math.floor(camp.x + Math.cos(k * 0.3927) * r) + 0.5, y: Math.floor(camp.y + Math.sin(k * 0.3927) * r) + 0.5 };
        if (p.x < 1 || p.y < 1 || p.x > c.cote - 1 || p.y > c.cote - 1) continue;
        if (essayer(S.designer(e, { genre: 'glaner', ressource, point: p, quantite }, priorite))) return true;
      }
      return false;
    };
    const quantite = (r: 'bois' | 'pierre' | 'paille' | 'graines_plants'): number => S.quantiteDe(e, r);
    const chantier = (id: string | undefined, p: 1 | 2 | 3): void => void (id && essayer(S.prioriser(e, id, p)));

    if (unefois('debut', true)) {
      essayer(S.creerChamp(e, rect(d.x + 13, d.y + 24, 6, 6), 'legumes'));
      essayer(S.prioriser(e, e.simulation!.parcelles[0]!.id, 3));
      essayer(S.creerChamp(e, rect(d.x + 21, d.y + 24, 12, 10), 'ble'));
      if (essayer(M.poserExterieur(e, { type: 'hutte_branches', point: { x: camp.x - 4, y: camp.y } }))) chantier(e.exterieurs[e.exterieurs.length - 1]!.id, 2);
      noter('trace deux champs, commande une hutte');
    }
    const hutte = e.exterieurs.find((x) => x.type === 'hutte_branches');
    if (unefois('hutte', !!hutte && S.estFait(e, hutte.id))) {
      noter('dort dans sa hutte');
      a.jourHutte = jour;
    }
    if (unefois('cabane', jour >= 3)) {
      e = ok(tracerPiece(e, coin, { x: coin.x + 2, y: coin.y + 2.5 })).etat;
      e = ok(M.poserOuvertureAuPoint(e, 'porte', { x: coin.x + 1.4, y: coin.y + 2.5 }, 1)).etat;
      e = ok(M.poserMeuble(e, { type: 'foyer', point: { x: coin.x + 1.45, y: coin.y + 0.65 }, angle: 0 })).etat;
      noter('trace une cabane et son foyer');
    }
    const h = e.maisons[0];
    // Les murs finis, il fait passer le toit avant tout le reste : sans toit, pas d'hiver.
    if (unefois('presse', !!h && S.estDebout(e, h))) chantier(h!.id, 3);
    if (unefois('toit', !!h && S.estCouverte(e, h))) {
      noter('la cabane a son toit');
      // Le feu ensuite, et le reste de la maison à son tour.
      chantier(h!.id, 1);
      chantier(e.meubles.find((m) => m.type === 'foyer')?.id, 3);
      a.jourAbri = jour;
    }
    const foyer = e.meubles.find((m) => m.type === 'foyer');
    if (unefois('foyer', !!foyer && S.estFait(e, foyer.id))) {
      noter('allume son foyer');
      a.jourFoyer = jour;
    }
    // Le bon de terrain : un second carré de légumes, et le chemin des arbres.
    for (const l of S.lettres(e)) if (!l.lue) e = S.lireLettre(e, l.id);
    if (unefois('bon', e.simulation!.terrainOffert > 0)) {
      noter(`reçoit un bon de ${e.simulation!.terrainOffert} m²`);
      for (const s of proches(e, 'arbre', 6)) {
        const cases = M.casesDuPinceau(e, [{ x: d.x + 20, y: d.y + 20 }, s], 1.5);
        const devis = S.devisAchat(e, cases);
        if (devis.assez && devis.pieces === 0) essayer(S.acheterTerrain(e, cases));
      }
    }
    if (unefois('legumes2', jour >= 9)) {
      essayer(S.creerChamp(e, rect(d.x + 4, d.y + 24, 8, 8), 'legumes'));
      essayer(S.prioriser(e, e.simulation!.parcelles[e.simulation!.parcelles.length - 1]!.id, 3));
      noter('trace un second carré de légumes');
    }
    if (unefois('ameublement', !!foyer && S.estFait(e, foyer.id))) {
      essayer(M.poserMeuble(e, { type: 'paillasse', point: { x: coin.x + 0.65, y: coin.y + 1.15 }, angle: 0 }));
      essayer(M.poserExterieur(e, { type: 'bucher', point: { x: coin.x + 5, y: coin.y + 1 } }));
      noter('commande une paillasse et un bûcher');
    }
    // Quand le jeu lui montre les oiseaux, il pose un épouvantail au milieu du champ, dès que le toit est couvert.
    if (EPOUVANTAIL_CONNU && !!h && S.estCouverte(e, h)) for (const x of S.pillages(e)) {
      const c = e.simulation!.parcelles.find((p) => p.id === x.parcelleId)!;
      if (x.part > 0.3 && unefois(`oiseaux:${c.id}`, true) && essayer(M.poserExterieur(e, { type: 'epouvantail', point: { x: c.x, y: c.y } }))) noter('commande un épouvantail');
    }
    // « Moissonne vite » : ce qui est mûr passe devant, avant les oiseaux et le gel.
    for (const p of e.simulation!.parcelles) if (p.phase === 'mure' && p.priorite < 3) essayer(S.prioriser(e, p.id, 3));
    const lit = e.meubles.find((m) => m.type === 'paillasse');
    if (unefois('lit', !!lit && S.estFait(e, lit.id))) noter('dort dans son lit');

    // Du bois : abattre chez soi, sinon ramasser des branches.
    const voulu = jour < 25 ? 30 : 45;
    if (quantite('bois') < voulu && !e.simulation!.taches.some((t) => t.genre === 'abattre')) {
      const chezMoi = proches(e, 'arbre', 60).filter((s) => M.estAMoi(e, s.x, s.y)).slice(0, 2);
      for (const s of chezMoi) essayer(S.designer(e, { genre: 'abattre', sauvageId: s.id }, quantite('bois') < 10 ? 3 : 2));
      if (!chezMoi.length) glaner('bois', 10, 3);
    }
    // Quand le jeu prévient qu'il n'y a presque plus de bois, il fait passer devant ce qui était déjà désigné.
    if (quantite('bois') < 10) for (const t of e.simulation!.taches) if (t.produit.bois && t.priorite < 3) essayer(S.prioriser(e, t.id, 3));
    const saison = M.climatDe(e).saison;
    if (saison !== 'hiver') {
      const graines = e.simulation!.parcelles.filter((p) => p.phase !== 'pousse').reduce((s, p) => s + p.surface * 0.05 - p.graines, 0) + 1 - quantite('graines_plants');
      if (graines > 0) glaner('graines_plants', Math.ceil(graines), 3);
      if (jour > 3 && !lit && quantite('pierre') < 8 && !h?.id) glaner('pierre', 6);
    }
    // « D'ici là, ramasse des racines » : la soudure, avant les premiers légumes du printemps.
    if (saison === 'printemps' && jour > 40 && S.joursDeNourriture(e) < 6) glaner('legumes', 5, 3);
    // Des vivres pour l'hiver.
    if ((saison === 'automne' || jour > 20) && saison !== 'hiver' && S.joursDeNourriture(e) < 34) {
      glaner('fruits', saison === 'automne' ? 10 : 5);
      // Le toit d'abord, puis le bois s'il n'y en a plus, enfin les vivres : c'est ce que disent les alertes.
      if (saison === 'automne' && quantite('bois') >= 10 && !!h && S.estCouverte(e, h)) for (const t of e.simulation!.taches) if (t.produit.fruits && t.priorite < 3) essayer(S.prioriser(e, t.id, 3));
    }
    return e;
  };
}
