import { hacher } from '../alea';
import type { Vec } from '../contrat';
import { contourEncre, polyligneEncre, remplir, tracer } from '../encre';
import { courbe, ovale, polygoneRegulier, rectangle, rectangleArrondi } from '../formes';
import { ferrure, filet, latte, moellon, onduler, plateau, poteau, rivet } from '../meubles/outils';
import { PALETTE, alpha, assombrir, eclaircir } from '../palette';
import { ardoises, bardeaux, voilePeint } from '../textures';
import { biseau, eclairerPan, ombreContact, ombreInterne, ombreSuspendue, ombreVolume } from '../volume';
import { type Ctx, anneauPierres, bloc, bosse, cadrePierres, dans, herbes, objet, ombreEntre, tige, volute } from './outils';
import { ecrire } from './ecriture';
import type { DessinPose } from './registre';

/**
 * Ce qui se lit : panneaux, enseignes, horloges. Vus strictement du dessus ils ne seraient qu'un trait :
 * comme sur les cartes peintes, leur face est couchée vers le joueur, le haut vers y négatif.
 */

// ---------------------------------------------------------------- Panneau

export const panneau: DessinPose = (d) => {
  const { fiche, graine, modele, usure } = d;
  const { l, h, hauteur: H } = fiche;
  const bois = d.nuance(d.teinte ?? '#a87443', 1, 0.14);

  if (modele === 0) {
    const fleches = [
      { a: -0.26 + d.tirage(3) * 0.12, L: 0.53, w: 0.17, c: d.nuance(eclaircir(bois, 0.2), 4, 0.1) },
      { a: Math.PI - 0.5 + d.tirage(5) * 0.24, L: 0.47, w: 0.155, c: d.nuance(eclaircir(bois, 0.08), 6, 0.12) },
    ];
    const forme = (f: (typeof fleches)[number]): Vec[] => [
      { x: -0.08, y: -f.w / 2 }, { x: f.L - 0.11, y: -f.w / 2 }, { x: f.L, y: 0 }, { x: f.L - 0.11, y: f.w / 2 }, { x: -0.08, y: f.w / 2 }, { x: -0.05, y: 0 },
    ];
    const pierres = [0, 1, 2, 3, 4].map((i) => {
      const a = (i / 5) * 6.283 + d.tirage(20 + i) * 0.4;
      return ovale(Math.cos(a) * 0.14, Math.sin(a) * 0.13, 0.075, 0.055, graine + i, 0.12, a + 1.57, 10);
    });
    return [
      objet('exterieurBas', [ovale(0, 0, 0.17, 0.16)], (ctx) => {
        herbes(ctx, ovale(0, 0, 0.18, 0.17), graine, 0.9);
        pierres.forEach((p, i) => moellon(ctx, p, PALETTE.pierre, graine + i, { rond: true }));
      }, (ctx, env) => ombreVolume(ctx, ovale(0, 0, 0.055, 0.055), H, env)),
      objet('exterieurHaut', [], (ctx, env) => {
        [...fleches].reverse().forEach((f, i) => dans(ctx, 0, 0, f.a, () => {
          const p = forme(f);
          ombreContact(ctx, p, 0.05, 0.5);
          remplir(ctx, p, f.c);
          ctx.save();
          tracer(ctx, p);
          ctx.clip();
          for (let k = 0; k < 6; k++) filet(ctx, [{ x: hacher(graine, i, k) * 0.2, y: (k / 5 - 0.5) * f.w }, { x: 0.2 + hacher(graine, i, k, 1) * 0.3, y: (k / 5 - 0.5) * f.w + 0.006 }], alpha(assombrir(f.c, 0.6), 0.5), 0.008);
          ctx.restore();
          biseau(ctx, p, 0.028, 1);
          // La grande flèche porte le texte du joueur ; sinon, des lettres réduites à des jambages.
          if (i === 1 && d.texte?.trim() && d.surface) ecrire(ctx, env, { ...d.surface, ancre: { x: 0.245, y: 0 }, angle: 0 }, d.texte, graine);
          else for (let k = 0; k < 6; k++) {
            if (k === 3) continue;
            const x = 0.115 + k * 0.045;
            polyligneEncre(ctx, [{ x, y: -0.035 }, { x: x + (hacher(graine, i, k, 4) - 0.5) * 0.03, y: 0.035 }], { ep: 0.02, graine: k, couleur: PALETTE.encre });
            if (k % 2) filet(ctx, [{ x, y: 0 }, { x: x + 0.022, y: -0.005 }], PALETTE.encre, 0.012);
          }
          contourEncre(ctx, p, { ep: 0.03, graine: graine + i });
        }));
        poteau(ctx, 0, 0, 0.15, eclaircir(bois, 0.24), graine, true);
        rivet(ctx, 0, 0, 0.016);
      }, (ctx, env) => fleches.forEach((f, i) => {
        const a = f.a;
        ombreSuspendue(ctx, rectangle((Math.cos(a) * f.L) / 2, (Math.sin(a) * f.L) / 2, f.L, 0.07, a), H * (0.95 - i * 0.15), env);
      })),
    ];
  }

  const planche = rectangle(0, 0.07, l - 0.12, 0.36);
  const toit = rectangle(0, -h / 2 + 0.1, l, 0.19);
  const tuile = d.nuance(PALETTE.toitBardeau, 7, 0.13);
  const pieds = [-1, 1].map((s) => ({ x: s * (l / 2 - 0.05), y: 0.05 }));
  return [
    objet('exterieurBas', pieds.map((p) => ovale(p.x, p.y, 0.08, 0.08)), (ctx) => {
      for (const p of pieds) herbes(ctx, ovale(p.x, p.y, 0.08, 0.08), graine + p.x, 0.9);
    }, (ctx, env) => {
      for (const p of pieds) ombreVolume(ctx, ovale(p.x, p.y, 0.045, 0.045), H, env);
      ombreEntre(ctx, rectangle(0, 0, l - 0.1, 0.05), H * 0.45, H, env);
    }),
    objet('exterieurHaut', [], (ctx, env) => {
      ombreContact(ctx, planche, 0.06, 0.5);
      plateau(ctx, 0, 0.07, l - 0.12, 0.36, 3, bois, { graine, usure });
      ombreInterne(ctx, planche, 0.05, 0.4);
      // Avis cloués : parchemins de tailles différentes, un sceau, un portrait.
      const avis = [[-0.29, 0.08, 0.17, 0.24], [-0.06, 0.1, 0.21, 0.2], [0.18, 0.06, 0.15, 0.19], [0.33, 0.12, 0.13, 0.2]] as const;
      avis.forEach(([x, y, w, t], i) => {
        const a = (hacher(graine, i, 11) - 0.5) * 0.34;
        dans(ctx, x, y, a, () => {
          const p = rectangle(0, 0, w, t).map((q, k) => ({ x: q.x + (hacher(graine, i, k, 12) - 0.5) * 0.014, y: q.y + (hacher(graine, i, k, 13) - 0.5) * 0.014 }));
          ombreContact(ctx, p, 0.022, 0.5);
          remplir(ctx, p, d.nuance('#efdfb2', 30 + i, 0.09));
          biseau(ctx, p, 0.015, 0.5);
          if (i === 2) {
            remplir(ctx, ovale(0, -0.01, 0.035, 0.042, graine, 0.04), alpha(PALETTE.encreDouce, 0.75));
            filet(ctx, [{ x: -0.045, y: 0.06 }, { x: 0.045, y: 0.06 }], PALETTE.encre, 0.014);
          } else for (let k = 0; k < 4; k++) filet(ctx, [{ x: -w * 0.34, y: -t * 0.24 + k * t * 0.15 }, { x: w * (0.34 - 0.25 * hacher(graine, i, k, 14)), y: -t * 0.24 + k * t * 0.15 }], alpha(PALETTE.encre, 0.75), k ? 0.009 : 0.016);
          if (i === 1) bosse(ctx, ovale(w * 0.25, t * 0.32, 0.026, 0.025, graine, 0.1), PALETTE.tissuRouge, graine, { ep: 0.01, ombre: 0.01 });
          contourEncre(ctx, p, { ep: 0.014, graine: graine + i });
          rivet(ctx, 0, -t / 2 + 0.018, 0.009);
        });
      });
      if (d.texte?.trim() && d.surface) {
        // L'avis du joueur, en grand par-dessus les autres.
        const { ancre, largeur, hauteur } = d.surface;
        const avisJoueur = onduler(rectangle(ancre.x, ancre.y, largeur + 0.08, hauteur + 0.08), 0.005, graine, 0.06);
        ombreContact(ctx, avisJoueur, 0.035, 0.55);
        remplir(ctx, avisJoueur, d.nuance('#f1e2b8', 38, 0.05));
        voilePeint(ctx, avisJoueur, { graine, force: 0.3, taille: 0.8 });
        biseau(ctx, avisJoueur, 0.014, 0.5);
        ecrire(ctx, env, d.surface, d.texte, graine);
        contourEncre(ctx, avisJoueur, { ep: 0.018, graine });
        for (const s of [-1, 1]) rivet(ctx, ancre.x + s * (largeur / 2 + 0.015), ancre.y - hauteur / 2 - 0.015, 0.011);
      }
      contourEncre(ctx, planche, { ep: 0.032, graine });
      for (const p of pieds) latte(ctx, p.x, p.y, 0.42, 0.09, eclaircir(bois, 0.16), { angle: Math.PI / 2, graine: graine + p.x, usure, ep: 0.028, relief: 1 });
      ombreContact(ctx, toit, 0.07, 0.5);
      bardeaux(ctx, toit, { angle: Math.PI / 2, teinte: tuile, graine, rang: 0.1, largeur: 0.11, usure });
      eclairerPan(ctx, toit, Math.PI / 2, 0.3);
      latte(ctx, 0, -h / 2 + 0.03, l + 0.02, 0.055, eclaircir(tuile, 0.25), { graine: graine + 9, ep: 0.02 });
      contourEncre(ctx, toit, { ep: 0.032, graine });
    }, () => {}),
  ];
};

// ---------------------------------------------------------------- Enseigne

/** Chope mousseuse vue de profil, comme sur une enseigne peinte. */
function peindreChope(ctx: Ctx, graine: number): void {
  const anse: Vec[] = [{ x: 0.08, y: -0.05 }, { x: 0.155, y: -0.045 }, { x: 0.155, y: 0.07 }, { x: 0.08, y: 0.08 }];
  filet(ctx, anse, PALETTE.encre, 0.055);
  filet(ctx, anse, '#c08a4a', 0.026);
  const corps = [{ x: -0.1, y: -0.07 }, { x: 0.095, y: -0.07 }, { x: 0.085, y: 0.135 }, { x: -0.09, y: 0.135 }];
  bloc(ctx, corps, '#b67a3c', graine, { ep: 0.024, biseau: 0.025, ombre: 0.01 });
  for (const x of [-0.045, 0.0, 0.045]) filet(ctx, [{ x, y: -0.06 }, { x, y: 0.125 }], alpha(PALETTE.encre, 0.5), 0.01);
  for (const y of [-0.02, 0.095]) {
    filet(ctx, [{ x: -0.095, y }, { x: 0.09, y }], PALETTE.encre, 0.03);
    filet(ctx, [{ x: -0.095, y }, { x: 0.09, y }], '#8f8d95', 0.016);
  }
  const mousse = [[-0.09, -0.085, 0.045], [-0.03, -0.11, 0.055], [0.04, -0.105, 0.05], [0.09, -0.08, 0.04], [-0.06, -0.06, 0.035], [0.02, -0.065, 0.04]] as const;
  for (const [x, y, r] of mousse) remplir(ctx, ovale(x, y, r + 0.013, r + 0.013, 1, 0, 0, 18), PALETTE.encre);
  for (const [x, y, r] of mousse) remplir(ctx, ovale(x, y, r, r, 1, 0, 0, 18), '#fdf6de');
}

/** Paire de ciseaux ouverts. */
function peindreCiseaux(ctx: Ctx, graine: number): void {
  for (const s of [-1, 1]) {
    const lame = [{ x: s * 0.012, y: 0.02 }, { x: -s * 0.028, y: 0.02 }, { x: -s * 0.112, y: -0.17 }, { x: -s * 0.085, y: -0.155 }];
    remplir(ctx, lame, '#dfe1e2');
    contourEncre(ctx, lame, { ep: 0.018, graine });
    const anneau = ovale(s * 0.065, 0.115, 0.044, 0.058, graine, 0.01, -s * 0.45, 24);
    polyligneEncre(ctx, [{ x: -s * 0.006, y: 0.01 }, { x: s * 0.035, y: 0.07 }], { ep: 0.044, graine });
    filet(ctx, anneau, PALETTE.encre, 0.046, true);
    filet(ctx, anneau, '#e2b03c', 0.022, true);
    filet(ctx, [{ x: -s * 0.006, y: 0.01 }, { x: s * 0.035, y: 0.07 }], '#e2b03c', 0.02);
  }
  rivet(ctx, 0, 0.015, 0.016, PALETTE.or);
}

/** Bretzel doré, grains de sel. */
function peindreBretzel(ctx: Ctx, graine: number): void {
  // Deux lobes en haut, un ventre en bas, les bouts croisés au milieu.
  const chemin = courbe(
    ([[0.1, 0.1], [0.045, 0.025], [-0.045, -0.055], [-0.105, -0.115], [-0.17, -0.06], [-0.15, 0.05], [-0.075, 0.13], [0, 0.145], [0.075, 0.13], [0.15, 0.05], [0.17, -0.06], [0.105, -0.115], [0.045, -0.055], [-0.045, 0.025], [-0.1, 0.1]] as const).map(([x, y]) => ({ x, y })),
    6,
  );
  filet(ctx, chemin, PALETTE.encre, 0.074);
  filet(ctx, chemin, '#b8712c', 0.05);
  filet(ctx, chemin.map((p) => ({ x: p.x - 0.007, y: p.y - 0.009 })), '#e3a552', 0.02);
  // Le brin du dessus au croisement.
  filet(ctx, chemin.slice(-15, -4), PALETTE.encre, 0.07);
  filet(ctx, chemin.slice(-17, -2), '#c27d34', 0.046);
  filet(ctx, chemin.slice(-16, -3).map((p) => ({ x: p.x - 0.006, y: p.y - 0.008 })), '#eab468', 0.018);
  ctx.fillStyle = '#fffaf0';
  ctx.beginPath();
  for (let i = 0; i < 16; i++) {
    const p = chemin[Math.floor(hacher(graine, i, 3) * chemin.length)]!;
    const [x, y] = [p.x + (hacher(graine, i, 4) - 0.5) * 0.02, p.y + (hacher(graine, i, 5) - 0.5) * 0.02];
    ctx.moveTo(x + 0.007, y);
    ctx.arc(x, y, 0.007, 0, 7);
  }
  ctx.fill();
}

export const enseigne: DessinPose = (d) => {
  const { fiche, graine, modele } = d;
  const H = fiche.hauteur;
  const portee = fiche.portee ?? 0.95;
  const fer = d.nuance(PALETTE.fer, 1);
  const cy = 0.58;
  const fonds = ['#3f6b52', '#8f3a34', '#3e5f86'];
  const champ = d.nuance(d.teinte ?? fonds[modele]!, 2, 0.12);
  const forme =
    modele === 0
      ? ovale(0, cy, 0.265, 0.265, graine, 0.008, 0, 40)
      : modele === 1
        ? [{ x: -0.225, y: cy - 0.25 }, { x: 0.225, y: cy - 0.25 }, { x: 0.235, y: cy + 0.04 }, { x: 0.16, y: cy + 0.19 }, { x: 0, y: cy + 0.285 }, { x: -0.16, y: cy + 0.19 }, { x: -0.235, y: cy + 0.04 }]
        : rectangleArrondi(0, cy, 0.52, 0.46, 0.09);
  const interieur = forme.map((p) => ({ x: p.x * 0.85, y: cy + (p.y - cy) * 0.85 }));
  const panneauPeint = (ctx: Ctx): void => {
    remplir(ctx, forme, d.nuance(modele === 1 ? PALETTE.or : PALETTE.boisDore, 3, 0.1));
    biseau(ctx, forme, 0.03, 1);
    remplir(ctx, interieur, champ);
    voilePeint(ctx, interieur, { graine, force: 0.4, taille: 0.9 });
    ombreInterne(ctx, interieur, 0.035, 0.45);
    contourEncre(ctx, interieur, { ep: 0.018, graine });
    dans(ctx, 0, cy + (modele === 1 ? -0.005 : 0.005), 0, () => [peindreChope, peindreCiseaux, peindreBretzel][modele]!(ctx, graine), 1.05);
    contourEncre(ctx, forme, { ep: 0.034, graine });
  };
  if (d.decroche) {
    // À plat par terre, là où elle pendait ; ses deux anneaux et un bout de chaîne traînent au-dessus.
    const a = (d.tirage(21) - 0.5) * 0.8;
    const pose = (p: Vec): Vec => ({ x: Math.cos(a) * p.x - Math.sin(a) * (p.y - cy), y: cy + Math.sin(a) * p.x + Math.cos(a) * (p.y - cy) });
    return [objet('exterieurBas', [], (ctx) => {
      ctx.translate(0, cy);
      ctx.rotate(a);
      ctx.translate(0, -cy);
      ombreContact(ctx, forme, 0.06, 0.45);
      for (const s of [-1, 1]) {
        const n = 2 + Math.floor(d.tirage(23 + s) * 3);
        for (let i = n; i >= 0; i--) {
          const maillon = ovale(s * (0.14 + i * 0.016 * (d.tirage(26 + s) * 4 - 1)), cy - 0.262 - i * 0.034, i % 2 ? 0.009 : 0.017, 0.022, 1, 0, s * i * 0.25, 14);
          filet(ctx, maillon, PALETTE.encre, 0.024, true);
          filet(ctx, maillon, eclaircir(fer, 0.4), 0.01, true);
        }
      }
      panneauPeint(ctx);
    }, (ctx, env) => ombreVolume(ctx, forme.map(pose), 0.06, env))];
  }
  return [
    objet('exterieurHaut', [], (ctx) => {
      ferrure(ctx, 0, 0.03, 0.3, 0.075, { couleur: fer, graine, rivets: 2 });
      for (const s of [-1, 1]) tige(ctx, volute(0.05, 0.34, s), 0.026, fer, graine + s);
      tige(ctx, [{ x: 0, y: 0.04 }, { x: 0, y: portee - 0.05 }], 0.05, fer, graine);
      bosse(ctx, ovale(0, portee - 0.045, 0.045, 0.045, graine, 0.02), PALETTE.or, graine, { ep: 0.018, ombre: 0.02 });
      for (const s of [-1, 1]) filet(ctx, [{ x: 0, y: cy - 0.33 }, { x: s * 0.15, y: cy - 0.2 }], PALETTE.encre, 0.024);
      ombreContact(ctx, forme, 0.07, 0.5);
      panneauPeint(ctx);
    }, (ctx, env) => {
      ombreSuspendue(ctx, rectangle(0, portee / 2, 0.06, portee), H, env);
      ombreEntre(ctx, rectangle(0, cy, 0.07, 0.5), H - 0.65, H - 0.1, env);
    }),
  ];
};

// ---------------------------------------------------------------- Horloge

/** Cadran couché vers le ciel ; les aiguilles suivent l'heure de la scène. */
function cadran(ctx: Ctx, r: number, heure: number, o: { fond: string; chiffres: string; aiguilles: string; anneau: string; graine: number }): void {
  const { graine } = o;
  const anneau = ovale(0, 0, r, r, graine, 0.004, 0, 48);
  ombreContact(ctx, anneau, 0.05, 0.55);
  remplir(ctx, anneau, o.anneau);
  biseau(ctx, anneau, 0.03, 1);
  contourEncre(ctx, anneau, { ep: 0.03, graine });
  const face = ovale(0, 0, r * 0.85, r * 0.85, graine, 0.004, 0, 44);
  remplir(ctx, face, o.fond);
  voilePeint(ctx, face, { graine, force: 0.3, taille: 0.8 });
  ombreInterne(ctx, face, 0.045, 0.4);
  contourEncre(ctx, face, { ep: 0.018, graine });
  filet(ctx, ovale(0, 0, r * 0.52, r * 0.52, 1, 0, 0, 36), alpha(o.chiffres, 0.6), 0.01, true);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * 6.283 - Math.PI / 2;
    dans(ctx, Math.cos(a) * r * 0.68, Math.sin(a) * r * 0.68, a + Math.PI / 2, () => {
      if (i % 3 === 0) for (const x of [-0.013, 0.013]) filet(ctx, [{ x, y: -r * 0.11 }, { x, y: r * 0.11 }], o.chiffres, 0.016);
      else filet(ctx, [{ x: 0, y: -r * 0.09 }, { x: 0, y: r * 0.06 }], o.chiffres, 0.014);
    });
  }
  const main = (tour: number, L: number, w: number): void => dans(ctx, 0, 0, tour * 6.283, () => {
    const f = [{ x: -w * 0.5, y: r * 0.12 }, { x: w * 0.5, y: r * 0.12 }, { x: w * 0.6, y: -L * 0.6 }, { x: w * 1.4, y: -L * 0.62 }, { x: 0, y: -L }, { x: -w * 1.4, y: -L * 0.62 }, { x: -w * 0.6, y: -L * 0.6 }];
    ombreContact(ctx, f, 0.018, 0.5);
    remplir(ctx, f, o.aiguilles);
    filet(ctx, f, PALETTE.encre, 0.01, true);
  });
  main((heure % 12) / 12, r * 0.5, 0.034);
  main(heure % 1, r * 0.76, 0.022);
  bosse(ctx, ovale(0, 0, 0.026, 0.026, 1, 0), PALETTE.or, graine, { ep: 0.012, ombre: 0.01 });
}

export const horlogePublique: DessinPose = (d) => {
  const { fiche, graine, modele, usure } = d;
  const R = fiche.rayon;
  const H = fiche.hauteur;
  const pierre = d.nuance(d.teinte ?? PALETTE.pierreClaire, 1, 0.07);

  if (modele === 0) {
    const c = (k: number): Vec[] => rectangle(0, 0, R * 2 * k, R * 2 * k);
    return [
      objet('exterieurBas', [c(1)], (ctx) => {
        herbes(ctx, c(1), graine, 0.25);
        cadrePierres(ctx, c(1), c(0.7), 2, assombrir(pierre, 0.14), graine, 0.022);
        contourEncre(ctx, c(1), { ep: 0.038, graine });
      }, (ctx, env) => ombreVolume(ctx, c(1), 0.35, env)),
      objet('exterieurHaut', [], (ctx, env) => {
        ombreContact(ctx, c(0.82), 0.07, 0.55);
        bloc(ctx, c(0.82), pierre, graine, { ep: 0.034, biseau: 0.05 });
        cadrePierres(ctx, c(0.8), c(0.6), 3, eclaircir(pierre, 0.1), graine + 9, 0.014);
        cadran(ctx, R * 0.66, env.heure, { fond: '#f3e8cb', chiffres: PALETTE.encre, aiguilles: '#2f2a3a', anneau: d.nuance('#c9963c', 3, 0.08), graine });
        // Pinacles d'angle en pointe de diamant.
        for (const x of [-1, 1]) for (const y of [-1, 1]) {
          const p = rectangle(x * R * 0.72, y * R * 0.72, 0.19, 0.19);
          bloc(ctx, p, eclaircir(pierre, 0.12), graine + x, { ep: 0.026, biseau: 0.05 });
          for (const q of p) filet(ctx, [q, { x: x * R * 0.72, y: y * R * 0.72 }], alpha(PALETTE.encre, 0.6), 0.012);
          bosse(ctx, ovale(x * R * 0.72, y * R * 0.72, 0.028, 0.028, 1, 0), PALETTE.or, graine, { ep: 0.012, ombre: 0.015 });
        }
      }, (ctx, env) => ombreVolume(ctx, c(0.82), H, env)),
    ];
  }

  const oct = (r: number): Vec[] => polygoneRegulier(0, 0, r, 8, Math.PI / 8);
  const toit = oct(R * 0.94);
  const creux = oct(R * 0.66);
  const ardoise = d.nuance(PALETTE.toitArdoise, 5, 0.1);
  return [
    objet('exterieurBas', [ovale(0, 0, R, R)], (ctx) => {
      herbes(ctx, ovale(0, 0, R, R), graine, 0.25);
      anneauPierres(ctx, R * 0.6, R * 1.04, 12, assombrir(pierre, 0.1), graine, { ep: 0.022, saillie: 0.012 });
      contourEncre(ctx, ovale(0, 0, R * 1.03, R * 1.03, graine, 0.006, 0, 44), { ep: 0.036, graine });
    }, (ctx, env) => ombreVolume(ctx, ovale(0, 0, R, R), 0.4, env)),
    objet('exterieurHaut', [], (ctx, env) => {
      ombreContact(ctx, toit, 0.08, 0.55);
      // Jupe d'ardoise à huit pans autour du cadran.
      for (let i = 0; i < 8; i++) {
        const j = (i + 1) % 8;
        const pan = [creux[i]!, toit[i]!, toit[j]!, creux[j]!];
        const a = Math.PI / 8 + ((i + 0.5) / 8) * 6.283;
        ardoises(ctx, pan, { angle: a, teinte: ardoise, graine: graine + i, rang: 0.085, largeur: 0.1, usure });
        eclairerPan(ctx, pan, a, 0.5);
        filet(ctx, [creux[i]!, toit[i]!], PALETTE.encre, 0.034);
        filet(ctx, [creux[i]!, toit[i]!], eclaircir(ardoise, 0.35), 0.015);
      }
      contourEncre(ctx, toit, { ep: 0.034, graine });
      cadran(ctx, R * 0.69, env.heure, { fond: d.nuance('#2f4f86', 4, 0.08), chiffres: '#f0c659', aiguilles: '#f5d880', anneau: d.nuance(PALETTE.or, 3, 0.06), graine });
      for (const p of toit) bosse(ctx, ovale(p.x, p.y, 0.028, 0.028, 1, 0), PALETTE.or, graine, { ep: 0.012, ombre: 0.012 });
    }, (ctx, env) => ombreVolume(ctx, oct(R * 0.8), H, env)),
  ];
};
