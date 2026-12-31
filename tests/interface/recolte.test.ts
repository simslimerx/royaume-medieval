import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { LARGEUR } from '../../src/jeu/interface/roulette';
import { climatPour, generateur } from '../../src/carte';
import type { Sauvage } from '../../src/carte/contrat';
import type { EtatJeu } from '../../src/jeu/contrat';
import { lireBande, lireRoyaume } from '../../src/jeu/interface/royaume/donnees';
import { blocsVisibles, brancherCarte, carteDe, deserialiser, estAMoi, estBuisson, nouvellePartieCarte, poserExterieur, sauvagesDuBloc, serialiser } from '../../src/modele';
import { ID_JOUEUR, actionsSur, avancer, commencerRecolte, gens, placerJoueur, quantiteDe, tachesMarquees } from '../../src/simulation';
import { peupler } from '../../src/jeu/interface/morceaux';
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
const sur = (p: { x: number; y: number }, e = base): Tel => { const t = telephone(e); t.s.changerOutil('agir'); autour(t, p); t.s.toucherLong(t.px(p.x, p.y)); return t; };
const ligne = (t: Tel, id: string) => t.s.recolte.lire()!.lignes.find((l) => l.id === id)!;
/** Laisse passer des heures de jeu d'un coup. */
const heures = (t: Tel, n: number): void => { t.s.partie.vivre(avancer(etat(t), n)); t.s.avancer(0.6); };

describe('la barre roulante', () => {
  it('s’ouvre sur un arbre, avec ce qu’il donne et le temps qu’il faut, sans envoyer personne', () => {
    const t = sur(arbres[0]!);
    expect([t.s.roulette.ouverte, t.s.tiroir]).toEqual([true, null]);
    expect(t.s.roulette.crans.map((c) => c.nom)).toEqual(['Couper', 'Ramasser des branches']);
    const c = t.s.recolte.lire()!;
    expect(c.lignes.map((l) => [l.bouton, l.sorte])).toEqual([['Couper', 'proposee'], ['Ramasser', 'proposee']]);
    expect(c.lignes[0]!.detail).toMatch(/^Donne \d+ bûches · environ (une demi-journée|une journée|une journée et demie|deux journées)$/);
    expect(t.s.promeneur.but()).toBeNull();
    expect(t.s.affichage().marques.some((m) => m.style === 'selection')).toBe(true);
    // Retour referme la carte et enlève le contour.
    expect(t.s.revenir()).toBe(true);
    expect(t.s.affichage().marques).toEqual([]);
    expect([t.s.outil, t.s.promeneur.but()]).toEqual(['agir', null]);
  });
  it('un toucher simple nomme la chose et apprend le geste ; sur le sol, il y va', () => {
    const t = telephone(base);
    t.s.changerOutil('agir');
    autour(t, rocher);
    t.toucher(rocher.x, rocher.y);
    expect([t.s.roulette.ouverte, t.s.tiroir, t.s.promeneur.but()]).toEqual([false, null, null]);
    expect(t.s.message?.texte).toMatch(/Tiens le doigt pour agir\.$/);
    expect(t.s.recolte.contours()).toHaveLength(1);
    for (let i = 0; i < 30; i++) t.s.avancer(0.1);
    expect(t.s.recolte.contours()).toEqual([]);
    const [g] = gens(etat(t));
    autour(t, g!);
    t.toucher(g!.x + 3, g!.y + 3);
    expect(t.s.promeneur.but()).toBeTruthy();
  });
  it('deux lignes par action : un mot, puis ce que cela donne et combien de temps ; les gestes côte à côte, et pas de croix', () => {
    const t = sur(arbres[0]!);
    const { place, crans } = t.s.roulette;
    expect(crans.map((c) => [c.bref, c.ou])).toEqual([['Couper', 'ligne'], ['Branches', 'ligne']]);
    expect(crans[0]!.sous).toMatch(/^\d+ bûches, \d+ h$/);
    expect([place.vue, place.h, place.l]).toEqual([88, place.tete + 88 + 2, LARGEUR]);
    const p = sur(arbres[0]!);
    const g = gens(etat(p))[0]!;
    // Le sol : on y va d'un geste, sans ligne à part.
    p.s.roulette.fermer();
    p.s.recolte.derouler({ point: { x: g.x + 2, y: g.y + 2 } }, { x: g.x + 2, y: g.y + 2 }, { x: 195, y: 400 }, false);
    expect(p.s.roulette.crans.find((c) => c.id === 'ici')?.ou).toBe('geste');
  });
  it('se place près du doigt, jamais dessous ni hors de l’écran, où que l’on touche', () => {
    const t = sur(arbres[0]!);
    const z = t.s.camera.zone;
    for (const y of [z.y0 + 4, 200, 380, 520, z.y1 - 4]) for (const x of [z.x0 + 4, 120, 195, 300, z.x1 - 4]) {
      t.s.roulette.fermer();
      t.s.recolte.derouler({ sauvageId: arbres[0]!.id }, arbres[0]!, { x, y }, false);
      const { place: p } = t.s.roulette;
      expect(p.x >= z.x0 && p.x + p.l <= z.x1 && p.y >= z.y0 && p.y + p.h <= z.y1, `dans l’écran en ${x}, ${y}`).toBe(true);
      expect(x > p.x && x < p.x + p.l && y > p.y && y < p.y + p.h, `pas sous le doigt en ${x}, ${y}`).toBe(false);
    }
  });
  it('un menu trop long ne monte jamais sur la barre du haut, en pause ou non : sa liste défile ; debout, il prend au plus 49 % de l’écran', () => {
    const long = (vitesse: 0 | 1, debout = false) => {
      const t = sur(arbres[0]!, { ...base, horloge: { ...base.horloge, vitesse } });
      if (debout) t.s.camera.tailler(360, 780, { haut: 50, bas: 64, gauche: 0, droite: 0 });
      else t.s.camera.tailler(780, 360, { haut: 46, bas: 0, gauche: 0, droite: 74 });
      const f = t.s.recolte.lire()!;
      t.s.recolte.lire = () => ({ ...f, lignes: Array.from({ length: 12 }, (_, i) => ({ ...f.lignes[0]!, id: `essai-${i}` })) });
      t.s.roulette.ouvrir({ x: 40, y: 100 }, true, false);
      t.s.roulette.lancer('+reste');
      return { r: t.s.roulette, z: t.s.camera.zone };
    };
    for (const { r, z } of [long(1), long(0), long(1, true), long(0, true)]) {
      const { place: p } = r;
      expect(p.y).toBeGreaterThanOrEqual(z.y0);
      expect(p.y + p.h).toBeLessThanOrEqual(z.y1);
      expect(p.vue).toBeGreaterThanOrEqual(88);
      expect(r.suites.apres).toBe(true);
    }
    expect(long(1, true).r.place.h).toBeLessThanOrEqual(0.49 * 780);
  });
  it('tenir, glisser jusqu’à une ligne, lever : elle est lancée ; dehors, rien', () => {
    const tenir = (vers: string | { x: number; y: number }) => {
      const t = telephone(base);
      t.s.changerOutil('agir');
      autour(t, arbres[0]!);
      const p = t.px(arbres[0]!.x, arbres[0]!.y);
      t.gestes.poser(1, p.x, p.y);
      vi.advanceTimersByTime(600);
      expect(t.s.roulette.ouverte).toBe(true);
      const { place, crans } = t.s.roulette;
      const q = typeof vers === 'string' ? { x: place.x + place.l / 2, y: place.y + place.tete + t.s.roulette.debut(crans.findIndex((c) => c.id === vers)) + 22 } : { x: p.x + vers.x, y: p.y + vers.y };
      for (let k = 1; k <= 8; k++) t.gestes.bouger(1, p.x + ((q.x - p.x) * k) / 8, p.y + ((q.y - p.y) * k) / 8);
      const vise = t.s.roulette.visee?.id;
      t.gestes.lever(1);
      expect(t.s.roulette.ouverte).toBe(false);
      return [vise, tachesMarquees(etat(t)).map((x) => x.tache.genre)];
    };
    expect(tenir('ramasser')).toEqual(['ramasser', ['glaner']]);
    expect(tenir({ x: 0, y: 240 })).toEqual([undefined, []]);
    // Lever sans avoir glissé la laisse ouverte : on choisit alors d'un toucher, ou l'on touche à côté.
    const t = telephone(base);
    t.s.changerOutil('agir');
    autour(t, arbres[0]!);
    const p = t.px(arbres[0]!.x, arbres[0]!.y);
    t.gestes.poser(1, p.x, p.y);
    vi.advanceTimersByTime(600);
    t.gestes.lever(1);
    expect(t.s.roulette.ouverte).toBe(true);
    t.s.roulette.tourner(1);
    t.s.roulette.lancer();
    expect(tachesMarquees(etat(t)).map((x) => x.tache.genre)).toEqual(['glaner']);
    t.s.toucherLong(p);
    t.toucher(arbres[0]!.x, arbres[0]!.y);
    expect([t.s.roulette.ouverte, tachesMarquees(etat(t)).length]).toEqual([false, 1]);
  });
  it('dit pourquoi on ne peut pas : au printemps, pas de baies', () => {
    const t = sur(buisson);
    expect(ligne(t, 'ramasser')).toMatchObject({ sorte: 'refusee', detail: expect.stringMatching(/saison/) });
    expect(ligne(t, 'debroussailler').sorte).toBe('proposee');
  });
  it('un refus se lit, et le choisir le redit sans rien demander', () => {
    const t = sur(buisson);
    t.s.roulette.viserId('ramasser');
    expect(t.s.roulette.visee!.sorte).toBe('refusee');
    t.s.roulette.lancer();
    expect(t.s.message?.texte).toMatch(/saison/);
    expect(tachesMarquees(etat(t))).toEqual([]);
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
    expect(t.s.message?.texte).toMatch(/En Agir, tiens le doigt sur cet arbre/);
  });
  it('n’existe ni dans une partie qui ne fait que marcher, ni en Construire', () => {
    const r = placerJoueur(nouvellePartieCarte({ taille: 'moyenne', graine: 7 }));
    const t = sur(arbres[0]!, r.ok ? r.etat : base);
    expect([t.s.tiroir, t.s.roulette.ouverte]).toEqual([null, false]);
    const u = telephone(base);
    u.s.changerOutil('jardin');
    u.s.ouvrir(null);
    autour(u, arbres[0]!);
    u.toucher(arbres[0]!.x, arbres[0]!.y);
    // Un arbre que l'on ne peut pas enlever d'ici, c'est de l'herbe : on retourne en Agir, sans rien ouvrir.
    expect([u.s.tiroir, u.s.roulette.ouverte, u.s.outil]).toEqual([null, false, 'agir']);
  });
});

describe('demander, suivre, arrêter', () => {
  it('couper : il y va, le bois arrive, la souche reste et s’arrache ; rien ne s’ajoute à Annuler', () => {
    const t = sur(arbres[0]!);
    const avant = quantiteDe(etat(t), 'bois');
    t.s.recolte.faire('couper');
    expect(ligne(t, 'couper')).toMatchObject({ bouton: 'Arrêter', sorte: 'demandee', detail: 'Il y va' });
    expect(t.s.partie.peutAnnuler).toBe(false);
    heures(t, 7);
    expect(ligne(t, 'couper').detail).toMatch(/^\d+ % fait$/);
    expect(t.s.recolte.travaux[0]!.part).toBeGreaterThan(0.2);
    heures(t, 30);
    // L'arbre est tombé : la barre se referme toute seule.
    expect([t.s.roulette.ouverte, t.s.recolte.travaux]).toEqual([false, []]);
    expect(quantiteDe(etat(t), 'bois')).toBeGreaterThan(avant);
    const [souche] = etat(t).simulation!.marques;
    autour(t, souche!);
    t.s.nouvelleAction();
    t.s.toucherLong(t.px(souche!.x, souche!.y));
    // Son bois est resté dessus : lui d'abord, la souche ensuite, dans le même menu.
    const { titre, lignes } = t.s.recolte.lire()!;
    expect(titre).toBe('Bois, à terre');
    expect(lignes.slice(lignes.findIndex((l) => l.section))).toMatchObject([{ nom: 'Souche' }, { bouton: 'Arracher' }]);
  });
  it('un ordre s’arrête depuis la même carte', () => {
    const t = sur(arbres[0]!);
    t.s.recolte.faire('couper');
    heures(t, 3);
    t.s.recolte.faire('couper');
    expect(tachesMarquees(etat(t))).toEqual([]);
    expect(ligne(t, 'couper').sorte).toBe('proposee');
  });
  it('un second ordre attend son tour, et sa carte le dit', () => {
    const t = sur(arbres[0]!);
    t.s.recolte.faire('couper');
    heures(t, 3);
    autour(t, arbres[1]!);
    t.toucher(arbres[1]!.x, arbres[1]!.y);
    t.s.recolte.faire('ramasser');
    heures(t, 1);
    expect(ligne(t, 'ramasser').detail).toBe('À faire ensuite');
    t.s.recolte.ouvrir({ sauvageId: arbres[0]!.id });
    expect(ligne(t, 'couper').detail).toMatch(/% fait$/);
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
    // Le petit menu ouvert, rien ne se dit derrière lui.
    t.s.roulette.fermer();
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
  it('occupé, un simple toucher du sol ne le dérange pas ; tenir le doigt, puis « Aller », l’envoie, et il reprend', () => {
    const t = sur(arbres[0]!);
    t.s.recolte.faire('couper');
    heures(t, 1);
    t.s.ouvrir(null);
    const p = () => etat(t).simulation!.personnes.find((x) => x.id === ID_JOUEUR)!;
    const [avant, ordres] = [p().activite, p().ordres.map((o) => o.id)];
    const nu = Array.from({ length: 200 }, (_, i) => ({ x: p().x + 3 + (i % 14), y: p().y + 3 + Math.floor(i / 14) })).find((q) => t.s.recolte.sol(q) && !t.s.recolte.sous(q, 22))!;
    autour(t, nu);
    t.toucher(nu.x, nu.y);
    expect([p().activite.cle, p().ordres.map((o) => o.id), t.s.promeneur.repere()]).toEqual([avant.cle, ordres, null]);
    expect(t.s.message?.texte).toBe('Il fait ce que tu lui as demandé. Pour l’envoyer ici, tiens le doigt sur le sol.');
    t.s.toucherLong(t.px(nu.x, nu.y));
    const lignes = t.s.roulette.ouverte ? t.s.recolte.lire()!.lignes.map((l) => l.id) : [];
    if (lignes.length) { expect(lignes).toContain('ici'); t.s.recolte.faire('ici'); }
    expect(p().activite.genre).toBe('se_deplacer');
    expect(p().ordres.map((o) => o.id)).toEqual(ordres);
    heures(t, 2);
    expect(p().activite.cle).toBe(avant.cle);
  });
  it('ce qu’il fait de lui-même s’interrompt d’un simple toucher ; un travail désigné, non', () => {
    const demande = (cle: string | undefined, genre: 'travailler' | 'porter' | 'manger' | 'oisif' = 'travailler'): boolean => {
      const s = base.simulation!;
      return telephone({ ...base, simulation: { ...s, personnes: s.personnes.map((p) => (p.id === ID_JOUEUR ? { ...p, ordres: [], activite: { genre, etape: 'faire' as const, ...(cle && { cle }) } } : p)) } }).s.promeneur.occupe;
    };
    for (const cle of ['t:tache-1', 'c:chantier-1', 'a:chantier-1', 'p:parcelle-1', 's:parcelle-1', 'd:etage/1']) expect(demande(cle), cle).toBe(true);
    expect(demande('a:chantier-1', 'porter')).toBe(true);
    for (const cle of ['b:foyer-1', 'g:tas-1', 'd:soif/boire', undefined]) expect(demande(cle, 'porter'), String(cle)).toBe(false);
    expect([demande(undefined, 'manger'), demande(undefined, 'oisif')]).toEqual([false, false]);
  });
  it('un débutant, dans une partie neuve : à n’importe quel moment des premières heures, toucher le sol l’envoie', () => {
    let e = peupler(nouvellePartieCarte({ taille: 'petite', graine: 7 }));
    const vus = new Set<string>();
    for (let i = 0; i < 48; i++) {
      e = avancer(e, 0.125);
      const p = e.simulation!.personnes.find((x) => x.id === ID_JOUEUR)!;
      vus.add(p.activite.genre);
      const t = telephone(e);
      t.s.changerOutil('agir');
      const nu = Array.from({ length: 200 }, (_, k) => ({ x: p.x + 3 + (k % 14), y: p.y + 3 + Math.floor(k / 14) })).find((q) => t.s.recolte.sol(q) && !t.s.recolte.sous(q, 22))!;
      autour(t, nu);
      t.toucher(nu.x, nu.y);
      expect(t.s.message?.texte ?? '', `${i} : ${p.activite.genre} ${p.activite.cle}`).not.toMatch(/tiens le doigt sur le sol/);
      expect(t.s.promeneur.repere() ?? t.s.promeneur.but(), `${i} : ${p.activite.genre}`).toBeTruthy();
    }
    // Il a bien fait quelque chose de lui-même entre-temps : le feu.
    expect([...vus]).toContain('porter');
  });
  it('là où il n’y a rien à faire, tenir le doigt l’envoie tout droit', () => {
    const t = sur(arbres[0]!);
    t.s.recolte.faire('couper');
    t.s.ouvrir(null);
    const p = () => etat(t).simulation!.personnes.find((x) => x.id === ID_JOUEUR)!;
    const nu = { x: p().x + 2, y: p().y + 1 };
    autour(t, nu);
    vi.spyOn(t.s.recolte, 'sous').mockReturnValue(null);
    vi.spyOn(t.s.recolte, 'derouler').mockReturnValue(false);
    expect(t.s.derouler(t.px(nu.x, nu.y))).toBe(true);
    expect(p().activite.genre).toBe('se_deplacer');
    expect(p().ordres).toHaveLength(1);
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
    expect(lireBande(base)!.map((c) => c.texte)).toEqual(['43', '15', expect.stringMatching(/ j$/), expect.any(String)]);
    const v = lireRoyaume(base)!;
    expect([v.vit, v.manques, v.ouvrages, v.courrier]).toEqual([false, [], [], []]);
  });
});
