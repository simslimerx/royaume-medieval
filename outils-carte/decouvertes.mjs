/** « Ce que la carte révèle » : chaque phrase est calculée sur la carte, jamais écrite d'avance. */
const nb = (x, d = 1) => String(Number(x.toFixed(d))).replace('.', ',');
const BIEN = (g) => (id) => g.choses[id].genre === 'fini' || (g.choses[id].genre === 'fait' && !g.usagesDe[id]?.length);

export function decouvrir(g, calcul) {
  const res = []; const nom = (id) => g.choses[id].nom; const ids = Object.keys(g.choses);
  const fini = BIEN(g); const tousFinis = ids.filter((id) => fini(id) && g.faconsDe[id] && !id.startsWith('ent:'));
  const finisDe = (id) => [...calcul.aval(id).choses].filter((x) => x !== id && fini(x));
  const directs = (id) => new Set((g.usagesDe[id] ?? []).map((f) => g.recettes[f].p));
  // Avec la façon ordinaire : ce qui en a vraiment besoin, tout le long de sa chaîne.
  const besoin = {}; for (const f of tousFinis) for (const x of calcul.amont(f).choses) if (x !== f) (besoin[x] ??= []).push(f);

  const achat = ids.filter((id) => g.choses[id].groupe === 'acheter');
  res.push({ titre: 'Ce qu’on ne peut qu’acheter', texte: `${achat.length} matières ne viennent que du marchand : personne ne sait les faire ni les trouver au pays.`, lignes: achat.map((id) => ({ id, texte: `${besoin[id]?.length ?? 0} ouvrages en demandent` })) });

  const vides = ids.filter((id) => g.choses[id].genre === 'fait' && !g.usagesDe[id]?.length && !g.choses[id].usages?.length);
  const morts = vides.filter((id) => !g.choses[id].vend);
  const seulVendre = vides.filter((id) => g.choses[id].vend);
  res.push({ titre: 'Fabriqué, puis plus rien', texte: `${morts.length ? `${morts.length} choses ne servent à rien et ne se vendent pas.` : 'Rien n’est fabriqué pour rien.'}${seulVendre.length ? ` Mais ${seulVendre.length > 1 ? 'ces choses ne servent' : 'cette chose ne sert'} à rien au pays : on peut seulement la vendre.` : ''}`, lignes: [...morts, ...seulVendre].map((id) => ({ id, texte: g.choses[id].vend ? 'se vend au marchand, rien d’autre ne s’en sert' : 'ni usage, ni acheteur' })) });
  const invendus = ids.filter((id) => ['habits', 'bijoux'].includes(g.choses[id].fam?.[0]) && !g.choses[id].vend);
  if (invendus.length) res.push({ titre: 'Des habits que le marchand refuse', texte: 'Il achète les autres habits et tous les bijoux, mais pas ceux-ci : il s’arrête aux choses simples. Ils ne servent donc qu’à être portés.', lignes: invendus.map((id) => ({ id, texte: 'se porte, ne se vend pas au marchand' })) });

  const bruts = ids.filter((id) => g.choses[id].genre === 'brut');
  const perdus = bruts.filter((id) => !g.usagesDe[id]?.length && !g.choses[id].usages?.length);
  // Un minerai ne sert qu'à faire son métal, et une pierre brute sa pierre : c'est leur raison d'être, on ne le signale pas.
  const etroits = bruts.filter((id) => g.choses[id].groupe !== 'acheter' && !/minerai_|_brut/.test(id) && directs(id).size === 1 && !g.choses[id].usages?.length);
  res.push({ titre: 'Les matières sans débouché', texte: `${perdus.length ? `${perdus.length} matières ne servent à rien.` : 'Aucune matière ne se perd : chacune sert à quelque chose.'} Mais ${etroits.length} n’ont qu’un seul emploi.`, lignes: [...perdus, ...etroits].map((id) => ({ id, texte: perdus.includes(id) ? 'aucun emploi' : `seulement : ${nom([...directs(id)][0]).toLowerCase()}` })) });

  const parAt = {}; for (const r of Object.values(g.recettes)) if (r.at) (parAt[r.at] ??= []).push(r);
  const seuls = Object.entries(parAt).filter(([a, l]) => l.length === 1 && !g.ateliers[a].main && !g.ateliers[a].feuDeCuisine);
  res.push({ titre: 'Les ateliers qui n’ont qu’une recette', texte: `${seuls.length} ateliers ne savent faire qu’une chose.`, lignes: seuls.map(([a, l]) => ({ id: l[0].p, atelier: a, texte: `${g.ateliers[a].nom} : ${l[0].nom.toLowerCase()}` })) });

  const prof = ids.filter((id) => g.faconsDe[id]).map((id) => ({ id, p: calcul.totaux(id).profondeur, h: calcul.totaux(id).heures })).sort((a, b) => b.p - a.p || b.h - a.h);
  const chemin = (id) => { const l = [nom(id)]; let x = id; for (;;) { const f = calcul.facon(x); if (!f) break; x = calcul.entrees(g.recettes[f]).map(([m]) => m).sort((a, b) => calcul.totaux(b).profondeur - calcul.totaux(a).profondeur)[0]; l.unshift(nom(x)); } return l.join(', puis ').toLowerCase(); };
  const max = prof[0].p; const plus = prof.filter((x) => x.p === max);
  res.push({ titre: 'Les chaînes les plus longues', texte: `Il faut jusqu’à ${max} étapes de travail de suite. ${plus.length} ouvrages en demandent autant ; voici ceux qui prennent le plus d’heures.`, lignes: plus.slice(0, 5).map(({ id, h }) => ({ id, texte: `${chemin(id)}. En tout, ${nb(h, 0)} heures d’ouvrage` })) });

  const goulots = Object.entries(besoin).map(([id, l]) => ({ id, n: l.length, d: directs(id).size })).sort((a, b) => b.n - a.n);
  const forts = [...goulots.filter((x) => g.choses[x.id].genre === 'fait').slice(0, 6), ...goulots.filter((x) => g.choses[x.id].genre === 'brut').slice(0, 3)];
  res.push({ titre: 'Les goulots', texte: `Sur ${tousFinis.length} choses que l’on fabrique jusqu’au bout, beaucoup passent par les mêmes matières. Si l’une manque, tout s’arrête.`, lignes: forts.map(({ id, n }) => ({ id, texte: `${id === 'r:charbon_bois' ? 'pour les feux et les métaux (celui de la mine peut le remplacer). ' : ''}${n} choses en dépendent (${nb((n / tousFinis.length) * 100, 0)} %)`, part: n / tousFinis.length })) });

  const tot = [];
  for (const id of tousFinis) { const r = g.recettes[calcul.facon(id)]; const n = g.choses[id].niv; if (g.choses[id].attend) continue; for (const [m] of r.mat) { const c = g.choses[m]; if (c.niv > n + 3 && !c.libre && !c.marchand) tot.push({ id, m, e: c.niv - n, n, nm: c.niv }); } }
  tot.sort((a, b) => b.e - a.e); const vus = new Set(); const top = tot.filter((x) => !vus.has(x.id) && vus.add(x.id));
  if (top.length) res.push({ titre: 'Proposé bien avant sa matière', texte: `${top.length > 1 ? `${top.length} ouvrages s’ouvrent` : 'Un ouvrage s’ouvre'} plus de trois niveaux avant l’une de ${top.length > 1 ? 'leurs' : 'ses'} matières, et le marchand ne la vend pas.`, lignes: top.slice(0, 8).map((x) => ({ id: x.id, texte: `niveau ${x.n}, mais il y faut : ${nom(x.m).toLowerCase()} (niveau ${x.nm})` })) });

  const muets = ids.filter((id) => g.choses[id].meuble && g.choses[id].sous === 'Décor' && !g.choses[id].sert && !g.choses[id].decorVendu && !g.choses[id].trouve);
  if (muets.length) res.push({ titre: 'Des décors dont la fiche ne dit pas le rôle', texte: `${muets.length} objets de décor n’ont pas de phrase « à quoi il sert » dans leur fiche du jeu. À regarder un par un.`, lignes: muets.map((id) => ({ id, texte: 'la fiche ne dit rien de son usage' })) });

  res.push({ titre: 'Le prix et la vraie recette ne disent pas la même chose', texte: 'La carte montre toujours la vraie recette, celle que le jeu demande. Le prix, lui, est calculé avec une autre.', lignes: [
    ...g.ecarts.map((e) => ({ id: e.id, texte: `Pour 1. En vrai : ${e.reel}. Pour le prix : ${e.prix}` })),
    { texte: `Clous : ${g.ecartsClous.length} ouvrages simples (${g.ecartsClous.slice(0, 5).join(', ').toLowerCase()}…) comptent des clous dans leur prix. Au chantier, le jeu prend une demi-bûche à la place de chaque clou.` },
    { texte: `Valeur fixe : ${g.valeursFixes.map(nom).join(', ').toLowerCase()} ont un prix écrit d’avance, comme une récolte, alors qu’on les fabrique.` },
    ...g.autresEcarts.map((texte) => ({ texte })),
  ] });
  return res;
}
