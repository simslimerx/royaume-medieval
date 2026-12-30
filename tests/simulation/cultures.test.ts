import { describe, expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { lireSimulation } from '../../src/simulation/sauvegarde';
import { periodesSeches, pointDEau } from '../../src/simulation/eau';
import { ouvrir } from '../../src/simulation/monde';
import { FICHES_VERIFIEES } from './cultures-outils';
import { type Annee, avec, brancher, depart, jouer, jours, nouvelle, ok, passif, phrases, pret, rect, refus, toucherPour } from './joueur';
import { verifierComptes } from './verifier';

brancher();
S.lecturesSeveres(true);
const allumer = (e: EtatJeu): EtatJeu => ok(S.activerCultures(e)).etat;
const auJour = (e: EtatJeu, jour: number, heure = 8): EtatJeu => ({ ...e, horloge: { ...e.horloge, jour, heure } });
const modifier = (e: EtatJeu, f: (p: S.Parcelle) => S.Parcelle): EtatJeu => ({ ...e, simulation: { ...e.simulation!, parcelles: e.simulation!.parcelles.map(f) } });
const parcelle = (e: EtatJeu) => e.simulation!.parcelles[0]!;
const semer = (e: EtatJeu, culture: S.IdCulture, l = 6, h = 6, dx = 10, dy = 24): EtatJeu => { const d = M.carteDe(e)!.depart; return ok(S.creerChamp(e, rect(d.x + dx, d.y + dy, l, h), culture)).etat; };

describe('éteint, rien ne change', () => {
  it('les nouvelles cultures se refusent, le conseil reste les légumes, et rien n’entre dans l’état', () => {
    const { e, d } = avec();
    expect(refus(S.creerChamp(e, rect(d.x + 10, d.y + 24, 5, 5), 'raves'))).toMatch(/ne se sème pas encore/);
    expect(S.cultures(e).map((c) => c.id).sort()).toEqual(['ble', 'legumes']);
    expect(S.cultureConseillee(e).culture).toBe('legumes');
    expect(S.cuisineDuJour(e)).toBeNull();
    expect(S.secheresse(e)).toBeNull();
    expect(S.repasDe(e, S.ID_JOUEUR)).toBeNull();
    expect(S.recettes(e)).toEqual([]);
    const apres = jours(semer(e, 'legumes'), 3).simulation!;
    expect(apres.cuisine).toBeUndefined();
    expect(apres.parcelles[0]).not.toHaveProperty('soif');
  });
  it('allumer une seconde fois rend l’état lui-même', () => {
    const e = allumer(nouvelle(1));
    expect(ok(S.activerCultures(e)).etat).toBe(e);
    expect(S.culturesActives(e)).toBe(true);
  });
});

describe('les cultures', () => {
  it('douze fiches, chacune rend sa semence, sauf la vigne, que l’on ne replante pas, et se dit en bon français', () => {
    expect(S.ORDRE_CULTURES).toHaveLength(12);
    expect([...S.ORDRE_CULTURES].sort()).toEqual(Object.keys(S.TOUTES_CULTURES).sort());
    for (const id of S.ORDRE_CULTURES) {
      const f = S.TOUTES_CULTURES[id];
      if (f.vivace) expect(f.recolte.graines_plants, id).toBeUndefined();
      else expect(f.recolte.graines_plants! * Math.max(...Object.values(f.sols)), id).toBeGreaterThan(f.graines);
      expect(f.phrase).toMatch(/^[A-ZÀ-Ü].*\.$/);
    }
    for (const [id, m] of Object.entries(FICHES_VERIFIEES)) expect(S.TOUTES_CULTURES[id as S.IdCulture].mots, id).toMatchObject(m!);
  });
  it('chacune se sème, pousse et se récolte ; le compte est bon et le garde-manger sait d’où cela vient', { timeout: 60_000 }, () => {
    for (const c of ['raves', 'choux', 'pois', 'oignons', 'herbes', 'seigle', 'orge', 'avoine'] as const) {
      let e = modifier(semer(allumer(nouvelle(1)), c), (p) => ({ ...p, phase: 'mure', croissance: 1 }));
      expect(S.champs(e)[0]).toMatchObject({ espece: c, nom: S.TOUTES_CULTURES[c].nom, culture: ['seigle', 'orge', 'avoine'].includes(c) ? 'ble' : 'legumes' });
      e = jours(e, 1.5);
      expect(parcelle(e).phase, c).not.toBe('mure');
      expect(S.cuisineDuJour(e)!.gardeManger[c]!, c).toBeGreaterThan(1);
      verifierComptes(e, c);
    }
  });
  it('alterner rend un peu plus, après des pois davantage ; la même deux fois de suite, rien', () => {
    let e = modifier(semer(allumer(nouvelle(1)), 'pois'), (p) => ({ ...p, phase: 'mure', croissance: 1 }));
    e = jours(e, 1.5);
    expect(parcelle(e).avant).toBe('pois');
    const mure = (avant: S.IdCulture | undefined): S.Champ => S.champs(modifier(e, ({ avant: _a, ...p }) => ({ ...p, culture: 'raves', phase: 'mure', croissance: 1, fait: 0, ...(avant && { avant }) })))[0]!;
    const sans = mure(undefined).recolte[0]![1];
    expect(mure('raves').recolte[0]![1]).toBeCloseTo(sans);
    expect(mure('raves').alterne).toBeUndefined();
    expect(mure('choux').recolte[0]![1]).toBeCloseTo(sans * 1.05);
    expect(mure('pois').recolte[0]![1]).toBeCloseTo(sans * 1.1);
  });
  it('la dernière culture choisie reste en valeur, et se relit d’une sauvegarde', () => {
    let e = allumer(nouvelle(1));
    expect(S.derniereCulture(e)).toBe(S.cultureConseillee(e).culture);
    e = semer(e, 'choux');
    expect(S.derniereCulture(e)).toBe('choux');
    expect(S.cultures(e).filter((c) => c.derniere).map((c) => c.id)).toEqual(['choux']);
    e = ok(S.changerCulture(e, parcelle(e).id, 'seigle')).etat;
    expect(S.derniereCulture(e)).toBe('seigle');
    expect(lireSimulation(JSON.parse(JSON.stringify(e.simulation)))).toEqual(e.simulation);
  });
  it('changer à tout moment : ce qui pousse est perdu, et on le dit avant ; ce qui est mûr se récolte d’abord', { timeout: 60_000 }, () => {
    const e0 = semer(allumer(nouvelle(1)), 'raves');
    const id = parcelle(e0).id;
    expect(S.perteSiChange(e0, id)).toMatchObject({ question: false, perdu: [] });
    const vert = modifier(e0, (p) => ({ ...p, phase: 'pousse', croissance: 0.5 }));
    const q = S.perteSiChange(vert, id)!;
    expect(q.question).toBe(true);
    expect(q.phrase).toMatch(/^Tes raves ne sont pas mûres : tu perdrais environ \d+ paniers de légumes, et le travail déjà fait\.$/);
    const change = ok(S.changerCulture(vert, id, 'pois')).etat;
    expect(parcelle(change)).toMatchObject({ culture: 'pois', phase: 'friche', croissance: 0 });
    let mur = modifier(e0, (p) => ({ ...p, phase: 'mure', croissance: 1 }));
    expect(S.perteSiChange(mur, id)).toMatchObject({ question: false, perdu: [], phrase: 'Tes raves se récoltent d’abord : rien n’est perdu.' });
    mur = ok(S.changerCulture(mur, id, 'pois')).etat;
    expect(S.champs(mur)[0]).toMatchObject({ espece: 'raves', ensuite: 'pois' });
    expect(parcelle(ok(S.changerCulture(mur, id, 'raves')).etat).ensuite).toBeUndefined();
    const apres = jours(mur, 1.5);
    expect(parcelle(apres)).toMatchObject({ culture: 'pois', avant: 'raves' });
    expect(apres.simulation!.bilan.recolte.legumes).toBeGreaterThan(5);
    verifierComptes(apres);
    expect(S.perteSiChange(e0, 'rien')).toBeNull();
  });
  it('au premier gel, les choux tiennent plus longtemps que les légumes', () => {
    const tenu = (c: S.IdCulture): number => {
      let e = modifier(semer(allumer(nouvelle(1)), c), (p) => ({ ...p, phase: 'pousse', croissance: 0.1 }));
      e = auJour(e, 38);
      for (let j = 38; j < 45; j++) { if (parcelle(e).phase !== 'pousse') return j; e = jours(e, 1); }
      return 45;
    };
    expect(tenu('choux')).toBeGreaterThan(tenu('legumes'));
  });
  it('le lin attend un tisserand', () => {
    const { e, d } = avec();
    expect(refus(S.creerChamp(allumer(e), rect(d.x + 10, d.y + 24, 5, 5), 'lin'))).toMatch(/tisserand/);
  });
});

describe('seul, toujours le plus facile', () => {
  it('le conseil est facile en toute saison où l’on sème, et varie une fois qu’il y en a assez', () => {
    const e = allumer(nouvelle(1));
    for (let j = 0; j < 48; j++) {
      const c = S.cultureConseillee(auJour(e, j));
      expect(S.TOUTES_CULTURES[c.culture].difficulte, `jour ${j}`).toBe('facile');
      expect(c.phrase).toMatch(/^[A-ZÀ-Ü].*\.$/);
    }
    expect(S.cultureConseillee(e).culture).toBe('raves');
    const autre = S.cultureConseillee(semer(e, 'raves', 10, 7)).culture;
    expect(['pois', 'choux']).toContain(autre);
  });
  it('le reste est visible, marqué « plus tard » avec sa raison ; les alertes parlent de raves', () => {
    const e = allumer(nouvelle(1));
    const vues = S.cultures(e);
    expect(vues).toHaveLength(12);
    expect(vues.filter((c) => c.conseillee)).toHaveLength(1);
    for (const c of vues) expect(!!c.plusTard, c.id).toBe(c.difficulte !== 'facile');
    const s = e.simulation!;
    const vide = { ...e, simulation: { ...s, stocks: s.stocks.map((x) => ({ ...x, contenu: { graines_plants: 8 } })) } };
    expect(phrases(vide).join(' ')).toMatch(/trace un champ de raves de \d+ m², elles poussent en 8 jours/);
  });
});

/** Un pays et un jour où il fait sec en été, un an après. */
function auSec(): { e: EtatJeu; jour: number; fin: number } {
  for (let g = 1; g < 40; g++) {
    const p = periodesSeches(g, 1).find((x) => x.debut % 48 >= 12 && x.debut % 48 < 26);
    if (!p) continue;
    const e = auJour(allumer(nouvelle(g)), p.debut - 3);
    const s = e.simulation!;
    return { e: { ...e, simulation: { ...s, pas: s.pas + 40 * 1440 } }, jour: p.debut, fin: p.fin };
  }
  throw new Error('aucun pays sec');
}
const enPousse = (e: EtatJeu, c: S.IdCulture, dx = 10, croissance = 0.1): EtatJeu => { const n = e.simulation!.parcelles.length; const r = semer(e, c, 6, 6, dx); return { ...r, simulation: { ...r.simulation!, parcelles: r.simulation!.parcelles.map((p, i) => (i === n ? { ...p, phase: 'pousse', croissance } : p)) } }; };

describe('les périodes sèches', () => {
  it('jamais au premier printemps, en été surtout, toujours les mêmes pour un pays', () => {
    let [ete, reste] = [0, 0];
    for (let g = 1; g <= 200; g++) for (let a = 0; a < 3; a++) {
      const l = periodesSeches(g, a);
      expect(l).toEqual(periodesSeches(g, a));
      for (const p of l) {
        expect(p.debut).toBeGreaterThanOrEqual(12);
        expect(p.debut % 48).toBeLessThan(38);
        expect(p.fin - p.debut).toBeLessThanOrEqual(a ? 5 : 3);
        if (p.debut % 48 >= 12 && p.debut % 48 < 26) ete++; else reste++;
      }
    }
    expect(ete / 600).toBeGreaterThan(0.6);
    expect(reste).toBeLessThan(ete / 3);
  });
  it('elle s’annonce, jaunit les champs, ralentit la pousse sans tout prendre, puis s’en va', { timeout: 60_000 }, () => {
    const { e: e0, jour, fin } = auSec();
    expect(S.secheresse(e0)).toBeNull();
    const veille = auJour(e0, jour - 1);
    expect(S.secheresse(veille)).toMatchObject({ enCours: false, dans: 1 });
    expect(phrases(veille).some((p) => /^Il fera sec dans 1 jour,/.test(p))).toBe(true);
    let e = enPousse(enPousse(auJour(e0, jour, 0), 'choux'), 'seigle', 20);
    e = jours(e, 2);
    const [choux, seigle] = S.champs(e) as [S.Champ, S.Champ];
    expect(choux.soif!).toBeGreaterThan(seigle.soif ?? 0);
    expect(phrases(e).join(' ')).toMatch(/Il fait sec : arrose ton champ de choux, ou sème plus près de la rivière\.|Il fait sec et l’eau est loin de ton champ de choux/);
    e = jours(e, fin - jour);
    expect(parcelle(e).phase).toBe('pousse');
    expect(parcelle(e).soin).toBeGreaterThan(0.5);
    expect(S.secheresse(e)).toBeNull();
    expect(S.champs(e)[0]!.soif ?? 0).toBeLessThan(0.5);
  });
  it('arroser : il va au puits, verse case après case, et la terre reste humide', { timeout: 60_000 }, () => {
    const { e: e0, jour } = auSec();
    const d = M.carteDe(e0)!.depart;
    let e = pret(ok(M.poserExterieur(e0, { type: 'puits', point: { x: d.x + 20, y: d.y + 22 } })).etat);
    e = enPousse(auJour(e, jour, 8), 'choux');
    const id = parcelle(e).id;
    expect(refus(S.ordonner(auJour(e, jour - 3), S.ID_JOUEUR, { genre: 'arroser', parcelleId: id }))).toMatch(/Il pleut assez/);
    expect(pointDEau(ouvrir(e), parcelle(e))!.genre).toBe('puits');
    e = S.avancer(e, 4);
    const sec = S.avancer(e, 5);
    e = ok(S.ordonner(e, S.ID_JOUEUR, { genre: 'arroser', parcelleId: id }, { file: false })).etat;
    let milieu = false;
    for (let i = 0; i < 20 && !S.champs(e)[0]!.arrose; i++) { e = S.avancer(e, 0.25); if (e.simulation!.cuisine!.arrosages[id]) milieu = true; }
    expect(milieu).toBe(true);
    expect(S.champs(e)[0]!.arrose).toBe(true);
    expect(refus(S.ordonner(e, S.ID_JOUEUR, { genre: 'arroser', parcelleId: id }))).toMatch(/encore humide/);
    expect(S.champs(S.avancer(e, 5))[0]!.soif ?? 0).toBeLessThan(S.champs(sec)[0]!.soif!);
    // Tout se relit d'une sauvegarde.
    expect(lireSimulation(JSON.parse(JSON.stringify(e.simulation)))).toEqual(e.simulation);
  });
});

let rangements = 0;
/** Le débutant passif, qui sème ce que le jeu conseille : le premier jour, puis quand une alerte le lui redit. */
function passifQuiEcoute(range = true): (e: EtatJeu, a: Annee) => EtatJeu {
  const base = passif();
  rangements = 0;
  let premier = true;
  return (e0, a) => {
    let e = base(e0, a);
    const d = M.carteDe(e)!.depart;
    if (premier) {
      premier = false;
      e = ok(S.changerCulture(e, parcelle(e).id, S.cultureConseillee(e).culture)).etat;
    }
    const dit = /(?:de|encore) (\d+) m²/.exec(S.alertes(e).filter((x) => ['nourriture', 'ressemer', 'provisions'].includes(x.id)).map((x) => x.phrase).join(' '))?.[1];
    if (dit && e.simulation!.parcelles.length < 3 && e.simulation!.parcelles.every((p) => p.phase === 'pousse' || p.phase === 'mure')) {
      const r = S.creerChamp(e, rect(d.x + 8 + (e.simulation!.parcelles.length === 1 ? 0 : 12), d.y + (e.simulation!.parcelles.length === 1 ? 12 : 24), 10, Math.min(10, Math.ceil(+dit / 10))), S.cultureConseillee(e).culture);
      if (r.ok) e = r.etat;
    }
    // « Garde au moins vingt bûches » : il ramasse du bois.
    if (S.alertes(e).some((x) => x.id === 'bois')) e = toucherPour(e, 'bois') ?? e;
    // « Dis « Tout ranger » » : un seul toucher.
    if (range && S.alertes(e).some((x) => x.id === 'tout_ranger')) { const r = S.ordonner(e, S.ID_JOUEUR, { genre: 'ranger' }); if (r.ok) { e = r.etat; rangements++; } }
    return e;
  };
}
describe('l’équilibre, réglage allumé', () => {
  // Vingt pays avec MESURE=1 ; six suffisent d'ordinaire.
  it.each(Array.from({ length: process.env['MESURE'] ? 20 : 6 }, (_, i) => i * 2 + 1))('un débutant passif qui suit les conseils passe la première année en santé, période sèche comprise (pays %i)', { timeout: 300_000 }, (graine) => {
    const a = jouer(allumer(depart(graine)), 60, passifQuiEcoute());
    if (process.env['MESURE']) console.log(`PAYS ${graine} sante ${a.santeMin.toFixed(2)} vivres ${S.joursDeNourriture(a.etat).toFixed(1)} moral ${a.etat.simulation!.personnes[0]!.moral.toFixed(2)} rangé ${rangements} perdu ${(a.etat.simulation!.bilan.perdu.legumes ?? 0).toFixed(1)} sec ${JSON.stringify(periodesSeches(graine, 0))}`);
    expect(a.santeMin).toBeGreaterThan(0.85);
    expect(S.joursDeNourriture(a.etat)).toBeGreaterThan(3);
    verifierComptes(a.etat);
  });
  it.each(Array.from({ length: process.env['MESURE'] ? 20 : 2 }, (_, i) => i * 2 + 1))('même s’il ne range jamais, il passe l’année : il en perd seulement davantage (pays %i)', { timeout: 300_000 }, (graine) => {
    const a = jouer(allumer(depart(graine)), 60, passifQuiEcoute(false));
    if (process.env['MESURE']) console.log(`SANS RANGER ${graine} sante ${a.santeMin.toFixed(2)} vivres ${S.joursDeNourriture(a.etat).toFixed(1)} perdu ${(a.etat.simulation!.bilan.perdu.legumes ?? 0).toFixed(1)}`);
    expect(a.santeMin).toBeGreaterThan(0.85);
    expect(S.joursDeNourriture(a.etat)).toBeGreaterThan(0.5);
  });
});
