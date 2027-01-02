import type { Vec } from '../rendu/contrat';
import { ordreDuMoment } from './rangement';
import { estAMoi } from '../modele';
import { estBuisson, sauvagesPres } from '../modele/monde';
import type { Activite, Avis, Consigne, Ordre, Personne } from './contrat';
import { placeDuClient } from './commerce';
import { heureDAider, petitAide } from './ages';
import { consigneDe, lacher, lecture } from './avis';
import { babillardDe, embaucher, estFemme } from './embauche';
import { SOMMEIL } from './donnees/besoins';
import { beteDeTrait } from './attelage';
import { outilLibre } from './outils';
import { aiderEnCuisine } from './cuisine';
import { TRAVAUX } from './donnees/travaux';
import { estFait } from './bati';
import { ID_JOUEUR } from './donnees/depart';
import { BABILLARD, ETAL, PARLER, VOIX } from './donnees/vocations';
import { allerAuLieu, lieuVise } from './niveaux-marche';
import { solDe } from './niveaux-grille';
import { grilleDe, jointAPied, voieLibre } from './grille';
import { type Monde, RIEN, quantite, raccourcir, vue } from './monde';
import { estNourriture, phraseSansPlace, placePour, stockDe } from './stocks';
import { aDegager, aRemplir, deLaCle, remplirSelonSaListe } from './entrepots';
import { dansLaZone } from './zone-peinte';
import { pecherOuPieger } from './peche-de-chaque-jour';
import { collecter, feuilleRamassee, oublierLaFeuille, oublierSaZone, ramasserDansSaZone, relireSaZone } from './collecte';
import { assezDeBois } from './production';
import { estPorteur, livraison, rangerAuRepos, travailDuPorteur } from './ramassage';
import { arbresPlantes, replanterPour } from './replante';
import { chezUneFamille } from './familles-union';
import { jeuneDe } from '../modele/croissance';
import { type Designation, ajouterTache, preparer } from './designation';
import { rangAuRepos, rangDuVigneron } from './treilles';
import { attendSonOutil } from './outils-attente';
import { faisable, outilDeSesOrdres, outiller } from './outils-a-soi';
import { type Travail, champACeder, choisirTravail, champConfieQuiPresse, estInaccessible, estTransport, horsSaison, lePlusUtile, outilDe, raisonBlocage, repondA, reservePour, tousLesTravaux, travailDe, lireSciage, refusDeScier, TOUT_RANGER, tasARanger } from './travaux';

/**
 * Entendre et suivre les ordres. La hiérarchie de chacun :
 * besoins vitaux, ordre direct, ordres permanents, babillard, tâches désignées, vocation.
 * Un besoin interrompt un ordre sans l'oublier : on y revient ensuite.
 */

/** Peut-on s'entendre d'un point à l'autre ? Moins loin à travers un mur ou une porte ; pas d'un étage de la mine à l'autre. */
export function sEntendent(m: Monde, a: Vec & { etage?: number }, b: Vec & { etage?: number }): boolean {
  if (a.etage !== b.etage) return false;
  const d = Math.hypot(a.x - b.x, a.y - b.y);
  return d <= VOIX.portee * VOIX.mur || (d <= VOIX.portee && voieLibre(grilleDe(m.etat, m.labours, a.etage), a, b));
}
/** Auprès de qui, ou de quoi, le personnage du joueur s'est arrêté : de quoi parler ou consulter. Null : personne. */
export function auPresDe(m: Monde, p: Personne): string | null {
  const la = (q: Vec, portee: number): boolean => Math.hypot(q.x - p.x, q.y - p.y) <= portee;
  const q = m.sim.personnes.find((x) => x.id !== p.id && x.etage === p.etage && ((x.etal || x.venue || x.visite) ? la(x, PARLER.visiteur) : x.statut === 'solde' && la(x, PARLER.tien)));
  if (q) return q.etal ? 'du marchand' : /^[aeiouyhàâéèêëîïôœùûAEIOUYHÀÂÉÈÊËÎÏÔŒÙÛ]/.test(q.nom) ? `d’${q.nom}` : `de ${q.nom}`;
  return p.etage === undefined && m.etat.exterieurs.some((x) => x.type === BABILLARD.type && la(x, PARLER.babillard) && estFait(m.etat, x.id)) ? 'du babillard' : null;
}
/** Le personnage du joueur est-il devant l'étal, sur la même rive ? À portée de voix ne suffit pas : on ne traite pas depuis chez soi, à travers un mur. */
export function devantLEtal(m: Monde, marchand: Personne): boolean {
  const p = m.sim.personnes.find((q) => q.id === ID_JOUEUR);
  if (!p || p.etage !== marchand.etage) return false;
  const la = placeDuClient(marchand);
  const g = grilleDe(m.etat, m.labours, p.etage);
  // Lui parler sans mur, et pouvoir venir jusqu'à la place du client : la toile, elle, barre la ligne droite.
  return Math.hypot(p.x - la.x, p.y - la.y) <= la.portee + ETAL.portee && voieLibre(g, p, marchand) && jointAPied(g, p, la, PARLER.detour);
}
/** Deux personnes face à face, sans mur ni rivière entre elles : on engage quelqu'un en lui parlant de près, pas depuis chez soi. */
export const faceAFace = (m: Monde, a: Personne, b: Personne): boolean => a.etage === b.etage && Math.hypot(a.x - b.x, a.y - b.y) < PARLER.visiteur && jointAPied(grilleDe(m.etat, m.labours, a.etage), a, b, PARLER.detour);
/** Celui qui a donné l'ordre se fait-il entendre ? On s'entend toujours soi-même. */
export function entend(m: Monde, p: Personne, donnePar: string): boolean {
  const de = m.sim.personnes.find((q) => q.id === donnePar);
  return !de || de.id === p.id || sEntendent(m, de, p);
}
export const enAttente = (p: Personne): boolean => p.consignesEnAttente !== undefined || p.ordres.some((o) => !o.transmis);

/** Les ordres en attente parviennent à qui peut les entendre. */
export function transmettre(m: Monde, p: Personne): Personne {
  if (!enAttente(p)) return p;
  let ordres = p.ordres;
  for (const o of p.ordres) {
    if (o.transmis || !entend(m, p, o.donnePar)) continue;
    const { remplace, ...recu } = o;
    const i = ordres.indexOf(o);
    ordres = [...(remplace ? [] : ordres.slice(0, i)), { ...recu, transmis: true }, ...ordres.slice(i + 1)];
  }
  const q = ordres === p.ordres ? p : { ...p, ordres };
  if (!q.consignesEnAttente || !entend(m, p, q.consignesEnAttente.donnePar)) return q;
  const { consignesEnAttente, ...reste } = q;
  oublierSaZone(m, p);
  return { ...reste, consignes: consignesEnAttente.liste };
}
export const ordreActif = (p: Personne): Ordre | undefined => p.ordres.find((o) => o.transmis && o.attend === undefined);

/** Où en est cet ordre : une occupation à prendre, `fini`, la phrase qui dit pourquoi il est impossible, ou celle qui dit ce qu'il attend (`attend` : son outil). */
export function etapeOrdre(m: Monde, p: Personne, o: Ordre, manger: () => Activite | null, dormir: () => Activite): Activite | 'fini' | { raison: string } | { attend: string } {
  const suivi = p.activite.ordre === o.id;
  switch (o.genre) {
    case 'aller': return suivi ? p.activite : { genre: 'se_deplacer', etape: 'aller', lieu: { ...o.lieu!, portee: 0.75 }, ordre: o.id, ...allerAuLieu(lieuVise(o)) };
    case 'prevenir': {
      const q = m.sim.personnes.find((x) => x.id === o.personneId);
      if (q?.etal) {
        // Le marchand : on s'arrête devant sa toile.
        const but = { ...placeDuClient(q), ...(!q.etal.halte && { portee: 1.2 }) };
        if (q.etal.etape !== 'tenir' || (Math.hypot(p.x - but.x, p.y - but.y) <= but.portee + 0.3 && (p.id !== ID_JOUEUR || devantLEtal(m, q)))) return 'fini';
        return suivi ? p.activite : { genre: 'se_deplacer', etape: 'aller', lieu: but, ordre: o.id };
      }
      // Le journalier s'est lassé d'attendre : on ne le suit pas jusqu'au bout du pays.
      if (p.id === ID_JOUEUR && q?.venue?.etape === 'repartir') return { raison: `${q.nom} est ${estFemme(q) ? 'repartie' : 'reparti'} avant que tu n’arrives.` };
      if (!q || (!enAttente(q) && !q.venue && !q.etal) || (q.venue ? faceAFace(m, p, q) : sEntendent(m, p, q))) {
        const faute = o.embauche && q?.venue && q.venue.etape !== 'repartir' ? embaucher(m, q, o.embauche.salaire) : null;
        return faute ? { raison: faute } : 'fini';
      }
      // Celui qu'on cherche bouge aussi : on change de but quand il s'est trop éloigné.
      const but = p.activite.lieu;
      return suivi && but && Math.hypot(but.x - q.x, but.y - q.y) < 6 && lieuVise(p.activite) === solDe(q) ? p.activite : { genre: 'se_deplacer', etape: 'aller', lieu: { x: q.x, y: q.y, portee: q.venue ? 1.2 : 3 }, ordre: o.id, ...allerAuLieu(solDe(q)) };
    }
    case 'travailler': {
      if (o.quoi) {
        if (suivi && p.activite.genre === 'conduire') return p.activite;
        const b = beteDeTrait(m, p, o.quoi, o.charrette, o.lieu);
        return 'raison' in b ? b : { genre: 'conduire', etape: 'aller', quoi: o.quoi, ...(o.lieu && { lieu: { ...o.lieu, portee: 1 } }), ...(o.vers !== undefined && { vers: o.vers }), attele: { ...b, avec: 'charrette' }, ordre: o.id };
      }
      // Ce qu'il avait commandé au fumoir est fait, ou il y a renoncé.
      if (o.commande && !ordreDuMoment(m, o.cle!.slice(2))) return 'fini';
      if (o.cle === TOUT_RANGER) {
        if (suivi && p.activite.genre === 'porter') return p.activite;
        const tas = tasARanger(m, p);
        return tas ? { ...debuter(tas), ordre: o.id } : 'fini';
      }
      const planches = lireSciage(o.cle);
      if (planches) {
        if (planches.voulues !== null && planches.faites >= planches.voulues) return 'fini';
        const raison = refusDeScier(m, p, o.de);
        // « Tant qu'il y a du bois » : il n'y en a plus, et c'est très bien ainsi.
        if (raison) return planches.voulues === null && planches.faites > 0 ? 'fini' : { raison };
      }
      const entrepot = deLaCle(o.cle);
      if (entrepot) {
        if (suivi && p.activite.genre === 'porter') return p.activite;
        // Ce qui lui reste dans les bras d'abord, puis le voyage suivant, jusqu'à ce que le compte soit bon.
        const l = livraison(m, p, (r) => !!p.vivres && estNourriture(r));
        if (l) return { genre: 'porter', etape: 'livrer', cle: o.cle!, ...l, ordre: o.id };
        const t = aRemplir(m, p, 'reste', entrepot.id);
        return t ? { ...debuter(t), ordre: o.id } : 'fini';
      }
      const id = o.cle!.slice(2);
      const parcelle = o.cle![0] === 'p' ? m.sim.parcelles.find((x) => x.id === id) : undefined;
      if (o.cle![0] === 'p' && parcelle?.phase !== o.phase) return 'fini';
      const t = travailDe(m, o.cle) ?? (parcelle ? travailDe(m, `s:${id}`) : o.cle![0] === 'c' ? travailDe(m, `a:${id}`) : null);
      // La saison est passée depuis qu'on l'a demandé : l'ordre s'oublie, sans reproche.
      if (!t || (t.genre === 'glaner' && horsSaison(m, id))) return 'fini';
      if (suivi && p.activite.cle === t.cle) return p.activite;
      const attend = attendSonOutil(m, p, o, t);
      if (attend) return { attend };
      const raison = raisonBlocage(m, t, p.id);
      return raison ? { raison } : { ...debuter(t), ordre: o.id };
    }
    case 'porter': {
      if (suivi && p.activite.genre === 'porter') return p.activite;
      if (o.lieu) return stockDe(m, o.de)?.baluchon ? { genre: 'porter', etape: 'aller', de: o.de!, lieu: { ...o.lieu, portee: 1 }, ordre: o.id } : 'fini';
      const r = o.ressource!;
      const main = quantite(p.porte, r);
      const de = stockDe(m, o.de);
      if (main <= RIEN && (!de || quantite(de.contenu, r) <= RIEN)) return 'fini';
      const choisi = stockDe(m, o.vers);
      const vers = o.vers === undefined ? reservePour(m, r, main || quantite(de!.contenu, r), p) : choisi && placePour(m.etat, choisi, r) > 0.01 ? choisi : null;
      if (!vers) return { raison: o.vers !== undefined ? 'Il n’y a plus de place là où tu voulais porter cela.' : phraseSansPlace(m.etat, m.sim.stocks, r) };
      if (vers.id === de?.id && main <= RIEN) return 'fini';
      return { genre: 'porter', etape: main > RIEN ? 'livrer' : 'aller', de: o.de!, vers: vers.id, ressource: r, ordre: o.id };
    }
    case 'manger': {
      if (o.entame) return suivi && p.activite.genre === 'manger' ? p.activite : 'fini';
      if (p.besoins.faim < 0.05) return 'fini';
      const a = manger();
      return a ? { ...a, ordre: o.id } : { raison: 'Il n’y a rien à manger.' };
    }
    case 'dormir':
      if (o.entame) return suivi && p.activite.genre === 'dormir' ? p.activite : 'fini';
      return p.besoins.sommeil < SOMMEIL.eveil ? { raison: 'Pas besoin de dormir maintenant.' } : { ...dormir(), ordre: o.id };
  }
}
/** L'occupation par laquelle commence un travail. */
export const debuter = (t: Travail): Activite =>
  t.genre === 'poser'
    ? { genre: 'porter', etape: 'aller', cle: t.cle }
    : t.transport
    ? { genre: 'porter', etape: 'aller', cle: t.cle, de: t.transport.de, vers: t.transport.vers, ressource: t.transport.ressource }
    : { genre: estTransport(t.genre) ? 'oisif' : 'travailler', etape: 'aller', cle: t.cle };

/** Le travail que demandent les ordres permanents : un champ qui n'attend plus, puis la première consigne qui a quelque chose de faisable ; à défaut, le champ que le personnage du joueur lui gardait. */
export function travailPermanent(m: Monde, p: Personne): Travail | null {
  relireSaZone(m, p);
  const presse = champConfieQuiPresse(m, p);
  if (presse) return presse;
  for (const c of p.consignes) {
    const t = lePlusUtile(m, p, (x) => repondA(x, c)) ?? choisirDansLaZone(m, p, c) ?? pecherOuPieger(m, p, c) ?? remplirSelonSaListe(m, p, c) ?? replanterPour(m, p, c) ?? ramasserDansSaZone(m, p, c);
    if (t) return t;
  }
  // Tout est entamé : le dernier peu de ses dépôts.
  for (const c of p.consignes) { const t = remplirSelonSaListe(m, p, c, true); if (t) return t; }
  return p.consignes.length ? champACeder(m, p) : null;
}
const travailDAvis = (m: Monde, p: Personne, a: Avis): Travail | null => {
  const c = consigneDe(m, a);
  return lePlusUtile(m, p, (x) => repondA(x, c), true) ?? choisirDansLaZone(m, p, c) ?? ramasserDansSaZone(m, p, c);
};
/** Pour ses gens qui n'ont plus d'ordre à suivre : l'avis qu'ils ont pris, sinon aller en lire un au babillard le plus proche. */
export function travailAffiche(m: Monde, p: Personne): Travail | null {
  if (p.statut !== 'solde' || !m.sim.avis?.length) return null;
  const mien = m.sim.avis.find((a) => a.etat === 'affiche' && a.pris.includes(p.id));
  if (mien) {
    const t = travailDAvis(m, p, mien);
    if (t) return t;
    const c = consigneDe(m, mien);
    // Sans outil libre, le travail n'est pas fini : il attend.
    const outil = m.sim.outils ? outilLibre(m, p, c.travaux) : !c.travaux.some((g) => TRAVAUX[g].outil) || outilDe(m, p) !== null;
    const fini = outil && feuilleRamassee(m, p, c);
    oublierLaFeuille(m, p.id, c);
    lacher(m, p, mien, fini && !tousLesTravaux(m).some((x) => repondA(x, c)));
  }
  const la = babillardDe(m.etat, p);
  if (!la) return null;
  const libres = m.sim.avis.filter((a) => a.babillardId === la.id && a.etat === 'affiche' && a.cherche === undefined && a.pris.length < a.bras && (a.metier === undefined || p.metiers[a.metier] !== undefined));
  for (const a of [...libres].sort((x, y) => y.priorite - x.priorite)) {
    // On regarde seulement s'il y a à faire : rien n'est désigné avant qu'il ait lu la feuille.
    const n = m.sim.taches.length;
    const t = travailDAvis(m, p, a);
    raccourcir(m.sim.taches, n);
    if (t) return lecture(m, a.id);
  }
  return null;
}
/** Hors des ordres directs : ordres permanents, puis babillard, puis tâches désignées. */
export const prochainTravail = (m: Monde, p: Personne): Travail | null => (estPrete(m, p) ? null : outilDeSesOrdres(m, p) ?? travailPermanent(m, p) ?? travailAffiche(m, p) ?? (joue(m, p) ? null : travailDuPorteur(m, p)) ?? rangDuVigneron(m, p) ?? lOrdinaire(m, p) ?? (joue(m, p) ? null : aideAuFourneau(m, p) ?? remplirFauteDeMieux(m, p) ?? collecter(m, p) ?? champACeder(m, p)));
/** Rien ne l'appelle ailleurs : il donne la main à qui cuisine, s'il y a une place au plan de travail. */
function aideAuFourneau(m: Monde, p: Personne): Travail | null {
  const cle = p.autonome ? aiderEnCuisine(m, p) : null;
  const t = cle && !estInaccessible(m, cle) ? travailDe(m, cle) : null;
  return t && !raisonBlocage(m, t, p.id) ? t : null;
}
/** Prêté à une famille (`familles-marche.ts`) : jusqu'à son retour, il est à elle. Ni consigne, ni avis, ni tas à porter ; un ordre direct du joueur passe encore. */
export const estPrete = (m: Monde, p: Personne): boolean => { const b = m.sim.familles?.village?.bras; return b?.etape === 'la' && b.personne === p.id; };
/** Un enfant hors de ses heures d'aide : `lePlusUtile` le sait, les tournées des entrepôts doivent le savoir aussi. */
const joue = (m: Monde, p: Personne): boolean => p.vie !== undefined && petitAide(m, p) && !heureDAider(m.heure);
/** Le reste, comme tout le monde. Un porteur a déjà regardé les tas à sa façon : ceux qu'il laisse sont promis, ou l'on y ramasse encore. */
const lOrdinaire = (m: Monde, p: Personne): Travail | null => (estPorteur(m, p) ? (p.autonome ? lePlusUtile(m, p, (t) => t.genre !== 'ranger') : null) : avantUnFilon(m, p, choisirTravail(m, p)));
/** Un filon dure des semaines, et personne ne l'a demandé pour ce soir : ce qui traîne se range d'abord, sans quoi le personnage du joueur ne rangerait plus jamais rien. */
const avantUnFilon = (m: Monde, p: Personne, t: Travail | null): Travail | null => (t?.genre === 'extraire' ? rangerAuRepos(m, p) ?? t : t);
/** Plus rien à faire : ses gens regarnissent les entrepôts, même sans transporteur (décision du créateur). Le personnage du joueur, lui, ne le fait que sur ordre : il range seulement ce qui est par terre (`rangerAuRepos`). */
const remplirFauteDeMieux = (m: Monde, p: Personne): Travail | null => (m.sim.entrepots && p.statut === 'solde' && p.autonome ? aRemplir(m, p, 'reste') ?? aDegager(m, p) : rangerAuRepos(m, p)) ?? rangAuRepos(m, p);
const SORTES = { abattre: 'arbre', enlever_rocher: 'rocher', debroussailler: 'buisson' } as const;
/** Dans cette zone, ce qu'on peut couper ou enlever et que personne n'a encore désigné, du plus près au plus loin. Assez de bois : plus un arbre pour ses gens (décision du créateur) ; le personnage du joueur, lui, continue tant qu'on ne lui dit pas d'arrêter. */
export function aPrendreIci(m: Monde, p: Personne, c: Consigne, genre: keyof typeof SORTES): readonly { id: string; /** Un arbre planté, et non du pays. */ plante?: true }[] {
  const { zone } = c;
  if (!zone || !c.travaux.includes(genre) || (genre === 'abattre' && p.statut !== 'joueur' && assezDeBois(m))) return [];
  const { x, y, rayon } = zone;
  const loin = (s: Vec): number => Math.hypot(s.x - p.x, s.y - p.y);
  const plantes = genre === 'abattre' ? arbresPlantes(m, zone).filter((e) => !jeuneDe(m.etat, e) && !m.sim.taches.some((t) => t.exterieurId === e.id)).map((e) => ({ id: e.id, x: e.x, y: e.y, plante: true as const })) : [];
  return [...plantes, ...sauvagesPres(m.etat, { x0: x - rayon, y0: y - rayon, x1: x + rayon, y1: y + rayon }, 0)
    .filter((q) => q.sorte === SORTES[genre] && (genre !== 'debroussailler' || estBuisson(q)) && dansLaZone(zone, q) && estAMoi(m.etat, q.x, q.y) && !m.sim.taches.some((t) => t.sauvageId === q.id) && !chezUneFamille(vue(m), q.x, q.y))]
    .sort((a, b) => loin(a) - loin(b));
}
/** « Coupe du bois ici chaque jour » : rien n'est désigné dans la zone, on y désigne soi-même le plus proche. */
function choisirDansLaZone(m: Monde, p: Personne, c: Consigne): Travail | null {
  for (const genre of ['abattre', 'enlever_rocher', 'debroussailler'] as const) {
    const s = aPrendreIci(m, p, c, genre)[0];
    const n = s && preparer(m.etat, { genre, ...(s.plante ? { exterieurId: s.id } : { sauvageId: s.id }) } as Designation);
    if (!n || 'raison' in n) continue;
    // D'abord vérifier que c'est faisable, sans quoi on désignerait toute la forêt.
    const cle = `t:${ajouterTache(m, n, 2)}`;
    const t = travailDe(m, cle)!;
    if (!estInaccessible(m, cle) && faisable(m, p, t)) return outiller(m, p, t);
    raccourcir(m.sim.taches, m.sim.taches.length - 1);
  }
  return null;
}
