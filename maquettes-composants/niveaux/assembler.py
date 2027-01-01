"""Réunit la maquette en un seul fichier, sans aucun appel au réseau : python3 maquettes-composants/niveaux/assembler.py"""
import base64, json, pathlib
ici = pathlib.Path(__file__).parent
lire = lambda n: (ici / n).read_text(encoding='utf-8')
d = json.loads(lire('donnees.json')) | {'FOND': 'data:image/jpeg;base64,' + base64.b64encode((ici / 'fond.jpg').read_bytes()).decode()}
page = lire('page.html')
for marque, texte in (('/*DONNEES*/', json.dumps(d, ensure_ascii=False).replace('</', '<\\/')), ('/*CSS*/', lire('jeu.css') + '\n' + lire('ecran.css')), ('/*ECRAN*/', lire('ecran.js'))):
    assert page.count(marque) == 1 and '</script' not in texte
    page = page.replace(marque, texte)
(ici / 'niveaux.html').write_text(page, encoding='utf-8'); print(round(len(page.encode()) / 1e6, 2), 'Mo')
