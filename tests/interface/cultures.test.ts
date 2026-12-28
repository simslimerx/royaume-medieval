import { beforeAll, describe, expect, it, vi } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import type { EtatJeu } from '../../src/jeu/contrat';
import { contexte } from '../../src/jeu/interface/actions';
import { ficheDe } from '../../src/jeu/interface/fiches';
import { deplacerOrdre, lireFile } from '../../src/jeu/interface/file';
import { allumer } from '../../src/jeu/interface/morceaux';
import { lireRoyaume } from '../../src/jeu/interface/royaume/donnees';
import { sansCaravane } from '../../src/jeu/interface/royaume/exemple';
import { brancherCarte, carteDe, nouvellePartieCarte, poserMeuble } from '../../src/modele';
import { ID_JOUEUR, commencer, creerChamp, ordonner } from '../../src/simulation';
import { periodesSeches } from '../../src/simulation/eau';
import { telephone } from './outils';

let eteint: EtatJeu;
let base: EtatJeu;
let o: { x: number; y: number };
const faire = (r: { ok: boolean; etat?: EtatJeu; raison?: string }): EtatJeu => { if (!r.ok) throw new Error(r.raison); return r.etat!; };
const cases = (n = 6): { x: number; y: number }[] => Array.from({ length: n * n }, (_, i) => ({ x: Math.floor(o.x) + (i % n), y: Math.floor(o.y) + Math.floor(i / n) }));
beforeAll(() => {
  brancherCarte(generateur, climatPour);
  eteint = sansCaravane(faire(commencer(nouvellePartieCarte({ taille: 'petite', graine: 7 }))));
  base = allumer(eteint, true);
  o = { x: carteDe(base)!.depart.x + 24, y: carteDe(base)!.depart.y + 24 };
});
type Tel = ReturnType<typeof telephone>;
const pays = (e = base): Tel => {
  const t = telephone(e);
  Object.assign(t.s.camera.vue, { cx: o.x + 5, cy: o.y + 5, echelle: 24 });
  return t;
};

describe('Que semer ?', () => {
  it('éteint, rien ne change : deux cultures, pas de menu', () => {
    const t = pays(eteint);
    t.s.choisirChamp();
    expect([t.s.roulette.ouverte, t.s.pinceau.culture]).toEqual([false, 'legumes']);
    expect(contexte(t.s).actions.map((a) => a.id)).toEqual(expect.arrayContaining(['legumes', 'ble']));
  });
  it('le menu s’ouvre à chaque champ, les faciles d’abord ; la dernière choisie est visée', () => {
    const t = pays();
    t.s.choisirChamp();
    const { roulette: r } = t.s;
    expect(r.titre).toBe('Que semer ?');
    const lignes = r.crans.filter((c) => c.ou === 'ligne');
    // Les onze cultures, puis le pré à foin.
    expect(lignes).toHaveLength(12);
    expect(lignes.at(-1)).toMatchObject({ id: 'semer-pre' });
    expect(lignes[0]).toMatchObject({ id: 'semer-raves', saisons: ['printemps', 'ete', 'automne'] });
    expect(lignes.find((c) => c.id === 'semer-ble')).toMatchObject({ pale: true, sorte: 'proposee', note: 'À plusieurs' });
    expect(lignes.find((c) => c.id === 'semer-lin')).toMatchObject({ sorte: 'refusee' });
    r.lancer('semer-choux');
    expect([t.s.outil, t.s.pinceau.travail, t.s.pinceau.culture]).toEqual(['terrain', 'champ', 'choux']);
    expect(contexte(t.s).actions.map((a) => a.libelle)).toContain('Choux');
    expect(t.s.recolte.semer(cases().map((c) => ({ ...c, lieu: '' })), 'choux')).toBe(true);
    t.s.choisirChamp();
    expect(r.visee?.id).toBe('semer-choux');
  });
  it('changer un champ : tout de suite si rien n’y pousse, après une question sinon', () => {
    let e = faire(creerChamp(base, cases(), 'raves'));
    const { id } = e.simulation!.parcelles[0]!;
    const t = pays(e);
    t.s.changerOutil('agir');
    const demander = vi.fn();
    t.s.confirmer = demander;
    t.s.recolte.derouler({ parcelleId: id }, o, { x: 200, y: 400 }, false);
    expect(t.s.roulette.titre).toBe('Champ de raves');
    t.s.roulette.lancer('changer');
    expect(t.s.roulette.titre).toBe('Que mettre ici ?');
    t.s.roulette.lancer('+retour');
    expect(t.s.roulette.titre).toBe('Champ de raves');
    t.s.roulette.lancer('changer');
    t.s.roulette.lancer('semer-pois');
    expect(demander).not.toHaveBeenCalled();
    expect(t.s.partie.etat.simulation!.parcelles[0]!.culture).toBe('pois');
    e = t.s.partie.etat;
    t.s.partie.vivre({ ...e, simulation: { ...e.simulation!, parcelles: e.simulation!.parcelles.map((p) => ({ ...p, phase: 'pousse' as const, croissance: 0.6 })) } });
    t.s.recolte.derouler({ parcelleId: id }, o, { x: 200, y: 400 }, false);
    t.s.roulette.lancer('changer');
    t.s.roulette.lancer('semer-choux');
    expect(demander).toHaveBeenCalledOnce();
    expect(demander.mock.calls[0]![1]).toMatch(/perdrais/);
    expect(t.s.partie.etat.simulation!.parcelles[0]!.culture).toBe('pois');
    (demander.mock.calls[0]![3] as () => void)();
    expect(t.s.partie.etat.simulation!.parcelles[0]!.culture).toBe('choux');
  });
});

describe('quand il fait sec', () => {
  it('le champ a soif, « Arroser » se propose, et l’ordre a son nom', () => {
    const e = faire(creerChamp(base, cases(), 'choux'));
    const graine = carteDe(e)!.graine;
    const p = periodesSeches(graine, 1)[0] ?? periodesSeches(graine, 2)[0]!;
    const sec: EtatJeu = { ...e, horloge: { ...e.horloge, jour: p.debut, heure: 9 }, simulation: { ...e.simulation!, pas: e.simulation!.pas + 60 * 1440, parcelles: e.simulation!.parcelles.map((x) => ({ ...x, phase: 'pousse' as const, croissance: 0.3, soif: 0.8 })) } };
    const { id } = sec.simulation!.parcelles[0]!;
    const f = ficheDe(sec, { parcelleId: id })!;
    expect(f.lignes.find((l) => l.id === 'eau')).toMatchObject({ sorte: 'etat', court: 'Grande soif' });
    const arroser = f.lignes.find((l) => l.id === 'arroser')!;
    expect(arroser).toBeTruthy();
    if (arroser.sorte !== 'proposee') return void expect(arroser.detail).toMatch(/eau|puits/i);
    const apres = faire(ordonner(sec, ID_JOUEUR, { genre: 'arroser', parcelleId: id }));
    const nom = [lireFile(apres)!.maintenant.suivi, ...lireFile(apres)!.ensuite].map((l) => l?.nom);
    expect(nom).toContain('Arroser : champ de choux');
    const deux = faire(ordonner(apres, ID_JOUEUR, { genre: 'aller', vers: o }, { file: true }));
    const liste = deux.simulation!.personnes[0]!.ordres;
    expect(deplacerOrdre(deux, liste[1]!.id, -1).ok).toBe(true);
  });
});

describe('la cuisine et les réserves', () => {
  it('le feu mène au plat du jour et à qui cuisine', () => {
    const r = faire(poserMeuble(base, { type: 'foyer', point: { x: o.x + 2, y: o.y + 2 }, angle: 0 }));
    const { id } = r.meubles.at(-1)!;
    const s = r.simulation!;
    const e = { ...r, simulation: { ...s, faits: [...(s.faits ?? []), { id, genre: 'meuble', type: 'foyer', x: o.x + 2, y: o.y + 2, qualite: 1 }], stocks: [...s.stocks, { id: 'feu-1', genre: 'foyer', objetId: id, x: o.x + 2, y: o.y + 2, contenu: { bois: 6 } }] } } as unknown as EtatJeu;
    const f = ficheDe(e, { meubleId: id })!;
    expect(f.lignes.map((l) => l.id)).toEqual(expect.arrayContaining(['cuisiner', 'plat', 'cuisinier', 'garnir']));
    expect(ficheDe(e, { cuisine: 'plat' })!.lignes.length).toBeGreaterThan(5);
    // Personne à sa solde : on ne peut nommer personne, et on dit quoi faire.
    expect(ficheDe(e, { cuisine: 'qui' })!.lignes).toMatchObject([{ id: 'chef-personne', choisie: true, detail: expect.stringMatching(/Engage/) }]);
  });
  it('la page Réserves connaît chaque lieu ; éteint, elle reste comme avant', () => {
    expect(lireRoyaume(eteint)!.garde).toBeNull();
    expect(lireRoyaume(base)!.garde!.lieux.length).toBeGreaterThan(0);
  });
});

it('il dort : le doigt tenu sur le lit parle du lit ; à côté, de lui', () => {
  const r = faire(poserMeuble(base, { type: 'lit_planches', point: { x: o.x + 2, y: o.y + 2 }, angle: 0 }));
  const { id } = r.meubles.at(-1)!;
  const s = r.simulation!;
  const couche = { x: o.x + 2, y: o.y + 2 };
  const e = { ...r, simulation: { ...s, chantiers: [], faits: [...(s.faits ?? []), { id, genre: 'meuble', type: 'lit_planches', ...couche, qualite: 1 }], personnes: s.personnes.map((p) => ({ ...p, ...couche, activite: { ...p.activite, genre: 'dormir' } })) } } as unknown as EtatJeu;
  const t = pays(e);
  t.s.changerOutil('agir');
  expect(t.s.recolte.sous(couche, 20)).toEqual({ meubleId: id });
  const debout = pays({ ...e, simulation: { ...e.simulation!, personnes: e.simulation!.personnes.map((p) => ({ ...p, activite: { ...p.activite, genre: 'attendre' } })) } } as unknown as EtatJeu);
  debout.s.changerOutil('agir');
  expect(debout.s.recolte.sous(couche, 20)).toEqual({ personneId: ID_JOUEUR });
});
