/**
 * Aperçu du générateur de carte, en couleurs plates : une image par taille et par graine, plus une planche par taille.
 *   node scripts/apercu-pays.mjs [dossier] [graine graine …]
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { crc32, deflateSync } from 'node:zlib';
import { createServer } from 'vite';

const [dossier = '/tmp/claude-0/s/433445018763/scratchpad/carte', ...autres] = process.argv.slice(2);
const graines = autres.length ? autres.map(Number) : [1, 2, 3, 4, 5, 6];
/** Pixels par mètre de chaque image. */
const ECHELLE = { petite: 4, moyenne: 2, grande: 1 };

const COULEURS = { plaine: [186, 206, 120], coteau: [205, 188, 124], humide: [126, 172, 142], rive: [232, 214, 160] };
const FORETS = { feuillus: [98, 146, 72], coniferes: [44, 92, 78], bouleaux: [150, 180, 88], mixte: [76, 122, 74], vieille_foret: [38, 72, 38] };
const MONTAGNES = { granit: [146, 146, 152], calcaire: [206, 200, 184], ardoise: [92, 102, 122], gres_rouge: [178, 112, 88] };
const EAU = { riviere: [84, 148, 196], lac: [66, 128, 184], ocean: [44, 98, 156] };
const LIEU = { ruines: [170, 30, 30], vieux_pont: [120, 60, 10], cercle_pierres: [130, 40, 170], grotte: [20, 20, 20], cascade: [240, 250, 255], arbre_ancien: [0, 110, 0], source: [0, 220, 230], tour_effondree: [240, 130, 0] };
const SAUVAGE = { hetre: [104, 142, 50], pin: [58, 104, 84], chene: [54, 96, 38], bouleau: [118, 146, 52], sapin: [22, 62, 54], saule: [92, 128, 72], buisson: [84, 120, 52], fougere: [70, 110, 60], herbes_hautes: [150, 160, 80], roseaux: [140, 130, 60], rocher_sauvage: [112, 108, 104], affleurement: [84, 80, 80] };

function png(largeur, hauteur, rgb) {
  const morceau = (type, donnees) => {
    const corps = Buffer.concat([Buffer.from(type), donnees]);
    const b = Buffer.alloc(corps.length + 8);
    b.writeUInt32BE(donnees.length, 0);
    corps.copy(b, 4);
    b.writeUInt32BE(crc32(corps), corps.length + 4);
    return b;
  };
  const tete = Buffer.alloc(13);
  tete.writeUInt32BE(largeur, 0);
  tete.writeUInt32BE(hauteur, 4);
  tete.set([8, 2, 0, 0, 0], 8);
  const lignes = Buffer.alloc((largeur * 3 + 1) * hauteur);
  for (let y = 0; y < hauteur; y++) Buffer.from(rgb.buffer, y * largeur * 3, largeur * 3).copy(lignes, y * (largeur * 3 + 1) + 1);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), morceau('IHDR', tete), morceau('IDAT', deflateSync(lignes)), morceau('IEND', Buffer.alloc(0))]);
}

const serveur = await createServer({ configFile: false, logLevel: 'error', appType: 'custom', server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true } });
try {
  const C = await serveur.ssrLoadModule('/src/carte/index.ts');
  const { EXTERIEUR } = await serveur.ssrLoadModule('/src/donnees/exterieur.ts');
  const { ROCHERS } = await serveur.ssrLoadModule('/src/donnees/nature.ts');
  const rayon = (s) => s.echelle * (ROCHERS[s.type]?.modeles[s.modele].rayon ?? EXTERIEUR[s.type]?.rayon);
  mkdirSync(dossier, { recursive: true });
  C.genererCarte(99, 'petite');
  for (const taille of Object.keys(ECHELLE)) {
    const e = ECHELLE[taille];
    const cote = C.COTE_CARTE[taille];
    const L = cote * e;
    const planche = { l: L * 3 + 20, h: L * Math.ceil(graines.length / 3) + 10 * (Math.ceil(graines.length / 3) - 1) };
    const pixels = new Uint8Array(planche.l * planche.h * 3).fill(255);
    for (const [rang, graine] of graines.entries()) {
      const t0 = performance.now();
      const carte = C.genererCarte(graine, taille);
      const duree = performance.now() - t0;
      const image = new Uint8Array(L * L * 3);
      const point = (x, y, c, force = 1) => {
        if (x < 0 || y < 0 || x >= L || y >= L) return;
        const o = (Math.floor(y) * L + Math.floor(x)) * 3;
        for (let k = 0; k < 3; k++) image[o + k] = Math.max(0, Math.min(255, image[o + k] * (1 - force) + c[k] * force));
      };
      const disque = (x, y, r, c, force = 1) => {
        for (let v = Math.floor(-r); v <= r; v++) for (let u = Math.floor(-r); u <= r; u++) if (u * u + v * v <= r * r) point(x + u, y + v, c, force);
      };
      for (let y = 0; y < L; y++) {
        for (let x = 0; x < L; x++) {
          const [cx, cy] = [Math.floor(x / e), Math.floor(y / e)];
          const i = cy * cote + cx;
          const sol = C.SOLS[carte.sols[i]];
          const c = sol === 'eau' ? EAU[C.EAUX[carte.eaux[i]]] : sol === 'foret' ? FORETS[C.ESSENCES[carte.varietes[i]]] : sol === 'montagne' ? MONTAGNES[C.ROCHES[carte.varietes[i]]] : COULEURS[sol];
          // Lumière venue du haut à gauche, pour lire le relief.
          const [u, v] = [Math.min(cote - 1, cx + 2), Math.min(cote - 1, cy + 2)];
          const jour = sol === 'eau' ? 1 : 1 + Math.max(-0.3, Math.min(0.3, (carte.relief[v * cote + u] - carte.relief[i]) * -0.02));
          point(x, y, c.map((q) => q * jour));
        }
      }
      let nombre = 0;
      let animaux = 0;
      for (let by = 0; by * 32 < cote; by++) {
        for (let bx = 0; bx * 32 < cote; bx++) {
          for (const s of C.sauvagesDuBloc(carte, bx, by)) {
            nombre++;
            disque(s.x * e, s.y * e, rayon(s) * e * 0.85, SAUVAGE[s.type], e >= 2 ? 0.8 : 0.45);
          }
          for (const a of C.animauxDuBloc(carte, bx, by)) {
            animaux++;
            if (e >= 4) disque(a.x * e, a.y * e, 3, [255, 80, 160]);
          }
        }
      }
      const { x, y } = carte.depart;
      for (let k = 0; k <= 40 * e; k++) for (let q = 0; q < 2; q++) for (const [u, v] of [[k, q], [k, 40 * e - q], [q, k], [40 * e - q, k]]) point(x * e + u, y * e + v, [220, 0, 0]);
      for (const l of carte.lieux) {
        const r = Math.max(7, l.rayon * e * 0.5);
        disque(l.x * e, l.y * e, r + 2, [255, 255, 255]);
        disque(l.x * e, l.y * e, r, LIEU[l.type]);
      }
      writeFileSync(`${dossier}/${taille}-${graine}.png`, png(L, L, image));
      const [ox, oy] = [(rang % 3) * (L + 10), Math.floor(rang / 3) * (L + 10)];
      for (let v = 0; v < L; v++) pixels.set(image.subarray(v * L * 3, (v + 1) * L * 3), ((oy + v) * planche.l + ox) * 3);
      const parts = C.SOLS.map((s, k) => `${s} ${Math.round((100 * carte.sols.reduce((n, v) => n + (v === k ? 1 : 0), 0)) / carte.sols.length)}%`).join(' ');
      console.log(`${taille} ${graine} : ${duree.toFixed(0)} ms, ${parts}, ${nombre} sauvages, ${animaux} groupes d'animaux, ${carte.gisements.length} gisements, lieux ${carte.lieux.map((l) => l.type).join(' ')}`);
    }
    writeFileSync(`${dossier}/planche-${taille}.png`, png(planche.l, planche.h, pixels));
  }
  console.log(`Images dans ${dossier}`);
} finally {
  await serveur.close();
}
