import { bouton, h } from '../dom';
import { icone } from '../icones';
import { type VueFamille, type VueFamilles, appelerFamille, gens, lireFamilles, maisonsVides } from '../lectures';
import type { EtatJeu } from '../../contrat';
import type { Outils, Rubrique } from './outils';

/** L'écran Familles (maquette b16) : celles qui vivent sur tes terres, qui voudrait venir, et l'annonce au babillard. */
const majuscule = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);
export function creerFamilles(o: Outils): Rubrique {
  let vue: VueFamilles | null = null;
  let etat: EtatJeu | null = null;
  let choix = false;
  const ligne = (f: VueFamille): HTMLElement => {
    const chef = etat && gens(etat).find((g) => g.famille === f.id);
    return h('div', 'ligne-r', chef ? o.dessinGens('famille', { id: f.id, nom: f.nom, personne: chef.personne }) : null,
      h('p', '', h('b', '', `Les ${f.nom}`), h('span', 'doux', `${f.metier}, ${f.fortune}, ${f.ames} âme${f.ames > 1 ? 's' : ''}. ${f.compte ? `${f.compte.humeur}. ` : ''}${f.phrase}`)), o.voir(`famille/${f.id}`, `les ${f.nom}`, f.ou));
  };
  /** Une maison à toi, couverte, avec un lit, où personne ne dort. */
  const vides = (): number => (etat ? maisonsVides(etat).filter((m) => m.lits > 0).length : 0);
  const annonce = (v: VueFamilles): HTMLElement => {
    if (v.appel) return h('p', 'vide-r', `Une annonce est clouée : on cherche un ${v.appel}. Sans réponse, tes pièces te seront rendues.`);
    const b = bouton('plat-r', () => { choix = !choix; o.peindre(); }, 'Afficher une annonce');
    b.dataset.cle = 'annonce-famille';
    b.disabled = !!v.raisonAnnonce;
    b.setAttribute('aria-expanded', String(choix));
    return h('div', '', h('div', 'actions-r', b), v.raisonAnnonce ? (v.raisonAnnonce === v.phrase ? null : h('p', 'doux note-r', v.raisonAnnonce)) : h('p', 'doux note-r', 'Fais venir une famille d’un métier précis. Tu paies ses frais de route.'),
      choix && !v.raisonAnnonce ? h('div', 'puces-r', ...v.annonces.map((a) => {
        const p = bouton('puce-r', () => { if (o.agir((e) => appelerFamille(e, a.metier))?.ok) choix = false; }, `${majuscule(a.nom)}, ${a.prix} pièces`);
        p.dataset.cle = `annonce/${a.metier}`;
        return p;
      })) : null);
  };
  return {
    lire(e) { etat = e; return (vue = lireFamilles(e)); },
    corps() {
      if (!vue) return o.vide('Les familles ne viennent pas encore ici.');
      const chezToi = vue.familles.filter((f) => f.etape !== 'arrive' && f.etape !== 'attend' && f.etape !== 'repart');
      return h('div', '', vue.permises ? h('p', 'doux note-r', `${chezToi.length} famille${chezToi.length > 1 ? 's' : ''} sur ${vue.permises} à ton niveau.`) : null,
        vue.permises && vides() ? h('p', 'doux note-r', vides() > 1 ? `Tu as ${vides()} maisons vides avec un lit : une famille pourrait y vivre.` : 'Tu as une maison vide avec un lit : une famille pourrait y vivre.') : null,
        o.section('Sur tes terres', chezToi.length ? o.cadre('', chezToi.map(ligne)) : o.vide('Personne encore. Une famille qui s’installe bâtit sa maison elle-même.')),
        vue.laissees.length ? o.section('Maisons laissées', o.cadre('', vue.laissees.map((l) => h('div', 'ligne-r', icone('maison'), h('p', '', h('b', '', `Celle des ${l.de}, ${o.nombre(l.prix)} pièces`), h('span', 'doux', l.phrase)), o.voir(`laissee/${l.id}`, `la maison des ${l.de}`, l.ou))))) : null,
        o.section('Qui voudrait venir', vue.demande ? o.cadre('', [ligne(vue.demande)]) : o.vide(vue.phrase), vue.permises && o.peutAgir ? annonce(vue) : null));
    },
    reculer() { if (!choix) return false; choix = false; o.peindre(); return true; },
    ouvrir() { choix = false; },
  };
}
