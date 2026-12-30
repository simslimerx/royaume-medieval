// Relevé du catalogue de Construire : chaque chose, chaque modèle, son prix, son niveau et son dessin. node catalogue.cjs <dossier du jeu servi sur 7412 déjà ouvert>
const P = require('./pilote.cjs'), fs = require('fs');
(async () => {
  const { b, p } = await P.pret(360, 740, true, 1);
  const r = await p.evaluate(async () => {
    const [R, L, V, RM, U, E, S, PL, DP] = await Promise.all(['/src/jeu/interface/meubler/rubriques.ts', '/src/jeu/interface/meubler/donnees.ts', '/src/catalogue/vignette.ts', '/src/donnees/recettes.ts', '/src/jeu/interface/utilite.ts', '/src/economie/index.ts', '/src/donnees/ressources.ts', '/src/donnees/plans.ts', '/src/jeu/interface/tiroirs/plans.ts'].map((x) => import(x)));
    const M = await import('/src/modele/index.ts'), etat = window.depart, noms = (m) => Object.fromEntries(Object.entries(m || {}).map(([k, q]) => [S.RESSOURCES[k].nom, q])), rates = [];
    const dessin = (faire) => { const c = document.createElement('canvas'); c.width = c.height = 112; try { faire(c); return c.toDataURL('image/webp', 0.72); } catch (e) { rates.push(String(e).slice(0, 80)); return ''; } };
    const recette = (s, e) => { try { if (s.batir) return E.recettePoste(s.batir === 'ouverture' ? M.typeDuStyle(e.id) ?? 'porte' : s.batir, e.id); return s.dehors ? RM.RECETTES_EXTERIEUR[e.id] : RM.RECETTES_MEUBLES[e.id]; } catch { return null; } };
    const sert = (s, e) => { try { return s.batir ? R.utiliteBatir(s.batir, e.id) : s.dehors ? U.utiliteDehors(e.id) : U.utiliteDe(e.id); } catch { return ''; } };
    const lire = (rub) => ({ id: rub.id, nom: rub.nom, sortes: R.sortesDe(rub).filter((s) => R.versionsDe(s).length).map((s) => {
      const offertes = new Set(L.versionsOffertes(etat, s).map((e) => e.id));
      return { nom: s.nom, versions: R.versionsDe(s).map((e) => { const v = L.lireVersion(etat, e), q = recette(s, e); return { id: e.id, nom: e.nom, niveau: e.niveau ?? 0, vu: offertes.has(e.id), etat: v.dispo.mot, mal: v.dispo.ton === 'manque', prix: noms(q?.materiaux), jours: q?.jours ?? 0, par: q?.par === 'metre' || s.batir === 'mur' ? 'le mètre' : s.batir === 'sol' || s.batir === 'toit' ? 'la case' : '', metier: q?.metier ?? '', sert: sert(s, e), im: dessin((c) => V.dessinerVignette(c, e, 0, false)), teintes: e.modeles.length > 1 && !s.batir && !s.dehors ? e.modeles.map((n, i) => [n, i]) : [] }; }) }; }) });
    const plans = PL.PLANS.map((x) => ({ nom: x.nom, im: dessin((c) => DP.dessinerPlan(c, x)) }));
    return { rubriques: [...R.RUBRIQUES, ...R.RUBRIQUES_JARDIN, ...Object.values(R.RUBRIQUES_BATIR)].map(lire), plans, rates };
  });
  fs.writeFileSync(`${__dirname}/../catalogue.json`, JSON.stringify(r)); console.log(r.rubriques.map((x) => `${x.nom} ${x.sortes.length}/${x.sortes.reduce((s, y) => s + y.versions.length, 0)}`).join(', '), '| plans', r.plans.map((x) => x.nom + ' ' + x.im.length).join(', '), '| ratés', r.rates.length, r.rates[0] || '', '|', Math.round(JSON.stringify(r).length / 1024), 'Ko');
  await b.close();
})().catch((e) => { console.log('ÉCHEC', e.message.slice(0, 500)); process.exit(1); });
