import { beforeAll, describe, expect, it, vi } from 'vitest';
import { chasseDe, equiper, legroupe, paysDeChasse, poserLeJoueur } from '../../src/jeu/banc/chasse';
import { sousLeCiel } from '../../src/jeu/banc/ciel';
import { domaine, familles, jusqua, quandIlsAttendent, uneFamille, uneLettre } from '../../src/jeu/banc/domaine';
import { auJour, avecSim } from '../../src/jeu/banc/ferme';
import { unVillage } from '../../src/jeu/banc/village';
import type { EtatJeu } from '../../src/jeu/contrat';
import { ficheDe } from '../../src/jeu/interface/fiches';
import { peupler } from '../../src/jeu/interface/morceaux';
import { jaugesDuJoueur } from '../../src/jeu/interface/fiches';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { heuresDAbri } from '../../src/simulation/meteo';
import { METEO } from '../../src/simulation/donnees/meteo';
import { cielDu } from '../../src/simulation/meteo-ciel';
import { brancher, ok } from './joueur';

/** La météo avec les familles, la chasse, les transporteurs et les tas : ce que chacune change à l'autre. */
beforeAll(brancher);
vi.setConfig({ testTimeout: 120_000 });
/** Le même pays, à une heure du premier jour d'orage venu, météo allumée depuis longtemps ; rien n'a été joué entre-temps. */
const jourDOrage = (e: EtatJeu, des = 96): number => { const g = e.carte!.graine; for (let j = des; j < des + 480; j++) if (cielDu(g, j).temps === 'orage') return j; throw new Error('aucun orage'); };
/** Avance l'horloge ET les pas d'autant de jours entiers : les familles gardent leur heure. */
function versLe(e: EtatJeu, jour: number, heure: number): EtatJeu {
  const pas = e.simulation!.pas + Math.round((jour - (e.horloge.jour ?? 0)) * 1440 + (heure - e.horloge.heure) * 60);
  return { ...avecSim(e, { pas, meteo: { depuis: 0 } }), horloge: { ...e.horloge, jour, heure } };
}
const abri = (e: EtatJeu): readonly [number, number] => heuresDAbri({ etat: e, jour: Math.floor(e.horloge.jour!), sim: e.simulation! })!;

describe('sous l’orage, les familles', () => {
  it('chacun rentre s’abriter, puis reprend sa journée, sans jamais sauter d’un endroit à l’autre', () => {
    const e = unVillage(2);
    const jour = jourDOrage(e);
    const [de, a] = abri(versLe(e, jour, 12));
    const lire = (h: number) => S.gens(versLe(e, jour, h)).filter((g) => g.famille);
    const avant = lire(de - 0.02);
    expect(avant.length).toBeGreaterThan(3);
    expect(avant.some((g) => g.lieu === 'dehors')).toBe(true);
    const pendant = lire(Math.min(a - 0.05, de + 0.8));
    expect(pendant.map((g) => [g.nom, g.lieu])).toEqual(pendant.map((g) => [g.nom, 'dedans']));
    expect(pendant.some((g) => g.phrase === 'S’abrite de l’orage')).toBe(true);
    expect(lire(a + 0.6).filter((g) => g.phrase === 'S’abrite de l’orage')).toEqual([]);
    let vus = lire(de - 0.5);
    for (let h = de - 0.5; h < a + 1; h += 1 / 60) {
      const l = lire(h);
      l.forEach((g, i) => { if (vus[i]!.phrase !== 'Joue') expect(Math.hypot(g.x - vus[i]!.x, g.y - vus[i]!.y), `${g.nom} à ${h.toFixed(2)} h : ${vus[i]!.phrase}, ${g.phrase}`).toBeLessThan(3); });
      vus = l;
    }
  });
  it('qui attend une terre se met sous la toile', () => {
    const e = quandIlsAttendent(domaine().e);
    const jour = jourDOrage(e);
    const h = abri(versLe(e, jour, 12))[0] + 0.3;
    const f = versLe(e, jour, h);
    expect(familles(f)[0]!.etape).toBe('attend');
    expect(S.tentesDesFamilles(f)).toHaveLength(1);
    expect(S.gens(f).filter((g) => g.famille).slice(1).every((g) => g.phrase === 'S’abrite sous la toile')).toBe(true);
    expect(S.tentesDesFamilles(versLe(e, jour, 10))).toHaveLength(0);
  });
  it('tes enfants aussi s’abritent, grands et petits, et personne ne reste à l’abri ensuite', () => {
    const e = uneFamille();
    const jour = jourDOrage(e);
    const [de, a] = abri(versLe(e, jour, 12));
    const l = S.avancer(versLe(e, jour, de - 0.1), 0.9);
    const petits = new Set(l.simulation!.lignee!.enfants.map((x) => x.id));
    const vus = S.gens(l).filter((g) => petits.has(g.id));
    expect(vus.length).toBeGreaterThan(0);
    for (const g of vus) expect(g.lieu, `${g.nom} : ${g.phrase}`).toBe('dedans');
    for (const p of S.gens(l).filter((g) => l.simulation!.personnes.some((q) => q.id === g.id && q.parente?.parents))) expect(p.lieu, `${p.nom} : ${p.phrase}`).toBe('dedans');
    const apres = S.avancer(l, a - l.horloge.heure + 0.3);
    expect(apres.simulation!.personnes.some((p) => p.activite.genre === 's_abriter')).toBe(false);
  });
  it('l’invité venu par lettre rentre sous ton toit, en ressort après, et n’entre jamais chez une famille', () => {
    let e = ok(S.repondreAuParti(uneLettre(), true)).etat;
    e = S.avancer(jusqua(e, (x) => x.simulation!.lignee!.invite?.etape === 'la', 24 * 4), 1);
    const id = e.simulation!.lignee!.invite!.membre.id;
    // Son séjour suit le pays jusqu'au jour d'orage ; `depuis` : l'heure où il arrive ce jour-là, sinon la veille.
    const jour = jourDOrage(e);
    const [de, a] = abri(versLe(e, jour, 12));
    const chez = (h: number, depuis = -12, base = e): EtatJeu => { const q = versLe(base, jour, h); const l = q.simulation!.lignee!; return avecSim(q, { lignee: { ...l, invite: { ...l.invite!, depuis: Math.round(q.simulation!.pas + (depuis - h) * 60) } } }); };
    const lui = (q: EtatJeu) => S.gens(q).find((g) => g.id === id)!;
    expect(de).toBeGreaterThan(7.5);
    expect(lui(chez(de - 0.1)).lieu).toBe('dehors');
    const milieu = Math.min(a - 0.02, de + 0.5);
    expect(lui(chez(milieu))).toMatchObject({ lieu: 'dedans', phrase: 'S’abrite de l’orage' });
    if (a < 20) expect(lui(chez(a + 0.4)).lieu).toBe('dehors');
    // Pas à pas, jamais un bond ; de même s'il arrive en plein orage.
    for (const depuis of [-12, de + 0.2]) {
      let avant = lui(chez(Math.max(de - 0.3, depuis), depuis));
      for (let h = Math.max(de - 0.3, depuis); h < a + 1; h += 1 / 60) {
        const g = lui(chez(h, depuis));
        expect(Math.hypot(g.x - avant.x, g.y - avant.y), `à ${h.toFixed(2)} h : ${avant.phrase}, ${g.phrase}`).toBeLessThan(3);
        avant = g;
      }
    }
    // Son séjour fini, il ne s'en va pas sous l'orage.
    expect(S.avancer(chez(milieu, -100), 0.05).simulation!.lignee!.invite!.etape).toBe('la');
    // Une famille loge désormais dans cette maison : il reste dehors.
    const toit = lui(chez(milieu)).maisonId!;
    const f = { ...quandIlsAttendent(domaine().e).simulation!.familles!.familles[0]!, etape: 'installee' as const, terre: { facon: 'maison' as const, maisonId: toit, depuis: 0 } };
    const prise = avecSim(e, { familles: { ...e.simulation!.familles!, familles: [f] } });
    expect(lui(chez(milieu, -12, prise)).lieu).toBe('dehors');
  });
});

describe('les autres croisements', () => {
  it('un chasseur à l’affût s’abrite sous l’orage, et sa partie l’attend', () => {
    const p = paysDeChasse({ jour: 20 });
    const jour = ((): number => { for (let j = 96; ; j++) if (cielDu(p.e.carte!.graine, j).temps === 'orage' && j % 48 >= 12 && j % 48 < 36) return j; })();
    const base = avecSim(equiper(p.e, 'fronde'), { meteo: { depuis: 0 } });
    const [de, a] = abri(auJour(base, jour, 12));
    let e = auJour(base, jour, de - 0.7);
    const g = [...['oiseau', 'perdrix'] as const].flatMap((x) => legroupe(e, x) ?? [])[0]!;
    const part = (x: EtatJeu): EtatJeu => ok(S.ordonner(x, S.ID_JOUEUR, { genre: 'chasser', groupe: g.id, moyen: 'fronde' })).etat;
    // Il guette à quelques pas de chez lui : on rapproche l'endroit de la partie.
    const { x, y } = p.logis;
    e = poserLeJoueur(e, { x, y });
    e = part(e);
    const c = chasseDe(e);
    e = avecSim(e, { chasse: { ...c, sorties: [{ ...c.sorties[0]!, x: x + 12, y, heures: 5 }] } });
    e = S.avancer(e, 0.6);
    const fait = chasseDe(e).sorties[0]!.fait;
    expect(fait).toBeGreaterThan(0);
    e = S.avancer(e, 0.8);
    expect(e.simulation!.personnes[0]!.activite.genre).toBe('s_abriter');
    const arrete = chasseDe(e).sorties[0]!.fait;
    e = S.avancer(e, 0.5);
    expect(chasseDe(e).sorties[0]!.fait).toBe(arrete);
    e = S.avancer(e, a - e.horloge.heure + 0.6);
    expect(chasseDe(e).essais > 0 || chasseDe(e).sorties[0]!.fait > arrete).toBe(true);
  });
  it('un tas sur un champ qui craint la gelée : le même menu a « Ranger », puis « Couvrir » sous le titre du champ', () => {
    const { etats, champ } = sousLeCiel();
    const e = etats['gelee']!;
    const seul = ficheDe(e, { parcelleId: champ })!.lignes.map((l) => l.id);
    const gel = seul.find((id) => /gel|paille|couvrir/.test(id))!;
    expect(gel).toBeDefined();
    const c = e.simulation!.parcelles.find((x) => x.id === champ)!;
    const avec = avecSim(e, { stocks: [...e.simulation!.stocks, { id: 'sol-essai', genre: 'sol', x: c.x, y: c.y, contenu: { legumes: 6 } }] });
    const l = ficheDe(avec, { tasId: 'sol-essai', dessous: { parcelleId: champ } })!.lignes.map((x) => x.id);
    expect(l[0]).toBe('tas-ranger');
    expect(l.indexOf(`~${gel}`)).toBeGreaterThan(l.indexOf('~titre'));
  });
  it('un pays avec familles et sans météo se relit : dix jours tranquilles, puis l’annonce', () => {
    const { meteo: _meteo, ...sim } = uneFamille().simulation!;
    const r = M.deserialiser(M.serialiser({ ...uneFamille(), simulation: sim }));
    if (!r.ok) throw new Error(r.raison);
    expect(r.reparations).toEqual([]);
    expect(r.etat.simulation!.meteo).toBeUndefined();
    let e = peupler(r.etat);
    expect(e.simulation!.meteo).toEqual({ depuis: e.simulation!.pas });
    expect(e.simulation!.familles).toEqual(r.etat.simulation!.familles);
    expect(S.lireMeteo(e)!.calme).toBe(METEO.calme);
    expect(S.alertes(e).some((x) => x.id === 'meteo')).toBe(false);
    for (let j = 0; j < 9; j++) { e = S.avancer(e, 24); expect(['pluie', 'orage', 'vent', 'neige']).not.toContain(S.cielVu(e).temps); }
    expect(S.alertes(e).some((x) => x.id === 'meteo')).toBe(true);
    // Les jauges du personnage ne perdent rien.
    expect(jaugesDuJoueur(e)!.length).toBeGreaterThanOrEqual(5);
  });
});
