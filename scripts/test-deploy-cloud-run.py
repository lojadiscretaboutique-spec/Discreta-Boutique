import copy
import importlib.util
from pathlib import Path
import unittest
from unittest.mock import patch

p = Path(__file__).with_name('deploy-cloud-run.py')
spec = importlib.util.spec_from_file_location('deploy_cloud_run', p)
m = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)

SERVICE = 'discreta-boutique'
IMAGE = 'us-east1-docker.pkg.dev/test/cloud-run-source-deploy/discreta-boutique/discreta-boutique:abc'


def fixture():
    return {'apiVersion': 'serving.knative.dev/v1', 'kind': 'Service',
            'metadata': {'name': SERVICE, 'annotations': {'run.googleapis.com/ingress': 'all', 'run.googleapis.com/invoker-iam-disabled': 'true'}},
            'spec': {'template': {'metadata': {'name': 'old', 'annotations': {'run.googleapis.com/base-images': '{"app-container":"base"}', 'run.googleapis.com/sources': '{"app-container":"source"}', 'autoscaling.knative.dev/maxScale': '1'}},
                     'spec': {'runtimeClassName': m.LEGACY_RUNTIME, 'containerConcurrency': 1, 'timeoutSeconds': 300, 'serviceAccountName': 'test@example.invalid', 'containers': [{'name': 'app-container', 'image': 'scratch', 'command': ['/bin/sh'], 'args': ['-c', 'old'], 'ports': [{'containerPort': 3000}], 'env': [{'name': 'SECRET', 'value': 'fake-value'}, {'name': 'REF', 'valueFrom': {'secretKeyRef': {'name': 'test', 'key': 'latest'}}}], 'resources': {'limits': {'cpu': '1', 'memory': '3Gi'}}, 'startupProbe': {'tcpSocket': {'port': 3000}}}]}}, 'traffic': [{'latestRevision': True, 'percent': 100}]}}


class DeployTest(unittest.TestCase):
    def test_legacy_migration(self):
        original = fixture()
        updated, legacy = m.prepare_service(original, SERVICE, IMAGE)
        self.assertTrue(legacy)
        template = updated['spec']['template']
        self.assertNotIn('name', template['metadata'])
        self.assertFalse(set(m.LEGACY_ANNOTATIONS) & set(template['metadata']['annotations']))
        self.assertNotIn('runtimeClassName', template['spec'])
        container = template['spec']['containers'][0]
        self.assertEqual(container['image'], IMAGE)
        self.assertNotIn('command', container)
        self.assertNotIn('args', container)
        self.assertEqual(original, fixture())

    def test_preserves_settings(self):
        original = fixture()
        updated, _ = m.prepare_service(original, SERVICE, IMAGE)
        self.assertEqual(updated['metadata'], original['metadata'])
        self.assertEqual(updated['spec']['traffic'], original['spec']['traffic'])
        a = original['spec']['template']['spec']
        b = updated['spec']['template']['spec']
        for key in ('containerConcurrency','timeoutSeconds','serviceAccountName'):
            self.assertEqual(a[key], b[key])
        for key in ('name','ports','env','resources','startupProbe'):
            self.assertEqual(a['containers'][0][key], b['containers'][0][key])
        self.assertEqual(updated['spec']['template']['metadata']['annotations']['autoscaling.knative.dev/maxScale'], '1')

    def test_repeat_deploy_preserves_custom_command(self):
        updated, _ = m.prepare_service(fixture(), SERVICE, IMAGE)
        updated['spec']['template']['spec']['containers'][0]['command'] = ['node']
        second, legacy = m.prepare_service(updated, SERVICE, IMAGE + '2')
        self.assertFalse(legacy)
        self.assertEqual(second['spec']['template']['spec']['containers'][0]['command'], ['node'])

    def test_wrong_service(self):
        with self.assertRaises(ValueError):
            m.prepare_service(fixture(), 'other', IMAGE)

    def test_multicontainer_aborts(self):
        original = fixture()
        original['spec']['template']['spec']['containers'].append({'name':'sidecar','image':'other'})
        with self.assertRaises(ValueError):
            m.prepare_service(original, SERVICE, IMAGE)

    def test_dry_run_failure_blocks_replace(self):
        import yaml
        calls = []
        def mock_command(args, stage):
            calls.append(stage)
            if stage == 'Consultar serviço':
                return yaml.safe_dump(fixture())
            if stage == 'Validar serviço':
                self.assertIn('--dry-run', args)
                self.assertEqual(Path(args[4]).stat().st_mode & 0o777, 0o600)
                raise RuntimeError('test validation failure')
            self.fail('must not apply after failed validation')
        with patch.object(m, 'run_command', side_effect=mock_command), patch('sys.argv', ['deploy', '--project','test','--region','us-east1','--service',SERVICE,'--image',IMAGE]):
            with self.assertRaises(RuntimeError): m.main()
        self.assertEqual(calls, ['Consultar serviço','Validar serviço'])

if __name__ == '__main__':
    unittest.main()
