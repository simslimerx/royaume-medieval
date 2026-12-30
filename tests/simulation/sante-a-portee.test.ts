import { expect, it, vi } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import { type Domaine, domaine } from '../../src/jeu/banc/domaine';
import { avecSim, donner, engager } from '../../src/jeu/banc/ferme';
import * as M from '../../src/modele';
import { creerAlea } from '../../src/rendu/alea';
import * as S from '../../src/simulation';
import { A_BOUT, ROUTE, SANTE } from '../../src/simulation/donnees/besoins';
import { gesteAuHasard } from './au-hasard';
import { brancher } from './joueur';

/**
 * ESSAI PERMANENT (décision du créateur : « un besoin qui manque ralentit, il ne tue jamais ») : un an de parties au hasard, à graine fixe, hiver compris, sur un petit et un grand pays,
 * de deux à cinq personnes. Il y a toujours du pain au village et du bois pour le feu : personne n'y perd sa santé, quoi que le joueur demande.
 *
 * Ce qui reste permis, et que l'essai ne compte pas : plus rien à manger nulle part, ou aucun foyer bâti (le jeu prévient alors avant : dernier essai) ; et une expédition d'où l'on revient
 * de plus de `ROUTE.chez` (350 m, deux jours de marche) : rien n'y est à portée. L'alerte de santé doit alors avoir été dite.
 * `PAYS=30,31` en joue d'autres.
 */
brancher();
vi.setConfig({ testTimeout: 300_000 });
/** En dessous, on n'est plus gêné : on n'arrive plus à s'en sortir seul. */
const SEUIL = 0.25;
const METIERS = ['paysan', 'charpentier', 'transporteur', 'menuisier'] as const;
function village(graine: number, taille: 'petite' | 'grande', ouvriers: number): { e: EtatJeu; d: Domaine } {
  let d: Domaine | null = null;
  // Un pays où le domaine d'essai tient : ni rocher, ni eau, ni grand arbre au milieu.
  for (let q = 1 + (graine % 6); !d; q++) try { d = domaine({ graine: q, taille }); } catch { /* au suivant */ }
  const [x, y] = [d.o.x + 12, d.o.y + 9];
  let e = donner(donner(d.e, 'pain', 120 * (ouvriers + 1), { x, y }), 'bois', 80 + 60 * ouvriers, { x: x + 2, y });
  for (let i = 0; i < ouvriers; i++) e = engager(e, METIERS[i % METIERS.length]!, { x: x + i, y: y + 2 }, `ouvrier-${i}`);
  return { e, d };
}
/** De quoi manger et se chauffer, jamais à court : l'essai ne porte pas sur les récoltes. */
function ravitailler(e: EtatJeu, d: Domaine): EtatJeu {
  const la = { x: d.o.x + 12, y: d.o.y + 9 };
  if (S.joursDeNourriture(e) < 8) e = donner(e, 'pain', 40, la);
  return S.quantiteDe(e, 'bois') < 20 ? donner(e, 'bois', 60, { x: la.x + 2, y: la.y }) : e;
}

const GRAINES: readonly (readonly [number, 'petite' | 'grande', number])[] = process.env.PAYS?.split(',').flatMap((g) => [[+g, 'petite', 1], [+g, 'grande', 1], [+g, 'grande', 4]] as const)
  ?? [[38, 'petite', 1], [31, 'petite', 4], [8, 'grande', 1], [10, 'grande', 1], [20, 'grande', 1], [11, 'grande', 4], [23, 'grande', 4], [4, 'grande', 4]];
it.each(GRAINES)('un an au hasard (graine %i, %s, %i ouvriers) : personne n’y laisse sa santé, avec du pain et du bois au village', (graine, taille, ouvriers) => {
  const a = creerAlea(1000 * ouvriers + graine);
  const { e: depart, d } = village(graine, taille, ouvriers);
  let e = depart;
  const fin = M.jourDe(e) + 50;
  let gestes = 0;
  /** Le dernier jour où chacun était à plus de 350 m de tout repas et de tout feu, et ceux dont le jeu a dit qu'ils s'affaiblissent. */
  const auLoin = new Map<string, number>();
  const dits = new Set<string>();
  while (M.jourDe(e) < fin) {
    if (e.horloge.heure >= 5 && e.horloge.heure < 6) e = ravitailler(e, d);
    if (a.chance(0.12)) { e = gesteAuHasard(e, a, d.o); gestes++; }
    e = S.avancer(e, 1);
    for (const p of e.simulation!.personnes) if (p.statut !== 'libre' && !e.simulation!.stocks.some((x) => (x.genre === 'foyer' || x.contenu.pain) && Math.hypot(x.x - p.x, x.y - p.y) <= ROUTE.chez)) auLoin.set(p.id, M.jourDe(e));
    if (e.horloge.heure % 6 < 1) for (const x of S.alertes(e)) if (x.id.startsWith('sante:') && x.niveau === 'grave') dits.add(x.personneId!);
    // Quoi qu'il arrive, même au loin, même sans rien : jamais sous le plancher.
    for (const p of e.simulation!.personnes) expect(p.sante).toBeGreaterThanOrEqual(A_BOUT.plancher);
    for (const p of e.simulation!.personnes) if (p.statut !== 'libre' && p.sante < SEUIL) {
      if (dits.has(p.id) && M.jourDe(e) - (auLoin.get(p.id) ?? -Infinity) < 8) continue;
      const { besoins: b, activite } = p;
      throw new Error(`jour ${M.jourDe(e).toFixed(1)}, ${p.id} : santé ${p.sante.toFixed(2)}, faim ${b.faim.toFixed(2)}, froid ${b.froid.toFixed(2)}, ${activite.genre} ; ${S.joursDeNourriture(e).toFixed(0)} jours de vivres, ${S.quantiteDe(e, 'bois').toFixed(0)} bûches`);
    }
  }
  expect(gestes).toBeGreaterThan(80);
});

it('sans foyer, ou sans rien à manger, on peut y perdre sa santé : le jeu le dit bien avant', () => {
  const { e, d } = village(1, 'petite', 1);
  const dites = (depart: EtatJeu, jours: number, quoi: RegExp): { alerte: number; affaibli: number; phrase: string } => {
    let x = depart;
    const t0 = M.jourDe(x);
    let [alerte, affaibli, phrase] = [Infinity, Infinity, ''];
    for (let h = 0; h < jours * 24 && affaibli === Infinity; h += 6) {
      const vue = S.alertes(x).find((n) => quoi.test(n.id) && n.niveau !== 'info');
      if (vue && alerte === Infinity) [alerte, phrase] = [M.jourDe(x) - t0, vue.phrase];
      x = S.avancer(x, 6);
      if (x.simulation!.personnes.some((p) => p.statut !== 'libre' && (p.besoins.faim >= SANTE.bout || p.besoins.froid >= SANTE.bout))) affaibli = M.jourDe(x) - t0;
    }
    return { alerte, affaibli, phrase };
  };
  const seul = (x: EtatJeu): EtatJeu => avecSim(x, { visiteurs: undefined as never });
  // Aucun foyer, un mois avant l'hiver : du bois plein la cour ne chauffe personne.
  const nu: EtatJeu = { ...e, meubles: e.meubles.filter((m) => m.type !== 'foyer') };
  const froid = dites({ ...seul(S.avancer(nu, 8)), horloge: { ...e.horloge, jour: 12, heure: 8 } }, 40, /^feu$/);
  expect(froid.phrase).toMatch(/pose un foyer/);
  expect(froid.affaibli - froid.alerte).toBeGreaterThan(12);
  // Plus une miette, au début de l'hiver.
  const s = e.simulation!;
  const vide = seul({ ...avecSim(e, { stocks: s.stocks.filter((x) => x.genre !== 'sol').map((x) => (x.genre === 'foyer' ? x : { ...x, contenu: {} })) }), horloge: { ...e.horloge, jour: 36, heure: 8 } });
  const faim = dites(donner(vide, 'pain', 6, { x: d.o.x + 9, y: d.o.y + 9 }), 20, /^nourriture$/);
  expect(faim.phrase).toMatch(/de nourriture|rien à manger/);
  expect(faim.affaibli - faim.alerte).toBeGreaterThan(2);
});
