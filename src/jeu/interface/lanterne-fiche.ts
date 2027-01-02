import { type Allumage, HEURES_NUIT, lireLanterne, reglerLanterne } from '../../simulation';
import type { EtatJeu } from '../contrat';
import type { Fiche, LigneFiche } from './fiches';

/** La carte d'une lanterne posée dans une maison (mise à jour des maisons) : quand elle s'allume. Dehors, elle brûle toute la nuit : rien à choisir. Sans DOM. */
const CHOIX: readonly (readonly [Allumage | 'auto', nom: string, sous: string, detail: string])[] = [
  ['auto', 'Automatique', 'Si quelqu’un est éveillé là', 'Elle s’allume quand quelqu’un est éveillé dans la pièce et qu’il y fait noir.'],
  ['nuit', 'Toute la nuit', 'Brûle plus de bougies', 'Elle reste allumée toute la nuit, même quand tout le monde dort.'],
  ['eteinte', 'Éteinte', 'Ne brûle rien', 'Elle ne s’allume jamais et garde ce qui lui reste.'],
];
export function ficheLanterne(etat: EtatJeu, id: string, nom: string): Fiche | null {
  const v = lireLanterne(etat, id);
  if (!v) return null;
  const nuits = Math.round((v.reste / HEURES_NUIT) * 10) / 10;
  const texte = v.reste <= 0 ? 'Vide : plus de bougies' : v.reste < HEURES_NUIT - 0.1 ? `Encore ${Math.max(1, Math.round(v.reste))} h` : `Encore ${nuits.toLocaleString('fr-FR')} nuit${nuits >= 2 ? 's' : ''}`;
  return {
    titre: nom, choix: true, sansPause: true, details: null, avance: { texte, part: v.reste / v.duree },
    lignes: CHOIX.map(([quand, titre, sous, detail]): LigneFiche => ({ id: `allumage-${quand}`, nom: titre, bouton: 'Choisir', detail, petit: sous, sous, sorte: 'proposee', ...(v.quand === quand && { choisie: true as const }), ordre: (e) => reglerLanterne(e, id, quand) })),
  };
}
