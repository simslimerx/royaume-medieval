import type { Boite } from '../../rendu/formes';
/**
 * Tout ce qui parle à la carte graphique (WebGL 2) : programmes, textures, surfaces de travail.
 *
 * Les formules sont celles de `src/rendu/pipeline.ts`, à l'identique. Deux remarques les rendent bon marché :
 *   - une ombre multipliée sur un tas de couches revient à la multiplier sur chacune : elle s'applique
 *     donc à chaque image collée, sans jamais relire ce qui est déjà peint ;
 *   - les étapes de la nuit (pâlir, multiplier, pâlir, voile) sont linéaires en couleur : un seul passage
 *     sur l'écran suffit, avec deux petites cartes de lumière.
 */

import { PALEUR_LUEUR } from '../../rendu/pipeline';
import { BLOC, UTILE } from './mesures';
import { FLAMMES_MAX, FORMES, PART_VIVE } from './lumieres-gl';

type GL = WebGL2RenderingContext;

export interface Image {
  /** Numéro unique : dit d'un coup d'œil si une image a changé. */
  no: number;
  /** Chassée de la mémoire : ne plus s'en servir. */
  morte?: boolean;
  tex: WebGLTexture;
  l: number;
  h: number;
  bord: number;
  /** Tuile de brume : les seules places où elle n'est pas transparente (points de l'image). */
  pleins?: readonly Boite[];
}

const ENTETE = `#version 300 es
precision highp float;
`;

// ---------------------------------------------------------------- Images collées dans les blocs

/** Sommet : x, y dans le monde (m), u, v dans l'image. */
export const FLOTTANTS_IMAGE = 4;

const VS_IMAGE = `${ENTETE}
layout(location=0) in vec4 aPos;
uniform vec4 uCamera; // échelle x, échelle y, décalage x, décalage y
out vec2 vUv; out vec2 vCible;
void main() {
  gl_Position = vec4(aPos.xy * uCamera.xy + uCamera.zw, 0., 1.);
  vUv = aPos.zw; vCible = gl_Position.xy * .5 + .5;
}`;

const FS_IMAGE = `${ENTETE}
uniform sampler2D uA; uniform sampler2D uB; uniform sampler2D uOmbres;
/** Part de la 2e image, opacité, puis force des ombres A (meubles) et B (murs, arbres, toits) sur cette couche. */
uniform vec4 uReglage;
/** Valeur des couleurs dans le bloc, puis 1 pour une image ordinaire, 0 pour un reflet qui s'ajoute sans rien cacher. */
uniform vec2 uGain;
uniform vec3 uTeinteOmbre;
in vec2 vUv; in vec2 vCible;
out vec4 sortie;
void main() {
  vec4 c = texture(uA, vUv);
  if (uReglage.x > 0.) c = mix(c, texture(uB, vUv), uReglage.x);
  c *= uReglage.y;
  if (uReglage.w > 0.) {
    vec2 o = texture(uOmbres, vCible).rg * uReglage.zw;
    c.rgb *= mix(vec3(1.), uTeinteOmbre, o.x) * mix(vec3(1.), uTeinteOmbre, o.y);
  }
  sortie = c * vec4(vec3(uGain.x), uGain.y);
}`;

// ---------------------------------------------------------------- Blocs posés à l'écran, éclairés

/** Sommet : x, y à l'écran (px), u, v dans le bloc. La carte de lumière, elle, est attachée au monde. */
const VS_ECRAN = `${ENTETE}
layout(location=0) in vec4 aPos; layout(location=1) in vec3 aHaut; // part d'ombre d'une personne ; 0 pour un bloc
uniform vec4 uCamera; uniform vec4 uCarte;
out vec2 vUv; out vec2 vCarte; out float vOmbre;
void main() {
  gl_Position = vec4(aPos.xy * uCamera.xy + uCamera.zw, 0., 1.);
  vUv = aPos.zw; vCarte = aPos.xy * uCarte.xy + uCarte.zw; vOmbre = aHaut.x;
}`;

/**
 * Les gens, tous d'un seul trait. Chacun dit sa place, son image, puis (attribut 2) le bloc derrière lequel il passe et la case de l'atlas des `Devant`
 * (moteur.ts) où est peint ce que ce bloc montre au-dessus de lui : à gauche les feuillages et les toits, à droite les ombres. `aHaut.y` négatif : rien
 * au-dessus de lui.
 */
export const FLOTTANTS_GENS = 11;
export const ATTRIBUTS_GENS = [4, 3, 4] as const;
const VS_GENS = (ombre: boolean): string => `${ENTETE}
layout(location=0) in vec4 aPos;
layout(location=1) in vec3 aHaut; // hauteur (pour son ombre) ou part d'ombre (pour lui), valeur des couleurs du bloc, force du soleil
layout(location=2) in vec4 aBloc; // colonne et rangée du bloc, case de l'atlas
uniform vec4 uCamera; uniform vec4 uCarte; uniform vec2 uSoleil; uniform float uBloc; // blocs par mètre
out vec2 vUv; out vec2 vCarte; out float vOmbre; out vec2 vBloc; flat out vec4 vDevant;
void main() {
  vec2 p = aPos.xy${ombre ? ' + uSoleil * aHaut.x' : ''};
  gl_Position = vec4(p * uCamera.xy + uCamera.zw, 0., 1.);
  vUv = aPos.zw; vCarte = p * uCarte.xy + uCarte.zw; vOmbre = aHaut.x;
  vBloc = p * uBloc - aBloc.xy; vDevant = vec4(aBloc.zw, aHaut.yz);
}`;
/** `vBloc` va de 0 à 1 dans la part utile du bloc ; au-delà, c'est au bloc voisin de dessiner. `uRogne` : seuls les carreaux marqués de l'écran sont à refaire. */
const LIRE_DEVANT = `if (texture(uA, vUv).a < .003) discard;
  if (uRogne > 0 && texelFetch(uCarreaux, ivec2(gl_FragCoord.xy) / uRogne, 0).r == 0.) discard;
  vec4 devant = vec4(0.); float ombre = vOmbre;
  if (vDevant.z >= 0.) {
    if (vBloc.x < 0. || vBloc.y < 0. || vBloc.x >= 1. || vBloc.y >= 1.) discard;
    vec2 q = (vDevant.xy * vec2(2., 1.) + (vBloc * ${UTILE}. + 1.) / ${BLOC}.) * ${BLOC}. / vec2(textureSize(uDevant, 0));
    devant = textureLod(uDevant, q, 0.);
    ombre = textureLod(uDevant, q + vec2(${BLOC}. / float(textureSize(uDevant, 0).x), 0.), 0.).g * vDevant.w;
  }`;
const ENTREES_GENS = `uniform sampler2D uDevant; uniform sampler2D uCarreaux; uniform int uRogne;
in vec2 vBloc; flat in vec4 vDevant;`;

/**
 * `gens` : quelqu'un posé sur l'écran composé, mais derrière ce que son bloc montre au-dessus de lui. Là où l'écran vaut `d + (1 - d.a) * dessous`,
 * le poser sous `d` revient exactement à écrire `p.a * d + (1 - d.a) * p` par-dessus, avec la transparence `p.a` : rien à relire ni à repeindre.
 */
const FS_ECRAN = (mode: 'jour' | 'sombre' | 'eclaire', gens = false): string => `${ENTETE}
uniform sampler2D uA; uniform vec3 uFond; uniform float uGain;
/** 1 : quelqu'un posé par-dessus l'écran déjà composé, avec sa transparence ; 0 : un bloc, opaque. Écrit en dur : chaque point de l'écran y passe, et n'a rien à choisir. */
${gens ? `const float uDessus = 1.; ${ENTREES_GENS}` : 'const float uDessus = 0.;'} uniform vec3 uTeinteOmbre;
${mode === 'eclaire' ? 'uniform sampler2D uLumiere;' : 'uniform vec3 uAmbiance;'}
${mode === 'sombre' ? 'uniform vec2 uPale;' : ''} ${mode === 'jour' ? '' : 'uniform vec3 uVoile;'}
in vec2 vUv; in vec2 vCarte; in float vOmbre;
out vec4 sortie;
const vec3 LUMINANCE = vec3(.3, .59, .11);
void main() {
  vec4 c = texture(uA, vUv);
  c.rgb *= uGain;
${gens ? `  ${LIRE_DEVANT}
  c.rgb *= mix(vec3(1.), uTeinteOmbre, ombre);
  c.rgb = c.rgb * (1. - devant.a) + devant.rgb * max(0., vDevant.z) * c.a;` : '  if (uDessus > .5) c.rgb *= mix(vec3(1.), uTeinteOmbre, vOmbre);'}
${
  mode === 'jour'
    ? '  c.rgb *= uAmbiance;'
    : `${mode === 'eclaire' ? `  // Les deux cartes sont côte à côte dans la même image : couleur à gauche, pâleur à droite, et le voile des halos dans les canaux restants.
  float demi = .5 / float(textureSize(uLumiere, 0).x);
  float x = clamp(vCarte.x * .5, demi, .5 - demi);
  vec4 gauche = texture(uLumiere, vec2(x, vCarte.y));
  vec4 droite = texture(uLumiere, vec2(x + .5, vCarte.y));
  vec3 lumiere = gauche.rgb; vec2 pale = droite.rg;` : '  vec3 lumiere = uAmbiance; vec2 pale = uPale;'}
  c.rgb = mix(c.rgb, vec3(dot(c.rgb, LUMINANCE)), pale.r) * lumiere;
  c.rgb = mix(c.rgb, vec3(dot(c.rgb, LUMINANCE)), pale.g) + uVoile * c.a;`
}
  vec3 halo = ${mode === 'eclaire' ? 'vec3(gauche.a, droite.ba)' : 'vec3(0.)'};
  sortie = uDessus > .5 ? vec4(c.rgb + halo * c.a, c.a) : vec4(c.rgb + uFond * (1. - c.a) + halo, 1.);
}`;

// ---------------------------------------------------------------- Ombres

/** Sommet : x, y au sol, hauteur. Le soleil déplace chaque point selon sa hauteur. */
const VS_OMBRE = `${ENTETE}
layout(location=0) in vec3 aPos;
uniform vec4 uPose;   // cos, sin, x, y
uniform vec4 uCamera; // échelle x, échelle y, décalage x, décalage y
uniform vec2 uSoleil;
void main() {
  vec2 p = vec2(aPos.x * uPose.x - aPos.y * uPose.y, aPos.x * uPose.y + aPos.y * uPose.x) + uPose.zw + uSoleil * aPos.z;
  gl_Position = vec4(p * uCamera.xy + uCamera.zw, 0., 1.);
}`;
const FS_OMBRE = `${ENTETE}
uniform vec4 uCouleur; out vec4 sortie;
void main() { sortie = uCouleur; }`;

const FS_TAMPON = `${ENTETE}
uniform sampler2D uA; uniform vec4 uCouleur;
in vec2 vUv; in vec2 vCible;
out vec4 sortie;
void main() { sortie = uCouleur * texture(uA, vUv).a; }`;

/** Forêts vues de haut et animaux : la silhouette même du dessin, glissée selon sa hauteur (attribut 1 : hauteur, puis forces). */
const VS_SILHOUETTE = `${ENTETE}
layout(location=0) in vec4 aPos; layout(location=1) in vec3 aHaut;
uniform vec4 uCamera; uniform vec2 uSoleil;
out vec2 vUv; out vec2 vForces;
void main() {
  gl_Position = vec4((aPos.xy + uSoleil * aHaut.x) * uCamera.xy + uCamera.zw, 0., 1.);
  vUv = aPos.zw; vForces = aHaut.yz;
}`;
/** Deux étapes de l'année : au milieu du passage, l'ombre est celle des deux réunies. */
const FS_SILHOUETTE = `${ENTETE}
uniform sampler2D uA; uniform sampler2D uB; uniform float uMelange;
/** Où écrire : l'ombre des arbres et des bêtes compte avec les murs ; celle des gens avec les meubles, pour ne pas les salir eux-mêmes. */
uniform vec4 uCanal;
in vec2 vUv; in vec2 vForces;
out vec4 sortie;
void main() {
  float a = texture(uA, vUv).a * vForces.x * min(1., 2. * (1. - uMelange));
  if (uMelange > 0.) a = max(a, texture(uB, vUv).a * vForces.y * min(1., 2. * uMelange));
  sortie = uCanal * a;
}`;

/** L'ombre de quelqu'un, au sol : ce qui passe devant lui la cache aussi. */
const FS_OMBRE_GENS = `${ENTETE}
uniform sampler2D uA; uniform vec4 uCanal;
${ENTREES_GENS}
in vec2 vUv; in float vOmbre;
out vec4 sortie;
void main() {
  ${LIRE_DEVANT}
  sortie = uCanal * (texture(uA, vUv).a * (1. - devant.a));
}`;

/** Brouillard : son parchemin s'assombrit la nuit comme le reste, sans recevoir les lampes. */
const FS_VOILE = `${ENTETE}
uniform sampler2D uA; uniform vec3 uAmbiance; uniform float uPart;
in vec2 vUv; in vec2 vCarte;
out vec4 sortie;
void main() { vec4 c = texture(uA, vUv); sortie = vec4(c.rgb * uAmbiance, c.a) * uPart; }`;

// ---------------------------------------------------------------- Lumières

/** Sommet : voir `ecrireLumiere`. */
export const ATTRIBUTS_LUMIERE = [2, 2, 2, 4, 4, 4] as const;
export const FLOTTANTS_LUMIERE = 18;

/** Les quatre passages lisent les MÊMES sommets ; seules changent la portée et la force, calculées ici. */
const PASSES = {
  /** Carte de lumière. */
  lumiere: 'a = vec2(rayon, min(2., force)); plein.x = min(1., force * aNature.x);',
  /** Couleurs pâlies sous les lumières du dehors. */
  paleurPlus: `if (dedans) return; a = vec2(rayon * 1.15, min(1., force * 1.6) * ${PALEUR_LUEUR});`,
  /** Couleurs rendues par les flammes : dehors, seul le feu lui-même garde les siennes avant la teinte de la nuit. */
  paleurMoins: `float f = min(2., force * 1.5);
  a = dedans ? vec2(rayon, f) : vec2(rayon * .1, aNature.z >= 0. ? f : 0.);
  b = vec2(rayon, f); plein = vec2(min(1., force * aNature.x * 1.2));`,
  /** Halo, première moitié : un voile chaud dans l'air. Large et flou, il tient dans les canaux libres des petites cartes. */
  voileRouge: 'if (rayon <= 0.) return; a = vec2(rayon * .6, force * .1);',
  voileVertBleu: 'if (rayon <= 0.) return; a = vec2(rayon * .6, force * .1);',
  /** Seconde moitié : un cœur brillant, petit et net, peint à pleine finesse. */
  coeur: 'if (rayon <= 0.) return; a = vec2(min(rayon * .18, .55), force * .42);',
} as const;
export type Passe = keyof typeof PASSES;

/**
 * Ce que les flammes qui dansent (`noir.ts`) ajoutent aux deux programmes des lumières. Ils n'existent qu'avec la mise à jour des maisons :
 * sans elle, les programmes ne changent pas d'un calcul, et l'image est la même au pixel. `vDanse` : de combien elle danse, et 1 si elle est franche ;
 * `vOndes`, `vOnde` : où en est chacune de ses trois ondes, calculé par sommet. Le bord n'ondule que dans la carte de lumière : ailleurs, cela ne se verrait pas.
 */
const DANSE = {
  sortie: ' flat out vec2 vDanse; flat out vec4 vOndes; flat out vec2 vOnde; uniform float uTemps;',
  entree: ' flat in vec2 vDanse; flat in vec4 vOndes; flat in vec2 vOnde;',
  rien: ' vDanse = vec2(0.); vOndes = vec4(0.); vOnde = vec2(0.);',
  sommet: `float vive = (aNature.y - (dedans ? 1. : 0.)) / ${PART_VIVE.toFixed(2)};
  vDanse = vec2(vive > 1.01 ? vive - 1. : vive, vive > 1.01 ? 1. : 0.);`,
  ondes: `if (vDanse.x > .01) { float g = aLampe.x * 3.7 + aLampe.y * 5.3; vec3 o = vec3(uTemps * 2.3 + g, -uTemps * 3.7 + g * 2.3, uTemps * 6.1 + g * 4.1);
  vOndes = vec4(sin(o.x), cos(o.x), .8 * sin(o.y), .8 * cos(o.y)); vOnde = .6 * vec2(sin(o.z), cos(o.z)); }`,
  /** Franche, elle n'éblouit pas celui qui la porte. */
  coeur: `if (aNature.y - (dedans ? 1. : 0.) > ${(PART_VIVE * 1.01).toFixed(3)}) a.y *= .3;`,
  /** Des langues qui vont et viennent, chacune à son rythme : jamais plus loin que sa portée. */
  bord: `
vec2 par(vec2 a, vec2 b) { return vec2(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x); }
float danse(float d2) {
  vec2 z = vCentre * inversesqrt(max(d2, 1e-6)); vec2 z2 = par(z, z); vec2 z3 = par(z2, z); vec2 z5 = par(z3, z2);
  return 1. - vDanse.x * .13 * (1. - (dot(z3, vOndes.xy) + dot(z5, vOndes.zw) + dot(par(z5, z3), vOnde)) / 2.4);
}`,
  /** Au-delà de sa portée, il n'y a déjà plus de lumière : le bord ne fait que rentrer. */
  reste: 'if (vDanse.x > .01 && t < 1.) { float d = danse(dot(vCentre, vCentre)); t /= d * d; }',
  franche: 'if (vDanse.y > .5 && t < 1.) { float u = sqrt(t); p = u < .55 ? 1. - .36 * u : .8 * (1. - u) / .45; }',
  /** Jaune au cœur, orange au bord. */
  teinte: 'vec3 c = vCouleur; if (vDanse.x > .01 && a > 0.) c = mix(c, vec3(1., .44, .13), clamp(dot(vCentre, vCentre) / max(vForces.x * vForces.x, 1e-4) * 1.5, 0., 1.) * (.45 + .3 * vDanse.x + .1 * vDanse.y));',
} as const;
/** Quelle forme d'une lampe arrêtée par un mur sert à ce passage (`FORMES`). */
const FORME: Record<Passe, number> = { lumiere: FORMES.corps, paleurPlus: FORMES.tout, paleurMoins: FORMES.corps, voileRouge: FORMES.voile, voileVertBleu: FORMES.voile, coeur: FORMES.coeur };
const VS_LUMIERE = (passe: Passe, d: typeof DANSE | null, murs: boolean): string => `${ENTETE}
layout(location=0) in vec2 aPos;    // sommet (m), ou coin du carré (-1..1)
layout(location=1) in vec2 aSens;   // de combien pousser le bord, par mètre
layout(location=2) in vec2 aBord;   // distance au bord (m ; négatif : dedans, loin du bord), forme : 0 carré, 1 découpe
layout(location=3) in vec4 aLampe;  // centre, rayon, intensité
layout(location=4) in vec4 aNature; // part qui remplit, dedans, numéro de flamme (-1 : fixe), distance du centre au bord
layout(location=5) in vec4 aTeinte; // couleur, part qui passe
uniform vec4 uCamera;
uniform float uNuit; uniform float uPx;
uniform vec4 uFlammes[${FLAMMES_MAX / 4}];
out float vBord; out vec2 vCentre; flat out vec4 vForces; flat out vec2 vPlein; flat out vec3 vCouleur;${d?.sortie ?? ''}
void main() {
  gl_Position = vec4(2., 2., 2., 1.); // hors champ : sommet écarté
  vBord = 0.; vCentre = vec2(0.); vForces = vec4(0.); vPlein = vec2(0.); vCouleur = aTeinte.rgb;${d?.rien ?? ''}
${murs ? `  if (aBord.y > 1.5 && int(aBord.y + .5) != ${FORME[passe]}) return;\n` : ''}  int n = int(aNature.z);
  float v = n < 0 ? 1. : uFlammes[n / 4][n % 4];
  float rayon = aLampe.z * (.5 + .5 * v);
  float force = aLampe.w * uNuit * v * aTeinte.w;
  bool dedans = aNature.y > .5;
  vec2 a = vec2(0.); vec2 b = vec2(0.); vec2 plein = vec2(0.);
  ${PASSES[passe]}${d && passe === 'coeur' ? d.coeur : ''}
  float portee = max(a.x, b.x);
  bool decoupe = aBord.y > .5;
  if (decoupe != (aNature.x > 0. || portee > aNature.w)) return;
  if (max(max(a.y, b.y), plein.x) <= .004) return;
  vec2 p = decoupe ? aPos + aSens * (.5 / uPx) : aLampe.xy + aPos * portee;
  vBord = decoupe ? (aBord.x > 0. ? aBord.x * uPx : aBord.x < 0. ? .5 : -.5) : 99.;
  ${d ? d.sommet + (passe === 'lumiere' ? d.ondes : '') : ''}
  vCentre = p - aLampe.xy; vForces = vec4(a, b); vPlein = plein;
  gl_Position = vec4(p * uCamera.xy + uCamera.zw, 0., 1.);
}`;

/** Même décroissance que la « lampe » du pipeline ; une force au-dessus de 1 la pose deux fois. */
const FS_LUMIERE = (passe: Passe, d: typeof DANSE | null): string => `${ENTETE}
in float vBord; in vec2 vCentre; flat in vec4 vForces; flat in vec2 vPlein; flat in vec3 vCouleur;${d?.entree ?? ''}
out vec4 sortie;${d && passe === 'lumiere' ? d.bord : ''}
float reste(vec2 lampe, float plein) {
  float t = lampe.x > 0. ? dot(vCentre, vCentre) / (lampe.x * lampe.x) : 1.; ${d && passe === 'lumiere' ? d.reste : ''}
  float p = t < 1. ? (1. - t) * (1. - t) / (1. + 5. * t) : 0.; ${d?.franche ?? ''}
  return (1. - p * min(1., lampe.y)) * (1. - p * clamp(lampe.y - 1., 0., 1.)) * (1. - plein);
}
void main() {
  float bord = clamp(vBord + .5, 0., 1.);
${
  passe === 'lumiere'
    ? `  float a = (1. - reste(vForces.xy, vPlein.x)) * bord; ${d?.teinte ?? 'vec3 c = vCouleur;'} sortie = vec4(c * a, a);`
    : passe === 'paleurPlus'
      ? '  sortie = vec4((1. - reste(vForces.xy, 0.)) * bord, 0., 0., 0.);'
      : passe === 'paleurMoins'
        ? '  sortie = vec4(1. - (1. - reste(vForces.xy, vPlein.x)) * bord, 1. - (1. - reste(vForces.zw, vPlein.y)) * bord, 1., 1.);'
        : `  vec3 c = vCouleur * ((1. - reste(vForces.xy, 0.)) * bord); sortie = ${passe === 'voileRouge' ? 'vec4(0., 0., 0., c.r)' : passe === 'voileVertBleu' ? 'vec4(0., 0., c.gb)' : 'vec4(c, 0.)'};`
}
}`;

// ---------------------------------------------------------------- Guides et couleurs unies

/** Sommet : x, y (px), u (en travers), v (le long), forme, demi-largeur, tiret (px), couleur rvba. */
export const FLOTTANTS_GUIDE = 11;

const VS_GUIDE = `${ENTETE}
layout(location=0) in vec4 aPos;
layout(location=1) in vec3 aForme;
layout(location=2) in vec4 aCouleur;
uniform vec2 uTaille;
out vec2 vUv; flat out vec3 vForme; out vec4 vCouleur; out vec2 vPx;
void main() {
  gl_Position = vec4(aPos.x / uTaille.x * 2. - 1., 1. - aPos.y / uTaille.y * 2., 0., 1.);
  vUv = aPos.zw; vForme = aForme; vCouleur = aCouleur; vPx = aPos.xy;
}`;
const FS_GUIDE = `${ENTETE}
in vec2 vUv; flat in vec3 vForme; in vec4 vCouleur; in vec2 vPx;
uniform float uGlisse; uniform float uRatio;
out vec4 sortie;
void main() {
  float a = 1.;
  if (vForme.x < .5) {            // ligne, éventuellement en tirets
    a = clamp(vForme.y + .5 - abs(vUv.x), 0., 1.);
    if (vForme.z > 0.) { float t = abs(fract((vUv.y - uGlisse) / vForme.z) - .5) * vForme.z; a *= clamp(vForme.z * .28 - t + .5, 0., 1.); }
  } else if (vForme.x < 1.5) {    // disque
    a = clamp(vForme.y + .5 - length(vUv), 0., 1.);
  } else if (vForme.x > 2.5) {    // hachures
    float p = 9. * uRatio;
    float t = abs(fract((vPx.x + vPx.y) / (p * 1.414)) - .5) * p;
    a = clamp(1.1 * uRatio - t + .5, 0., 1.);
  }
  sortie = vec4(vCouleur.rgb, 1.) * (vCouleur.a * a);
}`;

const VS_GRILLE = `${ENTETE}
layout(location=0) in vec4 aPos;
out vec2 vMonde;
void main() { gl_Position = vec4(aPos.xy, 0., 1.); vMonde = aPos.zw; }`;
const FS_GRILLE = `${ENTETE}
in vec2 vMonde; uniform float uPas; uniform float uPx; uniform float uRatio; uniform vec3 uCouleur; uniform vec3 uForces;
out vec4 sortie;
float trait(float pas, float ep) {
  vec2 d = abs(fract(vMonde / pas + .5) - .5) * pas * uPx;
  return clamp(ep * .5 + .5 - min(d.x, d.y), 0., 1.);
}
void main() {
  float a = max(max(trait(uPas, uRatio) * uForces.x, trait(1., uRatio) * uForces.y), trait(5., 1.6 * uRatio) * uForces.z);
  sortie = vec4(uCouleur, 1.) * a;
}`;

export interface Programme {
  p: WebGLProgram;
  u: Record<string, WebGLUniformLocation>;
}

function compiler(gl: GL, vs: string, fs: string): Programme {
  const p = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, source);
    gl.compileShader(s);
    gl.attachShader(p, s);
    gl.deleteShader(s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) {
    const journal = gl.getAttachedShaders(p)?.map((s) => gl.getShaderInfoLog(s)).join('\n');
    throw new Error(`Programme graphique refusé : ${gl.getProgramInfoLog(p)} ${journal}`);
  }
  const u: Record<string, WebGLUniformLocation> = {};
  for (let i = 0; i < (gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) as number); i++) {
    const nom = gl.getActiveUniform(p, i)!.name;
    u[nom] = gl.getUniformLocation(p, nom)!;
  }
  return { p, u };
}
const lampes = (gl: GL, d: typeof DANSE | null, murs: boolean): Record<Passe, Programme> =>
  Object.fromEntries((Object.keys(PASSES) as Passe[]).map((passe) => [passe, compiler(gl, VS_LUMIERE(passe, d, murs), FS_LUMIERE(passe, d))])) as Record<Passe, Programme>;

export interface Surface {
  fbo: WebGLFramebuffer;
  tex: WebGLTexture;
  l: number;
  h: number;
  /** Tampon lissé (4 échantillons), recopié dans `tex` par `resoudre`. */
  lisse?: { fbo: WebGLFramebuffer; couleur: WebGLRenderbuffer; pochoir: WebGLRenderbuffer };
}

/** Un flux de sommets réécrit à chaque image. */
export class Flux {
  private donnees = new Float32Array(4096);
  /** Nombre de flottants écrits. */
  n = 0;
  readonly tampon: WebGLBuffer;
  readonly vao: WebGLVertexArrayObject;
  private capacite = 0;

  constructor(
    private readonly gl: GL,
    readonly pas: number,
    attributs: readonly number[],
  ) {
    this.tampon = gl.createBuffer();
    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.tampon);
    let d = 0;
    attributs.forEach((taille, i) => {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, taille, gl.FLOAT, false, pas * 4, d * 4);
      d += taille;
    });
    gl.bindVertexArray(null);
  }

  get sommets(): number {
    return this.n / this.pas;
  }

  vider(): void {
    this.n = 0;
  }

  ajouter(...v: number[]): void {
    if (this.n + v.length > this.donnees.length) {
      const plus = new Float32Array(this.donnees.length * 2);
      plus.set(this.donnees);
      this.donnees = plus;
    }
    for (let i = 0; i < v.length; i++) this.donnees[this.n++] = v[i]!;
  }

  /** Ce que couvrent ces sommets : pour un flux écrit en pixels de l'écran, l'endroit où ils se verront. */
  place(premier: number, nombre: number): Boite {
    const r = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    for (let i = premier * this.pas; i < (premier + nombre) * this.pas; i += this.pas) {
      const [x, y] = [this.donnees[i]!, this.donnees[i + 1]!];
      if (x < r.x0) r.x0 = x;
      if (x > r.x1) r.x1 = x;
      if (y < r.y0) r.y0 = y;
      if (y > r.y1) r.y1 = y;
    }
    return r;
  }

  /** Envoie les sommets et prépare le dessin. */
  envoyer(): void {
    const { gl } = this;
    gl.bindVertexArray(this.vao);
    if (!this.n) return;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.tampon);
    if (this.capacite < this.n) {
      this.capacite = this.donnees.length;
      gl.bufferData(gl.ARRAY_BUFFER, this.capacite * 4, gl.DYNAMIC_DRAW);
    }
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.donnees, 0, this.n);
  }
}

/** Tout ce qui vit dans la carte graphique et doit être recréé si elle l'oublie. */
export class Atelier3D {
  readonly image: Programme;
  readonly ecran: { jour: Programme; sombre: Programme; eclaire: Programme };
  readonly ombre: Programme;
  readonly tampon: Programme;
  readonly silhouette: Programme;
  /** Les gens : leur ombre, puis eux, à chaque heure du jour. */
  readonly gens: { ombre: Programme; jour: Programme; sombre: Programme; eclaire: Programme };
  readonly voile: Programme;
  readonly lumiere: Record<Passe, Programme>;
  private vives: Record<Passe, Programme> | null = null;
  /** Les mêmes, avec les flammes qui dansent : compilés la première fois qu'on les demande. */
  get lumiereVive(): Record<Passe, Programme> {
    return (this.vives ??= lampes(this.gl, DANSE, true));
  }
  private coupees: Record<Passe, Programme> | null = null;
  /** Ceux d'avant, pour des lampes que les murs arrêtent. */
  get lumiereCoupee(): Record<Passe, Programme> {
    return (this.coupees ??= lampes(this.gl, null, true));
  }
  readonly guide: Programme;
  readonly grille: Programme;
  readonly surfaces: { ombres: Surface; lumiere: Surface };

  /** Tampon de service pour lire une image et la recopier ailleurs. */
  readonly copieur: WebGLFramebuffer;
  private readonly reducteur: WebGLFramebuffer;

  constructor(readonly gl: GL) {
    this.copieur = gl.createFramebuffer();
    this.reducteur = gl.createFramebuffer();
    this.image = compiler(gl, VS_IMAGE, FS_IMAGE);
    this.ecran = { jour: compiler(gl, VS_ECRAN, FS_ECRAN('jour')), sombre: compiler(gl, VS_ECRAN, FS_ECRAN('sombre')), eclaire: compiler(gl, VS_ECRAN, FS_ECRAN('eclaire')) };
    this.gens = { ombre: compiler(gl, VS_GENS(true), FS_OMBRE_GENS), jour: compiler(gl, VS_GENS(false), FS_ECRAN('jour', true)), sombre: compiler(gl, VS_GENS(false), FS_ECRAN('sombre', true)), eclaire: compiler(gl, VS_GENS(false), FS_ECRAN('eclaire', true)) };
    this.ombre = compiler(gl, VS_OMBRE, FS_OMBRE);
    this.tampon = compiler(gl, VS_IMAGE, FS_TAMPON);
    this.silhouette = compiler(gl, VS_SILHOUETTE, FS_SILHOUETTE);
    this.voile = compiler(gl, VS_ECRAN, FS_VOILE);
    this.lumiere = lampes(gl, null, false);
    this.guide = compiler(gl, VS_GUIDE, FS_GUIDE);
    this.grille = compiler(gl, VS_GRILLE, FS_GRILLE);
    this.surfaces = { ombres: this.surface(true), lumiere: this.surface(false) };
  }

  private numero = 0;

  private texture(): WebGLTexture {
    const { gl } = this;
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }

  /** Envoie une image finie à la carte graphique. */
  charger(source: ImageBitmap | HTMLCanvasElement, l: number, h: number, bord: number, reductions = false): Image {
    const { gl } = this;
    gl.activeTexture(gl.TEXTURE0);
    const tex = this.texture();
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    if (reductions) this.reduire();
    if ('close' in source) source.close();
    return { no: ++this.numero, tex, l, h, bord };
  }

  /** Réductions de la texture visée : vue de haut, elle ne scintille pas. */
  reduire(): void {
    const { gl } = this;
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  }

  /** Refait les réductions d'une partie seulement de la texture : tout refaire coûterait des millions de pixels par retouche. */
  reduireZone(tex: WebGLTexture, z: Boite, l: number, h: number, niveaux: number): void {
    const { gl } = this;
    const pas = 1 << niveaux;
    const [x0, y0] = [Math.floor(z.x0 / pas) * pas, Math.floor(z.y0 / pas) * pas];
    const [x1, y1] = [Math.min(l, Math.ceil(z.x1 / pas) * pas), Math.min(h, Math.ceil(z.y1 / pas) * pas)];
    gl.disable(gl.SCISSOR_TEST);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.copieur);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.reducteur);
    for (let n = 1; n <= niveaux; n++) {
      gl.framebufferTexture2D(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, n - 1);
      gl.framebufferTexture2D(gl.DRAW_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, n);
      const [a, b] = [1 << (n - 1), 1 << n];
      gl.blitFramebuffer(x0 / a, y0 / a, x1 / a, y1 / a, x0 / b, y0 / b, x1 / b, y1 / b, gl.COLOR_BUFFER_BIT, gl.LINEAR);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  surface(lisse: boolean): Surface {
    const { gl } = this;
    const s: Surface = { fbo: gl.createFramebuffer(), tex: this.texture(), l: 0, h: 0 };
    if (lisse) s.lisse = { fbo: gl.createFramebuffer(), couleur: gl.createRenderbuffer(), pochoir: gl.createRenderbuffer() };
    return s;
  }

  /** Prépare une surface à la bonne taille et la vise. */
  viser(s: Surface, l: number, h: number): void {
    const { gl } = this;
    if (s.l !== l || s.h !== h) {
      s.l = l;
      s.h = h;
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, s.tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, l, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, s.fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, s.tex, 0);
      if (s.lisse) {
        const n = Math.min(4, gl.getParameter(gl.MAX_SAMPLES) as number);
        gl.bindFramebuffer(gl.FRAMEBUFFER, s.lisse.fbo);
        gl.bindRenderbuffer(gl.RENDERBUFFER, s.lisse.couleur);
        gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, gl.RGBA8, l, h);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, s.lisse.couleur);
        gl.bindRenderbuffer(gl.RENDERBUFFER, s.lisse.pochoir);
        gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, gl.DEPTH24_STENCIL8, l, h);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_STENCIL_ATTACHMENT, gl.RENDERBUFFER, s.lisse.pochoir);
      }
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, s.lisse?.fbo ?? s.fbo);
    gl.viewport(0, 0, l, h);
  }

  /** Recopie le tampon lissé dans la texture (la zone de découpe en cours limite la copie). */
  resoudre(s: Surface): void {
    if (!s.lisse) return;
    const { gl } = this;
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, s.lisse.fbo);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, s.fbo);
    gl.blitFramebuffer(0, 0, s.l, s.h, 0, 0, s.l, s.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
  }

  liberer(s: Surface): void {
    this.gl.deleteFramebuffer(s.fbo);
    this.gl.deleteTexture(s.tex);
  }

  get octetsSurfaces(): number {
    const { ombres, lumiere } = this.surfaces;
    return ombres.l * ombres.h * 36 + lumiere.l * lumiere.h * 4;
  }
}
