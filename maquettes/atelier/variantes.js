/* Les propositions à comparer, menu par menu : VARIANTES['nom du menu'] = { B(jeu, outils) { … } }. La version A est toujours le jeu tel qu'il est. */
window.VARIANTES = {
  'Royaume · Aujourd’hui': {
    /** Retenu par le créateur : une phrase par sorte de problème, et plus rien de ce qui a déjà son onglet. */
    B(jeu, { D, k }) {
      const T = D.ecrans[k].av ? D.avance : D;
      const vers = (c) => T.cles[c] || D.cles[c];
      const c = jeu.querySelector('.contenu');
      if (!c?.querySelector('.resume-r')) return;
      const section = (nom) => [...c.querySelectorAll('section')].find((s) => s.querySelector('h2')?.textContent === nom);
      for (const nom of ['Réserves', 'Habitants', 'Logements']) section(nom)?.remove();
      const colonnes = c.querySelector('.colonnes-r');
      for (const x of [...colonnes.children]) if (!x.children.length) x.remove();
      // Sur grand écran, la seconde colonne reçoit de quoi se remplir ; au téléphone, l'ordre ne bouge pas.
      if (innerWidth >= 1000) for (const nom of ['À savoir', 'Lettres']) { const s = section(nom); if (s) colonnes.lastElementChild.append(s); }
      colonnes.style.setProperty('--n', colonnes.children.length);
      colonnes.classList.add('courtes');
      // Les quatre cases du haut remplacent les sections parties : chacune ouvre son onglet.
      const ou = ['ecran/Gens', 'ecran/Logements', 'ecran/Réserves', 'ecran/Commerce'];
      [...c.querySelectorAll('.resume-r > div')].forEach((d, i) => { d.dataset.va = vers(ou[i]); d.classList.add('ouvre-m'); d.setAttribute('role', 'button'); d.tabIndex = 0; });
      // Une seule ligne pour la même plainte, ou le même rangement plein.
      const lignes = [...(section('Ce qui manque')?.querySelectorAll('.ligne-r') || [])];
      const texte = (l) => l.querySelector('p').textContent.replace(/\u00a0/g, ' ');
      const liste = (l) => (l.length < 2 ? l[0] : l.slice(0, -1).join(', ') + ' et ' + l.at(-1));
      const grouper = (motif, ecrire, cle) => {
        const g = lignes.filter((l) => motif.test(texte(l)));
        if (g.length < 2) return;
        const [titre, suite] = ecrire(g.map((l) => motif.exec(texte(l))));
        const p = g[0].querySelector('p');
        p.innerHTML = '<b></b><span class="doux"></span>';
        p.firstChild.textContent = titre; p.lastChild.textContent = suite;
        const b = g[0].querySelector('.voir');
        if (b) { b.dataset.va = vers(cle); b.setAttribute('aria-label', 'Voir : ' + titre); }
        g.slice(1).forEach((l) => l.remove());
      };
      grouper(/^(.+) dort dehors et travaille mal.* dans (\d+) jours?/, (m) => {
        const j = Math.min(...m.map((x) => +x[2]));
        return [`${m.length} ouvriers dorment dehors`, `Un lit sous un toit, ou une hutte, sinon ils partent dans ${j} jour${j > 1 ? 's' : ''}.`];
      }, 'ecran/Gens');
      grouper(/^Plus de place pour (.+) : pose encore (.+)\.$/, (m) => [`Plus de place pour ${liste(m.map((x) => x[1]))}`, `Pose encore ${liste([...new Set(m.map((x) => x[2]))])}.`], 'ecran/Réserves');
    },
  },
};
