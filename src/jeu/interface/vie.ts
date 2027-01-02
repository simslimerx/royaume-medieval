import { bouton, h } from './dom';
import { classeDeJauge } from './fatigue';
import { jaugesDuJoueur } from './fiches';
import { glisserDeCote, mouvementReduit } from './glissement';
import { type NomIcone, icone } from './icones';
import { insecables } from './mode';
import { type Alerte, alertesDeSoif, jaugeDeSoif } from './lectures';
import { iconeRoyaume } from './royaume';
import { type Offre, ditRemede, remedier } from './vivres';
import type { Vec } from '../../rendu/contrat';
import type { EtatJeu } from '../contrat';
import type { Session } from './session';

/**
 * Ce que l'on garde sous les yeux en se promenant, en une rangée sous l'heure : les jauges du personnage, toutes petites, et à côté un
 * message à la fois (l'alerte la plus grave, la lettre qui attend…), deux lignes au plus, avec « 1/3 » pour passer au suivant. Rien n'arrête
 * le jeu. Une alerte grave a deux lignes courtes, jamais coupées (`Alerte.court`), et un bouton rouge qui dit le geste ; toucher son texte
 * ouvre la phrase entière.
 */
export interface Vie {
  /** Les jauges et le message, à poser sous la bande. */
  rangee: HTMLElement;
  /** Ce qui se range dessous, dans les annonces : la trace d'une alerte écartée. */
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

export function creerVie(s: Session, o: { /** Entre les jauges et le message : « Débuts 1/3 ». */ entre?: HTMLElement | null; alerte(): void; lettre(id: string): void; visiteur(personneId: string, ou: Vec): void }): Vie {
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
  // Un message se montre en deux lignes ; s'il en dit plus ou attend une réponse, le toucher l'ouvre en entier, avec ses boutons.
  let ouvert = '';
  let montre = '';
  const deplier = (): void => {
    ouvert = ouvert === montre ? '' : montre;
    s.version++;
  };
  /** Ce que propose l'alerte : poser, boire, creuser, rentrer ; sinon, aller voir. */
  const agirSurAlerte = (): void => {
    ouvert = '';
    s.version++;
    // Ce qui presse passe avant ce que l'on traçait.
    s.sansTrace(() => {
      const remede = remedeDe(s.partie.etat, s.recolte.grave);
      if (!remede) return o.alerte();
      s.changerOutil('agir');
      if (s.recolte.appliquer(remedier(s.partie.etat, remede)) && !s.message) s.avis(ditRemede(remede));
    });
  };
  const texteAlerte = h('span', '');
  // Grave : son texte s'ouvre et se réduit, et son bouton agit. Sinon, le toucher l'ouvre, le toucher encore agit.
  const annonceAlerte = bouton('alerte-grave', () => (ligne.classList.contains('court') || (ligne.classList.contains('grave') && !forcee) ? deplier() : ligne.classList.contains('grave') ? undefined : agirSurAlerte()), iconeRoyaume('alerte'), texteAlerte);
  const voirAlerte = h('b', '', 'Voir');
  annonceAlerte.append(voirAlerte);
  /** Deux lignes courtes : le sujet, puis ce qui presse. */
  const [titreCourt, etatCourt] = [h('b', ''), h('em', '')];
  const geste = bouton('geste-alerte', agirSurAlerte, '');
  const reduire = bouton('reduire-alerte', deplier, 'Réduire');
  /** Elle ne tient pas en deux lignes : on la laisse ouverte plutôt que de la couper. */
  let forcee = false;
  /** Elle a ses deux lignes courtes ; sinon, c'est sa phrase qui se montre. */
  let aDeuxLignes = false;
  // Au doigt, on l'écarte en la glissant de côté ; à la souris et pour la voix, une croix.
  const croix = bouton('ecarter-alerte', () => s.recolte.ecarter(), icone('croix'));
  croix.setAttribute('aria-label', 'Écarter cette alerte');
  croix.title = 'Écarter cette alerte (elle reste dans Royaume)';
  const alerte = h('div', 'boite-alerte', annonceAlerte, h('div', 'gestes-alerte', geste, reduire), croix);
  alerte.setAttribute('role', 'status');
  /** Le seul message à l'écran, et « 1/3 ». */
  const ligne = h('div', 'ligne-message');
  /** Ce que l'on voit, et combien il y en a. */
  let [la, rang]: [Annonce[], number] = [[], 0];
  /** De côté, on l'écarte. Un visiteur, une lettre attendent toujours : on passe au message suivant, s'il y en a un. */
  const ecarterMessage = (quoi: Annonce | undefined): void => {
    if (quoi === 'alerte') s.recolte.ecarter();
    else if (quoi === 'offre') s.recolte.repondreOffre(false);
    else if (quoi === 'tard') s.recolte.repondreTard(false);
    else rang++;
    s.version++;
  };
  let sort: Animation | null = null;
  const pousser = (dx: number): void => {
    if (mouvementReduit()) return;
    ligne.style.transform = dx ? `translateX(${dx}px)` : '';
    ligne.style.opacity = dx ? String(Math.max(0.35, 1 - Math.abs(dx) / 400)) : '';
  };
  glisserDeCote(ligne, {
    permis: () => !sort && !s.recolte.pointage,
    voisin: () => la.length > 1 || (la[0] !== 'visiteur' && la[0] !== 'lettre'),
    suivre: pousser,
    revenir(dx) {
      pousser(0);
      if (!mouvementReduit()) ligne.animate([{ transform: `translateX(${dx}px)` }, { transform: 'none' }], { duration: 160, easing: 'ease-out' });
    },
    tourner(sens, dx) {
      const [quoi, partie] = [la[rang], montre];
      pousser(0);
      // Un autre, plus grave, a pu prendre sa place entre-temps.
      const fini = (): void => { if (montre === partie) ecarterMessage(quoi); };
      if (mouvementReduit()) return fini();
      const a = ligne.animate([{ transform: `translateX(${dx}px)`, opacity: 0.8 }, { transform: `translateX(${-sens * innerWidth}px)`, opacity: 0 }], { duration: 170, easing: 'ease-in', fill: 'forwards' });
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
  /** Le texte d'une proposition : le toucher l'ouvre, le toucher encore la replie. */
  const titreDe = (texte: HTMLElement, image: NomIcone): HTMLButtonElement => {
    return bouton('titre-annonce', () => { if (!s.recolte.pointage) deplier(); }, icone(image), texte);
  };
  const lettre = bouton('annonce-lettre', () => { if (s.recolte.lettre) o.lettre(s.recolte.lettre); }, iconeRoyaume('lettre'), h('span', '', 'Une lettre t’attend'));
  const texteVisiteur = h('span', '');
  const visiteur = bouton('annonce-visiteur', () => { const v = s.recolte.visiteur; if (v) o.visiteur(v.personneId, v.ou); }, icone('moi'), texteVisiteur);
  visiteur.hidden = true;
  visiteur.setAttribute('aria-label', 'Quelqu’un t’attend');
  const texteTard = h('span', '');
  const titreTard = titreDe(texteTard, 'jardin');
  const semer = bouton('principal', () => s.recolte.repondreTard(true), 'Semer quand même');
  // En Regarder, on ne donne aucun ordre.
  const agir = bouton('principal', () => s.changerOutil('agir'), 'Passer en Agir');
  const tard = h('div', 'offre-tard', titreTard, semer, agir, bouton('', () => s.recolte.repondreTard(false), 'Laisser'));
  const texteOffre = h('span', '');
  const titreOffre = titreDe(texteOffre, 'agir');
  let imageOffre: NomIcone = 'agir';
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
  const offre = h('div', 'offre-tard offre-vie', titreOffre, accepter, versAgir, plusTard);
  // Un seul message à la fois : les autres attendent leur tour, à une touche de là.
  const suite = bouton('autres-annonces', () => {
    rang++;
    ouvert = '';
    s.version++;
  }, '');
  ligne.append(alerte, offre, tard, visiteur, lettre, suite);
  /** Sous une alerte grave : la lettre arrivée en même temps, et « 1/3 » s'il ne tient pas au bout. */
  const sous = h('div', 'sous-message');
  const pile = h('div', 'pile-message', ligne, sous);
  const rangee = h('div', 'rangee-vie', jauges, o.entre ?? null, pile);
  const messages = h('div', 'messages-vie', trace);
  /**
   * Une alerte grave ne se coupe jamais. À côté des petites barres d'abord ; « 1/3 » passe dessous s'il prend sa place ; sinon elle a toute la
   * largeur, sous les barres ; et si même cela ne suffit pas, elle s'ouvre.
   */
  let range = '';
  /** Ce dont dépend la place : tant que rien n'en change, on ne déplace rien sous le doigt. */
  const clePlace = (): string => [aDeuxLignes, ligne.className, ligne.hidden, alerte.hidden, titreCourt.textContent, etatCourt.textContent, annonceAlerte.getAttribute('aria-label'), geste.textContent, suite.hidden, suite.textContent, lettre.hidden, lettre.parentElement === sous, rangee.clientWidth, jauges.offsetWidth, pile.clientWidth, croix.offsetWidth].join('|');
  const ranger = (): void => {
    if (clePlace() === range) return;
    const compter = (dessous: boolean): void => { const ou = dessous ? sous : ligne; if (suite.parentElement !== ou) ou.append(suite); };
    const grave = !ligne.hidden && !alerte.hidden && ligne.classList.contains('grave');
    if (grave && forcee) mettreCourt(true);
    pile.classList.remove('dessous');
    compter(false);
    if (grave && ligne.classList.contains('court')) {
      const lignes = aDeuxLignes ? [titreCourt, etatCourt] : [texteAlerte];
      const tient = (): boolean => lignes.every((e) => e.scrollWidth <= e.clientWidth && e.scrollHeight <= e.clientHeight + 1);
      const essais: (() => void)[] = [() => compter(true), () => { pile.classList.add('dessous'); compter(false); }, () => compter(true), () => { pile.classList.remove('dessous'); compter(false); mettreCourt(false); }];
      for (const essai of essais) if (tient()) break; else essai();
    }
    sous.hidden = ![...sous.children].some((e) => !(e as HTMLElement).hidden);
    range = clePlace();
  };
  /** Courte, ou ouverte faute de place ; ouverte par le joueur, voir `rafraichir`. */
  const mettreCourt = (court: boolean): void => {
    forcee = !court;
    ligne.classList.toggle('court', court);
    ligne.classList.toggle('ouvert', !court);
    pile.classList.toggle('ouvert', !court);
    reduire.hidden = true;
    texteAlerte.replaceChildren(...(court && aDeuxLignes ? [titreCourt, etatCourt] : [annonceAlerte.getAttribute('aria-label')!]));
    if (court) annonceAlerte.setAttribute('aria-expanded', 'false'); else annonceAlerte.removeAttribute('aria-expanded');
  };
  // L'écran tourne, « Soif » apparaît, un tiroir s'ouvre : la place change sans que rien d'autre ne le dise.
  if (typeof ResizeObserver === 'function') { const place = new ResizeObserver(ranger); for (const e of [rangee, jauges, pile]) place.observe(e); }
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
  /** « Ce que je fais » est ouvert : un message court se met à droite des petites barres. */
  let placeMessage = '';
  const placerMessage = (): void => {
    if (!messages.classList.contains('file')) return;
    const { right, bottom } = jauges.getBoundingClientRect();
    const ici = `${Math.round(right)}/${Math.round(bottom)}`;
    if (ici === placeMessage || !right) return;
    placeMessage = ici;
    const { style } = messages.parentElement!;
    style.setProperty('--apres-jauges', `${Math.round(right)}px`);
    style.setProperty('--bas-jauges', `${Math.round(bottom)}px`);
  };
  let lettreLa = false;
  let vu = '';
  let prochain = 0;
  return {
    rangee, messages,
    rafraichir() {
      const libre = s.visite && !s.familles.trace && !s.ecriture && !s.main && !s.dictee.enCours;
      // La carte d'une famille est ouverte : seule une alerte grave parle encore.
      const parle = libre && !s.familles.carte && s.maFamille.carte === null;
      visiteur.hidden = !parle || !s.recolte.visiteur;
      if (s.recolte.visiteur) texteVisiteur.textContent = s.recolte.visiteur.texte;
      jauges.hidden = !libre || !s.vit;
      const { grave } = s.recolte;
      alerte.hidden = !libre || !grave || (!parle && grave.niveau !== 'grave');
      const estGrave = grave?.niveau === 'grave';
      annonceAlerte.classList.toggle('douce', !estGrave);
      const { aPoser } = s.recolte;
      const remede = remedeDe(s.partie.etat, grave);
      voirAlerte.hidden = estGrave || (!grave?.ou && !aPoser && !remede);
      voirAlerte.textContent = aPoser?.nom ?? remede?.nom ?? 'Voir';
      annonceAlerte.classList.toggle('a-faire', !estGrave && (!!aPoser || !!remede));
      geste.parentElement!.hidden = !estGrave;
      // « Creuser un puits de fortune » : un mot suffit au bouton, la voix dit tout.
      const nom = aPoser?.nom ?? remede?.nom;
      geste.textContent = nom?.split(' ')[0] ?? 'Voir';
      geste.setAttribute('aria-label', nom ?? `Voir : ${grave?.court?.titre ?? 'ce qui presse'}`);
      tard.hidden = !parle || !s.recolte.tard;
      if (s.recolte.tard) texteTard.textContent = insecables(s.recolte.tard.phrase);
      const { pointage } = s.recolte;
      // La même soif, déjà dite avec les alertes graves, ne se dit pas deux fois.
      offre.hidden = !parle || !(pointage ?? s.recolte.offre) || (!pointage && (s.recolte.offre?.cle === grave?.id || (!!remede && s.recolte.offre?.cle === `soif:${grave?.personneId}`)));
      const { offre: q } = s.recolte;
      const image: NomIcone = pointage ? 'lieux' : q?.soif ? 'goutte' : q?.page ? 'royaume' : 'agir';
      if (image !== imageOffre) titreOffre.firstElementChild!.replaceWith(icone(imageOffre = image));
      plusTard.textContent = pointage ? 'Annuler' : (s.recolte.offre?.refus ?? 'Plus tard');
      // Tout sur une ligne : ce que l'on doit toucher reste en vue, même couché.
      offre.classList.toggle('pointe', !!pointage);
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
      const { file, avec } = ordreDesAnnonces(new Set(noms.filter((x) => !annonces[x].hidden)), { presse, pointage: !!pointage });
      // Une lettre qui arrive se voit tout de suite, même si l'on avait fait défiler les annonces.
      la = file;
      const recue = avec || la.includes('lettre');
      if (recue && !lettreLa) rang = 0;
      lettreLa = recue;
      rang = la.length ? rang % la.length : 0;
      for (const x of noms) annonces[x].hidden = x !== la[rang] && !(x === 'lettre' && avec);
      // La lettre qui arrive pendant une alerte grave se voit en même temps, dessous.
      const ou = avec ? sous : ligne;
      if (lettre.parentElement !== ou) ou.prepend(lettre);
      suite.hidden = la.length < 2;
      suite.textContent = `${rang + 1}/${la.length}`;
      suite.setAttribute('aria-label', `Message suivant, ${rang + 1} sur ${la.length}`);
      const quoi = la[rang];
      const cle = quoi ? `${quoi}/${quoi === 'alerte' ? grave!.id : quoi === 'offre' ? s.recolte.offre?.cle : quoi === 'tard' ? s.recolte.tard!.parcelleId : ''}` : '';
      if (cle !== montre) [montre, ouvert] = [cle, ''];
      // Un endroit à toucher : en entier, tout de suite.
      const entier = !!quoi && !!pointage;
      const court = !entier && ouvert !== montre;
      ligne.classList.toggle('court', court);
      for (const e of [ligne, pile]) e.classList.toggle('ouvert', !!quoi && !court);
      ligne.classList.toggle('grave', quoi === 'alerte' && estGrave);
      forcee = false;
      reduire.hidden = court;
      if (grave) {
        const enCourt = estGrave && court ? grave.court : undefined;
        aDeuxLignes = !!enCourt;
        if (enCourt) [titreCourt.textContent, etatCourt.textContent] = [enCourt.titre, enCourt.etat];
        texteAlerte.replaceChildren(...(enCourt ? [titreCourt, etatCourt] : [insecables(grave.phrase)]));
        if (estGrave) annonceAlerte.setAttribute('aria-label', insecables(grave.phrase)); else annonceAlerte.removeAttribute('aria-label');
      }
      for (const b of [titreOffre, titreTard, annonceAlerte]) if (entier) b.removeAttribute('aria-expanded'); else b.setAttribute('aria-expanded', String(!court));
      // Une réponse attendue sur la carte se dit toujours : rien d'autre n'est ouvert.
      const replie = libre && s.panneau && !pointage;
      messages.classList.toggle('replie', replie);
      messages.classList.toggle('file', replie && s.fileOuverte);
      if (replie) for (const n of noms) annonces[n].hidden = true;
      pile.hidden = ligne.hidden = !la.length || replie;
      ranger();
      const { cachees } = s.recolte;
      trace.hidden = !libre || !(cachees.length || (replie && la.length));
      trace.classList.toggle('douce', !cachees.length && !(la.includes('alerte') && presse));
      if (!trace.hidden) trace.setAttribute('aria-label', cachees.length ? `Revoir : ${cachees.map((a) => a.phrase).join(' ')}` : 'Fermer ce panneau et revoir les annonces');
    },
    ecarter() {
      if (ligne.hidden || alerte.hidden || !alerte.offsetParent) return false;
      s.recolte.ecarter();
      return true;
    },
    suivre(maintenant) {
      placerTrace();
      placerMessage();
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
      jauges.setAttribute('aria-label', `Toi : ${liste.map((j) => `${j.nom.toLowerCase()} ${Math.round(j.part * 100)} sur 100`).join(', ')}. Voir ce qu’il fait et ce qui l’attend.`);
    },
  };
}
