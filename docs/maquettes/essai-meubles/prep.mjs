import { createServer } from 'vite'; import { writeFileSync } from 'node:fs';
const v = await createServer({ logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', optimizeDeps: { noDiscovery: true } });
const [M, c, N, R, B, D, F, S] = await Promise.all(['/src/modele/index.ts', '/src/carte/index.ts', '/src/jeu/banc/meubles-neufs.ts', '/src/donnees/richesses-meubles.ts', '/src/donnees/meubles.ts', '/src/jeu/banc/domaine.ts', '/src/jeu/banc/ferme.ts', '/src/simulation/index.ts'].map((x) => v.ssrLoadModule(x)));
M.brancherCarte(c.generateur, c.climatPour);
const bon = (r) => { if (!r.ok) throw new Error(r.raison); return r; };
// Chaque meuble en quatre richesses, deux par rangée : simple et bon en haut, beau et superbe en bas.
const d = D.domaine(); let e = bon(S.activerDemeures(d.e)).etat; const lieux = {};
const sortes = [...R.FAMILLES_RICHES.filter((f) => f !== 'poulie' && !f.startsWith('lanterne')).map((f) => [f, [0, 1, 2, 3].map((q) => R.idRiche(f, q))]), ['lanterne', ['lanterne', 'lanterne_bon', 'lanterne_beau', 'lanterne_superbe']]];
let y = d.pre.y + 2;
sortes.forEach(([f, ids], i) => {
  const { l, h } = B.MEUBLES[f]; const [dx, dy] = [l + 0.5, h + 0.7]; const o = { x: d.pre.x + 3 + (i % 2) * 8, y };
  ids.forEach((type, k) => { e = bon(M.poserMeuble(e, { type, point: { x: o.x + (k % 2) * dx, y: o.y + Math.floor(k / 2) * dy }, angle: 0 })).etat; });
  lieux[f] = { x: o.x + dx / 2, y: o.y + dy / 2, k: Math.max(dx + l / 2, (dy + h) * 0.62, 0.9) };
  if (i % 2) y += 6;
});
e = S.avancer(F.batiTout(e), 0.02);
const r = N.rangees(); lieux.presentoirs = Object.fromEntries(r.presentoirs.map((l) => [l[0].type, { x: (l[0].ou.x + l[1].ou.x) / 2, y: l[0].ou.y }]));
const logis = [0, 3].map((q) => { const l = N.maisonNeuve(q); return { maison: l.maison, salle: l.salle, chambre: l.chambre, poulie: l.cle(33, 14), jour: N.chauffe(l, 8, 11), nuit: N.laNuit(q) }; });
lieux.logis = logis.map(({ jour: _j, nuit: _n, ...x }) => x);
const connus = new Set(process.env.CONNUS.split(','));
const nu = (x) => { const partis = new Set(x.meubles.filter((m) => !connus.has(m.type)).map((m) => m.id)); const { demeures: _d, ...sim } = x.simulation; return { ...x, meubles: x.meubles.filter((m) => !partis.has(m.id)), simulation: { ...sim, faits: sim.faits?.filter((f) => !partis.has(f.id)), stocks: sim.stocks.filter((q) => !partis.has(q.objetId)), personnes: sim.personnes.map((p) => (partis.has(p.activite?.meubleId) ? { ...p, activite: { genre: 'oisif', etape: 'faire', fait: 0 } } : p)) } }; };
const nuit = { ...e, horloge: { ...e.horloge, heure: 23 } };
for (const [nom, f] of [['nouveau', (x) => x], ['actuel', nu]]) writeFileSync(`${process.env.DEST}/bases-${nom}.json`, JSON.stringify({ lieux, ...Object.fromEntries(Object.entries({ sortes: e, nuit, presentoirs: r.e, jour0: logis[0].jour, jour3: logis[1].jour, nuit0: logis[0].nuit, nuit3: logis[1].nuit }).map(([k, x]) => [k, M.serialiser(f(x))])) }));
console.log(JSON.stringify(lieux).slice(0, 900));
await v.close(); process.exit(0);
