import { telephone } from './outils';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Peintre } from '../../src/catalogue/peintre';
import { climatPour, generateur } from '../../src/carte';
import { ALIX, deQuoiAdopter, domaine, donnerLAge, familles, jusqua, laVeille, plait, quandIlsAttendent, unFoyer, uneFamille, uneLettre, uneVieilleFamille } from '../../src/jeu/banc/domaine';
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
    // Du pain demandé : « Refuser » à côté de « Donner ».
    const q = ouvrir(regler(e, { demande: { pas, ouverte: true } }, {}, c), 'Familles');
    q.toucher('rangee/a-faire');
    q.toucher(`a-faire/refuser-aide/${c}`);
    expect(familles(q.etat()).find((f) => f.id === c)!.compte!.demande!.ouverte).toBe(false);
    // Chaque portrait est une image à lui : la même, à deux endroits, disparaîtrait du premier.
    const images = p.contenu().tous().filter((x) => x.balise === 'canvas');
    expect(new Set(images).size).toBe(images.length);
    p.toucher(`famille-fiche/${c}`);
    expect(p.texte()).toMatch(/Bonheur : .* Bourse \d+ pièces Vivres .* Terre Louée, \d+ m² Loyer .* Famille .* Offrir Loyer Renvoyer Voir/);
    // Le loyer s'ouvre sous les boutons, et se referme.
    expect(p.cle(`changer-loyer/${c}`)).toBeUndefined();
    p.toucher(`sa-terre/${c}`);
    expect(p.cle(`changer-loyer/${c}`)).toBeDefined();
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
    expect([p.cle(`oui/renvoyer-famille/${id}`), part()]).toEqual([undefined, undefined]);
    p.toucher(`renvoyer-famille/${id}`);
    p.toucher(`oui/renvoyer-famille/${id}`);
    expect(part()).toMatchObject({ cause: 'renvoi' });
    expect([p.cle('rangee/a-faire'), p.cle(`renvoyer-famille/${id}`)]).toEqual([undefined, undefined]);
  });
  it('une demande : Peindre mène à la carte, Refuser répond ; sans babillard, on dit pourquoi', () => {
    const p = ouvrir(quandIlsAttendent(seul), 'Familles');
    const { id } = familles(p.etat())[0]!;
    expect(p.texte()).toMatch(/Veut venir Les \S+, \S+ .*, \d+ âmes, encore \d jours? Peindre Peins une zone à louer ou à vendre : ils la regarderont\. Refuser Voir Sur tes terres : 0 sur 1 Personne encore/);
    p.toucher('rangee/faire-venir');
    expect(p.texte()).toContain('Pas encore possible Une famille est déjà là');
    p.toucher(`placer/${id}`);
    expect(p.places).toEqual([id]);
    // Refuser est sans retour : on demande, et toucher encore retire la question.
    p.toucher(`refuser/${id}`);
    expect([p.titres()[0], familles(p.etat()).map((f) => f.id)]).toEqual(['Veut venir', [id]]);
    expect(p.texte()).toMatch(/Refuser les \S+ \? Ils reprennent la route aussitôt Oui/);
    p.toucher(`refuser/${id}`);
    expect(p.cle(`oui/refuser/${id}`)).toBeUndefined();
    p.toucher(`refuser/${id}`);
    p.toucher(`oui/refuser/${id}`);
    expect(p.titres()[0]).toBe('Sur tes terres : 0 sur 1');
  });
});

describe('demander Oui, dans la petite carte d’une famille', () => {
  const partis = () => {
    const e = unVillage(2);
    const { id } = familles(e)[0]!;
    return jusqua(regler(e, { part: { pas: e.simulation!.pas + 200, cause: 'malheur' } }, {}, id), (x) => !familles(x).some((f) => f.id === id), 24 * 20);
  };
  const maison = (e: EtatJeu) => e.simulation!.familles!.laissees![0]!.id;
  it('racheter une maison laissée : les mots de Voisins, puis « Oui » ; toucher encore la retire', () => {
    const { s } = telephone(avecSim(partis(), { pieces: 4000 }));
    const f = s.familles;
    const pieces = () => s.partie.etat.simulation!.pieces;
    f.ouvrir(maison(s.partie.etat));
    f.racheter();
    expect(f.lireQuestion()).toEqual({ titre: expect.stringMatching(/^Racheter la maison des \S+ \?$/), texte: expect.stringMatching(/^Pour \d+ pièces$/) });
    expect(pieces()).toBe(4000);
    f.racheter();
    expect(f.lireQuestion()).toBeNull();
    f.repondre();
    expect(pieces(), 'sans question, « Oui » ne fait rien').toBe(4000);
    f.racheter();
    f.repondre();
    expect(pieces()).toBeLessThan(4000);
    expect(f.carte).toBeNull();
  });
  it('refuser une famille qui se présente : la question d’abord, et « Oui » les fait repartir', () => {
    const { s } = telephone(quandIlsAttendent(seul));
    const f = s.familles;
    const { id } = familles(s.partie.etat)[0]!;
    const attend = () => familles(s.partie.etat).find((x) => x.id === id)?.etape === 'attend';
    f.ouvrir(id);
    f.refuser();
    expect(f.lireQuestion()).toEqual({ titre: expect.stringMatching(/^Refuser les \S+ \?$/), texte: 'Ils reprennent la route aussitôt' });
    expect(attend(), 'un seul toucher ne les renvoie pas').toBe(true);
    f.refuser();
    f.repondre();
    expect([f.lireQuestion(), attend()]).toEqual([null, true]);
    f.refuser();
    f.repondre();
    expect([attend(), f.carte]).toEqual([false, null]);
  });
  it('à moins de cent pièces, tout de suite ; fermer la carte oublie la question', () => {
    const e = avecSim(partis(), { pieces: 4000 });
    const { s } = telephone(e);
    s.familles.ouvrir(maison(e));
    s.familles.racheter();
    s.familles.fermer();
    s.familles.ouvrir(maison(e));
    expect(s.familles.lireQuestion()).toBeNull();
    const vraie = s.familles.lireLaissee.bind(s.familles);
    s.familles.lireLaissee = (id) => { const l = vraie(id); return l && { ...l, prix: 99 }; };
    s.familles.racheter();
    expect(s.partie.etat.simulation!.pieces).toBeLessThan(4000);
  });
});

describe('demander Oui, dans Gens', () => {
  const pieces = (p: ReturnType<typeof ouvrir>): number => p.etat().simulation!.pieces;
  it('racheter une maison laissée, puis faire venir une famille : la question et son prix, puis Oui', () => {
    const e = unVillage(2);
    const { id } = familles(e)[0]!;
    const parti = jusqua(regler(e, { part: { pas: e.simulation!.pas + 200, cause: 'malheur' } }, {}, id), (x) => !familles(x).some((f) => f.id === id), 24 * 20);
    const s = parti.simulation!;
    const moi = s.personnes.find((x) => x.id === S.ID_JOUEUR)!;
    const panneau = { id: 'panneau', type: S.BABILLARD.type, modele: 0, x: moi.x + 4, y: moi.y + 2, angle: 0, echelle: 1, graine: 3 };
    const p = ouvrir(avecSim({ ...parti, exterieurs: [...parti.exterieurs, panneau] }, { pieces: 4000, faits: [...(s.faits ?? []), { id: panneau.id, genre: 'exterieur', type: panneau.type, x: panneau.x, y: panneau.y, qualite: 1 }] }), 'Familles');
    const maison = p.etat().simulation!.familles!.laissees![0]!.id;
    p.toucher('rangee/maisons-vides');
    p.toucher(`racheter/${maison}`);
    expect(p.texte()).toMatch(/Racheter la maison des \S+ \? Pour \d+ pièces Oui/);
    expect(pieces(p)).toBe(4000);
    p.toucher(`oui/racheter/${maison}`);
    expect(pieces(p)).toBeLessThan(4000);
    const reste = pieces(p);
    p.toucher('rangee/faire-venir');
    p.toucher('annonce/paysan');
    expect(p.texte()).toMatch(/Faire venir une famille : paysan \? Pour 100 pièces Oui/);
    p.toucher('annonce/paysan');
    expect(p.cle('oui/annonce/paysan')).toBeUndefined();
    p.toucher('annonce/paysan');
    p.toucher('oui/annonce/paysan');
    expect([pieces(p), p.texte().includes('On cherche : paysan')]).toEqual([reste - 100, true]);
  });
  it('demander en mariage ; donner une dot', () => {
    const p = ouvrir(plait(unFoyer(), 90), 'Ma famille');
    p.toucher('rangee/qui-te-plait');
    p.toucher(`demander/${ALIX}`);
    expect(p.texte()).toMatch(/Demander Alix en mariage \? Vous vous plaisez beaucoup\. Oui/);
    expect(p.etat().simulation!.lignee!.noces).toBeUndefined();
    p.toucher(`oui/demander/${ALIX}`);
    expect(p.etat().simulation!.lignee!.noces).toBeDefined();
    const q = ouvrir(uneVieilleFamille(), 'Ma famille');
    const avant = pieces(q);
    q.toucher('heritier');
    q.toucher('dot/enfant-2');
    expect(q.texte()).toMatch(/Donner une dot à Lise \? Pour 200 pièces\. Elle quitte ta maison et se marie ailleurs\. Oui/);
    expect(pieces(q)).toBe(avant);
    q.toucher('oui/dot/enfant-2');
    expect(pieces(q)).toBe(avant - 200);
  });
});

describe('Ma famille : ce qui est sans retour demande « Oui »', () => {
  it('adopter', () => {
    const p = ouvrir(deQuoiAdopter(), 'Ma famille');
    p.toucher('adopter');
    expect(p.etat().simulation!.lignee!.adoption).toBeUndefined();
    expect(p.texte()).toMatch(/Adopter un enfant \? Il arrive demain matin, et reste chez toi Oui/);
    p.toucher('oui/adopter');
    expect(p.etat().simulation!.lignee!.adoption).toBeDefined();
  });
  it('refuser le parti d’une lettre', () => {
    const p = ouvrir(uneLettre(), 'Ma famille');
    p.toucher('rangee/a-faire');
    p.toucher('lire-parti');
    p.toucher('parti/non');
    expect(S.lireLignee(p.etat())!.lettre).toBeTruthy();
    expect(p.texte()).toMatch(/Refuser l’offre du père \S+ \? Elle est perdue pour cette année Oui/);
    p.toucher('oui/parti/non');
    expect(S.lireLignee(p.etat())!.lettre).toBeFalsy();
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
    const fin = ouvrir(laVeille(), 'Ma famille');
    fin.toucher('rangee/a-faire');
    expect(fin.texte()).toMatch(/À faire \d Tes forces baissent Il te reste 1 jour Voir/);
    fin.toucher('a-faire/heritier');
    expect(fin.titres()[0]).toBe('Qui te suivra ?');
    expect(ouvrir(laVeille(), 'Ma famille').texte()).toMatch(/Passer la main Thomas te suivrait\. Tes forces baissent\. Il te reste 1 jour Voir/);
    const p = ouvrir(seul, 'Ma famille');
    expect([p.cle('rangee/a-faire'), p.cle('heritier'), p.cle('souhaiter')]).toEqual([undefined, undefined, undefined]);
    expect(p.texte()).toMatch(/Ta maison Tes couleurs Tu choisiras .* Choisir Nom de ta famille Pas encore Qui te plaît \? Personne pour le moment$/);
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
    expect(p.texte()).toMatch(/Salaire 3 pièces par jour\. Payé jusqu’à demain Dort Maison 1 Chaque jour Les travaux simples\. Donne-lui une liste Travaux Équipement Voir Le reste/);
    p.toucher('gens-fiche/joueur');
    expect(p.cle('travaux/perrin')).toBeUndefined();
    expect(p.contenu().tous().filter((e) => e.className === 'fiche-std')).toHaveLength(1);
    p.toucher('a-faire/loger');
    expect(p.menes).toEqual([['dormir', 'Un lit sous un toit, ou une hutte.']]);
  });
  it('prêté à une famille : on le lit sur sa ligne, et sa fiche le rappelle', () => {
    const e = unVillage(2);
    const s = e.simulation!;
    const f = s.familles!.familles[0]!;
    const colin = equipe().simulation!.personnes.find((x) => x.id === 'perrin')!;
    const demande = avecSim(e, { personnes: [...s.personnes, { ...colin, contrat: { ...colin.contrat!, payeJusqua: s.pas + 9 * JOUR, abrite: s.pas } }], familles: { ...s.familles!, familles: s.familles!.familles.map((x) => (x.id === f.id ? { ...x, bourse: 500 } : x)), village: { ...s.familles!.village!, bras: { famille: f.id, personne: 'perrin', prix: 20, etape: 'demande', depuis: s.pas } } } });
    const oui = S.repondreBras(demande, true);
    if (!oui.ok) throw new Error(oui.raison);
    const p = ouvrir(oui.etat, 'Gens');
    expect(vu(p.cle('gens-fiche/perrin')!)).toBe(`Perrin, charpentier Prêté aux ${f.nom}, encore 4 jours`);
    p.toucher('gens-fiche/perrin');
    p.toucher('rappeler/perrin');
    expect(p.etat().simulation!.familles!.village!.bras).toBeUndefined();
    expect(p.cle('rappeler/perrin')).toBeUndefined();
  });
  it('malade : en rouge sur sa ligne, et le conseil dans sa fiche ; plus assez pour les salaires : dans « À faire »', () => {
    const e = equipe();
    const p = ouvrir(avecSim(e, { pieces: 5, personnes: e.simulation!.personnes.map((x) => (x.id === 'perrin' ? { ...x, vie: { ...x.vie, mal: { sorte: 'rhume', depuis: e.simulation!.pas, reste: 3 } } } : x)) }), 'Gens');
    expect(vu(p.cle('gens-fiche/perrin')!)).toBe('Perrin, charpentier A pris froid');
    p.toucher('gens-fiche/perrin');
    expect(p.texte()).toMatch(/Un rhume, encore \d+ jours?\. Pour guérir plus vite : /);
    p.toucher('rangee/a-faire');
    expect(p.texte()).toContain('Plus assez pour les salaires 7 pièces par jour, tu en as 5');
  });
  it('au-delà de vingt : toi et les soucis d’abord, puis une rangée repliée par métier ; personne ne manque', () => {
    const e = equipe();
    const modele = e.simulation!.personnes.find((x) => x.id === 'perrin')!;
    const foule = avecSim(e, { personnes: [...e.simulation!.personnes, ...Array.from({ length: 30 }, (_, i) => ({ ...modele, id: `f${i}`, nom: `Guy ${i}`, vocation: i % 2 ? 'paysan' as const : 'charpentier' as const, metiers: { [i % 2 ? 'paysan' : 'charpentier']: 1 } }))] });
    const p = ouvrir(foule, 'Gens');
    const lignes = (): string[] => p.contenu().tous().flatMap((x) => (x.dataset['cle']?.startsWith('gens-fiche/') ? [x.dataset['cle'].slice(11)] : []));
    expect(lignes()).toEqual(['joueur', 'colin', 'aubin']);
    expect([vu(p.cle('rangee/metier/Charpentier')!), vu(p.cle('rangee/metier/Paysan')!)]).toEqual(['Charpentier 16', 'Paysan 15']);
    p.toucher('rangee/metier/Charpentier');
    p.toucher('rangee/metier/Paysan');
    expect(lignes().sort()).toEqual(foule.simulation!.personnes.filter((x) => x.statut !== 'libre').map((x) => x.id).sort());
    // Venu de sa petite carte : sa rangée est déjà ouverte.
    expect(ouvrir(foule, 'Gens', { ecran: 'salaire', id: 'f3' }).cle('fixer')).toBeDefined();
  });
  it('payer depuis « À faire »', () => {
    const p = ouvrir(equipe(), 'Gens');
    const avant = S.pieces(p.etat());
    p.toucher('rangee/a-faire');
    p.toucher('a-faire/payer/aubin');
    expect([avant - S.pieces(p.etat()), S.ceQuOnDoit(p.etat(), 'aubin')]).toEqual([8, 0]);
  });
  it('un retard de cent pièces ou plus : « Oui » d’abord, dans « À faire » comme dans la fiche', () => {
    const e = equipe();
    const cher = avecSim(e, { pieces: 500, personnes: e.simulation!.personnes.map((x) => (x.id === 'aubin' ? { ...x, contrat: { ...x.contrat!, salaire: 60 } } : x)) });
    expect(S.ceQuOnDoit(cher, 'aubin')).toBe(120);
    for (const [ouvre, payer] of [['rangee/a-faire', 'a-faire/payer/aubin'], ['gens-fiche/aubin', 'payer/aubin']] as const) {
      const p = ouvrir(cher, 'Gens');
      p.toucher(ouvre);
      p.toucher(payer);
      expect(S.pieces(p.etat())).toBe(500);
      expect(p.texte()).toMatch(/Payer Aubin \? Pour 120 pièces Oui/);
      p.toucher(`oui/${payer}`);
      expect([S.pieces(p.etat()), S.ceQuOnDoit(p.etat(), 'aubin')]).toEqual([380, 0]);
    }
  });
  it('le salaire et le renvoi s’ouvrent dans la fiche, l’un refermant l’autre ; on ne renvoie qu’après « Oui »', () => {
    const p = ouvrir(equipe(), 'Gens');
    p.toucher('gens-fiche/perrin');
    expect(p.cle('salaire/perrin')).toBeUndefined();
    p.toucher('reste/perrin');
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
    expect([p.cle('oui/renvoyer/perrin'), p.etat().simulation!.personnes.find((x) => x.id === 'perrin')!.statut]).toEqual([undefined, 'solde']);
    // Le salaire referme la question, et l'inverse.
    p.toucher('renvoyer/perrin');
    p.toucher('salaire/perrin');
    expect([!!p.cle('fixer'), p.cle('oui/renvoyer/perrin')]).toEqual([true, undefined]);
    p.toucher('renvoyer/perrin');
    expect(p.cle('fixer')).toBeUndefined();
    p.toucher('oui/renvoyer/perrin');
    expect(p.etat().simulation!.personnes.find((x) => x.id === 'perrin')!.statut).toBe('libre');
  });
  it('trop loin : « Oui » est gris, et l’on peut aller le voir ; sa petite carte ouvre sa fiche au bon endroit', () => {
    const p = ouvrir(equipe(), 'Gens', { ecran: 'renvoyer', id: 'colin' });
    expect(p.cle('oui/renvoyer/colin')!.disabled).toBe(true);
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
