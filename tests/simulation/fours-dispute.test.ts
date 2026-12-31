import { beforeAll, describe, expect, it, vi } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import { type PaysAteliers, paysDAteliers } from '../../src/jeu/banc/ateliers';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { misDeCote } from '../../src/simulation/cote';
import { GARDE_AU_PLUS } from '../../src/simulation/fours';
import { donner } from './ferme';
import { ok } from './joueur';
import { verifierComptes } from './verifier';

/**
 * QUAND TOUT LE MONDE VEUT LE MÊME FER. « Les deux » met de côté la matière d'un ouvrage ; elle ne doit jamais rester gelée. Trouvé par le vérificateur : quatre barres, vingt-quatre minerais,
 * de l'acier, une enclume, une hache et des clous ; au vingtième jour, rien n'avait bougé.
 */
vi.setConfig({ testTimeout: 180_000, hookTimeout: 120_000 });
beforeAll(() => M.brancherCarte(generateur, climatPour));
const fabrique = (e: EtatJeu, r: 'acier' | 'clous' | 'fer' | 'bronze' | 'cuivre'): number => e.simulation!.bilan.fabrique[r] ?? 0;
const aPart = (e: EtatJeu, r: 'fer' | 'cuivre'): number => misDeCote({ sim: e.simulation! as never }, r);
const village = (fer: number, minerai: number, metiers: Parameters<typeof paysDAteliers>[0] = {}): PaysAteliers => paysDAteliers({ metiers: ['fondeur', 'forgeron', 'charpentier', 'transporteur'], matieres: { fer, minerai_fer: minerai, charbon_bois: 60, bois: 160, planches: 40 }, ...metiers });
const enclume = (p: PaysAteliers, e: EtatJeu): EtatJeu => ok(M.poserMeuble(e, { type: 'enclume', point: { x: p.o.x + 4.4, y: p.o.y + 5.4 }, angle: 0 }) as S.ResultatTache).etat;
const hache = (e: EtatJeu): EtatJeu => ok(S.commanderOutil(e, { outil: 'hache', qualite: 'fer' })).etat;
/** Jour après jour ; rend le jour où tout est fait, et le plus long temps où quelque chose est resté de côté sans que rien n'en sorte. */
function vivre(e: EtatJeu, jours: number, fini: (e: EtatJeu) => boolean): { e: EtatJeu; jour: number; gele: number } {
  let [gele, depuis, avant] = [0, 0, ''];
  for (let h = 0; h < jours * 24; h += 2) {
    if (fini(e)) return { e, jour: h / 24, gele };
    e = S.avancer(e, 2);
    const f = e.simulation!.fours!;
    const vu = JSON.stringify([f.file, f.fournees.map((x) => [x.id, x.etape, x.apporte])]);
    depuis = vu === avant && aPart(e, 'fer') > 0 ? depuis + 2 : 0;
    avant = vu;
    gele = Math.max(gele, depuis / 24);
  }
  return { e, jour: Infinity, gele };
}

describe('« Les deux » pour l’acier, et trois autres qui veulent du fer', () => {
  const commander = (p: PaysAteliers): EtatJeu => {
    let e = ok(S.commanderAvecDabord(p.e, { objetId: p.ou['four_fondeur']!.id, recette: 'acier' })).etat;
    e = hache(enclume(p, e));
    return ok(S.commanderOuvrage(e, { objetId: p.ou['enclume']!.id, recette: 'clous' })).etat;
  };
  it('les barres déjà là sont à lui tout de suite ; tout finit, l’acier d’abord', () => {
    const p = village(4, 24);
    const e = commander(p);
    expect(aPart(e, 'fer')).toBe(4);
    const r = vivre(e, 25, (x) => fabrique(x, 'acier') >= 6);
    expect(r.jour).toBeLessThan(10);
    // Il reste douze minerais et deux barres : les autres s'en servent, plus rien n'est retenu.
    const s = vivre(r.e, 25, (x) => fabrique(x, 'clous') >= 12 || aPart(x, 'fer') === 0);
    expect(aPart(s.e, 'fer')).toBe(0);
    verifierComptes(s.e);
  });
  it('commandé après les autres : ce qui leur est promis ne compte pas, on en fond assez pour lui', () => {
    const p = village(4, 24);
    const e = enclume(p, p.e);
    // Trois barres sont pour l'enclume : il en manque cinq, donc deux tours.
    expect(S.lireDabord(e, { recette: 'acier' })).toMatchObject({ recette: 'fer', fois: 2, manque: 5 });
    const r = vivre(ok(S.commanderAvecDabord(e, { objetId: p.ou['four_fondeur']!.id, recette: 'acier' })).etat, 25, (x) => fabrique(x, 'acier') >= 6);
    expect(r.jour).toBeLessThan(12);
    verifierComptes(r.e);
  });
  it('des barres ont disparu : on en refait de quoi le compléter, sans que le joueur redemande', () => {
    const p = village(4, 24);
    let e = ok(S.commanderAvecDabord(p.e, { objetId: p.ou['four_fondeur']!.id, recette: 'acier' })).etat;
    // Une partie d'avant la correction : seul le composant était mis de côté, et les barres sont parties.
    const { file } = e.simulation!.fours!;
    const acier = file!.find((o) => o.recette === 'acier')!;
    e = { ...e, simulation: { ...e.simulation!, fours: { ...e.simulation!.fours!, file: [{ ...acier, acquis: { fer: 2 }, depuis: e.simulation!.pas }], fournees: [] }, stocks: e.simulation!.stocks.map((s) => (s.contenu.fer ? { ...s, contenu: { ...s.contenu, fer: 2 } } : s)), bilan: { ...e.simulation!.bilan, recolte: { ...e.simulation!.bilan.recolte, fer: (e.simulation!.bilan.recolte.fer ?? 0) - 2 } } } };
    const r = vivre(e, 25, (x) => fabrique(x, 'acier') >= 6);
    expect(r.jour).toBeLessThan(10);
    verifierComptes(r.e);
  });
  it('plus de minerai : au bout de trois jours on rend tout, les clous et la hache se font, et l’alerte disait vrai', () => {
    const p = village(4, 12);
    let e = commander(p);
    // Le minerai s'en va : le composant ne se fera jamais.
    const n = e.simulation!.stocks.reduce((q, s) => q + (s.contenu.minerai_fer ?? 0), 0) + e.simulation!.fours!.fournees.reduce((q, f) => q + (f.apporte.minerai_fer ?? 0), 0);
    e = { ...e, simulation: { ...e.simulation!, stocks: e.simulation!.stocks.map((s) => { const { minerai_fer: _m, ...contenu } = s.contenu; return { ...s, contenu }; }), bilan: { ...e.simulation!.bilan, recolte: Object.fromEntries(Object.entries(e.simulation!.bilan.recolte).filter(([r]) => r !== 'minerai_fer')) } } };
    expect(n).toBe(12);
    e = S.avancer(e, 30);
    const dite = S.alertes(e).map((a) => a.phrase).find((x) => /mis de côté/.test(x));
    expect(dite).toMatch(/^Le fer que tu as est mis de côté pour un ouvrage d’atelier : acier\. Si rien n’arrive, tu pourras t’en servir dans (un jour|\d jours) au plus ; ou oublie cet ouvrage\.$/);
    e = S.avancer(e, 24 * GARDE_AU_PLUS);
    expect(aPart(e, 'fer')).toBe(0);
    expect(S.alertes(e).some((a) => /mis de côté/.test(a.phrase))).toBe(false);
    // Quatre barres : l'enclume en veut trois, les clous deux. L'un des deux se fait.
    const r = vivre(e, 10, (x) => fabrique(x, 'clous') >= 12 || S.estFait(x, x.meubles.filter((m) => m.type === 'enclume').at(-1)!.id));
    expect(r.jour).toBeLessThan(10);
    verifierComptes(r.e);
  });
  it('renoncer au composant rend tout de suite ce qu’on avait mis de côté, et l’on n’en refait pas', () => {
    const p = village(4, 24);
    const e = commander(p);
    const f = ok(S.annulerFournee(e, e.simulation!.fours!.fournees.find((x) => x.recette === 'fer')!.id)).etat;
    expect(aPart(f, 'fer')).toBe(0);
    const g = S.avancer(f, 12);
    expect(g.simulation!.fours!.fournees.some((x) => x.recette === 'fer') || g.simulation!.fours!.file!.some((x) => x.recette === 'fer')).toBe(false);
  });
});

it('un village d’un an, des commandes qui se disputent le fer et le cuivre : rien ne reste gelé plus de trois jours, et ce qui peut se faire se fait', () => {
  for (const [fer, minerai] of [[4, 24], [1, 60], [7, 12]] as const) {
    const p = paysDAteliers({ metiers: ['fondeur', 'forgeron', 'charpentier', 'transporteur', 'boulanger'], matieres: { fer, minerai_fer: minerai, minerai_cuivre: 48, cuivre: 3, etain: 6, charbon_bois: 90, bois: 260, planches: 60, farine: 60 } });
    const four = p.ou['four_fondeur']!.id;
    let e = p.e;
    const essayer = (r: S.ResultatTache): void => { if (r.ok) e = r.etat; };
    let pire = 0;
    for (let mois = 0; mois < 4; mois++) {
      // Six commandes à chaque fois, dans un ordre différent.
      const six: (() => void)[] = [
        () => { const a = S.commanderAvecDabord(e, { objetId: four, recette: 'acier' }); essayer(a.ok ? a : S.commanderOuvrage(e, { objetId: four, recette: 'acier' })); },
        () => essayer(S.commanderOuvrage(e, { objetId: p.ou['enclume']!.id, recette: 'clous', combien: 2 })),
        () => essayer(S.commanderOutil(e, { outil: mois % 2 ? 'pioche' : 'hache', qualite: 'fer' })),
        () => { const a = S.commanderAvecDabord(e, { objetId: four, recette: 'bronze' }); essayer(a.ok ? a : S.commanderOuvrage(e, { objetId: four, recette: 'bronze' })); },
        () => { if (!mois) essayer(M.poserMeuble(e, { type: 'enclume', point: { x: p.o.x + 4.4, y: p.o.y + 5.4 }, angle: 0 }) as S.ResultatTache); },
        () => essayer(S.commanderOuvrage(e, { objetId: four, recette: 'fer' })),
      ];
      for (let k = 0; k < 6; k++) six[(k * 5 + mois) % 6]!();
      const r = vivre(e, 12, () => false);
      e = donner(r.e, 'minerai_fer', 12, p.o);
      pire = Math.max(pire, r.gele);
    }
    expect(pire, `${fer} fer, ${minerai} minerai`).toBeLessThanOrEqual(GARDE_AU_PLUS + 0.25);
    e = S.avancer(e, 24 * (GARDE_AU_PLUS + 1));
    // Ce qui attend encore manque vraiment de matière : il n'en reste pas assez de libre, et le jeu dit laquelle.
    for (const f of S.lireFours(e)!.fours) for (const o of f.file) if (o.attend === 'matiere') expect(o.manque).toBeDefined();
    expect(fabrique(e, 'acier') + fabrique(e, 'clous')).toBeGreaterThan(0);
    verifierComptes(e);
  }
});
