import type { Gibier } from '../../carte/gibier';
import { quantiteEnClair } from '../../economie';
import type { IdRessource } from '../../donnees/ressources';
import type { EtatJeu } from '../contrat';
import type { Demande } from '../../simulation';
import { CHASSE_BRANCHEE } from './ajouts';
import type { Fiche, LigneFiche } from './fiches';
import type { NomIcone } from './icones';
import { type IdEquipement, type OffreDeChasse, type VueGibier, CHIEN, EQUIPEMENTS_CHASSE, FICHES_GIBIER, ID_JOUEUR, annulerOrdres, commanderEquipement, lireChasse, lireGibier, ordonner } from './lectures';

/** Les bêtes sauvages et le chien de chasse dans les petits menus d'Agir. Tout vient des règles (`lireGibier`) ; le risque se dit toujours avant de partir. Sans élément de page. */

const majuscule = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);
const SUR = [[1, 1], [9, 10], [4, 5], [3, 4], [2, 3], [1, 2], [2, 5], [1, 3], [3, 10], [1, 4], [1, 5], [1, 6], [1, 8], [1, 10], [1, 15], [1, 20]] as const;
/** 0,34 → « 1 sur 3 ». */
export function surCombien(x: number): string {
  if (x >= 0.96) return 'presque sûr';
  const [a, b] = SUR.reduce((m, q) => (Math.abs(q[0] / q[1] - x) < Math.abs(m[0] / m[1] - x) ? q : m));
  return `${a}\u00a0sur\u00a0${b}`;
}
/** « 1 chance sur 3 ». */
const chances = (x: number): string => { const t = surCombien(x); const [a] = t.split('\u00a0'); return x >= 0.96 ? t : t.replace(a!, `${a} chance${Number(a) > 1 ? 's' : ''}`); };
/** « 3 h », « 1 h 30 ». */
const duree = (h: number): string => `${Math.floor(h)}\u00a0h${h % 1 ? `\u00a0${Math.round((h % 1) * 60)}` : ''}`;
const A = ['', 'seul', 'à deux', 'à trois'] as const;
export const ICONE_EQUIPEMENT: Readonly<Record<IdEquipement, NomIcone>> = { fronde: 'fronde', filet: 'filet', arc: 'arc', arc_long: 'arc', pointes: 'fleche_fer', affut: 'foin', epieu: 'epieu', epieu_acier: 'epieu', cor: 'cor' };

/** Ce que l'on sait de cette bête en la regardant. */
const HABITUDES: Readonly<Record<Gibier, string>> = {
  lapin: 'Il ne s’éloigne pas de son terrier. Un collet le prend aussi bien qu’une flèche.', lievre: 'Plus grand et plus vif que le lapin, il vit au milieu des champs.',
  oiseau: 'Il se pose par bandes dans l’herbe. Un filet en prend mieux qu’une pierre.', perdrix: 'Elle piète dans l’herbe et ne s’envole que si on l’approche.',
  faisan: 'Il vit au bord des bois. Le coq a une longue queue et le cou vert.', canard: 'Il reste sur l’eau ou tout près. On l’attend sur la rive.', renard: 'Il rôde seul, à l’aube et au soir. Sa fourrure vaut cher.',
  chevreuil: 'Il se reconnaît à sa croupe blanche. Il faut l’attendre, caché dans un affût. Il est à tous.', biche: 'Elle vit en harde dans la forêt. C’est du gibier de noble.', cerf: 'Le maître de la forêt, avec ses grands bois. C’est du gibier de noble.',
  sanglier: 'Blessé, il charge. On ne l’affronte qu’à l’épieu, et mieux à plusieurs.', loup: 'Il vit loin des maisons et ne s’en approche jamais.', ours: 'Très rare, au pied des montagnes. C’est la bête la plus dangereuse.',
};
/** Petite scène de la fiche : ce que chaque prise donne. */
export const ceQueDonne = (g: Gibier): string => Object.entries(FICHES_GIBIER[g].donne).map(([r, q]) => (q! < 1 ? { viande: 'un peu de viande', peaux: 'un bout de peau', plumes: 'quelques plumes' }[r] ?? quantiteEnClair(r as IdRessource, q!) : quantiteEnClair(r as IdRessource, q!))).join(', ');

const refus = (r: { ok: boolean; raison?: string }): string => (r.ok ? '' : (r.raison ?? ''));
/** Faire ce qui manque : son personnage s'y met, ou un homme du métier. */
function ligneFaire(etat: EtatJeu, type: IdEquipement, groupe: string): LigneFiche {
  const f = EQUIPEMENTS_CHASSE[type];
  const demande: Demande = { genre: 'equiper', type, ...(type === 'affut' && { groupe }) };
  const faire = (e: EtatJeu) => (type === 'affut' ? ordonner(e, ID_JOUEUR, demande) : commanderEquipement(e, type));
  const raison = refus(faire(etat));
  const l = { id: `gibier-faire-${type}`, nom: type === 'affut' ? 'Bâtir un affût' : `Faire ${f.un}`, bouton: 'Faire', demande };
  return raison ? { ...l, sorte: 'refusee', court: /niveau (\d+)/.test(raison) ? `Niv.\u00a0${/niveau (\d+)/.exec(raison)![1]}` : /déjà demandé/.test(raison) ? 'Demandé' : /manque/.test(raison) ? 'Il manque' : /faut un (\w+) pour/.test(raison) ? `Un\u00a0${/faut un (\w+) pour/.exec(raison)![1]}` : 'Pas possible', detail: raison }
    : { ...l, sorte: 'proposee', court: `${f.heures}\u00a0h`, sous: `${f.heures}\u00a0h d’ouvrage`, detail: `${f.sert} ${f.heures} h d’ouvrage.`, ordre: faire };
}
function ligneOffre(o: OffreDeChasse, v: VueGibier): LigneFiche {
  const plusieurs = !!FICHES_GIBIER[v.gibier].danger;
  const demande: Demande = { genre: 'chasser', groupe: v.id, moyen: o.moyen, ...(o.gens > 1 && { gens: o.gens }) };
  const l = { id: `gibier-${o.moyen}-${o.gens}`, nom: `${o.nom}${plusieurs ? `, ${A[o.gens]}` : ''}`, bouton: 'Chasser', demande, ...(plusieurs && { petit: `Blessure : ${surCombien(o.risque)}` }) };
  if (!o.possible) return { ...l, sorte: 'refusee', court: /portée|compagnon/.test(o.raison!) ? 'Seul ici' : /noir/.test(o.raison!) ? 'À l’aube' : /blessé/.test(o.raison!) ? 'Blessé' : 'Pas possible', detail: o.raison! };
  return { ...l, sorte: 'proposee', court: surCombien(o.chance), sous: `${majuscule(chances(o.chance))}, ${duree(o.heures)}${plusieurs ? `, blessure\u00a0:\u00a0${surCombien(o.risque)}` : ''}`, detail: `${majuscule(chances(o.chance))} d’en avoir une, en ${duree(o.heures)}.${plusieurs ? ` Risque d’être blessé : ${surCombien(o.risque)}.` : ''}`, ordre: (e) => ordonner(e, ID_JOUEUR, demande) };
}
/** La fiche d'un groupe de bêtes sauvages ; null si elles ne sont plus là. */
export function ficheGibier(etat: EtatJeu, id: string): Fiche | null {
  const v = CHASSE_BRANCHEE ? lireGibier(etat, id) : null;
  if (!v || !v.nombre) return null;
  const f = FICHES_GIBIER[v.gibier];
  const observer: LigneFiche = { id: 'gibier-observer', nom: 'Observer', bouton: 'Observer', sorte: 'etat', detail: `${HABITUDES[v.gibier]} Une prise donne ${ceQueDonne(v.gibier)}.` };
  const titre = `${v.nombre > 1 ? `${v.nombre} ` : ''}${v.nombre > 1 ? f.noms : majuscule(f.nom)}`;
  const base = { titre, details: null as null };
  const lignes = v.offres.filter((o) => !o.aFaire).map((o) => ligneOffre(o, v));
  // Une arme en main suffit : le menu ne parle pas des autres, la page Chasse les montre toutes.
  const faire = [...new Set(lignes.length ? [] : v.offres.flatMap((o) => o.aFaire ?? []))].map((t) => ligneFaire(etat, t, id));
  if (v.sortie) return { ...base, avance: { texte: 'À l’affût', part: v.sortie.part }, lignes: [{ id: 'gibier-arreter', nom: `Chasser ${f.les}`, bouton: 'Arrêter', sorte: 'demandee', detail: 'Il guette le bon moment.', avancement: v.sortie.part, ordre: (e) => annulerOrdres(e, ID_JOUEUR) }, observer] };
  if (v.titre) return { ...base, lignes: [{ id: 'gibier-titre', nom: 'Il faut un titre', bouton: '', sorte: 'refusee', court: 'Écuyer', detail: v.raison! }, observer] };
  // Hors saison, ou devenu rare : une seule ligne le dit, et l'on peut quand même préparer son arme.
  if (v.raison) return { ...base, lignes: [{ id: 'gibier-attendre', nom: 'Chasser', bouton: 'Chasser', sorte: 'refusee', court: /rares/.test(v.raison) ? `Dans ${/dans (\d+)/.exec(v.raison)?.[1] ?? 'peu de'}\u00a0j` : 'Hors saison', detail: v.raison }, ...faire, observer] };
  const aube = !v.aube && lignes.some((l) => l.sorte === 'proposee');
  return { ...base, ...((aube || v.chien) && { resume: [aube && 'Plus de chances à l’aube et au soir', v.chien && 'Ton chien t’aide'].filter(Boolean).join(' · ') }), lignes: [...lignes, ...faire, observer] };
}

/** « Dresser », sur un chien posé chez soi. */
export function lignesChien(etat: EtatJeu, meuble: { id: string; type: string }): LigneFiche[] {
  const v = CHASSE_BRANCHEE && meuble.type === 'chien' ? lireChasse(etat) : null;
  if (!v) return [];
  const c = v.chien;
  const l = { id: 'chien-dresser', nom: 'Dresser pour la chasse', bouton: 'Dresser' };
  if ('seances' in c && c.id === meuble.id && c.dresse) return [{ ...l, id: 'chien-dresse', nom: 'Chien de chasse', sorte: 'etat', court: 'Dressé', detail: 'Il est dressé : il lève le lièvre, le faisan et le renard, et tu as plus de chances.' }];
  if ('seances' in c && c.id !== meuble.id) return [];
  const demande: Demande = { genre: 'dresser', chien: meuble.id };
  const fait = 'seances' in c ? c.seances : 0;
  const r = ordonner(etat, ID_JOUEUR, demande);
  const court = `${fait}/${CHIEN.seances}`;
  return [r.ok ? { ...l, demande, sorte: 'proposee', court, sous: `${fait} leçon${fait > 1 ? 's' : ''} sur ${CHIEN.seances}, une demi-heure`, detail: `Une demi-heure par jour, ${CHIEN.seances} jours. Il a fait ${fait} leçon${fait > 1 ? 's' : ''}.`, ordre: (e) => ordonner(e, ID_JOUEUR, demande) } : { ...l, demande, sorte: 'refusee', court: fait ? court : /niveau/.test(r.raison) ? 'Plus tard' : 'Pas possible', detail: r.raison }];
}

/** Une ligne de sa file : « Chasser les perdrix ». */
export function travailDeChasse(etat: EtatJeu, quoi: string | undefined, reste: string | undefined): { icone: NomIcone; nom: string; donne?: IdRessource; ou?: { x: number; y: number } } {
  const c = etat.simulation?.chasse;
  if (quoi === 'sortie') { const x = c?.sorties.find((q) => q.id === reste); return { icone: 'arc', nom: x ? `Chasser ${FICHES_GIBIER[x.gibier].les}` : 'Chasser', ...(x && { ou: { x: x.x, y: x.y } }) }; }
  if (quoi === 'facon') { const x = c?.facons.find((q) => q.id === reste); return { icone: x ? ICONE_EQUIPEMENT[x.type] : 'marteau', nom: x ? `Faire ${EQUIPEMENTS_CHASSE[x.type].un}` : 'Faire un équipement', ...(x?.ou && { ou: x.ou }) }; }
  return { icone: 'sabot', nom: 'Dresser le chien' };
}
