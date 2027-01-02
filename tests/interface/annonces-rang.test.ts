import { beforeAll, describe, expect, it } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import type { EtatJeu } from '../../src/jeu/contrat';
import { type Alerte, accepterRang, commencer } from '../../src/simulation';
import { brancherCarte, nouvellePartieCarte } from '../../src/modele';
import { telephone } from './outils';

let base: EtatJeu;
beforeAll(() => {
  brancherCarte(generateur, climatPour);
  const r = commencer(nouvellePartieCarte({ taille: 'petite', graine: 7 }));
  if (!r.ok) throw new Error(r.raison);
  base = r.etat;
});
const alerte = (id: string, niveau: Alerte['niveau'] = 'info'): Alerte => ({ id, niveau, phrase: `Phrase de ${id}.` });

describe('ce qui se lit dans « Mon rang » s’annonce sur la carte', () => {
  it.each(['niveau:4', 'rang:2', 'fete', 'sous_le_seuil'])('%s : « Voir » ouvre la page, et l’annonce ne revient pas tant que cela dure', (id) => {
    const { s } = telephone(base);
    s.changerOutil('agir');
    const pages: string[] = [];
    s.ouvrirRoyaume = (p) => void pages.push(p);
    const ecouter = (...l: Alerte[]): void => s.recolte['ecouter'](l);
    ecouter(alerte(id));
    expect(s.recolte.offre).toMatchObject({ texte: `Phrase de ${id}.`, bouton: 'Voir' });
    s.recolte.repondreOffre(true);
    expect(pages).toEqual(['Mon rang']);
    s.recolte['heure'] += 5000;
    ecouter(alerte(id));
    expect(s.recolte.offre).toBeNull();
    // Finie, puis de retour : elle se dit de nouveau.
    ecouter();
    ecouter(alerte(id));
    expect(s.recolte.offre?.cle).toBe(id);
  });
  it('« Plus tard » n’ouvre rien ; et rien d’autre ne se dit deux fois en même temps', () => {
    const { s } = telephone(base);
    const pages: string[] = [];
    s.ouvrirRoyaume = (p) => void pages.push(p);
    s.recolte['ecouter']([alerte('niveau:3', 'attention')]);
    expect(s.message).toBeNull();
    s.recolte.repondreOffre(false);
    expect(pages).toEqual([]);
  });
});

describe('répondre au seigneur sur le parchemin', () => {
  it('la réponse s’applique, sans pas d’annulation, et sa phrase se dit ; un refus dit sa raison et ne change rien', () => {
    const { s } = telephone(base);
    const neuf = { ...base, simulation: { ...base.simulation!, pieces: 77 } };
    expect(s.repondre(() => ({ ok: true as const, etat: neuf }), 'C’est dit.').ok).toBe(true);
    expect([s.partie.etat.simulation!.pieces, s.message?.texte, s.peutAnnuler]).toEqual([77, 'C’est dit.', false]);
    s.repondre(() => ({ ok: true as const, etat: s.partie.etat, avis: 'Te voilà paysan aisé.' }), 'C’est dit.');
    expect(s.message?.texte).toBe('Te voilà paysan aisé.');
    // Le vrai refus des règles : personne ne lui a rien proposé.
    const avant = s.partie.etat;
    expect(s.repondre(accepterRang).ok).toBe(false);
    expect(s.message?.ton).toBe('limite');
    expect(s.partie.etat).toBe(avant);
  });
});
