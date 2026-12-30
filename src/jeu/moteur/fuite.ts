import type { AnimalSauvage } from '../../carte/contrat';
import type { FicheAnimal } from '../../donnees/nature';
import type { Vec } from '../../rendu/contrat';
import type { PositionAnimal } from '../../rendu/nature';

/**
 * Les bêtes sauvages ont peur des gens : la tête se lève à une vingtaine de mètres, et à moins de douze le groupe détale (les oiseaux s'envolent), pour revenir doucement une
 * fois le calme retrouvé. Pour l'image seulement : les règles n'en savent rien. Rien n'est calculé hors de l'écran.
 */
export const FUITE = { alerte: 20, peur: 12, loin: 24, vol: 38, laisse: 46, calme: 14, vitesse: 7.5, envol: 11 };
interface Peur {
  /** Écart avec la promenade tranquille : d'où il part, où il va, en m. */
  de: Vec;
  vers: Vec;
  debut: number;
  duree: number;
  /** Retour au calme : la lente marche qui ramène l'écart à zéro. */
  retour: boolean;
  /** Dernière fois que quelqu'un était près. */
  vu: number;
}
interface Groupe { peur: Peur | null; tete: number; vu: number }
export interface Passager { id: string; x: number; y: number }
export interface ContexteFuite {
  /** Ceux que l'on voit, chasseurs à l'affût ôtés pour le groupe qu'ils guettent. */
  gens: (groupe: string) => readonly Passager[];
  /** Une bête peut-elle se tenir là ? Ni eau, ni montagne. */
  sol: (x: number, y: number) => boolean;
  /** Un coup vient de partir là : tout ce qui est autour s'en va. */
  tir: Vec | null;
}
const doux = (u: number): number => u * u * (3 - 2 * u);
const TOURS = [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.2, -2.2] as const;

export class Fuites {
  private readonly groupes = new Map<string, Groupe>();
  private menage = 0;

  /** Ce groupe est-il parti de chez lui ? */
  ailleurs(id: string): boolean {
    return !!this.groupes.get(id)?.peur;
  }
  ecartDe(id: string, t: number): Vec {
    return this.ecart(this.groupes.get(id)?.peur ?? null, t);
  }
  private ecart(p: Peur | null, t: number): Vec {
    if (!p) return { x: 0, y: 0 };
    const u = doux(Math.max(0, Math.min(1, (t - p.debut) / p.duree)));
    return { x: p.de.x + (p.vers.x - p.de.x) * u, y: p.de.y + (p.vers.y - p.de.y) * u };
  }
  /** Où le groupe entier tient à pied sec, le plus loin possible de qui l'effraie. */
  private asile(a: AnimalSauvage, ici: Vec, fuite: number, oiseau: boolean, sol: ContexteFuite['sol']): Vec | null {
    const r = Math.min(8, a.domaine * 0.8);
    const tient = (e: Vec): boolean => [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].every(([x, y]) => sol(a.x + e.x + x!, a.y + e.y + y!));
    for (const d of oiseau ? [FUITE.vol, 26, 16] : [FUITE.loin, 16, 9]) for (const k of TOURS) {
      const [c, s] = [Math.cos(fuite + k), Math.sin(fuite + k)];
      const e = { x: ici.x + c * d, y: ici.y + s * d };
      if (Math.hypot(e.x, e.y) > FUITE.laisse || !tient(e)) continue;
      // Un oiseau passe par-dessus tout ; les autres, jamais dans l'eau.
      if (!oiseau) { let libre = true; for (let q = 3; q < d && libre; q += 3) libre = tient({ x: ici.x + c * q, y: ici.y + s * q }); if (!libre) continue; }
      return e;
    }
    return null;
  }

  /** Ceux qui sont assez près du groupe pour que l'on regarde de plus près. */
  private pres(a: AnimalSauvage, c: ContexteFuite): readonly Passager[] {
    const portee = a.domaine + FUITE.laisse + FUITE.alerte;
    return c.gens(a.id).filter((p) => Math.abs(p.x - a.x) < portee && Math.abs(p.y - a.y) < portee);
  }
  private tirPres(a: AnimalSauvage, c: ContexteFuite): Vec | null {
    return c.tir && Math.hypot(c.tir.x - a.x, c.tir.y - a.y) < 45 ? c.tir : null;
  }
  /** Personne près de lui et rien en cours : `suivre` n'y changerait rien. */
  tranquille(a: AnimalSauvage, c: ContexteFuite): boolean {
    return !this.groupes.has(a.id) && !this.tirPres(a, c) && !this.pres(a, c).length;
  }

  /** Un pas pour ce groupe, puis la place de chacun : la promenade, l'écart en plus. `null` : personne n'a peur, rien à changer. */
  suivre(a: AnimalSauvage, f: FicheAnimal, promenade: readonly PositionAnimal[], t: number, c: ContexteFuite): readonly PositionAnimal[] | null {
    let g = this.groupes.get(a.id);
    const gens = this.pres(a, c);
    const tir = this.tirPres(a, c);
    if (!g && !gens.length && !tir) return null;
    if (!g) this.groupes.set(a.id, (g = { peur: null, tete: 0, vu: t }));
    const oiseau = f.longueur < 0.9 && f.hauteur <= 0.3 && f.allure !== 'bondissant' && f.allure !== 'poisson';
    let ecart = this.ecart(g.peur, t);
    let pres: Passager | Vec | null = tir;
    let proche = tir ? 0 : Infinity;
    if (!tir) for (const p of gens) for (const q of promenade) { const d = Math.hypot(q.x + ecart.x - p.x, q.y + ecart.y - p.y); if (d < proche) [proche, pres] = [d, p]; }
    const pas = Math.min(1, Math.max(0, t - g.vu));
    g.vu = t;
    g.tete = Math.max(0, Math.min(1, g.tete + (proche < FUITE.alerte ? 3 : -0.4) * pas));
    const p = g.peur;
    if (p && proche < FUITE.alerte) p.vu = t;
    if (pres && proche < FUITE.peur && (!p || p.retour || t > p.debut + p.duree + 0.4)) {
      const milieu = { x: promenade.reduce((s, q) => s + q.x, 0) / promenade.length + ecart.x, y: promenade.reduce((s, q) => s + q.y, 0) / promenade.length + ecart.y };
      const vers = this.asile(a, ecart, Math.atan2(milieu.y - pres.y, milieu.x - pres.x), oiseau, c.sol);
      if (vers) g.peur = { de: ecart, vers, debut: t, duree: Math.max(1.2, (1.5 * Math.hypot(vers.x - ecart.x, vers.y - ecart.y)) / (oiseau ? FUITE.envol : FUITE.vitesse)), retour: false, vu: t };
    } else if (p && !p.retour && t > p.debut + p.duree && t - p.vu > FUITE.calme) {
      const l = Math.hypot(p.vers.x, p.vers.y);
      g.peur = { de: p.vers, vers: { x: 0, y: 0 }, debut: t, duree: Math.max(2, (1.5 * l) / (oiseau ? FUITE.envol * 0.6 : Math.max(0.8, f.vitesse) * 1.3)), retour: true, vu: t };
    } else if (p?.retour && t > p.debut + p.duree) g.peur = null;
    const q = g.peur;
    if (!q && g.tete <= 0) { this.groupes.delete(a.id); return null; }
    ecart = this.ecart(q, t);
    const u = q ? (t - q.debut) / q.duree : 1;
    const bouge = q !== null && u < 1;
    const course = q ? Math.hypot(q.vers.x - q.de.x, q.vers.y - q.de.y) : 0;
    // Vitesse de l'écart, en m/s : en cloche, nulle au départ et à l'arrivée.
    const allure = bouge ? (6 * u * (1 - u) * course) / q!.duree : 0;
    const cap = q ? Math.atan2(q.vers.y - q.de.y, q.vers.x - q.de.x) : 0;
    return promenade.map((x, i) => {
      const part = Math.min(1, allure / 1.2);
      const vole = oiseau && bouge ? Math.min(1, u * 6, (1 - u) * 6) : 0;
      const tourne = cap - x.angle;
      const angle = x.angle + part * (tourne - Math.round(tourne / (2 * Math.PI)) * 2 * Math.PI);
      const phase = x.pose.phase + (doux(Math.max(0, Math.min(1, u))) * course) / (f.foulee * (q?.retour ? 1 : 1.9));
      const bond = f.allure === 'bondissant' && bouge ? 0.2 * part * Math.abs(Math.sin(Math.PI * phase)) : 0;
      return {
        x: x.x + ecart.x, y: x.y + ecart.y, angle,
        pose: { ...x.pose, broute: x.pose.broute * (1 - g!.tete) * (1 - part), marche: Math.max(x.pose.marche, part) * (1 - vole), phase: bouge ? phase : x.pose.phase, vol: Math.max(x.pose.vol, vole), altitude: Math.max(x.pose.altitude, bond, vole * (1.6 + 0.35 * (i % 3))), t: x.pose.t },
      };
    });
  }
  /** Oublie ceux que l'on ne voit plus depuis longtemps : ils ont eu le temps de rentrer. */
  oublierLesAbsents(t: number): void {
    if (t - this.menage < 5 && t >= this.menage) return;
    this.menage = t;
    for (const [id, g] of this.groupes) if (t - g.vu > 40 || t < g.vu) this.groupes.delete(id);
  }
}
