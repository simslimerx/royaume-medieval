import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import { OUVRIERS_ET_MARCHAND } from '../../src/jeu/interface/ajouts';
import { contexte } from '../../src/jeu/interface/actions';
import { avecMarchand, creerExemple } from '../../src/jeu/interface/royaume/exemple';
import { marqueDe } from '../../src/rendu/chantiers';
import { peindreBabillard } from '../../src/jeu/interface/tiroirs/contenus';
import { sauvagesPres } from '../../src/modele/monde';
import { estAMoi } from '../../src/modele';
import { catalogue, entrees } from '../../src/jeu/interface/tiroirs/contenus';
import { ONGLETS_ROYAUME } from '../../src/jeu/interface/royaume/page';
import { lireRoyaume } from '../../src/jeu/interface/royaume/donnees';
import { alertes } from '../../src/jeu/interface/lectures';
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
const devant = (e: EtatJeu, id: string): Tel => {
  const t = telephone(e);
  t.s.changerOutil('agir');
  t.s.recolte.ouvrir({ personneId: id });
  return t;
};
const lignes = (t: Tel) => t.s.recolte.lire()!.lignes;

describe.skipIf(!OUVRIERS_ET_MARCHAND)('engager et commander, en Agir', () => {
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
    t.s.recolte.ouvrir({ sauvageId: arbre.id });
    expect(t.s.recolte.lire()!.titre).toMatch(/, pour Aubin$/);
    const avant = personne(etat(t), S.ID_JOUEUR).ordres;
    t.s.recolte.faire('couper');
    expect(personne(etat(t), 'aubin').ordres.length).toBeGreaterThan(0);
    expect(personne(etat(t), S.ID_JOUEUR).ordres).toEqual(avant);
    expect(lignes(t).find((l) => l.id === 'couper')).toMatchObject({ sorte: 'demandee', bouton: 'Arrêter' });
    t.s.ouvrir(null);
    t.s.recolte.envoyer('aubin', { x: moi.x + 1, y: moi.y + 4 });
    expect(personne(etat(t), 'aubin').ordres[0]!.genre).toBe('aller');
    expect(t.s.revenir()).toBe(true);
    expect([t.s.dictee.enCours, t.s.outil]).toEqual([null, 'agir']);
  });

  it('trop loin, il n’entend pas : on peut aller le lui dire', () => {
    const t = devant(deplacer(village, 'aubin', 45), 'aubin');
    t.s.recolte.faire('venir');
    expect(t.s.message!.texte).toMatch(/n’entend pas/);
    expect(lignes(t)[0]!.id).toBe('prevenir');
    t.s.recolte.faire('prevenir');
    expect(personne(etat(t), S.ID_JOUEUR).ordres[0]).toMatchObject({ genre: 'prevenir', personneId: 'aubin' });
  });

  it('un coin se choisit au doigt, du milieu vers le bord ; Annuler ne change rien', () => {
    const t = telephone(village);
    const moi = personne(village, S.ID_JOUEUR);
    let rendu: unknown = 'rien';
    t.s.dictee.choisirZone(['abattre'], undefined, (z) => { rendu = z; });
    Object.assign(t.s.camera.vue, { cx: moi.x, cy: moi.y, echelle: 6 });
    t.glisser([[moi.x, moi.y], [moi.x + 18, moi.y]]);
    const e = t.s.dictee.enCours;
    expect(e?.genre === 'zone' && Math.round(e.zone!.rayon)).toBe(18);
    expect(t.s.dictee.phrase()).toMatch(/^18 mètres à la ronde\. (\d+ choses? à y faire|Rien à y faire)/);
    t.s.dictee.valider();
    expect(rendu).toMatchObject({ rayon: expect.closeTo(18, 0) });
    expect(etat(t)).toBe(t.s.partie.etat);
    t.s.dictee.choisirZone(['abattre'], undefined, (z) => { rendu = z; });
    t.s.revenir();
    expect(rendu).toBeNull();
  });
});

describe.skipIf(!OUVRIERS_ET_MARCHAND)('le marchand et le babillard, en Agir', () => {
  it('« Aller le voir » mène devant l’étal, puis Commerce s’ouvre tout seul', () => {
    const t = telephone(deplacer(avecMarchand(village), 'exemple-marchand', 26));
    const ouverts: string[] = [];
    t.s.ouvrirRoyaume = (o) => void ouverts.push(o);
    t.s.changerOutil('agir');
    t.s.recolte.ouvrir({ personneId: 'exemple-marchand' });
    expect(lignes(t).map((l) => l.id)).toEqual(['marchand']);
    t.s.recolte.faire('marchand');
    expect([t.s.tiroir, ouverts]).toEqual([null, []]);
    for (let i = 0; i < 40 && !ouverts.length; i++) heures(t, 0.1);
    expect(ouverts).toEqual(['Commerce']);
    t.s.recolte.ouvrir({ personneId: 'exemple-marchand' });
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
    t.s.recolte.ouvrir({ exterieurId: 'exemple-babillard' });
    const f = t.s.recolte.lire()!;
    expect(f.infos!.map((i) => i.texte)).toEqual(['Couper du bois', 'Casser des rochers', 'Bâtir']);
    expect(f.infos![0]!.etat).toBe('Aubin');
    expect(f.lignes[0]!.id).toBe('afficher');
    t.s.recolte.faire('avis');
    expect(demandes).toEqual([['Gens', { ecran: 'avis', id: 'exemple-babillard' }]]);
    t.s.recolte.faire('afficher');
    expect(personne(etat(t), S.ID_JOUEUR).ordres.length).toBeGreaterThan(0);
  });

  it('sa couleur se change, et s’annule', () => {
    const e = peindreBabillard(village, 'exemple-babillard', '#4c7f4a');
    expect(marqueDe(e.exterieurs.find((x) => x.id === 'exemple-babillard')!.graine)).toBe('#4c7f4a');
    expect(S.estFait(e, 'exemple-babillard')).toBe(true);
    const t = telephone(village);
    t.s.changerOnglet('jardin');
    t.s.selection.choisir({ genre: 'exterieur', exterieurId: 'exemple-babillard' });
    expect(contexte(t.s).actions.map((a) => a.id)).toContain('teinte');
  });
});

describe.skipIf(OUVRIERS_ET_MARCHAND)('en attente : rien n’en paraît au joueur', () => {
  it('ni carte, ni annonce, ni onglet, ni objet à poser, ni passant', () => {
    const e = avecMarchand(village);
    const t = telephone(e);
    t.s.changerOutil('agir');
    for (const c of [{ personneId: 'perrin' }, { personneId: 'exemple-marchand' }]) {
      t.s.recolte.ouvrir(c);
      expect(t.s.recolte.lire()).toBeNull();
    }
    for (let i = 0; i < 4; i++) t.s.avancer(0.6);
    expect(t.s.recolte.visiteur).toBeNull();
    expect(alertes(e).filter((a) => /journalier|marchand|babillard|cherche du travail/i.test(`${a.id} ${a.phrase}`))).toEqual([]);
    expect(ONGLETS_ROYAUME).not.toContain('Commerce');
    expect([...entrees, ...catalogue.sections.flatMap((s) => s.groupes.flatMap((g) => g.entrees))].some((x) => x.id === 'babillard')).toBe(false);
    expect(lireRoyaume(e)!.passants).toEqual([]);
  });
});
