import { bruit1, creerAlea, hacher } from '../alea';
import type { ObjetScene, Vec } from '../contrat';
import { ajouter, contourEncre, polyligneEncre, remplir, tracer } from '../encre';
import { creerFeuillage, ombreFeuillage, peindreFeuillage } from '../exterieur/feuillage';
import { courbe, ovale, ruban } from '../formes';
import { PALETTE, alpha, assombrir, eclaircir, melanger, varierDe } from '../palette';
import { voilePeint } from '../textures';
import { ombreContact, ombreInterne, ombreVolume, versLumiere } from '../volume';
import { type Ctx, dans, eparpiller, fougeres, lichens, mousser, neigeDe, neiger, rampe, tacheDeSol, touffes } from './outils';
import type { DessinLieu } from './registre';

/** Arbre ancien : tronc immense et creux au centre, couronne ouverte pour qu'on le voie. */

const ECORCE = '#7d5a40';

/** Membre de bois effilé (racine ou branche) le long d'une courbe. */
interface Membre {
  axe: Vec[];
  forme: Vec[];
  l: number;
}
function membre(points: readonly Vec[], l0: number, l1: number): Membre {
  const axe = courbe(points, 7);
  const n = axe.length - 1;
  const forme = ruban(axe, 1).map((p, i) => {
    const j = i <= n ? i : 2 * n + 1 - i;
    const t = j / n;
    const e = (l0 + (l1 - l0) * Math.sqrt(t)) * (1 + 0.16 * bruit1(j * 0.6, l0 * 10 + (i <= n ? 0 : 5)));
    return { x: axe[j]!.x + (p.x - axe[j]!.x) * e, y: axe[j]!.y + (p.y - axe[j]!.y) * e };
  });
  return { axe, forme, l: l0 };
}

/** Membre courbe partant de (x, y) dans la direction a. */
function pousser(x: number, y: number, a: number, longueur: number, tors: number, graine: number, l0: number, l1: number): Membre {
  const pts: Vec[] = [{ x, y }];
  for (let i = 0; i < 5; i++) {
    a += (hacher(i, graine, 21) - 0.5) * tors;
    const p = pts[i]!;
    pts.push({ x: p.x + (Math.cos(a) * longueur) / 5, y: p.y + (Math.sin(a) * longueur) / 5 });
  }
  return membre(pts, l0, l1);
}

function peindreMembre(ctx: Ctx, m: Membre, teinte: string, graine: number, contact = 0.2): void {
  const L = versLumiere(ctx);
  if (contact) ombreContact(ctx, m.forme, contact, 0.4);
  contourEncre(ctx, m.forme, { ep: 0.085, graine });
  remplir(ctx, m.forme, teinte);
  ctx.save();
  tracer(ctx, m.forme);
  ctx.clip();
  // Rond comme un bras : clair vers la lumière, sombre au revers.
  ctx.lineCap = 'round';
  const cote = (k: number, c: string, ep: number): void => {
    ctx.beginPath();
    ajouter(ctx, m.axe.map((p) => ({ x: p.x + L.x * m.l * k, y: p.y + L.y * m.l * k })), false);
    ctx.strokeStyle = c;
    ctx.lineWidth = ep;
    ctx.stroke();
  };
  cote(-0.52, alpha(PALETTE.fondOmbre, 0.38), m.l * 0.62);
  cote(0.3, alpha(PALETTE.jour, 0.26), m.l * 0.34);
  for (let i = 0; i < 5; i++) {
    const k = (i / 4 - 0.5) * 0.8;
    const deb = Math.floor(hacher(i, graine, 22) * m.axe.length * 0.4);
    polyligneEncre(ctx, m.axe.slice(deb, deb + Math.floor(m.axe.length * 0.6)).map((p, j) => ({ x: p.x + Math.sin(j) * 0.01 - L.y * m.l * k * 0.9, y: p.y + L.x * m.l * k * 0.9 })), { ep: 0.022, graine: graine + i, couleur: alpha(PALETTE.encre, 0.6), effile: true });
  }
  ctx.restore();
}

export const arbreAncien: DessinLieu = (d) => {
  const { graine, climat, modele } = d;
  const alea = creerAlea(graine);
  const foudroye = modele === 1;
  const teinte = foudroye ? melanger(ECORCE, PALETTE.pierreGrise, 0.35) : ECORCE;
  const T = 1.45;
  const nR = 11;
  const depart = alea.entre(0, 6.283);
  const racines = Array.from({ length: nR }, (_, i) => {
    const a = depart + ((i + alea.entre(-0.2, 0.2)) / nR) * 6.283;
    return pousser(Math.cos(a) * T * 0.7, Math.sin(a) * T * 0.7, a, alea.entre(1.7, 3.1), 1.5, graine + i * 3, alea.entre(0.62, 0.95), 0.07);
  });
  const radicelles = racines.flatMap((r, i) => {
    const p = r.axe[Math.floor(r.axe.length * 0.5)]!;
    const a = Math.atan2(p.y, p.x) + (i % 2 ? 0.7 : -0.7);
    return i % 3 ? [pousser(p.x, p.y, a, alea.entre(0.8, 1.5), 1.6, graine + i * 5 + 1, 0.27, 0.04)] : [];
  });
  const ventre = Array.from({ length: 72 }, (_, i) => {
    const a = (i / 72) * 6.283;
    const e = T * (1 + 0.09 * Math.cos((a - depart) * nR) + 0.05 * Math.sin(a * 3 + graine));
    return { x: Math.cos(a) * e, y: Math.sin(a) * e };
  });
  const creux = ovale(0.12, 0.16, 0.72, 0.58, graine, 0.16, alea.entre(-0.5, 0.5), 26);
  // Maîtresses branches et leurs masses de feuilles ; l'arbre foudroyé n'en garde que d'un côté.
  const nB = 7;
  const mort = (i: number): boolean => foudroye && i >= 3;
  const branches = Array.from({ length: nB }, (_, i) => {
    const a = depart + 0.3 + ((i + alea.entre(-0.12, 0.12)) / nB) * 6.283;
    const l = mort(i) ? alea.entre(2, 3.6) : 3.7;
    return { a, mort: mort(i), m: pousser(Math.cos(a) * T * 0.85, Math.sin(a) * T * 0.85, a, l, 0.75, graine + i * 7 + 2, alea.entre(0.62, 0.8), mort(i) ? 0.24 : 0.2) };
  });
  const rameaux = branches.flatMap((b, i) =>
    [0.4, 0.62, 0.82].flatMap((t, k) => {
      if (b.mort && k === 1) return [];
      const p = b.m.axe[Math.floor((b.m.axe.length - 1) * t)]!;
      return [pousser(p.x, p.y, b.a + (k % 2 ? 0.75 : -0.8) + alea.entre(-0.2, 0.2), b.mort ? alea.entre(0.6, 1.3) : alea.entre(1.3, 2.2), 1.1, graine + i * 11 + k, 0.24, 0.03)];
    }),
  );
  // Les dernières feuilles de l'automne restent rousses au début de l'hiver ; celles du printemps naissent vertes.
  const { printemps = 0, automne = 0, hiver = 0 } = climat?.poids ?? {};
  const or = Math.min(1, automne + (hiver * automne) / (automne + printemps + 0.02));
  const roux = [['#5c2a1c', '#c9742a', '#f0bc4c'], ['#5a3418', '#cf9330', '#f5d668'], ['#54201c', '#b7512a', '#e8a044']] as const;
  const teintes = ([['#0f3a33', '#2c7a3a', '#8fc24a'], ['#20422a', '#4d8430', '#b9cf55'], ['#123d36', '#2f7440', '#86bd55']] as const).map((t, i) => {
    const [creux, base, clair] = t.map((c, k) => melanger(k ? melanger(c, '#a6d04a', 0.2 * printemps) : c, roux[i]![k]!, or * 0.92));
    return { creux: creux!, base: base!, clair: clair! };
  });
  const masses = branches.flatMap((b, i) => {
    if (b.mort) return [];
    const place = (e: number, da: number): Vec => ({ x: Math.cos(b.a + da) * e, y: Math.sin(b.a + da) * e });
    const boule = (p: Vec, r: number, h: number, k: number) => ({ ...p, r, h, f: creerFeuillage([{ x: 0, y: 0, r, h: 0 }], graine + i * 13 + k, { dent: 0.15 }), teintes: teintes[(i + k) % 3]! });
    return [boule(place(alea.entre(4.55, 5.1), alea.entre(-0.12, 0.12)), alea.entre(1.8, 2.35), 5.5, 1), boule(place(alea.entre(3.45, 4.4), alea.entre(0.28, 0.58)), alea.entre(1.05, 1.65), 7.5, 2)];
  }).sort((a, b) => a.h - b.h);
  // Grosse branche arrachée par la foudre, couchée dans l'herbe.
  const tombee = foudroye ? pousser(Math.cos(branches[5]!.a) * 3.4, Math.sin(branches[5]!.a) * 3.4, branches[5]!.a + 1.1, 3.6, 0.6, graine + 99, 0.62, 0.16) : null;
  const eclats = foudroye ? branches.filter((b) => b.mort).map((b) => b.m) : [];
  const mousse = racines.flatMap((r, i) => (i % 2 ? r.axe.filter((_, k) => k > 6 && k % 4 === 0).map((p) => ({ ...p, r: alea.entre(0.12, 0.24) })) : []));
  const tapis = eparpiller(ovale(0, 0, 6.4, 6.2, graine), 80, graine + 4);
  const champignons = Array.from({ length: 9 }, () => {
    const a = alea.entre(0, 6.283);
    const e = alea.entre(1.9, 3.3);
    return { x: Math.cos(a) * e, y: Math.sin(a) * e, r: alea.entre(0.06, 0.13) };
  });
  const objets: ObjetScene[] = [
    {
      couche: 'exterieurBas',
      dessiner(ctx) {
        const neige = neigeDe(climat);
        tacheDeSol(ctx, ovale(0, 0, 5.4, 5.2, graine, 0.07), '#55602f', graine, 0.55, climat);
        tacheDeSol(ctx, ovale(0, 0, 3.3, 3.2, graine, 0.07), '#6b5236', graine + 1, 0.65, climat);
        // Feuilles mortes ; plus nombreuses en automne.
        const nb = tapis.length * (0.35 + 0.65 * (climat?.poids.automne ?? 0));
        tapis.forEach((p, i) => {
          const k = Math.max(0, Math.min(1, nb - i)) * (1 - 0.9 * neige);
          if (k <= 0) return;
          ctx.beginPath();
          ctx.ellipse(p.x, p.y, 0.09 * k, 0.05 * k, hacher(i, graine) * 6.28, 0, 7);
          ctx.fillStyle = varierDe('#b0772e', hacher(i, graine, 1), hacher(i, graine, 2), 0.25);
          ctx.strokeStyle = alpha(PALETTE.encre, 0.6);
          ctx.lineWidth = 0.02;
          ctx.stroke();
          ctx.fill();
        });
        if (tombee) peindreMembre(ctx, tombee, eclaircir(teinte, 0.12), graine + 50);
        radicelles.forEach((r, i) => peindreMembre(ctx, r, teinte, graine + i, 0.1));
        racines.forEach((r, i) => peindreMembre(ctx, r, varierDe(teinte, hacher(i, graine, 3), 0.5, 0.12), graine + i));
        mousser(ctx, mousse, graine, climat);
        [...racines, ...(tombee ? [tombee] : [])].forEach((r, i) => neiger(ctx, r.forme, neige, graine + i, { grain: 1.5, retard: () => 1.35 }));
        for (const c of champignons) {
          ctx.beginPath();
          ctx.arc(c.x, c.y, c.r, 0, 7);
          ctx.fillStyle = melanger('#c9563a', PALETTE.neige, neige * 0.8);
          ctx.strokeStyle = PALETTE.encre;
          ctx.lineWidth = 0.03;
          ctx.stroke();
          ctx.fill();
          ctx.beginPath();
          for (let i = 0; i < 4; i++) {
            ctx.moveTo(c.x + Math.cos(i * 1.7) * c.r * 0.55 + 0.012, c.y + Math.sin(i * 1.7) * c.r * 0.55);
            ctx.arc(c.x + Math.cos(i * 1.7) * c.r * 0.55, c.y + Math.sin(i * 1.7) * c.r * 0.55, 0.014, 0, 7);
          }
          ctx.fillStyle = '#f6ead2';
          ctx.fill();
        }
        touffes(ctx, racines.map((r) => r.axe[r.axe.length - 4]!), 0.22, graine, climat);
        fougeres(ctx, [0.8, 2.6, 4.4].map((a) => ({ x: Math.cos(a) * 2.75, y: Math.sin(a) * 2.75, r: 0.5 })), graine, climat);
      },
      dessinerOmbre(ctx, env) {
        ombreVolume(ctx, ventre, 5, env);
        if (tombee) ombreVolume(ctx, tombee.forme, 0.45, env);
      },
    },
    {
      couche: 'exterieurHaut',
      dessiner(ctx, env) {
        const neige = neigeDe(climat);
        const L = versLumiere(ctx);
        ombreContact(ctx, ventre, 0.45, 0.45);
        rameaux.forEach((r, i) => peindreMembre(ctx, r, melanger(teinte, PALETTE.neige, neige * 0.4), graine + i, 0));
        branches.forEach((b, i) => {
          peindreMembre(ctx, b.m, varierDe(teinte, hacher(i, graine, 4), 0.6, 0.1), graine + i, 0.06);
          neiger(ctx, b.m.forme, neige, graine + i, { grain: 1.6, retard: () => 1.45 });
        });
        // Cassures : bois pâle, en échardes.
        eclats.forEach((m, i) => {
          const p = m.axe[m.axe.length - 1]!;
          const q = m.axe[m.axe.length - 4]!;
          dans(ctx, p.x, p.y, Math.atan2(p.y - q.y, p.x - q.x), () => {
            const e = Array.from({ length: 9 }, (_, k) => ({ x: k % 2 ? 0.34 * hacher(i, k, graine) + 0.1 : -0.1, y: (k / 8 - 0.5) * 0.34 }));
            remplir(ctx, [{ x: -0.24, y: -0.15 }, ...e, { x: -0.24, y: 0.15 }], '#d9b27c');
            contourEncre(ctx, [{ x: -0.24, y: -0.15 }, ...e, { x: -0.24, y: 0.15 }], { ep: 0.035, graine });
          });
        });
        // Le tronc : bourrelet d'écorce rayonnant autour du creux.
        contourEncre(ctx, ventre, { ep: 0.1, graine });
        remplir(ctx, ventre, teinte);
        ctx.save();
        tracer(ctx, ventre);
        ctx.clip();
        for (let i = 0; i < 46; i++) {
          const a = (i / 46) * 6.283 + hacher(i, graine, 5) * 0.1;
          const face = Math.cos(a) * L.x + Math.sin(a) * L.y;
          const [r0, r1] = [0.72 + 0.12 * hacher(i, graine, 6), 1.62];
          const e = 0.075 + 0.03 * hacher(i, graine, 7);
          remplir(ctx, [{ x: Math.cos(a - e * 0.7) * r0, y: Math.sin(a - e * 0.7) * r0 }, { x: Math.cos(a) * (r1 + 0.1), y: Math.sin(a) * (r1 + 0.1) }, { x: Math.cos(a + e * 0.7) * r0, y: Math.sin(a + e * 0.7) * r0 }], face > 0 ? alpha(eclaircir(teinte, 0.35), 0.25 + 0.5 * face) : alpha(assombrir(teinte, 0.5), 0.2 - 0.5 * face));
          polyligneEncre(ctx, [{ x: Math.cos(a + e) * r0, y: Math.sin(a + e) * r0 }, { x: Math.cos(a + e * 1.4) * 1.1, y: Math.sin(a + e * 1.4) * 1.1 }, { x: Math.cos(a + e) * r1, y: Math.sin(a + e) * r1 }], { ep: 0.03, graine: graine + i, couleur: alpha(PALETTE.encre, 0.75), effile: true });
        }
        voilePeint(ctx, ventre, { graine, force: 0.4, taille: 1.6 });
        const pousses = eparpiller(ventre, 15, graine + 8).filter((p) => Math.hypot(p.x, p.y) > 0.95 && p.x < 0.4);
        mousser(ctx, pousses.map((p, i) => ({ ...p, r: 0.12 + 0.12 * hacher(i, graine) })), graine, climat);
        lichens(ctx, eparpiller(ventre, 12, graine + 9).map((p) => ({ ...p, r: 0.1 })), graine);
        neiger(ctx, ventre, neige, graine, { retard: (p) => 1.95 - Math.hypot(p.x, p.y) * 0.5 });
        // Le creux : bois pourri, puis le noir.
        const levre = creux.map((p) => ({ x: p.x * 1.18, y: p.y * 1.18 }));
        remplir(ctx, levre, assombrir(foudroye ? '#5b4a44' : '#a9794e', 0.12));
        contourEncre(ctx, levre, { ep: 0.04, graine });
        remplir(ctx, creux, '#1d1320');
        ombreInterne(ctx, creux, 0.3, 0.75);
        ctx.beginPath();
        ajouter(ctx, creux);
        ctx.clip();
        reflet(ctx, creux, L, teinte);
        ctx.restore();
        contourEncre(ctx, creux, { ep: 0.045, graine });
        if (foudroye) {
          // La blessure noire de l'éclair, ourlée de bois mis à nu.
          const a = branches[4]!.a;
          const eclair = [0.7, 1, 1.25, 1.6, 2.1, 2.7].map((r, i) => ({ x: Math.cos(a + (i % 2 ? 0.14 : -0.1) / r) * r, y: Math.sin(a + (i % 2 ? 0.14 : -0.1) / r) * r }));
          polyligneEncre(ctx, eclair, { ep: 0.26, graine, couleur: '#c79c68', effile: true });
          polyligneEncre(ctx, eclair, { ep: 0.15, graine, couleur: '#1f1418', effile: true });
        }
      },
      dessinerOmbre(ctx, env) {
        const h = 5;
        const leve = (f: readonly Vec[]): Vec[] => f.map((p) => ({ x: p.x + env.ombre.dx * h, y: p.y + env.ombre.dy * h }));
        for (const b of branches) ombreVolume(ctx, leve(b.m.forme), 0.5, env);
        for (const r of rameaux) ombreVolume(ctx, leve(r.forme), 0.3, env);
      },
    },
  ];
  // Les masses se dégarnissent l'une après l'autre : l'arbre s'effeuille, il ne devient pas transparent d'un bloc.
  masses.forEach((m, i) => {
    const debut = 0.08 + 0.6 * (((i * 5) % masses.length) / masses.length);
    const opacite = 1 - rampe(debut, debut + 0.24, hiver);
    if (opacite <= 0.004) return;
    const k = 0.72 + 0.28 * opacite;
    objets.push({
      couche: 'exterieurHaut',
      opacite,
      dessiner: (ctx, env) => dans(ctx, m.x, m.y, 0, () => peindreFeuillage(ctx, { ...env, saison: 'ete', climat: undefined }, m.f, m.teintes, { ep: 0.06 }), k),
      dessinerOmbre(ctx, env) {
        // Le rétrécissement ne doit pas toucher la hauteur : on le compense.
        dans(ctx, m.x, m.y, 0, () => ombreFeuillage(ctx, m.f, (m.h * 0.45) / k, m.h / k, { ...env, saison: 'ete', climat: undefined }), k);
      },
    });
  });
  return objets;
};

/** Reflet du bois sur la paroi du creux, du côté éclairé. */
function reflet(ctx: Ctx, creux: readonly Vec[], L: Vec, teinte: string): void {
  ctx.beginPath();
  ajouter(ctx, creux.map((p) => ({ x: p.x + L.x * 0.09, y: p.y + L.y * 0.09 })));
  ajouter(ctx, creux);
  ctx.fillStyle = alpha(eclaircir(teinte, 0.1), 0.6);
  ctx.fill('evenodd');
}
