import { LINGOT } from '../../../simulation/lingots';
import type { Peintre } from '../../../catalogue/peintre';
import { type GroupeRessource, GROUPES, type IdRessource, RESSOURCES } from '../../../donnees/ressources';
import { bouton, h, presser } from '../dom';
import { ALLURES_TRICHE, DON_MAX, donnerRessource, reglerTriche, toutRemplir } from '../lectures';
import { creerDepliant } from '../depliant';
import { imageRessource } from '../royaume/images';
import { creerStandard } from '../royaume/standard';
import type { Session } from '../session';

/** La section « Triche », tout en bas du Menu, repliée. Chaque bouton est une commande de la simulation (`src/simulation/triche.ts`). */

type Choix = IdRessource | 'pieces';
/** Ce que l'on demande le plus souvent, avant les familles. */
const DABORD: readonly Choix[] = ['bois', 'pierre', 'pain', 'pieces', 'planches', 'paille', 'clous'];
const nomDe = (c: Choix): string => (c === 'pieces' ? 'Pièces' : RESSOURCES[c].nom);
const simple = (s: string): string => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/** Les ressources à proposer, par famille ; `cherche` : seulement celles dont le nom, ou la famille, contient ce mot. Une ressource que ce pays ne connaît pas n'y est pas. */
export function ressourcesADonner(cherche = '', legendes = false, maisons = false): { titre: string; choix: Choix[] }[] {
  const mot = simple(cherche.trim());
  const ids = [...(Object.keys(RESSOURCES) as IdRessource[]), ...(maisons ? [LINGOT] : [])].filter((id) => !DABORD.includes(id) && (legendes || !/mithril|runite/.test(id)));
  const familles = [{ titre: 'D’abord', choix: [...DABORD] }, ...(Object.keys(GROUPES) as GroupeRessource[]).map((g) => ({ titre: GROUPES[g], choix: ids.filter((id) => RESSOURCES[id].groupe === g) as Choix[] }))];
  return familles.map((f) => ({ ...f, choix: mot && !simple(f.titre).includes(mot) ? f.choix.filter((c) => simple(nomDe(c)).includes(mot)) : f.choix })).filter((f) => f.choix.length);
}

const REPONSES = 8;
/** Au plus huit réponses, celles dont le nom commence par ce mot en premier. */
export function trouverADonner(cherche: string, legendes = false, maisons = false): Choix[] {
  const mot = simple(cherche.trim());
  const tous = ressourcesADonner(cherche, legendes, maisons).flatMap((f) => f.choix);
  const debut = (c: Choix): number => (simple(nomDe(c)).startsWith(mot) ? 0 : simple(nomDe(c)).includes(mot) ? 1 : 2);
  return [...tous].sort((a, b) => debut(a) - debut(b)).slice(0, REPONSES);
}

export function sectionTriche(s: Session, peintre: Peintre): { element: HTMLElement; rafraichir(): void } | null {
  const lire = () => s.partie.etat.simulation?.triche;
  if (!s.partie.etat.simulation || s.partie.etat.simulation.seulement) return null;
  const std = creerStandard({ peindre() {}, voir: () => () => {} });
  const faire = (r: ReturnType<typeof reglerTriche>, dit?: string): void => {
    s.nouvelleAction();
    if (s.recolte.appliquer(r) && dit && !s.message) s.avis(dit);
    rafraichir();
  };
  const regler = (r: Parameters<typeof reglerTriche>[1]): void => faire(reglerTriche(s.partie.etat, r));

  // ── Éteinte : l'allumer ──
  const oui = std.bouton({ cle: 'triche/oui', texte: 'Oui', dit: 'Oui, allumer la triche', faire: () => regler({ allumee: true }) });
  const question = std.ligne({ titre: 'Allumer la triche ?', sous: 'Ton pays en gardera la marque. Tu peux l’éteindre quand tu veux.', boutons: [oui] });
  const demander = (la: boolean): void => {
    question.hidden = !la;
    allumer.setAttribute('aria-expanded', String(la));
    if (la) question.scrollIntoView({ block: 'nearest' });
  };
  // Un pays qui en a déjà la marque n'a plus rien à perdre : on ne lui repose pas la question.
  const allumer = std.bouton({ cle: 'triche/allumer', texte: 'Allumer', dit: 'Allumer la triche', clair: true, ouvert: false, faire: () => (lire() ? regler({ allumee: true }) : demander(!!question.hidden)) });
  const eteinte = h('div', '', std.ligne({ titre: 'Pour essayer', sous: 'Des ressources, aller plus vite, plus de besoins', boutons: [allumer] }), question);
  demander(false);

  // ── Donner des ressources ──
  let choix: Choix = 'bois';
  let quantite = 10;
  const champ = h('input', 'champ-triche');
  Object.assign(champ, { type: 'search', placeholder: 'Chercher une ressource', autocomplete: 'off', enterKeyHint: 'done' });
  champ.setAttribute('aria-label', 'Chercher une ressource');
  champ.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === 'Escape') champ.blur(); });
  const liste = h('div', 'puces-triche');
  const nombre = h('input', '');
  Object.assign(nombre, { type: 'number', min: '1', max: String(DON_MAX), inputMode: 'numeric' });
  nombre.setAttribute('aria-label', 'Quantité à donner');
  const donner = std.bouton({ cle: 'triche/donner', texte: 'Donner', dit: 'Donner', faire: () => faire(donnerRessource(s.partie.etat, choix, quantite), `${nomDe(choix)} : ${quantite} de plus.`) });
  donner.classList.add('large');
  const dire = (): void => {
    if (document.activeElement !== nombre) nombre.value = String(quantite);
    donner.textContent = `Donner ${quantite}`;
    donner.setAttribute('aria-label', `Donner : ${nomDe(choix)}, ${quantite}`);
  };
  const mettre = (n: number): void => { quantite = Math.max(1, Math.min(DON_MAX, Math.floor(n) || 1)); dire(); };
  nombre.addEventListener('input', () => mettre(Number(nombre.value)));
  nombre.addEventListener('change', () => { nombre.value = String(quantite); });
  const montrer = (): void => {
    const cherche = champ.value.trim();
    const trouves = cherche ? trouverADonner(cherche, !!s.partie.etat.simulation?.legendes, !!s.partie.etat.simulation?.demeures) : [...DABORD];
    // « Donner 10 » ne dit pas de quoi : ce que l'on donne est toujours parmi les boutons que l'on voit.
    if (cherche && trouves.length && !trouves.includes(choix)) choix = trouves[0]!;
    if (!cherche && !trouves.includes(choix)) trouves.push(choix);
    donner.disabled = !trouves.length;
    dire();
    peintre.oublier(liste);
    liste.replaceChildren(...(trouves.length ? trouves.map((c) => {
      const b = bouton('puce-triche', () => { choix = c; for (const x of liste.querySelectorAll('button')) presser(x, x === b); dire(); }, ...(c === 'pieces' ? [] : [imageRessource(peintre, c)]), h('span', '', nomDe(c)));
      presser(b, c === choix);
      return b;
    }) : [h('p', 'doux', 'Rien de ce nom.')]));
  };
  champ.addEventListener('input', montrer);
  const pas = (n: number, texte: string, dit: string): HTMLButtonElement => {
    const b = bouton('', () => mettre(quantite + n), texte);
    b.setAttribute('aria-label', dit);
    return b;
  };
  const plus = (n: number): HTMLButtonElement => std.bouton({ cle: `triche/plus-${n}`, texte: `+${n}`, dit: `${n} de plus`, clair: true, faire: () => mettre(quantite + n) });

  // ── Plus vite, et sans besoins ──
  const vitesses = ([undefined, ...ALLURES_TRICHE] as const).map((v) => ({ v, b: bouton('', () => regler({ vite: v }), v ? `×${v}` : 'Normal') }));
  const allure = h('div', 'segments', ...vitesses.map((x) => x.b));
  allure.setAttribute('role', 'group');
  allure.setAttribute('aria-label', 'Mon personnage travaille plus vite');
  const bascule = (cle: 'ouvriers' | 'sansBesoins' | 'gensSansBesoins', texte: string, dit: string) => {
    const b = bouton('bascule-triche', () => regler({ [cle]: lire()?.[cle] ? undefined : true }), h('span', '', texte), h('i', ''));
    b.setAttribute('role', 'switch');
    b.setAttribute('aria-label', dit);
    return { cle, b };
  };
  const bascules = [bascule('ouvriers', 'Mes ouvriers aussi', 'Mes ouvriers travaillent plus vite aussi'), bascule('sansBesoins', 'Mon personnage', 'Mon personnage n’a ni faim, ni soif, ni froid, ni sommeil'), bascule('gensSansBesoins', 'Mes gens et mes bêtes', 'Mes gens et mes bêtes n’ont ni faim, ni soif, ni froid, ni sommeil')];
  const remplir = std.bouton({ cle: 'triche/remplir', texte: 'Tout remplir', dit: 'Tout remplir : tout le monde est rassasié, reposé et au chaud', clair: true, faire: () => faire(toutRemplir(s.partie.etat), 'Tout le monde est rassasié, reposé et au chaud.') });
  const eteindre = std.bouton({ cle: 'triche/eteindre', texte: 'Éteindre', dit: 'Éteindre la triche', clair: true, faire: () => { demander(false); regler({ allumee: undefined }); } });
  const allumee = h('div', 'corps-triche',
    h('h3', '', 'Donner'), liste, champ,
    h('div', 'quantite-triche', h('div', 'compteur-r', pas(-1, '−', 'Un de moins'), nombre, pas(1, '+', 'Un de plus')), plus(10), plus(100), donner),
    h('h3', '', 'Je travaille plus vite'), allure, bascules[0]!.b,
    h('h3', '', 'Sans faim, ni froid, ni sommeil'), bascules[1]!.b, bascules[2]!.b,
    h('div', 'fin-triche', remplir, eteindre));

  const pli = creerDepliant({ titre: 'Triche', dedans: () => { montrer(); return [eteinte, allumee]; } });
  function rafraichir(): void {
    const t = lire();
    pli.droite(t?.allumee ? 'Allumée' : 'Éteinte');
    eteinte.hidden = !!t?.allumee;
    allumee.hidden = !t?.allumee;
    vitesses.forEach(({ v, b }) => presser(b, t?.vite === v));
    for (const { cle, b } of bascules) b.setAttribute('aria-checked', String(!!t?.[cle]));
    bascules[0]!.b.hidden = !t?.vite;
    dire();
  }
  rafraichir();
  const element = h('div', 'cadre-r rangees-r triche', ...pli.elements);
  // Elle est tout en bas : ce qu'elle ouvre serait sous le bord de la feuille.
  pli.elements[0].addEventListener('click', () => { if (pli.ouvert) element.scrollIntoView({ block: 'start' }); });
  return { element, rafraichir };
}
