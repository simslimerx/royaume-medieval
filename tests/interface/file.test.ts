import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import type { EtatJeu } from '../../src/jeu/contrat';
import { deplacerOrdre, lireFile, ordreDAbord, oublierOrdre, toutArreter } from '../../src/jeu/interface/file';
import { dessinerFile, fileRepliee } from '../../src/jeu/interface/fileBulle';
import { ficheDe } from '../../src/jeu/interface/fiches';
import { sansCaravane } from '../../src/jeu/interface/royaume/exemple';
import { brancherCarte, nouvellePartieCarte } from '../../src/modele';
import { ID_JOUEUR, actionsSur, avancer, commencer, creerChamp, gens, ordonner, voyageDuJoueur } from '../../src/simulation';
import { FauxElement, faussePage } from './faux-dom';
import { telephone } from './outils';

/** Le personnage, et trois arbres demandés l'un après l'autre. */
let trois: EtatJeu;
let base: EtatJeu;
const faire = (r: { ok: boolean; etat?: EtatJeu; raison?: string }): EtatJeu => { if (!r.ok) throw new Error(r.raison); return r.etat!; };
beforeAll(() => {
  brancherCarte(generateur, climatPour);
  base = sansCaravane(faire(commencer(nouvellePartieCarte({ taille: 'petite', graine: 7 }))));
  const g = gens(base).find((x) => x.id === ID_JOUEUR)!;
  const t = telephone(base);
  const ids = new Set<string>();
  for (let r = 1; r < 19 && ids.size < 3; r += 0.5) for (let a = 0; a < 6.3; a += 0.5 / r) {
    const c = t.s.recolte.sous({ x: g.x + r * Math.cos(a), y: g.y + r * Math.sin(a) }, 0);
    if (c && 'sauvageId' in c && actionsSur(base, c).some((x) => x.id === 'couper' && x.possible) && ids.size < 3) ids.add(c.sauvageId);
  }
  trois = base;
  for (const sauvageId of ids) trois = faire(ordonner(trois, ID_JOUEUR, { genre: 'abattre', sauvageId }));
});
const cles = (e: EtatJeu): string[] => e.simulation!.personnes.find((p) => p.id === ID_JOUEUR)!.ordres.map((o) => o.cle!);

describe('ce que je fais', () => {
  it('le travail du moment, puis la file numérotée dans l’ordre des demandes', () => {
    const e = avancer(trois, 0.2);
    const f = lireFile(e)!;
    expect(f.ordres).toBe(3);
    expect(f.maintenant.suivi?.rang).toBe(1);
    expect(f.ensuite.map((l) => l.rang)).toEqual([2, 3]);
    expect(f.ensuite.every((l) => /^Couper : /.test(l.nom) && l.ou)).toBe(true);
    expect(f.mobile).toBe(true);
  });
  it('en pause, les ordres donnés et rien en main : on lit le premier, pas « attend du travail »', () => {
    const f = lireFile(trois)!;
    expect(f.maintenant.nom).toMatch(/^Couper : /);
    expect(f.maintenant.suivi?.rang).toBe(1);
    expect(f.ensuite.map((l) => l.rang)).toEqual([2, 3]);
  });
  it('un ordre monte, descend, passe devant ou s’oublie, sans toucher aux autres', () => {
    const [a, b, c] = cles(trois);
    const ordre = (e: EtatJeu, cle: string): string => e.simulation!.personnes.find((p) => p.id === ID_JOUEUR)!.ordres.find((o) => o.cle === cle)!.id;
    expect(cles(faire(deplacerOrdre(trois, ordre(trois, c!), -1)))).toEqual([a, c, b]);
    expect(cles(faire(deplacerOrdre(trois, ordre(trois, a!), 1)))).toEqual([b, a, c]);
    expect(cles(faire(ordreDAbord(trois, ordre(trois, c!))))).toEqual([c, a, b]);
    const sans = faire(oublierOrdre(trois, ordre(trois, b!)));
    expect(cles(sans)).toEqual([a, c]);
    expect(sans.simulation!.taches.map((x) => `t:${x.id}`)).toEqual([a, c]);
    expect(cles(faire(toutArreter(trois)))).toEqual([]);
    expect(deplacerOrdre(trois, 'rien', 1)).toMatchObject({ ok: false });
  });
  it('« Tout arrêter » arrête pour de bon : il ne reprend pas l’arbre de lui-même ; ce qu’un autre fait reste demandé', () => {
    const e = avancer(trois, 3);
    expect(e.simulation!.taches.length).toBeGreaterThan(0);
    const fini = faire(toutArreter(e));
    expect(fini.simulation!.taches).toEqual([]);
    expect(fini.simulation!.rangeSeul).toBe(e.simulation!.rangeSeul);
    let plus = fini;
    for (let h = 0; h < 12; h++) { plus = avancer(plus, 1); expect(plus.simulation!.personnes.find((p) => p.id === ID_JOUEUR)!.activite.cle?.[0]).not.toBe('t'); }
    // Commencé, puis laissé sans ordre : le rocher à moitié cassé s'oublie aussi ; ce qui n'est pas commencé et n'est pas à lui reste.
    const [t0, t1, t2] = trois.simulation!.taches;
    const { pour: _p, ...sans } = t0!;
    const { pour: _q, ...neuf } = t1!;
    const laisse: EtatJeu = { ...trois, simulation: { ...trois.simulation!, taches: [{ ...sans, fait: 1 }, neuf, { ...t2!, pour: 'aide' }], personnes: trois.simulation!.personnes.map((p) => (p.id === ID_JOUEUR ? { ...p, ordres: [], activite: { genre: 'oisif' as const, etape: 'faire' as const } } : p)) } };
    expect(faire(toutArreter(laisse)).simulation!.taches.map((x) => x.id)).toEqual([t1!.id, t2!.id]);
    const [a] = cles(trois);
    const moi = trois.simulation!.personnes.find((p) => p.id === ID_JOUEUR)!;
    const deux: EtatJeu = { ...trois, simulation: { ...trois.simulation!, personnes: [...trois.simulation!.personnes, { ...moi, id: 'aide', statut: 'solde', ordres: [moi.ordres[0]!] }] } };
    expect(faire(toutArreter(deux)).simulation!.taches.map((x) => `t:${x.id}`)).toEqual([a]);
  });
  it('un besoin l’interrompt : cela se dit, et la file reste', () => {
    const e: EtatJeu = { ...trois, simulation: { ...trois.simulation!, personnes: trois.simulation!.personnes.map((p) => (p.id === ID_JOUEUR ? { ...p, besoins: { ...p.besoins, faim: 0.95 } } : p)) } };
    const f = lireFile(avancer(e, 0.1))!;
    expect(f.maintenant.avant).toMatch(/puis il reprend tes ordres/);
    expect(f.ensuite.map((l) => l.rang)).toEqual([1, 2, 3]);
  });
  it('sans ordre, on lit ce qu’il fera de lui-même ; sans rien, la file est vide', () => {
    expect(lireFile(base)).toMatchObject({ ordres: 0, ensuite: [], apres: [] });
    const g = gens(base).find((x) => x.id === ID_JOUEUR)!;
    const cases = Array.from({ length: 36 }, (_, i) => ({ x: Math.floor(g.x) + 3 + (i % 6), y: Math.floor(g.y) + 3 + Math.floor(i / 6) }));
    const f = lireFile(faire(creerChamp(base, cases, 'legumes')))!;
    expect(f.apres.map((l) => l.nom)).toEqual(['Bêcher : champ de légumes']);
  });
  it('la carte s’ouvre en tenant le doigt sur lui, se referme en touchant à côté ; les travaux portent leur numéro', () => {
    const t = telephone(trois);
    t.s.changerOutil('agir');
    const g = gens(trois).find((x) => x.id === ID_JOUEUR)!;
    Object.assign(t.s.camera.vue, { cx: g.x, cy: g.y, echelle: 24 });
    t.s.toucherLong(t.px(g.x, g.y));
    expect(t.s.fileOuverte).toBe(true);
    t.toucher(g.x + 4, g.y + 4);
    expect(t.s.fileOuverte).toBe(false);
    t.s.recolte.suivre(1);
    expect(t.s.recolte.travaux.map((x) => x.rang).sort()).toEqual([1, 2, 3]);
  });
});

describe('un voyage du doigt', () => {
  const moi = (e: EtatJeu) => e.simulation!.personnes.find((p) => p.id === ID_JOUEUR)!;
  const but = () => ({ x: moi(base).x + 12, y: moi(base).y });
  const endormi = (): EtatJeu => avancer({ ...base, simulation: { ...base.simulation!, personnes: base.simulation!.personnes.map((p) => (p.id === ID_JOUEUR ? { ...p, besoins: { ...p.besoins, sommeil: 0.98 }, activite: { genre: 'dormir' as const, etape: 'faire' as const }, voyage: { ...but(), depuis: 1 } } : p)) } }, 1 / 60);
  it('se lit dans « Ce que je fais » et dans sa fiche, avec ce qui l’arrête, et s’annule des deux côtés', () => {
    const e = endormi();
    const phrase = 'En route vers l’est, encore 10 m : il dort, puis repart.';
    expect(lireFile(e)).toMatchObject({ voyage: true, ordres: 0, maintenant: { avant: phrase } });
    const f = ficheDe(e, { personneId: ID_JOUEUR })!;
    expect(f.infos!.map((i) => i.texte)).toContain(phrase);
    const l = f.lignes.find((x) => x.id === 'voyage')!;
    expect(l).toMatchObject({ nom: 'Arrêter le voyage', bouton: 'Arrêter' });
    for (const fini of [faire(l.ordre!(e)), faire(toutArreter(e))]) {
      expect(lireFile(fini)).toMatchObject({ voyage: false });
      expect(ficheDe(fini, { personneId: ID_JOUEUR })!.lignes.some((x) => x.id === 'voyage')).toBe(false);
    }
  });
  it('la marque au sol reste pendant qu’il dort, et un double toucher rend le voyage', () => {
    const t = telephone(endormi());
    expect(t.s.promeneur.repere()).toMatchObject(but());
    const rendre = t.s.promeneur.aller({ x: but().x - 4, y: but().y })!;
    rendre();
    expect(voyageDuJoueur(t.s.partie.etat)).toMatchObject(but());
  });
  it('sans voyage, rien de plus', () => {
    expect(lireFile(base)!.voyage).toBe(false);
    expect(ficheDe(base, { personneId: ID_JOUEUR })!.lignes.some((x) => x.id === 'voyage')).toBe(false);
  });
});

describe('son dessin, le même sur la carte et dans « Aujourd’hui »', () => {
  beforeAll(() => { for (const [k, v] of Object.entries(faussePage())) vi.stubGlobal(k, v); });
  afterAll(() => vi.unstubAllGlobals());
  const montrer = (depart: EtatJeu, agit = true) => {
    const o = { etat: depart, vue: fileRepliee() };
    const tout = (): FauxElement[] => {
      const { tete, corps } = dessinerFile(lireFile(o.etat)!, o.vue, { dessin: () => new FauxElement('canvas') as unknown as Element, voir: () => {}, refaire: () => {}, ...(agit && { agir: (f) => { const r = f(o.etat); if (r.ok) o.etat = r.etat; return r.ok ? r.etat : null; } }) });
      return ([...tete, ...corps] as unknown as FauxElement[]).flatMap((e) => e.tous());
    };
    const cle = (c: string): FauxElement | undefined => tout().find((e) => e.dataset['cle'] === `file/${c}`);
    return { cle, etat: () => o.etat, toucher: (c: string) => { const b = cle(c); if (!b) throw new Error(`rien à toucher : ${c}`); b.click(); }, boutons: () => tout().filter((e) => e.className.startsWith('outil-bulle')).map((e) => `${e.textContent}${e.disabled ? ' (éteint)' : ''}`) };
  };
  it('tout est replié ; le travail du moment a sa flèche et ouvre ses boutons', () => {
    const p = montrer(avancer(trois, 0.2));
    expect([p.cle('pli-suite')!.textContent, p.boutons()]).toEqual(['Ensuite2', []]);
    expect(p.cle('maintenant')!.querySelector('.suite-cran')).not.toBeNull();
    p.toucher('maintenant');
    expect(p.boutons()).toEqual(['Voir', 'Plus tôt (éteint)', 'Plus tard', 'Oublier']);
  });
  it('« Plus tôt » garde l’ouvrage ouvert à sa nouvelle place ; un seul est ouvert', () => {
    const p = montrer(trois);
    const [a, b, c] = cles(trois);
    p.toucher('pli-suite');
    p.toucher(c!);
    p.toucher('monter');
    expect(cles(p.etat())).toEqual([a, c, b]);
    p.toucher('monter');
    expect(cles(p.etat())).toEqual([c, a, b]);
    expect(p.boutons()).toEqual(['Voir', 'Plus tôt (éteint)', 'Plus tard', 'Oublier']);
    p.toucher('oter');
    expect(cles(p.etat())).toEqual([a, b]);
  });
  it('« Prendre le travail qui attend » : éteint, plus rien n’est annoncé « de lui-même », et il attend tes ordres', () => {
    const p = montrer(base);
    expect(p.cle('pli-seul')!.textContent).toBe('De lui-mêmeRange, Travaille');
    p.toucher('pli-seul');
    expect(p.cle('travailler-seul')!.getAttribute('aria-checked')).toBe('true');
    p.toucher('travailler-seul');
    expect(p.cle('travailler-seul')!.getAttribute('aria-checked')).toBe('false');
    expect(p.cle('pli-seul')!.textContent).toBe('De lui-mêmeRange');
    const g = gens(p.etat()).find((x) => x.id === ID_JOUEUR)!;
    const cases = Array.from({ length: 36 }, (_, i) => ({ x: Math.floor(g.x) + 3 + (i % 6), y: Math.floor(g.y) + 3 + Math.floor(i / 6) }));
    const f = lireFile(faire(creerChamp(p.etat(), cases, 'legumes')))!;
    expect([f.apres, f.maintenant.nom]).toEqual([[], 'Attend tes ordres']);
    p.toucher('travailler-seul');
    expect(p.etat().simulation!.travailSeul).toBeUndefined();
  });
  it('le même réglage se lit et se change dans le petit menu d’un ouvrier', () => {
    const moi = base.simulation!.personnes.find((p) => p.id === ID_JOUEUR)!;
    const e: EtatJeu = { ...base, simulation: { ...base.simulation!, personnes: [...base.simulation!.personnes, { ...moi, id: 'aide', nom: 'Aubin', statut: 'solde', ordres: [], contrat: { salaire: 0, payeJusqua: 1e9, depuis: 0, abrite: 0 } }] } };
    const ligne = (x: EtatJeu) => ficheDe(x, { personneId: 'aide' })!.lignes.find((l) => l.id === 'travailler-seul')!;
    expect(ligne(e)).toMatchObject({ nom: 'Prendre le travail qui attend', court: 'Oui' });
    const eteint = faire(ligne(e).ordre!(e));
    expect(eteint.simulation!.personnes.find((p) => p.id === 'aide')!.autonome).toBe(false);
    expect(eteint.simulation!.travailSeul).toBeUndefined();
    expect(ligne(eteint)).toMatchObject({ court: 'Non' });
    expect(faire(ligne(eteint).ordre!(eteint)).simulation!.personnes.find((p) => p.id === 'aide')!.autonome).toBe(true);
  });
  it('trois interrupteurs ; en lecture seule, ils ne répondent pas et l’on ne peut que voir', () => {
    const p = montrer(trois);
    p.toucher('pli-seul');
    expect(p.cle('fabriquer-seul')!.getAttribute('aria-checked')).toBe('false');
    p.toucher('fabriquer-seul');
    expect(p.cle('fabriquer-seul')!.getAttribute('aria-checked')).toBe('true');
    const q = montrer(trois, false);
    q.toucher('pli-seul');
    expect(q.cle('fabriquer-seul')!.disabled).toBe(true);
    q.toucher('pli-suite');
    q.toucher(cles(trois)[2]!);
    expect(q.boutons()).toEqual(['Voir']);
  });
});
