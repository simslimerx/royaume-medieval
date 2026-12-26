import { bouton, h } from './dom';
import { jaugesDuJoueur } from './fiches';
import { icone } from './icones';
import { insecables } from './mode';
import { iconeRoyaume } from './royaume';
import type { Vec } from '../../rendu/contrat';
import type { Session } from './session';

/**
 * Ce que l'on garde sous les yeux en se promenant : les jauges du personnage, toutes petites ; l'alerte la plus grave, tant qu'elle dure ;
 * et la lettre qui attend. Rien n'arrête le jeu.
 */
export interface Vie {
  /** Les jauges, à poser sous la bande. */
  jauges: HTMLElement;
  /** L'alerte et la lettre, à poser dans les annonces. */
  messages: HTMLElement;
  rafraichir(): void;
  /** À chaque image : relit les jauges une fois par seconde. */
  suivre(maintenant: number): void;
}

const PAUSE = 1000;

export function creerVie(s: Session, o: { alerte(): void; lettre(id: string): void; visiteur(personneId: string, ou: Vec): void }): Vie {
  const barres = h('span', 'barres-vie');
  const jauges = bouton('vie', () => {
    const la = s.fileOuverte;
    s.changerOutil('agir');
    s.montrerFile(!la);
  }, icone('moi'), barres);
  jauges.hidden = true;
  const texteAlerte = h('span', '');
  const alerte = bouton('alerte-grave', o.alerte, iconeRoyaume('alerte'), texteAlerte);
  const voirAlerte = h('b', '', 'Voir');
  alerte.append(voirAlerte);
  alerte.setAttribute('role', 'status');
  const lettre = bouton('annonce-lettre', () => { if (s.recolte.lettre) o.lettre(s.recolte.lettre); }, iconeRoyaume('lettre'), h('span', '', 'Une lettre t’attend'));
  const texteVisiteur = h('span', '');
  const visiteur = bouton('annonce-visiteur', () => { const v = s.recolte.visiteur; if (v) o.visiteur(v.personneId, v.ou); }, icone('moi'), texteVisiteur);
  visiteur.hidden = true;
  visiteur.setAttribute('aria-label', 'Quelqu’un t’attend');
  const texteTard = h('span', '');
  const semer = bouton('principal', () => s.recolte.repondreTard(true), 'Semer quand même');
  // En Regarder, on ne donne aucun ordre.
  const agir = bouton('principal', () => s.changerOutil('agir'), 'Passer en Agir');
  const tard = h('div', 'offre-tard', texteTard, semer, agir, bouton('', () => s.recolte.repondreTard(false), 'Laisser'));
  const texteOffre = h('span', '');
  const accepter = bouton('principal', () => s.recolte.repondreOffre(true), '');
  const versAgir = bouton('principal', () => s.changerOutil('agir'), 'Passer en Agir');
  const plusTard = bouton('', () => {
    if (s.recolte.pointage) {
      s.recolte.pointage = null;
      s.version++;
    } else s.recolte.repondreOffre(false);
  }, 'Plus tard');
  const offre = h('div', 'offre-tard offre-vie', texteOffre, accepter, versAgir, plusTard);
  // Un seul bandeau à la fois : les autres attendent leur tour, à une touche de là.
  let rang = 0;
  const suite = bouton('autres-annonces', () => {
    rang++;
    s.version++;
  }, 'Suivant');
  const messages = h('div', 'messages-vie', alerte, offre, tard, visiteur, lettre, suite);
  let lettreLa = false;
  let vu = '';
  let prochain = 0;
  return {
    jauges, messages,
    rafraichir() {
      const libre = s.visite && !s.ecriture && !s.main && !s.dictee.enCours;
      visiteur.hidden = !libre || !s.recolte.visiteur;
      if (s.recolte.visiteur) texteVisiteur.textContent = s.recolte.visiteur.texte;
      jauges.hidden = !libre || !s.vit;
      const { grave } = s.recolte;
      alerte.hidden = !libre || !grave;
      if (grave) texteAlerte.textContent = insecables(grave.phrase);
      alerte.classList.toggle('douce', grave?.niveau !== 'grave');
      const { aPoser } = s.recolte;
      voirAlerte.hidden = !grave?.ou && !aPoser;
      voirAlerte.textContent = aPoser?.nom ?? 'Voir';
      alerte.classList.toggle('a-faire', !!aPoser);
      tard.hidden = !libre || !s.recolte.tard;
      if (s.recolte.tard) texteTard.textContent = insecables(s.recolte.tard.phrase);
      const { pointage } = s.recolte;
      offre.hidden = !libre || !(pointage ?? s.recolte.offre);
      plusTard.textContent = pointage ? 'Annuler' : 'Plus tard';
      if (pointage) texteOffre.textContent = pointage.texte;
      else if (s.recolte.offre) [texteOffre.textContent, accepter.textContent] = [insecables(s.recolte.offre.texte), s.recolte.offre.bouton];
      accepter.disabled = !!s.recolte.offre?.impossible;
      accepter.hidden = s.outil !== 'agir' || !!pointage;
      versAgir.hidden = s.outil === 'agir';
      lettre.hidden = !libre || !s.recolte.lettre;
      semer.hidden = s.outil !== 'agir';
      agir.hidden = s.outil === 'agir';
      // On attend un toucher sur la carte : rien d'autre ne parle. Sinon le grave d'abord. Un foyer à poser se rappelle pendant des jours : il ne cache jamais une lettre ou un visiteur.
      if (pointage) for (const x of [alerte, tard, visiteur, lettre]) x.hidden = true;
      const urgent = grave?.niveau === 'grave';
      const presse = urgent || grave?.id === 'feu_de_toit';
      // En plein hiver, la maison sans feu et la lettre se voient ensemble : ni l'une ni l'autre n'attend.
      const deux = urgent && !!aPoser;
      const la = (presse ? [alerte, tard, offre, visiteur, ...(deux ? [] : [lettre])] : [tard, offre, visiteur, lettre, alerte]).filter((x) => !x.hidden);
      // Une lettre qui arrive se voit tout de suite, même si l'on avait fait défiler les annonces.
      const recue = la.includes(lettre);
      if (recue && !lettreLa) rang = 0;
      lettreLa = recue;
      rang = la.length ? rang % la.length : 0;
      la.forEach((x, i) => { x.hidden = i !== rang; });
      suite.hidden = la.length < 2;
      suite.textContent = `Suivant (${rang + 1} sur ${la.length})`;
    },
    suivre(maintenant) {
      if (jauges.hidden || maintenant < prochain) return;
      prochain = maintenant + PAUSE;
      const liste = jaugesDuJoueur(s.partie.etat);
      const cle = JSON.stringify(liste);
      if (cle === vu) return;
      vu = cle;
      barres.replaceChildren(...liste.map((j) => {
        const plein = h('i', j.part < 0.25 ? 'mal' : j.part <= 0.5 ? 'gene' : '');
        plein.style.height = `${Math.round(j.part * 100)}%`;
        return h('span', '', plein);
      }));
      jauges.setAttribute('aria-label', `Toi : ${liste.map((j) => `${j.nom.toLowerCase()} ${Math.round(j.part * 100)} sur 100`).join(', ')}. Voir ce qu’il fait et ce qui l’attend.`);
    },
  };
}
