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
            'metadata': {'name': SERVICE, 'resourceVersion': 'abc123', 'annotations': {'run.googleapis.com/ingress': 'all', 'run.googleapis.com/invoker-iam-disabled': 'true'}},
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
        with self.assertRaises(m.DeployError):
            m.prepare_service(fixture(), 'other', IMAGE)

    def test_multicontainer_aborts(self):
        original = fixture()
        original['spec']['template']['spec']['containers'].append({'name':'sidecar','image':'other'})
        with self.assertRaises(m.DeployError):
            m.prepare_service(original, SERVICE, IMAGE)

    def test_dry_run_failure_blocks_replace(self):
        calls = []
        def mock_request(url, token, method='GET', payload=None, stage='Consultar serviço'):
            calls.append((method, stage))
            if method == 'GET': return fixture()
            self.assertTrue(url.endswith('?dryRun=all'))
            self.assertEqual(payload['metadata']['resourceVersion'], 'abc123')
            raise m.DeployError('test validation failure')
        with patch.object(m, 'get_token', return_value='fake'), patch.object(m, 'request_json', side_effect=mock_request), patch('sys.argv', ['deploy', '--project','test-project','--region','us-east1','--service',SERVICE,'--image',IMAGE.replace('/test/', '/test-project/')]):
            with self.assertRaises(m.DeployError): m.main()
        self.assertEqual(calls, [('GET','Consultar serviço'),('PUT','Validar serviço')])

    def test_missing_resource_version_blocks(self):
        obj = fixture(); del obj['metadata']['resourceVersion']
        with self.assertRaises(m.DeployError): m.prepare_service(obj, SERVICE, IMAGE)

    def test_output_metadata_removed(self):
        obj = fixture(); obj['metadata'].update({'generation':254,'uid':'fake'}); obj['metadata']['annotations']['run.googleapis.com/urls']='fake'; obj['status']={'fake':True}
        updated,_=m.prepare_service(obj,SERVICE,IMAGE)
        self.assertNotIn('status',updated); self.assertNotIn('uid',updated['metadata']); self.assertNotIn('run.googleapis.com/urls',updated['metadata']['annotations'])
        self.assertEqual(updated['metadata']['resourceVersion'],'abc123')

    def test_ready_poll(self):
        obj,_=m.prepare_service(fixture(),SERVICE,IMAGE); obj['metadata']['generation']=255; obj['status']={'observedGeneration':255,'conditions':[{'type':'Ready','status':'True'}],'latestCreatedRevisionName':'new','latestReadyRevisionName':'new'}
        with patch.object(m,'request_json',return_value=obj): m.wait_ready('https://example.invalid','fake',obj,IMAGE)

    def test_poll_rejects_concurrent_change(self):
        obj,_=m.prepare_service(fixture(),SERVICE,IMAGE); obj['metadata']['generation']=256
        with patch.object(m,'request_json',return_value=obj), self.assertRaises(m.DeployError): m.wait_ready('https://example.invalid','fake',{'metadata':{'generation':255}},IMAGE)

    def test_http_error_is_sanitized(self):
        import io, json
        err=m.HTTPError('https://example.invalid',400,'bad',{},io.BytesIO(json.dumps({'error':{'status':'INVALID_ARGUMENT','message':'source annotation secret-value'}}).encode()))
        with patch.object(m,'urlopen',side_effect=err), self.assertRaises(m.DeployError) as raised: m.request_json('https://example.invalid','private-token')
        self.assertIn('HTTP 400 / INVALID_ARGUMENT',str(raised.exception)); self.assertNotIn('secret-value',str(raised.exception)); self.assertNotIn('private-token',str(raised.exception))

    def test_full_flow(self):
        obj,_=m.prepare_service(fixture(),SERVICE,IMAGE.replace('/test/', '/test-project/')); obj['metadata']['generation']=255
        with patch.object(m,'get_token',return_value='fake'), patch.object(m,'request_json',side_effect=[fixture(),{},obj]) as req, patch.object(m,'wait_ready') as ready, patch('sys.argv',['deploy','--project','test-project','--region','us-east1','--service',SERVICE,'--image',IMAGE.replace('/test/', '/test-project/')]):
            m.main()
        self.assertEqual(req.call_count,3); self.assertTrue(req.call_args_list[1].args[0].endswith('?dryRun=all')); self.assertFalse(req.call_args_list[2].args[0].endswith('?dryRun=all')); ready.assert_called_once()

if __name__ == '__main__':
    unittest.main()
