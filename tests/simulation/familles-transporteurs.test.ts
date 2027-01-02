import { beforeAll, describe, expect, it, vi } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import type { IdRessource } from '../../src/donnees/ressources';
import type { EtatJeu } from '../../src/jeu/contrat';
import { domaine, donnerLAge, familles, jusqua, quandIlsAttendent, uneFamille, uneVieilleFamille } from '../../src/jeu/banc/domaine';
import { engagerA, sansSouci } from '../../src/jeu/banc/entrepots';
import { avecSim, batiTout, donner } from '../../src/jeu/banc/ferme';
import { auRang, regler, unVillage, village } from '../../src/jeu/banc/village';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { ok } from './joueur';

/** Les familles et les transporteurs dans le même pays : chacun chez soi. */
beforeAll(() => { M.brancherCarte(generateur, climatPour); S.lecturesSeveres(true); });
vi.setConfig({ testTimeout: 600_000 });
const LUI = 'ouvrier-0';
const de = (e: EtatJeu, id: string): S.Personne => e.simulation!.personnes.find((p) => p.id === id)!;
const seuls = (e: EtatJeu): EtatJeu => avecSim(e, { familles: { ...e.simulation!.familles!, prochaine: Number.MAX_SAFE_INTEGER } });
const relu = (e: EtatJeu): EtatJeu => { const r = M.deserialiser(M.serialiser(e)); if (!r.ok) throw new Error(r.raison); expect(r.reparations).toEqual([]); return r.etat; };
const quantite = (e: EtatJeu, meubleId: string, r: IdRessource): number => e.simulation!.stocks.find((s) => s.objetId === meubleId)?.contenu[r] ?? 0;
/** Minute par minute, pendant `heures` : tout ce que cette personne a fait. */
function suivre(e: EtatJeu, id: string, heures: number): { e: EtatJeu; genres: Set<string>; quand: number[] } {
  const [genres, quand] = [new Set<string>(), [] as number[]];
  let q = e;
  for (let k = 0; k < heures * 12; k++) {
    q = S.avancer(q, 1 / 12);
    const a = de(q, id).activite;
    genres.add(a.genre);
    if (a.genre === 'porter') quand.push(q.horloge.heure);
  }
  return { e: q, genres, quand };
}

describe('la maison où vit une famille', () => {
  it('on n’y range plus rien, on n’y prend plus rien ; la quantité réglée attend son retour', () => {
    const { vide, o } = domaine();
    let e = quandIlsAttendent(domaine().e);
    e = ok(M.poserMeuble(e, { type: 'caisse', point: { x: o.x + 29, y: o.y + 5.6 } })).etat;
    const caisse = e.meubles.at(-1)!.id;
    e = sansSouci(seuls(batiTout(e)));
    e = avecSim(e, { stocks: e.simulation!.stocks.map((s) => (s.objetId === caisse ? { ...s, contenu: { legumes: 5 } } : s)) });
    e = ok(S.reglerEntrepot(e, `maison/${vide}`, 'legumes', 20)).etat;
    expect(S.lireEntrepots(e).some((l) => l.maisonId === vide)).toBe(true);
    e = engagerA(donner(e, 'legumes', 30, { x: o.x + 29, y: o.y + 9 }), 'transporteur', { x: o.x + 28, y: o.y + 10 });
    // Personne n'y vit : le transporteur la remplit.
    expect(quantite(S.avancer(e, 24), caisse, 'legumes')).toBeGreaterThan(15);
    const f = familles(e).find((x) => x.etape === 'attend')!;
    let la = ok(S.logerFamille(e, f.id, vide)).etat;
    expect(S.lireEntrepots(la).some((l) => l.maisonId === vide)).toBe(false);
    expect(S.lireEntrepot(la, `maison/${vide}`)).toBeNull();
    for (let j = 0; j < 3; j++) {
      la = S.avancer(la, 24);
      // Ils se gâtent un peu ; personne n'en apporte ni n'en prend.
      expect(quantite(la, caisse, 'legumes')).toBeGreaterThan(4.7);
      expect(quantite(la, caisse, 'legumes')).toBeLessThanOrEqual(5);
    }
    expect(la.simulation!.entrepots).toHaveLength(1);
    expect(relu(la)).toEqual(la);
  });
});

describe('le grenier et la planche d’une famille', () => {
  it('sont à elle : le même compte, qu’un transporteur range à côté ou qu’il n’y ait personne', () => {
    const { o } = domaine();
    // Une seule maisonnée d'artisans, et des tas à ranger tout autour de chez eux.
    let e = sansSouci(seuls(regler(unVillage(1), {}, { metier: 'boulanger', bourse: 250 })));
    e = donner(donner(e, 'bois', 24, { x: o.x + 12, y: o.y + 11 }), 'pierre', 12, { x: o.x + 16, y: o.y + 11 });
    const avec = engagerA(e, 'transporteur', { x: o.x + 12, y: o.y + 9 });
    let planche = false;
    let [a, b] = [e, avec];
    for (let h = 0; h < 72; h++) {
      [a, b] = [S.avancer(a, 1), S.avancer(b, 1)];
      planche ||= S.planchesDeVente(b).length > 0;
      expect(S.planchesDeVente(b)).toEqual(S.planchesDeVente(a));
    }
    expect(planche).toBe(true);
    const compte = (x: EtatJeu) => familles(x).map((f) => [f.id, f.bourse, f.compte!.grenier, f.compte!.cote]);
    expect(compte(b)).toEqual(compte(a));
    // Aucun coffre des familles n'est un lieu où le joueur règle quoi que ce soit.
    expect(S.lireEntrepots(b).some((l) => /famille-/.test(l.cle))).toBe(false);
  });
});

describe('un transporteur prêté à un chef de famille', () => {
  it('ne porte rien pour toi tant qu’il est chez eux, même avec une consigne ; il s’y remet en revenant', () => {
    const { o } = domaine();
    let e = sansSouci(seuls(regler(unVillage(1), {}, { bourse: 250 })));
    e = engagerA(e, 'transporteur', { x: o.x + 10, y: o.y + 9 });
    e = donner(donner(e, 'bois', 60, { x: o.x + 14, y: o.y + 9 }), 'pierre', 40, { x: o.x + 18, y: o.y + 9 });
    // De la place à coup sûr : la caravane peut être pleine.
    e = batiTout(ok(M.poserExterieur(e, { type: 'bucher', point: { x: o.x + 12, y: o.y + 11 } })).etat);
    e = avecSim(e, { personnes: e.simulation!.personnes.map((p) => (p.id === LUI ? { ...p, consignes: [{ travaux: ['ranger'] }] } : p)) });
    const f = familles(e)[0]!;
    e = avecSim(e, { familles: { ...e.simulation!.familles!, village: { ...village(e), bras: { famille: f.id, personne: LUI, prix: 20, depuis: e.simulation!.pas, etape: 'demande' } } } });
    expect(suivre(e, LUI, 5).genres.has('porter')).toBe(true);
    const oui = ok(S.repondreBras(e, true)).etat;
    // Une heure pour poser ce qu'il tenait et s'y rendre.
    const la = suivre(S.avancer(oui, 1), LUI, 48);
    expect(village(la.e).bras?.etape).toBe('la');
    expect([...la.genres]).not.toContain('porter');
    expect([...la.genres]).not.toContain('conduire');
    const retour = ok(S.rappelerBras(la.e)).etat;
    expect(suivre(retour, LUI, 14).genres.has('porter')).toBe(true);
  });
});

describe('un ouvrier qui fonde sa famille', () => {
  it('laisse au joueur l’âne qu’il menait', () => {
    const { o, pre } = domaine();
    let e = sansSouci(seuls(auRang(unVillage(1), 3, 12)));
    e = engagerA(e, 'transporteur', { x: o.x + 10, y: o.y + 9 });
    const s = e.simulation!;
    const [ane] = s.attelage!.betes;
    e = avecSim(e, {
      attelage: { ...s.attelage!, betes: s.attelage!.betes.map((b) => (b.id === ane!.id ? { ...b, meneur: LUI, x: o.x + 11, y: o.y + 9 } : b)) },
      personnes: s.personnes.map((p) => (p.id === LUI ? { ...p, contrat: { ...p.contrat!, depuis: s.pas - 200 * 1440 } } : p)),
    });
    e = jusqua(e, (x) => familles(x).some((f) => f.fondateur === LUI), 24 * 60);
    const f = familles(e).find((x) => x.fondateur === LUI)!;
    e = avecSim(e, { attelage: { ...e.simulation!.attelage!, betes: e.simulation!.attelage!.betes.map((b) => (b.id === ane!.id ? { ...b, meneur: LUI } : b)) }, personnes: e.simulation!.personnes.map((p) => (p.id === LUI ? { ...p, mene: { bete: ane!.id, avec: 'bat' as const } } : p)) });
    e = avecSim(e, { familles: { ...e.simulation!.familles!, familles: familles(e).map((x) => (x.id === f.id ? { ...x, surface: 90 } : x)) } });
    let parti: EtatJeu | null = null;
    for (let y = pre.y - 4; y < pre.y + 24 && !parti; y++) for (let x = pre.x; x < pre.x + 25 && !parti; x++) { const c = { x, y, l: 12, h: 10 }; if (S.trierParcelle(e, f.id, c)?.valide) parti = ok(S.installerFamille(e, f.id, 'loue', c)).etat; }
    expect(parti).not.toBeNull();
    expect(de(parti!, LUI)).toBeUndefined();
    expect(parti!.simulation!.attelage!.betes.find((b) => b.id === ane!.id)!.meneur).toBeUndefined();
  });
});

describe('ma famille et les transporteurs', () => {
  it('un enfant regarnit les entrepôts aux heures où il aide, et joue le reste du jour', () => {
    const { o } = domaine();
    let e = uneFamille();
    const enfant = e.simulation!.personnes.find((p) => p.parente?.parents?.includes(S.ID_JOUEUR) && !e.simulation!.lignee!.enfants.some((x) => x.id === p.id) && (e.simulation!.pas - p.vie!.ne!) / 69120 < 12)!;
    e = ok(M.poserExterieur(e, { type: 'bucher', point: { x: o.x + 12, y: o.y + 13 } })).etat;
    const bucher = e.exterieurs.at(-1)!.id;
    e = sansSouci(batiTout(e));
    e = donner(e, 'bois', 200, { x: o.x + 18, y: o.y + 13 });
    e = ok(S.reglerEntrepot(e, `objet/${bucher}`, 'bois', 40)).etat;
    // Lui seul : les autres se tiennent tranquilles.
    e = avecSim(e, { personnes: e.simulation!.personnes.map((p) => (p.id === enfant.id ? { ...p, autonome: true } : { ...p, autonome: false })) });
    const { quand } = suivre(e, enfant.id, 24);
    expect(quand.length).toBeGreaterThan(0);
    // Parti à la fin de son heure, il finit son voyage.
    for (const h of quand) expect((h >= 8.4 && h < 10.75) || (h >= 14.9 && h < 17.25)).toBe(true);
  });
  it('un vieux transporteur au repos range encore : c’est un travail doux', () => {
    const { o } = domaine();
    let e = ok(M.poserExterieur(uneFamille(), { type: 'bucher', point: { x: o.x + 12, y: o.y + 13 } })).etat;
    e = sansSouci(batiTout(e));
    e = donner(engagerA(e, 'transporteur', { x: o.x + 12, y: o.y + 9 }), 'bois', 24, { x: o.x + 14, y: o.y + 9 });
    e = donnerLAge(e, LUI, 66);
    e = avecSim(e, { personnes: e.simulation!.personnes.map((p) => (p.id === LUI ? { ...p, vie: { ...p.vie, retraite: true } } : p)) });
    expect(suivre(e, LUI, 6).genres.has('porter')).toBe(true);
  });
  it('passer la main : ce qui était confié revient à la maison, et tout se relit', () => {
    const base = uneVieilleFamille();
    const [ane] = base.simulation!.attelage!.betes;
    const aine = S.lireLignee(base) && base.simulation!.personnes.find((p) => p.id === 'enfant-1')!;
    let e = avecSim(base, { personnes: base.simulation!.personnes.map((p) => (p.id === aine!.id ? { ...p, vocation: 'transporteur' as const } : p)) });
    e = ok(S.choisirHeritier(ok(S.confier(e, aine!.id, { bete: ane!.id })).etat, aine!.id)).etat;
    expect(relu(e)).toEqual(e);
    const apres = ok(S.passerLaMain(e)).etat;
    expect(apres.simulation!.personnes.every((p) => p.confie === undefined)).toBe(true);
    expect(S.avancer(apres, 24).simulation!.attelage!.betes.find((b) => b.id === ane!.id)).toBeDefined();
  });
});
