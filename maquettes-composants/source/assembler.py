"""Réunit la maquette en un seul fichier, sans aucun appel au réseau : python3 maquettes-composants/source/assembler.py"""
import base64, json, pathlib
ici = pathlib.Path(__file__).parent
lire = lambda n: (ici / n).read_text(encoding='utf-8')
fonds = {f.stem: 'data:image/jpeg;base64,' + base64.b64encode(f.read_bytes()).decode() for f in sorted((ici / 'fonds').glob('*.jpg'))}
donnees = json.dumps({'IMG': json.loads(lire('images.json')), 'FONDS': fonds, 'COQUE': json.loads(lire('coque.json'))}, ensure_ascii=False).replace('</', '<\\/')
page = lire('page.html')
for marque, texte in (('/*DONNEES*/', donnees), ('/*CSS*/', lire('jeu.css') + '\n' + lire('ecran.css')), ('/*ECRAN*/', lire('ecran.js'))):
    assert page.count(marque) == 1 and '</script' not in texte
    page = page.replace(marque, texte)
sortie = ici.parent / 'composants.html'
sortie.write_text(page, encoding='utf-8')
print(sortie, round(len(page.encode()) / 1e6, 2), 'Mo')
