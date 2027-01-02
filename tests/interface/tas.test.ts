import { beforeAll, beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import type { EtatJeu } from '../../src/jeu/contrat';
import { type CibleAgir } from '../../src/jeu/interface/fiches';
import { batiTout } from '../../src/jeu/banc/ferme';
import { brancherCarte, carteDe, nouvellePartieCarte, planToutFait, poserExterieur } from '../../src/modele';
import * as S from '../../src/simulation';
import { avancer, commencer, creerChamp, etapeMaison } from '../../src/simulation';
import { groupesAutour } from '../../src/simulation/chasse';
import { sansCaravane } from '../../src/jeu/interface/royaume/exemple';
import { telephone } from './outils';

/** Un tas posé à terre se touche, où qu'il soit : il passe devant ce qui est dessous, et le même menu montre les deux. */

let base: EtatJeu;
let d: { x: number; y: number };
beforeAll(() => {
  brancherCarte(generateur, climatPour);
  const r = commencer(nouvellePartieCarte({ taille: 'petite', graine: 7 }));
  if (!r.ok) throw new Error(r.raison);
  base = sansCaravane(r.etat);
  d = carteDe(base)!.depart;
});
beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

type Tel = ReturnType<typeof telephone>;
type P = { x: number; y: number };
const ok = <T extends { ok: boolean }>(r: T): Extract<T, { ok: true }> => { if (!r.ok) throw new Error((r as unknown as { raison: string }).raison); return r as Extract<T, { ok: true }>; };
const tas = (e: EtatJeu, p: P, contenu: object = { legumes: 6 }): EtatJeu => ({ ...e, simulation: { ...e.simulation!, stocks: [...e.simulation!.stocks, { id: 'sol-essai', genre: 'sol' as const, ...p, contenu }] } });
const devant = (e: EtatJeu, p: P, echelle = 30): Tel => {
  const t = telephone(e);
  t.s.changerOutil('agir');
  Object.assign(t.s.camera.vue, { cx: p.x, cy: p.y, echelle });
  return t;
};
const tenir = (t: Tel, p: P): string[] => { t.s.roulette.fermer(); t.s.derouler(t.px(p.x, p.y)); return t.s.roulette.crans.filter((c) => c.ou === 'ligne').map((c) => c.id); };
const sous = (t: Tel, p: P): CibleAgir | null => t.s.recolte.sous(p, 6);
/** Un champ de sept mètres sur six, et le tas en plein milieu, là où la récolte se pose. */
const surUnChamp = (contenu?: object): { e: EtatJeu; p: P; id: string } => {
  const [x, y] = [Math.floor(d.x) + 12, Math.floor(d.y) + 12];
  const e = ok(creerChamp(base, Array.from({ length: 42 }, (_, i) => ({ x: x + (i % 7), y: y + Math.floor(i / 7) })), 'legumes')).etat;
  const p = { x: x + 3.5, y: y + 3 };
  return { e: tas(e, p, contenu), p, id: e.simulation!.parcelles[0]!.id };
};

describe('un tas posé sur un champ', () => {
  it('passe devant, et le champ suit dans le même menu, sous son titre', () => {
    const { e, p, id } = surUnChamp();
    const t = devant(e, p);
    expect(sous(t, p)).toEqual({ tasId: 'sol-essai', dessous: { parcelleId: id } });
    const crans = tenir(t, p);
    expect(t.s.roulette.titre).toBe('Légumes, à terre');
    expect(t.s.roulette.dits).toEqual(['6 paniers de légumes']);
    expect(crans[0]).toBe('tas-ranger');
    const ici = crans.indexOf('~titre');
    expect(ici).toBeGreaterThan(0);
    expect(crans.slice(ici + 1)).toEqual(expect.arrayContaining(['~culture', '~supprimer']));
    expect(crans.slice(0, ici).some((c) => c.startsWith('~'))).toBe(false);
    expect(t.s.roulette.crans.find((c) => c.id === '~titre')!.bref).toMatch(/^Champ/);
    // Aucun nom coupé, et le menu tient dans l'écran.
    const { place } = t.s.roulette;
    expect(place.y >= 0 && place.y + place.h <= t.s.camera.hauteur && !t.s.roulette.suites.apres).toBe(true);
  });
  it('une bête sauvage qui passe dessus ne prend pas sa place ; à côté du tas, c’est elle', () => {
    const { e, p } = surUnChamp();
    const decouvert = { ...e.carte!.decouvert, lignes: Array.from({ length: e.carte!.decouvert.hauteur }, () => [0, e.carte!.decouvert.largeur] as [number, number]) };
    const vu: EtatJeu = { ...e, simulation: (({ seulement: _s, ...sim }) => sim)(e.simulation!), carte: { ...e.carte!, decouvert } };
    const g = groupesAutour(vu, d, 400).find((x) => x.nombre > 0)!;
    const t = devant(vu, p);
    t.s.gibierSous = () => g.animal.id;
    expect(sous(t, p)).toMatchObject({ tasId: 'sol-essai' });
    expect(sous(t, { x: p.x + 1.4, y: p.y })).toEqual({ gibierId: g.animal.id });
  });
  it('à côté, c’est le champ seul, comme avant', () => {
    const { e, p, id } = surUnChamp();
    const t = devant(e, p);
    for (const q of [{ x: p.x + 1.4, y: p.y }, { x: p.x, y: p.y - 1.4 }]) expect(sous(t, q)).toEqual({ parcelleId: id });
    // La tolérance du doigt : quelques pixels autour du dessin.
    expect(sous(t, { x: p.x + 0.7, y: p.y })).toMatchObject({ tasId: 'sol-essai' });
  });
  it('« Ranger » part, le menu le dit, et une ligne du champ parle du champ', () => {
    const { e, p } = surUnChamp({ legumes: 3 });
    const t = devant(e, p);
    const l = (): { sorte: string; detail: string } => t.s.recolte.lire()!.lignes.find((x) => x.id === 'tas-ranger')!;
    tenir(t, p);
    expect(l().sorte, l().detail).toBe('proposee');
    t.s.roulette.lancer('tas-ranger');
    expect(t.s.partie.etat.simulation!.personnes[0]!.ordres).toMatchObject([{ genre: 'porter', de: 'sol-essai', ressource: 'legumes' }]);
    tenir(t, p);
    expect(l().sorte).toBe('demandee');
    // Le tas s'en va pour de bon.
    const apres = avancer(t.s.partie.etat, 12);
    expect(apres.simulation!.stocks.some((s) => s.id === 'sol-essai' && (s.contenu.legumes ?? 0) > 0)).toBe(false);
    t.s.roulette.lancer('~culture');
    expect(t.s.partie.etat.simulation!.parcelles[0]!.culture).toBe('ble');
    // Son titre ouvre son menu à lui, et l'on revient aux deux.
    tenir(t, p);
    t.s.roulette.lancer('~titre');
    expect(t.s.roulette.titre).toMatch(/^Champ/);
    expect(t.s.roulette.crans.some((c) => c.id.startsWith('~'))).toBe(false);
    t.s.roulette.lancer('+retour');
    expect(t.s.roulette.titre).toBe('Légumes, à terre');
  });
  it('le même geste enlève bien le champ, pas le tas', () => {
    const { e, p } = surUnChamp();
    const t = devant(e, p);
    tenir(t, p);
    t.s.confirmer = vi.fn();
    t.s.roulette.lancer('~supprimer');
    expect(t.s.confirmer, 'la question se pose sur place').not.toHaveBeenCalled();
    expect(t.s.roulette.crans.find((c) => c.question)!.bref).toBe('Enlever ce champ ?');
    // Rien n'y pousse encore : on ne dit pas le contraire.
    expect(t.s.roulette.crans.find((c) => c.question)!.sous).toBe('Rien n’y pousse : l’herbe reprendra sa place, et cela ne s’annule pas.');
    expect(t.s.partie.etat.simulation!.parcelles).toHaveLength(1);
    t.s.roulette.lancer('+oui');
    expect(t.s.partie.etat.simulation!.parcelles).toHaveLength(0);
    expect(t.s.partie.etat.simulation!.stocks.some((s) => s.id === 'sol-essai')).toBe(true);
  });
  it('la loupe et « Revenir » répondent sur 44 px, le reste du titre non ; ni croix ni mot de pause', () => {
    const { e, p, id } = surUnChamp();
    const t = devant(e, p);
    tenir(t, p);
    const r = t.s.roulette;
    const { x, l } = r.place;
    const titres = (): string[] => r.crans.filter((c) => c.ou === 'titre').map((c) => c.id);
    const sousLe = (px: number): string | undefined => r.crans[r['sousLeDoigt']({ x: px, y: r.place.y + 20 }) ?? -1]?.id;
    // Un titre sans aucun bouton ne répond nulle part.
    expect(titres()).toEqual([]);
    expect([x + 5, x + l / 2, x + l - 5].map(sousLe)).toEqual([undefined, undefined, undefined]);
    // Sans pancarte, le champ dessous n'a pas de titre : « Revenir » est en bas, et rien à lire de plus.
    r.lancer('~titre');
    expect([titres(), r.crans.filter((c) => c.ou === 'geste').map((c) => c.id)]).toEqual([[], expect.arrayContaining(['+retour'])]);
    // Avec sa pancarte : « Revenir » à gauche, la loupe à droite, là où était la croix.
    const pose = batiTout(ok(poserExterieur(e, { type: 'pancarte_piquet', modele: 0, point: { x: p.x - 4.2, y: p.y }, angle: 0 })).etat);
    const avec = devant(ok(S.rattacherPancarte(pose, pose.exterieurs.at(-1)!.id, `champ/${id}`)).etat, p);
    tenir(avec, p);
    const a = avec.s.roulette;
    a.lancer('~titre');
    expect(a.crans.filter((c) => c.ou === 'titre').map((c) => c.id)).toEqual(['+retour', '+details']);
    const { place: q } = a;
    expect([1, 43, 50, q.l - 50, q.l - 43, q.l - 1].map((k) => a.crans[a['sousLeDoigt']({ x: q.x + k, y: q.y + 20 }) ?? -1]?.id)).toEqual(['+retour', '+retour', undefined, undefined, '+details', '+details']);
    // Le temps arrêté se lit en haut de l'écran, plus ici.
    const pause = devant({ ...e, horloge: { ...e.horloge, vitesse: 0 } }, p);
    tenir(pause, p);
    expect([pause.s.roulette.titre, ...pause.s.roulette.dits].join(' ')).not.toMatch(/pause/i);
  });
  it('un tas mêlé : tout ce qu’il contient se lit', () => {
    const { e, p } = surUnChamp({ legumes: 3, bois: 9 });
    const t = devant(e, p);
    tenir(t, p);
    expect(t.s.roulette.titre).toBe('Tas posé à terre');
    expect(t.s.roulette.dits).toEqual(['9 bûches', '3 paniers de légumes']);
  });
  it('en Regarder, le toucher dit ce que c’est', () => {
    const { e, p } = surUnChamp();
    const t = devant(e, p);
    t.s.changerOutil('regarder');
    t.toucher(p.x, p.y);
    expect(t.s.message?.texte).toBe('Légumes, à terre : 6 paniers de légumes.');
  });
});

describe('ailleurs que sur un champ', () => {
  it('dans l’herbe, sur un potager', () => {
    const p = { x: Math.floor(d.x) + 14.5, y: Math.floor(d.y) + 14.5 };
    expect(sous(devant(tas(base, p), p), p)).toMatchObject({ tasId: 'sol-essai' });
    const potager = { ...base, exterieurs: [...base.exterieurs, { id: 'pot', type: 'potager', modele: 0, graine: 1, x: p.x, y: p.y, angle: 0 }] } as EtatJeu;
    const t = devant(tas(potager, p), p);
    expect(sous(t, p)).toMatchObject({ tasId: 'sol-essai', dessous: { exterieurId: 'pot' } });
  });
  it('un chantier de maison sans toit, puis le plancher d’une maison ouverte ; sous un toit fermé, non', () => {
    const p = { x: Math.floor(d.x) + 14, y: Math.floor(d.y) + 14 };
    const t = devant(base, p);
    t.s.prendre({ genre: 'plan', plan: planToutFait('chaumiere_simple')! });
    t.toucher(p.x, p.y);
    t.s.terminer();
    t.s.changerOutil('agir');
    let e = t.s.partie.etat;
    const { id } = e.maisons[0]!;
    const u = devant(tas(e, p), p);
    expect(tenir(u, p)[0]).toBe('tas-ranger');
    expect(u.s.roulette.crans.some((c) => c.id === '~titre')).toBe(true);
    e = { ...e, simulation: { ...e.simulation!, stocks: e.simulation!.stocks.map((s, i) => (i ? s : { ...s, contenu: { ...s.contenu, bois: 400, pierre: 200, paille: 400 } })) } };
    for (let i = 0; i < 30 && !etapeMaison(e, id)!.finie; i++) e = avancer(e, 12);
    expect(etapeMaison(e, id)!.finie).toBe(true);
    const v = devant(tas(e, p), p);
    expect(sous(v, p)).not.toMatchObject({ tasId: 'sol-essai' });
    v.s.basculerToitDe(id);
    expect(tenir(v, p)[0]).toBe('tas-ranger');
    expect(v.s.roulette.crans.some((c) => c.id === '~titre')).toBe(true);
  });
  it('le sac du départ garde sa fiche', () => {
    const s = S.stocks(base).find((x) => x.baluchon);
    if (s) expect(sous(devant(base, s), s)).toEqual({ sacId: s.id });
  });
});
