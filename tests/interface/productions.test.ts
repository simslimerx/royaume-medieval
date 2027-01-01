import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import { coutExterieur, coutMeuble } from '../../src/economie';
import type { EtatJeu } from '../../src/jeu/contrat';
import { batiTout, engager } from '../../src/jeu/banc/ferme';
import { contexte } from '../../src/jeu/interface/actions';
import { dOuVient, lireAtelier } from '../../src/jeu/interface/atelier';
import { lireLigne } from '../../src/jeu/interface/construire/ligne';
import { detailDe, modelesDe } from '../../src/jeu/interface/construire/modeles';
import { sectionsDe } from '../../src/jeu/interface/construire/sections';
import { allumer } from '../../src/jeu/interface/morceaux';
import { sansCaravane } from '../../src/jeu/interface/royaume/exemple';
import { brancherCarte, carteDe, nouvellePartieCarte, poserExterieur } from '../../src/modele';
import { SANS_SABLE, avancer, commencer, lireRang, niveauObjet, paysSansSable } from '../../src/simulation';
import { telephone } from './outils';

/** Les productions du chapitre 6 dans le tiroir unique de Construire : où elles sont, à partir de quand, à quel prix ; et la vigne, du tracé à la terre. */
type Tel = ReturnType<typeof telephone>;
let o: { x: number; y: number };
let base: EtatJeu;
beforeAll(() => {
  vi.spyOn(performance, 'now').mockReturnValue(0);
  brancherCarte(generateur, climatPour);
  const r = commencer(nouvellePartieCarte({ taille: 'petite', graine: 7 }));
  if (!r.ok) throw new Error(r.raison);
  const e = allumer(sansCaravane(r.etat), true);
  o = { x: Math.floor(carteDe(e)!.depart.x) + 24, y: Math.floor(carteDe(e)!.depart.y) + 24 };
  const s = e.simulation!;
  base = { ...e, simulation: { ...s, stocks: s.stocks.map((x, i) => (i ? x : { ...x, contenu: { ...x.contenu, bois: 400, graines_plants: 200, pain: 300 } })) } };
}, 120000);
afterAll(() => void vi.restoreAllMocks());

const auNiveau = (niveau: number): EtatJeu => ({ ...base, simulation: { ...base.simulation!, richesse: { ...base.simulation!.richesse!, rang: Math.ceil(niveau / 5), niveau } as never } });
const pays = (e: EtatJeu = base): Tel => {
  const t = telephone(e);
  Object.assign(t.s.camera.vue, { cx: o.x + 3, cy: o.y + 3, echelle: 24 });
  return t;
};
/** Chaque chose, sa section, sa case, et le nom que lui donnent les niveaux. */
const PLACES: readonly (readonly [cle: string, section: string, case_: string, regle: string])[] = [
  ['meuble/table_couture', 'etablis', 'Table de couture', 'meuble/table_couture'], ['meuble/pupitre_copiste', 'etablis', 'Pupitre de copiste', 'meuble/pupitre_copiste'], ['meuble/etabli_orfevre', 'etablis', 'Établi d’orfèvre', 'meuble/etabli_orfevre'],
  ['meuble/tapis_noue', 'decorer', 'Tapis', 'meuble/tapis_noue'], ['meuble/bibliotheque', 'ranger', 'Armoire', 'meuble/bibliotheque'], ['meuble/coffret_etoiles', 'decorer', 'Objets', 'meuble/coffret_etoiles'],
  ['mobilier/four_verrier', 'ateliers', 'Fours', 'dehors/four_verrier'], ['mobilier/pressoir', 'ateliers', 'Pressoir', 'dehors/pressoir'], ['mobilier/petite_serre', 'champs', 'Serre', 'dehors/petite_serre'], ['mobilier/grande_serre', 'champs', 'Serre', 'dehors/grande_serre'],
  ['exterieur/rang_vigne', 'champs', 'Vigne', 'nature/rang_vigne'], ['ouverture/fenetre_croisillons', 'maison', 'Fenêtre', 'ouverture/fenetre_croisillons'], ['ouverture/vitrail', 'maison', 'Fenêtre', 'ouverture/vitrail'],
];
const trouver = (t: Tel, cle: string) => sectionsDe(t.s.partie.etat).flatMap((x) => x.cases.flatMap((c) => modelesDe(t.s, c.quoi).filter((m) => m.cle === cle).map((m) => ({ section: x.id, nom: c.nom, q: c.quoi, m }))));

describe('dans le tiroir de Construire', () => {
  it.each(PLACES)('%s : dans « %s », case « %s », une seule fois, caché tant que c’est trop haut', (cle, section, nom, regle) => {
    const niveau = niveauObjet(regle)!;
    expect(niveau).toBeGreaterThan(3);
    // On le voit et on le pose trois niveaux d'avance.
    // Une fenêtre à croisillons sert à vivre : elle est libre, et se montre toujours.
    if (cle !== 'ouverture/fenetre_croisillons') expect(trouver(pays(auNiveau(niveau - 4)), cle)).toEqual([]);
    const la = trouver(pays(auNiveau(niveau - 3)), cle);
    expect(la.map((x) => [x.section, x.nom])).toEqual([[section, nom]]);
    expect(la[0]!.m.acquis).toBeUndefined();
  });
  it('le riz se sème dans la case Champ', () => {
    const t = pays(auNiveau(20));
    expect(trouver(t, 'culture/riz').map((x) => [x.section, x.nom])).toEqual([['champs', 'Champ']]);
  });
  it('le prix sous la liste est celui de la recette, au mètre pour la vigne', () => {
    const t = pays(auNiveau(30));
    for (const [cle] of PLACES) {
      const [{ q, m }] = trouver(t, cle) as [ReturnType<typeof trouver>[number]];
      const d = detailDe(t.s, q, m);
      if (cle.startsWith('ouverture/')) continue;
      const id = cle.split('/')[1]!;
      const { materiaux } = cle.startsWith('meuble/') ? coutMeuble(id) : coutExterieur(id, 1);
      expect(Object.fromEntries(d.lignes.map((l) => [l.ressource, l.voulu])), cle).toEqual(materiaux);
    }
    // L'aire de dépôt aussi a changé de prix un jour : le tiroir dit celui d'aujourd'hui.
    const [a] = trouver(t, 'mobilier/aire_depot');
    expect(Object.fromEntries(detailDe(t.s, a!.q, a!.m).lignes.map((l) => [l.ressource, l.voulu]))).toEqual(coutExterieur('aire_depot', 1).materiaux);
    // La fenêtre en saillie prend une demi-mesure de teinture : le prix dit une demi-mesure.
    const [f] = trouver(t, 'ouverture/fenetre_saillie');
    expect(detailDe(t.s, f!.q, f!.m).lignes.find((l) => l.ressource === 'teinture')!.voulu).toBe(0.5);
    // Et la ligne du prix aussi, pendant qu'on la pose.
    t.s.prendre({ genre: 'ouverture', type: 'fenetre', style: 'fenetre_saillie' });
    expect(lireLigne(t.s)!.morceaux.find((x) => x.ressource === 'teinture')!.texte.replace(/\u00a0/g, ' ')).toMatch(/0,5$/);
    const [v] = trouver(t, 'exterieur/rang_vigne');
    expect(detailDe(t.s, v!.q, v!.m)).toMatchObject({ temps: 'Prix pour un mètre' });
  });
  it('chaque fenêtre dit si elle est vitrée, et compte son verre', () => {
    const t = pays(auNiveau(30));
    const l = sectionsDe(t.s.partie.etat).flatMap((x) => x.cases).find((c) => c.nom === 'Fenêtre')!;
    const dit = Object.fromEntries(modelesDe(t.s, l.quoi).map((m) => { const d = detailDe(t.s, l.quoi, m); return [m.entree!.id, [d.temps, d.lignes.some((x) => x.ressource === 'verre')]]; }));
    // Même quand personne ici ne saurait la faire.
    for (const m of modelesDe(t.s, l.quoi)) { const { note } = detailDe(t.s, l.quoi, m); if (note) expect(note).toMatch(/^(Vitrée|Sans vitre)\. /); }
    expect(dit).toEqual({
      volet_bois: ['Sans vitre', false], toile_ciree: ['Sans vitre', false], fenetre_croisillons: ['Vitrée : garde la chaleur', true], fenetre_losanges: ['Vitrée : garde la chaleur', true],
      fenetre_saillie: ['Vitrée : garde la chaleur', true], vitrail: ['Vitrée : garde la chaleur', true],
    });
  });
});

describe('un pays sans eau n’a pas de sable', () => {
  it('le tiroir, la fenêtre du four et « où en trouver » le disent ; ailleurs, plus un mot', () => {
    for (const [graine, sec] of [[10, true], [7, false]] as const) {
      const r = commencer(nouvellePartieCarte({ taille: 'petite', graine }));
      if (!r.ok) throw new Error(r.raison);
      const pose = allumer(sansCaravane(r.etat), true);
      const { x, y } = carteDe(pose)!.depart;
      const s = pose.simulation!;
      const p = poserExterieur({ ...pose, simulation: { ...s, richesse: { ...s.richesse!, rang: 6, niveau: 30 } as never } }, { type: 'four_verrier', point: { x: x + 24, y: y + 24 } });
      if (!p.ok) throw new Error(p.raison);
      const e = batiTout(p.etat);
      expect(paysSansSable(e)).toBe(sec);
      const [f] = trouver(pays(e), 'mobilier/four_verrier');
      expect((detailDe(pays(e).s, f!.q, f!.m).note ?? '').endsWith(SANS_SABLE)).toBe(sec);
      expect(lireAtelier(e, e.exterieurs.at(-1)!.id)!.note).toBe(sec ? 'Ce pays n’a pas de sable : pas de verre fait ici, achète-le au marchand.' : null);
      expect([dOuVient(e, 'sable'), dOuVient(e, 'verre')]).toEqual(sec ? ['Sable : ce pays n’en a pas, et personne n’en vend.', 'Verre : ce pays n’a pas de sable pour en faire, attends le marchand.'] : ['Sable : ramasse-en au bord de l’eau.', 'Verre : fonds du sable dans un four de verrier, ou attends le marchand.']);
    }
  }, 120000);
});

describe('la vigne', () => {
  const tracer = (t: Tel, points: [number, number][]): void => {
    t.s.placer({ genre: 'trace', type: 'rang_vigne', modele: 0 });
    for (const [x, y] of points) t.toucher(o.x + x, o.y + y);
  };
  const bouton = (t: Tel, id: string): void => { const a = contexte(t.s).actions.find((x) => x.id === id); if (!a) throw new Error(`pas de ${id} : ${contexte(t.s).actions.map((x) => x.id).join()}`); a.faire(); };
  const prix = (t: Tel): string[] => lireLigne(t.s)!.morceaux.map((m) => `${m.texte}${m.ressource ? ` ${m.ressource}` : ''}`.replace(/\u00a0/g, ' '));
  const heures = (t: Tel, n: number): void => { t.s.partie.reprendre(); t.s.partie.reglerVitesse(5); const h = (): number => (t.s.partie.etat.horloge.jour ?? 0) * 24 + t.s.partie.etat.horloge.heure; for (const debut = h(); h() - debut < n;) t.s.partie.avancer(1); };
  const plants = (t: Tel): number => t.s.partie.monde.simulation!.bilan.utilise.graines_plants ?? 0;
  const court = 'Pour presser : 18 m au moins, 19 m si tu vendanges seul';
  it('trop peu de mètres en tout (dix-huit avec un vigneron, dix-neuf seul) : la ligne du prix le dit avant « Bâtir », sans l’empêcher ; au-delà, plus un mot', () => {
    const t = pays(base);
    tracer(t, [[0, 0], [6, 0], [6, 5]]);
    expect(prix(t)).toContain(court);
    expect(lireLigne(t.s)!.dit!.replace(/\u00a0/g, ' ')).toMatch(/^Rang de vigne : 11 m, .+ : 22.*, .+ : 11.*\. Pour presser, il faut 16 paniers : plante au moins 18 mètres de vigne, 19 si tu vendanges seul\.$/);
    expect(contexte(t.s).actions.map((x) => x.id)).toContain('batir');
    // La souris qui passe allonge le trait : la phrase reste, sinon « Bâtir » changerait de place sous le clic.
    t.s.trace.survoler(t.s.camera.versEcran({ x: o.x - 4, y: o.y + 5 }));
    expect(prix(t)[0]).toBe('21 m');
    expect(prix(t)).toContain(court);
    // Seul, à dix-huit mètres tout juste, elle reste ; au dix-neuvième, elle s'en va.
    t.toucher(o.x - 1, o.y + 5);
    expect(prix(t)).toEqual(['18 m', '36 graines_plants', '18 bois', court]);
    t.toucher(o.x - 2, o.y + 5);
    expect(prix(t)).toEqual(['19 m', '38 graines_plants', '19 bois']);
    expect(lireLigne(t.s)!.dit).toBeUndefined();
    // Avec un vigneron parmi ses gens, dix-huit suffisent.
    const v = pays(engager(base, 'vigneron', { x: o.x, y: o.y + 8 }));
    tracer(v, [[0, 0], [6, 0], [6, 5], [0, 5]]);
    expect(prix(v)).toContain(court);
    v.toucher(o.x - 1, o.y + 5);
    expect(prix(v)).toEqual(['18 m', '36 graines_plants', '18 bois']);
  });
  /** Un rang de onze mètres, en deux traits, bâti puis planté. */
  const plantee = (e = base): Tel => {
    const t = pays(e);
    tracer(t, [[0, 0], [6, 0], [6, 5]]);
    expect(prix(t)).toEqual(['11 m', '22 graines_plants', '11 bois', court]);
    bouton(t, 'batir');
    t.s.changerOutil('agir');
    t.s.partie.vivre(avancer(t.s.partie.etat, 24 * 8));
    expect([plants(t), t.s.partie.etat.simulation!.chantiers.length]).toEqual([22, 0]);
    return t;
  };
  it('annulée puis refaite dans les six heures : c’est la même, et elle ne se paie pas deux fois', () => {
    const t = plantee();
    t.s.annuler();
    t.s.annuler();
    heures(t, 2);
    t.s.refaire();
    t.s.refaire();
    expect(t.s.partie.enTrace).toBe(false);
    heures(t, 48);
    expect([plants(t), t.s.partie.etat.simulation!.chantiers.length]).toEqual([22, 0]);
    expect(lireRang(t.s.partie.etat, t.s.partie.etat.traces[0]!.id)).not.toBeNull();
  }, 60000);
  it('arrachée pour de bon, Refaire la rend à bâtir, avec son prix : rien ne se replante ni ne se paie sans « Bâtir »', () => {
    const t = plantee();
    t.s.annuler();
    t.s.annuler();
    heures(t, 12);
    const sans = t.s.partie.monde;
    t.s.refaire();
    expect([t.s.partie.enTrace, t.s.construire.retouche, t.s.partie.monde.traces.length]).toEqual([true, 'rebatir', 0]);
    expect(t.s.message?.texte).toMatch(/touche Bâtir pour la replanter/);
    t.s.refaire();
    expect(prix(t)).toEqual(['11 m', '22 graines_plants', '11 bois', court]);
    expect(contexte(t.s).actions.map((a) => a.libelle)).toEqual(['Effacer le tracé', 'Bâtir']);
    heures(t, 48);
    expect(plants(t)).toBe(22);
    bouton(t, 'annuler-ouvrage');
    expect([t.s.partie.etat.traces, t.s.partie.enTrace]).toEqual([sans.traces, false]);
    t.s.refaire();
    expect([t.s.partie.enTrace, t.s.partie.etat.traces.length]).toEqual([true, 1]);
    bouton(t, 'batir');
    heures(t, 24 * 4);
    expect(plants(t)).toBe(44);
  }, 60000);
  /** Ce rang bâti, puis arraché depuis tant d'heures : ce qu'Annuler défera d'abord. */
  const arrachee = (n: number): Tel => {
    const t = plantee();
    const { etat } = t.s.partie;
    t.s.partie.valider({ ...etat, traces: [] });
    heures(t, n);
    return t;
  };
  it('arrachée, puis Annuler dans les six heures : la même, encore en terre, sans rien payer ni demander', () => {
    const t = arrachee(3);
    t.s.annuler();
    expect([t.s.partie.enTrace, t.s.partie.etat.traces.length]).toEqual([false, 1]);
    heures(t, 48);
    expect([plants(t), t.s.partie.etat.simulation!.chantiers.length]).toEqual([22, 0]);
  }, 60000);
  it.each([['en Agir', () => {}], ['un mur dans la main', (t: Tel) => t.s.prendreMur()]] as [string, (t: Tel) => void][])('arrachée depuis huit heures, Annuler (%s) la rend à bâtir, avec son prix et la phrase : rien ne se paie sans « Bâtir »', (_nom, tenir) => {
    const t = arrachee(8);
    tenir(t);
    const sans = t.s.partie.monde;
    t.s.annuler();
    expect([t.s.partie.enTrace, t.s.construire.retouche, t.s.partie.monde.traces.length, t.s.partie.etat.traces.length]).toEqual([true, 'rebatir', 0, 1]);
    expect(t.s.message?.texte).toBe('Cette vigne est arrachée depuis trop longtemps : touche Bâtir pour la replanter.');
    expect(prix(t)).toEqual(['11 m', '22 graines_plants', '11 bois', court]);
    expect(contexte(t.s).actions.map((x) => x.libelle)).toEqual(['Effacer le tracé', 'Bâtir']);
    heures(t, 48);
    expect([plants(t), t.s.partie.monde.simulation!.chantiers.length]).toEqual([22, 0]);
    // Effacé, puis rendu par Refaire : toujours un tracé.
    bouton(t, 'annuler-ouvrage');
    expect([t.s.partie.etat.traces, t.s.partie.enTrace]).toEqual([sans.traces, false]);
    t.s.refaire();
    expect([t.s.partie.enTrace, t.s.partie.etat.traces.length]).toEqual([true, 1]);
    bouton(t, 'batir');
    heures(t, 24 * 4);
    expect(plants(t)).toBe(44);
  }, 60000);
  it('Annuler encore, jusqu’au premier geste : on glisse d’étape en étape, on arrive au bout, et rien ne s’est replanté en route', () => {
    const t = arrachee(8);
    t.s.annuler();
    t.s.annuler();
    // Le rang s'était tracé en deux traits : le premier, seul, revient lui aussi en tracé, jamais en terre.
    expect([t.s.partie.enTrace, t.s.partie.etat.traces.length, t.s.partie.monde.traces.length, prix(t)[0]]).toEqual([true, 1, 0, '6 m']);
    for (let i = 0; i < 9 && t.s.partie.peutAnnuler; i++) { t.s.annuler(); expect(t.s.partie.monde.traces).toEqual([]); }
    expect([t.s.partie.peutAnnuler, t.s.partie.enTrace, t.s.partie.etat.traces.length]).toEqual([false, false, 0]);
    heures(t, 24);
    expect([plants(t), t.s.partie.monde.simulation!.chantiers.length]).toEqual([22, 0]);
  }, 60000);
  it('ce qui vient après elle dans Refaire se montre avec elle, et rien ne se commande avant « Bâtir »', () => {
    const t = plantee();
    t.s.placer({ genre: 'exterieur', type: 'chene', modele: 0 });
    t.batir(o.x - 4, o.y);
    t.s.changerOutil('agir');
    for (let i = 0; i < 3; i++) t.s.annuler();
    heures(t, 12);
    t.s.refaire();
    t.s.refaire();
    expect([t.s.partie.enTrace, t.s.partie.peutRefaire]).toEqual([true, true]);
    const sans = [t.s.partie.monde.traces.length, t.s.partie.monde.exterieurs.length];
    t.s.refaire();
    expect([t.s.partie.enTrace, t.s.partie.monde.traces.length, t.s.partie.monde.exterieurs.length]).toEqual([true, ...sans]);
    heures(t, 24);
    expect([plants(t), t.s.partie.monde.simulation!.chantiers.length]).toEqual([22, 0]);
    bouton(t, 'batir');
    expect([t.s.partie.etat.traces.length, t.s.partie.etat.exterieurs.at(-1)!.type]).toEqual([1, 'chene']);
  }, 60000);
  it('« Arracher » demande Oui ; retracée aussitôt au même endroit, elle ne coûte rien', () => {
    const t = plantee(auNiveau(20));
    t.s.ouvrirConstruire('champs');
    t.s.selection.choisir({ genre: 'trace', traceId: t.s.partie.etat.traces[0]!.id });
    const { actions } = contexte(t.s);
    expect(actions.map((a) => a.libelle)).toEqual(expect.arrayContaining(['Copier', 'Arracher']));
    expect(actions.map((a) => a.libelle)).not.toContain('Déplacer');
    bouton(t, 'supprimer');
    expect([t.s.partie.etat.traces.length, t.s.construire.question?.titre]).toEqual([1, 'Arracher cette vigne ?']);
    t.s.construire.repondre();
    expect(t.s.partie.etat.traces).toHaveLength(0);
    tracer(t, [[0, 0], [6, 0]]);
    expect(prix(t)).toEqual(['6 m', 'Encore en terre : rien à payer', court]);
    bouton(t, 'batir');
    heures(t, 48);
    expect(plants(t)).toBe(22);
  }, 60000);
});
