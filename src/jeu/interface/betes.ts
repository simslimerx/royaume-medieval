import { demandeUnLit } from './lits';
import { type IdRessource, RESSOURCES } from '../../donnees/ressources';
import { nombre, quantiteEnClair } from '../../economie';
import type { Vec } from '../../rendu/contrat';
import type { EtatJeu } from '../contrat';
import { lignesDetenteur } from './confier';
import { type Fiche, type LigneFiche, proposer } from './fiches';
import { type VueCharrette, ID_JOUEUR, attelage, demandesBete, fabriquerEquipement, ordonner, placerPiquet, reglerAttelage } from './lectures';

/** L'âne, le cheval et les charrettes, dans les petits menus. La charrette ne roule que sur ordre, ou confiée (`confier.ts`). */
const PRES = { bete: 1, charrette: 1.5 };
export function beteSous(etat: EtatJeu, p: Vec): { beteId: string } | { charretteId: string } | null {
  const a = attelage(etat);
  if (!a) return null;
  const d = (q: Vec): number => Math.hypot(q.x - p.x, q.y - p.y);
  const b = a.betes.filter((x) => d(x) < PRES.bete || (x.piquet && d(x.piquet) < PRES.bete)).sort((x, y) => d(x) - d(y))[0];
  if (b) return { beteId: b.id };
  const c = a.charrettes.filter((x) => d(x) < PRES.charrette).sort((x, y) => d(x) - d(y))[0];
  return c ? { charretteId: c.id } : null;
}
export function ouEstBete(etat: EtatJeu, c: { beteId: string } | { charretteId: string }): Vec | null {
  const a = attelage(etat);
  return ('beteId' in c ? a?.betes.find((b) => b.id === c.beteId) : a?.charrettes.find((x) => x.id === c.charretteId)) ?? null;
}
const jauge = (id: string, nom: string, part: number, detail: string): LigneFiche => ({ id, nom, bouton: '', detail, sorte: 'etat', avancement: Math.max(0, Math.min(1, part)), court: `${Math.round(part * 100)} %` });

/** « Il » : un âne ou un cheval, quel que soit son nom. */
export function ficheBete(etat: EtatJeu, id: string): Fiche | null {
  const a = attelage(etat);
  const b = a?.betes.find((x) => x.id === id);
  if (!a || !b) return null;
  const lignes: LigneFiche[] = [
    ...(b.malade === undefined ? [] : [jauge('guerison', 'Malade', b.malade, 'Quatre jours d’abri et de foin le guérissent. Il ne travaille pas d’ici là.')]),
    jauge('ventre', 'Ventre', 1 - b.faim, b.faim > 0.6 ? 'Il a faim : mène-le au foin.' : 'Il a de quoi manger.'), jauge('forces', 'Forces', 1 - b.fatigue, b.fatigue > 0.6 ? 'Il est fatigué.' : 'Il est en forme.'),
    ...demandesBete(etat, id).map((d): LigneFiche => {
      const l = { id: `bete-${d.id}`, nom: d.nom, bouton: 'Demander', detail: d.raison ?? (d.id === 'attacher' ? 'Touche ensuite l’endroit.' : 'Son piquet y sera planté.') };
      return !d.possible ? { ...l, sorte: 'refusee' } : d.id === 'attacher' ? { ...l, sorte: 'proposee', geste: 'pointer' } : { ...l, sorte: 'proposee', ordre: (e) => placerPiquet(e, id, d.ou!) };
    }),
    ...lignesDetenteur(etat, { bete: id }),
    { id: 'attelage-seul', nom: a.seul ? 'Laisser les bêtes au piquet' : 'Laisser les bêtes aider', bouton: 'Changer', sous: a.seul ? 'Sans porter d’elles-mêmes' : 'Pour porter d’elles-mêmes', detail: a.seul ? 'Elles n’aideront plus d’elles-mêmes à porter.' : 'Elles aideront à porter quand on y gagne du temps.', sorte: 'proposee', ordre: (e) => reglerAttelage(e, !a.seul) },
    ...(a.araire ? [] : a.araireEnCours !== undefined ? [{ id: 'araire', nom: 'L’araire', bouton: '', detail: 'Il le fabrique.', sorte: 'etat' as const, avancement: a.araireEnCours, court: `${Math.round(a.araireEnCours * 100)} %` }]
      : [{ id: 'araire', nom: 'Fabriquer un araire', bouton: 'Fabriquer', detail: 'Six bûches, une journée : le champ labouré avec lui est prêt trois fois plus vite.', sorte: 'proposee' as const, sous: 'Six bûches, une journée', ordre: (e: EtatJeu) => fabriquerEquipement(e, 'araire') }]),
  ];
  return {
    titre: b.nom, lignes, infos: [{ texte: `${b.phrase}.` }, ...(b.refus ? [{ texte: b.refus, ton: 'manque' as const }] : []), ...b.charge.map((c) => ({ ressource: c.ressource as IdRessource, texte: quantiteEnClair(c.ressource as IdRessource, Math.round(c.quantite)) })),
      ...(b.espece === 'cheval' ? [{ texte: 'Ton personnage le monte de lui-même pour les longs trajets.' }] : []),
      ...(etat.simulation?.montagne?.puits?.length ? [{ texte: 'Dans la mine, il attend en haut des échelles.' }] : [])],
    ...(b.refus && { note: b.refus }),
  };
}

/** « Conduire », « Charger » et « Décharger » ; `ailleurs` : le joueur touche l'endroit ensuite. */
export function ficheCharrette(etat: EtatJeu, id: string): Fiche | null {
  const a = attelage(etat);
  const c = a?.charrettes.find((x) => x.id === id);
  if (!a || !c) return null;
  const ici = { x: c.x, y: c.y };
  const de = { charretteId: id };
  return {
    titre: 'Charrette', avance: { texte: 'Chargement', part: c.part },
    infos: c.charge.length ? c.charge.map((x) => ({ ressource: x.ressource as IdRessource, texte: quantiteEnClair(x.ressource as IdRessource, Math.round(x.quantite)) })) : [{ texte: 'Elle est vide. Quatre sortes de choses au plus.' }],
    ...(a.refusCharrette && { note: a.refusCharrette }),
    lignes: [
      ...c.charge.map((x): LigneFiche => ({ id: `charge-${x.ressource}`, nom: RESSOURCES[x.ressource as IdRessource].nom, bouton: '', detail: 'Bâché : cela y reste jusqu’à ce que tu fasses décharger.', sorte: 'etat', donne: x.ressource as IdRessource, sous: quantiteEnClair(x.ressource as IdRessource, Math.round(x.quantite)) })),
      { id: 'conduire', nom: 'Conduire', bouton: 'Conduire', detail: 'Touche ensuite l’endroit où la mener.', sorte: 'proposee', geste: 'pointer' },
      proposer(etat, { id: 'charger', nom: 'Charger ce qui est ici', bouton: 'Charger', detail: 'Les tas à neuf mètres à la ronde.' }, { genre: 'charger', point: ici, ...de }),
      { id: 'charger-la', nom: 'Aller charger', bouton: 'Charger', detail: 'Touche ensuite le tas, le sac ou la réserve.', sorte: 'proposee', geste: 'pointer' },
      ...lignesDetenteur(etat, { charrette: id }),
      ...(c.charge.length ? [proposer(etat, { id: 'decharger', nom: 'Tout rentrer', bouton: 'Ranger', detail: 'Chaque chose dans sa réserve.' }, { genre: 'decharger', ...de }), proposer(etat, { id: 'decharger-ici', nom: 'Décharger ici', bouton: 'Décharger', detail: 'À terre, à côté d’elle.' }, { genre: 'decharger', point: ici, ...de })] : []),
    ],
  };
}
/** La caravane vidée de sa maison devient une charrette au premier ordre ; avant, on dit pourquoi pas. */
export function ligneCaravane(etat: EtatJeu): LigneFiche[] {
  const a = attelage(etat);
  if (!a) return [];
  const l = { id: 'conduire', nom: 'Conduire', bouton: 'Conduire' };
  return [a.refusCharrette ? { ...l, sorte: 'refusee', detail: a.refusCharrette, court: 'Pas encore' } : { ...l, sorte: 'proposee', geste: 'pointer', detail: 'Touche ensuite l’endroit. Ce qu’elle garde au sec restera ici, sous sa bâche.' }];
}
/** La demande derrière « touche l'endroit ». */
export function demandePointee(id: string, c: { beteId: string } | { charretteId: string } | { sacId: string } | { caravane: true } | { personneId: string }): { texte: string; dit: string; /** On touche un lit : ils s'entourent tous. */ lits?: true; faire(etat: EtatJeu, p: Vec): ReturnType<typeof placerPiquet> } | null {
  if ('personneId' in c) return demandeUnLit(c.personneId);
  if ('beteId' in c) return { texte: 'Touche l’endroit où l’attacher.', dit: 'Son piquet est changé.', faire: (e, p) => placerPiquet(e, c.beteId, p) };
  if ('sacId' in c) return { texte: 'Touche l’endroit où poser le sac.', dit: 'Il y porte le sac.', faire: (e, p) => ordonner(e, ID_JOUEUR, { genre: 'deplacer_sac', sacId: c.sacId, point: p }) };
  const genre = id === 'conduire' ? 'conduire' as const : 'charger' as const;
  return { texte: genre === 'conduire' ? 'Touche l’endroit où conduire la charrette.' : 'Touche un tas, ton sac ou une réserve.', dit: 'Ton personnage s’en charge.', faire: (e, p) => ordonner(e, ID_JOUEUR, { genre, point: p, ...('charretteId' in c && { charretteId: c.charretteId }) }) };
}
/** Toucher le sol propose d'y mener la charrette, s'il n'y en a qu'une. */
export function ligneConduire(etat: EtatJeu, point: Vec): LigneFiche[] {
  const l: readonly VueCharrette[] = attelage(etat)?.charrettes ?? [];
  if (l.length !== 1) return [];
  const x = proposer(etat, { id: 'conduire-ici', nom: 'Y conduire la charrette', bouton: 'Conduire', detail: 'Il l’y mène et l’y laisse.' }, { genre: 'conduire', point });
  return x.sorte === 'refusee' ? [] : [x];
}
