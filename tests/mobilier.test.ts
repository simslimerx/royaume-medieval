import { describe, expect, it } from 'vitest';
import { EXTERIEUR } from '../src/donnees/exterieur';
import { MEUBLES } from '../src/donnees/meubles';
import { type DefMobilier, MOBILIER, ficheMobilier, texteLibreDe } from '../src/donnees/mobilier';
import { NIVEAUX } from '../src/donnees/niveaux';
import { RESSOURCES } from '../src/donnees/ressources';
import { LONGUEUR_TEXTE_MAX } from '../src/jeu/contrat';
import type { Vec } from '../src/rendu/contrat';
import { envPourHeure } from '../src/rendu/env';
import { creerExterieur } from '../src/rendu/exterieur';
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
    expect(reserves.map((r) => r.id).sort()).toEqual(['aire_couverte', 'aire_depot', 'appentis_charbon', 'bucher', 'depot_bois', 'depot_marbre', 'depot_pierre', 'fumoir', 'grenier_pilotis', 'mangeoire', 'meule_foin', 'parc_minerai', 'tas_pierres', 'tas_sable']);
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

describe('réserves du dehors plus ou moins pleines', () => {
  const RESERVES = fiches.flatMap(([id, f]) => (f.mode === 'pose' && f.capacite ? [{ id, modeles: f.modeles.length }] : []));
  /** Contexte d'ombre factice : aire des polygones remplis. */
  const ombre = (id: string, modele: number, plein?: number): number => {
    let total = 0;
    let pts: Vec[] = [];
    const ctx = new Proxy({} as Record<string, unknown>, {
      get: (_, nom) => (...a: number[]) => {
        if (nom === 'beginPath') pts = [];
        else if (nom === 'moveTo' || nom === 'lineTo') {
          for (const v of a) if (!Number.isFinite(v)) throw new Error('coordonnée invalide');
          pts.push({ x: a[0]!, y: a[1]! });
        } else if (nom === 'fill') total += Math.abs(pts.reduce((s, p, i) => s + p.x * pts[(i + 1) % pts.length]!.y - pts[(i + 1) % pts.length]!.x * p.y, 0)) / 2;
      },
      set: () => true,
    });
    for (const o of creerExterieur(id, 0, 0, 0, { graine: 4, modele, plein })) o.dessinerOmbre?.(ctx as unknown as CanvasRenderingContext2D, envPourHeure(15));
    return total;
  };

  it('grandissent avec leur contenu ; absent vaut plein', () => {
    for (const { id, modeles } of RESERVES) for (let m = 0; m < modeles; m++) {
      const o = [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1].map((p) => ombre(id, m, p));
      if (id !== 'grenier_pilotis') expect(o[8], `${id} ${m}`).toBeCloseTo(ombre(id, m), 9);
      expect(o[0]!, `${id} ${m}`).toBeLessThanOrEqual(o[4]!);
      expect(o[4]!, `${id} ${m}`).toBeLessThanOrEqual(o[8]! + 1e-9);
    }
  });

  it('se dessinent par huitièmes : vide ou plein seulement quand c’est vrai', () => {
    expect(ombre('tas_pierres', 0, 0)).toBe(0);
    expect(ombre('tas_pierres', 0, 0.01)).toBe(ombre('tas_pierres', 0, 0.125));
    expect(ombre('tas_pierres', 0, 0.99)).toBe(ombre('tas_pierres', 0, 0.875));
    expect(ombre('tas_pierres', 0, 7)).toBe(ombre('tas_pierres', 0, 1));
    expect(ombre('tas_pierres', 0, -1)).toBe(0);
  });
});

describe('feux garnis ou vides', () => {
  const nuit = envPourHeure(23);
  const eclaire = (o: ReturnType<typeof creerMobilier>): boolean => o.some((q) => (q.lumieres?.(nuit) ?? []).length > 0);
  const cuisson = Object.values(MEUBLES).filter((f) => f.categorie === 'cuisson');

  it('n’éclairent plus, pour chaque meuble de cuisson et le brasero', () => {
    expect(cuisson.length).toBeGreaterThanOrEqual(9);
    for (const feu of ['garni', 'vide'] as const) {
      for (const f of cuisson) for (let modele = 0; modele < f.modeles.length; modele++) expect(eclaire(creerMeuble(f.id, 0, 0, 0, { modele, feu })), `${f.id} ${modele}`).toBe(false);
      for (const modele of [0, 1]) expect(eclaire(creerExterieur('brasero', 0, 0, 0, { modele, feu }))).toBe(false);
    }
  });

  it('brûlent comme avant sans l’option ; torches et bougies ne la lisent pas', () => {
    for (const f of cuisson) expect(eclaire(creerMeuble(f.id, 0, 0, 0)), f.id).toBe(true);
    expect(eclaire(creerExterieur('brasero', 0, 0, 0, { modele: 0 }))).toBe(true);
    for (const id of ['torche', 'bougie', 'torchere']) expect(eclaire(creerMeuble(id, 0, 0, 0, { feu: 'vide' })), id).toBe(true);
    expect(eclaire(creerMobilier('torche_jardin', 0, 0, 0, { feu: 'vide' }))).toBe(true);
  });

  it('une lanterne vide, ou une torche que quelqu’un tient, n’éclaire pas', () => {
    for (const modele of [0, 1]) expect([eclaire(creerMeuble('lanterne', 0, 0, 0, { modele })), eclaire(creerMeuble('lanterne', 0, 0, 0, { modele, feu: 'vide' })), eclaire(creerMeuble('torche', 0, 0, 0, { modele, feu: 'tenu' }))]).toEqual([true, false, false]);
  });
});
