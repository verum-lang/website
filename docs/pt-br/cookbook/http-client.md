---
title: Cliente HTTP
description: Faça requisições GET/POST tipadas com Http1Client, TLS, cabeçalhos e retentativas.
locale: "pt-br"
canonicalId: "cookbook/http-client"
canonicalSha256: "19b20be92a5828b2"
slug: "/pt-br/docs/cookbook/http-client"
---

# Cliente HTTP {#http-client}

:::info{title="Cliente HTTP/1.1 entregue e ponto de extensão substituível HttpClient"}
`core.net.http` define o vocabulário HTTP — `Request`, `Response`,
`Headers`, `Method`, `StatusCode`, `Version`, `HttpUrl`, `Cookie`,
`ClientConfig`, `HttpPoolConfig`, `HttpError` — e o protocolo do cliente:

```verum
public type HttpClient is protocol {
    async fn send(&self, request: Request) -> Result<Response, HttpError>;
};
```

`core.net.http1_client.Http1Client` (reexportado como
`core.net.Http1Client`) implementa `HttpClient` em Verum puro sobre
`TcpStream` (`http://`) e TLS 1.3 em Verum puro via `TlsStream`
(`https://`), com suporte a `Content-Length`, decodificação de transferência em partes (chunked),
respostas provisórias 1xx, timeouts e redirecionamentos configuráveis (removendo os
cabeçalhos `Authorization`, `X-Vault-Token` e `Cookie` entre origens diferentes).

`Http1Client` atualmente envia `Connection: close` por requisição (ainda não há
reutilização de conexões entre requisições). Para injeção de dependência e
testes offline, você também pode declarar um `context Http` da aplicação apoiado
por `Http1Client` em produção e um mock em testes. HTTP/2
(`core.net.http2`) e HTTP/3 (`core.net.http3` / `core.net.h3`) são
camadas de protocolo de rede separadas.
:::

### GET simples {#simple-get}

```verum
mount core.net.{Http1Client, HttpError};

async fn fetch(url: Text) -> Result<Text, HttpError> {
    let client = Http1Client.new();
    let resp = client.get(url).await?;
    Result.Ok(resp.body_text())      // síncrono: o corpo já está em buffer
}

async fn run_get() {
    let body = fetch("https://example.com/").await.unwrap();
    print(body);
}
```

Para verificar a construção do cliente e da requisição localmente sem abrir um socket de rede:

```verum
mount core.net.{Http1Client, Method, Request};

fn main() {
    let _client = Http1Client.new();
    let req = Request.get("https://example.com/");
    assert(req.method is Method.Get);
    print("http1 request ok");
}
```

### POST JSON {#post-json}

`core.net.http.HttpError` descreve falhas de **transporte**
(`ConnectionFailed`, `DnsError`, `Timeout`, `InvalidUrl`,
`InvalidResponse`, `IoFailure`, `TlsError`, `TooManyRedirects`,
`BodyTooLarge`). Códigos de status HTTP como `401` ou `429` são trocas HTTP
válidas, portanto chamadores que ramificam por códigos de status envolvem `HttpError` em um
tipo de erro da aplicação:

```verum
mount core.base.env;
mount core.encoding.json;
mount core.encoding.json.JsonValue;
mount core.net.{Http1Client, HttpClient, HttpError, Request};

type ApiError is
    | MissingToken
    | Transport(HttpError)
    | Unauthorized
    | RateLimited { retry_after_secs: Int }
    | Status(Int)
    | BadPayload(Text);

async fn create_user(
    client: &Http1Client,
    name: &Text,
    email: &Text,
) -> Result<JsonValue, ApiError> {
    let token = env.var(&"API_TOKEN").map_err(|_| ApiError.MissingToken)?;
    let auth = f"Bearer {token}";
    let payload = f"{\"name\": \"{name}\", \"email\": \"{email}\"}";

    let req = Request.post("https://api.example.com/users")
        .header(&"Authorization", &auth)
        .body_json(payload);

    let resp = client.send(req)
        .await
        .map_err(|e| ApiError.Transport(e))?;

    match resp.status_code().code() {
        200..=299 => {
            let text = resp.body_text();
            json.parse(&text).map_err(|e| ApiError.BadPayload(f"{e}"))
        }
        401 => Result.Err(ApiError.Unauthorized),
        429 => {
            // `Headers.get` retorna o primeiro valor como `Maybe<&Text>`;
            // `get_all` retorna todas as ocorrências.
            let retry = resp.headers().get(&"Retry-After")
                .and_then(|s| s.parse_int().ok())
                .unwrap_or(60);
            Result.Err(ApiError.RateLimited { retry_after_secs: retry })
        }
        code => Result.Err(ApiError.Status(code)),
    }
}
```

### Configuração do cliente {#client-configuration}

Configure timeouts, limites de redirecionamento, cabeçalhos padrão e o
cabeçalho `User-Agent` com `core.net.http.ClientConfig` e passe-o para
`Http1Client.with_config`:

```verum
mount core.net.{ClientConfig, Http1Client, HttpPoolConfig};

fn build_client() -> Http1Client {
    let pool = HttpPoolConfig.new()
        .with_max_idle(32)
        .with_max_per_host(8)
        .with_idle_timeout_ms(60_000);

    let config = ClientConfig.new()
        .with_timeout_ms(10_000)
        .with_connect_timeout_ms(5_000)
        .with_max_redirects(3)
        .with_follow_redirects(true)
        .with_user_agent("my-tool/1.0")
        .with_default_header(&"Accept", &"application/json")
        .with_pool(pool);

    Http1Client.with_config(config)
}
```

`HttpPoolConfig` é mantido em `ClientConfig` para transportes `HttpClient`
personalizados que implementam pooling; o próprio `Http1Client` atualmente envia
`Connection: close` por requisição.

### Cliente TLS {#tls-client}

Personalize certificados raiz, versão mínima de TLS e protocolos ALPN
com `core.net.tls.{TlsConfig, TlsVersion, TlsConnector, SystemCerts}`.
Anexe `TlsConfig` diretamente a `Http1Client` via
`.with_tls_config(tls)`, ou envolva um `TcpStream` manualmente com
`TlsConnector.from_config(tls)`:

```verum
mount core.net.Http1Client;
mount core.net.tls.{SystemCerts, TlsConfig, TlsConnector, TlsVersion};

fn build_tls_client() -> (Http1Client, TlsConnector) {
    let tls = TlsConfig.client()
        .with_root_certs(SystemCerts.load())
        .with_min_version(TlsVersion.Tls12)
        .with_alpn(["http/1.1"]);

    let client = Http1Client.new().with_tls_config(tls.clone());
    let connector = TlsConnector.from_config(tls);
    (client, connector)
}
```

### Retentativas com backoff exponencial {#retries-with-exponential-backoff}

Para falhas HTTP assíncronas transitórias, tente novamente com atraso exponencial limitado
usando `core.async.timer.sleep_ms`:

```verum
mount core.async.timer.sleep_ms;
mount core.net.{Http1Client, HttpError};

async fn robust_get(client: &Http1Client, url: Text) -> Result<Text, HttpError> {
    let max_attempts = 5;
    let mut delay_ms = 200;
    let max_delay_ms = 5_000;
    let mut attempt = 0;

    loop {
        match client.get(url.clone()).await {
            Result.Ok(resp) => return Result.Ok(resp.body_text()),
            Result.Err(err) => {
                attempt += 1;
                if attempt >= max_attempts {
                    return Result.Err(err);
                }
                sleep_ms(delay_ms).await;
                delay_ms = (delay_ms * 2).min(max_delay_ms);
            }
        }
    }
}
```

Para laços de retentativa síncronos que retornam `Result<T, Text>`,
`core.async.spawn_with.execute_with_retry_config(f, RetryConfig.new(5, 200, 5_000, 2))`
fornece um auxiliar embutido de backoff exponencial com
`backoff_factor` inteiro.

### Download {#download}

:::caution{title="Downloads são armazenados em buffer"}
`Response` armazena o corpo completo em buffer na memória. Use `resp.body_bytes()`
para emprestar `&[Byte]`, `resp.body_text()` para decodificar como `Text`, ou
`resp.into_body()` para assumir a posse de `List<Byte>`. Leia
`resp.headers()` antes de chamar `into_body()`. `Http1Client` impõe um
limite de 32 MiB para o corpo da resposta e retorna `HttpError.BodyTooLarge` acima desse
limite.
:::

```verum
mount core.io.file;
mount core.io.path.Path;
mount core.net.Http1Client;

async fn download(client: &Http1Client, url: Text, dst: &Path) -> Result<(), Text> {
    let resp = client.get(url).await.map_err(|e| f"{e}")?;
    if !resp.is_success() {
        return Result.Err(f"HTTP {resp.status_code().code()}");
    }
    // `core.io.file.write_bytes` é uma função livre que recebe `&Text`.
    file.write_bytes(&dst.to_text(), resp.body_bytes()).map_err(|e| f"{e}")?;
    Result.Ok(())
}
```

### Testes — injetar um mock {#testing-inject-a-mock}

Como `HttpClient` é um protocolo, qualquer chamador genérico (ou `context`
da aplicação) pode aceitar uma implementação mock em memória nos testes sem
abrir um socket:

```verum
mount core.net.{HttpClient, HttpError, Request, Response};
mount core.net.weft.response_ext.resp_text;

type MockHttp is {
    responses: Map<Text, Response>,
};

implement HttpClient for MockHttp {
    async fn send(&self, request: Request) -> Result<Response, HttpError> {
        let (_method, url, _ver, _headers, _body) = request.into_parts();
        match self.responses.get(url.clone()) {
            Maybe.Some(resp) => Result.Ok(resp.clone()),
            Maybe.None => Result.Err(HttpError.InvalidResponse(f"unmocked URL: {url}")),
        }
    }
}

async fn fetch_text<C: HttpClient>(client: &C, url: Text) -> Result<Text, HttpError> {
    let resp = client.send(Request.get(url)).await?;
    Result.Ok(resp.body_text())
}

@test
async fn uses_mock_response() {
    let mut responses: Map<Text, Response> = Map.new();
    responses.insert("https://example.test/a", resp_text("A"));
    let mock = MockHttp { responses: responses };

    let body = fetch_text(&mock, "https://example.test/a").await.unwrap();
    assert_eq(body, "A");
}
```

### Veja também {#see-also}

- **[`stdlib/net`](/pt-br/docs/stdlib/net)** — `Http1Client`, `Request`,
  `Response`, `ClientConfig` e configuração de TLS.
- **[`stdlib/http2`](/pt-br/docs/stdlib/http2)** — enquadramento HTTP/2 e HPACK.
- **[Resiliência](/pt-br/docs/cookbook/resilience)** — retentativas, disjuntores (circuit breakers), timeouts.
- **[Servidor HTTP](/pt-br/docs/cookbook/http-server)** — o lado do servidor.
