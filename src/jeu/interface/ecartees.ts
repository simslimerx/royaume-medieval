import type { Alerte } from './lectures';

/**
 * Les alertes que le joueur a écartées d'un geste. À part de la partie : ce n'est qu'une façon de regarder. Écartée, une alerte se lit toujours
 * dans Royaume, Aujourd'hui ; elle ne revient que si les choses changent de cran.
 */
type Cran = Pick<Alerte, 'niveau'> & { /** Jours qu'elle annonce. */ jours?: number; /** Sans jours : ce qu'elle dit, sans ses nombres. */ dit: string };
type Ecartee = Cran & { /** Dernière fois que la simulation l'a dite (minutes de jeu). */ vue: number };

const GRAVITE = { info: 0, attention: 1, grave: 2 } as const;
/** Une cause disparue si longtemps (minutes de jeu) est oubliée : la prochaine fois sera une autre fois. Un seul repas ne suffit pas. */
const OUBLI = 24 * 60;

/** « Il reste 5 jours de nourriture : … » → 5. Le conseil, après les deux points, a ses propres jours : il ne compte qu'à défaut, et jamais pour les vivres. */
function joursDits({ id, phrase }: Pick<Alerte, 'id' | 'phrase'>): number | undefined {
  const debut = phrase.split(' : ')[0]!;
  if (/plus rien à manger/.test(debut)) return 0;
  if (/moins d’un jour/.test(debut)) return 0.5;
  const n = /(\d+)\sjours?/.exec(debut) ?? (id === 'nourriture' ? null : /(\d+)\sjours?/.exec(phrase));
  return n ? Number(n[1]) : undefined;
}
export function cranDe(a: Pick<Alerte, 'id' | 'niveau' | 'phrase' | 'cause'>): Cran {
  // Elle dit elle-même ce qui compte : le reste de sa phrase peut changer d'une heure à l'autre.
  if (a.cause !== undefined) return { niveau: a.niveau, dit: a.cause };
  const jours = joursDits(a);
  return { niveau: a.niveau, ...(jours !== undefined && { jours }), dit: jours === undefined ? a.phrase.replace(/\d+/g, '#') : '' };
}
/** De combien les jours doivent baisser pour que cela compte : 20 → 13, 5 → 3, puis un par un. */
const pas = (jours: number): number => (jours <= 1 ? 0.5 : jours <= 3 ? 1 : Math.max(2, Math.ceil(jours / 3)));
/** Les choses ont-elles empiré, ou pris une autre cause, depuis qu'on l'a écartée ? */
export function aChange(avant: Cran, apres: Cran): boolean {
  if (GRAVITE[apres.niveau] !== GRAVITE[avant.niveau]) return GRAVITE[apres.niveau] > GRAVITE[avant.niveau];
  if (avant.jours === undefined || apres.jours === undefined) return avant.jours !== apres.jours || avant.dit !== apres.dit;
  return apres.jours <= avant.jours - pas(avant.jours);
}

export class Ecartees {
  private readonly l = new Map<string, Ecartee>();

  /** `garder` : appelé quand il y a quelque chose à retenir d'une visite à l'autre. */
  constructor(lues: unknown = [], private readonly garder: (l: readonly (readonly [string, Ecartee])[]) => void = () => {}) {
    // Ce qui ne se relit pas s'oublie, sans rien dire.
    for (const x of Array.isArray(lues) ? lues : []) {
      const [id, e] = Array.isArray(x) ? (x as [unknown, Partial<Ecartee> | null | undefined]) : [];
      if (typeof id === 'string' && e && Object.hasOwn(GRAVITE, String(e.niveau)) && typeof e.dit === 'string' && Number.isFinite(e.vue) && (e.jours === undefined || Number.isFinite(e.jours))) this.l.set(id, { niveau: e.niveau!, dit: e.dit, vue: e.vue!, ...(e.jours !== undefined && { jours: e.jours }) });
    }
  }
  ecarter(a: Alerte, maintenant: number): void {
    this.l.set(a.id, { ...cranDe(a), vue: maintenant });
    this.noter();
  }
  /** La montrer de nouveau. */
  rappeler(id: string): void {
    if (this.l.delete(id)) this.noter();
  }
  a(id: string): boolean {
    return this.l.has(id);
  }
  /** Les alertes du moment : celles qui ont changé de cran reviennent, celles qui ont disparu pour de bon s'oublient. */
  suivre(liste: readonly Alerte[], maintenant: number): void {
    if (!this.l.size) return;
    let change = false;
    for (const [id, e] of this.l) {
      const a = liste.find((x) => x.id === id);
      if (!a) {
        if (maintenant - e.vue > OUBLI) change = this.l.delete(id);
        continue;
      }
      const c = cranDe(a);
      if (aChange(e, c)) {
        change = this.l.delete(id);
        continue;
      }
      // Les choses vont mieux : c'est de là que l'on comptera.
      const mieux = GRAVITE[c.niveau] < GRAVITE[e.niveau] || (c.jours !== undefined && e.jours !== undefined && c.jours >= e.jours + pas(e.jours));
      if (mieux || maintenant - e.vue > OUBLI / 4) change = true;
      this.l.set(id, mieux ? { ...c, vue: maintenant } : { ...e, vue: maintenant });
    }
    if (change) this.noter();
  }
  private noter(): void {
    this.garder([...this.l]);
  }
}

const CLE = 'royaume-alertes-ecartees';
/** Assez pour tous les pays ; les plus anciens s'effacent. */
const MAX = 12;
function lireTout(): [string, unknown][] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(CLE) ?? '[]');
    return Array.isArray(v) ? v.filter((x): x is [string, unknown] => Array.isArray(x) && typeof x[0] === 'string') : [];
  } catch {
    return [];
  }
}
/** Celles de ce pays, retenues d'une visite à l'autre. */
export const ecarteesDe = (pays: string): Ecartees => new Ecartees(lireTout().find(([k]) => k === pays)?.[1], (l) => {
  try {
    localStorage.setItem(CLE, JSON.stringify([...(l.length ? [[pays, l]] : []), ...lireTout().filter(([k]) => k !== pays)].slice(0, MAX)));
  } catch {
    // Sans stockage, elles se retiennent le temps de la visite.
  }
});
