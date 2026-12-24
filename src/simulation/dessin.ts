import type { IdMetier } from '../donnees/metiers';
import type { IdRessource } from '../donnees/ressources';
import { DUREE_JOUR_S, type EtatJeu } from '../jeu/contrat';
import { poseMonde } from '../modele';
import { graineTexte } from '../rendu/alea';
import type { Vec } from '../rendu/contrat';
// Types et durées seulement : la simulation ne dessine rien.
import type { Personne as Apparence } from '../rendu/personnages/apparence';
import type { OptionsPersonne } from '../rendu/personnages/dessin';
import { POSES, type Pose as PoseDessin } from '../rendu/personnages/poses';
import type { Objet, Role } from '../rendu/personnages/roles';
import type { Contenu, GenreTravail, Personne } from './contrat';
import { FOULE } from './donnees/besoins';
import { type Grille, coutEn, ecartAuMur } from './grille';
import { type Monde, entrees, froideur } from './monde';

/** De la simulation au dessin : qui dessiner, dans quelle pose, à quel moment du geste (`dessinerPersonne`, `src/rendu/personnages`). */

const ROLES: Readonly<Partial<Record<IdMetier, Role>>> = {
  paysan: 'paysan', eleveur: 'berger', pecheur: 'pecheur', bucheron: 'bucheron', jardinier: 'laboureur', apiculteur: 'apiculteur', carrier: 'carrier', meunier: 'meunier', boulanger: 'boulanger', tanneur: 'tanneur',
  cirier: 'cirier', mineur: 'mineur', vigneron: 'vigneron', potier: 'potier', tisserand: 'tisserande', tailleur: 'tailleur', menuisier: 'charpentier', charpentier: 'charpentier', macon: 'macon',
  tailleur_pierre: 'tailleur_pierre', forgeron: 'forgeron', verrier: 'verrier', copiste: 'scribe', orfevre: 'orfevre',
};
const GESTES: Readonly<Record<GenreTravail, PoseDessin>> = {
  abattre: 'bucheronner', arracher_souche: 'becher', enlever_rocher: 'piocher', deplacer_rocher: 'pousser', debroussailler: 'faucher', glaner: 'cueillir', becher: 'becher', semer: 'semer', desherber: 'cueillir', recolter: 'faucher', cueillir: 'cueillir',
  ranger: 'debout', garnir_feu: 'debout', apporter_graines: 'debout', apporter_materiaux: 'debout', batir: 'marteler', poser: 'pousser', fabriquer_outil: 'scier',
};
const OBJETS: Readonly<Partial<Record<IdRessource, Objet>>> = {
  bois: 'fagot', planches: 'planche', pierre: 'pierre', pierre_taillee: 'pierre', paille: 'gerbe', ble: 'gerbe', fourrage: 'gerbe', osier: 'fagot', legumes: 'panier', fruits: 'panier', graines_plants: 'semence', pain: 'pains', farine: 'sac', riz: 'sac',
  argile: 'seau', sable: 'seau', lait: 'seau', poisson: 'poissons', peaux: 'peau', tuiles: 'tuiles', tissu: 'rouleaux', biere: 'tonneau', vin: 'tonneau',
};
/** Ce que l'on voit dans les bras : la plus grosse part de la charge. */
export function objetPorte(c: Contenu): Objet | null {
  const plus = entrees(c).sort((a, b) => b[1] - a[1])[0];
  return plus ? (OBJETS[plus[0]] ?? 'ballot') : null;
}

const connues = new Map<string, Apparence>();
/** La même personne garde le même objet : le dessin s'en sert pour retrouver son apparence. */
export function apparence(p: Personne): Apparence {
  const role: Role = p.visite ? 'messager' : (ROLES[p.vocation] ?? 'manoeuvre');
  const cle = `${p.id}/${role}/${p.statut}`;
  let a = connues.get(cle);
  if (!a) connues.set(cle, (a = { graine: graineTexte(p.id), role, ...(p.statut === 'joueur' && { joueur: true }) }));
  return a;
}

/** Le geste du moment. `enMarche` : elle avance vraiment. */
export function poseDe(p: Personne, travail: GenreTravail | undefined, enMarche: boolean, froid: number): PoseDessin {
  if (enMarche && p.aDeux) return 'porter_a_deux';
  if (enMarche) return entrees(p.porte).length ? 'porter' : p.sante < 0.3 || p.besoins.repos > 0.85 ? 'fatigue' : 'marcher';
  const a = p.activite;
  if (a.etape !== 'faire') return (p.file ?? 0) > 0 ? 'attendre' : 'debout';
  switch (a.genre) {
    case 'travailler': return travail ? GESTES[travail] : 'debout';
    case 'porter': return 'pousser';
    case 'manger': return 'manger_debout';
    case 'dormir': return a.meubleId && !a.meubleId.startsWith('objet') ? 'dormir_lit' : 'dormir';
    case 'se_chauffer': return 'chauffer';
    case 'souffler': return 'assis_sol';
    default: return p.besoins.froid > 0.6 && froid > 0.3 ? 'grelotter' : p.passage ? 'ouvrir_porte' : 'attendre';
  }
}
/** Options toutes prêtes pour `dessinerPersonne(ctx, personne, options)`. */
export function optionsDe(etat: EtatJeu, m: Monde, p: Personne, pose: PoseDessin, ou: Vec, angle: number, avance: number): OptionsPersonne {
  const fiche = POSES[pose];
  // En marche, la phase suit les mètres parcourus : les pieds ne glissent pas. Sinon, elle suit les secondes de jeu à ×1.
  const secondes = (((etat.horloge.jour ?? 0) % 7) * 24 + etat.horloge.heure) * (DUREE_JOUR_S / 24) + (graineTexte(p.id) % 97) / 10;
  const phase = fiche.avance && avance >= 0 ? (((p.metres ?? 0) + avance) / (fiche.avance * ECHELLE)) % 1 : (secondes / fiche.duree) % 1;
  let [x, y, a] = [ou.x, ou.y, angle];
  const lit = pose === 'dormir_lit' ? etat.meubles.find((f) => f.id === p.activite.meubleId) : undefined;
  if (lit) ({ x, y, angle: a } = poseMonde(etat, lit));
  return { x, y, angle: a, pose, phase, ...(pose === 'porter' && { objetPorte: objetPorte(p.porte) }), ...(froideur(m) > 0.3 && { hiver: true }), nuit: etat.horloge.heure < 6 || etat.horloge.heure >= 20 ? 1 : 0 };
}
/** `GRANDEUR` du dessin des personnages : elles sont peintes un quart plus grandes que nature, leurs pas aussi. */
const ECHELLE = 1.25;

/** Regard et corps : vers un point un peu plus loin sur le chemin. Le demi-tour se prend donc en douceur, avant l'angle. */
export function regard(ou: Vec, reste: readonly Vec[], devant = 0.9): number | null {
  let p = ou;
  let d = devant;
  for (const q of reste) {
    const l = Math.hypot(q.x - p.x, q.y - p.y);
    if (l >= d) {
      p = { x: p.x + ((q.x - p.x) * d) / l, y: p.y + ((q.y - p.y) * d) / l };
      d = 0;
      break;
    }
    [d, p] = [d - l, q];
  }
  return Math.hypot(p.x - ou.x, p.y - ou.y) < 1e-3 ? null : Math.atan2(p.y - ou.y, p.x - ou.x);
}
/** On se croise en tenant sa droite. Rien qu'à l'affichage : l'écart naît et disparaît en douceur, et s'efface près d'un mur ou d'une porte. */
export function croiser(g: Grille, gens: readonly { ou: Vec; angle: number | null }[], i: number): Vec {
  const { ou, angle } = gens[i]!;
  if (angle === null) return ou;
  let force = 0;
  for (const [k, q] of gens.entries()) {
    if (k === i) continue;
    const d = Math.hypot(q.ou.x - ou.x, q.ou.y - ou.y);
    if (d < FOULE.distance) force = Math.max(force, 1 - d / FOULE.distance);
  }
  if (!force) return ou;
  const e = FOULE.ecart * Math.min(1, force * 1.6) * Math.max(0, Math.min(1, (ecartAuMur(g, ou) - 0.35) / 0.4));
  const p = { x: ou.x - Math.sin(angle) * e, y: ou.y + Math.cos(angle) * e };
  return coutEn(g, p) ? p : ou;
}
