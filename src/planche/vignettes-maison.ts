import type { ObjetScene, Vec } from '../rendu/contrat';
import { TRAIT, contourEncre, ligneEncre, tracer } from '../rendu/encre';
import { decaler, rectangle } from '../rendu/formes';
import { lumiereOuverture, lumierePiece } from '../rendu/lumieres';
import { creerMeuble } from '../rendu/meubles';
import { PALETTE } from '../rendu/palette';
import { blocsPierre, planches, tuiles } from '../rendu/textures';
import { biseau, eclairerPan, ombreContact, ombreInterne, ombreVolume } from '../rendu/volume';
import type { Vignette } from './vignette';

/** PROVISOIRE : à remplacer par le sous-agent « Maison ». Montre l'usage du kit sur une pièce et un toit. */
const E = 0.32;

function interieur(): ObjetScene[] {
  const piece = rectangle(3.5, 2.75, 5, 3.6);
  const dehors = decaler(piece, E);
  const murs = piece.map((a, i) => {
    const b = piece[(i + 1) % 4]!;
    return { poly: [a, b, dehors[(i + 1) % 4]!, dehors[i]!], angle: Math.atan2(b.y - a.y, b.x - a.x) };
  });
  return [
    {
      couche: 'plancher',
      dessiner(ctx) {
        ombreContact(ctx, dehors, 0.35, 0.4);
        planches(ctx, dehors, { graine: 3, teinte: PALETTE.boisDore });
        ombreInterne(ctx, piece, 0.5, 0.5);
      },
    },
    ...creerMeuble('tapis', 3.6, 2.9, 0, { l: 2.2, h: 1.5 }),
    ...creerMeuble('table_bois', 3.6, 2.9, 0.12, { graine: 4 }),
    ...creerMeuble('lit_bois', 1.75, 2.1, 0, { graine: 2 }),
    ...creerMeuble('coffre', 5.3, 1.3, 0, { graine: 6 }),
    {
      couche: 'mur',
      dessiner(ctx) {
        murs.forEach((m, i) => blocsPierre(ctx, m.poly, { graine: 5 + i, angle: m.angle, hauteur: E, largeur: 0.5 }));
        contourEncre(ctx, dehors, { ep: TRAIT.fort, graine: 1 });
        contourEncre(ctx, piece, { ep: TRAIT.moyen, graine: 2 });
        for (const p of decaler(piece, E / 2)) {
          const poteau = rectangle(p.x, p.y, 0.44, 0.44);
          planches(ctx, poteau, { teinte: PALETTE.bois, largeur: 0.44, graine: p.x });
          biseau(ctx, poteau, 0.07, 0.8);
          contourEncre(ctx, poteau, { ep: TRAIT.moyen, graine: 3 });
        }
      },
      dessinerOmbre(ctx, env) {
        // Ombre dehors : le volume entier, moins l'intérieur de la pièce, qui n'en reçoit qu'une courte.
        ctx.save();
        ctx.beginPath();
        ctx.rect(-50, -50, 100, 100);
        piece.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
        ctx.closePath();
        ctx.clip('evenodd');
        ombreVolume(ctx, dehors, 2.4, env);
        ctx.restore();
        ctx.save();
        tracer(ctx, piece);
        ctx.clip();
        for (const m of murs) ombreVolume(ctx, m.poly, 0.6, env);
        ctx.restore();
      },
      lumieres: () => [lumierePiece(decaler(piece, E * 0.6), 3.6, 2.9), lumiereOuverture(3.5, 4.55 + E, Math.PI / 2, 1.1)],
    },
  ];
}

function toit(): ObjetScene[] {
  const a: Vec[] = [{ x: 0.6, y: 0.6 }, { x: 6.4, y: 0.6 }, { x: 6.4, y: 2.75 }, { x: 0.6, y: 2.75 }];
  const b: Vec[] = [{ x: 0.6, y: 2.75 }, { x: 6.4, y: 2.75 }, { x: 6.4, y: 4.9 }, { x: 0.6, y: 4.9 }];
  const tout = rectangle(3.5, 2.75, 5.8, 4.3);
  return [
    {
      couche: 'toit',
      dessiner(ctx) {
        tuiles(ctx, a, { graine: 2, angle: -Math.PI / 2 });
        eclairerPan(ctx, a, -Math.PI / 2, 0.3);
        tuiles(ctx, b, { graine: 7, angle: Math.PI / 2 });
        eclairerPan(ctx, b, Math.PI / 2, 0.45);
        contourEncre(ctx, tout, { ep: TRAIT.fort });
        const faite = rectangle(3.5, 2.75, 5.9, 0.24);
        blocsPierre(ctx, faite, { hauteur: 0.24, largeur: 0.42, graine: 3 });
        contourEncre(ctx, faite, { ep: TRAIT.moyen });
        ligneEncre(ctx, { x: 0.6, y: 2.9 }, { x: 6.4, y: 2.9 }, { ep: 0.05, graine: 4 });
      },
      dessinerOmbre: (ctx, env) => ombreVolume(ctx, tout, 2.8, env),
    },
  ];
}

export const vignettes: Vignette[] = [
  { titre: 'Maison : le toit', largeurM: 7.6, hauteurM: 6.4, construire: toit },
  { titre: "Maison : l'intérieur", largeurM: 7.6, hauteurM: 6.4, construire: interieur },
];
