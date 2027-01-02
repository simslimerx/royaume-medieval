import type { ObjetScene } from '../rendu/contrat';
import { envPourHeure } from '../rendu/env';
import { contourDentele, courbe, rectangle, ruban } from '../rendu/formes';
import { PALETTE } from '../rendu/palette';
import { rendreScene } from '../rendu/pipeline';
import { dallesIrregulieres, herbe, lisiere } from '../rendu/textures';
import { placer } from '../rendu/volume';
import type { Vignette } from './vignette';

/**
 * Planche de référence : les mêmes vignettes, de jour puis de nuit.
 * Options d'adresse : ?groupe=maison,meubles,exterieur,textures   ?jour=15   ?nuit=23
 */
const GROUPES: Record<string, () => Promise<{ vignettes: Vignette[] }>> = {
  maison: () => import('./vignettes-maison'),
  meubles: () => import('./vignettes-meubles'),
  exterieur: () => import('./vignettes-exterieur'),
  mobilier: () => import('./vignettes-mobilier'),
  textures: () => import('./vignettes-textures'),
};

const MARGE = 0.7;
const TITRE = 1.15;

interface Place {
  v: Vignette;
  x: number;
  y: number;
  e: number;
}

/** Range les vignettes en lignes centrées, dans une largeur donnée (m). */
function disposer(vignettes: readonly Vignette[], largeur: number): { places: Place[]; hauteur: number } {
  const places: Place[] = [];
  let ligne: Place[] = [];
  let x = MARGE;
  let y = MARGE;
  const clore = (): void => {
    if (!ligne.length) return;
    const h = Math.max(...ligne.map((p) => p.v.hauteurM * p.e));
    const decal = (largeur - x) / 2;
    for (const p of ligne) {
      p.x += decal;
      p.y = y + h - p.v.hauteurM * p.e;
    }
    y += h + TITRE;
    places.push(...ligne);
    ligne = [];
    x = MARGE;
  };
  for (const v of vignettes) {
    const e = Math.min(v.echelle ?? 1, (largeur - 2 * MARGE) / v.largeurM);
    if (x + v.largeurM * e + MARGE > largeur + 0.001) clore();
    ligne.push({ v, x, y, e });
    x += v.largeurM * e + MARGE;
  }
  clore();
  return { places, hauteur: y + 0.2 };
}

function terrain(l: number, h: number): ObjetScene {
  const n = Math.max(2, Math.round(h / 14));
  const axe = courbe(Array.from({ length: n + 1 }, (_, i) => ({ x: l * (i % 2 ? 0.66 : 0.34), y: -2 + ((h + 4) * i) / n })), 14);
  const allee = contourDentele(ruban(axe, Math.min(7, l * 0.4)), 0.1, 3, 0.3);
  return {
    couche: 'sol',
    dessiner(ctx) {
      herbe(ctx, rectangle(l / 2, h / 2, l + 1, h + 1), { graine: 2 });
      dallesIrregulieres(ctx, allee, { graine: 3 });
      lisiere(ctx, allee, { graine: 4 });
    },
  };
}

function cartouche(ctx: CanvasRenderingContext2D, texte: string, x: number, y: number, taille: number): void {
  ctx.font = `600 ${taille}px "Palatino Linotype", Palatino, Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const l = ctx.measureText(texte).width + taille * 1.4;
  const h = taille * 1.7;
  ctx.fillStyle = '#efe0bb';
  ctx.strokeStyle = PALETTE.encre;
  ctx.lineWidth = Math.max(1, taille * 0.09);
  ctx.beginPath();
  ctx.roundRect(x - l / 2, y - h / 2, l, h, taille * 0.35);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = PALETTE.encre;
  ctx.fillText(texte, x, y + taille * 0.05);
}

function peindrePanneau(canevas: HTMLCanvasElement, vignettes: readonly Vignette[], heure: number): void {
  const largeurCss = canevas.parentElement!.clientWidth;
  const ratio = Math.min(3, window.devicePixelRatio || 1);
  const largeurM = Math.max(15, Math.min(24, largeurCss / 36));
  const { places, hauteur } = disposer(vignettes, largeurM);
  canevas.width = Math.round(largeurCss * ratio);
  const echelle = canevas.width / largeurM;
  canevas.height = Math.round(hauteur * echelle);
  canevas.style.height = `${canevas.height / ratio}px`;
  const ctx = canevas.getContext('2d')!;
  const objets: ObjetScene[] = [terrain(largeurM, hauteur)];
  for (const p of places) {
    try {
      objets.push(...p.v.construire().map((o) => placer(o, p.x, p.y, 0, p.e)));
    } catch (e) {
      signaler(`${p.v.titre} : ${String(e)}`);
    }
  }
  rendreScene(ctx, objets, envPourHeure(heure, { pxParM: echelle, temps: 1.3 }), {
    cx: largeurM / 2,
    cy: hauteur / 2,
    echelle,
    px: 0,
    py: 0,
    largeur: canevas.width,
    hauteur: canevas.height,
  });
  const taille = Math.max(11.5, Math.min(16, largeurCss / 50)) * ratio;
  for (const p of places) {
    cartouche(ctx, p.v.titre, (p.x + (p.v.largeurM * p.e) / 2) * echelle, (p.y + p.v.hauteurM * p.e + TITRE * 0.42) * echelle, taille);
  }
}

function signaler(message: string): void {
  console.error(message);
  const p = document.createElement('p');
  p.className = 'erreur';
  p.textContent = message;
  document.body.append(p);
}

async function demarrer(): Promise<void> {
  const adresse = new URLSearchParams(location.search);
  const noms = (adresse.get('groupe') ?? Object.keys(GROUPES).join(',')).split(',');
  const vignettes: Vignette[] = [];
  for (const nom of noms) {
    try {
      vignettes.push(...(await GROUPES[nom]!()).vignettes);
    } catch (e) {
      signaler(`Groupe « ${nom} » : ${String(e)}`);
    }
  }
  const peindre = (): void => {
    for (const [id, defaut] of [['jour', 15], ['nuit', 23]] as const) {
      const debut = performance.now();
      const heure = Number(adresse.get(id) ?? defaut);
      document.querySelector(`#${id} h2`)!.textContent = `${id === 'jour' ? 'Jour' : 'Nuit'}, ${Math.floor(heure)} h${heure % 1 ? ` ${Math.round((heure % 1) * 60)}` : ''}`;
      try {
        peindrePanneau(document.querySelector<HTMLCanvasElement>(`#${id} canvas`)!, vignettes, heure);
      } catch (e) {
        signaler(`Panneau ${id} : ${e instanceof Error ? e.stack : String(e)}`);
      }
      console.info(`${id} : ${Math.round(performance.now() - debut)} ms`);
    }
    document.body.dataset.pret = 'oui';
  };
  peindre();
  let largeur = window.innerWidth;
  window.addEventListener('resize', () => {
    if (window.innerWidth === largeur) return;
    largeur = window.innerWidth;
    peindre();
  });
}

void demarrer();
