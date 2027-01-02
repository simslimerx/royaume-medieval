import type { PlanMaison } from '../../modele/plan';
import { creerRuine } from '../../rendu/maison';
import { MEUBLES } from '../../donnees/meubles';
import { ROCHERS } from '../../donnees/nature';
import { ficheExterieur } from '../../donnees/exterieur';
import type { ObjetScene } from '../../rendu/contrat';
import type { Boite } from '../../rendu/formes';
import { RAMASSAGE } from '../../simulation/donnees/travaux';
import { creerAffut, creerFilet, creerArbreCouche, creerArbreEntame, creerBaiesDeBuisson, creerBaluchon, creerBranchesAuSol, creerCrouteDeSel, creerCollet, creerFacon, creerHalteMarchand, creerHutte, creerPierresAuSol, creerRocherExploite, creerSouche, creerTasAuSol, creerTerreNue, ETATS_COLLET, type Facon } from '../../rendu/chantiers';
import { essenceDe } from '../../rendu/chantiers/abattage';
import { creerBorne, creerCordeau, creerFanion, creerLierre, creerLimiteCommune, creerPlanche, creerToile } from '../../rendu/familles';
import { placer } from '../../rendu/volume';
import { boiteChariot, objetsCaravane, piecesATerre } from './caravane-dessin';
import { dessinerEntreeEffondree } from '../../rendu/terrain';
import type { Roche } from '../../carte/contrat';
import type { SujetRecolte } from './sujets';

/** Dessins de ce que laisse le travail (voir `recolte.ts`). À part : l'ouvrier n'a pas besoin de la simulation. */

/** Place d'un dessin, assez large pour toute l'année : on épargne les essais qui la mesureraient. */
export function boiteRecolte(s: SujetRecolte): Boite {
  const k = s.echelle;
  const carre = (r: number): Boite => ({ x0: -r, y0: -r, x1: r, y1: r });
  switch (s.quoi) {
    case 'entame': {
      const f = ficheExterieur(s.type);
      return carre(Math.max(1.5, (f?.mode === 'pose' ? f.rayon : 2) * 1.55) * k + 0.1);
    }
    case 'couche': {
      const e = essenceDe(s.type);
      const [x0, x1, y] = [-1.1, e.long + 1.7, e.rayon * 1.45 + 0.2];
      const [c, sn] = [Math.cos(s.vers), Math.sin(s.vers)];
      const pts = [[x0, -y], [x1, -y], [x1, y], [x0, y]].map(([a, b]) => ({ x: (a! * c - b! * sn) * k, y: (a! * sn + b! * c) * k }));
      return { x0: Math.min(...pts.map((p) => p.x)), y0: Math.min(...pts.map((p) => p.y)), x1: Math.max(...pts.map((p) => p.x)), y1: Math.max(...pts.map((p) => p.y)) };
    }
    case 'souche': return carre((essenceDe(s.type).tronc * 4 + 0.4) * k);
    case 'rocher': return carre(rocherDe(s).rayon * k * 1.15 + 1.6);
    case 'tas': return carre(1.6);
    case 'terre': return carre(Math.max(0.3, k) * 1.25 * 1.15 + 0.35);
    case 'sel': return carre(k + 0.3);
    case 'baluchon': return carre(1.15);
    case 'hutte': return carre(1.95 * k);
    case 'facon': return carre(Math.max(1.4, Math.hypot(...tailleOuvree(s.type)) / 2 + 0.75));
    case 'caravane': return boiteChariot(s.angle);
    case 'pieces': return carre(2.7);
    case 'halte': return carre(3.1);
    case 'collet': return carre(0.95);
    case 'affut': case 'filet': return carre(1.75);
    case 'eboulis': return carre(3.4 + 0.5 * k);
    case 'branches': return carre(couronneDe(s.type) * 1.2 + 0.6);
    case 'pierres': return carre(rocherDe(s).rayon * 1.12 + 0.65);
    case 'borne': return carre(0.75);
    case 'toile': return carre(2.5);
    // Au plus juste : qui passe à côté du fanion n'est pas dessous, et ne coûte donc pas un morceau de carte à repeindre.
    case 'fanion': return { x0: -0.75, y0: -0.45, x1: 0.75, y1: 1.55 };
    case 'planche': return carre(0.85);
    case 'commune': { const [l, h] = mesure(s.type); return { x0: -l / 2 - 0.3, y0: -h / 2 - 0.3, x1: l / 2 + 0.3, y1: h / 2 + 0.3 }; }
    case 'lierre': {
      const [l, h] = mesure(s.type);
      const [c, sn] = [Math.cos(s.angle), Math.sin(s.angle)];
      const pts = [[-0.8, -0.75], [l + 0.8, -0.75], [l + 0.8, h + 1.25], [-0.8, h + 1.25]].map(([a, b]) => ({ x: a! * c - b! * sn, y: a! * sn + b! * c }));
      return { x0: Math.min(...pts.map((p) => p.x)), y0: Math.min(...pts.map((p) => p.y)), x1: Math.max(...pts.map((p) => p.x)), y1: Math.max(...pts.map((p) => p.y)) };
    }
    case 'ruine': { const p = JSON.parse(s.type) as PlanMaison; return carre(Math.max(...p.pieces.flatMap((x) => x.contour.map((q) => Math.hypot(q.x, q.y)))) + 1.6); }
    case 'cordeau': { const [l, h] = mesure(s.type); return { x0: -l / 2 - 0.3, y0: -h / 2 - 0.3, x1: l / 2 + 0.3, y1: h / 2 + 0.3 }; }
    case 'baies': return carre(couronneDe(s.type) * 0.62 + 0.25);
  }
}
/** Ce que l'on bâtit, `façon/genre/type` ou la façon seule : sa longueur et sa largeur. */
function tailleOuvree(cle: string): [number, number] {
  const [, genre, type] = cle.split('/');
  // Fabriqué à côté : l'atelier a toujours la même taille.
  if (!type) return [1.4, 1.4];
  if (genre === 'meuble') return [MEUBLES[type]!.l, MEUBLES[type]!.h];
  const f = ficheExterieur(type);
  const d = f?.mode === 'pose' ? f.rayon * 2 : 1;
  return [d, d];
}
/** « 12x10 » : la mesure d'une parcelle. */
const mesure = (type: string): [number, number] => { const [l, h] = type.split('x').map(Number); return [l || 1, h || 1]; };
const couronneDe = (type: string): number => {
  const f = ficheExterieur(type);
  return f?.mode === 'pose' ? f.rayon : 2;
};
const rocherDe = (s: { type: string; modele: number }): { rayon: number; hauteur: number } => {
  const f = ROCHERS[s.type as keyof typeof ROCHERS]?.modeles ?? ROCHERS.rocher_sauvage.modeles;
  return f[s.modele % f.length]!;
};

/** Place de la toile, puis de la charrette, autour du centre de la halte. */
export const BOITES_HALTE: readonly Boite[] = [{ x0: -2.3, y0: -2, x1: 2.95, y1: 1.9 }, { x0: -2.5, y0: -3.1, x1: 0.3, y1: 0.3 }];

/** Le dessin, autour de l'origine. Chez l'ouvrier. */
export function objetsRecolte(s: SujetRecolte): ObjetScene[] {
  const o = { graine: s.graine, modele: s.modele };
  const poser = (l: readonly ObjetScene[], angle: number, k = s.echelle): ObjetScene[] => l.map((q) => placer(q, 0, 0, angle, k));
  switch (s.quoi) {
    case 'entame': {
      // L'arbre garde l'angle qu'il avait ; l'entaille s'ouvre du côté où il va tomber.
      const l = creerArbreEntame(s.type, s.part, o);
      const objets = [...poser(l.slice(0, -1), s.angle), ...poser(l.slice(-1), s.vers)];
      return [...objets.filter((q) => q.couche !== 'exterieurHaut'), ...objets.filter((q) => q.couche === 'exterieurHaut')];
    }
    case 'couche': return poser(creerArbreCouche(s.type, { ...o, ebranche: s.part, debite: s.fin }), s.vers);
    case 'souche': return poser(creerSouche(s.type, s.part, s.graine), s.angle);
    case 'rocher': return poser(creerRocherExploite(s.part, { graine: s.graine, rayon: rocherDe(s).rayon * s.echelle, hauteur: rocherDe(s).hauteur * s.echelle }), s.angle, 1);
    case 'tas': return creerTasAuSol(s.type, s.part, s.graine);
    // Les racines cassées ne vont qu'à une souche : `fin` vaut 1 là où il y avait un rocher.
    case 'terre': return creerTerreNue(s.graine, { rayon: s.echelle, reste: s.part, ...(s.fin && { racines: false }) });
    case 'sel': return creerCrouteDeSel(s.graine, s.echelle);
    case 'baluchon': return creerBaluchon(s.graine, s.part);
    case 'hutte': return poser(creerHutte(s.graine, { avancement: s.part, modele: s.modele }), s.angle);
    case 'facon': {
      const [l, h] = tailleOuvree(s.type);
      const [facon, , type] = s.type.split('/');
      return poser(creerFacon(facon as Facon, s.part, s.graine, { l, h, ton: s.modele, rond: type === 'foyer' || !type || !MEUBLES[type], foyer: type === 'foyer' }), s.angle, 1);
    }
    // Les ânes, qui bougent, sont peints à part (`aneDeCaravane`, `aneDuMarchand`).
    // `part` 1 : pas la place pour sa charrette, rien que la toile et les marchandises.
    case 'halte': return creerHalteMarchand(s.graine).slice(0, s.part ? 1 : 2);
    // Une famille : ses bornes, son cordeau, sa toile, son fanion.
    case 'borne': return creerBorne(s.graine, s.type);
    case 'cordeau': return creerCordeau(...mesure(s.type));
    case 'toile': return poser(creerToile(s.graine), s.angle);
    case 'fanion': return creerFanion(s.type, s.graine);
    case 'planche': return poser(creerPlanche(s.type, s.graine), s.angle);
    case 'commune': return creerLimiteCommune(...mesure(s.type));
    case 'ruine': return creerRuine({ ...(JSON.parse(s.type) as PlanMaison), id: 'ruine', angle: s.angle }, { friche: s.fin as 0 | 1 | 2 | 3, hauts: !!(s.modele & 1), vide: !!(s.modele & 2) });
    case 'lierre': return poser(creerLierre(...mesure(s.type), s.graine, s.part), s.angle, 1);
    case 'affut': return poser(creerAffut(s.graine, s.part), s.vers, 1);
    case 'filet': return poser(creerFilet(s.graine), s.vers, 1);
    case 'collet': return creerCollet(s.graine, { etat: ETATS_COLLET[s.modele], ...(s.type && { espece: s.type as 'lapin' }) });
    // `fin` : rien que le nuage, qui bouge ; les pierres sont une autre image, qui ne bouge pas. Reprise par l'herbe, il n'en reste rien à voir.
    case 'eboulis': return [{
      couche: s.fin ? 'exterieurHaut' : 'exterieurBas',
      dessiner: (ctx, env) => dessinerEntreeEffondree(ctx, 0, 0, s.angle, { roche: s.type as Roche, graine: s.graine, largeur: s.echelle, reprise: s.fin ? 0.99 : s.part, poussiere: s.fin, temps: env.temps, climat: s.fin ? undefined : s.climat }),
    }];
    case 'pieces': return piecesATerre(s.type, s.graine);
    case 'caravane': return poser(objetsCaravane(s.type, s.graine).slice(0, 1), s.angle, 1);
    case 'branches': return poser(creerBranchesAuSol(s.graine, { reste: s.part / RAMASSAGE.bois, rayon: couronneDe(s.type), essence: s.type }), s.angle);
    // La teinte du rocher vient du nom qu'il porte dans `preparer`.
    case 'pierres': return poser(creerPierresAuSol(s.graine, { reste: s.part / RAMASSAGE.pierre, rayon: rocherDe(s).rayon, rocher: { id: `g${s.graine}`, modele: s.modele } }), s.angle);
    case 'baies': return poser(creerBaiesDeBuisson(s.graine, { reste: s.part / RAMASSAGE.fruits, rayon: couronneDe(s.type) }), s.angle);
  }
}
