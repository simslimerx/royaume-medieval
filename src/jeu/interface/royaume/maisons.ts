import type { Vec } from '../../../rendu/contrat';
import { estHalle } from '../../../modele/halles';
import type { EtatJeu } from '../../contrat';
import { h } from '../dom';
import { icone } from '../icones';
import { ID_JOUEUR, type VueCommuns, lireCommuns, nomDuLieu, ordonner, reparerCommun, retirerZoneCommune } from '../lectures';
import { avecSonNom } from '../lieux';
import type { Logement, VueRoyaume } from './donnees';
import type { Outils, Rubrique } from './outils';
import { type LigneStandard, tonDe } from './standard';

type Commun = VueCommuns['lieux'][number] & { /** « Zone commune 1 ». */ zone: string };
const pluriel = (n: number, mot: string): string => `${n} ${mot}${n > 1 ? 's' : ''}`;
const majuscule = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);
const enPhrase = (t: string): string => t.charAt(0).toLowerCase() + t.slice(1);
/** Sous la moitié, un lieu commun peut déjà se remettre en état. */
const REMETTRE = 0.5;
const LITS_ICI = 'Les lits sont dans Dormir.';

/** Un logement, ou une halle : ce que l'on répare. */
type Toit = Pick<Logement, 'id' | 'nom' | 'toit' | 'reparer'>;
/** Ce qui presse sur un toit, en deux ou trois mots ; null : rien, ou la réparation est déjà demandée. */
function souciDuToit(l: Toit): string | null {
  const r = l.reparer;
  if (!r?.presse || r.tacheId !== undefined || !l.toit) return null;
  return l.toit.brule ? 'Toit brûlé' : /tempête/.test(r.phrase) ? 'Toit abîmé par la tempête' : l.toit.etat < 0.25 ? 'Toit troué' : 'Toit qui vieillit';
}
/** Finie, à nous, et sans aucun lit. */
const aMeubler = (l: Logement): boolean => l.genre === 'maison' && !l.famille && !l.poses && l.avancement === undefined;
/** « Au tour des Caron de l’entretenir. » → « au tour des Caron ». */
function direCommun(c: VueCommuns['lieux'][number]): string {
  if (!c.usagers) return 'Aucune famille assez près';
  const tour = /^Au tour des (.+) de l’entretenir/.exec(c.phrase)?.[1];
  return `${pluriel(c.usagers, 'famille')}, ${tour ? `au tour des ${tour}` : 'mal entretenu'}`;
}

/** La page « Maisons » : ce qui presse, un logement par ligne, puis une section par zone commune. */
export function creerMaisons(o: Outils, page: () => VueRoyaume | null, avecCommuns: boolean): Rubrique {
  const { std } = o;
  let vue: VueCommuns | null = null;
  let etatVu: EtatJeu;

  const reparer = (l: Toit, ou: string): HTMLElement | null => {
    const r = l.reparer!;
    return o.peutAgir ? std.bouton({ texte: 'Réparer', cle: `${ou}/toit/${l.id}`, dit: `Réparer le toit : ${l.nom}. ${r.phrase}`, inactif: !r.possible, faire: () => void o.agir((e) => ordonner(e, ID_JOUEUR, r.demande), 'Ton personnage va s’en occuper.') }) : null;
  };
  /** « Il manque la paille ». */
  const manque = (l: Toit): Pick<LigneStandard, 'note'> => { const r = l.reparer; return r && !r.possible && r.raison ? { note: r.raison.replace(/ pour cette réparation\.$/, '') } : {}; };
  const meubler = (cle: string, texte: string, dit: string): HTMLElement | null => (o.mener ? std.bouton({ texte, cle, dit, faire: () => o.mener!('dormir', LITS_ICI) }) : null);

  function maison(l: Logement): { mal: boolean; ligne: HTMLElement } {
    const souci = souciDuToit(l);
    const vide = aMeubler(l);
    const lits = l.etape ?? (l.famille ? `Les ${l.famille} y vivent` : l.genre === 'abri' ? l.detail : l.couchages ? pluriel(l.couchages, 'lit') : l.poses ? 'Lit pas encore prêt' : 'Aucun lit');
    const toit = souci ? enPhrase(souci) : l.reparer?.tacheId !== undefined ? 'toit : réparation demandée' : '';
    const mal = !!souci || vide;
    return { mal, ligne: std.ligne({
      dessin: icone('maison'), titre: l.nom, sous: [lits, toit].filter(Boolean).join(', '), mal, ...(souci && manque(l)),
      ...(l.avancement !== undefined ? { jauge: [l.avancement, 'fait'] as const } : l.toit && { jauge: [l.toit.etat, tonDe(l.toit.etat)] as const }),
      boutons: [(souci ? reparer(l, 'maison') : vide ? meubler(`meubler/${l.id}`, 'Meubler', `Poser un lit dans ${l.nom}`) : null) ?? std.voir(`logement/${l.id}`, l.nom, l.ou)],
    }) };
  }

  /** Les zones se peignent-elles ici ? Sinon, la zone commune est un rectangle, comme avant. */
  const peint = (): boolean => !!etatVu.simulation?.terres;
  /** Les lieux communs, chacun dans sa zone ; ceux d'aucune zone en dernier. En panne d'abord, et un numéro seulement pour deux pareils dans la même zone. */
  function zones(v: VueCommuns): { nom: string; zone?: VueCommuns['zones'][number]; lieux: Commun[] }[] {
    const la = (z: VueCommuns['zones'][number], p: Vec): boolean => p.x >= z.x && p.x < z.x + z.l && p.y >= z.y && p.y < z.y + z.h;
    const nommer = (nom: string, l: readonly VueCommuns['lieux'][number][]): Commun[] => l.map((x, i): Commun => {
      const pareils = l.filter((y) => y.quoi === x.quoi);
      return { ...x, zone: nom, nom: pareils.length > 1 ? `${majuscule(x.quoi)} ${l.slice(0, i + 1).filter((y) => y.quoi === x.quoi).length}` : x.nom };
    }).sort((a, b) => Number(b.panne) - Number(a.panne));
    const hors = v.lieux.filter((x) => !v.zones.some((z) => la(z, x.ou)));
    return [
      ...v.zones.map((z) => { const nom = nomDuLieu(etatVu, `zone/${z.id}`); return { nom, zone: z, lieux: nommer(nom, v.lieux.filter((x) => la(z, x.ou))) }; }),
      ...(hors.length ? [{ nom: peint() ? 'Zone commune' : 'Hors zone', lieux: nommer(peint() ? 'Zone commune' : 'Hors zone', hors) }] : []),
    ];
  }
  const dessin = (c: Commun): SVGElement => icone(c.quoi === 'puits' ? 'goutte' : 'marmite');
  const remettre = (c: Commun, ou: string): HTMLElement | null => (o.peutAgir ? std.bouton({ texte: 'Réparer', clair: !c.panne, cle: `${ou}/commun/${c.id}`, dit: `Remettre en état : ${c.nom}, ${c.zone}`, faire: () => void o.agir((e) => reparerCommun(e, c.id)) }) : null);
  const commun = (c: Commun): HTMLElement => std.ligne({
    dessin: dessin(c), titre: c.nom, mal: c.panne, sous: c.panne ? { court: 'En panne', entier: 'En panne : les familles ne s’en servent plus.' } : { court: direCommun(c), entier: `${c.usagers ? `${pluriel(c.usagers, 'famille')}. ` : ''}${c.phrase}` },
    ...(!c.panne && { jauge: [c.etat, tonDe(c.etat, 0.2, 0.5)] as const }), boutons: [c.etat < REMETTRE ? remettre(c, 'zone') : null, c.panne && o.peutAgir ? null : std.voir(`commun/voir/${c.id}`, `${c.nom}, ${c.zone}`, c.ou)],
  });
  function terrain(z: NonNullable<ReturnType<typeof zones>[number]['zone']>, nom: string): HTMLElement[] {
    const { bouton, question } = std.demanderOui({ question: 'Retirer la zone ?', sous: `${peint() ? 'Ce qui est peint en commun le reste' : 'Ce qui s’y trouve ne servira plus qu’à toi'}${avecSonNom(etatVu, `zone/${z.id}`).replace(/^ (.*)\.$/, '. $1')}`, sansRetour: true, bouton: { texte: 'Retirer', cle: `zone/${z.id}`, dit: `Retirer : ${nom}`, clair: true, faire: () => void o.agir((e) => retirerZoneCommune(e, z.id)) } });
    return [std.ligne({ dessin: icone('lieux'), titre: 'Le terrain', sous: `${z.l * z.h} m²`, boutons: [o.peutAgir ? bouton : null, std.voir(`zone/voir/${z.id}`, nom, { x: z.x + z.l / 2, y: z.y + z.h / 2 })] }), ...question];
  }
  function sectionsCommunes(v: VueCommuns): (HTMLElement | null)[] {
    const l = zones(v);
    if (!l.length) return [std.section('Lieux communs', [std.ligne({ dessin: icone('lieux'), titre: 'Aucun pour le moment', sous: 'Un puits ou un four pour toutes les familles', boutons: [o.mener ? std.bouton({ texte: peint() ? 'Peindre' : 'Tracer', cle: 'tracer-commun', dit: peint() ? 'Peindre la zone commune' : 'Tracer une zone commune', faire: () => o.mener!('commun') }) : null] })])];
    return l.map(({ nom, zone: z, lieux }) => std.section(nom, [
      ...(lieux.length ? lieux.map(commun) : [std.ligne({ dessin: icone('maison'), titre: 'Rien encore', sous: 'Bâtis-y un puits, un four ou un fumoir', boutons: [o.mener ? std.bouton({ texte: 'Bâtir', cle: `batir/${z!.id}`, dit: `Bâtir dans ${nom}`, faire: () => o.mener!('champs', 'Le puits est ici. Le four est dans Ateliers, le fumoir dans Abris.') }) : null] })]),
      ...(z ? terrain(z, nom) : []),
    ]));
  }

  function aFaire(v: VueRoyaume): HTMLElement[] {
    // Un lit posé, que ton personnage n'a pas encore installé, ne manque plus : il attend son tour.
    const sans = v.vit ? v.litsVoulus - v.couchages - v.logements.reduce((n, l) => n + Math.max(0, l.poses - l.couchages), 0) : 0;
    const libre = v.logements.find(aMeubler);
    return [
      ...(sans > 0 ? [std.ligne({ dessin: icone('dodo'), titre: `${pluriel(sans, 'habitant')} sans lit`, sous: libre ? `Place libre dans ${libre.nom}` : 'Pose un lit de plus', mal: true, boutons: [meubler('a-faire/lits', 'Poser', 'Poser un lit')] })] : []),
      ...[...v.logements, ...v.halles].flatMap((l: Toit) => { const souci = souciDuToit(l); return souci ? [std.ligne({ dessin: icone('maison'), titre: souci, sous: l.nom, mal: true, ...manque(l), boutons: [reparer(l, 'a-faire')] })] : []; }),
      ...(vue ? zones(vue).flatMap((z) => z.lieux.filter((c) => c.panne)).map((c) => std.ligne({ dessin: dessin(c), titre: `${c.nom} est en panne`, sous: c.zone, mal: true, boutons: [remettre(c, 'a-faire')] })) : []),
    ];
  }
  /** Un toit sur poteaux et rien d'autre : le jeu n'y compte ni place ni lit, on le dit au lieu de nier ce qui est bâti. */
  let halleSeule = false;
  const relire = (etat: EtatJeu): VueCommuns | null => {
    etatVu = etat;
    halleSeule = etat.maisons.some((h) => h.pieces.length) && etat.maisons.every((h) => h.pieces.every((p) => estHalle(h, p.id)));
    return (vue = avecCommuns ? lireCommuns(etat) : null);
  };
  return {
    lire: (etat) => [relire(etat), halleSeule],
    presse(etat) {
      relire(etat);
      const v = page();
      return v ? aFaire(v).length : 0;
    },
    corps() {
      const v = page()!;
      const lignes = v.logements.map(maison).sort((a, b) => Number(b.mal) - Number(a.mal)).map((x) => x.ligne);
      const titre = v.vit ? `Maisons : ${pluriel(v.couchages, 'lit')} pour ${v.litsVoulus}` : 'Maisons';
      const maisons = std.section(titre, lignes) ?? h('section', '', h('h2', '', titre), o.vide(halleSeule ? 'Une halle n’est pas une maison : elle n’a pas de porte, et l’on y dort comme dehors.' : v.vit ? 'Aucune maison pour le moment. On dort dehors.' : 'Aucune maison pour le moment.'));
      return std.page('maisons-r', std.aFaire(aFaire(v)), vue ? std.colonnes([maisons], sectionsCommunes(vue)) : maisons);
    },
    reculer: () => false,
    ouvrir() { /* Rien à refermer. */ },
  };
}
