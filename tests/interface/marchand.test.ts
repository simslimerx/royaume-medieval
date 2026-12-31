import { beforeAll, describe, expect, it, vi } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import type { EtatJeu } from '../../src/jeu/contrat';
import { brancherCarte } from '../../src/modele';
import * as S from '../../src/simulation';
import { placeDuClient } from '../../src/simulation/commerce';
import { avecAccueil, jours, pret } from '../simulation/joueur';
import { tracerPiece } from '../modele/outils';
import { telephone } from './outils';

/** « Il faudrait qu'il se déplace et ensuite le menu s'ouvre. » (le créateur, au marchand) */
const J = S.ID_JOUEUR;
let ouvert: EtatJeu;
const marchand = (e: EtatJeu) => e.simulation!.personnes.find((p) => p.etal);
const moi = (e: EtatJeu) => e.simulation!.personnes.find((p) => p.id === J)!;
beforeAll(() => {
  brancherCarte(generateur, climatPour);
  ouvert = jours(avecAccueil().e, 2);
  for (let h = 0; h < 40 && marchand(ouvert)?.etal?.etape !== 'tenir'; h++) ouvert = S.avancer(ouvert, 1);
  expect(marchand(ouvert)?.etal?.etape).toBe('tenir');
});
/** Le personnage posé à tant de mètres de la place du client, sans rien en main. */
function a(dx: number, dy: number, e = ouvert): EtatJeu {
  const la = placeDuClient(marchand(e)!);
  return { ...e, simulation: { ...e.simulation!, personnes: e.simulation!.personnes.map((p) => (p.id === J ? { ...p, x: la.x + dx, y: la.y + dy, chemin: [], ordres: [], porte: {}, activite: { genre: 'oisif' as const, etape: 'faire' as const, reste: 2 } } : p)) } };
}
/** Un téléphone en Agir, le petit menu du marchand ouvert. */
function menu(e: EtatJeu) {
  const t = telephone(e);
  t.s.changerOutil('agir');
  const pages: string[] = [];
  t.s.ouvrirRoyaume = (p) => void pages.push(p);
  const g = S.gens(e).find((x) => x.etal)!;
  t.s.recolte.ouvrirMenu({ personneId: g.id });
  const etat = () => t.s.partie.etat;
  return { t, pages, etat, ligne: () => t.s.recolte.lire()!.lignes[0]!, minutes: (n: number) => { for (let i = 0; i < n; i++) { t.s.partie.vivre(S.avancer(etat(), 1 / 60)); t.s.avancer(0.6); t.s.avancer(0.6); } } };
}

describe('traiter avec le marchand', { timeout: 60_000 }, () => {
  it('de loin, « Échanger » l’envoie devant l’étal ; la page s’ouvre à son arrivée, et pas avant', () => {
    const m = menu(a(6, 4));
    expect(m.ligne()).toMatchObject({ id: 'marchand', sorte: 'proposee' });
    m.t.s.recolte.faire('marchand');
    expect([m.pages, moi(m.etat()).ordres[0]?.genre]).toEqual([[], 'prevenir']);
    m.minutes(2);
    expect(m.pages).toEqual([]);
    expect(S.lireCommerce(m.etat())!.raison).toBe('Approche-toi du marchand.');
    m.minutes(40);
    expect(m.pages).toEqual(['Commerce']);
    expect(S.lireCommerce(m.etat())!.raison).toBeUndefined();
    const la = placeDuClient(marchand(m.etat())!);
    expect(Math.hypot(moi(m.etat()).x - la.x, moi(m.etat()).y - la.y)).toBeLessThan(1.3);
  });
  it('en chemin, son petit menu dit « Il y va… »', () => {
    const m = menu(a(6, 4));
    m.t.s.recolte.faire('marchand');
    const g = marchand(m.etat())!;
    m.t.s.recolte.ouvrirMenu({ personneId: g.id });
    expect(m.ligne()).toMatchObject({ detail: 'Il y va…', sorte: 'demandee', bouton: 'Arrêter' });
    m.t.s.recolte.faire('marchand');
    expect(moi(m.etat()).ordres).toEqual([]);
  });
  it('déjà devant l’étal, elle s’ouvre tout de suite', () => {
    const m = menu(a(0.3, 0.2));
    expect(m.ligne().id).toBe('commerce');
    m.t.s.recolte.faire('commerce');
    expect(m.pages).toEqual(['Commerce']);
  });
  it.each(['un autre endroit', 'un autre mode', 'un autre menu', 'un autre ordre'])('interrompu par %s, rien ne s’ouvre', (quoi) => {
    const m = menu(a(6, 4));
    m.t.s.recolte.faire('marchand');
    m.minutes(2);
    const p = moi(m.etat());
    if (quoi === 'un autre endroit') m.t.s.promeneur.aller({ x: p.x + 3, y: p.y + 3 });
    else if (quoi === 'un autre mode') m.t.s.changerOutil('regarder');
    else if (quoi === 'un autre menu') m.t.s.recolte.ouvrirMenu({ personneId: J }), m.t.s.roulette.ouvrir({ x: 100, y: 100 }, false, false);
    else { const r = S.ordonner(m.etat(), J, { genre: 'manger' }); if (r.ok) m.t.s.partie.vivre(r.etat); else throw new Error(r.raison); }
    m.minutes(60);
    expect(m.pages).toEqual([]);
  });
  it('le marchand parti avant son arrivée, le jeu le dit', () => {
    const m = menu(a(6, 4));
    m.t.s.recolte.faire('marchand');
    m.minutes(1);
    const e = m.etat();
    m.t.s.partie.vivre({ ...e, simulation: { ...e.simulation!, personnes: e.simulation!.personnes.map((p) => (p.etal ? { ...p, etal: { ...p.etal, etape: 'repartir' as const } } : p)) } });
    const dits: string[] = [];
    vi.spyOn(m.t.s, 'avis').mockImplementation((x) => void dits.push(x));
    m.minutes(5);
    expect(dits).toContain('Le marchand est reparti avant que ton personnage n’arrive.');
    expect(m.pages).toEqual([]);
  });
  it('chez soi, derrière un mur, il n’est pas à l’étal, même tout près : rien ne se vend', () => {
    const e = a(0, 1.6);
    const la = placeDuClient(marchand(e)!);
    const [x, y] = [Math.floor(la.x) - 3, Math.ceil(la.y + 0.4)];
    const r = tracerPiece(e, { x, y }, { x: x + 6, y: y + 5 });
    if (!r.ok) throw new Error(r.raison);
    let f = pret(r.etat);
    f = { ...f, simulation: { ...f.simulation!, personnes: f.simulation!.personnes.map((p) => (p.id === J ? { ...p, x: la.x, y: y + 0.6 } : p)) } };
    expect(marchand(f)?.etal?.etape).toBe('tenir');
    expect(Math.hypot(moi(f).x - la.x, moi(f).y - la.y)).toBeLessThan(2);
    expect(S.lireCommerce(f)!.raison).toBe('Approche-toi du marchand.');
    expect(S.echanger(f, { bois: 1 }, {})).toMatchObject({ ok: false, raison: 'Approche-toi du marchand.' });
    for (const achat of [S.acheterBete(f, 'ane'), S.acheterCheval(f), S.acheterCharrette(f)]) expect(achat.ok).toBe(false);
    // Pas de porte : il n'y a pas de chemin, et le jeu le dit.
    const m = menu(f);
    m.t.s.recolte.faire('marchand');
    m.minutes(2);
    expect(m.pages).toEqual([]);
    expect(moi(m.etat()).refus?.phrase).toBe('Aucun chemin pour sortir : il faut une porte ou un passage.');
  });
  it.each([1, 15])('page ouverte jusqu’au soir, %i minutes de jeu d’un coup : il ne repart pas, même à midi ; elle se ferme, il reprend', (pas) => {
    const m = menu(a(6, 4));
    let page = false;
    m.t.s.pageOuverte = () => page;
    m.t.s.recolte.faire('marchand');
    m.minutes(40);
    expect(m.pages).toEqual(['Commerce']);
    page = true;
    const sorti: string[] = [];
    while (m.etat().horloge.heure < 16.5) {
      m.t.s.partie.vivre(S.avancer(m.etat(), pas / 60));
      m.t.s.partie.reglerHeure?.((m.etat().horloge.heure + pas / 60) % 24);
      m.t.s.avancer(0.6);
      const c = S.lireCommerce(m.etat())!;
      if (c.raison) sorti.push(`${m.etat().horloge.heure.toFixed(1)} ${moi(m.etat()).activite.genre}`);
    }
    expect(sorti).toEqual([]);
    page = false;
    m.t.s.partie.vivre(S.finirLaHalte(m.etat()));
    m.minutes(5);
    expect(moi(m.etat()).activite.halte).toBeUndefined();
  });
  it('il reste devant l’étal pendant que l’on choisit, puis reprend quand la page se ferme', () => {
    let e = a(4, 3);
    const r = S.ordonner(e, J, { genre: 'prevenir', personneId: marchand(e)!.id });
    if (!r.ok) throw new Error(r.raison);
    e = r.etat;
    for (let i = 0; i < 40 && !moi(e).activite.halte; i++) e = S.avancer(e, 1 / 60);
    expect(moi(e).activite).toMatchObject({ halte: true });
    e = S.avancer(e, 1);
    expect(S.lireCommerce(e)!.raison).toBeUndefined();
    e = S.avancer(S.finirLaHalte(e), 0.1);
    expect(moi(e).activite.halte).toBeUndefined();
  });
});
