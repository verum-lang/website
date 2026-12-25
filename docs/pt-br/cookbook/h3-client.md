---
title: Cliente HTTP/3
description: 'Configure opções, requisições e respostas de cliente HTTP/3 com `core.net.h3.client.H3Client` sobre a pilha QUIC em Verum puro.'
locale: "pt-br"
canonicalId: "cookbook/h3-client"
canonicalSha256: "18e7e772273ec313"
slug: "/pt-br/docs/cookbook/h3-client"
---

# Cliente HTTP/3 {#http-3-client}

As APIs de mensagens e quadros HTTP/3 operam sobre bytes de stream QUIC. `H3Client`
resolve o endereço do par e enfileira os streams unidirecionais iniciais de controle HTTP/3 e QPACK
em uma `H3Connection` em memória, enquanto seus ganchos de envio/recebimento do transporte de rede QUIC
ainda não estão conectados para trocar bytes com o par. Os
exemplos abaixo cobrem a configuração de opções e definições do cliente, a construção
de requisições e a inspeção de respostas em memória.

## Configurar um limite de seção de cabeçalhos {#configure-a-field-section-limit}

Anuncie um limite de 32 KiB nas seções de cabeçalhos não comprimidas que o par envia.
`H3Settings.defaults()` omite a configuração (`field_section_limit()` retorna
`Maybe.None`). Passar `0_u64` anuncia um limite finito de zero bytes; valores acima de
`QUIC_VARINT_MAX` (`2⁶² − 1`) retornam `H3Error.SettingOutOfRange`.

```verum
mount core.net.h3.settings.H3Settings;
mount core.net.h3.error.H3Error;

fn limited_settings() -> Result<H3Settings, H3Error> {
    H3Settings.defaults().with_field_section_limit(32768_u64)
}
```

Passe as configurações retornadas para `ClientOptions.default().with_settings(settings)`
antes de criar o cliente. `ClientOptions.default()` inicia com um repositório de confiança vazio
(`TrustStore.empty()`), ALPN `[b"h3"]`, `idle_timeout` de 30 segundos,
`connect_timeout` de 10 segundos e `verify_hostname: true`; chame
`ClientOptions.with_system_trust()` para carregar as âncoras de confiança do sistema quando disponíveis.

## Construir uma requisição {#build-a-request}

`H3Request.get(authority, path)` constrói uma requisição HTTPS GET. Use
`H3Request.post(authority, path, body)` para um corpo `List<Byte>` próprio e encadeie
`with_header(name, value)` para adicionar um `content-type` ou outro campo de cabeçalho.
`to_field_list()` emite primeiro os quatro pseudo-cabeçalhos da requisição (`:method`, `:scheme`,
`:authority`, `:path`), seguidos pelos cabeçalhos regulares na ordem de inserção.

```verum
mount core.net.h3.request.H3Request;

fn build_json_post(payload: List<Byte>) -> H3Request {
    H3Request.post("api.example.com", "/v1/items", payload)
        .with_header("content-type", "application/json")
}
```

Em um `H3Client`, `send(&req).await` enfileira a requisição no próximo stream
bidirecional do cliente e executa o ciclo de processamento até que chegue uma resposta ou `idle_timeout`
expire. Os métodos utilitários `get(path).await` e
`post(path, content_type, body).await` reutilizam a autoridade analisada da
URL da conexão.

## Ler uma resposta {#read-a-response}

Leia os campos públicos de `H3Response` diretamente: `status` é um `UInt16`, `body`
é uma `List<Byte>` própria e `headers` e `trailers` são listas de
valores `QpackHeaderField` (`name` e `value` em texto). Itere na ordem da lista quando
nomes de campo repetidos importarem. Uma lista `trailers` vazia representa uma resposta
sem seção de cabeçalhos finais (trailers).

```verum
mount core.net.h3.request.H3Response;

fn response_size(response: &H3Response) -> (UInt16, Int) {
    (response.status, response.body.len())
}
```

Ao construir uma resposta, use `H3Response.ok(body)` para o status `200_u16` ou
`H3Response.status(code)` para um código de status explícito. Anexe cabeçalhos com
`with_header(name, value)`. Você pode definir `body` e `trailers` antes de passar a
resposta para `H3Connection.send_response`. Consulte a
[visão geral do módulo HTTP/3](/pt-br/docs/stdlib/net/http3/).

## Transporte e retomada {#transport-and-resumption}

`H3Client.connect(url_text, opts).await` analisa uma URL `https` (retornando
`H3ClientError.UnsupportedScheme` para qualquer outro esquema), resolve o endereço do par
via `core.net.dns.resolve_async` (ou analisa um literal IPv6 entre colchetes
diretamente) e cria uma `H3Connection.new_client(opts.settings)` em memória.
Inspecione o estado resolvido com `authority()`, `peer_addr()` e
`selected_alpn()`.

`H3Client.connect_resumed(url_text, opts, session, early_data).await` primeiro
verifica `early_data.len()` em relação a `session.early_data_limit()`, retornando
`H3ClientError.EarlyDataTooLarge` em caso de estouro antes de delegar para
`H3Client.connect`. Enviar requisições, receber respostas do par e confirmar
a aceitação de early-data exigem um transporte de stream QUIC anexado; sem um,
`send`, `get` e `post` aguardam até `opts.idle_timeout` e retornam
`H3ClientError.Timeout`. Um limite de seção de cabeçalhos controla o dimensionamento de cabeçalhos HTTP/3
de forma independente do limite de early-data do tíquete.

## Erros {#errors}

```verum
public type H3ClientError is
      UrlParse(UrlError)
    | UnsupportedScheme(Text)
    | Resolve(Text)
    | Trust(TrustError)
    | Transport(Text)
    | Handshake(Text)
    | H3Layer(H3Error)
    | Timeout
    | EarlyDataTooLarge(Int)
    | Closed;
```

`H3Layer(_)` encapsula o modelo de erro da RFC 9114 §8.1 — consulte o
[catálogo de erros HTTP/3](/pt-br/docs/stdlib/net/http3/).

## Veja também {#see-also}

- [Quadros HTTP/3](/pt-br/docs/stdlib/net/http3/frames) — a camada de fio
  que `H3Client` emite.
- [QPACK](/pt-br/docs/stdlib/net/http3/qpack) — como cabeçalhos de requisição são comprimidos.
- [`core.net.quic.api.QuicClient`](/pt-br/docs/cookbook/quic-client) — o
  transporte subjacente.
