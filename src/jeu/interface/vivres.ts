import type { Saison } from '../../carte/contrat';
import type { EtatJeu } from '../contrat';
import { type Fiche, type LigneFiche, proposer } from './fiches';
import { ID_JOUEUR, type IdCulture, champs, cuisineDuJour, cultures, derniereCulture, fournee, gens, imposerPlat, nommerCuisinier, ordonner, recettes, repasDe, secheresse, seGate } from './lectures';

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
  const enValeur = champ ? (champ.ensuite ?? champ.espece) : derniereCulture(etat);
  return {
    titre: champ ? 'Que mettre ici ?' : 'Que semer ?',
    infos: liste.map((c) => ({ texte: `${c.nom}. ${c.quand}. ${c.plusTard ?? c.phrase}` })),
    lignes: liste.map((c): LigneFiche => ({
      id: `semer-${c.id}`, nom: c.nom, bouton: 'Semer', detail: c.refus ?? c.plusTard ?? c.phrase, sorte: c.refus ? 'refusee' : 'proposee', geste: 'semer', culture: c.id,
      ...(c.id === enValeur && { choisie: true as const }), ...(c.plusTard && { pale: true as const }), ...(!c.plusTard && !c.refus && { saisons: c.semis }), ...(c.conseillee && { petit: 'conseillé' }),
      court: c.refus ? 'Tisserand' : c.plusTard ? 'À plusieurs' : c.maintenant ? `${c.jours} j` : `Dans ${c.attente} j`,
    })),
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
    { id: 'cuisinier', nom: 'Qui cuisine ?', bouton: 'Choisir', detail: 'Nommer quelqu’un à la cuisine.', sorte: 'proposee', vers: { cuisine: 'qui' }, petit: cuisinier?.nom ?? 'personne : chacun pour soi' },
  ];
}
/** Avec un cuisinier, le plat est imposé jusqu'à nouvel ordre ; seul, on le fait soi-même tout de suite. */
export function fichePlat(etat: EtatJeu): Fiche | null {
  const c = cuisineDuJour(etat);
  if (!c) return null;
  const chef = c.cuisiniers[0];
  const plats = recettes(etat, chef?.personneId, true);
  return {
    titre: 'Plat du jour',
    infos: plats.map((r) => ({ texte: `${r.nom} : ${r.ingredients.join(', ')}${r.feu ? `, avec ${r.feu}` : ''}`, ...(r.atouts[0] && { etat: r.atouts.join(', '), ton: 'bon' as const }) })),
    lignes: [
      ...(chef ? [{ id: 'plat-libre', nom: `Au choix de ${chef.nom}`, bouton: 'Laisser', detail: 'Le meilleur plat possible, en variant.', sorte: 'proposee' as const, ...(!c.impose && { choisie: true as const }), ordre: (e: EtatJeu) => imposerPlat(e, null) }] : []),
      ...plats.map((r): LigneFiche => {
        const commun = { id: `plat-${r.id}`, nom: r.nom, bouton: 'Choisir', detail: r.raison ?? (r.atouts.length ? `${r.atouts.join(', ')}.` : 'Il réchauffe et nourrit.'), ...(c.impose?.recette === r.id && { choisie: true as const }) };
        // Un cuisinier garde la consigne même s'il manque de quoi : il fait autre chose en attendant.
        if (chef) return { ...commun, sorte: 'proposee', ...(!r.possible && { pale: true as const }), ...(r.possible ? { petit: r.atouts[0]?.toLowerCase() ?? 'possible' } : { court: r.plusTard ? 'Plus tard' : 'Il manque' }), ordre: (e) => imposerPlat(e, r.id) };
        return r.possible ? { ...commun, sorte: 'proposee', petit: r.atouts[0]?.toLowerCase() ?? 'possible', ordre: (e) => ordonner(e, ID_JOUEUR, { genre: 'cuisiner', recette: r.id, tous: true }) } : { ...commun, sorte: 'refusee', court: r.plusTard ? 'Plus tard' : 'Il manque' };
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
        return { id: `chef-${g.id}`, nom: g.nom, bouton: 'Nommer', detail: 'Il fait à manger pour tous, sans qu’on le lui demande.', sorte: 'proposee', ...(chef && { choisie: true as const, avancement: chef.habilete }), court: chef ? 'En cuisine' : '', ordre: (e) => nommerSeul(e, g.id) };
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

// ───────────────────────────── Ce que l'on propose d'un toucher ─────────────────────────────

/** Une annonce avec son bouton. Sans `ordre`, « Voir » mène à l'endroit. */
export interface Offre {
  cle: string;
  texte: string;
  bouton: string;
  ordre?(etat: EtatJeu): ReturnType<typeof ordonner>;
  dit?: string;
  /** On le montre, grisé : la phrase dit ce qui manque. */
  impossible?: true;
  ou?: { x: number; y: number };
}
/** Il fait sec et un champ a soif ; des vivres s'abîment par terre. */
export function offresVivres(etat: EtatJeu): Offre[] {
  const s = secheresse(etat);
  const liste: Offre[] = [];
  if (s?.enCours && s.champs.length) {
    const c = s.champs.find((x) => x.eau && ordonner(etat, ID_JOUEUR, { genre: 'arroser', parcelleId: x.parcelleId }).ok);
    const deja = etat.simulation?.personnes.find((p) => p.id === ID_JOUEUR)?.ordres.some((o) => o.cle?.startsWith('w:'));
    if (c && !deja) liste.push({ cle: 'secheresse', texte: s.phrase, bouton: 'Arroser', dit: 'Ton personnage va arroser.', ordre: (e) => ordonner(e, ID_JOUEUR, { genre: 'arroser', parcelleId: c.parcelleId }) });
  }
  return liste;
}
