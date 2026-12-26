import { describe, expect, it, vi } from 'vitest';

// Fiches factices : ces règles ne dépendent pas des pancartes réelles du catalogue.
vi.mock('../../src/donnees/exterieur', async (original) => {
  const vrai = await original<typeof import('../../src/donnees/exterieur')>();
  const factices: Record<string, object> = {
    pancarte_essai: { ...vrai.EXTERIEUR.buisson, texteLibre: { longueurMax: 20, lignes: 2 } },
    enseigne_essai: { ...vrai.EXTERIEUR.buisson, texteLibre: { longueurMax: 500, lignes: 2 } },
    banderole_essai: { ...vrai.EXTERIEUR.haie, texteLibre: { longueurMax: 40, lignes: 1 } },
  };
  return { ...vrai, ficheExterieur: (id: string) => factices[id] ?? vrai.ficheExterieur(id) };
});

import { type Cible, type EtatJeu, LONGUEUR_TEXTE_MAX } from '../../src/jeu/contrat';
import {
  annuler, changerExterieur, changerTexte, changerTrace, creerHistorique, creerTraceObjet, deplacerExterieur, deplacerTrace, deserialiser, dupliquerExterieur, dupliquerTrace, etatInitial, longueurTexte,
  nettoyerTexte, porteUnTexte, poserExterieur, poserMeuble, pousser, refaire, serialiser, texteDe, tournerExterieur,
} from '../../src/modele';
import { ok, p, refus } from './outils';

const poser = (type: string, texte?: string, e: EtatJeu = etatInitial()) => poserExterieur(e, { type, point: p(5, 5), texte });
const tendre = (type: string, texte?: string, e: EtatJeu = etatInitial()) => creerTraceObjet(e, { type, points: [p(8, 12), p(14, 12)], texte });
const ecrit = (type: string, texte: string): string | undefined => {
  const r = ok(poser(type));
  const s = ok(changerTexte(r.etat, r.cible!, texte));
  return texteDe(s.etat, r.cible!);
};
const FAMILLE = '👨‍👩‍👧‍👦';

describe('nettoyer un texte', () => {
  it('garde accents, apostrophes et ponctuation, en NFC', () => {
    expect(ecrit('enseigne_essai', 'L’Auberge de l\'Œuf « Bée » !')).toBe('L’Auberge de l\'Œuf « Bée » !');
    expect(ecrit('enseigne_essai', 'Fore\u0302t e\u0301paisse')).toBe('Forêt épaisse');
  });
  it('une seule ligne, sans blancs ni caractères de contrôle inutiles', () => {
    expect(ecrit('enseigne_essai', '  Au\r\nbon\t\u0000 \u0007pain \u00a0 frais\u2028 ')).toBe('Au bon pain frais');
    expect(nettoyerTexte('ab\u202Ecd\ud83d')).toBe('ab cd');
  });
  it('coupe à la plus petite des deux limites', () => {
    const long = 'é'.repeat(500);
    expect(ecrit('pancarte_essai', long)).toBe('é'.repeat(20));
    expect(ecrit('enseigne_essai', long)).toBe('é'.repeat(LONGUEUR_TEXTE_MAX));
    expect([longueurTexte('pancarte_essai'), longueurTexte('enseigne_essai'), longueurTexte('chene'), longueurTexte('inconnu')]).toEqual([20, 60, 0, 0]);
    expect(ecrit('pancarte_essai', 'abcdefghij klmnopqr  stuv')).toBe('abcdefghij klmnopqr');
  });
  it('ne coupe jamais au milieu d’un émoji ou d’un accent composé', () => {
    expect(nettoyerTexte(FAMILLE.repeat(4), 30)).toBe(FAMILLE.repeat(2));
    expect(nettoyerTexte('a' + '🍞'.repeat(10), 20)).toBe('a' + '🍞'.repeat(9));
    expect(nettoyerTexte('🇫🇷'.repeat(10), 10)).toBe('🇫🇷'.repeat(2));
    expect(nettoyerTexte('q\u0323\u0307'.repeat(5), 7)).toBe('q\u0323\u0307'.repeat(2));
    for (const t of [FAMILLE.repeat(9), '  a \n b ', 'x '.repeat(90), '👍🏽'.repeat(30)]) expect(nettoyerTexte(nettoyerTexte(t, 21), 21)).toBe(nettoyerTexte(t, 21));
  });
  it('coupe aussi proprement sans Intl.Segmenter', () => {
    vi.stubGlobal('Intl', {});
    expect(nettoyerTexte(FAMILLE.repeat(4), 30)).toBe(FAMILLE.repeat(2));
    expect(nettoyerTexte('👍🏽'.repeat(5), 10)).toBe('👍🏽'.repeat(2));
    vi.unstubAllGlobals();
  });
});

describe('changer le texte', () => {
  it('sur un objet posé et sur un tracé', () => {
    for (const r of [ok(poser('pancarte_essai')), ok(tendre('banderole_essai'))]) {
      expect(porteUnTexte(r.etat, r.cible!)).toBe(true);
      expect(texteDe(r.etat, r.cible!)).toBeUndefined();
      const s = ok(changerTexte(r.etat, r.cible!, 'Bienvenue'));
      expect(texteDe(s.etat, r.cible!)).toBe('Bienvenue');
      expect(s.cible).toEqual(r.cible);
      expect(texteDe(r.etat, r.cible!)).toBeUndefined();
      expect(ok(changerTexte(s.etat, r.cible!, ' Bienvenue\n')).etat).toBe(s.etat);
      const vide = ok(changerTexte(s.etat, r.cible!, ' \n ')).etat;
      expect(vide).toEqual(r.etat);
      expect(ok(changerTexte(vide, r.cible!, '')).etat).toBe(vide);
      expect(JSON.stringify([vide.exterieurs, vide.traces])).not.toContain('texte');
    }
  });
  it('refuse les objets sans texte et les choses disparues', () => {
    let e = ok(poser('chene')).etat;
    e = ok(tendre('haie', undefined, e)).etat;
    e = ok(poserMeuble(e, { type: 'coffre', point: p(15, 3) })).etat;
    const cibles: Cible[] = [{ genre: 'exterieur', exterieurId: e.exterieurs[0]!.id }, { genre: 'trace', traceId: e.traces[0]!.id }, { genre: 'meuble', meubleId: e.meubles[0]!.id }];
    for (const c of cibles) {
      expect(refus(changerTexte(e, c, 'Coucou')).raison).toBe('On ne peut pas écrire sur cet objet.');
      expect(porteUnTexte(e, c)).toBe(false);
    }
    const perdue: Cible = { genre: 'exterieur', exterieurId: 'x' };
    expect(refus(changerTexte(e, perdue, 'a')).raison).toContain('n’existe plus');
    expect([porteUnTexte(e, perdue), texteDe(e, perdue)]).toEqual([false, undefined]);
  });
  it('se donne à la pose', () => {
    expect(ok(poser('pancarte_essai', ' Au  puits ')).etat.exterieurs[0]!.texte).toBe('Au puits');
    expect(texteDe(...((r) => [r.etat, r.cible!] as const)(ok(tendre('banderole_essai', 'Fête'))))).toBe('Fête');
    refus(poser('chene', 'Coucou'));
    refus(tendre('haie', 'Coucou'));
    expect('texte' in ok(poser('chene', ' ')).etat.exterieurs[0]!).toBe(false);
  });
  it('suit l’objet : déplacement, rotation, modèle, copie', () => {
    const e = ok(poser('pancarte_essai', 'Au puits')).etat;
    const { id } = e.exterieurs[0]!;
    for (const r of [deplacerExterieur(e, id, p(9, 9)), tournerExterieur(e, id, 1), changerExterieur(e, id, { modele: 1 }), dupliquerExterieur(e, id)]) {
      expect(ok(r).etat).not.toBe(e);
      for (const x of ok(r).etat.exterieurs) expect(x.texte).toBe('Au puits');
    }
    const f = ok(tendre('banderole_essai', 'Fête')).etat;
    const t = f.traces[0]!.id;
    for (const r of [deplacerTrace(f, t, p(1, 1)), changerTrace(f, t, { modele: 1 }), dupliquerTrace(f, t)]) {
      for (const x of ok(r).etat.traces) expect(texteDe(ok(r).etat, { genre: 'trace', traceId: x.id })).toBe('Fête');
    }
  });
  it('s’annule et se refait', () => {
    const r = ok(poser('pancarte_essai', 'Avant'));
    let h = creerHistorique(r.etat);
    h = pousser(h, ok(changerTexte(h.present, r.cible!, 'Avant')).etat);
    expect(h.passe).toHaveLength(0);
    h = pousser(h, ok(changerTexte(h.present, r.cible!, 'Après')).etat);
    expect(h.passe).toHaveLength(1);
    h = annuler(h);
    expect(texteDe(h.present, r.cible!)).toBe('Avant');
    expect(texteDe(refaire(h).present, r.cible!)).toBe('Après');
  });
});

describe('sauvegarde', () => {
  const e = ok(tendre('banderole_essai', `Fête ${FAMILLE}`, ok(poser('pancarte_essai', 'L’été "à" <b>')).etat)).etat;
  const lire = (modifier: (b: { exterieurs: Record<string, unknown>[]; traces: Record<string, unknown>[] }) => void) => {
    const b = JSON.parse(serialiser(e));
    modifier(b);
    const r = deserialiser(JSON.stringify(b));
    if (!r.ok) throw new Error(r.raison);
    return r;
  };
  it('aller-retour exact', () => expect(lire(() => undefined)).toEqual({ ok: true, etat: e, reparations: [] }));
  it('nettoie, borne et ignore ce qui ne va pas', () => {
    const r = lire((b) => {
      b.exterieurs[0]!['texte'] = `\n${'à'.repeat(500)}`;
      b.traces[0]!['texte'] = { piege: 1 };
      b.exterieurs.push({ id: 'objet-90', type: 'chene', x: 15, y: 4, angle: 0, modele: 0, graine: 1, texte: 'Coucou' });
    });
    expect(r.etat.exterieurs[0]!.texte).toBe('à'.repeat(20));
    expect('texte' in r.etat.traces[0]!).toBe(false);
    expect('texte' in r.etat.exterieurs[1]!).toBe(false);
    expect(r.reparations).toHaveLength(1);
  });
});
