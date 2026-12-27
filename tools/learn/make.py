#!/usr/bin/env python3
"""Lesson pages for TR / EN / NO from tools/learn/lessons.py (new lessons) plus the old ones already in <lang>/learn/.
Writes the new pages, refreshes every TR/EN/NO lesson's "More lessons" list, points each "Try it" button at the
lesson's convention (?prac=), updates the lesson list on <lang>/index.html, sitemap.xml and llms.txt.
Run from the repo root: python3 tools/learn/make.py"""
import os, re, sys, html
sys.path.insert(0, os.path.dirname(__file__)); from lessons import L
B = 'https://servetsvm.github.io/bridge/'
LANGS = ['tr', 'en', 'no']
HREF = {'tr': 'tr', 'en': 'en', 'no': 'nb'}
NAME = {'tr': 'Türkçe', 'en': 'English', 'no': 'Norsk'}
UI = {'tr': dict(crumb='Briç öğren', more='Diğer dersler', langs='Bu ders diğer dillerde:', cta='Hemen dene: robotlara karşı ücretsiz oyna', go='▶ Hemen oyna', ctac='Kulübün için ücretsiz turnuva programı', goc='▶ Kulüp programına bak'),
      'en': dict(crumb='Learn bridge', more='More lessons', langs='This lesson in other languages:', cta='Try it now: play free against the robots', go='▶ Play now', ctac='Free tournament software for your club', goc='▶ See the club program'),
      'no': dict(crumb='Lær bridge', more='Flere leksjoner', langs='Denne leksjonen på andre språk:', cta='Prøv nå: spill gratis mot robotene', go='▶ Spill nå', ctac='Gratis turneringsprogram for klubben din', goc='▶ Se klubbprogrammet')}
OLD = ['how-to-play', 'scoring', 'stayman', 'transfers', 'rkcb', 'puppet-stayman', 'jacoby-2nt', 'michaels', 'bergen-raises']
OLDPRAC = {'stayman': 'stayman', 'transfers': 'jtr', 'rkcb': 'rkc', 'puppet-stayman': 'puppet', 'jacoby-2nt': 'j2nt', 'michaels': 'michaels', 'bergen-raises': 'bergen'}
TODAY = '2026-12-27'
red = lambda s: re.sub(r'(?<!class="r">)([♥♦])', r'<span class="r">\1</span>', s)

def nocards(s):   # Norwegian lessons write hands with the same letters as the app (A K Q J)
    return re.sub(r'([♠♥♦♣])([AKQJEDT0-9]+)', lambda m: m.group(1) + m.group(2).replace('E', 'A').replace('D', 'Q'), s)

def page(lang, slug, t, d, body, cta, others):
    u = UI[lang]; url = f'{B}{lang}/learn/{slug}.html'; img = f'{B}icons/og-{lang}.png'
    alt = ''.join(f'<link rel="alternate" hreflang="{HREF[l]}" href="{B}{l}/learn/{slug}.html">\n' for l in LANGS)
    ld = '{"@context":"https://schema.org","@type":"Article","headline":%s,"description":%s,"inLanguage":"%s","image":"%s","datePublished":"%s","dateModified":"%s","author":{"@type":"Organization","name":"BridgePlay","url":"%s"},"publisher":{"@type":"Organization","name":"BridgePlay","logo":{"@type":"ImageObject","url":"%sicons/icon-512.png"}},"mainEntityOfPage":"%s"}' % (js(t), js(d), lang, img, TODAY, TODAY, B, B, url)
    bc = '{"@context":"https://schema.org","@type":"BreadcrumbList","itemListElement":[{"@type":"ListItem","position":1,"name":"BridgePlay","item":"%s%s/"},{"@type":"ListItem","position":2,"name":%s,"item":"%s"}]}' % (B, lang, js(t), url)
    langs = ''.join(f'<a href="../../{l}/learn/{slug}.html" hreflang="{HREF[l]}">{NAME[l]}</a>' for l in LANGS if l != lang)
    tpl = open('tr/learn/stayman.html', encoding='utf-8').read()
    style = re.search(r'<style>.*?</style>', tpl, re.S).group(0)
    e = html.escape
    return f'''<!doctype html>
<html lang="{lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>{e(t)} · BridgePlay</title>
<meta name="description" content="{e(d)}">
<link rel="canonical" href="{url}">
{alt}<link rel="alternate" hreflang="x-default" href="{B}en/learn/{slug}.html">
<meta property="og:type" content="article">
<meta property="og:site_name" content="BridgePlay">
<meta property="og:url" content="{url}">
<meta property="og:title" content="{e(t)}">
<meta property="og:description" content="{e(d)}">
<meta property="og:image" content="{img}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#0c1a14">
<link rel="icon" href="../../icons/icon-192.png">
<script type="application/ld+json">{ld}</script>
<script type="application/ld+json">{bc}</script>
{style}
</head>
<body>
<header><a href="../">♠<span style="color:#ff6b6b">♥♦</span>♣ BridgePlay</a></header>
<main>
<nav class="crumb"><a href="../">BridgePlay</a> › {u["crumb"]}</nav>
<h1>{red(e(t))}</h1>
<p class="lead">{red(e(d))}</p>
{body}
{cta}
{others}
<nav class="langs"><span>{u["langs"]}</span>{langs}</nav>
</main>
</body>
</html>
'''
def js(s): import json; return json.dumps(s, ensure_ascii=False)

def cta(lang, prac):
    u = UI[lang]
    if prac == 'club': return f'<div class="cta"><p>{u["ctac"]}</p><a href="../club.html">{u["goc"]}</a></div>'
    q = f'?lang={lang}' + (f'&amp;prac={prac}' if prac else '')
    return f'<div class="cta"><p>{u["cta"]}</p><a href="../../{q}">{u["go"]}</a></div>'

def main():
    os.chdir(os.path.join(os.path.dirname(__file__), '..', '..'))
    for lang in LANGS:
        titles = {}
        for s in OLD:
            h = open(f'{lang}/learn/{s}.html', encoding='utf-8').read()
            titles[s] = re.search(r'<h1>(.*?)</h1>', h).group(1)
        for x in L: titles[x['slug']] = red(html.escape(x[lang]['t']))
        order = OLD + [x['slug'] for x in L]
        more = lambda me: f'<div class="more"><h2>{UI[lang]["more"]}</h2><ul>' + ''.join(f'<li><a href="{s}.html">{titles[s]}</a></li>' for s in order if s != me) + '</ul></div>'
        for x in L:
            c = x[lang]; body = ''.join(f'<h2>{red(html.escape(h))}</h2>\n{red(nocards(b) if lang == "no" else b)}\n' for h, b in c['s'])
            open(f'{lang}/learn/{x["slug"]}.html', 'w', encoding='utf-8').write(page(lang, x['slug'], c['t'], c['d'], body.rstrip(), cta(lang, x['prac'] or 'club'), more(x['slug'])))
        for s in OLD:   # old pages: the new list, and the "Try it" button practises the lesson's convention
            p = f'{lang}/learn/{s}.html'; h = open(p, encoding='utf-8').read()
            h = re.sub(r'<div class="more">.*?</ul></div>', lambda m: more(s), h, flags=re.S)
            h = re.sub(r'<div class="cta">.*?</div>', lambda m: cta(lang, OLDPRAC.get(s)), h, count=1, flags=re.S)
            open(p, 'w', encoding='utf-8').write(h)
        p = f'{lang}/index.html'; h = open(p, encoding='utf-8').read()
        h = re.sub(r'(<!--learn--><section class="learn"><h2>[^<]*</h2><ul>).*?(</ul></section><!--/learn-->)', lambda m: m.group(1) + ''.join(f'<li><a href="learn/{s}.html">{titles[s]}</a></li>' for s in order) + m.group(2), h, flags=re.S)
        open(p, 'w', encoding='utf-8').write(h)
    # sitemap: the new pages after the last lesson line
    sm = open('sitemap.xml', encoding='utf-8').read(); add = ''
    for x in L:
        for lang in LANGS:
            u = f'{B}{lang}/learn/{x["slug"]}.html'
            if u not in sm: add += f'  <url><loc>{u}</loc><lastmod>{TODAY}</lastmod><changefreq>monthly</changefreq><priority>0.7</priority></url>\n'
    if add: sm = sm.replace('</urlset>', add + '</urlset>'); open('sitemap.xml', 'w', encoding='utf-8').write(sm)
    ll = open('llms.txt', encoding='utf-8').read(); add = ''
    for x in L:
        u = f'{B}en/learn/{x["slug"]}.html'
        if u not in ll: add += f'- [{x["en"]["t"]}]({u})\n'
    if add:
        i = ll.index('- [RKCB]'); j = ll.index('\n', i) + 1; ll = ll[:j] + add + ll[j:]; open('llms.txt', 'w', encoding='utf-8').write(ll)
    print('ok', len(L), 'lessons')
main()
