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
import { recolteDe } from '../../src/simulation/champs';
import type { Parcelle } from '../../src/simulation/contrat';
import { rationsDe } from '../../src/simulation/stocks';
import { bouches, enJours, moissonAvec, moissonDe, moissonSur, moissonType, pertesDe } from '../../src/jeu/interface/moissons';
import { champs } from '../../src/simulation';
import { periodesSeches } from '../../src/simulation/eau';
import { lireLigne } from '../../src/jeu/interface/construire/ligne';
import { modelesDe } from '../../src/jeu/interface/construire/modeles';
import { CHAMP } from '../../src/jeu/interface/construire/sections';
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
  const lignes = (t: Tel) => modelesDe(t.s, CHAMP.quoi);
  it('éteint, rien ne change : deux cultures', () => {
    const t = pays(eteint);
    t.s.choisirChamp();
    expect(lignes(t).map((m) => m.culture)).toEqual(['legumes', 'ble']);
    t.choisir('culture/ble');
    expect([t.s.outil, t.s.pinceau.travail, t.s.pinceau.culture]).toEqual(['terrain', 'champ', 'ble']);
  });
  it('la liste s’ouvre à chaque champ, les faciles d’abord', () => {
    const t = pays();
    t.s.choisirChamp();
    expect(t.s.construire.liste!.case!.id).toBe('champ');
    // Les douze cultures, puis le pré à foin.
    const l = lignes(t);
    expect(l).toHaveLength(13);
    expect(l.at(-1)!.cle).toBe('travail/pre');
    expect(l[0]!.cle).toBe('culture/raves');
    expect(l.find((m) => m.culture === 'ble')!.dispo).toMatchObject({ mot: expect.stringMatching(/plusieurs$/i), ton: 'manque' });
    expect(l.find((m) => m.culture === 'lin')!.acquis).toBe(true);
    t.choisir('culture/choux');
    expect([t.s.outil, t.s.pinceau.travail, t.s.pinceau.culture]).toEqual(['terrain', 'champ', 'choux']);
    expect([lireLigne(t.s)!.nom, contexte(t.s).actions.at(-1)!.libelle]).toEqual(['Choux', 'Semer']);
    expect(t.s.recolte.semer(cases().map((c) => ({ ...c, lieu: '' })), 'choux')).toBe(true);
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
    expect(demander).not.toHaveBeenCalled();
    expect(t.s.roulette.crans.find((c) => c.question)!.sous).toMatch(/perdrais/);
    expect(t.s.partie.etat.simulation!.parcelles[0]!.culture).toBe('pois');
    t.s.roulette.lancer('+oui');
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

describe('ce que donnera un champ', () => {
  const seme = (plus: Partial<Parcelle> = {}, culture: 'raves' | 'ble' | 'lin' = 'raves'): EtatJeu => {
    const e = faire(creerChamp(base, cases(), 'raves'));
    return { ...e, simulation: { ...e.simulation!, parcelles: e.simulation!.parcelles.map((p) => ({ ...p, culture, phase: 'pousse' as const, croissance: 0.5, sol: 1, ...plus })) } };
  };
  const la = (e: EtatJeu) => moissonDe(e, champs(e)[0]!)!;
  it('le compte et les jours sont ceux de la simulation', () => {
    const e = seme();
    const p = e.simulation!.parcelles[0]!;
    const jours = rationsDe(Object.fromEntries(recolteDe(p)), true);
    expect(la(e).prevision.jours).toBeCloseTo(jours, 6);
    expect(la(e).phrase).toBe(`Donnera environ 14 paniers de raves : ${enJours(jours)} de vivres pour toi.`);
  });
  it('se partage entre toutes les bouches, pas avec les gens de passage', () => {
    const e = seme();
    const [moi] = e.simulation!.personnes;
    const avec = (statut: 'solde' | 'libre'): EtatJeu => ({ ...e, simulation: { ...e.simulation!, personnes: [moi!, { ...moi!, id: 'x', statut }] } });
    expect([bouches(avec('solde')), bouches(avec('libre'))]).toEqual([2, 1]);
    expect(la(avec('solde')).prevision.jours).toBeCloseTo(la(e).prevision.jours / 2, 6);
    expect(la(avec('solde')).phrase).toMatch(/pour 2 bouches\.$/);
  });
  it('dit ce qui la réduit, sans accuser à tort', () => {
    const p = { soin: 1, sol: 1, herbes: 0 };
    expect(pertesDe(p)).toEqual([]);
    expect(pertesDe({ ...p, soin: 0.8, herbes: 0.9 })).toEqual([{ cause: 'mauvaises herbes', part: expect.closeTo(0.2) }]);
    expect(pertesDe({ ...p, soin: 0.8 })[0]!.cause).toBe('mauvaises herbes ou semis clair');
    expect(pertesDe({ ...p, soin: 0.94, pille: 1 })).toEqual([{ cause: 'oiseaux', part: expect.closeTo(0.06) }]);
    expect(la(seme({ soin: 0.8, herbes: 0.9 })).court).toMatch(/\(mauvaises herbes : −20 %\)\.$/);
  });
  it('ce qui ne se mange pas ne promet pas de vivres ; le gel, rien du tout', () => {
    expect(la(seme({}, 'lin')).phrase).toMatch(/coupons? de tissu\.$/);
    const e = seme({}, 'raves');
    expect(moissonDe(e, { ...champs(e)[0]!, perdu: true })).toBeNull();
  });
  it('le menu du champ, « Que semer ? » et « Changer » le montrent', () => {
    const e = seme();
    const t = pays(e);
    t.s.changerOutil('agir');
    t.s.recolte.derouler({ parcelleId: e.simulation!.parcelles[0]!.id }, o, { x: 200, y: 400 }, false);
    expect(t.s.roulette.dits).toContain(la(e).court.replace(/\.$/, ''));
    expect(ficheDe(e, { parcelleId: e.simulation!.parcelles[0]!.id })!.infos![0]!.texte).toBe(la(e).phrase);
    t.s.roulette.lancer('changer');
    const id = e.simulation!.parcelles[0]!.id;
    expect(t.s.roulette.tous.find((c) => c.id === 'semer-choux')!.sous).toMatch(`${Math.floor(moissonAvec(e, id, 'choux')!.jours + 0.05)} j de vivres`);
    expect(t.s.roulette.tous.find((c) => c.id === 'semer-lin')!.sous).toMatch(/pas de vivres|tisserand/i);
    // Une liste où l'on choisit montre tout, les plus difficiles sous un trait, et chaque chose sur deux lignes au plus.
    const { crans } = t.s.roulette;
    expect(crans.some((c) => c.id === '+reste')).toBe(false);
    expect(crans.filter((c) => c.culture)).toHaveLength(11);
    expect(crans.filter((c) => c.trait)).toHaveLength(1);
    expect(t.s.roulette.legende).toBe(true);
    expect(crans.filter((c) => c.pastille).map((c) => c.pastille)).toEqual(['Conseillé']);
    crans.forEach((c, i) => { if (c.culture) expect(t.s.roulette.haut(i), c.nom).toBe(44); });
    expect(ficheDe(base, { semer: null })!.lignes.find((l) => l.id === 'semer-raves')!.petit).toContain(`${Math.floor(moissonType(base, 'raves')!.jours + 0.05)} j de vivres`);
  });
  it('au pinceau, la même récolte que celle du champ une fois tracé', () => {
    const e = faire(creerChamp(base, cases(), 'raves'));
    expect(moissonSur(base, 'raves', cases())!.jours).toBeCloseTo(la(e).prevision.jours, 6);
  });
  it('des jours qui se lisent', () => expect([0.4, 1, 1.5, 2.2, 6.9].map(enJours)).toEqual(['moins d’un jour', '1 jour', '1 jour et demi', '2 jours', '6 jours']));
});

describe('un seul panneau à la fois', () => {
  it('le petit menu ferme « Ce que je fais », et inversement', () => {
    const e = faire(creerChamp(base, cases(), 'raves'));
    const t = pays(e);
    t.s.changerOutil('agir');
    t.s.montrerFile(true);
    t.s.recolte.derouler({ parcelleId: e.simulation!.parcelles[0]!.id }, o, { x: 200, y: 400 }, false);
    expect([t.s.roulette.ouverte, t.s.fileOuverte, t.s.panneau]).toEqual([true, false, true]);
    t.s.montrerFile(true);
    expect([t.s.roulette.ouverte, t.s.fileOuverte]).toEqual([false, true]);
  });
});
