import { climatDe } from '../../../modele';
import type { Vec } from '../../../rendu/contrat';
import type { EtatJeu } from '../../contrat';
import { type LigneBasseCour, basseCour, ligneSoins, lignesMangeoire } from '../elevage';
import { icone } from '../icones';
import { ELEVAGE, type EspeceElevage, ID_JOUEUR, type VueAttelage, type VueElevage, type VueEnclos, type VueTroupe, VOLAILLES, attelage, demandesBete, detenteur, direContenance, enclosA, garderBetes, lireElevage, nommerBetes, placerPiquet } from '../lectures';
import type { LigneFiche } from '../fiches';
import { quantiteEnClair } from '../../../economie';
import type { IdRessource } from '../../../donnees/ressources';
import { iconeRoyaume } from './icones';
import type { Commande, Outils, Rubrique } from './outils';
import { type Quantite, tonDe } from './standard';

/** Le ventre sous le tiers : elles ont faim. */
const FAIM = 1 / 3;
const [LAS, BIENTOT] = [0.6, 0.5];
type BeteMenee = VueAttelage['betes'][number];
const s = (n: number): string => (n > 1 ? 's' : '');
const majuscule = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);
const tetes = (t: VueTroupe): number => t.adultes + t.petits;
const volaille = (e: EspeceElevage): boolean => VOLAILLES.includes(e);
const tete = (e: EspeceElevage | BeteMenee['espece']): SVGElement => (e === 'poule' ? icone('poule') : iconeRoyaume(e));

interface Souci { mot: 'malade' | 'faim'; titre: string; bouton: 'Soigner' | 'Nourrir' }
function souciDe(t: VueTroupe): Souci | null {
  const n = tetes(t);
  return t.malade !== undefined ? { mot: 'malade', titre: `${t.dit} malade${s(n)}`, bouton: 'Soigner' } : t.ventre < FAIM ? { mot: 'faim', titre: `${t.dit} ${n > 1 ? 'ont' : 'a'} faim`, bouton: 'Nourrir' } : null;
}
const souciMenee = (b: BeteMenee): Souci | null => (b.malade !== undefined ? { mot: 'malade', titre: `${b.nom} est malade`, bouton: 'Soigner' } : 1 - b.faim < FAIM ? { mot: 'faim', titre: `${b.nom} a faim`, bouton: 'Nourrir' } : null);
/** Ce que fait le bouton ; sans commande, il est gris : on y va déjà, ou `raison` dit ce qui manque. */
interface Remede { faire?: Commande; raison?: string; enRoute?: true; etable?: string; /** Pas de mangeoire : on en pose une. */ poser?: true }

/** La page « Bêtes » : ce qui ne peut pas attendre, puis une section par enclos, celles au piquet, et les prés à foin. */
export function creerBetes(o: Outils): Rubrique {
  const { std } = o;
  let etat: EtatJeu | null = null;
  let elevage: VueElevage | null = null;
  let menees: VueAttelage | null = null;
  let lignes = new Map<string, LigneBasseCour>();

  // ── Nourrir, soigner
  const dUneFiche = (l: LigneFiche | undefined): Remede | null => (!l || l.sorte === 'refusee' ? null : l.sorte === 'demandee' ? { enRoute: true } : l.ordre ? { faire: l.ordre } : null);
  /** Posée, pas encore bâtie : on n'en propose pas une autre. */
  const enChantier = (e: VueEnclos): boolean => etat!.exterieurs.some((x) => x.type === 'mangeoire' && enclosA(etat!, x) === e.id);
  function remedeEnclos(e: VueEnclos, t: VueTroupe): Remede {
    const manger = dUneFiche(lignesMangeoire(etat!, e)[0]);
    const quoi = ELEVAGE[t.espece].herbe ? 'du foin' : 'du grain';
    const faim: Remede = manger ?? (e.mangeoires.length ? { raison: `Il faut ${quoi}` } : enChantier(e) ? { raison: 'La mangeoire se bâtit' } : o.poser ? { raison: 'Il faut une mangeoire', poser: true } : { raison: `Mets ${quoi} contre l’enclos` });
    if (t.malade === undefined) return faim;
    return { ...soigner(e, t, manger, faim), ...sansEtable(e, t) };
  }
  /** L'hiver, une bête qui a froid ne guérit pas, même soignée. */
  function sansEtable(e: VueEnclos, t: VueTroupe): { etable?: string } {
    return climatDe(etat!).saison === 'hiver' && !volaille(t.espece) && e.betailDehors ? { etable: `Il ${tetes(t) > 1 ? 'leur' : 'lui'} faut aussi une étable` } : {};
  }
  function soigner(e: VueEnclos, t: VueTroupe, manger: Remede | null, faim: Remede): Remede {
    // Les soins ne remplissent pas le ventre : une bête malade qui a faim mange d'abord.
    if (t.ventre < 0.4 && manger) return manger;
    return dUneFiche(ligneSoins(etat!, e)[0]) ?? (t.ventre < 0.4 ? faim : { raison: etat!.horloge.heure < 6 ? 'Dès 6 h' : 'Déjà fait pour aujourd’hui' });
  }
  function remedeMenee(b: BeteMenee): Remede {
    if (etat!.simulation!.attelage?.betes.find((x) => x.id === b.id)?.demande) return { enRoute: true };
    const l = demandesBete(etat!, b.id);
    const d = l.find((x) => x.id === (b.malade !== undefined && b.faim <= 0.6 ? 'abri' : 'foin'));
    if (!d) return {};
    if (!d.possible || !d.ou) return { raison: (d.raison ?? '').replace(/ : .*$/, '').replace(/\.$/, '') };
    // Il y est déjà : il lui faut seulement du temps.
    if (d.id === 'abri' && Math.hypot(d.ou.x - b.x, d.ou.y - b.y) < 1.5) return { raison: 'À l’abri, il se remet' };
    const { ou } = d;
    return { faire: (x) => placerPiquet(x, b.id, ou) };
  }
  const boutonDe = (q: Souci, r: Remede, cle: string): HTMLElement | null => (!o.peutAgir ? null : r.poser ? std.bouton({ texte: 'Poser', cle: `${cle}/${q.mot}`, dit: `Poser une mangeoire : ${q.titre}`, faire: () => o.poser!('mangeoire') }) : std.bouton({ texte: r.enRoute ? 'Il y va' : q.bouton, cle: `${cle}/${q.mot}`, dit: `${q.bouton} : ${q.titre}${r.enRoute ? ', il y va' : r.raison ? `. ${r.raison}` : ''}`, inactif: !r.faire, faire: () => void o.agir(r.faire!, 'Il y va.') }));
  const note = (r: Remede | null) => { const l = [r?.raison, r?.etable].filter(Boolean); return l.length ? { note: l.join('. ') } : {}; };

  // ── Les lieux
  interface Lieu { e: VueEnclos; nom: string }
  /** Un numéro seulement quand il y en a plusieurs de la même sorte. */
  function lieux(): Lieu[] {
    const sortes = (elevage?.enclos ?? []).map((e) => ({ e, sorte: e.troupes.length && e.troupes.every((t) => volaille(t.espece)) ? 'Basse-cour' : 'Enclos' }));
    return sortes.map(({ e, sorte }, i) => ({ e, nom: sortes.filter((x) => x.sorte === sorte).length > 1 ? `${sorte} ${sortes.slice(0, i + 1).filter((x) => x.sorte === sorte).length}` : sorte }));
  }
  const nomDuPiquet = (): string => (menees?.betes.length ? 'Au piquet' : menees?.charrettes.length ? 'Charrette' : 'Brouette');

  function aFaire(): HTMLElement[] {
    return [
      ...lieux().flatMap(({ e, nom }) => e.troupes.flatMap((t) => {
        const q = souciDe(t);
        const r = q && remedeEnclos(e, t);
        return q && r ? [std.ligne({ dessin: tete(t.espece), titre: q.titre, sous: nom, mal: true, ...note(r), boutons: [boutonDe(q, r, `a-faire/${e.id}/${t.espece}`)] })] : [];
      })),
      ...(menees?.betes ?? []).flatMap((b) => {
        const q = souciMenee(b);
        const r = q && remedeMenee(b);
        return q && r ? [std.ligne({ dessin: tete(b.espece), titre: q.titre, sous: nomDuPiquet(), mal: true, ...note(r), boutons: [boutonDe(q, r, `a-faire/${b.id}`)] })] : [];
      }),
    ];
  }

  const hiver = (x: VueEnclos['hiver'][number]): Quantite => ({ a: Math.floor(x.la), faut: Math.ceil(x.voulu) });
  /** Ce qui manque à tout l'enclos, dit une seule fois. */
  function manques(e: VueEnclos, nom: string): HTMLElement[] {
    if (!e.tetes && e.ferme && e.acces) return [];
    const [dehors, betail] = [e.tetes > e.betail ? e.dehors : 0, e.betailDehors];
    const batir = (quoi: string, dit: string, ou: 'batir' | 'champs' | 'clotures', phrase: string, type?: string): HTMLElement | null => (o.mener ? std.bouton({ texte: 'Bâtir', cle: `batir/${quoi}/${e.id}`, dit: `${dit} : ${nom}`, faire: () => o.mener!(ou, phrase, type) }) : null);
    return [
      ...(e.ferme ? [] : [std.ligne({ dessin: icone('enclos'), titre: 'Clôture ouverte', sous: { court: 'Referme-la', entier: 'Referme-la : on n’y achète rien, et il n’y naît rien, tant qu’elle est ouverte.' }, mal: true, boutons: [batir('cloture', 'Refermer la clôture', 'clotures', 'Referme la clôture de l’enclos.', 'cloture_piquets')] })]),
      ...(e.acces ? [] : [std.ligne({ dessin: icone('portail'), titre: 'Plus de portail', sous: { court: 'Personne ne peut entrer', entier: 'Personne ne peut entrer soigner les bêtes : pose un portail dans la clôture.' }, mal: true, boutons: [batir('portail', 'Poser un portail', 'clotures', 'Touche la clôture de l’enclos, puis Portail.')] })]),
      ...(betail ? [std.ligne({ dessin: icone('sabot'), titre: betail > 1 ? `${betail} bêtes auront froid l’hiver` : '1 bête aura froid l’hiver', sous: e.etable.surface ? `Agrandis ${betail > 1 ? 'leur' : 'son'} étable` : `Bâtis-${betail > 1 ? 'leur' : 'lui'} une étable`, mal: true, boutons: [batir('etable', 'Bâtir une étable', 'batir', 'Une étable : une pièce couverte contre l’enclos, avec un râtelier à foin.')] })] : []),
      ...(dehors ? [std.ligne({ dessin: icone('poule'), titre: dehors > 1 ? `${dehors} volailles dorment dehors` : '1 volaille dort dehors', sous: { court: `Il faut un poulailler${e.lits ? ' de plus' : ''}`, entier: `Il faut un poulailler${e.lits ? ' de plus' : ''}.${e.renard === undefined ? '' : ' Des traces de renard autour de l’enclos.'}` }, mal: true, boutons: [batir('poulailler', 'Bâtir un poulailler', 'champs', 'Le poulailler est dans Champs, Basse-cour.', 'poulailler')] })] : []),
      // Du début de l'été à la fin de l'hiver, s'il en manque ; au printemps, on a le temps.
      ...e.hiver.filter((x) => climatDe(etat!).saison !== 'printemps' && x.la < x.voulu - 0.5).map((x) => { const nomme = x.ressource === 'fourrage' ? 'Foin pour l’hiver' : 'Grain pour l’hiver'; return std.ligne({ dessin: icone(x.ressource === 'fourrage' ? 'foin' : 'ble'), titre: nomme, sous: 'À garder tout près de l’enclos', boutons: [std.quantite(nomme, hiver(x))] }); }),
    ];
  }
  /** « 3 moutons partent demain » : celles en trop, annoncées la veille. « Garder » est celui du petit menu de l'enclos. */
  function depart(e: VueEnclos): HTMLElement[] {
    const d = etat!.simulation!.elevage!.enclos.find((x) => x.id === e.id)?.depart;
    if (!d || !e.depart) return [];
    const l = e.troupes.flatMap((t) => (d.betes[t.espece] ? [nommerBetes(t.espece, d.betes[t.espece]!)] : []));
    const n = Object.values(d.betes).reduce((k, x) => k + x, 0);
    const qui = l.length > 1 ? `${l.slice(0, -1).join(', ')} et ${l.at(-1)}` : l[0] ?? '';
    const titre = `${qui} ${n > 1 ? 'partent' : 'part'} ${/^Demain/.test(e.depart) ? 'demain' : 'aujourd’hui'}`;
    const ou = / en trop part(?:ent)? (.*)\.$/.exec(e.depart)?.[1];
    return [std.ligne({ dessin: l.length === 1 ? tete(e.troupes.find((t) => d.betes[t.espece])!.espece) : icone('sabot'), titre, sous: { court: ou ? majuscule(ou) : e.depart, entier: e.depart }, boutons: [o.peutAgir ? std.bouton({ texte: 'Garder', cle: `garder/${e.id}`, dit: `Garder : ${titre}`, clair: true, faire: () => void o.agir((x) => garderBetes(x, e.id), 'On les garde.') }) : null] })];
  }
  /** « En forme, 12 œufs à ramasser ». Les nids et le lait sont à toutes : ils se disent une fois. */
  function etatDe(e: VueEnclos, t: VueTroupe): { court: string; mal: boolean } {
    const q = souciDe(t);
    const n = tetes(t);
    const accord = `${ELEVAGE[t.espece].feminin ? 'e' : ''}${s(n)}`;
    const comment = q?.mot === 'malade' ? `Malade${s(n)}` : q ? (n > 1 ? 'Ont faim' : 'A faim') : t.forme < LAS ? `Affaibli${accord}` : 'En forme';
    const donne = (r: IdRessource): boolean => ELEVAGE[t.espece].parJour?.ressource === r && t === (e.troupes.find((x) => x.parJour?.ressource === r) ?? e.troupes.find((x) => ELEVAGE[x.espece].parJour?.ressource === r));
    const la = (r: IdRessource): number => (donne(r) ? e.aRamasser.find((x) => x.ressource === r)?.quantite ?? 0 : 0);
    return { mal: !!q || t.forme < LAS, court: [comment, la('oeufs') ? `${quantiteEnClair('oeufs', Math.floor(la('oeufs')))} à ramasser` : '', la('lait') ? `${quantiteEnClair('lait', Math.round(la('lait') * 10) / 10)} à traire` : '', t.laine === 'a_tondre' ? 'laine à tondre' : ''].filter(Boolean).join(', ') };
  }
  function enclos({ e, nom }: Lieu): HTMLElement[] {
    const ou = { x: Math.round(e.x), y: Math.round(e.y) };
    if (!e.troupes.length) return [...manques(e, nom), std.ligne({ dessin: icone('enclos'), titre: 'Vide', sous: `De quoi loger ${direContenance(e.surface)}`, boutons: [std.voir(`bete/${e.id}`, nom, ou)] })];
    return [...depart(e), ...manques(e, nom), ...e.troupes.map((t) => {
      const id = `${e.id}/${t.espece}`;
      const l = lignes.get(id);
      const { court, mal } = etatDe(e, t);
      const q = souciDe(t);
      const r = q?.mot === 'malade' ? remedeEnclos(e, t) : null;
      const part = l?.part ?? Math.min(t.ventre, t.forme);
      return std.ligne({ dessin: tete(t.espece), titre: majuscule(t.dit), sous: { court, entier: l?.phrase ?? t.phrase }, mal, ...(r?.etable && { note: r.etable }), jauge: [part, tonDe(part, FAIM, BIENTOT)], boutons: [(q && r && boutonDe(q, r, `bete/${id}`)) ?? std.voir(`bete/${id}`, `${t.dit}, ${nom}`, ou)] });
    })];
  }

  function auPiquet(): HTMLElement[] {
    if (!menees || !etat) return [];
    const ou = (q: Vec): Vec => ({ x: Math.round(q.x), y: Math.round(q.y) });
    const confie = (id: string, feminin = false): string => { const d = detenteur(etat!.simulation!, id); return d ? `. Confié${feminin ? 'e' : ''} à ${d.nom}` : ''; };
    const charge = (l: readonly { ressource: string; quantite: number }[]): string => (l.length ? l.map((x) => quantiteEnClair(x.ressource as IdRessource, Math.round(x.quantite))).join(', ') : 'Vide');
    return [
      ...menees.betes.map((b) => {
        const q = souciMenee(b);
        const las = q ? undefined : /trop faible/.test(b.refus ?? '') ? 'Trop faible pour travailler' : /épuisé/.test(b.refus ?? '') ? 'Épuisé : il se repose' : undefined;
        const part = Math.round((1 - b.faim) * 20) / 20;
        const r = q?.mot === 'malade' ? remedeMenee(b) : null;
        return std.ligne({ dessin: tete(b.espece), titre: b.nom, sous: { court: `${q ? (q.mot === 'malade' ? 'Malade' : 'A faim') : las ?? b.phrase}${confie(b.id)}`, entier: `${b.refus ?? `${b.phrase}.`}${confie(b.id)}` }, mal: !!q || !!las, jauge: [part, tonDe(part, FAIM, BIENTOT)],
          boutons: [(q && r && boutonDe(q, r, `bete/${b.id}`)) ?? std.voir(`bete/${b.id}`, b.nom, ou(b))] });
      }),
      ...menees.charrettes.map((c, i) => { const nom = menees!.charrettes.length > 1 ? `Charrette ${i + 1}` : 'Charrette'; return std.ligne({ dessin: icone('charrette'), titre: nom, sous: `${charge(c.charge)}${confie(c.id, true)}`, jauge: [c.part], boutons: [std.voir(`bete/${c.id}`, nom, ou(c))] }); }),
      ...menees.brouettes.map((c, i) => { const nom = menees!.brouettes.length > 1 ? `Brouette ${i + 1}` : 'Brouette'; return std.ligne({ dessin: icone('brouette'), titre: nom, sous: charge(c.charge), jauge: [c.part], boutons: [std.voir(`bete/${c.id}`, nom, ou(c))] }); }),
    ];
  }
  const pres = (): HTMLElement[] => (elevage?.pres ?? []).flatMap((p) => { const l = lignes.get(p.id); return l ? [std.ligne({ dessin: icone('foin'), titre: l.nom, sous: l.phrase, jauge: [l.part], boutons: [std.voir(`bete/${p.id}`, l.nom, l.ou)] })] : []; });

  function lire(e: EtatJeu): unknown {
    etat = e;
    const a = e.simulation?.elevage;
    elevage = a && (a.enclos.length || a.pres.length) ? lireElevage(e) : null;
    menees = attelage(e);
    lignes = new Map(basseCour(e).map((l) => [l.id, l]));
    // Les bêtes et les charrettes bougent : seul ce qui s'écrit fait redessiner.
    return [climatDe(e).saison, elevage && [elevage.enclos.map((x) => [x.id, x.troupes.map((t) => etatDe(x, t)), x.troupes.map(souciDe), x.ferme, x.acces, x.dehors, x.betailDehors, x.lits, x.etable.surface, x.renard === undefined, x.hiver.map(hiver), x.depart, x.troupes.map((t) => souciDe(t) && { ...remedeEnclos(x, t), faire: undefined })]), [...lignes.values()].map((l) => [l.nom, l.phrase, l.part])],
      menees && [menees.betes.map((b) => [b.id, b.phrase, b.refus, Math.round(b.faim * 20), souciMenee(b), souciMenee(b) && { ...remedeMenee(b), faire: undefined }, detenteur(e.simulation!, b.id)?.nom]), [...menees.charrettes, ...menees.brouettes].map((c) => [c.id, c.part, c.charge, detenteur(e.simulation!, c.id)?.nom])],
      e.simulation?.personnes.find((p) => p.id === ID_JOUEUR)?.ordres.map((x) => x.cle)];
  }
  return {
    lire,
    presse(e) {
      lire(e);
      return aFaire().length;
    },
    corps() {
      const sections = [
        ...lieux().map((l) => ({ titre: l.e.tetes ? `${l.nom} : ${l.e.tetes} bête${s(l.e.tetes)}` : l.nom, lignes: enclos(l) })),
        { titre: nomDuPiquet(), lignes: auPiquet() }, { titre: (elevage?.pres.length ?? 0) > 1 ? 'Prés à foin' : 'Pré à foin', lignes: pres() },
      ].filter((x) => x.lignes.length);
      if (!sections.length) return o.vide('Ni bête ni charrette pour le moment. Le marchand en vend ; pour des poules, des moutons ou une vache, fais d’abord un enclos.');
      // Sur ordinateur, deux colonnes de même hauteur à peu près ; au téléphone, l'ordre ne change pas.
      const total = sections.reduce((n, x) => n + x.lignes.length + 1, 0);
      let vus = 0;
      const gauche = Math.max(1, sections.filter((x) => { const avant = vus; vus += x.lignes.length + 1; return avant + (x.lignes.length + 1) / 2 <= total / 2; }).length);
      const dessiner = (l: typeof sections): (HTMLElement | null)[] => l.map((x) => std.section(x.titre, x.lignes));
      return std.page('betes-r', std.aFaire(aFaire()), std.colonnes(dessiner(sections.slice(0, gauche)), dessiner(sections.slice(gauche))));
    },
    reculer: () => false,
    ouvrir() { /* Rien à refermer. */ },
  };
}
