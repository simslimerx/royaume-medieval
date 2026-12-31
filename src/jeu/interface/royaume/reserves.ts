import type { EtatJeu } from '../../contrat';
import { GROUPES, type IdRessource, RESSOURCES } from '../../../donnees/ressources';
import { MEUBLES } from '../../../donnees/meubles';
import type { Vec } from '../../../rendu/contrat';
import { h } from '../dom';
import { icone } from '../icones';
import { ID_JOUEUR, ordonner, promisA, tableRangement } from '../lectures';
import { type LigneStock, type VueRoyaume, joursEnMots, parRubrique } from './donnees';
import type { RubriqueEntrepots } from './entrepots';
import { compterGardes, enReserve } from '../construire/enReserve';
import type { Outils, Rubrique } from './outils';
import { type CaseStandard, type Quantite, direQuantite, manqueDe } from './standard';

/** Un endroit où l'on garde quelque chose, avec les cultures (la durée se sait) ou sans. */
interface Endroit {
  id: string;
  /** « Coffre ». */
  nom: string;
  /** « Maison 1 », « dehors ». */
  batiment?: string;
  ou: Vec;
  occupe: number;
  capacite?: number;
  /** À terre, dans aucun rangement. */
  tas: boolean;
  /** `garde` : « 3 jours », « 2 ans » ; absente : cela ne se perd pas. */
  contenu: { id: IdRessource; nom: string; quantite: number; garde?: string; jours?: number }[];
}
const TITRES: Readonly<Record<string, string>> = { [GROUPES.primaire]: 'Matières', [GROUPES.construction]: 'Matériaux' };
/** Le râtelier et l'écrin se posent dans une maison ; le reste, dehors. */
const POSER = { un: 'Pose un autre rangement', plusieurs: 'Pose d’autres rangements' } as const;
/** Au-delà, ce qui s'abîme par terre ne presse pas : la page n'en parle pas dans « À faire ». */
const PRESSE = 12;
/** Un an de jeu : au-delà, cela « se garde », en deçà il en reste « encore » tant. */
const LONGTEMPS = 48;
const duree = (c: Endroit['contenu'][number]): string | undefined => c.garde && `${c.jours! >= LONGTEMPS ? 'se garde' : 'encore'} ${c.garde}`;
const majuscule = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);
const enListe = (l: readonly string[]): string => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} et ${l.at(-1)}`);
const entier = (q: number): number => Math.floor(q + 1e-6);

/** La page « Réserves » : ce qui presse, les ressources en cases, puis où et combien. L'écran d'un lieu (`entrepots.ts`) prend sa place quand on en règle un. */
export function creerReserves(o: Outils, page: () => VueRoyaume | null, entrepots: RubriqueEntrepots): Rubrique {
  const { std, nombre } = o;
  let dernier: EtatJeu | null = null;
  /** « Tout montrer » : le temps de la partie, même en quittant la page. */
  let toutes = false;
  let table = false;

  function endroits(v: VueRoyaume): Endroit[] {
    if (v.garde) return v.garde.lieux.flatMap((l) => l.reserves.map((r): Endroit => ({ id: r.stockId, nom: r.nom, batiment: l.id === 'dehors' ? 'dehors' : l.nom, ou: { x: r.x, y: r.y }, occupe: r.occupe, tas: r.nom === 'Tas', ...(r.capacite !== undefined && { capacite: r.capacite }), contenu: r.contenu.map((d) => ({ id: d.ressource, nom: d.nom, quantite: d.quantite, ...(d.jours !== undefined && { garde: d.garde, jours: d.jours }) })) })));
    return v.rangements.map((r): Endroit => ({ id: r.id, nom: r.nom, ou: r.ou, occupe: r.occupe, tas: r.nom === 'Tas à terre', ...(r.capacite !== undefined && { capacite: r.capacite }), contenu: r.contenu }));
  }
  /** « Coffre, Maison 1 ». */
  const nomEntier = (e: Endroit): string => [e.nom, e.batiment === 'dehors' ? undefined : e.batiment].filter(Boolean).join(', ');
  const plein = (e: Endroit): boolean => !e.tas && !!e.capacite && e.occupe >= e.capacite - 1e-6;
  const ranger = (v: VueRoyaume, cle: string): HTMLElement | null => (o.peutAgir && v.garde?.ranger ? std.bouton({ texte: 'Ranger', cle, dit: 'Tout ranger', faire: () => void o.agir((e) => ordonner(e, ID_JOUEUR, { genre: 'ranger' }), 'Ton personnage va tout rentrer.') }) : null);

  function aFaire(v: VueRoyaume, l: readonly Endroit[]): HTMLElement[] {
    const pleins = l.filter(plein);
    const tas = l.filter((e) => e.tas && e.contenu.length);
    const noms = [...new Set(pleins.map((e) => e.nom.toLowerCase()))];
    // À terre, dans l'ordre de ce qu'il y a le plus.
    const parTerre = new Map<string, number>();
    for (const e of tas) for (const c of e.contenu) parTerre.set(c.nom, (parTerre.get(c.nom) ?? 0) + c.quantite);
    const sortes = [...parTerre].sort((a, b) => b[1] - a[1]).map(([nom]) => nom.toLowerCase());
    return [
      ...(v.garde?.perd ?? []).flatMap((p) => {
        // Là où elle tient le moins longtemps ; puis ce que conseille le jeu, sans répéter le bouton.
        const pire = l.flatMap((e) => e.contenu.filter((c) => c.id === p.ressource && c.garde)).sort((a, b) => a.jours! - b.jours!)[0];
        if (!pire || Math.round(pire.jours!) > PRESSE) return [];
        const cle = `a-faire/perd/${p.ressource}`;
        const conseil = p.conseil?.deja ? `Il y a de la place : ${p.conseil.nom.toLowerCase()}` : majuscule(p.phrase.replace(/\.$/, '').split(/[\u00a0 ]: /)[1] ?? '');
        // Rien où la mettre encore : on pose d'abord le bon rangement, un meuble ou un abri.
        const neuf = p.conseil && !p.conseil.deja ? p.conseil : null;
        const aPoser = neuf && o.mener ? std.bouton({ texte: 'Poser', cle, dit: `Poser : ${neuf.nom.toLowerCase()}`, faire: () => o.mener!(Object.hasOwn(MEUBLES, neuf.type) ? 'ranger' : 'abris', undefined, neuf.type) }) : null;
        return std.ligne({ dessin: o.dessinRes('perd', p.ressource), titre: `${p.nom} : encore ${pire.garde}`, ...(conseil && { sous: { court: conseil, entier: p.phrase } }), mal: true, boutons: [aPoser ?? ranger(v, cle) ?? std.voir(cle, p.nom, p.ou)] });
      }),
      ...(pleins.length ? [std.ligne({ dessin: icone('reserve'), titre: `Plein : ${enListe(noms)}`, sous: pleins.length > 1 ? POSER.plusieurs : POSER.un, mal: true, boutons: [o.mener ? std.bouton({ texte: 'Poser', cle: 'a-faire/plein', dit: 'Poser un rangement de plus', faire: () => o.mener!('abris') }) : null] })] : []),
      ...(tas.length && ranger(v, '') ? [std.ligne({ dessin: icone('reserve'), titre: `${tas.length} tas par terre`, sous: majuscule(enListe(sortes.length > 3 ? [...sortes.slice(0, 2), 'autres'] : sortes)), mal: true, boutons: [ranger(v, 'tout-ranger')] })] : []),
    ];
  }

  function uneCase(l: LigneStock, lieux: readonly Endroit[]): CaseStandard {
    const q: Quantite = { a: l.quantite, ...(l.manque && { faut: l.quantite + l.manque }) };
    const la = lieux.flatMap((e) => e.contenu.filter((c) => c.id === l.id).map((c) => ({ e, c }))).sort((a, b) => b.c.quantite - a.c.quantite);
    const aucune = !l.quantite && !manqueDe(q);
    return {
      cle: `reserve/${l.id}`, dessin: o.dessinRes('reserve', l.id), quantite: q, petit: l.nom, classe: 'ouvrage-std', pale: aucune, dit: `${direQuantite(l.nom, q)}. ${aucune ? 'D’où cela vient' : 'Où elle se trouve'}`,
      detail: () => [
        ...[std.manque(q, 'Pour tes chantiers', [l.pour ? std.voir(`manque/${l.id}`, 'le chantier qui attend', l.pour) : null])].flatMap((x) => x ?? []),
        ...la.map(({ e, c }) => std.ligne({ titre: e.tas ? 'Tas par terre' : e.nom, sous: [e.batiment, duree(c)].filter(Boolean).join(', '), boutons: [h('b', 'total-std', c.quantite < 1 ? '< 1' : nombre(entier(c.quantite))), std.voir(`reserve/${l.id}/${e.id}`, nomEntier(e), e.ou)] })),
        ...(la.length ? [] : [std.ligne({ titre: 'D’où cela vient', sous: provenance(l) })]),
      ],
    };
  }
  /** Celle qu'un chantier réclame sans qu'on en ait vient aussi de quelque part. */
  const provenance = (l: LigneStock): string => (l.quantite ? '' : l.ou ?? parRubrique([], true, !!page()?.mineraux).flatMap((g) => g.lignes).find((x) => x.id === l.id)?.ou ?? 'On ne sait pas encore').replace(/ · (.)/g, (_, x: string) => `, ${x.toLowerCase()}`);

  function rangements(l: readonly Endroit[]): { droite: string; dedans(): HTMLElement[] } {
    const poses = l.filter((e) => !e.tas);
    const tas = l.filter((e) => e.tas);
    const pleins = poses.filter(plein).length;
    const dire = (c: Endroit['contenu']): string => c.map((d) => `${d.nom} ${d.quantite < 1 ? 'moins de 1' : nombre(entier(d.quantite))}${d.garde ? `, ${d.garde}` : ''}`).join(' · ') || 'Vide';
    const enTas = new Map<IdRessource, Endroit['contenu'][number]>();
    for (const c of tas.flatMap((e) => e.contenu)) enTas.set(c.id, { id: c.id, nom: c.nom, quantite: (enTas.get(c.id)?.quantite ?? 0) + c.quantite });
    const parTerre = [...enTas.values()].sort((a, b) => b.quantite - a.quantite);
    const promis = tas.flatMap((e) => (dernier && promisA(dernier, e.id)) || []);
    return {
      droite: `${poses.length}${pleins ? `, dont ${pleins} plein${pleins > 1 ? 's' : ''}` : ''}`,
      dedans: () => [
        ...poses.map((e) => std.ligne({ dessin: e.contenu[0] ? o.dessinRes(`garde/${e.id}`, e.contenu[0].id) : icone('reserve'), titre: nomEntier(e), sous: dire(e.contenu), ...(e.capacite && { jauge: [e.occupe / e.capacite, plein(e) ? 'mal' : ''] as const }),
          boutons: [h('b', 'total-std', e.capacite ? `${nombre(entier(e.occupe))}/${nombre(e.capacite)}` : nombre(entier(e.occupe))), std.voir(`garde/${e.id}`, nomEntier(e), e.ou)] })),
        ...(tas.length ? [std.ligne({ dessin: parTerre[0] ? o.dessinRes('garde/tas', parTerre[0].id) : icone('reserve'), titre: `${tas.length} tas par terre`, sous: [dire(parTerre), ...new Set(promis)].join('. '),
          boutons: [h('b', 'total-std', nombre(entier(parTerre.reduce((n, c) => n + c.quantite, 0)))), std.voir('garde/tas', 'un tas par terre', tas[0]!.ou)] })] : []),
        ...(l.length ? [] : [o.vide('Aucune réserve.')]),
      ],
    };
  }
  /** Les filons de la mine, les pierres à tailler, les filons connus dehors, la terre de côté ; null : rien de tout cela. */
  function mine(v: VueRoyaume): { droite: string; dedans(): HTMLElement[] } | null {
    const etages = v.mineraux?.etages ?? [];
    const pierres = v.mineraux?.pierres ?? [];
    const n = etages.reduce((k, e) => k + e.filons.length, 0) + v.filons.length;
    if (!n && !pierres.length && !v.terreDeCote) return null;
    const un = (x: number, mot: string): string => `${nombre(x)} ${mot}${x > 1 ? 's' : ''}`;
    return {
      droite: n ? un(n, 'filon') : pierres.length ? un(pierres.length, 'pierre') : '',
      dedans: () => [
        ...etages.flatMap((e) => e.filons.map((f) => std.ligne({ dessin: o.dessinRes(`mine/${f.id}`, f.ressource), titre: `${RESSOURCES[f.ressource].nom}, étage −${Math.abs(e.n)}`, sous: `Il reste ${nombre(Math.ceil(f.reste))} sur ${nombre(f.taille)}`, ...(f.raison && { note: f.raison }), jauge: [f.reste / Math.max(1, f.taille)] }))),
        ...v.filons.map((f, i) => std.ligne({ dessin: o.dessinRes(`filon/${i}`, f.ressource), titre: RESSOURCES[f.ressource].nom, ...(f.raison ? { note: f.raison } : { sous: { pauvre: 'Un filon pauvre', bon: 'Un bon filon', riche: 'Un filon riche' }[f.richesse] }), boutons: [std.voir(`filon/${i}`, 'le filon', f)] })),
        ...pierres.map((p) => std.ligne({ dessin: o.dessinRes('tailler', p.brute), titre: `${p.nom} à tailler`, sous: `${nombre(entier(p.brutes))} ${p.brutes >= 2 ? 'morceaux bruts' : 'morceau brut'}, il en faut ${nombre(p.nombre)} pour une pierre. Déjà taillées : ${nombre(entier(p.finies))}`, ...(p.raison && { note: p.raison }) })),
        ...(v.terreDeCote ? [std.ligne({ dessin: icone('pelle'), titre: 'Terre de côté', sous: `De quoi combler ${nombre(v.terreDeCote)} m²` })] : []),
      ],
    };
  }
  /** Un bouton clair, aussi large que ses mots, qui montre ou replie. */
  const bascule = (cle: string, la: boolean, ouvrir: string, fermer: string, faire: () => void): HTMLElement => {
    const b = std.bouton({ texte: la ? fermer : ouvrir, cle, dit: la ? fermer : ouvrir, clair: true, faire });
    b.classList.add('large');
    b.setAttribute('aria-expanded', String(la));
    return b;
  };
  function ouVaQuoi(v: VueRoyaume): HTMLElement {
    const places = v.mineraux?.places ?? [];
    return h('section', '', h('h2', '', 'Où va quoi ?'), bascule('table', table, 'Voir ce qui se garde, et où', 'Replier', () => { table = !table; o.peindre(); }),
      table ? h('div', 'cadre-r',
        ...places.map((p) => std.ligne({ dessin: o.dessinRes(`place/${p.type}`, p.ressources[0]!), titre: p.nom, sous: `${majuscule(p.ou)}, ${nombre(p.place)} places : ${p.ressources.map((x) => RESSOURCES[x].nom.toLowerCase()).join(', ')}` })),
        ...tableRangement().map((l) => std.ligne({ dessin: o.dessinRes('table', l.ressource), titre: l.nom, sous: `${l.meubles.slice(0, 3).map((m) => `${m.nom} : ${m.garde}`).join(' · ') || 'À l’abri'} · par terre : ${l.durees.dehors.garde}` }))) : null);
  }
  /** Les meubles déjà faits : une seule ligne, « Voir » ouvre Construire dessus. */
  function meublesFaits(): HTMLElement | null {
    const l = dernier && o.mener ? enReserve(dernier) : [];
    if (!l.length) return null;
    const noms = l.map((x) => (x.combien > 1 ? `${x.nom.toLowerCase()} (${x.combien})` : x.nom.toLowerCase()));
    return h('section', '', h('h2', '', 'Meubles'), h('div', 'cadre-r', std.ligne({
      dessin: o.dessinRes('meubles-faits', 'meubles'), titre: `Meubles en réserve : ${nombre(compterGardes(l))}`, sous: { court: majuscule(noms.length > 3 ? `${noms.slice(0, 2).join(', ')} et d’autres` : enListe(noms)), entier: `Déjà faits, il reste à les placer : ${enListe(noms)}.` },
      boutons: [std.bouton({ texte: 'Voir', cle: 'meubles-faits', dit: 'Voir les meubles en réserve, dans Construire', faire: () => o.mener!('reserve') })],
    })));
  }
  return {
    lire(etat) {
      dernier = etat;
      return entrepots.lire(etat);
    },
    presse(etat) {
      dernier = etat;
      const v = page();
      return v ? aFaire(v, endroits(v)).length : 0;
    },
    corps() {
      if (entrepots.ouverte) return entrepots.corps();
      const v = page()!;
      const lieux = endroits(v);
      const groupes = parRubrique(v.reserves, toutes, !!v.mineraux);
      const titre = (t: string): string => (t === GROUPES.nourriture ? `À manger : ${joursEnMots(v.nourriture)}` : TITRES[t] ?? t);
      const [r, m, garder] = [rangements(lieux), mine(v), entrepots.lieux()];
      return std.page('reserves-r', std.aFaire(aFaire(v, lieux)), meublesFaits(),
        ...(groupes.length ? groupes.map((g) => h('section', '', h('h2', '', titre(g.titre)), std.cases('reserves', g.lignes.map((l) => uneCase(l, lieux))))) : [o.vide('Les réserves sont vides.')]),
        h('div', 'suite-r', bascule('toutes', toutes, 'Tout montrer', 'Montrer seulement ce que j’ai', () => { toutes = !toutes; o.peindre(); })),
        h('section', '', h('h2', '', 'Où et combien'), std.rangees([
          { cle: 'rangements', titre: 'Rangements', ...r },
          ...(garder ? [{ cle: 'garder', titre: 'Quantités à garder', ...garder }] : []),
          ...(m ? [{ cle: 'mine', titre: 'Mine et pierres', ...m }] : []),
        ])), ouVaQuoi(v));
    },
    reculer: () => entrepots.reculer(),
    ouvrir: (sujet) => entrepots.ouvrir(sujet),
  };
}
