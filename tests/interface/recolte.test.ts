import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import type { Sauvage } from '../../src/carte/contrat';
import type { EtatJeu } from '../../src/jeu/contrat';
import { lireBande, lireRoyaume } from '../../src/jeu/interface/royaume/donnees';
import { blocsVisibles, brancherCarte, carteDe, deserialiser, estAMoi, estBuisson, nouvellePartieCarte, poserExterieur, sauvagesDuBloc, serialiser } from '../../src/modele';
import { ID_JOUEUR, actionsSur, avancer, commencerRecolte, gens, placerJoueur, quantiteDe, tachesMarquees } from '../../src/simulation';
import { telephone } from './outils';

let base: EtatJeu;
let arbres: Sauvage[];
let rocher: Sauvage;
let buisson: Sauvage;
beforeAll(() => {
  brancherCarte(generateur, climatPour);
  const r = commencerRecolte(nouvellePartieCarte({ taille: 'moyenne', graine: 7 }));
  if (!r.ok) throw new Error(r.raison);
  base = r.etat;
  const { x, y } = carteDe(base)!.depart;
  const ici = blocsVisibles(base, { x0: x, y0: y, x1: x + 40, y1: y + 40 }).flatMap(({ bx, by }) => sauvagesDuBloc(base, bx, by)).filter((s) => estAMoi(base, s.x, s.y));
  arbres = ici.filter((s) => s.sorte === 'arbre');
  rocher = ici.find((s) => s.sorte === 'rocher')!;
  buisson = ici.find(estBuisson)!;
});
beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

type Tel = ReturnType<typeof telephone>;
const etat = (t: Tel) => t.s.partie.etat;
const autour = (t: Tel, p: { x: number; y: number }): void => void Object.assign(t.s.camera.vue, { cx: p.x, cy: p.y, echelle: 20 });
const sur = (p: { x: number; y: number }, e = base): Tel => { const t = telephone(e); t.s.changerOutil('agir'); autour(t, p); t.toucher(p.x, p.y); return t; };
const ligne = (t: Tel, id: string) => t.s.recolte.lire()!.lignes.find((l) => l.id === id)!;
/** Laisse passer des heures de jeu d'un coup. */
const heures = (t: Tel, n: number): void => { t.s.partie.vivre(avancer(etat(t), n)); t.s.avancer(0.6); };

describe('la petite carte', () => {
  it('s’ouvre sur un arbre, avec ce qu’il donne et le temps qu’il faut, sans envoyer personne', () => {
    const t = sur(arbres[0]!);
    expect(t.s.tiroir).toBe('recolte');
    const c = t.s.recolte.lire()!;
    expect(c.lignes.map((l) => [l.bouton, l.sorte])).toEqual([['Couper', 'proposee'], ['Ramasser', 'proposee']]);
    expect(c.lignes[0]!.detail).toMatch(/^Donne \d+ bûches · \d+ h de travail$/);
    expect(t.s.promeneur.but()).toBeNull();
    expect(t.s.affichage().marques.some((m) => m.style === 'selection')).toBe(true);
    // Retour referme la carte et enlève le contour.
    expect(t.s.revenir()).toBe(true);
    expect(t.s.affichage().marques).toEqual([]);
    expect([t.s.outil, t.s.promeneur.but()]).toEqual(['agir', null]);
  });
  it('passe d’une chose à l’autre ; ailleurs, le toucher la referme sans déplacer personne', () => {
    const t = sur(arbres[0]!);
    autour(t, rocher);
    t.toucher(rocher.x, rocher.y);
    expect(t.s.recolte.ouverte).toEqual({ sauvageId: rocher.id });
    expect(t.s.recolte.lire()!.lignes.map((l) => l.bouton)).toEqual(['Casser', 'Ramasser']);
    const [g] = gens(etat(t));
    autour(t, g!);
    t.toucher(g!.x + 0.4, g!.y);
    expect([t.s.tiroir, t.s.promeneur.but()]).toEqual([null, null]);
  });
  it('dit pourquoi on ne peut pas : au printemps, pas de baies', () => {
    const t = sur(buisson);
    expect(ligne(t, 'ramasser')).toMatchObject({ sorte: 'refusee', detail: expect.stringMatching(/saison/) });
    expect(ligne(t, 'debroussailler').sorte).toBe('proposee');
  });
  it('un appui long sur un buisson n’ouvre plus le pinceau du terrain', () => {
    const t = telephone(base);
    t.s.changerOutil('agir');
    autour(t, buisson);
    expect(t.s.modifier(t.px(buisson.x, buisson.y))).toBe(false);
    expect(t.s.outil).toBe('agir');
  });
  it('en Regarder, un arbre se nomme et rien de plus', () => {
    const t = telephone(base);
    autour(t, arbres[0]!);
    t.toucher(arbres[0]!.x, arbres[0]!.y);
    expect([t.s.tiroir, t.s.promeneur.but(), tachesMarquees(etat(t))]).toEqual([null, null, []]);
    expect(t.s.message?.texte).toMatch(/En Agir, touche cet arbre/);
  });
  it('n’existe ni dans une partie qui ne fait que marcher, ni en Construire', () => {
    const r = placerJoueur(nouvellePartieCarte({ taille: 'moyenne', graine: 7 }));
    const t = sur(arbres[0]!, r.ok ? r.etat : base);
    expect([t.s.tiroir, t.s.nature?.genre]).toEqual([null, 'sauvage']);
    const u = telephone(base);
    u.s.changerOutil('jardin');
    u.s.ouvrir(null);
    autour(u, arbres[0]!);
    u.toucher(arbres[0]!.x, arbres[0]!.y);
    expect(u.s.tiroir).toBeNull();
    expect(u.s.message?.texte).toMatch(/En Agir, touche cet arbre/);
  });
});

describe('demander, suivre, arrêter', () => {
  it('couper : il y va, le bois arrive, la souche reste et s’arrache ; rien ne s’ajoute à Annuler', () => {
    const t = sur(arbres[0]!);
    const avant = quantiteDe(etat(t), 'bois');
    t.s.recolte.faire('couper');
    expect(ligne(t, 'couper')).toMatchObject({ bouton: 'Arrêter', sorte: 'demandee', detail: 'Il y va' });
    expect(t.s.partie.peutAnnuler).toBe(false);
    heures(t, 5);
    expect(ligne(t, 'couper').detail).toMatch(/^\d+ % fait$/);
    expect(t.s.recolte.travaux[0]!.part).toBeGreaterThan(0.2);
    heures(t, 8);
    // L'arbre est tombé : la carte se referme toute seule.
    expect([t.s.tiroir, t.s.recolte.travaux]).toEqual([null, []]);
    expect(quantiteDe(etat(t), 'bois')).toBeGreaterThan(avant);
    const [souche] = etat(t).simulation!.marques;
    autour(t, souche!);
    t.s.nouvelleAction();
    t.toucher(souche!.x, souche!.y);
    expect(t.s.recolte.lire()).toMatchObject({ titre: 'Souche', lignes: [{ bouton: 'Arracher' }] });
  });
  it('un ordre s’arrête depuis la même carte', () => {
    const t = sur(arbres[0]!);
    t.s.recolte.faire('couper');
    heures(t, 3);
    t.s.recolte.faire('couper');
    expect(tachesMarquees(etat(t))).toEqual([]);
    expect(ligne(t, 'couper').sorte).toBe('proposee');
  });
  it('un second ordre passe d’abord ; le premier attend son tour, et la carte le dit', () => {
    const t = sur(arbres[0]!);
    t.s.recolte.faire('couper');
    heures(t, 3);
    autour(t, arbres[1]!);
    t.toucher(arbres[1]!.x, arbres[1]!.y);
    t.s.recolte.faire('ramasser');
    heures(t, 1);
    t.s.recolte.ouvrir({ sauvageId: arbres[0]!.id });
    expect(ligne(t, 'couper').detail).toMatch(/% fait, il y reviendra$/);
  });
  it('ramasser jusqu’à l’épuisement : le refus dit quand revenir', () => {
    const t = sur(arbres[0]!);
    t.s.recolte.faire('ramasser');
    heures(t, 12);
    expect(ligne(t, 'ramasser')).toMatchObject({ sorte: 'refusee', detail: expect.stringMatching(/reviens dans \d+ jours/) });
  });
  it('le temps arrêté se dit dans la carte', () => {
    const t = sur(arbres[0]!);
    expect(t.s.recolte.lire()!.note).toBeUndefined();
    t.s.partie.reglerVitesse(0);
    expect(t.s.recolte.lire()!.note).toMatch(/pause/);
  });
  it('sans réserve, le jeu le dit une seule fois ; avec un tas à bois, il y rapporte', () => {
    const t = sur(arbres[0]!);
    const dites: string[] = [];
    const avis = t.s.avis.bind(t.s);
    t.s.avis = (x, ...r) => { dites.push(x); avis(x, ...r); };
    t.s.recolte.faire('ramasser');
    for (let i = 0; i < 14; i++) { heures(t, 1); for (let k = 0; k < 8; k++) t.s.avancer(1); }
    const reserve = dites.filter((x) => /réserve/.test(x));
    expect(reserve.length).toBeGreaterThan(0);
    expect(new Set(reserve).size).toBe(reserve.length);
    const p = arbres[0]!;
    let pose = null;
    for (let d = 3; d < 12 && !pose; d++) for (const [x, y] of [[p.x + d, p.y], [p.x, p.y - d], [p.x - d, p.y], [p.x, p.y + d]] as const) { const r = poserExterieur(base, { type: 'bucher', point: { x, y } }); if (r.ok) { pose = r.etat; break; } }
    const u = sur(p, pose!);
    u.s.recolte.faire('ramasser');
    heures(u, 24);
    const id = etat(u).exterieurs[0]!.id;
    expect(etat(u).simulation!.stocks.find((s) => s.objetId === id)!.contenu.bois).toBeGreaterThan(3);
  });
  it('un signe paraît au-dessus de lui quand il a besoin de quelque chose, pas quand il travaille', () => {
    const t = sur(arbres[0]!);
    t.s.recolte.faire('couper');
    heures(t, 2);
    expect(t.s.recolte.besoin).toBe(false);
    const s = etat(t).simulation!;
    t.s.partie.vivre({ ...etat(t), simulation: { ...s, personnes: s.personnes.map((p) => (p.id === ID_JOUEUR ? { ...p, refus: { phrase: 'On ne peut pas y aller.', pas: s.pas } } : p)) } });
    t.s.avancer(0.6);
    expect(t.s.recolte.besoin).toBe(true);
  });
  it('l’onglet Terrain désigne les buissons au lieu de les effacer', () => {
    const t = telephone(base);
    t.s.changerOutil('terrain');
    t.s.pinceau.choisirTravail('debroussailler');
    autour(t, buisson);
    t.toucher(buisson.x, buisson.y);
    t.s.validerPinceau();
    expect(tachesMarquees(etat(t)).map((m) => m.tache.genre)).toContain('debroussailler');
    expect([t.s.partie.peutAnnuler, t.s.pinceau.vide]).toEqual([false, true]);
    expect(actionsSur(etat(t), { sauvageId: buisson.id }).find((a) => a.id === 'debroussailler')!.tacheId).toBeDefined();
  });
  it('relue, la partie garde l’ordre et ce qui est fait', () => {
    const t = sur(arbres[0]!);
    t.s.recolte.faire('couper');
    heures(t, 4);
    const r = deserialiser(serialiser(etat(t)));
    if (!r.ok) throw new Error(r.raison);
    expect(tachesMarquees(r.etat)[0]!.avancement).toBeCloseTo(tachesMarquees(etat(t))[0]!.avancement, 5);
  });
});

describe('la bande et la page, à ce palier', () => {
  it('montrent ce que l’on a, sans lit, ni faim, ni chantier, ni lettre', () => {
    expect(lireBande(base)!.map((c) => c.texte)).toEqual(['40', '15', expect.stringMatching(/ j$/), expect.any(String)]);
    const v = lireRoyaume(base)!;
    expect([v.vit, v.manques, v.ouvrages, v.courrier]).toEqual([false, [], [], []]);
  });
});
