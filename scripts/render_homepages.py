"""Build the four static homepage translations from the English homepage."""
import argparse
from functools import lru_cache
from html import escape
import json
import re
from urllib.parse import urljoin, urlsplit

from bs4 import BeautifulSoup, Comment

from event_facts import SITE
from generation_support import GenerationError, read_page, run_generator, verify_outputs, write_outputs
import render_home_nations as nations
from site_files import HOMEPAGES, ROOT, page_url_path
from sync_social_meta import CardBuild, process as social_metadata

NAMES = {'en': 'English', 'de': 'Deutsch', 'es': 'Español', 'it': 'Italiano', 'fr': 'Français'}
MENU = re.compile(r'<!-- home-languages:start -->.*?<!-- home-languages:end -->', re.S)
COMMUNITY = re.compile(re.escape(nations.START) + '.*?' + re.escape(nations.END), re.S)
TEXT_ATTRIBUTES = ('alt', 'aria-label', 'title', 'placeholder', 'data-chapter', 'data-error',
                   'data-processing', 'data-days-left', 'data-tomorrow', 'data-last-day',
                   'data-last-hour', 'data-expired-message', 'data-expired-description')


def language_menu(lang, label):
    def name(code):
        return f'{code.upper()} · {NAMES[code]}'
    options = []
    for code, file in HOMEPAGES.items():
        current = ' aria-current="page"' if code == lang else ''
        options.append(f'<li><a href="{page_url_path(file)}" lang="{code}" hreflang="{code}"{current}>{name(code)}</a></li>')
    return ('<!-- home-languages:start --><details class="home-languages"><summary>'
            f'<span class="sr-only">{escape(label)} · </span><span><span class="language-code">{lang.upper()} · </span>{NAMES[lang]}</span></summary>\n'
            '<ul>\n' + '\n'.join(options) + '\n</ul></details><!-- home-languages:end -->')


def translate(text, lang, catalog, context=''):
    key = context + ' '.join(text.split())
    if key in catalog['messages']:
        try:
            translation = catalog['messages'][key][lang]
        except KeyError:
            raise GenerationError(f'{lang}: missing translation for {key!r}') from None
        if not translation.strip():
            raise GenerationError(f'{lang}: empty translation for {key!r}')
        before = text[:len(text) - len(text.lstrip())]
        after = text[len(text.rstrip()):]
        return before + translation + after
    if key in catalog['shared'] or not any(c.isalpha() for c in key):
        return text
    raise GenerationError(f'{lang}: add a homepage translation for {key!r}')


@lru_cache(maxsize=None)
def translated_destinations(path):
    """Get the published slugs from the destination's own language links."""
    filename = path.lstrip('/')
    page = ROOT / (filename + 'index.html' if path.endswith('/') else filename + '.html')
    soup = read_page(page)
    return {link['hreflang']: urlsplit(link['href']).path
            for link in soup.select('head link[rel="alternate"][hreflang][href]')}


def localize_graph(node, lang, tr):
    if isinstance(node, list):
        for item in node:
            localize_graph(item, lang, tr)
    elif isinstance(node, dict):
        local_home = SITE + page_url_path(HOMEPAGES[lang])
        for key, value in node.items():
            if key in ('description', 'keywords', 'jobTitle', 'audienceType', 'text'):
                node[key] = tr(value)
            elif key == 'name' and node.get('@type') in ('WebPage', 'Offer', 'Question'):
                node[key] = tr(value)
            elif key == '@id' and value in (SITE + '/#faq', SITE + '/#webpage'):
                node[key] = local_home + '#' + value.split('#')[1]
            elif key == 'url' and node.get('@type') == 'WebPage':
                node[key] = local_home
            elif key == 'inLanguage' and node.get('@type') in ('WebPage', 'FAQPage'):
                node[key] = lang
            elif isinstance(value, (list, dict)):
                localize_graph(value, lang, tr)


def render(template, styles, roster, catalog, lang, cards):
    def tr(text, context=''):
        return translate(text, lang, catalog, context)

    page = HOMEPAGES[lang]
    soup = BeautifulSoup(template, 'html.parser')
    soup.html['lang'] = lang
    soup.title.string = tr(soup.title.get_text())
    for meta in soup.head.select('meta[name="description"], meta[name="keywords"]'):
        meta['content'] = tr(meta['content'])
    soup.select_one('link[rel="canonical"]')['href'] = SITE + page_url_path(page)
    feed = soup.select_one('link[type="application/rss+xml"]')
    feed['title'] = tr(feed['title'])
    if (ROOT / lang / 'feed.xml').is_file():
        feed['href'] = f'/{lang}/feed.xml'
    graph = soup.select_one('script[type="application/ld+json"]')
    nodes = json.loads(graph.string)
    localize_graph(nodes, lang, tr)
    graph.string = '\n' + json.dumps(nodes, indent=2, ensure_ascii=False) + '\n  '

    for text in soup.body.find_all(string=True):
        if isinstance(text, Comment) or text.parent.name in ('script', 'style') or not text.strip():
            continue
        context = 'ticket heading: ' if text.parent.get('id') == 'learning-masterclass-title' else ''
        if text.parent.name == 'time' and text.parent.parent.get('id') == 'edition-facts':
            context = 'date: '
        text.replace_with(tr(str(text), context))
    # English places the euro sign before the price. All four translations place it after.
    currency = soup.select_one('.premiere-price-now .premiere-currency')
    if currency is not None:
        currency.parent.append(currency.extract())
        currency.insert_before('\u00a0')
    for tag in soup.body.find_all(True):
        for attr in TEXT_ATTRIBUTES:
            if tag.get(attr):
                tag[attr] = tr(tag[attr])
    for anchor in soup.body.select('a[href]'):
        href = anchor['href']
        target = urlsplit(urljoin(SITE + '/', href))
        if href.startswith('#') or target.netloc != urlsplit(SITE).netloc:
            continue
        destinations = translated_destinations(target.path)
        selected = lang if lang in destinations else 'en'
        anchor['href'] = target._replace(scheme='', netloc='', path=destinations[selected]).geturl()
        if selected != lang:
            anchor['hreflang'] = selected
    form = soup.select_one('#reminder-form')
    source = f'Home - {lang.upper()}'
    form['data-analytics-source'] = source
    field = form.select_one('input[name="source"]')
    field['value'] = field['value'].replace('Home - EN', source, 1)
    html = soup.decode().replace('<!--homepage styles-->', styles)
    html = html.replace('<!--language menu-->', language_menu(lang, tr('Choose a language')))
    html = html.replace('<!--community figures-->', nations.render(roster, lang))
    return social_metadata(page, cards, html) or html


def main(check=False):
    source = (ROOT / HOMEPAGES['en']).read_text()
    roster = json.loads((ROOT / 'data/community-2026.json').read_text())
    catalog = json.loads((ROOT / 'data/homepage-translations.json').read_text())
    if len(COMMUNITY.findall(source)) != 1 or len(MENU.findall(source)) != 1:
        raise GenerationError('index.html needs one community section and one language selector')
    english = COMMUNITY.sub(lambda _: nations.render(roster, 'en'), source)
    english = MENU.sub(lambda _: language_menu('en', 'Choose a language'), english)
    # Keep the existing critical-CSS generator's exact stylesheet and fallback markup.
    start = english.index('<link rel="stylesheet"')
    end = english.rindex('</style>', start, english.index('</head>')) + len('</style>')
    styles = english[start:end]
    template = english[:start] + '<!--homepage styles-->' + english[end:]
    template = MENU.sub('<!--language menu-->', COMMUNITY.sub('<!--community figures-->', template))
    outputs = {ROOT / HOMEPAGES['en']: english}
    with CardBuild(ROOT) as cards:
        for lang, page in HOMEPAGES.items():
            if lang != 'en':
                outputs[ROOT / page] = render(template, styles, roster, catalog, lang, cards)
    if check:
        verify_outputs(outputs)
    else:
        for path in outputs:
            path.parent.mkdir(exist_ok=True)
        write_outputs(outputs)
    print('Five homepage versions verified.' if check else 'Five homepage versions synchronized.')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    raise SystemExit(run_generator(lambda: main(args.check)))
