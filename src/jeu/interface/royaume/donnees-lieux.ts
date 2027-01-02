import { MEUBLES } from '../../../donnees/meubles';
import { type IdRessource, RESSOURCES } from '../../../donnees/ressources';
import { pieceSous } from '../../../modele';
import { parIdentifiant } from '../../../modele/index-spatial';
import type { Vec } from '../../../rendu/contrat';
import type { EtatJeu } from '../../contrat';
import { vueEnclos } from '../elevage';
import { ficheDe } from '../fiches';
import { AVEC_ARTICLE } from '../../../simulation/donnees/ressources';
import { type Lieu, ID_JOUEUR, parPlace, aPorteeDuLieu, enclosA, habitants, lieuDe, lieuxDe, lireCommuns, nomDonne, nomDuLieu, pancarteDuLieu, sorteDuLieu, stocks, PANCARTE_SIMPLE, chantierDe, cleMaison, estFait, leLieu } from '../lectures';
import { zoneSous } from '../lieux';

/** Ce que montre la page « Lieux », et où chacun travaille en ce moment. Tiré de la simulation, sans DOM. */

type Quelquun = NonNullable<EtatJeu['simulation']>['personnes'][number];
export interface VueLieu {
  cle: string;
  genre: Lieu['genre'];
  /** Son nom, ou ce qu'il est, avec son numéro : « La Grande Halle », « Halle 2 ». */
  nom: string;
  /** « Halle 1, bois 36, pierre 40 » ; « Pancarte sans nom, bois 38 » ; « Sans pancarte, à bêcher ». */
  sous: string;
  nomme: boolean;
  /** Pas de pancarte : la ligne est pâle, et l'on propose d'en poser une. */
  sans: boolean;
  /** La maison qu'une famille a bâtie sur sa terre. */
  chez?: string;
  dorment: string[];
  travaillent: string[];
  ou: Vec;
}

const enPhrase = (t: string): string => t.charAt(0).toLowerCase() + t.slice(1);
const pluriel = (n: number, mot: string): string => `${n} ${mot}${n > 1 ? 's' : ''}`;
/** Le lieu où est ce point : une maison ou une halle, un atelier dehors, un champ, un enclos, une zone commune ; le plus précis d'abord. */
export function lieuDuPoint(etat: EtatJeu, p: Vec): Lieu | undefined {
  const maison = pieceSous(etat, p)?.maison.id;
  if (maison !== undefined) return lieuDe(etat, cleMaison(maison));
  const pres = [...lieuxDe(etat).values()].find((l) => l.genre === 'atelier' && aPorteeDuLieu(etat, l.cle, { type: PANCARTE_SIMPLE.type, x: p.x, y: p.y }));
  if (pres) return pres;
  const champ = etat.simulation?.parcelles.find((x) => x.cases.some((c) => c.x === Math.floor(p.x) && c.y === Math.floor(p.y)));
  const enclos = champ ? null : enclosA(etat, p);
  return (champ && lieuDe(etat, `champ/${champ.id}`)) ?? (enclos !== null ? lieuDe(etat, `enclos/${enclos}`) : undefined) ?? zoneSous(etat, p);
}
const TRAVAIL: ReadonlySet<string> = new Set(['travailler', 'porter', 'conduire']);
/** Où il travaille : le seul champ qu'on lui a confié ; sinon, là où il va, ou là où il est à l'ouvrage. Null : il ne travaille pas ; undefined : à aucun lieu que l'on nomme. */
export function lieuDeTravail(etat: EtatJeu, p: Quelquun): Lieu | undefined | null {
  const confie = p.statut === 'solde' ? (p.consignes ?? []).find((c) => c.parcelleId !== undefined)?.parcelleId : undefined;
  if (confie !== undefined) { const l = lieuDe(etat, `champ/${confie}`); if (l) return l; }
  const a = p.activite;
  if (!TRAVAIL.has(a.genre)) return null;
  const vers = a.genre === 'porter' && a.vers !== undefined ? (stocks(etat).find((s) => s.id === a.vers) ?? null) : null;
  return lieuDuPoint(etat, vers ?? p.chemin.at(-1) ?? p);
}

/** Ce qu'il y a là, en deux ou trois mots. */
function contenu(etat: EtatJeu, l: Lieu): string {
  switch (l.genre) {
    case 'halle': {
      const n = new Map<string, number>();
      for (const s of stocks(etat)) if (s.objetId !== undefined && s.genre === 'reserve' && pieceSous(etat, s)?.maison.id === l.id) for (const [r, q] of Object.entries(s.contenu)) n.set(r, (n.get(r) ?? 0) + (q ?? 0));
      const tout = [...n].map(([r, q]) => [r, Math.floor(q + 1e-6)] as const).filter(([, q]) => q > 0).sort((a, b) => b[1] - a[1]);
      return tout.length ? tout.slice(0, 2).map(([r, q]) => `${RESSOURCES[r as IdRessource].nom.toLowerCase()} ${q}`).join(', ') : 'rien dedans';
    }
    case 'maison': {
      const eux = habitants(etat, l);
      if (eux) return `les ${eux.nom} y vivent`;
      const lits = etat.meubles.filter((m) => m.maisonId === l.id && MEUBLES[m.type]?.categorie === 'lit').flatMap(parPlace).length;
      return chantierDe(etat, l.id) ? 'en chantier' : lits ? pluriel(lits, 'lit') : 'aucun lit';
    }
    case 'zone': {
      const c = lireCommuns(etat);
      const z = c?.zones.find((x) => x.id === l.id);
      const la = z ? [...new Set(c!.lieux.filter((x) => x.ou.x >= z.x && x.ou.x < z.x + z.l && x.ou.y >= z.y && x.ou.y < z.y + z.h).map((x) => `le ${x.quoi}`))] : [];
      return la.length ? la.join(', ') : 'rien encore';
    }
    case 'enclos': { const t = vueEnclos(etat, l.id)?.troupes ?? []; return t.length ? t.map((x) => x.dit).join(', ') : 'aucune bête'; }
    case 'champ': { const f = ficheDe(etat, { parcelleId: l.id }, {}); return enPhrase(f?.avance?.texte ?? '') || 'champ'; }
    case 'atelier': return estFait(etat, l.id) ? 'atelier, dehors' : 'en chantier';
  }
}

export function lireLieux(etat: EtatJeu): VueLieu[] {
  const gens = etat.simulation?.personnes ?? [];
  const nomDe = (p: Quelquun): string => (p.id === ID_JOUEUR ? 'Toi' : p.nom);
  const siens = gens.filter((p) => p.statut !== 'libre');
  const meubles = parIdentifiant(etat.meubles);
  const travail = siens.map((p) => [p, lieuDeTravail(etat, p)?.cle] as const);
  return [...lieuxDe(etat).values()].map((l): VueLieu => {
    const nom = nomDonne(etat, l.cle);
    const sans = pancarteDuLieu(etat, l.cle) === undefined && nom === undefined && l.chez === undefined;
    const debut = nom !== undefined ? sorteDuLieu(etat, l.cle) : sans ? 'Sans pancarte' : 'Pancarte sans nom';
    return {
      cle: l.cle, genre: l.genre, nom: nomDuLieu(etat, l.cle), sous: `${debut}, ${contenu(etat, l)}`, nomme: nom !== undefined, sans, ...(l.chez !== undefined && { chez: l.chez }),
      dorment: siens.filter((p) => p.lit !== undefined && l.genre === 'maison' && meubles.get(p.lit)?.maisonId === l.id).map(nomDe), travaillent: travail.filter(([, c]) => c === l.cle).map(([p]) => nomDe(p)), ou: { x: l.x, y: l.y },
    };
  });
}

/** Où c'est plein, sous un toit, pour ces ressources telles que les dit une alerte (« bois », « pierre ») : « la Grande Halle ». Vide : seulement dehors. */
export function lieuxPleins(etat: EtatJeu, quoi: readonly string[]): string[] {
  const ids = (Object.entries(AVEC_ARTICLE) as [IdRessource, string][]).filter(([, nom]) => quoi.includes(nom.replace(/^(?:les |la |le |l’)/, ''))).map(([r]) => r);
  const cles = stocks(etat).flatMap((s) => {
    if (s.genre !== 'reserve' || !s.capacite || s.occupe < s.capacite - 1e-6 || !ids.some((r) => (s.contenu[r] ?? 0) > 0)) return [];
    const l = lieuDe(etat, cleMaison(pieceSous(etat, s)?.maison.id ?? ''));
    return l ? [l.cle] : [];
  });
  return [...new Set(cles)].map((c) => leLieu(etat, c));
}
