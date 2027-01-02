import { beforeAll, describe, expect, it } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import type { EtatJeu } from '../../src/jeu/contrat';
import { paysDAteliers } from '../../src/jeu/banc/ateliers';
import { avecSim, batiTout, donner } from '../../src/jeu/banc/ferme';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { misDeCote } from '../../src/simulation/cote';
import { horsDesFeux } from '../../src/simulation/stocks';
import { verifierComptes } from './verifier';

/** LA FILE DES ATELIERS ET LES BÊTES DE SOMME : un transporteur et son âne rangent la matière que des ouvrages commandés attendent. */
beforeAll(() => M.brancherCarte(generateur, climatPour));
const ok = (r: S.ResultatTache): EtatJeu => { if (!r.ok) throw new Error(r.raison); return r.etat; };
const JOURS = 7;

/** Quatre ateliers qui ont chacun un ouvrage, un artisan pour chacun, un transporteur ; la matière est loin, à terre. */
function jouer(ane: boolean): { e: EtatJeu; menes: number; reste: number[]; gardes: number; tenu: boolean } {
  const { e: garni, ou, o } = paysDAteliers({ metiers: ['forgeron', 'tisserand', 'tanneur', 'fondeur', 'transporteur'], matieres: { fer: 6, bois: 60, charbon_bois: 24, laine: 20, teinture: 1, tissu: 1 } });
  let e = garni;
  const poser = (type: string, x: number, y: number): void => { const r = M.poserExterieur(e, { type, point: { x: o.x + x, y: o.y + y }, angle: 0 }); if (!r.ok) throw new Error(`${type} : ${r.raison}`); e = r.etat; };
  for (const x of [1, 4, 7]) poser('bucher', x, 27);
  poser('tas_pierres', 11, 27);
  e = ok(S.activerAttelage(batiTout(e)));
  if (ane) {
    const { id } = e.simulation!.attelage!.betes[0]!;
    e = avecSim(e, { personnes: e.simulation!.personnes.map((p) => (p.vocation === 'transporteur' ? { ...p, confie: { bete: id } } : p)) });
  }
  // « Les deux » : un tapis, et d'abord son tissu ; le coupon qui traîne déjà dehors est à lui. Le cuir et le cuivre attendent ce que l'on n'a pas encore.
  e = ok(S.commanderAvecDabord(e, { objetId: ou['metier_tisser']!.id, recette: 'tapis' }));
  for (const [type, recette] of [['cuve_tanneur', 'cuir'], ['four_fondeur', 'cuivre'], ['enclume', 'clous']] as const) e = ok(S.commanderOuvrage(e, { objetId: ou[type]!.id, recette, combien: 2 }));
  let [menes, gardes, tenu] = [0, 0, true];
  for (let h = 0; h < JOURS * 24; h++) {
    // La matière arrive au bout du domaine, un peu chaque jour.
    if (h % 24 === 2 && h < 72) for (const [i, [r, q]] of ([['peaux', 4], ['minerai_cuivre', 14], ['bois', 120], ['pierre', 60]] as const).entries()) e = donner(e, r, q, { x: o.x + 34 + i * 1.6, y: o.y + 26 });
    for (let k = 0; k < 6; k++) {
      e = S.avancer(e, 1 / 6);
      if (e.simulation!.personnes.some((p) => p.vocation === 'transporteur' && p.mene?.bete)) menes++;
      for (const x of ['fer', 'laine', 'tissu', 'peaux', 'minerai_cuivre'] as const) {
        const n = misDeCote({ sim: e.simulation! }, x);
        if (n > 0) gardes++;
        // Ce qu'on range est un moment dans les bras ; et l'usure d'un jour, à terre, ne se raye qu'à l'heure suivante.
        const la = horsDesFeux({ sim: e.simulation! }, x) + e.simulation!.personnes.reduce((t, p) => t + (p.porte[x] ?? 0), 0);
        if (n > la * 1.01 + 1e-6) tenu = false;
      }
    }
    verifierComptes(e, `${ane ? 'avec l’âne' : 'à pied'}, heure ${h}`);
  }
  return { e, menes, reste: S.lireFours(e)!.fours.map((f) => f.file.length), gardes, tenu };
}

describe('la file et l’âne', () => {
  it('avec ou sans lui, tout ce qui est commandé se fait, et rien ne se perd en route', { timeout: 300_000 }, () => {
    const [aPied, avec] = [jouer(false), jouer(true)];
    expect(avec.menes, 'il s’est servi de l’âne').toBeGreaterThan(0);
    for (const x of [aPied, avec]) {
      expect(x.reste.every((n) => n === 0), JSON.stringify(x.reste)).toBe(true);
      expect(x.gardes, 'de la matière est mise de côté').toBeGreaterThan(0);
      expect(x.tenu, 'jamais plus que ce que l’on a').toBe(true);
      const { fabrique } = x.e.simulation!.bilan;
      for (const r of ['tapis', 'cuir', 'cuivre', 'clous'] as const) expect(fabrique[r] ?? 0, r).toBeGreaterThan(0);
    }
  });
});
