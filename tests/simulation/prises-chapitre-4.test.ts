import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';

/**
 * Les prises du chapitre 4 : éteint, aucun morceau n'est appelé ; allumé, chacun l'est là où il faut. Les morceaux eux-mêmes sont remplacés par
 * des fonctions neutres : cet essai ne dit rien de leurs règles, et reste vrai quand elles s'écrivent.
 */
const poste = vi.hoisted(() => ({ x: 0, y: 0 }));
const appels = vi.hoisted(() => new Map<string, number>());
const p = vi.hoisted(() => (nom: string, rend: (...a: never[]) => unknown = () => undefined) => (...a: never[]) => { appels.set(nom, (appels.get(nom) ?? 0) + 1); return rend(...a); });
const travail = vi.hoisted(() => (sorte: string, genre: string) => () => ({ cle: `d:${sorte}/1`, genre, priorite: 3, x: poste.x, y: poste.y, portee: 2, heures: 9, fait: 0, ensemble: 1 }));
const m_richesse = (): object => ({ activerNiveaux: p('activerNiveaux'), tenirRichesse: p('tenirRichesse'), alertesRichesse: p('alertesRichesse', () => []), vueRichesse: p('vueRichesse', () => ({})) });
const m_etages = (): object => ({
  activerEtages: p('activerEtages'), accorderEtages: p('accorderEtages'), tenirEtages: p('tenirEtages'), changerDEtage: p('changerDEtage', () => null), etageDuChantier: p('etageDuChantier', () => ({})), travailEtage: p('travailEtage', travail('etage', 'trier')),
  travauxEtages: p('travauxEtages', () => []), ouvrerEtage: p('ouvrerEtage', () => false), blocageEtage: p('blocageEtage', () => null), alertesEtages: p('alertesEtages', () => []), vueEtages: p('vueEtages', () => ({})),
});
const m_fours = (): object => ({
  activerFours: p('activerFours'), accorderFours: p('accorderFours'), tenirFours: p('tenirFours'), travailFour: p('travailFour', travail('four', 'fondre')), travauxFours: p('travauxFours', () => []), ouvrerFour: p('ouvrerFour', () => false), blocageFour: p('blocageFour', () => null),
  placeAuFour: p('placeAuFour', () => 5), abordDuFour: p('abordDuFour', () => ({ ...poste, portee: 3 })), livrerAuFour: p('livrerAuFour'), alertesFours: p('alertesFours', () => []), vueFours: p('vueFours', () => ({})),
});
const m_soif = (): object => ({
  activerSoif: p('activerSoif'), accorderSoif: p('accorderSoif'), monterLaSoif: p('monterLaSoif', () => 0.2), santeDeLaSoif: p('santeDeLaSoif', () => 0), geneDeSoif: p('geneDeSoif', () => 1), allerBoire: p('allerBoire', () => null), boireLEau: p('boireLEau', ((_m: unknown, q: object) => ({ ...q, activite: { genre: 'oisif', etape: 'faire' } })) as never),
  travailSoif: p('travailSoif', travail('soif', 'puiser')), travauxSoif: p('travauxSoif', () => []), ouvrerSoif: p('ouvrerSoif', () => false), blocageSoif: p('blocageSoif', () => null), alertesSoif: p('alertesSoif', () => []), vueSoif: p('vueSoif', () => ({})),
});
const m_metiers = (): object => ({ activerMetiers: p('activerMetiers'), aideDuMetier: p('aideDuMetier', () => 1), noterOuvrage: p('noterOuvrage', ((_m: unknown, q: unknown) => q) as never) });
const m_sentiers = (): object => ({ activerSentiers: p('activerSentiers'), fouler: p('fouler'), vieillirSentiers: p('vieillirSentiers'), vueSentiers: p('vueSentiers', () => null) });

vi.mock('../../src/simulation/richesse', { spy: true });
vi.mock('../../src/simulation/etages', { spy: true });
vi.mock('../../src/simulation/fours', { spy: true });
vi.mock('../../src/simulation/soif', { spy: true });
vi.mock('../../src/simulation/metiers', { spy: true });
vi.mock('../../src/simulation/sentiers', { spy: true });
for (const [mod, faux] of [[await import('../../src/simulation/richesse'), m_richesse], [await import('../../src/simulation/etages'), m_etages], [await import('../../src/simulation/fours'), m_fours], [await import('../../src/simulation/soif'), m_soif], [await import('../../src/simulation/metiers'), m_metiers], [await import('../../src/simulation/sentiers'), m_sentiers]] as const) for (const [k, f] of Object.entries(faux())) vi.mocked((mod as never)[k] as () => unknown).mockImplementation(f as never);
const S = await import('../../src/simulation');
const { peupler } = await import('../../src/jeu/interface/morceaux');
const { ouvrir } = await import('../../src/simulation/monde');
const { raisonBlocage, travailDe } = await import('../../src/simulation/travaux');
const { brancher, depart, ok } = await import('./joueur');
brancher();
beforeEach(() => appels.clear());

const pays = (): EtatJeu => peupler(depart(7), false);
const allume = (e: EtatJeu): EtatJeu => ({ ...e, simulation: { ...e.simulation!, montagne: { ...e.simulation!.montagne!, filons: [] }, richesse: { niveau: 1, rang: 1, terres: { depart: 1600, achetees: { surface: 0, payees: 0 }, recues: [] } }, soif: { depuis: 0, cruches: {}, outres: {} }, fours: { fournees: [] }, sentiers: { cases: [], jour: [] }, metiersNouveaux: true } });
const lire = (e: EtatJeu): void => { S.alertes(e); S.lireRichesse(e); S.lireEtages(e); S.lireFours(e); S.lireSoif(e); S.lireSentiers(e); };
/** Le joueur, occupé à cela. */
const occupe = (e: EtatJeu, plus: object): EtatJeu => ({ ...e, simulation: { ...e.simulation!, personnes: e.simulation!.personnes.map((q) => (q.id === S.ID_JOUEUR ? { ...q, chemin: [], ordres: [], ...plus } : q)) } });

describe('les prises', () => {
  it('éteintes, ne se touchent jamais, même avec une clé qui traîne', () => {
    const e = pays();
    lire(S.avancer(e, 48));
    const m = ouvrir(e);
    for (const cle of ['d:etage/1', 'd:four/1', 'd:soif/1', 'd:autre/1', 'd:']) expect(travailDe(m, cle)).toBeNull();
    expect(S.avancer(occupe(e, { activite: { genre: 'travailler', etape: 'faire', cle: 'd:four/1' } }), 1).simulation!.pas).toBe(e.simulation!.pas + 60);
    expect([...appels.keys()]).toEqual([]);
  });
  it('allumées, sont toutes appelées', () => {
    const e = allume(pays());
    const moi = e.simulation!.personnes.find((q) => q.id === S.ID_JOUEUR)!;
    Object.assign(poste, { x: moi.x, y: moi.y });
    lire(S.avancer(e, 24));
    // Marcher, et travailler pour de bon.
    S.avancer(ok(S.allerA(e, { x: moi.x + 5, y: moi.y + 1 }) as { ok: true; etat: EtatJeu }).etat, 1);
    for (const cle of ['d:etage/1', 'd:four/1', 'd:soif/1']) {
      const r = S.avancer(occupe(e, { activite: { genre: 'travailler', etape: 'aller', cle } }), 0.2);
      expect(r.simulation!.personnes.find((q) => q.id === S.ID_JOUEUR)!.activite, cle).toMatchObject({ genre: 'travailler', etape: 'faire', cle });
      const m = ouvrir(e);
      expect(raisonBlocage(m, travailDe(m, cle)!)).toBeNull();
    }
    S.avancer(occupe(e, { activite: { genre: 'boire', etape: 'faire' } }), 0.1);
    // Porter à une fournée, les bras chargés.
    const livre = S.avancer(occupe(e, { porte: { bois: 3 }, activite: { genre: 'porter', etape: 'livrer', vers: 'fournee-1', ressource: 'bois', cle: 'd:four/1' } }), 0.2);
    expect(livre.simulation!.personnes.find((q) => q.id === S.ID_JOUEUR)!.porte.bois).toBeUndefined();
    const attendus = [
      'tenirRichesse', 'alertesRichesse', 'vueRichesse', 'accorderEtages', 'tenirEtages', 'changerDEtage', 'travailEtage', 'travauxEtages', 'ouvrerEtage', 'blocageEtage', 'alertesEtages', 'vueEtages',
      'accorderFours', 'tenirFours', 'travailFour', 'travauxFours', 'ouvrerFour', 'blocageFour', 'placeAuFour', 'abordDuFour', 'livrerAuFour', 'alertesFours', 'vueFours',
      'accorderSoif', 'monterLaSoif', 'santeDeLaSoif', 'geneDeSoif', 'allerBoire', 'boireLEau', 'travailSoif', 'travauxSoif', 'ouvrerSoif', 'blocageSoif', 'alertesSoif', 'vueSoif',
      'aideDuMetier', 'noterOuvrage', 'fouler', 'vieillirSentiers', 'vueSentiers',
    ];
    expect(attendus.filter((x) => !appels.has(x))).toEqual([]);
  });
});
