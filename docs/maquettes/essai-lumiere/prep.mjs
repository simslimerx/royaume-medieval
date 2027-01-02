import { createServer } from 'vite'; import { writeFileSync } from 'node:fs';
const v = await createServer({ logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', optimizeDeps: { noDiscovery: true } });
const [M, c, N] = await Promise.all(['/src/modele/index.ts', '/src/carte/index.ts', '/src/jeu/banc/noir.ts'].map((x) => v.ssrLoadModule(x)));
M.brancherCarte(c.generateur, c.climatPour);
const s = N.noir();
const nuit = N.aLHeure(s.e, 23), portes = N.aLHeure(s.e, 23, [s.dedans, s.dehors]);
const sans = N.dehorsLaNuit(s, false), avec = N.dehorsLaNuit(s, true);
const lieux = { maison: s.maison, milieu: s.milieu, gauche: s.gauche };
const nu = (e) => { const { demeures: _d, ...sim } = e.simulation; const simulation = { ...sim, personnes: sim.personnes.map(({ lumiere, eclaire, ...p }) => p) }; return { ...e, maisons: e.maisons.map(({ etages, ...m }) => m), simulation }; };
const ecrire = (o) => Object.fromEntries(Object.entries(o).map(([k, e]) => [k, M.serialiser(e)]));
const cave = (n, o) => N.enBas(s, n, o).e;
const caves = { rien: cave(-1), torche: cave(-1, { porte: 'torche' }), simple: cave(-1, { porte: 'lanterne' }), superbe: cave(-1, { porte: 'lanterne', richesse: 3 }), posees: cave(-1, { posees: true }), fond: cave(-2, { porte: 'torche' }) };
writeFileSync(`${process.env.DEST}/bases-nouveau.json`, JSON.stringify({ lieux, ...ecrire({ nuit, portes, sans, avec, ...caves }) }));
// Le jeu en ligne n'a pas de sous-sol : il montre la même maison, la nuit, au rez-de-chaussée.
writeFileSync(`${process.env.DEST}/bases-actuel.json`, JSON.stringify({ lieux, ...ecrire({ nuit: nu(nuit), portes: nu(portes), sans: nu(sans), avec: nu(sans) }) }));
await v.close(); process.exit(0);
