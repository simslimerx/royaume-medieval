import { oublierSaZone } from './collecte';
import { de } from '../economie/elision';
import type { IdMetier } from '../donnees/metiers';
import { BIJOUX, type IdBijou, estBijou } from '../donnees/recettes';
import type { EtatJeu } from '../jeu/contrat';
import { graineTexte, hacher } from '../rendu/alea';
import { graineRessemblante } from '../rendu/personnages/apparence';
import { PAS_PAR_AN, annees, naissance, sexeDe } from './ages';
import { detacher } from './attelage';
import { estCouverte } from './bati';
import type { Personne } from './contrat';
import { reserver } from './designation';
import { ID_JOUEUR, NOM_JOUEUR } from './donnees/depart';
import { AGES_VIE, DOT_BIJOU, FIN, METIERS_ENFANT, PRENOMS_VIE, SAVOIR, SUCCESSION } from './donnees/lignee';
import { fonderUneFamille, renoncer } from './familles';
import { resteDeLaLecon } from './lecons';
import type { Sexe } from './familles-etat';
import { batiDe } from './grille';
import { ecrireLignee, entrer, inscrireAuLivre, ligneeDe, maMaison, oublierDeLaLignee, prenomAuHasard } from './lignee';
import type { Ancien } from './lignee-etat';
import { aucunBijou, bijouxLibres, direDot, prendreUnBijou } from './bijoux';
import { direEmporte, toutEmporter, toutRendre } from './habits';
import { type Monde, noter, entrees, nouvelId, remplacer, retirer, mettre } from './monde';
import { poserASol } from './stocks';
import { type ResultatTache, commander } from './taches';

/**
 * La succession (chapitre 5, partie B, lot B5) : l'héritier, passer la main, la fin d'une vie, les anciens. Le joueur s'appelle toujours `joueur` dans tout
 * l'état : on ÉCHANGE donc les identifiants. Ce qui est à la maison (pièces, terres, rang, dettes) ne bouge pas ; ce qui est à la personne la suit.
 * Rien d'ici ne s'appelle dans un pays sans conjoint ni enfant.
 */

const JOUR = 1440;
const joueurDe = (m: Pick<Monde, 'sim'>): Personne => m.sim.personnes.find((p) => p.id === ID_JOUEUR)!;
const age = (m: Pick<Monde, 'sim'>, p: Personne): number => annees(naissance(p, m.sim.pas), m.sim.pas);

// ───────────── Qui prendra la suite ─────────────

export const NEVEU = 'neveu';
export interface Pretendant { id: string; nom: string; age: number; sexe: Sexe; genre: 'enfant' | 'apprenti' | 'neveu'; /** Années avant ses dix-huit ans ; 0 : il est adulte. */ dans: number; personne?: Personne }
/** Tes enfants, de l'aîné au plus jeune ; puis ceux qui travaillent chez toi, que tu peux adopter ; puis un neveu ou une nièce. */
export function pretendants(m: Pick<Monde, 'sim'>): Pretendant[] {
  const { pas } = m.sim;
  const vu = (p: Personne, genre: 'enfant' | 'apprenti'): Pretendant => ({ id: p.id, nom: p.nom, age: age(m, p), sexe: sexeDe(p), genre, dans: Math.max(0, AGES_VIE.adulte - age(m, p)), personne: p });
  const petits = (m.sim.lignee?.enfants ?? []).filter((e) => e.parents?.includes(ID_JOUEUR)).map((e): Pretendant => ({ id: e.id, nom: e.nom, age: annees(e.ne, pas), sexe: e.sexe, genre: 'enfant', dans: AGES_VIE.adulte - annees(e.ne, pas) }));
  const enfants = [...m.sim.personnes.filter((p) => p.parente?.parents?.includes(ID_JOUEUR)).map((p) => vu(p, 'enfant')), ...petits].sort((a, b) => b.age - a.age);
  const gens = m.sim.personnes.filter((p) => p.statut === 'solde' && !p.parente && age(m, p) <= SUCCESSION.apprenti).map((p) => vu(p, 'apprenti'));
  return [...enfants, ...gens, { id: NEVEU, nom: '', age: SUCCESSION.neveu, sexe: 'homme', genre: 'neveu', dans: 0 }];
}
/** Celui qui prendrait la suite aujourd'hui : ton choix, sinon l'aîné adulte, sinon un neveu. */
export function heritierDe(m: Pick<Monde, 'sim'>): Pretendant {
  const l = pretendants(m).filter((p) => p.dans === 0);
  return l.find((p) => p.id === m.sim.lignee?.heritier) ?? l.find((p) => p.genre === 'enfant') ?? l.at(-1)!;
}
export const choisirHeritier = (recu: EtatJeu, id: string): ResultatTache =>
  commander(recu, (m) => {
    const p = pretendants(m).find((x) => x.id === id);
    if (!p) return { raison: 'Cette personne ne peut pas prendre ta suite.' };
    ecrireLignee(m, { heritier: id });
    return { avis: p.genre === 'neveu' ? 'Un neveu ou une nièce viendra prendre ta suite.' : p.dans ? `${p.nom} prendra ta suite, une fois adulte.` : `${p.nom} prendra ta suite.` };
  });

/** Un neveu ou une nièce de vingt-deux ans, qui a quelque chose de toi. */
function faireVenir(m: Monde): Personne {
  const [g, n] = [m.etat.carte!.graine, (ligneeDe(m).generations?.length ?? 0) + 1];
  const moi = joueurDe(m);
  const sexe: Sexe = hacher(g, n, 6201) < 0.5 ? 'femme' : 'homme';
  const mien = moi.vie?.visage ?? graineTexte(moi.id);
  const porte = ((h) => h && batiDe(h).portes[0]?.centre)(maMaison(m));
  return entrer(m, { nom: prenomAuHasard(m, sexe, 900 + n), sexe, ne: m.sim.pas - Math.round((SUCCESSION.neveu + 0.4) * PAS_PAR_AN), visage: graineRessemblante(mien, mien, Math.floor(hacher(g, n, 6202) * 1e6)), metier: METIERS_ENFANT[Math.floor(hacher(g, n, 6203) * METIERS_ENFANT.length)]!, habilete: SAVOIR.maitre }, { parente: { parents: [ID_JOUEUR] }, vie: { adopte: true } }, nouvelId(m, 'proche'), porte);
}

// ───────────── Passer la main ─────────────

/** Ce qui nomme une ROLE et non une personne : « le joueur » donne les ordres, quel qu'il soit. */
const ROLES: ReadonlySet<string> = new Set(['statut', 'donnePar']);
/** Refait une valeur en changeant les identifiants, dans les textes et dans les clés. Rend la même valeur si rien n'y change. */
export function renommerIds(v: unknown, noms: ReadonlyMap<string, string>): unknown {
  if (typeof v === 'string') {
    const n = noms.get(v);
    if (n !== undefined) return n;
    // « soif/plein/joueur » : la fin d'une clé de travail.
    const i = v.lastIndexOf('/');
    const fin = i < 0 ? undefined : noms.get(v.slice(i + 1));
    return fin === undefined ? v : `${v.slice(0, i + 1)}${fin}`;
  }
  if (Array.isArray(v)) {
    const l = v.map((x: unknown) => renommerIds(x, noms));
    return l.some((x, i) => x !== v[i]) ? l : v;
  }
  if (typeof v !== 'object' || v === null) return v;
  let change = false;
  const l = Object.entries(v).map(([k, x]) => {
    const [cle, y] = [noms.get(k) ?? k, ROLES.has(k) ? x : renommerIds(x, noms)];
    if (cle !== k || y !== x) change = true;
    return [cle, y] as const;
  });
  return change ? Object.fromEntries(l) : v;
}
/** Lâche ce qu'il faisait : ordres, bête (confiée ou non), voyage, tâches réservées. Ce qu'il a dans les bras, il l'a encore. */
function libererDeTout(m: Monde, p0: Personne): Personne {
  const p = detacher(m, p0);
  oublierSaZone(m, p);
  for (const t of m.sim.taches.filter((x) => x.pour === p.id)) remplacer(m.sim.taches, reserver(t, undefined));
  if (m.sim.avis) m.sim.avis = m.sim.avis.map((a) => (a.pris.includes(p.id) ? { ...a, pris: a.pris.filter((x) => x !== p.id) } : a));
  const { consignesEnAttente: _a, refus: _r, voyage: _v, cheval: _c, monture: _m, entame: _e, cherche: _ch, contrat: _k, aDeux: _d, confie: _f, ...q } = p;
  return { ...q, ordres: [], consignes: [], chemin: [], autonome: true, activite: { genre: 'oisif', etape: 'faire' } };
}
/** Pourquoi l'on ne peut pas passer la main maintenant ; null : c'est possible. */
export function refusPasser(m: Pick<Monde, 'sim'>): string | null {
  const l = m.sim.lignee;
  if (!l || !(l.conjoint !== undefined || l.nes > 0)) return 'Il te faut d’abord une famille.';
  if (l.naissance || l.adoption !== undefined) return 'Un enfant est attendu : passe la main après son arrivée.';
  if (l.noces) return 'Tes noces d’abord.';
  if (heritierDe(m).genre === 'neveu' && l.heritier !== NEVEU) return 'Aucun de tes enfants n’est adulte : choisis quelqu’un d’autre, ou attends.';
  if (m.sim.personnes.some((p) => p.visite?.etape === 'remettre')) return 'Prends d’abord ta lettre.';
  return null;
}
/** L'échange. L'héritier devient `joueur`, avec sa tête, son âge, son métier ; l'ancien garde les siens sous un autre identifiant. Rend celui de l'ancien. */
export function succeder(m: Monde, deces: boolean): string {
  const qui = heritierDe(m);
  const venu = qui.genre === 'neveu' ? faireVenir(m) : null;
  const idHeritier = venu?.id ?? qui.id;
  const ancienId = nouvelId(m, 'aieul');
  const l0 = ligneeDe(m);
  const [moi, lui] = [libererDeTout(m, joueurDe(m)), libererDeTout(m, m.sim.personnes.find((p) => p.id === idHeritier)!)];
  // La leçon en cours s'arrête : ce qui n'a pas servi est rendu.
  const lecon = m.sim.lecons?.enCours;
  if (lecon) m.sim.pieces += resteDeLaLecon(lecon);
  if (m.sim.lecons) m.sim.lecons = { apprises: [] };
  // Un prénom à celui qui n'en avait pas : on ne dit plus « Toi » en parlant de lui.
  const sexe = sexeDe(moi);
  const nom = moi.nom === NOM_JOUEUR ? PRENOMS_VIE[sexe][Math.floor(hacher(m.etat.carte!.graine, l0.generations?.length ?? 0, 6204) * PRENOMS_VIE[sexe].length)]! : moi.nom;
  const figer = (p: Personne): Personne => ({ ...p, vie: { ...p.vie, ne: naissance(p, m.sim.pas), sexe: sexeDe(p), visage: p.vie?.visage ?? graineTexte(p.id) } });
  const { apprend: _apprend, ...vieLui } = figer(lui).vie!;
  const ancien: Personne = { ...figer(moi), nom, statut: 'solde', vie: { ...figer(moi).vie!, retraite: true } };
  const neuf: Personne = { ...lui, statut: 'joueur', vie: vieLui, parente: { ...lui.parente, parents: lui.parente?.parents ?? [ID_JOUEUR] } };
  // Ce que l'ancien savait en maître s'apprendra deux fois plus vite.
  const savoir = [...new Set([...(l0.savoir ?? []), ...(Object.entries(moi.metiers) as [IdMetier, number][]).filter(([, h]) => h >= SUCCESSION.maitre).map(([k]) => k)])].filter((k) => (lui.metiers[k] ?? 0) < SUCCESSION.maitre);
  m.sim.personnes = [neuf, ...m.sim.personnes.filter((p) => p.id !== ID_JOUEUR && p.id !== idHeritier), ancien];
  oublierDeLaLignee(m, 'cours', 'promenade', 'rentre', 'noces', 'fete', 'invite', 'heritier', 'naissance', 'adoption', 'veuf', 'conjoint', 'mariage');
  const noms = new Map([[ID_JOUEUR, ancienId], [idHeritier, ID_JOUEUR]]);
  const sim = m.sim as unknown as Record<string, unknown>;
  for (const k of Object.keys(sim)) if (k !== 'roles' && k !== 'terres') sim[k] = renommerIds(sim[k], noms);
  // Sa maison est celle du maître de maison : elle passe à l'héritier, avec ce qu'il avait déjà à lui.
  if (m.sim.terres) m.sim.terres = { ...m.sim.terres, liste: m.sim.terres.liste.map((t) => (t.a === idHeritier ? { ...t, a: ID_JOUEUR } : t)) };
  passerLaTenue(m, ancienId, idHeritier, noms);
  // Les listes du plan de travail sont à lui : jamais celles de l'état reçu.
  for (const k of ['personnes', 'stocks', 'taches', 'parcelles', 'fruitiers', 'marques', 'chantiers'] as const) sim[k] = [...(sim[k] as unknown[])];
  const conjoint = joueurDe(m).parente?.conjoint;
  ecrireLignee(m, { generations: [...(ligneeDe(m).generations ?? []), ancienId], savoir, passage: { pas: m.sim.pas, de: ancienId, nom, vers: lui.nom, ...(deces && { deces: true as const }) }, ...(conjoint !== undefined && { conjoint }) });
  const v = m.sim.familles?.village;
  if (v) m.sim.familles = { ...m.sim.familles!, village: { ...v, estime: v.estime * SUCCESSION.estime } };
  inscrireAuLivre(m, { quoi: 'passage', qui: [ancienId, ID_JOUEUR], nom: lui.nom, mot: nom, ...(venu && { n: 1 }) });
  return ancienId;
}
/** L'habit, le manteau et les bijoux sont ceux du maître de maison : l'héritier les met, et garde les siens aux places que l'ancien laissait vides ; ce qu'il remplace va à l'ancien. Le reste des rôles suit la personne. */
function passerLaTenue(m: Monde, ancienId: string, idHeritier: string, noms: ReadonlyMap<string, string>): void {
  if (!m.sim.roles) return;
  const { habits, fourres, parures, ...reste } = m.sim.roles;
  const echanger = <T>(l: Readonly<Record<string, T>>): Record<string, T> => {
    const { [idHeritier]: sien, ...autres } = l;
    return sien === undefined ? autres : { ...autres, [autres[ID_JOUEUR] === undefined ? ID_JOUEUR : ancienId]: sien };
  };
  const parPlace = (l: NonNullable<typeof parures>): NonNullable<typeof parures> => {
    const { [idHeritier]: sien = {}, [ID_JOUEUR]: mien = {}, ...autres } = l;
    const [a, b] = [{ ...sien, ...mien }, Object.fromEntries(Object.entries(sien).filter(([place]) => Object.hasOwn(mien, place)))];
    return { ...autres, ...(Object.keys(a).length && { [ID_JOUEUR]: a }), ...(Object.keys(b).length && { [ancienId]: b }) };
  };
  m.sim.roles = { ...(renommerIds(reste, noms) as typeof reste), ...(habits && { habits: echanger(habits) }), ...(fourres && { fourres: echanger(fourres) }), ...(parures && { parures: parPlace(parures) }) };
}
/** « Passer la main ». On ne revient pas en arrière. */
export const passerLaMain = (recu: EtatJeu): ResultatTache =>
  commander(recu, (m) => {
    const raison = refusPasser(m);
    if (raison) return { raison };
    const avant = joueurDe(m).nom;
    succeder(m, false);
    return { avis: `${joueurDe(m).nom} prend la suite${avant === NOM_JOUEUR ? '' : ` ${de(avant)}`}. À toi de jouer.` };
  });

// ───────────── La fin d'une vie ─────────────

/** Le pas où cette vie finirait, d'après le tirage seul : de 66 à 76 ans. */
export const finTiree = (graine: number, p: Pick<Personne, 'id'> & { vie?: Personne['vie'] }): number => {
  // Le visage suit la personne quand elle change d'identifiant ; la durée de sa vie aussi.
  const g = p.vie?.visage ?? graineTexte(p.id);
  return p.vie!.ne! + Math.round((FIN.ans[0] + (FIN.ans[1] - FIN.ans[0]) * hacher(graine, g, 6210)) * PAS_PAR_AN);
};
/** Une fois par nuit : le jour se fixe un an d'avance, et ne bouge plus. Personne ne s'éteint avant 66 ans, et jamais faute de soins. */
export function tenirLesFins(m: Monde): void {
  const { pas } = m.sim;
  for (const { id } of [...m.sim.personnes]) {
    let p = m.sim.personnes.find((x) => x.id === id);
    if (!p || p.statut === 'libre' || p.vie?.ne === undefined) continue;
    const a = annees(p.vie.ne, pas);
    if (a >= FIN.retraite && p.id !== ID_JOUEUR && !p.vie.retraite) {
      // Un ouvrier de cet âge se repose : il reste, nourri et logé.
      p = { ...p, vie: { ...p.vie, retraite: true }, ...(p.contrat && { contrat: { ...p.contrat, salaire: 0 } }) };
      remplacer(m.sim.personnes, p);
    }
    if (a < FIN.retraite) continue;
    if (p.vie!.fin === undefined) {
      const base = finTiree(m.etat.carte!.graine, p);
      if (pas < base - PAS_PAR_AN) continue;
      // Bien nourri et au chaud, on vit jusqu'à quatre ans de plus.
      const mieux = Math.round(FIN.mieux * p.sante * Math.min(1, p.moral + 0.2)) * PAS_PAR_AN;
      if (pas < base + mieux - PAS_PAR_AN) continue;
      let fin = Math.max(base + mieux, pas + PAS_PAR_AN);
      // Tes enfants sont trop jeunes : elle attend les dix-huit ans de l'aîné.
      if (id === ID_JOUEUR) {
        const l = pretendants(m).filter((x) => x.genre === 'enfant');
        if (l.length && l.every((x) => x.dans > 0)) fin = Math.max(fin, ...[(l[0]!.personne?.vie?.ne ?? ligneeDe(m).enfants.find((e) => e.id === l[0]!.id)!.ne) + AGES_VIE.adulte * PAS_PAR_AN + 2 * JOUR]);
      }
      remplacer(m.sim.personnes, { ...p, vie: { ...p.vie, fin } });
    } else if (pas >= p.vie!.fin) {
      if (id === ID_JOUEUR) sEteindre(m, succeder(m, true));
      else sEteindre(m, id);
    }
  }
}
/** Il ou elle s'éteint, la nuit, chez soi. Ce qu'il portait reste là ; sa page reste dans le livre. */
export function sEteindre(m: Monde, id: string): void {
  const p = libererDeTout(m, m.sim.personnes.find((x) => x.id === id)!);
  for (const [r, q] of entrees(p.porte)) poserASol(m, r, q, p.x, p.y, p.etage);
  toutRendre(m, id, p);
  quitterLaMaison(m, p, 'mort');
  const l = ligneeDe(m);
  ecrireLignee(m, { adieu: { pas: m.sim.pas, id }, deuil: m.sim.pas });
  m.sim.personnes.forEach((x, i) => { if (x.statut !== 'libre') mettre(m.sim.personnes, i, { ...x, moral: Math.max(0, x.moral - FIN.peine) }); });
  inscrireAuLivre(m, { quoi: 'fin', qui: [id], nom: p.nom, n: annees(p.vie!.ne!, m.sim.pas), ...(p.vie?.sexe === 'femme' && { mot: 'e' }) });
}
/** Il n'est plus là : on garde qui il était, et l'on détache ce qui le nommait. */
export function quitterLaMaison(m: Monde, p: Personne, sort: Ancien['sort']): void {
  const { pas } = m.sim;
  const enfants = [...m.sim.personnes.filter((x) => x.parente?.parents?.includes(p.id)).map((x) => x.nom), ...ligneeDe(m).enfants.filter((x) => x.parents?.includes(p.id)).map((x) => x.nom)];
  const mene = !!ligneeDe(m).generations?.includes(p.id);
  const a: Ancien = {
    id: p.id, nom: p.nom, sexe: sexeDe(p), ne: naissance(p, pas), fin: pas, sort, metier: p.vocation, visage: p.vie?.visage ?? graineTexte(p.id), ...(p.parente?.parents && { parents: p.parente.parents }), ...(p.parente?.conjoint !== undefined && { conjoint: p.parente.conjoint }),
    ...(enfants.length && { enfants }), ...(mene && { maisons: m.etat.maisons.filter((h) => estCouverte(m.etat, h)).length }),
  };
  retirer(m.sim.personnes, p.id);
  if (m.sim.cuisine) { const [{ [p.id]: _c, ...cuisiniers }, { [p.id]: _r, ...repas }] = [m.sim.cuisine.cuisiniers, m.sim.cuisine.repas]; m.sim.cuisine = { ...m.sim.cuisine, cuisiniers, repas }; }
  if (m.sim.intendants) m.sim.intendants = Object.fromEntries(Object.entries(m.sim.intendants).filter(([, id]) => id !== p.id));
  if (m.sim.soif?.outres[p.id] !== undefined) { const { [p.id]: _o, ...outres } = m.sim.soif.outres; m.sim.soif = { ...m.sim.soif, outres }; }
  // Son conjoint est seul de nouveau.
  const c = m.sim.personnes.find((x) => x.id === p.parente?.conjoint);
  if (c?.parente && sort === 'mort') { const { conjoint: _x, ...parente } = c.parente; remplacer(m.sim.personnes, { ...c, parente }); }
  if (ligneeDe(m).conjoint === p.id) { oublierDeLaLignee(m, 'conjoint', 'naissance'); ecrireLignee(m, { veuf: pas }); }
  if (ligneeDe(m).heritier === p.id) oublierDeLaLignee(m, 'heritier');
  ecrireLignee(m, { anciens: [...(ligneeDe(m).anciens ?? []).filter((x) => x.id !== a.id), a] });
}

// ───────────── Ceux qui n'héritent pas ─────────────

const grandEnfant = (m: Monde, id: string): Personne | { raison: string } => {
  const p = m.sim.personnes.find((x) => x.id === id);
  if (!p?.parente?.parents?.length || p.id === ID_JOUEUR) return { raison: 'Ce n’est pas un de tes enfants.' };
  return age(m, p) < AGES_VIE.adulte ? { raison: `${p.nom} n’a pas encore dix-huit ans.` } : p.parente.conjoint !== undefined ? { raison: `${p.nom} a déjà sa famille ici.` } : p;
};
/** Le grand livre du village compte les pièces qui sortent de chez toi. */
export function compterDot(m: Monde, n: number): void {
  const v = m.sim.familles?.village;
  if (v) m.sim.familles = { ...m.sim.familles!, village: { ...v, livre: { ...v.livre, piecesParties: v.livre.piecesParties + n } } };
}
/** Partir se marier, avec une dot : des pièces, un bijou, ou les deux (`dot` à 0 : le bijou seul). */
export const doter = (recu: EtatJeu, id: string, dot: number = SUCCESSION.dot, bijou?: IdBijou): ResultatTache =>
  commander(recu, (m) => {
    const p = grandEnfant(m, id);
    if ('raison' in p) return p;
    if (!Number.isFinite(dot) || dot < 0) return { raison: 'Propose une dot en pièces.' };
    if (bijou !== undefined && (!estBijou(bijou) || bijouxLibres(m, bijou) < 1)) return { raison: aucunBijou(estBijou(bijou) ? bijou : 'bijoux') };
    // Il attendait une terre : il y renonce, et l'aide donnée pour elle revient d'abord.
    const attend = m.sim.familles?.familles.find((f) => f.fondateur === id);
    if (attend) renoncer(m, attend);
    const n = Math.round(dot);
    if (n > m.sim.pieces) return { raison: `Il te manque ${Math.ceil(n - m.sim.pieces)} pièces pour cette dot.` };
    m.sim.pieces -= n;
    compterDot(m, n);
    if (bijou !== undefined && prendreUnBijou(m, bijou)) {
      noter(m, 'utilise', bijou, 1);
      const [v, dit] = [m.sim.familles?.village, DOT_BIJOU[BIJOUX[bijou].forme] ?? 0];
      if (v && dit) m.sim.familles = { ...m.sim.familles!, village: { ...v, reputation: Math.min(100, v.reputation + dit) } };
    }
    const q = libererDeTout(m, p);
    for (const [r, x] of entrees(q.porte)) poserASol(m, r, x, q.x, q.y, q.etage);
    // Ce qu'il porte fait partie de sa dot.
    const emporte = toutEmporter(m, id);
    quitterLaMaison(m, q, 'parti');
    inscrireAuLivre(m, { quoi: 'dot', qui: [id], nom: p.nom, n, ...(bijou !== undefined && { bijou }), ...(emporte.length && { emporte }) });
    return { avis: `${p.nom} part se marier dans un autre pays, ${direDot(n, bijou)}.${direEmporte(emporte, sexeDe(p))}` };
  });
/** Recevoir une terre : il fonde sa famille chez toi. On trace ensuite sa terre, comme pour toute famille. */
export const donnerUneTerre = (recu: EtatJeu, id: string, dot: number = SUCCESSION.dot): ResultatTache =>
  commander(recu, (m) => {
    const p = grandEnfant(m, id);
    if ('raison' in p) return p;
    if (!m.sim.familles) return { raison: 'Personne ne s’installe encore dans ce pays.' };
    if (dot > m.sim.pieces) return { raison: `Il te manque ${Math.ceil(dot - m.sim.pieces)} pièces pour l’aider à s’installer.` };
    if (!fonderUneFamille(m, p, { bourse: dot, ...(ligneeDe(m).nom !== undefined && { nom: ligneeDe(m).nom! }) })) return { raison: 'Ce n’est pas le moment : il faut une terre libre près de l’eau, une place de plus à ton niveau, et personne d’autre en route.' };
    m.sim.pieces -= dot;
    compterDot(m, dot);
    return { avis: `${p.nom} attend sa terre : touche l’annonce, puis « Choisir où ».` };
  });

// ───────────── La pierre du souvenir ─────────────

export const PIERRE = 'pierre_souvenir';
/** La prochaine pierre posée sera pour lui. */
export const voulezPierre = (recu: EtatJeu, id: string): ResultatTache =>
  commander(recu, (m) => {
    if (!ligneeDe(m).anciens?.some((a) => a.id === id && a.sort === 'mort')) return { raison: 'Une pierre se pose en souvenir de quelqu’un qui n’est plus là.' };
    ecrireLignee(m, { pierreVoulue: id });
    return undefined;
  });
/** De qui parle cette pierre : celui que l'on avait choisi, sinon le dernier parti qui n'en a pas. */
export function ancienDeLaPierre(sim: Pick<Monde['sim'], 'lignee'>, objetId: string): Ancien | undefined {
  const l = sim.lignee;
  const morts = (l?.anciens ?? []).filter((a) => a.sort === 'mort');
  const id = l?.pierres?.[objetId];
  if (id !== undefined) return morts.find((a) => a.id === id);
  const prises = new Set(Object.values(l?.pierres ?? {}));
  return morts.find((a) => a.id === l?.pierreVoulue) ?? morts.filter((a) => !prises.has(a.id)).at(-1);
}
/** Une fois par heure : chaque pierre nouvelle retient de qui elle parle ; une pierre enlevée l'oublie. */
export function tenirLesPierres(m: Monde): void {
  const l = ligneeDe(m);
  if (!l.anciens?.length) return;
  const posees = m.etat.exterieurs.filter((e) => e.type === PIERRE).map((e) => e.id);
  const connues = Object.entries(l.pierres ?? {});
  const neuve = posees.find((id) => l.pierres?.[id] === undefined);
  if (neuve === undefined && connues.every(([id]) => posees.includes(id))) return;
  const pierres = Object.fromEntries(connues.filter(([id]) => posees.includes(id)));
  const a = neuve === undefined ? undefined : ancienDeLaPierre(m.sim, neuve);
  if (neuve === undefined || a) ecrireLignee(m, { pierres: { ...pierres, ...(neuve !== undefined && a && { [neuve]: a.id }) } });
  if (a && ligneeDe(m).pierreVoulue === a.id) oublierDeLaLignee(m, 'pierreVoulue');
}
