import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from scripts import deploy_chart


PREVIOUS, CANDIDATE = 'a' * 40, 'b' * 40


def site(version):
    return ('server {\n    server_name chart.wavekb.com;\n'
            f'    root /srv/wavekb-chart/releases/{version};\n}}\n')


class ChartReleaseTests(unittest.TestCase):
    def test_rewrites_only_the_expected_chart_site(self):
        self.assertEqual(deploy_chart.rewrite_site(site(PREVIOUS), PREVIOUS, CANDIDATE), site(CANDIDATE))
        self.assertEqual(deploy_chart.rewrite_site(site(PREVIOUS).replace('\n', '\r\n'), PREVIOUS, CANDIDATE),
                         site(CANDIDATE).replace('\n', '\r\n'))
        with self.assertRaises(ValueError):
            deploy_chart.rewrite_site(site('c' * 40), PREVIOUS, CANDIDATE)
        with self.assertRaises(ValueError):
            deploy_chart.rewrite_site(site(PREVIOUS) + 'server_name wavekb.com;\n', PREVIOUS, CANDIDATE)
        with self.assertRaises(ValueError):
            deploy_chart.rewrite_site(site(PREVIOUS) + 'server { server_name wavekb.com; }\n', PREVIOUS, CANDIDATE)
        with self.assertRaises(ValueError):
            deploy_chart.rewrite_site(site(PREVIOUS).replace('root ', 'include other-site.conf; root '), PREVIOUS, CANDIDATE)

    def test_failed_health_restores_the_original_config(self):
        with tempfile.TemporaryDirectory() as tmp:
            config = Path(tmp) / 'chart.conf'
            config.write_text(site(PREVIOUS), encoding='utf-8', newline='\n')
            reloads = []

            def reload():
                reloads.append(config.read_text(encoding='utf-8'))

            def verify(version):
                if version == CANDIDATE:
                    raise RuntimeError('new chart did not respond')

            with self.assertRaisesRegex(RuntimeError, 'new chart did not respond'):
                deploy_chart.activate(config, site(PREVIOUS), site(CANDIDATE), PREVIOUS, CANDIDATE, reload, verify)
            self.assertEqual(reloads, [site(CANDIDATE), site(PREVIOUS)])
            self.assertEqual(config.read_text(encoding='utf-8'), site(PREVIOUS))

    def test_rejects_a_published_chart_without_its_frame_policy(self):
        def fetch(path, **_options):
            if path == 'SOURCE.txt':
                return f'Build commit: {CANDIDATE}\n'
            if path == 'wavekb-market.html':
                return f'HTTP/2 200\n\n<script src="wavekb-reference-markets.js?v={CANDIDATE[:12]}"></script>'
            return 'window.WaveKBPublicSourcesOnly = true;\nwindow.WaveKBParentOrigin = "https://wavekb.com";'

        with patch.object(deploy_chart, 'fetch', side_effect=fetch):
            with self.assertRaisesRegex(RuntimeError, 'frame'):
                deploy_chart.verify(CANDIDATE, True)


if __name__ == '__main__':
    unittest.main()
