"""Assemble maquettes/menus.html.
  python3 assembler.py <dossier du relevé>   range d'abord le relevé brut dans donnees.json et fonds/
  python3 assembler.py                       refait la page après un changement de variantes.js, ecran.js, gabarit.html ou decisions.json
"""
import html, json, re, sys, glob, os, base64, io
ICI = os.path.dirname(os.path.abspath(__file__))
lire = lambda n: open(os.path.join(ICI, n), encoding='utf-8').read()
BASE = '92.00,91.50,16.00'

def ranger(d):
    from PIL import Image, ImageChops, ImageStat
    lots = [{'av': os.path.basename(f)[0] == 'v', **json.load(open(f))} for f in sorted(glob.glob(d + '/*.json'))]
    ecrans, depart, images, icones, connus = {}, {}, {}, [], {}
    large = {n: Image.open(f'{d}/{n}.png').convert('RGB') for n in ('large', 'grille')}
    coupe = {n: im.resize((1400, 900), Image.LANCZOS).crop((520, 60, 880, 840)) for n, im in large.items()}
    fonds, vus = {}, []
    def webp(im, q):
        b = io.BytesIO(); im.save(b, 'WEBP', quality=q, method=6)
        return 'data:image/webp;base64,' + base64.b64encode(b.getvalue()).decode()
    for n, im in large.items(): fonds[n] = webp(im, 62)
    ecart = lambda a, b: ImageStat.Stat(ImageChops.difference(a, b).convert('L')).mean[0]
    def icone(m):
        if m[0] not in connus: connus[m[0]] = len(icones); icones.append(m[0])
        return f'‹{connus[m[0]]}›'
    def menu(h):
        if 'voile-lettre' in h: return 'Lettre'
        if 'plein royaume' in h:
            a = re.search(r'class="onglets".*?aria-pressed="true"[^>]*>(?:‹\d+›)?<span>([^<]*)', h, re.S); b = re.search(r'aria-selected="true"[^>]*>([^<]*)', h)
            return 'Royaume · ' + (b.group(1) if b else a.group(1) if a else '')
        if 'class="plein' in h: return 'Aide'
        if 'class="roulette' in h: return 'Petit menu d’une chose'
        if 'class="petit-menu' in h: return 'Choisir une version'
        if 'carte-file' in h: return 'Ce que je fais'
        if 'carte-famille' in h: return 'Carte d’une famille'
        if 'fiche-ciel' in h: return 'Le temps qu’il fait'
        t = re.search(r'<section class="tiroir[^"]*"[^>]*>.*?<h2[^>]*>([^<]*)', h, re.S)
        if t: return 'Menu' if 'class="menu"' in h else 'Construire · ' + t.group(1)
        return 'Barre du bas'
    for lot in lots:
        images.update(lot['images'])
        for k, v in lot['depart'].items(): depart.setdefault(k, v)
        for n in lot['noeuds']:
            if n['k'] in ecrans:
                for i, l in n['liens'].items(): ecrans[n['k']]['liens'].setdefault(i, l)
                continue
            h = re.sub(r'<svg.*?</svg>', icone, n['html'], flags=re.S)
            h = re.sub(r' (data-touche|title|aria-keyshortcuts)="[^"]*"', '', h)
            h = re.sub(r'<button class="fluidite.*?</button>', '', h, flags=re.S)
            e = {'nom': n['nom'], 'menu': menu(h), 'html': h, 'liens': n['liens']}
            if lot['av']: e['av'] = 1  # la partie plus avancée : ses onglets mènent entre eux
            if 'bulle visible' in h: e['bulle'] = 1
            if n['fond']:
                im = Image.open(f"{d}/{n['fond']}").convert('RGB').resize((360, 780), Image.LANCZOS)
                loin = n['vue'] != BASE
                if loin: e['loin'] = 1
                g = min(coupe, key=lambda c: ecart(coupe[c], im))
                if g == 'grille': e['grille'] = 1
                # Une image à lui seulement si la carte y montre quelque chose de plus : un choix, un tracé, un autre endroit
                montre = n['nom'].startswith('ch_') or re.search(r'class="roulette|<p class="titre">|class="consigne|petit-menu', h)
                petit = im.convert('L').resize((36, 78), Image.BOX)
                loinde = lambda x: ImageStat.Stat(ImageChops.difference(x, petit)).extrema[0][1]
                if loin or montre and loinde(coupe[g].convert('L').resize((36, 78), Image.BOX)) > 14:
                    for k2, v2, p2 in vus:
                        if v2 == n['vue'] and loinde(p2) < 14: e['fond'] = k2; break
                    else:
                        k2 = f'f{len(vus)}'; vus.append((k2, n['vue'], petit)); e['fond'] = k2
                        fonds[k2] = webp(Image.open(f"{d}/{n['fond']}").convert('RGB').resize((468, 1014), Image.LANCZOS), 46)
            ecrans[n['k']] = e
    for e in ecrans.values():
        e['liens'] = {i: l for i, l in e['liens'].items() if (l[0] if isinstance(l, list) else l) in ecrans or isinstance(l, list) and not l[0]}
    aligner(ecrans, {n['k']: n for lot in reversed(lots) for n in lot['noeuds']})
    preter(ecrans)
    tables = ({}, {}), ({}, {})
    for k, e in ecrans.items():
        if not e['menu'].startswith('Royaume'): continue
        cles, rubriques = tables[e.get('av', 0)]
        for m in re.finditer(r'data-cle="(ecran/[^"]*)"[^>]*aria-selected="true"|aria-selected="true"[^>]*data-cle="(ecran/[^"]*)"', e['html']): cles.setdefault(m[1] or m[2], k)
        m = re.search(r'class="onglets".*?aria-pressed="true"[^>]*>(?:‹\d+›)?<span>([^<]*)', e['html'], re.S)
        if m: rubriques.setdefault(m[1], k)
    utiles = set(re.findall(r'data-m="([^"]+)"', ''.join(e['html'] for e in ecrans.values())))
    json.dump({'depart': depart, 'ecrans': ecrans, 'icones': icones, 'images': {k: v for k, v in images.items() if k in utiles}, 'fonds': fonds, 'cles': tables[0][0], 'rubriques': tables[0][1], 'avance': {'cles': tables[1][0], 'rubriques': tables[1][1]}}, open(ICI + '/donnees.json', 'w'), ensure_ascii=False, separators=(',', ':'))
    print(len(ecrans), 'écrans', len(utiles), 'images', len(fonds), 'fonds', len(icones), 'pictogrammes')

GLOB = re.compile(r'data-commande="(outil\.regarder|outil\.agir|construire|royaume|menu|heure|pause|annuler|refaire|carte|moi|onglet\.[^"]*)"')
def aligner(ecrans, bruts):
    """Deux boutons du coin de la carte (« 51 i/s » et « Moi ») vont et viennent pendant le relevé : on retrouve à quel bouton chaque lien appartient."""
    nus = lambda x: re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]*>', '', x))).strip()[:60]
    noms = {k: n['nom'] for k, n in bruts.items()}
    doute = 0
    for k, e in ecrans.items():
        n = bruts[k]
        l = re.findall(r'<(?:button|summary)\b.*?</(?:button|summary)>|<input\b[^>]*>', n['html'], re.S)
        fl = next((i for i, x in enumerate(l) if x.startswith('<button class="fluidite')), None)
        moi = next((i for i, x in enumerate(l) if 'data-commande="moi"' in x[:300]), None)
        libre = n['nom'] in ('accueil', 'construire')
        mieux = None
        for absents in ([], [fl], [moi], [fl, moi]):
            if None in absents: continue
            for plus in ([], ['moi'], ['fl'], ['fl', 'moi']) if fl is None or moi is None else ([],):
                if ('fl' in plus and fl is not None) or ('moi' in plus and moi is not None): continue
                bas = next((i for i, x in enumerate(l) if 'data-commande="outil.regarder"' in x[:300] or 'class="tiroir' in x or 'revenir' in x[:60] or 'terminer' in x[:60]), len(l))
                ordre = [i for i in range(len(l)) if i not in absents]
                if plus: p = next((j for j, i in enumerate(ordre) if i >= bas), len(ordre)); ordre[p:p] = [None] * len(plus)
                note = -len(absents) * .1 - len(plus) * .1
                for i, c in n['liens'].items():
                    i = int(i); c0 = c[0] if isinstance(c, list) else c
                    r = ordre[i] if i < len(ordre) else -1
                    if r == -1: note -= 3; continue
                    if r is None: continue
                    if not libre and GLOB.search(l[r][:400]): note -= 2
                    if ' disabled' in l[r].split('>')[0]: note -= 2
                    if c0 in noms and noms[c0].startswith(n['nom'] + ' › '):
                        dit = noms[c0][len(n['nom']) + 3:]
                        cl = (re.search(r'class="([^"]*)', l[r]) or ['', ''])[1]
                        note += 2 if nus(l[r]) == dit or (not nus(l[r]) and cl == dit) else -2
                if mieux is None or note > mieux[0]: mieux = (note, ordre)
        note, ordre = mieux
        if note < -1: doute += 1
        rangs = [i for i in range(len(l)) if i != fl]
        e['liens'] = {str(rangs.index(ordre[int(i)])): c for i, c in e['liens'].items() if int(i) < len(ordre) and ordre[int(i)] is not None and ordre[int(i)] != fl}
    print(doute, 'écrans douteux')

def preter(ecrans):
    """Le même bouton, dans le même menu, mène au même endroit : on complète les écrans que le relevé n'a pas eu le temps de suivre."""
    from bs4 import BeautifulSoup
    vus, connus = {}, {}
    for k, e in ecrans.items():
        s = BeautifulSoup(e['html'], 'lxml')
        for x in s.select('.annonces, .haut'): 
            for b in x.select('button'): b['data-hors'] = '1'
        ou = '|'.join([str(e.get('av', 0)), e['menu']] + [x.get_text(' ', strip=True) for x in s.select('.onglets [aria-pressed=true], .six [aria-pressed=true], .six [aria-selected=true], .tete b, .outils .titre, .rangee [aria-pressed=true]')])
        l = [(b.name, (b.get('class') or [''])[0], re.sub(r'\s+', ' ', b.get_text(' ', strip=True))) for b in s.find_all(['button', 'summary', 'input'])]
        vus[k] = (ou, l)
        for i, c in e['liens'].items():
            if int(i) < len(l) and (c if not isinstance(c, list) else c[0]): connus.setdefault((ou, l[int(i)]), c)
    n = 0
    for k, e in ecrans.items():
        ou, l = vus[k]
        for i, b in enumerate(l):
            c = connus.get((ou, b))
            if str(i) not in e['liens'] and c and (c[0] if isinstance(c, list) else c) != k: e['liens'][str(i)] = c; n += 1
    print(n, 'liens prêtés')

if len(sys.argv) > 1: ranger(sys.argv[1])
if os.path.exists(ICI + '/donnees.json'): D = json.loads(lire('donnees.json'))
else: D = json.loads(re.search(r'id="donnees">(.*?)</script>', lire('../menus.html'), re.S)[1])  # le relevé est déjà dans la page
# Où toucher la carte : [mode, x, y, demi-largeur, demi-hauteur, écran], en mètres
D['zones'] = [
  ['agir', 4.5, 4.5, 3, 3, 'maison'], ['agir', 16, 6, 1.4, 1.4, 'puits'], ['agir', 11, 3, 1.5, 1.2, 'bucher'], ['agir', 9.5, 9.5, 1.3, 1.3, 'tas'], ['agir', 11.5, -1, 2.8, 2.2, 'champ'], ['agir', 2.8, -1.8, 2.4, 2.2, 'arbre'],
  ['agir', 15.5, 1, 1.6, 1.8, 'grenier'], ['agir', 19, 8, 1.6, 1.2, 'babillard'], ['agir', 16, 15, 1.4, 1.8, 'ouvrier'], ['agir', 18.4, 13.6, 1.3, 2.4, 'enclos'], ['agir', 16, 14.7, 4, 3.3, 'poules'], ['agir', 5.5, 14, 5, 4.5, 'famille'], ['agir', 20.6, 3, 2, 2, 'marchand'], ['agir', 10, 10, 40, 40, 'herbe'],
  ['regarder', 5.5, 14, 5, 4.5, 'r_famille'],
  ['batir', 4.5, 4.5, 2.2, 2.2, 'c_maison'], ['batir', 2, 4.5, .9, 2.6, 'c_mur'], ['batir', 4.5, 7, 1.2, .9, 'c_porte'], ['batir', 4.5, 4.5, 3.2, 3.2, 'c_maison'],
  ['jardin', 11, 3, 1.6, 1.4, 'j_bucher'], ['jardin', 20, 15, 1.2, 4, 'j_cloture'], ['meubler', 6, 6, 1.3, 1.3, 'm_coffre'],
]
K = D['cles']
D['depart']['reserves'] = K['ecran/Réserves']
# « Biens » lui-même : dans le jeu, il ouvre Réserves ; ici, c'est un écran à part, pour essayer d'autres présentations
for nom, T in (('biens', K), ('av_biens', D['avance']['cles'])):
    D['ecrans'][nom] = {**D['ecrans'][T['ecran/Réserves']], 'menu': 'Royaume · Biens', 'nom': nom}; D['depart'][nom] = nom
SOMMAIRE = [
  ['La carte', [['accueil', 'Regarder'], ['agir', 'Agir'], ['heure', 'Le temps qu’il fait'], ['vie', 'Ce que je fais'], [K.get('ecran/Réserves'), 'Les ressources']]],
  ['Petit menu d’une chose', [['arbre', 'Un arbre'], ['champ', 'Un champ'], ['tas', 'Un tas à terre'], ['maison', 'Ta maison'], ['bucher', 'Un bûcher (entrepôt)'], ['grenier', 'Un grenier (entrepôt)'], ['puits', 'Un puits'], ['babillard', 'Le babillard'], ['poules', 'Un enclos et ses poules'], ['enclos', 'Ta caravane'], ['ouvrier', 'Un ouvrier'], ['famille', 'Une famille'], ['herbe', 'L’herbe']]],
  ['Un chantier en cours', [['ch_maison', 'Une maison qui se bâtit'], ['ch_puits', 'Un puits, il manque du fer'], ['ch_construire', 'Le chantier, dans Construire'], ['ch_file', 'Ce que je fais, pendant le chantier']]],
  ['Construire', [['batir', 'Bâtir'], ['meubler', 'Meubler'], ['jardin', 'Jardin'], ['terrain', 'Terrain'], ['c_maison', 'Une maison choisie'], ['c_mur', 'Un mur choisi'], ['c_porte', 'Une porte choisie'], ['m_coffre', 'Un meuble choisi'], ['j_bucher', 'Une chose du jardin choisie'], ['j_cloture', 'Une clôture choisie']]],
  ['Royaume', [['royaume', 'Aujourd’hui'], ['biens', 'Biens (en entrant)']] + [[k, c.split('/')[1]] for c, k in K.items() if c != 'ecran/Aujourd’hui']],
  ['Royaume, partie plus avancée', [['av_auj', 'Aujourd’hui'], ['av_rang', 'Mon rang (triche utilisée)'], ['av_chronique', 'Chronique'], ['av_gens', 'Ouvriers'], ['av_mienne', 'Ma famille : conjoint et quatre enfants'], ['av_biens', 'Biens (en entrant)'], ['av_reserves', 'Réserves (une quantité réglée)'], ['av_outils', 'Outils (un usé, un manque)'], ['av_betes', 'Bêtes (deux enclos, des soucis)'], ['av_chasse', 'Chasse (équipé)'], ['av_maisons', 'Maisons'], ['av_prets', 'Prêts (une dette en cours)']]],
  ['Menu', [['menu', 'Menu et réglages']]],
]
D['sommaire'] = [[g, [x for x in l if x[0] in D['depart'] or x[0] in D['ecrans']]] for g, l in SOMMAIRE]
D['carnet'] = json.loads(lire('decisions.json'))
sur = lambda t: t.replace('</', '<\\/')
page = lire('gabarit.html')
for a, b in (('/*DONNEES*/', sur(json.dumps(D, ensure_ascii=False, separators=(',', ':')))), ('/*CSS*/', re.sub(r'(?<![\w.-])canvas(?=[\s,{.):>])', 'img', lire('jeu.css')) + lire('ecran.css')), ('/*JS*/', lire('variantes.js') + lire('ecran.js'))): page = page.replace(a, b, 1)
open(ICI + '/../menus.html', 'w', encoding='utf-8').write(page)
print('menus.html', round(len(page.encode()) / 1e6, 2), 'Mo')
