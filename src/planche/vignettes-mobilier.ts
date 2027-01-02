import { ficheMobilier } from '../donnees/mobilier';
import type { ObjetScene, Vec } from '../rendu/contrat';
import { TRAIT, contourEncre } from '../rendu/encre';
import { creerExterieur, creerTrace } from '../rendu/exterieur';
import { contourDentele, courbe, ovale, rectangle } from '../rendu/formes';
import { creerMobilier, creerTraceMobilier } from '../rendu/mobilier';
import { dallesIrregulieres, herbe, lisiere } from '../rendu/textures';
import { ombreContact } from '../rendu/volume';
import type { Vignette } from './vignette';

/** Tous les modèles d'un objet, côte à côte, un peu tournés comme dans un vrai village. */
const rangee = (type: string, nb: number, pas: number, y: number, x0: number, graine = 3, angles: readonly number[] = [0, 0.12, -0.1]): ObjetScene[] =>
  Array.from({ length: nb }, (_, modele) => creerMobilier(type, x0 + modele * pas, y, angles[modele]!, { graine: graine + modele * 7, modele })).flat();

/** Bout de mur en pierre, pour les objets à fixer. */
function mur(x: number, y: number, l: number): ObjetScene[] {
  return creerTrace('muret_pierre', [{ x: x - l / 2, y: y - 0.25 }, { x: x + l / 2, y: y - 0.25 }], { graine: 4, modele: 0 });
}

function place(bord: Vec[], graine: number): ObjetScene {
  return {
    couche: 'sol',
    dessiner(ctx) {
      ombreContact(ctx, bord, 0.18, 0.4);
      dallesIrregulieres(ctx, bord, { graine, taille: 0.5 });
      lisiere(ctx, bord, { graine });
      contourEncre(ctx, bord, { ep: TRAIT.fin, graine, couleur: 'rgba(42,26,22,0.25)' });
    },
  };
}

function pre(l: number, h: number): ObjetScene {
  const bord = contourDentele(rectangle(l / 2, h / 2 + 0.3, l + 3, h + 1.4), 0.12, 3, 0.3);
  return {
    couche: 'sol',
    dessiner(ctx) {
      herbe(ctx, bord, { graine: 12 });
      lisiere(ctx, bord, { graine: 13 });
    },
  };
}

/** Échantillon tracé, ouvert, avec un coin et une courbe. */
const ligne = (y: number, l: number): Vec[] => [{ x: 0.3, y: y + 1 }, { x: 0.5, y }, ...courbe([{ x: 0.5, y }, { x: l * 0.4, y: y + 0.1 }, { x: l * 0.7, y: y + 0.65 }, { x: l - 0.3, y: y + 0.45 }]).slice(1)];

/** Toutes les pancartes et leurs modèles ; `textes` : avec des exemples, ou vierges. */
const TEXTES: Record<string, readonly string[]> = {
  pancarte_piquet: ['Attention au chien', 'Vers le moulin', 'Œufs du jour'],
  pancarte_poteaux: ['Ferme des Tilleuls', "Bienvenue à Val-d'Ombre", 'Marché le mardi et le samedi'],
  ecriteau_suspendu: ["Auberge de l'Âtre", 'Chez Mahaut, tissus', 'Le Cerf Blanc'],
  ardoise_chevalet: ['Pain frais', 'Soupe et cidre, 2 écus', 'Fermé à midi'],
  pierre_gravee: ['Ici repose Aldric le Juste', 'À nos aïeux', 'Village fondé en 1204'],
  plaque_bronze: ['Place du Marché, fondée en 1204', 'Don de dame Isabeau'],
  panneau: ['Le moulin', 'Cherche apprenti forgeron'],
};

function pancartes(textes: boolean): ObjetScene[] {
  const res: ObjetScene[] = [];
  const poser = (type: string, x: number, y: number, pas: number, graine: number): void =>
    TEXTES[type]!.forEach((t, modele) => res.push(...creerMobilier(type, x + modele * pas, y, 0, { graine: graine + modele * 11, modele, texte: textes ? t : undefined })));
  poser('pancarte_piquet', 0.7, 0.6, 1.35, 3);
  poser('panneau', 4.75, 0.6, 1.25, 4);
  poser('pancarte_poteaux', 1, 1.85, 1.95, 5);
  poser('ecriteau_suspendu', 0.8, 3.3, 1.5, 2);
  poser('ardoise_chevalet', 5.15, 3.3, 1.05, 6);
  poser('pierre_gravee', 0.7, 4.75, 1.3, 7);
  poser('plaque_bronze', 4.9, 4.75, 1.35, 8);
  res.push(...creerTraceMobilier('banderole', [{ x: 0.3, y: 5.75 }, { x: 3.6, y: 5.75 }], { graine: 3, modele: 0, texte: textes ? "Fête de l'été" : undefined }));
  res.push(...creerTraceMobilier('banderole', [{ x: 4.1, y: 5.75 }, { x: 7.4, y: 5.75 }], { graine: 5, modele: 1, texte: textes ? 'Vive les mariés !' : undefined }));
  return res;
}

function petitePlace(): ObjetScene[] {
  const L = 14;
  const H = 11;
  const dalles = contourDentele(ovale(7, 5.7, 5.9, 4.4, 5, 0.06), 0.12, 6, 0.3);
  const rue = contourDentele(rectangle(7.4, 9.8, 2.6, 3, 0.1), 0.1, 4, 0.3);
  return [
    pre(L, H),
    place(rue, 8),
    place(dalles, 9),
    ...creerExterieur('chene', 1.7, 1.7, 0, { graine: 8, modele: 0, echelle: 0.8 }),
    ...creerExterieur('buisson', 12.9, 9.7, 0, { graine: 14, modele: 2 }),
    ...creerExterieur('massif_fleurs', 1.4, 9.4, 0, { graine: 5, modele: 0 }),
    ...creerExterieur('lampadaire', 10.6, 8.7, 3.6, { graine: 3, modele: 0 }),
    ...creerMobilier('puits', 6.9, 5.6, -0.25, { graine: 6, modele: 0 }),
    ...creerMobilier('etal', 4.2, 2.6, -0.12, { graine: 2, modele: 0 }),
    ...creerMobilier('etal', 6.95, 2.1, 0.04, { graine: 9, modele: 1 }),
    ...creerMobilier('etal', 10.55, 2.75, 0.18, { graine: 5, modele: 2 }),
    ...creerMobilier('tonneaux_caisses', 8.75, 1.75, 0.1, { graine: 4, modele: 1 }),
    ...creerMobilier('tonneaux_caisses', 12.05, 4.05, 0.9, { graine: 8, modele: 0 }),
    ...creerMobilier('tonneaux_caisses', 2.3, 4, -0.3, { graine: 12, modele: 2 }),
    ...creerMobilier('charrette', 11, 6.1, 0.55, { graine: 3, modele: 1 }),
    ...creerMobilier('banc_jardin', 2.5, 6.3, -Math.PI / 2 + 0.15, { graine: 3, modele: 1 }),
    ...creerMobilier('banc_jardin', 4.5, 8.7, Math.PI + 0.35, { graine: 5, modele: 2 }),
    ...creerMobilier('banc_jardin', 9, 5.2, 1.2, { graine: 7, modele: 0 }),
    ...creerMobilier('lanterne_jardin', 3.2, 8.1, 0.2, { graine: 2, modele: 0 }),
    ...creerMobilier('lanterne_jardin', 2.15, 7.75, 0.1, { graine: 7, modele: 1 }),
    ...creerMobilier('brasero', 7.8, 7.8, 0, { graine: 3, modele: 0 }),
    ...creerMobilier('torche_jardin', 8.9, 10.1, 0, { graine: 3, modele: 0 }),
    ...creerMobilier('torche_jardin', 5.9, 9.9, 0, { graine: 8, modele: 1 }),
    ...creerMobilier('panneau', 9.7, 9.9, 0, { graine: 3, modele: 0 }),
    ...creerMobilier('pancarte_poteaux', 3.7, 10.3, 0.05, { graine: 5, modele: 1, texte: ficheMobilier('pancarte_poteaux')!.texteLibre!.exemple }),
    ...creerMobilier('ardoise_chevalet', 8.6, 2.85, 0.1, { graine: 6, modele: 0, texte: 'Pain frais' }),
    ...creerMobilier('pierre_gravee', 9.2, 7.2, 0.15, { graine: 7, modele: 0, texte: 'Puits des Aïeux' }),
    ...creerTraceMobilier('fanions', [{ x: 3, y: 4.3 }, { x: 6.1, y: 3.7 }, { x: 9, y: 3.4 }], { graine: 3, modele: 0 }),
    ...creerTraceMobilier('guirlande_lanternes', [{ x: 3.6, y: 7.3 }, { x: 6.3, y: 8.9 }], { graine: 3, modele: 0 }),
    ...creerTraceMobilier('cloture_tressee', courbe([{ x: 12.9, y: 1.4 }, { x: 13.4, y: 4 }, { x: 13.2, y: 7.8 }]), { graine: 4, modele: 0 }),
    ...creerTraceMobilier('palissade', [{ x: 4.6, y: 0.5 }, { x: 12.4, y: 0.5 }], { graine: 7, modele: 0 }),
  ];
}

export const vignettes: Vignette[] = [
  { titre: 'Banc de jardin : 3 modèles', largeurM: 6, hauteurM: 1.4, echelle: 1.8, construire: () => rangee('banc_jardin', 3, 2, 0.65, 1) },
  { titre: 'Puits : 3 modèles', largeurM: 6.6, hauteurM: 2.4, echelle: 1.6, construire: () => rangee('puits', 3, 2.2, 1, 1.1) },
  { titre: 'Abreuvoir : 3 modèles', largeurM: 7.4, hauteurM: 1.4, echelle: 1.6, construire: () => rangee('abreuvoir', 3, 2.5, 0.6, 1.2) },
  { titre: 'Tonneaux et caisses : 3 modèles', largeurM: 5.4, hauteurM: 1.9, echelle: 2, construire: () => rangee('tonneaux_caisses', 3, 1.75, 0.8, 0.95) },
  { titre: 'Charrette : 3 modèles', largeurM: 7.2, hauteurM: 3.9, echelle: 1.5, construire: () => rangee('charrette', 3, 2.4, 1.7, 1.1, 3, [0.1, -0.08, 0.14]) },
  { titre: 'Étal de marché : 3 modèles', largeurM: 8.4, hauteurM: 2.7, echelle: 1.4, construire: () => rangee('etal', 3, 2.8, 0.9, 1.3, 3, [0, 0.05, -0.05]) },
  {
    titre: 'Panneau et enseigne',
    largeurM: 6.6,
    hauteurM: 2.2,
    echelle: 2.2,
    construire: () => [...rangee('panneau', 2, 1.25, 0.9, 0.7), ...mur(4.8, 0.5, 2.9), ...rangee('enseigne', 3, 0.95, 0.5, 3.85, 3, [0, 0, 0])],
  },
  { titre: 'Fontaine : 2 modèles', largeurM: 6, hauteurM: 3.1, echelle: 1.7, construire: () => rangee('fontaine', 2, 2.95, 1.35, 1.45) },
  { titre: 'Statue : 3 modèles', largeurM: 5.4, hauteurM: 2.6, echelle: 2.2, construire: () => rangee('statue', 3, 1.75, 0.85, 0.85, 3, [0, 0.05, 0]) },
  { titre: 'Kiosque : 2 modèles', largeurM: 7.6, hauteurM: 4.4, echelle: 1.4, construire: () => rangee('kiosque', 2, 3.8, 1.75, 1.75) },
  { titre: 'Horloge publique : 2 modèles', largeurM: 4, hauteurM: 2.6, echelle: 2, construire: () => rangee('horloge_publique', 2, 1.8, 0.75, 0.85, 3, [0, 0]) },
  { titre: 'Torche et brasero', largeurM: 6.4, hauteurM: 1.8, echelle: 2.2, construire: () => [...rangee('torche_jardin', 2, 1.3, 0.8, 0.7), ...rangee('brasero', 2, 1.7, 0.8, 3.5)] },
  {
    titre: 'Lanternes de jardin et murale',
    largeurM: 6.4,
    hauteurM: 1.8,
    echelle: 2.2,
    construire: () => [...rangee('lanterne_jardin', 2, 1.4, 0.8, 0.7), ...mur(4.7, 0.5, 2.6), ...rangee('lanterne_murale', 2, 1.4, 0.5, 4, 3, [0, 0])],
  },
  {
    titre: 'Fanions : 3 modèles',
    largeurM: 9,
    hauteurM: 5.4,
    echelle: 1.3,
    construire: () => [0, 1, 2].flatMap((modele) => creerTraceMobilier('fanions', courbe([{ x: 0.4, y: 0.4 + modele * 1.6 }, { x: 4.4, y: 0.8 + modele * 1.6 }, { x: 8.4, y: 0.3 + modele * 1.6 }]), { graine: 4 + modele, modele })),
  },
  {
    titre: 'Guirlande de lanternes : 2 modèles',
    largeurM: 9,
    hauteurM: 4,
    echelle: 1.3,
    construire: () => [0, 1].flatMap((modele) => creerTraceMobilier('guirlande_lanternes', courbe([{ x: 0.4, y: 0.4 + modele * 1.9 }, { x: 4.4, y: 0.9 + modele * 1.9 }, { x: 8.4, y: 0.4 + modele * 1.9 }]), { graine: 4 + modele, modele })),
  },
  { titre: 'Palissade : 2 modèles', largeurM: 6.4, hauteurM: 5, echelle: 1.4, construire: () => [0, 1].flatMap((modele) => creerTraceMobilier('palissade', ligne(0.4 + modele * 2.4, 6.4), { graine: 4 + modele, modele })) },
  { titre: 'Clôture tressée : 2 modèles', largeurM: 6.4, hauteurM: 4.2, echelle: 1.6, construire: () => [0, 1].flatMap((modele) => creerTraceMobilier('cloture_tressee', ligne(0.4 + modele * 2, 6.4), { graine: 4 + modele, modele })) },
  { titre: 'Grille en fer forgé : 2 modèles', largeurM: 7, hauteurM: 5, echelle: 1.5, construire: () => [0, 1].flatMap((modele) => creerTraceMobilier('grille_fer', ligne(0.4 + modele * 2.4, 7), { graine: 4 + modele, modele })) },
  { titre: 'Ruches : paille et troncs', largeurM: 7.9, hauteurM: 1.5, echelle: 1.9, construire: () => [...rangee('ruche_paille', 3, 1.25, 0.65, 0.75), ...rangee('ruche_tronc', 3, 1.25, 0.65, 4.75)] },
  { titre: 'Rucher de planches : 3 modèles', largeurM: 8.8, hauteurM: 2, echelle: 1.7, construire: () => rangee('rucher_planches', 3, 2.9, 0.8, 1.5, 3, [0, 0.05, -0.05]) },
  { titre: 'Petite serre : 3 modèles', largeurM: 11, hauteurM: 3.5, echelle: 1.4, construire: () => rangee('petite_serre', 3, 3.7, 1.5, 1.8, 3, [0, 0.05, -0.05]) },
  { titre: 'Grande serre : 3 modèles', largeurM: 14, hauteurM: 9.6, echelle: 1.1, construire: () => [...creerMobilier('grande_serre', 3.4, 2.1, 0, { graine: 3, modele: 0 }), ...creerMobilier('grande_serre', 10.4, 2.1, 0, { graine: 9, modele: 1 }), ...creerMobilier('grande_serre', 7, 6.9, 0, { graine: 14, modele: 2 })] },
  { titre: 'Bûcher : 3 modèles', largeurM: 8.4, hauteurM: 2.1, echelle: 1.6, construire: () => rangee('bucher', 3, 2.75, 0.85, 1.4, 3, [0, 0.05, -0.05]) },
  { titre: 'Chevalet de sciage : 2 modèles', largeurM: 5.6, hauteurM: 1.8, echelle: 1.5, construire: () => rangee('chevalet_sciage', 2, 2.7, 0.9, 1.4) },
  { titre: 'Meule de foin : 3 modèles', largeurM: 7.8, hauteurM: 3.2, echelle: 1.5, construire: () => rangee('meule_foin', 3, 2.55, 1.2, 1.3) },
  { titre: 'Pierres, sable et argile', largeurM: 12.4, hauteurM: 2, echelle: 1.45, construire: () => [...rangee('tas_pierres', 3, 2.05, 0.85, 1), ...rangee('tas_sable', 3, 2.05, 0.85, 7.25)] },
  { titre: 'Grenier sur pilotis : 3 modèles', largeurM: 9.6, hauteurM: 4.2, echelle: 1.5, construire: () => rangee('grenier_pilotis', 3, 3.2, 1.6, 1.6, 3, [0, 0.05, -0.05]) },
  { titre: "Pancartes : à vous d'écrire", largeurM: 7.7, hauteurM: 6.7, echelle: 2.6, construire: () => pancartes(true) },
  { titre: "Pancartes à l'échelle du jeu, encore vierges", largeurM: 7.7, hauteurM: 6.7, construire: () => pancartes(false) },
  { titre: 'Une petite place', largeurM: 14, hauteurM: 11, echelle: 1.5, construire: petitePlace },
];
