import type { Vec } from '../rendu/contrat';
import type { Collet, CoinPris, Degat, EtatPeche, EtatToit, EtatUsure, Fonds, Simulation } from './contrat';

/** Relire la pêche, les collets et l'usure d'une sauvegarde. Ce qui est illisible est laissé, jamais d'erreur ; rien n'est lu du modèle. */

type Brut = Record<string, unknown>;
const estObjet = (v: unknown): v is Brut => typeof v === 'object' && v !== null && !Array.isArray(v);
const nombre = (v: unknown, defaut = 0): number => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : defaut);
const part = (v: unknown, defaut = 1): number => Math.min(1, nombre(v, defaut));
const texte = (v: unknown): string | null => (typeof v === 'string' && v ? v : null);
const point = (v: unknown): Vec | null => (estObjet(v) && Number.isFinite(v['x']) && Number.isFinite(v['y']) ? { x: v['x'] as number, y: v['y'] as number } : null);
/** Les éléments lisibles, chacun avec un identifiant à lui. */
function liste<T extends { id: string }>(v: unknown, f: (b: Brut, id: string) => T | null): T[] {
  const vus = new Map<string, T>();
  for (const b of Array.isArray(v) ? v.filter(estObjet) : []) {
    const id = texte(b['id']);
    const x = id && !vus.has(id) ? f(b, id) : null;
    if (x) vus.set(x.id, x);
  }
  return [...vus.values()];
}
const fonds = (v: unknown): Fonds => (estObjet(v) ? { reste: nombre(v['reste']), pas: nombre(v['pas']) } : { reste: 0, pas: 0 });

function peche(v: Brut): EtatPeche {
  const facon = estObjet(v['facon']) ? v['facon'] : {};
  return {
    ...(estObjet(v['ligne']) && { ligne: { usure: nombre(v['ligne']['usure']) } }), facon: { ligne: nombre(facon['ligne']), collet: nombre(facon['collet']) }, prets: Math.floor(nombre(v['prets'])), eaux: fonds(v['eaux']), gibier: fonds(v['gibier']), lancers: Math.floor(nombre(v['lancers'])),
    collets: liste<Collet>(v['collets'], (b, id) => {
      const [p, prise] = [point(b), b['prise']];
      return p && { id, ...p, depuis: nombre(b['depuis']), usure: nombre(b['usure']), ...(b['detendu'] === true && { detendu: true as const }), ...(estObjet(prise) && { prise: { espece: prise['espece'] === 'lievre' ? 'lievre' as const : 'lapin' as const, pas: nombre(prise['pas']) } }) };
    }),
    coins: liste<CoinPris>(v['coins'], (b, id) => {
      const [p, groupe] = [point(b), texte(b['groupe'])];
      return p && { id, genre: b['genre'] === 'gibier' ? 'gibier' : 'eau', ...p, pas: nombre(b['pas']), ...(groupe && { groupe }) };
    }),
  };
}
function usure(v: Brut): EtatUsure {
  const [feu, la] = [v['feu'], point(v['feu'])];
  const maisonId = estObjet(feu) ? texte(feu['maisonId']) : null;
  return {
    ...(estObjet(feu) && la && maisonId && { feu: { maisonId, ...la, depuis: nombre(feu['depuis']), minutes: nombre(feu['minutes']), prevu: nombre(feu['prevu']) } }),
    depuis: nombre(v['depuis']), ...(typeof v['tempete'] === 'number' && { tempete: nombre(v['tempete']) }),
    toits: liste<EtatToit>(v['toits'], (b, id) => {
      const type = texte(b['type']);
      return type ? { id, pieces: Array.isArray(b['pieces']) ? b['pieces'].filter((x): x is string => typeof x === 'string') : [], type, etat: part(b['etat']), trous: Math.floor(nombre(b['trous'])), ...(b['brule'] === true && { brule: true as const }) } : null;
    }),
    clotures: liste(v['clotures'], (b, id) => ({ id, etat: part(b['etat']) })),
    degats: liste<Degat>(v['degats'], (b, id) => {
      const [a, z, objetId, type] = [point(b['a']), point(b['b']), texte(b['objetId']), texte(b['type'])];
      const genre = b['genre'] === 'epouvantail' ? 'epouvantail' : 'cloture';
      return a && z && (genre === 'epouvantail' ? objetId : type) ? { id, genre, ...(objetId && { objetId }), ...(type && { type }), a, b: z, depuis: nombre(b['depuis']) } : null;
    }),
  };
}
export const relireNature = (v: Brut): Pick<Simulation, 'peche' | 'usure'> => ({ ...(estObjet(v['peche']) && { peche: peche(v['peche']) }), ...(estObjet(v['usure']) && { usure: usure(v['usure']) }) });
