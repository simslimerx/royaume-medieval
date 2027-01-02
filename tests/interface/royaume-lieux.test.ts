import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Peintre } from '../../src/catalogue/peintre';
import { climatPour, generateur } from '../../src/carte';
import { domaine, familles, jusqua, quandIlsAttendent } from '../../src/jeu/banc/domaine';
import { domaine as rangements, engagerA, garnir, sansSouci, vider } from '../../src/jeu/banc/entrepots';
import { batiTout } from '../../src/jeu/banc/ferme';
import { type Lieux, lieux } from '../../src/jeu/banc/lieux';
import type { EtatJeu } from '../../src/jeu/contrat';
import { lireGens } from '../../src/jeu/interface/royaume/donnees-gens';
import { lieuxPleins, lireLieux } from '../../src/jeu/interface/royaume/donnees-lieux';
import { aFaireDuJour } from '../../src/jeu/interface/royaume/jour';
import type { Commande } from '../../src/jeu/interface/royaume/outils';
import { type PageRoyaume, creerPageRoyaume } from '../../src/jeu/interface/royaume/page';
import { cheminDe, rubriquesRoyaume } from '../../src/jeu/interface/royaume/rubriques';
import { brancherCarte, poserExterieur } from '../../src/modele';
import * as S from '../../src/simulation';
import { type FauxElement, faussePage } from './faux-dom';

/** Royaume, Domaine, « Lieux » ; et les autres pages qui disent un lieu par son nom. */
let L: Lieux;
beforeAll(() => {
  brancherCarte(generateur, climatPour);
  S.lecturesSeveres(true);
  for (const [n, v] of Object.entries(faussePage())) vi.stubGlobal(n, v);
  L = lieux();
});
afterAll(() => vi.unstubAllGlobals());
const ok = <T extends { ok: boolean }>(r: T): Extract<T, { ok: true }> => { if (!r.ok) throw new Error((r as unknown as { raison: string }).raison); return r as Extract<T, { ok: true }>; };
function planter(e: EtatJeu, cle: string, x: number, y: number, nom?: string): EtatJeu {
  let r = batiTout(ok(poserExterieur(e, { type: 'pancarte_piquet', modele: 0, point: { x, y }, angle: 0 })).etat);
  r = ok(S.rattacherPancarte(r, r.exterieurs.at(-1)!.id, cle)).etat;
  return nom ? ok(S.nommerLieu(r, cle, nom)).etat : r;
}
const ici = (x: number, y: number): [number, number] => [L.o.x + x, L.o.y + y];
function ouvrir(depart: EtatJeu, page: Parameters<PageRoyaume['ouvrir']>[1] = 'Lieux') {
  const o = { etat: depart, plantes: [] as string[], vus: [] as string[] };
  const p = creerPageRoyaume({ poser: () => {}, oublier: () => {} } as unknown as Peintre, { niveaux: true, metiers: true, ferme: () => {}, montrer: () => {}, lire: () => {}, planter: (c) => o.plantes.push(c), regarder: (c) => o.vus.push(c), agir: (c: Commande) => { const r = c(o.etat); if (r.ok) o.etat = r.etat; return r; } });
  p.ouvrir(o.etat, page);
  const tous = (): FauxElement[] => (p.element as unknown as FauxElement).tous();
  const cle = (c: string): FauxElement => { const b = tous().find((e) => e.dataset['cle'] === c); if (!b) throw new Error(`Pas de « ${c} »`); return b; };
  return { ...o, o, cle, texte: () => tous().find((e) => e.className === 'contenu')!.textContent, toucher(c: string) { cle(c).click(); p.suivre(o.etat, Infinity); }, tous };
}

describe('la page Lieux', () => {
  it('dernière de « Domaine »', () => {
    expect(rubriquesRoyaume(true, true, true, true, true).find((r) => r.nom === 'Domaine')!.ecrans.map((e) => e.nom)).toEqual(['Réserves', 'Équipement', 'Bêtes', 'Chasse', 'Maisons', 'Lieux']);
    expect(cheminDe('Lieux')).toBe('Royaume, Domaine, Lieux');
  });
  it('trois sections, une ligne par lieu ; dessous : ce que c’est, sa pancarte, ce qu’il y a', () => {
    let e = planter(L.e, L.halle1, ...ici(9, 11.3), 'La Grande Halle');
    e = planter(e, L.zone, ...ici(18, 26));
    const p = ouvrir(e);
    expect(p.tous().filter((x) => x.balise === 'h2').map((x) => x.textContent)).toEqual(['Maisons', 'Zones communes', 'Travail']);
    const ligne = (c: string): string => p.cle(`lieu/${c}`).textContent;
    expect(ligne(L.halle1)).toMatch(/^La Grande HalleHalle 1, /);
    expect(ligne(L.halle2)).toMatch(/^Halle 2Sans pancarte, rien dedans/);
    expect(ligne(L.zone)).toMatch(/^Zone communePancarte sans nom, /);
    expect(ligne(L.champ)).toMatch(/^Champ de bléSans pancarte, à bêcher/);
    expect(ligne(L.four)).toMatch(/^Four du villageSans pancarte, atelier, dehors/);
    expect([p.cle(`lieu/${L.halle1}`), p.cle(`lieu/${L.halle2}`)].map((x) => x.className.includes('sans-pancarte'))).toEqual([false, true]);
  });
  it('ouverte sans pancarte : « Il en faut une pour le nommer », et Poser ; une seule ouverte à la fois', () => {
    const p = ouvrir(L.e);
    p.toucher(`lieu/${L.halle2}`);
    expect(p.texte()).toContain('Pas de pancarteIl en faut une pour le nommer');
    p.toucher(`planter/${L.halle2}`);
    expect(p.plantes).toEqual([L.halle2]);
    p.toucher(`lieu/${L.champ}`);
    expect(() => p.cle(`planter/${L.halle2}`)).toThrow();
    p.toucher(`lieu/voir/${L.champ}`);
    expect(p.vus).toEqual([L.champ]);
  });
  it('ouverte avec pancarte : le champ et Garder, sans « Au hasard » ; le même nom se dit avant', () => {
    let e = planter(L.e, L.halle1, ...ici(9, 11.3), 'La Grande Halle');
    e = planter(e, L.halle2, ...ici(34, 10.3));
    const p = ouvrir(e);
    p.toucher(`lieu/${L.halle2}`);
    expect(() => p.cle(`hasard/${L.halle2}`)).toThrow();
    const champ = p.cle(`nom/${L.halle2}`);
    (champ as unknown as { value: string }).value = 'La Grande Halle';
    champ.lancer('input');
    expect(p.texte().replace(/\u00a0/g, ' ')).toContain('Halle 1 s’appelle déjà ainsi. Ici, on lira « La Grande Halle 2 ».');
    p.toucher(`garder/${L.halle2}`);
    expect(S.nomDonne(p.o.etat, L.halle2)).toBe('La Grande Halle 2');
  });
});

describe('les autres pages', () => {
  it('Mes gens : où il dort, où il travaille ; Lieux : qui dort là, qui y travaille', () => {
    const D = rangements();
    const cle = S.cleMaison(D.halle);
    const o = (x: number, y: number) => ({ x: D.o.x + x, y: D.o.y + y });
    let e = sansSouci(vider({ ...D.e, horloge: { ...D.e.horloge, heure: 8, vitesse: 1 } }));
    e = engagerA(e, 'transporteur', o(18, 16));
    e = { ...e, simulation: { ...e.simulation!, stocks: [...e.simulation!.stocks, { id: 'sol-essai', genre: 'sol', ...o(20, 14), contenu: { bois: 12 } }] } };
    const { id } = e.simulation!.personnes.find((q) => q.statut === 'solde')!;
    const vus = new Set<string | undefined>();
    for (let k = 0; k < 240 && !vus.has('Halle'); k++) { e = S.avancer(e, 1 / 60); vus.add(lireGens(e)!.ouvriers.find((x) => x.id === id)!.travaille); }
    expect(vus).toContain('Halle');
    expect(lireLieux(e).find((l) => l.cle === cle)!.travaillent).toContain(e.simulation!.personnes.find((q) => q.id === id)!.nom);
  });
  it('Aujourd’hui : « Plein : la Grande Halle », et la voix dit quoi poser', () => {
    const D = rangements();
    let e = garnir(sansSouci(vider(D.e)), D.buchers[0]!, 'bois', 999);
    const capacite = S.stocks(e).find((s) => s.objetId === D.buchers[0])!.capacite!;
    e = garnir(e, D.buchers[0]!, 'bois', capacite);
    e = planter(e, S.cleMaison(D.halle), D.o.x + 9, D.o.y + 11.3, 'La Grande Halle');
    expect(lieuxPleins(e, ['bois'])).toEqual(['la Grande Halle']);
    expect(lieuxPleins(e, ['pierre'])).toEqual([]);
    const [l] = aFaireDuJour([{ id: 'travail:g:1', niveau: 'attention', phrase: 'Plus de place pour le bois : pose encore un bûcher.' }], (q) => lieuxPleins(e, q));
    expect([l!.titre, l!.sous]).toEqual(['Plus de place : bois', { court: 'Plein : la Grande Halle', entier: 'Plein : la Grande Halle. Pose un bûcher.' }]);
  });
  it('Voisins : « Maison », son nom ou son numéro', () => {
    const d = domaine();
    const attend = quandIlsAttendent(d.e);
    const { id } = familles(attend).find((f) => f.etape === 'attend')!;
    const e = jusqua(ok(S.logerFamille(attend, id, d.vide)).etat, (x) => familles(x).some((f) => f.id === id && f.etape === 'installee'));
    const p = ouvrir(e, 'Familles');
    p.toucher(`famille-fiche/${id}`);
    expect(p.texte()).toContain(`Maison${S.nomDuLieu(e, S.cleMaison(d.vide))}`);
  }, 60000);
});
