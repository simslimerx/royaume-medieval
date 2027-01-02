import type { Alerte } from './alertes';
import { VIVRES_ABANDONNES } from './donnees/vieillir';
import { etatSelon } from './donnees/demeures';
import { changer as changerFamille, ecrire } from './familles';
import { vitIci } from './familles-compte';
import { alertesIncidents, passerIncidents } from './incidents-maison';
import { type Monde, changer, entrees, noter, remplacer } from './monde';
import { alertesRuines, gaterSousLesRuines, tomber, tomberLaissee } from './ruines';
import { conteneursDe, estNourriture } from './stocks';
import { ecrireIncidents, gardienDe, incidentsDe, passerUnJour, pertesDe, soinDe } from './vieillir';
import { partirDIci } from './village';

/** L'HORLOGE DES MAISONS (lot 5) : une fois par jour, à minuit, elles vieillissent, leurs ennuis arrivent, et celles que personne n'a tenues tombent. */
export function tenirMaisons(m: Monde): void {
  // La première fois que le pays voit ce lot : toutes ses maisons sont neuves aujourd'hui, et rien ne presse.
  if (!m.sim.demeures!.incidents) ecrireIncidents(m, incidentsDe(m));
  if (Math.floor(m.heure) !== 0) return;
  gaterSousLesRuines(m);
  for (const h of passerUnJour(m)) {
    const l = m.sim.familles?.laissees?.find((x) => x.maison?.id === h.id || x.terre.maisonId === h.id);
    if (l) ecrire(m, { laissees: m.sim.familles!.laissees!.filter((x) => x !== l) });
    // Ceux à qui on la louait s'en vont la veille : personne n'est dessous.
    const f = m.sim.familles?.familles.find((x) => x.terre?.maisonId === h.id);
    if (f && vitIci(f)) partirDIci(m, f, 'toit');
    if (!tomber(m, h)) tomberLaissee(m, h, l?.meubles.length ?? 0);
  }
  passerIncidents(m);
  gaterChezPersonne(m);
  accorderLoyers(m);
}
/** Une maison délabrée où plus personne ne dort : les vivres s'y gâtent vite, sans un mot (décision du créateur). */
function gaterChezPersonne(m: Monde): void {
  const vides = new Set(m.sim.demeures!.soins.filter((s) => etatSelon(s.usure) === 'delabree' && gardienDe(m, s.id) === 'joueur').map((s) => s.id));
  if (!vides.size) return;
  for (const f of m.etat.meubles) if (f.maisonId && vides.has(f.maisonId) && m.sim.personnes.some((p) => p.lit === f.id)) vides.delete(f.maisonId);
  for (const f of m.sim.familles?.familles ?? []) if (f.terre?.maisonId) vides.delete(f.terre.maisonId);
  const conteneurs = conteneursDe(m.etat);
  for (const s of vides.size ? [...m.sim.stocks] : []) {
    if (!vides.has(conteneurs.get(s.id)?.maisonId ?? '')) continue;
    let { contenu } = s;
    for (const [r, q] of entrees(s.contenu)) if (estNourriture(r)) {
      const p = q <= VIVRES_ABANDONNES.miettes ? q : q * VIVRES_ABANDONNES.delabree;
      contenu = changer(contenu, r, -p);
      noter(m, 'perdu', r, p);
    }
    if (contenu !== s.contenu) remplacer(m.sim.stocks, { ...s, contenu });
  }
}
/** Usée, une maison louée rapporte moins ; réparée, elle rapporte de nouveau son loyer entier. Ce que l'écran montre est ce qui est payé. */
function accorderLoyers(m: Monde): void {
  for (const f of m.sim.familles?.familles ?? []) {
    if (!f.terre?.maisonId || f.terre.vendue) continue;
    const rabais = soinDe(m.sim, f.terre.maisonId) ? pertesDe(m.sim, f.terre.maisonId).loyer : 0;
    if ((f.terre.rabais ?? 0) === rabais) continue;
    const { rabais: _r, ...terre } = f.terre;
    changerFamille(m, { ...f, terre: { ...terre, ...(rabais && { rabais }) } });
  }
}
export const alertesMaisons = (m: Monde): Alerte[] => [...alertesRuines(m), ...alertesIncidents(m)];
