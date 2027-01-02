import { beforeAll, describe, expect, it } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import type { EtatJeu } from '../../src/jeu/contrat';
import { commander, lireAtelier, presser, renoncer } from '../../src/jeu/interface/atelier';
import { ficheMinerale } from '../../src/jeu/interface/fours';
import { brancherCarte, carteDe, poserExterieur } from '../../src/modele';
import * as S from '../../src/simulation';
import { type AuPied, auPied, metier, retouche, riche } from '../simulation/mine-outils';
import { ok } from '../simulation/joueur';
import { telephone } from './outils';

let l: AuPied;
beforeAll(() => {
  brancherCarte(generateur, climatPour);
  l = auPied();
});
/** Cet objet, bâti sur sa terre, loin de la montagne ; rend l'état et l'objet. */
function bati(e0: EtatJeu, type: string): { e: EtatJeu; id: string } {
  const c = carteDe(e0)!.depart;
  for (let r = 6; r < 22; r += 1) for (let k = 0; k < 16; k++) {
    const x = poserExterieur(e0, { type, point: { x: c.x + Math.cos((k * Math.PI) / 8) * r, y: c.y + Math.sin((k * Math.PI) / 8) * r }, modele: 0, angle: 0 });
    if (!x.ok) continue;
    const { id } = x.etat.exterieurs.find((q) => !e0.exterieurs.some((v) => v.id === q.id))!;
    return { e: faire(x.etat, id), id };
  }
  throw new Error(`pas de place pour ${type}`);
}
/** Le chantier se finit d'un coup. */
function faire(e: EtatJeu, id: string): EtatJeu {
  let x = e;
  for (let h = 0; h < 24 * 20 && !S.estFait(x, id); h++) x = S.avancer(x, 1);
  expect(S.estFait(x, id)).toBe(true);
  return x;
}
const pays = (o: Record<string, number> = {}): EtatJeu => riche(ok(S.activerFours(l.e)).etat, { pierre: 100, argile: 100, ...o });
function devant(e: EtatJeu, id: string) {
  const t = telephone(e);
  t.s.changerOutil('agir');
  const x = e.exterieurs.find((q) => q.id === id)!;
  t.s.camera.recadrer({ x0: x.x - 6, y0: x.y - 6, x1: x.x + 6, y1: x.y + 6 }, { anime: false });
  // Le personnage ne se tient pas devant.
  t.s.partie.vivre(retouche(e, { personnes: e.simulation!.personnes.map((p) => ({ ...p, x: x.x + 5, y: x.y, chemin: [] })) }));
  return { ...t, x };
}

describe('éteint', () => {
  it('un four sans le réglage n’a pas de fiche', () => {
    const p = l.case_(-6);
    const r = poserExterieur(l.e, { type: 'bas_fourneau', point: { x: p.x + 0.5, y: p.y + 0.5 }, modele: 0, angle: 0 });
    if (r.ok) expect(ficheMinerale(r.etat, r.etat.exterieurs.at(-1)!.id)).toBeNull();
  });
});

describe('la fenêtre d’un four', () => {
  it('toucher une meule ouvre sa fenêtre : ce qu’on y fait, commander, puis où elle en est, priorité, et y renoncer', () => {
    const { e, id } = bati(pays(), 'meule_charbon');
    const t = devant(e, id);
    t.toucher(t.x.x, t.x.y);
    expect(t.s.tiroir).toBe('recolte');
    expect(t.s.recolte.lire()!.titre).toBe('Meule à charbon');
    const v = () => lireAtelier(t.s.partie.etat, id)!;
    expect(v().sections).toMatchObject([{ titre: 'À cuire', choses: [{ recette: 'charbon_bois', nom: 'Charbon de bois', temps: expect.stringMatching(/^(2|3) jours( et demi)?$/), detail: expect.stringMatching(/, puis 2 jours d’attente$/), matieres: [{ ressource: 'bois', faut: 12 }] }] }]);
    expect(t.s.recolte.appliquer(commander(t.s.partie.etat, id, 'charbon_bois', 2))).toBe(true);
    expect(v()).toMatchObject({ ouvrage: { nom: 'Charbon de bois', etat: 'On apporte les matières', annulable: true, fois: 2 }, suite: [] });
    t.s.recolte.appliquer(presser(t.s.partie.etat, v().ouvrage!));
    expect(v().ouvrage!.presse).toBe(true);
    t.s.recolte.appliquer(renoncer(t.s.partie.etat, v().ouvrage!.id));
    expect(S.lireFours(t.s.partie.etat)!.fours[0]!.etat).toBe('vide');
  });
  it('la fournée avance, cuit, et se dit prête avec son bouton', () => {
    const { e: e0, id } = bati(pays(), 'meule_charbon');
    let e = ok(S.lancerFournee(e0, { objetId: id, recette: 'charbon_bois' })).etat;
    e = ok(S.menerFournee(e, S.lireFours(e)!.fours[0]!.fournee!.id)).etat;
    const vues = new Set<string>();
    for (let h = 0; h < 24 * 8 && S.lireFours(e)!.fours[0]!.etat !== 'prete'; h++) {
      e = S.avancer(e, 1);
      const o = lireAtelier(e, id)!.ouvrage;
      if (o) vues.add(o.etat.replace(/\d+ (h|jours)|un jour/, 'n').replace(/, par .*/, ''));
    }
    expect([...vues]).toEqual(expect.arrayContaining(['On apporte les matières', 'Se fait tout seul']));
    expect(lireAtelier(e, id)!.ouvrage).toMatchObject({ etat: expect.stringMatching(/^Fini, il reste à le sortir$/), annulable: false });
    const prete = S.alertes(e).filter((a) => a.id.startsWith('four_pret:'));
    expect(prete).toHaveLength(1);
    const t = devant({ ...e, simulation: { ...e.simulation!, personnes: e.simulation!.personnes.map((p) => ({ ...p, ordres: [], activite: { genre: 'oisif' as const, etape: 'faire' as const } })) } }, id);
    for (let i = 0; i < 6; i++) t.s.recolte.suivre(0.6);
    expect(t.s.recolte.offre).toMatchObject({ bouton: 'La sortir', texte: prete[0]!.phrase });
    const { offre, s: { version } } = { offre: t.s.recolte.offre, s: { version: t.s.version } };
    for (let i = 0; i < 6; i++) t.s.recolte.suivre(0.6);
    // Elle ne clignote pas : rien n'est refait tant que rien ne change.
    expect([t.s.recolte.offre?.cle, t.s.version]).toEqual([offre!.cle, version]);
    t.s.recolte.repondreOffre(true);
    expect(t.s.partie.etat.simulation!.personnes[0]!.ordres[0]!.cle).toMatch(/^d:four\//);
    for (let i = 0; i < 4; i++) t.s.recolte.suivre(0.6);
    expect(t.s.recolte.offre?.cle ?? '').not.toMatch(/^four_/);
  });
  it('plus de charbon : la fiche le dit, l’annonce propose d’en faire ou de voir le four', () => {
    const a = bati(pays({ minerai_fer: 12 }), 'bas_fourneau');
    const t0 = devant(a.e, a.id);
    const offre = t0.s.recolte;
    offre.nommer({ exterieurId: a.id }, t0.x);
    expect([offre.atelier, t0.s.tiroir]).toEqual([a.id, 'recolte']);
    expect(lireAtelier(a.e, a.id)!.sections[0]!.choses[0]).toMatchObject({ recette: 'bas_fer', detail: expect.stringMatching(/, puis un jour d’attente$/), sort: { quantite: 3 }, matieres: [{ ressource: 'minerai_fer', faut: 12, a: 12 }, { ressource: 'charbon_bois', faut: 3, a: 0 }] });
    const e = ok(S.lancerFournee(a.e, { objetId: a.id, recette: 'bas_fer' })).etat;
    const t = devant(e, a.id);
    for (let i = 0; i < 6; i++) t.s.recolte.suivre(0.6);
    expect(t.s.recolte.offre).toMatchObject({ bouton: 'Voir', texte: expect.stringMatching(/Plus de charbon/) });
    t.s.recolte.repondreOffre(true);
    expect([t.s.tiroir, t.s.recolte.lire()!.titre]).toEqual(['recolte', 'Bas fourneau']);
    // Une meule vide est là : elle peut en faire.
    const b = bati(e, 'meule_charbon');
    const f = S.alertes(b.e).find((x) => x.id.startsWith('four_froid:'));
    if (!f) return;
    const u = devant(b.e, a.id);
    for (let i = 0; i < 6; i++) u.s.recolte.suivre(0.6);
    expect(u.s.recolte.offre).toMatchObject({ bouton: 'Commander du charbon' });
    u.s.recolte.repondreOffre(true);
    expect(S.lireFours(u.s.partie.etat)!.fours.find((x) => x.type === 'meule_charbon')!.etat).toBe('charger');
  });
});

describe('ce qui attend dans la file', () => {
  it('l’atelier libre à qui il manque du charbon, ou du minerai, le dit aussi', () => {
    const a = bati(pays({ minerai_fer: 12 }), 'bas_fourneau');
    const e = ok(S.commanderOuvrage(a.e, { objetId: a.id, recette: 'bas_fer' })).etat;
    expect(S.lireFours(e)!.fours.find((f) => f.objetId === a.id)).toMatchObject({ etat: 'vide', file: [{ attend: 'matiere' }] });
    expect(S.alertes(e).filter((x) => x.id.startsWith('four_'))).toMatchObject([{ id: expect.stringMatching(/^four_froid:/), phrase: expect.stringMatching(/Plus de charbon/) }]);
    const t = devant(e, a.id);
    for (let i = 0; i < 6; i++) t.s.recolte.suivre(0.6);
    expect(t.s.recolte.offre).toMatchObject({ bouton: 'Voir', texte: expect.stringMatching(/Plus de charbon/) });
    t.s.recolte.repondreOffre(true);
    expect([t.s.tiroir, t.s.recolte.lire()!.titre]).toEqual(['recolte', 'Bas fourneau']);
    const f = ok(S.commanderOuvrage(a.e, { objetId: a.id, recette: 'bas_cuivre' })).etat;
    expect(S.alertes(f).filter((x) => x.id.startsWith('four_'))).toMatchObject([{ id: expect.stringMatching(/^four_manque:/), phrase: expect.stringMatching(/minerai de cuivre/) }]);
    expect(S.alertes(a.e).filter((x) => x.id.startsWith('four_'))).toEqual([]);
  });
});

describe('les rangements', () => {
  it('le parc à minerai dit ce qu’il garde, sorte par sorte ; les pierres brutes se taillent d’ici', () => {
    const { e: e0, id } = bati(metier(pays(), { orfevre: 1 }), 'parc_minerai');
    const s = e0.simulation!;
    const contenu = { minerai_fer: 45, minerai_cuivre: 12, minerai_etain: 9, minerai_plomb: 7, minerai_or: 3, lapis_brut: 6 };
    const e = retouche(e0, { stocks: s.stocks.map((x) => (x.objetId === id ? { ...x, contenu } : x)) });
    const f = ficheMinerale(e, id)!;
    expect(f.infos!.map((i) => [i.texte, i.etat])).toEqual([['Minerai de fer', '45'], ['Minerai de cuivre', '12'], ['Minerai d’étain', '9'], ['Minerai de plomb', '7'], ['Lapis-lazuli brut', '6'], ['Minerai d’or', '3']]);
    const tri = f.lignes.find((x) => x.id === 'tri-lapis_lazuli')!;
    const r = tri.ordre!(e);
    expect(r.ok && S.lireFours(r.etat)!.pierres[0]).toMatchObject({ pierre: 'lapis_lazuli', garder: 1 });
    if (r.ok) expect(ficheMinerale(r.etat, id)!.lignes.map((x) => x.id)).toContain('tri-stop-lapis_lazuli');
  });
});
