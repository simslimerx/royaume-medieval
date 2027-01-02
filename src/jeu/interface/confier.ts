import { EQUIPEMENTS } from '../../simulation/donnees/attelage';
import type { EtatJeu } from '../contrat';
import type { Fiche, LigneFiche } from './fiches';
import { auFeminin } from './vivres';
import { attelage, confieDe, confier, detenteur, fabriquerEquipement, reprendre } from './lectures';

/**
 * Ce qu'un transporteur mène : sa brouette, qu'il prend de lui-même, et la bête ou la charrette que le joueur lui CONFIE. Sans ce geste, il n'y
 * touche pas. Rien n'est décidé ici : tout vient de `src/simulation/attelage.ts`.
 */
const porteurs = (etat: EtatJeu) => (etat.simulation?.personnes ?? []).filter((p) => p.statut === 'solde' && (p.vocation === 'transporteur' || p.vocation === 'charretier'));
/** « Grisou et la charrette », « une brouette », « rien : il va à pied ». */
function resume(etat: EtatJeu, id: string): string {
  const p = etat.simulation?.personnes.find((x) => x.id === id);
  const a = attelage(etat);
  const la = p && confieDe(p);
  const bete = a?.betes.find((b) => b.id === la?.bete)?.nom;
  if (bete) return la!.charrette !== undefined ? `${bete} et la charrette` : bete;
  if (p?.vocation === 'transporteur' && a?.brouettes.length) return 'une brouette';
  return p?.vocation === 'transporteur' ? 'à pied' : 'rien de confié';
}
/** Dans la fiche de quelqu'un : une ligne, qui ouvre la sienne. */
export function lignesConfier(etat: EtatJeu, id: string): LigneFiche[] {
  if (!attelage(etat) || !porteurs(etat).some((p) => p.id === id)) return [];
  return [{ id: 'confier', nom: 'Avec quoi porter', bouton: 'Choisir', petit: resume(etat, id), detail: 'Une brouette, une bête ou une charrette.', sorte: 'proposee', vers: { confier: id } }];
}
function ligneBrouette(etat: EtatJeu): LigneFiche {
  const a = attelage(etat)!;
  const n = a.brouettes.length;
  const l = { id: 'brouette', nom: n ? 'Fabriquer une autre brouette' : 'Fabriquer une brouette', bouton: 'Fabriquer' };
  if (a.brouetteEnCours !== undefined) return { ...l, nom: 'La brouette', bouton: '', sorte: 'etat', detail: 'Elle se fabrique.', avancement: a.brouetteEnCours, court: `${Math.round(a.brouetteEnCours * 100)} %` };
  const r = fabriquerEquipement(etat, 'brouette');
  const { planches, bois } = EQUIPEMENTS.brouette.materiaux;
  return r.ok ? { ...l, sorte: 'proposee', petit: `${planches} planches, ${bois} bûches`, detail: 'Une demi-journée d’ouvrage. Il porte trois fois plus.', dit: () => 'La brouette est commandée.', ordre: (e) => fabriquerEquipement(e, 'brouette') }
    : { ...l, sorte: 'refusee', detail: r.raison, court: /planches/.test(r.raison) ? 'Il manque' : 'Déjà en cours' };
}
/** Sa fiche : ce qu'il a, ce qu'on peut lui confier, ce qu'on peut lui reprendre. */
export function ficheConfier(etat: EtatJeu, id: string): Fiche | null {
  const a = attelage(etat);
  const p = porteurs(etat).find((x) => x.id === id);
  if (!a || !p) return null;
  const f = auFeminin(etat, id);
  const [il, lui] = [f ? 'Elle' : 'Il', p.nom];
  const la = confieDe(p);
  const lignes: LigneFiche[] = [];
  if (p.vocation === 'transporteur') lignes.push(ligneBrouette(etat));
  for (const b of a.betes) {
    const autre = detenteur(etat.simulation!, b.id);
    const espece = b.espece === 'cheval' ? 'ton cheval' : 'ton âne';
    const l = { id: `confier-${b.id}`, nom: `Lui confier ${b.nom}`, bouton: 'Confier' };
    lignes.push(la?.bete === b.id ? { id: `reprendre-${b.id}`, nom: `Reprendre ${b.nom}`, bouton: 'Reprendre', petit: 'confié', detail: la.charrette !== undefined ? 'La charrette aussi : sans bête, elle ne roule pas.' : `${il} n’y touchera plus.`, sorte: 'proposee', dit: () => `Tu reprends ${b.nom}.`, ordre: (e) => reprendre(e, id, 'bete') }
      : autre ? { ...l, sorte: 'refusee', detail: `${b.nom} est confié à ${autre.nom} : reprends-le d’abord.`, court: `À ${autre.nom}` }
      : { ...l, sorte: 'proposee', petit: espece, detail: `${lui} s’en servira de ${f ? 'elle' : 'lui'}-même. Personne d’autre.`, dit: () => `${b.nom} est confié à ${lui}.`, ordre: (e) => confier(e, id, { bete: b.id }) });
  }
  // Toutes celles que l'on a, même celle qui porte encore la caravane et que la carte dessine avec elle : la raison se lit ici.
  const charrettes = etat.simulation!.attelage!.charrettes;
  charrettes.forEach((c, i) => {
    const autre = detenteur(etat.simulation!, c.id);
    const nom = charrettes.length > 1 ? `la charrette ${i + 1}` : 'la charrette';
    const l = { id: `confier-${c.id}`, nom: `Lui confier ${nom}`, bouton: 'Confier' };
    if (la?.charrette === c.id) return void lignes.push({ id: `reprendre-${c.id}`, nom: `Reprendre ${nom}`, bouton: 'Reprendre', petit: 'confiée', detail: `${il} n’y touchera plus.`, sorte: 'proposee', dit: () => `Tu reprends ${nom}.`, ordre: (e) => reprendre(e, id, 'charrette') });
    if (autre) return void lignes.push({ ...l, sorte: 'refusee', detail: `Elle est confiée à ${autre.nom} : reprends-la d’abord.`, court: `À ${autre.nom}` });
    const r = confier(etat, id, { charrette: c.id });
    const avec = r.ok && !la ? a.betes.find((b) => b.id === confieDe(r.etat.simulation!.personnes.find((x) => x.id === id)!)?.bete)?.nom : undefined;
    lignes.push(r.ok ? { ...l, sorte: 'proposee', ...(avec && { petit: `avec ${avec}` }), detail: `${lui} l’attellera pour les gros transports${avec ? `. ${avec} lui est confié aussi` : ''}.`, dit: () => `La charrette est confiée à ${lui}.`, ordre: (e) => confier(e, id, { charrette: c.id }) }
      : { ...l, sorte: 'refusee', detail: r.raison, court: /bête/.test(r.raison) ? 'Sans bête' : 'Pas encore' });
  });
  return { titre: lui, details: null, sansPause: true, lignes, infos: [{ texte: la ? `${resume(etat, id)}.` : 'Rien ne lui est confié.' }] };
}
/** Dans la fiche d'une bête ou d'une charrette : à qui elle est confiée, ou à qui la confier. */
export function lignesDetenteur(etat: EtatJeu, quoi: { bete: string } | { charrette: string }): LigneFiche[] {
  const id = 'bete' in quoi ? quoi.bete : quoi.charrette;
  const q = etat.simulation && detenteur(etat.simulation, id);
  if (q) return [{ id: 'reprendre', nom: `Reprendre à ${q.nom}`, bouton: 'Reprendre', petit: 'bete' in quoi ? 'confié' : 'confiée', detail: `${q.nom} est seul à s’en servir.`, sorte: 'proposee', ordre: (e) => reprendre(e, q.id, 'bete' in quoi ? 'bete' : 'charrette') }];
  // Un ou deux porteurs : on choisit d'ici. Davantage : dans la fiche de chacun.
  const l = porteurs(etat);
  return l.length > 2 ? [] : l.filter((p) => confier(etat, p.id, quoi).ok).map((p): LigneFiche => ({ id: `confier-${p.id}`, nom: `Confier à ${p.nom}`, bouton: 'Confier', detail: `${p.nom} s’en servira de lui-même. Personne d’autre.`, sorte: 'proposee', ordre: (e) => confier(e, p.id, quoi) }));
}
