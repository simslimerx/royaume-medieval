import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import type { EtatJeu } from '../../src/jeu/contrat';
import { contexte } from '../../src/jeu/interface/actions';
import { lireLigne } from '../../src/jeu/interface/construire/ligne';
import { allumer } from '../../src/jeu/interface/morceaux';
import { sansCaravane } from '../../src/jeu/interface/royaume/exemple';
import { brancherCarte, carteDe, changerToit, nouvellePartieCarte, supprimerExterieur, supprimerMaison, supprimerMeuble, supprimerMur, supprimerOuverture } from '../../src/modele';
import { activerMobilier, avancer, chantiers, commencer, disponible, vendreMeuble } from '../../src/simulation';
import { telephone } from './outils';

/**
 * Annuler et Refaire ne commandent ni ne paient jamais rien d'eux-mêmes. Tant que l'ouvrage tient encore, ils le rendent bâti ; une fois démoli, ils
 * rendent un tracé avec son prix, et « Bâtir » le commande.
 */
type Resultat = { ok: true; etat: EtatJeu } | { ok: false; raison: string };
type Tel = ReturnType<typeof telephone>;
let base: EtatJeu;
let o = { x: 0, y: 0 };
const voir = (t: Tel): void => void Object.assign(t.s.camera.vue, { cx: o.x + 3, cy: o.y + 3, echelle: 24 });
const COIN = (dx: number, dy: number): [number, number] => [o.x + dx, o.y + dy];
beforeAll(() => {
  vi.spyOn(performance, 'now').mockReturnValue(0);
  brancherCarte(generateur, climatPour);
  const r = commencer(nouvellePartieCarte({ taille: 'petite', graine: 7 }));
  if (!r.ok) throw new Error(r.raison);
  const e = allumer(sansCaravane(r.etat), true);
  o = { x: Math.floor(carteDe(e)!.depart.x) + 24, y: Math.floor(carteDe(e)!.depart.y) + 24 };
  const s = e.simulation!;
  const t = telephone({ ...e, simulation: { ...s, pieces: 5000, stocks: s.stocks.map((x, i) => (i ? x : { ...x, contenu: { ...x.contenu, bois: 900, pierre: 900, paille: 900, clous: 500, planches: 500, argile: 300 } })) } } as EtatJeu);
  voir(t);
  t.murs([COIN(0, 0), COIN(5, 0), COIN(5, 4), COIN(0, 4), COIN(0, 0)]);
  t.s.trace.repondre(true);
  t.bati();
  t.s.placer({ genre: 'exterieur', type: 'hutte_branches', modele: 0 });
  t.batir(o.x - 6, o.y);
  t.bati();
  const u = telephone(avancer(t.s.partie.etat, 24 * 9));
  voir(u);
  u.s.placer({ genre: 'meuble', type: 'tabouret', modele: 0 });
  u.batir(o.x + 2.5, o.y + 2);
  u.bati();
  const f = avancer(u.s.partie.etat, 24 * 8);
  expect(chantiers(f)).toHaveLength(0);
  base = { ...f, horloge: { ...f.horloge, vitesse: 1 } };
}, 200000);
afterAll(() => void vi.restoreAllMocks());

const heure = (t: Tel): number => (t.s.partie.etat.horloge.jour ?? 0) * 24 + t.s.partie.etat.horloge.heure;
const passer = (t: Tel, h: number): void => { t.s.partie.reglerVitesse(5); for (const d = heure(t); heure(t) - d < h;) t.s.partie.avancer(0.2); };
const ouverts = (t: Tel): string[] => chantiers(t.s.partie.monde).map((c) => c.id);
const faire = (t: Tel, f: (e: EtatJeu) => Resultat): void => { const r = f(t.s.partie.etat); if (!r.ok) throw new Error(r.raison); expect(t.s.partie.valider(r.etat)).toBe(true); };
const batir = (t: Tel): void => { const b = contexte(t.s).actions.find((x) => x.id === 'batir')!; expect(b.inactif ?? false).toBe(false); b.faire(); };
const plan = (e: EtatJeu): unknown => [e.maisons, e.meubles, e.exterieurs, e.traces];

const OTER: [string, (e: EtatJeu) => Resultat][] = [
  ['un objet du dehors', (e) => supprimerExterieur(e, e.exterieurs.find((x) => x.type === 'hutte_branches')!.id)],
  ['un meuble', (e) => supprimerMeuble(e, e.meubles[0]!.id)],
  ['une porte', (e) => supprimerOuverture(e, e.maisons[0]!.id, e.maisons[0]!.ouvertures[0]!.id)],
  ['une maison', (e) => supprimerMaison(e, e.maisons[0]!.id)],
];
describe('Annuler une démolition', () => {
  it.each(OTER)('%s, deux heures après : il revient bâti, et rien ne se commande', (_n, oter) => {
    const t = telephone(base);
    const avant = plan(t.s.partie.etat);
    faire(t, oter);
    passer(t, 2);
    t.s.annuler();
    expect([t.s.partie.enTrace, t.s.message]).toEqual([false, null]);
    expect(plan(t.s.partie.etat)).toEqual(avant);
    passer(t, 10);
    expect(ouverts(t)).toEqual([]);
  });
  it.each(OTER)('%s, huit heures après : un tracé avec son prix, qui attend « Bâtir »', (_n, oter) => {
    const t = telephone(base);
    const avant = plan(t.s.partie.etat);
    faire(t, oter);
    passer(t, 8);
    const sans = plan(t.s.partie.etat);
    t.s.annuler();
    expect(t.s.partie.enTrace).toBe(true);
    expect(t.s.message?.texte).toMatch(/touche Bâtir/);
    expect(lireLigne(t.s)).toMatchObject({ nom: 'À rebâtir' });
    expect(lireLigne(t.s)!.morceaux[0]!.ressource).toBeDefined();
    expect(plan(t.s.partie.etat)).toEqual(avant);
    // La vie suit son cours : rien ne se commande, rien ne se paie.
    passer(t, 24);
    expect(ouverts(t)).toEqual([]);
    expect(plan(t.s.partie.monde)).toEqual(sans);
    batir(t);
    expect(t.s.partie.enTrace).toBe(false);
    passer(t, 0.2);
    expect(ouverts(t).length).toBeGreaterThan(0);
  });
  it('« Effacer le tracé » le retire, Refaire le rend en tracé, et Annuler passe au geste d’avant', () => {
    const t = telephone(base);
    faire(t, OTER[1]![1]);
    faire(t, OTER[0]![1]);
    passer(t, 8);
    const sans = plan(t.s.partie.etat);
    t.s.annuler();
    t.s.construire.renoncer();
    expect([t.s.partie.enTrace, plan(t.s.partie.etat)]).toEqual([false, sans]);
    t.s.refaire();
    expect([t.s.partie.enTrace, t.s.partie.etat.exterieurs.length, lireLigne(t.s)?.nom]).toEqual([true, base.exterieurs.length, 'À rebâtir']);
    t.s.construire.renoncer();
    t.s.annuler();
    expect([t.s.partie.enTrace, t.s.partie.etat.meubles.length, t.s.partie.etat.exterieurs.length]).toEqual([true, base.meubles.length, base.exterieurs.length]);
    // Les deux étaient debout à cette étape : le prix est celui des deux, et l'on peut encore tout effacer.
    t.s.construire.renoncer();
    expect([t.s.partie.enTrace, plan(t.s.partie.etat)]).toEqual([false, sans]);
  });
  it('le jeu fermé pendant ce tracé : la partie gardée ne le contient pas', () => {
    const t = telephone(base);
    faire(t, OTER[0]![1]);
    passer(t, 8);
    t.s.annuler();
    expect((JSON.parse((JSON.parse(t.s.partie.instantane()) as { partie: string }).partie) as EtatJeu).exterieurs).toHaveLength(base.exterieurs.length - 1);
  });
});

/** Ce que l'on commande, chacun en un geste, avec « Bâtir ». */
const COMMANDER: [string, (t: Tel) => void][] = [
  ['un objet du dehors', (t) => { t.s.placer({ genre: 'exterieur', type: 'hutte_branches', modele: 0 }); t.batir(o.x - 6, o.y + 6); t.bati(); }],
  ['une pièce de plus', (t) => { t.murs([COIN(5, 0), COIN(9, 0), COIN(9, 4), COIN(5, 4)]); if (t.s.trace.questions.length) t.s.trace.repondre(true); t.bati(); }],
  ['une maison', (t) => { t.murs([COIN(0, 8), COIN(4, 8), COIN(4, 11), COIN(0, 11), COIN(0, 8)]); if (t.s.trace.questions.length) t.s.trace.repondre(true); t.bati(); }],
];
describe('Refaire ce que l’on avait commandé', () => {
  const commander = (t: Tel, f: (t: Tel) => void): number => { voir(t); const n = t.s.partie.pas; f(t); return t.s.partie.pas - n; };
  it.each(COMMANDER)('%s, deux heures après : le chantier reprend où il en était', (_n, f) => {
    const t = telephone(base);
    const n = commander(t, f);
    passer(t, 3);
    const la = ouverts(t);
    expect(la.length).toBeGreaterThan(0);
    for (let i = 0; i < n; i++) t.s.annuler();
    passer(t, 2);
    for (let i = 0; i < n; i++) t.s.refaire();
    expect(t.s.partie.enTrace).toBe(false);
    passer(t, 0.2);
    expect(ouverts(t)).toEqual(la);
  });
  it.each(COMMANDER)('%s, huit heures après : un tracé, et rien ne se commande avant « Bâtir »', (_n, f) => {
    const t = telephone(base);
    const n = commander(t, f);
    passer(t, 3);
    for (let i = 0; i < n; i++) t.s.annuler();
    passer(t, 8);
    const bois = disponible(t.s.partie.monde).bois;
    for (let i = 0; i < 20 && !t.s.partie.enTrace; i++) t.s.refaire();
    expect(t.s.partie.enTrace).toBe(true);
    expect(t.s.message?.texte).toMatch(/touche Bâtir/);
    passer(t, 12);
    expect(ouverts(t)).toEqual([]);
    expect(disponible(t.s.partie.monde).bois).toBeGreaterThanOrEqual(bois! - 5);
    batir(t);
    passer(t, 0.2);
    expect(ouverts(t).length).toBeGreaterThan(0);
  });
  it('aussitôt, le temps arrêté : il revient commandé, comme avant', () => {
    const t = telephone(base);
    commander(t, COMMANDER[0]![1]);
    t.s.annuler();
    t.s.refaire();
    expect(t.s.partie.enTrace).toBe(false);
  });
});

it('un tracé resté longtemps en attente, puis bâti : Annuler le retire, sans rien rendre à rebâtir', () => {
  const t = telephone(base);
  voir(t);
  t.s.ouvrirConstruire('maison');
  t.murs([COIN(0, 8), COIN(4, 8), COIN(4, 11), COIN(0, 11)]);
  passer(t, 30);
  t.s.construire.terminer();
  for (let i = 0; i < 3; i++) { t.s.annuler(); expect(t.s.partie.enTrace, `${i}`).toBe(false); }
  expect(plan(t.s.partie.etat)).toEqual(plan(base));
  expect(t.s.partie.etat.enceintes ?? []).toEqual(base.enceintes ?? []);
});
describe('un seul mur, et Agrandir', () => {
  const agrandir = (t: Tel): void => { voir(t); t.s.changerOutil('batir'); t.s.selection.choisir({ genre: 'maison', maisonId: base.maisons[0]!.id }); contexte(t.s).actions.find((x) => x.id === 'agrandir')!.faire(); t.glisser([COIN(5, 2), COIN(8, 2)]); batir(t); };
  it('Agrandir, annulé, refait huit heures après : un tracé', () => {
    const t = telephone(base);
    agrandir(t);
    expect(t.s.partie.etat.maisons).not.toEqual(base.maisons);
    passer(t, 3);
    t.s.annuler();
    expect(t.s.partie.enTrace).toBe(false);
    passer(t, 8);
    t.s.refaire();
    expect(t.s.partie.enTrace).toBe(true);
    passer(t, 5);
    expect(ouverts(t)).toEqual([]);
  });
  it('un mur démoli rouvre la maison : Annuler, même tard, la referme bâtie, sans rien commander', () => {
    const t = telephone(base);
    const m = base.maisons[0]!;
    faire(t, (e) => supprimerMur(e, m.id, m.murs![0]!.id) as Resultat);
    passer(t, 30);
    t.s.annuler();
    expect(t.s.partie.enTrace).toBe(false);
    passer(t, 2);
    expect(ouverts(t)).toEqual([]);
  });
});
it('un matériau changé puis annulé trop tard se rebâtit avec « Bâtir »', () => {
  const t = telephone(base);
  faire(t, (e) => changerToit(e, e.maisons[0]!.id, 'bardeaux'));
  passer(t, 24 * 12);
  expect(ouverts(t)).toEqual([]);
  t.s.annuler();
  expect(t.s.partie.enTrace).toBe(true);
});
it('un meuble vendu au marchand ne revient pas quand on annule un geste plus ancien', () => {
  const r = activerMobilier(base);
  if (!r.ok) throw new Error(r.raison);
  const t = telephone(r.etat);
  voir(t);
  COMMANDER[0]![1](t);
  const id = base.meubles[0]!.id;
  const vendu = t.s.partie.ordonner((e) => { const v = vendreMeuble({ ...e, simulation: { ...e.simulation! } }, id); return v.ok ? v : { ok: true as const, etat: { ...e, meubles: e.meubles.filter((m) => m.id !== id), simulation: { ...e.simulation!, faits: e.simulation!.faits!.filter((f) => f.id !== id) } } }; });
  expect(vendu.ok).toBe(true);
  t.s.annuler();
  expect([t.s.partie.enTrace, t.s.partie.etat.meubles.some((m) => m.id === id), t.s.partie.etat.exterieurs.length]).toEqual([false, false, base.exterieurs.length]);
  t.s.refaire();
  expect([t.s.partie.etat.meubles.some((m) => m.id === id), t.s.partie.etat.exterieurs.length]).toEqual([false, base.exterieurs.length + 1]);
});

describe('ce que le vérificateur a trouvé', () => {
  it('une plante enlevée : le jeu ne promet pas six heures, et Annuler la rend à remettre, sans dire qu’il est trop tard', () => {
    const t = telephone(base);
    voir(t);
    t.s.placer({ genre: 'exterieur', type: 'chene', modele: 0 });
    t.batir(o.x - 6, o.y + 6);
    t.bati();
    passer(t, 24 * 3);
    expect(ouverts(t)).toEqual([]);
    t.s.nouvelleAction();
    const id = t.s.partie.etat.exterieurs.find((e) => e.type === 'chene')!.id;
    t.s.appliquer(supprimerExterieur(t.s.partie.etat, id));
    expect(t.s.message?.texte ?? '').not.toMatch(/six heures/);
    passer(t, 0.1);
    t.s.annuler();
    expect(t.s.message?.texte ?? '').not.toMatch(/trop longtemps/);
    expect(t.s.partie.etat.exterieurs.some((e) => e.id === id)).toBe(true);
    expect(ouverts(t)).toEqual([]);
  });
  it('un objet bâti, lui, garde sa promesse', () => {
    const t = telephone(base);
    t.s.appliquer(OTER[0]![1](base));
    expect(t.s.message?.texte).toMatch(/six heures/);
  });
  /** La hutte démolie depuis longtemps, une neuve bâtie puis annulée, et un Annuler de trop. */
  const deTrop = (): { t: Tel; neuve: number } => {
    const t = telephone(base);
    faire(t, OTER[0]![1]);
    passer(t, 8);
    COMMANDER[0]![1](t);
    const neuve = t.s.partie.etat.exterieurs[0]!.y;
    t.s.annuler();
    expect([t.s.partie.enTrace, t.s.partie.etat.exterieurs.length]).toEqual([false, 0]);
    t.s.annuler();
    expect([t.s.partie.enTrace, t.s.partie.etat.exterieurs.length]).toEqual([true, 1]);
    return { t, neuve };
  };
  const barre = (t: Tel): string[] => contexte(t.s).actions.map((x) => x.id);
  it('un Annuler de trop : Refaire le défait, puis rend ce que l’on avait bâti', () => {
    const { t, neuve } = deTrop();
    passer(t, 1);
    expect(t.s.peutRefaire).toBe(true);
    t.s.refaire();
    expect([t.s.partie.enTrace, t.s.partie.etat.exterieurs.length, lireLigne(t.s)?.nom]).toEqual([false, 0, undefined]);
    t.s.refaire();
    expect([t.s.partie.enTrace, t.s.partie.etat.exterieurs.map((e) => e.y)]).toEqual([false, [neuve]]);
    // Et l'on peut encore tout remonter.
    t.s.annuler();
    t.s.annuler();
    expect([t.s.partie.enTrace, t.s.partie.etat.exterieurs.length]).toEqual([true, 1]);
  });
  it('« Effacer le tracé », Échap ou un Annuler encore ne perdent ni ce que Refaire rendait, ni ce qui était démoli', () => {
    for (const geste of [(t: Tel) => t.s.construire.renoncer(), (t: Tel) => { t.s.construire.demanderRetrait(); if (t.s.construire.lireRetrait()) t.s.construire.repondreRetrait(true); }, (t: Tel) => t.s.annuler()]) {
      const { t, neuve } = deTrop();
      const vieille = t.s.partie.etat.exterieurs[0]!.y;
      geste(t);
      const vus = new Set<string>();
      for (let k = 0; k < 10; k++) { t.s.refaire(); vus.add(t.s.partie.etat.exterieurs.map((e) => e.y).join()); }
      expect(vus.has(`${neuve}`)).toBe(true);
      vus.clear();
      for (let k = 0; k < 15; k++) { t.s.annuler(); vus.add(t.s.partie.etat.exterieurs.map((e) => e.y).join()); }
      expect(vus.has(`${vieille}`)).toBe(true);
    }
  });
  it('Annuler pendant ce tracé mène au geste d’avant ; s’il tient encore, la barre s’en va', () => {
    const t = telephone(base);
    COMMANDER[0]![1](t);
    faire(t, (e) => supprimerExterieur(e, e.exterieurs[0]!.id));
    passer(t, 8);
    t.s.annuler();
    expect([lireLigne(t.s)?.nom, barre(t).includes('annuler-ouvrage')]).toEqual(['À rebâtir', true]);
    t.s.refaire();
    expect([t.s.partie.enTrace, t.s.partie.enBrouillon, t.s.construire.retouche, lireLigne(t.s)?.nom]).toEqual([false, false, null, undefined]);
    expect(barre(t)).not.toContain('annuler-ouvrage');
  });
  it('deux commandes refaites trop tard : effacer la première ne perd pas la seconde', () => {
    const t = telephone(base);
    COMMANDER[0]![1](t);
    t.s.placer({ genre: 'exterieur', type: 'hutte_branches', modele: 0 });
    t.batir(o.x - 6, o.y + 11);
    t.bati();
    t.s.annuler();
    t.s.annuler();
    passer(t, 8);
    t.s.refaire();
    t.s.construire.renoncer();
    t.s.refaire();
    batir(t);
    t.s.refaire();
    expect([t.s.partie.enTrace, t.s.partie.etat.exterieurs.length]).toEqual([true, base.exterieurs.length + 2]);
  });
});

describe('le prix montré est celui que l’on prend', () => {
  const HUTTE = (e: EtatJeu): Resultat => supprimerExterieur(e, e.exterieurs.find((x) => x.type === 'hutte_branches')!.id);
  /** La hutte est démolie, le dépôt tient encore : le tracé rendu ne compte que la hutte. */
  const rendu = (): Tel => {
    const t = telephone(base);
    voir(t);
    t.s.placer({ genre: 'exterieur', type: 'aire_depot', modele: 0 });
    t.batir(o.x - 6, o.y + 9);
    t.bati();
    passer(t, 24 * 4);
    expect(ouverts(t)).toEqual([]);
    faire(t, HUTTE);
    faire(t, (e) => supprimerExterieur(e, e.exterieurs.find((x) => x.type === 'aire_depot')!.id));
    passer(t, 8);
    t.s.annuler();
    batir(t);
    passer(t, 24 * 4);
    expect(ouverts(t)).toEqual([]);
    t.s.annuler();
    t.s.annuler();
    expect(t.s.construire.aRebatir).toEqual({ bois: 8 });
    return t;
  };
  it('il suit la partie pendant que le tracé attend, et le dit', () => {
    const t = rendu();
    t.s.partie.reglerVitesse(5);
    for (const d = heure(t); heure(t) - d < 8;) { t.s.partie.avancer(0.2); t.s.avancer(0); }
    expect(t.s.construire.aRebatir.bois).toBeGreaterThan(8);
    expect(t.s.message?.texte).toMatch(/prix a changé/);
    batir(t);
    expect(t.s.partie.enTrace).toBe(false);
  });
  it('le doigt déjà posé quand il change : rien n’est pris, et un second toucher bâtit', () => {
    const t = rendu();
    t.s.construire.appuyer();
    t.s.partie.reglerVitesse(5);
    for (const d = heure(t); heure(t) - d < 8;) { t.s.partie.avancer(0.2); t.s.avancer(0); }
    expect(t.s.construire.aRebatir.bois).toBeGreaterThan(8);
    batir(t);
    expect([t.s.partie.enTrace, t.s.message?.texte]).toEqual([true, 'Le prix a changé : regarde-le, puis touche Bâtir.']);
    expect(ouverts(t)).toEqual([]);
    t.s.construire.appuyer();
    batir(t);
    expect(t.s.partie.enTrace).toBe(false);
  });
  it('périmé au moment de toucher « Bâtir » : rien n’est pris, le nouveau prix se montre, et un second toucher bâtit', () => {
    const t = rendu();
    // Le temps passe sans que l'écran ait eu le moindre moment pour se remettre à jour.
    passer(t, 8);
    expect(t.s.construire.aRebatir).toEqual({ bois: 8 });
    batir(t);
    expect([t.s.partie.enTrace, t.s.message?.texte]).toEqual([true, 'Le prix a changé : regarde-le, puis touche Bâtir.']);
    expect(ouverts(t)).toEqual([]);
    batir(t);
    expect(t.s.partie.enTrace).toBe(false);
    passer(t, 0.1);
    expect(ouverts(t)).toHaveLength(2);
  });
});

it('plus rien avant : Ctrl+Z fait comme le bouton gris, le tracé rendu reste', () => {
  const t = telephone(base);
  faire(t, OTER[0]![1]);
  passer(t, 8);
  t.s.annuler();
  expect([t.s.partie.enTrace, t.s.peutAnnuler]).toEqual([true, false]);
  const vu = plan(t.s.partie.etat);
  t.s.annuler();
  expect([t.s.partie.enTrace, plan(t.s.partie.etat), t.s.construire.retouche, lireLigne(t.s)?.nom]).toEqual([true, vu, 'rebatir', 'À rebâtir']);
});
