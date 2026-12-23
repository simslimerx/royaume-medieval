/**
 * Tout ce qui parle à la carte graphique (WebGL 2) : programmes, textures, surfaces de travail.
 *
 * Les formules sont celles de `src/rendu/pipeline.ts`, à l'identique. Deux remarques les rendent bon marché :
 *   - une ombre multipliée sur un tas de couches revient à la multiplier sur chacune : elle s'applique
 *     donc à chaque image collée, sans jamais relire ce qui est déjà peint ;
 *   - les étapes de la nuit (pâlir, multiplier, pâlir, voile) sont linéaires en couleur : un seul passage
 *     sur l'écran suffit, avec deux petites cartes de lumière.
 */

type GL = WebGL2RenderingContext;

export interface Image {
  /** Numéro unique : dit d'un coup d'œil si une image a changé. */
  no: number;
  tex: WebGLTexture;
  l: number;
  h: number;
  bord: number;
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
  sortie = c;
}`;

// ---------------------------------------------------------------- Blocs posés à l'écran, éclairés

const FS_ECRAN = (mode: 'jour' | 'nuit'): string => `${ENTETE}
uniform sampler2D uA; uniform vec3 uFond;
${mode === 'nuit' ? 'uniform sampler2D uLumiere; uniform sampler2D uPaleur; uniform vec3 uVoile;' : 'uniform vec3 uAmbiance;'}
in vec2 vUv; in vec2 vCible;
out vec4 sortie;
const vec3 LUMINANCE = vec3(.3, .59, .11);
void main() {
  vec4 c = texture(uA, vUv);
${
  mode === 'nuit'
    ? `  vec2 pale = texture(uPaleur, vCible).rg;
  c.rgb = mix(c.rgb, vec3(dot(c.rgb, LUMINANCE)), pale.r) * texture(uLumiere, vCible).rgb;
  c.rgb = mix(c.rgb, vec3(dot(c.rgb, LUMINANCE)), pale.g) + uVoile * c.a;`
    : '  c.rgb *= uAmbiance;'
}
  sortie = vec4(c.rgb + uFond * (1. - c.a), 1.);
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

// ---------------------------------------------------------------- Lumières

/** Sommet : x, y (écran), distance au bord de la découpe (px), écart au centre x, y (m), rayon et force A, rayon et force B, couleur. */
export const FLOTTANTS_LUMIERE = 12;

const VS_LUMIERE = `${ENTETE}
layout(location=0) in vec3 aPos;
layout(location=1) in vec2 aCentre;
layout(location=2) in vec4 aForces;
layout(location=3) in vec3 aCouleur;
out float vBord; out vec2 vCentre; flat out vec4 vForces; flat out vec3 vCouleur;
void main() {
  gl_Position = vec4(aPos.xy, 0., 1.);
  vBord = aPos.z; vCentre = aCentre; vForces = aForces; vCouleur = aCouleur;
}`;

/** Même décroissance que la « lampe » du pipeline ; une force au-dessus de 1 pose la lampe plusieurs fois. Rayon nul : teinte égale partout. */
const FS_LUMIERE = (mode: 'lumiere' | 'paleurPlus' | 'paleurMoins' | 'halo'): string => `${ENTETE}
in float vBord; in vec2 vCentre; flat in vec4 vForces; flat in vec3 vCouleur;
out vec4 sortie;
float profil(float rayon) {
  if (rayon <= 0.) return 1.;
  float t = dot(vCentre, vCentre) / (rayon * rayon);
  if (t >= 1.) return 0.;
  return (1. - t) * (1. - t) / (1. + 5. * t);
}
float poser(float rayon, float force) {
  float p = profil(rayon);
  float reste = (1. - p * clamp(force, 0., 1.)) * (1. - p * clamp(force - 1., 0., 1.));
  return (1. - reste) * clamp(vBord + .5, 0., 1.);
}
void main() {
${
  mode === 'lumiere'
    ? '  float a = poser(vForces.x, vForces.y); sortie = vec4(vCouleur * a, a);'
    : mode === 'paleurPlus'
      ? '  float a = poser(vForces.x, vForces.y); sortie = vec4(a, 0., 0., 0.);'
      : mode === 'paleurMoins'
        ? '  sortie = vec4(1. - poser(vForces.x, vForces.y), 1. - poser(vForces.z, vForces.w), 1., 1.);'
        : '  sortie = vec4(vCouleur * (poser(vForces.x, vForces.y) + poser(vForces.z, vForces.w)), 0.);'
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
  readonly ecran: { jour: Programme; nuit: Programme };
  readonly ombre: Programme;
  readonly tampon: Programme;
  readonly lumiere: Record<'lumiere' | 'paleurPlus' | 'paleurMoins' | 'halo', Programme>;
  readonly guide: Programme;
  readonly grille: Programme;
  readonly surfaces: { ombres: Surface; lumiere: Surface; paleur: Surface };

  constructor(readonly gl: GL) {
    this.image = compiler(gl, VS_IMAGE, FS_IMAGE);
    this.ecran = { jour: compiler(gl, VS_IMAGE, FS_ECRAN('jour')), nuit: compiler(gl, VS_IMAGE, FS_ECRAN('nuit')) };
    this.ombre = compiler(gl, VS_OMBRE, FS_OMBRE);
    this.tampon = compiler(gl, VS_IMAGE, FS_TAMPON);
    this.lumiere = {
      lumiere: compiler(gl, VS_LUMIERE, FS_LUMIERE('lumiere')),
      paleurPlus: compiler(gl, VS_LUMIERE, FS_LUMIERE('paleurPlus')),
      paleurMoins: compiler(gl, VS_LUMIERE, FS_LUMIERE('paleurMoins')),
      halo: compiler(gl, VS_LUMIERE, FS_LUMIERE('halo')),
    };
    this.guide = compiler(gl, VS_GUIDE, FS_GUIDE);
    this.grille = compiler(gl, VS_GRILLE, FS_GRILLE);
    this.surfaces = { ombres: this.surface(true), lumiere: this.surface(false), paleur: this.surface(false) };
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
  charger(source: ImageBitmap | HTMLCanvasElement, l: number, h: number, bord: number): Image {
    const { gl } = this;
    gl.activeTexture(gl.TEXTURE0);
    const tex = this.texture();
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    if ('close' in source) source.close();
    return { no: ++this.numero, tex, l, h, bord };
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
    const { ombres, lumiere, paleur } = this.surfaces;
    return ombres.l * ombres.h * 36 + (lumiere.l * lumiere.h + paleur.l * paleur.h) * 4;
  }
}
