import { type Peintre } from '../../../catalogue/peintre';
import { PLANS, type PlanTout, batis, contoursPlan, etatInitial, poserPlan, versMonde } from '../../../modele';
import { envPourHeure } from '../../../rendu/env';
import { boite } from '../../../rendu/formes';
import { rendreScene } from '../../../rendu/pipeline';
import { sceneReference } from '../../moteur/scene';
import { bouton, h } from '../dom';
import { indiquerSuite } from '../defilement';
import { peindreOuNeutre } from '../incidents';
import { icone } from '../icones';
import { peindreMursLibres } from '../mursLibres';
import type { Session } from '../session';
import { carte } from './etagere';
import type { Contenu } from './contenus';

/** Vue du dessus, toit ouvert, d'une maison toute faite. */
function dessinerPlan(c: HTMLCanvasElement, plan: PlanTout): void {
  const r = poserPlan(etatInitial(5), plan, { x: 10, y: 10 });
  if (!r.ok) throw new Error(r.raison);
  const b = boite([...contoursPlan(plan, { x: 10, y: 10 }).flat(), ...batis(r.etat).flatMap((m) => (m.coins ?? []).map((c) => versMonde(m, c)))]);
  const echelle = Math.min(c.width / (b.x1 - b.x0 + 1.4), c.height / (b.y1 - b.y0 + 1.4));
  rendreScene(c.getContext('2d')!, sceneReference(r.etat, () => 0), envPourHeure(13, { pxParM: echelle }), {
    cx: (b.x0 + b.x1) / 2, cy: (b.y0 + b.y1) / 2, echelle, px: 0, py: 0, largeur: c.width, hauteur: c.height,
  });
  const g = c.getContext('2d')!;
  g.setTransform(1, 0, 0, 1, 0, 0);
  peindreMursLibres(g, r.etat.enceintes, { versEcran: (p) => ({ x: (p.x - (b.x0 + b.x1) / 2) * echelle + c.width / 2, y: (p.y - (b.y0 + b.y1) / 2) * echelle + c.height / 2 }), echelle, nuit: 0 });
}

export function tiroirPlans(s: Session, peintre: Peintre, o: { tirer(ev: PointerEvent, depart: { x: number; y: number }): void; supprimer(plan: PlanTout): void }): Contenu {
  const corps = h('div', 'etagere plans');
  indiquerSuite(corps);
  const faites = new Map<PlanTout, HTMLElement>();
  const faire = (plan: PlanTout, perso: boolean): HTMLElement => {
    const deja = faites.get(plan);
    if (deja) return deja;
    const c = h('canvas', 'vignette');
    peintre.poser(c, (canevas) => peindreOuNeutre(canevas, plan.nom, () => dessinerPlan(canevas, plan)), { nom: plan.nom });
    const { element } = carte({
      cle: plan.id, nom: plan.nom, sous: perso ? 'Mon plan' : `${plan.maison.pieces.length} pièce${plan.maison.pieces.length > 1 ? 's' : ''}`, dessin: c,
      choisir: () => {
        s.prendre({ genre: 'plan', plan });
        s.ouvrir(null);
      },
      tirer: (ev, d) => {
        s.prendre({ genre: 'plan', plan });
        o.tirer(ev, d);
      },
    });
    const enlever = perso && bouton('enlever', () => o.supprimer(plan), icone('supprimer'));
    if (enlever) enlever.setAttribute('aria-label', `Supprimer le plan ${plan.nom}`);
    const bloc = h('div', 'plan', element, enlever || null);
    faites.set(plan, bloc);
    return bloc;
  };
  let montres: unknown = null;
  return {
    titre: 'Plans tout faits',
    corps,
    rafraichir() {
      if (montres === s.partie.plans) return;
      montres = s.partie.plans;
      corps.replaceChildren(...s.partie.plans.map((p) => faire(p, true)), ...PLANS.map((p) => faire(p, false)));
    },
  };
}
