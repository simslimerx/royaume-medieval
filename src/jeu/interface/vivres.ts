import { de } from '../../economie/elision';
import { nombre } from '../../economie';
import { PARCELLE_TYPE, bouches, moissonAvec, moissonType } from './moissons';
import { lignePre } from './elevage';
import type { Saison } from '../../carte/contrat';
import type { EtatJeu } from '../contrat';
import { type Fiche, type InfoFiche, type LigneFiche, proposer } from './fiches';
import {
  arbreDeLaCle, type Alerte, ID_JOUEUR, type IdCulture, alertesDeSoif, annulerOrdres, lirePlaces, HABITS, type IdHabit, mettreSurLui, lireHabits, direTenue, annulerPuits, boireMaintenant, rentrerParLeGue, champs, creuserPuitsDeFortune, cuisineDuJour, cultures, derniereCulture, estCouverte, estFemme, faireCruche, faireOutre, fournee, gens, imposerPlat, jaugeDeSoif,
  lireSoif, nommerCuisinier, ordonner, recettes, remplirCruche, remplirOutre, repasDe, secheresse, seGate,
} from './lectures';
import { CRUCHES } from '../../simulation/donnees/soif';
import { EAU } from '../../simulation/donnees/eau';

/** Les cultures et la cuisine, telles qu'on les choisit dans les petits menus. Tout vient de la simulation, et rien n'est changé ici. */

export const SAISONS: readonly [Saison, string][] = [['printemps', 'P'], ['ete', 'É'], ['automne', 'A']];
/** « de raves », « d'oignons », « d’herbes ». */
export const deLa = (nom: string): string => `${/^[aeiouyhéèêâ]/i.test(nom) ? 'd’' : 'de '}${nom.charAt(0).toLowerCase()}${nom.slice(1)}`;
export const nomCulture = (etat: EtatJeu, id: IdCulture): string => cultures(etat).find((c) => c.id === id)?.nom ?? (id === 'ble' ? 'Blé' : 'Légumes');

/** « Que semer ? » : les plus faciles d'abord. `pour` : un champ déjà là, dont on change la culture. */
export function ficheSemer(etat: EtatJeu, pour?: string): Fiche | null {
  const liste = cultures(etat);
  const champ = pour === undefined ? undefined : champs(etat).find((c) => c.id === pour);
  if (!liste.length || (pour !== undefined && !champ)) return null;
  /** Dans ce champ-là, ou sur cent mètres carrés pour comparer. */
  const donne = (id: IdCulture) => (champ ? moissonAvec(etat, champ.id, id) : moissonType(etat, id));
  const enBref = (id: IdCulture): string => { const j = donne(id)?.jours ?? 0; return j ? `${j < 1 ? 'moins d’1' : nombre(Math.floor(j + 0.05))} j de vivres` : 'pas de vivres'; };
  const enValeur = champ ? (champ.ensuite ?? champ.espece) : derniereCulture(etat);
  return {
    choix: true, titre: champ ? 'Que mettre ici ?' : 'Que semer ?', ...(!champ && { dit: `Vivres pour ${bouches(etat) > 1 ? `${bouches(etat)} bouches` : 'toi'}, par ${PARCELLE_TYPE} m² et par récolte.` }),
    infos: liste.map((c) => ({ texte: `${c.nom}. ${c.quand}. ${((m) => (m ? `${champ ? 'Ici' : `Sur ${PARCELLE_TYPE} m² de bonne terre`}, environ ${m.quoi}${m.vivres ? ` : ${m.vivres}` : ''}. ` : ''))(donne(c.id))}${c.plusTard ?? c.phrase}` })),
    lignes: liste.map((c): LigneFiche => ({
      id: `semer-${c.id}`, nom: c.nom, bouton: 'Semer', detail: c.refus ?? c.plusTard ?? c.phrase, sorte: c.refus ? 'refusee' : 'proposee', geste: 'semer', culture: c.id,
      ...(c.id === enValeur && { choisie: true as const }), ...(c.plusTard && { pale: true as const }), ...(!c.plusTard && !c.refus && { saisons: c.semis }), petit: `${c.conseillee ? 'conseillé, ' : ''}${enBref(c.id)}`, ...(c.conseillee && !c.refus && { pastille: 'Conseillé' }), ...(c.refus && { refus: 'Il faut un tisserand' }),
      // Une seule ligne sous le nom : ce que l'on en vivra, puis quand.
      ...(!c.refus && { sous: `${enBref(c.id)}\u00a0· ${c.plusTard ? 'à plusieurs' : c.maintenant ? `mûr en ${c.jours}\u00a0j` : `dans ${c.attente}\u00a0j`}`.replace(/^[mp]/, (x) => x.toUpperCase()) }),
      court: c.refus ? 'Tisserand' : c.plusTard ? 'À plusieurs' : c.maintenant ? `${c.jours} j` : `Dans ${c.attente} j`,
    })).concat(champ ? [] : lignePre(etat, 'semer-pre')),
  };
}

// ───────────────────────────── La cuisine ─────────────────────────────

/** Ce que le feu ajoute quand la cuisine est ouverte : le plat, qui le fait, et cuisiner soi-même. */
export function lignesCuisine(etat: EtatJeu, objetId: string): LigneFiche[] {
  const c = cuisineDuJour(etat);
  if (!c) return [];
  const mijote = c.enCours.find((x) => x.objetId === objetId) ?? c.enCours[0];
  const pret = c.plats.find((x) => x.objetId === objetId);
  const cuisinier = c.cuisiniers[0];
  const plat = c.impose?.nom ?? c.menu?.nom;
  return [
    ...(mijote ? [{ id: 'mijote', nom: mijote.nom, bouton: '', detail: `${mijote.nom} : cela cuit.`, sorte: 'etat' as const, avancement: mijote.avancement, court: 'Sur le feu' }] : []),
    ...(pret ? [{ id: 'pret', nom: pret.nom, bouton: '', detail: `${pret.nom} : c’est prêt, près du feu.`, sorte: 'etat' as const, court: `${Math.floor(pret.rations)} part${pret.rations >= 2 ? 's' : ''}` }] : []),
    proposer(etat, { id: 'cuisiner', nom: 'Faire à manger pour tous', bouton: 'Cuisiner', detail: c.menu ? `Au menu : ${c.menu.nom.toLowerCase()}.` : (c.raison ?? 'Avec ce qu’il y a dans les réserves.') }, { genre: 'cuisiner', tous: true }),
    { id: 'plat', nom: 'Plat du jour', bouton: 'Choisir', detail: c.impose?.raison ?? 'Choisir ce qui se cuisine.', sorte: 'proposee', vers: { cuisine: 'plat' }, ...(c.impose?.raison && { pale: true as const }), ...(plat && { petit: plat }) },
    { id: 'cuisinier', nom: 'Qui cuisine ?', bouton: 'Choisir', detail: 'Nommer quelqu’un à la cuisine.', sorte: 'proposee', vers: { cuisine: 'qui' }, petit: cuisinier?.nom ?? 'chacun pour soi' },
  ];
}
/** Pourquoi ce plat ne se fait pas, sur une ligne ; la phrase entière se lit en le touchant. */
export const refusDuPlat = (raison: string): string => (/four à pain/.test(raison) ? 'Il faut un four à pain' : /assez habile/.test(raison) ? 'Cuisinier pas assez habile' : /cuisinier/.test(raison) ? 'Il faut un cuisinier' : raison.replace(/ près du feu.*$/, '').replace(/\.$/, ''));
/** Avec un cuisinier, le plat est imposé jusqu'à nouvel ordre ; seul, on le fait soi-même tout de suite. */
export function fichePlat(etat: EtatJeu): Fiche | null {
  const c = cuisineDuJour(etat);
  if (!c) return null;
  const chef = c.cuisiniers[0];
  // Ce qui se fait tout de suite vient d'abord.
  const plats = [...recettes(etat, chef?.personneId, true)].sort((a, b) => Number(b.possible) - Number(a.possible));
  return {
    choix: true, titre: 'Plat du jour',
    infos: plats.map((r) => ({ texte: `${r.nom} : ${r.ingredients.join(', ')}${r.feu ? `, avec ${r.feu}` : ''}`, ...(r.atouts[0] && { etat: r.atouts.join(', '), ton: 'bon' as const }) })),
    lignes: [
      ...(chef ? [{ id: 'plat-libre', nom: `Au choix ${de(chef.nom)}`, bouton: 'Laisser', detail: 'Le meilleur plat possible, en variant.', sorte: 'proposee' as const, ...(!c.impose && { choisie: true as const }), ordre: (e: EtatJeu) => imposerPlat(e, null) }] : []),
      ...plats.map((r): LigneFiche => {
        const commun = { id: `plat-${r.id}`, nom: r.nom, bouton: 'Choisir', detail: r.raison ?? (r.atouts.length ? `${r.atouts.join(', ')}.` : 'Il réchauffe et nourrit.'), ...(c.impose?.recette === r.id && { choisie: true as const }) };
        // Un cuisinier garde la consigne même s'il manque de quoi : il fait autre chose en attendant.
        if (chef) return { ...commun, sorte: 'proposee', ...(!r.possible && { pale: true as const }), ...(r.possible ? { petit: r.atouts[0]?.toLowerCase() ?? 'possible' } : { court: r.plusTard ? 'Plus tard' : 'Il manque' }), ordre: (e) => imposerPlat(e, r.id) };
        return r.possible ? { ...commun, sorte: 'proposee', petit: r.atouts[0]?.toLowerCase() ?? 'possible', ordre: (e) => ordonner(e, ID_JOUEUR, { genre: 'cuisiner', recette: r.id, tous: true }) } : { ...commun, sorte: 'refusee', court: r.plusTard ? 'Plus tard' : 'Il manque', ...(r.raison && { refus: refusDuPlat(r.raison) }) };
      }),
    ],
  };
}
/** Un seul cuisinier à la fois : nommer l'un libère l'autre. */
function nommerSeul(etat: EtatJeu, id: string | null): ReturnType<typeof nommerCuisinier> {
  let e = etat;
  for (const c of cuisineDuJour(etat)?.cuisiniers ?? []) if (c.personneId !== id) {
    const r = nommerCuisinier(e, c.personneId, false);
    if (!r.ok) return r;
    e = r.etat;
  }
  return id === null ? { ok: true, etat: e } : nommerCuisinier(e, id, true);
}
export function ficheCuisinier(etat: EtatJeu): Fiche | null {
  const c = cuisineDuJour(etat);
  if (!c) return null;
  const a = gens(etat).filter((g) => g.statut === 'solde');
  return {
    titre: 'Qui cuisine ?', details: null,
    lignes: [
      ...a.map((g): LigneFiche => {
        const chef = c.cuisiniers.find((x) => x.personneId === g.id);
        return { id: `chef-${g.id}`, nom: g.nom, bouton: 'Nommer', detail: 'Il fait à manger pour tous, sans qu’on le lui demande.', sorte: 'proposee', ...(chef && { choisie: true as const, avancement: chef.habilete }), sous: chef ? 'En cuisine' : 'Il fera à manger pour tous', ordre: (e) => nommerSeul(e, g.id) };
      }),
      { id: 'chef-personne', nom: 'Personne', bouton: 'Libérer', detail: a.length ? 'Chacun mange ce qu’il trouve.' : 'Engage quelqu’un : il pourra tenir la cuisine.', sorte: 'proposee', ...(!c.cuisiniers.length && { choisie: true as const }), court: 'Chacun pour soi', ordre: (e) => nommerSeul(e, null) },
    ],
  };
}
/** « Potée : ouvrage +4 %, encore 5 h » ; null si l'effet est passé. */
export function direRepas(etat: EtatJeu, id: string): { texte: string; etat?: string; ton?: 'bon' } | null {
  const r = repasDe(etat, id);
  return r && r.reste > 0 && r.atouts.length ? { texte: `Repas : ${r.nom.toLowerCase()}, encore ${Math.max(1, Math.round(r.reste))} h`, etat: r.atouts.join(', '), ton: 'bon' } : null;
}

// ───────────────────────────── L'eau et le rangement ─────────────────────────────

/** Ce qu'un champ ajoute quand il fait sec. */
export function lignesEau(etat: EtatJeu, id: string, soif: number, arrose: boolean): LigneFiche[] {
  const sec = !!secheresse(etat)?.enCours;
  if (!sec && soif < 0.05 && !arrose) return [];
  const eau: LigneFiche = { id: 'eau', nom: 'Eau', bouton: '', sorte: 'etat', avancement: 1 - soif, court: arrose ? 'Arrosé' : soif > 0.5 ? 'Grande soif' : soif > 0.15 ? 'Soif' : 'Assez', detail: arrose ? 'La terre est humide : il a de quoi pour deux jours.' : soif > 0.15 ? 'Il a soif : il pousse moins vite.' : 'La terre garde encore de l’eau.' };
  return [...(sec ? [proposer(etat, { id: 'arroser', nom: 'Arroser ce champ', bouton: 'Arroser', detail: 'Il porte l’eau du puits ou de la rive.' }, { genre: 'arroser', parcelleId: id })] : []), eau];
}
/** Fumer, pendre les herbes : ce que cet objet sait faire. */
export function lignesFournee(etat: EtatJeu, objetId: string): LigneFiche[] {
  const f = fournee(etat, objetId);
  if (!f) return [];
  return [{ ...proposer(etat, { id: 'conserver', nom: f.nom, bouton: f.nom, detail: f.raison ?? `${Math.max(1, Math.round(f.heures))} h, avec ce qu’il y a tout près.` }, { genre: 'conserver', objetId }), ...(f.avancement > 0 && { avancement: f.avancement }) }];
}
/** Rentrer les tas laissés par terre, quand il y en a. */
export function ligneRanger(etat: EtatJeu): LigneFiche[] {
  if (!seGate(etat).length) return [];
  const l = proposer(etat, { id: 'ranger', nom: 'Tout ranger', bouton: 'Ranger', detail: 'Il rentre les tas, le plus proche d’abord.' }, { genre: 'ranger' });
  return l.sorte === 'refusee' ? [] : [l];
}

// ───────────────────────────── L'eau à boire ─────────────────────────────

type Rendu = ReturnType<typeof ordonner>;
/** On parle d'elle au féminin. Seulement avec la soif ou les métiers nouveaux : le reste du jeu garde ses phrases. */
export const auFeminin = (etat: EtatJeu, id: string): boolean => {
  const p = etat.simulation?.soif || etat.simulation?.metiersNouveaux ? etat.simulation.personnes.find((x) => x.id === id) : undefined;
  return !!p && p.id !== ID_JOUEUR && estFemme(p);
};
const entier = (n: number): number => Math.floor(n + 1e-6);
const sur = (n: number, plein: number): string => `${entier(n)} sur ${plein}`;
const joursDits = (n: number): string => (entier(n) < 1 ? 'moins d’un jour' : `${entier(n)} jour${entier(n) > 1 ? 's' : ''}`);
/** Un ordre de la soif, essayé d'abord : grisé avec sa raison s'il ne se peut pas. */
function essayer(etat: EtatJeu, l: Pick<LigneFiche, 'id' | 'nom' | 'bouton' | 'detail'> & { petit?: string; court?: string }, dit: string, ordre: (e: EtatJeu) => Rendu): LigneFiche {
  const r = ordre(etat);
  if (r.ok) return { ...l, sorte: 'proposee', dit: () => dit, ordre };
  return { ...l, sorte: 'refusee', detail: r.raison, court: /déjà pleine/.test(r.raison) ? 'Pleine' : /Pas besoin/.test(r.raison) ? 'Pas soif' : /d’abord une outre|peau/.test(r.raison) ? 'Une peau' : /maison couverte/.test(r.raison) ? 'Sans toit' : /ni puits ni rive|pas d’eau/.test(r.raison) ? 'Sans eau' : 'Pas possible' };
}
/** « Boire maintenant » : où il ira, et à combien de mètres. */
export function ligneBoire(etat: EtatJeu, id: string, nom = 'Boire maintenant'): LigneFiche[] {
  const b = lireSoif(etat)?.gens.find((x) => x.id === id);
  if (!b) return [];
  const [moi, f] = [id === ID_JOUEUR, auFeminin(etat, id)];
  const l = { id: 'boire', nom, bouton: 'Boire' };
  if (etat.simulation!.personnes.find((p) => p.id === id)?.ordres.some((o) => o.cle === `d:soif/boire/${id}`)) return [{ ...l, sorte: 'demandee', bouton: 'Arrêter', detail: f ? 'Elle va boire.' : 'Il va boire.', ordre: (e) => annulerOrdres(e, id) }];
  const lieu = b.ou && (moi ? b.ou.nom.replace('son', 'ton') : b.ou.nom);
  const petit = b.ou && lieu ? (b.ou.genre === 'outre' ? lieu : b.ou.distance < 2.5 ? `${lieu}, tout près` : `${lieu}, à ${Math.round(b.ou.distance)} m`) : undefined;
  return [essayer(etat, { ...l, detail: petit ? `${f ? 'Elle' : 'Il'} boira ${petit.replace(/ m$/, ' mètres')}.` : (b.raison ?? ''), ...(petit && { petit }) }, f ? 'Elle va boire.' : 'Il va boire.', (e) => boireMaintenant(e, id))];
}
/** Son outre : ce qu'il y reste, la remplir ; ou la coudre. */
export function lignesOutre(etat: EtatJeu, id: string): LigneFiche[] {
  const v = lireSoif(etat);
  const b = v?.gens.find((x) => x.id === id);
  if (!v || !b) return [];
  const moi = id === ID_JOUEUR;
  const sa = moi ? 'Mon outre' : 'Son outre';
  if (b.outre !== undefined) return [
    { id: 'outre', nom: sa, bouton: '', sorte: 'etat', avancement: b.outre / v.outrePleine, court: sur(b.outre, v.outrePleine), sous: `${sur(b.outre, v.outrePleine)} gorgées`, detail: `${sa} : ${sur(b.outre, v.outrePleine)} gorgées. Une gorgée suffit pour la journée.` },
    essayer(etat, { id: 'remplir-outre', nom: 'Remplir l’outre', bouton: 'Remplir', detail: 'Au puits ou à la rive.' }, `${auFeminin(etat, id) ? 'Elle' : 'Il'} va remplir son outre.`, (e) => remplirOutre(e, id)),
  ];
  if (v.ouvrage?.pour === id) return [{ id: 'outre', nom: sa, bouton: '', sorte: 'etat', avancement: v.ouvrage.part, court: 'En train', detail: 'Ton personnage est en train de la coudre.' }];
  return [essayer(etat, { id: 'faire-outre', nom: 'Faire une outre', bouton: 'Coudre', detail: 'Une peau, trois heures : de quoi boire en route.' }, 'Ton personnage coud une outre.', (e) => faireOutre(e, id))];
}
/** Dans la fiche de quelqu'un : sa soif, et tout le reste derrière. */
export function ligneSoif(etat: EtatJeu, id: string): LigneFiche[] {
  const j = jaugeDeSoif(etat, id);
  return j ? [{ id: 'soif', nom: id === ID_JOUEUR ? 'Mon eau' : 'Son eau', bouton: 'Voir', detail: 'Sa soif, son outre, et où il boira.'.replace('il', auFeminin(etat, id) ? 'elle' : 'il'), sorte: 'proposee', vers: { soif: id }, avancement: j.part, court: j.mot }] : [];
}
/** Ce qu'il porte dehors, manteau et coiffe, et ce que l'on a en réserve pour lui. Rien tant que l'on n'en a pas cousu. */
export function ligneManteau(etat: EtatJeu, id: string): LigneFiche[] {
  const moi = id === ID_JOUEUR;
  const net = (nom: string): string => { const x = nom.replace(/^(?:Des|Un|Une) /, ''); return x.charAt(0).toUpperCase() + x.slice(1); };
  const un = (nom: string): string => nom.charAt(0).toLowerCase() + nom.slice(1);
  const part = (froid: number): string => `Le froid mord ${Math.round(froid * 100)} % de moins dehors, en plus de l’habit.`;
  return (lirePlaces(etat, id)?.places ?? []).filter((p) => p.place === 'manteau' || p.place === 'tete').flatMap((p): LigneFiche[] => [
    ...(p.porte ? [{ id: p.place, nom: net(p.porte.nom), bouton: '', sorte: 'etat' as const, court: p.place === 'tete' ? 'Sur la tête' : 'Sur le dos', detail: `${part(p.porte.froid)} Cela ne s’use pas.` }] : []),
    ...p.offres.map((o): LigneFiche => ({ id: `${p.place}:${o.objet}`, nom: net(o.nom), bouton: moi ? 'Mettre' : 'Donner', sorte: 'proposee', court: `${o.la} en réserve`, detail: part(o.froid), dit: () => `${moi ? 'Tu mets' : auFeminin(etat, id) ? 'Elle met' : 'Il met'} ${un(o.nom)}.`, ordre: (e) => mettreSurLui(e, id, o.objet) })),
  ]);
}
const pourCent = (x: number): string => `${Math.round(x * 100)} %`;
/** Son habit : celui qu'il porte, et ceux que l'on a en réserve pour lui. Rien tant que l'on n'en a pas cousu. */
export function lignesHabit(etat: EtatJeu, id: string): LigneFiche[] {
  const v = lireHabits(etat, id);
  // Sans habit, le joueur voit quand même où sa tenue le fait recevoir.
  const nu = id === ID_JOUEUR && !v?.porte ? direTenue(etat) : null;
  const tenue: LigneFiche[] = nu ? [{ id: 'habit', nom: 'Tenue de tous les jours', bouton: '', sorte: 'etat', court: 'Sur le dos', detail: `${nu} Plus haut, on attend un meilleur habit.` }] : [];
  if (!v) return tenue;
  const f = auFeminin(etat, id);
  const ou = (h: IdHabit): string => { const x = id === ID_JOUEUR ? direTenue(etat, h) : null; return x ? `${x} ` : ''; };
  const effet = (h: IdHabit): string => `${ou(h)}Le froid mord ${pourCent(HABITS[h].froid)} de moins, et le feu de la maison brûle moins de bois.${HABITS[h].estime ? ' On t’en estime davantage.' : ''}`;
  const nom = (h: IdHabit): string => { const x = HABITS[h].un.replace(/^(?:des|un) /, ''); return x.charAt(0).toUpperCase() + x.slice(1); };
  return [
    ...tenue,
    ...(v.porte ? [{ id: 'habit', nom: nom(v.porte), bouton: '', sorte: 'etat' as const, court: 'Sur le dos', detail: `${effet(v.porte)} Cela ne s’use pas.` }] : []),
    ...v.offres.map(({ habit, la }): LigneFiche => ({
      id: `habit:${habit}`, nom: nom(habit), bouton: id === ID_JOUEUR ? 'Mettre' : 'Donner', sorte: 'proposee', court: `${la} en réserve`, detail: `${effet(habit)}${v.porte ? ' L’habit d’avant retourne en réserve.' : ''}`,
      dit: () => (id === ID_JOUEUR ? `Tu mets ${HABITS[habit].un}.` : `${f ? 'Elle' : 'Il'} met ${HABITS[habit].un}.`), ordre: (e) => mettreSurLui(e, id, habit),
    })),
  ];
}
/** L'eau de quelqu'un. Pour le joueur, aussi de quoi en garder chez soi. */
export function ficheSoif(etat: EtatJeu, id: string): Fiche | null {
  const v = lireSoif(etat);
  const b = v?.gens.find((x) => x.id === id);
  if (!v || !b) return null;
  const moi = id === ID_JOUEUR;
  const puits = !v.puits && !etat.exterieurs.some((x) => EAU.puits.includes(x.type));
  const maison = etat.maisons.some((m) => estCouverte(etat, m));
  return {
    titre: moi ? 'Mon eau' : b.nom, details: null, sansPause: true, infos: [{ texte: b.mot === 'Bien' ? 'Pas soif' : b.mot }],
    lignes: [
      ...ligneBoire(etat, id), ...lignesOutre(etat, id),
      ...(moi && !etat.meubles.some((m) => CRUCHES.includes(m.type)) ? [maison ? { id: 'faire-cruche', nom: 'Faire une cruche', bouton: 'Faire', petit: '2 argile, 1 paille', detail: 'Elle garde huit jours d’eau dans ta maison.', sorte: 'proposee' as const, dit: () => DITS.cruche, ordre: faireCruche } : { id: 'faire-cruche', nom: 'Faire une cruche', bouton: 'Faire', detail: 'Il te faut d’abord une maison couverte, pour y garder une cruche.', court: 'Sans toit', sorte: 'refusee' as const }] : []),
      ...(moi && puits ? [lignePuits(v.equipement?.pret)] : []),
    ],
  };
}
const lignePuits = (pret?: boolean): LigneFiche => ({ id: 'puits-fortune', nom: 'Creuser un puits', bouton: 'Creuser', petit: pret ? 'tout est là' : '20 pierres, 6 bûches', detail: pret ? 'Ta caravane a apporté tout ce qu’il faut.' : 'Un puits de fortune, faisable seul en deux jours et demi.', sorte: 'proposee', dit: () => DITS.puits, ordre: creuserPuitsDeFortune });

/** Une cruche, ou le tonnelet de la caravane (`caravane`) : ce qu'il y reste, et le remplir. */
export function lignesReserveDeau(etat: EtatJeu, id: string): LigneFiche[] {
  const c = lireSoif(etat)?.reserves.find((x) => x.id === id);
  if (!c) return [];
  const tonnelet = id === 'caravane';
  const cle = `d:soif/cruche/${id}`;
  // « Il est déjà plein » : un tonnelet, pas une cruche.
  const accorde = (l: LigneFiche): LigneFiche => (tonnelet && l.court === 'Pleine' ? { ...l, court: 'Plein', detail: 'Il est déjà plein.' } : l);
  const remplir = { id: 'remplir-eau', nom: tonnelet ? 'Remplir le tonnelet' : 'Remplir la cruche', bouton: 'Remplir', detail: 'Il va à l’eau, puis il revient la verser.' };
  return [
    { id: 'reste-eau', nom: tonnelet ? 'Le tonnelet d’eau' : 'Eau à boire', bouton: '', sorte: 'etat', avancement: c.gorgees / c.plein, court: sur(c.gorgees, c.plein), sous: `${sur(c.gorgees, c.plein)} gorgées`, detail: `Il reste ${entier(c.gorgees)} gorgée${entier(c.gorgees) > 1 ? 's' : ''} sur ${c.plein}. Une gorgée suffit à une personne pour la journée.` },
    etat.simulation!.personnes.find((p) => p.id === ID_JOUEUR)?.ordres.some((o) => o.cle === cle) ? { ...remplir, bouton: 'Arrêter', sorte: 'demandee', detail: 'Il s’en charge.', ordre: (e) => annulerOrdres(e, ID_JOUEUR) }
      : { ...accorde(essayer(etat, remplir, 'Ton personnage va chercher de l’eau.', (e) => remplirCruche(e, id))), ...(c.enRoute && { petit: 'quelqu’un est en route' }) },
  ];
}
/** La cruche posée chez soi. */
export function ficheCruche(etat: EtatJeu, id: string, nom: string): Fiche | null {
  const v = lireSoif(etat);
  const lignes = lignesReserveDeau(etat, id);
  return v && lignes.length ? { titre: nom, infos: [{ texte: 'En tout, de l’eau pour', etat: joursDits(v.jours) }], lignes } : null;
}
/** L'équipement du puits et le tonnelet, dans la caravane. */
export function infosEauCaravane(etat: EtatJeu): InfoFiche[] {
  const v = lireSoif(etat);
  const t = v?.reserves.find((x) => x.id === 'caravane');
  const q = v?.equipement;
  return [
    ...(t ? [{ texte: 'Tonnelet d’eau', etat: `${sur(t.gorgees, t.plein)} gorgées` }] : []),
    ...(q ? [{ texte: q.objets.map((o) => o.nom).join(' et ').replace(/ et (.)/, (_, c: string) => ` et ${c.toLowerCase()}`), etat: 'Pour un puits' }] : []),
  ];
}
export const lignesPuitsCaravane = (etat: EtatJeu): LigneFiche[] => { const v = lireSoif(etat); return v?.equipement && !v.puits ? [lignePuits(v.equipement.pret)] : []; };
/** Au puits, à la fontaine : boire, remplir son outre, arroser le champ qui a le plus soif. */
export function lignesAuPuits(etat: EtatJeu, type: string): LigneFiche[] {
  if (!etat.simulation?.soif || !EAU.puits.includes(type)) return [];
  const c = champs(etat).filter((x) => (x.soif ?? 0) > 0.15).sort((a, b) => (b.soif ?? 0) - (a.soif ?? 0))[0];
  const arroser = c && proposer(etat, { id: 'arroser', nom: 'Arroser un champ', bouton: 'Arroser', detail: `Le champ ${deLa(c.nom)}.` }, { genre: 'arroser', parcelleId: c.id });
  return [...ligneBoire(etat, ID_JOUEUR, 'Boire'), ...lignesOutre(etat, ID_JOUEUR).filter((l) => l.id === 'remplir-outre'), ...(arroser && arroser.sorte !== 'refusee' ? [arroser] : [])];
}

type Remede = NonNullable<Alerte['remede']>;
const DITS: Readonly<Record<Remede['genre'], string>> = { rentrer: 'Il rentre manger.', passer_le_gue: 'C’est dit : rentrer avant l’hiver.', boire: 'C’est dit : boire d’abord.', puits: 'Le puits de fortune est tracé, tout près de chez toi.', annuler_puits: 'Le puits est annulé.', cruche: 'La cruche est commandée : ton personnage va la faire.', outre: 'Ton personnage coud une outre.' };
/** Ce que fait le bouton d'une alerte de la soif, ou de qui a faim loin de chez lui. */
export function remedier(etat: EtatJeu, r: Remede): Rendu {
  switch (r.genre) {
    case 'rentrer': return ordonner(etat, ID_JOUEUR, { genre: 'manger' });
    case 'boire': return boireMaintenant(etat, r.personneId ?? ID_JOUEUR);
    case 'passer_le_gue': return rentrerParLeGue(etat, r.personneId ?? ID_JOUEUR);
    case 'puits': return creuserPuitsDeFortune(etat);
    case 'annuler_puits': return annulerPuits(etat);
    case 'cruche': return faireCruche(etat);
    case 'outre': return faireOutre(etat, r.personneId ?? ID_JOUEUR);
  }
}
export const ditRemede = (r: Remede): string => DITS[r.genre];
const GRAVITE = { grave: 0, attention: 1, info: 2 } as const;
/** Chaque alerte de la soif avec son bouton, la plus grave d'abord. Sans remède, « Voir » mène à l'eau. */
export function offresSoif(etat: EtatJeu): Offre[] {
  return [...alertesDeSoif(etat)].sort((a, b) => GRAVITE[a.niveau] - GRAVITE[b.niveau]).flatMap((a): Offre[] => {
    const { remede } = a;
    const commun = { cle: a.id, texte: a.phrase, soif: true as const, ...(a.ou && { ou: a.ou }), ...(a.id === 'eau_absente' && a.niveau === 'info' && { patiente: true as const }) };
    if (remede) return [{ ...commun, bouton: remede.nom, dit: DITS[remede.genre], ordre: (e) => remedier(e, remede), ...(remede.genre === 'annuler_puits' && { refus: 'Laisser faire' }) }];
    return a.id === 'soif_nouvelle' && a.ou ? [{ ...commun, bouton: 'Voir l’eau', refus: 'Compris' }] : [];
  });
}

// ───────────────────────────── Ce que l'on propose d'un toucher ─────────────────────────────

/** Une annonce avec son bouton. Sans `ordre`, « Voir » mène à l'endroit. */
export interface Offre {
  cle: string;
  texte: string;
  bouton: string;
  ordre?(etat: EtatJeu): ReturnType<typeof ordonner>;
  dit?: string;
  /** Rien ne presse : elle laisse un nouveau venu bâtir d'abord sa maison. */
  patiente?: true;
  /** On le montre, grisé : la phrase dit ce qui manque. */
  impossible?: true;
  ou?: { x: number; y: number };
  /** Une annonce de la soif : une lettre passe toujours avant elle. */
  soif?: true;
  /** Le mot de l'autre bouton ; sinon « Plus tard ». */
  refus?: string;
}
/** Il fait sec et un champ a soif ; des vivres s'abîment par terre. */
export function offresVivres(etat: EtatJeu): Offre[] {
  const s = secheresse(etat);
  const liste: Offre[] = offresSoif(etat);
  if (s?.enCours && s.champs.length) {
    const c = s.champs.find((x) => x.eau && ordonner(etat, ID_JOUEUR, { genre: 'arroser', parcelleId: x.parcelleId }).ok);
    const deja = etat.simulation?.personnes.find((p) => p.id === ID_JOUEUR)?.ordres.some((o) => o.cle?.startsWith('w:') && arbreDeLaCle(o.cle) === undefined);
    if (c && !deja) liste.push({ cle: 'secheresse', texte: s.phrase, bouton: 'Arroser', dit: 'Ton personnage va arroser.', ordre: (e) => ordonner(e, ID_JOUEUR, { genre: 'arroser', parcelleId: c.parcelleId }) });
  }
  return liste;
}
