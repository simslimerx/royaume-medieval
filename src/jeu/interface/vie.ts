import { bouton, h } from './dom';
import { jaugesDuJoueur } from './fiches';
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
  }, icone('moi'), barres, soif);
  jauges.hidden = true;
  const texteAlerte = h('span', '');
  const alerte = bouton('alerte-grave', () => {
    const remede = remedeDe(s.partie.etat, s.recolte.grave);
    if (!remede) return o.alerte();
    s.changerOutil('agir');
    s.nouvelleAction();
    if (s.recolte.appliquer(remedier(s.partie.etat, remede)) && !s.message) s.avis(ditRemede(remede));
  }, iconeRoyaume('alerte'), texteAlerte);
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
  const messages = h('div', 'messages-vie', alerte, offre, tard, visiteur, lettre, suite);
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
      alerte.classList.toggle('douce', grave?.niveau !== 'grave');
      const { aPoser } = s.recolte;
      const remede = remedeDe(s.partie.etat, grave);
      voirAlerte.hidden = !grave?.ou && !aPoser && !remede;
      voirAlerte.textContent = aPoser?.nom ?? remede?.nom ?? 'Voir';
      alerte.classList.toggle('a-faire', !!aPoser || !!remede);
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
    },
    suivre(maintenant) {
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
        const plein = h('i', j.part < 0.25 ? 'mal' : j.part <= 0.5 ? 'gene' : '');
        plein.style.height = `${Math.round(j.part * 100)}%`;
        return h('span', '', plein);
      }));
      jauges.setAttribute('aria-label', `Toi : ${liste.map((j) => `${j.nom.toLowerCase()} ${Math.round(j.part * 100)} sur 100`).join(', ')}. Voir ce qu’il fait et ce qui l’attend.`);
    },
  };
}
