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
# Maisons : le relevé n'a que deux maisons en bon état. On montre un village plus fourni, avec le même dessin et les phrases mêmes du jeu (`page.ts`, `communs.ts`, `usure.ts`).
def village(e, vers):
    svg = lambda d: f'<svg viewBox="0 0 24 24" aria-hidden="true" class="icone"><path d="{d}"/></svg>'
    MAISON, GOUTTE, MARMITE, LIEUX = (svg(x) for x in ('M3.500 11.500L12 4l8.500 7.500M6 10v10h12V10M10 20v-5h4v5', 'M12 3.500s6 6.500 6 11a6 6 0 0 1-12 0c0-4.500 6-11 6-11zM9.500 14.500a2.500 2.500 0 0 0 2 2.500', 'M4 10h16M5.500 10v5a5 5 0 0 0 5 5h3a5 5 0 0 0 5-5v-5M3 12h2.500M18.500 12H21M9 7c0-1.500 1.500-1.500 1.500-3M13.500 7c0-1.500 1.500-1.500 1.500-3', 'M12 21s-6-6-6-11a6 6 0 0 1 12 0c0 5-6 11-6 11zM12 7.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5z'))
    debut = e['html'][:e['html'].index('<div class="resume-r deux">')]
    n, liens, REPARE = len(re.findall(r'<(?:button|summary|input)\b', debut)), {}, 'Ton personnage va s’en occuper.'
    n -= len(re.findall(r'<button class="fluidite', debut))
    def bouton(classe, texte, cle, nom='', lien=None):
        nonlocal n
        liens[str(n)] = lien; n += 1
        return f'<button class="{classe}" type="button" data-cle="{cle}"' + (f' aria-label="Voir sur la carte : {nom}"' if nom else '') + f'>{texte}</button>'
    jauge = lambda p, c='', t='span': f'<{t} class="jauge-r {c}"><i style="width: {p}%;"></i></{t}>'
    voir = lambda cle, nom: bouton('voir', 'Voir', cle, nom, vers)
    def maison(i, nom, detail, toit=None, etat=0, repare=False, avance=None):
        c = 'mal' if etat < 25 else 'gene' if etat < 45 else ''
        t = '' if toit is None else f'<div class="toit-r"><p class="doux">{toit}</p>{jauge(etat, c)}{bouton("plat-r", "Réparer", f"toit/{i}", lien=[0, REPARE]) if repare else ""}</div>'
        return f'<div class="ligne-r ouvrage">{MAISON}<div class="texte-r"><p><b>{nom}</b><span class="doux">{detail}</span></p>{jauge(avance) if avance else ""}{t}</div>{voir(f"logement/{i}", nom)}</div>'
    corps = ('<div class="resume-r deux"><div><b>9</b><span>habitants</span></div><div><b class="manque-r">8</b><span>lits prêts</span></div></div><div class="une-r"><div class="cadre-r ">'
        + maison('m1', 'Maison 1', '3 lits', 'Le toit de chaume tient encore bien.', 84, True) + maison('m2', 'Maison 2', '2 lits', 'Le toit de chaume est troué et garde moins bien la chaleur.', 18, True)
        + maison('m3', 'Maison 3', '2 lits', 'Le toit de bardeaux vieillit. La réparation est demandée.', 41) + maison('m4', 'Maison 4', 'Aucun lit', 'Son toit est en bon état.', 97)
        + maison('m5', 'Maison 5', 'En chantier : murs à mi-hauteur', avance=45) + maison('m6', 'Hutte de branches', '1 place, on y dort mal') + '</div><section><h2>Lieux communs</h2><div class="cadre-r ">')
    for quoi, dessin, dit, etat, zone in (('Le puits', GOUTTE, '<span class="doux">3 familles s’en servent. Au tour des Caron de l’entretenir.</span>', 72, 1), ('Le puits', GOUTTE, '<span class="doux">1 famille s’en sert. Au tour des Morel de l’entretenir.</span>', 45, 2), ('Le fumoir', MARMITE, '<span class="doux">2 familles s’en servent. Au tour des Caron de l’entretenir.</span>', 60, 2), ('Le four', MARMITE, '<span class="manque-r">En panne : les familles ne s’en servent plus. Celle dont c’est le tour n’en a pas le cœur : il s’abîme.</span>', 0, 1)):
        corps += f'<div class="ligne-r ouvrage" data-zone="{zone}">{dessin}<div class="texte-r"><p><b>{quoi}</b>{dit}</p>{jauge(etat, "mal" if etat < 20 else "gene" if etat < 50 else "")}' + (bouton('plat-r', 'Remettre en état', 'commun/' + quoi, lien=[0, quoi + ' est remis en état.']) if etat < 50 else '') + '</div>' + voir('commun/voir/' + quoi, quoi) + '</div>'
    corps += f'</div><div class="cadre-r"><div class="ligne-r">{LIEUX}<p><b>Zone 1</b><span class="doux">96 m²</span></p>' + bouton('plat-r', 'Retirer', 'zone/z1', lien=[0, 'La zone est retirée.']) + voir('zone/voir/z1', 'la zone') + '</div></div>'
    corps += f'<div class="cadre-r"><div class="ligne-r">{LIEUX}<p><b>Zone 2</b><span class="doux">54 m²</span></p>' + bouton('plat-r', 'Retirer', 'zone/z2', lien=[0, 'La zone est retirée.']) + voir('zone/voir/z2', 'la zone') + '</div></div></section></div></div></div></div></div>'
    e['liens'] = {**{i: l for i, l in e['liens'].items() if int(i) < min(map(int, liens))}, **liens}
    e['html'] = debut + corps
village(D['ecrans'][D['depart']['av_maisons']], D['depart']['accueil'])
# Ouvriers : au relevé, tous dorment dehors. On garde cet écran, et on en montre un autre plus varié, avec les phrases du jeu (`gens.ts`, `donnees-gens.ts`, `embauche.ts`) : un salaire en retard, un qui va bien, un qui se présente, deux avis.
def equipe(e, vers):
    BOUTON, h = re.compile(r'<(?:button|summary|input)\b[^>]*>'), e['html']
    liste = lambda t: [b for b in BOUTON.findall(t) if 'class="fluidite' not in b]
    cle = lambda b, i: (re.search(r'data-cle="([^"]*)"', b) or [0, f'#{i}'])[1]
    avant = {cle(b, i): e['liens'].get(str(i)) for i, b in enumerate(liste(h))}
    def change(a, b, depuis=''):
        nonlocal h
        i = h.index(depuis) if depuis else 0
        j = h.index(a, i); h = h[:j] + b + h[j + len(a):]
    change('<b>0</b><span>pièce par jour</span>', '<b>7</b><span>pièces par jour</span>')
    A, P = '<b>Aubin</b>', '<b>Perrin</b>'
    change('Aubin dort dehors et travaille mal : il lui faut un lit sous un toit, ou une hutte, ou il partira dans 3 jours.', 'Aubin n’est pas payé et travaille mal : paie-le, ou il partira dans 2 jours.')
    change('Nourri et logé', '4 pièces par jour. Tu lui dois 8 pièces.', A); change('Pas encore de lit à lui', 'Maison 1', A)
    change('<button class="plat-r" type="button" data-cle="salaire/ouvrier-1">Son salaire</button>', '<button class="plat-r fort" type="button" data-cle="payer/ouvrier-1">Payer 8 pièces</button>')
    change('<span class="etat-r gene">Se plaint</span>', '<span class="etat-r bien">Va bien</span>', P)
    change('<p class="manque-r">Perrin dort dehors et travaille mal : il lui faut un lit sous un toit, ou une hutte, ou il partira dans 3 jours.</p>', '')
    change('Nourri et logé', '3 pièces par jour. Payé pour encore 3 jours.', P); change('Pas encore de lit à lui', 'Maison 2', P); change('Ce qu’il y a à faire', '<ol><li>Bâtir</li><li>Couper du bois</li></ol>', P)
    visage = next(m for x in D['ecrans'].values() if x['menu'] == 'Royaume · Familles' for m in re.findall(r'class="portrait" data-m="([^"]+)"', x['html']) if m not in h)
    change('<section><h2>Mes gens</h2>', f'''<section><h2>Quelqu’un se présente</h2><div class="fiches-r"><article class="cadre-r personne-r candidat-r"><div class="ligne-r"><img class="portrait" data-m="{visage}" width="54" height="54" alt=""><p><b>Guillot</b><span class="doux">Maçon. Cherche du travail.</span></p><button class="voir" type="button" data-cle="candidat/g" aria-label="Voir sur la carte : Guillot">Voir</button></div><div class="champ-r"><h3>Son salaire</h3><div class="salaire-r"><div class="compteur-r"><button type="button" data-cle="offre/g/moins" aria-label="Salaire de Guillot : moins" disabled="">−</button><input type="text" inputmode="numeric" autocomplete="off" data-cle="offre/g/champ" aria-label="Salaire de Guillot" value="0"><button type="button" data-cle="offre/g/plus" aria-label="Salaire de Guillot : plus">+</button></div><p><b>Nourri et logé</b><span class="doux">Il travaille contre un lit et ses repas</span></p></div><button class="lien-r" type="button" data-cle="offre/g/habituel">Mettre le salaire habituel : 5 pièces</button></div><div class="actions-r"><button class="principal" type="button" data-cle="engager/g">Engager Guillot</button></div></article></div></section><section><h2>Mes gens</h2>''')
    i = h.index('<p class="vide-r accueil-r">'); h = h[:i] + h[h.index('</p>', i) + 4:]
    papier = lambda k, nom, quand, qui: f'<li class="papier-r affiche"><b>{nom}</b><span>{quand}</span><span class="qui-r">{qui}</span><button class="oter-r" type="button" data-cle="oter/{k}" aria-label="Retirer l’avis : {nom}"><svg viewBox="0 0 24 24" aria-hidden="true" class="icone"><path d="M6 6l12 12M18 6L6 18"/></svg></button></li>'
    change('<p class="panneau-r rien">Aucun avis pour le moment.</p>', '<ul class="panneau-r">' + papier('a', 'Couper du bois', 'Chaque jour', 'Perrin') + papier('b', 'Tenir les champs', 'Une fois, à 2, en premier', 'Personne encore') + '</ul>')
    neufs = {'candidat/g': vers, 'offre/g/moins': None, 'offre/g/champ': None, 'offre/g/plus': [0, 'Une pièce de plus par jour.'], 'offre/g/habituel': [0, 'Cinq pièces par jour.'], 'engager/g': [0, 'Guillot travaille maintenant pour toi.'], 'payer/ouvrier-1': [0, 'Aubin est payé.'], 'oter/a': [0, 'L’avis sera retiré.'], 'oter/b': [0, 'L’avis sera retiré.']}
    e['liens'] = {str(i): l for i, b in enumerate(liste(h)) if (l := {**avant, **neufs}.get(cle(b, i)))}
    e['html'] = h
D['ecrans']['gens_varies'] = {**D['ecrans'][D['cles']['ecran/Gens']], 'nom': 'gens_varies'}; D['depart']['gens_varies'] = 'gens_varies'
equipe(D['ecrans']['gens_varies'], D['depart']['accueil'])
# Familles : au relevé, deux familles contentes. Un autre exemple, avec les phrases du jeu (`familles.ts`, `village.ts`) : une malheureuse, une qui veut venir, une maison laissée.
def voisins(e, vers):
    h = e['html']; n0 = len([b for b in re.findall(r'<(?:button|summary|input)\b[^>]*>', h[:h.index('<div class="cadre-r ">')]) if 'class="fluidite' not in b])
    vus = re.findall(r'class="portrait" data-m="([^"]+)"', h); autres = [m for x in D['ecrans'].values() if x['menu'].startswith('Royaume') for m in re.findall(r'class="portrait" data-m="([^"]+)" width="42"', x['html']) if m not in vus] or [m for x in D['ecrans'].values() for m in re.findall(r'class="portrait" data-m="([^"]+)"', x['html']) if m not in vus]
    autres = list(dict.fromkeys(autres))
    ligne = lambda m, nom, dit, cle: f'<div class="ligne-r"><img class="portrait" data-m="{m}" width="42" height="42" alt=""><p><b>Les {nom}</b><span class="doux">{dit}</span></p><button class="voir" type="button" data-cle="famille/{cle}" aria-label="Voir sur la carte : les {nom}">Voir</button></div>'
    h = h.replace('2 familles sur 8', '3 familles sur 8', 1)
    i = h.index('</div></section><section><h2>Qui voudrait venir'); maison = '<svg viewBox="0 0 24 24" aria-hidden="true" class="icone"><path d="M3.500 11.500L12 4l8.500 7.500M6 10v10h12V10M10 20v-5h4v5"/></svg>'
    h = h[:i] + ligne(autres[0], 'Caron', 'potier, pauvre, 3 âmes. Malheureux. Leur toit fuit.', 'c') + '</div></section><section><h2>Maisons laissées</h2><div class="cadre-r "><div class="ligne-r">' + maison + '<p><b>Celle des Petit, 140 pièces</b><span class="doux">Elle t’est proposée encore 6 jours. Ensuite, une autre famille pourra la prendre.</span></p><button class="voir" type="button" data-cle="laissee/p" aria-label="Voir sur la carte : la maison des Petit">Voir</button></div>' + h[i:]
    h = h.replace('<p class="vide-r">Une famille pourrait se présenter dans 8 jours environ.</p>', '<div class="cadre-r ">' + ligne(autres[1 % len(autres)], 'Morel', 'menuisier, modeste, 5 âmes. Ils attendent ta réponse : encore 3 jours.', 'm') + '</div>', 1)
    e['liens'] = {**{i: l for i, l in e['liens'].items() if int(i) < n0}, **{str(n0 + i): vers for i in range(5)}, str(n0 + 5): [0, 'Choisis un métier : une famille répondra dans quelques jours.']}
    e['html'] = h
D['ecrans']['familles_variees'] = {**D['ecrans'][D['cles']['ecran/Familles']], 'nom': 'familles_variees'}; D['depart']['familles_variees'] = 'familles_variees'
voisins(D['ecrans']['familles_variees'], D['depart']['accueil'])
# Aujourd'hui dans une grande ville : beaucoup de monde attend une réponse. Mêmes phrases que le jeu.
def ville(e):
    h = e['html']; i = h.index('<h2>À savoir</h2>'); j = h.index('</div></section>', i)
    icone = re.search(r'‹\d+›', h[h.index('Tu as un fils', i) - 40:])[0]; n = len([b for b in re.findall(r'<(?:button|summary|input)\b[^>]*>', h[:j]) if 'class="fluidite' not in b])
    noms = [('Caron', 'Colin', 4, 50), ('Morel', 'Aubin', 3, 38), ('Huet', 'Perrin', 5, 62), ('Petit', 'Colin', 2, 25), ('Lebel', 'Aubin', 4, 50), ('Vasseur', 'Perrin', 3, 38), ('Garnier', 'Colin', 6, 75), ('Roussel', 'Aubin', 2, 25), ('Marchand', 'Perrin', 4, 50)]
    plus = ''.join(f'<div class="ligne-r info">{icone}<p>Les {f} ont trop d’ouvrage. «&nbsp;Nous prêterais-tu {q} {d} jours&nbsp;? Nous te donnerions {p} pièces.&nbsp;»</p><button class="voir" type="button" data-cle="bras/{f}" aria-label="Répondre : les {f}">Répondre</button></div>' for f, q, d, p in noms)
    e['html'] = h[:j] + plus + h[j:]; vers = D['depart']['accueil']
    e['liens'] = {**{i: l for i, l in e['liens'].items() if int(i) < n}, **{str(n + i): vers for i in range(len(noms))}, **{str(int(i) + len(noms)): l for i, l in e['liens'].items() if int(i) >= n}}
D['ecrans']['auj_ville'] = {**D['ecrans'][D['depart']['av_auj']], 'nom': 'auj_ville'}; D['depart']['auj_ville'] = 'auj_ville'; ville(D['ecrans']['auj_ville'])
# Chasse : une bête trop chassée devient rare quelques jours
E_CH = D['ecrans'][D['depart']['av_chasse']]; E_CH['html'] = re.sub(r'(<b>Canards</b>.*?<span class="doux etat-gibier)">Il y en a, à 50 m<', r'\1 rare">Rare : 3 jours<', E_CH['html'], count=1, flags=re.S)
# Estime et Chronique : le relevé est tout neuf. Un exemple plus vieux, avec les phrases du jeu (`village.ts`, `estime.ts`, `chronique.ts`).
def remplacer(cle, nom, prs):
    e = D['ecrans'][nom] = {**D['ecrans'][D['cles'][cle]], 'nom': nom}; D['depart'][nom] = nom
    for a, b in prs:
        assert a in e['html'], (nom, a); e['html'] = e['html'].replace(a, b, 1)
OUI, NON = (f'<svg viewBox="0 0 24 24" aria-hidden="true" class="icone"><path d="{d}"/></svg>' for d in ('M5 12.500l4.500 4.500L19 7.500', 'M4 7l6 6 3.500-3.500L20 16M20 11.500V16h-4.500'))
cause = lambda i, t, n, q='': f'<div class="ligne-r">{i}<p>{t}' + (f'<span class="doux">{q}</span>' if q else '') + f'</p><b class="{"gagne-r" if n[0] == "+" else "manque-r"}">{n}</b></div>'
remplacer('ecran/Estime et réputation', 'estime_variee', [('+7 par saison</b></div></div></div>', '+7 par saison</b></div>' + cause(OUI, '2 lieux communs gratuits', '+3 par saison') + cause(OUI, 'Tu as nourri les Caron', '+4', 'il y a 6 jours') + '</div></div><div><h3 class="sous-titre-r">Ce qui la baisse</h3><div class="cadre-r ">' + cause(NON, 'Un lieu commun en panne', '−2 par saison') + '</div></div>'),
  ('Les familles viennent comme partout ailleurs.</p></div>', 'Les familles viennent plus vite\u00a0: 9 % de plus.</p></div><div class="ligne-r">' + OUI + '<p>Le marchand te fait de meilleurs prix\u00a0: 2 %.</p></div>')])
an = lambda n, l: ''.join(f'<div class="ligne-r"><b class="an-r">{f"An {n}" if not i else ""}</b><p>{t}</p></div>' for i, t in enumerate(l))
remplacer('ecran/Chronique', 'chronique_longue', [('<div class="cadre-r chronique-r">', '<div class="cadre-r chronique-r">' + an(3, ['Te voilà Artisan.', 'Naissance de Gautier.', 'Robin entre à ton service.']) + an(2, ['Naissance de Jean.', 'Te voilà Compagnon.', 'Naissance de Lise.', 'Les Caron s’installent\u00a0: potier.', 'Tu épouses Alix.']))])
D['ecrans']['gens_ville'] = {**D['ecrans']['gens_varies'], 'nom': 'gens_ville'}; D['depart']['gens_ville'] = 'gens_ville'
# Menu : la fenêtre de sauvegarde a sa propre page à comparer
for e in D['ecrans'].values():
    if 'aria-label="Copier ma partie"' in e['html'] and 'class="dialogue"' in e['html']: e['menu'] = 'Menu · Sauvegarder'
# « Une famille » ouvrait par erreur le menu de l'herbe : c'est la carte de la famille
cf = next(k for k, e in D['ecrans'].items() if e['menu'] == 'Carte d’une famille'); D['depart']['famille'] = cf; D['depart']['r_famille'] = D['depart'].get('r_famille', cf)
# La carte d'une rencontre : pas relevée ; refaite avec les lignes et les mots de carteRencontre.ts
def rencontre(k, v, humeur, mot, offrir, non):
    e = D['ecrans'][cf]; h = e['html']; i = h.index('<div class="carte-famille"'); im = re.search(r'<img class="portrait"[^>]*>', h[i:]).group(0)
    lig = lambda ic, t, b='': f'<div class="ligne-famille">{ic}<span>{t}</span><b>{b}</b></div>'
    b = lambda ic, t, n: f'<button class="action-meuble" type="button"{" disabled" if t in non else ""}>{ic}<span>{t}</span></button>'
    c = f'<div class="carte-rencontre" role="dialog" aria-label="Margot Caron"><div class="tete-crans"><p><b>Margot Caron</b></p><button class="fermer" type="button" aria-label="Fermer">‹22›</button></div><div class="corps-rencontre"><div class="ligne-famille">‹36›<span>{humeur}<span class="jauge-recolte"><i style="width: {v}%;"{"" if v >= 55 else ' class="gene"'}></i></span></span><b>{v} sur 100</b></div><p class="mot-famille">{mot}</p>' + lig(im, '24 ans', 'tisserande') + lig('‹11›', 'Fille des Caron') + lig('‹37›', 'Aime les fleurs') + f'<p class="mot-famille">{offrir}</p></div><div class="pied-rencontre">' + b('‹12›', 'Se promener', 0) + b('‹28›', 'Offrir', 0) + b('‹36›', 'Demander', 0) + '</div></div>'
    D['ecrans'][k] = {**e, 'nom': k, 'menu': 'Carte d’une rencontre', 'html': h[:i] + c, 'liens': {}}; D['depart'][k] = k
rencontre('renc', 48, 'Vous vous entendez bien', 'Promenez-vous&nbsp;: vous vous connaîtrez mieux.', 'Offrir&nbsp;: un cadeau à son goût.', ('Demander',))
rencontre('renc_sur', 74, 'Vous vous plaisez beaucoup', 'Tu peux demander Margot en mariage.', 'Offrir&nbsp;: un cadeau à son goût.', ())
rencontre('renc_attend', 58, 'Vous vous plaisez', 'Tu peux demander, mais c’est encore tôt&nbsp;: la réponse peut être non.', 'Ton dernier cadeau est tout frais&nbsp;: attends 2 jours.', ('Se promener', 'Offrir'))
for k in ('fam_veut', 'fam_mal', 'fam_vide'): D['ecrans'][k] = {**D['ecrans'][cf], 'nom': k}; D['depart'][k] = k
D['depart']['aide_m'], D['depart']['copie_m'] = (D['ecrans'][D['depart']['menu']]['liens'][i] for i in ('15', '14'))
# Le temps qu'il fait : le relevé tombe un jour de pluie simple. Un matin de printemps où il va geler, avec les phrases du jeu (`ciel.ts`).
gel = D['ecrans'][D['depart']['heure']]; ic = re.findall(r'<div class="jour-ciel">(‹\d+›)', gel['html']); nuage, clair = ic[0], ic[1]
D['ecrans']['heure_gel'] = {**gel, 'nom': 'heure_gel', 'html': gel['html'].replace('Automne, jour 10', 'Printemps, jour 4').replace('Pluie le matin, de 5 h à 14 h', 'Pluie l’après-midi, de 13 h à 18 h').replace('</div></div></section><button class="vie"', f'</div></div><p class="plus-ciel">{clair}<span>Il va geler cette nuit : les jeunes pousses craignent. Couvre-les de paille.</span></p><p class="plus-ciel">{nuage}<span>La terre colle : les sentiers ne font plus gagner de temps, les charrettes vont moins vite. Le gravier et les pavés restent bons.</span></p></section><button class="vie"', 1)}
assert 'plus-ciel' in D['ecrans']['heure_gel']['html'] and 'de 13 h' in D['ecrans']['heure_gel']['html']; D['depart']['heure_gel'] = 'heure_gel'
# Régler un lieu : sa propre page à comparer ; et un exemple où il manque du blé
for e in D['ecrans'].values():
    if 'entrepot-r' in e['html']: e['menu'] = 'Royaume · Quantités à garder'
gr = next(e for e in D['ecrans'].values() if e['nom'] == 'grenier › Quantités à garder › Garder ce qu’il y a aujourd’hui')
D['ecrans']['garder_ex'] = {**gr, 'nom': 'garder_ex', 'html': gr['html'].replace('41 sur 41 à garder', '41 sur 60 à garder').replace('left: 41%', 'left: 60%').replace('jauge-r garder-r', 'jauge-r garder-r gene', 1).replace('value="41"', 'value="60"').replace('2 quantités tenues', '1 quantité tenue sur 2').replace('C’est noté : ces quantités seront regarnies.', '')}
assert '41 sur 60' in D['ecrans']['garder_ex']['html']; D['depart']['garder_ex'] = 'garder_ex'
D['depart']['garder_vide'] = next(k for k, e in D['ecrans'].items() if e['nom'] == 'bucher › Quantités à garder')
D['depart']['lettre'] = next(k for k, e in D['ecrans'].items() if e['nom'] == 'royaume › Lire'); D['depart']['lettre_lue'] = next(k for k, e in D['ecrans'].items() if e['nom'] == 'royaume › Relire')
# Un rangement à cases : le relevé n'en a pas. Une aire de dépôt, avec le même dessin et les phrases du jeu (`entrepots.ts`).
def a_cases():
    im = {}
    for x in D['ecrans'].values():
        for m, n in re.findall(r'<img class="image-res" data-m="([^"]+)"[^>]*><span>([^<]+)', x['html']): im.setdefault(n, m)
        for m, n in re.findall(r'<img class="image-res" data-m="([^"]+)"[^>]*><div class="texte-r"><p><b>([^<]+)', x['html']): im.setdefault(n, m)
    e = next(e for e in D['ecrans'].values() if e['nom'] == 'bucher › Quantités à garder › Toutes les ressources'); h = e['html']
    def case(i, n, a, choisie):
        dessin = f'<img class="image-res" data-m="{im[n]}" data-nom="{n}" width="32" height="32" alt="">' if n else ''
        return f'<button class="case-r{" choisie-r" if choisie else ""}{"" if a else " vide-r"}" type="button" data-cle="entrepot/case/x/{i}" aria-label="Case {i + 1} : {n if choisie else "Libre"}, {a} sur 40" aria-expanded="false">{dessin}<span>{f"{a}/40" if n else "Libre"}</span></button>'
    l = [('Bois', 40, 1), ('Bois', 32, 1), ('Pierre', 40, 1), ('Pierre', 14, 1), ('Paille', 20, 0), ('Planches', 9, 1), ('Blé', 23, 0), ('', 0, 0), ('', 0, 0), ('', 0, 0)]
    s = '<section class="cases-r"><h3>Quoi dans chaque case ?</h3><div><div class="grille-cases">' + ''.join(case(i, *x) for i, x in enumerate(l)) + '</div></div><p class="doux note-r">Une case garde une seule sorte. Libre, elle prend la première chose qu’on y apporte, et la garde tant qu’il en reste. Les quantités, plus bas, disent combien en garder en tout : elles ne choisissent pas la case.</p></section>'
    h = h.replace('Bûcher : quantités à garder', 'Aire de dépôt : cases et quantités').replace('Voir sur la carte : Bûcher', 'Voir sur la carte : Aire de dépôt').replace('Place prise : 64 sur 40.', 'Place prise : 178 sur 400.').replace('<span class="jauge-r plein-r"><i style="width: 100%;">', '<span class="jauge-r"><i style="width: 44.5%;">').replace('<small>64</small>', '<small>72</small>')
    i = h.index('<section><h3>Que veux-tu garder ici'); n = len([b for b in re.findall(r'<(?:button|summary|input)\b[^>]*>', h[:i]) if 'class="fluidite' not in b])
    D['ecrans']['garder_cases'] = {**e, 'nom': 'garder_cases', 'menu': 'Royaume · Rangement à cases', 'html': h[:i] + s + h[i:], 'liens': {a: b for a, b in e['liens'].items() if int(a) < n}}; D['depart']['garder_cases'] = 'garder_cases'
a_cases()
# Le Menu de l'Atelier : le relevé vient d'un pays. Mêmes boutons que `menu.ts` quand on n'est pas sur la carte.
def menu_atelier():
    e = D['ecrans'][D['depart']['menu']]; h = e['html']; liste = lambda t: [b for b in re.findall(r'<(?:button|summary|input)\b[^>]*>', t) if 'class="fluidite' not in b]
    nom = lambda b: (re.search(r'aria-label="([^"]*)"', b) or [0, ''])[1]; vers = {nom(b): e['liens'].get(str(i)) for i, b in enumerate(liste(h)) if nom(b) in ('Aide', 'Sauvegarder ailleurs')}
    bi = lambda n, d: f'<button class="bi " type="button" aria-label="{n}"><svg viewBox="0 0 24 24" aria-hidden="true" class="icone"><path d="{d}"/></svg><span>{n}</span></button>'
    h = h.replace('<p class="calendrier">Automne, jour 10, année 1</p>', '<label><output class="lecture">9 h 00</output><input class="curseur" type="range" min="0" max="24" step="0.25" value="9" aria-label="Heure du jour"></label><div class="segments" role="group" aria-label="Vitesse du temps">' + ''.join(f'<button type="button" aria-pressed="{"true" if v == "Pause" else "false"}">{v}</button>' for v in ('Pause', '×1', '×2', '×3', '×5', '×10')) + '</div><p class="sous">En pause pendant la construction. Choisis une vitesse pour relancer le temps.</p>')
    h = h.replace('<div class="grille-menu">', '<div class="grille-menu">' + bi('Catalogue', 'M12 6.500C10 4.800 7 4.500 3.500 4.800v13.400c3.500-.3 6.500 0 8.500 1.800 2-1.800 5-2.100 8.500-1.800V4.800C17 4.500 14 4.800 12 6.500zM12 6.500V20') + bi('Nouveau terrain', 'M4 4h16v16H4zM12 8.500v7M8.500 12h7')).replace('Changer de pays', 'Mes pays')
    h = re.sub(r'<div class="reglage-ciel">.*?</div></div>', '', h, flags=re.S); h = re.sub(r'<details class="triche">.*?</details>', '', h, flags=re.S)
    ferme = [i for i, b in enumerate(liste(h)) if nom(b) == 'Fermer'][0]
    D['ecrans']['menu_atelier'] = {**e, 'nom': 'menu_atelier', 'menu': 'Menu · Atelier', 'html': h, 'liens': {**{a: b for a, b in e['liens'].items() if int(a) <= ferme}, **{str(i): vers[nom(b)] for i, b in enumerate(liste(h)) if vers.get(nom(b))}}}; D['depart']['menu_atelier'] = 'menu_atelier'
menu_atelier()
# Les dessins de l'Aide : quatre gestes, sur une page à part
def dessins():
    e = D['ecrans'][D['depart']['aide_m']]; h = e['html']; g = []
    for t in ('Tracer des murs', 'Élever des poules', 'Agir : tenir le doigt', 'Cultiver un champ'):
        i = h.index(f'<h2>{t}</h2>'); j = h.rindex('<div class="geste">', 0, i); g.append(re.sub(r'(<p>[^.]*\.).*?</p>', r'\1</p>', h[j:h.index('</p></div></div>', i) + 16], flags=re.S).replace('class="geste"', 'class="geste geste-m"'))
    i = h.index('<div class="si-doigt gestes">'); D['ecrans']['aide_dessins'] = {**e, 'nom': 'aide_dessins', 'menu': 'Aide · Dessins', 'html': (h[:i] + '<div class="essentiel-m aide-m dessins-m"><div class="cadre-r">' + ''.join(g) + '</div></div></div></div></div>').replace('Les gestes</h1>', 'Aide</h1>')}; D['depart']['aide_dessins'] = 'aide_dessins'
dessins()
# Le haut de l'écran : l'accueil, avec un message, sur une page à comparer
D['ecrans']['haut'] = {**D['ecrans'][D['depart']['accueil']], 'nom': 'haut', 'menu': 'Haut de l’écran'}; D['depart']['haut'] = 'haut'
# L'alerte grave, telle que le jeu l'affiche (vie.ts, barres.css) : la phrase entière, puis « Voir », ou un bouton quand un geste suffit
def grave(k, phrase, mot, a_faire=False, lettre=False):
    e = D['ecrans'][D['depart']['accueil']]; h = e['html']; i = h.index('<div class="messages-vie">'); j = h.index('</div>', i) + 6
    ic = '<svg viewBox="0 0 24 24" aria-hidden="true" class="icone"><path d="%s"></path></svg>'
    m = f'<div class="messages-vie grave-h"><button class="alerte-a{" faire-a" if a_faire else ""}" type="button">' + ic % 'M12 4L2.500 20h19zM12 10v4.500M12 17v.5' + f'<span>{phrase}</span><b>{mot}</b></button>' + ('<button class="lettre-a" type="button">' + ic % 'M3.500 6h17v12.500h-17zM3.500 7l8.500 6.500L20.500 7' + '<span>Une lettre t’attend</span></button>' if lettre else '') + '</div>'
    D['ecrans'][k] = {**e, 'nom': k, 'menu': 'Alerte grave', 'html': (h[:i] + m + h[j:]).replace('class="vie"', 'class="vie sans-mot-h"'), 'liens': {}}; D['depart'][k] = k
grave('grave', 'Colin est à bout de forces et travaille très lentement. La cause&nbsp;: la faim.', 'Voir')
grave('grave_feu', 'L’hiver arrive dans 2 jours et ta maison n’a pas de feu&nbsp;: pose un foyer.', 'Poser un foyer', a_faire=True)
grave('grave_tout', 'Il n’y a plus rien à manger.', 'Voir')
grave('grave_lettre', 'Les Caron partiront dans 2 jours&nbsp;: ils ont faim.', 'Voir', lettre=True)
# « Ce que je fais », avec des ordres : le jeu les dessine ainsi (carteFile.ts)
def file_ex():
    e = D['ecrans'][D['depart']['ch_file']]; h = e['html']
    def ligne(cle, rang, image, nom, detail='', part=0):
        outils = ''.join(f'<button class="outil-file action-meuble" type="button" data-rester="{d}"><span>{t}</span></button>' for t, d in ([('Voir', 'La carte va montrer l’endroit.')] + ([('Avant', 'Il le fera plus tôt.'), ('Après', 'Il le fera plus tard.'), ('D’abord', 'Avant tout le reste.'), ('Oublier', 'C’est oublié.')] if rang else [])))
        etat = f'<span class="etat-cran">{part} %</span><span class="jauge-recolte"><i style="width: {part}%;"></i></span>' if part else '<span class="etat-cran manque">Attend</span>' if detail else ''
        return f'<button class="ligne-file" type="button" data-pli="av-{cle}" aria-expanded="false" data-l="h-f-{cle}"><span class="rang-file">{rang}</span>{image}<b>{nom}</b>{etat}</button><div class="file-ouverte" id="pli-av-{cle}" hidden>' + (f'<p class="raison-file">{detail}</p>' if detail else '') + f'<div class="actions-meuble">{outils}</div></div>'
    img = lambda n: f'<img class="image-res" data-m="{n}" alt="">'
    i, j = h.index('<div class="maintenant-file">'), h.index('<button class="ligne-file case-file"')
    h = h[:i] + '<div class="maintenant-file" data-l="h-f-ici">' + img('hst11o15u1r30') + '<b>Couper un érable</b><span class="etat-cran">40 %</span><span class="jauge-recolte"><i style="width: 40%;"></i></span></div><h4>Ensuite</h4>' + ligne('ble', 1, img('151lz0emtoklc'), 'Semer : blé') + ligne('puits', 2, '‹174›', 'Creuser : puits', 'Il manque 2 lingots de fer.') + '<h4>Puis, de lui-même</h4>' + ligne('maison', '', '‹30›', 'Bâtir : maison', part=2) + h[j:]
    a = '<div class="pied-file actions-meuble">'; k = h.index('</div>', h.index(a)); h = h[:k] + '<button class="action-meuble" type="button" data-rester="Il oublie tous ses ordres.">‹22›<span>Tout arrêter</span></button>' + h[k:]
    D['ecrans']['file_ex'] = {**e, 'nom': 'file_ex', 'html': h, 'liens': {}}; D['depart']['file_ex'] = 'file_ex'
file_ex()
# Un chantier que l'on touche : son petit menu se choisit à part
for k in ('ch_maison', 'ch_puits'): D['ecrans'][D['depart'][k]]['menu'] = 'Un chantier'
# La même maison, rendue aux murs, avec de la paille qui manque
def ch_murs():
    e = D['ecrans'][D['depart']['ch_maison']]; d = D['ecrans'][e['liens']['13']]; r = D['ecrans'][D['cles']['ecran/Réserves']]['html']
    paille = re.findall(r'data-m="(\w+)"', r[:r.index('>Paille')])[-1]; img = lambda n, t: f'<img class="image-res" data-m="{n}" width="{t}" height="{t}" alt="">'
    def rem(s, a, b):
        assert s.count(a) == 1, (s.count(a), a); return s.replace(a, b)
    h = rem(e['html'], 'Étape 2/10', 'Étape 3/10'); i = h.index('<div class="materiaux-crans">'); j = h.index('</div>', i)
    h = h[:i] + f'<div class="materiaux-crans"><span class="attente" role="img" aria-label="Bois : 14/22, en route">{img("hst11o15u1r30", 16)}<b>14/22</b></span><span class="manque" role="img" aria-label="Paille : 5/12, il en manque 7">{img(paille, 16)}<b>5/12</b></span>' + h[j:]
    h = rem(h, '</span></div><p></p></div>', '</span></div><p>Il manque 7 bottes de paille.</p></div>').replace('class="suite-tete" style="height: 25px;"', 'class="suite-tete" style="height: 42px;"')
    x = d['html']; i = x.index('<div class="avance-fiche">'); j = x.index('<div class="info-fiche">', i); k = x.index('</div>', j) + 6
    x = x[:i] + '<div class="avance-fiche"><p><b>Étape 3 sur 10 : murs à mi-hauteur</b><span>45 %</span></p><span class="jauge-recolte"><i style="width: 45%;"></i></span></div>' + ''.join(f'<div class="info-fiche">{img(n, 24)}<span>{t}</span><b class="{c}">{q}</b></div>' for n, t, c, q in (('hst11o15u1r30', '22 bûches', 'attente', '14/22, en route'), (paille, '12 bottes de paille', 'manque', '5/12, il en manque 7'))) + x[k:]
    D['ecrans']['ch_murs_d'] = {**d, 'nom': 'ch_murs_d', 'html': x}; D['ecrans']['ch_murs'] = {**e, 'nom': 'ch_murs', 'html': h, 'liens': {**e['liens'], '13': 'ch_murs_d'}}; D['depart']['ch_murs'] = 'ch_murs'
ch_murs()
# Construire, à refaire en entier : l'entrée du mode, sur une page à comparer
D['ecrans']['construire_neuf'] = {**D['ecrans'][D['depart']['construire']], 'nom': 'construire_neuf', 'menu': 'Le mode Construire'}; D['depart']['construire_neuf'] = 'construire_neuf'
# Le catalogue : les modèles, les recettes et les images des ressources, tels que le jeu les a (on lit, sans rien changer)
def catalogue():
    ici = os.path.dirname(os.path.abspath(__file__)); src = lambda f: open(os.path.join(ici, '..', '..', 'src', 'donnees', f), encoding='utf-8').read()
    noms = dict(re.findall(r"^  (\w+): \{ nom: '([^']+)', unite", src('ressources.ts'), flags=re.M)); rec = {}
    for i, mat, j, m in re.findall(r"^  (\w+): \{ (?:par: '\w+', )?materiaux: \{ ?([^}]*?) ?\}, jours: ([\d.]+), metier: '(\w+)'", src('recettes.ts'), flags=re.M):
        rec.setdefault(i, [{noms[r]: float(n) for r, n in re.findall(r'(\w+): ([\d.]+)', mat) if r in noms}, float(j), m])
    images = {}; vide = '1sn6wkchh0saw'
    for e in D['ecrans'].values():
        for i, n in re.findall(r'<img[^>]*data-m="(\w+)"[^>]*><span[^>]*>([A-ZÉ][^<]{2,30})<', e['html']):
            if n in noms.values() and i != vide: images.setdefault(n, i)
    modeles = {}; dits = {}
    for e in D['ecrans'].values():
        i = e['html'].find('<div class="petit-menu large"')
        if i < 0: continue
        h = e['html'][i:]; t = re.search(r'aria-label="([^"]+)"', h).group(1); g = re.match(r'(.+), (\d+) (?:version|choix)', t)
        if g:
            l = [[c, n, im if im != vide else None, etat.replace('&nbsp;', ' '), 'manque' in cl] for c, im, n, cl, etat in re.findall(r'<button class="cran[^"]*" type="button" data-cle="(\w+)"[^>]*><img class="vignette" data-m="(\w+)"[^>]*><b>([^<]+)</b><span class="etat-cran ?(\w*)">([^<]*)</span>', h)]
            teintes = [[n, im] for n, im in re.findall(r'<button class="un-modele"[^>]*aria-label="([^"]+)"[^>]*><img class="vignette" data-m="(\w+)"', h)]
            if len(l) > len(modeles.get(g.group(1), {'l': []})['l']): modeles[g.group(1)] = {'l': l, 'teintes': teintes, 'de': (re.search(r'<div class="pied-menu"><span>([^<]+)', h) or [0, ''])[1]}
        elif 'À quoi il sert' in h:
            x = re.sub(r'\s+', ' ', re.sub(r'‹\d+›|<[^>]+>', ' ', h)).replace('&nbsp;', ' '); m = re.search(r'Ce qu’il change (.*?)(?: Compte dans| Pour le faire|$)', x)
            if m: dits[t] = m.group(1).strip()
    # Bâtir : les plans, et chaque matière avec son prix au mètre ou à la pièce (recettes.ts) ; les images sont celles des tiroirs du jeu
    prix = lambda t: {noms[r]: float(n) for r, n in re.findall(r'(\w+): ([\d.]+)', t)}
    def bati(nom, de, l):
        modeles[nom] = {'l': [], 'teintes': [], 'de': de}
        for i, n, im, etat, mal, p, j in l: modeles[nom]['l'].append([f'{nom}_{i}', n, im, etat, mal]); rec[f'{nom}_{i}'] = [prix(p), j, '']
    bati('Maison', 'Ma maison en pièces', [('pieces', 'Ma maison en pièces', '1t64hgbvh7xmb', 'Caravane : 1', False, '', '3 jours'), ('chaumiere', 'Chaumière, une pièce', 'g2jm0u1dck6lk', 'Possible', False, 'paille: 36, bois: 11, pierre: 2', '5 jours'), ('deux', 'Chaumière, deux pièces', 'bmnfu21vk7v62', 'Possible', False, 'paille: 90, bois: 59, pierre: 8', '9 jours'), ('artisan', 'Maison d’artisan en L', None, 'Possible', False, 'pierre: 258, tuiles: 106, bois: 74', '32 jours')])
    bati('Mur', 'Murs de bois', [('bois', 'Murs de bois', 'av9btz81y3dt', 'Caravane : 16 m', False, 'bois: 4, pierre: 1', '4 heures le mètre'), ('torchis', 'Torchis', '8cyteyvffo0', 'Possible', False, 'argile: 3, paille: 2, osier: 2, bois: 1', '3 heures le mètre'), ('colombages', 'Colombages', '1tjmcu01h6ye6s', 'Possible', False, 'bois: 5, argile: 2, paille: 1, osier: 1', '6 heures le mètre'), ('pierre', 'Pierre', '1aahk3d1ng560p', 'Maçon', True, 'pierre: 8, pierre_taillee: 2, chaux: 1', '8 heures le mètre')])
    bati('Sol', 'Plancher de bois', [('terre', 'Terre battue', '1ja1fc99npegv', 'Gratuit', False, '', '1 heure la case'), ('bois', 'Plancher de bois', 'uettsx1q5wthb', 'Caravane : 14 m²', False, 'planches: 4, clous: 0.5', '2 heures la case'), ('gravier', 'Gravier', '1objbdl1wjch03', 'Possible', False, 'pierre: 1', '2 heures la case'), ('pierre', 'Pierre', '1ow48jb1o16vmf', 'Maçon', True, 'pierre_taillee: 2.5, chaux: 0.5', '3 heures la case'), ('paves', 'Pavés de pierre', 'hw6sd4hihai0', 'Maçon', True, 'pierre_taillee: 2.5, sable: 2', '4 heures la case')])
    bati('Toit', 'Chaume', [('chaume', 'Chaume', 'd6hjo4r7adku', 'Caravane : 14 m²', False, 'paille: 6, bois: 0.5', '2 heures la case'), ('bardeaux', 'Bardeaux', '7epwxndtq99l', 'Caravane : 14 m²', False, 'planches: 4, clous: 0.5', '2 heures la case'), ('tuiles', 'Tuiles rouges', 'jlh88p1qrbh81', 'Tuiles', True, 'tuiles: 2, bois: 1, clous: 0.25', '3 heures la case'), ('lauzes', 'Pierre', '140cwpd8zvded', 'Possible', False, 'pierre: 5, bois: 2', '3 heures la case')])
    bati('Porte', 'Porte de planches', [('planches', 'Porte de planches', 'znenad1jxdx1l', 'Caravane : 1', False, 'bois: 4', '1 jour'), ('cloutee', 'Porte cloutée', 'ril8e51mvmc4b', 'Clous', True, 'planches: 6, clous: 2, fer: 1', '1 jour')])
    bati('Fenêtre', 'Baie à volet de bois', [('volet', 'Baie à volet de bois', 'xt9vm51yu1g53', 'Caravane : 1', False, 'bois: 2', '4 heures'), ('toile', 'Toile cirée', None, 'Tissu', True, 'bois: 2, tissu: 0.5, cire: 0.5', '5 heures'), ('croisillons', 'Fenêtre à croisillons', None, 'Menuisier', True, 'planches: 3, verre: 1', '1 jour')])
    D['catalogue'] = {'recettes': rec, 'images': images, 'modeles': modeles, 'dits': dits}
catalogue()
# Tout le catalogue du jeu (releve/catalogue.cjs), dans l'ordre des onglets d'aujourd'hui, sur une seule rangée
def tout():
    C = json.loads(lire('catalogue.json')); par = {r['id']: r['sortes'] for r in C['rubriques']}; res = []
    def sorte(nom, l):
        v = []
        for x in l:
            k = 'k-' + nom + '-' + x['id']; D['images'][k] = x['im']; v.append({c: x[c] for c in ('id', 'nom', 'niveau', 'vu', 'etat', 'mal', 'prix', 'jours', 'par', 'sert')} | {'im': k})
        return {'nom': nom, 'l': v}
    une = lambda r, *noms: [sorte(s['nom'], s['versions']) for s in par[r] if not noms or s['nom'] in noms]
    sauf = lambda r, *noms: [sorte(s['nom'], s['versions']) for s in par[r] if s['nom'] not in noms]
    fond = lambda nom, r, *noms: sorte(nom, sorted([x for s in par[r] if not noms or s['nom'] in noms for x in s['versions']], key=lambda x: (not x['vu'], x['niveau'])))
    m = D['catalogue']; plans = []
    for (i, n, im, etat, mal), niveau in zip(m['modeles']['Maison']['l'], (1, 5, 9, 12)): plans.append({'id': i, 'nom': n, 'niveau': niveau, 'vu': True, 'etat': etat, 'mal': mal, 'prix': m['recettes'][i][0], 'jours': m['recettes'][i][1], 'par': '', 'sert': 'Une maison toute tracée : tu la poses, et tu changes ce que tu veux ensuite.', 'im': im})
    img = {x['nom']: x['im'] for x in C['plans']}; D['images']['k-artisan'] = img['Maison d’artisan en L']; D['images']['k-tour'] = img['Petite tour octogonale']; plans[3]['im'] = 'k-artisan'
    plans.append({**plans[3], 'id': 'tour', 'nom': 'Petite tour octogonale', 'niveau': 20, 'vu': False, 'im': 'k-tour', 'prix': {}, 'jours': ''})
    m_ble = '1jd5aah1hxiagl'; ateliers = ('Fours', 'Meule à affûter', 'Marbrerie', 'Charrois')
    D['tout'] = [['Maison', [{'nom': 'Maison', 'l': plans}, fond('Mur', 'murs'), fond('Sol', 'sols'), fond('Toit', 'toits'), fond('Porte', 'portes', 'Porte'), fond('Fenêtre', 'fenetres'), fond('Portillon', 'portes', 'Portillon')]],
      ['Dormir', une('dormir')], ['Manger', une('manger')], ['Ranger', une('ranger')], ['Cuisiner', une('cuisiner')], ['Travailler', une('travailler')], ['Décorer', une('decorer')],
      ['Abris', une('abris')], ['Ateliers', une('village', *ateliers) + une('champs', 'Tannerie', 'Moulin')], ['Champs', sauf('champs', 'Tannerie', 'Moulin')], ['Arbres', une('arbres')], ['Fleurs', une('vegetation')], ['Clôtures', une('clotures')], ['Village', sauf('village', *ateliers)]]
    # Terrain : les outils du jeu, avec leurs images (releve/terrain.cjs) ; et Champ, avec ses cultures
    for k, v in json.loads(lire('terrain.json')).items(): D['images']['t-' + k] = v
    outil = lambda nom, *l: {'nom': nom, 'l': [{'id': im, 'nom': n, 'niveau': 1, 'vu': True, 'etat': etat, 'mal': etat == 'Maçon', 'prix': prix, 'jours': jours, 'par': '', 'sert': sert, 'im': 't-' + im} for im, n, etat, prix, jours, sert in l]}
    un = lambda nom, im, jours, sert, etat='Possible': outil(nom, (im, nom, etat, {}, jours, sert))
    D['tout'].append(['Terrain', [un('Défricher', 'defricher', 'Selon les arbres', 'Coupe les arbres et les buissons d’un endroit, pour y bâtir ou y semer.'), un('Creuser', 'creuser', '3 heures la case', 'Un fossé, un bassin, une rivière : reliée à l’eau, la terre creusée se remplit.'), un('Combler', 'combler', '2 heures la case', 'Remet de la terre dans un creux, ou sur l’eau.'),
      outil('Pont', ('pont_bois', 'Pont de bois', 'Possible', {'Bois': 6, 'Planches': 6, 'Clous': 1}, '9 heures le mètre, sur 2 m de large', 'Passe au-dessus de l’eau.'), ('pont_pierre', 'Pont de pierre', 'Maçon', {'Pierre': 24, 'Pierre taillée': 6, 'Chaux': 4}, '27 heures le mètre, sur 2 m de large', 'Passe au-dessus de l’eau, et dure plus longtemps.')),
      un('Mine', 'mine', 'Selon la profondeur', 'Une entrée dans la roche, pour chercher le minerai.'), un('Carrière', 'carriere', 'Selon la taille', 'De la pierre, prise à ciel ouvert.'), un('Demeure creusée', 'demeure', 'Selon la taille', 'Une maison dans la roche.')]])
    # Zones, juste après Maison : la zone commune, seule
    D['tout'].insert(1, ['Zones', [outil('Mon terrain', ('agrandir', 'Agrandir', 'Possible', {}, 'Des pièces, selon la taille', 'Achète la terre à côté de la tienne.'), ('rendre', 'Rendre', 'Possible', {}, 'Tout de suite', 'Rend de la terre dont tu ne veux plus.')), un('Zone commune', 'commune', 'Tout de suite', 'Un endroit pour toutes les familles : un puits, un four.')]])
    s = D['ecrans']['e11b170f31']['html']; cult = []
    for i, v, m in re.findall(r'data-cran="semer-(\w+)" aria-label="([^"]+)"[^>]*>(?:<img[^>]*data-m="(\w+)")?', s):
        n, dit = v.replace('&nbsp;', ' ').split(' : ', 1); im = 't-foin' if i == 'pre' else m if m and m != '1sn6wkchh0saw' else m_ble
        cult.append({'id': i, 'nom': 'Pré à foin' if i == 'pre' else n, 'niveau': 1, 'vu': True, 'etat': 'Tisserand' if i == 'lin' else 'Possible', 'mal': i == 'lin', 'prix': {}, 'jours': 'Selon la taille', 'par': '', 'sert': dit, 'im': im})
    champs = next(l for n, l in D['tout'] if n == 'Champs'); champs.insert(0, {'nom': 'Champ', 'l': cult})
    print('Construire :', sum(len(l) for _, l in D['tout']), 'choses,', sum(len(s['l']) for _, l in D['tout'] for s in l), 'modèles ;', ', '.join(f'{n} {len(l)}' for n, l in D['tout']))
tout()
# Les questions en attente : la page de départ, une fois par question
QUESTIONS = json.loads(lire('decisions.json')).get('questions', [])
for q in QUESTIONS:
    b = D['ecrans'][D['depart'].get(q['page'], q['page'])]; D['ecrans']['q-' + q['id']] = {**b, 'nom': 'q-' + q['id'], 'menu': 'Question · ' + q['id'], 'base': b['menu']}; D['depart']['q-' + q['id']] = 'q-' + q['id']
NOUVEAUX = {'Gens': 'Mes gens', 'Familles': 'Voisins', 'Échelle': 'Niveaux', 'Estime et réputation': 'Réputation', 'Logements': 'Maisons'}
SOMMAIRE = [
  *([['Questions en attente', [['q-' + q['id'], f"{i + 1}. {q['nom']}"] for i, q in enumerate(QUESTIONS)]]] if QUESTIONS else []),
  ['La carte', [['haut', 'Le haut de l’écran'], ['grave', 'Une alerte grave'], ['grave_feu', 'Une alerte grave : le feu'], ['grave_lettre', 'Une alerte grave et une lettre'], ['grave_tout', 'Toutes les alertes graves'], ['accueil', 'Regarder'], ['agir', 'Agir'], ['heure', 'Le temps qu’il fait'], ['heure_gel', 'Le temps : il va geler'], ['file_ex', 'Ce que je fais'], ['vie', 'Ce que je fais : rien à faire'], [K.get('ecran/Réserves'), 'Les ressources']]],
  ['Petit menu d’une chose', [['arbre', 'Un arbre'], ['champ', 'Un champ'], ['tas', 'Un tas à terre'], ['maison', 'Ta maison'], ['bucher', 'Un bûcher (entrepôt)'], ['grenier', 'Un grenier (entrepôt)'], ['puits', 'Un puits'], ['babillard', 'Le babillard'], ['poules', 'Un enclos et ses poules'], ['enclos', 'Ta caravane'], ['ouvrier', 'Un ouvrier'], ['famille', 'Une famille'], ['fam_veut', 'Une famille qui veut venir'], ['fam_mal', 'Une famille malheureuse'], ['fam_vide', 'Une maison laissée'], ['renc', 'Une rencontre'], ['renc_sur', 'Une rencontre : le grand jour'], ['renc_attend', 'Une rencontre : il faut attendre'], ['herbe', 'L’herbe']]],
  ['Un chantier en cours', [['ch_murs', 'Une maison, de la paille manque'], ['ch_maison', 'Une maison qui commence'], ['ch_puits', 'Un puits, il manque du fer'], ['ch_construire', 'Le chantier, dans Construire'], ['ch_file', 'Ce que je fais, pendant le chantier']]],
  ['Construire', [['construire_neuf', 'Construire, au complet'], ['batir', 'Bâtir'], ['meubler', 'Meubler'], ['jardin', 'Jardin'], ['terrain', 'Terrain'], ['c_maison', 'Une maison choisie'], ['c_mur', 'Un mur choisi'], ['c_porte', 'Une porte choisie'], ['m_coffre', 'Un meuble choisi'], ['j_bucher', 'Une chose du jardin choisie'], ['j_cloture', 'Une clôture choisie']]],
  ['Royaume', [['royaume', 'Aujourd’hui'], ['lettre', 'Une lettre avec un cadeau'], ['lettre_lue', 'Une lettre à relire'], ['garder_ex', 'Quantités à garder : le grenier'], ['garder_vide', 'Quantités à garder : rien de réglé'], ['garder_cases', 'Un rangement à cases'], ['biens', 'Domaine (en entrant)']] + [[k, NOUVEAUX.get(c.split('/')[1], c.split('/')[1])] for c, k in K.items() if c != 'ecran/Aujourd’hui']],
  ['Royaume, partie plus avancée', [['gens_varies', 'Mes gens (salaires, avis, un nouveau)'], ['gens_ville', 'Mes gens, une grande ville'], ['familles_variees', 'Voisins (une malheureuse, une qui vient)'], ['estime_variee', 'Réputation'], ['chronique_longue', 'Chronique (trois ans)'], ['av_auj', 'Aujourd’hui'], ['auj_ville', 'Aujourd’hui (grande ville)'], ['av_rang', 'Mon rang (triche utilisée)'], ['av_chronique', 'Chronique'], ['av_gens', 'Mes gens'], ['av_mienne', 'Ma famille : conjoint et quatre enfants'], ['av_biens', 'Domaine (en entrant)'], ['av_reserves', 'Réserves (une quantité réglée)'], ['av_outils', 'Outils (un usé, un manque)'], ['av_betes', 'Bêtes (deux enclos, des soucis)'], ['av_chasse', 'Chasse (équipé)'], ['av_maisons', 'Maisons (un village, des soucis)'], ['av_prets', 'Prêts (une dette en cours)']]],
  ['Menu', [['menu', 'Le Menu'], ['aide_m', 'Aide'], ['copie_m', 'Sauvegarder'], ['menu_atelier', 'Le Menu de l’Atelier'], ['aide_dessins', 'Les dessins de l’Aide']]],
]
D['sommaire'] = [[g, [x for x in l if x[0] in D['depart'] or x[0] in D['ecrans']]] for g, l in SOMMAIRE]
D['carnet'] = json.loads(lire('decisions.json'))
sur = lambda t: t.replace('</', '<\\/')
page = lire('gabarit.html')
for a, b in (('/*DONNEES*/', sur(json.dumps(D, ensure_ascii=False, separators=(',', ':')))), ('/*CSS*/', re.sub(r'(?<![\w.-])canvas(?=[\s,{.):>])', 'img', lire('jeu.css')) + lire('ecran.css')), ('/*JS*/', lire('variantes.js') + lire('ecran.js'))): page = page.replace(a, b, 1)
open(ICI + '/../menus.html', 'w', encoding='utf-8').write(page)
print('menus.html', round(len(page.encode()) / 1e6, 2), 'Mo')
