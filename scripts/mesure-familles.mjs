/**
 * Ce que coûtent les familles : les règles, puis ce que lit chaque image, sans famille, avec une, et avec trente-cinq.
 *   node scripts/mesure-familles.mjs
 * Chaque mesure est la meilleure de cinq : la machine peut être partagée.
 */
import { createServer } from 'vite';

const v = await createServer({ logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', optimizeDeps: { noDiscovery: true } });
const [M, c, S, D] = await Promise.all(['/src/modele/index.ts', '/src/carte/index.ts', '/src/simulation/index.ts', '/src/jeu/banc/domaine.ts'].map((x) => v.ssrLoadModule(x)));
M.brancherCarte(c.generateur, c.climatPour);
const d = D.domaine({ graine: 1 });
const attend = D.quandIlsAttendent(d.e);
const f = D.familles(attend)[0];
const r = S.installerFamille(attend, f.id, 'loue', { x: d.pre.x + 2, y: d.pre.y + 2, l: 12, h: Math.ceil(f.surface / 12) });
if (!r.ok) throw new Error(r.raison);
const une = D.jusqua(r.etat, (e) => D.familles(e)[0].etape === 'installee' && e.horloge.heure > 8.9 && e.horloge.heure < 10);
const avec = (l) => ({ ...une, simulation: { ...une.simulation, familles: { ...une.simulation.familles, familles: l } } });
/** La même famille, trente-cinq fois : le compte, les trajets et le dessin de trente-cinq. Au même endroit : seule la marche y gagne. */
const bis = (n) => JSON.parse(JSON.stringify(D.familles(une)[0]).replaceAll('famille-1', `famille-${n}`).replace('"numero":1,', `"numero":${n},`));
const cas = { 'sans famille': avec([]), 'une famille': une, '35 familles': avec(Array.from({ length: 35 }, (_, i) => bis(i + 1))) };
const mieux = (faire) => Math.min(...Array.from({ length: 5 }, () => { const t = performance.now(); faire(); return performance.now() - t; }));
for (const [nom, e] of Object.entries(cas)) {
  S.avancer(e, 24);
  const jour = mieux(() => { let q = e; for (let k = 0; k < 1440; k++) q = S.avancer(q, 1 / 60); });
  // Une image à ×1 : trois millièmes d'heure de plus, tout relu.
  const images = Array.from({ length: 600 }, (_, k) => ({ ...e, horloge: { ...e.horloge, heure: e.horloge.heure + k / 1e5 } }));
  const lire = mieux(() => { for (const x of images) { const q = { ...x }; const t = S.portesTenues(q); S.gens(S.avecFamilles(q, t)); S.charrettesDesFamilles(q); } });
  console.log(`${nom.padEnd(13)} : une minute de jeu ${(jour / 1440).toFixed(4)} ms ; lire les gens et les maisons, par image ${(lire / 600).toFixed(4)} ms (${S.gens(e).length} gens)`);
}
await v.close();
