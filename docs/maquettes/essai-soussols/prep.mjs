import { createServer } from 'vite'; import { writeFileSync } from 'node:fs';
const v = await createServer({ logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', optimizeDeps: { noDiscovery: true } });
const [M, c, B] = await Promise.all(['/src/modele/index.ts', '/src/carte/index.ts', '/src/jeu/banc/sous-sols.ts'].map((x) => v.ssrLoadModule(x)));
M.brancherCarte(c.generateur, c.climatPour);
const { e, debut, moitie, murs, ...lieux } = B.hameauSouterrain();
// Le jeu en ligne n'a ni étage ni sous-sol : il montre les mêmes maisons, sans eux.
const nu = (x) => { const { demeures: _d, ...sim } = x.simulation; const haut = new Set(x.meubles.filter((m) => m.auNiveau).map((m) => m.id)); return { ...x, maisons: x.maisons.map(({ etages, liaisons, lucarnes, ...m }) => m), meubles: x.meubles.filter((m) => !m.auNiveau), simulation: { ...sim, batis: sim.batis?.filter((b) => !b.id.includes('^')), chantiers: sim.chantiers.filter((b) => !b.id.includes('^')), stocks: sim.stocks.filter((s) => !s.auNiveau && !haut.has(s.objetId)), faits: sim.faits?.filter((f) => !haut.has(f.id)), personnes: sim.personnes.map(({ auNiveau, escalier, ...p }) => ({ ...p, ordres: [], chemin: [], activite: { genre: 'oisif', etape: 'faire', fait: 0 } })) } }; };
const ecrire = (f) => JSON.stringify({ lieux, ...Object.fromEntries(Object.entries({ e, debut, moitie, murs }).map(([k, x]) => [k, M.serialiser(f(x))])) });
writeFileSync(`${process.env.DEST}/bases-nouveau.json`, ecrire((x) => x)); writeFileSync(`${process.env.DEST}/bases-actuel.json`, ecrire(nu)); console.log(JSON.stringify(lieux));
await v.close(); process.exit(0);
