import { createServer } from 'vite'; import { writeFileSync } from 'node:fs';
const v = await createServer({ logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', optimizeDeps: { noDiscovery: true } });
const [M, c, N] = await Promise.all(['/src/modele/index.ts', '/src/carte/index.ts', '/src/jeu/banc/noir.ts'].map((x) => v.ssrLoadModule(x)));
M.brancherCarte(c.generateur, c.climatPour);
const s = N.noir();
const nuit = N.aLHeure(s.e, 23), portes = N.aLHeure(s.e, 23, [s.dedans, s.dehors]);
const sans = N.dehorsLaNuit(s, false), avec = N.dehorsLaNuit(s, true);
const pleines = N.bougiesEnReserve(s, 3, 12), vides = N.bougiesEnReserve(s, 0, 0);
// La lanterne posée est automatique, et le joueur veille dans sa pièce.
const main = N.lanterneALaMain(s), choix = { ...main, simulation: { ...main.simulation, demeures: { ...main.simulation.demeures, lanternes: main.simulation.demeures.lanternes.map(({ quand: _q, ...l }) => l) }, personnes: main.simulation.personnes.map((p) => (p.statut === 'joueur' ? { ...p, x: s.gauche.x + 1.6, y: s.gauche.y + 1.3, chemin: [] } : p)) } };
const lieux = { aubin: N.AUBIN, maison: s.maison, milieu: s.milieu, gauche: s.gauche };
const nu = (e) => { const { demeures: _d, ...sim } = e.simulation; const simulation = { ...sim, personnes: sim.personnes.map(({ lumiere, eclaire, ...p }) => p) }; return { ...e, maisons: e.maisons.map(({ etages, ...m }) => m), simulation }; };
const ecrire = (o) => Object.fromEntries(Object.entries(o).map(([k, e]) => [k, M.serialiser(e)]));
const cave = (n, o) => N.enBas(s, n, o).e;
const caves = { rien: cave(-1), torche: cave(-1, { porte: 'torche' }), simple: cave(-1, { porte: 'lanterne' }), superbe: cave(-1, { porte: 'lanterne', richesse: 3 }), posees: cave(-1, { posees: true }), fond: cave(-2, { porte: 'torche' }) };
writeFileSync(`${process.env.DEST}/bases-nouveau.json`, JSON.stringify({ lieux, ...ecrire({ nuit, portes, sans, avec, pleines, vides, choix, ...caves }) }));
// Le jeu en ligne n'a pas de sous-sol : il montre la même maison, la nuit, au rez-de-chaussée.
writeFileSync(`${process.env.DEST}/bases-actuel.json`, JSON.stringify({ lieux, ...ecrire({ nuit: nu(nuit), portes: nu(portes), sans: nu(sans), avec: nu(sans), choix: nu(choix) }) }));
await v.close(); process.exit(0);
