import { describe, expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import { RECETTES_EXTERIEUR } from '../../src/donnees/recettes';
import { avoirDe } from '../../src/simulation/avoir';
import * as S from '../../src/simulation';
import type { Contenu, Personne } from '../../src/simulation/contrat';
import { EQUIPEMENT_PUITS, SOIF } from '../../src/simulation/donnees/soif';
import { vigueur } from '../../src/simulation/gens';
import { eauLaPlusProche } from '../../src/simulation/terre';
import { type Annee, brancher, depart, jouer, maladroit, ok, passif, pret, refus } from './joueur';
import { tracerPiece } from '../modele/outils';
import { verifierComptes } from './verifier';
import { A_BOUT } from '../../src/simulation/donnees/besoins';

brancher();
const moi = (e: EtatJeu): Personne => e.simulation!.personnes.find((p) => p.id === S.ID_JOUEUR)!;
const allume = (graine = 1): EtatJeu => ok(S.activerSoif(depart(graine))).etat;
const changer = (e: EtatJeu, plus: Partial<Personne>): EtatJeu => ({ ...e, simulation: { ...e.simulation!, personnes: e.simulation!.personnes.map((p) => (p.id === S.ID_JOUEUR ? { ...p, ...plus } : p)) } });
const soif = (e: EtatJeu, v: number): EtatJeu => changer(e, { besoins: { ...moi(e).besoins, soif: v } });
const eau = (e: EtatJeu, plus: object): EtatJeu => ({ ...e, simulation: { ...e.simulation!, soif: { ...e.simulation!.soif!, ...plus } } });
const recevoir = (e: EtatJeu, c: Contenu): EtatJeu => {
  const s = e.simulation!;
  const total = (a: Contenu): Contenu => Object.fromEntries([...new Set([...Object.keys(a), ...Object.keys(c)])].map((r) => [r, (a[r as 'bois'] ?? 0) + (c[r as 'bois'] ?? 0)]));
  return { ...e, simulation: { ...s, bilan: { ...s.bilan, depart: total(s.bilan.depart) }, stocks: s.stocks.map((x, i) => (i ? x : { ...x, contenu: total(x.contenu) })) } };
};
/** Avance minute après minute jusqu'à ce que ce soit vrai ; échoue au bout de `heures`. */
const jusqua = (e: EtatJeu, vrai: (e: EtatJeu) => boolean, heures = 24): EtatJeu => {
  for (let i = 0; i < heures * 12; i++) { if (vrai(e)) return e; e = S.avancer(e, 1 / 12); }
  throw new Error('trop long');
};
const alerte = (e: EtatJeu, id: string) => S.alertes(e).find((a) => a.id === id);
/** Ces pays n'ont pas une goutte d'eau à 400 mètres du départ. */
const SANS_EAU = [10, 31];

describe('éteinte', () => {
  it('rien ne s’écrit, rien ne se lit', () => {
    const e = S.avancer(depart(1), 30);
    expect(e.simulation!.soif).toBeUndefined();
    expect(moi(e).besoins).not.toHaveProperty('soif');
    expect(S.lireSoif(e)).toBeNull();
    expect(S.jaugeDeSoif(e)).toBeNull();
    expect(M.serialiser(e)).not.toMatch(/"soif"|outres/);
    refus(S.boireMaintenant(e)); refus(S.creuserPuitsDeFortune(e)); refus(S.faireCruche(e)); refus(S.faireOutre(e));
  });
  it('allumée dans un pays déjà commencé : jauge pleine, dix jours tranquilles, tout le reste pareil', { timeout: 60_000 }, () => {
    const vieux = S.avancer(depart(10), 50);
    const e = ok(S.activerSoif(vieux)).etat;
    expect(ok(S.activerSoif(e)).etat).toBe(e);
    const { soif: _soif, ...reste } = e.simulation!;
    expect(reste).toEqual(vieux.simulation);
    expect(S.jaugeDeSoif(e)).toMatchObject({ part: 1, mot: 'Bien' });
    expect(S.lireSoif(e)).toMatchObject({ repit: 10 });
    expect(alerte(e, 'soif_nouvelle')!.phrase).toMatch(/boire chaque jour/);
    const apres = S.avancer(e, 24 * 9);
    expect(moi(apres).besoins.soif).toBeLessThanOrEqual(SOIF.plafond);
    expect(vigueur({ ...moi(apres), besoins: { ...moi(apres).besoins, soif: 0 } })).toBe(vigueur(moi(apres)));
    expect(ok(M.deserialiser(M.serialiser(apres)) as { ok: true; etat: EtatJeu }).etat.simulation!.soif).toEqual(apres.simulation!.soif);
  });
});

describe('une journée', () => {
  it('on boit à peu près une fois par jour, tout seul, sans jamais être gêné', { timeout: 60_000 }, () => {
    let e = allume();
    let [fois, haut] = [0, 0];
    for (let i = 0; i < 24 * 6 * 10; i++) {
      const avant = moi(e).besoins.soif ?? 0;
      e = S.avancer(e, 1 / 6);
      const s = moi(e).besoins.soif!;
      if (s < avant - 0.2) fois++;
      haut = Math.max(haut, s);
    }
    expect(fois).toBeGreaterThanOrEqual(8);
    expect(fois).toBeLessThanOrEqual(15);
    expect(haut).toBeLessThan(0.7);
    verifierComptes(e);
  });
  it('au bord de l’eau, il boit et remplit son outre ; un ordre l’y envoie tout de suite', () => {
    const e0 = eau(soif(allume(), 0.3), { cruches: {}, outres: { [S.ID_JOUEUR]: 1 } });
    const e = ok(S.remplirOutre(e0)).etat;
    const plein = jusqua(e, (x) => x.simulation!.soif!.outres[S.ID_JOUEUR] === 4);
    expect(moi(plein).besoins.soif).toBeLessThan(0.05);
    expect(moi(S.avancer(plein, 0.5)).ordres).toEqual([]);
    expect(refus(S.remplirOutre(plein))).toMatch(/déjà pleine/);
    expect(refus(S.boireMaintenant(plein))).toMatch(/Pas besoin/);
    const boit = jusqua(ok(S.boireMaintenant(e0)).etat, (x) => moi(x).besoins.soif! < 0.05, 1);
    expect(boit.simulation!.soif!.outres[S.ID_JOUEUR]).toBe(0);
  });
});

describe('l’outre et la cruche', () => {
  it('l’outre se coud d’une peau, et permet une demi-journée au loin sans quitter l’ouvrage', { timeout: 60_000 }, () => {
    expect(refus(S.faireOutre(allume()))).toMatch(/peau/);
    let e = ok(S.faireOutre(recevoir(allume(), { peaux: 1 }))).etat;
    e = jusqua(e, (x) => x.simulation!.soif!.outres[S.ID_JOUEUR] !== undefined);
    expect(e.simulation!.soif!.ouvrage).toBeUndefined();
    verifierComptes(e);
    const loin = (gorgees: number): number => {
      let x = eau(soif(e, 0.58), { cruches: {}, outres: gorgees ? { [S.ID_JOUEUR]: gorgees } : {} });
      const o = { x: moi(x).x, y: moi(x).y };
      let max = 0;
      for (let i = 0; i < 12 * 12; i++) { x = S.avancer(x, 1 / 12); if (moi(x).activite.genre === 'boire') max = Math.max(max, Math.hypot(moi(x).x - o.x, moi(x).y - o.y)); }
      expect(moi(x).besoins.soif).toBeLessThan(0.4);
      return max;
    };
    expect(loin(4)).toBeLessThan(25);
    expect(loin(0)).toBeGreaterThan(30);
  });
  it('la cruche : un bouton la commande, il la remplit de lui-même, et l’on y boit', { timeout: 60_000 }, () => {
    const e0 = allume();
    expect(refus(S.faireCruche(e0))).toMatch(/maison/);
    const d = M.carteDe(e0)!.depart;
    let e = ok(tracerPiece(e0, { x: d.x + 25, y: d.y + 12 }, { x: d.x + 29, y: d.y + 15 }, { mur: 'bois', toit: 'chaume', sol: 'bois' })).etat;
    e = pret(ok(M.poserOuvertureAuPoint(e, 'porte', { x: d.x + 27, y: d.y + 15 }, 1, undefined, 'porte_planches')).etat);
    e = eau(e, { cruches: {} });
    expect(alerte(e, 'eau_loin')!.remede).toMatchObject({ genre: 'cruche' });
    e = pret(ok(S.faireCruche(e)).etat);
    const id = e.meubles.at(-1)!.id;
    expect(alerte(e, 'eau_loin')).toBeUndefined();
    // Il ne buvait plus que du vin : l'eau qu'il boit au puits en remplissant la cruche lui éclaircit la tête.
    e = soif({ ...e, simulation: { ...e.simulation!, vin: { depuis: 0, millesimes: [], verres: { [S.ID_JOUEUR]: { pas: e.simulation!.pas, sec: 3 } } } } }, 0.05);
    e = jusqua(ok(S.remplirCruche(e, id)).etat, (x) => x.simulation!.soif!.cruches[id] === 8);
    expect(e.simulation!.vin!.verres[S.ID_JOUEUR]!.sec).toBeUndefined();
    expect(S.lireSoif(e)!.reserves).toMatchObject([{ id, gorgees: 8, plein: 8 }]);
    expect(refus(S.remplirCruche(e, id))).toMatch(/pleine/);
    e = jusqua(soif(changer(e, { x: d.x + 27, y: d.y + 14, chemin: [] }), 0.65), (x) => moi(x).besoins.soif! < 0.1, 3);
    expect(e.simulation!.soif!.cruches[id]).toBe(7);
    // Presque vide : il y retourne sans qu'on le lui dise.
    expect(alerte(e, `soif:${S.ID_JOUEUR}`)).toBeUndefined();
    e = jusqua(eau(e, { cruches: { [id]: 1 } }), (x) => x.simulation!.soif!.cruches[id] === 8, 72);
    e = ok(M.supprimerMeuble(e, id)).etat;
    expect(S.avancer(e, 1).simulation!.soif!.cruches[id]).toBeUndefined();
  });
});

describe('l’équipement du puits dans la caravane', () => {
  it('ce que demande la recette, en plus du baluchon, avec sa corde et son seau ; éteinte, rien de plus', () => {
    const { materiaux } = EQUIPEMENT_PUITS;
    expect(materiaux).toEqual(RECETTES_EXTERIEUR.puits_fortune!.materiaux);
    const [sans, avec] = [depart(1), allume(1)];
    const en = (e: EtatJeu, r: 'pierre' | 'bois'): number => S.quantiteDe(e, r);
    for (const r of ['pierre', 'bois'] as const) expect(en(avec, r) - en(sans, r)).toBe(materiaux[r]);
    expect(S.lireSoif(avec)!.equipement).toMatchObject({ objets: [{ id: 'corde_puits' }, { id: 'seau_puits' }], pret: true });
    verifierComptes(avec);
    const valeur = (e: EtatJeu): number => avoirDe(e).total;
    expect(valeur(avec) / valeur(sans) - 1).toBeLessThan(0.01);
    // Un pays déjà commencé ne reçoit rien.
    const vieux = S.avancer(sans, 30);
    expect(ok(S.activerSoif(vieux)).etat.simulation!.stocks).toEqual(vieux.simulation!.stocks);
  });
});
describe('loin de toute eau', () => {
  it.each(SANS_EAU)('l’eau du départ tient un mois, le jeu prévient, et un seul bouton donne un puits (pays %i)', { timeout: 120_000 }, (graine) => {
    let e = recevoir(allume(graine), { pain: 60 });
    expect(eauLaPlusProche(e, moi(e), 200)).toBeNull();
    expect(e.simulation!.soif!.cruches).toEqual({ caravane: 30 });
    const a = alerte(e, 'eau_absente')!;
    expect(a.phrase).toMatch(/^Il n’y a pas d’eau près de chez toi, et il t’en reste pour 30 jours : creuse un puits de fortune, ta caravane a apporté tout ce qu’il faut\.$/);
    expect(a.remede).toEqual({ genre: 'puits', nom: 'Creuser un puits de fortune' });
    e = ok(S.creuserPuitsDeFortune(e)).etat;
    // Rien à ramasser d'abord.
    expect(e.simulation!.taches).toEqual([]);
    expect(refus(S.creuserPuitsDeFortune(e))).toMatch(/déjà commandé/);
    expect(S.lireSoif(e)!.puits).toBe(true);
    const puits = e.exterieurs.at(-1)!;
    expect(puits.type).toBe('puits_fortune');
    let sante = 1;
    let jour = 0;
    for (let i = 0; i < 30; i++) {
      e = S.avancer(e, 24);
      sante = Math.min(sante, moi(e).sante);
      if (!jour && S.estFait(e, puits.id)) jour = i + 1;
    }
    expect(jour, 'puits fait').toBeGreaterThan(0);
    expect(jour).toBeLessThan(15);
    expect(sante).toBeGreaterThan(0.9);
    expect(moi(e).besoins.soif).toBeLessThan(0.7);
    expect(alerte(e, 'eau_absente')).toBeUndefined();
    verifierComptes(e);
  });
  it('sans eau du tout, la bière puis le vin désaltèrent, avec leur petit entrain', () => {
    for (const r of ['biere', 'vin'] as const) {
      const e = soif(eau(recevoir(allume(10), { [r]: 1 }), { cruches: {} }), 0.65);
      const b = jusqua(e, (x) => moi(x).besoins.soif! < 0.1, 4);
      expect(b.simulation!.bilan.mange[r]).toBeCloseTo(0.05);
      expect(moi(b).moral).toBeGreaterThan(moi(e).moral);
      verifierComptes(b);
    }
  });
  it('sans jamais boire : on travaille moins bien, puis la santé baisse, deux fois plus doucement que de faim ; prévenu bien avant', { timeout: 120_000 }, () => {
    // Sans une pierre : il ne peut pas creuser son puits.
    const plein = eau(allume(10), { cruches: {} });
    let e: EtatJeu = { ...plein, simulation: { ...plein.simulation!, stocks: plein.simulation!.stocks.map((s) => ({ ...s, contenu: { pain: 10 } })) } };
    const jours: Record<string, number> = {};
    const noter = (k: string, vrai: boolean): void => { if (vrai) jours[k] ??= Math.round((e.simulation!.pas / 1440) * 10) / 10; };
    for (let i = 0; i < 24 * 20 && !jours['plancher']; i++) {
      // Nourri et reposé : la soif seule.
      e = S.avancer(e, 1);
      e = changer(e, { besoins: { faim: 0, sommeil: 0, froid: 0, repos: 0, soif: moi(e).besoins.soif ?? 0 } });
      noter('alerte', !!alerte(e, `soif:${S.ID_JOUEUR}`));
      noter('gene', moi(e).besoins.soif! > 0.7);
      noter('sante', moi(e).sante < 1);
      noter('plancher', moi(e).sante <= A_BOUT.plancher);
    }
    expect(jours['alerte']).toBeLessThan(jours['gene']!);
    expect(jours['gene']).toBeLessThan(jours['sante']!);
    expect(jours['sante']).toBeGreaterThan(1.5);
    // Jamais à zéro (décision du créateur) : au plancher, il garde le lit.
    expect(jours['plancher']! - jours['sante']!).toBeGreaterThan(11);
    expect(moi(e).sante).toBe(A_BOUT.plancher);
    expect(alerte(e, `soif:${S.ID_JOUEUR}`)).toMatchObject({ niveau: 'grave', remede: { genre: 'puits' } });
    expect(e.simulation!.personnes.some((p) => p.id === S.ID_JOUEUR)).toBe(true);
    const base = { ...moi(e), sante: 1 };
    const part = (s: number): number => vigueur({ ...base, besoins: { ...base.besoins, soif: s } }) / vigueur({ ...base, besoins: { ...base.besoins, soif: 0 } });
    expect([part(0.7), part(0.85), part(1)].map((x) => Math.round(x * 100))).toEqual([100, 85, 70]);
    expect(jours['alerte']).toBeGreaterThan(1);
    expect(jours['alerte']).toBeLessThan(2.5);
  });
});

describe('le puits qu’il creuse de lui-même', () => {
  /** Il ne reste que huit jours d'eau : au matin suivant, il s'y met. */
  const decide = (graine: number): EtatJeu => jusqua(eau(recevoir(allume(graine), { pain: 60 }), { cruches: { caravane: 8 } }), (e) => !!e.simulation!.soif!.puits && e.simulation!.chantiers.length > 0, 30);
  const leur = (e: EtatJeu) => e.exterieurs.find((x) => x.id === e.simulation!.soif!.puits)!;
  it('l’annonce le dit ; hors d’un champ, d’un chemin et des murs ; et la sauvegarde s’en souvient', () => {
    const e = decide(10);
    expect(leur(e).type).toBe('puits_fortune');
    expect(M.estAMoi(e, leur(e).x, leur(e).y)).toBe(true);
    expect(M.solPeintEn(e, leur(e))).toBeNull();
    expect(alerte(e, 'puits_seul')).toMatchObject({ phrase: 'Ton personnage creuse un puits de fortune : l’eau allait manquer.', remede: { genre: 'annuler_puits' } });
    expect(ok(M.deserialiser(M.serialiser(e)) as { ok: true; etat: EtatJeu }).etat.simulation!.soif).toEqual(e.simulation!.soif);
    const fait = S.avancer(e, 24 * 8);
    expect(S.estFait(fait, leur(fait).id)).toBe(true);
    expect(alerte(fait, 'puits_seul')).toBeUndefined();
    verifierComptes(fait);
  });
  it('annulé, il ne recommence pas, et le bouton reste ; déplacé, il creuse là où on l’a mis ; commencé, on ne l’annule plus', { timeout: 60_000 }, () => {
    const e = decide(10);
    const sans = ok(S.annulerPuits(e)).etat;
    expect(leur(sans)).toBeUndefined();
    const plusTard = S.avancer(sans, 24 * 3);
    expect(plusTard.exterieurs.some((x) => x.type === 'puits_fortune')).toBe(false);
    expect(alerte(plusTard, 'eau_absente')!.remede!.genre).toBe('puits');
    ok(S.creuserPuitsDeFortune(plusTard));
    verifierComptes(plusTard);
    const { id, x, y } = leur(e);
    const ailleurs = [[4, 0], [0, 4], [-4, 0], [0, -4]].map(([dx, dy]) => M.deplacerExterieur(e, id, { x: x + dx!, y: y + dy! })).find((r) => r.ok && Math.hypot(r.etat.exterieurs.find((q) => q.id === id)!.x - x, r.etat.exterieurs.find((q) => q.id === id)!.y - y) > 2)!;
    const la = ok(ailleurs).etat;
    const fini = S.avancer(la, 24 * 8);
    expect(S.estFait(fini, id)).toBe(true);
    expect(S.faitDe(fini, id)).toMatchObject({ x: leur(la).x, y: leur(la).y });
    const commence = jusqua(e, (z) => (z.simulation!.chantiers.find((c) => c.id === id)?.fait ?? 0) > 0, 72);
    expect(refus(S.annulerPuits(commence))).toMatch(/déjà commencé/);
  });
  it('dans un ancien pays sans eau, il s’y met avant la fin des dix jours : la soif ne le gêne pas', { timeout: 60_000 }, () => {
    const vieux = S.avancer(recevoir(depart(10), { pain: 60, pierre: 40, bois: 30 }), 50);
    let e = eau(ok(S.activerSoif(vieux)).etat, { cruches: {} });
    let [pose, bati, haut] = [0, 0, 0];
    for (let h = 1; h <= 24 * 20 && !bati; h++) {
      e = S.avancer(e, 1);
      if (!pose && e.simulation!.soif!.puits) pose = h / 24;
      if (pose && S.estFait(e, e.simulation!.soif!.puits!)) bati = h / 24;
      haut = Math.max(haut, moi(e).besoins.soif!);
    }
    if (process.env['MESURE']) console.log({ pose, bati, haut, sante: moi(e).sante });
    expect(pose).toBeGreaterThan(6);
    expect(pose).toBeLessThan(9);
    expect(bati).toBeGreaterThan(0);
    expect(haut).toBeLessThan(0.7);
    expect(moi(e).sante).toBe(1);
    verifierComptes(e);
  });
  it('près de la rivière, ou sans de quoi le bâtir, il ne pose rien', { timeout: 60_000 }, () => {
    const pres = S.avancer(eau(allume(1), { cruches: { caravane: 5 } }), 48);
    expect(pres.simulation!.soif!.puits).toBeUndefined();
    const e = eau(allume(10), { cruches: { caravane: 5 } });
    const vide = { ...e, simulation: { ...e.simulation!, stocks: e.simulation!.stocks.map((s) => ({ ...s, contenu: { pain: 10 } })) } };
    expect(S.avancer(vide, 48).simulation!.soif!.puits).toBeUndefined();
  });
});

describe('la première année, avec la soif', () => {
  const jouerAvec = (e: EtatJeu, qui: 'passif' | 'maladroit', bouton = false): Annee => {
    const suite = qui === 'passif' ? passif() : maladroit();
    let touche = false;
    return jouer(e, 62, (x: EtatJeu, a: Annee) => {
      const r = suite(x, a);
      // Une seule fois, le bouton que montre l'alerte.
      const p = bouton && !touche && alerte(r, 'eau_absente')?.remede ? S.creuserPuitsDeFortune(r) : null;
      if (!p?.ok) return r;
      touche = true;
      return p.etat;
    });
  };
  /** Le soixante-deuxième jour tombe en pleine moisson, à quelques heures près d'un pays à l'autre : on compte les vivres une fois le champ rentré. */
  const moissonRentree = (e: EtatJeu): EtatJeu => (e.simulation!.parcelles.some((p) => p.phase === 'mure') ? jusqua(e, (x) => x.simulation!.parcelles.every((p) => p.phase !== 'mure'), 36) : e);
  // Mesuré sur les pays 1 à 20 (sauf le 10, sans eau) : toit au plus un jour plus tard ; la santé ne descend pas plus bas.
  it.each([5, 6, 20])('le passif et le maladroit s’en sortent comme sans elle (pays %i)', { timeout: 200_000 }, (graine) => {
    for (const qui of ['passif', 'maladroit'] as const) {
      const [avant, apres] = [jouerAvec(depart(graine), qui), jouerAvec(allume(graine), qui)];
      expect(apres.santeMin, qui).toBeGreaterThan(Math.min(0.9, avant.santeMin) - 0.15);
      expect(apres.jourAbri! - avant.jourAbri!, qui).toBeLessThanOrEqual(3);
      const rentre = moissonRentree(apres.etat);
      expect(S.joursDeNourriture(rentre), qui).toBeGreaterThan(40);
      verifierComptes(rentre);
    }
  });
  it.each(SANS_EAU)('sans une goutte à 400 mètres, et sans rien toucher, il creuse lui-même et passe l’hiver (pays %i)', { timeout: 200_000 }, (graine) => {
    for (const qui of ['passif', 'maladroit'] as const) {
      const a = jouerAvec(allume(graine), qui);
      expect(a.santeMin, qui).toBeGreaterThan(0.7);
      expect(S.estFait(a.etat, a.etat.simulation!.soif!.puits!), qui).toBe(true);
    }
  });
  it.each(SANS_EAU)('sans une goutte à 400 mètres, il touche le bouton une fois, et passe l’hiver (pays %i)', { timeout: 200_000 }, (graine) => {
    for (const qui of ['passif', 'maladroit'] as const) {
      const a = jouerAvec(allume(graine), qui, true);
      // Le passif ne coupe jamais de bois : les bûches de plus du départ (`BUCHES_EN_PLUS`) le mènent jusqu'au bout de l'hiver.
      expect(a.santeMin, qui).toBeGreaterThan(0.7);
      expect(a.etat.exterieurs.some((x) => x.type === 'puits_fortune' && S.estFait(a.etat, x.id)), qui).toBe(true);
    }
  });
});
