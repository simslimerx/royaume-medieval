import { describe, expect, it, vi } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { FACONS, IDS_OUTILS, type IdOutil, type IdQualite, OUTIL_DU_GESTE, QUALITES, REPARER_OUTIL } from '../../src/simulation/donnees/outils';
import { TRAVAUX } from '../../src/simulation/donnees/travaux';
import { ouvrir } from '../../src/simulation/monde';
import { nomOutil, outilDuTravail, travailEntretien } from '../../src/simulation/outils';
import type { EtatOutils, OutilReel } from '../../src/simulation/outils-etat';
import { type Annee, bonJoueur, brancher, depart, designerProche, jouer, jours, maladroit, nouvelle, ok, passif, phrases, pret, proches, rallier, refus } from './joueur';
import { tracerPiece } from '../modele/outils';
import { verifierComptes } from './verifier';

brancher();
S.lecturesSeveres(true);
vi.setConfig({ testTimeout: 60_000 });
const allume = (e: EtatJeu): EtatJeu => ok(S.activerOutils(e)).etat;
/** Un joueur qui, en regardant sa partie, touche le bouton des alertes d'outil. */
const obeissant = (agir: (e: EtatJeu, a: Annee) => EtatJeu, chaque = 1) => (e: EtatJeu, a: Annee): EtatJeu => {
  let r = agir(e, a);
  if (Math.floor(M.jourDe(r)) % chaque) return r;
  for (const x of S.alertes(r)) if (x.action && S.tailleOutil(r, x.action.outil)?.faisable) r = ok(S.taillerOutilDeBois(r, x.action.outil)).etat;
  return r;
};
const reg = (e: EtatJeu): EtatOutils => e.simulation!.outils!;
const compte = (e: EtatJeu): number => Math.round(S.quantiteDe(e, 'outils'));
const avecSim = (e: EtatJeu, s: Partial<S.Simulation>): EtatJeu => ({ ...e, simulation: { ...e.simulation!, ...s } });
/** Change les outils sans toucher au reste : le compte des réserves suit. */
const avecOutils = (e: EtatJeu, l: readonly (Partial<OutilReel> & { outil: IdOutil })[]): EtatJeu => {
  const s = e.simulation!;
  const n = l.length - compte(e);
  const stocks = s.stocks.map((x) => { const { outils: q, ...reste } = x.contenu; return q ? { ...x, contenu: { ...reste, ...(q + n > 0 && { outils: q + n }) } } : x; });
  const bilan = n > 0 ? { ...s.bilan, fabrique: { ...s.bilan.fabrique, outils: (s.bilan.fabrique.outils ?? 0) + n } } : n < 0 ? { ...s.bilan, use: { ...s.bilan.use, outils: (s.bilan.use.outils ?? 0) - n } } : s.bilan;
  return avecSim(e, { stocks, bilan, outils: { ...s.outils!, liste: l.map((o, i) => ({ id: `essai-${i}`, qualite: 'fer' as IdQualite, usure: 0, reparations: 0, ...o })) } });
};
const cinq = (sauf: readonly IdOutil[] = []): { outil: IdOutil }[] => IDS_OUTILS.filter((o) => !sauf.includes(o)).map((outil) => ({ outil }));
/** Les réserves et le registre disent la même chose. */
const daccord = (e: EtatJeu): void => { expect(reg(e).liste).toHaveLength(compte(e)); verifierComptes(e); };

describe('éteints', () => {
  it('rien ne change et rien ne se lit', () => {
    const e = nouvelle(1);
    expect(S.outils(e)).toBeNull();
    expect(S.trousse(e, S.ID_JOUEUR)).toEqual([]);
    expect(S.outilTenu(e, S.ID_JOUEUR)).toBeNull();
    expect(compte(e)).toBe(3);
    expect(refus(S.commanderOutil(e, { outil: 'hache', qualite: 'fer' }))).toMatch(/pas encore/);
    expect(jours(e, 1).simulation!.outils).toBeUndefined();
  });
});

describe('les données', () => {
  it('chaque travail qui veut un outil sait lequel, et aucun travail qui se faisait à mains nues n’en réclame', () => {
    for (const [g, f] of Object.entries(TRAVAUX) as [S.GenreTravail, { outil: boolean }][]) {
      const o = outilDuTravail({ sim: { chantiers: [] } } as never, { cle: 't:x', genre: g });
      expect(!!o?.requis, g).toBe(f.outil);
      if (f.outil) expect(OUTIL_DU_GESTE[g], g).toBeDefined();
    }
  });
  it('chaque qualité dure plus que la précédente, et va au moins aussi vite', () => {
    const [bois, fer, bronze, acier, mithril, runite] = (['bois', 'fer', 'bronze', 'acier', 'mithril', 'runite'] as const).map((q) => QUALITES[q]);
    expect([bois!.duree, fer!.duree, acier!.duree, mithril!.duree, runite!.duree]).toEqual([QUALITES.bois.duree, 200, 400, 4000, 6000]);
    expect(bois!.duree).toBeLessThan(fer!.duree);
    expect(bronze).toMatchObject({ duree: acier!.duree, roche: acier!.roche });
    expect(bois!.ailleurs).toBeLessThan(fer!.ailleurs);
    expect(mithril!.ailleurs).toBeGreaterThan(acier!.ailleurs);
    expect(runite!.roche).toBeGreaterThan(mithril!.roche);
    // Le bois va comme les « outils » d'avant : le début ne change pas.
    expect([bois!.ailleurs, bois!.roche]).toEqual([1, 1]);
    expect(acier!.ailleurs).toBeGreaterThan(fer!.ailleurs);
    expect(FACONS.bois.metier).toBe('paysan');
  });
  it('les noms s’accordent', () => {
    expect(nomOutil({ outil: 'hache', qualite: 'acier' })).toBe('Hache d’acier');
    expect(nomOutil({ outil: 'marteau', qualite: 'mithril' })).toBe('Marteau de mithril');
  });
});

describe('la trousse et la migration', () => {
  it('un pays neuf part avec les cinq outils, en bois ; allumer deux fois ne change rien', () => {
    const e = allume(nouvelle(1));
    expect(reg(e).liste.map((o) => o.outil).sort()).toEqual([...IDS_OUTILS].sort());
    expect(reg(e).liste.every((o) => o.qualite === 'bois' && o.usure === 0)).toBe(true);
    expect(ok(S.activerOutils(e)).etat).toBe(e);
    expect(S.alertes(e).some((a) => a.id === 'premier_outil')).toBe(false);
    daccord(e);
  });
  it('un pays commencé garde ses outils et leur usure ; ce qui manque est donné en bois', () => {
    const e0 = jours(nouvelle(1), 1);
    const e = allume(avecSim(e0, { outillage: { fortune: 1, usureFer: 120, usureFortune: 12, taille: 0 } }));
    const l = reg(e).liste;
    expect(l.filter((o) => o.qualite === 'fer').map((o) => [o.outil, o.usure])).toEqual([['hache', 120], ['marteau', 0]]);
    expect(l.filter((o) => o.qualite === 'bois').map((o) => o.usure).sort()).toEqual([0, 0, 12]);
    expect(new Set(l.map((o) => o.outil)).size).toBe(5);
    daccord(e);
  });
  it('sans aucun outil, ou avec douze, tout tient', () => {
    const e0 = jours(nouvelle(1), 1);
    const n = (q: number): EtatJeu => { const s = e0.simulation!; return avecSim(e0, { stocks: s.stocks.map((x) => { const { outils: o, ...r } = x.contenu; return o ? { ...x, contenu: { ...r, ...(q && { outils: q }) } } : x; }), bilan: { ...s.bilan, depart: { ...s.bilan.depart, outils: 3 + Math.max(0, q - 3) }, ...(q < 3 && { use: { outils: 3 - q } }) } }); };
    const [rien, douze] = [allume(n(0)), allume(n(12))];
    expect(reg(rien).liste).toHaveLength(5);
    expect(reg(rien).liste.every((o) => o.qualite === 'bois')).toBe(true);
    expect(reg(douze).liste).toHaveLength(12);
    daccord(rien);
    daccord(douze);
  });
  it('un outil de runite déjà forgé devient une pioche ; allumées, les légendes ont leurs offres', () => {
    const e0 = jours(nouvelle(1), 1);
    const e = allume(avecSim(e0, { legendes: { commandes: [], outils: { mithril: { nombre: 0, usure: 0 }, runite: { nombre: 1, usure: 7 } }, finitions: {}, objets: {} } }));
    expect(reg(e).liste.filter((o) => o.qualite === 'runite')).toMatchObject([{ outil: 'pioche', usure: 7 }]);
    expect(S.outils(e)!.offres.find((o) => o.qualite === 'mithril')).toMatchObject({ possible: false, raison: 'Il faut un maître forgeron.' });
    daccord(e);
  });
  it('la partie se relit telle quelle ; abîmée, elle se répare', () => {
    const e = avecOutils(allume(nouvelle(1)), [{ outil: 'hache', usure: 33, reparations: 2 }, ...cinq(['hache'])]);
    const relu = ok(M.deserialiser(M.serialiser(e)) as { ok: true; etat: EtatJeu }).etat;
    expect(reg(relu)).toEqual(reg(e));
    const brut = JSON.parse(M.serialiser(e));
    const trouver = (x: unknown): { liste: unknown[] } | null => { if (typeof x !== 'object' || !x) return null; const o = x as Record<string, unknown>; if (o['outils'] && typeof o['outils'] === 'object') return o['outils'] as { liste: unknown[] }; for (const v of Object.values(o)) { const r = trouver(v); if (r) return r; } return null; };
    trouver(brut)!.liste = [{ id: 'a', outil: 'licorne', qualite: 'fer' }, null, { id: 'b', outil: 'faux', qualite: 'bois', usure: 'x' }];
    const casse = ok(M.deserialiser(JSON.stringify(brut)) as { ok: true; etat: EtatJeu }).etat;
    expect(S.outils(casse)!.familles.every((f) => f.outils.length === 1)).toBe(true);
    daccord(S.avancer(casse, 1));
  });
});

describe('à l’ouvrage', () => {
  it('il prend la hache pour l’arbre, elle seule s’use, et le dessin le sait', () => {
    let e = designerProche(allume(nouvelle(1)), 'arbre', 'abattre').e;
    let vu = false;
    for (let i = 0; i < 48 && !vu; i++) {
      e = S.avancer(e, 0.25);
      const g = S.gens(e)[0]!;
      if (g.travail !== 'abattre') continue;
      vu = true;
      expect(g.outil).toEqual({ outil: 'hache', qualite: 'bois' });
      expect(S.outilTenu(e, S.ID_JOUEUR)).toMatchObject({ outil: 'hache', nom: 'Hache de bois', tenuPar: S.ID_JOUEUR });
      expect(S.trousse(e, S.ID_JOUEUR).find((x) => x.enMain)?.outil).toBe('hache');
      expect(S.trousse(e, S.ID_JOUEUR).every((x) => x.prend && !x.raison)).toBe(true);
    }
    expect(vu).toBe(true);
    e = S.avancer(e, 3);
    const use = reg(e).liste.filter((o) => o.usure > 0).map((o) => o.outil);
    expect(use).toEqual(['hache']);
  });
  it('sans hache, rien ne se taille tout seul : l’alerte dit quoi toucher, et le bouton le fait aussitôt, avant ses autres ordres', () => {
    const sans = avecOutils(allume(nouvelle(1)), cinq(['hache']));
    const { e, tacheId, s } = designerProche(sans, 'arbre', 'abattre');
    const a = S.alertes(e).filter((x) => x.action);
    expect(a).toMatchObject([{ id: 'outil:hache', niveau: 'attention', phrase: 'Il te faut une hache, et tu n’en as plus : touche « Tailler un outil de bois » : deux bûches et trois heures.', action: { genre: 'tailler_outil', outil: 'hache', nom: 'Tailler un outil de bois' } }]);
    expect(phrases(e).filter((x) => /hache/.test(x))).toHaveLength(1);
    expect(S.outils(e)!.familles.find((f) => f.outil === 'hache')!.manque).toMatch(/touche « Tailler un outil de bois »/);
    const seul = jours(e, 2);
    expect(reg(seul).liste.some((o) => o.outil === 'hache')).toBe(false);
    expect(seul.simulation!.taches.some((t) => t.id === tacheId)).toBe(true);
    const bouton = S.tailleOutil(e, 'hache')!;
    expect(bouton).toMatchObject({ faisable: true, donne: 'Hache de bois', cout: { materiaux: { bois: 2 } } });
    expect(bouton.heures).toBeCloseTo(3.2);
    let suite = ok(S.ordonner(e, S.ID_JOUEUR, { genre: 'glaner', ressource: 'paille', point: { x: s.x, y: s.y } }) as { ok: true; etat: EtatJeu } | { ok: false }).etat;
    suite = ok(S.taillerOutilDeBois(suite, 'hache')).etat;
    expect(suite.simulation!.personnes[0]!.ordres[0]!.cle).toMatch(/^j:/);
    expect(phrases(suite).find((x) => /hache/.test(x))).toMatch(/il est en train de la tailler en bois/);
    // Toucher deux fois n'en demande qu'une.
    expect(reg(ok(S.taillerOutilDeBois(suite, 'hache')).etat).commandes).toHaveLength(1);
    // La hache, puis l'arbre : trois heures, puis deux journées d'abattage.
    suite = jours(suite, 3);
    expect(reg(suite).liste.filter((o) => o.outil === 'hache').map((o) => o.qualite)).toEqual(['bois']);
    expect(suite.simulation!.taches.some((t) => t.id === tacheId)).toBe(false);
    daccord(suite);
  });
  it('sans bûches, le bouton est grisé et l’alerte dit où en trouver', () => {
    const base = designerProche(avecOutils(allume(nouvelle(1)), cinq(['hache'])), 'arbre', 'abattre').e;
    const s = base.simulation!;
    const e = avecSim(base, { stocks: s.stocks.map((x) => { const { bois: _bois, ...reste } = x.contenu; return { ...x, contenu: reste }; }) });
    expect(S.tailleOutil(e, 'hache')).toMatchObject({ faisable: false });
    expect(refus(S.taillerOutilDeBois(e, 'hache'))).toMatch(/Il manque 2 bûches/);
    expect(phrases(e).find((x) => /hache/.test(x))).toMatch(/Tiens le doigt sur un arbre et choisis « Ramasser des branches »\.$/);
  });
  it('elle casse en plein travail : l’ouvrage s’arrête, l’alerte le dit ; d’autres travaux continuent', () => {
    let e = designerProche(avecOutils(allume(nouvelle(1)), [{ outil: 'hache', usure: QUALITES.fer.duree - 0.2, reparations: 3 }, ...cinq(['hache'])]), 'arbre', 'abattre').e;
    e = jours(e, 1);
    expect(e.simulation!.bilan.use.outils).toBe(1);
    expect(e.simulation!.taches.some((t) => t.genre === 'abattre' && t.fait > 0)).toBe(true);
    expect(S.gens(e)[0]!.travail).not.toBe('abattre');
    expect(phrases(e)).toContain('Ta hache s’est cassée, l’ouvrage s’arrête : touche « Tailler un outil de bois » : deux bûches et trois heures.');
    const relu = ok(M.deserialiser(M.serialiser(e)) as { ok: true; etat: EtatJeu }).etat;
    expect(reg(relu).casse).toEqual(reg(e).casse);
    e = jours(ok(S.taillerOutilDeBois(e, 'hache')).etat, 2);
    expect(e.simulation!.taches.some((t) => t.genre === 'abattre')).toBe(false);
    expect(phrases(e).some((x) => /cassée/.test(x))).toBe(false);
    daccord(e);
  });
  it('un outil qui ne manque à personne ne se taille pas', () => {
    const e = jours(designerProche(avecOutils(allume(nouvelle(1)), cinq(['pioche'])), 'arbre', 'abattre').e, 2);
    expect(reg(e).liste.some((o) => o.outil === 'pioche')).toBe(false);
  });
  it('usé, il se répare de lui-même avant de casser ; au bout de ses réparations, on prévient, puis il casse', () => {
    const duree = QUALITES.fer.duree;
    const base = allume(nouvelle(1));
    const use = jours(avecOutils(base, [{ outil: 'hache', usure: duree * 0.85 }, ...cinq(['hache'])]), 1);
    const h = reg(use).liste.find((o) => o.outil === 'hache')!;
    expect(h.reparations).toBe(1);
    expect(h.usure).toBeCloseTo(duree * (0.85 - REPARER_OUTIL.rendu), 0);
    const fini = designerProche(avecOutils(base, [{ outil: 'hache', usure: duree - 0.3, reparations: 3 }, ...cinq(['hache'])]), 'arbre', 'abattre').e;
    expect(phrases(fini)).toContain('Ta hache ne se répare plus et va bientôt casser. Pour en avoir une d’avance, touche « Tailler un outil de bois » : deux bûches et trois heures.');
    const apres = jours(fini, 2);
    expect(apres.simulation!.bilan.use.outils).toBe(1);
    daccord(apres);
  });
  it('une meule à affûter bâtie, il y va et répare deux fois plus vite ; sans elle, il répare quand même', () => {
    const e = avecOutils(allume(nouvelle(1)), [{ outil: 'hache', usure: 170 }, ...cinq(['hache'])]);
    const { depart: d } = M.carteDe(e)!;
    const pose = { ...e, exterieurs: [...e.exterieurs, { ...e.exterieurs[0]!, id: 'meule', type: 'meule_affuter', x: d.x + 16, y: d.y + 16 }] } as EtatJeu;
    const bati = avecSim(pose, { faits: [...(e.simulation!.faits ?? []), { id: 'meule', type: 'meule_affuter' } as never] });
    const t = (x: EtatJeu) => travailEntretien(ouvrir(x), 'essai-0')!;
    expect(t(e).heures).toBe(REPARER_OUTIL.heures);
    expect(t(bati)).toMatchObject({ x: d.x + 16, y: d.y + 16, heures: REPARER_OUTIL.meule });
    expect(REPARER_OUTIL.meule * 2).toBe(REPARER_OUTIL.heures);
  });
  it('à deux pour une hache : celle-ci reste au joueur, l’autre se taille la sienne en bois', () => {
    const base = avecOutils(allume(nouvelle(1)), cinq());
    const moi = base.simulation!.personnes[0]!;
    let e = avecSim(base, { personnes: [moi, { ...moi, id: 'compagnon', nom: 'Aubin', statut: 'solde', ordres: [], consignes: [{ travaux: ['abattre'] }] }] });
    e = designerProche(e, 'arbre', 'abattre').e;
    for (const s of proches(e, 'arbre', 6).slice(1)) { const x = S.designer(rallier(e, s), { genre: 'abattre', sauvageId: s.id }); if (x.ok) e = x.etat; }
    expect(S.trousse(e, 'compagnon').find((x) => x.outil === 'hache')?.raison).toBe('Il lui manque une hache : il s’en taille une en bois.');
    for (let i = 0; i < 48; i++) {
      e = S.avancer(e, 0.5);
      const haches = reg(e).liste.filter((o) => o.outil === 'hache').length;
      expect(S.gens(e).filter((g) => g.travail === 'abattre' && g.outil).length).toBeLessThanOrEqual(haches);
    }
    expect(reg(e).liste.filter((o) => o.outil === 'hache').map((o) => [o.qualite, o.a])).toEqual([['fer', undefined], ['bois', 'compagnon']]);
    daccord(e);
  });
  it('le premier outil de métal s’annonce, un jour, avec ce qu’il change', () => {
    const e = avecOutils(allume(nouvelle(1)), cinq().map((o) => ({ ...o, qualite: 'bois' as const })));
    expect(phrases(e).some((p) => /première/.test(p))).toBe(false);
    const s = e.simulation!;
    const achat = S.avancer(avecSim(e, { stocks: s.stocks.map((x) => (x.contenu.outils ? { ...x, contenu: { ...x.contenu, outils: 6 } } : x)), bilan: { ...s.bilan, achete: { outils: 1 } } }), 0.1);
    expect(phrases(achat).find((p) => /première/.test(p))).toMatch(/^Ta première hache de fer : elle travaille \d+ % plus vite que le bois et dure \d+ fois plus longtemps\.$/);
    expect(phrases(jours(achat, 1.1)).some((p) => /première/.test(p))).toBe(false);
  });
  it('un outil de bois va moins vite ; le devis affiché le dit', () => {
    const base = allume(nouvelle(1));
    const fer = avecOutils(base, cinq());
    const heures = (e: EtatJeu): number => { const d = designerProche(e, 'arbre', 'abattre'); return S.actionsSur(d.e, { sauvageId: d.s.id }).find((a) => a.id === 'couper')!.heures; };
    expect(heures(avecOutils(base, [{ outil: 'hache', qualite: 'bois' }, ...cinq(['hache'])])) / heures(fer)).toBeCloseTo(QUALITES.fer.ailleurs / QUALITES.bois.ailleurs, 5);
  });
});

describe('acheter, vendre, commander', () => {
  const plus = (e: EtatJeu, n: number): EtatJeu => { const s = e.simulation!; return avecSim(e, { stocks: s.stocks.map((x) => (x.contenu.outils ? { ...x, contenu: { ...x.contenu, outils: x.contenu.outils + n } } : x)), bilan: { ...s.bilan, ...(n > 0 ? { achete: { outils: n } } : { vendu: { outils: -n } }) } }); };
  it('le marchand ne prend pas les outils de bois', () => {
    const e = ok(S.activerVisiteurs(allume(nouvelle(1)))).etat;
    expect(S.lireCommerce(e)!.vendre.some((o) => o.ressource === 'outils')).toBe(false);
    expect(S.lireCommerce(avecOutils(e, [...cinq(['hache']), { outil: 'hache', qualite: 'bois' }]))!.vendre.find((o) => o.ressource === 'outils')!.quantite).toBe(4);
  });
  it('acheté au marchand, c’est celui qui manque, comme annoncé ; vendu, c’est le moins bon des doubles', () => {
    const sans = avecOutils(allume(nouvelle(1)), cinq(['faux']));
    expect(S.outils(sans)!.prochainAchat.nom).toBe('Faux de fer');
    const e = S.avancer(plus(sans, 1), 0.1);
    expect(reg(e).liste.filter((o) => o.outil === 'faux').map((o) => o.qualite)).toEqual(['fer']);
    const double = avecOutils(allume(nouvelle(1)), [...cinq(), { outil: 'pelle', qualite: 'bois' }]);
    const vendu = S.avancer(plus(double, -1), 0.1);
    expect(reg(vendu).liste).toHaveLength(5);
    expect(reg(vendu).liste.some((o) => o.qualite === 'bois')).toBe(false);
    daccord(vendu);
  });
  it('seul, on commande un outil de bois ; le fer attend un forgeron, un feu et sa matière', () => {
    let e = allume(nouvelle(1));
    e = ok(S.commanderOutil(e, { outil: 'pelle', qualite: 'fer' })).etat;
    expect(S.outils(e)!.commandes[0]!.raison).toMatch(/^Pour une pelle de fer, il faut un forgeron : engage-en un/);
    e = jours(ok(S.commanderOutil(e, { outil: 'pelle', qualite: 'bois' })).etat, 1);
    expect(reg(e).liste.filter((o) => o.outil === 'pelle').map((o) => o.qualite).sort()).toEqual(['bois', 'bois']);
    expect(reg(e).commandes).toHaveLength(1);
    expect(reg(ok(S.annulerCommandeOutil(e, reg(e).commandes[0]!.id)).etat).commandes).toEqual([]);
    expect(refus(S.commanderOutil(e, { outil: 'hache', qualite: 'mithril' }))).toBe('On ne sait pas faire cela.');
    expect(S.outils(e)!.offres.some((o) => o.qualite === 'mithril' || o.qualite === 'runite')).toBe(false);
    daccord(e);
  });
  it('avec un forgeron, un feu et la matière, la pelle de bronze se forge', () => {
    let e = allume(nouvelle(1));
    const { depart: d } = M.carteDe(e)!;
    e = pret(ok(M.poserExterieur(e, { type: 'hutte_branches', point: { x: d.x + 14, y: d.y + 10 } })).etat);
    const s = e.simulation!;
    // Un foyer de camp : on n'essaie ici que la forge.
    e = avecSim(e, { personnes: [s.personnes[0]!, { ...s.personnes[0]!, id: 'forgeron', nom: 'Colas', statut: 'solde', ordres: [], consignes: [], metiers: { forgeron: 1 } }], stocks: s.stocks.map((x) => (x.baluchon ? { ...x, contenu: { ...x.contenu, cuivre: 2, etain: 1, charbon: 2 } } : x)), bilan: { ...s.bilan, recolte: { ...s.bilan.recolte, cuivre: 2, etain: 1, charbon: 2 } } });
    e = ok(S.commanderOutil(e, { outil: 'pelle', qualite: 'bronze' })).etat;
    expect(S.outils(e)!.commandes[0]!.raison).toMatch(/pose un foyer/);
    const o = { x: d.x + 25, y: d.y + 12 };
    e = pret(ok(M.poserMeuble(maison(e, o), { type: 'foyer', point: { x: o.x + 3.2, y: o.y + 0.8 } })).etat);
    expect(S.outils(e)!.commandes[0]!.raison).toBeUndefined();
    e = jours(e, 2);
    expect(reg(e).liste.filter((x) => x.outil === 'pelle').map((x) => x.qualite)).toContain('bronze');
    daccord(e);
  });
});
describe('apprendre un métier', () => {
  /** Un forgeron de passage attend près du joueur. */
  const passage = (e0: EtatJeu): EtatJeu => {
    const e = ok(S.activerVisiteurs(e0)).etat;
    const moi = e.simulation!.personnes[0]!;
    const lui: S.Personne = { ...moi, id: 'maitre', nom: 'Colas', statut: 'libre', vocation: 'forgeron', autonome: false, ordres: [], consignes: [], x: moi.x + 1, y: moi.y, metiers: { paysan: 0.85, forgeron: 1.05 }, venue: { etape: 'attendre', sortie: { x: moi.x, y: moi.y }, depuis: e.simulation!.pas, attente: { x: moi.x + 1, y: moi.y } } };
    return avecSim(e, { personnes: [moi, lui], pieces: 100 });
  };
  it('la leçon d’un forgeron de passage se paie, prend une journée, et ouvre le métier', () => {
    let e = passage(allume(nouvelle(1)));
    const o = S.lecons(e);
    expect(o).toMatchObject([{ personneId: 'maitre', metier: 'forgeron', titre: 'Leçon de forgeron', pieces: 40, heures: 8, faisable: true }]);
    expect(refus(S.prendreLecon(avecSim(e, { pieces: 12 }), 'maitre', 'forgeron'))).toBe('Il te manque 28 pièces pour cette leçon.');
    expect(refus(S.prendreLecon(e, 'maitre', 'orfevre'))).toMatch(/ne peut pas t’apprendre/);
    e = ok(S.prendreLecon(e, 'maitre', 'forgeron')).etat;
    expect(e.simulation!.pieces).toBe(60);
    e = S.avancer(e, 4);
    expect(S.lecons(e)[0]!.avancement).toBeGreaterThan(0.1);
    expect(ok(M.deserialiser(M.serialiser(e)) as { ok: true; etat: EtatJeu }).etat.simulation!.lecons).toEqual(e.simulation!.lecons);
    // La reprendre ne se repaie pas.
    expect(ok(S.prendreLecon(e, 'maitre', 'forgeron')).etat.simulation!.pieces).toBe(60);
    for (let i = 0; i < 40 && e.simulation!.lecons!.enCours; i++) e = S.avancer(e, 1);
    expect(e.simulation!.personnes[0]!.metiers.forgeron).toBeCloseTo(0.5, 2);
    expect(phrases(e).some((x) => /^Tu connais le métier de forgeron : tu peux forger tes outils de fer/.test(x))).toBe(true);
    expect(S.lecons(e)).toEqual([]);
  });
  it('un de ses gens enseigne aussi ; s’il s’en va avant la fin, il rend ce qui n’a pas servi', () => {
    const { venue: _venue, ...sans } = passage(allume(nouvelle(1))).simulation!.personnes[1]!;
    const base = allume(nouvelle(1));
    let e = avecSim(base, { pieces: 100, personnes: [base.simulation!.personnes[0]!, { ...sans, statut: 'solde', autonome: true }] });
    e = ok(S.prendreLecon(e, 'maitre', 'forgeron')).etat;
    e = S.avancer(e, 5);
    expect(e.simulation!.lecons!.enCours!.fait).toBeGreaterThan(1);
    const parti = S.avancer(avecSim(e, { personnes: [e.simulation!.personnes[0]!] }), 2);
    expect(parti.simulation!.lecons!.enCours).toBeUndefined();
    expect(parti.simulation!.pieces).toBeGreaterThan(60);
    expect(parti.simulation!.pieces).toBeLessThan(100);
    for (let i = 0; i < 40 && e.simulation!.lecons!.enCours; i++) e = S.avancer(e, 1);
    expect(e.simulation!.personnes[0]!.metiers.forgeron).toBeGreaterThanOrEqual(0.5);
  });
  it('formé, il lui faut sa forge et le métal ; il forge lentement, et progresse vite', () => {
    let e = allume(nouvelle(1));
    const { depart: d } = M.carteDe(e)!;
    const o = { x: d.x + 25, y: d.y + 12 };
    e = pret(ok(M.poserMeuble(maison(e, o), { type: 'foyer', point: { x: o.x + 3.2, y: o.y + 0.8 } })).etat);
    const s = e.simulation!;
    e = avecSim(e, { personnes: s.personnes.map((p) => ({ ...p, metiers: { ...p.metiers, forgeron: 0.5 } })), lecons: { apprises: ['forgeron'] }, stocks: s.stocks.map((x) => (x.baluchon ? { ...x, contenu: { ...x.contenu, fer: 2, charbon: 3 } } : x)), bilan: { ...s.bilan, recolte: { ...s.bilan.recolte, fer: 2, charbon: 3 } } });
    const offre = (x: EtatJeu, qualite: IdQualite) => S.outils(x)!.offres.find((q) => q.outil === 'hache' && q.qualite === qualite)!;
    expect(offre(e, 'fer').raison).toBe('Pour forger toi-même, il te manque une enclume et un soufflet près de ton foyer.');
    expect(offre(e, 'acier').raison).toMatch(/^Tu n’as pas encore la main/);
    const feu = e.simulation!.stocks.find((x) => x.genre === 'foyer')!;
    const poser = (id: string, type: string, dy: number) => ({ ...e.exterieurs[0]!, id, type, x: feu.x + 3, y: feu.y + dy });
    e = avecSim({ ...e, exterieurs: [...e.exterieurs, poser('a', 'enclume', 0), poser('b', 'soufflet_forge', 1)] } as EtatJeu, { faits: [...(e.simulation!.faits ?? []), { id: 'a', type: 'enclume' } as never, { id: 'b', type: 'soufflet_forge' } as never] });
    expect(offre(e, 'fer').possible).toBe(true);
    e = jours(ok(S.commanderOutil(e, { outil: 'hache', qualite: 'fer' })).etat, 3);
    expect(reg(e).liste.filter((x) => x.outil === 'hache').map((x) => x.qualite)).toContain('fer');
    expect(e.simulation!.personnes[0]!.metiers.forgeron).toBeGreaterThan(0.55);
    daccord(e);
  });
  it('le marchand apporte à chaque passage un outil de fer, du métal et du charbon', () => {
    let e = ok(S.activerVisiteurs(allume(nouvelle(1)))).etat;
    for (let i = 0; i < 60 && !e.simulation!.personnes.some((p) => p.etal); i++) e = S.avancer(e, 3);
    expect(e.simulation!.personnes.find((p) => p.etal)!.etal!.coffre).toMatchObject({ outils: 1, fer: 4, cuivre: 4, etain: 2, charbon: 6 });
  });
});
const maison = (e: EtatJeu, o: { x: number; y: number }): EtatJeu => {
  const r = ok(tracerPiece(e, o, { x: o.x + 4, y: o.y + 3 }, { mur: 'bois', toit: 'chaume', sol: 'bois' })).etat;
  return ok(M.poserOuvertureAuPoint(r, 'porte', { x: o.x + 2, y: o.y + 3 }, 1, undefined, 'porte_planches')).etat;
};

describe('l’équilibre', () => {
  // Pays par pays, avec et sans : santé la plus basse, jour du toit, jours de nourriture à la fin.
  const note = (a: Annee): [number, number, number] => [a.santeMin, a.jourAbri ?? 99, S.joursDeNourriture(a.etat)];
  it.each(Array.from({ length: 20 }, (_, i) => i + 1))('la première année d’un débutant passif n’est pas plus dure qu’avant (pays %i)', { timeout: 300_000 }, (pays) => {
    const [a, b] = [jouer(depart(pays), 48, passif()), jouer(allume(depart(pays)), 48, passif())];
    daccord(b.etat);
    const [avant, apres] = [note(a), note(b)];
    expect(apres[0]).toBeGreaterThan(avant[0] - 0.05);
    expect(apres[1]).toBeLessThanOrEqual(avant[1] + 1);
  });
  it.each([1, 9])('le maladroit finit sa grande maison en santé, avec des outils de bois (pays %i)', { timeout: 300_000 }, (pays) => {
    const suite = obeissant(maladroit(), 3);
    let finie = 0;
    const a = jouer(allume(depart(pays)), 72, (e, x) => {
      const r = suite(e, x);
      if (!finie && M.jourDe(r) > 1 && !S.chantierDe(r, r.maisons[0]!.id)) finie = Math.floor(M.jourDe(r));
      return r;
    });
    daccord(a.etat);
    expect(finie).toBeGreaterThan(0);
    expect(a.jourAbri!).toBeLessThan(38);
    expect(a.santeMin).toBeGreaterThan(0.5);
  });
  it.each([1, 14])('sans caravane, le bon joueur bâtit et passe l’hiver (pays %i)', { timeout: 300_000 }, (pays) => {
    const a = jouer(allume(nouvelle(pays)), 60, obeissant(bonJoueur()));
    daccord(a.etat);
    expect(a.jourAbri!).toBeLessThan(30);
    expect(a.santeMin).toBeGreaterThan(0.6);
  });
});
