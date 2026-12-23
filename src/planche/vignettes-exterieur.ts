import type { ObjetScene } from '../rendu/contrat';
import { TRAIT, contourEncre, ligneEncre, ovaleEncre, polygoneEncre, remplir } from '../rendu/encre';
import { contourFeuillu, rectangle } from '../rendu/formes';
import { lumiereFlamme } from '../rendu/lumieres';
import { PALETTE, alpha, assombrir, eclaircir, varierDe } from '../rendu/palette';
import { hacher } from '../rendu/alea';
import { planches, voilePeint } from '../rendu/textures';
import { biseau, bomber, ombreContact, ombreSuspendue, ombreVolume } from '../rendu/volume';
import type { Vignette } from './vignette';

/** PROVISOIRE : à remplacer par le sous-agent « Extérieur ». */
function arbre(x: number, y: number, r: number, graine: number): ObjetScene {
  const houppier = contourFeuillu(x, y, r, graine);
  return {
    couche: 'exterieurHaut',
    dessiner(ctx) {
      remplir(ctx, houppier, PALETTE.feuillage);
      // Masses de feuillage, des plus basses aux plus hautes.
      for (let i = 0; i < 26; i++) {
        const t = i / 26;
        const a = hacher(i, graine, 1) * 6.283;
        const d = Math.sqrt(hacher(i, graine, 2)) * r * 0.78 * (1 - t * 0.35);
        const masse = contourFeuillu(x + Math.cos(a) * d - t * r * 0.16, y + Math.sin(a) * d - t * r * 0.2, r * (0.3 - 0.1 * t), graine + i, 9, 0.2);
        const c = t < 0.5 ? assombrir(PALETTE.feuillage, 0.32 - t * 0.5) : eclaircir(PALETTE.feuillage, (t - 0.45) * 0.42);
        remplir(ctx, masse, varierDe(c, hacher(i, 3), hacher(i, 4), 0.1));
        contourEncre(ctx, masse, { ep: TRAIT.fin, graine: i, couleur: alpha(PALETTE.feuillageFonce, 0.55) });
      }
      bomber(ctx, houppier, 0.5);
      voilePeint(ctx, houppier, { graine, force: 0.3, taille: 2, sombre: PALETTE.feuillageFonce });
      contourEncre(ctx, houppier, { ep: TRAIT.fort, graine });
    },
    dessinerOmbre: (ctx, env) => ombreSuspendue(ctx, houppier, 1.6, env),
  };
}

function cloture(x0: number, x1: number, y: number): ObjetScene {
  const poteaux = Array.from({ length: Math.round((x1 - x0) / 1.1) + 1 }, (_, i) => rectangle(x0 + i * 1.1, y, 0.17, 0.17, i));
  const lisse = rectangle((x0 + x1) / 2, y, x1 - x0, 0.09, 0.01);
  return {
    couche: 'exterieurBas',
    dessiner(ctx) {
      planches(ctx, lisse, { teinte: PALETTE.boisClair, largeur: 0.1 });
      contourEncre(ctx, lisse, { ep: 0.028 });
      for (const p of poteaux) {
        polygoneEncre(ctx, p, PALETTE.bois, { ep: 0.03, graine: p[0]!.x });
        biseau(ctx, p, 0.05, 0.9);
      }
    },
    dessinerOmbre(ctx, env) {
      ombreVolume(ctx, lisse, 0.8, env);
      for (const p of poteaux) ombreVolume(ctx, p, 1, env);
    },
  };
}

function lampadaire(x: number, y: number): ObjetScene {
  const pied = rectangle(x, y, 0.34, 0.34);
  return {
    couche: 'exterieurHaut',
    dessiner(ctx, env) {
      ombreContact(ctx, pied, 0.12, 0.4);
      polygoneEncre(ctx, pied, PALETTE.fer);
      biseau(ctx, pied, 0.05, 1);
      ligneEncre(ctx, { x, y }, { x: x + 0.45, y: y + 0.1 }, { ep: 0.06, effile: false });
      ovaleEncre(ctx, x + 0.45, y + 0.1, 0.16, 0.16, env.nuit > 0.3 ? PALETTE.vitreEclairee : PALETTE.or, { ep: 0.04 });
    },
    dessinerOmbre: (ctx, env) => ombreVolume(ctx, rectangle(x, y, 0.1, 0.1), 2.6, env),
    lumieres: () => [lumiereFlamme(x + 0.45, y + 0.1, 4.2, 1.1)],
  };
}

export const vignettes: Vignette[] = [
  { titre: 'Arbre', largeurM: 5, hauteurM: 5, construire: () => [arbre(2.3, 2.2, 1.7, 5)] },
  { titre: 'Clôture', largeurM: 5, hauteurM: 5, construire: () => [cloture(0.3, 4.7, 2.5)] },
  { titre: 'Lampadaire', largeurM: 5, hauteurM: 5, construire: () => [lampadaire(2.3, 2.2)] },
];
