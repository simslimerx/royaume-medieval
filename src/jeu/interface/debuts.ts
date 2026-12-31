import { bouton, h, presser } from './dom';
import { icone } from './icones';
import { estCouverte, lireSoif } from './lectures';
import { type Piece, PIECES_CARAVANE, direReste, resteCaravane } from './caravane';
import { insecables } from './mode';
import { type EtapeDebut, debuts } from './recolte';
import type { Session } from './session';

/**
 * Les premiers pas dans un pays neuf : un abri, un puits là où l'on a soif, un feu, un champ, cochés au fur et à mesure. Le panneau s'ouvre à l'arrivée ; replié, il
 * laisse une petite pastille « Débuts 1/3 » qui le rouvre, jusqu'à ce que tout soit fait.
 */
export interface Debuts {
  panneau: HTMLElement;
  pastille: HTMLButtonElement;
  /** À appeler quand quelque chose a changé ; `libre` : ni tiroir, ni objet en main. */
  rafraichir(libre: boolean): void;
  replier(): void;
}

const NOMS: Record<EtapeDebut['id'], string> = { maison: 'Monter ma maison', abri: 'Ma hutte', puits: 'Mon puits', lit: 'Poser mon lit', feu: 'Mon feu', champ: 'Mon champ' };

export function creerDebuts(s: Session, faire: Record<EtapeDebut['id'] | 'tracer', () => void>): Debuts {
  let ouvert = s.partie.vide;
  let outil = s.outil;
  let premier: 'maison' | 'abri' = 'abri';
  /** Ce que la caravane porte encore. */
  const charge = h('div', 'charge');
  const mot = h('p', '');
  const boutons = (['premier', 'puits', 'lit', 'feu', 'champ'] as const).map((id) => ({ id, b: bouton('principal', () => {
    replier();
    if (id === 'premier') faire[premier]();
    else faire[id]();
  }) }));
  const croix = bouton('fermer', () => replier(), icone('croix'));
  croix.setAttribute('aria-label', 'Replier');
  /** Une pièce de la caravane ; celles qui se posent seules se prennent d'un toucher. */
  const piece = (p: Piece, reste: number): HTMLElement => {
    const dedans = [icone(p.icone), h('b', '', direReste(p, reste)), h('span', '', p.nom)];
    const { etat } = s.partie;
    const geste = p.id === 'lits' ? () => s.prendreLit() : p.id === 'portes' ? () => s.prendreOuverture('porte') : p.id === 'fenetres' ? () => s.prendreOuverture('fenetre') : null;
    if (!geste) return h('li', '', ...dedans);
    const b = bouton('piece-charge', () => {
      replier();
      geste();
    }, ...dedans);
    b.disabled = p.id === 'lits' ? !etat.maisons.some((m) => estCouverte(etat, m)) : !etat.maisons.length;
    return h('li', '', b);
  };
  const panneau = h('div', 'invite debuts', croix, mot, charge, ...boutons.map((x) => x.b));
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
  /** Le tonnelet, et de quoi creuser un puits de fortune : une seule ligne, qui se lit et ne se pose pas. Le détail est dans la fiche de la caravane. */
  const eau = (): string => {
    const v = lireSoif(s.partie.etat);
    const t = v?.reserves.find((r) => r.id === 'caravane');
    const n = Math.floor((t?.gorgees ?? 0) + 1e-6);
    const puits = v && !v.puits && v.equipement ? 'de quoi creuser un puits' : '';
    const dit = [n ? `${n} jour${n > 1 ? 's' : ''} d’eau` : '', puits].filter(Boolean).join(', ');
    return dit.charAt(0).toUpperCase() + dit.slice(1);
  };
  let vu = '';
  return {
    panneau, pastille, replier,
    rafraichir(libre) {
      // On a pris autre chose, ou changé de mode : il ne revient pas de lui-même par-dessus ce que l'on regarde.
      if (!libre || s.outil !== outil) ouvert = false;
      ({ outil } = s);
      const etapes = debuts(s.partie.etat);
      const reste = etapes?.some((e) => !e.fait);
      panneau.hidden = !libre || !reste || !ouvert || !s.visite;
      pastille.hidden = !libre || !reste || !s.visite;
      presser(pastille, ouvert);
      if (!etapes) return;
      maison.hidden = s.partie.etat.maisons.length > 0;
      const c = resteCaravane(s.partie.etat);
      const cle = JSON.stringify([etapes, c?.reste, !!s.partie.etat.maisons.length, ...(s.partie.etat.simulation?.soif ? [eau()] : [])]);
      if (cle === vu) return;
      vu = cle;
      premier = etapes[0]!.id === 'maison' ? 'maison' : 'abri';
      maison.textContent = premier === 'maison' ? 'Tracer la mienne' : 'Ma première maison';
      // Une fois la maison tracée, les bouts de murs qui restent n'aident plus : seules comptent les pièces à poser.
      const gouttes = eau();
      charge.hidden = !gouttes && (!c || !PIECES_CARAVANE.some((p) => c.reste[p.id] > 0 && (!p.unite || !s.partie.etat.maisons.length)));
      if (c || gouttes) charge.replaceChildren(h('b', '', 'Ma caravane'), h('ul', '', ...(c ? PIECES_CARAVANE.filter((p) => c.reste[p.id] > 0 && (!p.unite || !s.partie.etat.maisons.length)).map((p) => piece(p, c.reste[p.id])) : [])), ...(gouttes ? [h('p', 'eau-charge', icone('goutte'), gouttes)] : []));
      const faits = etapes.filter((e) => e.fait).length;
      compte.textContent = `Débuts ${faits}/${etapes.length}`;
      pastille.setAttribute('aria-label', `Tes débuts : ${faits} sur ${etapes.length}. Voir ce qu’il reste à faire.`);
      const puits = etapes.some((e) => e.id === 'puits');
      mot.textContent = faits || etapes.some((e) => e.enCours) ? `${premier === 'maison' ? 'Une maison' : 'Un abri'}${puits ? ', un puits' : ''}${premier === 'maison' ? ', un lit' : ''}, un feu et un champ : voici où tu en es. ${insecables('Quand il fait ce que tu as demandé, tiens le doigt sur le sol pour l’envoyer ailleurs.')}`
        : premier === 'maison' ? 'Tu arrives avec ton baluchon, et une maison en pièces à monter où tu veux.' : `Tu arrives avec ton baluchon. Il te faut un abri, ${puits ? 'un puits, ' : ''}un feu et un champ.`;
      for (const id of ['puits', 'lit'] as const) boutons.find((x) => x.id === id)!.b.hidden = !etapes.some((e) => e.id === id);
      panneau.classList.toggle('cinq', etapes.length === 5);
      for (const [i, e] of etapes.entries()) {
        const { b } = boutons.find((x) => x.id === (i ? e.id : 'premier'))!;
        const { id } = e;
        b.classList.toggle('fait', e.fait);
        b.disabled = e.fait || e.enCours || !!e.attend;
        b.replaceChildren(...(e.fait ? [icone('valider')] : []), h('span', '', e.fait ? NOMS[id] : e.enCours ? `${NOMS[id]} : en chantier` : e.attend ? `${NOMS[id]} : ${e.attend}` : `${i + 1}. ${NOMS[id]}`));
      }
    },
  };
}
