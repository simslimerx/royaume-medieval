import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import type { EtatJeu } from '../../src/jeu/contrat';

/** Les listes données à ses employés, pour rejouer une vraie partie. `Q` : qui et quoi, dans cette partie-là. */
export interface Qui { robin: string; ancel: string; arbres: { x0: number; y0: number; x1: number; y1: number } }
export const SA_PARTIE: Qui = { robin: 'journalier-224', ancel: 'journalier-264', arbres: { x0: 889, y0: 1046, x1: 909, y1: 1064 } };
type P = { x: number; y: number };
const sim = (e: EtatJeu, x: Partial<NonNullable<EtatJeu['simulation']>>): EtatJeu => ({ ...e, simulation: { ...e.simulation!, ...x } });
const bon = <T extends { ok: boolean }>(r: T, quoi: string): Extract<T, { ok: true }> => { if (!r.ok) throw new Error(`${quoi} : ${(r as unknown as { raison: string }).raison}`); return r as Extract<T, { ok: true }>; };
/** Déjà entendu, où qu'il soit : sinon ses ordres l'attendent jusqu'à ce qu'il croise le joueur. */
const liste = (e: EtatJeu, id: string, consignes: S.Consigne[]): EtatJeu => {
  if (!e.simulation!.personnes.some((p) => p.id === id)) throw new Error(`personne : ${id}`);
  return sim(e, { personnes: e.simulation!.personnes.map((p) => { if (p.id !== id) return p; const { consignesEnAttente: _a, ...q } = p; return { ...q, consignes }; }) });
};
const zone = (b: Qui['arbres']): S.ZoneDeTravail => S.zonePeinte(Array.from({ length: (b.x1 - b.x0) * (b.y1 - b.y0) }, (_, i) => ({ x: b.x0 + (i % (b.x1 - b.x0)), y: b.y0 + Math.floor(i / (b.x1 - b.x0)) })))!;
/** Pose cet objet au plus près du joueur, sur sa terre ; rend son identifiant. */
function poser(e: EtatJeu, type: string): { e: EtatJeu; id: string } {
  const j = e.simulation!.personnes.find((p) => p.statut === 'joueur')!;
  for (let r = 4; r < 40; r += 2) for (let a = 0; a < 24; a++) {
    const point: P = { x: Math.round(j.x + r * Math.cos((a * Math.PI) / 12)), y: Math.round(j.y + r * Math.sin((a * Math.PI) / 12)) };
    if (!M.estAMoi(e, point.x, point.y) || !M.estAMoi(e, point.x + 5, point.y + 4) || !M.estAMoi(e, point.x - 5, point.y - 4)) continue;
    const avant = new Set(e.exterieurs.map((x) => x.id));
    const x = M.poserExterieur(e, { type, point });
    if (x.ok) { const f = x.etat as EtatJeu; return { e: f, id: f.exterieurs.find((y) => !avant.has(y.id))!.id }; }
  }
  throw new Error(`pas de place : ${type}`);
}
/** (1) Robin coupe dans une zone peinte ; Ancel scie. */
export const scenario1 = (e: EtatJeu, q = SA_PARTIE): EtatJeu => liste(liste(e, q.robin, [{ travaux: ['abattre', 'ranger'], zone: zone(q.arbres) }]), q.ancel, [{ travaux: ['scier'] }]);
/** (2) Et un chantier : une aire de dépôt (30 bûches, 6 planches). Ancel bâtit après avoir scié. */
export const scenario2 = (e0: EtatJeu, q = SA_PARTIE): EtatJeu => {
  const { e } = poser(e0, 'aire_depot');
  return liste(scenario1(e, q), q.ancel, [{ travaux: ['scier'] }, { travaux: ['batir', 'apporter_materiaux', 'poser'] }]);
};
/** (3) Et le foin de l'âne, et un bûcher déjà bâti, en transit, qu'Ancel vide. */
export const scenario3 = (e0: EtatJeu, q = SA_PARTIE): EtatJeu => {
  let { e, id } = poser(scenario2(e0, q), 'bucher');
  const o = e.exterieurs.find((x) => x.id === id)!;
  if (e.simulation!.faits) e = sim(e, { faits: [...e.simulation!.faits, { id, genre: 'exterieur', type: o.type, x: o.x, y: o.y, qualite: 1, offert: true }] });
  e = S.avancer(e, 1 / 60);
  e = bon(S.reglerTransit(e, `objet/${id}`, true), 'transit').etat;
  const transit: S.Consigne = { travaux: ['approvisionner'], depot: { genre: 'objet', objetId: id } };
  e = liste(e, q.robin, [{ travaux: ['faucher_foin', 'botteler'] }, { travaux: ['abattre', 'ranger'], zone: zone(q.arbres) }, { travaux: ['replanter'], zone: zone(q.arbres) }]);
  return liste(e, q.ancel, [{ travaux: ['scier'] }, { travaux: ['batir', 'apporter_materiaux', 'poser'] }, transit]);
};
/** Une ligne par heure : ce que chacun fait, la couleur et la raison de chaque travail, ses outils, son temps libre ; puis les réserves, les dépôts, l'âne, les alertes. */
export function releve(e: EtatJeu, q = SA_PARTIE): string {
  const s = e.simulation!;
  const n = (x: number): string => String(Math.round(x * 10) / 10);
  const gens = S.gens(e);
  const un = (id: string): string => {
    const p = s.personnes.find((x) => x.id === id);
    if (!p) return `${id} : PARTI`;
    return `${p.nom} [${gens.find((x) => x.id === id)?.phrase ?? p.activite.genre}] ${S.sesTravaux(e, id).map((t, i) => `${i + 1}:${t.couleur}${t.phrase ? `(${t.phrase})` : ''}`).join(' ')} outils:${s.outils?.liste.filter((o) => (o as { a?: string }).a === id).map((o) => `${o.outil}/${o.qualite}`).join(',') || '-'} libre:${S.partSansRienFaire(p) ?? '?'} santé:${n((p as { sante?: number }).sante ?? 1)} faim:${n(p.besoins.faim)}`;
  };
  const r = S.inventaire(e);
  return [`j${Math.floor(e.horloge.jour ?? 0)} ${Math.floor(e.horloge.heure)}h`, un(q.robin), un(q.ancel),
    `bois ${n(r.bois ?? 0)} planches ${n(r.planches ?? 0)} foin ${n(r.fourrage ?? 0)} paille ${n(r.paille ?? 0)}`, `dépôts ${S.lireEntrepots(e).filter((l) => l.id).map((l) => `${l.nom} ${n(l.occupe)}${l.transit ? ' TRANSIT' : ` ${l.tenues}/${l.reglees}`}`).join(', ')}`,
    `chantiers ${s.chantiers.length} arbres ${e.exterieurs.length} bêtes ${JSON.stringify(s.attelage?.betes.map((b) => [b.id, n((b as { faim?: number }).faim ?? 0)]) ?? [])}`, `alertes ${S.alertes(e).map((a) => a.phrase).join(' / ') || '-'}`].join(' | ');
}
/** 72 heures heure par heure, puis 25 jours toutes les six heures. */
export function jouer(e0: EtatJeu, heures: number, pas: number, q = SA_PARTIE): { e: EtatJeu; lignes: string[] } {
  let e = e0;
  const lignes = [releve(e, q)];
  for (let h = pas; h <= heures; h += pas) { for (let k = 0; k < pas * 4; k++) e = S.avancer(e, 0.25); lignes.push(releve(e, q)); }
  return { e, lignes };
}
