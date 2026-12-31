import { toutCommun } from '../../src/jeu/banc/commun';
import { BALUCHON } from '../../src/simulation/donnees/depart';
import type { EtatJeu } from '../../src/jeu/contrat';
import { climatPour, generateur } from '../../src/carte';
import { toutEstFait } from '../../src/simulation/chantiers';
import { fermer, ouvrir } from '../../src/simulation/monde';
import { accorder } from '../../src/simulation/temps';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { tracerPiece } from '../modele/outils';

/** Un joueur qui s'y prend correctement, pour vérifier l'équilibre d'une première année. Il ne fait que ce que le vrai joueur peut faire. */

export const brancher = (): void => M.brancherCarte(generateur, climatPour);
export function ok<T extends { ok: boolean }>(r: T): Extract<T, { ok: true }> {
  if (!r.ok) throw new Error(`refusé : ${(r as unknown as { raison: string }).raison}`);
  return r as Extract<T, { ok: true }>;
}
/** Un pays neuf, tel que le joueur le reçoit : son baluchon et sa caravane. */
export const depart = (graine: number, taille: 'petite' | 'moyenne' | 'grande' = 'petite'): EtatJeu => ok(S.commencer(M.nouvellePartieCarte({ taille, graine }))).etat;
/** Le même sans caravane, comme un ancien pays où elle est déjà vide : pour les essais où tout se bâtit de ses mains. */
export const nouvelle = (graine: number, taille: 'petite' | 'moyenne' | 'grande' = 'petite'): EtatJeu => {
  const e = depart(graine, taille);
  const s = e.simulation!;
  return { ...e, exterieurs: e.exterieurs.filter((x) => x.id !== 'caravane'), simulation: { ...s, caravane: { ...s.caravane!, lot: { mur: 0, plancher: 0, toit: 0, porte: 0, fenetre: 0, lit: 0 } }, faits: s.faits!.filter((f) => f.id !== 'caravane'), stocks: s.stocks.filter((x) => x.objetId !== 'caravane') } };
};
/** Les mêmes, quand journaliers et marchand entrent dans le pays (`activerVisiteurs`, éteint par défaut). */
export const accueillant: typeof nouvelle = (graine, taille) => ok(S.activerVisiteurs(nouvelle(graine, taille))).etat;
export const avecAccueil: typeof avec = (graine = 1) => { const e = accueillant(graine); return { e, d: M.carteDe(e)!.depart }; };
/** Le même pays, avec les vivres que l'on recevait avant le 29 décembre (ils ont doublé) et sans les bûches ajoutées ensuite : pour ce qui se compare aux parties d'avant, ou se compte au jour près. */
export function vivresDAvant(e: EtatJeu): EtatJeu {
  const s = e.simulation!;
  const moins = <C extends object>(c: C): C => ({ ...c, pain: 14, fromage: 2, legumes: 3, bois: BALUCHON.bois });
  return { ...e, simulation: { ...s, bilan: { ...s.bilan, depart: moins(s.bilan.depart) }, stocks: s.stocks.map((x) => { if (!x.baluchon) return x; const { place: _place, ...sac } = x; return { ...sac, contenu: moins(x.contenu) }; }) } };
}
export const heureDe = (e: EtatJeu): number => M.jourDe(e) * 24;
export const rect = (x: number, y: number, l: number, h: number): M.Case[] => Array.from({ length: l * h }, (_, i) => ({ x: x + (i % l), y: y + Math.floor(i / l) }));

export const jours = (e: EtatJeu, n: number): EtatJeu => S.avancer(e, 24 * n);
export const phrases = (e: EtatJeu): string[] => S.alertes(e).map((a) => a.phrase);
export function refus(r: S.ResultatTache): string {
  if (r.ok) throw new Error('aurait dû être refusé');
  if (!/^[A-ZÀ-Ü].*\.$/.test(r.raison)) throw new Error(`phrase mal écrite : ${r.raison}`);
  return r.raison;
}
export function avec(graine = 1): { e: EtatJeu; d: { x: number; y: number } } {
  const e = nouvelle(graine);
  return { e, d: M.carteDe(e)!.depart };
}
export function designerProche(e: EtatJeu, sorte: 'arbre' | 'rocher', genre: 'abattre' | 'enlever_rocher') {
  const s = proches(e, sorte, 1)[0]!;
  const r = ok(S.designer(rallier(e, s), { genre, sauvageId: s.id } as S.Designation));
  return { e: r.etat, s, tacheId: r.tacheId! };
}

/** Les sauvages d'une sorte les plus proches de chez soi. */
export function proches(e: EtatJeu, sorte: 'arbre' | 'rocher' | 'buisson', n: number, rayon = 95) {
  const c = M.carteDe(e)!;
  const o = { x: c.depart.x + 20, y: c.depart.y + 20 };
  return M.blocsVisibles(e, { x0: o.x - rayon, y0: o.y - rayon, x1: o.x + rayon, y1: o.y + rayon })
    .flatMap(({ bx, by }) => M.sauvagesDuBloc(e, bx, by))
    .filter((s) => s.sorte === sorte && M.constructible(c, Math.floor(s.x), Math.floor(s.y)) && (sorte !== 'buisson' || M.estBuisson(s)))
    .sort((a, b) => Math.hypot(a.x - o.x, a.y - o.y) - Math.hypot(b.x - o.x, b.y - o.y))
    .slice(0, n);
}
/** Agrandit le terrain jusqu'à un point, en ligne droite. */
export function rallier(e: EtatJeu, p: { x: number; y: number }): EtatJeu {
  const c = M.carteDe(e)!;
  const r = M.agrandirTerrain(e, M.casesDuPinceau(e, [{ x: c.depart.x + 20, y: c.depart.y + 20 }, p], 2));
  return r.ok ? toutCommun(r.etat) : e;
}

export interface Annee {
  etat: EtatJeu;
  journal: string[];
  /** Plus petite santé et plus grands besoins vus. */
  santeMin: number;
  /** Premier jour où chaque alerte a été dite. */
  alertes: Map<string, { jour: number; phrase: string; niveau: string }>;
  jourAbri: number | null;
  jourHutte: number | null;
  jourFoyer: number | null;
}

/** Joue `jours` jours. `agir` est appelé chaque matin à 5 h et rend l'état après les ordres du joueur. */
export function jouer(depart: EtatJeu, jours: number, agir: (e: EtatJeu, a: Annee) => EtatJeu): Annee {
  const a: Annee = { etat: depart, journal: [], santeMin: 1, alertes: new Map(), jourAbri: null, jourHutte: null, jourFoyer: null };
  const fin = M.jourDe(depart) + jours;
  a.etat = agir(a.etat, a);
  while (M.jourDe(a.etat) < fin - 1e-6) {
    const h = a.etat.horloge.heure;
    a.etat = S.avancer(a.etat, h < 5 ? 5 - h : 29 - h < 6 ? 29 - h : 6);
    for (const p of a.etat.simulation!.personnes) if (!p.visite) a.santeMin = Math.min(a.santeMin, p.sante);
    for (const x of S.alertes(a.etat)) if (!a.alertes.has(x.id)) a.alertes.set(x.id, { jour: Math.floor(M.jourDe(a.etat)), phrase: x.phrase, niveau: x.niveau });
    if (Math.abs(a.etat.horloge.heure - 5) < 0.01) a.etat = agir(a.etat, a);
  }
  return a;
}

/** Finit d'un coup tout ce qui est posé : pour les essais qui ne portent pas sur les chantiers. */
export function pret(e: EtatJeu): EtatJeu {
  const m = ouvrir(e);
  toutEstFait(m);
  accorder(m);
  return fermer(m);
}

/** Un geste de l'écran : toucher l'endroit que le jeu montre, et choisir l'action qui donne cette ressource. Faux s'il n'y a rien à toucher. */
export function toucherPour(e: EtatJeu, ressource: 'bois' | 'pierre' | 'paille' | 'graines_plants' | 'fruits' | 'legumes'): EtatJeu | null {
  if (e.simulation!.taches.some((t) => t.genre === 'glaner' && t.produit[ressource])) return null;
  const ou = S.trouverOu(e, ressource);
  const a = ou && S.actionsSur(e, ou.cible).find((x) => x.possible && x.donne[0]?.[0] === ressource);
  const r = a && S.ordonner(e, S.ID_JOUEUR, a.demande);
  return r?.ok ? r.etat : null;
}

/** Le bon joueur : il n'a que les gestes de l'écran (toucher, tracer, poser, ordonner, presser un chantier), et suit les alertes. `parVisite` : ordres qu'il donne à la suite avant de partir. Les gens font le reste, aux vrais prix. */
export function bonJoueur(parVisite = 1): (e: EtatJeu, a: Annee) => EtatJeu {
  const faits = new Set<string>();
  const unefois = (cle: string, oui: boolean): boolean => oui && !faits.has(cle) && !!faits.add(cle);
  return (e, a) => {
    const d = M.carteDe(e)!.depart;
    const jour = Math.floor(M.jourDe(e));
    const noter = (quoi: string): void => void a.journal.push(`jour ${jour + 1} : ${quoi}`);
    const essayer = (r: { ok: boolean; etat?: EtatJeu }): boolean => (r.ok ? ((e = r.etat!), true) : false);
    const camp = { x: d.x + 20, y: d.y + 20 };
    const coin = { x: d.x + 24, y: d.y + 14 };
    const toucher = (r: Parameters<typeof toucherPour>[1]): boolean => {
      const suite = toucherPour(e, r);
      if (suite) e = suite;
      return !!suite;
    };
    const quantite = (r: 'bois' | 'pierre' | 'paille' | 'graines_plants'): number => S.quantiteDe(e, r);
    const presser = (id: string | undefined, p: 2 | 3): void => void (id && essayer(S.prioriser(e, id, p)));
    const ordres = (): number => e.simulation!.personnes[0]!.ordres.length;
    const saison = M.climatDe(e).saison;

    if (unefois('debut', true)) {
      essayer(S.creerChamp(e, rect(d.x + 13, d.y + 24, 7, 7), 'legumes'));
      essayer(S.creerChamp(e, rect(d.x + 21, d.y + 24, 12, 10), 'ble'));
      essayer(M.poserExterieur(e, { type: 'hutte_branches', point: { x: camp.x - 4, y: camp.y } }));
      noter('trace deux champs, commande une hutte');
    }
    const hutte = e.exterieurs.find((x) => x.type === 'hutte_branches');
    if (unefois('hutte', !!hutte && S.estFait(e, hutte.id))) {
      noter('dort dans sa hutte');
      a.jourHutte = jour;
    }
    if (unefois('maison', jour >= 3)) {
      const { l, h, mur, toit, sol, porte } = S.maisonConseillee(e);
      e = ok(tracerPiece(e, coin, { x: coin.x + l, y: coin.y + h }, { mur, toit, sol })).etat;
      e = ok(M.poserOuvertureAuPoint(e, 'porte', { x: coin.x + l / 2, y: coin.y + h }, 1, undefined, porte)).etat;
      e = ok(M.poserMeuble(e, { type: 'foyer', point: { x: coin.x + 2.3, y: coin.y + 0.7 }, angle: 0 })).etat;
      noter('trace la maison conseillée et son foyer');
    }
    const h = e.maisons[0];
    const foyer = e.meubles.find((m) => m.type === 'foyer');
    // La hutte d'abord : une nuit dehors de moins. Puis la maison, puis son feu, comme le disent les alertes.
    if (unefois('presse', !!h && !!hutte && S.estFait(e, hutte.id))) presser(h!.id, 3);
    if (unefois('toit', !!h && S.estCouverte(e, h))) {
      noter('la maison a son toit');
      a.jourAbri = jour;
      presser(h!.id, 2);
      presser(foyer?.id, 3);
    }
    if (unefois('foyer', !!foyer && S.estFait(e, foyer.id))) {
      noter('allume son foyer');
      a.jourFoyer = jour;
    }
    // Le bon de terrain : le chemin des arbres.
    for (const l of S.lettres(e)) if (!l.lue) e = S.lireLettre(e, l.id);
    if (e.simulation!.terrainOffert > 0 && unefois(`bon${S.lettres(e).length}`, true)) {
      noter(`a un bon de ${e.simulation!.terrainOffert} m²`);
      for (const s of proches(e, 'arbre', 12)) {
        const cases = M.casesDuPinceau(e, [camp, s], 1.5);
        const devis = S.devisAchat(e, cases);
        if (devis.assez && devis.pieces === 0) essayer(S.acheterTerrain(e, cases));
      }
    }
    if (unefois('legumes2', jour >= 9)) {
      essayer(S.creerChamp(e, rect(d.x + 4, d.y + 24, 8, 8), 'legumes'));
      noter('trace un second carré de légumes');
    }
    if (unefois('ameublement', !!foyer && S.estFait(e, foyer.id))) {
      essayer(M.poserMeuble(e, { type: 'paillasse', point: { x: coin.x + 0.7, y: coin.y + 1.2 }, angle: 0 }));
      essayer(M.poserExterieur(e, { type: 'bucher', point: { x: coin.x + 6, y: coin.y + 1 } }));
      noter('commande une paillasse et un bûcher');
    }
    // Quand le jeu lui montre les oiseaux, il pose un épouvantail au milieu du champ, une fois à l'abri.
    if (h && S.estCouverte(e, h)) for (const x of S.pillages(e)) {
      const c = e.simulation!.parcelles.find((p) => p.id === x.parcelleId)!;
      if (x.part > 0.3 && unefois(`oiseaux:${c.id}`, true) && essayer(M.poserExterieur(e, { type: 'epouvantail', point: { x: c.x, y: c.y } }))) noter('commande un épouvantail');
    }
    const lit = e.meubles.find((m) => m.type === 'paillasse');
    if (unefois('lit', !!lit && S.estFait(e, lit.id))) noter('dort dans son lit');

    // Peu d'ordres à la fois : le reste du temps, il bâtit et cultive de lui-même.
    const unOrdre = (): boolean => {
      const ordonner = (demande: S.Demande): boolean => essayer(S.ordonner(e, S.ID_JOUEUR, demande));
      // Ce qui est mûr d'abord : les alertes le disent.
      const demandes = new Set(e.simulation!.personnes[0]!.ordres.map((o) => o.cle));
      const mur = e.simulation!.parcelles.find((p) => p.phase === 'mure' && !demandes.has(`p:${p.id}`));
      if (mur && ordonner({ genre: 'champ', parcelleId: mur.id })) return true;
      if (hutte && !S.estFait(e, hutte.id) && jour > 0 && !demandes.has(`c:${hutte.id}`) && ordonner({ genre: 'chantier', chantierId: hutte.id })) return true;
      // Ce qui manque aux chantiers, tel que la page Royaume le dit.
      const manque = new Map(S.manqueEnTout(e).map((x) => [x.ressource, x.manque]));
      const vivres = S.joursDeNourriture(e);
      if (vivres < 2 && saison !== 'hiver' && (toucher('fruits') || toucher('legumes'))) return true;
      if (saison !== 'hiver' && (manque.get('paille') ?? 0) > 0 && toucher('paille')) return true;
      if (saison !== 'hiver' && (manque.get('pierre') ?? 0) > 0 && toucher('pierre')) return true;
      const graines = e.simulation!.parcelles.filter((p) => p.phase !== 'pousse').reduce((s, p) => s + p.surface * 0.05 - p.graines, 0) - quantite('graines_plants');
      if (graines > 1 && jour < 20 && saison !== 'hiver' && toucher('graines_plants')) return true;
      // L'automne : des vivres d'abord, le jeu dit combien il en faut.
      if (saison === 'automne' && vivres < 20 && quantite('bois') > 10 && (toucher('fruits') || toucher('legumes'))) return true;
      if (quantite('bois') < (jour < 25 ? 8 : 25) || (manque.get('bois') ?? 0) > 0) {
        const s = proches(e, 'arbre', 60).find((x) => M.estAMoi(e, x.x, x.y) && !e.simulation!.taches.some((t) => t.sauvageId === x.id));
        if ((s && ordonner({ genre: 'abattre', sauvageId: s.id })) || toucher('bois')) return true;
      }
      return saison !== 'hiver' && (vivres < 5 || (jour > 24 && jour < 38 && vivres < 36)) && (toucher('fruits') || toucher('legumes'));
    };
    for (let n = -1; !ordres() || n >= 0; ) {
      if (ordres() === n || ordres() >= parVisite) break;
      n = ordres();
      if (!unOrdre()) break;
    }
    return e;
  };
}

/** Il loge et engage des journaliers, tant qu'il en veut, et trace de quoi nourrir tout le monde. À appeler toutes les heures : on n'engage qu'à portée de voix. */
export function patron(voulus: number, tot = false): (e: EtatJeu, a: Annee) => EtatJeu {
  let huttes = 0;
  let champs = 0;
  return (e, a) => {
    const d = M.carteDe(e)!.depart;
    const essayer = (r: { ok: boolean; etat?: EtatJeu }): boolean => (r.ok ? ((e = r.etat!), true) : false);
    const siens = e.simulation!.personnes.filter((p) => p.statut === 'solde').length;
    const h = e.maisons[0];
    if (huttes < voulus && (tot && !huttes ? a.jourHutte !== null : h && S.estCouverte(e, h) && a.jourFoyer !== null) && siens >= huttes - 1 && e.horloge.heure > 5 && !S.chantiers(e).some((c) => c.genre === 'exterieur')) {
      if (essayer(M.poserExterieur(e, { type: 'hutte_branches', point: { x: d.x + 10, y: d.y + 8 + 5 * huttes } }))) huttes++;
    }
    // Il voit plus grand dès le début : un journalier ne vient que chez qui peut le nourrir.
    if (champs === 0 && M.jourDe(e) > 5 && voulus > 0 && !e.simulation!.parcelles.some((p) => p.cases[0]?.x === d.x + 3)) essayer(S.creerChamp(e, rect(d.x + 3, d.y + 12, 7, 10), 'legumes'));
    // Un champ de plus par bouche.
    if (champs < siens) {
      essayer(S.creerChamp(e, rect(d.x + 3, d.y + 33 - 9 * champs, 9, 8), champs % 2 ? 'ble' : 'legumes'));
      essayer(S.creerChamp(e, rect(d.x + 27, d.y + 26 + 6 * champs, 10, 6), 'legumes'));
      champs++;
    }
    const venu = e.simulation!.personnes.find((p) => p.venue?.etape === 'attendre');
    if (venu && siens < voulus && !e.simulation!.personnes[0]!.ordres.some((o) => o.genre === 'prevenir')) essayer(S.engager(e, venu.id, { aller: true }));
    return e;
  };
}
/** Comme `jouer`, mais regarde aussi toutes les deux heures. */
export function jouerPatron(depart: EtatJeu, jours: number, voulus: number, tot = false): Annee {
  const [bon, chef] = [bonJoueur(), patron(voulus, tot)];
  const a: Annee = { etat: depart, journal: [], santeMin: 1, alertes: new Map(), jourAbri: null, jourHutte: null, jourFoyer: null };
  const fin = M.jourDe(depart) + jours;
  let matin = -1;
  while (M.jourDe(a.etat) < fin - 1e-6) {
    const jour = Math.floor(M.jourDe(a.etat) - 5 / 24);
    if (jour !== matin) [matin, a.etat] = [jour, bon(a.etat, a)];
    a.etat = S.avancer(chef(a.etat, a), 2);
    for (const p of a.etat.simulation!.personnes) if (!p.visite && !p.venue) a.santeMin = Math.min(a.santeMin, p.sante);
    for (const x of S.alertes(a.etat)) if (!a.alertes.has(x.id)) a.alertes.set(x.id, { jour: Math.floor(M.jourDe(a.etat)), phrase: x.phrase, niveau: x.niveau });
  }
  return a;
}
/** Le débutant qui suit le jeu : huit ordres le jour 1, un champ de la surface conseillée, la première maison, puis il fait ce que disent les alertes. */
export function suiveur(surface: readonly [number, number] = [10, 10], ordres1 = 8): (e: EtatJeu, a: Annee) => EtatJeu {
  let debut = false; let meuble = false; let reserves = false;
  return (e, a) => {
    const d = M.carteDe(e)!.depart; const f = (r: { ok: boolean; etat?: EtatJeu }): boolean => (r.ok ? ((e = r.etat!), true) : false);
    const coin = { x: d.x + 25, y: d.y + 12 };
    const donner = (demande: S.Demande): boolean => f(S.ordonner(e, S.ID_JOUEUR, demande));
    const toucher = (r: 'bois' | 'pierre' | 'paille' | 'fruits' | 'legumes'): boolean => { if (e.simulation!.taches.some((t) => t.genre === 'glaner' && t.produit[r])) return false; const ou = S.trouverOu(e, r); const x = ou && S.actionsSur(e, ou.cible).find((y) => y.possible && y.donne[0]?.[0] === r); return !!x && donner(x.demande); };
    const abattre = (): boolean => { const s = proches(e, 'arbre', 60).find((x) => M.estAMoi(e, x.x, x.y) && !e.simulation!.taches.some((t) => t.sauvageId === x.id)); return (!!s && donner({ genre: 'abattre', sauvageId: s.id })) || toucher('bois'); };
    if (!debut) {
      debut = true;
      f(S.creerChamp(e, rect(d.x + 8, d.y + 24, ...surface), 'legumes'));
      f(M.poserExterieur(e, { type: 'hutte_branches', point: { x: d.x + 16, y: d.y + 20 } }));
      const { l, h, mur, toit, sol, porte, fenetre, fenetres } = S.maisonConseillee(e);
      e = ok(tracerPiece(e, coin, { x: coin.x + l, y: coin.y + h }, { mur, toit, sol })).etat;
      e = ok(M.poserOuvertureAuPoint(e, 'porte', { x: coin.x + l / 2, y: coin.y + h }, 1, undefined, porte)).etat;
      for (let i = 0; i < fenetres; i++) f(M.poserOuvertureAuPoint(e, 'fenetre', { x: coin.x + 1 + i * (l - 2), y: coin.y }, 1, undefined, fenetre));
      const r = proches(e, 'rocher', 20).find((x) => M.estAMoi(e, x.x, x.y)); if (r && ordres1) donner({ genre: 'enlever_rocher', sauvageId: r.id });
      for (let i = 0; i < Math.min(4, ordres1); i++) abattre();
      for (let i = 0; i < ordres1 - 5; i++) { const ou = S.trouverOu(e, 'paille'); const x = ou && S.actionsSur(e, ou.cible).find((y) => y.possible && y.donne[0]?.[0] === 'paille'); if (x) donner(x.demande); }
      return e;
    }
    const h = e.maisons[0]!; const jour = Math.floor(M.jourDe(e));
    if (S.estCouverte(e, h) && a.jourAbri === null) a.jourAbri = jour;
    if (!S.chantierDe(e, h.id) && a.jourHutte === null) a.jourHutte = jour; // finie
    if (S.estCouverte(e, h) && !meuble) { meuble = f(M.poserMeuble(e, { type: 'foyer', point: { x: coin.x + 2.3, y: coin.y + 0.7 } })); f(M.poserMeuble(e, { type: S.caravane(e)?.reste.lits ? 'lit_planches' : 'paillasse', point: { x: coin.x + 0.8, y: coin.y + 1.3 } })); }
    for (const l of S.lettres(e)) if (!l.lue) e = S.lireLettre(e, l.id);
    if (e.simulation!.terrainOffert > 0) for (const s of proches(e, 'arbre', 10)) { const c = M.casesDuPinceau(e, [{ x: d.x + 20, y: d.y + 20 }, s], 1.5); const q = S.devisAchat(e, c); if (q.assez && q.pieces === 0) f(S.acheterTerrain(e, c)); }
    const al = S.alertes(e); const de = (id: string) => al.find((x) => x.id === id);
    const toit = de('toit') ?? de('feu');
    if (toit && /priorité/.test(toit.phrase)) { const c = S.chantiers(e).find((x) => (toit.id === 'toit' ? x.genre === 'maison' : x.genre === 'meuble')); if (c) f(S.prioriser(e, c.id, 3)); }
    // Il lit l'alerte et sème la surface qu'elle dit.
    const semer = /(?:de|encore) (\d+) m²/.exec([de('provisions'), de('ressemer'), de('nourriture')].map((x) => x?.phrase ?? '').join(' '))?.[1];
    if (semer && e.simulation!.parcelles.length < 4 && !e.simulation!.parcelles.some((p) => p.phase === 'friche' || p.phase === 'bechee')) { const n = Math.min(110, +semer); f(S.creerChamp(e, rect(d.x + (e.simulation!.parcelles.length === 1 ? 20 : 3), d.y + (e.simulation!.parcelles.length === 1 ? 24 : 12), 10, Math.ceil(n / 10)), 'legumes')); }
    if (e.simulation!.personnes[0]!.ordres.length < 2) {
      const manque = new Map(S.manqueEnTout(e).map((x) => [x.ressource, x.manque]));
      const faim = de('nourriture');
      if (faim && (toucher('fruits') || toucher('legumes'))) { /* */ }
      else if ((manque.get('paille') ?? 0) > 0 && toucher('paille')) { /* */ }
      else if ((manque.get('pierre') ?? 0) > 0 && toucher('pierre')) { /* */ }
      else if ((manque.get('bois') ?? 0) > 0 || de('bois') || S.quantiteDe(e, 'bois') < 8) abattre();
      else if (de('provisions') && /paniers/.test(de('provisions')!.phrase)) { if (!toucher('fruits')) toucher('legumes'); }
    }
    return e;
  };
}
/** Le maladroit : une maison de 6 mètres sur 5, bien plus grande que le lot de la caravane, un champ tardif, et il ne regarde sa partie que tous les trois jours. */
export function maladroit(l = 6, h = 5): (e: EtatJeu, a: Annee) => EtatJeu {
  let trace = false; let champ = false; let meuble = false;
  return (e, a) => {
    const d = M.carteDe(e)!.depart; const o = { x: d.x + 24, y: d.y + 10 }; const jour = Math.floor(M.jourDe(e));
    const f = (r: { ok: boolean; etat?: EtatJeu }): boolean => (r.ok ? ((e = r.etat!), true) : false);
    if (!trace) {
      trace = true;
      e = ok(tracerPiece(e, o, { x: o.x + l, y: o.y + h }, { mur: 'bois', toit: 'chaume', sol: 'bois' })).etat;
      e = ok(M.poserOuvertureAuPoint(e, 'porte', { x: o.x + l / 2, y: o.y + h }, 1, undefined, 'porte_planches')).etat;
      return e;
    }
    if (!champ && jour >= 7) champ = f(S.creerChamp(e, rect(d.x + 8, d.y + 24, 10, 10), 'legumes'));
    const m = e.maisons[0]!;
    if (S.estCouverte(e, m)) a.jourAbri ??= jour;
    if (S.estCouverte(e, m) && !meuble) { meuble = f(M.poserMeuble(e, { type: 'foyer', point: { x: o.x + 4.5, y: o.y + 0.9 } })); f(M.poserMeuble(e, { type: 'lit_planches', point: { x: o.x + 0.8, y: o.y + 1.3 } })); }
    if (jour % 3 || e.simulation!.personnes[0]!.ordres.length > 1) return e;
    const manque = new Map(S.manqueEnTout(e).map((x) => [x.ressource, x.manque]));
    const toucher = (r: 'bois' | 'paille' | 'fruits' | 'legumes'): boolean => { const s = toucherPour(e, r); if (s) e = s; return !!s; };
    const al = S.alertes(e);
    if (al.some((x) => x.id === 'nourriture')) void (toucher('fruits') || toucher('legumes'));
    if ((manque.get('paille') ?? 0) > 0) for (let i = 0; i < 5; i++) toucher('paille');
    else if ((manque.get('bois') ?? 0) > 0 || al.some((x) => x.id === 'bois')) for (let i = 0; i < 3; i++) {
      const s = proches(e, 'arbre', 60).find((x) => M.estAMoi(e, x.x, x.y) && !e.simulation!.taches.some((t) => t.sauvageId === x.id));
      if (!s || !f(S.ordonner(e, S.ID_JOUEUR, { genre: 'abattre', sauvageId: s.id }))) toucher('bois');
    }
    return e;
  };
}
/** Le débutant passif : le champ conseillé et la maison de la caravane le premier jour, son lit et son foyer, puis plus rien. */
export function passif(): (e: EtatJeu, a: Annee) => EtatJeu {
  let pas = 0;
  return (e, a) => {
    const d = M.carteDe(e)!.depart;
    const f = (r: { ok: boolean; etat?: EtatJeu }): void => { if (r.ok) e = r.etat!; };
    const o = { x: d.x + 25, y: d.y + 12 };
    if (!pas++) {
      f(S.creerChamp(e, rect(d.x + 8, d.y + 24, 10, 10), 'legumes'));
      e = ok(tracerPiece(e, o, { x: o.x + 4, y: o.y + 3 }, { mur: 'bois', toit: 'chaume', sol: 'bois' })).etat;
      e = ok(M.poserOuvertureAuPoint(e, 'porte', { x: o.x + 2, y: o.y + 3 }, 1, undefined, 'porte_planches')).etat;
      f(M.poserMeuble(e, { type: 'lit_planches', point: { x: o.x + 0.8, y: o.y + 1.3 } }));
      f(M.poserMeuble(e, { type: 'foyer', point: { x: o.x + 3.2, y: o.y + 0.8 } }));
    }
    if (a.jourAbri === null && S.estCouverte(e, e.maisons[0]!)) a.jourAbri = Math.floor(M.jourDe(e));
    return e;
  };
}
