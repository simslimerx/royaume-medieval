import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import { batiTout } from '../../src/jeu/banc/ferme';
import type { EtatJeu } from '../../src/jeu/contrat';
import { contexte } from '../../src/jeu/interface/actions';
import { allumer } from '../../src/jeu/interface/morceaux';
import { lireBande, lireRoyaume } from '../../src/jeu/interface/royaume/donnees';
import { sansCaravane } from '../../src/jeu/interface/royaume/exemple';
import { boiteTerrain, brancherCarte, carteDe, nouvellePartieCarte, poserExterieur, supprimerExterieur, surfaceTerrain } from '../../src/modele';
import { ID_JOUEUR, acheterTerrain, alertes, avancer, commencer, lireRang, ordonner, reglerImportance } from '../../src/simulation';
import { remedier } from '../../src/jeu/interface/vivres';
import { lireInstantane } from '../../src/jeu/interface/magasin';
import { telephone } from './outils';

/**
 * Tout ce que l'on peut lancer pendant qu'un tracé attend « Bâtir ». Une partie jumelle fait la même chose sans rien tracer : pièces, réserves, terre,
 * ouvrages et chantiers doivent être les mêmes des deux côtés, tout de suite, après « Annuler » et « Refaire » dix fois, puis deux jours plus tard.
 */
type Tel = ReturnType<typeof telephone>;
let o: { x: number; y: number };
let base: EtatJeu;
let avecCaravane: EtatJeu;
/** La même partie, avec un rang de vigne en terre. */
let avecVigne: EtatJeu;
/** Le bord de ma terre, à l'est. */
let bord: { x: number; y: number };
beforeAll(() => {
  vi.spyOn(performance, 'now').mockReturnValue(0);
  brancherCarte(generateur, climatPour);
  const r = commencer(nouvellePartieCarte({ taille: 'petite', graine: 7 }));
  if (!r.ok) throw new Error(r.raison);
  base = preparer(allumer(sansCaravane(r.etat), true));
  avecCaravane = preparer(allumer(r.etat, true));
  avecVigne = planter(base);
  const b = boiteTerrain(base);
  bord = { x: b.x1, y: b.y0 + 20 };
}, 120000);
/** De quoi bâtir, une maison et un chêne finis, 5000 pièces et pas de bon. */
function preparer(e: EtatJeu): EtatJeu {
  o = { x: Math.floor(carteDe(e)!.depart.x) + 24, y: Math.floor(carteDe(e)!.depart.y) + 24 };
  const s = e.simulation!;
  const t = telephone({ ...e, simulation: { ...s, ouvrages: { bouts: [], sols: [] }, terrainOffert: 0, pieces: 5000, stocks: s.stocks.map((x, i) => (i ? x : { ...x, contenu: { ...x.contenu, bois: 400, pierre: 300, paille: 400, clous: 200, planches: 200, argile: 200, graines_plants: 200, pain: 300 } })) } });
  voir(t, o);
  t.murs([[o.x, o.y], [o.x + 5, o.y], [o.x + 5, o.y + 4], [o.x, o.y + 4], [o.x, o.y]]);
  t.s.trace.repondre(true);
  t.bati();
  t.s.placer({ genre: 'exterieur', type: 'chene', modele: 0 });
  t.batir(o.x - 4, o.y);
  t.bati();
  const fini = avancer(t.s.partie.etat, 24 * 12);
  expect(fini.simulation!.chantiers).toHaveLength(0);
  // Le bon de la lettre est arrivé entre-temps : ici, la terre se paie.
  return { ...fini, horloge: { ...fini.horloge, vitesse: 1 }, simulation: { ...fini.simulation!, terrainOffert: 0, pieces: 5000 } };
}
afterAll(() => void vi.restoreAllMocks());
/** Six mètres de vigne, plantés pour de bon. */
function planter(e: EtatJeu): EtatJeu {
  const t = telephone(e);
  vigne(t, [[-14, 0], [-8, 0]]);
  const fini = avancer(t.s.partie.etat, 24 * 6);
  expect(fini.simulation!.chantiers).toHaveLength(0);
  expect(lireRang(fini, fini.traces[0]!.id)).not.toBeNull();
  // Au niveau 20 : à celui de la partie neuve, un rang ne se copie pas.
  const s = fini.simulation!;
  return { ...fini, horloge: { ...fini.horloge, vitesse: 1 }, simulation: { ...s, terrainOffert: 0, pieces: 5000, richesse: { ...s.richesse!, rang: 4, niveau: 20 } as typeof s.richesse } };
}
function vigne(t: Tel, points: [number, number][]): void {
  t.s.placer({ genre: 'trace', type: 'rang_vigne', modele: 0 });
  voir(t, { x: o.x - 14, y: o.y });
  for (const [x, y] of points) t.toucher(o.x + x, o.y + y);
  bouton(t, 'batir');
}

const voir = (t: Tel, p: { x: number; y: number }, echelle = 24): void => void Object.assign(t.s.camera.vue, { cx: p.x + 3, cy: p.y + 3, echelle });
/** La partie telle qu'elle vit, sans le tracé : ce que garderait la page si on la fermait là. */
const monde = (t: Tel): EtatJeu => {
  const { partie } = JSON.parse(t.s.partie.instantane()) as { partie: string };
  const { compteur: _c, ...e } = JSON.parse(partie) as EtatJeu;
  return e as EtatJeu;
};
/** La même, relue comme à l'ouverture du jeu. */
const relue = (t: Tel): EtatJeu => lireInstantane(t.s.partie.instantane())!.etat;
const tracer = (t: Tel): void => {
  voir(t, o);
  t.s.ouvrirConstruire('maison');
  t.murs([[o.x, o.y + 8], [o.x + 5, o.y + 8], [o.x + 5, o.y + 12]]);
  t.s.tiroir = null;
  expect(t.s.partie.enTrace).toBe(true);
};
const deuxJours = (t: Tel): void => {
  t.s.partie.reglerVitesse(5);
  const h = (): number => (t.s.partie.etat.horloge.jour ?? 0) * 24 + t.s.partie.etat.horloge.heure;
  for (const debut = h(); h() - debut < 48;) t.s.partie.avancer(1);
};
const bouton = (t: Tel, id: string): void => {
  const a = contexte(t.s).actions.find((x) => x.id === id);
  if (!a) throw new Error(`pas de bouton ${id} : ${contexte(t.s).actions.map((x) => x.id).join()}`);
  a.faire();
};
const peindre = (t: Tel, travail: 'creuser' | 'agrandir', largeur: number, loin: number): void => {
  voir(t, bord, 14);
  t.s.prendreTerre(travail);
  t.s.tiroir = null;
  t.s.pinceau.largeur = largeur;
  t.glisser([[bord.x - 3, bord.y], [bord.x + loin, bord.y]]);
};
const laMaison = (t: Tel): void => { t.s.changerOutil('batir'); t.s.selection.choisir({ genre: 'maison', maisonId: t.s.partie.etat.maisons[0]!.id }); };
const chene = (t: Tel): { genre: 'exterieur'; exterieurId: string } => ({ genre: 'exterieur', exterieurId: t.s.partie.etat.exterieurs.at(-1)!.id });

const leRang = (t: Tel): void => { t.s.ouvrirConstruire('clotures'); voir(t, { x: o.x - 14, y: o.y }); t.s.selection.choisir({ genre: 'trace', traceId: t.s.partie.etat.traces[0]!.id }); };
const fenetres = (t: Tel): (string | undefined)[] => t.s.partie.etat.maisons[0]!.ouvertures.filter((x) => x.type === 'fenetre').map((x) => x.style);

/** `fait` : pour de bon, avec ou sans tracé. `refuse` : pas tant qu'un tracé attend. `payees` : les pièces doivent baisser. */
const COMMANDES: [string, 'fait' | 'refuse', (t: Tel) => void, 'payees'?][] = [
  ['Creuser à cheval, Acheter, Oui', 'fait', (t) => { peindre(t, 'creuser', 5, 12); bouton(t, 'acheter-creuser'); expect(t.s.lireAchat()).not.toBeNull(); t.s.repondreAchat(true); }, 'payees'],
  ['Creuser à cheval, Acheter sous cent pièces', 'fait', (t) => { peindre(t, 'creuser', 1, 3); bouton(t, 'acheter-creuser'); expect(t.s.lireAchat()).toBeNull(); }, 'payees'],
  ['Acheter du terrain, Oui', 'fait', (t) => { peindre(t, 'agrandir', 5, 12); bouton(t, 'valider-zone'); t.s.repondreAchat(true); }, 'payees'],
  ['Acheter, puis Creuser', 'fait', (t) => { peindre(t, 'creuser', 1, 3); bouton(t, 'acheter-creuser'); bouton(t, 'valider-zone'); }, 'payees'],
  ['Acheter, puis Retour', 'fait', (t) => { peindre(t, 'creuser', 1, 3); bouton(t, 'acheter-creuser'); bouton(t, 'annuler-ouvrage'); }, 'payees'],
  ['un achat venu d’une page', 'refuse', (t) => { const r = acheterTerrain(t.s.partie.etat, [{ x: bord.x, y: bord.y }]); expect(r.ok).toBe(true); t.s.appliquer(r); }],
  ['un ordre venu de la carte', 'refuse', (t) => { t.s.recolte.appliquer(ordonner(t.s.partie.etat, ID_JOUEUR, { genre: 'aller', vers: { x: o.x + 10, y: o.y } })); }],
  ['un ordre venu de Royaume', 'fait', (t) => { expect(t.s.partie.ordonner((e) => ordonner(e, ID_JOUEUR, { genre: 'aller', vers: { x: o.x + 10, y: o.y } })).ok).toBe(true); }],
  ['une priorité venue de Royaume', 'fait', (t) => { t.s.partie.ordonner((e) => reglerImportance(e, 'batir' as never, 3)); }],
  ['une réponse sur un parchemin', 'fait', (t) => { t.s.repondre((e) => ({ ok: true as const, etat: { ...e, simulation: { ...e.simulation!, pieces: e.simulation!.pieces - 40 } } })); }, 'payees'],
  ['semer un champ', 'fait', (t) => { t.s.prendreChamp('legumes'); voir(t, o); t.glisser([[o.x + 10, o.y + 10], [o.x + 16, o.y + 10]]); t.s.validerPinceau(); }],
  ['poser un arbre', 'fait', (t) => { t.s.placer({ genre: 'exterieur', type: 'chene', modele: 0 }); t.batir(o.x - 4, o.y + 5); bouton(t, 'terminer'); }],
  ['poser un meuble', 'fait', (t) => { t.s.placer({ genre: 'meuble', type: 'lit_bois', modele: 0 }); t.batir(o.x + 2, o.y + 2); bouton(t, 'terminer'); }],
  ...['table_couture', 'pupitre_copiste', 'etabli_orfevre', 'tapis_noue', 'coffret_etoiles'].map((type): [string, 'fait', (t: Tel) => void] => [`poser : ${type}`, 'fait', (t) => { const n = t.s.partie.etat.meubles.length; t.s.placer({ genre: 'meuble', type, modele: 0 }); t.batir(o.x + 2.5, o.y + 2); expect(t.s.partie.etat.meubles).toHaveLength(n + 1); bouton(t, 'terminer'); }]),
  ...['four_verrier', 'pressoir', 'petite_serre', 'grande_serre'].map((type): [string, 'fait', (t: Tel) => void] => [`poser : ${type}`, 'fait', (t) => { const n = t.s.partie.etat.exterieurs.length; t.s.placer({ genre: 'exterieur', type, modele: 0 }); t.batir(o.x - 10, o.y - 10); expect(t.s.partie.etat.exterieurs).toHaveLength(n + 1); bouton(t, 'terminer'); }]),
  ['percer une fenêtre vitrée', 'fait', (t) => { t.s.placer({ genre: 'ouverture', type: 'fenetre', style: 'fenetre_croisillons' }); t.batir(o.x + 2.5, o.y); expect(fenetres(t)).toEqual(['fenetre_croisillons']); bouton(t, 'terminer'); }],
  ['vitrer une fenêtre', 'fait', (t) => {
    t.s.placer({ genre: 'ouverture', type: 'fenetre', style: 'volet_bois' });
    t.batir(o.x + 2.5, o.y);
    bouton(t, 'terminer');
    const m = t.s.partie.etat.maisons[0]!;
    t.s.selection.choisir({ genre: 'ouverture', maisonId: m.id, ouvertureId: m.ouvertures.find((x) => x.type === 'fenetre')!.id });
    bouton(t, 'modele');
    t.choisir('ouverture/fenetre_croisillons');
    expect(fenetres(t)).toEqual(['fenetre_croisillons']);
  }],
  ['semer du riz', 'fait', (t) => { t.s.prendreChamp('riz'); voir(t, o); t.glisser([[o.x + 10, o.y + 10], [o.x + 16, o.y + 10]]); t.s.validerPinceau(); expect(t.s.partie.etat.simulation!.parcelles.map((p) => p.culture)).toContain('riz'); }],
  ['planter une vigne', 'fait', (t) => { vigne(t, [[-14, 0], [-8, 0]]); expect(t.s.partie.etat.traces).toHaveLength(1); }],
  ['poser une pancarte', 'fait', (t) => { t.s.placer({ genre: 'exterieur', type: 'panneau', modele: 0 }); t.batir(o.x - 4, o.y + 5); t.s.finirEcriture(true); }],
  ['Copier un arbre', 'fait', (t) => { t.s.ouvrirConstruire('arbres'); t.s.selection.choisir(chene(t)); bouton(t, 'dupliquer'); t.batir(o.x - 4, o.y + 5); }],
  ['Déplacer un arbre', 'fait', (t) => { t.s.ouvrirConstruire('arbres'); t.s.selection.choisir(chene(t)); bouton(t, 'entiere'); voir(t, o); t.glisser([[o.x - 4, o.y], [o.x - 4, o.y + 4]]); bouton(t, 'batir'); }],
  ['Enlever un arbre', 'fait', (t) => { t.s.ouvrirConstruire('arbres'); t.s.selection.choisir(chene(t)); bouton(t, 'supprimer'); }],
  ['Démolir une maison, Oui', 'fait', (t) => { laMaison(t); bouton(t, 'supprimer'); t.s.construire.repondre(); }],
  ['un réglage venu d’une page', 'refuse', (t) => { t.s.tiroir = 'menu'; const { etat } = t.s.partie; t.s.appliquer({ ok: true, etat: { ...etat, maisons: etat.maisons.map((m) => ({ ...m })) } }); t.s.tiroir = null; }],
  ['une zone commune, puis Retour', 'fait', (t) => { t.s.familles.tracerCommun(true); t.s.familles.annulerTrace(); }],
  ['changer l’heure', 'fait', (t) => t.s.partie.reglerHeure(15)],
  ['mettre en pause, relancer', 'fait', (t) => { t.s.partie.basculerPause(); t.s.partie.basculerPause(); }],
  ['coller une partie', 'fait', (t) => t.s.partie.reprendreCopie({ etat: { ...base, exterieurs: base.exterieurs.slice(1) }, plans: null })],
];
const DE_LA_VIGNE: typeof COMMANDES = [
  ['planter un second rang', 'fait', (t) => { vigne(t, [[-14, 3], [-8, 3]]); expect(t.s.partie.etat.traces).toHaveLength(2); }],
  ['Copier un rang', 'fait', (t) => { leRang(t); bouton(t, 'dupliquer'); t.batir(o.x - 11, o.y + 3); expect(t.s.partie.etat.traces).toHaveLength(2); }],
  ['Arracher un rang, Oui', 'fait', (t) => { leRang(t); bouton(t, 'supprimer'); expect(t.s.partie.etat.traces).toHaveLength(1); t.s.construire.repondre(); expect(t.s.partie.etat.traces).toHaveLength(0); }],
];
const laCaravane = (t: Tel): void => { const id = t.s.partie.etat.simulation!.caravane!.objetId!; const e = t.s.partie.etat.exterieurs.find((x) => x.id === id)!; t.s.ouvrirConstruire('ateliers'); voir(t, e); t.s.selection.choisir({ genre: 'exterieur', exterieurId: id }); };
const DE_LA_CARAVANE: typeof COMMANDES = [
  ['son lit', 'fait', (t) => { t.s.prendreLit(); t.batir(o.x + 2, o.y + 2); expect(t.s.partie.etat.meubles).toHaveLength(1); }],
  ['le plan de sa maison', 'fait', (t) => { t.s.prendreMaison(); voir(t, o); t.batir(o.x + 14, o.y + 4); expect(t.s.partie.etat.maisons).toHaveLength(2); }],
  ['la déplacer', 'fait', (t) => { laCaravane(t); bouton(t, 'entiere'); const e = t.s.partie.etat.exterieurs.find((x) => x.id === t.s.partie.etat.simulation!.caravane!.objetId)!; t.glisser([[e.x, e.y], [e.x + 3, e.y + 4]]); bouton(t, 'batir'); }],
  ['l’enlever', 'fait', (t) => { laCaravane(t); bouton(t, 'supprimer'); }],
];

describe('pendant qu’un tracé attend « Bâtir »', () => {
  const essai = (depart: () => EtatJeu) => (_nom: string, sort: string, faire: (t: Tel) => void, payees?: 'payees'): void => {
    const t = telephone(depart());
    tracer(t);
    // La jumelle ne trace rien ; les choses y reçoivent les mêmes noms.
    const jumelle = telephone({ ...depart(), compteur: t.s.partie.etat.compteur! });
    const pareil = (quand: string): void => expect(monde(t), quand).toEqual(monde(jumelle));
    voir(jumelle, o);
    const avant = monde(t).simulation!.pieces;
    jumelle.s.ouvrirConstruire('maison');
    jumelle.s.tiroir = null;
    faire(t);
    if (sort === 'refuse') {
      expect(t.s.message?.texte).toMatch(/Bâtir, ou Effacer/);
      expect(t.s.partie.enTrace).toBe(true);
    } else faire(jumelle);
    pareil('après la commande');
    expect(monde(t).simulation!.pieces < avant).toBe(payees === 'payees');
    if (t.s.main) t.s.construire.renoncer();
    if (jumelle.s.main) jumelle.s.construire.renoncer();
    for (const x of [t, jumelle]) if (x.s.outil === 'terrain') x.s.changerOutil('batir');
    for (let i = 0; i < 10; i++) {
      for (const geste of ['annuler', 'refaire'] as const) {
        t.s[geste]();
        jumelle.s[geste]();
        pareil(`${geste}, ${i + 1}`);
      }
    }
    for (const x of [t, jumelle]) { x.s.changerOutil('batir'); x.s.partie.reprendre(); }
    expect(t.s.partie.enTrace).toBe(false);
    for (const x of [t, jumelle]) deuxJours(x);
    pareil('deux jours plus tard');
  };
  it.each(COMMANDES)('%s (%s) : rien de créé, rien de perdu', essai(() => base), 60000);
  it.each(DE_LA_VIGNE)('une vigne en terre, %s (%s) : rien de créé, rien de perdu', essai(() => avecVigne), 60000);
  it.each(DE_LA_CARAVANE)('la caravane, %s (%s) : rien de créé, rien de perdu', essai(() => avecCaravane), 60000);
});

describe('ce qui presse, pendant qu’un tracé attend', () => {
  const [presse, ...autres] = [
    ['Boire', (t: Tel) => { t.s.sansTrace(() => { if (t.s.recolte.appliquer(remedier(t.s.partie.etat, { genre: 'boire', nom: 'Boire' } as never))) t.s.avis('Boire d’abord.'); }); }],
    ['Rentrer', (t: Tel) => { t.s.sansTrace(() => { if (t.s.recolte.appliquer(remedier(t.s.partie.etat, { genre: 'rentrer', nom: 'Rentrer' } as never))) t.s.avis('Il rentre manger.'); }); }],
    ['Creuser', (t: Tel) => { t.s.sansTrace(() => { if (t.s.recolte.appliquer(remedier(t.s.partie.etat, { genre: 'puits', nom: 'Creuser' } as never))) t.s.avis('Le puits est tracé.'); }); }],
    ['une annonce', (t: Tel) => { t.s.recolte.offre = { cle: 'x', texte: '', bouton: '', dit: 'C’est dit.', ordre: (e) => ordonner(e, ID_JOUEUR, { genre: 'aller', vers: { x: o.x + 10, y: o.y } }) }; t.s.recolte.repondreOffre(true); }],
  ] as const;
  it.each([presse!, ...autres])('%s passe : le tracé s’en va d’abord, on le dit, et la partie est celle d’un jeu sans tracé', (_nom, faire) => {
    const t = telephone(base);
    tracer(t);
    const jumelle = telephone({ ...base, compteur: t.s.partie.etat.compteur! });
    const avant = monde(t).simulation;
    for (const x of [t, jumelle]) faire(x);
    expect(monde(t).simulation).not.toEqual(avant);
    expect(monde(t)).toEqual(monde(jumelle));
    expect(t.s.partie.enTrace).toBe(false);
    expect(t.s.message?.texte).toMatch(/^.+\. Ton tracé n’était pas bâti : il est retiré\. Rouvre Construire, puis Refaire/);
    expect(jumelle.s.message?.texte).not.toMatch(/tracé n’était/);
    t.s.ouvrirConstruire('maison');
    t.s.refaire();
    expect(t.s.partie.enTrace).toBe(true);
  });
  it('Poser un foyer : il est en main, le tracé est retiré', () => {
    const t = telephone(base);
    tracer(t);
    t.s.sansTrace(() => t.s.prendreFoyer());
    expect([t.s.partie.enTrace, t.s.main?.genre, !!t.s.placement]).toEqual([false, 'meuble', true]);
    expect(t.s.message?.texte).toMatch(/il est retiré/);
  });
});

describe('ce que l’on lit pendant un tracé', () => {
  it.each([['maison', null], ['muret', 'muret']] as const)('%s : ni un travail en cours dans Royaume, ni une ligne de la file, ni une alerte', (_nom, hauteur) => {
    const t = telephone(base);
    voir(t, o);
    const [avant, bande, dites] = [lireRoyaume(base), lireBande(base), alertes(base)];
    t.s.ouvrirConstruire('maison');
    t.s.hauteur = hauteur;
    t.murs([[o.x, o.y + 8], [o.x + 5, o.y + 8], [o.x + 5, o.y + 12], [o.x, o.y + 12], [o.x, o.y + 8]]);
    expect(lireRoyaume(t.s.partie.etat)!.ouvrages).not.toEqual(avant!.ouvrages);
    const { monde: m } = t.s.partie;
    expect(lireRoyaume(m)).toEqual(avant);
    expect(lireBande(m)).toEqual(bande);
    expect(alertes(m)).toEqual(dites);
    t.s.avancer(2);
    expect(t.s.recolte.travaux).toEqual([]);
  });
  it('« Bâtir » touché, la bulle ne dit plus de le toucher', () => {
    const t = telephone(base);
    voir(t, o);
    t.s.ouvrirConstruire('maison');
    t.murs([[o.x, o.y + 8], [o.x + 5, o.y + 8], [o.x + 5, o.y + 12], [o.x, o.y + 12], [o.x, o.y + 8]]);
    expect(t.s.message?.texte).toMatch(/touche Bâtir/);
    if (t.s.trace.questions.length) t.s.trace.repondre(false);
    t.s.construire.terminer();
    expect(t.s.message?.texte ?? '').not.toMatch(/Bâtir/);
  });
});

describe('« Refaire » un tracé retiré', () => {
  const retirer: [string, (t: Tel) => void][] = [['« Effacer le tracé »', (t) => bouton(t, 'annuler-ouvrage')], ['le retour du téléphone', (t) => void t.s.revenir()], ['aller en Agir', (t) => t.s.changerOutil('agir')], ['Annuler, coin par coin, puis Retour', (t) => { while (t.s.partie.enTrace) t.s.annuler(); t.s.construire.renoncer(); }]];
  it.each(retirer)('par %s : il revient à bâtir, et rien n’est commandé en deux jours', (_nom, retire) => {
    const t = telephone(base);
    const temoin = monde(t);
    tracer(t);
    const trace = t.s.partie.etat.enceintes;
    for (let i = 0; i < 10; i++) {
      retire(t);
      expect([t.s.partie.enTrace, monde(t).enceintes ?? []]).toEqual([false, temoin.enceintes ?? []]);
      while (t.s.partie.refaitUnTrace) t.s.refaire();
      expect(t.s.partie.etat.enceintes).toEqual(trace);
      // Le même mur en main, et les deux mêmes boutons.
      expect([t.s.partie.enTrace, t.s.main?.genre, ...contexte(t.s).actions.map((a) => a.libelle)]).toEqual([true, 'mur', 'Effacer le tracé', 'Bâtir']);
    }
    const jumelle = telephone(base);
    for (const x of [t, jumelle]) { x.s.partie.reprendre(); deuxJours(x); }
    expect(monde(t)).toEqual(monde(jumelle));
    bouton(t, 'batir');
    expect([t.s.partie.enTrace, monde(t).enceintes!.length]).toEqual([false, trace!.length]);
    deuxJours(t);
    deuxJours(jumelle);
    expect(monde(t).simulation).not.toEqual(monde(jumelle).simulation);
  }, 60000);
  it('Agrandir, retiré puis refait, se bâtit encore', () => {
    const t = telephone(base);
    voir(t, o);
    laMaison(t);
    bouton(t, 'agrandir');
    t.glisser([[o.x + 5, o.y + 2], [o.x + 8, o.y + 2]]);
    const { maisons } = t.s.partie.etat;
    bouton(t, 'annuler-ouvrage');
    t.s.refaire();
    expect([t.s.partie.enTrace, t.s.construire.retouche]).toEqual([true, 'agrandir']);
    expect(t.s.partie.etat.maisons).toEqual(maisons);
    expect(monde(t).maisons).toEqual(monde(telephone(base)).maisons);
    expect(contexte(t.s).actions.map((a) => a.libelle)).toContain('Bâtir');
  });
});

describe('au hasard', () => {
  it.each([1, 2, 3, 4, 5, 6])('suite %i : l’argent suit la terre, et rien n’entre sans « Bâtir »', (graine) => {
    let g = graine * 7919;
    const de = (n: number): number => (g = (g * 48271) % 2147483647) % n;
    const t = telephone(base);
    const surface = (e: EtatJeu): string => JSON.stringify(e.carte!.possede);
    const pieces = new Map([[surface(monde(t)), 5000]]);
    const ouvrages = (e: EtatJeu): string => JSON.stringify([e.maisons, e.enceintes ?? [], e.traces, e.exterieurs.length]);
    let k = 0;
    for (let i = 0; i < 120; i++) {
      const avant = monde(t);
      const reel = (): boolean => !t.s.partie.enTrace;
      let entre = false;
      switch (de(8)) {
        case 0: case 1:
          if (!t.s.partie.enBrouillon || t.s.main?.genre !== 'mur') { t.s.changerOutil('batir'); t.s.prendreMur(); }
          voir(t, o);
          t.toucher(o.x + de(8), o.y + 8 + de(5));
          if (t.s.trace.questions.length) t.s.trace.repondre(false);
          break;
        case 2: entre = reel(); t.s.annuler(); break;
        case 3: entre = reel() && !t.s.partie.refaitUnTrace; t.s.refaire(); break;
        case 4: t.s.revenir(); break;
        case 5: if (t.s.partie.enTrace) { entre = true; t.s.construire.terminer(); } break;
        case 6: {
          const y = bord.y + (k++ % 12);
          voir(t, bord, 14);
          t.s.prendreTerre('creuser');
          t.s.tiroir = null;
          t.s.pinceau.largeur = 1;
          t.glisser([[bord.x - 3, y], [bord.x + 3, y]]);
          if (contexte(t.s).actions.some((a) => a.id === 'acheter-creuser')) {
            bouton(t, 'acheter-creuser');
            const e = monde(t);
            expect(e.simulation!.pieces).toBeLessThan(avant.simulation!.pieces);
            pieces.set(surface(e), e.simulation!.pieces);
          }
          break;
        }
        default: for (let j = 0; j < 20; j++) t.s.partie.avancer(0.5);
      }
      const e = monde(t);
      expect(e.simulation!.pieces, `pas ${i}`).toBe(pieces.get(surface(e)));
      if (!entre) expect(ouvrages(e), `pas ${i}`).toBe(ouvrages(avant));
      // Ce que l'on voit et ce qui vit ont la même bourse et la même terre.
      expect([t.s.partie.etat.simulation!.pieces, surfaceTerrain(t.s.partie.etat)], `pas ${i}`).toEqual([e.simulation!.pieces, surfaceTerrain(relue(t))]);
    }
  }, 60000);
});

describe('le temps court pendant un geste, ou pendant qu’une question attend', () => {
  /** Une pancarte, un lit, et un chêne planté que le personnage va abattre. */
  let vivant: EtatJeu;
  let arbre: string;
  beforeAll(() => {
    const t = telephone(base);
    voir(t, o);
    arbre = base.exterieurs.at(-1)!.id;
    t.s.placer({ genre: 'exterieur', type: 'panneau', modele: 0 });
    t.batir(o.x + 9, o.y + 1);
    t.s.finirEcriture(true);
    t.s.placer({ genre: 'meuble', type: 'lit_bois', modele: 0 });
    t.batir(o.x + 2, o.y + 2);
    t.s.prendre(null);
    let e = avancer(batiTout(t.s.partie.etat), 1);
    expect(e.simulation!.chantiers).toHaveLength(0);
    // Au petit matin, pour qu'il s'y mette.
    while (Math.abs(e.horloge.heure - 6) > 0.6) e = avancer(e, 0.5);
    const r = ordonner(e, ID_JOUEUR, { genre: 'abattre', exterieurId: arbre });
    if (!r.ok) throw new Error(r.raison);
    vivant = r.etat;
  }, 60000);
  const minutes = (e: EtatJeu): number => (e.horloge.jour ?? 0) * 1440 + e.horloge.heure * 60;
  /** L'arbre tombe, le bois rentre, il mange : puis quatre heures encore. */
  const courir = (t: Tel): void => {
    t.s.partie.reglerVitesse(5);
    const debut = minutes(t.s.partie.etat);
    const debout = (): boolean => t.s.partie.etat.exterieurs.some((x) => x.id === arbre);
    for (let reste = 60 * 4; reste > 0 && minutes(t.s.partie.etat) - debut < 60 * 96;) {
      const m = minutes(t.s.partie.etat);
      t.s.avancer(1);
      t.s.partie.avancer(1);
      if (!debout()) reste -= minutes(t.s.partie.etat) - m;
    }
    expect(t.s.partie.etat.exterieurs.some((x) => x.id === arbre)).toBe(false);
  };
  const pancarte = (t: Tel): { genre: 'exterieur'; exterieurId: string } => ({ genre: 'exterieur', exterieurId: t.s.partie.etat.exterieurs.find((x) => x.type === 'panneau')!.id });
  const choisirPancarte = (t: Tel): void => { voir(t, o); t.s.ouvrirConstruire('decorer'); t.s.tiroir = null; t.s.selection.choisir(pancarte(t)); };
  const tenir = (t: Tel, a: [number, number], b: [number, number]): (() => void) => {
    const [p, q] = [t.px(...a), t.px(...b)];
    t.passer(1000);
    t.gestes.poser(90, p.x, p.y);
    for (let k = 1; k <= 6; k++) t.gestes.bouger(90, p.x + ((q.x - p.x) * k) / 6, p.y + ((q.y - p.y) * k) / 6);
    return () => t.gestes.lever(90);
  };
  /** Ce que l'on commence ; et ce qui le valide. */
  const GESTES: [string, (t: Tel) => () => void][] = [
    ['écrire sur une pancarte', (t) => { choisirPancarte(t); t.s.ecrire(pancarte(t)); t.s.apercuTexte('Chez moi'); return () => t.s.finirEcriture(true); }],
    ['tirer une pancarte', (t) => { choisirPancarte(t); bouton(t, 'entiere'); const lever = tenir(t, [o.x + 9, o.y + 1], [o.x + 10, o.y + 4]); return () => { lever(); bouton(t, 'batir'); }; }],
    ['tirer un mur', (t) => { voir(t, o); laMaison(t); bouton(t, 'agrandir'); const lever = tenir(t, [o.x + 5, o.y + 2], [o.x + 8, o.y + 2]); return () => { lever(); bouton(t, 'batir'); }; }],
    ['peindre un sol', (t) => { voir(t, o); t.s.prendreSol('gravier'); const lever = tenir(t, [o.x + 9, o.y + 5], [o.x + 13, o.y + 5]); return () => { lever(); bouton(t, 'batir'); }; }],
    ['tracer un mur', (t) => { voir(t, o); t.s.ouvrirConstruire('maison'); t.s.prendreMur(); t.toucher(o.x, o.y + 8); const lever = tenir(t, [o.x + 3, o.y + 8], [o.x + 5, o.y + 8]); return () => { lever(); bouton(t, 'batir'); }; }],
    ['tracer un rang de vigne', (t) => { t.s.placer({ genre: 'trace', type: 'rang_vigne', modele: 0 }); voir(t, { x: o.x - 14, y: o.y }); t.toucher(o.x - 14, o.y); const lever = tenir(t, [o.x - 10, o.y], [o.x - 8, o.y]); return () => { lever(); bouton(t, 'batir'); }; }],
    ['placer un arbre', (t) => { voir(t, o); t.s.placer({ genre: 'exterieur', type: 'pommier', modele: 0 }); t.s.placement!.viser({ x: o.x + 9, y: o.y + 6 }); return () => { t.s.batirIci(); t.s.prendre(null); }; }],
    ['copier une pancarte', (t) => { choisirPancarte(t); bouton(t, 'dupliquer'); t.s.placement!.viser({ x: o.x + 11, y: o.y + 1 }); return () => t.s.batirIci(); }],
    ['enlever une pancarte', (t) => { choisirPancarte(t); return () => bouton(t, 'supprimer'); }],
    ['enlever un lit', (t) => { voir(t, o); t.s.ouvrirConstruire('dormir'); t.s.tiroir = null; t.s.selection.choisir({ genre: 'meuble', meubleId: t.s.partie.etat.meubles[0]!.id }); return () => bouton(t, 'supprimer'); }],
    ['une commande préparée d’avance', (t) => { const r = supprimerExterieur(t.s.partie.etat, pancarte(t).exterieurId); return () => { t.s.appliquer(r); }; }],
    ['« Démolir cette maison ? », Oui', (t) => { voir(t, o); laMaison(t); bouton(t, 'supprimer'); expect(t.s.construire.question).not.toBeNull(); return () => t.s.construire.repondre(); }],
    ['« Démolir cette maison ? », Démolir encore', (t) => { voir(t, o); laMaison(t); bouton(t, 'supprimer'); return () => bouton(t, 'supprimer'); }],
    ['« Démolir cette maison ? », Retour', (t) => { voir(t, o); laMaison(t); bouton(t, 'supprimer'); return () => void t.s.revenir(); }],
    ['« Démolir ce mur ? », Oui', (t) => { voir(t, o); t.s.changerOutil('batir'); t.toucher(o.x + 1, o.y + 4); bouton(t, 'supprimer'); expect(t.s.construire.question?.titre).toMatch(/mur/); return () => t.s.construire.repondre(); }],
    ['« Démolir ce mur ? », toucher à côté', (t) => { voir(t, o); t.s.changerOutil('batir'); t.toucher(o.x + 1, o.y + 4); bouton(t, 'supprimer'); return () => t.toucher(o.x + 12, o.y + 13); }],
    ['« Retirer ce tracé ? », Oui', (t) => { voir(t, o); t.s.ouvrirConstruire('maison'); t.murs([[o.x, o.y + 8], [o.x + 5, o.y + 8], [o.x + 5, o.y + 12], [o.x, o.y + 12]]); t.s.revenir(); expect(t.s.lireAchat()?.titre).toMatch(/Retirer/); return () => t.s.repondreAchat(true); }],
    ['« Retirer ce tracé ? », Retour encore, puis Bâtir', (t) => { voir(t, o); t.s.ouvrirConstruire('maison'); t.murs([[o.x, o.y + 8], [o.x + 5, o.y + 8], [o.x + 5, o.y + 12], [o.x, o.y + 12]]); t.s.revenir(); return () => { t.s.revenir(); bouton(t, 'batir'); }; }],
    ['« Acheter ce terrain ? », Oui', (t) => { peindre(t, 'agrandir', 5, 12); bouton(t, 'valider-zone'); return () => { if (!t.s.lireAchat()) bouton(t, 'valider-zone'); t.s.repondreAchat(true); }; }],
    ['« Acheter ce terrain ? », Non', (t) => { peindre(t, 'agrandir', 5, 12); bouton(t, 'valider-zone'); return () => t.s.repondreAchat(false); }],
    ['Creuser, Acheter, Oui', (t) => { peindre(t, 'creuser', 5, 12); bouton(t, 'acheter-creuser'); return () => { if (!t.s.lireAchat()) bouton(t, 'acheter-creuser'); t.s.repondreAchat(true); }; }],
  ];
  it.each(GESTES)('%s : rien de défait, rien de doublé, l’heure ne recule pas', (_nom, commencer) => {
    const [t, jumelle] = [telephone(vivant), telephone(vivant)];
    // La jumelle fait tout le geste après coup : le résultat doit être le même.
    const valider = commencer(t);
    for (const x of [t, jumelle]) courir(x);
    const [heure, avant] = [minutes(t.s.partie.etat), JSON.stringify(monde(t).simulation!.stocks)];
    valider();
    commencer(jumelle)();
    expect(minutes(t.s.partie.etat)).toBe(heure);
    expect(t.s.partie.etat.exterieurs.some((x) => x.id === arbre)).toBe(false);
    expect(JSON.stringify(monde(t).simulation!.stocks)).toBe(avant);
    expect(monde(t)).toEqual(monde(jumelle));
    for (let i = 0; i < 3; i++) for (const geste of ['annuler', 'refaire'] as const) {
      for (const x of [t, jumelle]) x.s[geste]();
      expect(monde(t), `${geste} ${i}`).toEqual(monde(jumelle));
      expect(monde(t).exterieurs.some((x) => x.id === arbre)).toBe(false);
    }
  }, 60000);
});

describe('un long séjour en Construire, le temps relancé', () => {
  it.each([['sans tracé', false], ['un tracé en attente', true]] as const)('%s, en hiver : cinq jours durant, il boit, mange, dort et se chauffe de lui-même, comme si l’on n’y était pas', (_nom, trace) => {
    const f = telephone(base);
    voir(f, o);
    f.s.placer({ genre: 'meuble', type: 'foyer', modele: 0 });
    f.batir(o.x + 1.5, o.y + 1.5);
    const chaud = batiTout(f.s.partie.etat);
    const depart: EtatJeu = { ...chaud, horloge: { ...chaud.horloge, jour: 40, heure: 9 }, simulation: { ...chaud.simulation!, pas: 40 * 1440 + 540, personnes: chaud.simulation!.personnes.map((p) => ({ ...p, besoins: { ...p.besoins, froid: 0.8 } })) } };
    // Il a froid, et un feu l'attend chez lui.
    const [t, jumelle] = [telephone(depart), telephone(depart)];
    if (trace) tracer(t);
    else t.s.ouvrirConstruire('maison');
    jumelle.s.changerOutil('agir');
    const fait = new Set<string>();
    for (const x of [t, jumelle]) {
      x.s.partie.reglerVitesse(5);
      const h = (): number => (x.s.partie.etat.horloge.jour ?? 0) * 24 + x.s.partie.etat.horloge.heure;
      for (const debut = h(); h() - debut < 120;) {
        x.s.partie.avancer(0.2);
        if (x === t) fait.add(x.s.partie.etat.simulation!.personnes[0]!.activite.genre);
      }
    }
    expect([t.s.outil, t.s.partie.enTrace]).toEqual(['batir', trace]);
    expect([...fait]).toEqual(expect.arrayContaining(['manger', 'boire', 'dormir', 'se_chauffer']));
    expect(t.s.partie.etat.simulation).toEqual(jumelle.s.partie.etat.simulation);
  }, 60000);
});

describe('la place vient d’être prise', () => {
  const venu = (e: EtatJeu, x: number, id: string): EtatJeu => ({ ...e, exterieurs: [...e.exterieurs, { ...e.exterieurs.at(-1)!, id, x, y: o.y + 5 }] });
  it.each([['au même endroit', () => o.x - 4, 'voisin-1', false], ['sous le même nom', () => o.x + 30, '', false], ['ailleurs', () => o.x + 30, 'voisin-1', true]] as const)('%s : refusé et dit, ou posé', (_nom, ou, nom, va) => {
    const t = telephone(base);
    voir(t, o);
    const { etat } = t.s.partie;
    const r = poserExterieur(etat, { type: 'pommier', point: { x: o.x - 4, y: o.y + 5 } });
    if (!r.ok) throw new Error(r.raison);
    t.s.partie.vivre(venu(etat, ou(), nom || r.etat.exterieurs.at(-1)!.id));
    const avant = t.s.partie.etat.exterieurs.length;
    expect(t.s.partie.valider(r.etat, etat)).toBe(va);
    expect(t.s.partie.etat.exterieurs).toHaveLength(avant + (va ? 1 : 0));
    expect(t.s.message?.texte ?? '').toMatch(va ? /^$/ : /La place vient d’être prise/);
  });
});
