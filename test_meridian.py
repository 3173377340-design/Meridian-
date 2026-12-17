import unittest
from unittest.mock import patch
from concurrent.futures import Future

import markets
import terminal


class Tests(unittest.TestCase):
    def test_rates(self):
        rows = [['2025-01-01', 4], ['2025-01-02', 4.1]]
        self.assertAlmostEqual(markets.change('美债 10Y', rows), 10)
        self.assertAlmostEqual(markets.change('BTC', rows), 2.5)

    def test_merge(self):
        rows = [['2025-01-02', 2]]
        revised = markets.merge('黄金', rows, [('2025-01-02', 3), ('2025-01-03', 4)])
        self.assertEqual(revised, [['2025-01-02', 3], ['2025-01-03', 4]])
        for bad in [[('2025-01-01', 1)], [('2025-01-03', float('nan'))], []]:
            with self.assertRaises(ValueError):
                markets.merge('黄金', rows, bad)

    def test_fx_direction(self):
        fx = Future()
        fx.set_result({'2025-01-01': {'CNY': 7, 'EUR': .8}})
        self.assertEqual(markets.fetch('USD/CNY', fx)[0][1], 7)
        self.assertEqual(markets.fetch('EUR/USD', fx)[0][1], 1.25)

    def test_feed(self):
        raw = b'''<rss><item><title>No link</title></item>
          <item><link>https://example.org/a</link><title>Test</title>
          <pubDate>Thu, 01 Jan 2026 01:00:00 GMT</pubDate></item></rss>'''
        self.assertEqual(markets.parse_feed('CNBC', raw)[0]['title'], 'Test')

    def test_manual_sync_and_report_dedup(self):
        state = dict(watch=[], limits={}, alerts=[], model='', reports=[],
                     data={'黄金': [['2025-01-01', 123]]},
                     relay={'auto': True}, token='dummy')
        with patch.object(terminal, 'STATE', state), patch.object(terminal, 'save'), \
                patch.object(terminal, 'collect', return_value=[]), \
                patch.object(terminal, 'research', return_value='test') as ai:
            terminal.sync(manual=True)
            self.assertEqual(state['reports'], [])
            ai.assert_not_called()
            terminal.sync()
            terminal.sync()
            self.assertEqual(len(state['reports']), 1)
            self.assertLessEqual(ai.call_count, 1)

    def test_protected_key(self):
        cfg = dict(base='https://example.org/v1', model='test', wire='responses', key='dummy')
        with patch.object(terminal, 'STATE', {}):
            saved, token = terminal.config(cfg)
            self.assertNotIn('key', saved)
            terminal.STATE.update(relay=saved, token=token)
            self.assertEqual(terminal.config(dict(cfg, key=''))[1], token)
            with self.assertRaises(ValueError):
                terminal.config(dict(cfg, key='', base='https://example.net/v1'))


if __name__ == '__main__':
    unittest.main()
