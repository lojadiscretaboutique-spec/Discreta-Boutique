"""Test the Cloud Build launcher without contacting Google Cloud."""
import os
from pathlib import Path
import subprocess
import tempfile
import unittest
import yaml

ROOT = Path(__file__).resolve().parent.parent
LAUNCHER = ROOT / 'scripts/run-deploy-cloud-run.sh'

class LauncherTest(unittest.TestCase):
    def simulate(self, bundled=True, fallback=False):
        with tempfile.TemporaryDirectory() as d:
            directory = Path(d)
            bin_dir = directory / 'bin'
            bin_dir.mkdir()
            sdk = directory / 'sdk'
            py = sdk / 'platform/bundledpythonunix/bin/python3'
            py.parent.mkdir(parents=True)
            gcloud = bin_dir / 'gcloud'
            gcloud.write_text('#!/bin/sh\nprintf "%s\\n" "$FAKE_SDK_ROOT"\n')
            gcloud.chmod(0o755)
            fake_python = ('#!/bin/sh\n'
                           'if [ "$1" = "--version" ]; then echo "Python 3.12.0"; exit 0; fi\n'
                           'printf "%s\\n" "$CLOUDSDK_PYTHON" "$@"\n')
            if bundled:
                py.write_text(fake_python)
                py.chmod(0o755)
            if fallback:
                fallback_path = bin_dir / 'python3'
                fallback_path.write_text(fake_python)
                fallback_path.chmod(0o755)
            result = subprocess.run(['/bin/bash', str(LAUNCHER), '--project', 'test', '--image', 'fake-image'], cwd=ROOT,
                env={'PATH': str(bin_dir), 'FAKE_SDK_ROOT': str(sdk)}, capture_output=True, text=True)
            return result, str(py), str(bin_dir / 'python3')

    def test_bundled_python_without_python_on_path(self):
        r, py, _ = self.simulate()
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertIn(py, r.stdout)
        self.assertIn('-I\n-S\nscripts/deploy-cloud-run.py\n--project\ntest\n--image\nfake-image', r.stdout)

    def test_prefer_bundled_over_system(self):
        r, py, fallback = self.simulate(bundled=True, fallback=True)
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertIn(py, r.stdout)
        self.assertNotIn(fallback, r.stdout)

    def test_system_fallback(self):
        r, _, fallback = self.simulate(bundled=False, fallback=True)
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertIn(fallback, r.stdout)

    def test_missing_python_aborts(self):
        r, _, _ = self.simulate(bundled=False)
        self.assertNotEqual(r.returncode, 0)
        self.assertIn('nenhuma configuração alterada', r.stderr)
        self.assertNotIn('scripts/deploy-cloud-run.py', r.stdout)

    def test_build_invokes_launcher(self):
        config = yaml.safe_load((ROOT / 'cloudbuild.yaml').read_text())
        step = next(s for s in config['steps'] if s['id'] == 'Deploy-YAML-hotfix')
        self.assertEqual(step['entrypoint'], '/bin/bash')
        self.assertEqual(step['args'][0], 'scripts/run-deploy-cloud-run.sh')
        self.assertEqual(step['args'][1:5], ['--project', '$PROJECT_ID', '--region', 'us-east1'])

if __name__ == '__main__':
    unittest.main()
