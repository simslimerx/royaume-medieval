import { beforeAll, describe, expect, it, vi } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import type { IdRessource } from '../../src/donnees/ressources';
import { coutRessource } from '../../src/economie';
import type { EtatJeu } from '../../src/jeu/contrat';
import { donner, engager } from './ferme';
import { domaine, familles } from '../../src/jeu/banc/domaine';
import { auDebutDe, regler, unVillage, village } from '../../src/jeu/banc/village';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { ameliorations, atelierDe, degreDe, poserAtelier } from '../../src/simulation/familles-maisons';
import { ok, refus } from './joueur';
import { verifierComptes } from './verifier';

/** L'argent circule (A6, A7) et les maisons changent (A8). Méthode : de vraies familles installées dans un vrai domaine, des années jouées jour par jour, toutes les pièces et tous les greniers comptés. */
beforeAll(() => { M.brancherCarte(generateur, climatPour); S.lecturesSeveres(true); });
vi.setConfig({ testTimeout: 600_000 });
const relu = (e: EtatJeu): EtatJeu => { const r = M.deserialiser(M.serialiser(e)); if (!r.ok) throw new Error(r.raison); expect(r.reparations).toEqual([]); return r.etat; };
const jours = (e: EtatJeu, n: number, chaque: (e: EtatJeu, j: number) => EtatJeu = (x) => x): EtatJeu => { let q = e; for (let j = 0; j < n; j++) q = chaque(S.avancer(q, 24), j); return q; };
const greniers = (e: EtatJeu): number => familles(e).reduce((s, f) => s + (f.compte ? f.compte.grenier + f.compte.cote : 0), 0);
const selonLeLivre = (e: EtatJeu): number => { const l = village(e).livre; return l.apporte + l.produit + l.recu + l.achete - l.mange - l.besoins - l.verse - l.emporte - l.perdu - l.vendu - l.bati; };
/** Toutes les pièces du pays : le joueur, les familles installées, et le marchand s'il est là. */
const pieces = (e: EtatJeu): number => e.simulation!.pieces + familles(e).filter((f) => f.terre).reduce((s, f) => s + f.bourse, 0);
const duDehors = (e: EtatJeu): number => { const l = village(e).livre; return l.piecesVenues - l.piecesParties - l.piecesRachat; };
const seuls = (e: EtatJeu): EtatJeu => ({ ...e, simulation: { ...e.simulation!, familles: { ...e.simulation!.familles!, prochaine: Number.MAX_SAFE_INTEGER } } });
const metiers = (e: EtatJeu, l: readonly S.Famille['metier'][]): EtatJeu => ({ ...e, simulation: { ...e.simulation!, familles: { ...e.simulation!.familles!, village: { ...village(e), prix: {} }, familles: familles(e).map((f, i) => ({ ...f, metier: l[i % l.length]!, caractere: 'patient' as const })) } } });
const prix = (e: EtatJeu, r: IdRessource): number => village(e).prix![r]!;

describe('A7, les pièces font le tour du village', () => {
  it('un an, une et six familles : chaque pièce et chaque grain se retrouvent, tous les jours', () => {
    for (const n of [1, 6]) {
      const e = seuls(auDebutDe(unVillage(n), 'ordinaire'));
      const [p0, d0] = [pieces(e), duDehors(e)];
      const fin = jours(e, 48, (q, j) => {
        expect(pieces(q) - p0, `pièces, ${n} familles, jour ${j}`).toBeCloseTo(duDehors(q) - d0, 6);
        expect(greniers(q), `greniers, ${n} familles, jour ${j}`).toBeCloseTo(selonLeLivre(q), 6);
        expect(familles(q).every((f) => f.bourse >= 0 && Number.isInteger(f.bourse) && (!f.compte || (f.compte.grenier >= -1e-9 && f.compte.cote >= -1e-9)))).toBe(true);
        verifierComptes(q, `jour ${j}`);
        return q;
      });
      const [a, b] = [village(e).livre, village(fin).livre];
      console.info(n, 'familles en un an :', { duMarchand: b.piecesVenues - a.piecesVenues, auMarchand: b.piecesParties - a.piecesParties, entreElles: b.echange - a.echange, auJoueur: b.piecesVersees - a.piecesVersees, enRecolte: Math.round(b.verse - a.verse) });
      if (n === 6) {
        // La table A11 : par famille, environ 180 des autres, 200 du marchand, 90 de loyer.
        expect((b.piecesVenues - a.piecesVenues) / 6).toBeGreaterThan(120);
        expect((b.piecesVenues - a.piecesVenues) / 6).toBeLessThan(215);
        expect((b.echange - a.echange) / 6).toBeGreaterThan(70);
        expect((b.piecesVersees - a.piecesVersees + b.verse - a.verse) / 6).toBeGreaterThan(75);
      } else expect(b.echange).toBe(a.echange);
    }
  });
  it('un boulanger vend cher, deux moins ; le prix glisse, jamais plus de cinq centièmes par jour, entre 0,7 et 1,5', () => {
    const base = seuls(auDebutDe(unVillage(6), 'ordinaire'));
    const un = metiers(base, ['boulanger', 'paysan', 'paysan', 'paysan', 'potier', 'tisserand']);
    const deux = metiers(base, ['boulanger', 'boulanger', 'paysan', 'paysan', 'potier', 'tisserand']);
    const suivre = (e: EtatJeu): number[] => { const l: number[] = []; jours(e, 30, (q) => { l.push(prix(q, 'pain')); return q; }); return l; };
    const [p1, p2] = [suivre(un), suivre(deux)];
    console.info('le pain, en part de sa valeur : un boulanger', p1.at(-1)!.toFixed(2), ', deux', p2.at(-1)!.toFixed(2));
    expect(p1.at(-1)! / p2.at(-1)!).toBeGreaterThan(1.3);
    for (const l of [p1, p2]) { expect(l.every((x) => x >= 0.7 && x <= 1.5)).toBe(true); expect(l.slice(1).every((x, i) => Math.abs(x - l[i]!) <= 0.05 + 1e-9)).toBe(true); }
    // Le second boulanger partage les clients : chacun en a moins.
    const [c1, c2] = [jours(un, 2), jours(deux, 2)].map((e) => familles(e)[0]!.compte!.clients!);
    expect(c2!).toBeLessThan(c1!);
  });
  it('un artisan sans clients cultive : il gagne comme un paysan, et le dit', () => {
    const e = regler(auDebutDe(unVillage(1), 'ordinaire'), {}, { metier: 'potier' });
    const q = jours(e, 14);
    const v = S.lireFamilles(q)!.familles[0]!.compte!;
    expect(v.argent.clients).toBeLessThan(0.2);
    expect(v.argent.metier).toMatch(/Presque pas de clients/);
    expect(v.causes.find((c) => c.quoi === 'Ils n’ont pas de clients')).toMatchObject({ points: -5 });
    expect(refus(S.acheterAuVillage(q, 'famille-1', 'pain', 1))).toMatch(/ne vendent pas/);
    // Une commande du joueur lui redonne de l'ouvrage.
    const r = jours(ok(S.acheterAuVillage(q, 'famille-1', 'poterie', 4)).etat, 1);
    expect(S.lireFamilles(r)!.familles[0]!.compte!.argent.clients!).toBeGreaterThan(0.4);
    expect(S.lireFamilles(r)!.familles[0]!.compte!.causes.some((c) => c.quoi === 'Ils ont du travail')).toBe(true);
  });
  it('acheter à une famille : les pièces chez elle, la marchandise devant chez toi', () => {
    const e = auDebutDe(unVillage(6), 'ordinaire');
    const o = S.lireAuVillage(e)!.offres.find((x) => x.ressource === 'pain')!;
    const r = ok(S.acheterAuVillage(e, o.famille, 'pain', 5)).etat;
    const paye = e.simulation!.pieces - r.simulation!.pieces;
    expect(paye).toBe(Math.max(1, Math.round(5 * o.prix)));
    expect(pieces(r)).toBe(pieces(e));
    expect(S.quantiteDe(r, 'pain') - S.quantiteDe(e, 'pain')).toBe(5);
    expect(greniers(r)).toBeCloseTo(selonLeLivre(r), 6);
    verifierComptes(r);
    expect(refus(S.acheterAuVillage(e, o.famille, 'pain', 100_000))).toMatch(/Ils n’en ont que/);
  });
  it('vendre aux familles à son prix : moins cher que le voisin, elles viennent ; plus cher, non ; la réserve gardée ne part pas', () => {
    const p = { x: domaine().o.x + 12, y: domaine().o.y + 9 };
    const e = donner(seuls(auDebutDe(unVillage(6), 'ordinaire')), 'pain', 200, p);
    const vend = (part: number, garde = 0): EtatJeu => jours(ok(S.reglerEtal(e, 'pain', { prix: part, garde })).etat, 12);
    const [bas, haut] = [vend(0.8), vend(1.5)];
    const ligne = (q: EtatJeu): S.LigneEtal => S.lireAuVillage(q)!.etal.find((x) => x.ressource === 'pain')!;
    console.info('en douze jours, pain vendu', ligne(bas).vendu, 'miches à 0,8 fois la valeur,', ligne(haut).vendu, 'à 1,5');
    expect(ligne(bas).vendu).toBeGreaterThan(20);
    expect(ligne(haut).vendu).toBe(0);
    expect(ligne(vend(0.8, 1_000_000)).vendu).toBe(0);
    for (const q of [bas, haut]) { verifierComptes(q); expect(pieces(q) - pieces(e)).toBeCloseTo(duDehors(q) - duDehors(e), 6); expect(greniers(q)).toBeCloseTo(selonLeLivre(q), 6); }
  });
  it('commander un meuble : payé d’avance, prêt plus tôt quand on est de haut rang, livré sous le toit', () => {
    const e = regler(seuls(auDebutDe(unVillage(6), 'ordinaire')), { grenier: 900 });
    const range = ok(S.activerMobilier(e)).etat;
    const riche = { ...range, simulation: { ...range.simulation!, pieces: 5000 } } as EtatJeu;
    const o = S.lireAuVillage(riche)!.meubles.find((x) => x.type === 'table_bois')!;
    expect(o.raison).toBeUndefined();
    const c = ok(S.commanderMeuble(riche, 'table_bois')).etat;
    expect(riche.simulation!.pieces - c.simulation!.pieces).toBe(o.prix);
    expect(pieces(c)).toBe(pieces(riche));
    expect(greniers(c) - greniers(riche)).toBeCloseTo(selonLeLivre(c) - selonLeLivre(riche), 6);
    expect(relu(c)).toEqual(c);
    const avant = c.simulation!.ranges!.length;
    let q = c;
    let j = 0;
    while (q.simulation!.ranges!.length === avant && j < 40) { q = S.avancer(q, 24); j++; }
    expect(Math.abs(j - o.jours)).toBeLessThanOrEqual(1);
    expect(q.simulation!.ranges!.at(-1)).toMatchObject({ type: 'table_bois' });
    expect(S.alertes(q).some((a) => /l’ont livré/.test(a.phrase))).toBe(true);
    const noble = { ...riche, simulation: { ...riche.simulation!, richesse: { ...riche.simulation!.richesse!, rang: 6 } } } as EtatJeu;
    expect(S.lireAuVillage(noble)!.meubles.find((x) => x.type === 'table_bois')!.jours).toBe(o.jours - 3);
  });
  it('le chef de famille demande avant d’engager ton ouvrier ; oui, il y va quelques jours et tu es payé ; non, rien ne bouge', () => {
    let e = regler(auDebutDe(unVillage(1), 'ordinaire'), {}, { bourse: 250 });
    e = engager(seuls(e), 'paysan', { x: domaine().o.x + 10, y: domaine().o.y + 8 });
    const demande = (q: EtatJeu): S.Alerte | undefined => S.alertes(q).find((a) => a.id.startsWith('famille_bras:'));
    for (let k = 0; k < 48 && !demande(e); k++) e = S.avancer(e, 2);
    expect(demande(e)!.phrase).toMatch(/Nous prêterais-tu/);
    const non = ok(S.repondreBras(e, false)).etat;
    expect([non.simulation!.pieces, demande(non)]).toEqual([e.simulation!.pieces, undefined]);
    const b = village(e).bras!;
    const oui = ok(S.repondreBras(e, true)).etat;
    expect(oui.simulation!.pieces - e.simulation!.pieces).toBe(b.prix);
    const lui = (q: EtatJeu): S.Personne => q.simulation!.personnes.find((p) => p.id === b.personne)!;
    expect(lui(oui).autonome).toBe(false);
    const porte = familles(oui)[0]!.chemins!.entree![0]!;
    let la = oui;
    let k = 0;
    while (Math.hypot(lui(la).x - porte.x, lui(la).y - porte.y) > 2 && k < 12) { la = S.avancer(la, 1); k++; }
    expect(k).toBeLessThan(12);
    expect(relu(la).simulation!.familles).toEqual(la.simulation!.familles);
    const apres = jours(oui, 5);
    expect([lui(apres).autonome, village(apres).bras]).toEqual([true, undefined]);
    expect(greniers(apres)).toBeCloseTo(selonLeLivre(apres), 6);
    expect(lui(ok(S.rappelerBras(la)).etat).autonome).toBe(true);
  });
});

describe('A6, l’atelier de chacun', () => {
  it('sur une terre de la taille qu’ils demandent, l’atelier trouve sa place, sans toucher ni la maison ni le potager', () => {
    const e = unVillage(6);
    let poses = 0;
    let tout = 0;
    for (const f of familles(e)) for (const metier of ['boulanger', 'potier', 'tisserand', 'forgeron', 'meunier', 'brasseur'] as const) {
      const nu: S.Famille = { ...f, metier, exterieurs: f.exterieurs!.filter((x) => !x.id.endsWith('/atelier')), meubles: f.meubles!.filter((x) => !x.id.endsWith('/atelier')) };
      const g = poserAtelier(nu);
      tout++;
      const a = atelierDe(g);
      if (!a) continue;
      poses++;
      const p = f.terre!.parcelle!;
      expect(a.x > p.x && a.x < p.x + p.l && a.y > p.y && a.y < p.y + p.h).toBe(true);
      expect(poserAtelier(g)).toBe(g);
    }
    console.info(`ateliers posés sur des terres de 80 m² : ${poses} sur ${tout}`);
    expect(poses / tout).toBeGreaterThan(0.6);
  });
});

describe('A8, leur maison change une fois par an', () => {
  it('dix ans, trois familles : une date par an, une maison qui monte, les lits à leur place, et le compte juste', () => {
    let e = seuls(auDebutDe(unVillage(6), 'ordinaire'));
    const suivies = ['famille-1', 'famille-2', 'famille-6'];
    const histoire = new Map(suivies.map((id) => [id, [] as string[]]));
    const f = (q: EtatJeu, id: string): S.Famille => familles(q).find((x) => x.id === id)!;
    const debut = new Map(suivies.map((id) => [id, S.valeurMaison(e, f(e, id))]));
    for (let an = 1; an <= 10; an++) {
      let vus = new Map(familles(e).map((x) => [x.id, x.compte?.achats?.filter((a) => a.prix > 0).at(-1)?.pas]));
      const changements = new Map<string, Set<number>>();
      for (let j = 0; j < 48; j++) {
        e = S.avancer(e, 24);
        for (const x of familles(e)) {
          const pas = x.compte?.achats?.filter((a) => a.prix > 0).at(-1)?.pas;
          if (pas !== undefined && pas !== vus.get(x.id)) changements.set(x.id, (changements.get(x.id) ?? new Set()).add(Math.floor(pas / 1440)));
        }
        vus = new Map(familles(e).map((x) => [x.id, x.compte?.achats?.filter((a) => a.prix > 0).at(-1)?.pas]));
      }
      // Jamais deux dates dans la même année.
      expect([...changements.values()].every((x) => x.size === 1)).toBe(true);
      for (const id of suivies) { const v = S.lireFamilles(e)!.familles.find((x) => x.id === id)!.compte!.argent; histoire.get(id)!.push(`an ${an} : ${v.maison!.valeur} (degré ${v.maison!.degre}), ${v.achats[0]?.quoi ?? 'rien'}`); }
      expect(greniers(e)).toBeCloseTo(selonLeLivre(e), 5);
      verifierComptes(e);
    }
    for (const id of suivies) {
      console.info(`${f(e, id).nom}, ${f(e, id).metier}, ${f(e, id).caractere}, au départ ${Math.round(debut.get(id)!)}\n  ${histoire.get(id)!.join('\n  ')}`);
      const fin = S.valeurMaison(e, f(e, id));
      expect(fin).toBeGreaterThan(debut.get(id)! * 1.5);
      expect(degreDe(fin)).toBeGreaterThanOrEqual(9);
      expect(degreDe(fin)).toBeLessThanOrEqual(17);
      // Chacun a encore son lit, dans la maison.
      const g = f(e, id);
      expect(g.meubles!.filter((m) => m.id.includes('/lit-')).length).toBeGreaterThanOrEqual(Math.min(3, g.membres.length));
    }
    expect(relu(e)).toEqual(e);
  });
  it('rien ne sort de chez elle : meubles dans les murs, sans se chevaucher ; pièce de plus dans la parcelle', () => {
    const e = unVillage(6);
    let pieces2 = 0;
    for (let g = 0; g < 6; g++) {
      let f = familles(e)[g]!;
      for (let k = 0; k < 40; k++) {
        const a = ameliorations(e, f, 100_000);
        if (!a) break;
        expect(a.prix).toBeGreaterThan(0);
        f = a.apres;
        const h = f.maison!;
        const p = f.terre!.parcelle!;
        const monde = M.contoursMonde(h).flat();
        expect(monde.every((q) => q.x > p.x && q.x < p.x + p.l && q.y > p.y && q.y < p.y + p.h)).toBe(true);
        for (const m of f.meubles!.filter((x) => x.maisonId === h.id)) expect(M.pieceSous({ ...e, maisons: [h] }, M.poseMonde({ ...e, maisons: [h] }, m)), `${m.type} dans la maison`).not.toBeNull();
      }
      if (f.maison!.pieces.length > 1) pieces2++;
      console.info(`${f.nom} : au bout du chemin, ${Math.round(S.valeurMaison(e, f))} pièces, ${f.maison!.toit}, ${f.maison!.pieces[0]!.mur}, ${f.maison!.pieces[0]!.sol}, ${f.maison!.pieces.length} pièce(s), ${f.meubles!.map((m) => m.type).join(' ')}`);
    }
    expect(pieces2).toBeGreaterThan(0);
  });
});
