#!/usr/bin/env python3
"""Check complete, genuinely reciprocal language clusters on every public page."""
import sys
from site_files import HOMEPAGES, LOCALES, classified_pages, page_language


def validate_clusters(pages):
    issues = []
    by_url = {data['canonical']: name for name, data in pages.items()}
    for name, page in pages.items():
        links = page['links']
        language = page_language(name)
        if links.get(language) != page['canonical']:
            issues.append(f'{name}: own-language hreflang must equal canonical')
        if links.get('x-default') != links.get('en'):
            issues.append(f'{name}: x-default must identify the English counterpart')
        expanded = name in HOMEPAGES.values() or any(lang in links for lang in ('de', 'es', 'fr'))
        required = LOCALES if expanded else ('en', 'it')
        for lang in sorted(set(required) | set(links) | {'x-default'}):
            target = by_url.get(links.get(lang))
            expected = 'en' if lang == 'x-default' else lang
            if target is None:
                issues.append(f'{name}: {lang} does not resolve to an indexable canonical page')
            elif expected not in LOCALES or page_language(target) != expected:
                issues.append(f'{name}: wrong target for {lang}')
            elif pages[target]['links'] != links:
                issues.append(f'{name}: {lang} target does not link back to the same language cluster')
    return issues


def main():
    pages = {}
    for name, soup, indexable in classified_pages():
        if not indexable:
            continue
        canonical = soup.select_one('link[rel="canonical"]')
        pages[name] = {
            'canonical': canonical.get('href') if canonical else None,
            'links': {tag.get('hreflang'): tag.get('href') for tag in soup.select('head link[rel="alternate"][hreflang]')},
        }
    issues = validate_clusters(pages)
    if issues:
        print('\n'.join(issues))
        return 1
    print(f'{len(pages)} indexable pages: hreflang clusters are perfectly reciprocal')
    return 0


if __name__ == '__main__':
    sys.exit(main())
