import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Peintre } from '../../src/catalogue/peintre';
import { climatPour, generateur } from '../../src/carte';
import { type PaysAteliers, paysDAteliers } from '../../src/jeu/banc/ateliers';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { FauxElement, faussePage } from './faux-dom';
import { ok } from '../simulation/joueur';
import { telephone } from './outils';

/**
 * Une question reste ouverte, le temps court six heures, puis on répond. Rien ne doit revenir en arrière ni se faire deux fois :
 * la partie d'après est exactement celle où l'ordre est donné d'un coup, à cette heure-là.
 */
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });
let p: PaysAteliers;
let sans: PaysAteliers;
beforeAll(() => {
  M.brancherCarte(generateur, climatPour);
  for (const [k, x] of Object.entries(faussePage())) vi.stubGlobal(k, x);
  p = paysDAteliers({ metiers: ['fondeur', 'tisserand'], matieres: { farine: 6, bois: 120, laine: 24, minerai_cuivre: 40, cuivre: 12, etain: 6, charbon_bois: 30 } });
  sans = paysDAteliers({ babillard: true });
});
afterAll(() => vi.unstubAllGlobals());
const texte = (e: EtatJeu): string => M.serialiser(e);
async function ouvrir(e: EtatJeu, pays: PaysAteliers, type: string) {
  const { tiroirAtelier } = await import('../../src/jeu/interface/tiroirs/atelier');
  const t = telephone(e);
  t.s.changerOutil('agir');
  const { id, x, y } = pays.ou[type]!;
  t.s.recolte.ouvrir(e.meubles.some((m) => m.id === id) ? { meubleId: id } : { exterieurId: id }, { x, y });
  const c = tiroirAtelier(t.s, { poser() {}, oublier() {} } as unknown as Peintre, { ranger: () => {}, babillard: () => {} });
  c.rafraichir();
  const corps = c.corps as unknown as FauxElement;
  return {
    s: t.s, corps, etat: () => t.s.partie.etat,
    bouton: (cle: string) => corps.tous().find((b) => b.balise === 'button' && b.dataset['cle'] === cle),
    /** Le temps du jeu court six heures sous la fenêtre ouverte, comme à l'écran, et elle se relit. Rend la partie telle qu'elle est alors. */
    courir: (): EtatJeu => {
      const pas = t.s.partie.etat.simulation!.pas;
      t.s.partie.reglerVitesse(3);
      for (let k = 0; k < 4000 && t.s.partie.etat.simulation!.pas < pas + 360; k++) { t.s.partie.avancer(0.05); if (k % 10 === 0) c.rafraichir(); }
      expect(t.s.partie.etat.simulation!.pas).toBeGreaterThanOrEqual(pas + 360);
      t.s.partie.reglerVitesse(0);
      c.rafraichir();
      return t.s.partie.etat;
    },
  };
}
describe('une question ouverte, six heures passent', () => {
  it('« Oui » : la commande se donne maintenant, une seule fois, et rien n’est défait', async () => {
    const f = await ouvrir(p.e, p, 'four_fondeur');
    const depart = f.etat();
    f.bouton('commander/bronze')!.click();
    expect(f.bouton('oui/commander/bronze')).toBeDefined();
    // Demander ne touche à rien.
    expect(texte(f.etat())).toBe(texte(depart));
    const avant = f.courir();
    f.bouton('oui/commander/bronze')!.click();
    expect(texte(f.etat())).toBe(texte(ok(S.commanderOuvrage(avant, { objetId: p.ou['four_fondeur']!.id, recette: 'bronze', combien: 1 })).etat));
    expect(f.bouton('oui/commander/bronze')).toBeUndefined();
    // Donnée une seule fois : elle part, ou elle attend le cuivre que quelqu'un range à cette minute-là (tout est dans ses bras) ; dans les deux heures, elle est partie.
    const four = (e: EtatJeu) => S.lireFours(e)!.fours.find((x) => x.objetId === p.ou['four_fondeur']!.id)!;
    expect([...(four(f.etat()).fournee ? [four(f.etat()).fournee!.recette] : []), ...four(f.etat()).file.map((o) => o.recette)]).toEqual(['bronze']);
    expect(four(S.avancer(f.etat(), 2))).toMatchObject({ fournee: { recette: 'bronze' }, file: [] });
  });
  it('« Les deux », de même', async () => {
    const e = paysDAteliers({ metiers: ['fondeur', 'tisserand'] });
    const f = await ouvrir(e.e, e, 'four_fondeur');
    f.bouton('deux/bronze')!.click();
    const avant = f.courir();
    f.bouton('oui/deux/bronze')!.click();
    expect(texte(f.etat())).toBe(texte(ok(S.commanderAvecDabord(avant, { objetId: e.ou['four_fondeur']!.id, recette: 'bronze', combien: 1 })).etat));
  });
  it('retoucher le bouton, ou toucher à côté : la question s’en va, et la partie reste où elle en est', async () => {
    const f = await ouvrir(p.e, p, 'four_fondeur');
    f.bouton('commander/bronze')!.click();
    const avant = f.courir();
    f.bouton('commander/bronze')!.click();
    expect(f.bouton('oui/commander/bronze')).toBeUndefined();
    expect(texte(f.etat())).toBe(texte(avant));
    f.bouton('commander/bronze')!.click();
    const plusTard = f.courir();
    f.s.ouvrir(null);
    expect(texte(f.etat())).toBe(texte(plusTard));
  });
  it('« Y renoncer » et l’avis au babillard, la fenêtre restée ouverte : de même', async () => {
    const lance = ok(S.commanderOuvrage(ok(S.reglerAtelier(p.e, p.ou['metier_tisser']!.id, false)).etat, { objetId: p.ou['metier_tisser']!.id, recette: 'tissu_laine', combien: 1 })).etat;
    const f = await ouvrir(lance, p, 'metier_tisser');
    f.bouton('ouvrage/cours')!.click();
    const la = f.courir();
    const q = S.lireFours(la)!.fours.find((x) => x.objetId === p.ou['metier_tisser']!.id)!.fournee!;
    expect(q.annulable).toBe(true);
    f.bouton('cours/annuler')!.click();
    expect(texte(f.etat())).toBe(texte(ok(S.annulerFournee(la, q.id)).etat));
    const g = await ouvrir(sans.e, sans, 'four_fondeur');
    const ici = g.courir();
    g.bouton('avis/clouer')!.click();
    const { x, y } = sans.ou['four_fondeur']!;
    expect(texte(g.etat())).toBe(texte(ok(S.chercherMetier(ici, 'fondeur', { x, y })).etat));
  });
});
