---
title: Servidor HTTP
description: Um servidor HTTP tipado mínimo — roteamento, injeção de dependência por contexto, encerramento gracioso, middleware e TLS.
locale: "pt-br"
canonicalId: "cookbook/http-server"
canonicalSha256: "012f72b190edea47"
slug: "/pt-br/docs/cookbook/http-server"
---

# Servidor HTTP {#http-server}

Um servidor HTTP compacto, porém real: rotas tipadas, dependências injetadas
por contexto, encerramento gracioso, respostas JSON e ganchos para
middleware e TLS. Construído sobre [`stdlib/net`](/pt-br/docs/stdlib/net).

:::caution{title="Cobertura de backend"}

A flag atômica compartilhada de drenagem é coberta por verificações do interpretador e de receptor
nativo. Isso não comprova todo o ciclo de vida do servidor. Tratamento de requisições,
timeouts, cancelamento e limpeza de recursos precisam de verificações por meio do backend
selecionado; a limpeza nativa de guardas continua incompleta. Consulte
[Listener](/pt-br/docs/stdlib/net/weft/listener) e
[cobertura de backend assíncrono](/pt-br/docs/stdlib/async).

:::


## Exemplo mínimo funcional {#minimum-working-example}

```verum
mount core.net.tcp.*;
mount core.net.http.*;
mount core.io.*;
mount core.async.*;

async fn serve() using [Database, Logger, Network] {
    let listener = TcpListener.bind("0.0.0.0:8080").await?;
    Logger.info("listening on :8080");

    nursery(on_error: wait_all) {
        loop {
            let (stream, peer) = listener.accept_async().await?;
            spawn handle(stream, peer);
        }
    }
    Result.Ok(())
}

async fn handle(mut stream: TcpStream, peer: SocketAddr)
    -> Result<(), Error>
    using [Database, Logger]
{
    let req = read_request(&mut stream).await?;
    Logger.info(f"{peer} {req.method} {req.path}");
    let resp = route(req).await.unwrap_or_else(error_response);
    write_response(&mut stream, &resp).await?;
    Result.Ok(())
}

fn error_response(e: Error) -> Response {
    // O construtor de 500 é `internal_server_error`; o construtor do corpo
    // é `.body(..)`, não `.with_body(..)`.
    Response.new(StatusCode.internal_server_error())
        .body(f"error: {e}".into_bytes())
}
```

A `nursery` envolve o laço de aceitação para que cada manipulador gerado
seja concluído antes de `serve` retornar. Consulte
[cookbook/nursery](/pt-br/docs/cookbook/nursery).

## Roteamento {#routing}

```verum
async fn route(req: Request) -> Result<Response, Error>
    using [Database]
{
    match (req.method, req.path) {
        // Rotas estáticas. Os construtores de resposta são FUNÇÕES LIVRES em
        // `core/net/weft/response_ext.vr`, não métodos de `Response`.
        (Method.Get, "/health") =>
            Result.Ok(resp_text("OK\n")),

        (Method.Get, "/version") =>
            Result.Ok(resp_json(json.stringify(&version_value()))),

        // Rotas dinâmicas
        (Method.Get, path) if path.starts_with("/users/") => {
            let id: Int = path.strip_prefix("/users/").unwrap()
                .parse_int()
                .ok_or(Error.BadRequest)?;
            handle_get_user(id).await
        }

        (Method.Post, "/users") => handle_create_user(req).await,

        (Method.Delete, path) if path.starts_with("/users/") => {
            let id: Int = path.strip_prefix("/users/").unwrap()
                .parse_int()
                .ok_or(Error.BadRequest)?;
            handle_delete_user(id).await
        }

        _ => Result.Ok(Response.new(StatusCode.not_found())),
    }
}
```

Para qualquer caso além de roteamento trivial, use uma biblioteca de roteamento (por exemplo, o
cog `http_router`) que suporte parâmetros de caminho, middleware e
rotas com expressões regulares.

## Respostas JSON com literais marcados {#json-responses-with-tagged-literals}

`find_user` é um auxiliar próprio seu — o contexto `Database` é
deliberadamente restrito (`query`, `execute`, `begin`, `commit`,
`rollback`, `is_connected`), e as consultas de domínio ficam acima dele:

```verum
fn find_user(id: Int) -> Result<Maybe<User>, Text> using [Database] {
    let rows = Database.query("SELECT id, name, email FROM users WHERE id = $1",
                              [f"{id}"])?;
    Result.Ok(rows.first().map(User.from_row))
}
```

```verum
async fn handle_get_user(id: Int) -> Result<Response, Error>
    using [Database]
{
    match find_user(id)? {
        Maybe.Some(u) => {
            let body = json#"""
                {
                    "id":    ${u.id},
                    "name":  ${u.name},
                    "email": ${u.email}
                }
            """.into_bytes();
            Result.Ok(Response.new(StatusCode.ok())
                .header("content-type", "application/json")
                .body(body))
        }
        Maybe.None => Result.Ok(Response.new(StatusCode.not_found())),
    }
}
```

`json#"""..."""` interpola `${…}` com emenda segura contra injeção —
o validador JSON distingue onde fica uma posição de valor versus uma posição
de chave. Consulte
[language/tagged-literals](/pt-br/docs/language/tagged-literals#interpolation-expr-inside-tagged-literals).

## Análise de requisições {#request-parsing}

### Parâmetros de consulta {#query-parameters}

```verum
let filter = req.query_param(&"filter").unwrap_or("all");
let limit: Int = req.query_param(&"limit")
    .and_then(|s| s.parse_int())
    .unwrap_or(100);
```

### Corpo JSON {#json-body}

```verum
mount core.net.weft.handler.{WeftRequest};
mount core.net.weft.response_ext.{resp_text, resp_json, resp_bad_request};
mount core.encoding.json;

async fn handle_create_user(req: WeftRequest) -> Result<Response, Error>
    using [Database]
{
    // Uma requisição de servidor carrega seu corpo como um CAMPO; não há
    // `read_body()` nem `read_body_limited(n)` — verifique o comprimento
    // você mesmo.
    let body = req.body_bytes();
    if body.len() > 1024 * 64 {
        return Result.Ok(resp_bad_request());
    }
    // `json.parse` recebe TEXT; a entrada para bytes é `json.decode_bytes`.
    // Ambos retornam um `JsonValue` — não há decodificação tipada em uma única chamada
    // neste caminho, assim como não há codificação tipada em uma única chamada no
    // lado da resposta, portanto leia os campos de que precisa a partir do valor.
    let doc = json.decode_bytes(body)?;
    let payload = CreateUserRequest.from_json(&doc)?;   // seu auxiliar
    let user = create_user(&payload)?;      // seu auxiliar, sobre Database.execute
    Result.Ok(resp_json(json.stringify(&user_to_json(&user))))
}
@derive(Deserialize)
type CreateUserRequest is {
    name:  Text { !self.is_empty() && self.len() <= 128 },
    email: EmailAddr,
};
```

:::note{title="Quatro nomes nesta página não eram reais, e o de JSON muda o seu código"}
Corrigidos, cada um verificado em relação a `core/`:

* **`Response.json(value)` não existe, e nada serializa um
  registro para você.** `resp_json(body: Text)` recebe **texto** JSON já
  construído — define o tipo de conteúdo e nada mais. Construa um
  `JsonValue` e aplique `json.stringify` nele (`core/encoding/json.vr`); não
  há ida e volta com `@derive(Serialize)` no caminho de resposta. Esta é
  a correção com maior probabilidade de alterar o que você escreve.
* `Response.with_body(..)` não é um método. Os construtores são funções
  livres: `resp_status`, `resp_ok`, `resp_text`, `resp_json`,
  `resp_not_found`, `resp_bad_request`, `resp_internal_error`,
  `resp_with_header`, `resp_with_body_text`, `resp_with_body_bytes`.
* `.into_ok()` não existe em lugar nenhum. Escreva `Result.Ok(..)`.
* `req.read_body_limited(n)` não existe; leia o corpo e verifique seu
  comprimento você mesmo.

Os exemplos usam estas grafias de API:

* **`req.uri` não existe.** Um manipulador de servidor recebe um
  `WeftRequest`, cujos campos são `method`, `path`, `raw_query`,
  `headers`, `body`, `path_params`, `peer_addr`. Assim, `req.uri.path()` é
  `req.path`, e `req.uri.query_param(..)` é `req.query_param(&..)` —
  um método na própria requisição.
* **`req.read_body()` também não existe.** O corpo é um campo;
  `req.body_bytes()` e `req.body_text()` o leem.
* **`StatusCode.internal_error()` é `internal_server_error()`.** Os
  construtores nomeados são `ok`, `created`, `no_content`, `bad_request`,
  `unauthorized`, `forbidden`, `not_found`, `internal_server_error`.
* **Os construtores de `Response` são `.header(name, value)` e `.body(bytes)`**
  — o prefixo `with_` pertence às funções livres `resp_with_*`,
  que recebem a resposta como primeiro argumento.

`StatusCode.ok()`, `Method.Get`, `json.parse` e `@derive(Deserialize)`
EXISTEM e permanecem inalterados.
:::

:::danger{title="O SEGUNDO cabeçalho em uma resposta não sobrevive ao Nível 0"}
Verificado, e o limite é exato — o primeiro funciona:

```verum
Response.new(StatusCode.ok()).header("a", "1")              // funciona
Response.new(StatusCode.ok()).header("a", "1").header("b", "2")
// Null pointer dereference: op=opcode 0x63 at Headers.set (pc=24)
```

`Headers.set` remove qualquer entrada existente com `self.entries.retain(…)`
antes de inserir, e `List.retain` em uma lista NÃO VAZIA falha nesse
opcode — um registro de usuário de doze linhas com um campo `List` reproduz o problema
sem nenhum tipo da stdlib envolvido. Em uma lista vazia o corpo do laço
nunca executa, motivo pelo qual o primeiro cabeçalho funciona.

Isso leva os construtores livres junto: `resp_with_header`,
`resp_with_body_text` e `resp_with_body_bytes` todos chegam a `set`, e
os de corpo também gravam `content-length`, de modo que são uma segunda escrita por
si sós. `Headers.append` (que apenas faz push) funciona, assim como
ler com `headers.get` / `get_all`.

`Response.header` em si foi corrigido: antes chamava um `Headers.insert`
que não existe e entrava em pânico com uma lista candidata de mapas.
:::

O refinamento em `name` valida no momento da desserialização — corpos
com um nome vazio ou longo demais são rejeitados antes de chegarem ao
manipulador.

### Leitura de cabeçalhos {#header-reading}

```verum
let ua = req.headers.get("user-agent").unwrap_or("unknown");
let auth = req.headers.get("authorization")
    .and_then(|h| h.strip_prefix("Bearer "))
    .ok_or(Error.Unauthorized)?;
```

## Encerramento gracioso {#graceful-shutdown}

No Linux e no macOS, um servidor pode aguardar por SIGINT ou SIGTERM enquanto seu laço de aceitação executa. Escolha esses dois sinais explicitamente se SIGHUP dever continuar significando “recarregar configuração”.

```verum
mount core.signal.{wait_for, SignalStreamError};
mount core.sys.signal.Signal;

async fn server_stop_signal() -> Result<Signal, SignalStreamError> {
    let watched = [Signal.Int, Signal.Term];
    wait_for(&watched).await
}
```

Execute `server_stop_signal()` em paralelo ao laço de aceitação. Em `Ok(signal)`, chame `shutdown.initiate()` no controlador `GracefulShutdown` do servidor e pare de aceitar novas conexões. Trate `Err(error)` como uma falha ao monitorar sinais. Mantenha a guarda `shutdown.track()` de cada conexão viva até que seu manipulador termine e, em seguida, aguarde `shutdown.wait_drained(timeout)` antes de retornar. Consulte a [referência de assinatura de sinais](../stdlib/signal.md).

## Contrapressão {#backpressure}

Limite conexões concorrentes com um `Semaphore`:

```verum
let sem = Semaphore.new(1000);

nursery {
    loop {
        let (stream, peer) = listener.accept_async().await?;
        let permit = sem.acquire().await;      // bloqueia quando cheio
        spawn async move {
            handle(stream, peer).await
                .unwrap_or_else(log_error);
            drop(permit);
        };
    }
}
```

Com 1000 vagas, a requisição 1001 entra na fila do backlog `SYN` do TCP até
que o semáforo libere uma permissão.

## Middleware {#middleware}

Um padrão simples de cadeia de middleware:

```verum
type Middleware is fn(Request, Next) -> Future<Output = Result<Response, Error>>
    using [Database, Logger];

type Next is fn(Request) -> Future<Output = Result<Response, Error>>
    using [Database, Logger];

async fn with_logging(req: Request, next: Next) -> Result<Response, Error>
    using [Logger]
{
    let start = Clock.now();
    let resp = next(req.clone()).await;
    let elapsed = Clock.now() - start;

    match &resp {
        Result.Ok(r)  => Logger.info(f"{req.method} {req.path} {r.status} {elapsed}"),
        Result.Err(e) => Logger.error(f"{req.method} {req.path} error: {e}"),
    }
    resp
}

async fn with_auth(req: Request, next: Next) -> Result<Response, Error> {
    let auth = req.headers.get("authorization")
        .ok_or(Error.Unauthorized)?;
    if !validate_token(auth) {
        return Result.Ok(Response.new(StatusCode.unauthorized()));
    }
    next(req).await
}
```

Faça a composição dobrando a lista de middlewares em torno de um manipulador principal:

```verum
let middlewares = List.from([with_logging, with_auth]);
let handler = middlewares.iter().rfold(
    route as Next,
    |inner, mw| Next.from(move |req| mw(req, inner.clone())),
);
```

Verum usa `List<T>` (não o `Vec<T>` do Rust) e constrói listas via
`List.from([...])` ou literais `[a, b, c]` — nunca a macro `vec!`.

## TLS {#tls}

Não existe `TlsListener` nem `TlsConfig.new()`. O lado do servidor usa
`TlsConfig.server()` para a configuração e `TlsAcceptor` para o socket,
e a identidade entra como valores já analisados em vez de caminhos:

```verum
mount core.net.tls.{TlsConfig, TlsAcceptor};
mount core.security.x509.credential.{Certificate, PrivateKey};

let cert = Certificate.from_pem(&fs.read_text("/etc/tls/cert.pem").await?)?;
let key  = PrivateKey.from_pem(&fs.read_text("/etc/tls/key.pem").await?)?;

let tls_config = TlsConfig.server()
    .with_identity(cert, key)
    .with_alpn(["h2", "http/1.1"]);

let acceptor = TlsAcceptor.from_config(tls_config);
```

`with_cert_file` / `with_key_file` / `with_alpn_protocols` não existem;
os nomes reais são `with_identity` e `with_alpn`, e a configuração também
oferece `with_min_version` / `with_max_version` / `with_verify_mode`.

O restante do laço é idêntico — `acceptor.accept(stream)` retorna
um `TlsStream` que implementa a mesma interface de leitura e escrita.

## Testes {#tests}

```verum
@test
async fn test_health_endpoint() {
    let mock_db = MockDatabase.empty();
    let mock_log = NullLogger.new();

    provide Database = mock_db,
            Logger = mock_log {
        let req = Request.new(Method.Get, "/health");
        let resp = route(req).await.unwrap();
        assert_eq(resp.status.code(), 200);
        assert_eq(resp.body, b"OK\n");
    }
}

@test
async fn test_user_not_found() {
    let mock_db = MockDatabase.empty();
    provide Database = mock_db,
            Logger = NullLogger.new() {
        let req = Request.new(Method.Get, "/users/999");
        let resp = route(req).await.unwrap();
        assert_eq(resp.status.code(), 404);
    }
}
```

## Lista de verificação para produção {#production-checklist}

| Preocupação            | O que fazer                                      |
|------------------------|--------------------------------------------------|
| **Contrapressão**      | `Semaphore.new(max_connections)`.                |
| **Limites de leitura** | Verificar `req.body_bytes().len()` no manipulador — não existe `read_body_limited`. |
| **Timeouts**           | `timeout(30.secs(), req.parse())` em torno da E/S. |
| **Encerramento gracioso** | SIGINT → parar de aceitar → drenar nursery.   |
| **TLS**                | `TlsAcceptor.from_config(TlsConfig.server()…)`.  |
| **CORS**               | Middleware que define cabeçalhos `Access-Control-*`. |
| **Métricas**           | Envolver cada manipulador; emitir `Metrics.observe(...)`. |
| **Registro de logs**   | Estruturado — `Logger.info(f"...")` com id da requisição. |
| **Autenticação**       | Middleware — verificar antes do roteamento.      |
| **Limitação de taxa**  | `RateLimiter` em [cookbook/resilience](/pt-br/docs/cookbook/resilience). |

## Veja também {#see-also}

- **[`stdlib/net`](/pt-br/docs/stdlib/net)** — `Request`, `Response`,
  `TcpStream`, `TlsAcceptor`, `TlsStream`.
- **[Nursery](/pt-br/docs/cookbook/nursery)** — encerramento estruturado.
- **[Resiliência](/pt-br/docs/cookbook/resilience)** — retentativa, disjuntor
  (circuit breaker), limitador de taxa.
- **[TCP](/pt-br/docs/cookbook/tcp)** — a camada de socket subjacente.
- **[Literais marcados](/pt-br/docs/language/tagged-literals)** — `json#`,
  `url#`, `d#`.
- **[Cliente HTTP](/pt-br/docs/cookbook/http-client)** — a contraparte.
- **[tutorials/http-service](/pt-br/docs/tutorials/http-service)** —
  a construção passo a passo de um serviço real.
