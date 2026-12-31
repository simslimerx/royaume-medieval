import { beforeAll, describe, expect, it, vi } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import type { EtatJeu } from '../../src/jeu/contrat';
import { brancherCarte } from '../../src/modele';
import * as S from '../../src/simulation';
import { ouvrir } from '../../src/simulation/monde';
import { faceAFace } from '../../src/simulation/ordres';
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
  it.each([1, 5])('page ouverte jusqu’au soir, à ×%i : il ne repart pas, même à midi ; elle se ferme, il reprend', (vitesse) => {
    // De quoi le faire partir : un champ à bêcher plus loin, et un petit creux avant midi.
    let e = a(6, 4);
    const p = moi(e);
    for (let k = 15; k < 60 && !e.simulation!.parcelles.length; k++) { const r = S.creerChamp(e, Array.from({ length: 80 }, (_, i) => ({ x: Math.floor(p.x) + k - 40 + (i % 10), y: Math.floor(p.y) + 14 + Math.floor(i / 10) })), 'legumes'); if (r.ok) e = r.etat; }
    expect(e.simulation!.parcelles).toHaveLength(1);
    e = { ...e, simulation: { ...e.simulation!, personnes: e.simulation!.personnes.map((q) => (q.id === J ? { ...q, besoins: { ...q.besoins, faim: 0.2 } } : q)) } };
    const m = menu(e);
    let page = false;
    m.t.s.pageOuverte = m.t.s.commerceOuvert = () => page;
    // La page s'ouvre à l'arrivée, et reste ouverte.
    m.t.s.ouvrirRoyaume = () => { page = true; };
    m.t.s.recolte.faire('marchand');
    for (let i = 0; i < 40 && !page; i++) m.minutes(1);
    expect(page).toBe(true);
    // Le vrai temps du jeu, image par image : c'est lui qui décide quand l'écran retient le personnage.
    m.t.s.partie.reglerVitesse(vitesse);
    const [debut, sorti] = [m.etat().horloge.heure, [] as string[]];
    expect(debut).toBeLessThan(12);
    for (let i = 0; i < 4000 && m.etat().horloge.heure < 16.5; i++) {
      m.t.s.avancer(0.1);
      if (S.lireCommerce(m.etat())!.raison) sorti.push(`${m.etat().horloge.heure.toFixed(1)} ${moi(m.etat()).activite.genre}`);
    }
    expect(m.etat().horloge.heure).toBeGreaterThanOrEqual(16.5);
    expect(sorti).toEqual([]);
    m.t.s.partie.vivre(S.finirLaHalte(m.etat()));
    page = false;
    for (let i = 0; i < 60 && moi(m.etat()).activite.halte; i++) m.t.s.avancer(0.1);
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
  /** Un canal de tant de mètres, aussi long qu'il faut, entre lui et ce qui est au nord. */
  const canal = (e: EtatJeu, y: number, large: number, x: number, demi: number): EtatJeu => {
    const cases = Array.from({ length: (2 * demi + 1) * large }, (_, i) => ({ x: Math.floor(x) - demi + (i % (2 * demi + 1)), y: y + Math.floor(i / (2 * demi + 1)), depuis: e.simulation!.pas }));
    return { ...e, simulation: { ...e.simulation!, terrassement: { projets: [], fosses: [], remblais: [], ...e.simulation!.terrassement, canaux: cases } as NonNullable<NonNullable<EtatJeu['simulation']>['terrassement']> } };
  };
  it('de l’autre rive : ni vente, ni engagement ; un fossé que l’on enjambe, ou dont le bout est tout près, ne gêne pas', () => {
    const large = 3;
    // Debout sans sa toile : c'est là qu'on lui parle de plus loin.
    const nu = { ...ouvert, simulation: { ...ouvert.simulation!, personnes: ouvert.simulation!.personnes.map((p) => { if (!p.etal) return p; const { halte: _h, reduite: _r, ...etal } = p.etal; return { ...p, etal }; }) } };
    const q = marchand(nu)!;
    const y = Math.floor(q.y) + 1;
    const pose = (e: EtatJeu) => ({ ...e, simulation: { ...e.simulation!, personnes: e.simulation!.personnes.map((p) => (p.id === J ? { ...p, x: q.x, y: y + large + 0.05, chemin: [], ordres: [] } : p)) } });
    const sec = pose(nu);
    const long = pose(canal(nu, y, large, q.x, 30));
    const court = pose(canal(nu, y, large, q.x, 1));
    const etroit = pose(canal(nu, y, 1, q.x, 30));
    expect(S.lireCommerce(sec)!.raison).toBeUndefined();
    expect(S.lireCommerce(long)!.raison).toBe('Approche-toi du marchand.');
    expect(S.echanger(long, { bois: 1 }, {})).toMatchObject({ ok: false, raison: 'Approche-toi du marchand.' });
    for (const e of [court, etroit]) expect(S.lireCommerce(e)!.raison).toBeUndefined();
    const enFace = (e: EtatJeu) => { const m = ouvrir(e); return faceAFace(m, m.sim.personnes.find((p) => p.id === J)!, m.sim.personnes.find((p) => p.etal)!); };
    expect([sec, long, court, etroit].map(enFace)).toEqual([true, false, true, true]);
  });
  /** Déjà devant l'étal, au travail, sans y avoir été envoyé. */
  const auTravail = () => { const e = a(0, 0.4); return { ...e, simulation: { ...e.simulation!, personnes: e.simulation!.personnes.map((p) => (p.id === J ? { ...p, activite: { genre: 'porter' as const, etape: 'aller' as const, lieu: { x: p.x + 30, y: p.y + 10, portee: 1 } } } : p)) } }; };
  it('Commerce s’ouvre alors qu’il est déjà là, sans ordre : il s’arrête, et la vente se conclut plus tard', () => {
    const e = S.sArreterALEtal(auTravail());
    expect(moi(e).activite).toMatchObject({ genre: 'oisif', halte: true, reste: 3 });
    expect(S.lireCommerce(S.avancer(e, 1))!.raison).toBeUndefined();
    // Loin, ou pendant un besoin, ou envoyé ailleurs, on ne l'arrête pas.
    for (const x of [a(9, 9), { ...e, simulation: { ...e.simulation!, personnes: e.simulation!.personnes.map((p) => (p.id === J ? { ...p, activite: { genre: 'dormir' as const, etape: 'faire' as const } } : p)) } }]) expect(S.sArreterALEtal(x)).toBe(x);
  });
  it('il change de mode en chemin : la page ne s’ouvre pas, et le personnage ne s’attarde pas à l’étal', () => {
    const m = menu(a(6, 4));
    m.t.s.recolte.faire('marchand');
    m.minutes(1);
    m.t.s.changerOutil('regarder');
    for (let i = 0; i < 12; i++) { m.minutes(1); expect(moi(m.etat()).activite.halte ? moi(m.etat()).activite.reste : 0).toBeLessThanOrEqual(0.05); }
    expect(m.pages).toEqual([]);
  });
  it('fermer une page de Royaume ne raccourcit pas l’heure passée auprès d’un visiteur', () => {
    const e = a(0, 0.4);
    const pres = { ...e, simulation: { ...e.simulation!, personnes: e.simulation!.personnes.map((p) => (p.id === J ? { ...p, activite: { genre: 'oisif' as const, etape: 'faire' as const, reste: 1, halte: true as const } } : p)) } };
    expect(S.quitterLEtal(pres)).toBe(pres);
    expect(moi(S.quitterLEtal(S.prolongerLaHalte(pres))).activite.reste).toBeCloseTo(0.05);
  });
  it.each(['le marchand remballe pendant ce temps, un journalier tout près', 'une autre page du Royaume a pris la suite pendant deux heures et demie'])('page fermée, il reprend tout de suite : %s', (cas) => {
    const e = S.sArreterALEtal(auTravail());
    const t = telephone(e);
    t.s.changerOutil('agir');
    let commerce = true;
    t.s.pageOuverte = () => true;
    t.s.commerceOuvert = () => commerce;
    t.s.recolte.tenirALEtal(true);
    const poser = (reste: number, remballe: boolean) => t.s.partie.vivre({ ...t.s.partie.etat, simulation: { ...t.s.partie.etat.simulation!, personnes: t.s.partie.etat.simulation!.personnes.map((p) => (p.id === J ? { ...p, activite: { ...p.activite, reste } } : p.etal && remballe ? { ...p, etal: { ...p.etal, etape: 'repartir' as const } } : p)) } });
    if (cas.startsWith('le marchand')) poser(1.5, true);
    else { commerce = false; poser(0.9, false); }
    t.s.recolte.tenirALEtal();
    t.s.recolte.lacherLEtal();
    expect(moi(t.s.partie.etat).activite).toMatchObject({ halte: true });
    expect(moi(t.s.partie.etat).activite.reste).toBeCloseTo(0.05);
    // L'heure passée ensuite auprès d'un visiteur, sans Commerce, n'est pas touchée.
    poser(1, false);
    t.s.recolte.lacherLEtal();
    expect(moi(t.s.partie.etat).activite.reste).toBe(1);
  });
  it('fermée puis rouverte aussitôt, la page le retient encore ; sans page, il ne reste pas trois heures', () => {
    const e = S.finirLaHalte(S.sArreterALEtal(auTravail()));
    expect(moi(e).activite.reste).toBeCloseTo(0.05);
    expect(moi(S.prolongerLaHalte(e)).activite.reste).toBe(3);
    const t = telephone(S.sArreterALEtal(auTravail()));
    t.s.changerOutil('agir');
    t.s.avancer(0.6);
    expect(moi(t.s.partie.etat).activite.reste ?? 0).toBeLessThanOrEqual(0.05);
  });
});
