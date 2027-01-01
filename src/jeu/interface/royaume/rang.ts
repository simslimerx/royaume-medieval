import type { EtatJeu } from '../../contrat';
import { CACHES } from '../ajouts';
import { bouton, h } from '../dom';
import { type NomIcone, icone } from '../icones';
import { type ChoixVin, type FamilleAvoir, type FamilleObjet, type Ouverture, type QuoiBaisse, type VueRichesse, NIVEAUX_RICHESSE, accepterRang, detaillerAvoir, direTriche, lancerFete, lireRichesse, ouvertesAuNiveau, refuserRang } from '../lectures';
import { insecables } from '../mode';
import { type VueDetail, detailDe } from './avoir';
import { type RepasDeFete, choisirVin, feter, ligneDuVin, repasDeFete, vinChoisi } from './fete';
import type { Habitant } from './donnees';
import { iconeRoyaume } from './icones';
import type { Outils, Rubrique } from './outils';
import type { EcranRoyaume } from './rubriques';

/** « Rang » : ce qui attend une réponse, l'escalier, l'avoir et ce que vaut chaque chose, puis ce qu'il ouvre. Les règles sont dans `simulation/richesse.ts` ; les trente niveaux, dans `niveaux.ts`. */

/** Au-dessus de soi, on ne montre que trois niveaux. */
export const AVANCE = 3;
/** Marches de l'escalier : la sienne, deux avant, deux après. */
const MARCHES = 5;
/** Jours pendant lesquels un niveau perdu, ou donné d'office, reste dit ici. */
const JOURS_ANNONCE = 4;
const s = (n: number): string => (n > 1 ? 's' : '');
/** Ce que l'on ne pose pas soi-même ne se liste pas : l'annonce du jeu fait de même. */
const TITRES: Readonly<Partial<Record<FamilleObjet, readonly [string, NomIcone]>>> = {
  meuble: ['Meubles', 'meubler'], dehors: ['Dehors', 'jardin'], cloture: ['Clôtures et portails', 'portail'], nature: ['Plantes', 'ble'], outil: ['Outils', 'marteau'], mur: ['Murs', 'mur'], sol: ['Sols', 'sol'], toit: ['Toits', 'toit'],
  ouverture: ['Portes et fenêtres', 'porte'], finition: ['Finitions', 'pinceau'], garniture: ['Garnitures', 'teinte'], prestige: ['Grands ornements', 'soleil'], bijou: ['Bijoux', 'commerce'], habit: ['Habits', 'moi'],
};
export interface Lot { famille: FamilleObjet; titre: string; icone: NomIcone; noms: string[] }
/** Par sorte de choses, sans ce que le jeu ne montre pas encore (`CACHES`). */
export function parFamille(l: readonly Ouverture[]): Lot[] {
  return (Object.entries(TITRES) as [FamilleObjet, readonly [string, NomIcone]][]).flatMap(([famille, [titre, ic]]) => {
    const noms = l.filter((o) => o.famille === famille && !CACHES.has(o.id.slice(o.id.indexOf('/') + 1))).map((o) => o.nom);
    return noms.length ? [{ famille, titre, icone: ic, noms }] : [];
  });
}
/** Ce qu'un niveau vient de faire paraître ; tout en bas, où tout est libre, ce qui est de saison. */
export function ouvertPar(niveau: number): { neuf: boolean; lots: Lot[] } {
  const lots = parFamille(ouvertesAuNiveau(niveau + AVANCE).filter((o) => !o.conseil));
  return lots.length ? { neuf: true, lots } : { neuf: false, lots: parFamille(ouvertesAuNiveau(niveau)) };
}
const combien = (l: readonly Lot[]): number => l.reduce((n, x) => n + x.noms.length, 0);
/** Ce qu'il manque pour garder son niveau, ou pour celui d'après ; assez riche, ce que l'on attend. */
export function direProchain(v: VueRichesse, nombre: (n: number) => string): string {
  const p = v.prochain;
  if (v.sousLeSeuil) return `Il te manque ${nombre(v.sousLeSeuil.manque)} pièce${s(v.sousLeSeuil.manque)} pour le rester`;
  if (!p) return 'Tu es tout en haut';
  if (p.manque > 0) return `Encore ${nombre(p.manque)} pièce${s(p.manque)} pour être ${p.nom}`;
  if (v.rangPropose) return `Assez riche pour être ${p.nom} : réponds au seigneur`;
  if (v.rangRefuse) return `Assez riche pour être ${p.nom}, mais tu as dit « plus tard »`;
  if (p.joursDeRattrapage) return `Assez riche : tu seras ${p.nom} dans ${p.joursDeRattrapage} jour${s(p.joursDeRattrapage)}`;
  return p.nouveauRang ? `Assez riche pour être ${p.nom} : le messager du seigneur va venir` : `Assez riche : tu seras bientôt ${p.nom}`;
}
/** Les marches montrées : deux avant la sienne, deux après. Jamais plus haut que ce que montre la page « Niveaux ». */
export function marchesDe(niveau: number): (typeof NIVEAUX_RICHESSE)[number][] {
  const haut = Math.min(NIVEAUX_RICHESSE.length, niveau + AVANCE, Math.max(MARCHES, niveau + 2));
  return NIVEAUX_RICHESSE.filter((n) => n.niveau <= haut && n.niveau > haut - MARCHES);
}
/** Sous une marche étroite, le nom tient en un mot. */
const COURTS: Readonly<Record<string, string>> = { 'Maître artisan': 'Maître', 'Franc-tenancier': 'Tenancier', 'Doyen de guilde': 'Doyen' };

const CASES: Readonly<Record<FamilleAvoir, readonly [nom: string, icone: NomIcone]>> = { maisons: ['Maisons', 'maison'], meubles: ['Meubles', 'meubler'], terres: ['Terres', 'terrain'], betes: ['Bêtes', 'charrette'], reserves: ['Réserves', 'reserve'], pieces: ['Pièces', 'commerce'] };
/** Une part, si petite soit-elle, se voit. */
const PART_MINI = 0.02;
/** Pourquoi la fortune baisse, en peu de mots, et où l'on y peut quelque chose : une page, ou la case de l'avoir. */
const BAISSES: Readonly<Record<QuoiBaisse, readonly [court: string, page: EcranRoyaume | null, famille?: FamilleAvoir]>> = {
  toits: ['Tes toits vieillissent', 'Logements'], outils: ['Tes outils s’usent', 'Équipement'], clotures: ['Tes clôtures vieillissent', null, 'maisons'], pieces: ['Tes pièces sont parties', 'Commerce'], reserves: ['Tes réserves baissent', 'Réserves'],
  maisons: ['Tu as moins de bâtiments', 'Logements'], meubles: ['Tu as moins de meubles', null, 'meubles'], terres: ['Tu as moins de terre', null, 'terres'], betes: ['Tes bêtes valent moins', 'Bêtes'], inconnu: ['Tu dépenses plus que tu ne gagnes', 'Commerce'],
};
const majuscule = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);

export function creerRang(o: Outils, joueur: () => Habitant | undefined): Rubrique {
  let vue: VueRichesse | null = null;
  let etat: EtatJeu | null = null;
  let triche: string | null = null;
  /** Ce que mangerait la fête ; null : rien à fêter. */
  let repas: RepasDeFete | null = null;
  const { nombre, std } = o;
  const ecrire = (n: number): string => (n < 0 ? `−${nombre(-n)}` : nombre(n));
  const enPieces = (n: number): string => `${ecrire(n)} pièce${s(Math.abs(n))}`;
  const ouverte = (): FamilleAvoir | null => std.plis.choisi('avoir') as FamilleAvoir | null;
  const detail = (): VueDetail | null => { const f = ouverte(); return f && etat ? detailDe(etat, f) : null; };

  function aFaire(v: VueRichesse): HTMLElement[] {
    const l: HTMLElement[] = [];
    if (v.sousLeSeuil) {
      const { quoi, cause, joursAvantDeDescendre: j, manque } = v.sousLeSeuil;
      const [court, page, famille] = BAISSES[quoi];
      const toits = quoi === 'toits';
      l.push(std.ligne({
        dessin: iconeRoyaume('baisse'), titre: 'Ta fortune baisse', mal: true, ...(!toits && { note: court }),
        sous: { court: `Tu descends d’un niveau dans ${j} jour${s(j)}`, entier: `${majuscule(cause)}. Il te manque ${enPieces(manque)} pour rester ${v.nom}. Sinon, dans ${j} jour${s(j)}, tu descends d’un niveau.` },
        boutons: [std.bouton({ texte: toits ? 'Réparer' : 'Voir', cle: 'rang/baisse', dit: toits ? 'Réparer tes toits' : `Voir ce qui baisse : ${court}`, faire() {
          if (page) return o.aller(page);
          if (famille && ouverte() !== famille) std.plis.choisir('avoir', famille);
          o.peindre();
          document.querySelector(`.royaume [data-cle="${famille}"]`)?.scrollIntoView({ block: 'start' });
        } })],
      }));
    }
    const r = v.rangPropose;
    if (r) {
      const ligne = std.ligne({ dessin: iconeRoyaume('lettre'), titre: `Un rang pour toi : ${r.nom}`, sous: { court: 'Le seigneur attend ta réponse', entier: `Le seigneur te propose un rang : ${r.nom}. Rien ne presse. Si tu dis « plus tard », il te le proposera de nouveau dans un an.` }, boutons: [std.bouton({ texte: 'Lire', cle: 'rang/lettre', dit: 'Lire la lettre du seigneur', clair: true, faire: () => o.lire(r.lettreId) })] });
      l.push(h('div', 'rang-offert-std', ligne, o.peutAgir ? h('div', 'reponses-std', ...reponsesAuRang(o.agir, r.nom).map(([texte, classe, faire]) => std.bouton({ texte, cle: `rang/${classe}`, dit: `${texte} : ${r.nom}`, clair: classe !== 'principal', faire }))) : null));
    }
    const f = v.feteDue;
    const fete = f && o.peutAgir ? feter(std, repas, { texte: 'Fêter', cle: 'rang/fete', dit: f.seul ? 'M’offrir un bon repas' : 'Donner la fête', faire: () => { const vin = vinChoisi(std); if (o.agir((e) => lancerFete(e, vin), 'C’est la fête !')?.ok) servir('aucun'); } }) : null;
    if (f) l.push(std.ligne({
      dessin: iconeRoyaume('fete'), titre: `Tu es devenu ${f.nom}`, sous: `${f.seul ? 'Offre-toi un bon repas' : 'Donne une fête à tes gens'}${f.nombre > 1 ? `, ${nombre(f.nombre)} niveaux à fêter` : ''}`, ...(o.peutAgir && repas?.raison && { note: repas.raison }),
      boutons: [fete?.bouton ?? null],
    }), ...(fete ? ligneDuVin(repas?.vin, 'rang/fete', servir) : []), ...(fete?.question ?? []));
    return l;
  }
  function escalier(v: VueRichesse): HTMLElement {
    const moi = joueur();
    const bas = direProchain(v, nombre);
    const b = bouton('cadre-r marches-r', () => o.aller('Échelle'),
      h('span', 'niveau-std', moi ? o.dessinGens('rang', moi) : null, h('b', '', v.nom), h('em', '', `${v.nomRang}, niveau ${v.niveau} sur ${NIVEAUX_RICHESSE.length}`)),
      h('span', 'escalier-r', ...marchesDe(v.niveau).map((n, i) => {
        const marche = h('i', '');
        marche.style.height = `${18 + 11 * i}px`;
        return h('span', n.niveau === v.niveau ? 'toi-m' : n.niveau > v.niveau ? 'apres-m' : '', h('small', '', String(n.niveau)), marche, h('small', '', COURTS[n.nom] ?? n.nom));
      })), h('span', 'bas-r', insecables(bas)));
    b.dataset.cle = 'rang/niveaux';
    b.setAttribute('aria-label', `${v.nom}, ${v.nomRang}, niveau ${v.niveau} sur ${NIVEAUX_RICHESSE.length}. ${bas}. Voir tous les niveaux`);
    return b;
  }
  /** Ce qui n'attend rien de toi, mais explique où tu en es. */
  function notes(v: VueRichesse): (HTMLElement | null)[] {
    const a = v.annonce && v.annonce.jours < JOURS_ANNONCE && !v.sousLeSeuil && (v.annonce.baisse || v.annonce.office) ? v.annonce : null;
    const r = v.rangRefuse;
    return [a && h('p', 'doux note-r', insecables(a.phrase)), r && h('p', 'doux note-r', insecables(`Il te le proposera dans ${nombre(r.jours)} jour${s(r.jours)}`))];
  }
  const montant = (n: number): HTMLElement => h('b', `vaut-r${n < 0 ? ' manque-r' : ''}`, ecrire(n));
  function avoir(v: VueRichesse): HTMLElement {
    const positifs = v.familles.reduce((n, f) => n + Math.max(0, f.valeur), 0);
    const barre = h('div', 'fortune-r', ...v.familles.filter((f) => f.valeur > 0).map((f) => {
      const part = h('i', `part-${f.id}`);
      part.style.flexGrow = String(Math.max(PART_MINI, f.valeur / positifs));
      return part;
    }));
    barre.setAttribute('aria-hidden', 'true');
    return h('section', '', h('h2', '', `Ton avoir : ${enPieces(v.avoir)}`), barre, std.cases('avoir', v.familles.map((f) => {
      const [nom, ic] = CASES[f.id];
      // Plus de dettes que de pièces : « 60 / Pièces, 113 dues », et non un nombre sous zéro que rien n'explique.
      const du = f.id === 'pieces' && f.valeur < 0 && etat ? detaillerAvoir(etat)?.pieces : undefined;
      const dues = du && Math.round(du.bourse) - f.valeur;
      return {
        cle: f.id, dit: `${f.nom} : ${du ? `${enPieces(Math.round(du.bourse))} dans ta bourse, ${nombre(dues!)} dues` : enPieces(f.valeur)}. Ce que vaut chaque chose`, dessin: icone(ic), gros: du ? nombre(Math.round(du.bourse)) : ecrire(f.valeur), petit: du ? insecables(`${nom}, ${nombre(dues!)} dues`) : nom, mal: f.valeur < 0, classe: `part-r part-${f.id}`,
        detail() {
          const d = detail();
          return d ? [...d.lignes.map((x) => std.ligne({ titre: x.titre, ...(x.sous && { sous: x.sous }), mal: x.valeur < 0, boutons: [montant(x.valeur)] })), h('p', 'doux note-vaut', insecables(d.phrase))] : [];
        },
      };
    }), 'avoir-r'));
  }
  function aPoser(v: VueRichesse): HTMLElement | null {
    const ici = ouvertPar(v.niveauDesChoses);
    const p = v.prochain;
    const bon = p ? parFamille(p.ouvre) : [];
    const lots = (l: readonly Lot[]): HTMLElement[] => l.map((x) => std.ligne({ dessin: icone(x.icone), titre: `${x.titre} : ${nombre(x.noms.length)}`, sous: x.noms.join(', ') }));
    const deja = (): HTMLElement => h('p', 'doux note-vaut', insecables('Tu peux déjà les poser, si tu as de quoi payer.'));
    const rangees = [
      ...(ici.lots.length ? [{ cle: 'ici', titre: ici.neuf ? 'Ouvert par ton niveau' : 'Le bon moment pour…', droite: nombre(combien(ici.lots)), dedans: () => [...lots(ici.lots), deja()] }] : []),
      ...(p && (bon.length || p.nouveauRang) ? [{ cle: 'ensuite', titre: `Ensuite : ${p.nom}`, droite: nombre(combien(bon)), dedans: () => [
        ...(p.nouveauRang ? [std.ligne({ dessin: icone('royaume'), titre: `Un nouveau rang : ${p.nouveauRang}`, sous: 'Le seigneur te l’écrira ; tu pourras dire « plus tard »' })] : []), ...lots(bon), ...(bon.length ? [deja()] : []),
      ] }] : []),
    ];
    return rangees.length ? h('section', '', h('h2', '', 'À poser'), std.rangees(rangees)) : null;
  }
  /** Un autre vin à la fête : le coût et le bouton se relisent aussitôt. */
  const servir = (vin: ChoixVin): void => { choisirVin(std, vin); if (etat) relire(etat); o.peindre(); };
  const relire = (e: EtatJeu): VueRichesse | null => { etat = e; vue = lireRichesse(e); repas = vue?.feteDue ? repasDeFete(e, vinChoisi(std)) : null; return vue; };
  return {
    lire(e) {
      relire(e);
      triche = direTriche(e.simulation);
      return [vue, triche, repas, detail()];
    },
    presse(e) { const v = relire(e); return v ? aFaire(v).length : 0; },
    corps() {
      if (!vue) return o.vide('Rien à montrer pour le moment.');
      return std.page('rang-std', std.aFaire(aFaire(vue)), std.colonnes([escalier(vue), ...notes(vue)], [avoir(vue), aPoser(vue)]), triche === null ? null : h('p', 'doux note-r', triche));
    },
    reculer: () => false,
    ouvrir() { /* Rien à refermer. */ },
  };
}

/** Les deux réponses au seigneur, les mêmes dans « Rang » et sur sa lettre. `agir` montre la phrase. */
export const reponsesAuRang = (agir: Outils['agir'], nom: string): readonly (readonly [texte: string, classe: string, faire: () => void])[] => [
  ['Plus tard', 'plat-r', () => void agir(refuserRang, 'C’est entendu. Le seigneur te le proposera de nouveau dans un an.')],
  ['J’accepte', 'principal', () => void agir(accepterRang, `C’est fait. Ton rang : ${nom}.`)],
];
