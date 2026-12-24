import { describe, expect, it } from 'vitest';
import { EXTERIEUR } from '../src/donnees/exterieur';
import { MEUBLES } from '../src/donnees/meubles';
import { type DefMobilier, MOBILIER, ficheMobilier, texteLibreDe } from '../src/donnees/mobilier';
import { NIVEAUX } from '../src/donnees/niveaux';
import { RESSOURCES } from '../src/donnees/ressources';
import { LONGUEUR_TEXTE_MAX } from '../src/jeu/contrat';
import type { Vec } from '../src/rendu/contrat';
import { envPourHeure } from '../src/rendu/env';
import { creerMeuble } from '../src/rendu/meubles';
import { ancreTexteTrace, creerMobilier, creerTraceMobilier } from '../src/rendu/mobilier';
import { mettreEnPage } from '../src/rendu/mobilier/ecriture';

const LIGNE: Vec[] = [{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 3 }, { x: 5, y: 3.2 }, { x: 6, y: 3.6 }];
const CARRE: Vec[] = [{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 4 }, { x: 0, y: 4 }];
const fiches = Object.entries<DefMobilier>(MOBILIER);

describe('catalogue du mobilier', () => {
  for (const [id, fiche] of fiches) {
    fiche.modeles.forEach(({ nom }, modele) => {
      it(`construit ${id}, modèle « ${nom} »`, () => {
        const listes =
          fiche.mode === 'pose'
            ? [creerMobilier(id, 2, 3, 0.4, { graine: 5, modele })]
            : [creerTraceMobilier(id, LIGNE, { graine: 5, modele }), creerTraceMobilier(id, CARRE, { graine: 5, modele, ferme: true })];
        for (const objets of listes) {
          expect(objets.length).toBeGreaterThan(0);
          const lumieres = objets.flatMap((o) => o.lumieres?.(envPourHeure(23)) ?? []);
          expect(lumieres.length > 0).toBe(!!fiche.lumiere);
          for (const l of lumieres) expect(l.rayon).toBe(fiche.lumiere!.rayon);
        }
      });
    });

    it(`a une fiche cohérente : ${id}`, () => {
      expect(fiche.modeles.length).toBeGreaterThanOrEqual(2);
      expect(fiche.modeles.length).toBeLessThanOrEqual(3);
      expect(new Set(fiche.modeles.map((m) => m.nom)).size).toBe(fiche.modeles.length);
      expect(NIVEAUX.some((n) => n.numero === fiche.niveau)).toBe(true);
      expect(fiche.hauteur).toBeGreaterThan(0);
      if (fiche.categorie === 'lumiere') expect(fiche.lumiere).toBeDefined();
    });

    it(`n'a pas d'identifiant déjà pris : ${id}`, () => {
      expect(Object.hasOwn(EXTERIEUR, id)).toBe(false);
      expect(Object.hasOwn(MEUBLES, id)).toBe(false);
    });
  }

  it('refuse un identifiant inconnu ou du mauvais mode', () => {
    expect(ficheMobilier('toString')).toBeUndefined();
    expect(() => creerMobilier('palissade', 0, 0, 0)).toThrow();
    expect(() => creerTraceMobilier('puits', LIGNE)).toThrow();
  });

  it('ne construit rien pour un simple toucher', () => {
    expect(creerTraceMobilier('palissade', [{ x: 1, y: 1 }, { x: 1, y: 1 }])).toEqual([]);
    expect(creerTraceMobilier('fanions', [])).toEqual([]);
  });

  it('accepte un tracé très court et sans graine', () => {
    for (const [id, fiche] of fiches) if (fiche.mode === 'trace') expect(creerTraceMobilier(id, [{ x: 1, y: 1 }, { x: 1.3, y: 1.1 }]).length).toBeGreaterThan(0);
  });
});

describe('pancartes à texte libre', () => {
  const avecTexte = fiches.filter(([, f]) => f.texteLibre);

  it('couvre toutes les pancartes, mais pas les enseignes à image', () => {
    expect(avecTexte.map(([id]) => id).sort()).toEqual(['ardoise_chevalet', 'banderole', 'ecriteau_suspendu', 'pancarte_piquet', 'pancarte_poteaux', 'panneau', 'pierre_gravee', 'plaque_bronze']);
    expect(texteLibreDe('enseigne')).toBeUndefined();
    expect(texteLibreDe('inconnu')).toBeUndefined();
  });

  for (const [id, fiche] of avecTexte) {
    it(`a une surface cohérente : ${id}`, () => {
      const parModele = fiche.texteLibre!.parModele;
      if (parModele) expect(parModele.length).toBe(fiche.modeles.length);
      fiche.modeles.forEach((_, m) => {
        const t = texteLibreDe(id, m)!;
        expect(t.longueurMax).toBeLessThanOrEqual(LONGUEUR_TEXTE_MAX);
        expect(t.exemple.trim().length).toBeGreaterThan(0);
        expect([...t.exemple].length).toBeLessThanOrEqual(t.longueurMax);
        expect(t.encre).toMatch(/^#[0-9a-f]{6}$/);
        if (fiche.mode === 'trace') {
          expect(t.ancre).toEqual({ x: 0, y: 0 });
          expect(t.hauteur).toBeLessThanOrEqual(fiche.largeur);
          expect(t.largeur).toBeLessThan(fiche.ecartPoteaux!);
          return;
        }
        const c = Math.abs(Math.cos(t.angle ?? 0));
        const s = Math.abs(Math.sin(t.angle ?? 0));
        expect(Math.abs(t.ancre.x) + (t.largeur * c + t.hauteur * s) / 2).toBeLessThanOrEqual(fiche.l / 2);
        expect(Math.abs(t.ancre.y) + (t.largeur * s + t.hauteur * c) / 2).toBeLessThanOrEqual(fiche.h / 2);
      });
    });

    it(`se construit avec n'importe quel texte : ${id}`, () => {
      for (const texte of [undefined, '', '   ', "L'Âtre d'Éloïse, à côté", 'mot '.repeat(80), 'x'.repeat(300)]) {
        fiche.modeles.forEach((_, modele) => {
          const objets = fiche.mode === 'pose' ? creerMobilier(id, 1, 1, 0.5, { modele, graine: 3, texte }) : creerTraceMobilier(id, LIGNE, { modele, graine: 3, texte });
          expect(objets.length).toBeGreaterThan(0);
        });
      }
    });
  }

  it('place le texte de la banderole sur le pan le plus long, jamais tête en bas', () => {
    const a = ancreTexteTrace('banderole', [{ x: 6, y: 0 }, { x: 3, y: 0 }, { x: 3, y: 1 }])!;
    expect(a.x).toBeCloseTo(4.5);
    expect(Math.cos(a.angle)).toBeCloseTo(1);
    expect(a.y).toBeGreaterThan(0);
    expect(ancreTexteTrace('banderole', [{ x: 1, y: 1 }])).toBeNull();
    expect(ancreTexteTrace('palissade', LIGNE)).toBeNull();
    expect(ancreTexteTrace('banderole', CARRE, true)).not.toBeNull();
  });
});

describe('mise en page du texte', () => {
  const surface = { largeur: 0.7, hauteur: 0.3, lignes: 2 as const, longueurMax: 60 };
  const mesurer = (t: string): number => [...t].length * 0.5;

  it('tient toujours dans la surface', () => {
    for (const texte of ['Oui', "Auberge de l'Âtre", 'mot '.repeat(30), 'x'.repeat(200), "L'épicière à côté du château vend du blé et des œufs frais"]) {
      for (const lignes of [1, 2] as const) {
        const p = mettreEnPage(texte, { ...surface, lignes }, mesurer)!;
        expect(p.lignes.length).toBeLessThanOrEqual(lignes);
        for (const l of p.lignes) expect(mesurer(l) * p.taille).toBeLessThanOrEqual(surface.largeur + 1e-9);
        expect(p.lignes.length * p.taille).toBeLessThanOrEqual(surface.hauteur);
      }
    }
  });

  it('abrège ce qui dépasse, sans couper les lettres accentuées', () => {
    expect(mettreEnPage('é'.repeat(80), surface, mesurer)!.lignes.join('')).toMatch(/^é+…$/);
    expect(mettreEnPage('Attention au chien méchant', { ...surface, longueurMax: 12 }, mesurer)!.lignes.join(' ')).toBe('Attention a…');
  });

  it('coupe en deux lignes équilibrées et garde la ponctuation avec son mot', () => {
    expect(mettreEnPage('Marché le mardi et le samedi', surface, mesurer)!.lignes).toEqual(['Marché le mardi', 'et le samedi']);
    expect(mettreEnPage('Vive les mariés !', surface, mesurer)!.lignes.at(-1)).toMatch(/mariés\u00a0!$/);
  });

  it('ne renvoie rien pour un texte vide', () => {
    expect(mettreEnPage('  \n ', surface, mesurer)).toBeNull();
  });
});

describe('réserves d’extérieur', () => {
  it('gardent chacune des ressources connues, dont une utilisable dès leur niveau', () => {
    const reserves = fiches.flatMap(([id, f]) => (f.mode === 'pose' && f.capacite ? [{ id, niveau: f.niveau, ...f.capacite }] : []));
    expect(reserves.map((r) => r.id).sort()).toEqual(['bucher', 'grenier_pilotis', 'meule_foin', 'tas_pierres', 'tas_sable']);
    for (const r of reserves) {
      expect(r.quantite, r.id).toBeGreaterThan(0);
      expect(new Set(r.ressources).size, r.id).toBe(r.ressources.length);
      for (const id of r.ressources) expect(RESSOURCES[id], id).toBeDefined();
      expect(r.ressources.some((id) => RESSOURCES[id].niveau <= r.niveau), r.id).toBe(true);
    }
  });
});

describe('objets muraux décrochés', () => {
  const nuit = envPourHeure(23);
  const lumieres = (o: ReturnType<typeof creerMobilier>): number => o.flatMap((q) => q.lumieres?.(nuit) ?? []).length;

  it('sont posés au sol, éteints, pour chaque modèle', () => {
    for (const [id, nb] of [['enseigne', 3], ['lanterne_murale', 2]] as const) for (let modele = 0; modele < nb; modele++) {
      const o = creerMobilier(id, 0, 0, 0, { graine: 4, modele, decroche: true });
      expect(o.map((q) => q.couche)).toEqual(['exterieurBas']);
      expect(lumieres(o)).toBe(0);
    }
    for (const [id, modeles] of [['trophee_chasse', [0, 1, 2]], ['torche', [1]]] as const) for (const modele of modeles) {
      const o = creerMeuble(id, 0, 0, 0, { graine: 4, modele, decroche: true });
      expect(o.map((q) => q.couche)).toEqual(['meuble']);
      expect(lumieres(o)).toBe(0);
    }
  });

  it('ne changent rien aux objets accrochés ni aux autres', () => {
    expect(lumieres(creerMobilier('lanterne_murale', 0, 0, 0, { modele: 0, decroche: false }))).toBe(1);
    expect(lumieres(creerMeuble('torche', 0, 0, 0, { modele: 1 }))).toBe(1);
    expect(lumieres(creerMeuble('torche', 0, 0, 0, { modele: 0, decroche: true }))).toBe(1);
    expect(lumieres(creerMobilier('brasero', 0, 0, 0, { modele: 0, decroche: true }))).toBe(1);
  });
});
