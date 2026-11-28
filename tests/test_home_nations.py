"""Country statistics distinguish unknown data from zero and keep a compact, bilingual flag roster."""
from copy import deepcopy
from decimal import Decimal
import json
import math
from pathlib import Path
import sys
import unittest

from bs4 import BeautifulSoup

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
import render_home_nations as nations


class HomeNationsTests(unittest.TestCase):
    def setUp(self):
        self.data = json.loads((ROOT / 'data/community-2026.json').read_text())

    def selected(self):
        return next(country for country in self.data['countries'] if country['code'] == 'ES')

    def rendered(self, language='en'):
        return BeautifulSoup(nations.render(self.data, language), 'html.parser')

    def test_demo_roster_totals_are_consistent(self):
        self.assertEqual(self.data['statisticsMode'], 'demo')
        stats = {country['code']: country['statistics'] for country in self.data['countries']}
        self.assertEqual(sum(Decimal(str(value['dancerPercent'])) for value in stats.values() if value['dancerPercent'] is not None), Decimal('100'))
        known_shares = [value['dancerPercent'] for value in stats.values() if value['dancerPercent'] is not None]
        self.assertEqual(min(known_shares), 0.5)
        self.assertNotIn('BA', stats)
        self.assertNotIn('CN', stats)
        self.assertEqual(stats['US'], {'dancerPercent': 2.1, 'guestArtists': 0})
        self.assertEqual(stats['BG'], {'dancerPercent': 2.7, 'guestArtists': 1})
        self.assertEqual(stats['BE']['dancerPercent'], 2.4)
        self.assertEqual(stats['IT']['dancerPercent'], 27.9)
        self.assertEqual(stats['CH'], {'dancerPercent': 9, 'guestArtists': 9})
        artist_counts = [value['guestArtists'] for value in stats.values()]
        self.assertTrue(all(isinstance(count, int) and count >= 0 for count in artist_counts))
        self.assertEqual(sum(artist_counts), 142)

    def test_featured_flags_and_complete_alphabetical_disclosure(self):
        for lang in ('en', 'it'):
            with self.subTest(lang=lang):
                soup = self.rendered(lang)
                self.assertFalse(soup.select('svg, .nations-story, .nations-atlas, table'))
                self.assertEqual({li['data-country'] for li in soup.select('.nations-featured li')},
                                 {'IT', 'CH', 'DE', 'ES', 'FR', 'RO'})
                self.assertNotIn('open', soup.details.attrs)
                self.assertIn('41', soup.summary.get_text())
                self.assertEqual(len(soup.details.select('li')), 41)
                names = [el.get_text(strip=True) for el in soup.select('details .nations-country-name')]
                self.assertEqual(names, sorted(names, key=str.casefold))
                codes = [li['data-country'] for li in soup.select('[data-country]')]
                omitted = {'XK', 'ME', 'SM', 'VA'}
                listed = [c for c in self.data['countries'] if c['code'] not in omitted]
                self.assertCountEqual(codes, [c['code'] for c in listed])
                for c in listed:
                    code = c['code']
                    li = soup.select_one(f'li[data-country="{code}"]')
                    self.assertEqual(li.img['src'], f'/images/flags/{code.lower()}.webp')
                    self.assertEqual(li.select_one('.nations-country-name').get_text(strip=True), c['name'][lang])
                    value = c['statistics']['dancerPercent']
                    prefix = '' if code in self.data['statisticsConfirmation']['dancerPercent'] else '≈'
                    self.assertEqual(li.strong.get_text(), prefix + nations.stat_text(value, lang, True))

    def test_zero_unknown_and_localized_fraction_stay_distinct(self):
        self.data['statisticsMode'] = 'confirmed'
        for lang, decimal in [('en', '12.5%'), ('it', '12,5%')]:
            for share, expected in [(0, '0%'), (12.5, decimal), (None, nations.COPY[lang]['pending'])]:
                with self.subTest(lang=lang, share=share):
                    self.selected()['statistics']['dancerPercent'] = share
                    soup = self.rendered(lang)
                    self.assertEqual(soup.select_one('[data-country="ES"] strong').get_text(), expected)
                    self.assertNotIn('≈', soup.get_text())

    def test_short_roster_does_not_show_empty_disclosure(self):
        self.data['countries'] = [c for c in self.data['countries'] if c['code'] in ('US', 'CH')]
        soup = self.rendered()
        self.assertEqual(len(soup.select('.nations-featured li')), 2)
        self.assertIsNone(soup.details)

    def test_ties_still_use_six_preview_places(self):
        countries = [c for c in self.data['countries'] if c['statistics']['dancerPercent'] == 0.5]
        for size in (6, 7, 8):
            self.data['countries'] = countries[:size]
            soup = self.rendered()
            self.assertEqual(len(soup.select('.nations-featured li')), 6)
            if size == 6:
                self.assertIsNone(soup.details)
            else:
                self.assertEqual(len(soup.details.select('li')), size - 6)
                self.assertIn('1 more country' if size == 7 else '2 more countries', soup.summary.get_text())

    def test_invalid_statistics_cannot_be_published(self):
        original = deepcopy(self.selected())
        for key, invalid in [('dancerPercent', -0.1), ('dancerPercent', 100.1),
                             ('dancerPercent', math.inf), ('dancerPercent', math.nan),
                             ('dancerPercent', '12.5'), ('dancerPercent', True),
                             ('guestArtists', -1), ('guestArtists', 1.5),
                             ('guestArtists', '2'), ('guestArtists', True)]:
            with self.subTest(key=key, invalid=invalid):
                selected = self.selected()
                selected.clear()
                selected.update(deepcopy(original))
                selected['statistics'] = {'dancerPercent': None, 'guestArtists': None, key: invalid}
                with self.assertRaises(ValueError):
                    self.rendered()

if __name__ == '__main__':
    unittest.main()
