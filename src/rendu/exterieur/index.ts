import { EXTERIEUR, ficheExterieur } from '../../donnees/exterieur';
import type { JeuneArbre } from '../../donnees/croissance';
import { ficheMobilier } from '../../donnees/mobilier';
import { hacher } from '../alea';
import type { EtatAtelier } from '../mobilier/ateliers';
import type { FeuilletAffiche } from '../chantiers/babillard';
import type { ObjetScene, Vec } from '../contrat';
import { creerMobilier, creerTraceMobilier } from '../mobilier';
import { boite } from '../formes';
import { placer } from '../volume';
import { arbreBleu, chene, hetre } from './arbres';
import { bouleau, sapin, saule } from './arbres-bois';
import { cerisier, olivier, pommier } from './arbres-fruitiers';
import { bordureFleurs, rangVigne } from './bordures';
import { fougere, herbesHautes, roseaux } from './herbes';
import { lampadaire } from './luminaires';
import { coquelicots, lavande, marguerites, roses, tournesols, tulipes } from './massifs';
import { bacFleurs, potager } from './potager';
import { type OptionsNeige, enneiger } from './neige';
import { pin } from './pin';
import { ficheJeune, tuteur } from './jeunes';
import { LEGERES, type PalierUsure, creerClotureCouchee, creerEpouvantailCouche, palierUsure, vieillir } from './abimes';
import { type Fourniture, type MorceauBati, type Plage, bandeAutour, cran, decoupe, faites, fournir, longueur, manques, tendre, unir } from './au-metre';
import { type PortailADessiner, coteePoteau, creerArche, creerPoteaux, entre, peindrePoteau, percer } from './portails';
import type { DessinPose, DessinTrace, ObjetDehors, PortionTrace, VoisinTrace } from './registre';
import { rocher } from './rochers';
import { routeGravier, routePavee, routeTerre } from './routes';
import { cloturePiquets, haie, muretPierre } from './traces';
import { buisson, massifFleurs } from './vegetation';

export { PORTEE_CARREFOUR } from './carrefours';
export { DEBORD_PONT, type OptionsPont, type PontADessiner, creerPont, emprisePont } from './ponts';
export { type CloturePortee, type PortailADessiner, creerBattant, partPortail } from './portails';
export { type MorceauBati, cleBati } from './au-metre';
export { type OptionsCouchee, type PalierUsure, creerClotureCouchee, creerEpouvantailCouche, palierUsure } from './abimes';
export type { PortionTrace, VoisinTrace } from './registre';

type Ids<M extends string> = { [K in keyof typeof EXTERIEUR]: (typeof EXTERIEUR)[K]['mode'] extends M ? K : never }[keyof typeof EXTERIEUR];

/** Une entrée par objet du catalogue : TypeScript signale celle qui manquerait. */
const POSES: Record<Ids<'pose'>, DessinPose> = {
  chene,
  arbre_bleu: arbreBleu,
  buisson,
  massif_fleurs: massifFleurs,
  lampadaire,
  bouleau,
  sapin,
  saule,
  pommier,
  cerisier,
  olivier,
  fougere,
  herbes_hautes: herbesHautes,
  roseaux,
  rocher,
  potager,
  bac_fleurs: bacFleurs,
  marguerites,
  coquelicots,
  roses,
  lavande,
  tulipes,
  tournesols,
  hetre,
  pin,
};

const TRACES: Record<Ids<'trace'>, DessinTrace> = {
  cloture_piquets: cloturePiquets,
  muret_pierre: muretPierre,
  haie,
  bordure_fleurs: bordureFleurs,
  rang_vigne: rangVigne,
  route_terre: routeTerre,
  route_gravier: routeGravier,
  route_pavee: routePavee,
};

/** Leur dessin porte déjà sa neige : touffe par touffe, ou dans les ornières. */
const NEIGE_PROPRE: ReadonlySet<string> = new Set(['buisson', 'haie', 'bordure_fleurs', 'route_terre', 'route_gravier', 'route_pavee']);
/** Ce que retiennent les plantes trop fines pour garder un manteau, et le fer. */
const FORCE_NEIGE: Record<string, number> = { herbes_hautes: 0.72, roseaux: 0.6, fougere: 0.85, rang_vigne: 0.8, potager: 0.84, massif_fleurs: 0.74, roses: 0.74, tulipes: 0.7, lavande: 0.74, tournesols: 0.74, marguerites: 0.8, coquelicots: 0.8, lampadaire: 0.9, cloture_piquets: 0.92, muret_pierre: 0.95 };

/** Planches de terre : la neige y reste blanche, les sillons s'y devinent à peine. */
const TERREUX: ReadonlySet<string> = new Set(['potager', 'massif_fleurs', 'roses', 'tulipes', 'lavande', 'tournesols', 'marguerites', 'coquelicots', 'bac_fleurs']);

/** Trop fins pour un cerne : il en ferait des taches d'encre. */
const SANS_CERNE: ReadonlySet<string> = new Set(['herbes_hautes', 'roseaux', 'fougere', 'rang_vigne', 'marguerites', 'coquelicots']);

function sousLaNeige(type: string, objets: ObjetDehors[], o: OptionsNeige): ObjetScene[] {
  if (NEIGE_PROPRE.has(type)) return objets;
  // La couronne des arbres s'en charge elle-même ; seul leur pied passe par ici.
  const arbre = ficheExterieur(type)?.categorie === 'arbre';
  return objets.map((q) => (arbre && q.couche === 'exterieurHaut' ? q : enneiger(q, { ...o, force: FORCE_NEIGE[type] ?? 1, ...(TERREUX.has(type) ? { trace: 0.4 } : {}), cerne: !SANS_CERNE.has(type) })));
}

/** Modèle demandé, ou tiré de la graine s'il n'est pas précisé. */
const choisirModele = (demande: number | undefined, graine: number, nb: number): number =>
  demande === undefined ? Math.floor(hacher(graine, 91) * nb) : ((Math.floor(demande) % nb) + nb) % nb;

/** Objet posé, mobilier urbain compris ; (x, y) = pied du tronc ou du poteau. Sans graine, elle vient de la position. */
export function creerExterieur(
  type: string,
  x: number,
  y: number,
  angle: number,
  options: { graine?: number; modele?: number; echelle?: number; teinte?: string; texte?: string; decroche?: boolean; plein?: number; feu?: 'garni' | 'vide'; fume?: boolean; atelier?: EtatAtelier; avance?: number; contenu?: string; stock?: Readonly<Record<string, number>>; feuilles?: number | readonly FeuilletAffiche[]; /** Fougère, herbes hautes, roseaux : part fauchée, 0..1 (`fauchee` de la simulation). Sans effet ailleurs. */ fauchee?: number; /** Épouvantail renversé par la tempête (`degats`). Sans effet ailleurs. */ couche?: boolean; /** Arbre qui grandit encore. */ jeune?: JeuneArbre } = {},
): ObjetScene[] {
  if (options.couche && type === 'epouvantail') {
    const graine = options.graine ?? Math.floor(hacher(x, y, 17) * 100000);
    return creerEpouvantailCouche({ graine, modele: choisirModele(options.modele, graine, ficheExterieur(type)!.modeles.length) }).map((o) => placer(o, x, y, angle, options.echelle ?? 1));
  }
  if (ficheMobilier(type)) return creerMobilier(type, x, y, angle, options);
  const fiche = ficheExterieur(type);
  if (!fiche || fiche.mode !== 'pose') throw new Error(`Objet d'extérieur à poser inconnu : ${type}`);
  const graine = options.graine ?? Math.floor(hacher(x, y, 17) * 100000);
  const modele = choisirModele(options.modele, graine, fiche.modeles.length);
  if (options.jeune && fiche.categorie === 'arbre') {
    const petite = ficheJeune(fiche, options.jeune);
    const e = Math.max(petite.rayon * 1.5, 0.7) + 0.3;
    const dessin = [...POSES[type as Ids<'pose'>]({ fiche: petite, graine, modele, teinte: options.teinte, jeune: options.jeune }), ...tuteur(options.jeune, graine, petite.rayon)];
    return sousLaNeige(type, dessin, { boite: { x0: -e, y0: -e, x1: e, y1: e }, graine }).map((o) => placer(o, x, y, angle, options.echelle ?? 1));
  }
  const r = Math.max(fiche.rayon * 1.5, fiche.portee ?? 0) + (fiche.portee ? fiche.rayon * 1.6 : 0.3);
  const objets = POSES[type as Ids<'pose'>]({ fiche, graine, modele, teinte: options.teinte, ...(options.fauchee && { fauchee: options.fauchee }) });
  return sousLaNeige(type, objets, { boite: { x0: -r, y0: -r, x1: r, y1: r }, graine }).map((o) => placer(o, x, y, angle, options.echelle ?? 1));
}

/**
 * Objet tracé, mobilier urbain compris, le long d'une ligne (m). Un tracé trop court pour exister ne renvoie rien.
 *
 * Pour les routes seulement :
 * - `voisins` : les AUTRES routes qui passent à moins de `PORTEE_CARREFOUR` mètres, en entier et dans le même repère.
 *   Les matières se mêlent alors au croisement, quel que soit l'ordre des tracés. Le reste est ignoré.
 * - `portails` (clôtures et haies) : la clôture est percée, avec ses poteaux et l'arche des haies, SANS battant (voir `creerBattant`).
 * - `bati` (clôtures et haies) : ce que rend `troncons(etat, id)`. Ce qui est fait est à sa place définitive ; le reste, en piquets et cordeau.
 * - `usure` (piquets, tressée) : 0 neuve à 1 à bout, soit `1 - etatCloture(etat, id)`. Trois paliers (`palierUsure`).
 * - `couche` (piquets, tressée) : bouts renversés, les `a` et `b` de `degats(etat)` dans le repère du tracé. Ceux qui ne sont pas dessus sont ignorés.
 * - `portion` : ne peindre qu'un morceau d'un long tracé (donné entier) ; les morceaux se raccordent sans trace.
 */
export function creerTrace(type: string, trace: Vec[], options: { graine?: number; modele?: number; ferme?: boolean; texte?: string; voisins?: readonly VoisinTrace[]; portion?: PortionTrace; portails?: readonly PortailADessiner[]; bati?: readonly MorceauBati[] | null; usure?: number; couche?: readonly { a: Vec; b: Vec }[]; /** Rang de vigne : plus une grappe. */ vendange?: boolean } = {}): ObjetScene[] {
  if (options.couche?.length && LEGERES.has(type)) return creerClotureAbimee(type, trace, options.couche, options);
  if (options.bati) return creerTraceEnChantier(type, trace, options.bati, options);
  if (options.portails?.length) return creerCloturePercee(type, trace, options.portails, options);
  const palier = LEGERES.has(type) ? palierUsure(options.usure) : 0;
  if (ficheMobilier(type)) return enVieux(creerTraceMobilier(type, trace, options), palier, type, trace, options);
  const fiche = ficheExterieur(type);
  if (!fiche || fiche.mode !== 'trace') throw new Error(`Objet d'extérieur à tracer inconnu : ${type}`);
  const propre = trace.filter((p, i) => i === 0 || Math.hypot(p.x - trace[i - 1]!.x, p.y - trace[i - 1]!.y) > 0.01);
  const debut = propre[0];
  const fin = propre[propre.length - 1];
  const ferme = !!options.ferme && propre.length > 2;
  if (ferme && Math.hypot(debut!.x - fin!.x, debut!.y - fin!.y) < 0.01) propre.pop();
  if (!debut || propre.length < 2) return [];
  const graine = options.graine ?? Math.floor(hacher(debut.x, debut.y, 17) * 100000);
  const modele = choisirModele(options.modele, graine, fiche.modeles.length);
  const b = boite(propre);
  const m = fiche.largeur + 0.4;
  const objets = sousLaNeige(type, TRACES[type as Ids<'trace'>]({ fiche, type, trace: propre, graine, modele, ferme, voisins: options.voisins, portion: options.portion, ...(options.vendange && { vendange: true }), ...(palier && { palier }) }), { boite: { x0: b.x0 - m, y0: b.y0 - m, x1: b.x1 + m, y1: b.y1 + m }, graine: 1 });
  return enVieux(objets, palier, type, propre, { graine, ferme });
}

/** Le bois d'une vieille clôture, par-dessus son dessin. */
function enVieux(objets: ObjetScene[], palier: PalierUsure, type: string, trace: readonly Vec[], o: { graine?: number; ferme?: boolean }): ObjetScene[] {
  if (!palier) return objets;
  const b = boite(trace);
  const depart = trace[0]!;
  return objets.map((q) => vieillir(q, palier, { x0: b.x0 - 0.7, y0: b.y0 - 0.7, x1: b.x1 + 0.7, y1: b.y1 + 0.7 }, {
    graine: o.graine ?? Math.floor(hacher(depart.x, depart.y, 17) * 100000), ligne: o.ferme ? [...trace, depart] : trace, accrocs: type === 'cloture_tressee',
  }));
}

/** Clôture légère dont des bouts sont tombés : debout ailleurs, comme si ce qui manque restait à bâtir, et couchée là. */
function creerClotureAbimee(type: string, trace: Vec[], couche: readonly { a: Vec; b: Vec }[], options: NonNullable<Parameters<typeof creerTrace>[2]>): ObjetScene[] {
  const sans = { ...options, couche: undefined };
  const ferme = !!options.ferme && trace.length > 2;
  const ligne = ferme ? [...trace, trace[0]!] : trace;
  let total = 0;
  const tombe: Plage[] = [];
  for (let i = 1; i < ligne.length; i++) {
    const [p, q] = [ligne[i - 1]!, ligne[i]!];
    const l = Math.hypot(q.x - p.x, q.y - p.y);
    if (l < 1e-6) continue;
    const [ux, uy] = [(q.x - p.x) / l, (q.y - p.y) / l];
    // Seulement les bouts couchés sur ce côté-ci : la liste peut contenir ceux des autres clôtures.
    for (const c of couche) {
      const [s, t] = [c.a, c.b].map((m) => ({ le: (m.x - p.x) * ux + (m.y - p.y) * uy, hors: Math.abs((m.x - p.x) * uy - (m.y - p.y) * ux) })) as [{ le: number; hors: number }, { le: number; hors: number }];
      const [de, a] = [Math.max(0, Math.min(s.le, t.le)), Math.min(l, Math.max(s.le, t.le))];
      if (s.hors < 0.15 && t.hors < 0.15 && a - de > 0.2) tombe.push({ de: total + de, a: total + a });
    }
    total += l;
  }
  const plages = unir(tombe);
  if (!plages.length) return creerTrace(type, trace, sans);
  const graine = options.graine ?? Math.floor(hacher(trace[0]!.x, trace[0]!.y, 17) * 100000);
  const fait = (famille: string, de: number, a: number): MorceauBati => ({ famille, a: { x: 0, y: 0 }, b: { x: a - de, y: 0 }, de, etat: 'fait', part: 1 });
  const portails = (options.portails ?? []).map((p) => ({ de: p.ou - p.largeur / 2, a: p.ou + p.largeur / 2 }));
  const bati = options.bati ?? [...manques(unir(portails), total).map((p) => fait('trace', p.de, p.a)), ...portails.map((p) => fait('portail', p.de, p.a))];
  // Ce qui est tombé n'est plus debout ; un mètre à moitié bâti qui touche la brèche reste à faire.
  const debout = bati.flatMap((m): MorceauBati[] => {
    if (m.famille !== 'trace' || m.etat !== 'fait') return [m];
    const fin = m.de + longueur(m);
    return manques(plages.filter((p) => p.a > m.de && p.de < fin).map((p) => ({ de: Math.max(0, p.de - m.de), a: Math.min(fin, p.a) - m.de })), fin - m.de).map((p) => fait('trace', m.de + p.de, m.de + p.a));
  });
  return [
    ...plages.flatMap((p) => {
      const bout = entre(ligne, p);
      return bout.slice(1).flatMap((q, i) => creerClotureCouchee(type, bout[i]!, q, { graine: graine + Math.round(p.de * 10) + i, modele: choisirModele(options.modele, graine, ficheExterieur(type)!.modeles.length), usure: options.usure }));
    }),
    ...creerTraceEnChantier(type, trace, debout, { ...sans, graine }, plages),
  ];
}

/** Clôture ouverte à chaque portail : ses morceaux, puis les poteaux par-dessus leurs bouts. */
function creerCloturePercee(type: string, trace: Vec[], portails: readonly PortailADessiner[], options: { graine?: number; modele?: number; ferme?: boolean; usure?: number }): ObjetScene[] {
  const fiche = ficheExterieur(type);
  const depart = trace[0];
  if (fiche?.mode !== 'trace' || !depart) throw new Error(`Objet d'extérieur à tracer inconnu : ${type}`);
  const graine = options.graine ?? Math.floor(hacher(depart.x, depart.y, 17) * 100000);
  const modele = choisirModele(options.modele, graine, fiche.modeles.length);
  const ferme = !!options.ferme && trace.length > 2;
  const { morceaux, passages } = percer(type, fiche.largeur, trace, ferme, portails);
  if (!passages.length) return creerTrace(type, trace, { ...options, portails: [] });
  const cloture = { type, modele, graine };
  const cordon = (ligne: Vec[], largeur: number, g: number): ObjetScene[] => TRACES.haie({ fiche: { ...EXTERIEUR.haie, largeur }, type, trace: ligne, graine: g, modele, ferme: false });
  return [
    // Chaque morceau tire ses propres pieux : la même graine partout les ferait se répéter.
    ...morceaux.flatMap((m, i) => creerTrace(type, m, { graine: graine + i * 17, modele, usure: options.usure })),
    ...passages.flatMap((p) => enVieux([creerPoteaux(cloture, fiche.largeur, fiche.hauteur, p.portail.modele, p.a, p.b)], LEGERES.has(type) ? palierUsure(options.usure) : 0, '', [p.a, p.b], { graine })),
    ...(type === 'haie' ? passages.flatMap((p, i) => creerArche(p.portail.modele, p.a, p.b, fiche.largeur, cordon, graine + i)) : []),
  ];
}

const FOURNITURES: Record<string, Fourniture> = { muret_pierre: 'pierres', grille_fer: 'pierres', haie: 'plants', rang_vigne: 'plants' };

/** Clôture ou haie bâtie par endroits. `de` se compte le long du tracé, boucle fermée comprise. `tombe` : là, ni cordeau ni matériaux. */
function creerTraceEnChantier(type: string, trace: Vec[], bati: readonly MorceauBati[], options: { graine?: number; modele?: number; ferme?: boolean; portails?: readonly PortailADessiner[]; usure?: number; vendange?: boolean }, tombe: readonly Plage[] = []): ObjetScene[] {
  const fiche = ficheExterieur(type);
  const depart = trace[0];
  if (fiche?.mode !== 'trace' || !depart) throw new Error(`Objet d'extérieur à tracer inconnu : ${type}`);
  if (trace.length < 2) return [];
  const graine = options.graine ?? Math.floor(hacher(depart.x, depart.y, 17) * 100000);
  const modele = choisirModele(options.modele, graine, fiche.modeles.length);
  const ferme = !!options.ferme && trace.length > 2;
  const portails = options.portails ?? [];
  const ligne = ferme ? [...trace, depart] : trace;
  const total = ligne.reduce((s, p, i) => (i ? s + Math.hypot(p.x - ligne[i - 1]!.x, p.y - ligne[i - 1]!.y) : 0), 0);
  const cloture = { type, modele, graine };
  const t = coteePoteau(type, fiche.largeur);
  const plagesTrait = faites(bati, ['trace']);
  /** Un portail en train de se monter montre un poteau, puis les deux. */
  const montants = bati.filter((m) => m.famille === 'portail').flatMap((m) => {
    const fin = m.de + longueur(m);
    if (m.etat === 'fait') return [{ de: m.de - t, a: fin + t }];
    if (m.etat !== 'en_cours') return [];
    return [...(cran(m.part) >= 0.25 ? [{ de: m.de - t, a: m.de }] : []), ...(cran(m.part) >= 0.5 ? [{ de: fin, a: fin + t }] : [])];
  });
  const plein = unir([...plagesTrait, ...montants].map((p) => ({ de: Math.max(0, p.de), a: Math.min(total, p.a) })));
  // Chaque mètre de haie a sa date : ceux qui en sont au même point ne font qu'une haie.
  const pousses = [0, 0.25, 0.5, 0.75].flatMap((k) => unir(bati.filter((m) => m.famille === 'trace' && m.etat === 'pousse' && cran(m.part) === k).map((m) => ({ de: m.de, a: m.de + longueur(m) }))).map((p) => ({ ...p, part: k })));
  const reste = manques(unir([...plein, ...pousses]), total);
  const aTendre = tombe.length ? manques(unir([...plein, ...pousses, ...tombe]), total) : reste;
  const entier = { graine, modele, ferme, usure: options.usure, ...(options.vendange && { vendange: true }) };
  const res: ObjetScene[] = [];
  const r = fiche.largeur / 2 + 0.5;
  if (plein.length) {
    const chemin = (ctx: CanvasRenderingContext2D): void => {
      for (const p of plein) {
        // Un bout libre du tracé dépasse un peu ; une coupe, non.
        const bout = entre(ligne, p);
        bandeAutour(ctx, bout, r);
        for (const [q, libre] of [[bout[0]!, !ferme && p.de < 0.01], [bout[bout.length - 1]!, !ferme && p.a > total - 0.01], [bout[0]!, ferme && p.de < 0.01]] as const) if (libre) {
          ctx.moveTo(q.x + r, q.y);
          ctx.arc(q.x, q.y, r, 0, Math.PI * 2);
          ctx.closePath();
        }
      }
    };
    res.push(...creerTrace(type, trace, { ...entier, portails }).map((o) => decoupe(o, chemin)));
    // L'ombre tombe à côté de l'ouvrage : elle vient de clôtures aussi longues que ce qui est debout.
    const debout = [
      ...plagesTrait.flatMap((p) => creerTrace(type, entre(ligne, p), { graine, modele, usure: options.usure })),
      ...portails.flatMap((p) => (montants.some((m) => m.de < p.ou && m.a > p.ou) ? percer(type, fiche.largeur, trace, ferme, [p]).passages.map((q) => creerPoteaux(cloture, fiche.largeur, fiche.hauteur, p.modele, q.a, q.b)) : [])),
    ];
    for (const o of debout) if (o.dessinerOmbre) res.push({ couche: o.couche, dessiner: () => undefined, dessinerOmbre: (ctx, env) => o.dessinerOmbre!(ctx, env) });
  }
  // Une haie plantée est basse et mince ; elle s'étoffe par quarts.
  if (type === 'haie') for (const m of pousses) {
    const k = 0.4 + 0.6 * m.part;
    const jeune = { ...EXTERIEUR.haie, largeur: EXTERIEUR.haie.largeur * k, hauteur: EXTERIEUR.haie.hauteur * k };
    res.push(...TRACES.haie({ fiche: jeune, type, trace: entre(ligne, m), graine: graine + Math.round(m.de * 10), modele, ferme: false }));
  }
  /** Coupe au milieu du travail : un poteau y tient le bout, ou les pierres attendent la suite. */
  const fronts = plagesTrait.flatMap((p) => [[p.de, 1], [p.a, -1]] as const).filter(([s]) => !(s < 0.05 || s > total - 0.05) && reste.some((q) => Math.abs(q.de - s) < 0.06 || Math.abs(q.a - s) < 0.06)
    && !portails.some((p) => Math.abs(Math.abs(s - p.ou) - p.largeur / 2) < 0.06));
  const m = fiche.largeur + 0.9;
  const b = boite(ligne);
  const travaux: ObjetScene = {
    couche: 'exterieurBas',
    dessiner(ctx) {
      for (const p of aTendre) tendre(ctx, entre(ligne, p), graine + Math.round(p.de * 10));
      for (const [s, sens] of fronts) {
        const [q, v] = [entre(ligne, { de: s, a: s })[0]!, entre(ligne, { de: Math.max(0, s - 0.05), a: Math.min(total, s + 0.05) })];
        const angle = Math.atan2(v[v.length - 1]!.y - v[0]!.y, v[v.length - 1]!.x - v[0]!.x);
        ctx.save();
        ctx.translate(q.x, q.y);
        ctx.rotate(angle);
        if (type === 'muret_pierre' || type === 'grille_fer') fournir(ctx, 'pierres', { x: -sens * 0.12, y: 0 }, Math.PI / 2, graine + Math.round(s * 10));
        else if (type !== 'haie') peindrePoteau(ctx, cloture, sens * 0.05, t * 0.9, sens, false);
        ctx.restore();
      }
      // De quoi continuer, posé sur le tracé : au bord de l'ouvrage, sinon au départ.
      for (const p of aTendre.slice(0, 3)) if (p.a - p.de > 1.6) {
        const s = plein.some((q) => Math.abs(q.de - p.a) < 0.1) && !plein.some((q) => Math.abs(q.a - p.de) < 0.1) ? p.a - 0.95 : p.de + 0.95;
        const v = entre(ligne, { de: s - 0.1, a: s + 0.1 });
        fournir(ctx, FOURNITURES[type] ?? 'perches', v[0]!, Math.atan2(v[v.length - 1]!.y - v[0]!.y, v[v.length - 1]!.x - v[0]!.x), graine + 5);
      }
    },
  };
  const vieux = aTendre.length || !LEGERES.has(type) ? 0 : palierUsure(options.usure);
  if (reste.length || fronts.length) res.push(enneiger(enVieux([travaux], vieux, '', ligne, { graine })[0]!, { boite: { x0: b.x0 - m, y0: b.y0 - m, x1: b.x1 + m, y1: b.y1 + m }, graine: 1, force: 0.6 }));
  return res;
}
