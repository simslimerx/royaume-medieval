import { describe, expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import {
  HABITUDES, HABITUDES_VOLETS, REGLES_PORTES, annuler, auMatin, avancer, barrerPorte, basculerBattant, changerOuverture, deplacerOuverture, supprimerMaison, supprimerOuverture, supprimerPiece, battantDe, battantSous, battantsDe, centreCible, changerToit, creerHistorique, creerPiece,
  debarrerPorte, deserialiser, deserialiserPlans, detacherPiece, dupliquerMaison, enregistrerPlan, etatsOuvertures, fermerBattant, habitudeDe, habitudeVoletsDe, heureCoucher, ouvertSurDehors,
  ouvrirBattant, ouvrirPour, peutPasser, poserOuvertureAuPoint, poserPlan, pousser, proprietaireDe, quoiSous, refaire, refermerApres, reglerHabitude, reglerHabitudeVolets, reglerHeure, serialiser,
  serialiserPlans, voletsFermesSelon,
} from '../../src/modele';
import { brancherPortes } from '../../src/simulation';
import { avecPieces, geler, maison, ok, p, refus } from './outils';

/** Deux pièces accolées (4..8 et 8..12) : une porte dehors, une porte entre les pièces, une fenêtre à volet, une sans. Il est midi. */
function decor() {
  let etat = avecPieces([4, 4, 8, 8], [8, 4, 12, 8]);
  const poser = (type: 'porte' | 'fenetre', x: number, y: number, style?: string): string => {
    const r = ok(poserOuvertureAuPoint(etat, type, p(x, y), 0.3, undefined, style));
    etat = r.etat;
    return (r.cible as { ouvertureId: string }).ouvertureId;
  };
  const ids = { dehors: poser('porte', 6, 4), dedans: poser('porte', 8, 6), volet: poser('fenetre', 6, 8, 'volet_bois'), verre: poser('fenetre', 10, 8) };
  return { ...ids, etat: geler(a(etat, 12)) };
}
const a = (e: EtatJeu, heure: number): EtatJeu => ({ ...e, horloge: { ...e.horloge, heure } });
const portes = (e: EtatJeu, h: 'sortie' | 'nuit' | 'jamais'): EtatJeu => geler(ok(reglerHabitude(e, maison(e).id, h)).etat);
const volets = (e: EtatJeu, h: 'dormir' | 'nuit' | 'ouverts'): EtatJeu => geler(ok(reglerHabitudeVolets(e, maison(e).id, h)).etat);
const chez = (e: EtatJeu, proprietaire: string): EtatJeu => ({ ...e, maisons: [{ ...maison(e), proprietaire }] });
const avecGens = (e: EtatJeu, ...gens: { id?: string; x: number; y: number; dort?: boolean }[]): EtatJeu => ({
  ...e, simulation: { personnes: gens.map((g) => ({ id: 'joueur', ...g, activite: { genre: g.dort ? 'dormir' : 'oisif', etape: 'faire' } })) } as unknown as NonNullable<EtatJeu['simulation']>,
});

describe('ouvrir, fermer, barrer', () => {
  it('au départ : portes fermées et non barrées, volets ouverts, rien pour une fenêtre sans volets', () => {
    const { etat, dehors, dedans, volet, verre } = decor();
    expect(etatsOuvertures(etat, maison(etat))).toEqual({ [dehors]: { ouverture: 0, barree: false }, [dedans]: { ouverture: 0, barree: false }, [volet]: { ouverture: 1, barree: false } });
    expect(battantDe(etat, dehors)).toMatchObject({ genre: 'porte', exterieure: true });
    expect(battantDe(etat, dedans)).toMatchObject({ exterieure: false });
    expect(battantDe(etat, verre)).toBeNull();
    refus(basculerBattant(etat, verre));
    refus(basculerBattant(etat, 'rien'));
  });

  it('ouvre, ferme, barre et débarre, sans toucher à la maison', () => {
    const { etat, dehors, volet } = decor();
    const ouverte = geler(ok(ouvrirBattant(etat, dehors)).etat);
    expect(battantDe(ouverte, dehors)!.ouverte).toBe(true);
    expect(ouverte.maisons).toBe(etat.maisons);
    expect(ok(ouvrirBattant(ouverte, dehors)).etat).toBe(ouverte);
    expect(battantDe(ok(fermerBattant(ouverte, dehors)).etat, dehors)).toMatchObject({ ouverte: false, barree: false });
    const barree = geler(ok(barrerPorte(ouverte, dehors)).etat);
    expect(battantDe(barree, dehors)).toMatchObject({ ouverte: false, barree: true });
    expect(ok(barrerPorte(barree, dehors)).etat).toBe(barree);
    refus(ouvrirBattant(barree, dehors));
    expect(battantDe(ok(debarrerPorte(barree, dehors)).etat, dehors)).toMatchObject({ ouverte: false, barree: false });
    refus(barrerPorte(etat, volet));
  });

  it('un toucher bascule ; chez soi, il débarre et ouvre du même geste', () => {
    const { etat, dehors, volet } = decor();
    const nuit = geler(a(etat, 23));
    expect(battantDe(nuit, dehors)!.barree).toBe(true);
    const ouverte = ok(basculerBattant(nuit, dehors)).etat;
    expect(battantDe(ouverte, dehors)).toMatchObject({ ouverte: true, barree: false });
    // Refermée, elle suit de nouveau l'habitude : barrée la nuit.
    expect(battantDe(ok(basculerBattant(ouverte, dehors)).etat, dehors)).toMatchObject({ ouverte: false, barree: true });
    const ferme = ok(basculerBattant(etat, volet)).etat;
    expect([battantDe(ferme, volet)!.ouverte, battantDe(ok(basculerBattant(ferme, volet)).etat, volet)!.ouverte]).toEqual([false, true]);
  });

  it('chez un autre : on pousse une porte non barrée, rien de plus', () => {
    const { etat, dehors, volet } = decor();
    const e = geler(chez(etat, 'famille-1'));
    expect(battantDe(ok(basculerBattant(e, dehors)).etat, dehors)!.ouverte).toBe(true);
    refus(basculerBattant(a(e, 23), dehors));
    refus(debarrerPorte(a(e, 23), dehors));
    refus(barrerPorte(e, dehors));
    refus(basculerBattant(e, volet));
    refus(reglerHabitude(e, maison(e).id, 'nuit'));
    refus(reglerHabitudeVolets(e, maison(e).id, 'nuit'));
  });

  it('ne passe pas par « Annuler », qui ne change jamais un battant', () => {
    const { etat, dehors, volet } = decor();
    let h = pousser(creerHistorique(etat), ok(basculerBattant(etat, dehors)).etat);
    expect(h.passe).toHaveLength(0);
    h = pousser(h, ok(changerToit(h.present, maison(etat).id, 'ardoise')).etat);
    h = pousser(h, ok(barrerPorte(ok(basculerBattant(h.present, volet)).etat, dehors)).etat);
    expect(h.passe).toHaveLength(1);
    h = annuler(h);
    expect(maison(h.present).toit).toBe('chaume');
    expect([battantDe(h.present, dehors)!.barree, battantDe(h.present, volet)!.ouverte]).toEqual([true, false]);
    // Toucher une porte ne fait pas perdre « Refaire ».
    h = refaire(pousser(h, ok(debarrerPorte(h.present, dehors)).etat));
    expect([maison(h.present).toit, battantDe(h.present, dehors)!.barree]).toEqual(['ardoise', false]);
  });

  it('les lectures gardent leur référence tant que rien ne change', () => {
    const { etat } = decor();
    const m = maison(etat);
    const [liste, etats] = [battantsDe(etat, m), etatsOuvertures(etat, m)];
    expect(battantsDe(a(etat, 13), m)).toBe(liste);
    expect(etatsOuvertures(a(etat, 13), m)).toBe(etats);
    expect(etatsOuvertures(a(etat, 20.5), m)).not.toBe(etats);
  });
});

describe('habitudes des portes', () => {
  it('« dès qu’on sort » par défaut : la nuit, et quand la maison est vide ; dehors seulement', () => {
    const { etat, dehors, dedans } = decor();
    expect(habitudeDe(maison(etat))).toBe('sortie');
    expect([19.9, 20, 0, 5.9, 6].map((h) => battantDe(etat, dehors, { heure: h })!.barree)).toEqual([false, true, true, true, false]);
    expect(battantDe(avecGens(etat, { x: 6, y: 6 }), dehors)!.barree).toBe(false);
    expect(battantDe(avecGens(etat, { x: 2, y: 2 }), dehors)!.barree).toBe(true);
    expect(battantDe(avecGens(etat, { x: 2, y: 2 }), dedans)!.barree).toBe(false);
    expect(battantDe(etat, dehors, { occupee: false })!.barree).toBe(true);
  });

  it('« la nuit » et « jamais »', () => {
    const { etat, dehors } = decor();
    const vide = avecGens(etat, { x: 2, y: 2 });
    expect([12, 23].map((h) => battantDe(portes(vide, 'nuit'), dehors, { heure: h })!.barree)).toEqual([false, true]);
    expect([12, 23].map((h) => battantDe(portes(vide, 'jamais'), dehors, { heure: h })!.barree)).toEqual([false, false]);
  });

  it('régler l’habitude reprend ce qu’on avait barré à la main, mais ne ferme pas une porte ouverte', () => {
    const { etat, dehors, dedans } = decor();
    const e = ok(ouvrirBattant(ok(barrerPorte(etat, dehors)).etat, dedans)).etat;
    const r = portes(e, 'sortie');
    expect(battantDe(r, dehors)!.barree).toBe(false);
    expect(battantDe(r, dedans)!.ouverte).toBe(true);
    expect(ok(reglerHabitude(etat, maison(etat).id, 'sortie')).etat).toBe(etat);
    refus(reglerHabitude(etat, maison(etat).id, 'parfois' as 'nuit'));
    expect([HABITUDES[0]!.id, HABITUDES_VOLETS[0]!.id]).toEqual(['sortie', 'dormir']);
  });
});

describe('volets', () => {
  it('sans gens, chaque maison ferme à son heure, entre 21 h et 23 h 30, et rouvre au matin', () => {
    const { etat, volet } = decor();
    const coucher = heureCoucher(maison(etat));
    expect([20.9, coucher - 0.01, coucher, 3, 6].map((h) => battantDe(etat, volet, { heure: h })!.ouverte)).toEqual([true, true, false, false, true]);
    const heures = Array.from({ length: 200 }, (_, i) => heureCoucher({ ...maison(etat), graine: i * 37 }));
    expect(Math.min(...heures)).toBeGreaterThanOrEqual(21);
    expect(Math.max(...heures)).toBeLessThanOrEqual(23.5);
    expect(Math.max(...heures) - Math.min(...heures)).toBeGreaterThan(2);
  });

  it('avec des gens : ouverts tant qu’on veille dans la pièce, fermés quand on y dort', () => {
    const { etat, volet } = decor();
    const ouvert = (heure: number, ...gens: Parameters<typeof avecGens>[1][]) => battantDe(avecGens(etat, ...gens), volet, { heure })!.ouverte;
    expect(ouvert(23.9, { x: 6, y: 6 })).toBe(true);
    expect(ouvert(21, { x: 6, y: 6, dort: true })).toBe(false);
    expect(ouvert(23.9, { x: 6, y: 6, dort: true }, { x: 5, y: 6 })).toBe(true);
    // On veille dans l'autre pièce : celle-ci suit l'heure de la maison.
    expect(ouvert(23.9, { x: 10, y: 6 })).toBe(false);
  });

  it('« dès la nuit » et « toujours ouverts »', () => {
    const { etat, volet } = decor();
    expect([19.9, 20, 5.9, 6].map((h) => battantDe(volets(etat, 'nuit'), volet, { heure: h })!.ouverte)).toEqual([true, false, false, true]);
    expect(battantDe(volets(etat, 'ouverts'), volet, { heure: 2 })!.ouverte).toBe(true);
    expect(voletsFermesSelon('ouverts', 2, 21, false)).toBe(false);
  });

  it('un volet touché le reste jusqu’au matin, ou jusqu’à ce qu’on règle l’habitude', () => {
    const { etat, volet } = decor();
    const e = geler(ok(basculerBattant(a(etat, 23.8), volet)).etat);
    expect(battantDe(e, volet)!.ouverte).toBe(true);
    const plusTard = avancer({ ...e, horloge: { ...e.horloge, vitesse: 1 } }, 10);
    expect(plusTard.horloge.heure).toBeLessThan(6);
    expect(battantDe(plusTard, volet)!.ouverte).toBe(true);
    expect(avancer({ ...e, horloge: { ...e.horloge, vitesse: 1 } }, 70).volets).toBeUndefined();
    expect(ok(reglerHeure(e, 3)).etat.volets).toBeDefined();
    expect(ok(reglerHeure(e, 9)).etat.volets).toBeUndefined();
    expect(auMatin(e, 23, 29)).toBe(e);
    expect(auMatin(e, 23, 30).volets).toBeUndefined();
    expect(battantDe(volets(e, 'dormir'), volet)!.ouverte).toBe(false);
  });
});

describe('pour la simulation', () => {
  it('un habitant passe toujours, un autre seulement si la porte n’est pas barrée', () => {
    const { etat, dehors, volet } = decor();
    const nuit = { heure: 23 };
    expect(peutPasser(etat, dehors, { id: 'joueur' }, nuit)).toBe(true);
    expect(peutPasser(etat, dehors, { id: 'p2', maisonId: maison(etat).id }, nuit)).toBe(true);
    expect(peutPasser(etat, dehors, { id: 'p3' }, nuit)).toBe(false);
    expect(peutPasser(etat, dehors, { id: 'p3', dedans: true }, nuit)).toBe(true);
    expect(peutPasser(etat, dehors, { id: 'p3' })).toBe(true);
    expect(peutPasser(etat, volet, { id: 'joueur' })).toBe(false);
    const porte = { maisonId: maison(etat).id, ouvertureId: dehors };
    const visite = (x: number) => REGLES_PORTES.peutPasser(avecGens(etat, { id: 'p3', x, y: 6 }), 'p3', porte, 23);
    expect([visite(6), visite(2)]).toEqual([true, false]);
  });

  it('la porte s’ouvre devant lui, se referme, et se rebarre selon l’habitude', () => {
    const { etat, dehors } = decor();
    const e = geler(a(etat, 23));
    const passe = geler(ouvrirPour(e, dehors, { id: 'joueur' }));
    expect(battantDe(passe, dehors)).toMatchObject({ ouverte: true, barree: false });
    expect(ouvrirPour(passe, dehors, { id: 'joueur' })).toBe(passe);
    expect(battantDe(refermerApres(passe, dehors), dehors)).toMatchObject({ ouverte: false, barree: true });
    expect(ouvrirPour(e, dehors, { id: 'p3' })).toBe(e);
    expect(refermerApres(e, dehors)).toBe(e);
  });

  it('compte ce qui est ouvert sur le dehors, pièce par pièce', () => {
    const { etat, dehors, dedans } = decor();
    const m = maison(etat);
    const e = ok(ouvrirBattant(ok(ouvrirBattant(etat, dehors)).etat, dedans)).etat;
    const [salle, autre] = [battantDe(e, dehors)!.pieceId, m.pieces.find((q) => q.id !== battantDe(e, dehors)!.pieceId)!.id];
    const lu = ouvertSurDehors(e, m.id, salle);
    expect([lu.nombre, lu.portes.nombre, lu.volets.nombre]).toEqual([2, 1, 1]);
    expect(lu.surface).toBeCloseTo(lu.portes.surface + lu.volets.surface);
    expect(lu.portes.surface).toBeGreaterThan(lu.volets.surface);
    expect(ouvertSurDehors(e, m.id, autre).nombre).toBe(0);
    // Pour le froid, des volets ouverts ne comptent que la nuit.
    expect([12, 20.5, 23.9].map((h) => REGLES_PORTES.ouvertesDehors(a(e, h), p(6, 6)))).toEqual([1, 2, 1]);
    expect(REGLES_PORTES.ouvertesDehors(e, p(1, 1))).toBe(0);
    brancherPortes(REGLES_PORTES);
    brancherPortes(null);
  });
});

describe('ce qui suit la maison', () => {
  it('la sauvegarde garde tout, et répare ce qui est abîmé', () => {
    const { etat, dehors, dedans, volet, verre } = decor();
    let e = volets(portes(etat, 'nuit'), 'ouverts');
    e = chez(ok(basculerBattant(ok(ouvrirBattant(ok(barrerPorte(e, dehors)).etat, dedans)).etat, volet)).etat, 'famille-1');
    const lu = deserialiser(serialiser(e));
    if (!lu.ok) throw new Error(lu.raison);
    expect([lu.etat.portes, lu.etat.volets]).toEqual([e.portes, e.volets]);
    const m = maison(lu.etat);
    expect([habitudeDe(m), habitudeVoletsDe(m), proprietaireDe(m)]).toEqual(['nuit', 'ouverts', 'famille-1']);

    const abime = {
      ...e, maisons: [{ ...maison(e), habitude: 'parfois', habitudeVolets: 3 }],
      portes: { [dehors]: { ouverte: true, barree: true }, [volet]: { ouverte: true }, fantome: { ouverte: true }, [dedans]: 3 }, volets: { [volet]: 'casse', [verre]: 'ferme' },
    };
    const repare = deserialiser(JSON.stringify(abime));
    if (!repare.ok) throw new Error(repare.raison);
    expect([repare.etat.portes, repare.etat.volets]).toEqual([{ [dehors]: { barree: true } }, {}]);
    expect(habitudeDe(maison(repare.etat))).toBe('sortie');

    const ancienne = deserialiser(serialiser(etat));
    expect(ancienne.ok && [ancienne.etat.portes, ancienne.etat.volets, ancienne.reparations]).toEqual([undefined, undefined, []]);
  });

  it('« Dupliquer » et les plans gardent les habitudes, pas l’état du moment', () => {
    const { etat, dehors } = decor();
    const e = ok(ouvrirBattant(volets(portes(etat, 'nuit'), 'ouverts'), dehors)).etat;
    const double = ok(dupliquerMaison(e, maison(e).id)).etat;
    const copie = maison(double, 1);
    expect([habitudeDe(copie), habitudeVoletsDe(copie)]).toEqual(['nuit', 'ouverts']);
    expect(battantsDe(double, copie).filter((b) => b.genre === 'porte').every((b) => !b.ouverte && !b.barree)).toBe(true);

    const garde = enregistrerPlan([], e, maison(e).id, 'Ma maison');
    if (!garde.ok) throw new Error(garde.raison);
    const relu = deserialiserPlans(serialiserPlans(garde.plans));
    if (!relu.ok) throw new Error(relu.raison);
    const pose = ok(poserPlan(avecPieces([1, 1, 3, 3]), relu.valeur[0]!, p(12, 12))).etat;
    expect([habitudeDe(maison(pose, 1)), habitudeVoletsDe(maison(pose, 1))]).toEqual(['nuit', 'ouverts']);
    expect(pose.portes).toBeUndefined();
  });

  it('une ouverture disparue est oubliée ; déplacée sur une autre maison, elle garde son état', () => {
    const { etat, dehors, dedans, volet } = decor();
    const m = maison(etat);
    const e = geler(ok(basculerBattant(ok(ouvrirBattant(ok(barrerPorte(etat, dehors)).etat, dedans)).etat, volet)).etat);
    const rase = ok(supprimerMaison(e, m.id)).etat;
    expect([rase.portes, rase.volets]).toEqual([{}, {}]);
    expect(Object.keys(ok(supprimerOuverture(e, m.id, dehors)).etat.portes!)).toEqual([dedans]);
    expect(Object.keys(ok(changerOuverture(e, m.id, dehors, { type: 'fenetre' })).etat.portes!)).toEqual([dedans]);
    expect(ok(supprimerPiece(e, m.id, battantDe(e, dehors)!.pieceId)).etat.portes).toEqual({});
    // Annuler puis refaire la construction d'une maison retrouve ses portes comme elles étaient.
    const h = pousser(pousser(creerHistorique({ ...etat, maisons: [] }), etat), e);
    expect(refaire(annuler(h)).present.portes).toEqual(e.portes);
    const deux = ok(creerPiece(e, p(4, 12), p(8, 16))).etat;
    const bouge = ok(deplacerOuverture(deux, m.id, dehors, p(6, 16))).etat;
    expect(battantDe(bouge, dehors)).toMatchObject({ maisonId: maison(bouge, 1).id, barree: true });
  });

  it('agrandir la maison ou détacher une pièce garde habitudes, propriétaire et portes ouvertes', () => {
    const { etat, dehors } = decor();
    const e = ok(ouvrirBattant(portes(etat, 'nuit'), dehors)).etat;
    const grande = ok(creerPiece(e, p(12, 4), p(15, 8))).etat;
    expect(grande.maisons).toHaveLength(1);
    expect([habitudeDe(maison(grande)), battantDe(grande, dehors)!.ouverte]).toEqual(['nuit', true]);
    const sienne = chez(e, 'famille-1');
    const coupee = ok(detacherPiece(sienne, maison(e).id, maison(e).pieces[1]!.id)).etat;
    expect(coupee.maisons.map((m) => [habitudeDe(m), proprietaireDe(m)])).toEqual([['nuit', 'famille-1'], ['nuit', 'famille-1']]);
  });
});

describe('toucher', () => {
  it('quoiSous rend la porte avant le mur et la pièce ; battantSous marche aussi sous un toit fermé', () => {
    const { etat, dehors, dedans, volet, verre } = decor();
    const milieu = (id: string) => centreCible(etat, { genre: 'ouverture', maisonId: maison(etat).id, ouvertureId: id })!;
    const ferme = { tolerance: 0.4, toitsOuverts: [] };
    for (const id of [dehors, dedans, volet]) expect(quoiSous(etat, milieu(id), { tolerance: 0.4 })[0]).toMatchObject({ genre: 'ouverture', ouvertureId: id });
    expect(quoiSous(etat, milieu(dehors), ferme)[0]).toMatchObject({ genre: 'maison' });
    expect([dehors, volet].map((id) => battantSous(etat, milieu(id), ferme)?.ouvertureId)).toEqual([dehors, volet]);
    expect(battantSous(etat, milieu(dedans), ferme)).toBeNull();
    expect(battantSous(etat, milieu(dedans), { tolerance: 0.4 })).toMatchObject({ ouvertureId: dedans });
    expect(battantSous(etat, milieu(verre), { tolerance: 0.4 })).toBeNull();
    expect(battantSous(etat, p(6, 6), { tolerance: 0.4 })).toBeNull();
  });
});
