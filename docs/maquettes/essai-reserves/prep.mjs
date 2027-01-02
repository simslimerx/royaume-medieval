import { createServer } from 'vite'; import { writeFileSync } from 'node:fs';
const v = await createServer({ logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', optimizeDeps: { noDiscovery: true } });
const [M, c, R, T] = await Promise.all(['/src/modele/index.ts', '/src/carte/index.ts', '/src/jeu/banc/reserves-pleines.ts', '/src/simulation/tresors.ts'].map((x) => v.ssrLoadModule(x)));
M.brancherCarte(c.generateur, c.climatPour);
const a = R.troisRangees(), t = R.tresor(46050), s = R.tasSeul(5000);
const lieux = { rangees: a.rangees.map((l) => l.map((x) => ({ type: x.type, id: x.id, quoi: x.quoi, ...x.ou }))), coffres: t.coffres.map((x) => ({ ...x.ou, id: x.id, garde: T.gardeDuCoffre(x.type), bijoux: x.quoi })), tas: t.tas.ou, sacs: t.sacs.map((x) => x.ou), seul: s.ou };
// Le jeu en ligne ne connaît pas ces meubles : on les ôte, avec ce qu'ils gardent.
const NEUFS = new Set(['tonneau_gros', 'tonneau_robinet', 'table_fromages', 'barre_viande', 'couronne_viande', 'cordes_viande', 'tas_or', 'sac_pieces']);
const nu = (e) => { const partis = new Set(e.meubles.filter((m) => NEUFS.has(m.type)).map((m) => m.id)); const { demeures: _d, ...sim } = e.simulation; return { ...e, meubles: e.meubles.filter((m) => !partis.has(m.id)).map(({ ouvert, ...m }) => m), simulation: { ...sim, faits: sim.faits?.filter((f) => !partis.has(f.id)), stocks: sim.stocks.filter((x) => !partis.has(x.objetId)) } }; };
// L'âne, la charrette et le chariot du départ s'en vont plus loin : on ne regarde que les meubles.
const loin = (e) => { const { caravane, attelage: q, ...sim } = e.simulation; const o = { x: lieux.coffres[0].x - 14, y: lieux.coffres[0].y - 8 }; return { ...e, exterieurs: e.exterieurs.filter((x) => x.id !== caravane?.objetId), simulation: { ...sim, ...(q && { attelage: { ...q, betes: q.betes.map((b) => ({ ...b, ...o, piquet: o })), charrettes: q.charrettes.map((x) => ({ ...x, x: o.x - 4, y: o.y })) } }) } }; };
for (const [nom, f] of [['nouveau', (e) => e], ['actuel', nu]]) writeFileSync(`${process.env.DEST}/bases-${nom}.json`, JSON.stringify({ lieux, rangees: M.serialiser(f(loin(a.e))), tresor: M.serialiser(f(loin(t.e))), tas: M.serialiser(f(loin(s.e))) }));
await v.close(); process.exit(0);
