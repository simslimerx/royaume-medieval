import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import { avecMarchand, creerExemple } from '../../src/jeu/interface/royaume/exemple';
import { sauvagesPres } from '../../src/modele/monde';
import { estAMoi } from '../../src/modele';
import * as S from '../../src/simulation';
import { telephone } from './outils';

let village: EtatJeu;
beforeAll(() => { village = creerExemple('village'); }, 120000);
beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

type Tel = ReturnType<typeof telephone>;
const etat = (t: Tel) => t.s.partie.etat;
const personne = (e: EtatJeu, id: string) => e.simulation!.personnes.find((p) => p.id === id)!;
const deplacer = (e: EtatJeu, id: string, dx: number): EtatJeu => ({ ...e, simulation: { ...e.simulation!, personnes: e.simulation!.personnes.map((p) => (p.id === id ? { ...p, x: p.x + dx, chemin: [] } : p)) } });
const heures = (t: Tel, n: number): void => { t.s.partie.vivre(S.avancer(etat(t), n)); t.s.avancer(0.6); };
/** La barre roulante de cette chose, comme après un appui long. */
const tenir = (t: Tel, c: Parameters<Tel['s']['recolte']['derouler']>[0]): void => { expect(t.s.recolte.derouler(c, { x: 0, y: 0 }, { x: 195, y: 500 }, false)).toBe(true); };
const devant = (e: EtatJeu, id: string): Tel => {
  const t = telephone(e);
  t.s.changerOutil('agir');
  tenir(t, { personneId: id });
  return t;
};
const lignes = (t: Tel) => t.s.recolte.lire()!.lignes;

describe('engager et commander, en Agir', () => {
  it('engage de loin : le personnage va d’abord lui parler', () => {
    const t = devant(deplacer(village, 'perrin', 30), 'perrin');
    t.s.recolte.faire('engager');
    expect(personne(etat(t), 'perrin').statut).toBe('libre');
    expect(lignes(t)[0]).toMatchObject({ id: 'engager', sorte: 'demandee', detail: 'Ton personnage va lui parler.' });
    for (let i = 0; i < 12 && personne(etat(t), 'perrin').statut === 'libre'; i++) heures(t, 0.5);
    expect(personne(etat(t), 'perrin').statut).toBe('solde');
  });

  it('montrer un travail : ce qu’on touche ensuite est pour lui, et le sol l’y envoie', () => {
    const t = devant(village, 'aubin');
    t.s.recolte.faire('montrer');
    expect(t.s.dictee.phrase()).toMatch(/Montre à Aubin/);
    const moi = personne(village, S.ID_JOUEUR);
    const arbre = sauvagesPres(village, { x0: moi.x - 60, y0: moi.y - 60, x1: moi.x + 60, y1: moi.y + 60 }, 0).find((s) => s.sorte === 'arbre' && estAMoi(village, s.x, s.y) && S.ordonner(village, 'aubin', { genre: 'abattre', sauvageId: s.id }).ok)!;
    tenir(t, { sauvageId: arbre.id });
    expect(t.s.recolte.lire()!.titre).toMatch(/, pour Aubin$/);
    const avant = personne(etat(t), S.ID_JOUEUR).ordres;
    t.s.recolte.faire('couper');
    expect(personne(etat(t), 'aubin').ordres.length).toBeGreaterThan(0);
    expect(personne(etat(t), S.ID_JOUEUR).ordres).toEqual(avant);
    expect(lignes(t).find((l) => l.id === 'couper')).toMatchObject({ sorte: 'demandee', bouton: 'Arrêter' });
    t.s.roulette.fermer();
    t.s.recolte.envoyer('aubin', { x: moi.x + 1, y: moi.y + 4 });
    expect(personne(etat(t), 'aubin').ordres[0]!.genre).toBe('aller');
    expect(t.s.revenir()).toBe(true);
    expect([t.s.dictee.enCours, t.s.outil]).toEqual([null, 'agir']);
  });

  it('trop loin, il n’entend pas : on peut aller le lui dire', () => {
    // Sans ordre qui l'attende : sinon le menu propose d'aller le lui dire, et non d'aller le voir.
    const libre: EtatJeu = { ...village, simulation: { ...village.simulation!, personnes: village.simulation!.personnes.map((p) => (p.id === 'aubin' ? { ...p, ordres: [] } : p)) } };
    const t = devant(deplacer(libre, 'aubin', 45), 'aubin');
    expect(lignes(t).find((l) => l.id === 'venir')).toMatchObject({ sorte: 'refusee', court: 'Trop loin' });
    const avant = personne(etat(t), 'aubin').ordres;
    t.s.recolte.faire('venir');
    expect(personne(etat(t), 'aubin').ordres).toEqual(avant);
    t.s.recolte.faire('aller-voir');
    expect(personne(etat(t), S.ID_JOUEUR).ordres[0]).toMatchObject({ genre: 'prevenir', personneId: 'aubin' });
  });

  it('une zone se peint au doigt, s’efface, et Annuler ne change rien', () => {
    const t = telephone(village);
    const moi = personne(village, S.ID_JOUEUR);
    let rendu: unknown = 'rien';
    t.s.dictee.choisirZone(['abattre'], undefined, (z) => { rendu = z; });
    Object.assign(t.s.camera.vue, { cx: moi.x, cy: moi.y, echelle: 6 });
    t.glisser([[moi.x, moi.y], [moi.x + 18, moi.y]]);
    const e = t.s.dictee.enCours;
    if (e?.genre !== 'zone' || !e.zone) throw new Error('rien de peint');
    const n = S.nombreDeCases(e.zone);
    expect(S.dansLaZone(e.zone, { x: moi.x + 9, y: moi.y })).toBe(true);
    expect(S.dansLaZone(e.zone, { x: moi.x + 9, y: moi.y + 6 })).toBe(false);
    expect(t.s.dictee.phrase().replace(/\s/g, ' ')).toMatch(new RegExp(`^${n} m² peints\\. (\\d+ choses? à y faire|Rien à y faire)`));
    // La gomme au milieu : deux morceaux, une seule zone.
    t.s.dictee.changerGomme(true);
    t.glisser([[moi.x + 9, moi.y - 1], [moi.x + 9, moi.y + 1]]);
    expect(S.dansLaZone(e.zone, { x: moi.x + 9, y: moi.y })).toBe(false);
    expect(S.nombreDeCases(e.zone)).toBeLessThan(n);
    const peinte = e.zone;
    t.s.dictee.valider();
    expect(rendu).toEqual(peinte);
    expect(etat(t)).toBe(t.s.partie.etat);
    t.s.dictee.choisirZone(['abattre'], peinte, (z) => { rendu = z; });
    expect(t.s.dictee.cases!.acceptees).toHaveLength(S.nombreDeCases(peinte));
    t.s.dictee.vider();
    expect(t.s.dictee.cases!.acceptees).toHaveLength(0);
    t.s.revenir();
    expect(rendu).toBeNull();
  });
});

describe('la carte des zones', () => {
  /** Quarante employés, chacun sa zone. */
  const quarante = (): typeof village => {
    const sim = village.simulation!;
    const modele = { ...personne(village, S.ID_JOUEUR), statut: 'solde' as const, ordres: [], contrat: { salaire: 0, payeJusqua: 1e9, depuis: 0, abrite: 1e9 } };
    const l = Array.from({ length: 40 }, (_, i) => ({ ...modele, id: `e${i}`, nom: i % 2 ? 'Aubin' : `Colin${i}`, consignes: [{ travaux: ['abattre' as const], zone: S.zonePeinte([{ x: 10 + i * 3, y: 20 }, { x: 11 + i * 3, y: 20 }])! }] }));
    return { ...village, simulation: { ...sim, personnes: [personne(village, S.ID_JOUEUR), ...l] } };
  };
  it('au départ personne ; on coche ceux que l’on veut voir, un ou plusieurs, puis tous', () => {
    const t = telephone(quarante());
    let ferme = false;
    t.s.dictee.voirLesZones(() => { ferme = true; });
    const d = t.s.dictee;
    expect([t.s.outil, d.employes.length, d.zonesDeTous!.length]).toEqual(['regarder', 40, 0]);
    d.cocher('e3');
    d.cocher('e7');
    expect(d.zonesDeTous!.map((z) => z.couleur)).toEqual([d.employes[3]!.couleur, d.employes[7]!.couleur]);
    d.cocher('e3');
    expect([...d.coches]).toEqual(['e7']);
    // Gardée tant que rien ne change : on la demande à chaque image.
    expect(d.zonesDeTous).toBe(d.zonesDeTous);
    d.cocher(null);
    expect(d.zonesDeTous).toHaveLength(40);
    d.cocher(null);
    expect(d.zonesDeTous).toHaveLength(0);
    // Quarante couleurs, et deux Aubin se distinguent par leur métier.
    expect(new Set(d.employes.map((g) => g.couleur)).size).toBe(40);
    expect(d.employes[1]!.nom).toMatch(/^Aubin, /);
    t.s.revenir();
    expect([ferme, d.zonesDeTous]).toEqual([true, null]);
  });
});

describe('le marchand et le babillard, en Agir', () => {
  it('« Aller le voir » mène devant l’étal, puis Commerce s’ouvre tout seul', () => {
    const t = telephone(deplacer(avecMarchand(village), 'exemple-marchand', 26));
    const ouverts: string[] = [];
    t.s.ouvrirRoyaume = (o) => void ouverts.push(o);
    t.s.changerOutil('agir');
    tenir(t, { personneId: 'exemple-marchand' });
    expect(lignes(t).map((l) => l.id)).toEqual(['marchand']);
    t.s.recolte.faire('marchand');
    expect([t.s.tiroir, ouverts]).toEqual([null, []]);
    for (let i = 0; i < 40 && !ouverts.length; i++) heures(t, 0.1);
    expect(ouverts).toEqual(['Commerce']);
    tenir(t, { personneId: 'exemple-marchand' });
    expect(lignes(t)[0]!.id).toBe('commerce');
  });

  it('annonce qui attend le joueur, une seule fois', () => {
    const t = telephone(village);
    t.s.avancer(0.6);
    t.s.avancer(0.6);
    expect(t.s.recolte.visiteur).toMatchObject({ personneId: 'perrin', texte: 'Perrin cherche du travail' });
    t.s.changerOutil('agir');
    t.s.recolte.recevoir('perrin');
    t.s.avancer(0.6);
    t.s.avancer(0.6);
    expect(t.s.recolte.visiteur).toBeNull();
  });

  it('la carte du babillard dit ses avis, et mène à l’écriture', () => {
    const t = telephone(village);
    const demandes: unknown[] = [];
    t.s.ouvrirRoyaume = (...x) => void demandes.push(x);
    t.s.changerOutil('agir');
    tenir(t, { exterieurId: 'exemple-babillard' });
    const f = t.s.recolte.lire()!;
    expect(f.infos!.map((i) => i.texte)).toEqual(['Couper du bois', 'Casser des rochers', 'Bâtir']);
    expect(f.infos![0]!.etat).toBe('Aubin');
    expect(f.lignes[0]!.id).toBe('afficher');
    t.s.recolte.faire('avis');
    expect(demandes).toEqual([['Gens', { ecran: 'avis', id: 'exemple-babillard' }]]);
    t.s.recolte.faire('afficher');
    expect(personne(etat(t), S.ID_JOUEUR).ordres.length).toBeGreaterThan(0);
  });
  it('« Détails » ouvre la bonne rubrique ; le messager n’en a pas', () => {
    const t = telephone(avecMarchand(village));
    const pages: unknown[] = [];
    t.s.ouvrirRoyaume = (...x) => void pages.push(x[0]);
    t.s.changerOutil('agir');
    for (const c of [{ personneId: 'aubin' }, { personneId: 'perrin' }, { personneId: 'exemple-marchand' }, { exterieurId: 'exemple-babillard' }]) {
      tenir(t, c);
      t.s.roulette.lancer('+details');
    }
    expect(pages).toEqual(['Gens', 'Gens', 'Commerce', 'Gens']);
    expect(t.s.tiroir).toBeNull();
  });
});
