import { bouton, h, presser } from './dom';
import { icone } from './icones';
import { PIECES_CARAVANE, direReste, resteCaravane } from './caravane';
import { type EtapeDebut, debuts } from './recolte';
import type { Session } from './session';

/**
 * Les premiers pas dans un pays neuf : un abri, un feu, un champ, cochés au fur et à mesure. Le panneau s'ouvre à l'arrivée ; replié, il
 * laisse une petite pastille « Débuts 1/3 » qui le rouvre, jusqu'à ce que tout soit fait.
 */
export interface Debuts {
  panneau: HTMLElement;
  pastille: HTMLButtonElement;
  /** À appeler quand quelque chose a changé ; `libre` : ni tiroir, ni objet en main. */
  rafraichir(libre: boolean): void;
  replier(): void;
}

const NOMS: Record<EtapeDebut['id'], string> = { maison: 'Monter ma maison', abri: 'Ma hutte', feu: 'Mon feu', champ: 'Mon champ' };

export function creerDebuts(s: Session, faire: Record<EtapeDebut['id'] | 'commander' | 'tracer', () => void>): Debuts {
  let ouvert = s.partie.vide;
  let premier: 'maison' | 'abri' = 'abri';
  /** Ce que la caravane porte encore. */
  const charge = h('div', 'charge');
  const mot = h('p', '');
  const boutons = (['premier', 'feu', 'champ'] as const).map((id) => ({ id, b: bouton('principal', () => {
    replier();
    if (id === 'premier') faire[premier]();
    else faire[id]();
  }) }));
  const panneau = h('div', 'invite debuts', mot, charge, ...boutons.map((x) => x.b), bouton('principal', () => {
    replier();
    faire.commander();
  }, 'Commander mon personnage'));
  // Sans caravane, on peut déjà voir plus grand que la hutte : la petite maison que la simulation conseille. Avec elle, tracer la sienne.
  const maison = bouton('principal maison-conseillee', () => {
    replier();
    if (premier === 'maison') faire.tracer();
    else faire.maison();
  }, 'Ma première maison');
  panneau.append(maison);
  const compte = h('span', '');
  const pastille = bouton('pastille-debuts', () => {
    ouvert = !ouvert;
    s.version++;
  }, icone('valider'), compte);
  function replier(): void {
    if (!ouvert) return;
    ouvert = false;
    s.version++;
  }
  let vu = '';
  return {
    panneau, pastille, replier,
    rafraichir(libre) {
      const etapes = debuts(s.partie.etat);
      const reste = etapes?.some((e) => !e.fait);
      panneau.hidden = !libre || !reste || !ouvert || !s.visite;
      pastille.hidden = !libre || !reste || !s.visite;
      presser(pastille, ouvert);
      if (!etapes) return;
      maison.hidden = s.partie.etat.maisons.length > 0;
      const c = resteCaravane(s.partie.etat);
      const cle = JSON.stringify([etapes, c?.reste]);
      if (cle === vu) return;
      vu = cle;
      premier = etapes[0]!.id === 'maison' ? 'maison' : 'abri';
      maison.textContent = premier === 'maison' ? 'Tracer la mienne' : 'Ma première maison';
      charge.hidden = !c;
      if (c) charge.replaceChildren(h('b', '', 'Ma caravane'), h('ul', '', ...PIECES_CARAVANE.filter((p) => c.reste[p.id] > 0).map((p) => h('li', '', icone(p.icone), h('b', '', direReste(p, c.reste[p.id])), h('span', '', p.nom)))));
      const faits = etapes.filter((e) => e.fait).length;
      compte.textContent = `Débuts ${faits}/3`;
      pastille.setAttribute('aria-label', `Tes débuts : ${faits} sur 3. Voir ce qu’il reste à faire.`);
      mot.textContent = faits || etapes.some((e) => e.enCours) ? `${premier === 'maison' ? 'Une maison' : 'Un abri'}, un feu et un champ : voici où tu en es.`
        : premier === 'maison' ? 'Tu arrives avec ton baluchon, et une maison en pièces à monter où tu veux.' : 'Tu arrives avec ton baluchon. Il te faut un abri, un feu et un champ.';
      for (const [i, e] of etapes.entries()) {
        const { b } = boutons[i]!;
        const { id } = e;
        b.classList.toggle('fait', e.fait);
        b.disabled = e.fait || e.enCours;
        b.replaceChildren(...(e.fait ? [icone('valider')] : []), h('span', '', e.fait ? NOMS[id] : e.enCours ? `${NOMS[id]} : en chantier` : `${i + 1}. ${NOMS[id]}`));
      }
    },
  };
}
