"""Monitora o vemsite.com.br: páginas no ar, redirecionamentos, certificado, domínio e DNS.

Roda de hora em hora pelo GitHub Actions (.github/workflows/monitorar.yml). Se alguma
conferência falhar, o script termina com erro e o GitHub avisa por e-mail quem criou o
agendamento. Também roda no computador: python .github/monitorar.py
Usa só a biblioteca padrão do Python. Ao mudar DNS, hospedagem ou domínio de propósito,
atualize os valores esperados logo abaixo.
"""
import datetime as dt
import json
import os
import re
import socket
import ssl
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

DOMINIO = 'vemsite.com.br'
SITE = f'https://{DOMINIO}/'
IPS_GITHUB = {'185.199.108.153', '185.199.109.153', '185.199.110.153', '185.199.111.153'}
SERVIDORES_DNS = {'d.sec.dns.br', 'f.sec.dns.br'}
WWW_APONTA_PARA = 'italo-afr.github.io'
DIAS_CERTIFICADO = 14   # o certificado se renova sozinho com uns 30 dias de folga
DIAS_DOMINIO = 45       # o .br é renovado no Registro.br, com boleto ou cartão
AGENTE = 'monitor-vem-site/1.0 (+https://vemsite.com.br/)'

resultados = []


def registrar(ok, assunto, detalhe):
    resultados.append((ok, assunto, detalhe))
    print(('ok    ' if ok else 'FALHA ') + assunto + ': ' + detalhe, flush=True)


class SemRedirecionar(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def buscar(url, seguir=True, tentativas=3):
    """Devolve (status, cabeçalhos, texto). Tenta de novo para não alarmar por uma oscilação."""
    abridor = urllib.request.build_opener() if seguir else urllib.request.build_opener(SemRedirecionar)
    pedido = urllib.request.Request(url, headers={'User-Agent': AGENTE, 'Cache-Control': 'no-cache'})
    for tentativa in range(1, tentativas + 1):
        try:
            with abridor.open(pedido, timeout=20) as resposta:
                return resposta.status, resposta.headers, resposta.read().decode('utf-8', 'replace')
        except urllib.error.HTTPError as erro:
            if not seguir and 300 <= erro.code < 400:
                return erro.code, erro.headers, ''
            if tentativa == tentativas:
                return erro.code, erro.headers, ''
        except (urllib.error.URLError, OSError) as erro:
            if tentativa == tentativas:
                return 0, {}, str(erro)
        time.sleep(10)


def dns(nome, tipo):
    """Consulta pelo DNS público do Google (DNS sobre HTTPS)."""
    url = 'https://dns.google/resolve?' + urllib.parse.urlencode({'name': nome, 'type': tipo})
    status, _, texto = buscar(url)
    if status != 200:
        raise RuntimeError(f'DNS do Google respondeu {status}')
    return [r['data'].strip('"').rstrip('.') for r in json.loads(texto).get('Answer', [])
            if r.get('type') == {'A': 1, 'NS': 2, 'CNAME': 5, 'TXT': 16}[tipo]]


def conferir_paginas():
    status, _, inicio = buscar(SITE)
    ok = status == 200 and f'<link rel="canonical" href="{SITE}">' in inicio and 'Vem Site' in inicio
    registrar(ok, 'Página inicial', f'status {status}' + ('' if ok else ', conteúdo inesperado (fora do ar ou alterado?)'))
    status, _, mapa = buscar(SITE + 'sitemap.xml')
    urls = re.findall(r'<loc>([^<]+)</loc>', mapa)
    fora = []
    for url in urls:
        codigo, _, texto = buscar(url)
        if codigo != 200 or f'<link rel="canonical" href="{url}">' not in texto:
            fora.append(f'{url} ({codigo})')
    registrar(bool(urls) and not fora, 'Páginas do sitemap',
              f'{len(urls) - len(fora)} de {len(urls)} no ar' + (': ' + ', '.join(fora) if fora else ''))


def conferir_redirecionamentos():
    for origem in (f'http://{DOMINIO}/', f'https://www.{DOMINIO}/'):
        status, cabecalhos, _ = buscar(origem, seguir=False)
        destino = cabecalhos.get('Location', '') if status else ''
        registrar(status in (301, 308) and destino == SITE, f'Redirecionamento de {origem}', f'{status} para {destino or "nada"}')


def conferir_certificado():
    try:
        contexto = ssl.create_default_context()
        with socket.create_connection((DOMINIO, 443), timeout=20) as conexao:
            with contexto.wrap_socket(conexao, server_hostname=DOMINIO) as segura:
                vence = dt.datetime.fromtimestamp(ssl.cert_time_to_seconds(segura.getpeercert()['notAfter']), dt.timezone.utc)
        dias = (vence - dt.datetime.now(dt.timezone.utc)).days
        registrar(dias >= DIAS_CERTIFICADO, 'Certificado HTTPS', f'válido, vence em {dias} dias ({vence:%d/%m/%Y})')
    except (OSError, ssl.SSLError) as erro:
        registrar(False, 'Certificado HTTPS', f'inválido ou inacessível: {erro}')


def conferir_dominio():
    status, _, texto = buscar(f'https://rdap.registro.br/domain/{DOMINIO}')
    try:
        dados = json.loads(texto)
        data = next(e['eventDate'] for e in dados['events'] if e['eventAction'] == 'expiration')
        vence = dt.datetime.fromisoformat(data.replace('Z', '+00:00'))
        dias = (vence - dt.datetime.now(dt.timezone.utc)).days
        registrar(dias >= DIAS_DOMINIO, 'Domínio no Registro.br',
                  f'vence em {dias} dias ({vence:%d/%m/%Y})' + ('' if dias >= DIAS_DOMINIO else ': renove já'))
    except (ValueError, KeyError, StopIteration) as erro:
        registrar(False, 'Domínio no Registro.br', f'consulta falhou (status {status}): {erro}')


def conferir_dns():
    esperado = [
        ('Servidores DNS', DOMINIO, 'NS', lambda v: set(v) == SERVIDORES_DNS),
        ('Endereços do site (GitHub Pages)', DOMINIO, 'A', lambda v: set(v) == IPS_GITHUB),
        ('www', f'www.{DOMINIO}', 'CNAME', lambda v: v == [WWW_APONTA_PARA]),
        ('SPF', DOMINIO, 'TXT', lambda v: 'v=spf1 -all' in v),
        ('DMARC', f'_dmarc.{DOMINIO}', 'TXT', lambda v: any(x.startswith('v=DMARC1') and 'p=reject' in x for x in v)),
        ('Verificação do GitHub', f'_github-pages-challenge-italo-afr.{DOMINIO}', 'TXT', lambda v: bool(v)),
    ]
    for assunto, nome, tipo, confere in esperado:
        try:
            valores = dns(nome, tipo)
            registrar(confere(valores), f'DNS: {assunto}', ', '.join(sorted(valores)) or 'nenhum registro')
        except (RuntimeError, ValueError) as erro:
            registrar(False, f'DNS: {assunto}', f'consulta falhou: {erro}')


def main():
    conferir_paginas()
    conferir_redirecionamentos()
    conferir_certificado()
    conferir_dominio()
    conferir_dns()
    falhas = [r for r in resultados if not r[0]]
    resumo = os.environ.get('GITHUB_STEP_SUMMARY')
    if resumo:
        with open(resumo, 'a', encoding='utf-8') as arquivo:
            arquivo.write('| | Conferência | Resultado |\n|---|---|---|\n')
            arquivo.writelines(f'| {"✅" if ok else "❌"} | {a} | {d} |\n' for ok, a, d in resultados)
    print(f'\n{len(resultados) - len(falhas)} de {len(resultados)} conferências ok.')
    return 1 if falhas else 0


if __name__ == '__main__':
    sys.exit(main())
