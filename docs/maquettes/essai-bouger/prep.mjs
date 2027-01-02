import { createServer } from 'vite'; import { writeFileSync } from 'node:fs';
const v = await createServer({ logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', optimizeDeps: { noDiscovery: true } });
const [M, c, E, F] = await Promise.all(['/src/modele/index.ts', '/src/carte/index.ts', '/src/jeu/banc/etages.ts', '/src/jeu/banc/ferme.ts'].map((x) => v.ssrLoadModule(x)));
M.brancherCarte(c.generateur, c.climatPour);
const bon = (r, quoi) => { if (!r.ok) throw new Error(`${quoi} : ${r.raison}`); return r.etat; };
const { e: e0, ...r } = E.hameau(); let e = e0; const o = { x: r.chez.x - 3.5, y: r.chez.y - 3 };
// Chez soi : ce qui se porte, et ce qui est bâti sur place.
for (const [type, x, y, angle] of [['table_bois', 4.2, 4.6, 0], ['bain_pierre', 5.5, 1.3, 0], ['cheminee_calcaire', 3.1, 0.7, 0], ['coffre', 1, 4.8, 0]]) e = bon(M.poserMeuble(e, { type, point: { x: o.x + x, y: o.y + y }, angle }), type);
e = bon(M.poserExterieur(e, { type: 'puits', point: { x: o.x + 8.6, y: o.y + 4 } }), 'puits');
// Dehors, les lourds alignés, et ceux qui se portent.
const rangs = [['bassin_marbre', 'bain_pierre', 'pierre_eau'], ['comptoir_marbre', 'evier_gres', 'plan_carrele'], ['table_marbre', 'bureau_marbre', 'office_royal'], ['coffre_fort_scelle', 'armoire_forte', 'cave_voutee'], ['rangee_marbre', 'cuve_biere']];
const legers = [['baldaquin', 'armoire', 'commode'], ['table_banquet', 'baignoire_cuivre'], ['coffre_fort', 'table_bois', 'fauteuil'], ['metier_tisser', 'enclume', 'harpe']];
const poser = (q, de) => q.forEach((l, j) => l.reduce((x, type) => { const f = MEUBLES[type]; e = bon(M.poserMeuble(e, { type, point: { x: x + f.l / 2, y: de.y + j * 2.9 }, angle: 0 }), type); return x + f.l + 0.6; }, de.x));
const { MEUBLES } = await v.ssrLoadModule('/src/donnees/meubles.ts');
const ou = { x: o.x - 23, y: o.y + 9 };
poser(rangs, ou); poser(legers, { x: ou.x + 10, y: ou.y });
e = F.batiTout(e);
const s = e.simulation; const { demeures: _d, ...sim } = s;
const nu = { ...e, maisons: e.maisons.map(({ etages, liaisons, lucarnes, ...m }) => m), meubles: e.meubles.filter((m) => !m.auNiveau), simulation: { ...sim, batis: sim.batis?.filter((b) => !b.id.includes('^')), faits: sim.faits?.filter((f) => !e.meubles.some((m) => m.auNiveau && m.id === f.id)), personnes: sim.personnes.map(({ auNiveau, ...p }) => p) } };
const lieux = { ...r, o, rangs: ou };
for (const [nom, x] of [['nouveau', e], ['actuel', nu]]) { writeFileSync(`${process.env.DEST}/base-${nom}.txt`, M.serialiser(x)); }
writeFileSync(`${process.env.DEST}/lieux.json`, JSON.stringify(lieux)); console.log(JSON.stringify(lieux));
await v.close(); process.exit(0);
