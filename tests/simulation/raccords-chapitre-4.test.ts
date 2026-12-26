import { describe, expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import type { Personne } from '../../src/simulation/contrat';
import { MESSAGER } from '../../src/simulation/donnees/depart';
import { prixLecon } from '../../src/simulation/lecons';
import { nouvellePersonne } from '../../src/simulation/gens';
import { avec, brancher, jours, ok, phrases, pret, refus } from './joueur';
import { type AuPied, joueur, profonde, retouche } from './mine-outils';

/** Un essai par raccord de règles de la fin du premier lot du chapitre 4. L'éboulis (1) est dans `etages.test.ts` et `moteur/etages.test.ts`. */
brancher();
S.lecturesSeveres(true);
const milieu = (c: { x: number; y: number }) => ({ x: c.x + 0.5, y: c.y + 0.5 });
const { e: E, d: D } = avec();
const quelquun = (e: EtatJeu, nom: string, plus: Partial<Personne> = {}): EtatJeu => {
  const { pas } = e.simulation!;
  const j = joueur(e);
  const p: Personne = { ...nouvellePersonne({ id: 'elle', nom, statut: 'solde', vocation: 'paysan', metiers: { paysan: 1 }, x: j.x + 30, y: j.y }), contrat: { salaire: 2, payeJusqua: pas, depuis: pas, abrite: pas }, ...plus };
  return retouche(e, { personnes: [...e.simulation!.personnes, p] });
};

it('(2) la charrette ne charge que ce qui est à la surface, pas les tas du fond de la mine', () => {
  const l = profonde(-2);
  let e = ok(S.activerAttelage(l.e)).etat;
  const la = milieu(l.pied);
  const a = e.simulation!.attelage!;
  e = retouche(e, {
    attelage: { ...a, seul: false, betes: [{ id: 'bete-900', espece: 'ane', nom: 'Grison', ...la, angle: 0, faim: 0, fatigue: 0, etat: 1, piquet: la } as never], charrettes: [{ id: 'charrette-900', ...la, angle: 0 } as never] },
    stocks: [{ id: 'sol-1', genre: 'sol', ...milieu(l.case_(6)), contenu: { minerai_fer: 9 }, etage: -2 }],
  });
  const charger = () => S.ordonner(e, S.ID_JOUEUR, { genre: 'charger', point: milieu(l.case_(6)) }, { file: false });
  expect(refus(charger())).toMatch(/rien à charger/);
  const { etage: _etage, ...haut } = e.simulation!.stocks[0]!;
  e = retouche(e, { stocks: [{ ...haut, ...milieu(l.pied) }] });
  const r = S.ordonner(e, S.ID_JOUEUR, { genre: 'charger', point: milieu(l.pied) }, { file: false });
  expect(r.ok ? '' : r.raison).toBe('');
});

describe('(3) les briques', () => {
  const four = { genre: 'exterieur' as const, type: 'four_fondeur' };
  const fondeur = retouche(E, { personnes: E.simulation!.personnes.map((p) => ({ ...p, metiers: { ...p.metiers, macon: 1, fondeur: 1, charpentier: 1, forgeron: 1 } })) });
  it('fours allumés : on renvoie à la meule à briques ; éteints : elle ne se dit nulle part', () => {
    const allume = ok(S.activerFours(fondeur)).etat;
    expect(S.faisable(allume, four)).toMatchObject({ possible: false, raison: 'Il manque les briques : cuis-en dans une meule à briques, avec de l’argile et du bois.' });
    expect(S.ouTrouver(allume, 'briques')).toMatch(/meule à briques/);
    expect(S.ouTrouver(fondeur, 'briques')).toBeUndefined();
    expect(S.faisable(fondeur, four).raison ?? '').not.toMatch(/meule/);
    // Avec des briques sous la main, plus rien ne manque.
    const s = allume.simulation!;
    expect(S.faisable(retouche(allume, { stocks: [{ ...s.stocks[0]!, contenu: { ...s.stocks[0]!.contenu, briques: 2 } }, ...s.stocks.slice(1)] }), four).raison ?? '').not.toMatch(/briques/);
  });
});

describe('(4) au féminin pour une femme', () => {
  const dire = (nom: string) => {
    const e = quelquun(E, nom);
    const aller = S.ordonner(e, 'elle', { genre: 'aller', vers: { x: D.x + 10, y: D.y + 10 } });
    return [refus(S.reglerSalaire(e, 'elle', 3)), (aller as { avis?: string }).avis, refus(S.renvoyer(e, 'elle')), phrases(aller.ok ? aller.etat : e).find((x) => x.startsWith(`${nom} n’a pas entendu`))];
  };
  it('elle n’entend pas, elle le recevra à son retour', () => {
    expect(dire('Margot')).toEqual(['Elle n’entend pas : approche-toi d’elle.', 'Elle n’entend pas : approche-toi, ou elle le recevra à son retour.', 'Elle n’entend pas : approche-toi d’elle.', 'Margot n’a pas entendu ton ordre : approche-toi, ou elle le recevra à son retour.']);
    expect(dire('Aubin')).toEqual(['Il n’entend pas : approche-toi de lui.', 'Il n’entend pas : approche-toi, ou il le recevra à son retour.', 'Il n’entend pas : approche-toi de lui.', 'Aubin n’a pas entendu ton ordre : approche-toi, ou il le recevra à son retour.']);
  });
  it('un lit la reposerait mieux ; nourrie et logée', () => {
    const dort = { activite: { genre: 'dormir', etape: 'faire' } as const, contrat: { salaire: 0, payeJusqua: 1e9, depuis: 0, abrite: 1e9 } };
    let e = ok(M.poserExterieur(E, { type: 'hutte_branches', point: { x: D.x + 6, y: D.y + 6 } })).etat;
    e = quelquun(e, 'Margot', dort);
    expect(refus(S.payer(e, 'elle'))).toMatch(/est nourrie et logée/);
  });
});

describe('(5) sans modèle plus simple, on nomme le métier et sa leçon', () => {
  it('le fumoir : la carte, le chantier et l’alerte disent la même chose', () => {
    const e0 = ok(S.activerOutils(E)).etat;
    const dit = `Il faut un charpentier pour cet ouvrage : engage-en un, ou prends sa leçon (${prixLecon('charpentier')} pièces).`;
    expect(S.faisable(e0, { genre: 'exterieur', type: 'fumoir' })).toMatchObject({ possible: false, raison: dit });
    expect(S.faisable(E, { genre: 'exterieur', type: 'fumoir' }).raison).toBe('Il faut un charpentier pour cet ouvrage : engage-en un.');
    const e = S.avancer(ok(M.poserExterieur(e0, { type: 'fumoir', point: { x: D.x + 26, y: D.y + 26 } })).etat, 6);
    const toutes = [...phrases(e), ...S.chantiers(e).map((c) => (c as { attente?: string; raison?: string }).attente ?? (c as { raison?: string }).raison ?? '')].join('\n');
    expect(toutes).toContain('engage-en un, ou prends sa leçon');
    expect(toutes).not.toContain('modèle plus simple');
  });
  it('quand il y en a un, il est nommé', () => {
    expect(S.faisable(ok(S.activerOutils(E)).etat, { genre: 'mur', type: 'marbre' }).raison).toMatch(/seul, choisis plutôt des murs/);
  });
});

describe('(6) le messager ne descend pas sous la montagne', () => {
  const venir = (l: AuPied, etage?: number): EtatJeu => {
    const j = joueur(l.e);
    const m: Personne = { ...nouvellePersonne({ id: 'messager-9', nom: MESSAGER.nom, statut: 'libre', vocation: 'copiste', metiers: {}, x: l.case_(-6).x + 0.5, y: l.case_(-6).y + 0.5 }), visite: { lettreId: 'lettre-9', etape: 'aller', sortie: milieu(l.case_(-6)), depuis: l.e.simulation!.pas } };
    return retouche(l.e, { lettres: [{ id: 'lettre-9', genre: 'bon_terrain', surface: 100 }], personnes: [{ ...j, ...(etage && { ...milieu(l.case_(8)), etage }), chemin: [], ordres: [], activite: { genre: 'oisif', etape: 'faire' }, autonome: false }, m] });
  };
  const messager = (e: EtatJeu) => e.simulation!.personnes.find((p) => p.visite);
  it('il attend à l’entrée, et l’annonce le dit ; il lui remet la lettre quand il remonte', () => {
    const l = profonde(-3);
    let e = venir(l, -3);
    expect(phrases(e)).toContain('Un messager t’attend à l’entrée de la mine.');
    // Retenu au fond le temps qu'il arrive.
    for (let i = 0; i < 90; i++) {
      e = S.avancer(e, 1 / 60);
      e = retouche(e, { personnes: e.simulation!.personnes.map((p) => (p.id === S.ID_JOUEUR ? { ...p, ...milieu(l.case_(8)), etage: -3, echelle: undefined, chemin: [], ordres: [] } : p)) as Personne[] });
    }
    const m = messager(e)!;
    expect(m.visite!.etape).toBe('aller');
    expect(m.chemin).toEqual([]);
    expect(Math.hypot(m.x - milieu(l.pied).x, m.y - milieu(l.pied).y)).toBeLessThan(2);
    e = retouche(e, { personnes: e.simulation!.personnes.map((p) => { if (p.id !== S.ID_JOUEUR) return p; const { etage: _e, echelle: _h, ...q } = p; return { ...q, ...milieu(l.pied) }; }) });
    e = S.avancer(e, 0.5);
    expect(e.simulation!.lettres[0]!.recue).toBeDefined();
  });
  it('à la surface, rien ne change', () => {
    expect(phrases(venir(profonde(-3)))).toContain('Le messager du seigneur te cherche : il a une lettre pour toi.');
  });
});

it('(8) un lit posé mais pas installé : on ne réclame plus un lit', () => {
  const dort = (e: EtatJeu): EtatJeu => retouche(e, { personnes: e.simulation!.personnes.map((p) => ({ ...p, activite: { genre: 'dormir', etape: 'faire' } })) as Personne[] });
  const sans = dort(jours(pret(E), 0.1));
  const lit = (e: EtatJeu) => S.alertes(e).find((a) => a.id === `lit:${S.ID_JOUEUR}`);
  expect(lit(sans)!.phrase).toMatch(/un lit/);
  const pose = { ...sans, meubles: [{ id: 'meuble-1', type: 'lit_planches', maisonId: null, x: D.x + 5, y: D.y + 5, angle: 0, modele: 0, graine: 1 }] } as EtatJeu;
  expect(lit(pose)!.phrase).toBe('Tu dors encore par terre. Ton lit est posé : il sera installé bientôt.');
  expect(lit(pose)).not.toHaveProperty('poser');
});
