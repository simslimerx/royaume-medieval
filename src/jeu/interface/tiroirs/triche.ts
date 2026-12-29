import type { Peintre } from '../../../catalogue/peintre';
import { type GroupeRessource, GROUPES, type IdRessource, RESSOURCES } from '../../../donnees/ressources';
import { bouton, h, presser } from '../dom';
import { ALLURES_TRICHE, DON_MAX, donnerRessource, reglerTriche, toutRemplir } from '../lectures';
import { insecables } from '../mode';
import { imageRessource } from '../royaume/images';
import type { Session } from '../session';

/** La section « Triche », tout en bas du Menu, repliée. Chaque bouton est une commande de la simulation (`src/simulation/triche.ts`). */

type Choix = IdRessource | 'pieces';
/** Ce que l'on demande le plus souvent, avant les familles. */
const DABORD: readonly Choix[] = ['bois', 'pierre', 'pain', 'pieces', 'planches', 'paille', 'clous'];
const AJOUTS = [1, 10, 50, 100] as const;
const nomDe = (c: Choix): string => (c === 'pieces' ? 'Pièces' : RESSOURCES[c].nom);
const simple = (s: string): string => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/** Les ressources à proposer, par famille ; `cherche` : seulement celles dont le nom, ou la famille, contient ce mot. Une ressource que ce pays ne connaît pas n'y est pas. */
export function ressourcesADonner(cherche = '', legendes = false): { titre: string; choix: Choix[] }[] {
  const mot = simple(cherche.trim());
  const ids = (Object.keys(RESSOURCES) as IdRessource[]).filter((id) => !DABORD.includes(id) && (legendes || !/mithril|runite/.test(id)));
  const familles = [{ titre: 'D’abord', choix: [...DABORD] }, ...(Object.keys(GROUPES) as GroupeRessource[]).map((g) => ({ titre: GROUPES[g], choix: ids.filter((id) => RESSOURCES[id].groupe === g) as Choix[] }))];
  return familles.map((f) => ({ ...f, choix: mot && !simple(f.titre).includes(mot) ? f.choix.filter((c) => simple(nomDe(c)).includes(mot)) : f.choix })).filter((f) => f.choix.length);
}

export function sectionTriche(s: Session, peintre: Peintre): { element: HTMLElement; rafraichir(): void } | null {
  const lire = () => s.partie.etat.simulation?.triche;
  if (!s.partie.etat.simulation || s.partie.etat.simulation.seulement) return null;
  const faire = (r: ReturnType<typeof reglerTriche>, dit?: string): void => {
    s.nouvelleAction();
    if (s.recolte.appliquer(r) && dit && !s.message) s.avis(dit);
    rafraichir();
  };
  const regler = (r: Parameters<typeof reglerTriche>[1]): void => faire(reglerTriche(s.partie.etat, r));
  const allumer = bouton('principal', () => {
    if (lire()) return regler({ allumee: true });
    s.confirmer('Allumer la triche ?', 'C’est pour essayer. Tu peux l’éteindre quand tu veux.', 'Allumer', () => regler({ allumee: true }));
  }, 'Allumer la triche');
  const eteindre = bouton('bouton-triche', () => regler({ allumee: undefined }), 'Éteindre la triche');

  // ── Donner des ressources ──
  let choix: Choix = 'bois';
  let quantite = 10;
  const champ = h('input', 'champ-triche');
  Object.assign(champ, { type: 'search', placeholder: 'Chercher une ressource' });
  champ.setAttribute('aria-label', 'Chercher une ressource');
  const liste = h('div', 'liste-triche');
  const nombre = h('input', 'nombre-triche');
  Object.assign(nombre, { type: 'number', min: '1', max: String(DON_MAX), inputMode: 'numeric' });
  nombre.setAttribute('aria-label', 'Quantité à donner');
  const donner = bouton('principal', () => faire(donnerRessource(s.partie.etat, choix, quantite), `${nomDe(choix)} : ${quantite} de plus.`), 'Donner');
  const dire = (): void => {
    if (document.activeElement !== nombre) nombre.value = String(quantite);
    donner.textContent = `Donner : ${nomDe(choix).toLowerCase()}, ${quantite}`;
  };
  const mettre = (n: number): void => { quantite = Math.max(1, Math.min(DON_MAX, Math.floor(n) || 1)); dire(); };
  nombre.addEventListener('input', () => mettre(Number(nombre.value)));
  nombre.addEventListener('change', () => { nombre.value = String(quantite); });
  const montrer = (): void => {
    peintre.oublier(liste);
    const familles = ressourcesADonner(champ.value, !!s.partie.etat.simulation?.legendes);
    liste.replaceChildren(...(familles.length ? familles.flatMap((f) => [h('h4', '', f.titre), h('div', 'puces-triche', ...f.choix.map((c) => {
      const b = bouton('puce-triche', () => { choix = c; for (const x of liste.querySelectorAll('button')) presser(x, x === b); dire(); }, ...(c === 'pieces' ? [] : [imageRessource(peintre, c)]), h('span', '', nomDe(c)));
      presser(b, c === choix);
      return b;
    }))]) : [h('p', 'sous', 'Rien de ce nom.')]));
  };
  champ.addEventListener('input', montrer);

  // ── Plus vite, et sans besoins ──
  const vitesses = ([undefined, ...ALLURES_TRICHE] as const).map((v) => ({ v, b: bouton('', () => regler({ vite: v }), v ? `×${v}` : 'Normal') }));
  const allure = h('div', 'segments', ...vitesses.map((x) => x.b));
  allure.setAttribute('role', 'group');
  allure.setAttribute('aria-label', 'Mon personnage travaille plus vite');
  const bascule = (cle: 'ouvriers' | 'sansBesoins' | 'gensSansBesoins', texte: string) => {
    const b = bouton('bascule-triche', () => regler({ [cle]: lire()?.[cle] ? undefined : true }), h('span', '', texte), h('i', ''));
    b.setAttribute('role', 'switch');
    return { cle, b };
  };
  const bascules = [bascule('ouvriers', 'Aussi mes ouvriers'), bascule('sansBesoins', 'Mon personnage n’a plus de besoins'), bascule('gensSansBesoins', 'Mes gens et mes bêtes non plus')];
  const remplir = bouton('bouton-triche', () => faire(toutRemplir(s.partie.etat), 'Tout le monde est rassasié, reposé et au chaud.'), 'Tout remplir');
  const corps = h('div', 'corps-triche',
    h('h3', '', 'Donner des ressources'), champ, liste,
    h('div', 'quantite-triche', nombre, ...AJOUTS.map((n) => bouton('', () => mettre((quantite === 1 && n > 1 ? 0 : quantite) + n), `+${n}`)), bouton('', () => mettre(1), 'Vider')), donner,
    h('h3', '', 'Mon personnage travaille plus vite'), allure, h('p', 'sous', insecables('Il marche aussi plus vite, trois fois au plus.')), bascules[0]!.b,
    h('h3', '', 'Besoins'), h('p', 'sous', insecables('Ni faim, ni soif, ni sommeil, ni froid : rien ne les arrête, et ils ne mangent plus tes vivres.')), bascules[1]!.b, bascules[2]!.b, remplir, eteindre);
  const deja = h('span', 'deja-triche', 'déjà utilisée dans ce pays');
  const element = h('details', 'triche', h('summary', '', h('b', '', 'Triche'), deja), h('p', 'sous', 'Pour essayer : des ressources, un personnage plus rapide, plus de besoins.'), allumer, corps);
  let ouverte = false;
  element.addEventListener('toggle', () => { ouverte ||= element.open; if (ouverte && !liste.childElementCount) montrer(); });
  function rafraichir(): void {
    const t = lire();
    deja.hidden = !t;
    allumer.hidden = !!t?.allumee;
    corps.hidden = !t?.allumee;
    vitesses.forEach(({ v, b }) => presser(b, t?.vite === v));
    for (const { cle, b } of bascules) b.setAttribute('aria-checked', String(!!t?.[cle]));
    bascules[0]!.b.hidden = !t?.vite;
    dire();
  }
  rafraichir();
  return { element, rafraichir };
}
