import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import type { EtatJeu } from '../../src/jeu/contrat';
import { listerCatalogue, entreesDe } from '../../src/catalogue/index';
import { coutCourt, devisDuMoment, cartePlan, etatCarte, planComplet, premiereMaison } from '../../src/jeu/interface/devis';
import { contexte } from '../../src/jeu/interface/actions';
import { ficheDe, jaugesDuJoueur } from '../../src/jeu/interface/fiches';
import { consigneSol } from '../../src/jeu/interface/outils/brosse';
import { DUREE_LONG, Gestes } from '../../src/jeu/interface/gestes';
import { debuts } from '../../src/jeu/interface/recolte';
import { sansCaravane } from '../../src/jeu/interface/royaume/exemple';
import { lireRoyaume } from '../../src/jeu/interface/royaume/donnees';
import { PLANS, boiteTerrain, brancherCarte, carteDe, changerSol, etatInitial, nouvellePartieCarte, planToutFait } from '../../src/modele';
import { devisMaison } from '../../src/economie';
import { ID_JOUEUR, avancer, chantierDe, champs, commencer, commencerRecolte, creerChamp, estFait, etapeMaison, gens, lettres, lireLettre, trouverOu, caravane } from '../../src/simulation';
import { telephone } from './outils';

let base: EtatJeu;
/** Le départ tel quel, avec la caravane. */
let avecElle: EtatJeu;
let depart: { x: number; y: number };
beforeAll(() => {
  brancherCarte(generateur, climatPour);
  const r = commencer(nouvellePartieCarte({ taille: 'petite', graine: 7 }));
  if (!r.ok) throw new Error(r.raison);
  avecElle = r.etat;
  base = sansCaravane(r.etat);
  depart = carteDe(base)!.depart;
});
beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

type Tel = ReturnType<typeof telephone>;
const etat = (t: Tel) => t.s.partie.etat;
const en = (dx: number, dy: number) => ({ x: depart.x + dx, y: depart.y + dy });
const autour = (t: Tel, p: { x: number; y: number }, echelle = 20): void => void Object.assign(t.s.camera.vue, { cx: p.x, cy: p.y, echelle });
const heures = (t: Tel, n: number): void => { t.s.partie.vivre(avancer(etat(t), n)); t.s.avancer(0.6); };
const riche = (e: EtatJeu): EtatJeu => ({ ...e, simulation: { ...e.simulation!, stocks: e.simulation!.stocks.map((s, i) => (i ? s : { ...s, contenu: { ...s.contenu, bois: 400, pierre: 200, paille: 400 } })) } });
const fiche = (t: Tel) => t.s.recolte.lire()!;
const ligne = (t: Tel, id: string) => fiche(t).lignes.find((l) => l.id === id)!;
/** Une hutte posée depuis Construire, puis retour en Agir. */
const avecHutte = (e = base): { t: Tel; id: string } => {
  const t = telephone(e);
  const p = en(14, 14);
  t.s.changerOnglet('jardin');
  t.s.prendre({ genre: 'exterieur', type: 'hutte_branches', modele: 0 });
  autour(t, p);
  t.toucher(p.x, p.y);
  t.s.terminer();
  t.s.changerOutil('agir');
  return { t, id: etat(t).exterieurs[0]!.id };
};

describe('le devis, avant de poser', () => {
  it('dit ce qu’il faut et ce qui manque, en main puis une fois posé', () => {
    const t = telephone(base);
    t.s.changerOnglet('jardin');
    t.s.prendre({ genre: 'exterieur', type: 'hutte_branches', modele: 0 });
    expect(devisDuMoment(t.s)).toMatchObject({ nom: 'Hutte de branches', lignes: [{ ressource: 'bois', voulu: 8, la: 43, manque: 0 }] });
    t.s.prendre({ genre: 'plan', plan: planToutFait('chaumiere_simple')! });
    const d = devisDuMoment(t.s)!;
    expect(d.lignes.find((l) => l.ressource === 'bois')).toMatchObject({ voulu: 90, manque: 47 });
    expect(d.raison).toBeUndefined();
    const { t: u, id } = avecHutte();
    u.s.changerOnglet('jardin');
    u.s.ouvrir(null);
    u.s.selection.choisir({ genre: 'exterieur', exterieurId: id });
    expect(devisDuMoment(u.s)?.nom).toBe('Hutte de branches');
  });
  it('le devis grandit avec le tracé, au doigt, et reste une fois la maison fermée', () => {
    const t = telephone(base);
    autour(t, en(14, 14));
    t.s.prendreMur();
    const coin = (x: number, y: number): void => t.toucher(en(x, y).x, en(x, y).y);
    coin(10, 10);
    expect(devisDuMoment(t.s)).toBeNull();
    coin(14, 10);
    // Un seul mur : ses matériaux ; ils grandissent avec le tracé.
    expect(devisDuMoment(t.s)).toMatchObject({ nom: 'Ces murs', lignes: [{ ressource: 'bois', voulu: 16 }, { ressource: 'pierre', voulu: 4 }] });
    coin(14, 13);
    coin(10, 13);
    const ouvert = devisDuMoment(t.s)!;
    expect(ouvert.nom).toMatch(/^Fermée ici, 12\s?m²$/);
    t.toucher(en(10, 10).x, en(10, 10).y);
    const ferme = devisDuMoment(t.s)!;
    expect(ferme.nom).toBe('Cette maison');
    // L'estimation d'avant la fermeture disait vrai.
    const paille = (d: typeof ferme) => d.lignes.find((l) => l.ressource === 'paille')!.voulu;
    expect(paille(ferme)).toBe(paille(ouvert));
    expect(ferme.duree).toMatch(/^environ \d+ jours de travail$/);
    expect(ferme.sources[0]).toMatch(/paille : .*du blé/);
  });
  it('sur les cartes : prix, possible ou non, et la raison en une phrase ; rien en Atelier', () => {
    const fiches = listerCatalogue().sections.flatMap(entreesDe);
    const de = (id: string) => fiches.find((e) => e.id === id)!;
    expect(coutCourt(de('paillasse'))).toBe('12 paille, 3 bois');
    expect(coutCourt(de('bois'))).toMatch(/le mètre$/);
    expect(etatCarte(base, de('paillasse'))).toEqual({ texte: 'Possible', ton: 'bon' });
    expect(etatCarte(base, de('lit_bois'))).toMatchObject({ texte: 'Il faut un menuisier', ton: 'manque', raison: expect.stringMatching(/\.$/) });
    const atelier = telephone();
    expect(atelier.s.vit).toBe(false);
    atelier.s.prendre({ genre: 'meuble', type: 'paillasse', modele: 0 });
    expect(devisDuMoment(atelier.s)).toBeNull();
    expect(etatInitial(1).simulation).toBeUndefined();
  });
});

describe('un chantier', () => {
  it('posé, il attend ; sa carte dit l’étape et les matériaux, et l’on y envoie le personnage', () => {
    const { t, id } = avecHutte();
    expect([t.s.outil, estFait(etat(t), id)]).toEqual(['agir', false]);
    const p = en(14, 14);
    t.toucher(p.x, p.y);
    expect(fiche(t)).toMatchObject({ titre: 'Hutte de branches en chantier', infos: [{ ressource: 'bois', etat: '0/8, en réserve', ton: 'attente' }] });
    expect(t.s.recolte.contours().length).toBe(1);
    t.s.recolte.faire('batir');
    expect(ligne(t, 'batir').sorte).toBe('demandee');
    t.s.recolte.faire('priorite');
    expect(chantierDe(etat(t), id)!.priorite).toBe(3);
    expect(t.s.partie.peutAnnuler).toBe(true);
    heures(t, 72);
    // Bâtie : sa carte de chantier devient celle d'un abri.
    expect(fiche(t).titre).toBe('Hutte de branches');
    expect(ligne(t, 'dormir').bouton).toBe('Dormir');
    t.s.recolte.faire('dormir');
    heures(t, 1);
    expect(gens(etat(t))[0]!.phrase).toMatch(/hutte|coucher/);
  });
  it('une maison monte en dix étapes ; fermée, on touche son chantier, pas son toit', () => {
    const t = telephone(riche(base));
    const p = en(24, 14);
    autour(t, p);
    t.s.changerOnglet('batir');
    t.s.prendre({ genre: 'plan', plan: planToutFait('chaumiere_simple')! });
    t.toucher(p.x, p.y);
    const { id } = etat(t).maisons[0]!;
    t.s.changerOutil('agir');
    t.s.toucherLong(t.px(p.x, p.y));
    expect(t.s.recolte.ouverte).toEqual({ maisonId: id });
    expect(t.s.roulette.crans.map((c) => c.id)).toEqual(['batir', 'priorite', 'abandonner', 'ici', '+modifier', '+details']);
    expect(fiche(t).avance!.texte).toMatch(/^Étape 1 sur 10 : piquets/);
    t.s.recolte.faire('priorite');
    for (let i = 0; i < 80 && etapeMaison(etat(t), id)!.numero < 5; i++) heures(t, 12);
    expect(fiche(t).avance!.texte).toMatch(/^Étape \d+ sur 10/);
    for (let i = 0; i < 80 && !etapeMaison(etat(t), id)!.finie; i++) heures(t, 12);
    t.s.roulette.fermer();
    // Finie : toucher la maison ouvre de nouveau son toit ; la tenir le propose aussi, avec Modifier.
    expect(etapeMaison(etat(t), id)!.finie).toBe(true);
    t.toucher(p.x, p.y);
    expect(t.s.toits.has(id)).toBe(true);
    t.s.basculerToitDe(id);
    t.s.toucherLong(t.px(p.x, p.y));
    expect(t.s.roulette.crans.map((c) => c.id)).toEqual(['pancarte', 'toit', 'ici', '+modifier']);
    t.s.roulette.lancer('+modifier');
    expect(t.s.outil).toBe('batir');
  }, 60000);
  it('juste après le tracé, toucher l’intérieur ouvre le chantier ; « Aller ici » l’y envoie', () => {
    const t = telephone(base);
    autour(t, en(14, 14));
    t.s.changerOutil('agir');
    t.s.prendreMur();
    for (const [x, y] of [[10, 10], [14, 10], [14, 13], [10, 13], [10, 10]] as const) t.toucher(en(x, y).x, en(x, y).y);
    t.s.trace.repondre(true);
    t.bati();
    t.s.changerOutil('agir');
    const { id } = etat(t).maisons[0]!;
    t.s.toits.add(id);
    t.toucher(en(12, 11.5).x, en(12, 11.5).y);
    expect([t.s.recolte.ouverte, t.s.promeneur.but()]).toEqual([{ maisonId: id }, null]);
    t.s.recolte.faire('ici');
    expect(Math.hypot(t.s.promeneur.but()!.x - en(12, 11.5).x, t.s.promeneur.but()!.y - en(12, 11.5).y)).toBeLessThan(1);
  });
  it('un plan montre son prix sur sa carte et en main, même pris depuis Regarder ; une porte aussi', () => {
    const t = telephone(base);
    expect(cartePlan(t.s, planToutFait('chaumiere_simple')!)).toMatchObject({ cout: expect.stringMatching(/120 paille, 90 bois, 18 pierre · environ \d+ jours de travail/), texte: 'Il manque 88 paille', ton: 'manque' });
    expect(cartePlan(telephone().s, planToutFait('chaumiere_simple')!)).toBeNull();
    t.s.prendre({ genre: 'plan', plan: planToutFait('chaumiere_simple')! });
    expect(t.s.outil).toBe('regarder');
    expect(devisDuMoment(t.s)?.nom).toBe('Chaumière d’une pièce');
    t.s.prendre({ genre: 'ouverture', type: 'porte', style: 'porte_planches' });
    expect(devisDuMoment(t.s)!.lignes.length).toBeGreaterThan(0);
  });
  it('le devis déduit ce qui est livré et bâti ; agrandir une maison finie ne demande que le supplément', () => {
    const t = telephone(riche(base));
    const p = en(24, 14);
    autour(t, p);
    t.s.changerOnglet('batir');
    t.s.prendre({ genre: 'plan', plan: { ...planToutFait('chaumiere_simple')!, meubles: [] } });
    t.toucher(p.x, p.y);
    const { id } = etat(t).maisons[0]!;
    const devis = () => { t.s.changerOnglet('batir'); t.s.selection.choisir({ genre: 'maison', maisonId: id }); return devisDuMoment(t.s); };
    expect(devis()!.lignes.every((l) => !l.apporte)).toBe(true);
    for (let i = 0; i < 40 && etapeMaison(etat(t), id)!.numero < 5; i++) heures(t, 12);
    const bois = devis()!.lignes.find((l) => l.ressource === 'bois')!;
    expect(bois.apporte).toBeGreaterThan(50);
    for (let i = 0; i < 80 && !etapeMaison(etat(t), id)!.finie; i++) heures(t, 12);
    expect(devis()).toBeNull();
  }, 60000);
  it('la première maison conseillée se pose, six jours seul ; bâtie, elle ne se déplace plus et dit pourquoi', () => {
    const t = telephone(riche(base));
    const { plan, phrase } = premiereMaison(etat(t))!;
    expect(phrase).toMatch(/3 mètres sur 3/);
    const p = en(24, 14);
    autour(t, p);
    t.s.changerOnglet('batir');
    t.s.prendre({ genre: 'plan', plan });
    expect(devisDuMoment(t.s)).toMatchObject({ nom: 'Ma première maison', duree: expect.stringMatching(/^environ [56] jours de travail$/) });
    t.toucher(p.x, p.y);
    const { id } = etat(t).maisons[0]!;
    const choisir = () => { t.s.changerOnglet('batir'); t.s.passerEnMaison(); t.s.selection.choisir({ genre: 'maison', maisonId: id }); t.s.nouvelleAction(); };
    choisir();
    // De simples piquets bougent encore.
    const x0 = etat(t).maisons[0]!.x;
    t.glisser([[p.x, p.y], [p.x + 2, p.y]]);
    expect(etat(t).maisons[0]!.x).toBeGreaterThan(x0 + 1);
    t.s.changerOutil('agir');
    for (let i = 0; i < 40 && !etapeMaison(etat(t), id)!.finie; i++) heures(t, 12);
    expect(etapeMaison(etat(t), id)!.finie).toBe(true);
    choisir();
    const avant = etat(t).maisons[0]!;
    t.glisser([[p.x + 2, p.y], [p.x + 4, p.y]]);
    expect(etat(t).maisons[0]).toBe(avant);
    expect(t.s.message?.texte).toMatch(/ne se déplace plus/);
    t.s.nouvelleAction();
    // Le petit menu ne propose que ce qui peut réussir : ni Déplacer, ni Tourner.
    const barre = contexte(t.s).actions;
    expect(barre.map((x) => x.libelle)).toEqual(['Murs', 'Sol', 'Toit', 'Volets', 'Agrandir', 'Copier', 'Plan', 'Démolir']);
    expect(barre.some((x) => x.id === 'tourner' || x.id === 'entiere')).toBe(false);
    expect(barre.find((x) => x.id === 'dupliquer')!.libelle).toBe('Copier');
  }, 60000);
  it('enlever une chose bâtie prévient qu’Annuler reste gratuit six heures', () => {
    const { t, id } = avecHutte();
    heures(t, 96);
    expect(estFait(etat(t), id)).toBe(true);
    t.s.changerOnglet('jardin');
    t.s.ouvrir(null);
    t.s.selection.choisir({ genre: 'exterieur', exterieurId: id });
    contexte(t.s).actions.find((a) => a.id === 'supprimer')!.faire();
    expect(t.s.message?.texte).toMatch(/six heures/);
  });
});

describe('vivre', () => {
  it('toucher le personnage montre ses jauges, et de quoi manger ou dormir', () => {
    const t = telephone(base);
    t.s.changerOutil('agir');
    const [g] = gens(etat(t));
    autour(t, g!);
    t.toucher(g!.x, g!.y);
    expect(t.s.recolte.ouverte).toEqual({ personneId: ID_JOUEUR });
    expect(fiche(t).jauges!.map((j) => j.nom).slice(-5)).toEqual(['Humeur', 'Repas', 'Fatigue', 'Chaleur', 'Santé']);
    expect(fiche(t).lignes.map((l) => l.id)).toEqual(['manger', 'dormir']);
    expect(ligne(t, 'dormir')).toMatchObject({ sorte: 'refusee', detail: 'Il n’a pas sommeil.' });
    heures(t, 9);
    t.s.recolte.faire('dormir');
    heures(t, 0.5);
    expect(gens(etat(t))[0]!.phrase).toMatch(/Dort|coucher/);
  });
  it('avant le jeu entier, ni jauges ni ordres de manger', () => {
    const r = commencerRecolte(nouvellePartieCarte({ taille: 'petite', graine: 7 }));
    if (!r.ok) throw new Error(r.raison);
    expect(jaugesDuJoueur(r.etat)).toEqual([]);
    expect(ficheDe(r.etat, { personneId: ID_JOUEUR })!.lignes).toEqual([]);
  });
  it('un foyer se garnit depuis sa carte', () => {
    const t = telephone(base);
    const p = en(17, 17);
    autour(t, p);
    t.s.changerOnglet('meubler');
    t.s.prendre({ genre: 'meuble', type: 'foyer', modele: 0 });
    t.toucher(p.x, p.y);
    t.s.terminer();
    t.s.changerOutil('agir');
    const { id } = etat(t).meubles[0]!;
    for (let i = 0; i < 20 && !estFait(etat(t), id); i++) heures(t, 12);
    t.toucher(p.x, p.y);
    expect(fiche(t).titre).toBe('Foyer');
    expect(ligne(t, 'garnir').sorte).toBe('proposee');
  });
  it('coche les premiers pas : posé, en chantier, puis fait', () => {
    const dits = (e: EtatJeu) => debuts(e)!.map((x) => (x.fait ? 'fait' : x.enCours ? 'en chantier' : 'à faire'));
    expect(dits(base)).toEqual(['à faire', 'à faire', 'à faire']);
    const { t } = avecHutte();
    expect(dits(etat(t))).toEqual(['en chantier', 'à faire', 'à faire']);
    heures(t, 96);
    expect(dits(etat(t))[0]).toBe('fait');
    // Passé le jour 20, il reste tant qu'il manque un toit, un feu, un lit ou de quoi manger.
    expect(debuts(avancer(base, 24 * 21))!.some((x) => x.id === 'feu' && !x.fait)).toBe(true);
    expect(debuts(etatInitial(1))).toBeNull();
  });
});

it('sans feu, l’alerte porte son bouton : un toucher met le foyer en main', () => {
  const t = telephone(base);
  t.s.changerOutil('agir');
  t.s.recolte.grave = { id: 'feu', niveau: 'grave', phrase: 'C’est l’hiver et ta maison n’a pas de feu : pose un foyer.', poser: { type: 'foyer', nom: 'Poser un foyer' } };
  expect(t.s.recolte.aPoser?.nom).toBe('Poser un foyer');
  t.s.prendreFoyer(t.s.recolte.aPoser!.type, t.s.recolte.aPoser!.maisonId);
  expect([t.s.outil, t.s.tiroir, t.s.main]).toMatchObject(['meubler', null, { genre: 'meuble', type: 'foyer' }]);
});

it('le doigt tenu sur quelqu’un qui marche le garde, même s’il a fait plus d’un mètre avant que l’appui soit long', () => {
  const messager = (e: EtatJeu, x: number, y: number): EtatJeu => ({ ...e, simulation: { ...e.simulation!, personnes: [e.simulation!.personnes[0]!, { ...e.simulation!.personnes[0]!, id: 'messager-1', nom: 'Le messager', statut: 'libre', vocation: 'copiste', x, y, chemin: [], visite: { lettreId: 'l', etape: 'aller', sortie: { x, y }, depuis: e.simulation!.pas } }] } });
  const p = en(14, 14);
  for (const pose of [true, false]) {
    const t = telephone(messager(base, p.x, p.y));
    t.s.changerOutil('agir');
    autour(t, p);
    const ecran = t.s.camera.versEcran(p);
    // Comme au doigt : posé, tenu, et l'appui long part de lui-même.
    const gestes = new Gestes(t.s, () => 0);
    if (pose) gestes.poser(1, ecran.x, ecran.y);
    t.s.partie.vivre(messager(etat(t), p.x + 1.5, p.y));
    if (pose) vi.advanceTimersByTime(DUREE_LONG + 10);
    else t.s.toucherLong(ecran);
    // Sans le doigt posé avant, il n'y a plus que le sol à cet endroit.
    expect(fiche(t).titre === 'Le messager').toBe(pose);
  }
});

describe('un pays d’avant', () => {
  it('garde tout, reçoit un répit, et l’annonce', () => {
    const r = commencerRecolte(nouvellePartieCarte({ taille: 'petite', graine: 7 }));
    if (!r.ok) throw new Error(r.raison);
    const e = avancer(r.etat, 72);
    const p = commencer(e);
    if (!p.ok) throw new Error(p.raison);
    expect(p.etat.simulation!.stocks.filter((s) => s.id !== 'k:caravane')).toEqual(e.simulation!.stocks);
    const t = telephone(p.etat);
    t.s.avancer(0.6);
    expect(t.s.message?.texte).toMatch(/^Tu as encore 10 jours pour t’installer/);
  });
  it('un plan sans modèle de fenêtre prend le volet de bois, jamais du verre par surprise', () => {
    const t = telephone(base);
    for (const p of PLANS) expect(planComplet(t.s, p).maison.ouvertures.every((o) => o.style || o.libre), p.id).toBe(true);
    const tour = planComplet(t.s, planToutFait('tour_octogonale')!);
    expect(tour.maison.ouvertures.filter((o) => o.type === 'fenetre').map((o) => o.style)).toEqual(['volet_bois', 'volet_bois']);
    expect(planComplet(telephone().s, planToutFait('tour_octogonale')!)).toBe(planToutFait('tour_octogonale'));
  });
});

describe('la caravane du départ', () => {
  it('le premier pas est de monter sa maison ; tout vient de la caravane, sans rien payer', () => {
    const t = telephone(avecElle);
    expect(debuts(etat(t))!.map((e) => [e.id, !!e.attend])).toEqual([['maison', false], ['lit', true], ['feu', false], ['champ', false]]);
    expect(t.s.partie.vide).toBe(true);
    t.s.prendreMaison();
    const d = devisDuMoment(t.s)!;
    expect(d.pieces!.map((p) => [p.id, p.depasse])).toEqual([['murs', false], ['plancher', false], ['toit', false], ['portes', false], ['fenetres', false]]);
    expect(d.pieces![0]!.texte).toMatch(/^14 sur 16\sm$/);
    const p = en(28, 28);
    autour(t, p);
    t.batir(p.x, p.y);
    expect(etat(t).maisons).toHaveLength(1);
    t.s.changerOutil('agir');
    for (let i = 0; i < 12 && !etapeMaison(etat(t), etat(t).maisons[0]!.id)!.finie; i++) heures(t, 12);
    expect(debuts(etat(t))![0]).toMatchObject({ id: 'maison', fait: true });
  }, 60000);
  it('en traçant, le compteur passe au rouge quand on dépasse, et le surplus se paie', () => {
    const t = telephone(avecElle);
    const c = caravane(avecElle)!;
    const loin = { x: c.x > en(20, 20).x ? 4 : 24, y: 6 };
    autour(t, en(loin.x + 5, loin.y + 5));
    t.s.changerOnglet('batir');
    t.s.materiaux = { mur: 'bois', sol: 'bois', toit: 'chaume' };
    t.s.prendreMur();
    const coin = (x: number, y: number): void => t.toucher(en(loin.x + x, loin.y + y).x, en(loin.x + x, loin.y + y).y);
    coin(0, 0);
    coin(9, 0);
    expect(devisDuMoment(t.s)).toMatchObject({ nom: 'Ces murs', lignes: [], pieces: [{ id: 'murs', depasse: false, texte: expect.stringMatching(/^9 sur 16/) }] });
    coin(9, 5);
    coin(0, 5);
    const d = devisDuMoment(t.s)!;
    expect(d.pieces!.find((p) => p.id === 'murs')).toMatchObject({ depasse: true });
    expect(d.lignes.find((l) => l.ressource === 'bois')!.voulu).toBeGreaterThan(5);
  });
  it('en Agir, elle dit ce qu’il reste, et donne le lit tout monté', () => {
    const t = telephone(avecElle);
    const c = caravane(avecElle)!;
    autour(t, c);
    t.s.changerOutil('agir');
    t.s.toucherLong(t.px(c.x, c.y));
    expect(t.s.roulette.crans.map((x) => x.id)).toEqual(['maison', 'lit', 'ici', '+modifier', '+details']);
    expect(fiche(t).infos!.map((i) => i.etat)[0]).toMatch(/^16\sm sur 16\sm$/);
    t.s.roulette.lancer('lit');
    expect(t.s.main).toMatchObject({ genre: 'meuble', type: 'lit_planches' });
    expect(devisDuMoment(t.s)).toMatchObject({ nom: 'Lit de ta caravane', lignes: [] });
  });
});

describe('un sol que l’on peut avoir', () => {
  /** Une maison de neuf mètres sur cinq, tracée au doigt. */
  const grande = (): Tel => {
    const t = telephone(avecElle);
    const c = caravane(avecElle)!;
    const [x, y] = [c.x > en(20, 20).x ? 4 : 24, 6];
    autour(t, en(x + 5, y + 5));
    t.s.changerOnglet('batir');
    t.s.materiaux = { mur: 'bois', toit: 'chaume' };
    t.s.prendreMur();
    for (const [a, b] of [[0, 0], [9, 0], [9, 5], [0, 5], [0, 0]] as const) t.toucher(en(x + a, y + b).x, en(x + a, y + b).y);
    return t;
  };
  const sols = (t: Tel) => Object.fromEntries(devisMaison(etat(t).maisons[0]!).postes.filter((p) => p.poste === 'sol').map((p) => [p.materiau, p.quantite]));
  it('au-delà du plancher de la caravane, le reste est en terre battue, et cela se dit ; tout l’être tient en un toucher', () => {
    const t = grande();
    expect(etat(t).maisons).toHaveLength(1);
    expect(sols(t).bois).toBeLessThanOrEqual(14.05);
    expect(sols(t).bois).toBeGreaterThan(10);
    expect(sols(t).terre_battue).toBeGreaterThan(25);
    const d = devisDuMoment(t.s)!;
    expect(d.lignes.some((l) => l.ressource === 'planches')).toBe(false);
    expect(d.sol).toMatchObject({ bloque: false, choix: ['tout'], phrase: expect.stringMatching(/le reste en terre battue/) });
    const pas = etat(t);
    t.s.changerPlancher('tout', d.sol!.maisonId!);
    expect(sols(t).bois).toBeUndefined();
    t.s.annuler();
    expect(etat(t).maisons).toEqual(pas.maisons);
  });
  it('un plancher plus grand que le lot dit quoi changer, avec les deux boutons', () => {
    const t = grande();
    const { id } = etat(t).maisons[0]!;
    t.s.terminer();
    const salle = etat(t).maisons[0]!.pieces[0]!.id;
    expect(t.s.appliquer(changerSol(etat(t), id, salle, 'bois'))).toBe(true);
    t.s.changerOutil('agir');
    heures(t, 1);
    const f = ficheDe(etat(t), { maisonId: id })!;
    expect(f.lignes.map((l) => l.id)).toEqual(expect.arrayContaining(['sol-reste', 'autre-sol-bois']));
    t.s.changerOnglet('batir');
    t.s.selection.choisir({ genre: 'maison', maisonId: id });
    expect(devisDuMoment(t.s)!.sol).toMatchObject({ maisonId: id, choix: ['reste', 'tout'], phrase: expect.stringMatching(/14\sm² dans ta caravane, sur 45/) });
    t.s.changerOutil('agir');
    t.s.recolte.derouler({ maisonId: id }, { x: 0, y: 0 }, { x: 195, y: 500 }, false);
    t.s.roulette.lancer('sol-reste');
    expect(sols(t).bois).toBeLessThanOrEqual(14.05);
    expect(ficheDe(etat(t), { maisonId: id })!.lignes.some((l) => l.id === 'sol-reste')).toBe(false);
    t.s.appliquer(changerSol(etat(t), id, salle, 'bois'));
    t.s.recolte.derouler({ maisonId: id }, { x: 0, y: 0 }, { x: 195, y: 500 }, false);
    t.s.roulette.lancer('autre-sol-bois');
    expect(Object.keys(sols(t))).toEqual(['terre_battue']);
  });
  it('un sol choisi par le joueur reste le sien : on le lui dit seulement', () => {
    const t = telephone(avecElle);
    const [x, y] = [caravane(avecElle)!.x > en(20, 20).x ? 4 : 24, 6];
    autour(t, en(x + 5, y + 5));
    t.s.changerOnglet('batir');
    t.s.materiaux = { mur: 'bois', sol: 'bois', toit: 'chaume' };
    t.s.prendreMur();
    for (const [a, b] of [[0, 0], [9, 0], [9, 5], [0, 5]] as const) t.toucher(en(x + a, y + b).x, en(x + a, y + b).y);
    expect(devisDuMoment(t.s)!.sol).toMatchObject({ choix: ['reste', 'tout'] });
    t.toucher(en(x, y).x, en(x, y).y);
    expect(sols(t)).toEqual({ bois: 45 });
  });
});

describe('ce que la caravane donne tout fait', () => {
  it('se lit sur les cartes du tiroir, et en main', () => {
    const e = (id: string) => listerCatalogue().sections.flatMap(entreesDe).find((x) => x.id === id)!;
    expect(etatCarte(avecElle, e('lit_planches'))).toEqual({ texte: 'Dans ta caravane : 1', ton: 'bon' });
    expect(etatCarte(avecElle, e('volet_bois')).texte).toBe('Dans ta caravane : 2');
    expect(coutCourt(e('lit_planches'), avecElle)).toBe('Déjà monté');
    expect(etatCarte(base, e('lit_planches')).texte).not.toMatch(/caravane/);
    const t = telephone(avecElle);
    t.s.changerOnglet('batir');
    t.s.prendre({ genre: 'ouverture', type: 'fenetre', style: 'volet_bois' });
    expect(devisDuMoment(t.s)).toMatchObject({ lignes: [], duree: 'déjà prête, dans ta caravane (2)' });
  });
  it('le lit posé quitte la main, et reste gratuit', () => {
    const t = telephone(avecElle);
    const p = en(28, 28);
    autour(t, p);
    t.s.prendreLit();
    // Rien n'est posé avant « Bâtir ».
    t.toucher(p.x, p.y);
    expect(etat(t).meubles).toHaveLength(0);
    t.s.batirIci();
    expect(etat(t).meubles).toHaveLength(1);
    expect(t.s.main).toBeNull();
    heures(t, 0.1);
    t.s.selection.choisir({ genre: 'meuble', meubleId: etat(t).meubles[0]!.id });
    expect(devisDuMoment(t.s)?.lignes ?? []).toEqual([]);
  });
  it('dès que la maison est couverte, on dit de poser le lit', () => {
    const t = telephone(avecElle);
    t.s.prendreMaison();
    const p = en(28, 28);
    autour(t, p);
    t.batir(p.x, p.y);
    t.s.changerOutil('agir');
    for (let i = 0; i < 12 && !etapeMaison(etat(t), etat(t).maisons[0]!.id)!.finie; i++) heures(t, 12);
    expect(debuts(etat(t))!.map((e) => e.id)).toEqual(['maison', 'lit', 'feu', 'champ']);
    const dits: string[] = [];
    for (let i = 0; i < 40; i++) { t.s.avancer(0.6); if (t.s.message) dits.push(t.s.message.texte); }
    expect(dits.some((x) => /pose ton lit/.test(x)), JSON.stringify([...new Set(dits)])).toBe(true);
    // Le toit ouvert, tenir le doigt sur le sol propose d'y aller ou de refermer.
    const { id } = etat(t).maisons[0]!;
    t.s.toits.add(id);
    const loin = [en(27, 27), en(29, 29), en(29, 27), en(27, 29)].find((q) => !t.s.recolte.sous(q, 0))!;
    expect(t.s.derouler(t.px(loin.x, loin.y))).toBe(true);
    expect(t.s.roulette.crans.map((c) => c.id)).toEqual(expect.arrayContaining(['toit', 'ici']));
  }, 60000);
});

describe('avant l’hiver, et l’ordre des travaux', () => {
  it('le devis prévient dès le tracé qu’une grande maison ne sera pas prête ; la petite, au printemps, ne dit rien', () => {
    const t = telephone(base);
    t.s.changerOnglet('batir');
    t.s.prendre({ genre: 'plan', plan: premiereMaison(base)!.plan });
    expect(devisDuMoment(t.s)!.hiver).toBeUndefined();
    const tard = telephone({ ...base, horloge: { ...base.horloge, jour: 25 } });
    tard.s.changerOnglet('batir');
    tard.s.prendre({ genre: 'plan', plan: planToutFait('chaumiere_simple')! });
    expect(devisDuMoment(tard.s)!.hiver).toMatch(/avant l’hiver/);
  });
  it('un champ peut passer devant les ordres déjà donnés', () => {
    const r = creerChamp(base, Array.from({ length: 30 }, (_, i) => ({ x: Math.floor(depart.x) + 10 + (i % 6), y: Math.floor(depart.y) + 22 + Math.floor(i / 6) })), 'legumes');
    if (!r.ok) throw new Error(r.raison);
    const t = telephone(r.etat);
    const id = etat(t).simulation!.parcelles[0]!.id;
    t.s.changerOutil('agir');
    const paille = trouverOu(base, 'paille')!;
    t.s.recolte.ouvrir(paille.cible);
    t.s.recolte.faire('faucher');
    t.s.recolte.ouvrir({ parcelleId: id });
    t.s.recolte.faire('devant');
    const ordres = etat(t).simulation!.personnes[0]!.ordres;
    expect(ordres.length).toBe(2);
    expect(ordres[0]!.cle).toMatch(new RegExp(`${id}$`));
    expect(fiche(t).lignes.map((l) => l.id)).not.toContain('devant');
  });
});

describe('herbes et sol', () => {
  it('une touffe se fauche pour la paille ; un appui long sur le pré montre ce qu’on y trouve', () => {
    const t = telephone(base);
    const paille = trouverOu(base, 'paille')!;
    expect(paille).toBeTruthy();
    autour(t, paille, 30);
    t.s.changerOutil('agir');
    if ('sauvageId' in paille.cible) t.toucher(paille.x, paille.y);
    else t.s.toucherLong(t.px(paille.x, paille.y));
    expect(fiche(t).lignes.map((l) => l.id)).toContain('faucher');
    t.s.recolte.faire('faucher');
    expect(ligne(t, 'faucher').sorte).toBe('demandee');
    t.s.ouvrir(null);
    // Un bout de sol nu, sans rien dessus : toucher y envoie, garder le doigt ouvre la carte.
    const nu = Array.from({ length: 300 }, (_, i) => en(3 + (i % 20) * 1.7, 3 + Math.floor(i / 20) * 2.2)).find((p) => t.s.recolte.sol(p) && !t.s.recolte.sous(p, 6))!;
    autour(t, nu, 30);
    t.toucher(nu.x, nu.y);
    // Il a de la paille à faucher : un simple toucher ne l'en détourne pas, et le jeu dit le geste.
    expect([t.s.tiroir, t.s.promeneur.but()]).toEqual([null, null]);
    expect(t.s.message?.texte).toMatch(/tiens le doigt sur le sol/);
    t.s.toucherLong(t.px(nu.x, nu.y));
    expect(fiche(t).lignes.at(-1)!.id).toBe('ici');
    t.s.recolte.faire('ici');
    expect(t.s.promeneur.but()).toBeTruthy();
    expect(t.s.recolte.contours().length).toBe(1);
  });
  it('un sol peint sur un champ dit combien il en recouvre', () => {
    const r = creerChamp(base, Array.from({ length: 60 }, (_, i) => ({ x: Math.floor(depart.x) + 10 + (i % 10), y: Math.floor(depart.y) + 22 + Math.floor(i / 10) })), 'legumes');
    if (!r.ok) throw new Error(r.raison);
    const t = telephone(r.etat);
    autour(t, en(15, 25));
    t.s.prendreSol('gravier');
    t.s.brosse.largeurSuivante();
    let dit = '';
    t.glisser([[en(8, 25).x, en(8, 25).y], [en(22, 25).x, en(22, 25).y]], () => { t.s.brosse.suivre(); dit = consigneSol(t.s.brosse); });
    expect(dit).toMatch(/recouvre \d+\sm² de champ/);
  });
});

describe('le champ', () => {
  const tracer = (): Tel => {
    const t = telephone(base);
    autour(t, en(20, 26), 14);
    t.s.prendreChamp('legumes');
    for (const y of [22, 25, 28]) t.glisser([[en(14, y).x, en(14, y).y], [en(24, y).x, en(24, y).y]]);
    return t;
  };
  it('se peint, dit ce qu’il nourrit, puis se valide sans pas d’annulation', () => {
    const t = tracer();
    expect(t.s.pinceau.apercu.possible).toBe(true);
    expect(t.s.pinceau.apercu.resume).toMatch(/m² · environ \d+ paniers de légumes · nourrit \d+\sjours · \d+\sgraines, tu en as 8/);
    expect(contexte(t.s).actions.map((a) => a.id)).toEqual(['annuler-ouvrage', 'largeur', 'gomme', 'valider-zone']);
    expect(t.s.affichage().zonePeinte).toBeUndefined();
    t.s.validerPinceau();
    expect(champs(etat(t)).map((c) => c.culture)).toEqual(['legumes']);
    expect(t.s.partie.peutAnnuler).toBe(false);
    // Semé : le tiroir revient, sur Champs.
    expect([t.s.outil, t.s.tiroir, t.s.construire.section]).toEqual(['jardin', 'construire', 'champs']);
  });
  it('hors de chez soi, on dit pourquoi', () => {
    const t = telephone(base);
    const b = boiteTerrain(base);
    autour(t, { x: b.x0 - 6, y: b.y0 + 6 });
    t.s.prendreChamp('ble');
    t.glisser([[b.x0 - 8, b.y0 + 5], [b.x0 - 3, b.y0 + 5]]);
    expect(t.s.pinceau.apercu).toMatchObject({ possible: false, raison: expect.stringMatching(/pas à toi/) });
  });
  it('des cases impossibles parmi les bonnes : combien, et pourquoi', () => {
    const t = telephone(base);
    const b = boiteTerrain(base);
    autour(t, { x: b.x0 + 2, y: b.y0 + 10 }, 14);
    t.s.prendreChamp('legumes');
    t.glisser([[b.x0 - 3, b.y0 + 10], [b.x0 + 6, b.y0 + 10]]);
    expect(t.s.pinceau.apercu.possible).toBe(true);
    expect(t.s.pinceau.apercu.resume).toMatch(/m² impossibles : .*pas à toi/);
  });
  it('trop tard dans l’année : dit au tracé, puis proposé sans avoir à toucher le champ', () => {
    let e = avancer(base, 24 * 18);
    e = { ...e, simulation: { ...e.simulation!, personnes: e.simulation!.personnes.map((p) => ({ ...p, ordres: [] })) } };
    const t = telephone(e);
    autour(t, en(20, 26), 14);
    t.s.prendreChamp('ble');
    for (const y of [22, 25]) t.glisser([[en(14, y).x, en(14, y).y], [en(24, y).x, en(24, y).y]]);
    expect(t.s.pinceau.apercu.resume).toMatch(/Trop tard/);
    t.s.validerPinceau();
    expect(t.s.message?.texte).toMatch(/Trop tard/);
    t.s.changerOutil('regarder');
    t.s.avancer(0.6);
    expect(t.s.recolte.tard?.phrase).toMatch(/Trop tard/);
    t.s.recolte.repondreTard(true);
    expect([t.s.recolte.tard, etat(t).simulation!.personnes[0]!.ordres.length]).toEqual([null, 1]);
  });
  it('en automne, le tracé dit qu’on ne sème plus avant le printemps', () => {
    const t = telephone(avancer(base, 24 * 30));
    autour(t, en(20, 26), 14);
    t.s.prendreChamp('legumes');
    t.glisser([[en(14, 24).x, en(14, 24).y], [en(24, 24).x, en(24, 24).y]]);
    expect(t.s.pinceau.apercu.resume).toMatch(/printemps/);
  });
  it('touché en Agir, il dit où il en est et ce qu’on peut y faire', { timeout: 20000 }, () => {
    const t = tracer();
    t.s.validerPinceau();
    t.s.changerOutil('agir');
    const p = en(19, 25);
    t.toucher(p.x + 0.5, p.y + 0.5);
    expect(fiche(t)).toMatchObject({ titre: 'Champ de légumes', avance: { texte: 'À bêcher' } });
    expect(fiche(t).lignes.map((l) => l.id)).toEqual(['champ', 'culture', 'supprimer', 'pancarte']);
    t.s.recolte.faire('champ');
    expect(ligne(t, 'champ').sorte).toBe('demandee');
    for (let i = 0; i < 20 && champs(etat(t))[0]!.phase !== 'pousse'; i++) heures(t, 12);
    expect(fiche(t).avance!.texte).toMatch(/^Mûr dans \d+ jours environ$/);
    expect(lireRoyaume(etat(t))!.champs.poussent[0]!.detail).toMatch(/^Mûr dans/);
  });
});

describe('la lettre et le bon', () => {
  const avecBon = (): EtatJeu => { let e = base; for (let i = 0; i < 10 && !lettres(e).length; i++) e = avancer(e, 12); return e; };
  it('s’annonce, se lit une fois, et le bon paie la terre ; annuler le rend', () => {
    const e = avecBon();
    const t = telephone(e);
    t.s.avancer(0.6);
    expect(t.s.recolte.lettre).toBe(lettres(e)[0]!.id);
    t.s.partie.vivre(lireLettre(etat(t), t.s.recolte.lettre!));
    t.s.avancer(0.6);
    expect(t.s.recolte.lettre).toBeNull();
    const avant = etat(t).simulation!;
    expect(avant.terrainOffert).toBe(400);
    const b = boiteTerrain(etat(t));
    autour(t, { x: b.x1, y: b.y0 + 20 }, 14);
    t.s.changerOutil('terrain');
    t.s.pinceau.choisirTravail('agrandir');
    t.glisser([[b.x1 - 1, b.y0 + 20], [b.x1 + 8, b.y0 + 20]]);
    expect(t.s.pinceau.apercu.resume).toMatch(/avec ton bon, il en reste/);
    t.s.validerPinceau();
    const apres = etat(t).simulation!;
    expect([apres.terrainOffert < 400, apres.pieces]).toEqual([true, avant.pieces]);
    t.s.annuler();
    expect(etat(t).simulation!.terrainOffert).toBe(400);
    t.s.refaire();
    expect(etat(t).simulation!.terrainOffert).toBe(apres.terrainOffert);
  });
  it('à cent pièces ou plus, un terrain se confirme ; en dessous, tout de suite ; repeindre efface la question', () => {
    const e = avecBon();
    const t = telephone({ ...e, simulation: { ...e.simulation!, terrainOffert: 0, pieces: 5000 } });
    const pieces = () => etat(t).simulation!.pieces;
    const b = boiteTerrain(etat(t));
    autour(t, { x: b.x1, y: b.y0 + 20 }, 14);
    t.s.changerOutil('terrain');
    t.s.pinceau.choisirTravail('agrandir');
    t.s.pinceau.largeur = 1;
    t.glisser([[b.x1 - 1, b.y0 + 20], [b.x1 + 2, b.y0 + 20]]);
    t.s.validerPinceau();
    expect(t.s.lireAchat()).toBeNull();
    expect(pieces()).toBeLessThan(5000);
    const reste = pieces();
    t.s.pinceau.largeur = 7;
    t.glisser([[b.x1 - 1, b.y0 + 10], [b.x1 + 9, b.y0 + 10]]);
    t.glisser([[b.x1 + 5, b.y0 + 10], [b.x1 + 5, b.y0 + 30]]);
    t.s.validerPinceau();
    expect(t.s.lireAchat()).toEqual({ titre: 'Acheter ce terrain ?', texte: expect.stringMatching(/^Pour [\d\s]+ pièces$/) });
    expect(pieces()).toBe(reste);
    t.glisser([[b.x1 + 5, b.y0 + 30], [b.x1 + 5, b.y0 + 32]]);
    expect(t.s.lireAchat(), 'la zone a changé').toBeNull();
    t.s.repondreAchat(true);
    expect(pieces()).toBe(reste);
    t.s.validerPinceau();
    t.s.validerPinceau();
    expect(t.s.lireAchat(), 'redemander la retire').toBeNull();
    t.s.validerPinceau();
    t.s.repondreAchat(true);
    expect(pieces()).toBeLessThan(reste - 99);
    expect(t.s.pinceau.vide).toBe(true);
    t.s.annuler();
    expect(pieces(), 'Annuler rend les pièces').toBe(reste);
  });
});
