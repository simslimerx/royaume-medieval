import { beforeAll, describe, expect, it } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import type { IdMetier } from '../../src/donnees/metiers';
import { METIERS } from '../../src/donnees/metiers';
import type { EtatJeu } from '../../src/jeu/contrat';
import { VILLAGE_NEUF } from '../../src/simulation/familles-etat';
import { classeDeJauge, lireFatigue } from '../../src/jeu/interface/fatigue';
import { TRACES } from '../../src/jeu/interface/icones';
import { type Fiche, type LigneFiche, ficheDe, jaugesDuJoueur } from '../../src/jeu/interface/fiches';
import { debuts } from '../../src/jeu/interface/recolte';
import { iconeDe } from '../../src/jeu/interface/roulette';
import { ordreDesAnnonces, remedeDe, seRegarde } from '../../src/jeu/interface/vie';
import { lireRoyaume } from '../../src/jeu/interface/royaume/donnees';
import { offresSoif } from '../../src/jeu/interface/vivres';
import { signeMontre } from '../../src/jeu/moteur/guides';
import { allumer } from '../../src/jeu/interface/morceaux';
import { brancherCarte, nouvellePartieCarte } from '../../src/modele';
import { metierPour } from '../../src/simulation/embauche';
import * as S from '../../src/simulation';
import type { Personne } from '../../src/simulation/contrat';
import { nouvellePersonne } from '../../src/simulation/gens';
import { telephone } from './outils';

/** L'eau à boire et les métiers nouveaux, dans les petits menus d'Agir. */

const ok = <T extends { ok: boolean }>(r: T): Extract<T, { ok: true }> => { if (!r.ok) throw new Error((r as unknown as { raison: string }).raison); return r as Extract<T, { ok: true }>; };
const MOI = S.ID_JOUEUR;
const neuf = (graine: number): EtatJeu => allumer(ok(S.activerVisiteurs(ok(S.commencer(nouvellePartieCarte({ taille: 'petite', graine }))).etat)).etat, true, false);
let eteint: EtatJeu;
let base: EtatJeu;
let sec: EtatJeu;
beforeAll(() => {
  brancherCarte(generateur, climatPour);
  eteint = neuf(1);
  base = ok(S.activerMetiers(ok(S.activerSoif(eteint)).etat)).etat;
  sec = ok(S.activerSoif(neuf(31))).etat;
}, 60_000);
const sim = (e: EtatJeu, x: object): EtatJeu => ({ ...e, simulation: { ...e.simulation!, ...x } }) as EtatJeu;
const changer = (e: EtatJeu, id: string, x: Partial<Personne>): EtatJeu => sim(e, { personnes: e.simulation!.personnes.map((p) => (p.id === id ? { ...p, ...x } : p)) });
const soif = (e: EtatJeu, v: number, id: string = MOI): EtatJeu => changer(e, id, { besoins: { ...e.simulation!.personnes.find((p) => p.id === id)!.besoins, soif: v } });
const eau = (e: EtatJeu, x: object): EtatJeu => sim(e, { soif: { ...e.simulation!.soif!, ...x } });
/** Quelqu'un à la solde du joueur, tout près de lui. */
function avec(e: EtatJeu, nom: string, vocation: IdMetier, plus: Partial<Personne> = {}): EtatJeu {
  const [j, { pas }] = [e.simulation!.personnes[0]!, e.simulation!];
  const q: Personne = { ...nouvellePersonne({ id: 'x', nom, statut: 'solde', vocation, metiers: { [vocation]: 1 }, x: j.x + 1, y: j.y }), contrat: { salaire: 0, payeJusqua: pas, depuis: pas, abrite: pas }, ...plus };
  return sim(e, { personnes: [...e.simulation!.personnes, q] });
}
const fiche = (e: EtatJeu, c: Parameters<typeof ficheDe>[1]): Fiche => ficheDe(e, c)!;
const ligne = (e: EtatJeu, c: Parameters<typeof ficheDe>[1], id: string): LigneFiche | undefined => fiche(e, c).lignes.find((l) => l.id === id);
const texte = (f: Fiche): string => JSON.stringify(f);

it('éteint : aucune ligne, aucune jauge, aucune annonce de plus', () => {
  const e = avec(eteint, 'Perrine', 'couvreur');
  expect(jaugesDuJoueur(e).map((j) => j.nom).slice(-5)).toEqual(['Humeur', 'Repas', 'Fatigue', 'Chaleur', 'Santé']);
  expect(offresSoif(e)).toEqual([]);
  for (const c of [{ personneId: MOI }, { personneId: 'x' }, { caravane: true }] as const) expect(texte(fiche(e, c))).not.toMatch(/boire|Son eau|Mon eau|métier"|puits|onnelet|charrette"/i);
  // Le féminin vient avec les nouveautés : sans elles, les phrases d'avant.
  expect(texte(fiche(e, { personneId: 'x' }))).toMatch(/Le renvoyer.*Le rejoindre/);
  for (const c of [{ soif: MOI }, { carriere: MOI }, { metier: null }] as const) expect(ficheDe(e, c)).toBeNull();
});

describe('pour tout le monde', () => {
  it('une lettre passe devant tout ce qui n’est pas grave, et se voit avec une alerte grave', () => {
    const ordre = (la: Parameters<typeof ordreDesAnnonces>[0] extends ReadonlySet<infer A> ? A[] : never, presse = false, pointage = false) => ordreDesAnnonces(new Set(la), { presse, pointage });
    // La pioche cassée et son bouton : la lettre d'abord.
    expect(ordre(['offre', 'lettre'])).toEqual({ file: ['lettre', 'offre'], avec: false });
    expect(ordre(['alerte', 'offre', 'lettre', 'visiteur', 'tard'])).toEqual({ file: ['tard', 'visiteur', 'lettre', 'offre', 'alerte'], avec: false });
    expect(ordre(['alerte', 'offre', 'lettre'], true)).toEqual({ file: ['alerte', 'offre'], avec: true });
    expect(ordre(['alerte', 'offre', 'lettre'], true, true)).toEqual({ file: ['offre'], avec: false });
  });
  it('en Regarder, une annonce qui ouvre une page garde « Voir » ; un ordre demande Agir', () => {
    const o = { cle: 'x', texte: '', bouton: 'Voir' };
    expect([seRegarde({ ...o, page: 'Mon rang' }), seRegarde({ ...o, soif: true })]).toEqual([true, true]);
    expect([seRegarde(null), seRegarde({ ...o, ordre: (e) => S.boireMaintenant(e) }), seRegarde(o)]).toEqual([false, false, false]);
  });
  it('les actions de la mine ont chacune leur icône', () => {
    expect(['roche-suite', 'descendre', 'monter', 'effondrer', 'effondrement', 'renoncer'].map(iconeDe)).toEqual(['galerie', 'descendre', 'monter', 'supprimer', 'heure', 'croix']);
  });
  it('un lit posé mais pas installé ne manque plus', () => {
    const lits = (e: EtatJeu) => lireRoyaume(e)!.manques.find((m) => m.id === 'lits')?.phrase;
    expect(lits(eteint)).toMatch(/^Il manque 1 lit :/);
    const pose = { ...eteint, meubles: [...eteint.meubles, { id: 'lit-x', type: 'lit_bois', x: 1, y: 1, angle: 0, maisonId: 'm' }] } as unknown as EtatJeu;
    expect(lits(pose)).toBe('Ton lit est posé : il sera installé bientôt.');
  });
});

describe('la soif', () => {
  it('la jauge Eau suit celle du repas', () => {
    expect(jaugesDuJoueur(soif(base, 0.7)).find((j) => j.nom === 'Eau')).toEqual({ nom: 'Eau', icone: 'goutte', part: 0.3 });
  });
  it('les débuts comptent un puits, juste après le toit ; sans soif, rien de plus', () => {
    const ids = (e: EtatJeu) => debuts(e)!.map((x) => x.id);
    expect(ids(base).filter((x) => x !== 'puits')).toEqual(ids(eteint));
    expect(ids(base)[1]).toBe('puits');
    expect(ids(eteint)).not.toContain('puits');
    expect(debuts(base)![1]).toEqual({ id: 'puits', fait: false, enCours: false });
    const pose = ok(S.creuserPuitsDeFortune(base)).etat;
    expect(debuts(pose)![1]).toEqual({ id: 'puits', fait: false, enCours: true });
    const { id, type, x, y } = pose.exterieurs.find((e) => e.type === 'puits_fortune')!;
    const bati = sim(pose, { chantiers: [], faits: [...(pose.simulation!.faits ?? []), { id, genre: 'exterieur', type, x, y }] });
    expect(debuts(bati)![1]).toEqual({ id: 'puits', fait: true, enCours: false });
  });
  it('chaque jauge a son symbole, et pas deux le même', () => {
    const toutes = jaugesDuJoueur(base);
    expect(toutes.slice(-6).map((j) => [j.nom, j.icone])).toEqual([['Humeur', 'humeur'], ['Repas', 'repas'], ['Eau', 'goutte'], ['Fatigue', 'dodo'], ['Chaleur', 'chaleur'], ['Santé', 'sante']]);
    expect(new Set(toutes.map((j) => TRACES[j.icone])).size).toBe(toutes.length);
    expect(jaugesDuJoueur(changer(base, MOI, { moral: 0.3 })).find((j) => j.nom === 'Humeur')!.part).toBe(0.3);
    expect([classeDeJauge({ part: 1 }), classeDeJauge({ part: 1, teinte: 'or' }), classeDeJauge({ part: 0.4, teinte: 'or' })]).toEqual(['', 'or', 'or gene']);
  });
  it('l’estime du village, en jaune et tout à gauche, dès qu’une famille y vit', () => {
    const avec = (etape: 'installee' | 'attend', estime = 64): EtatJeu => sim(base, { familles: { venues: 1, village: { ...VILLAGE_NEUF, estime }, familles: [{ id: 'famille-1', numero: 1, nom: 'Marchand', metier: 'paysan', membres: [], etape, ...(etape === 'installee' && { terre: { facon: 'maison', maisonId: 'm' }, compte: { part: null } }) }] } } as unknown as Partial<NonNullable<EtatJeu['simulation']>>);
    const l = jaugesDuJoueur(avec('installee'));
    expect(l.map((j) => j.nom)).toEqual(['Estime', 'Humeur', 'Repas', 'Eau', 'Fatigue', 'Chaleur', 'Santé']);
    expect(l[0]).toEqual({ nom: 'Estime', icone: 'estime', part: 0.65, teinte: 'or' });
    expect(new Set(l.map((j) => TRACES[j.icone])).size).toBe(7);
    // Cinquante, c'est l'ordinaire : jaune. En dessous, orange, puis rouge.
    expect([50, 40, 10].map((n) => classeDeJauge(jaugesDuJoueur(avec('installee', n))[0]!))).toEqual(['or', 'or gene', 'or mal']);
    // En route, ou à l'entrée : elle ne vit pas encore là.
    for (const e of [base, avec('attend')]) expect(jaugesDuJoueur(e).map((j) => j.nom)).not.toContain('Estime');
    expect(fiche(avec('installee'), { personneId: MOI }).jauges![0]!.nom).toBe('Estime');
  });
  it('« Fatigue » : la plus basse du sommeil et du repos, et laquelle des deux pèse', () => {
    expect(lireFatigue({ sommeil: 0.2, repos: 0.1 })).toEqual({ part: 0.8 });
    expect(lireFatigue({ sommeil: 0.6, repos: 0.1 })).toEqual({ part: 0.4, dit: 'Il a besoin de dormir.' });
    expect(lireFatigue({ sommeil: 0.1, repos: 0.9 }, true)).toEqual({ part: 0.1, dit: 'Elle a besoin de souffler.' });
    const las = { ...base, simulation: { ...base.simulation!, personnes: base.simulation!.personnes.map((p) => (p.id === MOI ? { ...p, besoins: { ...p.besoins, sommeil: 0.1, repos: 0.7 } } : p)) } } as EtatJeu;
    expect(jaugesDuJoueur(las).find((j) => j.nom === 'Fatigue')!.part).toBe(0.3);
    expect(texte(fiche(las, { personneId: MOI }))).toContain('Il a besoin de souffler.');
    expect(lireRoyaume(las)!.habitants[0]).toMatchObject({ jauges: { fatigue: 0.3 }, fatigue: 'Il a besoin de souffler.' });
  });
  it('« Boire » dit où, l’ordre part ; sans soif, il est grisé', () => {
    const e = soif(base, 0.7);
    const l = ligne(e, { personneId: MOI }, 'boire')!;
    expect(l).toMatchObject({ sorte: 'proposee', detail: expect.stringMatching(/^Il boira (au|à) .+\.$/) });
    const apres = ok(l.ordre!(e) as { ok: boolean }) as unknown as { etat: EtatJeu };
    expect(ligne(apres.etat, { personneId: MOI }, 'boire')).toMatchObject({ sorte: 'demandee', bouton: 'Arrêter' });
    expect(ligne(base, { personneId: MOI }, 'boire')).toMatchObject({ sorte: 'refusee', court: 'Pas soif' });
  });
  it('l’outre : à coudre, puis ce qu’il y reste et la remplir', () => {
    expect(ligne(base, { soif: MOI }, 'faire-outre')).toMatchObject({ sorte: 'refusee', court: 'Une peau' });
    const e = eau(base, { outres: { [MOI]: 1 } });
    expect(ligne(e, { soif: MOI }, 'outre')).toMatchObject({ sorte: 'etat', court: '1 sur 4', avancement: 0.25 });
    expect(ligne(e, { soif: MOI }, 'remplir-outre')!.sorte).toBe('proposee');
  });
  it('la caravane montre son tonnelet, la corde et le seau, et propose le puits', () => {
    const f = fiche(base, { caravane: true });
    expect(texte(f)).toMatch(/Tonnelet d’eau.*20 sur 20 gorgées.*Corde et seau/);
    expect(f.lignes.map((l) => l.id)).toEqual(expect.arrayContaining(['reste-eau', 'remplir-eau', 'puits-fortune']));
    expect(ligne(base, { caravane: true }, 'remplir-eau')).toMatchObject({ sorte: 'refusee', court: 'Pleine' });
    expect(ligne(eau(base, { cruches: { caravane: 5 } }), { caravane: true }, 'remplir-eau')!.sorte).toBe('proposee');
    const l = ligne(base, { caravane: true }, 'puits-fortune')!;
    expect(l.detail).toMatch(/tout ce qu’il faut/);
    const r = ok(l.ordre!(base) as { ok: boolean }) as unknown as { etat: EtatJeu };
    expect(r.etat.exterieurs.some((x) => x.type === 'puits_fortune')).toBe(true);
    expect(ligne(r.etat, { caravane: true }, 'puits-fortune')).toBeUndefined();
  });
  it('un pays sans eau : l’annonce porte son bouton, et il fait la chose', () => {
    const [o] = offresSoif(sec);
    expect(o).toMatchObject({ cle: 'eau_absente', bouton: 'Creuser un puits de fortune', soif: true });
    // Trente jours d'eau et pas de toit : rien ne presse, la maison d'abord.
    const calme = telephone(sec);
    calme.s.changerOutil('agir');
    calme.s.recolte.suivre(1);
    calme.s.recolte.suivre(1);
    expect(calme.s.recolte.offre?.cle).not.toBe('eau_absente');
    // L'eau baisse : cette fois, on le dit.
    const t = telephone(eau(sec, { cruches: { caravane: 4 } }));
    t.s.changerOutil('agir');
    t.s.recolte.suivre(1);
    t.s.recolte.suivre(1);
    expect(t.s.recolte.offre?.cle).toBe('eau_absente');
    Object.assign(t.s, { message: null });
    t.s.recolte.repondreOffre(true);
    expect(t.s.partie.etat.exterieurs.some((x) => x.type === 'puits_fortune')).toBe(true);
    expect(t.s.message?.texte).toMatch(/puits de fortune/);
  });
  it('sans toit ni caravane, « chez toi » ne marche pas avec lui : la distance de l’eau ne saute plus', () => {
    const { caravane: _caravane, ...s } = base.simulation!;
    const nu = { ...base, exterieurs: [], simulation: { ...s, soif: { ...s.soif!, cruches: {} } } } as EtatJeu;
    const dite = (dx: number) => { const j = nu.simulation!.personnes[0]!; return offresSoif(changer(nu, MOI, { x: j.x + dx })).find((o) => o.cle === 'eau_loin' || o.cle === 'eau_absente')?.texte; };
    expect(dite(12)).toBe(dite(0));
  });
  it('le puits creusé de lui-même s’annule d’un toucher', () => {
    const p = ok(S.creuserPuitsDeFortune(sec)).etat;
    const e = eau(p, { puits: p.exterieurs.at(-1)!.id });
    const o = offresSoif(e).find((x) => x.cle === 'puits_seul')!;
    expect(o).toMatchObject({ bouton: 'Annuler', refus: 'Laisser faire' });
    const r = ok(o.ordre!(e) as { ok: boolean }) as unknown as { etat: EtatJeu };
    expect(r.etat.exterieurs.some((x) => x.type === 'puits_fortune')).toBe(false);
  });
  it('la plus grave d’abord, avec « Boire »', () => {
    const e = avec(soif(base, 0.8), 'Aubin', 'paysan');
    const g = soif(e, 1, 'x');
    expect(offresSoif(g).slice(0, 2).map((o) => [o.cle, o.bouton])).toEqual([['soif:x', 'Boire'], [`soif:${MOI}`, 'Boire']]);
  });
  it('« La cause : la soif » porte aussi le bouton « Boire »', () => {
    const e = changer(soif(base, 1), MOI, { sante: 0.4 });
    const grave = S.alertes(e).find((a) => a.niveau === 'grave' && /La cause : la soif/.test(a.phrase))!;
    expect(remedeDe(e, grave)).toMatchObject({ genre: 'boire', personneId: MOI });
    expect(remedeDe(e, { id: 'nourriture', niveau: 'grave', phrase: 'Tu n’as plus rien.' })).toBeUndefined();
  });
  it('un signe à elle au-dessus des têtes ; la faim plus forte passe devant', () => {
    const signe = (e: EtatJeu) => signeMontre(S.gens(e)[0]!);
    expect(signe(soif(base, 0.65))).toEqual({ besoin: 'soif', grave: false });
    expect(signe(soif(base, 1))).toEqual({ besoin: 'soif', grave: true });
    expect(signe(soif(base, 0.5))).toBeUndefined();
    const faim = soif(base, 0.65);
    const p = faim.simulation!.personnes[0]!;
    expect(signe(changer(faim, MOI, { besoins: { ...p.besoins, faim: 0.9 } }))).toMatchObject({ besoin: 'faim' });
  });
  it('il boit : à l’outre, à genoux à la rive ; l’outre pend à son côté', () => {
    const dessin = (de: string, lieu?: object) => S.gens(eau(changer(base, MOI, { chemin: [], activite: { genre: 'boire', etape: 'faire', de, reste: 0.1, ...(lieu && { lieu: lieu as { x: number; y: number; portee: number } }) } }), { outres: { [MOI]: 2 } }))[0]!.dessin;
    expect(dessin('outre')).toMatchObject({ pose: 'boire_outre', outre: 0.5 });
    expect(dessin('eau', { x: 0, y: 0, portee: 1 }).pose).toBe('boire_rive');
    expect(dessin('caravane', { x: 0, y: 0, portee: 1 }).pose).toBe('boire');
    expect(S.gens(base)[0]!.dessin).not.toHaveProperty('outre');
  });
});

describe('les métiers', () => {
  it('son métier, sa spécialité, ce qu’elle sait : au féminin', () => {
    const e = avec(base, 'Perrine', 'charbonnier', { heures: { charbonnier: 46.5 } });
    expect(ligne(e, { personneId: 'x' }, 'carriere')!.petit).toBe('charbonnière, spécialiste');
    const f = fiche(e, { carriere: 'x' });
    expect(f.lignes.find((l) => l.id === 'specialite')).toMatchObject({ nom: 'Spécialiste : charbonnière', court: '46 h' });
    expect(f.lignes.find((l) => l.id === 'apport')).toMatchObject({ petit: '26 paniers au lieu de 20', detail: expect.stringMatching(/^Elle tire plus de charbon/) });
    expect(f.lignes.find((l) => l.id === 'savoir-charbonnier')!.petit).toBe('confirmée');
    expect(texte(fiche(e, { personneId: 'x' }))).toMatch(/Nourrie et logée.*La renvoyer.*La rejoindre/);
    expect(texte(fiche(avec(base, 'Aubin', 'charbonnier'), { personneId: 'x' }))).toMatch(/Nourri et logé.*Le renvoyer/);
  });
  it('le nom du métier va avec la personne ; le joueur, lui, reste un homme', () => {
    const nom = (qui: string, metier: string): string => ligne(avec(base, qui, metier as 'fileuse'), { personneId: 'x' }, 'carriere')!.petit!;
    expect([nom('Aubin', 'fileuse'), nom('Margot', 'fileuse'), nom('Aubin', 'tisserand'), nom('Margot', 'tisserand')]).toEqual(['fileur', 'fileuse', 'tisserand', 'tisserande']);
    const joueur = { id: S.ID_JOUEUR, nom: 'Jeanne' };
    expect([metierPour('fileuse', joueur), metierPour('tisserand', joueur)]).toEqual(['fileur', 'tisserand']);
    const t = telephone(avec(base, 'Aubin', 'paysan'));
    t.s.changerOutil('agir');
    t.s.recolte.ouvrirMenu({ metier: 'x' });
    if (!t.s.roulette.crans.some((c) => c.id === 'metier-fileuse')) t.s.roulette.lancer('metiers-tous');
    t.s.roulette.lancer('metier-fileuse');
    expect(t.s.message?.texte).toBe('Aubin : fileur, débutant.');
    expect(S.gens(t.s.partie.etat).find((g) => g.id === 'x')!.metier).toBe('Fileur');
  });
  it('la page Métiers aussi : « Fileur » pour Aubin, « Fileuse » pour Margot, et leurs phrases', () => {
    const metier = (qui: string, id: string) => S.lireMetiers(avec(base, qui, id as 'fileuse'))!.metiers.find((m) => m.id === id)!;
    expect(metier('Aubin', 'fileuse')).toMatchObject({ nom: 'fileur', dit: expect.stringMatching(/^Il tire/), gens: [{ nom: 'Aubin', femme: false }] });
    expect(metier('Margot', 'fileuse')).toMatchObject({ nom: 'fileuse', dit: expect.stringMatching(/^Elle tire/), gens: [{ nom: 'Margot', femme: true }] });
    expect(metier('Margot', 'charbonnier')).toMatchObject({ nom: 'charbonnière', dit: expect.stringMatching(/^Elle /) });
    // Un homme et une femme (le joueur sait déjà le travail de la terre) : le nom courant. Personne : pareil.
    expect(metier('Margot', 'paysan').nom).toBe('paysan');
    expect(S.lireMetiers(avec(base, 'Margot', 'charbonnier'))!.metiers.find((m) => m.id === 'fileuse')!.nom).toBe('fileuse');
  });
  it('changer de métier : prévenu d’abord ; les métiers sans ouvrage sont grisés et muets', () => {
    const t = telephone(avec(base, 'Aubin', 'paysan'));
    t.s.changerOutil('agir');
    t.s.recolte.ouvrirMenu({ carriere: 'x' });
    const { roulette: r } = t.s;
    r.lancer('metier');
    expect([r.titre, ...r.dits]).toEqual(['Quel métier ?', 'Il repart débutant']);
    r.lancer('metiers-tous');
    const gris = r.tous.filter((c) => c.muet);
    expect(gris).toHaveLength(Object.values(METIERS).filter((x) => x.attend).length);
    expect(gris.find((c) => c.id === 'metier-fauconnier')!.sous).toBe('Attend le faucon, avec le château');
    r.lancer('metier-fauconnier');
    expect([r.ouverte, t.s.message]).toEqual([true, null]);
    r.lancer('metier-couvreur');
    expect(t.s.partie.etat.simulation!.personnes.find((p) => p.id === 'x')).toMatchObject({ vocation: 'couvreur', metiers: { couvreur: 0.5 } });
    expect(t.s.message?.texte).toBe('Aubin : couvreur, débutant.');
  });
  it('les leçons des nouveaux métiers : chacune son bouton ; plusieurs tiennent derrière une ligne', () => {
    const e = sim(avec(base, 'Aubin', 'charbonnier'), { pieces: 500 });
    const l = ligne(e, { personneId: 'x' }, 'lecon-charbonnier')!;
    expect(l).toMatchObject({ sorte: 'proposee', nom: 'Leçon de charbonnier' });
    expect(ok(l.ordre!(e) as { ok: boolean })).toBeTruthy();
    const deux = sim(avec(base, 'Aubin', 'couvreur', { metiers: { couvreur: 1, charpentier: 1 } }), { pieces: 500 });
    expect(ligne(deux, { personneId: 'x' }, 'lecons')).toMatchObject({ sous: '2 métiers à apprendre' });
    expect(fiche(deux, { lecons: 'x' }).lignes.map((x) => x.id)).toEqual(['lecon-couvreur', 'lecon-charpentier']);
  });
  it('la charrette : sans charron, on dit pourquoi ; avec lui et le bois, elle se commande', () => {
    expect(ligne(base, { trousse: MOI }, 'charrette')).toMatchObject({ sorte: 'refusee', court: 'Sans charron', detail: expect.stringMatching(/Il faut un charron/) });
    const e = avec(base, 'Aubin', 'charron');
    expect(ligne(e, { carriere: 'x' }, 'charrette')).toMatchObject({ sorte: 'refusee', court: 'Il manque' });
    const s = e.simulation!.stocks;
    const riche = sim(e, { stocks: [{ ...s[0]!, contenu: { ...s[0]!.contenu, planches: 30, fer: 8 } }, ...s.slice(1)] });
    const l = ligne(riche, { carriere: 'x' }, 'charrette')!;
    const r = ok(l.ordre!(riche) as { ok: boolean }) as unknown as { etat: EtatJeu };
    expect(ligne(r.etat, { carriere: 'x' }, 'charrette')).toMatchObject({ sorte: 'etat', court: '0 %' });
  });
});
