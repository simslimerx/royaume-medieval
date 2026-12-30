import { describe, expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { CHAMP } from '../../src/simulation/donnees/travaux';
import { type Annee, accueillant, avec, brancher, depart, jouer, maladroit, jours, nouvelle, ok, phrases, pret, rect, suiveur, vivresDAvant } from './joueur';
import { tracerPiece } from '../modele/outils';
import { verifierComptes } from './verifier';

brancher();
const auJour = (e: EtatJeu, jour: number): EtatJeu => ({ ...e, horloge: { ...e.horloge, jour } });
const personne = (e: EtatJeu) => e.simulation!.personnes[0]!;

describe('le débutant qui suit le jeu', () => {
  it.each([1, 5, 9, 14, 20, 27, 33, 40])('huit ordres le jour 1, le champ conseillé, la première maison, puis ce que disent les alertes : l’hiver passe en santé (pays %i)', { timeout: 90_000 }, (graine) => {
    const suivre = suiveur([10, CHAMP.parPersonne / 10]);
    let finie = 0;
    const a = jouer(nouvelle(graine), 62, (e: EtatJeu, x: Annee) => {
      const r = suivre(e, x);
      if (!finie && r.maisons[0] && M.jourDe(r) > 1 && !S.chantierDe(r, r.maisons[0].id)) finie = Math.floor(M.jourDe(r));
      return r;
    });
    expect(a.santeMin).toBeGreaterThan(0.85);
    expect(a.jourAbri!).toBeLessThan(30);
    expect(finie).toBeGreaterThan(0);
    expect(finie).toBeLessThan(38);
    expect(S.joursDeNourriture(a.etat)).toBeGreaterThan(5);
    verifierComptes(a.etat);
  });
});

describe('le maladroit : une maison plus grande que la caravane', () => {
  it.each([1, 7, 21, 77])('il scie ses planches et la finit, en santé (pays %i)', { timeout: 90_000 }, (graine) => {
    const suite = maladroit();
    let finie = 0;
    const a = jouer(depart(graine), 72, (e, x) => {
      const r = suite(e, x);
      if (!finie && M.jourDe(r) > 1 && !S.chantierDe(r, r.maisons[0]!.id)) finie = Math.floor(M.jourDe(r));
      return r;
    });
    expect(finie).toBeGreaterThan(0);
    expect(a.jourAbri!).toBeLessThan(38);
    expect(a.santeMin).toBeGreaterThan(0.5);
    expect(a.etat.simulation!.bilan.fabrique.planches).toBeGreaterThanOrEqual(64);
    verifierComptes(a.etat);
  });
});

describe('ce qui n’attend pas', () => {
  /** Une maison en priorité, tout sur place, et un champ de légumes dans cette phase. */
  const presse = (phase: 'mure' | 'friche'): EtatJeu => {
    const { e: e0, d } = avec();
    let e = ok(S.creerChamp(auJour(e0, phase === 'mure' ? 20 : 4), rect(d.x + 10, d.y + 24, 6, 6), 'legumes')).etat;
    e = ok(tracerPiece(e, { x: d.x + 24, y: d.y + 14 }, { x: d.x + 27, y: d.y + 17 }, { mur: 'bois', toit: 'chaume', sol: 'terre_battue' })).etat;
    const s = e.simulation!;
    e = { ...e, simulation: { ...s, parcelles: s.parcelles.map((p) => ({ ...p, phase, croissance: phase === 'mure' ? 1 : 0, depuis: s.pas })), stocks: [{ ...s.stocks[0]!, contenu: { ...s.stocks[0]!.contenu, bois: 200, paille: 200, pierre: 60 } }, ...s.stocks.slice(1)] } };
    return ok(S.prioriser(e, e.maisons[0]!.id, 3)).etat;
  };
  it('G1 : un champ mûr se moissonne avant la maison mise en priorité', () => {
    const e = S.avancer(presse('mure'), 24 * 2);
    expect(e.simulation!.parcelles[0]!.phase).not.toBe('mure');
    expect(e.simulation!.bilan.recolte.legumes).toBeGreaterThan(5);
  });
  it('G2 : huit ordres à la suite n’empêchent pas de semer à temps ; « tout de suite » passe devant', () => {
    const { e: e0, d } = avec();
    let e = ok(S.creerChamp(e0, rect(d.x + 8, d.y + 24, 10, 10), 'legumes')).etat;
    let n = 0;
    for (const y of [4, 8, 12, 16, 20, 30, 34, 38]) { const r = S.ordonner(e, S.ID_JOUEUR, { genre: 'glaner', ressource: 'paille', point: { x: d.x + 34, y: d.y + y } }); if (r.ok) { e = r.etat; n++; } }
    expect(n).toBeGreaterThan(4);
    expect(jours(e, 5).simulation!.parcelles[0]!.phase).toBe('pousse');
    // Priorité basse : le joueur a décidé que le champ attendrait.
    const plusTard = ok(S.prioriser(e, e.simulation!.parcelles[0]!.id, 1)).etat;
    expect(S.avancer(plusTard, 1).simulation!.personnes[0]!.activite.cle).toMatch(/^t:/);
    const direct = ok(S.ordonner(e, S.ID_JOUEUR, { genre: 'glaner', ressource: 'paille', point: { x: d.x + 20, y: d.y + 6 } }, { file: false })).etat;
    expect(personne(S.avancer(direct, 0.2)).activite.cle).toMatch(/^t:/);
    // Le bouton « d'abord le champ » : il passe devant, les autres ordres suivent.
    const devant = ok(S.ordonner(plusTard, S.ID_JOUEUR, { genre: 'champ', parcelleId: plusTard.simulation!.parcelles[0]!.id }, { devant: true })).etat;
    expect(personne(devant).ordres).toHaveLength(personne(plusTard).ordres.length + 1);
    expect(personne(devant).ordres[0]!.cle).toMatch(/^p:/);
  });
});

describe('le jeu dit quoi faire, et combien', () => {
  it('la saison passée, un ramassage donné avant s’oublie sans rien dire ; et rien ne parle de l’hiver au printemps suivant', () => {
    const { e: e0 } = avec();
    const ou = S.trouverOu(e0, 'legumes')!;
    let e = ok(S.ordonner(auJour(e0, 11), S.ID_JOUEUR, S.actionsSur(e0, ou.cible).find((a) => a.possible && a.donne[0]?.[0] === 'legumes')!.demande)).etat;
    expect(e.simulation!.taches).toHaveLength(1);
    // L'été est là, et il n'a pas eu le temps d'y aller.
    e = { ...e, horloge: { ...e.horloge, jour: 15 } };
    for (let i = 0; i < 12; i++) { e = S.avancer(e, 1); expect(phrases(e).join(' ')).not.toMatch(/pas la saison/); }
    expect(e.simulation!.taches).toEqual([]);
    expect(personne(e).ordres).toEqual([]);
    const printemps = { ...e0, horloge: { ...e0.horloge, jour: 48 }, simulation: { ...e0.simulation!, moissonne: true as const } };
    expect(S.alertes(printemps).some((a) => a.id === 'ressemer')).toBe(false);
  });
  it('à l’approche de l’hiver, l’alerte de nourriture donne une quantité ; le champ tracé, elle la compte', () => {
    const { e: e0, d } = avec();
    const e = pret(auJour(vivresDAvant(e0), 19));
    const v = S.vivres(e)!;
    expect(v.manque).toBeGreaterThan(5);
    expect(v.aSemer).toBeGreaterThan(20);
    const dite = phrases(e).find((p) => /il faut \d+ jours de nourriture/.test(p))!;
    expect(dite).toContain(`Sème encore ${v.aSemer} m² de légumes`);
    const seme = ok(S.creerChamp(e, rect(d.x + 8, d.y + 24, 10, 10), 'legumes')).etat;
    const s = seme.simulation!;
    const pousse = { ...seme, simulation: { ...s, parcelles: s.parcelles.map((p) => ({ ...p, phase: 'pousse' as const, croissance: 0.5 })) } };
    expect(S.vivres(pousse)!.enTerre).toBeGreaterThan(20);
    expect(S.vivres(pousse)!.manque).toBeLessThan(v.manque - 20);
  });
  it('après la première récolte, il invite à ressemer tant qu’il en est temps', () => {
    const { e: e0, d } = avec();
    const e = ok(S.creerChamp(auJour(e0, 16), rect(d.x + 8, d.y + 24, 6, 6), 'legumes')).etat;
    const s = e.simulation!;
    const apres = { ...e, simulation: { ...s, moissonne: true as const, parcelles: s.parcelles.map((p) => ({ ...p, origine: 'moisson' as const })) } };
    expect(S.alertes(apres).find((a) => a.id === 'ressemer')!.phrase).toMatch(/encore donner une récolte avant l’hiver/);
    expect(S.alertes(auJour(apres, 40)).some((a) => a.id === 'ressemer')).toBe(false);
  });
  it('dès le tracé, une maison trop grande se dit ; la première conseillée, non', () => {
    const { e, d } = avec();
    const plan = (l: number, h: number, jour: number) => { const r = ok(tracerPiece(auJour(e, jour), { x: d.x + 12, y: d.y + 8 }, { x: d.x + 12 + l, y: d.y + 8 + h }, { mur: 'bois', toit: 'chaume', sol: 'terre_battue' })).etat; return S.avantHiver(auJour(e, jour), r.maisons[0]!)!; };
    expect(plan(3, 3, 1)).toMatchObject({ pret: true });
    expect(plan(3, 3, 1).phrase).toBeUndefined();
    expect(plan(6, 5, 20).phrase).toMatch(/^Trop grande pour être prête avant l’hiver : environ \d+ jours de travail, il en reste 1\d\./);
    expect(plan(10, 8, 1).pret).toBe(false);
  });
  it('l’avis d’avant l’hiver compte onze bûches par jour, ce qu’on rapporte en abattant', () => {
    const { e, d } = avec();
    const trace = ok(tracerPiece(e, { x: d.x + 12, y: d.y + 8 }, { x: d.x + 22, y: d.y + 16 }, { mur: 'bois', toit: 'chaume', sol: 'terre_battue' })).etat.maisons[0]!;
    const s = e.simulation!;
    const garni = (bois: number): EtatJeu => ({ ...e, simulation: { ...s, stocks: s.stocks.map((x, i) => (i ? x : { ...x, contenu: { ...x.contenu, bois } })) } });
    const bois = S.devisTrace(e, trace)!.materiaux.find((x) => x.ressource === 'bois')!.voulu;
    expect(bois).toBeGreaterThan(60);
    // Au jour près : le total est arrondi.
    const ecart = S.avantHiver(garni(0), trace)!.jours - S.avantHiver(garni(bois), trace)!.jours;
    expect(Math.abs(ecart - bois / 11)).toBeLessThanOrEqual(1);
  });
  it('un seul compte de bûches, et le bois du feu ne s’y mêle pas', () => {
    const { e: e0, d } = avec();
    let e = ok(tracerPiece(e0, { x: d.x + 20, y: d.y + 14 }, { x: d.x + 24, y: d.y + 18 })).etat;
    e = pret(ok(M.poserMeuble(e, { type: 'foyer', point: { x: d.x + 22, y: d.y + 16 } })).etat);
    const s = e.simulation!;
    e = { ...e, simulation: { ...s, stocks: s.stocks.map((x) => (x.genre === 'foyer' ? { ...x, contenu: { bois: 3 } } : x)) } };
    expect(S.quantiteDe(e, 'bois')).toBe(43);
    expect(S.inventaire(e)).toEqual(S.disponible(e));
  });
  it('qui dort ne se fait pas gronder de manquer de sommeil', () => {
    const { e } = avec();
    const s = e.simulation!;
    const dit = (genre: 'dormir' | 'oisif'): boolean => S.alertes({ ...e, simulation: { ...s, personnes: [{ ...s.personnes[0]!, besoins: { ...s.personnes[0]!.besoins, sommeil: 1 }, activite: { genre, etape: 'faire' } }] } }).some((a) => /manque de sommeil/.test(a.phrase));
    expect(dit('oisif')).toBe(true);
    expect(dit('dormir')).toBe(false);
  });
});

describe('les visiteurs, éteints par défaut', () => {
  it('ni journalier, ni marchand, ni phrase qui en parle ; le messager, lui, vient', { timeout: 60_000 }, () => {
    const dites = new Set<string>();
    let e = pret(ok(M.poserExterieur(nouvelle(1), { type: 'hutte_branches', point: { x: M.carteDe(nouvelle(1))!.depart.x + 14, y: M.carteDe(nouvelle(1))!.depart.y + 10 } })).etat);
    const s = e.simulation!;
    e = { ...e, simulation: { ...s, stocks: [{ ...s.stocks[0]!, contenu: { ...s.stocks[0]!.contenu, pain: 400 } }] } };
    let messager = false;
    for (let i = 0; i < 20 * 6; i++) {
      e = S.avancer(e, 4);
      messager ||= e.simulation!.personnes.some((p) => p.visite);
      expect(e.simulation!.personnes.some((p) => p.venue || p.etal)).toBe(false);
      for (const p of phrases(e)) dites.add(p);
    }
    expect(messager).toBe(true);
    expect([...dites].filter((p) => /marchand|journalier|babillard|engage/i.test(p))).toEqual([]);
    expect(S.visiteursActifs(e)).toBe(false);
    expect(S.lireCommerce(e)).toBeNull();
    expect(S.attrait(e)).toMatchObject({ pret: false, phrase: '' });
  });
  it('allumés, le réglage se relit ; éteint, ceux d’une version d’essai reprennent la route', { timeout: 60_000 }, () => {
    let e = accueillant(1);
    expect(ok(S.activerVisiteurs(e)).etat).toBe(e);
    expect(ok(M.deserialiser(M.serialiser(e)) as { ok: true; etat: EtatJeu }).etat.simulation!.visiteurs).toBe(true);
    for (let i = 0; i < 60 && !e.simulation!.personnes.some((p) => p.etal); i++) e = S.avancer(e, 3);
    expect(e.simulation!.personnes.some((p) => p.etal)).toBe(true);
    const { visiteurs: _visiteurs, ...sans } = e.simulation!;
    expect(jours({ ...e, simulation: sans }, 1.5).simulation!.personnes.some((p) => p.etal)).toBe(false);
  });
});
