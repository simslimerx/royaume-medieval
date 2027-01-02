import { expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import { ajouter, logis, monter } from '../../src/jeu/banc/etages';
import * as M from '../../src/modele';
import { rendreOutils } from '../../src/modele/balcon-pose';
import { changerBalustrade } from '../../src/modele/balustrade';
import * as C from '../../src/modele/chantier-etages';
import { brancher } from './joueur';
brancher();
const canon = (v: unknown): string => JSON.stringify(v, (_k, x) => (typeof x === 'number' ? Math.round(x * 1e6) / 1e6 + 0 : x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x as object).filter(([, y]) => y !== undefined).sort(([a], [b]) => (a < b ? -1 : 1))) : x));
/** Des gestes au hasard à tous les niveaux (toujours les mêmes, d'une fois à l'autre) : après chacun, la partie se relit sans une réparation, et rien n'est dans le vide. Pour chercher : plus de `PARTIES`. */
it('des gestes au hasard sur des maisons à étages : rien dans le vide, rien à réparer', { timeout: 120_000 }, () => {
  const vus = new Map<string, string>();
  let acceptes = 0;
  const nus = [logis({ galerie: true }), logis({ l: 7 }), logis({ l: 9, galerie: true })].map((L) => {
    let e = L.e;
    const p = [[12, 0], [17, 0], [17, 6], [12, 6]] as const;
    p.forEach((a, i) => { const b = p[(i + 1) % 4]!; const q = M.poserMur(e, { x: L.o.x + a[0], y: L.o.y + a[1] }, { x: L.o.x + b[0], y: L.o.y + b[1] }); if (q.ok) e = q.etat; });
    const q = C.ajouterNiveau(e, M.pieceSous(e, { x: L.o.x + 14, y: L.o.y + 3 })!.maison.id, 1);
    return { ...L, e: q.ok ? q.etat as EtatJeu : e };
  });
  const depart = nus.flatMap((L) => {
    const co = monter(L, { richesse: 3, point: { x: L.o.x + 2, y: L.o.y + 2 }, mene: 'etage' });
    const gr = monter(L, { richesse: 3, point: { x: L.o.x + 2, y: L.o.y + 2 }, mene: 'grenier' });
    return [L, co, gr, ajouter(L, 1), ajouter(ajouter(L, 1), M.GRENIER), ajouter(L, M.GRENIER), ajouter(ajouter(L, 1), 2)];
  });
  const PARTIES = 150;
  for (let g = 0; g < PARTIES; g++) {
    let s = g * 7919 + 13;
    const r = (): number => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
    const ent = (a: number, b: number): number => a + Math.floor(r() * (b - a + 1));
    const L = depart[g % depart.length]!;
    let e: EtatJeu = L.e;
    const { x, y } = L.o;
    const journal: string[] = [];
    const pt = (): { x: number; y: number } => (r() < 0.4 ? { x: x + ent(0, 18) / 2, y: y + ent(11, 19) / 2 } : { x: x + ent(-3, 24) / 2, y: y + ent(-2, 20) / 2 });
    const mai = (): M.PlanMaison => { const l = e.maisons.filter((h) => Math.abs(h.x - x) < 25 && Math.abs(h.y - y) < 25); return l[ent(0, l.length - 1)] ?? e.maisons[0]!; };
    const niv = (): number => [0, 1, 1, 1, 2, 3][ent(0, 5)]!;
    for (let k = 0; k < 40; k++) {
      if (!e.maisons.length) break;
      const n = niv();
      const outil = (f: (v: EtatJeu) => M.ResultatDetaille): M.ResultatDetaille => { if (!n) return f(e); const a = f(C.vueOutils(e, n)); return a.ok ? rendreOutils(e, n as M.Niveau, a.etat as EtatJeu) : a; };
      const h = mai();
      const o = [0, 1, 2, 3, 4, 4, 4, 5, 6, 6, 7, 8, 9, 10, 10, 11, 12, 13, 13, 14, 15, 15][ent(0, 21)]!;
      let nom = '', res: M.ResultatDetaille | null = null;
      try {
        if (o <= 1) { const [a, b] = [pt(), pt()]; const q = r() < 0.7 ? { x: b.x, y: a.y } : b; nom = `mur n${n} ${JSON.stringify([a, q])}`; res = outil((v) => M.poserMur(v, a, q, r() < 0.3 ? { genre: 'poteaux' } : {})); }
        else if (o === 2) { const p = M.planDuNiveau(h, n) ; const m = p?.murs?.[ent(0, (p.murs?.length ?? 1) - 1)]; if (m) { nom = `otermur n${n} ${m.id}`; res = outil((v) => M.supprimerMur(v, h.id, m.id)); } }
        else if (o <= 5) { const [a, w, t] = [pt(), ent(2, 16), ent(2, 10)]; nom = `peindre n${n} ${JSON.stringify(a)} ${w}x${t}`; const c = Array.from({ length: w * t }, (_, i) => ({ x: Math.round(a.x * 2) + (i % w), y: Math.round(a.y * 2) + Math.floor(i / w) })); if (n) res = outil((v) => (o === 5 && r() < 0.5 ? M.gommerSol(v, c) : M.peindreSol(v, c, 'bois'))); }
        else if (o <= 7) { const a = pt(); nom = `coffre n${n} ${JSON.stringify(a)}`; res = outil((v) => M.poserMeuble(v, { type: 'coffre', point: a, angle: 0 })); }
        else if (o <= 9) { const a = pt(); const q = { forme: (['echelle', 'droit', 'rond'] as const)[ent(0, 2)]!, richesse: 3, point: a, mene: (['etage', 'grenier'] as const)[ent(0, 1)]! }; nom = `escalier n${n} ${JSON.stringify(q)}`; res = C.poserLiaison(e, n, q); }
        else if (o <= 11) { const c = h.etages?.find((z) => z.commence === 'etage'); if (c) { nom = `commeEnBas ${h.id} ${c.n}`; res = C.commeEnBas(e, h.id, c.n); } }
        else if (o === 12) { const c = h.etages?.at(-1); if (c && r() < 0.5) { nom = `oter ${h.id} ${c.n}`; res = C.retirerNiveau(e, h.id, c.n); } else if (h.liaisons?.[0]) { nom = `oterliaison`; res = C.retirerLiaison(e, h.id, h.liaisons[0].id); } }
        else if (o === 13) { const d = { x: [-2, -3, -4, -5, -1, 0, 3][ent(0, 6)]!, y: ent(-2, 2) }; if (r() < 0.25) { const a = [Math.PI / 2, 0.3, -0.7][ent(0, 2)]!; nom = `tourner ${h.id} ${a}`; res = M.tournerMaison(e, h.id, a); } else { nom = `deplacer ${h.id} ${JSON.stringify(d)}`; res = M.deplacerMaison(e, h.id, d); } }
        else if (o === 14) { if (r() < 0.3) { const d = { x: ent(18, 24) / 2, y: ent(-2, 2) }; nom = `copier ${h.id} ${JSON.stringify(d)}`; res = M.dupliquerMaison(e, h.id, d); } }
        else { const a = pt(); nom = `banc n${n} ${JSON.stringify(a)}`; if (n) res = r() < 0.7 ? outil((v) => M.poserExterieur(v, { type: 'banc_jardin', point: a })) : changerBalustrade(e, h.id, n, 'sculpte'); }
      } catch (x_) { const c = `LEVE ${nom.split(' ')[0]} ${(x_ as Error).message}`; if (!vus.has(c)) vus.set(c, `g${g} ${[...journal, nom].join('\n  ')}\n${(x_ as Error).stack?.split('\n').slice(1, 5).join('\n')}`); break; }
      if (!res?.ok) continue;
      acceptes++;
      const avant = e;
      e = res.etat as EtatJeu;
      journal.push(nom);
      if (e === avant) continue;
      const q = M.deserialiser(M.serialiser(e));
      const faute = !q.ok ? 'illisible' : q.reparations.length ? q.reparations.join('|') : canon(q.etat.maisons) !== canon(e.maisons) ? 'maisons differentes' : e.meubles.some((m) => m.auNiveau && !M.vueDuNiveau(e, m.auNiveau).meubles.some((z) => z.id === m.id)) ? 'meuble invisible' : e.maisons.some((z) => z.etages?.some((t) => !M.tientDessus(z, t.n))) ? 'dans le vide' : '';
      if (faute) { const c = `${nom.split(' ')[0]} : ${faute}`; if (!vus.has(c) || vus.get(c)!.length > journal.join().length) vus.set(c, `g${g} ${journal.join('\n  ')}`); break; }
    }
  }
  expect([...vus].map(([a, b]) => `${a}
  ${b}`).join('
')).toBe('');
  expect(acceptes).toBeGreaterThan(500);
});
