import { beforeAll, describe, expect, it } from 'vitest';
import { MINERAUX_NEUFS, joursCourts, joursEnMots, lireBande, lireCourrier, lireRoyaume, lireTiroir, parRubrique, royaumeVivant } from '../../src/jeu/interface/royaume/donnees';
import { creerExemple } from '../../src/jeu/interface/royaume/exemple';
import type { EtatJeu } from '../../src/jeu/contrat';
import { RESSOURCES } from '../../src/donnees/ressources';
import { MEUBLES } from '../../src/donnees/meubles';
import { etatInitial } from '../../src/modele';
import * as S from '../../src/simulation';

let debut: EtatJeu;
let campement: EtatJeu;
let hameau: EtatJeu;
beforeAll(() => {
  debut = creerExemple('debut');
  campement = creerExemple('campement');
  hameau = creerExemple('hameau');
}, 120000);

/** Le même pays, réserves et bras vidés : ses chantiers attendent tout. */
const sansRien = (e: EtatJeu): EtatJeu => ({ ...e, simulation: { ...e.simulation!, stocks: e.simulation!.stocks.map((x) => ({ ...x, contenu: {} })), personnes: e.simulation!.personnes.map((p) => ({ ...p, porte: {} })) } });

describe('la bande des ressources', () => {
  it('dit exactement ce que dit la simulation, en nombres entiers', () => {
    for (const e of [debut, campement, hameau]) {
      const c = Object.fromEntries(lireBande(e)!.map((x) => [x.id, x]));
      expect(c['bois']!.texte).toBe(String(Math.floor((S.disponible(e).bois ?? 0) + 1e-6)));
      expect(c['pierre']!.texte).toBe(String(Math.floor(S.quantiteDe(e, 'pierre') + 1e-6)));
      expect(c['pieces']!.texte).toBe(String(Math.floor(S.pieces(e))));
      expect(c['nourriture']!.texte).toBe(joursCourts(S.joursDeNourriture(e)));
      expect(c['nourriture']!.alerte).toBe(S.alertes(e).some((a) => a.id === 'nourriture'));
    }
  });

  it('son tiroir : les quatre de la bande, puis seulement ce que l’on a, ce qui manque à un chantier d’abord ; vingt cases au plus', () => {
    for (const e of [debut, campement, hameau]) {
      const t = lireTiroir(e)!;
      expect(t.slice(0, 4).map((c) => c.nom)).toEqual(['Bois', 'Pierre', 'Nourriture', 'Pièces']);
      expect(t.slice(0, 4).map((c) => c.texte)).toEqual(lireBande(e)!.map((c) => c.texte));
      expect(new Set(t.map((c) => c.id)).size).toBe(t.length);
      const alertes = t.slice(4).map((c) => c.alerte);
      expect(alertes).toEqual([...alertes].sort((a, b) => Number(b) - Number(a)));
      // À zéro, seulement ce qu'un chantier attend.
      for (const c of t.slice(4)) expect(c.alerte || Number(c.texte.replace(/\s/g, '')) > 0, c.nom).toBe(true);
    }
    const avec = (contenu: Record<string, number>): EtatJeu => ({ ...debut, simulation: { ...debut.simulation!, stocks: [{ ...debut.simulation!.stocks[0]!, contenu }], personnes: debut.simulation!.personnes.map((p) => ({ ...p, porte: {} })) } });
    // Un chantier attend une chose dont on n'a rien : juste après les quatre, en rouge, à zéro.
    const chantier = lireTiroir(sansRien(campement))!;
    expect(chantier[4]).toMatchObject({ alerte: true, texte: '0' });
    expect(chantier[4]!.dit).toMatch(/ : rien$/);
    // Un tout début : quatre cases, même à zéro, et une seule de plus. Un grand domaine : vingt.
    expect(lireTiroir(avec({ paille: 3 }))!.map((c) => `${c.texte} ${c.nom}`).filter((x) => !/Pièces|Nourriture/.test(x))).toEqual(['0 Bois', '0 Pierre', '3 Paille']);
    expect(lireTiroir(avec(Object.fromEntries(Object.keys(RESSOURCES).map((r) => [r, 1200]))))).toHaveLength(20);
    expect(lireTiroir(etatInitial())).toBeNull();
  });

  it('se tait quand rien ne vit : Atelier, ou personnage qui ne fait que marcher', () => {
    const marche: EtatJeu = { ...debut, simulation: { ...debut.simulation!, seulement: 'deplacements' } };
    for (const e of [etatInitial(), marche]) {
      expect(royaumeVivant(e)).toBe(false);
      expect(lireBande(e)).toBeNull();
      expect(lireRoyaume(e)).toBeNull();
    }
  });

  it('écrit les jours simplement', () => {
    expect([0, 0.4, 1.9, 6].map(joursCourts)).toEqual(['0 j', '< 1 j', '1 j', '6 j']);
    expect([0, 0.4, 1.9, 6].map(joursEnMots)).toEqual(['plus rien', 'moins d’un jour', '1 jour', '6 jours']);
  });
});

describe('la page Royaume', () => {
  it('au premier jour : seul, sans lit, rien en cours', () => {
    const v = lireRoyaume(debut)!;
    expect(v.habitants.map((h) => h.nom)).toEqual(['Toi']);
    expect(v.couchages).toBe(0);
    expect(v.manques.map((m) => m.id)).toEqual(['lits']);
    expect(v.ouvrages).toEqual([]);
    expect(v.logements).toEqual([]);
    expect(v.rangements.map((r) => r.nom)).toEqual(['Sac du départ']);
  });

  it('reprend chaque alerte, une seule fois, à sa place', () => {
    for (const e of [debut, campement, hameau]) {
      const v = lireRoyaume(e)!;
      const alertes = S.alertes(e);
      for (const a of alertes) expect((a.niveau === 'info' ? v.aSavoir : v.manques).filter((m) => m.id === a.id), a.id).toHaveLength(1);
      expect(v.manques.length + v.aSavoir.length - alertes.length).toBeLessThanOrEqual(2);
      const ids = [...v.manques, ...v.aSavoir].map((m) => m.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it('compte ce qui manque aux chantiers une fois les réserves déduites', () => {
    const v = lireRoyaume(campement)!;
    const besoin = S.chantiers(campement).flatMap((c) => c.materiaux).filter((m) => m.ressource === 'pierre').reduce((s, m) => s + m.voulu - m.apporte, 0);
    const manque = Math.ceil(besoin - S.quantiteDe(campement, 'pierre') - 1e-6);
    expect(manque).toBeGreaterThan(0);
    expect(v.manques.find((m) => m.id === 'materiaux')!.phrase).toContain(`${manque} bloc`);
    // Avec de quoi faire, plus rien n'est réclamé.
    const s = campement.simulation!;
    const riche: EtatJeu = { ...campement, simulation: { ...s, stocks: [{ ...s.stocks[0]!, contenu: { ...s.stocks[0]!.contenu, pierre: 500, bois: 500, paille: 500, planches: 500 } }, ...s.stocks.slice(1)] } };
    expect(lireRoyaume(riche)!.manques.some((m) => m.id === 'materiaux')).toBe(false);
  });

  it('montre chaque chantier, champ et travail désigné, en réunissant ce qui attend la même chose', () => {
    const v = lireRoyaume(campement)!;
    const noms = [...v.ouvrages, ...v.champs.murs, ...v.champs.poussent].map((o) => o.nom);
    expect(noms).toEqual(expect.arrayContaining(['Maison', expect.stringMatching(/^Champ de blé \d$/), expect.stringMatching(/^Champ de légumes \d$/)]));
    const enAttente = S.chantiers(campement).filter((c) => c.genre === 'meuble').length;
    const groupes = v.ouvrages.filter((o) => o.id.startsWith('meubles:'));
    const seuls = v.ouvrages.filter((o) => campement.meubles.some((m) => m.id === o.id));
    expect(groupes.reduce((n, o) => n + parseInt(o.nom), 0) + seuls.length).toBe(enAttente);
    for (const o of v.ouvrages) if (o.avancement !== undefined) expect(o.avancement).toBeGreaterThanOrEqual(0);
  });

  it('ne compte que les lits faits, sous un toit fini', () => {
    expect(hameau.meubles.some((m) => MEUBLES[m.type]!.categorie === 'lit')).toBe(true);
    expect(lireRoyaume(hameau)!.couchages).toBe(0);
    // Partie d'avant les chantiers : tout ce qui est posé existe.
    const { faits: _f, batis: _b, ...reste } = hameau.simulation!;
    const fini: EtatJeu = { ...hameau, simulation: { ...reste, chantiers: [] } };
    expect(lireRoyaume(fini)!.couchages).toBe(1);
  });

  it('dit comment vont les gens d’après les alertes, sans compter le messager', () => {
    const s = hameau.simulation!;
    const affame: EtatJeu = { ...hameau, simulation: { ...s, personnes: s.personnes.map((p) => (p.id === 'aubin' ? { ...p, besoins: { ...p.besoins, faim: 0.7 } } : p)) } };
    const aubin = lireRoyaume(affame)!.habitants.find((h) => h.id === 'aubin')!;
    expect([aubin.etat, aubin.va, aubin.jauges.repas]).toEqual(['A faim', 'gene', 0.3]);
    const messager = { ...s.personnes[1]!, id: 'm', nom: 'Le messager', statut: 'libre' as const, visite: { lettreId: 'l', etape: 'aller' as const, sortie: { x: 0, y: 0 }, depuis: 0 } };
    const v = lireRoyaume({ ...hameau, simulation: { ...s, personnes: [...s.personnes, messager] } })!;
    expect(v.habitants).toHaveLength(3);
    expect(v.passants.map((p) => p.nom)).toEqual(['Le messager']);
  });

  it('compte dix étapes à une maison, comme la simulation', () => {
    const maison = lireRoyaume(campement)!.ouvrages.find((o) => o.nom === 'Maison')!;
    const e = S.etapeMaison(campement, campement.maisons[0]!.id)!;
    expect(maison.detail).toContain(`Étape ${e.numero} sur 10 : ${e.nom.toLowerCase()}`);
  });

  it('range tout : le total des rangements et des mains fait l’inventaire', () => {
    const v = lireRoyaume(hameau)!;
    expect(v.rangements).toHaveLength(S.stocks(hameau).length);
    // Rien à zéro, sauf ce qu'un chantier réclame.
    expect(v.reserves.every((r) => r.quantite > 0 || (r.manque ?? 0) > 0)).toBe(true);
    for (const r of v.reserves) expect(r.quantite).toBe(Math.floor(S.quantiteDe(hameau, r.id) + 1e-6));
    const bucher = v.rangements.find((r) => r.nom === 'Bûcher')!;
    expect(bucher.capacite).toBeGreaterThan(0);
    expect(bucher.occupe).toBeLessThanOrEqual(bucher.capacite!);
  });
});

describe('les lettres', () => {
  it('aucune au premier jour, puis le bon de terrain du seigneur', () => {
    expect(lireCourrier(debut)).toEqual([]);
    const [l, ...autres] = lireCourrier(campement);
    expect(autres).toEqual([]);
    expect(l).toMatchObject({ titre: 'Bon de terrain', date: 'Printemps, jour 2', lue: false, surface: 400, reste: 400 });
    expect(l!.texte.length).toBeGreaterThan(1);
  });

  it('suit ce qui reste du bon, et se relit', () => {
    const lue = S.lireLettre(campement, lireCourrier(campement)[0]!.id);
    expect(lireCourrier(lue)[0]!.lue).toBe(true);
    expect(lireRoyaume(lue)!.aSavoir.some((m) => m.id === 'lettre')).toBe(false);
    const avec = (terrainOffert: number) => lireCourrier({ ...lue, simulation: { ...lue.simulation!, terrainOffert } })[0]!;
    expect([400, 150, 0].map((n) => avec(n).reste)).toEqual([400, 150, 0]);
  });

  it('partage le reste entre deux bons sans rien compter deux fois', () => {
    const s = campement.simulation!;
    const deux: EtatJeu = { ...campement, simulation: { ...s, terrainOffert: 500, lettres: [...s.lettres, { ...s.lettres[0]!, id: 'lettre-bis' }] } };
    expect(lireCourrier(deux).map((l) => l.reste)).toEqual([400, 100]);
  });
});

it('« Tout montrer » : ce que l’on n’a pas aussi, à zéro, avec d’où cela vient ; jamais les métaux de légende', () => {
  const v = lireRoyaume(creerExemple('debut'))!;
  const [court, long] = [parRubrique(v.reserves, false), parRubrique(v.reserves, true)];
  const ids = (l: typeof court): string[] => l.flatMap((g) => g.lignes.map((x) => x.id));
  expect(ids(court).sort()).toEqual(v.reserves.map((l) => l.id).sort());
  // Les minerais, les pierres brutes et le charbon de bois n'y sont pas : la mine et les fours sont éteints ici.
  expect([...ids(long)].sort()).toEqual(Object.values(RESSOURCES).filter((r) => !(MINERAUX_NEUFS as ReadonlySet<string>).has(r.id)).map((r) => r.id).sort());
  expect(ids(long)).toEqual(expect.arrayContaining(ids(court)));
  expect(ids(long).some((x) => /mithril|runite/.test(x))).toBe(false);
  const absentes = long.flatMap((g) => g.lignes).filter((l) => !ids(court).includes(l.id));
  expect(absentes.every((l) => l.quantite === 0)).toBe(true);
  expect(absentes.find((l) => l.id === 'sable')?.ou).toMatch(/Rive/);
  expect(long.map((g) => g.titre)).toEqual(expect.arrayContaining(court.map((g) => g.titre)));
});
