---
title: "Cliente HTTP/3"
description: "Envie requisições HTTP/3 sobre QUIC com core.net.http3.Http3Client e configure definições, enquadramento e requisições HTTP/3 de baixo nível com core.net.h3."
locale: "pt-br"
canonicalId: "cookbook/h3-client"
canonicalSha256: "41be3db62a011dfb"
slug: "/pt-br/docs/cookbook/h3-client"
---

# Cliente HTTP/3 {#http-3-client}

Verum oferece ferramental de cliente HTTP/3 em duas camadas:

- **`core.net.http3.client.Http3Client`** — cliente HTTP/3 de ponta a ponta em Verum puro sobre `QuicConnection` (RFC 9114 + RFC 9204 QPACK), pronto para discar para servidores QUIC ativos e trocar requisições e respostas HTTP/3.
- **`core.net.h3`** — enquadramento HTTP/3 canônico no nível de rede (`core.net.h3.frame`), `SETTINGS` (`H3Settings`), `H3Request` / `H3Response`, `H3Connection` e a fachada em memória `core.net.h3.client.H3Client`.

`core.net.http3.error.Http3ErrorCode` é uma reexportação direta de
`core.net.h3.error.H3ErrorCode`, e as constantes de rede de quadro / `SETTINGS`
residem em `core.net.h3.frame`.

## Início rápido {#quick-start}

Configure `H3Settings` da RFC 9114, construa um `H3Request`, codifique-o em
campos de cabeçalho QPACK e faça o parse de volta com `parse_request_from_fields`:

```verum
mount core.net.h3.request.{H3Request, parse_request_from_fields};
mount core.net.h3.settings.{H3Settings};

fn main() {
    let settings = H3Settings.defaults()
        .with_field_section_limit(16384_u64)
        .unwrap();
    assert_eq(settings.field_section_limit(), Maybe.Some(16384_u64));

    let req = H3Request.get("api.verum-lang.org", "/v1/health")
        .with_header("accept", "application/json");
    let fields = req.to_field_list();
    let parsed = parse_request_from_fields(&fields, List.new()).unwrap();
    let (_, _, authority, path, _, _) = parsed.into_parts();
    assert_eq(authority, "api.verum-lang.org");
    assert_eq(path, "/v1/health");
    print(f"h3-client ok: {authority}{path}");
}
```

## Requisições HTTP/3 de ponta a ponta com `Http3Client` {#end-to-end-http-3-requests-with-http3client}

`Http3Client.connect(&peer, config).await?` estabelece uma conexão QUIC
(adicionando ALPN `"h3"` automaticamente se `config.alpn` estiver vazio), abre os três
streams unidirecionais da RFC 9114 §6.2 (controle com `SETTINGS`, codificador QPACK
e decodificador QPACK) e retorna um handle de cliente reutilizável.

Envie requisições com `client.request(method, &path, &headers, body_slice).await?`
e encerre de forma limpa com `client.close().await?`:

```verum
mount core.collections.list.{List};
mount core.net.addr.{SocketAddr};
mount core.net.dns.{resolve_async};
mount core.net.http.{Method};
mount core.net.http2.hpack.{HeaderField};
mount core.net.http3.client.{Http3Client, Http3Response};
mount core.net.quic.{QuicConfig};
mount core.time.duration.{Duration};

async fn fetch_and_post(host: &Text, port: Int) -> Result<Text, Text> {
    let addrs = resolve_async(host, port).await.map_err(|e| f"dns: {e}")?;
    let peer: SocketAddr = addrs.first()
        .ok_or("dns returned no addresses")?;

    let alpn: [Text; 1] = ["h3"];
    let config = QuicConfig.client(host)
        .with_alpn(&alpn)
        .with_max_idle_timeout(Duration.from_secs(30));

    let client = Http3Client.connect(&peer, config)
        .await
        .map_err(|e| f"h3 connect: {e}")?;

    // 1. Requisição GET
    let get_headers: List<HeaderField> = [
        HeaderField.new("accept", "application/json"),
    ];
    let get_resp: Http3Response = client
        .request(Method.Get, &"/v1/health", &get_headers, &[])
        .await
        .map_err(|e| f"h3 GET: {e}")?;
    print(f"GET /v1/health -> {get_resp.status.code()} ({get_resp.body.len()} bytes)");

    // 2. Requisição POST com payload JSON
    let payload: Text = "{\"name\":\"widget\"}";
    let post_headers: List<HeaderField> = [
        HeaderField.new("content-type", "application/json"),
        HeaderField.new("accept", "application/json"),
    ];
    let post_resp: Http3Response = client
        .request(Method.Post, &"/v1/items", &post_headers, payload.as_bytes())
        .await
        .map_err(|e| f"h3 POST: {e}")?;

    let body_text = Text.from_utf8_lossy(post_resp.body.as_slice());

    client.close().await.map_err(|e| f"h3 close: {e}")?;
    Result.Ok(body_text)
}
```

Inspecione `Http3Response` diretamente por meio de seus campos públicos:

| Campo | Tipo | Descrição |
| --- | --- | --- |
| `status` | `StatusCode` | Status HTTP decodificado (`resp.status.code()`, `resp.status.is_success()`). |
| `headers` | `List<HeaderField>` | Cabeçalhos de resposta na ordem de rede (`h.name()`, `h.value()`). |
| `body` | `List<Byte>` | Payload completo da resposta remontado a partir dos quadros `DATA`. |
| `trailers` | `List<HeaderField>` | Cabeçalhos finais (*trailers*) enviados após `DATA`, se houver. |

## Tratando `Http3Error` e códigos de erro de rede {#handling-http3error-and-wire-error-codes}

As operações de `Http3Client` retornam `Result<T, Http3Error>` (`core.net.http3.error`).
Faça `match` nas variantes de `Http3Error` e compare `Http3ErrorCode` com as
constantes da RFC 9114 §8.1 e da RFC 9204 §6:

```verum
mount core.net.http3.error.{Http3Error, Http3ErrorCode};

fn is_retryable_h3(err: &Http3Error) -> Bool {
    match err {
        Http3Error.StreamError { code, .. } =>
            code.value() == Http3ErrorCode.H3_REQUEST_REJECTED
                || code.value() == Http3ErrorCode.H3_REQUEST_CANCELLED,
        Http3Error.ConnectionError { code, .. } =>
            code.value() == Http3ErrorCode.H3_EXCESSIVE_LOAD,
        _ => false,
    }
}
```

As variantes de `Http3Error` são `ConnectionError { code, reason }`,
`StreamError { stream_id, code, reason }`, `FrameError(Text)`,
`QpackError(Text)`, `ResponseWriter(H3Error)`, `NeedMore` e `Closed`.

## Configurações, requisições e enquadramento `core.net.h3` de baixo nível {#low-level-core-net-h3-settings-requests-and-framing}

Use `core.net.h3` diretamente ao construir máquinas de estado HTTP/3 personalizadas,
testar codecs de rede QPACK / quadro ou conduzir `H3Connection` sobre seu próprio
transporte.

### Configurar um limite de seção de cabeçalhos {#configure-a-field-section-limit}

Anuncie um limite de 32 KiB nas seções de cabeçalhos não comprimidas enviadas pelo par.
`H3Settings.defaults()` omite a configuração (`field_section_limit()` retorna
`Maybe.None`). Passar `0_u64` anuncia um limite finito de zero bytes; valores
acima de `QUIC_VARINT_MAX` (2⁶² − 1) retornam `H3Error.SettingOutOfRange`.

```verum
mount core.net.h3.settings.{H3Settings};
mount core.net.h3.error.{H3Error};

fn limited_settings() -> Result<H3Settings, H3Error> {
    H3Settings.defaults().with_field_section_limit(32768_u64)
}
```

Passe as configurações retornadas para `ClientOptions.default().with_settings(settings)`
ao configurar a struct de opções `core.net.h3.client`. `ClientOptions.default()`
inicia com um repositório de confiança vazio (`TrustStore.empty()`), ALPN `[b"h3"]`,
`idle_timeout` de 30 segundos, `connect_timeout` de 10 segundos e
`verify_hostname: true`; chame `ClientOptions.with_system_trust()` para carregar
âncoras de confiança do sistema quando disponíveis.

### Construir um `H3Request` e inspecionar um `H3Response` {#build-an-h3request-and-inspect-an-h3response}

`H3Request.get(authority, path)` constrói uma requisição HTTPS GET. Use
`H3Request.post(authority, path, body)` para um corpo próprio `List<Byte>` e
encadeie `with_header(name, value)` para adicionar cabeçalhos regulares. `to_field_list()`
emite os quatro pseudo-cabeçalhos de requisição (`:method`, `:scheme`, `:authority`,
`:path`) primeiro, seguidos pelos cabeçalhos regulares na ordem de inserção.

```verum
mount core.net.h3.request.{H3Request, H3Response};

fn build_json_post(payload: List<Byte>) -> H3Request {
    H3Request.post("api.example.com", "/v1/items", payload)
        .with_header("content-type", "application/json")
}

fn response_size(response: &H3Response) -> (UInt16, Int) {
    (response.status, response.body.len())
}
```

Em `H3Response`, `status` é `UInt16`, `body` é `List<Byte>` e `headers` /
`trailers` são `List<QpackHeaderField>`. Construa respostas com
`H3Response.ok(body)` ou `H3Response.status(code)` mais `.with_header(name, value)`.

### Fachada em memória `H3Client` e verificações de retomada {#h3client-in-memory-facade-and-resumption-checks}

:::note{title="Http3Client vs. core.net.h3.client.H3Client"}

Use `core.net.http3.client.Http3Client` (primeira seção acima) para requisições
de rede reais sobre QUIC. `core.net.h3.client.H3Client` resolve o endereço do
par e prepara uma `H3Connection.new_client(opts.settings)` em memória
(expondo `authority()`, `peer_addr()` e `selected_alpn()`), enquanto seus
ganchos de envio/recebimento de transporte QUIC não estão conectados para trocar
bytes com o par — chamar `send`, `get` ou `post` aguarda até `opts.idle_timeout`
e retorna `H3ClientError.Timeout`.

:::

`H3Client.connect(url_text, opts).await` valida uma URL `https` (retornando
`H3ClientError.UnsupportedScheme` para qualquer outro esquema) e resolve o par
via `core.net.dns.resolve_async` (ou analisa um literal IPv6 entre colchetes diretamente).
`H3Client.connect_resumed(url_text, opts, session, early_data).await` primeiro
verifica `early_data.len()` em relação a `session.early_data_limit()`, retornando
`H3ClientError.EarlyDataTooLarge` em estouro antes de delegar para `connect`.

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

## Veja também {#see-also}

- [Visão geral do módulo HTTP/3](/pt-br/docs/stdlib/net/http3/) — códigos de erro e máquina de estados de conexão.
- [Quadros HTTP/3](/pt-br/docs/stdlib/net/http3/frames) — codificação de quadros de rede e constantes `SETTINGS`.
- [QPACK](/pt-br/docs/stdlib/net/http3/qpack) — como cabeçalhos de requisição e resposta são comprimidos.
- [Cliente QUIC](/pt-br/docs/cookbook/quic-client) — o transporte `QuicConnection` subjacente.
- [Servidor HTTP/3](/pt-br/docs/cookbook/h3-server) — a contraparte de servidor.
