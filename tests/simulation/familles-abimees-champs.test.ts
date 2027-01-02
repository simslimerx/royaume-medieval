import { beforeAll, expect, it } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import { ALIX, familleLibre, familles } from '../../src/jeu/banc/domaine';
import { unVillage } from '../../src/jeu/banc/village';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import { boiteMaison } from '../../src/modele/etat';
import * as S from '../../src/simulation';

/** Tout ce que la relecture des familles accepte : chaque champ abîmé un par un, puis le temps avance. Le plan des maisons a son essai (`familles-abimees.test.ts`). */
beforeAll(() => { M.brancherCarte(generateur, climatPour); S.lecturesSeveres(true); });
type Noeud = Record<string | number, any>;
type Sim = { simulation: Noeud; meubles: Noeud[] };
const copie = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;
/** Tous les chemins ; dans une liste, le premier et le dernier suffisent. */
const chemins = (v: unknown, ici: (string | number)[] = []): (string | number)[][] => (typeof v !== 'object' || v === null ? [ici]
  : [...(ici.length ? [ici] : []), ...Object.entries(v).filter((_, i, l) => !Array.isArray(v) || i === 0 || i === l.length - 1).flatMap(([k, x]) => chemins(x, [...ici, k]))]);

/** Un village où tout ce qui peut exister existe : dettes, départ annoncé, portail, commandes, bras prêtés, prêts, maison laissée, une famille en route. */
const village = ((): (() => Sim) => { let vu: Sim | null = null; return () => copie(vu ??= faire());
  function faire(): Sim {
    const b = JSON.parse(M.serialiser(S.avancer(unVillage(2), 72))) as Sim;
    const s = b.simulation;
    const { pas } = s as { pas: number };
    const F = s['familles'] as Noeud;
    const [f, g] = F['familles'] as [Noeud, Noeud];
    Object.assign(f['compte'], {
      dette: { a: 'toi', capital: 50, prete: 60, courus: 1, maj: pas, depuis: pas - 5000 }, achats: [{ pas: pas - 100, quoi: 'un lit', prix: 4 }], cadeau: pas - 10, aime: true, commande: pas - 20, emprunte: pas - 900,
      demande: { pas, ouverte: true }, avant: copie(f['compte'].an),
    });
    g['compte'].part = { pas: pas - 100, cause: 'impots' };
    f['traces'][0].portails = [{ id: 'famille-1/portail-1', ou: 4, largeur: 1.2, modele: 0, habitude: 'nuit' }];
    const l = JSON.parse(JSON.stringify(g).replaceAll('famille-2', 'laissee-1')) as Noeud;
    Object.assign(F, {
      appel: { metier: 'potier', prix: 5, pas }, refusFondateurs: { x: pas }, prochaine: pas + 300,
      familles: [f, g, {
        ...Object.fromEntries(Object.entries(copie(g)).filter(([k]) => !['terre', 'maison', 'meubles', 'exterieurs', 'traces', 'chantier', 'chemins', 'compte'].includes(k))), id: 'famille-3', numero: 3, etape: 'arrive', depuis: pas - 10,
        trajet: { points: [{ x: 50, y: 50 }, { x: 60, y: 60 }], depuis: pas - 10, fin: pas + 200 }, membres: [{ id: 'famille-3/1', nom: 'Luc', sexe: 'homme', ne: -1e6, metier: 'potier' }],
      }],
      laissees: [{ id: 'laissee-1', de: 'Tuilier', numero: 9, entree: { x: 100, y: 92 }, terre: { ...l['terre'], parcelle: { x: 60, y: 60, l: 10, h: 8 } }, maison: l['maison'], meubles: l['meubles'], exterieurs: l['exterieurs'], traces: l['traces'], depuis: pas - 3000 }],
    });
    Object.assign(F['village'], {
      grace: pas + 100, zones: [{ id: 'zone-1', x: 70, y: 70, l: 5, h: 5 }], communs: { x: 0.5 }, partis: [{ nom: 'A', pas, cause: 'faim' }], journal: [{ pas, quoi: 'don', nom: 'A', estime: 1 }], etal: { pain: { prix: 1, garde: 5, vendu: 1, recu: 1 } },
      commandes: [{ id: 'commande-1', type: 'coffre', modele: 0, graine: 3, famille: 'famille-1', nom: 'Noël', prix: 5, pret: pas + 100 }], livres: [{ nom: 'A', type: 'coffre', pas }], bras: { famille: 'famille-1', personne: s['personnes'][0].id, prix: 3, depuis: pas, etape: 'demande' },
      emprunt: { famille: 'famille-2', somme: 20, pas }, mouture: 0.1,
    });
    const gage = { genre: 'meuble', id: b.meubles[0]!['id'] };
    s['prets'] = {
      liste: [{ id: 'pret-1', preteur: 'marchand', capital: 50, prete: 60, courus: 1, maj: pas - 10, fin: pas + 60, gages: [gage, { genre: 'terre', rect: { x: 60, y: 60, l: 3, h: 3 } }], delais: 0 }],
      demandes: [{ id: 'pret-2', preteur: 'suzerain', somme: 40, gages: [gage], pas: pas + 60 }], rancunes: { marchand: pas + 10 }, dit: { pas, quoi: 'ok', grave: true }, livre: { recu: 60, rendu: 0 },
    };
    return b;
  }
})();
/** Ma famille, le jour où tout arrive : cour, promenade, noces, invité, naissance, aïeux, maladie. */
const foyer = ((): (() => Sim) => { let vu: Sim | null = null; return () => copie(vu ??= faire());
  function faire(): Sim {
    const b = JSON.parse(M.serialiser(familleLibre())) as Sim;
    const { pas, personnes, lignee } = b.simulation as { pas: number; personnes: Noeud[]; lignee: Noeud };
    const moi = personnes[0]!;
    const [ici, la] = [{ x: moi['x'], y: moi['y'] }, { x: moi['x'] + 5, y: moi['y'] }];
    Object.assign(lignee, {
      nom: 'Brive', cours: { [ALIX]: { barre: 50, maj: pas, promene: pas - 10, offert: pas - 10, refus: 1 } }, promenade: { avec: ALIX, depuis: pas, rejoint: pas + 5, fin: pas + 60, points: [ici, la] }, rentre: { avec: ALIX, pas, de: ici },
      noces: { avec: ALIX, pas: pas + 200 }, fete: { avec: ALIX, pas }, partis: { 1: 'invite' }, naissance: { pas: pas + 100, depuis: pas - 8000 }, adoption: pas + 300, faim: 1, village: [{ pas, quoi: 'mariage', nom: 'A', famille: 'B' }],
      invite: { membre: { id: 'invite-1', nom: 'Rose', sexe: 'femme', ne: pas - 24 * 48 * 1440, metier: 'potier' }, aime: 'fleurs', dot: 40, etape: 'la', depuis: pas - 100, trajet: { points: [{ x: 50, y: 50 }, ici], depuis: pas - 200, fin: pas - 100 }, coin: [la, ici] },
      heritier: 'enfant-1', generations: ['a'], anciens: [{ id: 'a', nom: 'Vieux', sexe: 'homme', ne: -1e6, fin: 5, sort: 'mort', metier: 'paysan', visage: 3, enfants: ['x'], maisons: 1 }], savoir: ['potier'], passage: { pas: 5, de: 'a', nom: 'V', vers: moi['id'] },
      adieu: { pas, id: 'a' }, deuil: pas, pierres: { x: 'a' }, pierreVoulue: 'a', couleurs: { a: 'rouge', b: 'or', dessin: 'moities' },
    });
    moi['vie'] = { ...moi['vie'], mal: { sorte: 'rhume', depuis: pas, reste: 2 }, gele: 3, hiver: 1, apprend: 'potier', doue: 'potier', repos: pas + 100, fin: pas + 1e6 };
    return b;
  }
})();
const ouvrir = (b: unknown): EtatJeu => { const r = M.deserialiser(JSON.stringify(b)); if (!r.ok) throw new Error(r.raison); return r.etat; };
const lire = (e: EtatJeu): void => { S.gens(e); S.alertes(e); S.lireLignee(e); S.lireChronique(e); S.lirePrets(e); S.lireLaissees(e); S.avecFamilles(e).maisons.forEach((h) => boiteMaison(h)); };
/** Une sauvegarde n'écrit jamais un nombre illisible : `null` y trahit un calcul faux. */
const illisibles = (e: EtatJeu): string => /.{0,60}":null/.exec(JSON.stringify(JSON.parse(M.serialiser(e)).simulation.familles ?? {}).replaceAll('"maisonId":null', ''))?.[0] ?? '';

const RACINES: readonly [string, () => Sim, (b: Sim) => Noeud][] = [
  ['les familles, leurs clôtures, jardins, terres et ateliers', village, (b) => b.simulation['familles']], ['les prêts', village, (b) => b.simulation['prets']],
  ['ma famille', foyer, (b) => b.simulation['lignee']], ['ma vie', foyer, (b) => b.simulation['personnes'][0].vie],
];
for (const [nom, faire, racine] of RACINES) it(`${nom} : chaque champ abîmé, la partie s’ouvre et le temps avance`, () => {
  let n = 0;
  for (const chemin of chemins(racine(faire()))) {
    if (chemin.includes('maison') && typeof chemin[1] === 'string' && chemin.indexOf('maison') === 2) continue;
    for (const valeur of [null, n % 2 ? 'x' : [], n % 3 ? -1e9 : undefined]) {
      const b = faire();
      chemin.slice(0, -1).reduce((x, k) => x[k] as Noeud, racine(b))[chemin.at(-1)!] = valeur;
      const dit = `${chemin.join('.')} = ${JSON.stringify(valeur)}`;
      // Une fois sur huit, jusqu'au lendemain : les comptes se font la nuit.
      expect(() => { const e = ouvrir(b); lire(e); const f = S.avancer(e, n % 8 ? 0.5 : 26); lire(f); expect(illisibles(f)).toBe(''); }, dit).not.toThrow();
      n++;
    }
  }
  expect(n).toBeGreaterThan(30);
}, 600_000);

it('une clôture, un portail, un jardin et un atelier abîmés se réparent sans rien perdre du reste', () => {
  const sain = village();
  const f0 = sain.simulation['familles'].familles[0] as Noeud;
  // Rien d'abîmé : tout se relit tel quel.
  expect(copie(familles(ouvrir(sain))[0]!)).toMatchObject({ traces: f0['traces'], meubles: f0['meubles'], exterieurs: f0['exterieurs'] });
  const lu = (abimer: (f: Noeud) => void) => { const b = village(); abimer(b.simulation['familles'].familles[0]); return familles(ouvrir(b))[0]!; };
  const n = f0['traces'][0].trace.length as number;
  expect(lu((f) => { f['traces'][0].trace[2] = null; }).traces![0]!.trace).toHaveLength(n - 1);
  expect(lu((f) => { f['traces'][0].trace[2].x = 1e12; }).traces![0]!.trace).toHaveLength(n - 1);
  expect(lu((f) => { f['traces'][0].trace = [null, { x: 'a' }]; }).traces).toEqual([]);
  expect(lu((f) => { f['traces'][0].portails[0].ou = null; }).traces![0]).not.toHaveProperty('portails');
  expect(lu((f) => { f['exterieurs'][0].angle = 'x'; }).exterieurs).toHaveLength(f0['exterieurs'].length);
  expect(lu((f) => { f['exterieurs'][0].type = 'soucoupe'; }).exterieurs).toHaveLength(f0['exterieurs'].length - 1);
  expect(lu((f) => { f['meubles'][0].modele = 99; }).meubles![0]!.modele).toBe(0);
  const b = village();
  b.simulation['familles'].familles[2].trajet = 'x';
  const e = ouvrir(b);
  expect(familles(e)[2]).toMatchObject({ etape: 'arrive' });
  expect(familles(S.avancer(e, 1.1))[2]!.etape).toBe('attend');
});
