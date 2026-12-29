import { describe, expect, it } from 'vitest';
import { MEUBLES } from '../../src/donnees/meubles';
import { PORTES } from '../../src/donnees/ouvertures';
import { envPourHeure } from '../../src/rendu/env';
import { GRANDEUR, IDS_POSES, IDS_ROLES, POSES, RAYON, ROLES, VARIANTES, creerApparence, creerPersonnage, RAYON_AURA, creerAuraJoueur, dessinerAuraJoueur, dessinerCouverture, dessinerPersonne, habitant, lumierePersonne, ombrePersonne, tenueDe, usagesDe, varianteDe, type OptionsPersonne, type Personne } from '../../src/rendu/personnages';
import { ATTACHES, FRANCHISSEMENT, melangerSquelettes, phaseEnjamber, squelette, type Squelette } from '../../src/rendu/personnages/poses';

type Mat = [number, number, number, number, number, number];

/** Contexte factice : suit les transformations, note la portée de tout ce qui est peint et un relevé des appels. */
function releveur() {
  let m: Mat = [1, 0, 0, 1, 0, 0];
  const pile: { m: Mat; lw: number }[] = [];
  let chemin: [number, number][] = [];
  const releve: string[] = [];
  let portee = 0;
  let lw = 1;
  let pleins = 0;
  let demi = 0;
  const point = (x: number, y: number): void => {
    if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error('nombre invalide');
    chemin.push([m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]);
  };
  const compter = (marge: number): void => {
    for (const [x, y] of chemin) portee = Math.max(portee, Math.hypot(x, y) + marge);
    for (const [, y] of chemin) demi = Math.max(demi, Math.abs(y) + marge);
  };
  const fois = (n: Mat): void => {
    m = [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
  };
  const ctx = {
    fillStyle: '', strokeStyle: '', lineJoin: '', lineCap: '', globalAlpha: 1,
    get lineWidth() { return lw; },
    set lineWidth(v: number) { lw = v; },
    getTransform: () => ({ a: m[0] * 80, b: m[1] * 80, c: m[2] * 80, d: m[3] * 80, e: m[4], f: m[5] }),
    createRadialGradient: () => ({ addColorStop: () => undefined, toString: () => 'degrade' }),
    save: () => void pile.push({ m: [...m], lw }),
    restore: () => { const p = pile.pop()!; m = p.m; lw = p.lw; },
    translate: (x: number, y: number) => fois([1, 0, 0, 1, x, y]),
    rotate: (a: number) => fois([Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0]),
    scale: (x: number, y: number) => fois([x, 0, 0, y, 0, 0]),
    beginPath: () => { chemin = []; },
    closePath: () => undefined,
    moveTo: point,
    lineTo: point,
    quadraticCurveTo: (a: number, b: number, x: number, y: number) => { point(x, y); void a; void b; },
    arc: (x: number, y: number, r: number) => { point(x - r, y); point(x + r, y); point(x, y - r); point(x, y + r); },
    ellipse: (x: number, y: number, rx: number, ry: number) => { point(x - rx, y); point(x + rx, y); point(x, y - ry); point(x, y + ry); },
    fill() { pleins++; compter(0); releve.push(`f${this.fillStyle}${chemin.length}:${chemin[0]?.map((v) => v.toFixed(3))}`); },
    stroke() { compter((lw / 2) * Math.hypot(m[0], m[1])); releve.push(`s${this.strokeStyle}${lw.toFixed(4)}`); },
  };
  return { ctx: ctx as unknown as CanvasRenderingContext2D, releve, portee: () => portee, demi: () => demi, pleins: () => pleins, pile };
}
const relever = (p: Personne, o: OptionsPersonne = {}): string => {
  const r = releveur();
  dessinerPersonne(r.ctx, p, o);
  return r.releve.join('|');
};
const jour = envPourHeure(14, { pxParM: 80 });

describe('personnages', { timeout: 60_000 }, () => {
  it('compte soixante-dix-sept rôles, chacun avec trois tenues distinctes', () => {
    expect(IDS_ROLES).toHaveLength(77);
    expect(new Set(IDS_ROLES.map((r) => ROLES[r].nom)).size).toBe(77);
    for (const role of IDS_ROLES) {
      expect(VARIANTES[role]).toHaveLength(2);
      const tenues = [0, 1, 2].map((variante) => relever({ role, graine: 5, variante }));
      expect(new Set(tenues).size, role).toBe(3);
    }
  });

  it('garde la même apparence pour la même graine, et en change avec elle', () => {
    for (const role of IDS_ROLES) {
      expect(relever({ role, graine: 8 }), role).toBe(relever({ role, graine: 8 }));
      const vues = new Set(Array.from({ length: 12 }, (_, i) => relever({ role, graine: i + 1 })));
      expect(vues.size, role).toBe(12);
    }
    expect(JSON.stringify(habitant(12))).toBe(JSON.stringify(habitant(12)));
  });

  it('garde peau et cheveux quand la personne change de rôle', () => {
    const a = creerApparence({ role: 'paysan', graine: 21, sexe: 'homme', age: 'adulte' });
    const b = creerApparence({ role: 'garde', graine: 21, sexe: 'homme', age: 'adulte' });
    expect(b.peau).toEqual(a.peau);
    expect(b.cheveux).toEqual(a.cheveux);
  });

  it("garde l'outil du métier d'une tenue à l'autre", () => {
    for (const role of IDS_ROLES) if (role !== 'enfant') for (const variante of [1, 2]) expect(tenueDe({ role, graine: 1, variante }).objets, role).toEqual(ROLES[role].objets);
  });

  it('tire la tenue de la graine quand rien ne l’impose', () => {
    expect(new Set(Array.from({ length: 40 }, (_, graine) => varianteDe({ role: 'bucheron', graine }))).size).toBe(3);
  });

  it('réserve le foulard rouge au joueur', () => {
    expect(creerApparence({ role: 'paysan', graine: 3, joueur: true }).foulard).toBe(true);
    for (let g = 0; g < 200; g++) expect(creerApparence(habitant(g)).foulard).toBe(false);
  });

  it('donne au joueur une coiffe par niveau, toujours avec du rouge', () => {
    const vues = new Set<string>();
    for (let niveau = 1; niveau <= 9; niveau++) {
      const p: Personne = { role: 'paysan', graine: 12, joueur: true, niveau };
      const a = creerApparence(p);
      vues.add(`${a.coiffe} ${a.coiffeT.m}`);
      expect(a.foulard).toBe(true);
      expect([a.ruban.m, a.coiffeT.m]).toContain('#d42d24');
      for (const hiver of [false, true]) {
        const r = releveur();
        dessinerPersonne(r.ctx, p, { pose: 'marcher', phase: 0.3, hiver });
        expect(r.portee()).toBeLessThanOrEqual(RAYON);
      }
    }
    expect(vues.size).toBe(9);
  });

  it('dessine tous les rôles dans leurs trois tenues, sans sortir de leur case', () => {
    for (const role of IDS_ROLES) for (const variante of [0, 1, 2]) for (const graine of [2, 19]) for (const hiver of [false, true]) for (const phase of [0.1, 0.7]) {
      const r = releveur();
      dessinerPersonne(r.ctx, { role, graine, variante }, { pose: 'marcher', phase, angle: 0.7, hiver, nuit: 1, lumiere: hiver ? 'lanterne' : undefined });
      expect(r.portee(), `${role} ${variante}`).toBeLessThanOrEqual(RAYON);
      expect(r.pleins()).toBeGreaterThan(8);
      expect(r.pile).toHaveLength(0);
    }
  });

  it('dessine toutes les poses à tous les instants, sans sortir de leur case', () => {
    for (const pose of IDS_POSES) for (let i = 0; i <= 20; i++) for (const p of [{ role: 'paysan', graine: 12, joueur: true }, { role: 'dame', graine: 4 }, { role: 'enfant', graine: 6 }] as const) {
      const r = releveur();
      dessinerPersonne(r.ctx, p, { pose, phase: i / 20, objetPorte: pose === 'donner' ? 'lettre' : undefined });
      expect(r.portee(), `${pose} ${i / 20}`).toBeLessThanOrEqual(RAYON);
      const o = releveur();
      ombrePersonne(o.ctx, p, jour, { pose, phase: i / 20 });
      expect(o.pleins()).toBeGreaterThan(2);
    }
  });

  it('enchaîne les cycles et les poses sans saut', () => {
    const ecart = (a: Squelette, b: Squelette): number => Math.max(...(['hx', 'x', 'y', 'tx', 'gx', 'gy', 'dx', 'dy', 'pgx', 'pdx', 'ox'] as const).map((c) => Math.abs(a[c] - b[c])));
    for (const pose of IDS_POSES) {
      const n = 200;
      for (let i = 0; i < n; i++) expect(ecart(squelette(pose, i / n), squelette(pose, POSES[pose].unique ? (i + 1) / n : ((i + 1) % n) / n)), `${pose} ${i / n}`).toBeLessThan(0.05);
    }
    // S'asseoir part de debout (devant le siège) et finit assis.
    expect(ecart({ ...squelette('asseoir', 0), ox: 0 }, squelette('debout', 0))).toBeLessThan(0.02);
    expect(ecart(squelette('asseoir', 1), squelette('assis', 0))).toBeLessThan(0.02);
    const [a, b] = [squelette('marcher', 0.3), squelette('manger', 0)];
    expect(melangerSquelettes(a, b, 0)).toEqual(a);
    expect(ecart(melangerSquelettes(a, b, 1), b)).toBeLessThan(1e-9);
    for (const pose of IDS_POSES) for (const k of [0, 0.3, 0.5, 0.8, 1]) relever({ role: 'bucheron', graine: 3 }, { pose, phase: 0.2, de: { pose: 'marcher', phase: 0.4, k } });
  });

  it('peint le corps en deux couches pour les tables', () => {
    const p: Personne = { role: 'servante', graine: 4 };
    const o: OptionsPersonne = { pose: 'manger', phase: 0.3 };
    expect(`${relever(p, { ...o, partie: 'bas' })}|${relever(p, { ...o, partie: 'haut' })}`).toBe(relever(p, o));
  });

  it('trouve une place sur les meubles, et couvre les dormeurs', () => {
    for (const [id, f] of Object.entries(MEUBLES)) if (['lit', 'siege', 'table', 'bain'].includes(f.categorie)) expect(usagesDe(id).length, id).toBeGreaterThan(0);
    for (const id of ['puits', 'etal', 'charrette', 'panneau', 'banc_jardin', 'coffre', 'foyer', 'atre_pierre']) expect(usagesDe(id).length, id).toBeGreaterThan(0);
    expect(usagesDe('banc')).toHaveLength(2);
    expect(usagesDe('lit_sculpte')).toHaveLength(2);
    const r = releveur();
    dessinerCouverture(r.ctx, { l: 1.4, h: 2.1, couleur: '#a8382e', dormeurs: [{ x: -0.3 }, { x: 0.3, taille: 0.7 }], phase: 0.3 });
    expect(r.pleins()).toBeGreaterThan(8);
  });

  it('porte une lumière quand on lui en donne une', () => {
    const p: Personne = { role: 'garde', graine: 3 };
    expect(lumierePersonne(p)).toBeNull();
    expect(lumierePersonne(p, { lumiere: 'torche' })!.rayon).toBeGreaterThan(2);
    expect(creerPersonnage(p, { lumiere: 'lanterne' }).lumieres!(jour)).toHaveLength(1);
  });

  it('passe la plus étroite des portes, les mains vides', () => {
    expect(GRANDEUR).toBe(1.25);
    const porte = Math.min(...Object.values(PORTES).map((p) => p.largeur));
    for (const role of IDS_ROLES) for (let graine = 0; graine < 12; graine++) for (const phase of [0, 0.25, 0.5, 0.75]) {
      const r = releveur();
      dessinerPersonne(r.ctx, { role, graine }, { pose: 'marcher', phase, objetPorte: null });
      expect(2 * r.demi(), `${role} ${graine}`).toBeLessThanOrEqual(porte);
    }
  });

  it('couche les dormeurs dans leur lit, tête sur l’oreiller', () => {
    for (const f of Object.values(MEUBLES)) if (f.categorie === 'lit') for (const u of usagesDe(f.id)) {
      const pieds = u.y + (0.66 + 0.11) * 1.05 * GRANDEUR;
      expect(pieds, f.id).toBeLessThanOrEqual(f.h / 2 + 0.02);
      expect(u.y - 0.435 * GRANDEUR, f.id).toBeCloseTo(-f.h / 2 + 0.27);
    }
  });

  it("prend et pose les objets peu à peu pendant un enchaînement", () => {
    const p: Personne = { role: 'paysanne', graine: 3 };
    const alphas = (k: number): number => {
      const r = releveur();
      let min = 1;
      const ctx = new Proxy(r.ctx, { set: (c, cle, v) => (cle === 'globalAlpha' && (min = Math.min(min, v as number)), Reflect.set(c, cle, v)), get: (c, cle) => { const v = Reflect.get(c, cle); return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(c) : v; } });
      dessinerPersonne(ctx, p, { pose: 'parler', phase: 0, de: { pose: 'marcher', phase: 0, k } });
      return min;
    };
    expect(alphas(0.45)).toBeLessThan(0.1);
    expect(alphas(0.2)).toBeLessThan(alphas(0.1));
    // Ce qu'on garde d'une pose à l'autre reste plein : au milieu, marcher → porter ressemble à porter.
    const o: OptionsPersonne = { objetPorte: 'sac', phase: 0, pose: 'porter' };
    expect(relever(p, { ...o, de: { pose: 'marcher', phase: 0, k: 0.5 } }).length).toBeCloseTo(relever(p, o).length, -3);
  });

  it('enjambe sans que les pieds posés glissent, ni se posent sur la clôture', () => {
    const debout = squelette('debout', 0);
    for (const t of [0, 1]) for (const c of ['pgx', 'pdx', 'gx', 'dx', 'gy', 'dy', 'x', 'hx'] as const) expect(squelette('enjamber', t)[c], `${c} ${t}`).toBeCloseTo(debout[c], 1);
    // Position des pieds par rapport à la clôture, en mètres.
    const pieds = (t: number): number[] => { const s = squelette('enjamber', t); return [s.pgx, s.pdx].map((x) => x * GRANDEUR + (t - 0.5) * FRANCHISSEMENT); };
    for (const [pied, t0, t1] of [[0, 0.17, 0.53], [1, 0.47, 0.84]] as const) for (let t = t0; t <= t1; t += 0.03) {
      expect(pieds(t)[pied]).toBeCloseTo(pieds(t0)[pied]!, 6);
      expect(Math.abs(pieds(t)[pied]!)).toBeGreaterThan(0.25);
    }
    expect(phaseEnjamber(-5)).toBe(0);
    expect(phaseEnjamber(0)).toBe(0.5);
    expect(phaseEnjamber(0.525, 0.7)).toBeCloseTo(1);
  });

  it('marche à pas plus courts et plus lents dans l’eau et sur la glace, dans toutes les tenues', () => {
    for (const pose of ['marcher_gue', 'marcher_glace'] as const) {
      expect(POSES[pose].avance).toBeLessThan(POSES.marcher.avance!);
      expect(POSES[pose].duree).toBeGreaterThan(POSES.marcher.duree);
      for (const role of IDS_ROLES) for (const variante of [0, 1, 2]) expect(relever({ role, graine: 4, variante }, { pose, phase: 0.25 }), role).not.toBe(relever({ role, graine: 4, variante }, { pose: 'marcher', phase: 0.25 }));
    }
    expect(squelette('marcher_glace', 0).dy).toBeGreaterThan(squelette('marcher', 0).dy + 0.08);
  });

  const CHANTIER = ['grimper_echelle', 'monter_piece', 'couvrir_toit', 'clouer_charpente', 'tailler_pierre', 'gacher_torchis', 'maconner', 'mener_bete', 'labourer_araire', 'monter_en_selle', 'cavalier', 'cuisiner', 'petrir', 'servir'] as const;
  it('travaille au chantier, à l’attelage et à la cuisine dans toutes les tenues, sans sortir de sa case', () => {
    for (const pose of CHANTIER) for (const role of IDS_ROLES) for (const variante of [0, 1, 2]) for (const phase of [0, 0.3, 0.55, 0.8, 0.95]) {
      const hiver = variante === 1;
      const r = releveur();
      dessinerPersonne(r.ctx, { role, graine: 6, variante }, { pose, phase, hiver });
      expect(r.portee(), `${pose} ${role} ${variante} ${phase}`).toBeLessThanOrEqual(RAYON);
      expect(r.pile).toHaveLength(0);
    }
    for (const objetPorte of ['gerbe', 'chevron', 'planche', 'plat', 'pains'] as const) for (const pose of ['monter_piece', 'servir'] as const) {
      const r = releveur();
      dessinerPersonne(r.ctx, { role: 'charpentier', graine: 2 }, { pose, phase: 0.4, objetPorte });
      expect(r.portee()).toBeLessThanOrEqual(RAYON);
    }
  });

  it('touche l’échelle, la bête et l’araire là où ATTACHES le dit', () => {
    const cavalier = squelette('cavalier', 0);
    expect(Math.abs(cavalier.pgy) * GRANDEUR).toBeCloseTo(ATTACHES.etriers.y, 1);
    expect(squelette('labourer_araire', 0).dx * GRANDEUR).toBeCloseTo(ATTACHES.mancherons.x, 1);
    expect(squelette('labourer_araire', 0).dy * GRANDEUR).toBeCloseTo(ATTACHES.mancherons.y, 1);
    expect(squelette('grimper_echelle', 0).dx * GRANDEUR).toBeCloseTo(ATTACHES.barreau.x, 1);
    // Monter en selle : du flanc gauche, tourné vers la bête, au milieu de son dos, face à sa tête.
    const [debut, fin] = [squelette('monter_en_selle', 0), squelette('monter_en_selle', 1)];
    const monde = (s: Squelette) => ({ x: (s.ox * Math.cos(s.rot) - s.oy * Math.sin(s.rot)) * GRANDEUR, y: (s.ox * Math.sin(s.rot) + s.oy * Math.cos(s.rot)) * GRANDEUR });
    expect(debut.rot).toBeCloseTo(Math.PI / 2);
    expect(monde(debut).x).toBeCloseTo(ATTACHES.flanc.x);
    expect(monde(debut).y).toBeCloseTo(ATTACHES.flanc.y, 1);
    expect(fin.rot).toBeCloseTo(0);
    for (const c of ['hx', 'pgx', 'pdx', 'pgy', 'pdy', 'gx', 'dx', 'ox', 'oy'] as const) expect(fin[c], c).toBeCloseTo(cavalier[c], 1);
  });

  it('pêche, piège, creuse et arrose dans toutes les tenues, sans sortir de sa case', () => {
    for (const pose of ['pecher_ligne', 'pecher_assis', 'ferrer', 'poser_collet', 'relever_collet', 'creuser_pelle', 'remblayer', 'arroser', 'puiser_riviere'] as const) for (const role of IDS_ROLES) for (const phase of [0, 0.35, 0.6, 0.9]) {
      const r = releveur();
      dessinerPersonne(r.ctx, { role, graine: 6 }, { pose, phase });
      expect(r.portee(), `${pose} ${role} ${phase}`).toBeLessThanOrEqual(RAYON);
      expect(r.pile).toHaveLength(0);
    }
  });

  it('puise à la rivière avec un seau, au puits sans', () => {
    const p: Personne = { role: 'servante', graine: 3 };
    const au = (o: OptionsPersonne): string => relever(p, { phase: 0.4, ...o });
    expect(au({ pose: 'puiser', objetPorte: 'seau_vide' })).toBe(au({ pose: 'puiser_riviere', objetPorte: 'seau_vide' }));
    expect(au({ pose: 'puiser' })).not.toBe(au({ pose: 'puiser_riviere' }));
  });

  it('teint la lame selon la qualité, et seulement celle des cinq outils', () => {
    const QUALITES = ['bois', 'fer', 'bronze', 'acier', 'mithril', 'runite'] as const;
    for (const [pose, role] of [['bucheronner', 'bucheron'], ['creuser_pelle', 'manoeuvre'], ['faucher', 'faucheur'], ['piocher', 'carrier'], ['marteler', 'charpentier']] as const) {
      const p: Personne = { role, graine: 3 };
      const vues = [undefined, ...QUALITES].map((qualiteOutil) => relever(p, { pose, phase: 0.1, qualiteOutil }));
      expect(new Set(vues).size, pose).toBe(7);
    }
    // À l'épaule aussi ; une épée ou une marmite n'en savent rien.
    expect(relever({ role: 'bucheron', graine: 3 }, { qualiteOutil: 'bronze' })).not.toBe(relever({ role: 'bucheron', graine: 3 }));
    for (const role of ['noble', 'cuisiniere', 'garde'] as const) expect(relever({ role, graine: 3 }, { qualiteOutil: 'bronze' })).toBe(relever({ role, graine: 3 }));
  });

  it('pose l’aura du joueur à part, sur le sol', () => {
    const r = releveur();
    dessinerAuraJoueur(r.ctx, { phase: 0.25, neige: 1 });
    expect(r.portee()).toBeLessThan(RAYON_AURA * 1.2);
    expect(creerAuraJoueur().couche).toBe('sol');
    expect(r.pile).toHaveLength(0);
  });
});
