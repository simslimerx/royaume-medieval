import { RESSOURCES } from '../../donnees/ressources';
import { quantiteEnClair } from '../../economie';
import type { IdRessource } from '../../donnees/ressources';
import type { Vec } from '../../rendu/contrat';
import type { EtatJeu } from '../contrat';
import { type Fiche, type LigneFiche, PAUSE, proposer } from './fiches';
import { actionsRoche, allerA, annulerCreusement, chantierDe, filons, ordonner, prioriser, roche } from './lectures';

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

export function ficheRoche(etat: EtatJeu, p: Vec): Fiche | null {
  const q = creusementSous(etat, p);
  if (q) return ficheCreusement(etat, q.id, NOMS[q.forme]);
  const la = creuseeSous(etat, p);
  if (la) return ficheOuverte(etat, la);
  const actions = actionsRoche(etat, p);
  if (!actions.length) return null;
  const f = filonsPres(etat, p);
  return {
    titre: 'Montagne',
    ...(f.length && { infos: f.map((x) => ({ ressource: x.ressource, texte: `Filon de ${RESSOURCES[x.ressource].nom.toLowerCase()}, ${richesse[x.richesse]}`, ...(x.raison && { etat: x.raison, ton: 'manque' as const }) })) }),
    lignes: actions.map((a): LigneFiche => {
      const l = { id: `roche-${a.id}`, nom: a.nom, bouton: 'Choisir', detail: a.raison ?? (a.id === 'prospecter' ? 'Il cogne, il écoute, et dit ce qu’il y a dessous.' : 'Peins ensuite les cases, en partant du pied de la montagne.'), court: a.possible ? `${Math.round(a.heures)} h` : 'Pas possible' };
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
    infos: [{ texte: `${n} m² ouverts` }, ...f.map((x) => ({ ressource: x.ressource, texte: `Filon de ${RESSOURCES[x.ressource].nom.toLowerCase()}, ${richesse[x.richesse]}`, ...(x.raison && { etat: x.raison, ton: 'manque' as const }) }))],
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
    infos: c.materiaux.map((m) => ({ ressource: m.ressource, texte: quantiteEnClair(m.ressource, Math.ceil(m.voulu)), etat: m.apporte >= m.voulu - 1e-6 ? 'Sur place' : 'À apporter' })),
    ...(c.raison && !c.gens && { note: etat.horloge.vitesse ? c.raison : PAUSE }),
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
