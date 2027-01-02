import type { AnimalSauvage } from '../../../carte/contrat';
import type { Gibier } from '../../../carte/gibier';
import type { Peintre } from '../../../catalogue/peintre';
import { dessinerVignette } from '../../../catalogue/vignette';
import type { IdFinition } from '../../../donnees/finitions';
import { ANIMAUX } from '../../../donnees/nature';
import { type IdRessource, RESSOURCES } from '../../../donnees/ressources';
import { type Personne, dessinerPersonne } from '../../../rendu/personnages';
import { graineTexte } from '../../../rendu/alea';
import { aspectGibier } from '../../../rendu/nature';
import { dessinerRessource } from '../../../rendu/ressources';
import type { LigneFiche } from '../fiches';
import { iconeOutil } from '../../../rendu/outils';
import { DEMI_VIGNETTE_CULTURE, vignetteCulture, vignettePeche } from '../../../rendu/chantiers';
import { envPourHeure } from '../../../rendu/env';
import type { IdCulture } from '../lectures';
import { h } from '../dom';
import { entreeMeuble } from '../meubler/rubriques';
import { peindreOuNeutre } from '../incidents';

/**
 * Les petites images de la bande et de la page, confiées au peintre du jeu, qui les refait au changement de taille. Toujours le dessin de
 * jour, assombri la nuit par la feuille de style : le peintre efface les autres au crépuscule, et la bande restait vide un instant.
 */
export function imageRessource(peintre: Peintre, id: IdRessource): HTMLCanvasElement {
  const c = h('canvas', 'image-res');
  c.setAttribute('aria-hidden', 'true');
  const { nom } = RESSOURCES[id];
  peintre.poser(c, (canevas) => peindreOuNeutre(canevas, nom, () => dessinerRessource(canevas.getContext('2d')!, id, canevas.width, { nuit: false })), { nom, cle: `ressource/${id}`, toujours: 'jour' });
  return c;
}

/** Un meuble, comme au catalogue, à la taille d'une ressource. */
export function imageMeuble(peintre: Peintre, type: string, modele: number, finition: IdFinition): HTMLCanvasElement | null {
  const e = entreeMeuble(type);
  if (!e) return null;
  const c = h('canvas', 'image-res');
  c.setAttribute('aria-hidden', 'true');
  peintre.poser(c, (canevas) => peindreOuNeutre(canevas, e.nom, () => dessinerVignette(canevas, e, modele, false, undefined, finition)), { nom: e.nom, cle: `vente/${type}/${modele}/${finition}`, toujours: 'jour' });
  return c;
}

/** Un coin de champ, tel qu'il poussera. */
export function imageCulture(peintre: Peintre, id: IdCulture): HTMLCanvasElement {
  const c = h('canvas', 'image-culture');
  c.setAttribute('aria-hidden', 'true');
  peintre.poser(c, (canevas) => peindreOuNeutre(canevas, id, () => {
    const ctx = canevas.getContext('2d')!;
    const e = canevas.width / (2 * DEMI_VIGNETTE_CULTURE);
    ctx.setTransform(e, 0, 0, e, canevas.width / 2, canevas.height / 2);
    const env = envPourHeure(12, { pxParM: e });
    for (const x of vignetteCulture(id)) x.dessiner(ctx, env);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }), { nom: id, cle: `culture/${id}`, toujours: 'jour' });
  return c;
}

/** Une vignette de pêche, ou un outil dans sa matière et son usure. */
/** La bête, vue du dessus comme sur la carte, tournée vers la droite ; toutes tiennent dans la case, quelle que soit leur taille. */
function peindreGibier(ctx: CanvasRenderingContext2D, l: number, haut: number, g: Gibier): void {
  const a = aspectGibier({ id: 'a:1:1:0', espece: g in ANIMAUX ? (g as AnimalSauvage['espece']) : 'lapin' }, g);
  const e = Math.min(l / (a.longueur * 1.62), haut / (a.longueur * 0.95));
  ctx.setTransform(e, 0, 0, e, l * 0.56, haut / 2);
  const env = envPourHeure(12, { pxParM: e });
  const pose = { marche: 0, phase: 0, broute: 0, regard: 0, vol: 0, altitude: 0, t: 0 };
  a.ombre(ctx, pose, env, { graine: 4 });
  a.dessiner(ctx, pose, env, { graine: graineTexte('a:1:1:0') });
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}
export function imageDe(peintre: Peintre, d: NonNullable<LigneFiche['dessin']>): HTMLCanvasElement {
  const c = h('canvas', d.genre === 'peche' ? 'image-culture' : d.genre === 'gibier' ? 'image-gibier' : 'image-outil');
  c.setAttribute('aria-hidden', 'true');
  const cle = d.genre === 'peche' ? `peche/${d.quoi}` : d.genre === 'gibier' ? `gibier/${d.quoi}` : `outil/${d.outil}/${d.qualite}/${Math.round(d.usure * 4)}`;
  peintre.poser(c, (canevas) => peindreOuNeutre(canevas, cle, () => {
    const ctx = canevas.getContext('2d')!;
    if (d.genre === 'gibier') return peindreGibier(ctx, canevas.width, canevas.height, d.quoi);
    if (d.genre === 'outil') return void iconeOutil(d.outil, d.qualite)(ctx, canevas.width, { nuit: false, usure: Math.round(d.usure * 4) / 4 });
    const e = canevas.width / (2 * DEMI_VIGNETTE_CULTURE);
    ctx.setTransform(e, 0, 0, e, canevas.width / 2, canevas.height / 2);
    const env = envPourHeure(12, { pxParM: e });
    for (const x of vignettePeche(d.quoi)) x.dessiner(ctx, env);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }), { nom: cle, cle, toujours: 'jour' });
  return c;
}

/** Mètres montrés de haut en bas : la tête et les épaules, vues du dessus. */
const CADRE = 1.15;
/** Le marchand ambulant, tel qu'on le voit sur la carte. */
export const MARCHAND_DESSINE: Personne = { graine: 11, role: 'marchand' };
export function portrait(peintre: Peintre, cle: string, nom: string, personne: Personne): HTMLCanvasElement {
  const c = h('canvas', 'portrait');
  c.setAttribute('aria-hidden', 'true');
  peintre.poser(c, (canevas) => peindreOuNeutre(canevas, nom, () => {
    const ctx = canevas.getContext('2d')!;
    const e = canevas.height / CADRE;
    ctx.setTransform(e, 0, 0, e, canevas.width / 2, canevas.height / 2);
    dessinerPersonne(ctx, personne, { angle: Math.PI / 2, pose: 'attendre', phase: 0.3, objetPorte: null });
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }), { nom, cle: `portrait/${cle}${personne.porte ? `/${personne.porte.habit ?? ''}/${personne.porte.manteau ?? ''}/${personne.porte.tete ?? ''}` : ''}` });
  return c;
}
