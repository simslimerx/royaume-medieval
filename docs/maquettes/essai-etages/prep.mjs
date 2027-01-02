import { createServer } from 'vite'; import { writeFileSync } from 'node:fs';
const v = await createServer({ logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', optimizeDeps: { noDiscovery: true } });
const [M,c,E] = await Promise.all(['/src/modele/index.ts','/src/carte/index.ts','/src/jeu/banc/etages.ts'].map((x)=>v.ssrLoadModule(x)));
M.brancherCarte(c.generateur, c.climatPour);
const { e: e0, ...r } = E.hameau();
// De quoi bâtir aussi un étage de pierre.
const { e } = E.garnirChantier({ e: e0, id: r.ids.chez, o: { x: r.chez.x - 30, y: r.chez.y + 5 } }, { pierre_taillee: 200, chaux: 100, mortier: 100, ardoise: 200, tuiles: 300, fer: 60, charbon: 60 });
const D = process.env.DEST;
writeFileSync(D+'/base-nouveau.txt', M.serialiser(e));
const s = e.simulation; const { demeures: _d, ...sim } = s;
const nu = { ...e, maisons: e.maisons.map(({ etages, liaisons, lucarnes, ...m }) => m), meubles: e.meubles.filter((m) => !m.auNiveau), simulation: { ...sim, batis: sim.batis?.filter((b) => !b.id.includes('^')), faits: sim.faits?.filter((f) => !e.meubles.some((m) => m.auNiveau && m.id === f.id)), personnes: sim.personnes.map(({ auNiveau, ...p }) => p) } };
writeFileSync(D+'/base-actuel.txt', M.serialiser(nu));
writeFileSync(D+'/lieux.json', JSON.stringify(r)); console.log(JSON.stringify(r), e.maisons.map(m=>[m.id,(m.etages??[]).map(x=>x.n)]));
await v.close(); process.exit(0);
