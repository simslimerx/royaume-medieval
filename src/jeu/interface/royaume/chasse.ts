import type { Saison } from '../../../carte/contrat';
import type { Gibier } from '../../../carte/gibier';
import { climatDe } from '../../../modele';
import type { Vec } from '../../../rendu/contrat';
import { AVANCE } from '../../../simulation/donnees/richesse';
import { ICONE_EQUIPEMENT } from '../chasse';
import { h } from '../dom';
import { icone } from '../icones';
import { type IdEquipement, type VueChasse, type VueCollet, type VueEquipement, type VuePeche, CHIEN, EQUIPEMENTS_CHASSE, FICHES_GIBIER, annulerEquipement, collets, commanderEquipement, lireChasse, peche } from '../lectures';
import type { Outils, Rubrique } from './outils';
import { type CaseStandard, type Dit, type LigneStandard, tonDe } from './standard';

/** Les cases de la rangée d'armes, dans l'ordre ; les deux épieux n'en font qu'une. */
const ARMES: readonly { nom: string; types: readonly IdEquipement[] }[] = [
  { nom: 'Fronde', types: ['fronde'] }, { nom: 'Filet', types: ['filet'] }, { nom: 'Arc', types: ['arc'] }, { nom: 'Pointes', types: ['pointes'] },
  { nom: 'Arc long', types: ['arc_long'] }, { nom: 'Épieu', types: ['epieu', 'epieu_acier'] }, { nom: 'Cor', types: ['cor'] },
];
/** En dessous, on peut déjà en faire une autre. */
const BIENTOT = 0.4;
const COLLETS_TENDUS = 6;
const SAISONS: readonly Saison[] = ['printemps', 'ete', 'automne', 'hiver'];
const DES: Readonly<Record<Saison, string>> = { printemps: 'dès le printemps', ete: 'dès l’été', automne: 'dès l’automne', hiver: 'dès l’hiver' };
/** La prochaine saison où l'on chasse cette bête. */
export function saisonDeChasse(g: Gibier, saison: Saison): string {
  const i = SAISONS.indexOf(saison);
  return DES[[1, 2, 3, 0].map((k) => SAISONS[(i + k) % 4]!).find((s) => FICHES_GIBIER[g].saisons.includes(s))!];
}
/** « Pour faire un arc, il manque deux bûches. » → « Il manque deux bûches ». La voix garde la phrase entière. */
export const raccourcir = (raison: string): Dit => ({ entier: raison, court: raison.replace(/^Pour faire .*?, il manque /, 'Il manque ').replace(/^(Il faut une? .+?) pour faire .*$/, '$1').replace(/\.$/, '') });
const jours = (n: number): string => `${n} jour${n > 1 ? 's' : ''}`;
type LigneGibier = VueChasse['gibiers'][number];

/** La page « Chasse » : la rangée d'armes, le gibier en cases, le gros gibier, ce qui aide. */
export function creerChasse(o: Outils, image: (g: Gibier) => HTMLCanvasElement, chasser?: (groupeId: string, ou: Vec) => void): Rubrique {
  const { std } = o;
  let vue: VueChasse | null = null;
  let saison: Saison = 'ete';
  let fils: { vue: VuePeche; tendus: readonly VueCollet[] } | null = null;

  function arme(type: IdEquipement): HTMLElement {
    const f = EQUIPEMENTS_CHASSE[type];
    const e = vue!.equipement.find((x) => x.type === type);
    const base: LigneStandard = { dessin: icone(ICONE_EQUIPEMENT[type]), titre: f.nom };
    // Pas encore de son niveau : le jeu ne le propose pas.
    if (!e) return std.ligne({ ...base, sous: `Dès le niveau ${f.niveau - AVANCE.permis}${type === 'epieu_acier' ? ' : pour le loup et l’ours' : ''}` });
    const faire = (): HTMLElement | null => (o.peutAgir ? std.bouton({ texte: 'Faire', cle: `chasse/${type}`, dit: `Faire : ${f.nom}`, inactif: !e.possible, faire: () => void o.agir((x) => commanderEquipement(x, type), f.requis ? 'C’est demandé.' : 'Il s’y met.') }) : null);
    if (e.avancement !== undefined) return std.ligne({ ...base, sous: e.raison ? raccourcir(e.raison) : e.avancement > 0 ? `En train de se faire : ${Math.round(e.avancement * 100)} %` : 'Demandé : quelqu’un va s’y mettre', mal: !!e.raison, jauge: [e.avancement, 'fait'],
      boutons: [o.peutAgir ? std.bouton({ texte: 'Arrêter', cle: `chasse/${type}`, dit: `Arrêter : ${f.nom}`, clair: true, faire: () => void o.agir((x) => annulerEquipement(x, e.facon!), 'C’est arrêté. Ce qui était pris revient dans la réserve.') }) : null] });
    if (e.nombre) return std.ligne({ ...base, sous: { court: `${e.etat > BIENTOT || !f.essais ? 'Prêt' : 'Bientôt usé'}${e.nombre > 1 ? `, ${e.nombre} en tout` : ''}`, entier: `Prêt. ${f.sert}` }, ...(f.essais && { jauge: [e.etat, tonDe(e.etat, 0.2, BIENTOT)] as const }), boutons: [f.essais && e.etat <= BIENTOT ? faire() : null] });
    return std.ligne({ ...base, sous: e.raison ? raccourcir(e.raison) : `${f.sert} ${f.heures} h d’ouvrage`, boutons: [faire()] });
  }
  /** Les sept armes, puis la ligne de celle que l'on touche. */
  function armes(): HTMLElement {
    const la = (t: IdEquipement): VueEquipement | undefined => vue!.equipement.find((e) => e.type === t && e.nombre);
    return std.cases('armes', ARMES.map(({ nom, types }): CaseStandard => {
      const type = [...types].reverse().find(la) ?? types[0]!;
      return { cle: `arme/${types[0]!}`, dit: `${nom} : ${la(type) ? 'tu l’as' : 'tu ne l’as pas'}`, dessin: icone(ICONE_EQUIPEMENT[type]), gros: nom, pale: !la(type), detail: () => types.map(arme) };
    }), 'armes-r');
  }

  const rare = (g: LigneGibier): string | undefined => /^Rare : (.+)$/.exec(g.etat)?.[1];
  const horsSaison = (g: LigneGibier): boolean => !FICHES_GIBIER[g.gibier].saisons.includes(saison);
  /** On la chasse maintenant, d'ici. */
  const ouverte = (g: LigneGibier): boolean => !g.rare && !!g.proche;
  function bete(g: LigneGibier): CaseStandard {
    const metres = g.proche && Math.max(5, Math.round(g.proche.d / 10) * 10);
    const [arme1] = g.avec.split(',');
    const petit = !g.pret ? `il faut : ${arme1!.charAt(0).toLowerCase()}${arme1!.slice(1)}` : !rare(g) && horsSaison(g) ? saisonDeChasse(g.gibier, saison) : rare(g) ? `rare, ${rare(g)}` : metres ? `à ${metres} m` : 'aucun en vue';
    const { proche } = g;
    const f = FICHES_GIBIER[g.gibier];
    /** Rien à aller voir : la case dit pourquoi. */
    const pourquoi = rare(g) ? `${f.les.charAt(0).toUpperCase()}${f.les.slice(1)} sont rares : il en reviendra dans ${rare(g)}.` : proche ? '' : g.pret && horsSaison(g) ? `On chasse ${f.les} ${saisonDeChasse(g.gibier, saison)}.` : `Aucun${f.feminin ? 'e' : ''} ${f.nom} en vue pour le moment.`;
    return {
      cle: `gibier/${g.gibier}`, dessin: image(g.gibier), gros: g.nom, petit, pale: !g.pret, classe: `bete-std${g.pret && rare(g) ? ' rare-r' : ''}`,
      dit: `${g.nom}. ${g.etat}${metres ? `, à ${metres} mètres` : ''}. ${g.pret ? 'Avec' : 'Il te faut'} : ${g.avec}.${g.prises ? ` ${g.prises} prise${g.prises > 1 ? 's' : ''}.` : ''}${pourquoi ? '' : ' Voir sur la carte'}`,
      faire: () => (pourquoi || !proche ? o.dire(pourquoi) : chasser ? chasser(proche.id, { x: proche.x, y: proche.y }) : o.montrer(`gibier/${g.gibier}`, proche)),
    };
  }
  /** Celles que l'on peut chasser, la plus proche en premier ; puis celles qu'il faut attendre ; puis celles à qui il manque une arme. */
  const ordre = (g: LigneGibier): number => (!g.pret ? 3 : ouverte(g) ? 0 : g.rare ? 2 : 1);
  const ranger = (l: readonly LigneGibier[]): CaseStandard[] => [...l].sort((a, b) => ordre(a) - ordre(b) || (a.proche?.d ?? Infinity) - (b.proche?.d ?? Infinity) || 0).map(bete);

  function aide(v: VueChasse): HTMLElement[] {
    const c = v.chien;
    const chien: LigneStandard = 'seances' in c
      ? { titre: 'Ton chien', sous: c.dresse ? { court: 'Dressé : lièvre, faisan et renard', entier: 'Dressé : plus de chances contre le lièvre, le faisan et le renard.' } : `${c.seances} leçon${c.seances > 1 ? 's' : ''} sur ${CHIEN.seances}. ${c.faitDuJour ? 'La suite demain' : 'Tiens le doigt sur lui'}`, ...(!c.dresse && { jauge: [c.seances / CHIEN.seances] as const }) }
      : { titre: 'Un chien de chasse', ...(c.possible ? { sous: { court: 'Tiens le doigt sur ton chien, puis Dresser', entier: 'Tiens le doigt sur ton chien, puis choisis Dresser.' } } : { note: (c.raison ?? '').replace(/\.$/, '') }) };
    const [tendus, prets] = [fils?.vue.poses ?? v.collets, fils?.vue.prets ?? 0];
    const premier = fils?.tendus.find((x) => x.etat === 'pris') ?? fils?.tendus[0];
    return [
      std.ligne({ dessin: icone('sabot'), ...chien }),
      ...v.affuts.map((a, i) => std.ligne({ dessin: icone('foin'), titre: 'Un affût', sous: `Tient encore ${jours(a.jours)}`, boutons: [std.voir(`affut/${i}`, 'l’affût', a)] })),
      std.ligne({ dessin: icone('collet'), titre: 'Collets', sous: tendus || prets ? `${tendus} sur ${COLLETS_TENDUS} tendus${prets ? `, ${prets} prêt${prets > 1 ? 's' : ''}` : ''}` : { court: 'Aucun. En Agir, tiens le doigt sur l’herbe', entier: 'Aucun. En Agir, tiens le doigt sur l’herbe, puis choisis Poser un collet.' }, boutons: [premier ? std.voir('collet', 'le collet', premier) : null] }),
    ];
  }
  function corps(): HTMLElement {
    const v = vue;
    if (!v) return o.vide('Rien à montrer pour le moment.');
    const [permis, nobles] = [v.gibiers.filter((g) => v.titre || !g.titre), v.titre ? [] : v.gibiers.filter((g) => g.titre)];
    return std.page('chasse-r',
      std.section('Blessés', v.blesses.map((b) => std.ligne({ dessin: icone('moi'), titre: b.nom, sous: { court: `À la moitié de son ouvrage, encore ${jours(b.jours)}`, entier: `Encore ${jours(b.jours)} à la moitié de son ouvrage.` }, mal: true }))),
      armes(),
      h('section', '', h('h2', '', 'Gibier'), std.cases('gibier', ranger(permis))),
      nobles.length ? std.rangees([{ cle: 'gros-gibier', titre: 'Gros gibier', droite: 'dès Écuyer, niveau 21', dedans: () => [std.cases('gros', ranger(nobles))] }], 'suite-r') : null,
      std.section('Ce qui aide', aide(v)));
  }
  return {
    lire(etat) {
      const p = peche(etat);
      [vue, saison, fils] = [lireChasse(etat), climatDe(etat).saison, p && { vue: p, tendus: collets(etat) }];
      return [vue, saison, fils];
    },
    corps, reculer: () => false, ouvrir() {},
  };
}
