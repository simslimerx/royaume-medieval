/**
 * Petit convertisseur Markdown → HTML, pour les textes du projet montrés dans l'application (`pages-texte.ts`).
 * Compris : titres, paragraphes, listes imbriquées, citations, tableaux, lignes horizontales, blocs de code,
 * gras, italique, code, liens, adresses nues. Le HTML écrit dans un texte est montré tel quel, jamais exécuté.
 */

export interface Titre {
  niveau: number;
  id: string;
  /** Texte mis en forme, sans lien. */
  html: string;
}
export interface Texte {
  html: string;
  titres: Titre[];
}

export const echapper = (t: string): string => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const PUCE = /^( *)([-*+]|\d+[.)]) +(.*)$/;
const TITRE = /^(#{1,6}) +(.+?) *#*$/;
const LIGNE = /^ {0,3}([-*_])( *\1){2,} *$/;
const SEPARATEUR = /^ *\|?( *:?-+:? *\|)+( *:?-+:? *)?$/;
const CITATION = /^ {0,3}> ?/;
const CLOTURE = /^ {0,3}```/;

const EN_LIGNE = new RegExp(
  [
    /\\([\\`*_[\]()#|>+.!-])/, // 1 : signe protégé
    /`([^`]+)`/, // 2 : code
    /\[([^\]]+)\]\(([^)\s]+)\)/, // 3, 4 : lien
    /\*\*(\S(?:.*?\S)??)\*\*(?!\*)/, // 5 : gras
    /\*([^\s*](?:.*?[^\s*])??)\*(?!\*)/, // 6 : italique
    /(?<![\p{L}\p{N}_])_(?=\S)(.*?\S)_(?![\p{L}\p{N}_])/u, // 7 : italique
    /(https?:\/\/[^\s<>*`]*[^\s<>*`.,;:!?)»])/, // 8 : adresse nue
  ].map((r) => r.source).join('|'),
  'gu',
);

/** Une adresse web, une ancre ou un fichier voisin ; rien qui puisse s'exécuter. */
const adresseSure = (a: string): boolean => /^https?:\/\//i.test(a) || !/^[^/?#]*:|^\/\//.test(a);

function lien(adresse: string, contenu: string): string {
  if (!adresseSure(adresse)) return contenu;
  const reste = /^https?:/i.test(adresse) ? ' rel="noopener"' : /\.pdf$/i.test(adresse) ? ' download' : '';
  return `<a href="${echapper(adresse)}"${reste}>${contenu}</a>`;
}

/** Mise en forme à l'intérieur d'une ligne. */
export function enLigne(texte: string, liens = true): string {
  let html = '';
  let fin = 0;
  for (const m of texte.matchAll(EN_LIGNE)) {
    html += echapper(texte.slice(fin, m.index));
    fin = m.index + m[0].length;
    const [, signe, code, mots, cible, gras, italique, souligne, nue] = m;
    if (signe !== undefined) html += echapper(signe);
    else if (code !== undefined) html += `<code>${echapper(code)}</code>`;
    else if (mots !== undefined) html += liens ? lien(cible!, enLigne(mots, false)) : enLigne(mots, false);
    else if (gras !== undefined) html += `<strong>${enLigne(gras, liens)}</strong>`;
    else if (nue !== undefined) html += liens ? lien(nue, echapper(nue)) : echapper(nue);
    else html += `<em>${enLigne((italique ?? souligne)!, liens)}</em>`;
  }
  return html + echapper(texte.slice(fin));
}

const cellules = (ligne: string): string[] => ligne.trim().replace(/^\||(?<!\\)\|$/g, '').split(/(?<!\\)\|/).map((c) => c.trim());

export function convertir(source: string): Texte {
  const titres: Titre[] = [];
  const pris = new Set<string>();
  const identifiant = (texte: string): string => {
    const base = texte.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/<[^>]*>|&\w+;/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'titre';
    let id = base;
    for (let n = 2; pris.has(id); n++) id = `${base}-${n}`;
    pris.add(id);
    return id;
  };

  const liste = (lignes: readonly string[], debut: number): { html: string; suite: number } => {
    const [, retrait, premier] = PUCE.exec(lignes[debut]!)!;
    const base = retrait!.length;
    const ordonnee = /\d/.test(premier!);
    const memeListe = (l: string | undefined): RegExpExecArray | null => {
      const m = l === undefined || LIGNE.test(l) ? null : PUCE.exec(l);
      return m && m[1]!.length <= base + 1 && m[1]!.length >= base && /\d/.test(m[2]!) === ordonnee ? m : null;
    };
    const elements: string[] = [];
    let i = debut;
    for (let m = memeListe(lignes[i]); m; m = memeListe(lignes[i])) {
      const contenu = [m[3]!];
      for (i++; i < lignes.length; i++) {
        const l = lignes[i]!;
        const profond = l.length - l.trimStart().length > base + 1;
        if (!l.trim()) {
          // Une ligne vide ne ferme l'élément que si la suite n'est plus en retrait.
          const apres = lignes.slice(i).find((x) => x.trim());
          if (!apres || apres.length - apres.trimStart().length <= base + 1) break;
          contenu.push('');
        } else if (profond || !(PUCE.test(l) || debutBloc(lignes, i))) contenu.push(profond ? l.slice(Math.min(l.length - l.trimStart().length, base + m[2]!.length + 1)) : l);
        else break;
      }
      while (i < lignes.length && !lignes[i]!.trim()) i++;
      // Un élément d'un seul paragraphe, suivi ou non de sous-listes, se passe de <p>.
      const html = blocs(contenu);
      elements.push(`<li>${(html.match(/<p>/g) ?? []).length === 1 ? html.replace(/^<p>([\s\S]*?)<\/p>/, '$1') : html}</li>`);
    }
    const depart = Number.parseInt(premier!, 10);
    const balise = ordonnee ? 'ol' : 'ul';
    return { html: `<${balise}${ordonnee && depart !== 1 ? ` start="${depart}"` : ''}>\n${elements.join('\n')}\n</${balise}>`, suite: i };
  };

  const debutTableau = (lignes: readonly string[], i: number): boolean => lignes[i]!.includes('|') && SEPARATEUR.test(lignes[i + 1] ?? '');
  const debutBloc = (lignes: readonly string[], i: number): boolean =>
    [TITRE, LIGNE, CITATION, CLOTURE].some((r) => r.test(lignes[i]!)) || debutTableau(lignes, i);

  const blocs = (lignes: readonly string[]): string => {
    const html: string[] = [];
    let i = 0;
    while (i < lignes.length) {
      const l = lignes[i]!;
      const titre = TITRE.exec(l);
      if (!l.trim()) i++;
      else if (CLOTURE.test(l)) {
        const code: string[] = [];
        for (i++; i < lignes.length && !CLOTURE.test(lignes[i]!); i++) code.push(lignes[i]!);
        i++;
        html.push(`<pre tabindex="0"><code>${echapper(code.join('\n'))}</code></pre>`);
      } else if (titre) {
        const niveau = titre[1]!.length;
        const texte = enLigne(titre[2]!, false);
        const id = identifiant(texte);
        titres.push({ niveau, id, html: texte });
        html.push(`<h${niveau} id="${id}">${enLigne(titre[2]!)}</h${niveau}>`);
        i++;
      } else if (LIGNE.test(l)) {
        html.push('<hr />');
        i++;
      } else if (CITATION.test(l)) {
        const dedans: string[] = [];
        for (; i < lignes.length && lignes[i]!.trim() && (CITATION.test(lignes[i]!) || !debutBloc(lignes, i)); i++) dedans.push(lignes[i]!.replace(CITATION, ''));
        html.push(`<blockquote>${blocs(dedans)}</blockquote>`);
      } else if (debutTableau(lignes, i)) {
        const tetes = cellules(l);
        const cotes = cellules(lignes[i + 1]!).map((c) => (/^:.*:$/.test(c) ? 'center' : c.endsWith(':') ? 'right' : ''));
        const rang = (b: string, cs: string[]): string => `<tr>${tetes.map((_, k) => `<${b}${cotes[k] ? ` style="text-align: ${cotes[k]}"` : ''}>${enLigne(cs[k] ?? '')}</${b}>`).join('')}</tr>`;
        const corps: string[] = [];
        for (i += 2; i < lignes.length && lignes[i]!.trim() && lignes[i]!.includes('|'); i++) corps.push(rang('td', cellules(lignes[i]!)));
        html.push(`<div class="tableau" tabindex="0" role="region" aria-label="Tableau : ${tetes.map(echapper).join(', ')}"><table>\n<thead>${rang('th', tetes)}</thead>\n<tbody>\n${corps.join('\n')}\n</tbody></table></div>`);
      } else if (PUCE.test(l)) {
        const r = liste(lignes, i);
        html.push(r.html);
        i = r.suite;
      } else {
        const mots: string[] = [];
        for (; i < lignes.length && lignes[i]!.trim() && !(mots.length && (debutBloc(lignes, i) || PUCE.test(lignes[i]!))); i++) mots.push(lignes[i]!.trim());
        html.push(`<p>${enLigne(mots.join(' '))}</p>`);
      }
    }
    return html.join('\n');
  };

  return { html: blocs(source.replace(/\r\n?/g, '\n').replace(/\t/g, '    ').split('\n')), titres };
}
