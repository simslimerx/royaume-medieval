import { bouton, h } from './dom';
import { classeDeJauge } from './fatigue';
import { jaugesDuJoueur } from './fiches';
import { glisserDeCote, mouvementReduit } from './glissement';
import { icone } from './icones';
import { insecables } from './mode';
import { type Alerte, alertesDeSoif, jaugeDeSoif } from './lectures';
import { iconeRoyaume } from './royaume';
import { type Offre, ditRemede, remedier } from './vivres';
import type { Vec } from '../../rendu/contrat';
import type { EtatJeu } from '../contrat';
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
  /** Écarte l'alerte affichée ; faux s'il n'y en a pas à l'écran. */
  ecarter(): boolean;
  /** À chaque image : relit les jauges une fois par seconde. */
  suivre(maintenant: number): void;
}

const PAUSE = 1000;
/** Combien de pixels par mètre pour montrer l'eau : on voit alentour. */
const VOIR_LEAU = 24;

/** Ce qui remédie à cette alerte. « Tu t'affaiblis. La cause : la soif. » n'en dit rien : on prend le remède de sa soif. */
export const remedeDe = (etat: EtatJeu, grave: Alerte | null): Alerte['remede'] => grave?.remede ?? (grave?.personneId && !grave.poser && /soif/.test(grave.phrase) ? alertesDeSoif(etat).find((a) => a.id === `soif:${grave.personneId}`)?.remede : undefined);

/** Cette annonce montre une page ou un endroit, sans donner d'ordre : on y va aussi en Regarder. */
export const seRegarde = (o: (Offre & { page?: unknown }) | null): boolean => !!o && (!!o.page || (!!o.soif && !o.ordre));

type Annonce = 'alerte' | 'tard' | 'offre' | 'visiteur' | 'lettre';
/**
 * L'ordre des annonces, une à la fois. Une lettre passe devant tout ce qui n'est pas grave : seuls une réponse attendue du joueur et un
 * visiteur passent avant elle. Avec une alerte qui presse, elle se voit en même temps (`avec`) : elle n'attend jamais derrière « Suivant ».
 */
export function ordreDesAnnonces(la: ReadonlySet<Annonce>, o: { presse: boolean; pointage: boolean }): { file: Annonce[]; avec: boolean } {
  // On attend un toucher sur la carte : rien d'autre ne parle.
  if (o.pointage) return { file: ['offre'], avec: false };
  const presse = o.presse && la.has('alerte');
  const ordre: Annonce[] = presse ? ['alerte', 'tard', 'visiteur', 'offre'] : ['tard', 'visiteur', 'lettre', 'offre', 'alerte'];
  return { file: ordre.filter((x) => la.has(x)), avec: presse && la.has('lettre') };
}

export function creerVie(s: Session, o: { alerte(): void; lettre(id: string): void; visiteur(personneId: string, ou: Vec): void }): Vie {
  const barres = h('span', 'barres-vie');
  // La soif se dit en toutes lettres dès qu'elle compte : on la touche, et l'on boit.
  const soif = h('span', 'mot-vie', icone('goutte'), h('span', '', 'Soif'));
  soif.hidden = true;
  const jauges = bouton('vie', () => {
    const la = s.fileOuverte;
    s.changerOutil('agir');
    s.montrerFile(!la);
  }, barres, soif);
  jauges.hidden = true;
  const texteAlerte = h('span', '');
  const annonceAlerte = bouton('alerte-grave', () => {
    const remede = remedeDe(s.partie.etat, s.recolte.grave);
    if (!remede) return o.alerte();
    s.changerOutil('agir');
    s.nouvelleAction();
    if (s.recolte.appliquer(remedier(s.partie.etat, remede)) && !s.message) s.avis(ditRemede(remede));
  }, iconeRoyaume('alerte'), texteAlerte);
  const voirAlerte = h('b', '', 'Voir');
  annonceAlerte.append(voirAlerte);
  annonceAlerte.setAttribute('role', 'status');
  // Au doigt, on l'écarte en la glissant de côté ; à la souris et pour la voix, une croix.
  const croix = bouton('ecarter-alerte', () => s.recolte.ecarter(), icone('croix'));
  croix.setAttribute('aria-label', 'Écarter cette alerte');
  croix.title = 'Écarter cette alerte (elle reste dans Royaume)';
  const alerte = h('div', 'boite-alerte', annonceAlerte, croix);
  let sort: Animation | null = null;
  const pousser = (dx: number): void => {
    if (mouvementReduit()) return;
    alerte.style.transform = dx ? `translateX(${dx}px)` : '';
    alerte.style.opacity = dx ? String(Math.max(0.35, 1 - Math.abs(dx) / 400)) : '';
  };
  glisserDeCote(alerte, {
    permis: () => !sort,
    voisin: () => true,
    suivre: pousser,
    revenir(dx) {
      pousser(0);
      if (!mouvementReduit()) alerte.animate([{ transform: `translateX(${dx}px)` }, { transform: 'none' }], { duration: 160, easing: 'ease-out' });
    },
    tourner(sens, dx) {
      const partie = s.recolte.grave;
      pousser(0);
      // Une autre, plus grave, a pu prendre sa place entre-temps.
      const fini = (): void => { if (s.recolte.grave?.id === partie?.id) s.recolte.ecarter(); };
      if (mouvementReduit()) return fini();
      const a = alerte.animate([{ transform: `translateX(${dx}px)`, opacity: 0.8 }, { transform: `translateX(${-sens * innerWidth}px)`, opacity: 0 }], { duration: 170, easing: 'ease-in', fill: 'forwards' });
      sort = a;
      a.oncancel = () => { sort = null; };
      a.onfinish = () => {
        fini();
        // La suivante se montre une fois écrite.
        requestAnimationFrame(() => requestAnimationFrame(() => a.cancel()));
      };
    },
  });
  /** Écartée mais grave, ou repliée tant qu'un panneau est ouvert : sa trace reste là, et la remontre. */
  const trace = bouton('trace-alerte', () => {
    s.roulette.fermer();
    if (s.fileOuverte) s.montrerFile(false);
    s.recolte.remontrer();
  }, iconeRoyaume('alerte'));
  trace.hidden = true;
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
  const accepter = bouton('principal', () => {
    const { offre: q } = s.recolte;
    if (q?.soif && !q.ordre && q.ou) s.camera.approcher({ x0: q.ou.x - 3, y0: q.ou.y - 3, x1: q.ou.x + 3, y1: q.ou.y + 3 }, VOIR_LEAU);
    s.recolte.repondreOffre(true);
  }, '');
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
  const messages = h('div', 'messages-vie', alerte, offre, tard, visiteur, lettre, suite, trace);
  /** Un panneau est ouvert : la trace se met d'un côté ou de l'autre, jamais dessous. */
  const placerTrace = (): void => {
    if (trace.hidden || !messages.classList.contains('replie')) {
      if (trace.style.left) trace.removeAttribute('style');
      return;
    }
    const a = messages.parentElement!.getBoundingClientRect();
    const b = document.querySelector('.roulette:not([hidden]), .carte-file:not([hidden])')?.getBoundingClientRect();
    const libre = (x: number): boolean => !b || x + 48 < b.left || x > b.right + 4 || a.top + 48 < b.top || a.top > b.bottom + 4;
    const x = [a.right - 56, a.left + 12].find(libre);
    Object.assign(trace.style, { position: 'fixed', left: `${x ?? a.right - 56}px`, top: `${a.top}px`, visibility: x === undefined ? 'hidden' : 'visible' });
  };
  let lettreLa = false;
  let vu = '';
  let prochain = 0;
  return {
    jauges, messages,
    rafraichir() {
      const libre = s.visite && !s.familles.trace && !s.ecriture && !s.main && !s.dictee.enCours;
      // La carte d'une famille est ouverte : seule une alerte grave parle encore.
      const parle = libre && !s.familles.carte && s.maFamille.carte === null;
      visiteur.hidden = !parle || !s.recolte.visiteur;
      if (s.recolte.visiteur) texteVisiteur.textContent = s.recolte.visiteur.texte;
      jauges.hidden = !libre || !s.vit;
      const { grave } = s.recolte;
      alerte.hidden = !libre || !grave || (!parle && grave.niveau !== 'grave');
      if (grave) texteAlerte.textContent = insecables(grave.phrase);
      annonceAlerte.classList.toggle('douce', grave?.niveau !== 'grave');
      const { aPoser } = s.recolte;
      const remede = remedeDe(s.partie.etat, grave);
      voirAlerte.hidden = !grave?.ou && !aPoser && !remede;
      voirAlerte.textContent = aPoser?.nom ?? remede?.nom ?? 'Voir';
      annonceAlerte.classList.toggle('a-faire', !!aPoser || !!remede);
      tard.hidden = !parle || !s.recolte.tard;
      if (s.recolte.tard) texteTard.textContent = insecables(s.recolte.tard.phrase);
      const { pointage } = s.recolte;
      // La même soif, déjà dite avec les alertes graves, ne se dit pas deux fois.
      offre.hidden = !parle || !(pointage ?? s.recolte.offre) || (!pointage && (s.recolte.offre?.cle === grave?.id || (!!remede && s.recolte.offre?.cle === `soif:${grave?.personneId}`)));
      plusTard.textContent = pointage ? 'Annuler' : (s.recolte.offre?.refus ?? 'Plus tard');
      if (pointage) texteOffre.textContent = pointage.texte;
      else if (s.recolte.offre) [texteOffre.textContent, accepter.textContent] = [insecables(s.recolte.offre.texte), s.recolte.offre.bouton];
      accepter.disabled = !!s.recolte.offre?.impossible;
      const regarde = !pointage && seRegarde(s.recolte.offre);
      accepter.hidden = (s.outil !== 'agir' && !regarde) || !!pointage;
      versAgir.hidden = s.outil === 'agir' || regarde;
      lettre.hidden = !parle || !s.recolte.lettre;
      semer.hidden = s.outil !== 'agir';
      agir.hidden = s.outil === 'agir';
      const presse = grave?.niveau === 'grave' || grave?.id === 'feu_de_toit';
      const annonces = { alerte, tard, offre, visiteur, lettre };
      const noms = Object.keys(annonces) as Annonce[];
      const { file: la, avec } = ordreDesAnnonces(new Set(noms.filter((x) => !annonces[x].hidden)), { presse, pointage: !!pointage });
      // Une lettre qui arrive se voit tout de suite, même si l'on avait fait défiler les annonces.
      const recue = avec || la.includes('lettre');
      if (recue && !lettreLa) rang = 0;
      lettreLa = recue;
      rang = la.length ? rang % la.length : 0;
      for (const x of noms) annonces[x].hidden = x !== la[rang] && !(x === 'lettre' && avec);
      suite.hidden = la.length < 2;
      suite.textContent = `Suivant (${rang + 1} sur ${la.length})`;
      // Une réponse attendue sur la carte se dit toujours : rien d'autre n'est ouvert.
      const replie = libre && s.panneau && !pointage;
      messages.classList.toggle('replie', replie);
      messages.classList.toggle('file', replie && s.fileOuverte);
      if (replie) for (const x of [...noms.map((n) => annonces[n]), suite]) x.hidden = true;
      const { cachees } = s.recolte;
      trace.hidden = !libre || !(cachees.length || (replie && la.length));
      trace.classList.toggle('douce', !cachees.length && !(la.includes('alerte') && presse));
      if (!trace.hidden) trace.setAttribute('aria-label', cachees.length ? `Revoir : ${cachees.map((a) => a.phrase).join(' ')}` : 'Fermer ce panneau et revoir les annonces');
    },
    ecarter() {
      if (alerte.hidden || !alerte.offsetParent) return false;
      s.recolte.ecarter();
      return true;
    },
    suivre(maintenant) {
      placerTrace();
      if (jauges.hidden || maintenant < prochain) return;
      prochain = maintenant + PAUSE;
      const liste = jaugesDuJoueur(s.partie.etat);
      const eau = jaugeDeSoif(s.partie.etat);
      const mot = eau && !/^(Bien|Un peu)/.test(eau.mot);
      const cle = JSON.stringify([liste, mot]);
      if (cle === vu) return;
      vu = cle;
      soif.hidden = !mot;
      barres.replaceChildren(...liste.map((j) => {
        const plein = h('i', '');
        plein.style.height = `${Math.round(j.part * 100)}%`;
        return h('span', classeDeJauge(j), h('span', '', plein), icone(j.icone));
      }));
      // Ce qui suit les barres se range après elles, quel que soit leur nombre.
      jauges.parentElement?.style.setProperty('--barres', `${liste.length}`);
      jauges.setAttribute('aria-label', `Toi : ${liste.map((j) => `${j.nom.toLowerCase()} ${Math.round(j.part * 100)} sur 100`).join(', ')}. Voir ce qu’il fait et ce qui l’attend.`);
    },
  };
}
