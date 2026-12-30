import { beforeAll, describe, expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import { sousLigne } from '../../src/jeu/interface/deuxLignes';
import { ficheDe } from '../../src/jeu/interface/fiches';
import { lireRoyaume } from '../../src/jeu/interface/royaume/donnees';
import { lireGens } from '../../src/jeu/interface/royaume/donnees-gens';
import { avecMarchand, creerExemple } from '../../src/jeu/interface/royaume/exemple';
import { etatInitial } from '../../src/modele';
import * as S from '../../src/simulation';

let village: EtatJeu;
beforeAll(() => { village = creerExemple('village'); }, 120000);
const avec = (r: S.ResultatTache): EtatJeu => { if (!r.ok) throw new Error(r.raison); return r.etat; };

describe('l’onglet Gens', () => {
  it('se tait dans l’Atelier, et dit au joueur seul ce qu’il faut pour engager', () => {
    expect(lireGens(etatInitial())).toBeNull();
    const v = lireGens(creerExemple('debut'))!;
    expect([v.ouvriers, v.candidats, v.panneaux]).toEqual([[], [], []]);
    expect(v.accueil!.phrase).toBe(S.attrait(creerExemple('debut'))!.phrase);
  });

  it('montre qui se présente, puis le compte parmi ses gens une fois engagé', () => {
    const [c, ...autres] = lireGens(village)!.candidats;
    expect(autres).toEqual([]);
    expect(c).toMatchObject({ nom: 'Perrin', metier: 'Charpentier', attend: true });
    expect(c!.raison).toBeUndefined();
    const v = lireGens(avec(S.engager(village, c!.id, { salaire: 3 })))!;
    expect(v.candidats).toEqual([]);
    expect(v.ouvriers.find((x) => x.id === c!.id)).toMatchObject({ salaire: 3, paie: 'Payé jusqu’à demain', du: 0 });
    expect(v.parJour).toBe(lireGens(village)!.parJour + 3);
  });

  it('dans le petit menu, « Salaire » dit ce qu’il est payé', () => {
    const sous = (salaire?: number) => { const l = ficheDe(avec(S.engager(village, 'perrin', salaire ? { salaire } : {})), { personneId: 'perrin' })!.lignes.find((x) => x.id === 'salaire')!; return sousLigne(l, l.id); };
    expect([sous(3), sous(1), sous()]).toEqual(['3 pièces par jour', '1 pièce par jour', 'Nourri et logé']);
  });

  it('de loin, le personnage va d’abord lui parler, puis l’engage', () => {
    const s = village.simulation!;
    const loin: EtatJeu = { ...village, simulation: { ...s, personnes: s.personnes.map((p) => (p.id === 'perrin' ? { ...p, x: p.x + 60 } : p)) } };
    expect(lireGens(loin)!.candidats[0]).toMatchObject({ loin: true, enRoute: false });
    expect(lireGens(loin)!.candidats[0]!.raison).toBeUndefined();
    const r = avec(S.engager(loin, 'perrin', { aller: true }));
    expect(lireGens(r)!.candidats[0]!.enRoute).toBe(true);
    expect(loin.simulation!.personnes.find((p) => p.id === 'perrin')!.statut).toBe('libre');
  });

  it('compte ce que l’on doit à qui n’est plus payé', () => {
    const s = village.simulation!;
    const retard: EtatJeu = { ...village, simulation: { ...s, personnes: s.personnes.map((p) => (p.id === 'aubin' ? { ...p, contrat: { ...p.contrat!, salaire: 4, payeJusqua: s.pas - 1440 * 1.5 } } : p)) } };
    const x = lireGens(retard)!.ouvriers.find((q) => q.id === 'aubin')!;
    expect([x.du, x.paie]).toEqual([8, 'Tu lui dois 8 pièces']);
  });

  it('montre les feuilles du babillard et qui les cloue', () => {
    const [p] = lireGens(village)!.panneaux;
    expect(p!.bati).toBe(true);
    expect(p!.avis.map((a) => a.etat)).toEqual(['affiche', 'affiche', 'a_afficher']);
    expect(p!.aClouer).toBe(1);
    expect(lireGens(avec(S.nommerIntendant(village, p!.id, 'margot')))!.panneaux[0]!.intendant).toBe('margot');
  });
});

describe('l’onglet Commerce', () => {
  it('lit la simulation : le compte affiché est celui que l’échange applique', () => {
    const e0 = avecMarchand(village);
    const v = S.lireCommerce(e0)!;
    expect([v.la, v.raison]).toEqual([true, undefined]);
    const { recu, paye } = S.compter({ bois: 10, pierre: 4 }, { clous: 2 }, v.achetes);
    const e = avec(S.echanger(e0, { bois: 10, pierre: 4 }, { clous: 2 }));
    expect(S.pieces(e) - S.pieces(e0)).toBeCloseTo(recu - paye);
    expect(S.lireCommerce(e)!.achetes).toMatchObject({ bois: 10, pierre: 4 });
    expect(S.nourritureApres(e0, { pain: 12 }, {})).toBeLessThan(S.joursDeNourriture(e0));
    // Il est de passage, comme le messager.
    expect(lireRoyaume(e0)!.passants.map((p) => p.nom)).toContain(S.MARCHAND.nom);
  });
  it('hors de sa présence, dit quand il revient', () => {
    const v = S.lireCommerce(avec(S.activerVisiteurs(village)))!;
    expect(v.la).toBe(false);
    expect(v.dans).toBeGreaterThanOrEqual(0);
    expect(v.date).toMatch(/jour \d+/);
  });
});
