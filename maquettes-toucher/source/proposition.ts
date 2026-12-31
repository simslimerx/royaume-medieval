/**
 * Ce que change la proposition, posé par-dessus le vrai jeu : les trois versions et les réponses aux questions.
 * Rien d'autre ne bouge ; dans le jeu, ce serait quelques lignes de `session.ts` (voir DECISIONS-TOUCHER.md).
 */
import { actionsNature } from '../../src/jeu/interface/actions';
import type { CibleAgir } from '../../src/jeu/interface/fiches';
import { aPlat, meubleSous } from '../../src/jeu/interface/outils/emprise';
import type { Session } from '../../src/jeu/interface/session';
import type { MoteurJeu } from '../../src/jeu/moteur';
import { type CibleNature, quoiSous } from '../../src/modele';

export interface Reglages {
  version: 'A' | 'B' | 'C';
  /** Quelque chose en main, ou un tracé en cours. */
  main: 'pose' | 'menu';
  /** Arbres et rochers sauvages hors de sa terre. */
  nature: 'pareil' | 'avant';
  herbe: 'agir' | 'reste';
  /** Quelqu'un debout sur un chemin, dans un champ ou dans une maison ouverte : qui répond ? */
  sol: 'personne' | 'dessous';
}
type P = { x: number; y: number };
/** Ce que `session.ts` garde pour lui. */
interface Dedans {
  batiEn(p: P): unknown;
  natureEn(p: P, portee?: number): CibleNature | null;
  solEn(p: P): unknown;
  maquetteB?: boolean;
}
type Quelquun = { famille: string } | { cible: CibleAgir };
/** Doigt autour d'une bête (px). */
const DOIGT = 20;

export function proposer(s: Session, moteur: MoteurJeu, r: Reglages): { oublier(): void } {
  const d = s as unknown as Dedans;
  // La petite carte d'une famille et « Ce que je fais » savent se montrer aussi en Construire (`construire.mjs`).
  Object.defineProperty(s, 'maquetteB', { get: () => r.version === 'B' });
  let ditC = false;

  const troupeau = (p: P): CibleAgir | null => {
    const l = (moteur as unknown as { monde?: { animaux: { individus: Map<string, { ou: P; case: number; bete: { longueur: number } }> } } }).monde?.animaux.individus;
    for (const [k, i] of l ?? []) if (k.startsWith('troupeau/') && i.case >= 0 && Math.hypot(i.ou.x - p.x, i.ou.y - p.y) < Math.max(s.camera.metres(DOIGT), i.bete.longueur * 0.6)) return { enclosId: k.slice('troupeau/'.length).split('/')[0]! };
    return null;
  };
  /** Une personne ou une bête sous le doigt. Un meuble ou un objet touché en plein garde son petit menu de Construire. */
  function quelquun(p: P): Quelquun | null {
    const { etat } = s.partie;
    const toitsOuverts = s.toitsOuverts();
    const m = meubleSous(etat, p, { tolerance: 0, toitsOuverts });
    if ((m && !aPlat(etat.meubles.find((x) => x.id === m.meubleId)?.type ?? '')) || quoiSous(etat, p, { tolerance: 0, genres: ['exterieur'], toitsOuverts }).length) return null;
    const c = s.recolte.sous(p, 12);
    if (c && ('personneId' in c || 'beteId' in c || 'gibierId' in c)) return { cible: c };
    const f = s.familles.passantSous(p)?.famille;
    if (f) return { famille: f };
    const t = troupeau(p);
    return t && { cible: t };
  }
  const montrer = (q: Quelquun, p: P, ecran: P): void => {
    s.ancre = p;
    if ('famille' in q) s.familles.ouvrir(q.famille);
    else s.recolte.derouler(q.cible, p, ecran, false, false);
  };
  /** Ce qui n'était pas bâti s'en va : le jeu le dit déjà pour un tracé ; ici, aussi pour un objet en main. */
  const enAgir = (): void => {
    const enMain = !!s.main && !s.partie.enTrace;
    // Jamais perdu sans le dire : la phrase reste devant le menu, le temps de la lire.
    if (enMain || s.partie.enTrace) {
      const jeu = document.querySelector('#jeu')!;
      jeu.classList.add('maquette-dit');
      setTimeout(() => jeu.classList.remove('maquette-dit'), 6000);
    }
    s.changerOutil('agir');
    if (enMain) s.avis('Ce que tu tenais n’est pas posé : rouvre Construire pour le reprendre.', 'info', true);
  };
  function ouvrir(q: Quelquun, p: P, ecran: P): void {
    if (r.version === 'A') {
      enAgir();
      return montrer(q, p, ecran);
    }
    // B : par-dessus, sans quitter Construire ; le tiroir reste là.
    const { tiroir } = s;
    s.selection.choisir(null);
    s.nature = null;
    montrer(q, p, ecran);
    s.tiroir = tiroir;
    s.version++;
  }
  const dessous = (p: P): boolean => !!d.batiEn(p) || !!d.solEn(p) || !!s.recolte.champSous(p);

  const brut = s.toucher.bind(s);
  s.toucher = (ecran, o) => {
    if (s.visite || s.ecriture || s.tiroir === 'menu') return brut(ecran, o);
    const p = s.camera.versMonde(ecran);
    // B : un menu est ouvert par-dessus Construire ; toucher à côté le referme, et rien d'autre.
    if (s.roulette.ouverte || s.familles.carte || s.maFamille.carte !== null || s.fileOuverte) {
      s.nouvelleAction();
      s.roulette.fermer();
      s.familles.fermer();
      s.maFamille.fermer();
      s.montrerFile(false);
      return;
    }
    const q = quelquun(p);
    if (s.main || s.outil === 'terrain' || s.construire.retouche) {
      if (q && r.main === 'menu' && r.version !== 'C') return ouvrir(q, p, ecran);
      return brut(ecran, o);
    }
    if (q && (r.version === 'C' || r.sol === 'personne' || !dessous(p))) {
      if (r.version !== 'C') { s.nouvelleAction(); return ouvrir(q, p, ecran); }
      if (dessous(p)) brut(ecran, o);
      if (!ditC) s.avis('En Construire, les gens et les bêtes ne répondent pas. Touche Agir, en bas, pour leur parler.', 'info', true);
      ditC = true;
      return;
    }
    // Un tas posé à terre n'est pas non plus « de Construire » : la même règle que l'arbre du dehors.
    const tas = s.recolte.tasSous(p);
    if (r.nature === 'pareil' && tas && r.version !== 'C' && !dessous(p)) { s.nouvelleAction(); return ouvrir({ cible: { tasId: tas.tasId } }, p, ecran); }
    const n = d.natureEn(p);
    if (r.nature === 'pareil' && n?.genre === 'sauvage' && !actionsNature(s, n).length && !dessous(p) && !s.recolte.repere(ecran, true)) {
      s.nouvelleAction();
      if (r.version !== 'C') return ouvrir({ cible: { sauvageId: n.sauvageId } }, p, ecran);
      return s.avis('C’est hors de ta terre. Touche Agir, en bas, pour savoir quoi en faire.', 'info', true);
    }
    if (r.herbe === 'reste') {
      const { quitterConstruire } = s;
      s.quitterConstruire = () => { s.version++; };
      try { return brut(ecran, o); } finally { s.quitterConstruire = quitterConstruire; }
    }
    return brut(ecran, o);
  };

  // B : choisir une vraie action, c'est passer en Agir ; lire ou se raviser, non. Un tracé en cours : le jeu refuse déjà l'ordre et le dit.
  const { roulette } = s;
  const lancer = roulette.lancer.bind(roulette);
  roulette.lancer = (id = roulette.visee?.id) => {
    const c = roulette.tous.find((x) => x.id === id);
    if (!s.visite && !s.partie.enTrace && c && (c.sorte === 'proposee' || c.sorte === 'demandee') && !c.vers && !id?.startsWith('+')) {
      const ancre = (roulette as unknown as { ancre: P }).ancre;
      enAgir();
      roulette.ouvrir(ancre, false, false);
    }
    return lancer(id);
  };
  return { oublier: () => { ditC = false; } };
}
