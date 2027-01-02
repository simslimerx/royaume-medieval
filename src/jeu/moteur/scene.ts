import { jeuneDe } from '../../modele/croissance';
import type { Carte, Climat, OptionsTerrain } from '../../carte/contrat';
import { estDecouvert, etatsOuvertures, etatsPortails, lieuxDecouverts, objetsDecroches, portailsPlaces, sauvagesDuBloc } from '../../modele';
import type { ObjetScene } from '../../rendu/contrat';
import { estRocherSauvage, creerLieu, creerRocherSauvage } from '../../rendu/nature';
import { guesDe } from '../../carte/gues';
import { Fouille, MONTAGNE } from './fouilles';
import { enRoche, peindreEtage, peindreTerrain } from './fouilles-dessin';
import type { Boite } from '../../rendu/formes';
import { creerExterieur, creerTrace } from '../../rendu/exterieur';
import { creerDallages } from '../../rendu/exterieur/dallages';
import { creerPont, emprisePont } from '../../rendu/exterieur/ponts';
import { creerBattant } from '../../rendu/exterieur/portails';
import { creerFeuDeToit, creerMaison } from '../../rendu/maison';
import { creerMeuble } from '../../rendu/meubles';
import { centreAuSol, creerAuraJoueur, creerPersonnage } from '../../rendu/personnages';
import { creerTraces, milieuDuTerrain, tassement } from '../../rendu/nature/traces';
import { ID_JOUEUR, attelage, etapeMaison, gens, lignesTendues, pourDessin, traces } from '../../simulation';
import { figuresAttelage, lancer } from './attelages';
import { ETAPES, situer } from './etapes';
import { placer } from '../../rendu/volume';
import type { Affichage, EtatJeu, MeublePose } from '../contrat';
import { garnirRatelier } from '../../rendu/outils';
import { solFoule } from './empreintes';
import { creerSentiersHerbe } from '../../rendu/terrain/sentiers';
import { objetSol, solsEnAttente } from './atelier';
import { ilotsDe } from './dallages';
import { A_CONDUIT, repartir } from './placement';
import { seTouchent } from './camera';
import { blocsNature } from './nature';
import { PALIER_FORET } from './foret';
import { Recolte, aRamasser } from './recolte';
import { objetsRecolte } from './recolte-dessin';
import { objetsCaravane } from './caravane-dessin';
import { coucher, peindreDormeur } from './dormeurs';
import { graineHalte } from './halte';
import { Vie, toitFini } from './vie';
import { creerPre } from '../../rendu/elevage/pre';
import { creerBornage, creerCarreau, creerHalteMarchand, creerHutte, creerMaisonEnChantier } from '../../rendu/chantiers';
import { angleDe, poseEboulis, poseSauvage, posesTraces } from './sujets';

export const ETE: Climat = { saison: 'ete', jourDeSaison: 7, annee: 1, poids: { printemps: 0, ete: 1, automne: 0, hiver: 0 }, neige: 0, gel: 0 };

/** Partie sur la carte : seulement ce qui touche `zone`. */
export interface MorceauDeCarte {
  carte: Carte;
  zone: Boite;
  options: OptionsTerrain;
}

/**
 * L'état du jeu sous forme d'objets pour `rendreScene` : le rendu de RÉFÉRENCE, lent mais exact.
 * Sert au banc d'essai (comparaison) et de secours si WebGL 2 manque.
 */
export function sceneReference(recu: EtatJeu, opaciteToit: (maisonId: string) => number, morceau?: MorceauDeCarte, montagneOuverte = false, etage?: Affichage['etage']): ObjetScene[] {
  const etat = pourDessin(recu);
  const { places } = repartir(etat, objetsDecroches(etat));
  const { largeur, hauteur, graine } = etat.terrain;
  const fouille = new Fouille();
  if (morceau) fouille.suivre(etat, montagneOuverte ? [MONTAGNE] : [], etat.simulation?.personnes.find((p) => p.id === ID_JOUEUR), etage);
  const travail = new Recolte();
  const vie = new Vie();
  if (morceau) {
    travail.suivre(etat, 0);
    vie.suivre(etat, 0, 0);
  }
  const remplaces = new Set(travail.liste.flatMap((q) => q.cache ?? []));
  const objets: ObjetScene[] = morceau ? nature(etat, morceau, remplaces, fouille) : [objetSol(largeur, hauteur, graine)];
  const sols = ilotsDe(etat.dallages ?? []).flatMap((i) => creerDallages(i.dallages));
  objets.splice(1, 0, ...sols);
  const regarde = fouille.vue?.etage;
  if (morceau && regarde) {
    const { zone: z, carte, options } = morceau;
    const roche: ObjetScene = {
      couche: 'sol',
      dessiner(ctx) {
        ctx.save();
        ctx.translate(z.x0, z.y0);
        peindreEtage(ctx as CanvasRenderingContext2D, carte, fouille.vue!, z.x0, z.y0, z.x1 - z.x0, z.y1 - z.y0, options);
        ctx.restore();
      },
    };
    // Au fond, rien du pays : la roche, les tas et les gens de cet étage.
    if (regarde.n < -1) return [...objets.slice(0, 1 + sols.length), roche, ...auFond(etat, morceau, fouille, travail)];
    objets.splice(1 + sols.length, 0, roche);
  }
  const portails = etatsPortails(etat);
  const loin = (x: number, y: number, r: number): boolean => !!morceau && !seTouchent({ x0: x - r, y0: y - r, x1: x + r, y1: y + r }, morceau.zone);
  for (const plan of etat.maisons) {
    if (loin(plan.x, plan.y, 25)) continue;
    const dedans = places.filter((p) => p.maison === plan && !vie.objets.has(p.meuble.id));
    const enTravaux = vie.maisons.get(plan.id);
    const meubles: Record<string, ObjetScene[]> = {};
    for (const p of dedans) if (p.pieceId) (meubles[p.pieceId] ??= []).push(...creerMeuble(p.meuble.type, p.meuble.x, p.meuble.y, p.meuble.angle, { ...p.meuble, decroche: p.decroche, feu: vie.eteints.get(p.meuble.id), ...travail.gardes.get(p.meuble.id), travaux: vie.travaux.get(p.meuble.id), ...(vie.abimes.has(p.meuble.id) && { abime: true }) }), ...ratelier(travail, p.meuble));
    if (enTravaux) {
      objets.push(...creerMaisonEnChantier(plan, enTravaux.dessin, { tas: false, meubles, opaciteToit: enTravaux.couverte ? opaciteToit(plan.id) : 0.62 }));
      continue;
    }
    const cheminees = dedans.filter((p) => A_CONDUIT.has(p.meuble.type)).map(({ meuble: m }) => ({ x: m.x - Math.sin(m.angle) * 0.2, y: m.y + Math.cos(m.angle) * 0.2, fume: !vie.eteints.has(m.id) }));
    objets.push(...creerMaison(plan, { opaciteToit: opaciteToit(plan.id), piecesEclairees: plan.pieces.map((p) => p.id), meubles, cheminees, etats: etatsOuvertures(etat, plan), etatToit: vie.toits.get(plan.id) }));
    const feu = vie.feu?.maisonId === plan.id && opaciteToit(plan.id) > 0.5 ? creerFeuDeToit(plan, { force: vie.feu.force }) : null;
    if (feu) objets.push(feu);
  }
  for (const { plan, debout, dessin } of vie.rallonges.values()) if (!loin(plan.x, plan.y, 25)) objets.push(...creerMaisonEnChantier(plan, dessin, { tas: false, debout, opaciteToit: 0.62 }));
  for (const plan of etat.enceintes ?? []) if (!loin(plan.x, plan.y, 25)) objets.push(...solsEnAttente(plan), ...creerMaison(plan, { opaciteToit: 0, etats: etatsOuvertures(etat, plan) }));
  for (const p of places) {
    const chantier = vie.objets.get(p.meuble.id);
    if (loin(p.x, p.y, 6) || (p.pieceId && !chantier) || (!p.maison && fouille.absente(p))) continue;
    // Pas encore là : on devine sa place, et fini, il attend où on l'a fait.
    if (!chantier || !p.maison || !p.pieceId || opaciteToit(p.maison.id) < 0.5) objets.push(...creerMeuble(p.meuble.type, p.x, p.y, p.angle, { ...p.meuble, decroche: p.decroche, feu: chantier ? 'garni' : vie.eteints.get(p.meuble.id) }).map((o) => (chantier ? { ...o, opacite: 0.4, dessinerOmbre: undefined, lumieres: undefined } : o)));
    if (chantier?.pret) objets.push(...creerMeuble(p.meuble.type, chantier.x, chantier.y, p.angle, { ...p.meuble, feu: 'garni' }));
  }
  for (const { pose } of vie.abords) if (pose.sujet.genre === 'recolte' && !loin(pose.x, pose.y, 5)) objets.push(...objetsRecolte(pose.sujet).map((o) => placer(o, pose.x, pose.y)));
  for (const { pose: { sujet }, place } of vie.carreaux) {
    if (sujet.genre !== 'carreau' || (morceau && !seTouchent(place, morceau.zone))) continue;
    objets.push(...creerCarreau(sujet.carreau), ...(sujet.bornage ? creerBornage(sujet.bornage, sujet.carreau.graine) : []));
  }
  for (const { pose: { sujet }, place } of vie.pres) if (sujet.genre === 'pre' && (!morceau || seTouchent(place, morceau.zone))) objets.push(...creerPre(sujet.pre));
  for (const { pose, etage: n } of travail.liste) {
    if (loin(pose.x, pose.y, 10) || (fouille.allumee && fouille.absente({ x: pose.x, y: pose.y, ...(n !== undefined && { etage: n }) }))) continue;
    if (pose.sujet.genre === 'recolte') objets.push(...objetsRecolte(pose.sujet).map((o) => placer(o, pose.x, pose.y)));
    if (pose.sujet.genre === 'sauvage') objets.push(...creerExterieur(pose.sujet.type, pose.x, pose.y, pose.angle, { ...pose.sujet, echelle: pose.sujet.echelle * (pose.taille ?? 1) }));
  }
  if (morceau && !regarde) for (const e of fouille.eboulis) {
    const { sujet } = poseEboulis(e);
    if (!loin(e.x, e.y, 8) && sujet.genre === 'recolte' && estDecouvert(etat, e.x, e.y)) objets.push(...objetsRecolte(sujet).map((o) => placer(o, e.x, e.y)));
  }
  const portee = vie.caravane;
  const chariot = portee && etat.exterieurs.find((e) => e.id === portee.objetId);
  if (chariot && !loin(chariot.x, chariot.y, 6)) objets.push(...objetsCaravane(portee.charge, chariot.graine).slice(0, etat.simulation?.attelage ? 1 : 2).map((o) => placer(o, chariot.x, chariot.y, chariot.angle)));
  for (const e of etat.exterieurs) {
    const chantier = vie.objets.get(e.id);
    if (!chantier || vie.ouvrages.get(e.id)?.atelier === 'chantier' || loin(e.x, e.y, 12)) continue;
    if (e.type === 'hutte_branches' && chantier.part) objets.push(...creerHutte(e.graine, { avancement: chantier.part, modele: e.modele }).map((o) => placer(o, e.x, e.y, e.angle, e.echelle ?? 1)));
    else objets.push(...creerExterieur(e.type, e.x, e.y, e.angle, { graine: e.graine, modele: e.modele, echelle: e.echelle, plein: 0, jeune: jeuneDe(etat, e) }).map((o) => ({ ...o, opacite: 0.35 + 0.5 * chantier.part, dessinerOmbre: undefined, lumieres: undefined })));
  }
  for (const e of etat.exterieurs) if (!loin(e.x, e.y, 12) && !remplaces.has(e.id) && (!vie.objets.has(e.id) || vie.ouvrages.get(e.id)?.atelier === 'chantier') && e !== chariot) objets.push(...creerExterieur(e.type, e.x, e.y, e.angle, { graine: e.graine, modele: e.modele, echelle: e.echelle, decroche: objetsDecroches(etat).has(e.id), ...pleinDe(travail, e.id), feuilles: vie.feuilles.get(e.id), couche: vie.couches.has(e.id), ...vie.ouvrages.get(e.id), stock: travail.sortes.get(e.id), jeune: jeuneDe(etat, e) }));
  for (const { pose, place } of posesTraces(etat.traces, vie.clotures)) {
    if (pose.sujet.genre !== 'trace' || (morceau && !seTouchent(place, morceau.zone))) continue;
    objets.push(...creerTrace(pose.sujet.type, pose.sujet.trace, pose.sujet).map((o) => placer(o, pose.x, pose.y)));
  }
  if (morceau && etat.simulation) {
    const { climat } = morceau.options;
    const sol = solFoule(etat);
    if (climat.neige > 0) {
      const { pistes, sentiers } = traces(etat);
      objets.splice(1, 0, creerTraces({ pistes, sentiers: sentiers.map((q) => ({ ...q, passages: tassement(q.nombre) })) }, morceau.zone, { milieu: milieuDuTerrain(morceau.carte, climat, morceau.zone, { echelle: morceau.options.echelle }) }));
    }
    if (sol) objets.splice(1, 0, creerSentiersHerbe(sol.sentiers.map((p) => p.q), morceau.zone, { climat, herbe: sol.herbe, echelle: morceau.options.echelle }));
    const tous = gens(etat);
    const { gens: vus, fils } = lancer(coucher(etat, tous), lignesTendues(etat), 0);
    const train = attelage(etat, tous);
    const jour = (etat.horloge.jour ?? 0) + etat.horloge.heure / 24;
    for (const f of [...(train ? figuresAttelage(train, chariot?.graine ?? 5, 0, ETAPES[situer(jour).a]!, [], vus) : []), ...fils]) {
      if (!loin(f.x, f.y, f.demi * 1.5)) objets.push(placer({ couche: 'exterieurBas', dessiner: (ctx, env) => { ctx.save(); f.peindre(ctx, env); ctx.restore(); } }, f.x, f.y, f.angle));
    }
    for (const g of vus.map((q) => (q.maisonId !== undefined && !estCouverte(etat, q.maisonId) ? { ...q, lieu: 'dehors' as const } : q))) {
      const halte = g.halte ?? g.halteReduite;
      if (halte && !loin(halte.x, halte.y, 5)) objets.push(...creerHalteMarchand(graineHalte(g)).slice(0, g.halte ? 3 : 1).map((o) => placer(o, halte.x, halte.y)));
      if (loin(g.x, g.y, 3) || ((g.lieu === 'dehors' || regarde) && fouille.cache(g)) || (g.lieu !== 'dehors' && g.maisonId && opaciteToit(g.maisonId) > 0.5 && estCouverte(etat, g.maisonId))) continue;
      const dehors = g.lieu === 'dehors';
      if (g.lit) {
        const { lit } = g;
        objets.push(placer({ couche: 'meuble', dessiner: (ctx, env) => peindreDormeur(ctx, g.personne, lit, { ...g.dessin, nuit: env.nuit }) }, g.x, g.y, g.angle));
        continue;
      }
      if (g.personne.joueur) objets.push(creerAuraJoueur(centreAuSol(g.personne, g.dessin), dehors ? 'mur' : 'tapis'));
      const lui = creerPersonnage(g.personne, g.dessin, g.perche ? 'toit' : dehors ? 'exterieurBas' : 'meuble', climat);
      objets.push(g.perche === 'toit' ? { ...lui, opacite: 0.75 } : lui);
    }
  }
  for (const p of etat.ponts ?? []) if (!morceau || seTouchent(emprisePont(p), morceau.zone)) objets.push(...creerPont(p, { graineSol: etat.dallages?.find((d) => d.sol === p.sol)?.graine }));
  for (const t of etat.traces) for (const { portail, a, b } of portailsPlaces(t)) if (!loin(a.x, a.y, 5)) objets.push(creerBattant(t, portail.modele, a, b, portails[portail.id]));
  return objets;
}

/** Cette maison a-t-elle déjà un toit qui cache l'intérieur ? */
export function estCouverte(etat: EtatJeu, id: string): boolean {
  const e = etapeMaison(etat, id);
  return !e || e.finie || !!e.transforme || toitFini(e.dessin);
}

/** Les tas et les gens de l'étage que l'on regarde. */
function auFond(etat: EtatJeu, { zone, options: { climat } }: MorceauDeCarte, fouille: Fouille, travail: Recolte): ObjetScene[] {
  const loin = (p: { x: number; y: number }): boolean => p.x < zone.x0 - 3 || p.x > zone.x1 + 3 || p.y < zone.y0 - 3 || p.y > zone.y1 + 3;
  const res: ObjetScene[] = [];
  for (const { pose, etage } of travail.liste) if (etage === fouille.etage && pose.sujet.genre === 'recolte' && !loin(pose)) res.push(...objetsRecolte(pose.sujet).map((o) => placer(o, pose.x, pose.y)));
  if (etat.simulation) for (const g of gens(etat)) {
    if (loin(g) || fouille.cache(g)) continue;
    if (g.personne.joueur) res.push(creerAuraJoueur(centreAuSol(g.personne, g.dessin), 'mur'));
    res.push(creerPersonnage(g.personne, g.dessin, 'exterieurBas', climat));
  }
  return res;
}

const ratelier = (r: Recolte, m: MeublePose): ObjetScene[] => {
  const l = r.gardes.get(m.id)?.outils;
  return l ? garnirRatelier(l, { graine: m.graine }).map((o) => placer(o, m.x, m.y, m.angle)) : [];
};
const pleinDe = (r: Recolte, id: string): { plein?: number } => (r.pleins.has(id) ? { plein: r.pleins.get(id)! } : {});

function nature(etat: EtatJeu, m: MorceauDeCarte, remplaces: ReadonlySet<string>, fouille: Fouille): ObjetScene[] {
  const { zone: z, carte, options } = m;
  const objets: ObjetScene[] = [{
    couche: 'sol',
    dessiner(ctx) {
      ctx.save();
      ctx.translate(z.x0, z.y0);
      peindreTerrain(ctx as CanvasRenderingContext2D, carte, guesDe(carte), z.x0, z.y0, z.x1 - z.x0, z.y1 - z.y0, options, fouille.vue);
      ctx.restore();
    },
  }];
  const { climat } = options;
  // Au premier étage de la mine, rien de ce que porte la montagne.
  const sousLaRoche = (p: { x: number; y: number }): boolean => fouille.etage === -1 && enRoche(carte, fouille.vue!, Math.floor(p.x), Math.floor(p.y));
  const large = { x0: z.x0 - 6, y0: z.y0 - 6, x1: z.x1 + 6, y1: z.y1 + 6 };
  for (const { bx, by } of blocsNature(large, carte.cote)) {
    for (const s of sauvagesDuBloc(etat, bx, by)) {
      if (sousLaRoche(s) || remplaces.has(s.id) || !estDecouvert(etat, s.x, s.y) || s.x < large.x0 || s.x > large.x1 || s.y < large.y0 || s.y > large.y1) continue;
      const { sujet, angle } = poseSauvage(s);
      if (sujet.genre !== 'sauvage') continue;
      objets.push(...(estRocherSauvage(s.type) ? creerRocherSauvage({ ...s, id: `g${sujet.graine}`, angle }, { climat }) : creerExterieur(s.type, s.x, s.y, angle, { graine: sujet.graine, modele: s.modele, echelle: s.echelle })));
    }
  }
  if (options.echelle > PALIER_FORET) for (const { bx, by } of blocsNature(large, carte.cote)) for (const s of sauvagesDuBloc(etat, bx, by)) {
    const p = remplaces.has(s.id) || !estDecouvert(etat, s.x, s.y) || !seTouchent({ x0: s.x - 5, y0: s.y - 5, x1: s.x + 5, y1: s.y + 5 }, z) ? null : aRamasser(etat, s);
    if (p?.sujet.genre === 'recolte') objets.push(...objetsRecolte(p.sujet).map((o) => placer(o, p.x, p.y, p.angle - angleDe(p.sujet), p.taille)));
  }
  for (const l of lieuxDecouverts(etat)) if (seTouchent({ x0: l.x - 9, y0: l.y - 9, x1: l.x + 9, y1: l.y + 9 }, z)) objets.push(...creerLieu(l, { climat }));
  return objets;
}
