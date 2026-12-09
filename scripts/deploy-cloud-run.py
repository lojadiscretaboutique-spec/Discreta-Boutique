"""Deploy a full Docker image to an existing Cloud Run service, preserving its config.
Only run in Cloud Build (or an explicitly authorized deployment environment).
No service configuration or credentials are printed or persisted in the repository.
"""
import argparse
import copy
import os
from pathlib import Path
import subprocess
import sys
import tempfile

LEGACY_ANNOTATIONS = ('run.googleapis.com/base-images', 'run.googleapis.com/sources')
LEGACY_RUNTIME = 'run.googleapis.com/linux-base-image-update'


def prepare_service(original, service, image):
    """Transform the documented gcloud export (not a raw describe/status object)."""
    obj = copy.deepcopy(original)
    if obj.get('kind') != 'Service' or obj.get('apiVersion') != 'serving.knative.dev/v1' or obj.get('metadata', {}).get('name') != service:
        raise ValueError('Export inesperado; serviço não corresponde ao solicitado.')
    template = obj['spec']['template']
    spec = template['spec']
    containers = spec['containers']
    if len(containers) != 1:
        raise ValueError('Esperado exatamente um contêiner; interrompido para preservar outros contêineres.')
    container = containers[0]
    if container.get('name') not in ('app-container', None, ''):
        raise ValueError('Nome de contêiner inesperado; interrompido sem modificar o serviço.')
    annotations = template.setdefault('metadata', {}).get('annotations', {})
    legacy = container.get('image') == 'scratch' or any(k in annotations for k in LEGACY_ANNOTATIONS) or spec.get('runtimeClassName') == LEGACY_RUNTIME
    for key in LEGACY_ANNOTATIONS:
        annotations.pop(key, None)
    if spec.get('runtimeClassName') == LEGACY_RUNTIME:
        spec.pop('runtimeClassName')
    # Do not delete arbitrary overrides once already migrated. For the legacy
    # source container, the full Docker image must supply its own entrypoint.
    if legacy:
        container.pop('command', None)
        container.pop('args', None)
    container['image'] = image
    template['metadata'].pop('name', None)
    obj.pop('status', None)
    return obj, legacy


def run_command(args, stage):
    result = subprocess.run(args, text=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE, check=False)
    if result.returncode:
        # Avoid printing the exported YAML or any potentially sensitive API errors.
        message = (result.stderr + result.stdout).lower()
        reasons = [('permission', 'permissão IAM insuficiente'), ('not found', 'recurso não encontrado'),
                   ('source annotation', 'anotação de origem ainda rejeitada'), ('startup', 'falha na inicialização'),
                   ('failed to start', 'falha na inicialização'), ('conflict', 'alteração concorrente'),
                   ('unrecognized arguments', 'opção da CLI não reconhecida')]
        reason = next((label for token, label in reasons if token in message), 'erro retornado pelo Google Cloud')
        raise RuntimeError(f'{stage}: {reason} (código {result.returncode}).')
    return result.stdout


def load_yaml_module():
    try:
        import yaml
        return yaml
    except ImportError:
        # Cloud SDK ships PyYAML in lib/third_party. No network install required.
        root = run_command(['gcloud', 'info', '--format=value(installation.sdk_root)'], 'Localizar SDK').strip()
        sys.path.insert(0, str(Path(root) / 'lib' / 'third_party'))
        import yaml
        return yaml


def main():
    parser = argparse.ArgumentParser()
    for option in ('project', 'region', 'service', 'image'):
        parser.add_argument('--' + option, required=True)
    args = parser.parse_args()
    if args.service != 'discreta-boutique' or args.region != 'us-east1' or not args.image.startswith(f'{args.region}-docker.pkg.dev/{args.project}/cloud-run-source-deploy/{args.service}/{args.service}:') or not args.image.rsplit(':', 1)[1]:
        raise ValueError('Destino ou imagem inesperados; implantação cancelada.')
    yaml = load_yaml_module()
    common = ['--project=' + args.project, '--region=' + args.region, '--quiet']
    print('HOTFIX CLOUD RUN: consultando configuração atual do serviço.', flush=True)
    data = run_command(['gcloud', 'run', 'services', 'describe', args.service, '--format=export', *common], 'Consultar serviço')
    service, legacy = prepare_service(yaml.safe_load(data), args.service, args.image)
    print('HOTFIX CLOUD RUN: modo ' + ('migração da origem legada' if legacy else 'atualização de imagem') + '.', flush=True)
    # The export contains environment values. Keep it in a private temporary
    # directory, outside /workspace, and delete it even when gcloud fails.
    with tempfile.TemporaryDirectory(prefix='discreta-run-') as directory:
        path = Path(directory) / 'service.yaml'
        with os.fdopen(os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), 'w') as handle:
            yaml.safe_dump(service, handle, allow_unicode=True, sort_keys=False)
        replace = ['gcloud', 'run', 'services', 'replace', str(path), *common]
        print('HOTFIX CLOUD RUN: validando alteração (dry-run).', flush=True)
        run_command([*replace, '--dry-run'], 'Validar serviço')
        print('HOTFIX CLOUD RUN: aplicando nova revisão.', flush=True)
        run_command(replace, 'Implantar serviço')
    print('HOTFIX CLOUD RUN: implantação concluída.', flush=True)


if __name__ == '__main__':
    try:
        main()
    except Exception as error:
        # Only errors created by our code contain safe detail.
        print(str(error) if type(error) in (ValueError, RuntimeError) else 'Falha ao preparar configuração; nenhuma configuração será exibida.', file=sys.stderr)
        sys.exit(1)
