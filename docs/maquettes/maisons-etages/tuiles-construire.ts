import { PX, balustrade, batir, env, lucarne } from './etages-dessin';
import { dessinerEchelle, dessinerEscalier } from './escaliers-dessin';
import { planToutFait } from './modele';
import type { PlanMaison } from './modele/plan';
import { PALETTE } from './rendu/palette';
import { rectangle } from './rendu/formes';
import { dessinerPoteau } from './rendu/maison/murs';
import { ardoises, herbe, planches } from './rendu/textures';

/** MAQUETTE SEULEMENT. L'image de chaque tuile neuve de Construire, composée avec les mêmes dessins que la maison. */
let maison: ReturnType<typeof batir> | null = null;
export function rendreTuile(v: HTMLCanvasElement, id: string): void {
  const c = v.getContext('2d')!;
  const cadrer = (metres: number, x = 0, y = 0): void => { const k = v.width / metres; c.setTransform(k, 0, 0, k, v.width / 2 - x * k, v.height / 2 - y * k); c.lineJoin = c.lineCap = 'round'; };
  const sol = (): void => planches(c, rectangle(0, 0, 9, 9), { angle: 0, teinte: PALETTE.boisDore, largeur: 0.32, longueur: 2.4, graine: 4 });
  if (id === 'lucarne') { cadrer(2.4); ardoises(c, rectangle(0, 0, 4, 4), { angle: Math.PI / 2, teinte: PALETTE.toitArdoise, graine: 2, rang: 0.2, largeur: 0.2 }); lucarne(c, 0, 0.05, false, 'ardoise', 3); return; }
  if (id === 'echelle') { cadrer(2.1); sol(); dessinerEchelle(c, 0, 0, { niveau: 2, dessous: true, dessus: true, fermee: false }); return; }
  if (id === 'escalier') { cadrer(2.9); sol(); dessinerEscalier(c, 0, 0, { forme: 'rond', double: false, niveau: 4 }); return; }
  if (id === 'balustrade') { cadrer(2.6); herbe(c, rectangle(0, 0, 4, 4), { graine: 3, teinte: PALETTE.herbe }); planches(c, rectangle(0, -0.75, 4, 1.9), { angle: 0, teinte: PALETTE.boisDore, largeur: 0.32, longueur: 2.4, graine: 4 }); balustrade(c, { x: -2, y: 0.2 }, { x: 2, y: 0.2 }, 5); dessinerPoteau(c, { x: -0.8, y: 0.2 }, 0, 0.34, PALETTE.bois, 2); dessinerPoteau(c, { x: 0.8, y: 0.2 }, 0, 0.34, PALETTE.bois, 6); return; }
  // Étage, grenier, sous-sol : la petite maison de la maquette, prise à ce niveau.
  const p = planToutFait('maison_artisan')!.maison;
  maison ??= batir({ ...p, id: 'tuile', x: 0, y: 0, angle: 0, graine: 5 } as PlanMaison, 'maison_artisan');
  const i = maison.vues.get(id === 'etage' ? 1 : id === 'grenier' ? 2 : -1)!;
  cadrer(1); c.setTransform(1, 0, 0, 1, 0, 0);
  c.fillStyle = id === 'soussol' ? '#17110f' : '#5f9a30'; c.fillRect(0, 0, v.width, v.height);
  const k = v.width / 10.4 / PX;
  c.drawImage(i.c, v.width / 2 - (4.5 - i.x) * PX * k, v.height / 2 - (2.7 - i.y) * PX * k, i.c.width * k, i.c.height * k);
  void env;
}
