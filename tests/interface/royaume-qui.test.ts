import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Peintre } from '../../src/catalogue/peintre';
import { climatPour, generateur } from '../../src/carte';
import { ALIX, domaine, donnerLAge, familles, jusqua, laVeille, quandIlsAttendent, uneFamille, uneVieilleFamille } from '../../src/jeu/banc/domaine';
import { avecSim } from '../../src/jeu/banc/ferme';
import { regler, unVillage } from '../../src/jeu/banc/village';
import type { EtatJeu } from '../../src/jeu/contrat';
import type { Commande, Destination, SujetGens } from '../../src/jeu/interface/royaume/outils';
import { creerPageRoyaume } from '../../src/jeu/interface/royaume/page';
import type { EcranRoyaume } from '../../src/jeu/interface/royaume/rubriques';
import { brancherCarte } from '../../src/modele';
import * as S from '../../src/simulation';
import { type FauxElement, faussePage } from './faux-dom';

/** Les pages de la rubrique Gens. */
const peintre = { poser: () => {}, oublier: () => {} } as unknown as Peintre;
/** Sans ce qui n'est que pour la voix. */
const vu = (e: FauxElement): string => (e.className === 'voix-r' ? '' : e.enfants.map((x) => (typeof x === 'string' ? x : vu(x))).join(' ')).replace(/[\s\u00a0\u202f]+/g, ' ').trim();
function ouvrir(depart: EtatJeu, ecran: EcranRoyaume, sujet?: SujetGens) {
  const o = { etat: depart };
  const menes: [Destination, string | undefined][] = [];
  const places: string[] = [];
  const page = creerPageRoyaume(peintre, { niveaux: true, metiers: true, ferme: () => {}, montrer: () => {}, lire: () => {}, mener: (ou, dit) => void menes.push([ou, dit]), poser: () => {}, placer: (id) => void places.push(id), agir: (c: Commande) => { const r = c(o.etat); if (r.ok) o.etat = r.etat; return r; } });
  page.ouvrir(o.etat, ecran, sujet);
  const racine = page.element as unknown as FauxElement;
  const contenu = (): FauxElement => racine.tous().find((e) => e.className === 'contenu')!;
  const cle = (c: string): FauxElement | undefined => contenu().tous().find((e) => e.dataset['cle'] === c);
  return { menes, places, racine, contenu, cle, page, etat: () => o.etat, texte: () => vu(contenu()),
    toucher(c: string) { const b = cle(c); if (!b) throw new Error(`rien à toucher : ${c}`); if (b.disabled) throw new Error(`inactif : ${c}`); b.click(); page.suivre(o.etat, Infinity); },
    titres: () => contenu().tous().filter((e) => e.balise === 'h2').map(vu) };
}
const JOUR = 1440;
let seul: EtatJeu;
/** Colin dort dehors, loin ; Aubin n'est pas payé ; Perrin a tout ce qu'il lui faut. */
function equipe(): EtatJeu {
  const s = seul.simulation!;
  const p = s.personnes.find((q) => q.id === S.ID_JOUEUR)!;
  const quelqu = (id: string, nom: string, vocation: 'paysan' | 'bucheron' | 'charpentier', dx: number, contrat: Partial<S.ContratOuvrier>): S.Personne => ({ ...p, id, nom, statut: 'solde', vocation, metiers: { [vocation]: 1 }, x: p.x + dx, ordres: [], consignes: [], contrat: { salaire: 0, payeJusqua: s.pas + JOUR, depuis: s.pas - 9 * JOUR, abrite: s.pas, ...contrat } });
  return avecSim(seul, { personnes: [...s.personnes,
    quelqu('colin', 'Colin', 'paysan', 60, { plainte: { raison: 'sans_toit', depuis: s.pas } }),
    quelqu('aubin', 'Aubin', 'bucheron', 2, { salaire: 4, payeJusqua: s.pas - 1.5 * JOUR, plainte: { raison: 'impaye', depuis: s.pas - JOUR } }),
    quelqu('perrin', 'Perrin', 'charpentier', -2, { salaire: 3 }),
  ] });
}
beforeAll(() => {
  for (const [k, v] of Object.entries(faussePage())) vi.stubGlobal(k, v);
  brancherCarte(generateur, climatPour);
  seul = domaine().e;
}, 120_000);
afterAll(() => void vi.unstubAllGlobals());

describe('la page Métiers', () => {
  it('par besoin : Nourrir est ouverte ; ceux que l’on a, puis les utiles, puis les autres', () => {
    const r = S.activerMetiers(equipe());
    if (!r.ok) throw new Error(r.raison);
    const p = ouvrir(r.etat, 'Métiers');
    expect(p.titres()).toEqual(['Pour quoi faire ?']);
    const rangees = p.contenu().tous().filter((e) => e.dataset['cle']?.startsWith('rangee/'));
    expect(rangees.map((e) => e.getAttribute('aria-expanded'))).toEqual(['true', 'false', 'false', 'false', 'false', 'false']);
    expect(vu(rangees[1]!)).toMatch(/^Bâtir 3 chez toi/);
    expect(vu(rangees[5]!)).toBe('Plus tard 11');
    p.toucher('rangee/besoin/Bâtir');
    const cases = p.contenu().tous().filter((e) => e.className.includes('metier-std')).map((e) => (e.className.includes('ici-std') ? 0 : e.className.includes('mal-r') ? 1 : 2));
    expect(cases.slice(0, 15)).toEqual([...cases.slice(0, 15)].sort());
    expect(cases.slice(15)).toEqual([...cases.slice(15)].sort());
    p.toucher('metier/bucheron');
    expect(p.texte()).toMatch(/Chez toi : (Toi, \S+ ; )?Aubin, \S+.* Salaire habituel : \d+ pièces par jour/);
    // Un seul détail à la fois, d'un besoin à l'autre.
    p.toucher('metier/paysan');
    expect(p.contenu().tous().filter((e) => e.className.includes('detail-std'))).toHaveLength(1);
    p.toucher('rangee/besoin/Plus tard');
    expect(p.texte()).toContain('Curé Attend l’église');
  });
});

describe('la page Voisins', () => {
  it('ce qui ne va pas chez eux se règle depuis « À faire » ; une fiche à la fois', () => {
    let e = unVillage(3);
    const [a, b, c] = familles(e).map((f) => f.id);
    const { pas } = e.simulation!;
    e = regler(e, { toit: 13, bonheur: 20 }, {}, a);
    e = regler(e, { part: { pas: pas + 3000, cause: 'impots' }, bonheur: 12 }, {}, b);
    const p = ouvrir(e, 'Familles');
    expect(p.titres()).toEqual(['Sur tes terres : 3 sur 8', 'Le reste']);
    expect(vu(p.cle('rangee/a-faire')!)).toBe('À faire 2');
    p.toucher('rangee/a-faire');
    expect(p.texte()).toMatch(/sont malheureux Leur toit fuit Aider Les \S+ partent dans 3 jours L’impôt est trop lourd Voir/);
    // Chaque portrait est une image à lui : la même, à deux endroits, disparaîtrait du premier.
    const images = p.contenu().tous().filter((x) => x.balise === 'canvas');
    expect(new Set(images).size).toBe(images.length);
    p.toucher(`famille-fiche/${c}`);
    expect(p.texte()).toMatch(/Bonheur : .* Bourse \d+ pièces Vivres .* Terre Louée, \d+ m² Loyer .* Famille .* Offrir Renvoyer Voir/);
    p.toucher(`famille-fiche/${a}`);
    expect(p.contenu().tous().filter((x) => x.className === 'fiche-std')).toHaveLength(1);
  });
  it('on ne renvoie une famille qu’après « Oui » ; ensuite, plus rien à faire pour elle', () => {
    const p = ouvrir(unVillage(1), 'Familles');
    const { id } = familles(p.etat())[0]!;
    const part = (): unknown => familles(p.etat())[0]!.compte!.part;
    p.toucher(`famille-fiche/${id}`);
    p.toucher(`renvoyer-famille/${id}`);
    expect(p.texte()).toMatch(/Renvoyer les \S+ \? Ils auront douze jours pour partir\./);
    p.toucher(`renvoyer-famille/${id}`);
    expect([p.cle('partir-famille'), part()]).toEqual([undefined, undefined]);
    p.toucher(`renvoyer-famille/${id}`);
    p.toucher('partir-famille');
    expect(part()).toMatchObject({ cause: 'renvoi' });
    expect([p.cle('rangee/a-faire'), p.cle(`renvoyer-famille/${id}`)]).toEqual([undefined, undefined]);
  });
  it('une demande : Placer mène à la carte, Refuser répond ; sans babillard, on dit pourquoi', () => {
    const p = ouvrir(quandIlsAttendent(seul), 'Familles');
    const { id } = familles(p.etat())[0]!;
    expect(p.texte()).toMatch(/Veut venir Les \S+, \S+ .*, \d+ âmes, encore \d jours? Placer Refuser Voir Sur tes terres : 0 sur 1 Personne encore/);
    p.toucher('rangee/faire-venir');
    expect(p.texte()).toContain('Pas encore possible Une famille est déjà là');
    p.toucher(`placer/${id}`);
    expect(p.places).toEqual([id]);
    p.toucher(`refuser/${id}`);
    expect(p.titres()[0]).toBe('Sur tes terres : 0 sur 1');
  });
});

describe('la page Ma famille', () => {
  it('ce qui attend une réponse, l’arbre, et une fiche à la fois dessous', () => {
    const p = ouvrir(uneFamille(), 'Ma famille');
    expect(p.titres()).toEqual(['Ma famille', 'Ta maison']);
    expect(vu(p.cle('rangee/a-faire')!)).toBe('À faire 2');
    p.toucher('tete/enfant-2');
    expect(p.texte()).toMatch(/Lise 8 ans, aide trois heures par jour, et joue, enfant de toi et Alix Prénom Chronique Voir/);
    p.toucher('chronique/enfant-2');
    expect(p.texte()).toMatch(/An \d+ Naissance de Lise\./);
    p.toucher('tete/enfant-1');
    expect(p.contenu().tous().filter((x) => x.className.includes('seule-std'))).toHaveLength(1);
    expect(p.texte()).toMatch(/Thomas 12 ans, attend un métier, enfant de toi et Alix Métier Prénom Chronique Voir/);
    p.toucher('tete/enfant-1');
    expect(p.cle('prenom/enfant-1')).toBeUndefined();
  });
  it('un métier : en vert ce que quelqu’un sait enseigner, d’abord ; puis sa fiche', () => {
    const p = ouvrir(uneFamille(), 'Ma famille');
    p.toucher('rangee/a-faire');
    p.toucher('choisir/enfant-1');
    const cases = p.contenu().tous().filter((x) => x.className.includes('metier-std'));
    const verts = cases.map((x) => x.className.includes('ici-std'));
    expect(verts).toEqual([...verts].sort((a, b) => Number(b) - Number(a)));
    expect(vu(p.cle('metier/menuisier')!)).toBe('Menuisier Alix');
    // Lise a huit ans : elle n'enseigne pas.
    expect(cases.map(vu).join(' ')).not.toContain('Lise');
    p.toucher('metier/menuisier');
    expect(p.texte()).toMatch(/Thomas 12 ans, apprend le métier de menuisier avec Alix/);
    expect(vu(p.cle('rangee/a-faire')!)).toBe('À faire 1');
  });
  it('on ne passe la main qu’après la question ; Retour y renonce', () => {
    const p = ouvrir(uneVieilleFamille(), 'Ma famille');
    const main = (): unknown => p.etat().simulation!.lignee!.passage;
    p.toucher('heritier');
    p.toucher('heritier/passer');
    expect(p.texte()).toContain('On ne revient pas en arrière.');
    expect([p.page.reculer(), main(), !!p.cle('heritier/passer')]).toEqual([true, undefined, true]);
    p.toucher('heritier/passer');
    p.toucher('heritier/oui');
    expect(main()).toBeDefined();
  });
  it('veuf, on le dit ; elle reste dans l’arbre, et sa pierre attend', () => {
    const e = donnerLAge(uneVieilleFamille(), ALIX, 79);
    const { pas, personnes } = e.simulation!;
    const p = ouvrir(jusqua(avecSim(e, { personnes: personnes.map((x) => (x.id === ALIX ? { ...x, vie: { ...x.vie, fin: pas + 600 } } : x)) }), (x) => !x.simulation!.lignee!.conjoint, 48), 'Ma famille');
    p.toucher('tete/joueur');
    expect(p.texte()).toMatch(/\d+ ans, veuf d’Alix/);
    p.toucher(`tete/${ALIX}`);
    expect(p.texte()).toMatch(/Alix Vécut \d+ ans\..* Poser sa pierre/);
  });
  it('la fin annoncée se lit sur la ligne de l’héritier ; seul, rien à faire et « Qui te plaît ? »', () => {
    expect(ouvrir(laVeille(), 'Ma famille').texte()).toMatch(/Passer la main Thomas te suivrait\. Tes forces baissent\. Il te reste 1 jour Voir/);
    const p = ouvrir(seul, 'Ma famille');
    expect([p.cle('rangee/a-faire'), p.cle('heritier'), p.cle('souhaiter')]).toEqual([undefined, undefined, undefined]);
    expect(p.texte()).toMatch(/Ta maison Tes couleurs Tu choisiras .* Choisir Nom de ta maison Pas encore Qui te plaît \? Personne pour le moment$/);
  });
});

describe('la page Mes gens', () => {
  it('ce qui presse, puis une ligne par personne ; une seule fiche à la fois', () => {
    const p = ouvrir(equipe(), 'Gens');
    expect(p.titres()).toEqual(['Au travail : 7 pièces par jour', 'Le reste']);
    expect(vu(p.cle('rangee/a-faire')!)).toBe('À faire 2');
    p.toucher('rangee/a-faire');
    expect(p.texte()).toMatch(/Colin dort dehors Il partira dans 3 jours Loger Aubin n’est pas payé Tu lui dois 8 pièces Payer/);
    expect(['joueur', 'colin', 'aubin'].map((id) => vu(p.cle(`gens-fiche/${id}`)!).replace(/^(\S+, \S+) (.*)/, '$1 | $2')).slice(1)).toEqual(['Colin, paysan | Dort dehors', 'Aubin, bûcheron | Pas payé']);
    p.toucher('gens-fiche/perrin');
    expect(p.texte()).toMatch(/Salaire 3 pièces par jour\. Payé jusqu’à demain Dort Maison 1 Chaque jour Ce qu’il y a à faire Travaux Salaire Renvoyer Voir/);
    p.toucher('gens-fiche/joueur');
    expect(p.cle('travaux/perrin')).toBeUndefined();
    expect(p.contenu().tous().filter((e) => e.className === 'fiche-std')).toHaveLength(1);
    p.toucher('a-faire/loger');
    expect(p.menes).toEqual([['dormir', 'Un lit sous un toit, ou une hutte.']]);
  });
  it('payer depuis « À faire »', () => {
    const p = ouvrir(equipe(), 'Gens');
    const avant = S.pieces(p.etat());
    p.toucher('rangee/a-faire');
    p.toucher('a-faire/payer/aubin');
    expect([avant - S.pieces(p.etat()), S.ceQuOnDoit(p.etat(), 'aubin')]).toEqual([8, 0]);
  });
  it('le salaire et le renvoi s’ouvrent dans la fiche, l’un refermant l’autre ; on ne renvoie qu’après « Oui »', () => {
    const p = ouvrir(equipe(), 'Gens');
    p.toucher('gens-fiche/perrin');
    p.toucher('salaire/perrin');
    expect(p.cle('fixer')!.disabled).toBe(true);
    p.toucher('regler/perrin/plus');
    p.toucher('fixer');
    expect(p.etat().simulation!.personnes.find((x) => x.id === 'perrin')!.contrat!.salaire).toBe(4);
    expect(p.cle('fixer')).toBeUndefined();
    p.toucher('salaire/perrin');
    p.toucher('renvoyer/perrin');
    expect([p.cle('fixer'), p.texte().includes('Renvoyer Perrin ? Il pose ce qu’il porte et s’en va Oui')]).toEqual([undefined, true]);
    p.toucher('renvoyer/perrin');
    expect([p.cle('partir'), p.etat().simulation!.personnes.find((x) => x.id === 'perrin')!.statut]).toEqual([undefined, 'solde']);
    p.toucher('renvoyer/perrin');
    p.toucher('partir');
    expect(p.etat().simulation!.personnes.find((x) => x.id === 'perrin')!.statut).toBe('libre');
  });
  it('trop loin : « Oui » est gris, et l’on peut aller le voir ; sa petite carte ouvre sa fiche au bon endroit', () => {
    const p = ouvrir(equipe(), 'Gens', { ecran: 'renvoyer', id: 'colin' });
    expect(p.cle('partir')!.disabled).toBe(true);
    expect(p.texte()).toContain('Trop loin pour t’entendre Va d’abord voir Colin Y aller');
    expect(p.cle('rejoindre/colin')).toBeDefined();
  });
  it('un proche n’a ni salaire ni renvoi ; seul, « À faire » est absente et rien ne manque à dire', () => {
    const e = equipe();
    const proche = avecSim(e, { personnes: e.simulation!.personnes.map((x) => (x.id === 'perrin' ? { ...x, parente: { parents: [S.ID_JOUEUR] } } : x)) });
    const p = ouvrir(proche, 'Gens');
    p.toucher('gens-fiche/perrin');
    expect([p.cle('salaire/perrin'), p.cle('renvoyer/perrin'), p.texte().includes('Famille Ton enfant')]).toEqual([undefined, undefined, true]);
    const q = ouvrir(seul, 'Gens');
    expect([q.cle('rangee/a-faire'), q.titres()]).toEqual([undefined, ['Au travail', 'Le reste']]);
    expect(q.texte()).toMatch(/un journalier se présentera bientôt\. Le reste Babillard À poser/);
  });
});
