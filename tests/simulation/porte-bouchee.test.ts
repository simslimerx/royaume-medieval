import { describe, expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import { domaine } from '../../src/jeu/banc/domaine';
import { avecSim, batiTout, donner } from '../../src/jeu/banc/ferme';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { comparer, ecarts } from './comptes';
import { brancher, ok, refus } from './joueur';

/** Une aire de dépôt posée devant l'unique porte : on mourait de faim chez soi, à vingt mètres du pain. Décision du créateur : enfermé, on sort par la fenêtre, sinon on ouvre le mur et on le refait. */
brancher();
const D = domaine();
const maison = D.e.maisons.find((h) => h.id === D.maison)!;
/** Le milieu de la porte, au bas d'une pièce de cinq mètres sur cinq. */
const porte = { x: D.o.x + 4.5, y: D.o.y + 7 };
const poser = (e: EtatJeu, type: string, dx: number, dy: number) => M.poserExterieur(e, { type, point: { x: porte.x + dx, y: porte.y + dy } });
const lui = (e: EtatJeu): S.Personne => e.simulation!.personnes.find((p) => p.id === S.ID_JOUEUR)!;
const chezLui = (e: EtatJeu, faim: number): EtatJeu => avecSim(e, { personnes: e.simulation!.personnes.map((p) => (p.id === S.ID_JOUEUR ? { ...p, x: porte.x, y: porte.y - 2.5, chemin: [], besoins: { ...p.besoins, faim } } : p)) });

describe('la porte d’une maison', () => {
  it('ne se bouche pas : l’objet qui ne laisserait pas sortir est refusé, à côté il se pose', () => {
    expect(maison.ouvertures.filter((o) => o.type === 'porte')).toHaveLength(1);
    for (const type of ['aire_depot', 'grenier_pilotis']) expect(refus(poser(D.e, type, 0.9, 1.7) as S.ResultatTache)).toMatch(/porte/);
    expect(poser(D.e, 'aire_depot', 0.9, 4.5).ok).toBe(true);
    expect(poser(D.e, 'aire_depot', 5, 1.7).ok).toBe(true);
    // Une petite chose à côté du seuil n'empêche personne de passer.
    expect(poser(D.e, 'lanterne_jardin', 1.4, 0.6).ok).toBe(true);
  });
  it('une seconde porte reste libre : on peut condamner la première', () => {
    const e = ok(M.poserOuvertureAuPoint(D.e, 'porte', { x: D.o.x + 7, y: D.o.y + 4.5 }, 1)).etat;
    expect(poser(e, 'aire_depot', 0.9, 1.7).ok).toBe(true);
  });
  it('déplacer un objet ne la bouche pas non plus', () => {
    const e = ok(poser(D.e, 'aire_depot', 0.9, 6)).etat;
    const r = M.deplacerExterieur(e, e.exterieurs.at(-1)!.id, { x: porte.x + 0.9, y: porte.y + 1.7 });
    expect(r.ok && r.bloque).toBe(true);
    // Il s'arrête où l'on peut encore sortir.
    const la = donner(batiTout((r as { etat: EtatJeu }).etat), 'pain', 30, { x: porte.x + 5, y: porte.y + 6 });
    expect(lui(S.avancer(chezLui(la, 0.6), 6)).besoins.faim).toBeLessThan(0.4);
  });
  /** L'aire de dépôt est là depuis une version qui l'acceptait. */
  const bouchee = (depart: EtatJeu = D.e): { e: EtatJeu; id: string } => {
    const la = ok(poser(depart, 'aire_depot', 0.9, 8)).etat;
    const id = la.exterieurs.at(-1)!.id;
    return { id, e: donner(batiTout({ ...la, exterieurs: la.exterieurs.map((x) => (x.id === id ? { ...x, x: porte.x + 0.9, y: porte.y + 1.7 } : x)) }), 'pain', 30, { x: porte.x + 5, y: porte.y + 6 }) };
  };
  const alerte = (e: EtatJeu) => S.alertes(e).find((a) => a.id.startsWith('enferme:'));
  /** Minute par minute, jusqu'à ce qu'il soit dehors : les minutes passées à l'ouvrage, et le bâti qui ne bouge pas. */
  function sortir(e0: EtatJeu, max = 600): { e: EtatJeu; minutes: number; total: number } {
    let [e, minutes, total] = [e0, 0, 0];
    const bati = JSON.stringify(e0.simulation!.batis);
    const compte = ecarts(e0);
    while (!lui(e).sorti && total < max) {
      e = S.avancer(e, 1 / 60);
      total++;
      if (lui(e).activite.genre === 'se_frayer' && lui(e).activite.etape === 'faire') minutes++;
    }
    expect(lui(e).sorti).toBeDefined();
    expect(JSON.stringify(e.simulation!.batis)).toBe(bati);
    comparer(compte, e, 'en sortant');
    return { e, minutes, total };
  }
  const sansFenetre = (e: EtatJeu): EtatJeu => ({ ...e, maisons: e.maisons.map((h) => ({ ...h, ouvertures: h.ouvertures.filter((o) => o.type !== 'fenetre') })) });

  it('dans une partie d’avant, où elle l’est déjà : il sort par la fenêtre, et l’alerte mène à l’objet tant qu’il est là', () => {
    const ouverte = M.poserOuvertureAuPoint(D.e, 'fenetre', { x: D.o.x + 7, y: D.o.y + 4.5 }, 1.5);
    const { e, id } = bouchee(ouverte.ok ? ouverte.etat : D.e);
    expect(e.maisons.some((h) => h.id === D.maison && h.ouvertures.some((o) => o.type === 'fenetre'))).toBe(true);
    expect(alerte(chezLui(e, 0))).toBeUndefined();
    const pris = S.avancer(chezLui(e, 0.4), 0.2);
    expect(lui(pris).activite.genre).not.toBe('se_frayer');
    const r = sortir(chezLui(e, 0.6));
    expect(r.minutes).toBeGreaterThanOrEqual(9);
    expect(r.minutes).toBeLessThanOrEqual(11);
    expect(M.pieceSous(r.e, lui(r.e))).toBeNull();
    expect(alerte(r.e)).toMatchObject({ ou: { x: porte.x + 0.9, y: porte.y + 1.7 }, phrase: 'Tu étais enfermé : tu es sorti par la fenêtre. Quelque chose bouche la sortie. Déplace ce qui est devant la porte.' });
    const mange = S.avancer(r.e, 4);
    expect(lui(mange).besoins.faim).toBeLessThan(0.4);
    // Il n'y retourne pas, et ne recommence pas ; on le dit toujours.
    let x = mange;
    for (let h = 0; h < 72; h++) { x = S.avancer(x, 1); expect(lui(x).activite.genre).not.toBe('se_frayer'); }
    expect(alerte(x)).toBeDefined();
    expect(alerte(S.avancer(ok(M.supprimerExterieur(x, id)).etat, 2))).toBeUndefined();
  });
  it('sans fenêtre, il ouvre le mur et le refait : une heure et demie, rien de créé ni de perdu, et le plan ne change pas', () => {
    const { e } = bouchee(sansFenetre(D.e));
    const r = sortir(chezLui(e, 0.6));
    expect(r.minutes).toBeGreaterThanOrEqual(89);
    expect(r.minutes).toBeLessThanOrEqual(91);
    expect(r.e.maisons).toBe(e.maisons);
    expect(alerte(r.e)!.phrase).toMatch(/^Tu étais enfermé : tu es sorti en ouvrant le mur\. Quelque chose bouche la sortie\./);
  });
  it('avec du pain et de l’eau dedans, il n’a rien à casser', () => {
    const { e } = bouchee(sansFenetre(D.e));
    let x = donner(chezLui(e, 0.6), 'pain', 10, { x: porte.x, y: porte.y - 2 });
    for (let h = 0; h < 12; h++) { x = S.avancer(x, 1); expect(lui(x).activite.genre).not.toBe('se_frayer'); }
    expect(lui(x).besoins.faim).toBeLessThan(0.5);
  });
  it('un ordre qui l’attend dehors suffit', () => {
    const { e } = bouchee(sansFenetre(D.e));
    const r = S.ordonner(chezLui(e, 0), S.ID_JOUEUR, { genre: 'aller', vers: { x: porte.x + 6, y: porte.y + 9 } });
    expect(r.ok).toBe(true);
    expect(sortir((r as { etat: EtatJeu }).etat).total).toBeLessThan(140);
  });
  it.each([['palissade', 60], ['haie', 60]] as const)('enfermé dans un enclos de %s : il l’ouvre et le referme en une heure', (type, minutes) => {
    const c = { x: D.o.x + 30, y: D.o.y + 24 };
    const carre = [{ x: c.x - 3, y: c.y - 3 }, { x: c.x + 3, y: c.y - 3 }, { x: c.x + 3, y: c.y + 3 }, { x: c.x - 3, y: c.y + 3 }];
    const enclos = batiTout(ok(M.creerTraceObjet(donner(D.e, 'pain', 30, { x: porte.x + 5, y: porte.y + 6 }), { type, points: carre, ferme: true })).etat);
    const r = sortir(avecSim(enclos, { personnes: enclos.simulation!.personnes.map((p) => (p.id === S.ID_JOUEUR ? { ...p, ...c, chemin: [], besoins: { ...p.besoins, faim: 0.6 } } : p)) }));
    expect(Math.abs(r.minutes - minutes)).toBeLessThanOrEqual(1);
    expect(r.e.traces).toBe(enclos.traces);
    expect(alerte(r.e)!.phrase).toMatch(/en ouvrant la clôture/);
  });
  it('sauvé et relu pendant qu’il ouvre le mur : la même suite', () => {
    const { e } = bouchee(sansFenetre(D.e));
    let x = S.avancer(chezLui(e, 0.6), 0.5);
    expect(lui(x).activite.genre).toBe('se_frayer');
    const relue = ok(M.deserialiser(M.serialiser(x)) as { ok: true; etat: EtatJeu }).etat;
    x = S.avancer(x, 3);
    expect(lui(S.avancer(relue, 3))).toEqual(lui(x));
    expect(lui(ok(M.deserialiser(M.serialiser(x)) as { ok: true; etat: EtatJeu }).etat).sorti).toEqual(lui(x).sorti);
  });
  it('fermée par une palissade en U : il ouvre le mur puis la palissade, et l’alerte mène devant la porte', () => {
    const [x, y] = [porte.x, porte.y];
    const pose = donner(sansFenetre(D.e), 'pain', 30, { x: x + 5, y: y + 9 });
    const u = [{ x: x - 2, y: y + 0.1 }, { x: x - 2, y: y + 3 }, { x: x + 2, y: y + 3 }, { x: x + 2, y: y + 0.1 }];
    const e = S.avancer(chezLui(batiTout(ok(M.creerTraceObjet(pose, { type: 'palissade', points: u })).etat), 0.6), 0.4);
    const a = alerte(e);
    expect(a).toMatchObject({ niveau: 'grave', phrase: 'Tu es enfermé : des murs ou une clôture ferment la sortie. Ouvre un passage devant la porte.' });
    expect(Math.hypot(a!.ou!.x - x, a!.ou!.y - y)).toBeLessThan(1);
    expect(lui(S.avancer(e, 6)).besoins.faim).toBeLessThan(0.4);
  });
});
