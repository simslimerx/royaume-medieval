import type { EtatJeu } from '../../contrat';
import { MA_FAMILLE_BRANCHEE } from '../ajouts';
import { dessinerFile, fileRepliee } from '../fileBulle';
import { direJour, iconeDuTemps } from '../ciel';
import { h } from '../dom';
import { icone } from '../icones';
import { type ChoixVin, type VueMeteo, lancerFete, lireMeteo, lireRichesse } from '../lectures';
import { lieuxPleins } from './donnees-lieux';
import type { Manque, Ouvrage, VueRoyaume } from './donnees';
import { iconeRoyaume } from './icones';
import { type LigneDuJour, aFaireDuJour, onTAttend } from './jour';
import { ARRIVEE } from './lettre';
import { type RepasDeFete, choisirVin, feter, ligneDuVin, repasDeFete, vinChoisi } from './fete';
import { type DitAttente, lireTenue } from './donnees-habits';
import type { Outils, Rubrique } from './outils';
import { nomDePage } from './rubriques';

/** Au-delà, « On t'attend » replie le reste : « Toi » ne doit pas descendre trop bas. */
const PREMIERES = 6;
const BAIES = 'Tiens le doigt sur un buisson pour cueillir ses baies.';
const majuscule = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);

/** La page « Aujourd'hui » : le temps, ce qui presse, qui t'attend, ce que fait ton personnage, puis les travaux et les lettres. */
export function creerAujourdhui(o: Outils, page: () => VueRoyaume | null, niveaux: boolean): Rubrique {
  const { std } = o;
  let etatVu: EtatJeu;
  let meteo: VueMeteo | null = null;
  let richesse: ReturnType<typeof lireRichesse> = null;
  /** Ce que mangerait la fête ; null : rien à fêter. */
  let repas: RepasDeFete | null = null;
  /** Qui refuse de parler au personnage à cause de son habit ; la page Équipement a de quoi le changer. */
  let habit: DitAttente | null = null;
  /** Ce qui est déplié dans « Toi ». */
  let vueFile = fileRepliee();

  const lire = (id: string, titre: string, lue: boolean, clair = true): HTMLElement => std.bouton({ texte: lue ? 'Relire' : 'Lire', cle: `lettre/${id}`, dit: `${lue ? 'Relire' : 'Lire'} : ${titre}`, clair, faire: () => o.lire(id) });
  /** Un autre vin : le coût et le bouton se relisent aussitôt. */
  const servir = (vin: ChoixVin): void => { choisirVin(std, vin); if (repas) repas = lireRichesse(etatVu)?.feteDue ? repasDeFete(etatVu, vin) : null; o.peindre(); };
  const fete = (l: LigneDuJour, clair: boolean): ReturnType<typeof feter> | null => (niveaux && l.alerte.id === 'fete' && o.peutAgir ? feter(std, repas, { texte: l.bouton, cle: `richesse/${l.alerte.id}`, dit: 'Fêter', clair, faire: () => { const vin = vinChoisi(std); if (o.agir((e) => lancerFete(e, vin), 'C’est la fête !')?.ok) servir('aucun'); } }) : null);
  /** Là où mène une alerte : la page, la petite carte ou l'endroit où elle se règle. Null : il n'y a rien à toucher. */
  function geste(l: LigneDuJour, clair: boolean): HTMLElement | null {
    const m = l.alerte;
    const [sorte] = m.id.split(':');
    const { mener } = o;
    const bouton = (cle: string, dit: string, faire: () => void): HTMLElement => std.bouton({ texte: l.bouton, cle, dit, clair, faire });
    if (l.geste !== 'alerte' && mener) {
      const [vers, dit] = l.geste === 'ramasser' ? ['agir', BAIES] as const : l.geste === 'loger' ? ['dormir', undefined] as const : [l.geste, undefined] as const;
      return bouton(`jour/${l.geste}/${m.id}`, `${l.bouton} : ${l.titre ?? m.phrase}`, () => mener(vers, dit, l.type));
    }
    // Avant les niveaux, ces pages n'existent pas : le bouton montre alors la première.
    if (l.vers && (niveaux || l.vers === 'Gens')) return bouton(`jour/${l.vers}/${m.id}`, `Voir : ${l.titre ?? m.phrase}`, () => o.aller(l.vers!));
    if (m.id === 'materiaux') return bouton('manque/materiaux', 'Voir ce qui manque, dans les réserves', () => o.aller('Réserves'));
    if (m.entrepots) {
      const [un, ...autres] = m.entrepots;
      return bouton('manque/entrepots', 'Voir les quantités à garder', () => o.aller('Réserves', un !== undefined && !autres.length ? { ecran: 'entrepot', id: un } : undefined));
    }
    if (niveaux && m.maFamille && MA_FAMILLE_BRANCHEE) return bouton(`famille/${m.id}`, `${l.bouton} : ${m.phrase}`, () => o.aller('Ma famille'));
    if (m.familleId !== undefined && m.ou && o.famille) return bouton(`manque/${m.id}`, `${l.bouton} : ${m.phrase}`, () => o.famille!(m.familleId!, m.ou!));
    if (m.ou) return bouton(`manque/${m.id}`, `${l.bouton} sur la carte : ${m.phrase}`, () => o.montrer(`manque/${m.id}`, m.ou!));
    if (niveaux && sorte === 'rang' && richesse?.rangPropose) return lire(richesse.rangPropose.lettreId, richesse.rangPropose.titre, false, clair);
    if (niveaux && sorte === 'fete') return fete(l, clair)?.bouton ?? null;
    if (niveaux && (sorte === 'pret' || sorte === 'pret_dit')) return bouton(`pret/${m.id}`, 'Voir mes prêts', () => o.aller('Prêts'));
    if (niveaux && ['niveau', 'sous_le_seuil', 'rang'].includes(sorte!)) return bouton(`richesse/${m.id}`, 'Voir mon rang', () => o.aller('Mon rang'));
    // Un conseil pour passer l'hiver, sans endroit à montrer : ce que l'on a de côté.
    return m.id === 'provisions' ? bouton('manque/provisions', 'Voir les réserves', () => o.aller('Réserves')) : null;
  }
  const dessin = (m: Manque, nom: 'alerte' | 'savoir' | 'lettre'): Element => (m.ressource ? o.dessinRes('manque', m.ressource) : iconeRoyaume(nom));
  /** Sous une fête que l'on ne peut pas donner : pourquoi. */
  const pourquoi = (l: LigneDuJour) => (l.alerte.id === 'fete' && o.peutAgir && repas?.raison ? { note: repas.raison } : {});
  const texte = (l: LigneDuJour) => (l.titre === undefined ? { phrase: l.phrase! } : { titre: l.titre, ...(l.sous !== undefined && { sous: l.sous }) });

  function ciel(): HTMLElement | null {
    if (!meteo) return null;
    const { aujourdhui, demain } = meteo;
    const jour = (nom: string, j: VueMeteo['demain']): HTMLElement => std.ligne({ dessin: icone(iconeDuTemps(j.temps)), titre: nom, sous: direJour(j) });
    return std.rangees([{ cle: 'temps', dessin: icone(iconeDuTemps(aujourdhui.temps)), titre: majuscule(aujourdhui.dit), droite: `demain : ${demain.dit}`, dedans: () => [jour('Aujourd’hui', aujourdhui), jour('Demain', demain)] }], 'ciel-r');
  }
  function attendent(v: VueRoyaume): HTMLElement | null {
    // La lettre d'un rang a déjà sa ligne, avec « Lire ».
    const propose = niveaux ? richesse?.rangPropose : null;
    const aLire = v.courrier.find((l) => !l.lue && l.id !== propose?.lettreId);
    const lignes = onTAttend(v.aSavoir).filter((l) => l.alerte.id !== 'lettre' || !!aLire)
      .map((l) => [std.ligne({ dessin: dessin(l.alerte, l.alerte.id === 'lettre' ? 'lettre' : 'savoir'), ...texte(l), ...pourquoi(l), boutons: [l.alerte.id === 'lettre' ? lire(aLire!.id, aLire!.titre, false) : geste(l, true)] }), ...((f) => (f ? [...ligneDuVin(repas?.vin, 'richesse/fete', servir), ...f.question] : []))(fete(l, true))]);
    const autres = lignes.slice(PREMIERES);
    // Une seule ligne de trop : la montrer prend autant de place que l'annoncer.
    if (autres.length < 2) return std.section('On t’attend', lignes.flat());
    return h('section', '', h('h2', '', 'On t’attend'), std.rangees([{ cle: 'autres', titre: `Et ${autres.length} autres`, dedans: () => autres.flat() }], 'suivies-r', lignes.slice(0, PREMIERES).flat()));
  }
  const ouvrage = (x: Ouvrage): HTMLElement => std.ligne({ titre: x.nom, sous: [x.detail, x.raison].filter(Boolean).join('. ').replace(/\.\. /g, '. '), ...(x.manque && { note: x.manque }), ...(x.avancement !== undefined && { jauge: [x.avancement, 'fait'] as const }), boutons: [std.voir(`ouvrage/${x.id}`, x.nom, x.ou)] });
  /** Le même dessin que « Ce que je fais », sur la carte. */
  function toi(f: NonNullable<VueRoyaume['file']>): HTMLElement {
    const { tete, corps } = dessinerFile(f, vueFile, {
      dessin: (id, cle) => o.dessinRes(`file/${cle}`, id), voir: (ou) => o.montrer('file/voir', ou), refaire: o.peindre,
      ...(o.peutAgir && { agir: (ordre, dit) => { const r = o.agir(ordre, dit); return r?.ok ? r.etat : null; } }),
    });
    return h('div', 'cadre-r file-r', h('div', 'tete-bulle', ...tete), h('div', 'corps-bulle', ...corps));
  }
  function reste(v: VueRoyaume): HTMLElement {
    const lettres = [...(v.arrivee ? [{ id: ARRIVEE.id, titre: ARRIVEE.titre, date: 'Le premier jour', reste: 0 }] : []), ...v.courrier.filter((l) => l.lue)];
    return h('section', '', h('h2', '', 'Le reste'), std.rangees([
      ...(v.ouvrages.length || !v.champs.phrase ? [{ cle: 'travaux', titre: 'Travaux en cours', droite: v.ouvrages.length ? o.nombre(v.ouvrages.length) : '', dAvance: true, dedans: () => (v.ouvrages.length ? v.ouvrages.map(ouvrage) : [o.vide(v.vit ? 'Aucun chantier, rien de désigné.' : 'Aucun travail demandé. Choisis un arbre, un rocher ou un buisson sur la carte.')]) }] : []),
      // Ce qui pousse tranquillement n'attend personne : une seule ligne, qui s'ouvre.
      ...(v.champs.phrase ? [{ cle: 'champs', titre: v.champs.phrase, dedans: () => v.champs.poussent.map(ouvrage) }] : []),
      ...(lettres.length ? [{ cle: 'lettres', titre: 'Lettres', droite: String(lettres.length), dedans: () => lettres.map((l) => std.ligne({ dessin: iconeRoyaume('lettre'), titre: l.titre, sous: l.reste ? `${l.date}. Il reste ${o.nombre(l.reste)} m² à choisir` : l.date, boutons: [lire(l.id, l.titre, true)] })) }] : []),
    ]));
  }
  return {
    lire(etat: EtatJeu) {
      etatVu = etat;
      [meteo, richesse] = [lireMeteo(etat), niveaux ? lireRichesse(etat) : null];
      repas = richesse?.feteDue ? repasDeFete(etat, vinChoisi(std)) : null;
      habit = niveaux ? lireTenue(etat).attente : null;
      return [meteo, richesse?.rangPropose, repas, habit];
    },
    corps() {
      const v = page()!;
      const presse = aFaireDuJour(v.manques, (quoi) => lieuxPleins(etatVu, quoi)).map((l) => std.ligne({ dessin: dessin(l.alerte, 'alerte'), ...texte(l), mal: true, boutons: [geste(l, false)] }));
      if (habit?.refuse) presse.push(std.ligne({ dessin: iconeRoyaume('alerte'), titre: habit.titre, sous: habit.sous!, mal: true, boutons: [std.bouton({ texte: 'Voir', cle: 'jour/habit', dit: `Voir, dans ${nomDePage('Équipement')} : ${habit.phrase}`, faire: () => o.aller('Équipement', { ecran: 'habit', id: '' }) })] }));
      // Une récolte mûre est à faire ; si une alerte la dit déjà, une seule ligne en parle.
      const murs = v.champs.murs.filter((c) => !c.alerte);
      const [mur] = murs;
      if (mur) presse.push(std.ligne({ dessin: iconeRoyaume('savoir'), ...(murs.length > 1 ? { titre: `${murs.length} champs mûrs`, sous: 'À moissonner' } : { titre: mur.nom, sous: mur.detail, ...(mur.raison && { note: mur.raison }) }), boutons: [std.voir(`ouvrage/${mur.id}`, mur.nom, mur.ou)] }));
      return std.page('aujourdhui-r', ciel(), std.colonnes([
        std.aFaire(presse, true) ?? h('div', 'cadre-r', std.ligne({ dessin: iconeRoyaume('valide'), titre: 'Rien ne presse aujourd’hui.' })), attendent(v),
      ], [
        v.file ? h('section', '', h('h2', '', 'Toi'), toi(v.file)) : null, reste(v),
      ]));
    },
    reculer: () => false,
    ouvrir() { vueFile = fileRepliee(); },
  };
}
