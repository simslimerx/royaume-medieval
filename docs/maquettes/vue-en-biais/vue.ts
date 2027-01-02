/**
 * Maquette « vue en biais » : les VRAIS dessins du jeu (sols, meubles, murs, toits, arbres), auxquels on donne une hauteur, regardés de côté.
 * Rien ici n'est branché dans le jeu. Un objet est empilé en fines tranches de sa propre image ; un toit est posé sur sa vraie pente.
 */
import { MURS, TOITS } from '../../../src/donnees/materiaux';
import { EXTERIEUR } from '../../../src/donnees/exterieur';
import { MEUBLES } from '../../../src/donnees/meubles';
import type { EtatJeu } from '../../../src/jeu/contrat';
import { sceneReference } from '../../../src/jeu/moteur/scene';
import { noeudsMur, placerOuvertures, segmentsMur, type PlanMaison } from '../../../src/modele/plan';
import type { Env, ObjetScene, Vec } from '../../../src/rendu/contrat';
import { envPourHeure } from '../../../src/rendu/env';
import { creerExterieur, creerTrace } from '../../../src/rendu/exterieur';
import { rectangle } from '../../../src/rendu/formes';
import { dansPolygone } from '../../../src/modele/segments-graphe';
import { type Coin, type Modele, type Sommet, creerModele, jour, monterExterieur, monterFenetre, monterMeuble, monterPorte, monterTrace, peindreMatieres } from './objets';
import { type Partie, modelerGens, poserGens } from './gens';
import { FLOTTANTS_VIVANT, animer } from './vivants';
import { creerMaison } from '../../../src/rendu/maison';
import { calculerToit } from '../../../src/rendu/maison/geometrie-toit';
import { emprisePoteau, poteaux, tracerMurs } from '../../../src/rendu/maison/murs';
import { creerMeuble } from '../../../src/rendu/meubles';
import { PALETTE, lireCouleur } from '../../../src/rendu/palette';
import { rendreScene } from '../../../src/rendu/pipeline';
import { blocsPierre, planches } from '../../../src/rendu/textures';
import { placer } from '../../../src/rendu/volume';

export interface Vue { cx: number; cy: number; echelle: number; /** Quart de tour de la caméra (rad). */ tour: number; /** Hauteur du regard : π/2 = du dessus. */ pente: number; perspective: boolean }
export interface Montre { toits: boolean; nuit: boolean; murs: number; /** 0 comme aujourd'hui, 1 plus réaliste, 2 plus cartoon. */ style: number; volets: boolean; /** Secondes. */ temps: number }
type B = { x0: number; y0: number; x1: number; y1: number };

const M = 1.6;
const PENTE_TOIT = 0.72;
/** Loin des lampes : un toit ne reçoit pas la lumière de la pièce qu'il couvre. */
const CIEL = [-1, -1] as const;
const VS_CAM = `uniform mat3 uAxes; uniform vec3 uCentre; uniform vec2 uZoom; uniform float uLoin;
vec4 projeter(vec3 p){ vec3 q=(p-uCentre)*uAxes; return vec4(q.xy*uZoom,-q.z/60.,1.-q.z*uLoin); }`;
const TETE = '#version 300 es\nprecision highp float;\n';
const VS_MAILLE = `${TETE}${VS_CAM}
layout(location=0) in vec3 aP; layout(location=1) in vec2 aUv; layout(location=2) in vec2 aClair; layout(location=3) in vec2 aOu;
out vec2 vUv; out vec2 vClair; out vec2 vOu;
void main(){ gl_Position=projeter(aP); vUv=aUv; vClair=aClair; vOu=aOu; }`;
/** Une touffe ou une flamme : une image tournée vers l'œil. */
const VS_TOUFFE = `${TETE}${VS_CAM}
layout(location=0) in vec3 aP; layout(location=1) in vec2 aDec; layout(location=2) in vec2 aUv; layout(location=3) in vec2 aClair; layout(location=4) in vec2 aOu;
uniform float uTemps; out vec2 vUv; out vec2 vClair; out vec2 vOu;
void main(){
  vec2 d=aDec; vUv=aUv;
  if(aClair.y>.99){ float g=aOu.x*7.+aOu.y*3.; d.y*=1.+.06*sin(uTemps*7.+g); if(aClair.y>1.5) vUv.x+=floor(mod(uTemps*9.+g,4.))/8.; }
  gl_Position=projeter(aP+uAxes[0]*d.x+uAxes[1]*d.y); vClair=aClair; vOu=aOu;
}`;
/** Gens et bêtes : leur volume, puis leur trait d'encre (la même forme, un peu gonflée, vue par l'arrière), et leur ombre couchée au sol. */
const VS_VIVANT = `${TETE}${VS_CAM}
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec3 aC; layout(location=3) in vec2 aG; layout(location=4) in float aT;
uniform float uTrait; uniform vec3 uSoleil; uniform mat4x3 uOu; out vec3 vN; out vec3 vC; out vec2 vG; out vec2 vOu;
void main(){ vec3 q=uOu*vec4(aP,1.),n=normalize(mat3(uOu)*aN),p=q+n*uTrait*aT; if(uSoleil.z>0.) p=vec3(q.xy+uSoleil.xy*q.z,.02); gl_Position=projeter(p); vN=n; vC=aC; vG=aG; if(uTrait>0.&&aT<.01) gl_Position=vec4(2.,2.,2.,1.); vOu=uOu[3].xy+(uOu[3].x==0.?q.xy:vec2(0.)); }`;
const LUMIERE = `uniform float uStyle; uniform vec2 uEcran;
const vec3 LUMI=vec3(.3,.59,.11);
/** Style 1, plus réaliste : le trait d'encre se fond dans ce qui l'entoure. Style 2, plus cartoon : la matière s'aplatit, le trait noircit. */
vec4 image(sampler2D t,vec2 uv){
  vec4 c=texture(t,uv); if(uStyle<.5||c.a<.05) return c;
  vec4 g=textureLod(t,uv,uStyle>1.5?2.:3.5); if(g.a<.05) return c;
  vec3 a=c.rgb/c.a,b=g.rgb/g.a; float creux=smoothstep(.03,.2,dot(b-a,LUMI));
  a=uStyle>1.5?mix(mix(a,b,.75),a*.35,creux):mix(a,b,creux*.6);
  return vec4(a*c.a,c.a);
}
vec3 habiller(vec3 c){
  if(uStyle<.5) return c;
  float l=dot(c,LUMI);
  if(uStyle>1.5){ float n=(floor(l*7.)+smoothstep(.3,.7,fract(l*7.)))/7.; c*=n/max(l,.001)*.35+.72; l=dot(c,LUMI); return clamp(mix(vec3(l),c,1.4),0.,1.); }
  c=mix(vec3(l),c,.66); c=mix(c,c*c*(3.-2.*c),.6); c*=vec3(1.,.95,.86)*.9;
  vec2 q=gl_FragCoord.xy/uEcran-.5; return c*(1.-.75*dot(q,q));
}
uniform sampler2D uLum; uniform vec2 uTerrain;
uniform float uNuit; uniform float uTemps;
/** La nuit pâlit les couleurs du dehors, comme dans le jeu ; la lumière des flammes les rend. */
vec3 palir(vec3 c,vec3 l){ return mix(c,vec3(dot(c,vec3(.3,.59,.11))),.5*uNuit*(1.-smoothstep(.45,.9,l.r))); }
/** Les flammes vacillent, et ce qu'elles éclairent avec elles. */
float vaciller(){ return 1.+uNuit*(.05*sin(uTemps*9.1)+.04*sin(uTemps*14.7+1.)+.03*sin(uTemps*23.)); }
vec3 lueur(vec2 p){ vec3 l=texture(uLum,(p+${M.toFixed(1)})/(uTerrain+${(2 * M).toFixed(1)})).rgb; return l*mix(1.,vaciller(),smoothstep(.55,.95,l.r)); }`;
const FS_MAILLE = `${TETE}${LUMIERE} uniform sampler2D uT; uniform float uSol; uniform float uCoupe; in vec2 vUv; in vec2 vClair; in vec2 vOu; out vec4 s;
void main(){ vec2 uv=vUv; if(vClair.y>.99&&uSol<.5){ float h=1.-fract(vUv.y*6.); uv.x+=sin(uTemps*8.+h*6.+vOu.x*9.)*h*.0045; } vec4 c=image(uT,uv); if(uSol>.5){ c.rgb*=mix(1.,vaciller(),smoothstep(.08,.3,c.r-c.b)); s=c.a>.01?vec4(habiller(c.rgb/c.a)*c.a,c.a):c; return; } if(c.a<uCoupe) discard; c.rgb/=c.a; vec3 l=mix(lueur(vOu),vec3(1.),min(1.,vClair.y)); c.rgb=palir(c.rgb,l)*vClair.x*l; s=vec4(habiller(c.rgb)*c.a,c.a); }`;
const FS_VIVANT = `${TETE}${LUMIERE} uniform float uTrait; uniform vec3 uSoleil; in vec3 vN; in vec3 vC; in vec2 vG; in vec2 vOu; out vec4 s;
float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5); }
float grain(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y); }
void main(){
  if(uSoleil.z>0.){ s=vec4(vec3(.10,.07,.16)*uSoleil.z,uSoleil.z); return; }
  vec3 l=lueur(vOu);
  if(uTrait>0.){ s=vec4(vC*.16*l,1.); return; }
  float n=dot(normalize(vN),normalize(vec3(-.55,-.5,.8)));
  float k=mix(.56,.86,smoothstep(-.35,.05,n))+.22*smoothstep(.35,.6,n)+.1*smoothstep(.82,.95,n);
  k*=.93+.1*grain(vG*vec2(38.,14.))+.05*grain(vG*90.);
  vec3 c=vC*k; c=mix(c,c*vec3(.86,.84,1.08),1.-smoothstep(-.3,.3,n));
  s=vec4(palir(c,l)*l,1.);
}`;
/** Une tranche par exemplaire ; la couleur des côtés est prise un peu en dedans du trait d'encre. */
const VS_PILE = `${TETE}${VS_CAM} uniform vec4 uBoite; uniform vec2 uZ; uniform float uNb; out vec2 vP; out float vH;
void main(){ vec2 k=vec2(gl_VertexID&1,gl_VertexID>>1); vP=mix(uBoite.xy,uBoite.zw,k); vH=(uNb-float(gl_InstanceID))/uNb; gl_Position=projeter(vec3(vP,mix(uZ.x,uZ.y,vH))); }`;
const FS_PILE = `${TETE}${LUMIERE} uniform sampler2D uT; uniform vec4 uBoite; uniform vec2 uMil; uniform float uNb; uniform float uRond; uniform float uRayon; uniform vec4 uDos; uniform vec2 uPied;
in vec2 vP; in float vH; out vec4 s;
vec4 lire(vec2 p){ return image(uT,(p-uBoite.xy)/(uBoite.zw-uBoite.xy)); }
void main(){
  vec4 c=lire(vP); if(c.a<.55) discard;
  float haut=1.; vec2 d=vP-uMil; float r=length(d)/abs(uRayon);
  if(uRond>.5){ float l=dot(c.rgb/c.a,vec3(.3,.59,.11)); haut=sqrt(max(0.,1.-r*r*.93))*.82+l*.42; haut=min(1.,haut); if(uRond>1.5&&vH<.5-.5*sqrt(max(0.,1.-r*r*.95))) discard; }
  else if(uDos.w>0.) haut=dot(d,uDos.xy)>uDos.z?1.:uDos.w;
  if(vH>haut+.5/uNb) discard;
  float dessus=step(haut-1./uNb,vH);
  if(dessus<.5&&uRond<.5){ vec2 q=vP-normalize(d+1e-4)*min(.07,length(d)*.3); vec4 e=lire(q); if(e.a>.6&&uRayon>0.) c=e; vec4 g=textureLod(uT,(q-uBoite.xy)/(uBoite.zw-uBoite.xy),4.); if(g.a>.1) c=vec4(mix(c.rgb/c.a,g.rgb/g.a,uRayon>0.?.55:.85),1.); }
  vec3 t=c.rgb/c.a;
  float f=uRond>.5?mix(.5,1.06,smoothstep(.0,1.,vH)):mix(.46+.3*vH,1.,dessus);
  if(uRond<.5&&dessus<.5) f*=1.-.16*smoothstep(-.02,.02,d.x+d.y);
  vec3 l=lueur(uPied.x>-90.?uPied:vP); s=vec4(habiller(palir(t,l)*f*l),1.);
}`;

const toile = (l: number, h: number): CanvasRenderingContext2D => { const c = document.createElement('canvas'); c.width = Math.max(2, Math.round(l)); c.height = Math.max(2, Math.round(h)); return c.getContext('2d')!; };
const muet = (o: ObjetScene): ObjetScene => ({ ...o, brille: false, dessiner: () => undefined, ...(o.dessinerOmbre && { dessinerOmbre: (c: CanvasRenderingContext2D, e: Env) => o.dessinerOmbre!(c, e) }), ...(o.lumieres && { lumieres: (e: Env) => o.lumieres!(e) }) });
const sansOmbre = (o: ObjetScene): ObjetScene => { const r = muet(o); delete r.dessinerOmbre; return r; };

interface Pile { tex: [WebGLTexture, WebGLTexture]; b: B; z: [number, number]; mil: Vec; rayon: number; rond: number; dos: [number, number, number, number]; pied: Vec | null }
interface Maille { vao: WebGLVertexArrayObject; n: number; tex: () => WebGLTexture; toit?: boolean; /** Seulement toit ouvert. */ dedans?: boolean; touffe?: boolean; coupe?: number }

export function creerVue(canvas: HTMLCanvasElement, etat: EtatJeu): { rendre(v: Vue, m: Montre): void; tailler(l: number, h: number, k: number): void } {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, stencil: true })!;
  if (!gl) throw new Error('WebGL 2 manque');
  const { largeur: TL, hauteur: TH } = etat.terrain;
  const env = [15, 23].map((h) => envPourHeure(h, { pxParM: 72, temps: 1.3 })) as [Env, Env];
  const petit = Math.min(screen.width, screen.height) < 600;
  const FIN = petit ? 64 : 80;

  const programme = (vs: string, fs: string): { p: WebGLProgram; u: (n: string) => WebGLUniformLocation | null } => {
    const p = gl.createProgram()!;
    for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) { const q = gl.createShader(t)!; gl.shaderSource(q, s); gl.compileShader(q); if (!gl.getShaderParameter(q, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(q) ?? 'shader'); gl.attachShader(p, q); }
    gl.linkProgram(p);
    const vus = new Map<string, WebGLUniformLocation | null>();
    return { p, u: (n) => { if (!vus.has(n)) vus.set(n, gl.getUniformLocation(p, n)); return vus.get(n)!; } };
  };
  const maille = programme(VS_MAILLE, FS_MAILLE);
  const pile = programme(VS_PILE, FS_PILE);
  const touffe = programme(VS_TOUFFE, FS_MAILLE);
  const vivant = programme(VS_VIVANT, FS_VIVANT);
  const paquet = (): { vao: WebGLVertexArrayObject; tampon: WebGLBuffer } => {
    const c = { vao: gl.createVertexArray()!, tampon: gl.createBuffer()! };
    gl.bindVertexArray(c.vao); gl.bindBuffer(gl.ARRAY_BUFFER, c.tampon);
    [3, 3, 3, 2, 1].reduce((o, n, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, FLOTTANTS_VIVANT * 4, o * 4); return o + n; }, 0);
    gl.bindVertexArray(null);
    return c;
  };
  const corps = paquet(), formes = paquet(), gens = modelerGens();
  console.info(`gens : ${Math.round(gens.sommets.length / FLOTTANTS_VIVANT / 3)} triangles`);
  gl.bindBuffer(gl.ARRAY_BUFFER, formes.tampon); gl.bufferData(gl.ARRAY_BUFFER, gens.sommets, gl.STATIC_DRAW);
  const ICI = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];
  const fin = gl.getExtension('EXT_texture_filter_anisotropic');
  const texture = (c: CanvasRenderingContext2D, repete = false): WebGLTexture => {
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, c.canvas);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    if (fin) gl.texParameterf(gl.TEXTURE_2D, fin.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    if (!repete) for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, w, gl.CLAMP_TO_EDGE);
    return t;
  };
  const peindre = (objets: readonly ObjetScene[], b: B, px: number, e: Env): WebGLTexture => {
    const c = toile((b.x1 - b.x0) * px, (b.y1 - b.y0) * px);
    for (const o of objets) { c.save(); c.setTransform(px, 0, 0, px, -b.x0 * px, -b.y0 * px); o.dessiner(c, { ...e, pxParM: px }); c.restore(); }
    return texture(c);
  };
  /** Les deux images, de jour et de nuit ; celle de nuit ne se fait que si on la demande. */
  const deux = (f: (e: Env) => WebGLTexture): [WebGLTexture, WebGLTexture] => { const faites: (WebGLTexture | undefined)[] = []; return new Proxy([] as unknown as [WebGLTexture, WebGLTexture], { get: (_, k) => (faites[Number(k)] ??= f(env[Number(k)]!)) }); };

  // ------------------------------------------------ Le sol, avec ses ombres et ses lumières, et la carte de lumière
  const grand: B = { x0: -M, y0: -M, x1: TL + M, y1: TH + M };
  const scenes = [sceneReference(etat, () => 0), sceneReference(etat, () => 1)];
  const cuire = (objets: ObjetScene[], e: Env, px: number, fondu = false): WebGLTexture => {
    const c = toile((TL + 2 * M) * px, (TH + 2 * M) * px);
    rendreScene(c, objets, e, { cx: TL / 2, cy: TH / 2, echelle: px, px: 0, py: 0, largeur: c.canvas.width, hauteur: c.canvas.height });
    // Le bord du terrain s'efface : la nuit du jeu y a laissé son voile.
    if (fondu) { const f = toile((TL + 2 * M) * 16, (TH + 2 * M) * 16); f.setTransform(16, 0, 0, 16, M * 16, M * 16); objets[0]!.dessiner(f, { ...env[0], pxParM: 16 }); c.globalCompositeOperation = 'destination-in'; c.drawImage(f.canvas, 0, 0, c.canvas.width, c.canvas.height); }
    return texture(c);
  };
  const DEBOUT = new Set(['mur', 'toit', 'exterieurHaut', 'meuble', 'exterieurBas']);
  /** L'ombre douce sous chaque meuble : c'est elle qui creuse le vide entre les pieds. */
  const dessous: ObjetScene = { couche: 'tapis', dessiner(c) {
    for (const m of etat.meubles) {
      const f = MEUBLES[m.type]!, q = etat.maisons.find((x) => x.id === m.maisonId);
      if (m.type === 'tapis' || f.l < 0.4) continue;
      c.save();
      if (q) { c.translate(q.x, q.y); c.rotate(q.angle); }
      c.translate(m.x, m.y); c.rotate(m.angle); c.fillStyle = '#1c0f1a';
      for (let i = 0; i < 9; i++) { const g = 0.16 - i * 0.045; c.globalAlpha = 0.085; c.beginPath(); c.roundRect(-f.l / 2 - g, -f.h / 2 - g, f.l + 2 * g, f.h + 2 * g, 0.14); c.fill(); }
      c.restore();
    }
  } };
  const faits = new Map<string, WebGLTexture>();
  const garder = (cle: string, f: () => WebGLTexture): WebGLTexture => { let t = faits.get(cle); if (!t) faits.set(cle, (t = f())); return t; };
  const sol = (m: Montre): WebGLTexture => garder(`sol${m.toits}${m.nuit}`, () => cuire(scenes[+m.toits]!.map((o) => (DEBOUT.has(o.couche) ? muet(o) : o)).concat(dessous), env[+m.nuit]!, FIN, m.nuit));
  const blanc = (() => { const c = toile(2, 2); c.fillStyle = '#fff'; c.fillRect(0, 0, 2, 2); return texture(c); })();
  const lumiere = (m: Montre): WebGLTexture => !m.nuit ? blanc : garder(`lum${m.toits}`, () => cuire([{ couche: 'sol', dessiner(c) { c.fillStyle = '#fff'; c.fillRect(-5, -5, TL + 10, TH + 10); } }, ...scenes[+m.toits]!.map(sansOmbre)], env[1], 16));

  // ------------------------------------------------ Mailles : x, y, z, u, v, clarté, éclat propre, où lire la lumière
  const monter = (s: (Sommet | Coin)[], tex: () => WebGLTexture, toit = false): Maille => {
    const image = s[0]?.length === 11, forme = image ? [3, 2, 2, 2, 2] : [3, 2, 2, 2];
    const vao = gl.createVertexArray()!;
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(s.flat()), gl.STATIC_DRAW);
    forme.reduce((o, n, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, image ? 44 : 36, o * 4); return o + n; }, 0);
    return { vao, n: s.length, tex, toit, touffe: image };
  };
  const carre = (a: Sommet, b: Sommet, c: Sommet, d: Sommet): Sommet[] => [a, b, c, a, c, d];
  const sommetPlat = (b: B) => (x: number, y: number, z: number, k = 1): Sommet => [x, y, z, (x - b.x0) / (b.x1 - b.x0), (y - b.y0) / (b.y1 - b.y0), k, 0, x, y];
  const plat = (b: B, z: number): Sommet[] => { const s = sommetPlat(b); return carre(s(b.x0, b.y0, z), s(b.x1, b.y0, z), s(b.x1, b.y1, z), s(b.x0, b.y1, z)); };
  let montre: Montre = { toits: false, nuit: false, murs: 1.5, style: 0, volets: true, temps: 0 };
  const leSol = monter(plat(grand, 0), () => sol(montre));

  /** Face d'un mur, peinte avec les textures du jeu : 8 m de long, 2,4 m de haut. */
  const FACE = { l: 8, h: 2.4 };
  const face = (mur: string, cloison: boolean): WebGLTexture => garder(`face${mur}${cloison}`, () => {
    const c = toile(FACE.l * 80, FACE.h * 80), m = MURS[mur]!, q = rectangle(FACE.l / 2, FACE.h / 2, FACE.l + 0.4, FACE.h + 0.4);
    c.setTransform(80, 0, 0, 80, 0, 0);
    if (cloison || m.texture === 'madriers') planches(c, q, { graine: 7, teinte: cloison ? m.teinteCloison : m.teinte, largeur: 0.24, longueur: cloison ? 1.7 : m.longueur, usure: m.usure });
    else blocsPierre(c, q, { graine: 7, teinte: m.teinte, hauteur: 0.3, largeur: m.longueur, usure: m.usure });
    return texture(c, true);
  });
  /** Porte (0) et fenêtre (1) vues de face, de jour ou éclairées, côte à côte avec un aplat de bois (2). */
  const battants = deux((e) => {
    const c = toile(3 * 128, 192);
    const bois = (x: number, y: number, l: number, h: number, t: string, large: number): void => { c.save(); c.translate(x, y); c.scale(128, 128); planches(c, rectangle(l / 2, h / 2, l, h), { graine: 5, teinte: t, largeur: large, longueur: 3, angle: Math.PI / 2, usure: 0.4 }); c.restore(); };
    bois(0, 0, 1, 1.5, PALETTE.bois, 0.2);
    c.strokeStyle = PALETTE.encre; c.lineWidth = 7; c.strokeRect(4, 4, 120, 184);
    c.fillStyle = PALETTE.encre; for (const y of [38, 138]) c.fillRect(6, y, 92, 9);
    c.beginPath(); c.arc(106, 100, 7, 0, 7); c.fill();
    bois(128, 0, 1, 1.5, PALETTE.boisFonce, 0.3);
    c.fillStyle = e.nuit > 0.5 ? PALETTE.vitreEclairee : '#a9c3c4'; c.fillRect(140, 14, 104, 164);
    c.strokeStyle = PALETTE.encre; c.lineWidth = 6; c.strokeRect(140, 14, 104, 164);
    c.lineWidth = 7; c.strokeStyle = PALETTE.boisFonce; c.beginPath(); c.moveTo(192, 14); c.lineTo(192, 178); c.moveTo(140, 96); c.lineTo(244, 96); c.stroke();
    bois(256, 0, 1, 1.5, PALETTE.boisFonce, 0.3);
    return texture(c);
  });

  const matieres = deux((e) => { const c = toile(2, 2); peindreMatieres(c, e); const t = texture(c); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LOD, 3); return t; });
  /** Le dessus des meubles et du muret : les dessins du jeu, tous à leur place dans le monde. */
  const duJeu = deux((e) => peindre([...etat.meubles.filter((m) => m.type !== 'tapis' && MEUBLES[m.type]!.l >= 0.4).flatMap((m) => { const q = etat.maisons.find((x) => x.id === m.maisonId), o = creerMeuble(m.type, m.x, m.y, m.angle, m); return q ? o.map((y) => placer(y, q.x, q.y, q.angle)) : o; }), ...etat.traces.flatMap((t) => creerTrace(t.type, t.trace, { graine: t.graine, modele: t.modele, ferme: t.ferme }))], grand, FIN * 1.2, e));
  const finir = (m: Modele, dedans = false): Maille[] => {
    const res: Maille[] = [];
    const de = (s: (Sommet | Coin)[], t: [WebGLTexture, WebGLTexture], coupe: number): void => { if (s.length) res.push({ ...monter(s, () => t[+montre.nuit as 0 | 1]), dedans, coupe }); };
    de(m.murs, matieres, 0.5);
    de(m.dessus.map(([x, y, z, , , k, e, a, b]): Sommet => [x, y, z, (x + M) / (TL + 2 * M), (y + M) / (TH + 2 * M), k, e, a, b]), duJeu, 0.3);
    de(m.coins, matieres, 0.5);
    return res;
  };

  const maisons = (H: number): Maille[] => etat.maisons.flatMap((plan: PlanMaison): Maille[] => {
    const [co, si] = [Math.cos(plan.angle), Math.sin(plan.angle)];
    const monde = (p: Vec): Vec => ({ x: plan.x + p.x * co - p.y * si, y: plan.y + p.x * si + p.y * co });
    const segments = segmentsMur(plan), noeuds = noeudsMur(segments), ouvertures = placerOuvertures(plan, segments);
    const murs = tracerMurs(segments, noeuds, ouvertures);
    const coins = plan.pieces.flatMap((p) => p.contour).map(monde);
    const b: B = { x0: Math.min(...coins.map((p) => p.x)) - 1.3, y0: Math.min(...coins.map((p) => p.y)) - 1.3, x1: Math.max(...coins.map((p) => p.x)) + 1.3, y1: Math.max(...coins.map((p) => p.y)) + 1.3 };
    const parTex = new Map<string, { s: Sommet[]; tex: () => WebGLTexture }>();
    const groupe = (cle: string, tex: () => WebGLTexture): Sommet[] => { let g = parTex.get(cle); if (!g) parTex.set(cle, (g = { s: [], tex })); return g.s; };
    const neuf = creerModele();
    /** Une fenêtre ne luit la nuit que si quelque chose éclaire sa pièce. */
    const veille = (q: { piece: string; autre?: string }): boolean => plan.pieces.some((p) => (p.id === q.piece || p.id === q.autre) && etat.meubles.some((f) => f.maisonId === plan.id && !!MEUBLES[f.type]?.lumiere && dansPolygone(p.contour, f)));
    for (const m of murs) {
      const cloison = m.segment.type === 'cloison', { a } = m.segment;
      const u = { x: Math.cos(m.angle), y: Math.sin(m.angle) }, v = { x: -u.y, y: u.x };
      const pt = (s: number, t: number): Vec => monde({ x: a.x + u.x * s + v.x * t, y: a.y + u.y * s + v.y * t });
      const dans = groupe(`${m.segment.mur}${cloison}`, () => face(m.segment.mur, cloison));
      const pan = (s: Sommet[], s0: number, s1: number, t0: number, z0: number, z1: number, uv: (s: number, z: number) => [number, number], eclat = 0): void => {
        const c = Math.sign(t0) || 1, n = { x: (v.x * co - v.y * si) * c, y: (v.x * si + v.y * co) * c }, k = jour(n.x, n.y);
        const so = (q: number, z: number): Sommet => { const p = pt(q, t0), o = pt(q, t0 + c * 0.25), [x, y] = uv(q, z); return [p.x, p.y, z, x, y, k * (eclat ? 1.15 : 0.72 + 0.28 * Math.min(1, z / 1.2)), eclat, o.x, o.y]; };
        s.push(...carre(so(s0, z1), so(s1, z1), so(s1, z0), so(s0, z0)));
      };
      const brique = (s: number, z: number): [number, number] => [s / FACE.l, 1 - z / FACE.h];
      const e = m.epaisseur / 2;
      for (const [s0, s1] of m.pleins) for (const t of [e, -e]) pan(dans, s0, s1, t, 0, H, brique);
      for (const o of ouvertures.filter((q) => q.segment === m.segment)) {
        const s0 = o.s - o.largeur / 2, s1 = o.s + o.largeur / 2, porte = o.ouverture.type === 'porte';
        const [bas, haut] = porte ? [0, H * 0.9] : [H * 0.4, H * 0.86];
        for (const t of [e, -e]) { if (!porte) pan(dans, s0, s1, t, 0, bas, brique); pan(dans, s0, s1, t, haut, H, brique); }
        const c = pt(o.s, 0), vers = m.segment.normale.x * v.x + m.segment.normale.y * v.y < 0 ? Math.PI : 0, ici = neuf.poser({ x: c.x, y: c.y, angle: plan.angle + m.angle + vers });
        if (porte) monterPorte(ici, o.largeur, e, haut); else monterFenetre(ici, o.largeur, e, bas, haut, montre.nuit && veille(m.segment), montre.volets && !cloison ? (vers ? [m.longueur - s1, s0] : [s0, m.longueur - s1]) : null);
      }
    }
    // Les poteaux d'angle, par-dessus les bouts de mur.
    for (const p of poteaux(noeuds, murs)) {
      const q = emprisePoteau(p).map(monde), bois = groupe('battants', () => battants[+montre.nuit as 0 | 1]);
      const c = { x: (q[0]!.x + q[2]!.x) / 2, y: (q[0]!.y + q[2]!.y) / 2 };
      q.forEach((a, i) => {
        const d = q[(i + 1) % 4]!, n = { x: (a.x + d.x) / 2 - c.x, y: (a.y + d.y) / 2 - c.y }, l = Math.hypot(n.x, n.y), k = jour(n.x / l, n.y / l) * 1.15;
        const so = (r: Vec, z: number, w: number): Sommet => [r.x, r.y, z, (2.1 + 0.3 * w) / 3, 1 - z / H, k, 0, r.x + n.x * 2, r.y + n.y * 2];
        bois.push(...carre(so(a, H, 0), so(d, H, 1), so(d, 0, 1), so(a, 0, 0)));
      });
    }
    const res = [...parTex.values()].map((g) => monter(g.s, g.tex));
    res.push(...finir(neuf));
    // Le dessus des murs est le dessin du jeu lui-même.
    const dessus = garderDeux(`dessus${plan.id}`, (e) => peindre(creerMaison({ ...plan, ouvertures: [] }, { opaciteToit: 0, vantaux: false }).filter((o) => o.couche === 'mur'), b, FIN, e));
    res.push(monter(plat(b, H + 0.01), () => dessus[+montre.nuit as 0 | 1]));
    // Le toit du jeu, posé sur sa pente.
    const mat = TOITS[plan.toit]!, toit = calculerToit(plan.pieces, segments, mat.debord), sp = sommetPlat(b);
    const image = garderDeux(`toit${plan.id}`, (e) => peindre(creerMaison(plan, { opaciteToit: 1, cheminees: [] }).filter((o) => o.couche === 'toit'), b, FIN, e));
    const z = (p: Vec, f: { a: number; b: number; c: number }): number => HAUT + 0.18 + (f.a * p.x + f.b * p.y + f.c - mat.debord) * PENTE_TOIT;
    const s: Sommet[] = [];
    for (const pan of toit.pans) for (const poly of pan.visibles) for (let i = 1; i < poly.length - 1; i++) for (const p of [poly[0]!, poly[i]!, poly[i + 1]!]) { const w = monde(p), q = sp(w.x, w.y, z(p, pan.altitude)); s.push([q[0], q[1], q[2], q[3], q[4], 1, 0, ...CIEL]); }
    res.push(monter(s, () => image[+montre.nuit as 0 | 1], true));
    // La tranche du toit, tout le long de l'égout.
    const rive: Sommet[] = [];
    for (const l of toit.lignes) if (l.type === 'egout' || l.type === 'rive') { const [p, q] = [monde(l.a), monde(l.b)], [zp, zq] = [l.a, l.b].map((r) => HAUT + 0.18 + (toit.altitude(r) - mat.debord) * PENTE_TOIT) as [number, number]; const so = (r: Vec, h: number, x: number): Sommet => [r.x, r.y, h, 0.8 + x * 0.1, 0.5, 0.7, 0, ...CIEL]; rive.push(...carre(so(p, zp, 0), so(q, zq, 1), so(q, zq - 0.2, 1), so(p, zp - 0.2, 0))); }
    if (rive.length) res.push(monter(rive, () => battants[+montre.nuit as 0 | 1], true));
    for (const f of etat.meubles.filter((x) => x.maisonId === plan.id && x.type === 'atre_pierre')) {
      const ou = { x: f.x - Math.sin(f.angle) * 0.2, y: f.y + Math.cos(f.angle) * 0.2 }, c = rectangle(ou.x, ou.y, 0.8, 0.7).map(monde), zh = HAUT + toit.altitude(ou) * PENTE_TOIT + 0.7, ch: Sommet[] = [];
      const mi = monde(ou);
      c.forEach((a, i) => { const d = c[(i + 1) % 4]!, l = Math.hypot((a.x + d.x) / 2 - mi.x, (a.y + d.y) / 2 - mi.y), k = jour(((a.x + d.x) / 2 - mi.x) / l, ((a.y + d.y) / 2 - mi.y) / l); const so = (r: Vec, h: number, x: number): Sommet => [r.x, r.y, h, x / 9, -h / FACE.h, k, 0, ...CIEL]; ch.push(...carre(so(a, zh, 0), so(d, zh, 1), so(d, 2, 1), so(a, 2, 0))); });
      const so = (r: Vec, k: number, x: number, y: number): Sommet => [r.x, r.y, zh, x / 9, y / 3, k, 0, ...CIEL];
      ch.push(...carre(so(c[0]!, 1, 0, 0), so(c[1]!, 1, 1, 0), so(c[2]!, 1, 1, 1), so(c[3]!, 1, 0, 1)));
      const t = c.map((p) => ({ x: mi.x + (p.x - mi.x) * 0.55, y: mi.y + (p.y - mi.y) * 0.55 })).map((r): Sommet => [r.x, r.y, zh + 0.01, 0.1, 0.1, 0.12, 0, ...CIEL]);
      ch.push(...carre(t[0]!, t[1]!, t[2]!, t[3]!));
      res.push(monter(ch, () => face('pierre', false), true));
    }
    return res;
  });
  /** Hauteur des murs sous un toit fermé (m). */
  const HAUT = 2.2;
  const paires = new Map<string, [WebGLTexture, WebGLTexture]>();
  function garderDeux(cle: string, f: (e: Env) => WebGLTexture): [WebGLTexture, WebGLTexture] { let t = paires.get(cle); if (!t) paires.set(cle, (t = deux(f))); return t; }
  const batis = new Map<string, Maille[]>();

  // ------------------------------------------------ Piles : meubles, arbres, clôtures
  const piles: (Pile & { dedans?: boolean })[] = [];
  const empiler = (objets: ObjetScene[], b: B, z: [number, number], mil: Vec, o: Partial<Pile> & { dedans?: boolean } = {}): void => void piles.push({ tex: deux((e) => peindre(objets, b, FIN * 1.25, e)), b, z, mil, rayon: 1, rond: 0, dos: [0, 0, 0, 0], pied: null, ...o });
  const neufs = creerModele();
  const poses = etat.meubles.filter((m) => m.type !== 'tapis').map((m) => {
    const plan = etat.maisons.find((p) => p.id === m.maisonId), f = MEUBLES[m.type]!, a = plan?.angle ?? 0;
    const ou = plan ? { x: plan.x + m.x * Math.cos(a) - m.y * Math.sin(a), y: plan.y + m.x * Math.sin(a) + m.y * Math.cos(a) } : { x: m.x, y: m.y };
    return { m, f, ou, angle: a + m.angle, r: Math.hypot(f.l, f.h) / 2 };
  });
  const poserMeubles = (H: number): Maille[] => {
    const dedans = creerModele();
    for (const { m, f, ou, angle } of poses) {
      const sous = f.l < 0.4 ? poses.find((q) => q.f.l > 0.6 && Math.hypot(q.ou.x - ou.x, q.ou.y - ou.y) < Math.min(q.f.l, q.f.h) * 0.75) : undefined;
      if (m.maisonId) monterMeuble(dedans.poser({ ...ou, angle, base: sous ? sous.f.hauteur : 0 }), m.type, m.modele, H);
    }
    return finir(dedans, true);
  };
  for (const { m, f, ou, angle, r } of poses) {
    if (monterMeuble((m.maisonId ? creerModele() : neufs).poser({ ...ou, angle }), m.type, m.modele, 1)) continue;
    const base = 0;
    const haut = Math.min(1.25, Math.max(0.12, f.hauteur));
    const b = { x0: ou.x - r - 0.3, y0: ou.y - r - 0.3, x1: ou.x + r + 0.3, y1: ou.y + r + 0.3 };
    empiler(creerMeuble(m.type, ou.x, ou.y, angle, m), b, [base, base + haut], ou, { dedans: !!m.maisonId, rayon: r });
  }
  for (const x of etat.exterieurs) {
    if (monterExterieur(neufs, x)) continue;
    const f = EXTERIEUR[x.type as keyof typeof EXTERIEUR] as { categorie: string; rayon: number; hauteur: number; rayonPied?: number; portee?: number }, k = x.echelle ?? 1, r = f.rayon * k;
    const c = Math.max(r, (f.portee ?? 0) * k) + 0.7, b = { x0: x.x - c, y0: x.y - c, x1: x.x + c, y1: x.y + c };
    const objets = creerExterieur(x.type, x.x, x.y, x.angle, { graine: x.graine, modele: x.modele, echelle: x.echelle });
    empiler(objets, b, [0, f.hauteur * k], x, { rond: 1, rayon: r * 1.1 });
  }
  for (const t of etat.traces) {
    if (monterTrace(neufs, t)) continue;
    const f = EXTERIEUR[t.type as keyof typeof EXTERIEUR] as { hauteur: number }, b = { x0: Math.min(...t.trace.map((p) => p.x)) - 0.7, y0: Math.min(...t.trace.map((p) => p.y)) - 0.7, x1: Math.max(...t.trace.map((p) => p.x)) + 0.7, y1: Math.max(...t.trace.map((p) => p.y)) + 0.7 };
    empiler(creerTrace(t.type, t.trace, { graine: t.graine, modele: t.modele, ferme: t.ferme }), b, [0, f.hauteur], { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 }, { rayon: -1 });
  }

  const dehors = finir(neufs);

  // ------------------------------------------------ Dessin
  let [l, h, dpr] = [1, 1, 1];
  const vide = gl.createVertexArray();
  return {
    tailler(l1, h1, k) { [l, h, dpr] = [l1, h1, k]; canvas.width = Math.round(l * k); canvas.height = Math.round(h * k); },
    rendre(v, m) {
      montre = m;
      const H = m.toits ? HAUT : m.murs;
      const cle = `${H}|${m.nuit}|${m.volets}`;
      if (!batis.has(cle)) batis.set(cle, [...maisons(H), ...poserMeubles(H)]);
      gl.viewport(0, 0, canvas.width, canvas.height);
      const [r, g, b] = lireCouleur(m.nuit ? '#15141f' : '#2b2420') as unknown as number[];
      gl.clearColor((r ?? 30) / 255, (g ?? 28) / 255, (b ?? 30) / 255, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      const [ct, st, cp, sp] = [Math.cos(v.tour), Math.sin(v.tour), Math.cos(v.pente), Math.sin(v.pente)];
      // Droite, haut de l'écran, vers l'œil.
      const axes = [ct, st, 0, st * sp, -ct * sp, cp, -st * cp, ct * cp, sp];
      const loin = v.perspective ? 1 / Math.max(17, h / 2 / Math.tan(0.27) / v.echelle) : 0;
      const camera = (p: typeof maille): void => {
        gl.useProgram(p.p);
        gl.uniformMatrix3fv(p.u('uAxes'), false, axes); gl.uniform3f(p.u('uCentre'), v.cx, v.cy, 0.5); gl.uniform2f(p.u('uZoom'), (2 * v.echelle) / l, (2 * v.echelle) / h); gl.uniform1f(p.u('uLoin'), loin);
        gl.uniform2f(p.u('uTerrain'), TL, TH); gl.uniform1f(p.u('uNuit'), +m.nuit); gl.uniform1f(p.u('uTemps'), m.temps); gl.uniform1f(p.u('uStyle'), m.style); gl.uniform2f(p.u('uEcran'), canvas.width, canvas.height); gl.uniform1i(p.u('uT'), 0); gl.uniform1i(p.u('uLum'), 1);
        const t = lumiere(m);
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, t); gl.activeTexture(gl.TEXTURE0);
      };
      const tracer = (q: Maille): void => { const t = q.tex(); gl.uniform1f((q.touffe ? touffe : maille).u('uCoupe'), q.coupe ?? 0.05); gl.bindTexture(gl.TEXTURE_2D, t); gl.bindVertexArray(q.vao); gl.drawArrays(gl.TRIANGLES, 0, q.n); };
      // Les images manquantes se peignent avant : ce travail-là lie d'autres textures.
      for (const q of piles) void q.tex[+m.nuit as 0 | 1];
      sol(m); lumiere(m); void matieres[+m.nuit as 0 | 1]; void duJeu[+m.nuit as 0 | 1];
      camera(maille);
      gl.depthMask(false); gl.uniform1f(maille.u('uSol'), 1); tracer(leSol); gl.depthMask(true); gl.uniform1f(maille.u('uSol'), 0);
      const vus = [...batis.get(cle)!, ...dehors].filter((q) => (m.toits ? !q.dedans : !q.toit));
      for (const q of vus) if (!q.touffe) tracer(q);
      camera(pile);
      gl.bindVertexArray(vide);
      for (const q of piles) {
        if (q.dedans && m.toits) continue;
        gl.bindTexture(gl.TEXTURE_2D, q.tex[+m.nuit as 0 | 1]);
        const nb = Math.max(6, Math.min(40, Math.ceil(((q.z[1] - q.z[0]) * v.echelle * dpr * cp) / 1.3)));
        gl.uniform4f(pile.u('uBoite'), q.b.x0, q.b.y0, q.b.x1, q.b.y1); gl.uniform2f(pile.u('uZ'), q.z[0], q.z[1]); gl.uniform2f(pile.u('uMil'), q.mil.x, q.mil.y); gl.uniform1f(pile.u('uNb'), nb); gl.uniform1f(pile.u('uRond'), q.rond); gl.uniform1f(pile.u('uRayon'), q.rayon); gl.uniform4f(pile.u('uDos'), ...q.dos); gl.uniform2f(pile.u('uPied'), q.pied?.x ?? -99, q.pied?.y ?? 0);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, nb);
      }
      camera(touffe);
      for (const q of vus) if (q.touffe) tracer(q);
      // Gens et bêtes, par-dessus tout ce qui est immobile.
      const s = animer(m.temps), o = env[+m.nuit]!.ombre, places: [Partie, readonly number[]][] = [];
      poserGens(gens, m.temps, (p, ou) => places.push([p, ou]));
      camera(vivant);
      gl.bindBuffer(gl.ARRAY_BUFFER, corps.tampon); gl.bufferData(gl.ARRAY_BUFFER, s, gl.DYNAMIC_DRAW);
      const tous = (): void => {
        gl.bindVertexArray(corps.vao); gl.uniformMatrix4x3fv(vivant.u('uOu'), false, ICI); gl.drawArrays(gl.TRIANGLES, 0, s.length / FLOTTANTS_VIVANT);
        gl.bindVertexArray(formes.vao);
        for (const [p, ou] of places) { gl.uniformMatrix4x3fv(vivant.u('uOu'), false, ou as number[]); gl.drawArrays(gl.TRIANGLES, p.debut, p.nb); }
      };
      // L'ombre ne se pose qu'une fois par point, même là où deux membres se croisent.
      gl.enable(gl.STENCIL_TEST); gl.stencilFunc(gl.EQUAL, 0, 255); gl.stencilOp(gl.KEEP, gl.KEEP, gl.INCR); gl.depthMask(false);
      gl.uniform3f(vivant.u('uSoleil'), o.dx, o.dy, o.force * 0.5); gl.uniform1f(vivant.u('uTrait'), 0); tous();
      gl.disable(gl.STENCIL_TEST); gl.depthMask(true);
      gl.uniform3f(vivant.u('uSoleil'), 0, 0, 0); gl.enable(gl.CULL_FACE); // Le monde a son y vers le bas : les faces tournent à l'envers.
      gl.cullFace(gl.BACK); gl.uniform1f(vivant.u('uTrait'), Math.min(0.03, Math.max(0.006, 1 / v.echelle))); tous();
      gl.cullFace(gl.FRONT); gl.uniform1f(vivant.u('uTrait'), 0); tous();
      gl.disable(gl.CULL_FACE);
    },
  };
}
