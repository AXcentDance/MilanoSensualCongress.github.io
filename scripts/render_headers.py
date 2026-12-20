"""Reuse each homepage's navigation on its public pages, without rewriting page content."""
import argparse
from copy import deepcopy
from functools import lru_cache
import re
from urllib.parse import urlsplit

from bs4 import BeautifulSoup
from generation_support import GenerationError, read_page, run_generator, write_outputs
from site_files import HOMEPAGES, LOCALES, NONINDEXED_PAGES, ROOT, page_language, page_url_path, site_pages

NAV = re.compile(r'<nav\b[^>]*class="[^"]*\b(?:e27-nav|glass-nav)\b[^"]*"[^>]*>.*?</nav>', re.S)
STYLE = '<style data-inline="css/booking-header.css">'


@lru_cache(maxsize=None)
def homepage(language):
    return read_page(ROOT / HOMEPAGES[language])


def page_header(page, soup):
    language = page_language(page)
    nav = deepcopy(homepage(language).select_one('nav.e27-nav'))
    if not nav or not nav.select_one('.home-languages'):
        raise GenerationError(f'{language}: missing homepage booking header')
    for link in nav.select('.e27-brand, .e27-visit-links a'):
        link.attrs.pop('aria-current', None)
        if link['href'] == page_url_path(page):
            link['aria-current'] = 'page'

    # Keep only real equivalents. Standalone utilities without translations offer the language homepages.
    paths = {a['hreflang']: urlsplit(a['href']).path
             for a in soup.select('head link[rel="alternate"][hreflang][href]')}
    if not paths and page in NONINDEXED_PAGES:
        return nav
    for link in nav.select('.home-languages a'):
        code = link['hreflang']
        if code in paths:
            link['href'] = paths[code]
        else:
            item = link.parent
            if isinstance(item.next_sibling, str) and not item.next_sibling.strip():
                item.next_sibling.extract()
            item.decompose()
    return nav


def render(page, html):
    soup = BeautifulSoup(html, 'html.parser')
    header = page_header(page, soup)
    # Use HTML void syntax so html.parser never nests the edition label inside the logo.
    markup = re.sub(r'(<img\b[^>]*?)/>', r'\1>', str(header))
    html, count = NAV.subn(lambda _: markup, html)
    if count != 1:
        raise GenerationError(f'{page}: expected one site header, found {count}')
    if STYLE not in html:
        html = html.replace('</head>', STYLE + '</style>\n</head>', 1)
    # home-motion handles the language menu on all pages and gates motion on the homepage.
    if not soup.select_one('script[src^="/js/home-motion.js?"]'):
        script = homepage(page_language(page)).select_one('script[src^="/js/home-motion.js?"]')
        html = html.replace('</body>', str(script) + '\n</body>', 1)
    return html


def main(language):
    updates = {}
    for page in site_pages():
        if page in HOMEPAGES.values() or (language and language != page_language(page)):
            continue
        path = ROOT / page
        source = path.read_text()
        result = render(page, source)
        if result != source:
            updates[path] = result
    write_outputs(updates)
    print(f'{len(updates)} headers updated.')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--language', choices=LOCALES, help='Limit generation to one language')
    args = parser.parse_args()
    raise SystemExit(run_generator(lambda: main(args.language)))
