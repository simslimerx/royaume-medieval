import { de } from '../../economie/elision';
import { heuresPour } from './temps';
import { RESSOURCES } from '../../donnees/ressources';
import { quantiteEnClair } from '../../economie';
import type { IdRessource } from '../../donnees/ressources';
import type { Vec } from '../../rendu/contrat';
import type { EtatJeu } from '../contrat';
import { type Fiche, type LigneFiche, PAUSE, proposer, suiviMateriaux } from './fiches';
import { type VueEtage, type VueEtages, type VueFilon, ID_JOUEUR, actionsRoche, allerA, annulerCreusement, annulerEffondrement, annulerOrdres, apercuEffondrement, chantierDe, creuserPuits, envoyerAEtage, exploiterFilon, filons, gens, lireEtages, ordonner, prioriser, roche, trierPuits } from './lectures';
import type { LieuAEtages } from './etages';
import { deLa } from './vivres';

/** La montagne : la sonder, l'ouvrir, et suivre ce que l'on y creuse. */
const PRES_FILON = 6;
/** Autour d'une entrée (m). */
const PRES_BOUCHE = 1.4;
const NOMS = { galerie: 'Mine', carriere: 'Carrière', salle: 'Demeure' } as const;
const dansCase = (l: readonly { x: number; y: number }[], p: Vec): boolean => l.some((c) => c.x === Math.floor(p.x) && c.y === Math.floor(p.y));

/** Un creusement en cours sous ce point. */
export const creusementSous = (etat: EtatJeu, p: Vec) => roche(etat)?.projets.find((q) => dansCase(q.reste, p) || (q.front && dansCase([q.front], p))) ?? null;
const richesse = { pauvre: 'pauvre', bon: 'bon', riche: 'riche' } as const;
const filonsPres = (etat: EtatJeu, p: Vec) => filons(etat).filter((f) => Math.hypot(f.x - p.x, f.y - p.y) < f.rayon + PRES_FILON);

/** Un point de la montagne, à l'étage que l'on regardait en le touchant ; sans étage : de plain-pied. */
export type PointRoche = Vec & { etage?: number };
/** `qui` : celui à qui l'on parle, s'il ne s'agit pas de son personnage. */
export function ficheRoche(etat: EtatJeu, p: PointRoche, qui: string = ID_JOUEUR): Fiche | null {
  if ((p.etage ?? -1) < -1) return ficheDessous(etat, p, p.etage!, qui);
  const q = creusementSous(etat, p);
  if (q) return ficheCreusement(etat, q.id, NOMS[q.forme]);
  const la = creuseeSous(etat, p);
  const mine = lesEtages(etat) && (!la || la.forme === 'galerie') ? ficheDessous(etat, p, -1, qui) : null;
  if (mine) return mine;
  if (la) return ficheOuverte(etat, la);
  const actions = actionsRoche(etat, p);
  if (!actions.length) return null;
  const f = filonsPres(etat, p);
  return {
    titre: 'Montagne',
    ...(f.length && { infos: f.map((x) => ({ ressource: x.ressource, texte: `Filon ${de(RESSOURCES[x.ressource].nom.toLowerCase())}, ${richesse[x.richesse]}`, ...(x.raison && { etat: x.raison, ton: 'manque' as const }) })) }),
    lignes: actions.map((a0): LigneFiche => {
      // En heures de ton personnage, mineur ou non.
      const a = { ...a0, heures: heuresPour(etat, a0.id === 'prospecter' ? { genre: 'prospecter' } : { genre: 'creuser', metier: 'mineur' }, a0.heures) };
      const l = { id: `roche-${a.id}`, nom: a.nom, bouton: 'Choisir', ...(a.id === 'prospecter' && { sous: `Ce qu’il y a dessous, ${Math.round(a.heures)} h` }), detail: a.raison ?? (a.id === 'prospecter' ? 'Il cogne, il écoute, et dit ce qu’il y a dessous.' : 'Peins ensuite les cases, en partant du pied de la montagne.'), court: a.possible ? `${Math.round(a.heures)} h` : 'Pas possible' };
      if (a.id === 'prospecter') return { ...proposer(etat, l, { genre: 'prospecter', point: p } as Parameters<typeof ordonner>[2]), court: l.court };
      return a.possible ? { ...l, court: '', sorte: 'proposee', geste: 'roche' } : { ...l, sorte: 'refusee' };
    }),
  };
}
/** Déjà ouvert, sous le doigt ou à son entrée : la galerie, la carrière ou la demeure. */
export function creuseeSous(etat: EtatJeu, p: Vec): { forme: keyof typeof NOMS; x: number; y: number } | null {
  const l = etat.simulation?.montagne?.creusees ?? [];
  const c = l.find((q) => q.x === Math.floor(p.x) && q.y === Math.floor(p.y));
  if (c) return { forme: c.forme, x: c.x + 0.5, y: c.y + 0.5 };
  const b = roche(etat)?.bouches.find((q) => Math.hypot(q.x - p.x, q.y - p.y) < PRES_BOUCHE);
  return b ? { forme: b.de, x: b.x, y: b.y } : null;
}
function ficheOuverte(etat: EtatJeu, la: NonNullable<ReturnType<typeof creuseeSous>>): Fiche {
  const n = etat.simulation!.montagne!.creusees.filter((c) => c.forme === la.forme).length;
  const enCours = roche(etat)?.projets.filter((q) => q.forme === la.forme) ?? [];
  const f = filonsPres(etat, la);
  const suite = { galerie: 'Continuer la mine', carriere: 'Agrandir la carrière', salle: 'Agrandir la demeure' }[la.forme];
  return {
    titre: NOMS[la.forme],
    infos: [{ texte: `${n} m² ouverts` }, ...f.map((x) => ({ ressource: x.ressource, texte: `Filon ${de(RESSOURCES[x.ressource].nom.toLowerCase())}, ${richesse[x.richesse]}`, ...(x.raison && { etat: x.raison, ton: 'manque' as const }) }))],
    lignes: [
      ...enCours.slice(0, 1).map((q) => proposer(etat, { id: 'batir', nom: 'Y travailler', bouton: 'Creuser', detail: 'Il reprend ce qui est tracé.' }, { genre: 'chantier', chantierId: q.id }, `c:${q.id}`)),
      { id: `roche-${la.forme}`, nom: suite, bouton: 'Peindre', detail: 'Peins la suite, en partant de ce qui est déjà ouvert.', sorte: 'proposee', geste: 'roche' },
      { id: 'ici', nom: 'Aller ici', bouton: 'Y aller', detail: 'Il s’y rend, puis reprend ce qu’il faisait.', sorte: 'proposee', ordre: (e) => allerA(e, la) },
    ],
  };
}
function ficheCreusement(etat: EtatJeu, id: string, nom: string): Fiche | null {
  const c = chantierDe(etat, id);
  if (!c) return null;
  const presse = c.priorite === 3;
  return {
    titre: `${nom} en chantier`, avance: { texte: c.nom, part: c.avancement },
    ...suiviMateriaux(etat, c),
    lignes: [
      proposer(etat, { id: 'batir', nom: 'Y travailler', bouton: 'Creuser', detail: c.gens ? 'Il y est déjà.' : 'Il apporte les étais, puis il creuse.' }, { genre: 'chantier', chantierId: id }, `c:${id}`),
      { id: 'priorite', nom: presse ? 'En priorité' : 'Mettre en priorité', bouton: 'Priorité', detail: 'Avant les autres chantiers.', sorte: presse ? 'demandee' : 'proposee', ordre: (e) => prioriser(e, id, presse ? 2 : 3) },
      { id: 'effacer', nom: 'Arrêter de creuser ici', bouton: 'Arrêter', detail: 'Ce qui est creusé le reste.', sorte: 'proposee', ordre: (e) => annulerCreusement(e, id) },
    ],
  };
}
/** Une demeure de la montagne, à cet endroit. */
export const demeureSous = (etat: EtatJeu, p: Vec): boolean => !!roche(etat)?.demeures.some((x) => !x.enCours && dansCase(x.cases, p));
export const nomFilon = (r: IdRessource): string => RESSOURCES[r].nom;

// ───────────── Les étages de la mine ─────────────

const lesEtages = (etat: EtatJeu): VueEtages | null => (etat.simulation?.montagne?.filons ? lireEtages(etat) : null);
const signe = (n: number): string => `−${-n}`;
/** « Fer », plutôt que « Minerai de fer » : le titre d'un petit menu est court. */
const metal = (r: IdRessource): string => RESSOURCES[r].nom.replace(/^Minerai (?:de |d’)/, '');
/** Du mur que l'on frappe, ou de l'endroit où l'on s'y tient, au doigt (m). */
const PRES_VEINE = 1.1;
const loin = (a: Vec, b: Vec): number => Math.hypot(a.x - b.x, a.y - b.y);
const contre = (c: Vec, p: Vec, marge: number): boolean => p.x > c.x - marge && p.x < c.x + 1 + marge && p.y > c.y - marge && p.y < c.y + 1 + marge;
/** Les filons ouverts sous le doigt, le plus proche d'abord. */
const veines = (e: VueEtage | undefined, p: Vec): VueFilon[] => {
  const d = (f: VueFilon): number => Math.min(loin(f.mur ?? f, p), loin(f, p));
  return (e?.filons ?? []).filter((f) => d(f) < PRES_VEINE).sort((a, b) => d(a) - d(b));
};
/** Un filon ou un ouvrage à lui, sous le doigt : on le nomme, plutôt que d'y envoyer le personnage. */
export const aNommerDessous = (etat: EtatJeu, p: PointRoche): boolean => {
  const e = lesEtages(etat)?.etages.find((x) => x.n === (p.etage ?? -1));
  return !!e && !dansCase(e.galeries, p) && (veines(e, p).length > 0 || e.chantiers.some((c) => dansCase(c.reste, p)));
};

/** La mine, pour le sélecteur d'étage ; null : rien n'est creusé, ou les étages sont éteints. Une demeure ou une carrière seules se voient comme avant. */
export function lieuMine(etat: EtatJeu): LieuAEtages | null {
  const v = lesEtages(etat);
  if (!v?.etages.some((e) => e.galeries.length)) return null;
  const etage = (n: number): VueEtage | undefined => v.etages.find((e) => e.n === n);
  return {
    selecteur: v.selecteur, ou: v.ou,
    enVue: (b) => v.etages.some((e) => e.galeries.some((c) => c.x + 1 > b.x0 && c.x < b.x1 && c.y + 1 > b.y0 && c.y < b.y1)),
    // Plus bas que le premier, il n'y a que de la roche et des galeries ; au premier, on voit encore le pays.
    sous: (p, n) => n < -1 || (n === -1 && (dansCase(etage(n)?.galeries ?? [], p) || (veines(etage(n), p).length > 0 && creuseeSous(etat, p) === null))),
    passage(p, n, marge) {
      if (n === 0) return roche(etat)?.bouches.some((b) => b.de === 'galerie' && loin(b, p) < Math.max(PRES_BOUCHE, marge)) ? -1 : null;
      const e = etage(n);
      const m = Math.min(0.5, marge);
      return e?.puits.some((c) => contre(c, p, m)) ? n - 1 : e?.echelles.some((c) => contre(c, p, m)) ? n + 1 : null;
    },
  };
}

/** Les filons que l'on connaît, étage par étage. */
const connusParEtage = (v: VueEtages, ici: number): Fiche['infos'] & object =>
  [...v.etages].sort((a, b) => Number(b.n === ici) - Number(a.n === ici)).flatMap((e) => e.filons.map((f) => ({ ressource: f.ressource, texte: `Étage ${signe(e.n)} : ${metal(f.ressource).toLowerCase()}`, etat: `${f.reste} sur ${f.taille}`, ...(f.raison && { ton: 'manque' as const }) })));

/** « Exploiter », avec ce qu'il reste dans la poche. */
function ligneFilon(etat: EtatJeu, f: VueFilon, qui: string, i: number): LigneFiche {
  const l = { id: i ? `exploiter-${i}` : 'exploiter', nom: 'Exploiter ce filon', bouton: 'Exploiter', donne: f.ressource, court: `reste ${f.reste}` };
  if (gens(etat).find((g) => g.id === qui)?.ordres.some((o) => o.cle === `d:etage/${f.id}`)) return { ...l, bouton: 'Arrêter', sorte: 'demandee', detail: 'C’est dans ses ordres.', ordre: (e) => annulerOrdres(e, qui) };
  const r = exploiterFilon(etat, qui, f.id);
  return r.ok ? { ...l, sorte: 'proposee', sous: `Il en reste ${f.reste} sur ${f.taille}`, detail: `Il en reste ${f.reste} sur ${f.taille}. Chaque coup de pic en donne un.`, ordre: (e) => exploiterFilon(e, qui, f.id) } : { ...l, sorte: 'refusee', detail: r.raison };
}
function lignePuits(etat: EtatJeu, p: Vec, n: number): LigneFiche {
  const t = trierPuits(etat, p, n);
  // Les espaces insécables gardent le nom entier dans le petit menu.
  const l = { id: 'creuser', nom: 'Creuser vers\u00a0le\u00a0bas', bouton: 'Creuser' };
  if (!t.possible) return { ...l, sorte: 'refusee', detail: t.raison ?? '' };
  const h = Math.max(1, Math.round(heuresPour(etat, { genre: 'creuser', metier: 'mineur' }, t.devis.heures)));
  const prix = t.devis.materiaux.map((m) => quantiteEnClair(m.ressource, Math.ceil(m.voulu)));
  return { ...l, sorte: 'proposee', court: `${h} h`, sous: [...prix, `${h} h`].join(', '), detail: `Un puits et son échelle, jusqu’à l’étage ${signe(t.vers)} : ${[...prix, `${h} h de travail`].join(', ')}.`, dit: () => `Le puits est prévu : ${prix.join(', ')}, ${h} h.`, ordre: (e) => creuserPuits(e, p, n) };
}
/** Ce que dit la question avant de faire tomber la mine ; null : c'est refusé. */
export function questionEffondrement(etat: EtatJeu, p: Vec): string | null {
  const a = apercuEffondrement(etat, p);
  if (!a.possible) return null;
  const liste = (c: object): string => (Object.entries(c) as [IdRessource, number][]).filter(([, q]) => q >= 1).map(([r, q]) => quantiteEnClair(r, Math.floor(q))).join(', ');
  const [rendu, tas] = [liste(a.rendu), liste(a.tas)];
  return [
    a.avertit, rendu ? `Tu récupères ${rendu}.` : 'Tu ne récupères rien.', tas && `Ce qui est à terre dedans sera posé devant l’entrée : ${tas}.`,
    a.traverse && 'Le passage à travers la montagne se fermera.', a.dedans.length > 0 && 'Elle attendra que tout le monde soit sorti.', 'La roche redeviendra neuve, avec d’autres minerais.',
  ].filter(Boolean).join(' ');
}
function lignesEffondrer(etat: EtatJeu, v: VueEtages, la: Vec): LigneFiche[] {
  if (v.effondrement) return [
    { id: 'effondrement', nom: 'Elle va tomber', bouton: '', detail: v.effondrement.attend.length ? `On attend que ${v.effondrement.attend.join(', ')} soit sorti.` : 'On sape l’entrée.', sorte: 'etat', avancement: v.effondrement.part },
    { id: 'renoncer', nom: 'Y renoncer', bouton: 'Renoncer', detail: 'La mine reste ouverte.', sorte: 'proposee', ordre: annulerEffondrement, dit: () => 'La mine reste ouverte.' },
  ];
  const a = apercuEffondrement(etat, la);
  const l = { id: 'effondrer', nom: 'Faire effondrer', bouton: 'Effondrer' };
  // La question d'abord : `minerai.ts` la pose.
  return [a.possible ? { ...l, sorte: 'proposee', detail: `${Math.max(1, Math.round(heuresPour(etat, { genre: 'effondrer' }, 4)))} h de travail à l’entrée. La roche redevient neuve.` } : { ...l, sorte: 'refusee', detail: a.raison ?? '' }];
}

/** Dans la mine, à cet étage : le filon, l'ouvrage ou le sol sous le doigt. */
function ficheDessous(etat: EtatJeu, p: Vec, n: number, qui: string): Fiche | null {
  const v = lesEtages(etat);
  const e = v?.etages.find((x) => x.n === n);
  if (!v || !e) return null;
  const moi = qui === ID_JOUEUR;
  const chantier = e.chantiers.find((c) => dansCase(c.reste, p));
  if (chantier && moi) return ficheCreusement(etat, chantier.id, chantier.genre === 'puits' ? 'Puits' : 'Galerie');
  const sol = dansCase(e.galeries, p);
  const bouche = n === -1 && !sol ? creuseeSous(etat, p) : null;
  const la = sol ? p : bouche?.forme === 'galerie' ? bouche : null;
  const f = veines(e, p);
  if (!la && !f.length) return null;
  const but = la ?? f[0]!;
  const [descend, monte] = [e.puits.some((c) => dansCase([c], p)), e.echelles.some((c) => dansCase([c], p))];
  const aller = (id: string, nom: string, vers: number, detail: string): LigneFiche => ({ id, nom, bouton: 'Y aller', detail, sorte: 'proposee', dit: () => 'Il y va.', ordre: (x) => (moi ? allerA(x, but, vers) : envoyerAEtage(x, qui, but, vers)) });
  const lignes: LigneFiche[] = f.map((x, i) => ligneFilon(etat, x, qui, i));
  if (descend) lignes.push(aller('descendre', 'Descendre l’échelle', n - 1, `Il va à l’étage ${signe(n - 1)}.`));
  if (monte) lignes.push(aller('monter', 'Remonter l’échelle', n + 1, n + 1 === -1 ? 'Il revient au premier étage.' : `Il va à l’étage ${signe(n + 1)}.`));
  const puits = lignePuits(etat, p, n);
  // Elle va tomber : on n'y creuse plus, et ce n'est pas la peine de le proposer.
  const tombe = !!v.effondrement && /effondrer/.test(puits.detail);
  if (moi && sol && !descend && !monte && !tombe) lignes.push(puits);
  if (moi && la && !tombe) lignes.push({ id: 'roche-suite', nom: 'Prolonger la galerie', bouton: 'Peindre', detail: 'Peins la suite, en partant de ce qui est déjà ouvert.', sorte: 'proposee', geste: 'roche' });
  if (moi && la && n === -1) lignes.push(...lignesEffondrer(etat, v, la));
  lignes.push(aller('ici', 'Aller ici', n, 'Il s’y rend, puis reprend ce qu’il faisait.'));
  const nom = gens(etat).find((g) => g.id === qui)?.nom;
  const titre = f.length && !sol ? `Filon ${deLa(metal(f[0]!.ressource))}` : n === -1 ? 'Mine' : `Mine, étage ${signe(n)}`;
  const gisements = n === -1 ? filonsPres(etat, but).filter((x) => !e.filons.some((q) => q.ressource === x.ressource)) : [];
  return {
    titre: moi ? titre : `${titre}, pour ${nom ?? 'lui'}`, lignes,
    infos: [
      { texte: `${e.galeries.length} m² ouverts à cet étage` }, ...connusParEtage(v, n),
      ...gisements.map((x) => ({ ressource: x.ressource, texte: `Filon ${deLa(metal(x.ressource))}, ${richesse[x.richesse]}`, ...(x.raison && { etat: x.raison, ton: 'manque' as const }) })),
    ],
  };
}
