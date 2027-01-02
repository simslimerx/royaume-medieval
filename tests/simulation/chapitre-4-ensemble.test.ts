import { expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import { allumer } from '../../src/jeu/interface/morceaux';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import type { Personne } from '../../src/simulation/contrat';
import { nouvellePersonne } from '../../src/simulation/gens';
import { blocDe } from '../../src/simulation/roche';
import { tracerPiece } from '../modele/outils';
import { brancher, ok, pret } from './joueur';
import { type AuPied, chacunASaPlace, joueur, miner, profonde, relue, retouche, riche } from './mine-outils';
import { verifierComptes } from './verifier';

/** Tout le premier lot du chapitre 4 en même temps : une mine à trois étages, une meule, un bas fourneau, la soif, les métiers, les sentiers, les niveaux. */
brancher();
S.lecturesSeveres(true);
const milieu = (c: { x: number; y: number }) => ({ x: c.x + 0.5, y: c.y + 0.5 });
const deQui = (id: string, nom: string, vocation: Personne['vocation'], metiers: Personne['metiers'], p: { x: number; y: number }, pas: number): Personne =>
  ({ ...nouvellePersonne({ id, nom, statut: 'solde', vocation, metiers, ...p }), contrat: { salaire: 0, payeJusqua: pas, depuis: pas, abrite: pas } });
function domaine(): { l: AuPied; e: EtatJeu } {
  const l = profonde(-3);
  let e = allumer(l.e);
  const c = l.case_(1);
  // Vers le dehors, et de côté.
  const [ox, oy] = [l.pied.x - c.x, l.pied.y - c.y];
  const la = (loin: number, cote: number) => ({ x: l.pied.x + 0.5 + ox * loin + oy * cote, y: l.pied.y + 0.5 + oy * loin + ox * cote });
  const poses = [['meule_charbon', la(10, 0)], ['bas_fourneau', la(6, 5)], ['parc_minerai', la(4, -6)], ['appentis_charbon', la(10, -6)], ['puits_fortune', la(6, -1)], ['hutte_branches', la(14, 4)], ['hutte_branches', la(14, -1)], ['hutte_branches', la(14, -6)]] as const;
  const objets = poses.map(([type, p], i) => ({ id: `pose-${i}`, type, ...p, angle: 0, modele: 0, graine: i + 1 }));
  e = { ...e, exterieurs: [...e.exterieurs, ...objets as never[]] };
  const s = e.simulation!;
  const la0 = la(5, 2);
  e = retouche(e, {
    faits: [...s.faits!, ...objets.map((o) => ({ id: o.id, genre: 'exterieur', type: o.type, x: o.x, y: o.y, qualite: 1 }) as never)],
    personnes: [{ ...s.personnes[0]!, ...la(8, 2) }, deQui('aubin', 'Aubin', 'mineur', { mineur: 1, paysan: 0.8 }, la(8, 3), s.pas), deQui('colin', 'Colin', 'charbonnier', { charbonnier: 1, fondeur: 1, bucheron: 1, paysan: 1 }, la(8, 4), s.pas)],
    attelage: { ...s.attelage!, betes: [{ id: 'bete-900', espece: 'ane', nom: 'Grison', ...la0, angle: 0, faim: 0, fatigue: 0, etat: 1, piquet: la0 } as never], charrettes: [{ id: 'charrette-900', ...la(4, 3), angle: 0 } as never] },
  });
  // Du fer au deuxième étage, de l'argent au troisième.
  e = miner(e, { filons: [{ bloc: blocDe(l.case_(8)), etage: -3, ressource: 'minerai_argent', reste: 300 }, { bloc: blocDe(l.case_(7)), etage: -2, ressource: 'minerai_fer', reste: 120 }] });
  // Une maison et son feu, pour l'hiver.
  const d = M.carteDe(e)!.depart;
  const o = { x: d.x + 25, y: d.y + 12 };
  e = ok(tracerPiece(e, o, { x: o.x + 5, y: o.y + 4 }, { mur: 'bois', toit: 'chaume', sol: 'bois' })).etat;
  e = ok(M.poserOuvertureAuPoint(e, 'porte', { x: o.x + 2.5, y: o.y + 4 }, 1, undefined, 'porte_planches')).etat;
  e = ok(M.poserMeuble(e, { type: 'foyer', point: { x: o.x + 4.2, y: o.y + 0.8 } })).etat;
  for (const x of [0.8, 2.2]) e = ok(M.poserMeuble(e, { type: 'paillasse', point: { x: o.x + x, y: o.y + 1.3 } })).etat;
  return { l, e: riche(pret(e), { bois: 400, pain: 60 }) };
}

it('une année à la mine : le minerai remonte et se range, le four tourne, tout le monde boit, rien ne se crée ni ne se perd', { timeout: 600_000 }, () => {
  const { l, e: e0 } = domaine();
  let e = e0;
  const four = (type: string, recette: string): void => {
    const o = e.exterieurs.find((x) => x.type === type)!;
    if (S.lireFours(e)!.fours.find((f) => f.objetId === o.id)!.etat === 'vide') { const r = S.lancerFournee(e, { objetId: o.id, recette }); if (r.ok) e = r.etat; }
  };
  let auFond = 0; let soifAuFond = 0; let bu = 0; let soifMax = 0; let santeMin = 1; let taille30 = 0;
  const avantSoif = new Map<string, number>();
  for (let h = 0; h < 48 * 24; h++) {
    if (h % 24 === 5) {
      four('meule_charbon', 'charbon_bois');
      four('bas_fourneau', 'bas_fer');
      // Il répond au bouton de l'alerte : un outil cassé se retaille.
      for (const a of S.alertes(e)) if (a.action?.genre === 'tailler_outil') { const r = S.taillerOutilDeBois(e, a.action.outil); if (r.ok) e = r.etat; }
      if (h % 48 === 5) for (const o of S.lireFours(e)!.fours) if (o.fournee) { const r = S.menerFournee(e, o.fournee.id); if (r.ok) e = r.etat; }
      // De quoi manger : ce n'est pas ce que l'on mesure.
      if (S.joursDeNourriture(e) < 4) e = riche(e, { pain: 40 });
      if ((S.inventaire(e).bois ?? 0) < 60) e = riche(e, { bois: 100 });
    }
    e = S.avancer(e, 1);
    for (const p of e.simulation!.personnes) {
      if (p.visite || p.statut === 'libre') continue;
      const soif = p.besoins.soif!;
      [soifMax, santeMin] = [Math.max(soifMax, soif), Math.min(santeMin, p.sante)];
      if (p.etage !== undefined) { auFond++; soifAuFond = Math.max(soifAuFond, soif); }
      if ((avantSoif.get(p.id) ?? 0) > 0.25 && soif < 0.1) bu++;
      avantSoif.set(p.id, soif);
    }
    // Ni bête ni charrette dans une galerie.
    const a = e.simulation!.attelage!;
    for (const x of [...a.betes, ...a.charrettes]) for (const c of e.simulation!.montagne!.creusees) expect(Math.floor(x.x) === c.x && Math.floor(x.y) === c.y, `${x.id} dans la mine`).toBe(false);
    if (h % 24 === 0) { chacunASaPlace(e, `jour ${h / 24}`); verifierComptes(e, `jour ${h / 24}`); }
    if (h === 30 * 24) taille30 = M.serialiser(e).length;
  }
  const s = e.simulation!;
  const { recolte, fabrique } = s.bilan as { recolte: Record<string, number>; fabrique: Record<string, number> };
  const dans = (type: string) => (s.stocks.find((x) => x.objetId === e.exterieurs.find((o) => o.type === type)!.id)?.contenu ?? {}) as Record<string, number>;
  if (process.env['MESURE']) console.log(JSON.stringify({ auFond, soifAuFond, bu, soifMax, santeMin, taille30, taille48: M.serialiser(e).length, recolte, fabrique, parc: dans('parc_minerai'), appentis: dans('appentis_charbon'), niveau: S.lireRichesse(e)!.niveau, avoir: S.avoirDe(e).total, sentiers: s.sentiers?.cases.length }));
  // On a vraiment travaillé en bas, et l'on n'y est jamais resté sans boire.
  expect(auFond).toBeGreaterThan(200);
  expect(soifMax).toBeLessThan(0.85);
  expect(soifAuFond).toBeLessThan(0.8);
  expect(bu).toBeGreaterThan(80);
  expect(santeMin).toBeGreaterThan(0.8);
  // Le minerai est monté, s'est rangé, a fondu.
  expect((recolte['minerai_fer'] ?? 0) + (recolte['minerai_argent'] ?? 0)).toBeGreaterThan(100);
  expect((dans('parc_minerai')['minerai_fer'] ?? 0) + (dans('parc_minerai')['minerai_argent'] ?? 0)).toBeGreaterThan(20);
  expect(fabrique['charbon_bois']).toBeGreaterThan(60);
  expect(fabrique['fer']).toBeGreaterThan(3);
  // La partie reste petite, et se relit telle quelle.
  expect(taille30).toBeLessThan(40_000);
  expect(M.serialiser(e).length).toBeLessThan(60_000);
  expect(relue(e).simulation).toEqual(e.simulation);
  expect(l.e.simulation!.montagne!.puits).toHaveLength(2);
});

it('un mineur à l’étage −3 qui a soif boit à son outre sans remonter ; sans outre, il remonte boire et redescend', { timeout: 120_000 }, () => {
  const { l, e: e0 } = domaine();
  const filon = S.lireEtages(e0)!.etages.flatMap((x) => x.filons.map((f) => ({ ...f, n: x.n }))).find((f) => f.n === -3)!;
  const auFond = (outres: Record<string, number>): EtatJeu => {
    const s = e0.simulation!;
    const e = retouche(e0, { soif: { ...s.soif!, outres }, personnes: [{ ...joueur(e0), ...milieu(l.case_(8)), etage: -3, metiers: { mineur: 1 }, chemin: [], besoins: { ...joueur(e0).besoins, soif: 0.65 } }] });
    return ok(S.exploiterFilon(e, S.ID_JOUEUR, filon.id)).etat;
  };
  const suivre = (e: EtatJeu) => {
    let x = { ...e, horloge: { ...e.horloge, heure: 9 } };
    const etages = new Set<number>();
    for (let i = 0; i < 8 * 12 && joueur(x).besoins.soif! > 0.1; i++) { x = S.avancer(x, 1 / 12); etages.add(joueur(x).etage ?? 0); }
    const bu = joueur(x).besoins.soif!;
    for (let i = 0; i < 10 * 12 && joueur(x).etage !== -3; i++) x = S.avancer(x, 1 / 12);
    return { x, etages, bu };
  };
  const outre = suivre(auFond({ [S.ID_JOUEUR]: 4 }));
  expect(outre.bu).toBeLessThan(0.1);
  expect([...outre.etages]).toEqual([-3]);
  expect(outre.x.simulation!.soif!.outres[S.ID_JOUEUR]).toBe(3);
  const sans = suivre(auFond({}));
  expect(sans.bu).toBeLessThan(0.1);
  expect(sans.etages.has(0)).toBe(true);
  // Son ordre tient toujours : il est redescendu à son filon.
  expect(joueur(sans.x).etage).toBe(-3);
  expect(joueur(sans.x).ordres.map((o) => o.cle)).toEqual([`d:etage/${filon.id}`]);
});
