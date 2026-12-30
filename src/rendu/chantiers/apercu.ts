import type { Climat } from '../../carte/contrat';
import { ficheExterieur } from '../../donnees/exterieur';
import { ROCHERS } from '../../donnees/nature';
import { PLANS } from '../../donnees/plans';
import type { PlanMaison } from '../../modele/plan';
import type { ObjetScene } from '../contrat';
import { envPourHeure } from '../env';
import { boite, rectangle } from '../formes';
import { rendreScene } from '../pipeline';
import { herbe } from '../textures';
import { placer } from '../volume';
import { creerExterieur } from '../exterieur';
import { POSE_REPOS, type PoseAnimal, creerAnimaux, creerRocherSauvage, dessinerAnimal, dessinerLievre, estLievre, ombreAnimal, ombreLievre } from '../nature';
import { VIGNETTES_PECHE, creerCollet, creerFilDePeche, creerGibier, creerLigne, creerPoissons, creerTrouDansLaGlace, vignettePeche, vignetteCulture, type OptionsCaravane, creerCaravane, PLACE_CLIENT, PLACE_MARCHAND, creerHalteMarchand, creerPilleurs, positionPilleur, type EspecePilleur, type Friche, type VueChamp, carreauxDuChamp, creerApercuChamp, creerBornage, creerCarreau, etatDuChamp, creerBaiesDeBuisson, creerBranchesAuSol, creerPierresAuSol, CULTURES_DESSINEES, type CultureDessinee, type EtatChamp, ESSENCES_ABATTUES, MARQUES_BABILLARD, OUTILS_DESSINES, creerArbreCouche, creerArbreEntame, creerBabillard, creerBaluchon, creerBranchages, creerChamp, creerFagots, creerFacon, creerFeuDeCamp, creerGerbes, creerHutte, creerLettre, creerMaisonEnChantier, creerMenuiseries, creerOutil, creerRocherExploite, creerSacGraines, creerSiege, creerSouche, creerStere, creerTas, CHARGES_MAX, chargeDUnVoyage, creerTasAuSol, creerTerreNue, etapesChantier } from '.';
import { nappeEau } from '../nature/outils';
import { creerMeuble } from '../meubles';
import { creerPersonnage } from '../personnages';

/** Planches de contrôle, chargées par scripts/apercu-chantiers.mjs ; absent de la page du jeu. */

const ETE: Climat = { saison: 'ete', jourDeSaison: 7, annee: 1, poids: { printemps: 0, ete: 1, automne: 0, hiver: 0 }, neige: 0, gel: 0 };
const CLIMATS: Record<string, Climat> = {
  ete: ETE,
  printemps: { ...ETE, saison: 'printemps', poids: { printemps: 1, ete: 0, automne: 0, hiver: 0 } },
  automne: { ...ETE, saison: 'automne', poids: { printemps: 0, ete: 0, automne: 1, hiver: 0 } },
  redoux: { ...ETE, saison: 'hiver', poids: { printemps: 0, ete: 0, automne: 0.5, hiver: 0.5 }, neige: 0.4, gel: 0.4 },
  hiver: { ...ETE, saison: 'hiver', poids: { printemps: 0, ete: 0, automne: 0, hiver: 1 }, neige: 1, gel: 1 },
};

/** Vignette d'une planche : dans 0..l × 0..h. */
interface Case {
  titre: string;
  objets: ObjetScene[];
  heure?: number;
  climat?: string;
}
interface Planche {
  l: number;
  h: number;
  colonnes: number;
  /** Pixels par mètre. */
  echelle: number;
  cases: () => Case[];
}

const planDe = (id: string, x: number, y: number, plus: Partial<PlanMaison> = {}): PlanMaison => ({ id, x, y, angle: 0, graine: 12, ...PLANS.find((p) => p.id === id)!.maison, ...plus }) as PlanMaison;
const pieces = (id: string, mur: string): Pick<PlanMaison, 'pieces'> => ({ pieces: planDe(id, 0, 0).pieces.map((p) => ({ ...p, mur })) });

const ETAPES = etapesChantier();
/** Moment montré dans chaque étape : assez avancé pour la reconnaître. */
const MOMENT = [0.9, 0.8, 0.88, 0.97, 0.97, 0.95, 0.97, 0.98, 0.93, 1];
const instant = (numero: number): number => (numero - 1 + MOMENT[numero - 1]!) / 10;
/** Meubles du plan tout fait, pour la maison finie vue toit caché. */
const meublesDe = (id: string): Record<string, ObjetScene[]> => {
  const plan = PLANS.find((p) => p.id === id)!;
  const res: Record<string, ObjetScene[]> = {};
  for (const m of plan.meubles) {
    const piece = plan.maison.pieces.find((q) => { const b = boite(q.contour); return m.x >= b.x0 && m.x <= b.x1 && m.y >= b.y0 && m.y <= b.y1; }) ?? plan.maison.pieces[0]!;
    (res[piece.id] ??= []).push(...creerMeuble(m.type, m.x, m.y, m.angle, { modele: m.modele, graine: 5, ...(m.l && { l: m.l, h: m.h }) }));
  }
  return res;
};
const maison = (nom: string, id: string, numero: number, toit: number, plus: Partial<PlanMaison> = {}): Case => ({
  titre: `${nom}, ${numero}. ${ETAPES[numero - 1]!.nom.toLowerCase()}`,
  objets: creerMaisonEnChantier(planDe(id, 1.5, 1.6, plus), instant(numero), { opaciteToit: toit, cheminees: [id === 'maison_artisan' ? { x: 2.8, y: 1 } : { x: 3.4, y: 1.35 }], meubles: meublesDe(id) }),
});

const en = (objets: ObjetScene[], x: number, y: number, angle = 0, echelle = 1): ObjetScene[] => objets.map((o) => placer(o, x, y, angle, echelle));

/** Champ en L, pour montrer qu'une parcelle n'est pas forcément un rectangle. */
const CASES = Array.from({ length: 5 }, (_, y) => Array.from({ length: 7 }, (_, x) => ({ x, y }))).flat().filter((c) => c.x < 5 || c.y > 0);
const champ = (e: EtatChamp, g = 5): ObjetScene[] => en(creerChamp(CASES, e, g), 0.7, 0.7);
const STADES: readonly [string, Omit<EtatChamp, 'culture'>][] = [
  ['jachère', { phase: 'friche' }], ['labour en cours', { phase: 'friche', fait: 0.55 }], ['semé', { phase: 'bechee', fait: 1 }], ['levée', { phase: 'pousse', croissance: 0.16 }],
  ['croissance', { phase: 'pousse', croissance: 0.5 }], ['mûr', { phase: 'mure' }], ['moisson', { phase: 'moisson', fait: 0.62 }], ['chaumes', { phase: 'moisson', fait: 1 }],
];
const NOMS: Record<CultureDessinee, string> = { vigne: 'Vigne', ble: 'Blé', orge: 'Orge', avoine: 'Avoine', lin: 'Lin', chanvre: 'Chanvre', legumes: 'Légumes', raves: 'Raves', choux: 'Choux', pois: 'Pois', oignons: 'Oignons', seigle: 'Seigle', herbes: 'Herbes' };
const ONZE = CULTURES_DESSINEES.filter((c) => c !== 'chanvre');
/** Trois mètres sur deux, pour voir de près. */
const PRES = Array.from({ length: 6 }, (_, i) => ({ x: i % 3, y: i >= 3 ? 1 : 0 }));

/** Terrain de départ au vingtième jour : 40 m de côté sur la vraie carte, ici le coin où l'on vit. */
function depart(climat: string, heure: number, titre: string): Case {
  const plan = planDe('chaumiere_simple', 15.2, 5.2, { angle: -0.06 });
  const cases = Array.from({ length: 5 }, (_, y) => Array.from({ length: 7 }, (_, x) => ({ x: x + 4, y: y + 13 }))).flat();
  const arbres: [string, number, number, number][] = [['chene', 1.2, 2.2, 0], ['hetre', 5.6, 0.6, 1], ['sapin', 27.4, 1.6, 0], ['chene', 28.4, 12.6, 1], ['bouleau', 12.4, 1, 0], ['sapin', 0.6, 9.6, 1], ['pin', 24.4, 0.4, 0], ['buisson', 3.6, 9.9, 1], ['buisson', 25.6, 8.9, 0], ['fougere', 9.4, 1.2, 0], ['herbes_hautes', 14.2, 18.6, 0], ['chene', 1.6, 18.9, 2]];
  return {
    titre, climat, heure,
    objets: [
      ...arbres.flatMap(([t, x, y, modele], i) => creerExterieur(t, x, y, i, { graine: 30 + i * 3, modele })),
      ...creerMaisonEnChantier(plan, 0.48),
      ...en(creerHutte(4), 7.4, 5.2, 0.15),
      ...en(creerFeuDeCamp(3, { etat: heure > 19 ? 'allume' : 'braises', marmite: heure <= 19 }), 8.2, 8.4),
      ...en(creerSiege(2), 7.1, 9.2, 0.6), ...en(creerSiege(6), 9.5, 9, -0.5),
      ...creerChamp(cases, { culture: 'ble', phase: 'pousse', croissance: 0.42, herbes: 0.2 }, 7),
      ...creerChamp(Array.from({ length: 12 }, (_, i) => ({ x: 13 + (i % 4), y: 14 + Math.floor(i / 4) })), { culture: 'legumes', phase: 'pousse', croissance: 0.85 }, 9),
      ...en(creerBabillard(5, { avis: 4 }), 12.2, 11.4, 0.04),
      ...en(creerStere(0.8, 5), 4.2, 7, 1.4), ...en(creerFagots(3, 8), 5.6, 7.7, 1.1),
      ...en(creerSouche('chene', 0.1, 3), 20.6, 14.2), ...en(creerArbreCouche('chene', { graine: 3, ebranche: 1, debite: 0.6 }), 20.6, 14.2, 0.2), ...en(creerBranchages('chene', 0.7, 4), 25, 17),
      ...en(creerSouche('hetre', 0.5, 9), 3.4, 11.3), ...en(creerSouche('chene', 0.3, 12), 9.9, 3.1),
      ...en(creerRocherExploite(0.4, { graine: 8, rayon: 1.2 }), 19.4, 17.2, -0.2),
      ...creerRocherSauvage({ id: 's:1:1:7', type: 'rocher_sauvage', modele: 1, x: 26.2, y: 6, angle: 1, echelle: 1 }, { climat: CLIMATS[climat] }),
      ...en(creerOutil('hache', 3), 5.2, 5.9, 0.8), ...en(creerOutil('beche', 5), 11.6, 13.6, 1.2), ...en(creerOutil('panier', 2), 12.5, 15.2), ...en(creerOutil('brouette', 4), 12, 17.2, -0.5), ...en(creerOutil('pioche', 6), 22.4, 18.4, 0.4),
      ...en(creerBaluchon(3), 9.6, 6.1, 0.4), ...en(creerOutil('seau', 2), 9.5, 7.4),
    ],
  };
}

/** Un champ tracé au doigt, dans l'ordre où la simulation le travaille : un aller, un retour. */
const TRACE = Array.from({ length: 6 }, (_, y) => Array.from({ length: 9 }, (_, x) => ({ x: y % 2 ? 8 - x : x, y }))).flat().filter((c) => !(c.x > 6 && c.y < 2) && !(c.x < 1 && c.y > 4)).map((c) => ({ x: c.x + 3, y: c.y + 5 }));
/** Comme le jeu : par carreaux, d'après ce que disent les règles. */
const enCarreaux = (vue: VueChamp, friche?: Friche, cases = TRACE): ObjetScene[] => en(carreauxDuChamp(cases, etatDuChamp(vue, friche), 5).flatMap((c) => creerCarreau(c.sujet)), -2.5, -4.5);
const ETATS_CHAMP: readonly [string, Omit<VueChamp, 'culture'>, Friche?, boolean?][] = [
  ['tout neuf, borné', { phase: 'friche', croissance: 0, herbes: 0 }, { de: 'neuf', age: 0 }, true], ['bêché à moitié', { phase: 'friche', croissance: 0, herbes: 0, travail: { genre: 'becher', avancement: 0.5 } }, { de: 'neuf', age: 0 }],
  ['bêché', { phase: 'bechee', croissance: 0, herbes: 0 }], ['semé à moitié', { phase: 'bechee', croissance: 0, herbes: 0, travail: { genre: 'semer', avancement: 0.5 } }],
  ['levée', { phase: 'pousse', croissance: 0.07, herbes: 0 }], ['pousse 25 %', { phase: 'pousse', croissance: 0.25, herbes: 0.1 }], ['pousse 50 %', { phase: 'pousse', croissance: 0.5, herbes: 0.2 }], ['pousse 80 %', { phase: 'pousse', croissance: 0.8, herbes: 0.2 }],
  ['désherbé à moitié', { phase: 'pousse', croissance: 0.4, herbes: 0.8, travail: { genre: 'desherber', avancement: 0.5 } }], ['mûr', { phase: 'mure', croissance: 1, herbes: 0 }], ['récolté à moitié', { phase: 'mure', croissance: 1, herbes: 0, travail: { genre: 'recolter', avancement: 0.5 } }],
  ['récolté du jour', { phase: 'friche', croissance: 0, herbes: 0 }, { de: 'moisson', age: 0 }], ['récolté, plus tard', { phase: 'friche', croissance: 0, herbes: 0 }, { de: 'moisson', age: 0.5 }], ['tué par le gel', { phase: 'friche', croissance: 0, herbes: 0 }, { de: 'gel', age: 0 }],
  ['perdu sur pied', { phase: 'friche', croissance: 0, herbes: 0 }, { de: 'perdue', age: 0 }], ['vieille friche', { phase: 'friche', croissance: 0, herbes: 0 }],
];

const PLANCHES: Record<string, Planche> = {
  // La fiche `babillard` : deux auvents, feuilles qui s'accumulent, couleur donnée ou choisie.
  babillard: {
    l: 3, h: 2.6, colonnes: 5, echelle: 120,
    cases: () => {
      const un = (o: Parameters<typeof creerExterieur>[4], graine = 5): ObjetScene[] => creerExterieur('babillard', 1.5, 1.25, 0, { graine, ...o });
      const liste = [{ id: 'avis-1', permanent: true, presse: false }, { id: 'avis-4', permanent: false, presse: true }, { id: 'avis-7', permanent: false, presse: false }];
      return [
        ...[0, 1, 5, 12].map((n) => ({ titre: n ? `${n} feuille${n > 1 ? 's' : ''}` : 'Sans feuille', objets: un({ modele: 0, feuilles: n }) })), { titre: 'Feuilles de la simulation', objets: un({ modele: 0, feuilles: liste }) },
        { titre: 'Auvent de chaume', objets: un({ modele: 1, feuilles: 5 }, 8) }, { titre: 'Couleur choisie', objets: un({ modele: 1, feuilles: 5, teinte: '#7d5a94' }, 8) }, { titre: 'Hiver', climat: 'hiver', objets: un({ modele: 0, feuilles: 5 }) }, { titre: 'Hiver, chaume', climat: 'hiver', objets: un({ modele: 1, feuilles: 5 }, 8) }, { titre: 'Nuit', heure: 23, objets: un({ modele: 0, feuilles: 5 }) },
      ];
    },
  },
  'touffes-fauchees': {
    l: 1.9, h: 1.7, colonnes: 8, echelle: 120,
    cases: () => (['herbes_hautes', 'fougere', 'roseaux'] as const).flatMap((type) => {
      const nom = { herbes_hautes: 'Herbes', fougere: 'Fougère', roseaux: 'Roseaux' }[type];
      const un = (fauchee?: number, modele = 0): ObjetScene[] => creerExterieur(type, 0.95, 0.8, 0, { graine: 7, modele, fauchee });
      return [...[0, 0.25, 0.5, 0.75, 1].map((f) => ({ titre: `${nom} : ${String(f).replace('.', ',')}`, objets: un(f) })), { titre: 'Autre modèle : 1', objets: un(1, 1) }, { titre: 'Automne : 1', climat: 'automne', objets: un(1) }, { titre: 'Hiver : 1', climat: 'hiver', objets: un(1) }];
    }),
  },
  marchand: {
    l: 6, h: 5.2, colonnes: 3, echelle: 120,
    cases: () => {
      const halte = (g: number, gens = true, temps = 0.6): ObjetScene[] => en([...creerHalteMarchand(g, { temps }), ...(gens ? [placer(creerPersonnage({ graine: 4, role: 'marchand' }, { pose: 'attendre', phase: 0.2 }), PLACE_MARCHAND.x, PLACE_MARCHAND.y, PLACE_MARCHAND.angle), placer(creerPersonnage({ graine: 7, role: 'paysanne' }, { pose: 'attendre', phase: 0.5 }), PLACE_CLIENT.x, PLACE_CLIENT.y, PLACE_CLIENT.angle)] : [])], 2.75, 3);
      return [{ titre: 'La halte du marchand', objets: halte(3) }, { titre: 'Sans les gens, l’âne regarde', objets: halte(3, false, 5) }, { titre: 'Automne', climat: 'automne', objets: halte(8) }, { titre: 'Neige légère', climat: 'redoux', objets: halte(3) }, { titre: 'Neige épaisse', climat: 'hiver', objets: halte(3) }, { titre: 'Nuit', heure: 23, objets: halte(3) }];
    },
  },
  // La maison en pièces du départ, de la pleine charge au chariot vide.
  caravane: {
    l: 5.8, h: 6.4, colonnes: 4, echelle: 100,
    cases: () => {
      const un = (o: OptionsCaravane = {}, g = 3): ObjetScene[] => en(creerCaravane(g, o), 2, 3.6);
      const moitie = { murs: 8, plancher: 7, toit: 10, fenetres: 1, lits: 0 };
      const vide = { murs: 0, plancher: 0, toit: 0, portes: 0, fenetres: 0, lits: 0 };
      return [
        { titre: 'Pleine, le baluchon à côté', objets: [...un(), ...en(creerBaluchon(3), 4.4, 4.6)] }, { titre: 'Lit posé, murs entamés', objets: un({ reste: { murs: 11, lits: 0 } }) }, { titre: 'À moitié', objets: un({ reste: moitie }) }, { titre: 'Vide', objets: un({ reste: vide }) },
        { titre: 'Bardeaux, autre exemplaire', objets: un({ couverture: 'bardeaux' }, 8) }, { titre: 'Automne', climat: 'automne', objets: un() }, { titre: 'Neige légère', climat: 'redoux', objets: un() }, { titre: 'Neige épaisse', climat: 'hiver', objets: un() },
        { titre: 'Vide, sans l’âne, hiver', climat: 'hiver', objets: un({ reste: vide, ane: false }) }, { titre: 'Presque finie', objets: un({ reste: { murs: 1, plancher: 0.5, toit: 2, portes: 0, fenetres: 0, lits: 1 } }) }, { titre: 'Nuit', heure: 23, objets: un() }, { titre: "Nuit d'hiver", heure: 23, climat: 'hiver', objets: un({ reste: moitie }) },
      ];
    },
  },
  // L'épouvantail de près, puis au champ ; les pilleurs posés, en l'air ; ce qu'ils laissent.
  epouvantail: {
    l: 2.2, h: 2, colonnes: 6, echelle: 150,
    cases: () => {
      const un = (modele: number, graine = 5): ObjetScene[] => creerExterieur('epouvantail', 1.1, 0.9, 0, { graine, modele });
      const oiseau = (espece: EspecePilleur, k: number): ObjetScene[] => {
        const cases = [{ x: 0, y: 0 }];
        const t = 3.1 + k * 0.9;
        const p = positionPilleur(cases, 3, k, t, { espece, envol: k > 2 ? 0.3 : 0 });
        const echelle = espece === 'corneille' ? 2 : 4.2;
        return creerPilleurs(cases, 3, t, { espece, nombre: k + 1, envol: k > 2 ? 0.3 : 0 }).slice(k).map((o) => placer(o, 1.1 - p.x * echelle, 1 - p.y * echelle, 0, echelle));
      };
      return [
        ...[0, 1, 2].map((m) => ({ titre: ['Chapeau de paille', 'Vieux manteau', 'Tête de sac'][m]!, objets: un(m) })), ...[0, 1, 2].map((m) => ({ titre: `Autre exemplaire ${m + 1}`, objets: un(m, 17) })),
        { titre: 'Automne', climat: 'automne', objets: un(0) }, { titre: 'Neige légère', climat: 'redoux', objets: un(1) }, ...[0, 2].map((m) => ({ titre: 'Hiver', climat: 'hiver', objets: un(m) })), { titre: 'Nuit', heure: 23, objets: un(0) }, { titre: "Nuit d'hiver", heure: 23, climat: 'hiver', objets: un(1) },
        ...(['corneille', 'moineau'] as const).flatMap((e) => [0, 1, 3].map((k) => ({ titre: `${e} ${k > 2 ? 'qui s’envole' : k ? 'qui picore' : 'posée'} (grossi)`.replace('moineau posée', 'moineau posé'), objets: oiseau(e, k) }))),
      ];
    },
  },
  'champ-pille': {
    l: 10.2, h: 7.2, colonnes: 4, echelle: 62,
    cases: () => {
      const seme = (culture: 'ble' | 'legumes', croissance: number, pille: number): ObjetScene[] => enCarreaux({ culture, phase: 'pousse', croissance, herbes: 0, pille });
      const bande = (espece: EspecePilleur, envol: number, nombre: number, quoi: 'semis' | 'mure' = 'semis'): ObjetScene[] => en(creerPilleurs(TRACE.map((c) => ({ x: c.x + 0.5, y: c.y + 0.5 })), 8, 12.4, { espece, quoi, envol, nombre }), -2.5, -4.5);
      const garde = creerExterieur('epouvantail', 4.6, 3, 0.1, { graine: 5, modele: 0 });
      return [
        { titre: 'Semé, intact, épouvantail', objets: [...seme('ble', 0.03, 0), ...garde] }, { titre: 'Corneilles posées, semis entamé', objets: [...seme('ble', 0.03, 0.5), ...bande('corneille', 0, 6)] },
        { titre: 'Elles s’envolent', objets: [...seme('ble', 0.03, 0.5), ...bande('corneille', 0.28, 6)] }, { titre: 'Moineaux, semis pillé', objets: [...seme('ble', 0.03, 1), ...bande('moineau', 0, 12)] },
        { titre: 'Blé levé après pillage', objets: seme('ble', 0.25, 1) }, { titre: 'Blé mi-haut après pillage', objets: seme('ble', 0.45, 1) }, { titre: 'Légumes après pillage', objets: seme('legumes', 0.6, 1) }, { titre: 'Blé mûr, corneilles, épouvantail', objets: [...enCarreaux({ culture: 'ble', phase: 'mure', croissance: 1, herbes: 0 }), ...bande('corneille', 0, 5, 'mure'), ...garde] },
      ];
    },
  },
  // Collets, lignes, prises, trou dans la glace. L'eau est à droite.
  peche: {
    l: 2.7, h: 2, colonnes: 6, echelle: 130,
    cases: () => {
      const eau = (x: number): ObjetScene => ({ couche: 'sol', dessiner: (ctx, env) => nappeEau(ctx, env, { forme: [{ x, y: -1 }, { x: x + 0.1, y: 0.6 }, { x: x - 0.05, y: 1.3 }, { x, y: 3 }, { x: 5, y: 3 }, { x: 5, y: -1 }], graine: 3 }, env.climat) });
      const lac: ObjetScene = { couche: 'sol', dessiner(ctx) { ctx.fillStyle = '#d3e6ee'; ctx.fillRect(0, 0, 3, 2); } };
      const au = (o: ObjetScene[], k = 1.7, x = 1.35, y = 1.1): ObjetScene[] => en(o, x, y, 0, k);
      const ligne = (etat: 'posee' | 'touche', g = 3): ObjetScene[] => [eau(1.25), ...en(creerLigne(g, { etat }), 1.02, 1, 0, 0.95)];
      const pecheur = (etat: 'posee' | 'touche'): ObjetScene[] => [eau(1.1), placer(creerPersonnage({ graine: 7, role: 'pecheur' }, { pose: 'attendre', phase: 0.3 }), 0.7, 1), ...en(creerFilDePeche(4, { etat, de: { x: 0.68, y: 0.2 }, vers: { x: 1.6, y: 0.1 } }), 0.7, 1), ...en(creerPoissons(5, { nombre: 2 }), 0.6, 1.62)];
      return [
        { titre: 'Collet tendu', objets: au(creerCollet(3)) }, { titre: 'Un lapin pris', objets: au(creerCollet(3, { etat: 'pris' })) }, { titre: 'Un lièvre pris', objets: au(creerCollet(8, { etat: 'pris', espece: 'lievre' })) }, { titre: 'Détendu, à retendre', objets: au(creerCollet(3, { etat: 'detendu' })) }, { titre: 'Tendu, neige légère', climat: 'redoux', objets: au(creerCollet(3)) }, { titre: 'Pris, neige épaisse', climat: 'hiver', objets: au(creerCollet(3, { etat: 'pris' })) },
        { titre: 'Taille réelle : tendu, pris, détendu', objets: [...en(creerCollet(3), 0.5, 1), ...en(creerCollet(4, { etat: 'pris' }), 1.4, 1), ...en(creerCollet(5, { etat: 'detendu' }), 2.2, 1)] }, { titre: 'Collet, automne', climat: 'automne', objets: au(creerCollet(6)) }, { titre: 'Collet, nuit', heure: 23, objets: au(creerCollet(3)) },
        { titre: 'Ligne posée', objets: ligne('posee') }, { titre: 'Ça mord', objets: ligne('touche') }, { titre: 'Ligne, nuit', heure: 23, objets: ligne('posee') },
        { titre: 'Fil seul, pour un pêcheur', objets: pecheur('posee') }, { titre: 'Fil seul, ça mord', objets: pecheur('touche') }, ...[1, 2, 3, 5].map((n) => ({ titre: n > 1 ? `${n} poissons sur un jonc` : 'Un poisson', objets: au(creerPoissons(5, { nombre: n }), 2) })),
        { titre: 'Trois sur l’herbe', objets: au(creerPoissons(9, { nombre: 3, pose: 'herbe' }), 2) }, ...[1, 4, 8].map((n) => ({ titre: `Panier, ${n}`, objets: au(creerPoissons(6, { nombre: n, pose: 'panier' }), 2.4) })), { titre: 'Lapin', objets: au(creerGibier(3), 2.4) }, { titre: 'Lièvre', objets: au(creerGibier(3, { espece: 'lievre' }), 2.4) },
        { titre: 'Trois lapins', objets: au(creerGibier(5, { nombre: 3 }), 1.7) }, { titre: 'Trou dans la glace', climat: 'hiver', objets: [lac, ...au(creerTrouDansLaGlace(3), 1.5)] }, { titre: 'Trou et ligne', climat: 'hiver', objets: [lac, ...au(creerTrouDansLaGlace(3, { ligne: 'posee' }), 1.5)] }, { titre: 'Trou, ça mord', climat: 'hiver', objets: [lac, ...au(creerTrouDansLaGlace(3, { ligne: 'touche' }), 1.5)] }, { titre: 'Trou qui regèle', climat: 'hiver', objets: [lac, ...au(creerTrouDansLaGlace(3, { ouvert: 0.5 }), 1.5)] }, { titre: 'Trou repris', climat: 'hiver', objets: [lac, ...au(creerTrouDansLaGlace(3, { ouvert: 0 }), 1.5)] },
        ...VIGNETTES_PECHE.map((q) => ({ titre: `Vignette ${q}`, objets: au(vignettePeche(q), 1.55, 1.35, 1) })), { titre: 'Poissons sous la neige', climat: 'hiver', objets: au(creerPoissons(5, { nombre: 3 }), 2) },
        ...(['poisson', 'viande', 'poisson_fume'] as const).flatMap((r) => [2, 12].map((n) => ({ titre: `${r} : ${n} charges`, objets: en(creerTasAuSol(r, n * chargeDUnVoyage(r), 5), 1.35, 1, 0, n > 2 ? 0.85 : 1) }))),
      ];
    },
  },
  // Retouches du chantier et de la caravane : ombres des poteaux d'angle, arceau, volets de bois, lattis qui se cloue.
  retouches: {
    l: 8.4, h: 6.6, colonnes: 5, echelle: 52,
    cases: () => {
      const m = (t: number, titre: string, heure = 17): Case => ({ titre, heure, objets: creerMaisonEnChantier(planDe('chaumiere_simple', 1.2, 0.9), t, { abords: false }) });
      const men = (p: number, f: number, volets?: boolean): ObjetScene[] => en(creerMenuiseries(p, f, 5, { volets }), 0, 0, 0, 1.6);
      return [
        m(0.225, 'Murs, 1/8 : poteaux d’angle'), m(0.245, 'Murs, 1/4'), m(0.29, 'Murs, presque à mi-hauteur'), { titre: 'Caravane pleine', heure: 15, objets: en(creerCaravane(3), 3, 3.8) }, { titre: 'Caravane vide', heure: 17, objets: en(creerCaravane(3, { reste: { murs: 0, plancher: 0, toit: 0, portes: 0, fenetres: 0, lits: 0 } }), 3, 3.8) },
        ...[0.507, 0.515, 0.522, 0.529, 0.5305].map((t) => m(t, `Lattis : ${String(t).replace('.', ',')}`, 13)),
        ...([[1, 2, false], [1, 2, true], [0, 1, true], [0, 2, true], [0, 4, true]] as const).map(([p, f, vol]) => ({ titre: `${p} porte, ${f} fenêtre${f > 1 ? 's' : ''}${vol ? ', volets' : ''}`, objets: en(men(p, f, vol), p ? 3.6 : 2.4, 3.2) })),
      ];
    },
  },
  // Lapin et lièvre vivants : chaque attitude, un bond décomposé, saisons, nuit ; puis à la taille du jeu avec leurs voisins.
  lapins: {
    l: 1.5, h: 1.05, colonnes: 6, echelle: 270,
    cases: () => (['lapin', 'lievre'] as const).flatMap((espece) => {
      const nom = espece === 'lapin' ? 'Lapin' : 'Lièvre';
      const un = (p: Partial<PoseAnimal>, graine = 4, climat = 'ete'): ObjetScene[] => {
        const pose = { ...POSE_REPOS, t: 1, ...p };
        const options = { graine, climat: CLIMATS[climat] };
        return [placer({ couche: 'exterieurBas', dessiner: (ctx, env) => (espece === 'lapin' ? dessinerAnimal(ctx, 'lapin', pose, env, options) : dessinerLievre(ctx, pose, env, options)), dessinerOmbre: (ctx, env) => (espece === 'lapin' ? ombreAnimal(ctx, 'lapin', pose, env, options) : ombreLievre(ctx, pose, env, options)) }, 0.78, 0.5, 0, espece === 'lapin' ? 2 : 1.5)];
      };
      const bond = (phase: number): Partial<PoseAnimal> => ({ marche: 1, phase, altitude: 0.16 * Math.abs(Math.sin(Math.PI * phase)) });
      return [
        { titre: `${nom} au repos`, objets: un({}) }, { titre: 'Aux aguets', objets: un({ regard: 0.7, t: 2.4 }, 9) }, { titre: 'Broute', objets: un({ broute: 1 }, 14) }, { titre: 'Petit pas', objets: un({ marche: 0.4, phase: 0.3, altitude: 0.05 }) }, { titre: 'Hiver', climat: 'hiver', objets: un({}, 4, 'hiver') }, { titre: 'Nuit', heure: 23, objets: un({ regard: -0.5 }) },
        ...[0, 0.16, 0.34, 0.5, 0.7, 0.88].map((f) => ({ titre: `Bond ${String(f).replace('.', ',')}`, objets: un(bond(f)) })),
      ];
    }),
  },
  // Un pré comme la carte en donne : des groupes de lapins, dont deux sont des lièvres d'après leur identifiant.
  'lievres-pre': {
    l: 14, h: 9, colonnes: 2, echelle: 60,
    cases: () => ['printemps', 'ete', 'automne', 'hiver'].map((climat) => {
      const ids = (lievre: boolean): string[] => Array.from({ length: 80 }, (_, i) => `a:${3 + (i % 9)}:${Math.floor(i / 9)}:0`).filter((id) => estLievre({ id, espece: 'lapin' }) === lievre);
      const groupe = (id: string, x: number, y: number, nombre: number): ObjetScene[] => creerAnimaux({ id, espece: 'lapin', x, y, domaine: 2.4, nombre }, 41, { climat: CLIMATS[climat] });
      const [lapins, lievres] = [ids(false), ids(true)];
      return { titre: { printemps: 'Printemps', ete: 'Été', automne: 'Automne', hiver: 'Hiver' }[climat]!, climat, objets: [
        ...groupe(lapins[0]!, 3, 2.7, 4), ...groupe(lapins[1]!, 10.8, 6.2, 3), ...groupe(lapins[2]!, 7, 4.6, 2), ...groupe(lievres[0]!, 9.6, 2.6, 2), ...groupe(lievres[1]!, 3.4, 6.4, 3),
        placer(creerPersonnage({ graine: 4, role: 'paysan' }, { pose: 'attendre', phase: 0.2 }), 13, 1.2),
      ] };
    }),
  },
  'lapins-jeu': {
    l: 9, h: 5, colonnes: 2, echelle: 60,
    cases: () => ['ete', 'automne', 'hiver', 'nuit'].map((nom) => {
      const climat = nom === 'nuit' ? 'ete' : nom;
      const bete = (espece: 'cerf' | 'renard' | 'lapin', x: number, y: number, a: number, p: Partial<PoseAnimal> = {}, graine = 4): ObjetScene => placer({ couche: 'exterieurBas', dessiner: (ctx, env) => dessinerAnimal(ctx, espece, { ...POSE_REPOS, ...p }, env, { graine, climat: CLIMATS[climat] }), dessinerOmbre: (ctx, env) => ombreAnimal(ctx, espece, { ...POSE_REPOS, ...p }, env, { graine }) }, x, y, a);
      const lievre = (x: number, y: number, a: number, p: Partial<PoseAnimal> = {}): ObjetScene => placer({ couche: 'exterieurBas', dessiner: (ctx, env) => dessinerLievre(ctx, { ...POSE_REPOS, ...p }, env, { graine: 5, climat: CLIMATS[climat] }), dessinerOmbre: (ctx, env) => ombreLievre(ctx, { ...POSE_REPOS, ...p }, env, { graine: 5 }) }, x, y, a);
      return { titre: `Taille du jeu, ${{ ete: 'été', automne: 'automne', hiver: 'hiver', nuit: 'nuit' }[nom]}`, climat, ...(nom === 'nuit' && { heure: 23 }), objets: [
        bete('cerf', 1.8, 1.2, 0.2), bete('renard', 4, 1, -0.3), placer(creerPersonnage({ graine: 4, role: 'paysan' }, { pose: 'attendre', phase: 0.2 }), 7.8, 1.1),
        bete('lapin', 1, 3, 0.3), bete('lapin', 1.9, 3.3, -0.9, { broute: 1 }, 9), bete('lapin', 2.8, 2.8, 2.4, { regard: 0.7 }, 14), bete('lapin', 3.8, 3.2, 0.1, { marche: 1, phase: 0.45, altitude: 0.16 }, 4), bete('lapin', 4.6, 2.6, -0.4, { marche: 1, phase: 0 }, 19),
        lievre(5.6, 2.9, 0.3), lievre(6.7, 3.3, -0.2, { marche: 1, phase: 0.45, altitude: 0.16 }), ...en(creerGibier(3), 1.2, 4.2), ...en(creerGibier(6, { espece: 'lievre' }), 2.6, 4.2), ...en(creerCollet(3, { etat: 'pris' }), 4.2, 4.2),
      ] };
    }),
  },
  // Les bêtes de près, puis à la taille du jeu, à côté de celles du décor.
  gibier: {
    l: 1.5, h: 1.1, colonnes: 5, echelle: 340,
    cases: () => (['lapin', 'lievre'] as const).flatMap((espece) => {
      const nom = espece === 'lapin' ? 'Lapin' : 'Lièvre';
      const un = (g: number, nombre = 1): ObjetScene[] => en(creerGibier(g, { espece, nombre }), 0.75, nombre > 1 ? 0.48 : 0.5, 0, nombre > 1 ? 0.95 : espece === 'lapin' ? 1.7 : 1.4);
      const collet = (g: number): ObjetScene[] => en(creerCollet(g, { etat: 'pris', espece }), 0.85, 0.62, 0, 1.15);
      return [
        { titre: `${nom} posé`, objets: un(3) }, { titre: `${nom}, autre exemplaire`, objets: un(8) }, { titre: `${nom} au collet`, objets: collet(3) }, { titre: `${nom} : trois`, objets: un(5, 3) },
        ...(espece === 'lapin' ? [{ titre: 'Lapin vivant du décor', objets: [placer({ couche: 'exterieurBas', dessiner: (ctx, env) => dessinerAnimal(ctx, 'lapin', POSE_REPOS, env, { graine: 4 }) } as ObjetScene, 0.8, 0.55, 0, 1.8)] }] : []),
        { titre: `${nom} sous la neige`, climat: 'hiver', objets: un(3) }, { titre: `${nom} au collet, neige légère`, climat: 'redoux', objets: collet(4) }, { titre: `${nom}, nuit`, heure: 23, objets: un(3) }, { titre: `Vignette ${nom.toLowerCase()}`, objets: en(vignettePeche(espece), 0.75, 0.55, 0, 0.85) },
      ];
    }),
  },
  'gibier-jeu': {
    l: 6, h: 4, colonnes: 2, echelle: 60,
    cases: () => ['ete', 'hiver'].map((climat) => ({ titre: `Taille du jeu, ${climat === 'ete' ? 'été' : 'hiver'} : vivants en haut, pris en bas`, climat, objets: [
      ...en(creerAnimaux({ id: 'a', espece: 'lapin', x: 0, y: 0, nombre: 3, domaine: 1.2 }, 2, { climat: CLIMATS[climat] }), 1.8, 1.1), placer(creerPersonnage({ graine: 4, role: 'paysan' }, { pose: 'attendre', phase: 0.2 }), 4.6, 1.1),
      ...en(creerCollet(3, { etat: 'pris' }), 0.9, 2.7), ...en(creerCollet(4, { etat: 'pris', espece: 'lievre' }), 2.2, 2.7), ...en(creerGibier(3), 3.3, 2.5), ...en(creerGibier(6, { espece: 'lievre' }), 3.4, 3.3), ...en(creerGibier(5, { nombre: 3 }), 4.4, 2.8), ...en(creerTasAuSol('viande', 3 * chargeDUnVoyage('viande'), 5), 5.3, 2.8),
    ] })),
  },
  // Les onze cultures du jeu, une ligne chacune, aux états qui comptent.
  cultures: {
    l: 7.2, h: 5.2, colonnes: 16, echelle: 36,
    cases: () => ONZE.flatMap((culture) => {
      const lopin = Array.from({ length: 4 }, (_, y) => Array.from({ length: 6 }, (_, x) => ({ x: (y % 2 ? 5 - x : x) + 3, y: y + 5 }))).flat();
      const etat = (titre: string, vue: Partial<VueChamp>, friche?: Friche, plus: Partial<Case> = {}): Case => ({ titre: `${NOMS[culture]} : ${titre}`, objets: enCarreaux({ culture, phase: 'pousse', croissance: 1, herbes: 0, ...vue }, friche, lopin), ...plus });
      return [
        etat('semé à moitié', { phase: 'bechee', travail: { genre: 'semer', avancement: 0.5 } }), etat('levée', { croissance: 0.12 }), etat('40 %', { croissance: 0.4 }), etat('75 %', { croissance: 0.75 }), etat('mûr', { phase: 'mure' }),
        etat('récolté à moitié', { phase: 'mure', travail: { genre: 'recolter', avancement: 0.5 } }), etat('récolté', { phase: 'friche' }, { de: 'moisson', age: 0 }), etat('gelé', { phase: 'friche' }, { de: 'gel', age: 0 }), etat('pillé', { croissance: 0.55, pille: 1 }),
        etat('un peu soif', { croissance: 0.6, soif: 0.4 }), etat('très soif', { croissance: 0.6, soif: 1 }), etat('arrosé à moitié', { croissance: 0.6, soif: 1, travail: { genre: 'arroser', avancement: 0.5 } }),
        etat('automne', { croissance: 0.8 }, undefined, { climat: 'automne' }), etat('neige légère', { croissance: 0.4 }, undefined, { climat: 'redoux' }), etat('hiver', { croissance: 0.4 }, undefined, { climat: 'hiver' }), etat('nuit', { phase: 'mure' }, undefined, { heure: 23 }),
      ];
    }),
  },
  'cultures-pres': {
    l: 3.4, h: 2.7, colonnes: 6, echelle: 110,
    cases: () => [...ONZE.map((culture) => ({ titre: `${NOMS[culture]}, mûr`, objets: en(creerChamp(PRES, { culture, phase: 'mure' }, 5), 0.2, 0.3) })), { titre: 'Lin en fleurs', objets: en(creerChamp(PRES, { culture: 'lin', phase: 'pousse', croissance: 0.72 }, 5), 0.2, 0.3) },
      ...(['ble', 'choux', 'raves'] as const).flatMap((culture) => [0.5, 1].map((soif) => ({ titre: `${NOMS[culture]}, soif ${String(soif).replace('.', ',')}, arrosé à gauche`, objets: en(creerChamp([...PRES].sort((a, b) => a.x - b.x), { culture, phase: 'pousse', croissance: 0.6, soif, arrose: 0.34 }, 5), 0.2, 0.3) })))],
  },
  'cultures-tas': {
    l: 2.6, h: 2.6, colonnes: 11, echelle: 80,
    cases: () => [...ONZE.map((c) => ({ titre: `Vignette ${NOMS[c]}`, objets: en(vignetteCulture(c), 1.3, 1.3, 0, 1.8) })), ...[1, 7, 12].flatMap((n) => ONZE.map((c) => ({ titre: `${NOMS[c]} : ${n} charge${n > 1 ? 's' : ''}`, objets: en(creerTasAuSol(c, n * chargeDUnVoyage(c), 5), 1.3, 1.3) })))],
  },
  // La vigne au fil de l'année, son pressoir et son raisin (chapitre 6).
  vin: {
    l: 7.2, h: 5.2, colonnes: 5, echelle: 56,
    cases: () => {
      const lopin = Array.from({ length: 4 }, (_, y) => Array.from({ length: 6 }, (_, x) => ({ x: (y % 2 ? 5 - x : x) + 3, y: y + 5 }))).flat();
      const v = (titre: string, vue: Partial<VueChamp>, climat = 'ete', heure?: number): Case => ({ titre, objets: enCarreaux({ culture: 'vigne', phase: 'pousse', croissance: 1, herbes: 0, ...vue }, undefined, lopin), climat, ...(heure !== undefined && { heure }) });
      const p = (titre: string, climat: string, heure?: number): Case => ({ titre, objets: [...creerExterieur('pressoir', 2, 2.6, 0, { graine: 3 }), ...creerExterieur('pressoir', 5.4, 2.6, 0, { graine: 3, modele: 1 })], climat, ...(heure !== undefined && { heure }) });
      return [
        v('plantée à moitié', { phase: 'bechee', travail: { genre: 'semer', avancement: 0.5 } }, 'printemps'), v('nue, au printemps', { croissance: 0 }, 'printemps'), v('40 %', { croissance: 0.4 }), v('75 %', { croissance: 0.75 }), v('mûre', { phase: 'mure' }, 'automne'),
        v('vendangée à moitié', { phase: 'mure', travail: { genre: 'recolter', avancement: 0.5 } }, 'automne'), v('endormie, automne', { croissance: 0 }, 'automne'), v('hiver', { croissance: 0 }, 'hiver'), v('mûre, nuit', { phase: 'mure' }, 'automne', 23), v('herbes et soif', { croissance: 0.8, herbes: 0.8, soif: 1 }),
        p('pressoir', 'ete'), p('pressoir, automne', 'automne'), p('pressoir, hiver', 'hiver'), p('pressoir, nuit', 'ete', 23),
        { titre: 'raisin : 1, 7 et 12 charges', objets: [1, 7, 12].flatMap((n, i) => en(creerTasAuSol('raisin', n * chargeDUnVoyage('raisin'), 5), 1.3 + 2.2 * i, 2.6)) },
      ];
    },
  },
  // Tous les états que connaissent les règles, puis les saisons, la nuit et le tracé en cours.
  'champs-regles': {
    l: 10.2, h: 7.2, colonnes: 8, echelle: 36,
    cases: () => (['ble', 'legumes'] as const).flatMap((culture) => {
      const nom = NOMS[culture];
      const vue = (croissance: number, phase: VueChamp['phase'] = 'pousse'): VueChamp => ({ culture, phase, croissance, herbes: 0.15 });
      const moitie: VueChamp = { ...vue(1, 'mure'), travail: { genre: 'recolter', avancement: 0.5 } };
      return [
        ...ETATS_CHAMP.map(([titre, v, friche, borne]) => ({ titre: `${nom} : ${titre}`, objets: [...enCarreaux({ culture, ...v }, friche), ...(borne ? en(creerBornage(TRACE, 3), -2.5, -4.5) : [])] })),
        { titre: `${nom}, printemps`, climat: 'printemps', objets: enCarreaux(vue(0.3)) }, { titre: `${nom}, automne`, climat: 'automne', objets: enCarreaux(vue(culture === 'ble' ? 0.2 : 0.7)) },
        { titre: `${nom}, neige légère`, climat: 'redoux', objets: enCarreaux(vue(0.25)) }, { titre: `${nom}, hiver`, climat: 'hiver', objets: enCarreaux(culture === 'ble' ? vue(0.25) : { ...vue(0, 'friche') }, culture === 'ble' ? undefined : { de: 'gel', age: 0.2 }) },
        { titre: `${nom}, bêché, hiver`, climat: 'hiver', objets: enCarreaux(vue(0, 'bechee')) }, { titre: `${nom} récolté à moitié, nuit`, heure: 23, objets: enCarreaux(moitie) },
        { titre: `${nom} : tracé en cours`, objets: en(creerApercuChamp(TRACE.slice(0, 40), 3, { culture, refusees: TRACE.slice(40, 46) }), -2.5, -4.5) }, { titre: 'Tracé impossible', objets: en(creerApercuChamp(TRACE.slice(0, 3), 3, { culture, valide: false }), -2.5, -4.5) },
      ];
    }),
  },
  scene: { l: 29, h: 19.6, colonnes: 1, echelle: 60, cases: () => [depart('ete', 15.5, 'Le terrain de départ, jour 20, 15 h 30')] },
  'scene-nuit': { l: 29, h: 19.6, colonnes: 1, echelle: 60, cases: () => [depart('ete', 22.5, 'La même place, 22 h 30')] },
  'scene-hiver': { l: 29, h: 19.6, colonnes: 1, echelle: 60, cases: () => [depart('hiver', 14, 'La même place, sous la neige')] },
  // Le coin de la porte et d'une fenêtre, de près, toit caché.
  'maison-ouvertures': {
    l: 5.2, h: 3.4, colonnes: 5, echelle: 100,
    cases: () => (['colombages', 'pierre'] as const).flatMap((mur) => ([['baies réservées', 0.28], ['linteaux posés', 0.4], ['huisserie de porte', 0.742], ['porte pendue, châssis', 0.82], ['fenêtre et volets', 0.899]] as const).map(([nom, t]) => ({
      titre: `${mur === 'pierre' ? 'Pierre' : 'Colombages'} : ${nom}`,
      objets: creerMaisonEnChantier({ ...planDe('chaumiere_simple', 0.1, -2, mur === 'pierre' ? { toit: 'tuiles', ...pieces('chaumiere_simple', mur) } : pieces('chaumiere_simple', mur)), ouvertures: planDe('chaumiere_simple', 0, 0).ouvertures.map((o) => (o.id === 'f1' ? { ...o, cote: 2, position: 0.8 } : o)) }, t, { opaciteToit: 0, abords: false }),
    }))),
  },
  // Le toit seul, partie par partie : étapes 6 à 10, puis deux moments de l'étape 9.
  'toit-parties': {
    l: 7.4, h: 6.2, colonnes: 6, echelle: 66,
    cases: () => ([['Chaume', {}], ['Tuiles', { toit: 'tuiles', ...pieces('chaumiere_simple', 'pierre') }], ['Ardoise', { toit: 'ardoise', ...pieces('chaumiere_simple', 'pierre') }], ['Bardeaux', { toit: 'bardeaux', ...pieces('chaumiere_simple', 'colombages') }]] as [string, Partial<PlanMaison>][]).flatMap(([nom, plus]) =>
      ([['6. lattis, premiers rangs', 0.595], ['7. moitié des pans', 0.697], ['8. tous les pans, arêtes nues', 0.798], ['9. arêtiers et rives', 0.857], ['9. faîtage et cheminée', 0.895], ['10. patine', 1]] as const).map(([titre, t]) => ({
        titre: `${nom} : ${titre}`,
        objets: creerMaisonEnChantier(planDe('chaumiere_simple', 1.2, 1.1, plus), t, { abords: false, cheminees: [{ x: 3.4, y: 1.35 }] }),
      }))),
  },
  'maison-l': {
    l: 14.6, h: 12.6, colonnes: 5, echelle: 40,
    cases: () => [...ETAPES.map((e) => maison('Maison en L', 'maison_artisan', e.numero, 1)), ...[3, 4, 8, 9, 10].map((n) => maison('Toit caché', 'maison_artisan', n, 0))],
  },
  champs: {
    l: 8.4, h: 6.4, colonnes: 8, echelle: 42,
    cases: () => [
      ...(['ble', 'legumes'] as const).flatMap((culture) => STADES.map(([nom, e]) => ({ titre: `${NOMS[culture]} : ${culture === 'legumes' && nom === 'moisson' ? 'récolte' : culture === 'legumes' && nom === 'chaumes' ? 'récolté' : nom}`, objets: champ({ culture, ...e }) }))),
      ...CULTURES_DESSINEES.filter((c) => c !== 'ble' && c !== 'legumes').flatMap((culture) => [culture === 'lin' ? (['en fleurs', { phase: 'pousse', croissance: 0.76 }] as const) : STADES[4]!, STADES[5]!].map(([nom, e]) => ({ titre: `${NOMS[culture]} : ${nom}`, objets: champ({ culture, ...e }) }))),
      { titre: 'Blé envahi par les herbes', objets: champ({ culture: 'ble', phase: 'pousse', croissance: 0.45, herbes: 0.9 }) },
      { titre: 'Gerbes, moyettes et meule', objets: [...en(creerGerbes('gerbes', 3), 1.4, 1.5), ...en(creerGerbes('gerbes', 8), 1.6, 3.1, 0.4), ...en(creerGerbes('moyette', 4), 3.2, 1.6), ...en(creerGerbes('moyette', 7), 3.4, 3.6), ...en(creerGerbes('meule', 5), 5.9, 2.8)] },
      { titre: "Blé d'hiver sous la neige", climat: 'hiver', objets: champ({ culture: 'ble', phase: 'pousse', croissance: 0.3 }) },
      { titre: 'Labour sous la neige', climat: 'hiver', objets: champ({ culture: 'ble', phase: 'bechee' }) },
      { titre: 'Chaumes sous la neige', climat: 'hiver', objets: champ({ culture: 'ble', phase: 'moisson', fait: 1 }) },
      { titre: 'Jachère sous la neige', climat: 'hiver', objets: champ({ culture: 'ble', phase: 'friche' }) },
      { titre: 'Meule sous la neige', climat: 'hiver', objets: [...en(creerGerbes('moyette', 4), 2, 2), ...en(creerGerbes('meule', 5), 5.4, 3)] },
      { titre: 'Blé mûr, la nuit', heure: 22.5, objets: champ({ culture: 'ble', phase: 'mure' }) },
    ],
  },
  'bois-pierre': {
    l: 10, h: 5.4, colonnes: 5, echelle: 46,
    cases: () => [
      { titre: 'On entaille le chêne', objets: en(creerArbreEntame('chene', 0.7, { graine: 6 }), 5, 2.7) },
      { titre: 'Chêne abattu', objets: [...en(creerSouche('chene', 0, 6), 1.2, 2.7), ...en(creerArbreCouche('chene', { graine: 6 }), 1.2, 2.7)] },
      { titre: "On l'ébranche", objets: [...en(creerSouche('chene', 0, 6), 1.2, 2.4), ...en(creerArbreCouche('chene', { graine: 6, ebranche: 0.6 }), 1.2, 2.4), ...en(creerBranchages('chene', 0.6, 5), 4, 4.3)] },
      { titre: 'Tronc nu', objets: [...en(creerSouche('chene', 0.05, 6), 1.2, 2.4), ...en(creerArbreCouche('chene', { graine: 6, ebranche: 1 }), 1.2, 2.4), ...en(creerBranchages('chene', 1, 5), 6.6, 4.1)] },
      { titre: 'Scié en billes', objets: [...en(creerSouche('chene', 0.1, 6), 1.2, 2.4), ...en(creerArbreCouche('chene', { graine: 6, ebranche: 1, debite: 1 }), 1.2, 2.4), ...en(creerBranchages('chene', 0.4, 5), 7, 4)] },
      ...ESSENCES_ABATTUES.filter((e) => e !== 'chene').map((e, i) => ({ titre: `${{ hetre: 'Hêtre', bouleau: 'Bouleau', sapin: 'Sapin', pin: 'Pin' }[e] ?? e} abattu`, objets: [...en(creerSouche(e, 0, 8 + i), 1.2, 2.7), ...en(creerArbreCouche(e, { graine: 8 + i }), 1.2, 2.7)] })),
      { titre: 'Souche du jour, de six mois, de deux ans', objets: [0, 0.5, 1].flatMap((a, i) => en(creerSouche('chene', a, 4 + i), 1.8 + i * 3.1, 2.7, 0, 1.7)) },
      { titre: 'Bûches, fagots, bois fendu', objets: [...en(creerTas('bois', 3), 2.1, 1.6, 0, 1.2), ...en(creerFagots(1, 3), 5.5, 1.3, 0, 1.2), ...en(creerFagots(4, 5), 8.2, 1.7, 0, 1.2), ...en(creerStere(1, 5), 2.3, 3.9, 0, 1.2), ...en(creerTas('planches', 5), 6.6, 3.9, 0, 1.2)] },
      ...[0, 0.3, 0.65, 1].map((k) => ({ titre: `Rocher exploité : ${Math.round(k * 100)} %`, objets: en(creerRocherExploite(k, { graine: 5 }), 3.8, 2.7, 0, 1.15) })),
      { titre: 'Tas de pierres, blocs, matériaux', objets: (['pierre', 'pierre_taillee', 'briques', 'tuiles', 'ardoise', 'argile', 'sable', 'paille'] as const).flatMap((t, i) => en(creerTas(t, 3 + i), 1.5 + (i % 4) * 2.35, 1.5 + Math.floor(i / 4) * 2.3, 0, 1.15)) },
      { titre: 'Rocher et souche en hiver', climat: 'hiver', objets: [...en(creerRocherExploite(0.45, { graine: 5 }), 3, 2.7), ...en(creerSouche('chene', 0.6, 5), 7, 1.6), ...en(creerTas('bois', 4), 7.6, 3.7)] },
      { titre: 'Chêne abattu en hiver', climat: 'hiver', objets: [...en(creerSouche('chene', 0, 6), 1.2, 2.7), ...en(creerArbreCouche('chene', { graine: 6 }), 1.2, 2.7)] },
      { titre: 'Hêtre abattu en automne', climat: 'automne', objets: [...en(creerSouche('hetre', 0, 6), 1.2, 2.7), ...en(creerArbreCouche('hetre', { graine: 9 }), 1.2, 2.7)] },
    ],
  },
  'abri-feu': {
    l: 5.6, h: 6, colonnes: 5, echelle: 74,
    cases: () => {
      const camp = (toit: number, etat: 'allume' | 'eteint' | 'braises', k = 1): ObjetScene[] => [...en(creerHutte(4, { opaciteToit: toit, avancement: k }), 2.8, 2, 0.05), ...(k < 1 ? [] : [...en(creerFeuDeCamp(3, { etat, marmite: etat === 'eteint' }), 3, 4.6), ...en(creerSiege(2), 1.6, 5, 0.5), ...en(creerBaluchon(4), 4.5, 3.3, 0.3)])];
      return [
        { titre: 'Hutte : les perches', objets: camp(1, 'eteint', 0.42) }, { titre: 'On la couvre', objets: camp(1, 'eteint', 0.74) }, { titre: 'Le camp, feu éteint', objets: camp(1, 'eteint') }, { titre: 'Toit caché', objets: camp(0, 'allume') }, { titre: 'En hiver', climat: 'hiver', objets: camp(1, 'allume') },
        { titre: 'Nuit, feu allumé', heure: 23, objets: camp(1, 'allume') }, { titre: 'Nuit, toit caché', heure: 23, objets: camp(0, 'allume') }, { titre: 'Nuit, braises', heure: 23, objets: camp(1, 'braises') }, { titre: "Nuit d'hiver", heure: 23, climat: 'hiver', objets: camp(1, 'allume') },
        { titre: 'Feu : éteint, braises, allumé', heure: 20.6, objets: [...en(creerFeuDeCamp(3, { etat: 'eteint' }), 1.5, 1.5, 0, 1.5), ...en(creerFeuDeCamp(5, { etat: 'braises' }), 4.1, 1.8, 0, 1.5), ...en(creerFeuDeCamp(7, { etat: 'allume', force: 1 }), 2.8, 4.3, 0, 1.5)] },
      ];
    },
  },
  // Une chose que l'on fabrique ou bâtit, selon sa matière : au début, et presque finie.
  facons: {
    l: 5, h: 2.6, colonnes: 4, echelle: 96,
    cases: () => ([
      ['Bois : lit, table, coffre', 'menuiserie', {}], ['Bois brut : billot, banc', 'rondin', {}], ['Feu de camp', 'maconnerie', { l: 0.8, h: 0.8, foyer: true }], ['Âtre, cheminée', 'maconnerie', { l: 1.4, h: 0.7, rond: false }],
      ['Four de brique', 'maconnerie', { l: 1.4, h: 1.4, ton: 1, rond: false }], ['Fontaine', 'maconnerie', { l: 1.9, h: 1.9 }], ['Pierre à part : évier', 'taille', {}], ['Marbre : table, bain', 'taille', { ton: 2 }],
      ['Métal : enclume, brasero', 'forge', {}], ['Paille, osier : paillasse', 'paille', {}], ['Terre cuite : jarre', 'poterie', {}], ['Étoffe : tapis', 'etoffe', {}],
      ['Creusé : puits', 'creuse', { l: 1.5, h: 1.5 }], ['Planté : arbre, fleurs', 'plantation', { l: 1.2, h: 1.2 }],
    ] as const).map(([titre, facon, o]) => ({ titre, objets: [0.25, 0.9].flatMap((p, i) => en(creerFacon(facon, p, 4, o), 1.25 + i * 2.5, 1.3)) })),
  },
  // La hutte : son chantier, puis l'objet fini tel que le jeu le pose, au fil des saisons.
  hutte: {
    l: 3.8, h: 3.9, colonnes: 5, echelle: 92,
    cases: () => [0, 1].flatMap((modele) => {
      const nom = ['Feuillage', 'Sapin'][modele]!;
      const finie = (): ObjetScene[] => creerExterieur('hutte_branches', 1.9, 1.85, 0, { graine: 4, modele });
      return [
        ...[0.25, 0.5, 0.75, 1].map((k) => ({ titre: `${nom} : chantier ${Math.round(k * 100)} %`, objets: en(creerHutte(4, { avancement: k, modele }), 1.9, 1.85) })),
        { titre: `${nom} : objet fini, été`, objets: finie() },
        ...['printemps', 'automne', 'hiver'].map((climat) => ({ titre: `${nom} : ${climat}`, climat, objets: finie() })),
        { titre: `${nom} : nuit`, heure: 23, objets: finie() }, { titre: `${nom} : nuit d'hiver`, heure: 23, climat: 'hiver', objets: finie() },
      ];
    }),
  },
  // Ce qu'on peut ramasser : par arbre, par rocher, sur un buisson ; ce qui reste ; les saisons ; puis à l'échelle du jeu.
  ramassage: {
    l: 7, h: 6.6, colonnes: 5, echelle: 62,
    cases: () => {
      const arbre = (t: string, reste = 1, x = 3.5, y = 3.3, g = 7): ObjetScene[] => {
        const f = ficheExterieur(t) as { rayon: number };
        return [...en(creerBranchesAuSol(g, { reste, rayon: f.rayon, essence: t }), x, y), ...creerExterieur(t, x, y, 0, { graine: g, modele: 0 })];
      };
      const rocher = (modele: number, x: number, y: number, reste = 1, climat = 'ete', g = 3): ObjetScene[] => {
        const id = `s:${modele}`;
        return [...en(creerPierresAuSol(g + modele, { reste, rayon: ROCHERS.rocher_sauvage.modeles[modele]!.rayon, rocher: { id, modele } }), x, y), ...creerRocherSauvage({ id, type: 'rocher_sauvage', modele, x, y, angle: 0, echelle: 1 }, { climat: CLIMATS[climat] })];
      };
      const buisson = (modele: number, x: number, y: number, reste = 1, g = 4): ObjetScene[] => [...creerExterieur('buisson', x, y, 0, { graine: g + modele, modele }), ...en(creerBaiesDeBuisson(g + modele, { reste }), x, y)];
      const melange = (climat: string): ObjetScene[] => [...arbre('chene', 1, 2.6, 2.6), ...rocher(2, 5.7, 4.9, 1, climat), ...buisson(0, 5.9, 1.2), ...buisson(1, 1, 5.7)];
      return [
        ...['chene', 'hetre', 'bouleau', 'sapin', 'pin'].map((t) => ({ titre: `${t} : quatre branches`, objets: arbre(t) })),
        ...[1, 0.75, 0.5, 0.25, 0].map((r) => ({ titre: `reste ${String(r).replace('.', ',')}`, objets: [...arbre('chene', r, 2.6, 2.6), ...rocher(0, 5.7, 5, r), ...buisson(1, 6, 1.2, r), ...buisson(0, 1, 5.7, r)] })),
        { titre: 'Pierres : les quatre rochers', objets: [...rocher(0, 1.4, 1.5), ...rocher(1, 5, 1.7), ...rocher(2, 1.6, 4.8), ...rocher(3, 4.9, 4.5)] },
        { titre: 'Printemps', climat: 'printemps', objets: melange('printemps') }, { titre: 'Automne', climat: 'automne', objets: melange('automne') },
        { titre: 'Neige légère', climat: 'redoux', objets: melange('redoux') }, { titre: 'Neige épaisse', climat: 'hiver', objets: melange('hiver') },
        { titre: 'Nuit', heure: 23, objets: melange('ete') }, { titre: "Nuit d'hiver", heure: 23, climat: 'hiver', objets: melange('hiver') },
      ];
    },
  },
  // Le même tas, charge après charge : un tiers de charge, de 1 à 8, 10, et le plafond.
  'tas-charges': {
    l: 2.5, h: 2.3, colonnes: 11, echelle: 72,
    cases: () => [
      ...(['bois', 'pierre', 'ble', 'fruits', 'legumes', 'paille', 'fourrage', 'farine', 'outils', 'osier', 'planches', 'briques', 'argile'] as const).flatMap((r) => [0.3, 1, 2, 3, 4, 5, 6, 7, 8, 10, 40].map((n) => ({ titre: `${r} : ${n === 40 ? `plafond (${CHARGES_MAX})` : n < 1 ? 'entamée' : `${String(n).replace('.', ',')}`}`, objets: en(creerTasAuSol(r, n * chargeDUnVoyage(r), 3), 1.22, 1.1) }))),
      ...(['bois', 'pierre', 'ble', 'fruits', 'legumes', 'paille', 'fourrage', 'farine', 'outils', 'osier', 'argile'] as const).map((r) => ({ titre: `${r}, hiver`, climat: 'hiver', objets: en(creerTasAuSol(r, 9 * chargeDUnVoyage(r), 3), 1.22, 1.1) })),
      ...(['bois', 'pierre', 'ble', 'fruits', 'legumes', 'paille', 'fourrage', 'farine', 'outils', 'osier', 'argile'] as const).map((r) => ({ titre: `${r}, nuit`, heure: 23, objets: en(creerTasAuSol(r, 9 * chargeDUnVoyage(r), 3), 1.22, 1.1) })),
    ],
  },
  // Les petits tas à terre : trois tailles par ressource, puis la neige et la nuit ; et la terre nue qui reverdit.
  recoltes: {
    l: 5.4, h: 2, colonnes: 3, echelle: 100,
    cases: () => {
      const trois = (r: string, g = 3): ObjetScene[] => [2, 9, 30].flatMap((q, i) => en(creerTasAuSol(r, q, g + i), 0.8 + i * 1.85, 1));
      const NOMS_TAS = [['fruits', 'Fruits et baies'], ['legumes', 'Légumes'], ['ble', 'Blé'], ['paille', 'Paille'], ['fourrage', 'Foin'], ['farine', 'Farine'], ['pain', 'Vivres en sac'], ['outils', 'Divers'], ['osier', 'Osier']] as const;
      const terre = (rs: number[], rayon = 0.55): ObjetScene[] => rs.flatMap((reste, i) => en(creerTerreNue(4 + (rs.length > 4 ? i : 0), { reste, rayon }), 0.85 + i * 1.85, 1));
      return [
        ...NOMS_TAS.map(([r, nom]) => ({ titre: `${nom} : 2, 9, 30`, objets: trois(r) })),
        ...(['automne', 'hiver'] as const).flatMap((climat) => [{ titre: `Mélange, ${climat}`, climat, objets: ['fruits', 'ble', 'outils'].flatMap((r, i) => en(creerTasAuSol(r, 30, 3), 0.9 + i * 1.85, 1)) }]),
        { titre: 'Hiver : légumes, foin, sacs', climat: 'hiver', objets: ['legumes', 'fourrage', 'farine'].flatMap((r, i) => en(creerTasAuSol(r, 30, 3), 0.9 + i * 1.85, 1)) },
        ...(['bois', 'planches', 'pierre', 'pierre_taillee', 'argile', 'tuiles', 'briques'] as const).map((r) => ({ titre: `${r.replace('_', ' ')} : 2, 9, 30`, objets: [2, 9, 30].flatMap((q, i) => en(creerTasAuSol(r, q, 3), 0.9 + i * 1.8, 1, 0, 0.85)) })),
        { titre: 'Nuit', heure: 23, objets: ['fruits', 'legumes', 'outils'].flatMap((r, i) => en(creerTasAuSol(r, 30, 3), 0.9 + i * 1.85, 1)) },
        { titre: 'Terre nue : 1, 0,75, 0,5', objets: terre([1, 0.75, 0.5]) }, { titre: 'Terre nue : 0,3, 0,15, 0,05', objets: terre([0.3, 0.15, 0.05]) },
        { titre: 'Terre nue, automne', climat: 'automne', objets: terre([1, 0.5, 0.2]) }, { titre: 'Terre nue, hiver', climat: 'hiver', objets: terre([1, 0.5, 0.2]) }, { titre: 'Terre nue, nuit', heure: 23, objets: terre([1, 0.5, 0.2]) },
      ];
    },
  },
  'babillard-outils': {
    l: 3.6, h: 3, colonnes: 5, echelle: 110,
    cases: () => [
      ...[0, 1, 3, 6, 10].map((n, i) => ({ titre: n ? `Babillard : ${n} avis` : 'Babillard vide', objets: en(creerBabillard(5 + i, { avis: n, marque: MARQUES_BABILLARD[i] }), 1.65, 1.35, 0, 1.15) })),
      { titre: 'Babillard sous la neige', climat: 'hiver', objets: en(creerBabillard(7, { avis: 6, marque: MARQUES_BABILLARD[2] }), 1.65, 1.35, 0, 1.15) },
      { titre: 'Babillard, la nuit', heure: 22.5, objets: en(creerBabillard(7, { avis: 6, marque: MARQUES_BABILLARD[1] }), 1.65, 1.35, 0, 1.15) },
      { titre: 'Le baluchon', objets: en(creerBaluchon(3), 1.9, 1.5, 0, 2.2) },
      { titre: 'Graines : blé, légumes, sac noué', objets: [...en(creerSacGraines('ble', 3), 0.75, 1.1, 0, 1.6), ...en(creerSacGraines('legumes', 5), 1.95, 1.8, 0, 1.6), ...en(creerSacGraines('ble', 7, false), 2.9, 0.95, 0, 1.6)] },
      { titre: 'La lettre du seigneur', objets: [...en(creerLettre(3), 1, 1.4, -0.15, 3.6), ...en(creerLettre(5, true), 2.5, 1.45, 0.1, 3.6)] },
      ...(['bois', 'fer'] as const).flatMap((matiere) => [OUTILS_DESSINES.slice(0, 3), OUTILS_DESSINES.slice(3, 4), OUTILS_DESSINES.slice(4, 7), OUTILS_DESSINES.slice(7, 9), OUTILS_DESSINES.slice(9)].map((lot) => ({
        titre: `${{ hache: 'Hache, pioche, bêche', faux: 'Faux', faucille: 'Faucille, marteau, scie', seau: 'Seau, panier', brouette: 'Brouette' }[lot[0] as string]} (${matiere})`,
        objets: lot.flatMap((t, i) => lot.length === 3 ? en(creerOutil(t, 3 + i, { matiere }), [1.5, 1.9, 1.7][i]!, 0.55 + i * 0.95, -0.12 + i * 0.12, t === 'marteau' || t === 'faucille' ? 2 : 1.7) : lot.length === 2 ? en(creerOutil(t, 3 + i, { matiere }), 1 + i * 1.6, 1.5, 0, 2.6) : en(creerOutil(t, 3, { matiere }), 1.8, 1.45, -0.1, 1.7)),
      }))),
    ],
  },
  'maison-etapes': {
    l: 9.9, h: 8.9, colonnes: 10, echelle: 40,
    cases: () => {
      const colombages = pieces('chaumiere_simple', 'colombages');
      const pierre = { toit: 'tuiles', ...pieces('chaumiere_simple', 'pierre') };
      return [
        ...ETAPES.map((e) => maison('Chaumière', 'chaumiere_simple', e.numero, 1)),
        ...ETAPES.map((e) => maison('Colombages', 'chaumiere_simple', e.numero, 1, colombages)),
        ...ETAPES.map((e) => maison('Pierre', 'chaumiere_simple', e.numero, 1, pierre)),
        ...[3, 4, 8, 9, 10].map((n) => maison('Colombages, toit caché', 'chaumiere_simple', n, 0, colombages)),
        ...[3, 4, 8, 9, 10].map((n) => maison('Pierre, toit caché', 'chaumiere_simple', n, 0, pierre)),
      ];
    },
  },
};

const sol = (l: number, h: number, c: Climat): ObjetScene => ({
  couche: 'sol',
  dessiner(ctx) {
    herbe(ctx, rectangle(l / 2, h / 2, l, h), { graine: 2 });
    if (!c.neige) return;
    ctx.fillStyle = `rgba(232,238,246,${c.neige * 0.9})`;
    ctx.fillRect(0, 0, l, h);
  },
});

const TITRE = 26;

/** Peint une planche entière ; rend sa taille en pixels. */
export function peindre(canevas: HTMLCanvasElement, nom: string, o: { echelle?: number } = {}): { nom: string; ms: number }[] {
  const p = PLANCHES[nom];
  if (!p) throw new Error(`Planche inconnue : ${nom}. Choix : ${Object.keys(PLANCHES).join(', ')}`);
  const cases = p.cases();
  const e = o.echelle ?? p.echelle;
  const [w, h] = [Math.round(p.l * e), Math.round(p.h * e)];
  const lignes = Math.ceil(cases.length / p.colonnes);
  canevas.width = p.colonnes * (w + 6) - 6;
  canevas.height = lignes * (h + TITRE + 6) - 6;
  const ctx = canevas.getContext('2d')!;
  ctx.fillStyle = '#2a211d';
  ctx.fillRect(0, 0, canevas.width, canevas.height);
  return cases.map((c, i) => {
    const [px, py] = [(i % p.colonnes) * (w + 6), Math.floor(i / p.colonnes) * (h + TITRE + 6)];
    const climat = CLIMATS[c.climat ?? 'ete']!;
    const t = performance.now();
    rendreScene(ctx, [sol(p.l, p.h, climat), ...c.objets], envPourHeure(c.heure ?? 15, { pxParM: e, temps: 1.3, climat }), { cx: p.l / 2, cy: p.h / 2, echelle: e, px, py, largeur: w, hauteur: h });
    const ms = performance.now() - t;
    ctx.fillStyle = '#efe0bb';
    ctx.font = `600 15px Palatino, Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(c.titre, px + w / 2, py + h + TITRE / 2);
    return { nom: c.titre, ms: Math.round(ms) };
  });
}
