import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import { creerExemple } from '../../src/jeu/interface/royaume/exemple';
import { modelesDe, motDe } from '../../src/jeu/interface/construire/modeles';
import { COMMUN, LOUER, PERSO, VENDRE, sectionsDe } from '../../src/jeu/interface/construire/sections';
import { tracerZone } from '../../src/jeu/interface/construire/zones';
import * as S from '../../src/simulation';
import { telephone } from './outils';

/** Construire, Zones : peindre la zone commune et les zones personnelles (`dictee.ts`). */
let village: EtatJeu;
beforeAll(() => { const e = creerExemple('village'); const r = S.activerTerres({ ...e, simulation: { ...e.simulation!, pas: Math.max(1, e.simulation!.pas) } }); if (!r.ok) throw new Error(r.raison); village = { ...r.etat, simulation: { ...r.etat.simulation!, familles: r.etat.simulation!.familles ?? { familles: [], venues: 0 } } }; }, 120000);
beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());
type Tel = ReturnType<typeof telephone>;
const etat = (t: Tel): EtatJeu => t.s.partie.etat;
const de = (t: Tel, sorte: S.SorteZone): S.Zone[] => S.lesZones(etat(t))!.filter((z) => z.sorte === sorte);
const cases = (z: S.Zone): number => z.masque.lignes.reduce((n, l) => { for (let i = 0; i < l.length; i += 2) n += l[i + 1]! - l[i]!; return n; }, 0);
const moi = (): { x: number; y: number } => village.simulation!.personnes.find((p) => p.id === S.ID_JOUEUR)!;
const peindre = (t: Tel): void => {
  const m = moi();
  Object.assign(t.s.camera.vue, { cx: m.x, cy: m.y, echelle: 6 });
  t.glisser([[m.x, m.y], [m.x + 8, m.y]]);
};

describe('peindre à qui est la terre', () => {
  it('le tiroir offre les quatre zones, avec leurs explications', () => {
    const t = telephone(village);
    const c = sectionsDe(etat(t)).find((s) => s.id === 'zones')!.cases.map((x) => x.id);
    expect(c).toEqual(['mon-terrain', 'commun', 'perso', 'louer', 'vendre']);
    for (const q of [COMMUN, PERSO, LOUER, VENDRE]) {
      const m = modelesDe(t.s, q.quoi)[0]!;
      expect([motDe(q.quoi, m), m.infos!.map(([x]) => x)]).toEqual(['Peindre', ['C’est quoi', 'Pourquoi', 'Comment']]);
    }
  });
  it('rien ne bouge : la carte reçoit la même liste d’une image à l’autre, et peut se reposer', () => {
    const t = telephone(village);
    tracerZone(t.s, 'louer');
    const l = t.s.dictee.zonesDeTous;
    expect(l!.length).toBeGreaterThan(0);
    expect(t.s.dictee.zonesDeTous).toBe(l);
    expect(t.s.dictee.cases).toBe(t.s.dictee.cases);
  });
  it('une zone personnelle : on peint, on dit à qui, et elle quitte le commun ; puis elle se repeint et se retire', () => {
    const t = telephone(village);
    const avant = cases(de(t, 'commune')[0]!);
    const deja = de(t, 'personnelle').length;
    const vitesse = etat(t).horloge.vitesse;
    tracerZone(t.s, 'personnelle');
    // Rien de peint : rien à garder.
    t.s.dictee.valider();
    expect(t.s.dictee.terre?.qui).toBe(false);
    peindre(t);
    const n = t.s.dictee.cases!.acceptees.length;
    expect(n).toBeGreaterThan(20);
    t.s.dictee.valider();
    expect(t.s.dictee.phrase()).toBe('À qui est cette zone ?');
    expect(t.s.dictee.aQui[0]).toEqual({ id: S.ID_JOUEUR, nom: 'Toi' });
    // Retour ramène au pinceau, sans rien perdre.
    expect(t.s.dictee.quitter()).toBe(true);
    expect(t.s.dictee.cases!.acceptees).toHaveLength(n);
    t.s.dictee.valider();
    t.s.dictee.donnerA('aubin');
    expect(t.s.dictee.enCours).toBeNull();
    expect(etat(t).horloge.vitesse).toBe(vitesse);
    const z = de(t, 'personnelle').find((x) => x.a === 'aubin')!;
    expect([cases(z), de(t, 'personnelle').length, cases(de(t, 'commune')[0]!)]).toEqual([n, deja + 1, avant - n]);
    expect(modelesDe(t.s, PERSO.quoi).some((m) => /^À Aubin/.test(m.nom))).toBe(true);
    tracerZone(t.s, 'personnelle', z.id);
    expect(t.s.dictee.cases!.acceptees).toHaveLength(n);
    t.s.dictee.vider();
    t.s.dictee.valider();
    expect(de(t, 'personnelle')).toHaveLength(deja);
  });
  it('la zone commune s’ouvre telle qu’elle est ; la gomme en retire ; Annuler ne change rien', () => {
    const t = telephone(village);
    const n = cases(de(t, 'commune')[0]!);
    const terres = etat(t).simulation!.terres;
    tracerZone(t.s);
    expect(t.s.dictee.cases!.acceptees).toHaveLength(n);
    t.s.dictee.changerGomme(true);
    peindre(t);
    expect(t.s.dictee.cases!.acceptees.length).toBeLessThan(n);
    t.s.dictee.quitter();
    expect(etat(t).simulation!.terres).toBe(terres);
    tracerZone(t.s);
    t.s.dictee.changerGomme(true);
    peindre(t);
    const reste = t.s.dictee.cases!.acceptees.length;
    t.s.dictee.valider();
    expect(cases(de(t, 'commune')[0]!)).toBe(reste);
  });
  it('la terre qui n’est pas à lui ne se peint pas, et on le dit', () => {
    const t = telephone(village);
    tracerZone(t.s, 'personnelle');
    Object.assign(t.s.camera.vue, { cx: 3, cy: 3, echelle: 6 });
    t.s.dictee.toucher(t.s.camera.versEcran({ x: 3, y: 3 }));
    expect(t.s.dictee.cases!.acceptees).toHaveLength(0);
    expect(t.s.dictee.phrase()).toMatch(/pas à toi/);
  });
});
