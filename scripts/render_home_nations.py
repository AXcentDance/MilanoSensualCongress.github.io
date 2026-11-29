#!/usr/bin/env python3
"""Render the localized, read-only community section from data/community-2026.json.

Run after editing the roster, then regenerate critical CSS and run sync:indexes.
Use --check to verify the generated sections without writing to any homepage.
"""
import argparse
import html
import json
import math
import re
from pathlib import Path

from edition_facts import load_announced_edition
from site_files import HOMEPAGES

ROOT = Path(__file__).resolve().parents[1]
START = '<!-- home-nations:start -->'
END = '<!-- home-nations:end -->'
PREVIEW_COUNT = 6
# The normal picture sources also work when scripting is disabled.
DEFERRED_SOURCE = ('<source data-nations-defer media="(scripting: enabled)" '
                   'srcset="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7">')

COPY = {
    'en': {
        'title': 'Our Congress <em>in Numbers</em>', 'edition': '2026 edition',
        'chapter': 'Our community', 'breakdown': 'Top Countries', 'remaining': 'Other countries',
        'attendance': '1,000+', 'labels': ('dancers', 'nations', 'guest artists', 'teaching artists'),
        'shares': 'Share of dancers', 'estimate': '≈ estimate', 'pending': 'To be confirmed',
        'show_more': 'Show {count} more countries', 'show_one': 'Show 1 more country',
        'show_less': 'Show fewer countries',
    },
    'it': {
        'title': 'Il nostro congresso <em>in numeri</em>', 'edition': 'Edizione 2026',
        'chapter': 'La community', 'breakdown': 'Paesi più rappresentati', 'remaining': 'Altri paesi',
        'attendance': '1.000+', 'labels': ('ballerini', 'nazioni', 'artisti ospiti', 'artisti docenti'),
        'shares': 'Quota di ballerini', 'estimate': '≈ stima', 'pending': 'Da confermare',
        'show_more': 'Mostra altri {count} paesi', 'show_one': 'Mostra un altro paese',
        'show_less': 'Mostra meno paesi',
    },
    'de': {
        'title': 'Unser Kongress <em>in Zahlen</em>', 'edition': 'Ausgabe 2026',
        'chapter': 'Unsere Community', 'breakdown': 'Die häufigsten Herkunftsländer', 'remaining': 'Weitere Länder',
        'attendance': '1.000+', 'labels': ('Tanzende', 'Länder', 'Gastkünstler', 'Lehrende'),
        'shares': 'Anteil der Tanzenden', 'estimate': '≈ Schätzung', 'pending': 'Noch offen',
        'show_more': '{count} weitere Länder anzeigen', 'show_one': 'Ein weiteres Land anzeigen',
        'show_less': 'Weniger Länder anzeigen',
    },
    'es': {
        'title': 'Nuestro congreso <em>en cifras</em>', 'edition': 'Edición 2026',
        'chapter': 'Nuestra comunidad', 'breakdown': 'Países más representados', 'remaining': 'Otros países',
        'attendance': '1000+', 'labels': ('bailarines', 'países', 'artistas invitados', 'profesores'),
        'shares': 'Porcentaje de bailarines', 'estimate': '≈ estimación', 'pending': 'Por confirmar',
        'show_more': 'Ver otros {count} países', 'show_one': 'Ver un país más',
        'show_less': 'Ver menos países',
    },
    'fr': {
        'title': 'Notre congrès <em>en chiffres</em>', 'edition': 'Édition 2026',
        'chapter': 'Notre communauté', 'breakdown': 'Pays les plus représentés', 'remaining': 'Autres pays',
        'attendance': '1 000+', 'labels': ('danseurs', 'pays', 'artistes invités', 'enseignants'),
        'shares': 'Part des danseurs', 'estimate': '≈ estimation', 'pending': 'À confirmer',
        'show_more': 'Afficher {count} autres pays', 'show_one': 'Afficher un autre pays',
        'show_less': 'Afficher moins de pays',
    },
}


def esc(value):
    return html.escape(str(value), quote=True)


def statistics(country):
    """Unknown is null. A confirmed zero must remain a visible zero."""
    stats = country.get('statistics')
    if stats is None:
        stats = {}
    if not isinstance(stats, dict):
        raise ValueError('Country statistics must be an object')
    percent, artists = stats.get('dancerPercent'), stats.get('guestArtists')
    if percent is not None and (isinstance(percent, bool) or not isinstance(percent, (int, float))
                                or not math.isfinite(percent) or not 0 <= percent <= 100):
        raise ValueError('dancerPercent must be a finite percentage from 0 to 100, or null')
    if artists is not None and (isinstance(artists, bool) or not isinstance(artists, int) or artists < 0):
        raise ValueError('guestArtists must be a nonnegative integer, or null')
    return percent, artists


def stat_text(value, lang, percent=False):
    if value is None:
        return COPY[lang]['pending']
    text = format(value, '.15g') if percent else str(value)
    number = text if lang == 'en' else text.replace('.', ',')
    unit = ' %' if lang in ('de', 'es', 'fr') else '%'
    return number + (unit if percent else '')


def is_estimate(data, code, field, value):
    confirmed = data.get('statisticsConfirmation', {}).get(field, {})
    return value is not None and data.get('statisticsMode') == 'demo' and confirmed.get(code) != value


def country_name(country, lang):
    flag = f'/images/flags/{esc(country["code"].lower())}.webp'
    return (f'<span class="nations-country-name"><picture>{DEFERRED_SOURCE}'
            f'<img src="{flag}" alt="" width="24" height="18" loading="lazy" decoding="async" fetchpriority="low">'
            f'</picture><span>{esc(country["name"][lang])}</span></span>')


def render(data, lang):
    c = COPY[lang]
    community = load_announced_edition(ROOT)['homepageCommunity']
    artist_counts = community['artistHeadlines']
    quantities = (c['attendance'], community['nationsDisplay'], artist_counts['guestArtistsDisplay'],
                  artist_counts['teachingArtistsDisplay'])
    facts = ''.join(f'<span><strong>{esc(value)}</strong><small>{label}</small></span>'
                    for value, label in zip(quantities, c['labels']))
    omitted = set(data.get('homepageOmittedCountries', ()))
    listed = [country for country in data['countries'] if country['code'] not in omitted]
    shares = {country['code']: statistics(country)[0] for country in listed}
    entries = sorted(listed, key=lambda country: (
        shares[country['code']] is None, -(shares[country['code']] or 0), country['name'][lang].casefold()))
    featured = entries[:PREVIEW_COUNT]
    remaining = sorted(entries[PREVIEW_COUNT:],
                       key=lambda country: country['name'][lang].casefold())

    def country_item(country, show_bar=False):
        code = country['code']
        percent = shares[code]
        estimate = is_estimate(data, code, 'dancerPercent', percent)
        share = ('≈' if estimate else '') + stat_text(percent, lang, percent=True)
        bar = f' style="--share:{percent:g}%"' if show_bar and percent is not None else ''
        return (f'<li data-country="{esc(code)}"{bar}>{country_name(country, lang)}'
                f' <strong class="nations-share">{esc(share)}</strong></li>')

    preview = ''.join(country_item(country, show_bar=True) for country in featured)
    more = ''
    if remaining:
        label = c['show_one'] if len(remaining) == 1 else c['show_more'].format(count=len(remaining))
        items = ''.join(country_item(country) for country in remaining)
        more = f'''<details class="nations-more"><summary><span class="nations-show-more">{label}</span><span class="nations-show-less" data-md-skip>{c['show_less']}</span></summary>
<ul class="nations-roster" role="list" aria-label="{c['remaining']}" aria-describedby="nations-key">{items}</ul>
</details>'''
    has_estimates = any(is_estimate(data, code, 'dancerPercent', share) for code, share in shares.items())
    key = c['shares'] + (' · ' + c['estimate'] if has_estimates else '')
    return f'''{START}
<section class="home-nations" id="home-nations" aria-labelledby="nations-title" data-chapter="{esc(c['chapter'])}">
<div class="e27-wrap">
<header class="nations-heading"><p class="nations-edition">{c['edition']}</p><h2 id="nations-title">{c['title']}</h2></header>
<p id="congress-facts">{facts}</p>
<div class="nations-directory">
<h3 class="nations-directory-heading" id="nations-breakdown-title">{c['breakdown']}</h3>
<span id="nations-key" hidden data-md-skip>{key}</span>
<ul class="nations-featured" role="list" aria-labelledby="nations-breakdown-title" aria-describedby="nations-key">{preview}</ul>
{more}
</div>
</div>
</section>
{END}'''


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    data = json.loads((ROOT / 'data/community-2026.json').read_text())
    codes = [country['code'] for country in data['countries']]
    if len(codes) != len(set(codes)):
        raise ValueError('Duplicate country code')
    if data['edition'] != 2026:
        raise ValueError('Copy and roster must agree on the edition')
    pattern = re.compile(re.escape(START) + r'.*?' + re.escape(END), re.S)
    stale = []
    for lang, file in HOMEPAGES.items():
        path = ROOT / file
        source = path.read_text()
        if source.count(START) != 1 or source.count(END) != 1 or not pattern.search(source):
            raise ValueError(f'{file}: expected one community section')
        new = pattern.sub(lambda _: render(data, lang), source)
        if new != source:
            if args.check:
                stale.append(file)
            else:
                path.write_text(new)
    if stale:
        raise SystemExit('Stale community section: ' + ', '.join(stale))
    print('Homepage community section ' + ('fresh' if args.check else 'rendered') + ' in all five languages.')


if __name__ == '__main__':
    main()
