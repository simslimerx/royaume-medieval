import type { EtatJeu } from '../../src/jeu/contrat';
import { Gestes } from '../../src/jeu/interface/gestes';
import { Partie } from '../../src/jeu/interface/magasin';
import { modelesDe } from '../../src/jeu/interface/construire/modeles';
import { Session } from '../../src/jeu/interface/session';
import { etatInitial, pieceSous } from '../../src/modele';
import type { Vec } from '../../src/rendu/contrat';

/** Téléphone simulé : une session, une horloge, et des doigts qui parlent en mètres. */
export function telephone(etat: EtatJeu = etatInitial(3)) {
  let t = 0;
  const s = new Session(new Partie(etat));
  s.camera.tailler(390, 844, { haut: 56, bas: 130, gauche: 0, droite: 0 });
  s.camera.recadrer({ x0: 0, y0: 0, x1: 20, y1: 20 }, { anime: false });
  s.camera.zoomer({ x: 195, y: 380 }, 1.8);
  const gestes = new Gestes(s, () => t);
  const px = (x: number, y: number): Vec => s.camera.versEcran({ x, y });
  let n = 1;
  const toucher = (x: number, y: number): void => {
    const p = px(x, y);
    t += 1000;
    gestes.poser(n, p.x, p.y);
    gestes.lever(n++, p.x, p.y);
  };
  return {
    s, gestes, px,
    /** Dans la liste ouverte, prend ce modèle, ou celui qu'elle montre, puis touche son bouton rouge. */
    choisir(cle?: string, look: number | null = null) {
      const { liste } = s.construire;
      if (!liste) throw new Error('aucune liste ouverte');
      const l = liste.change ? liste.change.modeles() : modelesDe(s, liste.case!.quoi);
      const vise = cle ?? liste.vise ?? liste.change?.courant()?.cle;
      const m = l.find((x) => x.cle === vise) ?? (cle ? undefined : l[0]);
      if (!m) throw new Error(`pas de modèle ${cle} : ${l.map((x) => x.cle).join()}`);
      s.construire.prendre(m, look);
    },
    /** « Placer » a montré la chose : on la mène là, puis « Bâtir ». */
    batir(x: number, y: number) {
      s.placement!.viser({ x, y });
      s.batirIci();
    },
    /** « Bâtir » : ce qui est tracé entre dans la partie, et plus rien n'est en main. */
    bati() {
      s.partie.confirmer();
      s.prendre(null);
    },
    passer: (ms: number) => { t += ms; },
    toucher,
    /** Trace des murs de coin en coin avec l'outil Mur, qui reste en main. */
    murs(points: [number, number][]) {
      if (s.main?.genre !== 'mur') s.prendreMur();
      for (const [x, y] of points) toucher(x, y);
    },
    /** Une pièce rectangulaire : quatre murs, puis l'outil est rangé et la pièce choisie. */
    piece(x0: number, y0: number, x1: number, y1: number) {
      this.murs([[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]]);
      this.bati();
      const lieu = pieceSous(s.partie.etat, { x: (x0 + x1) / 2, y: (y0 + y1) / 2 });
      if (lieu) s.selection.choisir({ genre: 'piece', maisonId: lieu.maison.id, pieceId: lieu.piece.id });
      s.nouvelleAction();
    },
    /** Glisse en passant par chaque point (m). `avantLever` : pour regarder pendant le geste. */
    glisser(points: [number, number][], avantLever?: () => void) {
      t += 1000;
      const e = points.map(([x, y]) => px(x, y));
      gestes.poser(n, e[0]!.x, e[0]!.y);
      for (let i = 1; i < e.length; i++) for (let k = 1; k <= 6; k++) gestes.bouger(n, e[i - 1]!.x + ((e[i]!.x - e[i - 1]!.x) * k) / 6, e[i - 1]!.y + ((e[i]!.y - e[i - 1]!.y) * k) / 6);
      avantLever?.();
      gestes.lever(n++);
    },
    /** Deux doigts autour d'un point de l'écran, qui tournent de `angle` et s'écartent de `facteur`. */
    deux(centre: Vec, angle: number, facteur = 1, glisse: Vec = { x: 0, y: 0 }) {
      t += 1000;
      const doigt = (k: number, cote: number): Vec => {
        const a = 0.4 + angle * k;
        const r = 60 * (1 + (facteur - 1) * k) * cote;
        return { x: centre.x + glisse.x * k + Math.cos(a) * r, y: centre.y + glisse.y * k + Math.sin(a) * r };
      };
      const [a, b] = [doigt(0, 1), doigt(0, -1)];
      gestes.poser(n, a.x, a.y);
      gestes.poser(n + 1, b.x, b.y);
      for (let k = 1; k <= 20; k++) {
        const [c, d] = [doigt(k / 20, 1), doigt(k / 20, -1)];
        gestes.bouger(n, c.x, c.y);
        gestes.bouger(n + 1, d.x, d.y);
      }
      gestes.lever(n);
      gestes.lever(n + 1);
      n += 2;
    },
    /** Nombre de pas d'annulation disponibles. */
    pas() {
      let k = 0;
      while (s.partie.peutAnnuler) { s.annuler(); k++; }
      for (let i = 0; i < k; i++) s.refaire();
      return k;
    },
  };
}
