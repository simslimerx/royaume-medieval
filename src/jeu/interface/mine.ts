import { RESSOURCES } from '../../donnees/ressources';
import { quantiteEnClair } from '../../economie';
import type { IdRessource } from '../../donnees/ressources';
import type { Vec } from '../../rendu/contrat';
import type { EtatJeu } from '../contrat';
import { type Fiche, type LigneFiche, PAUSE, proposer } from './fiches';
import { actionsRoche, annulerCreusement, chantierDe, filons, ordonner, prioriser, roche } from './lectures';

/** La montagne : la sonder, l'ouvrir, et suivre ce que l'on y creuse. */
const PRES_FILON = 6;
const NOMS = { galerie: 'Mine', carriere: 'Carrière', salle: 'Demeure' } as const;
const dansCase = (l: readonly { x: number; y: number }[], p: Vec): boolean => l.some((c) => c.x === Math.floor(p.x) && c.y === Math.floor(p.y));

/** Un creusement en cours sous ce point. */
export const creusementSous = (etat: EtatJeu, p: Vec) => roche(etat)?.projets.find((q) => dansCase(q.reste, p) || (q.front && dansCase([q.front], p))) ?? null;
const richesse = { pauvre: 'pauvre', bon: 'bon', riche: 'riche' } as const;
const filonsPres = (etat: EtatJeu, p: Vec) => filons(etat).filter((f) => Math.hypot(f.x - p.x, f.y - p.y) < f.rayon + PRES_FILON);

export function ficheRoche(etat: EtatJeu, p: Vec): Fiche | null {
  const q = creusementSous(etat, p);
  if (q) return ficheCreusement(etat, q.id, NOMS[q.forme]);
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
