"""Migrate the existing Cloud Run v1 service using JSON and Python stdlib only.
No configuration values, access tokens or raw API response bodies are logged.
"""
import argparse
import copy
import json
import re
import subprocess
import sys
import time
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

LEGACY_ANNOTATIONS = ('run.googleapis.com/base-images', 'run.googleapis.com/sources')
LEGACY_RUNTIME = 'run.googleapis.com/linux-base-image-update'
OUTPUT_ANNOTATIONS = ('run.googleapis.com/operation-id', 'run.googleapis.com/ingress-status',
                      'run.googleapis.com/urls', 'serving.knative.dev/creator',
                      'serving.knative.dev/lastModifier')

class DeployError(Exception):
    pass


def log(message):
    print('HOTFIX V3 CLOUD RUN: ' + message, flush=True)


def prepare_service(original, service, image):
    if not isinstance(original, dict) or original.get('kind') != 'Service' or original.get('apiVersion') != 'serving.knative.dev/v1' or original.get('metadata', {}).get('name') != service:
        raise DeployError('Preparar serviço: identidade ou formato inesperado.')
    obj = copy.deepcopy(original)
    metadata = obj['metadata']
    if not metadata.get('resourceVersion'):
        raise DeployError('Preparar serviço: resourceVersion ausente; atualização concorrente não protegida.')
    # Preserve mutable metadata and the resourceVersion precondition. Omit system fields.
    obj['metadata'] = {k: v for k, v in metadata.items() if k in ('name', 'namespace', 'resourceVersion', 'labels', 'annotations')}
    template = obj['spec']['template']
    spec = template['spec']
    containers = spec['containers']
    if len(containers) != 1:
        raise DeployError('Preparar serviço: esperado exatamente um contêiner; nenhum serviço alterado.')
    container = containers[0]
    if container.get('name') not in ('app-container', None, ''):
        raise DeployError('Preparar serviço: nome de contêiner inesperado.')
    annotations = template.setdefault('metadata', {}).setdefault('annotations', {})
    service_annotations = obj['metadata'].get('annotations', {})
    legacy = (container.get('image') == 'scratch' or any(k in annotations or k in service_annotations for k in LEGACY_ANNOTATIONS)
              or spec.get('runtimeClassName') == LEGACY_RUNTIME)
    for mapping in (annotations, service_annotations):
        for key in (*LEGACY_ANNOTATIONS, *OUTPUT_ANNOTATIONS):
            mapping.pop(key, None)
    if spec.get('runtimeClassName') == LEGACY_RUNTIME:
        spec.pop('runtimeClassName')
    if legacy:
        container.pop('command', None)
        container.pop('args', None)
    container['image'] = image
    template['metadata'] = {k: v for k, v in template['metadata'].items() if k in ('labels', 'annotations')}
    obj.pop('status', None)
    return obj, legacy


def reason_from_message(message):
    # Only fixed categories are printed, not arbitrary response text or env values.
    message = str(message).lower()
    reasons = [('source annotation', 'anotação de origem rejeitada'),
               ('base image', 'configuração de imagem base rejeitada'),
               ('permission', 'permissão IAM insuficiente'),
               ('not authorized', 'autorização insuficiente'),
               ('not found', 'recurso não encontrado'),
               ('resourceversion', 'conflito de versão do recurso'),
               ('conflict', 'alteração concorrente'),
               ('failed to start', 'falha de inicialização do contêiner'),
               ('startup', 'falha de inicialização do contêiner'),
               ('invalid annotation', 'anotação inválida'),
               ('annotation', 'anotação rejeitada'),
               ('service account', 'conta de serviço'),
               ('image', 'imagem do contêiner'),
               ('quota', 'limite de cota')]
    return next((label for token, label in reasons if token in message), 'motivo não classificado; consulte os registros do Cloud Run')


def get_token(project):
    result = subprocess.run(['gcloud', 'auth', 'print-access-token', '--project='+project, '--quiet'],
                            capture_output=True, text=True, timeout=90, check=False)
    token = result.stdout.strip()
    if result.returncode or not token or any(c.isspace() for c in token):
        raise DeployError('Autenticação: não foi possível obter token da conta de serviço do build (código %s).' % result.returncode)
    return token


def request_json(url, token, method='GET', payload=None, stage='Consultar serviço'):
    data = json.dumps(payload, ensure_ascii=True).encode() if payload is not None else None
    request = Request(url, data=data, method=method, headers={'Authorization': 'Bearer '+token, 'Content-Type':'application/json', 'Accept':'application/json'})
    try:
        with urlopen(request, timeout=90) as response:
            return json.load(response)
    except HTTPError as error:
        try:
            detail = json.loads(error.read(128 * 1024)).get('error', {})
        except (ValueError, OSError, TypeError, AttributeError):
            detail = {}
        if not isinstance(detail, dict):
            detail = {}
        status = detail.get('status', '')
        # Fixed canonical statuses only.
        status = status if status in ('INVALID_ARGUMENT','PERMISSION_DENIED','UNAUTHENTICATED','NOT_FOUND','ABORTED','FAILED_PRECONDITION','ALREADY_EXISTS','RESOURCE_EXHAUSTED','UNAVAILABLE','INTERNAL','DEADLINE_EXCEEDED') else 'SEM_STATUS'
        reason = reason_from_message(detail.get('message', ''))
        raise DeployError(f'{stage}: HTTP {error.code} / {status}; {reason}.') from None
    except (URLError, TimeoutError):
        raise DeployError(f'{stage}: falha de conexão/timeout; não será repetida automaticamente uma gravação.') from None
    except (ValueError, UnicodeError):
        raise DeployError(f'{stage}: resposta JSON inválida.') from None


def wait_ready(url, token, accepted, image, timeout=600):
    generation = int(accepted.get('metadata', {}).get('generation', 0))
    if not generation:
        raise DeployError('Acompanhar revisão: API não retornou a geração; confirme o estado no console.')
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        current = request_json(url, token, stage='Acompanhar revisão')
        if int(current.get('metadata', {}).get('generation', 0)) != generation:
            raise DeployError('Acompanhar revisão: outra alteração detectada; consulte o console.')
        if current['spec']['template']['spec']['containers'][0]['image'] != image:
            raise DeployError('Acompanhar revisão: imagem desejada não corresponde à implantação.')
        status = current.get('status', {})
        ready = next((c for c in status.get('conditions', []) if c.get('type') == 'Ready'), {})
        if int(status.get('observedGeneration', 0)) == generation:
            if ready.get('status') == 'True' and status.get('latestReadyRevisionName') and status.get('latestReadyRevisionName') == status.get('latestCreatedRevisionName'):
                log('implantação concluída; revisão pronta.')
                return
            if ready.get('status') == 'False':
                reason = reason_from_message(ready.get('message', '') + ' ' + ready.get('reason', ''))
                raise DeployError('Acompanhar revisão: Cloud Run informou Ready=False; '+reason+'.')
        time.sleep(5)
    raise DeployError('Acompanhar revisão: prazo de 600 segundos excedido; confirme o estado no console.')


def main():
    parser = argparse.ArgumentParser()
    for option in ('project', 'region', 'service', 'image'):
        parser.add_argument('--' + option, required=True)
    args = parser.parse_args()
    prefix = f'{args.region}-docker.pkg.dev/{args.project}/cloud-run-source-deploy/{args.service}/{args.service}:'
    if (args.service != 'discreta-boutique' or args.region != 'us-east1' or not re.fullmatch(r'[a-z][a-z0-9-]{4,62}', args.project)
        or not args.image.startswith(prefix) or not re.fullmatch(r'[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}', args.image[len(prefix):])):
        raise DeployError('Destino ou imagem inesperados; implantação cancelada.')
    log('autenticando a conta de serviço (JSON, sem PyYAML).')
    token = get_token(args.project)
    url = f'https://{args.region}-run.googleapis.com/apis/serving.knative.dev/v1/namespaces/{args.project}/services/{args.service}'
    log('consultando configuração atual do serviço.')
    original = request_json(url, token)
    service, legacy = prepare_service(original, args.service, args.image)
    log('modo ' + ('migração da origem legada' if legacy else 'atualização de imagem') + '.')
    log('validando alteração (dry-run).')
    request_json(url+'?dryRun=all', token, 'PUT', service, 'Validar serviço')
    log('aplicando nova revisão com proteção de versão.')
    accepted = request_json(url, token, 'PUT', service, 'Implantar serviço')
    log('aguardando confirmação de prontidão da revisão.')
    wait_ready(url, token, accepted, args.image)


if __name__ == '__main__':
    try:
        main()
    except DeployError as error:
        log(str(error))
        sys.exit(1)
    except Exception as error:
        # Print the exception TYPE only: exception messages can include data.
        log('falha interna ('+type(error).__name__+'); nenhuma configuração será exibida.')
        sys.exit(1)
