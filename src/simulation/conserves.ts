import type { EtatJeu } from '../jeu/contrat';
import { estFait } from './bati';
import { type Conserve, type OrdreConserve } from './cuisine-etat';
import { FOURNEES } from './donnees/rangement';
import { ID_JOUEUR } from './donnees/depart';
import { type Monde, nouvelId, remplacer } from './monde';
import { ecrireConserves, ordreDuMoment, ordresDe } from './rangement';
import { conteneursDe } from './stocks';
import { type ResultatTache, commander } from './taches';

/**
 * COMMANDER AU FUMOIR ET AU SÉCHOIR. Ils ne sont pas des ateliers comme les autres : ce sont des rangements, le résultat y reste ; rien ne s'apporte d'avance, et chaque fois prend ce
 * qu'il y a autour (`rangement.ts`, « Fumer et sécher »). Leur règle ne change pas. Ici, le joueur dit seulement quoi, combien de fois, et qui : une file, dans `cuisine.conserves`,
 * absente tant qu'il ne s'en sert pas. Un ouvrier y vient de lui-même, comme avant ; ce qui est commandé passe d'abord.
 */
const PAS_ACTIF = 'On ne peut ni fumer ni sécher ici.';
/** De chaque sorte, au même endroit. */
export const CONSERVES_AU_PLUS = 9;
const liste = (m: Monde): readonly OrdreConserve[] => m.sim.cuisine?.conserves ?? [];

export const commanderConserve = (recu: EtatJeu, demande: { objetId: string; quoi: Conserve; combien?: number; pour?: string }): ResultatTache =>
  commander(recu, (m) => {
    const s = m.sim.stocks.find((x) => x.objetId === demande.objetId && x.genre !== 'foyer');
    const f = m.sim.cuisine && s && FOURNEES[conteneursDe(m.etat).get(s.id)?.type ?? ''];
    if (!s || !f || (f.quoi === 'herbes') !== (demande.quoi === 'herbes')) return { raison: PAS_ACTIF };
    if (!estFait(m.etat, demande.objetId)) return { raison: 'Il n’est pas encore bâti.' };
    if (demande.pour !== undefined && !m.sim.personnes.some((p) => p.id === demande.pour && p.statut !== 'libre')) return { raison: 'Cette personne ne peut pas le faire.' };
    const combien = Number.isFinite(demande.combien ?? 1) ? Math.max(1, Math.floor(demande.combien ?? 1)) : 1;
    const ici = ordresDe(m, s.id);
    if (ici.reduce((n, o) => n + (o.quoi === demande.quoi ? o.combien : 0), 0) + combien > CONSERVES_AU_PLUS) return { raison: 'Neuf de chaque, au plus.' };
    const { pour } = demande;
    const derniere = ici.at(-1);
    if (derniere?.quoi === demande.quoi && derniere.pour === pour) ecrireConserves(m, liste(m).map((o) => (o === derniere ? { ...o, combien: o.combien + combien } : o)));
    else ecrireConserves(m, [...liste(m), { id: nouvelId(m, 'conserve'), stockId: s.id, quoi: demande.quoi, combien, ...(pour !== undefined && { pour }) }]);
    return undefined;
  });
const changer = (recu: EtatJeu, id: string, f: (o: OrdreConserve, l: readonly OrdreConserve[], m: Monde) => readonly OrdreConserve[]): ResultatTache =>
  commander(recu, (m) => {
    const o = liste(m).find((x) => x.id === id);
    if (!o) return { raison: 'Ce n’est plus commandé.' };
    ecrireConserves(m, f(o, liste(m), m));
    return undefined;
  });
/**
 * Y renoncer, ou l'oublier. Rien n'y a été porté : il n'y a rien à rendre. Celui qui se fait : le personnage du joueur s'arrête, à moins qu'une autre commande ne prenne la suite, et ce
 * qui était commencé est perdu s'il est seul. Ses ouvriers, eux, fument et sèchent d'eux-mêmes, commandé ou non : ils continuent.
 */
export const oublierConserve = (recu: EtatJeu, id: string): ResultatTache =>
  commander(recu, (m) => {
    const o = liste(m).find((x) => x.id === id);
    if (!o) return { raison: 'Ce n’est plus commandé.' };
    const enCours = ordreDuMoment(m, o.stockId) === o;
    ecrireConserves(m, liste(m).filter((x) => x !== o));
    if (!enCours) return undefined;
    if (!m.sim.personnes.some((p) => p.statut === 'solde')) {
      const { [o.stockId]: _commence, ...fournees } = m.sim.cuisine!.fournees ?? {};
      m.sim.cuisine = { ...m.sim.cuisine!, fournees };
    }
    const cle = `x:${o.stockId}`;
    const moi = m.sim.personnes.find((p) => p.id === ID_JOUEUR);
    if (!moi) return undefined;
    // Une autre commande prend la suite : il s'arrêtera après elle, même si son ordre date d'avant toute commande.
    if (ordreDuMoment(m, o.stockId)) {
      if (moi.ordres.some((x) => x.cle === cle && !x.commande)) remplacer(m.sim.personnes, { ...moi, ordres: moi.ordres.map((x) => (x.cle === cle ? { ...x, commande: true as const } : x)) });
      return undefined;
    }
    const ordres = moi.ordres.filter((x) => x.cle !== cle);
    const y = moi.activite.cle === cle && !ordres.some((x) => x.id === moi.activite.ordre);
    if (y || ordres.length < moi.ordres.length) remplacer(m.sim.personnes, { ...moi, ordres, ...(y && { activite: { genre: 'oisif' as const, etape: 'faire' as const }, chemin: [] }) });
    return undefined;
  });
export const presserConserve = (recu: EtatJeu, id: string, presse: boolean): ResultatTache => changer(recu, id, (o, l) => l.map((x) => { if (x !== o) return x; const { presse: _avant, ...r } = x; return presse ? { ...r, presse: true as const } : r; }));
/** « Plus tôt » : avant celle qui la précède au même endroit. */
export const avancerConserve = (recu: EtatJeu, id: string): ResultatTache => changer(recu, id, (o, l) => {
  const i = l.indexOf(o);
  const avant = l.map((x, k) => (k < i && x.stockId === o.stockId ? k : -1)).reduce((a, b) => Math.max(a, b), -1);
  if (avant < 0) return l;
  const r = [...l];
  [r[avant], r[i]] = [r[i]!, r[avant]!];
  return r;
});
