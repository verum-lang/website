---
sidebar_position: 3
title: Extratores Handler e FromRequest
description: "WeftRequest, Handler, Middleware, Next, catch_panic, FromRequest e extratores integrados incluindo PathParam<T>, QueryParam<T>, BodyBytes, BodyText e Json<T>."
locale: "pt-br"
canonicalId: "stdlib/net/weft/handler"
canonicalSha256: "e77f3b36162f003e"
slug: "/pt-br/docs/stdlib/net/weft/handler"
status: unverified
status_detail: "WeftRequest, Handler, Middleware, Next afim, catch_panic e os extratores FromRequest e Json<T> estão implementados em core.net.weft.{handler, json_extractor}; não há uma linha dedicada de conformidade por submódulo em INVENTORY.md."
---

# `core.net.weft.handler` + `core.net.weft.json_extractor` {#core-net-weft-handler-core-net-weft-jsonextractor}

A camada de handler define o registro de requisição do lado do servidor, os protocolos `Handler`
e `Middleware` e extratores tipados de requisição.

Fontes: `core/net/weft/handler.vr`,
`core/net/weft/json_extractor.vr`.

## Início rápido {#quick-start}

Construa um `WeftRequest` em memória e inspecione seus parâmetros de consulta decodificados por percentual e auxiliares de corpo UTF-8:

```verum
mount core.net.http.{Headers, Method};
mount core.net.weft.handler.{WeftRequest};

fn main() {
    let headers = Headers.new();
    let body: List<Byte> = b"hello weft".to_list();
    let req = WeftRequest.new(
        Method.Post,
        "/items",
        Maybe.Some("page=2&q=hello+world"),
        headers,
        body,
    );
    assert_eq(req.query_param(&"page"), Maybe.Some("2"));
    assert_eq(req.query_param(&"q"), Maybe.Some("hello world"));
    assert_eq(req.body_text(), "hello weft");
    assert_eq(req.body_bytes().len(), 10);
    print(f"weft handler ok: path={req.path}, body={req.body_text()}\n");
}
```

## `WeftRequest` — requisição enriquecida no lado do servidor {#weftrequest-server-side-enriched-request}

```verum
public type WeftRequest is {
    public method: Method,
    public path: Text,
    public raw_query: Maybe<Text>,
    public headers: Headers,
    public body: List<Byte>,
    public path_params: Map<Text, Text>,    // preenchido pelo roteador ao casar
    public peer_addr: Maybe<SocketAddr>,
};
```

Todos os sete campos são dados públicos da aplicação para adaptadores e middleware.
Chamadores podem construir uma requisição e atualizar seus campos. A construção de
uma requisição, incluindo um `peer_addr` fornecido, não estabelece nenhuma garantia de autenticação.
O roteador preenche `path_params` após uma correspondência bem-sucedida; o listener
preenche `peer_addr` antes de invocar o handler.

### Acessores de conveniência {#convenience-accessors}

```verum
implement WeftRequest {
    public fn new(
        method: Method,
        path: Text,
        raw_query: Maybe<Text>,
        headers: Headers,
        body: List<Byte>,
    ) -> WeftRequest
    public fn with_peer(self, addr: SocketAddr) -> WeftRequest
    public fn path_param(&self, name: &Text) -> Maybe<&Text>
    public fn path_param_int(&self, name: &Text) -> Maybe<Int>
    public fn query_param(&self, name: &Text) -> Maybe<Text>     // decodificado por percentual
    public fn header(&self, name: &Text) -> Maybe<&Text>
    public fn body_text(&self) -> Text                            // UTF-8 com perda (lossy)
    public fn body_bytes(&self) -> &[Byte]
    public fn content_type(&self) -> Maybe<&Text>
    public fn to_http_request(&self, url: Text) -> core.net.http.Request // para proxy
}
```

Escolha o acessor de acordo com a entrada de que o seu handler precisa:

- `header` retorna a primeira correspondência que ignora maiúsculas e minúsculas. Use
  `headers.get_all` quando a validação precisar de todas as ocorrências de um cabeçalho.
- `query_param` retorna o primeiro valor correspondente, decodificado por percentual com `+`
  convertido em espaço. `raw_query` preserva a consulta codificada e a
  distinção entre uma consulta ausente e uma consulta vazia.
- `body_text` substitui UTF-8 inválido. O campo `body` e `body_bytes`
  mantêm os bytes, incluindo dados binários.

`to_http_request(url)` usa a URL de destino fornecida e copia o
método, todos os cabeçalhos na ordem de inserção e qualquer corpo binário não vazio.
Um corpo Weft vazio produz uma requisição HTTP com um corpo ausente.

## `Handler` e middleware {#handler-and-middleware}

Um handler recebe a requisição por valor. Seu tipo de erro associado deve
implementar `IntoResponse` e assume `WeftError` como padrão.

```verum
public type Handler is protocol {
    type Error: IntoResponse = WeftError;
    async fn handle(&self, req: WeftRequest) -> Result<Response, Self.Error>;
};

public type Middleware is protocol {
    async fn call(&self, req: WeftRequest, next: Next) -> Response;
};
```

Importe (`mount`) `Next`, `Middleware` e `catch_panic` de `core.net.weft.handler`.
`Next` é declarado `public type affine Next`, portanto um middleware pode retornar uma
resposta imediatamente ou passar a requisição para `next.call(req).await`. Chamar
`next.call(req).await` consome a continuação; uma segunda chamada no mesmo
valor é um erro de tipo.

- `Next.new` aceita uma função assíncrona de `WeftRequest` para `Response`.
  Valores capturados viajam com a continuação.
- `Next.from_handler(handler)` preserva uma resposta bem-sucedida e converte
  um erro do handler com `into_response()`.
- `catch_panic` aguarda (`await`) uma função assíncrona sem argumentos que retorna uma
  `Response`. Seu resultado é `Result<Response, Text>`. Um pânico capturado carrega
  a mensagem do pânico. O chamador escolhe o status HTTP e o corpo da resposta.

## `FromRequest` — protocolo de extrator tipado {#fromrequest-typed-extractor-protocol}

```verum
public type FromRequest is protocol {
    type Rejection;
    async fn from_request(req: &mut WeftRequest) -> Result<Self, Self.Rejection>;
};
```

Extratores de corpo (`BodyBytes`, `BodyText`, `Json<T>`) implementam `FromRequest`.
O protocolo é assíncrono para que extratores possam aguardar processamento assíncrono
de corpo ou consultas a serviços.

Os tipos de rejeição integrados renderizam diretamente em respostas HTTP:
`ExtractRejection` implementa `IntoResponse`, e `JsonExtractError`
fornece `into_response(self) -> Response`. Handlers chamam `from_request`
(ou uma função auxiliar nomeada) na requisição e convertem `Result.Err(rej)`
com `rej.into_response()`.

## Extratores integrados {#built-in-extractors}

### `PathParam<T>` {#pathparam}

```verum
public type PathParam<T> is { value: T };

implement<T> PathParam<T> {
    public fn new(v: T) -> PathParam<T> { PathParam { value: v } }
    public fn into_inner(self) -> T { self.value }
}
```

Extraia capturas de caminho nomeadas usando as funções auxiliares tipadas
`path_text` e `path_int`. Para capturas de caminho verificadas por predicado, consulte
[Rotas com tipos de refinamento](./refined_routes).

```verum
public fn path_text(req: &mut WeftRequest, name: &Text)
    -> Result<PathParam<Text>, ExtractRejection>;

public fn path_int(req: &mut WeftRequest, name: &Text)
    -> Result<PathParam<Int>, ExtractRejection>;
```

### `QueryParam<T>` {#queryparam}

Parâmetros de query-string usam `QueryParam<T>` (com `new` e `into_inner`)
e as funções auxiliares correspondentes:

```verum
public fn query_text(req: &mut WeftRequest, name: &Text)
    -> Result<QueryParam<Text>, ExtractRejection>;

public fn query_text_optional(req: &mut WeftRequest, name: &Text)
    -> Maybe<QueryParam<Text>>;

public fn query_int(req: &mut WeftRequest, name: &Text)
    -> Result<QueryParam<Int>, ExtractRejection>;
```

### `BodyBytes` — corpo bruto {#bodybytes-raw-body}

```verum
public type BodyBytes is { inner: List<Byte> };

implement BodyBytes {
    public fn into_inner(self) -> List<Byte> { self.inner }
    public fn as_slice(&self) -> &[Byte] { self.inner.as_slice() }
    public fn len(&self) -> Int { self.inner.len() }
}

implement FromRequest for BodyBytes {
    type Rejection = ExtractRejection;
    async fn from_request(req: &mut WeftRequest) -> Result<BodyBytes, ExtractRejection> {
        Result.Ok(BodyBytes { inner: req.body.clone() })
    }
}
```

Clona o corpo bruto da requisição sem validação UTF-8. Use `into_inner`,
`as_slice` ou `len` para inspecionar os bytes extraídos.

### `BodyText` — corpo UTF-8 {#bodytext-utf-8-body}

```verum
public type BodyText is { inner: Text };

implement BodyText {
    public fn into_inner(self) -> Text { self.inner }
    public fn as_str(&self) -> &Text { &self.inner }
}

implement FromRequest for BodyText {
    type Rejection = ExtractRejection;
    async fn from_request(req: &mut WeftRequest) -> Result<BodyText, ExtractRejection> {
        match Text.from_utf8(req.body_bytes()) {
            Result.Ok(t)  => Result.Ok(BodyText { inner: t }),
            Result.Err(_) => Result.Err(ExtractRejection.InvalidBody("non-UTF8 body")),
        }
    }
}
```

Valida UTF-8 na fronteira de extração. Handlers recebem `Text` válido,
acessível via `into_inner()` ou `as_str()`.

### `Json<T>` — corpo JSON tipado {#json-typed-json-body}

O Weft verifica cada requisição nesta ordem.

1. **Verificação de Content-Type** — o padrão aceita `application/json` e
   `application/*+json`, incluindo um tipo de mídia com parâmetro `charset`.
   Um cabeçalho ausente produz `MissingContentType`. Outros tipos de mídia produzem
   `WrongContentType`.
2. **Limite de tamanho do corpo** — configurado pelo chamador (padrão 1 MiB). Excesso
   retorna `Result.Err(PayloadTooLarge { len, cap })`.
3. **Validação UTF-8** — sequências inválidas retornam
   `Result.Err(InvalidUtf8 { offset })`.
4. **Análise sintática** — `core.encoding.json.parse`. Erros produzem
   `Result.Err(ParseError { json_err })`.
5. **Materialização orientada por tipos** — `T.from_json(value, path)`
   por meio do protocolo `JsonDeserialize<T>`. Violações de tipos de refinamento
   sobem como `Result.Err(RefinementViolation { reason, path })`.

Para uma requisição com um cabeçalho `application/json` e o corpo `73`, aguardar
`Json<Int>.from_request` produz um valor cujo `into_inner()` retorna `73`.
Com um cabeçalho `text/plain`, o mesmo corpo produz `WrongContentType`.

```verum
public type Json<T> is { inner: T };

implement<T> Json<T> {
    public fn into_inner(self) -> T { self.inner }
    public fn as_ref(&self) -> &T { &self.inner }
}

implement<T> FromRequest for Json<T>
    where T: JsonDeserialize<T>
{
    type Rejection = JsonExtractError;
    async fn from_request(req: &mut WeftRequest) -> Result<Json<T>, JsonExtractError> {
        let value = extract_json<T>(req, JsonExtractorConfig.default())?;
        Result.Ok(Json { inner: value })
    }
}
```

#### `JsonExtractorConfig` {#jsonextractorconfig}

O padrão aceita `application/json` e `application/*+json`, exige um
cabeçalho content-type e limita o corpo a 1 MiB. Use `with_max_body_bytes`
para definir um limite diferente. Use `relaxed_content_type()` quando um cabeçalho
ausente deva ser aceito. Passe a configuração por valor para
`extract_json<T>(req: &WeftRequest, cfg: JsonExtractorConfig)`. Como
`JsonExtractorConfig` deriva `Clone` e `Copy`, suas definições podem ser
reutilizadas entre requisições.

```verum
mount core.net.weft.json_extractor.JsonExtractorConfig;

fn json_config() -> JsonExtractorConfig {
    JsonExtractorConfig.default().with_max_body_bytes(65536)
}
```

#### Implementando `JsonDeserialize<T>` {#implementing-jsondeserialize}

O Weft fornece implementações para `Int`, `Float`, `Bool`, `Text`,
`List<T>` e `Maybe<T>`. Implemente o protocolo para um tipo da aplicação
para descrever sua representação JSON. A implementação detém a árvore de entrada
e o caminho usado para relatar erros. Elementos de array recebem caminhos
como `$[2]`.

Este tipo usa o decodificador de texto integrado. Uma string JSON transfere seu texto
para o rótulo. Uma forma JSON diferente retorna um erro no caminho do chamador.

```verum
mount core.encoding.json.JsonValue;
mount core.net.weft.json_extractor.{JsonDeserialize, JsonExtractError};

type Label is (Text);

implement JsonDeserialize<Label> for Label {
    fn from_json(value: JsonValue, path: Text) -> Result<Label, JsonExtractError> {
        let text = Text.from_json(value, path)?;
        Result.Ok(Label(text))
    }
}
```

#### `JsonExtractError` — rejeição tipada {#jsonextracterror-typed-rejection}

Todos os campos de carga útil nas variantes de `JsonExtractError` são `public`,
portanto chamadores externos podem fazer pattern matching e inspecionar os
diagnósticos diretamente. `JsonExtractError` implementa `Display`, `Debug`,
`PartialEq` e `Eq`:

```verum
public type JsonExtractError is
    | MissingContentType
    | WrongContentType { public actual: Text }
    | PayloadTooLarge { public len: Int, public cap: Int }
    | InvalidUtf8 { public offset: Int }
    | ParseError { public json_err: JsonError }
    | ShapeMismatch { public reason: Text, public path: Text }
    | RefinementViolation { public reason: Text, public path: Text };
```

```verum
mount core.net.weft.handler.WeftRequest;
mount core.net.weft.json_extractor.{extract_json, JsonExtractError, JsonExtractorConfig};

fn describe_rejection(req: &WeftRequest) -> Text {
    match extract_json<Int>(req, JsonExtractorConfig.default()) {
        Result.Ok(v) => f"ok:{v}",
        Result.Err(JsonExtractError.WrongContentType { actual }) => f"wrong-type:{actual}",
        Result.Err(JsonExtractError.InvalidUtf8 { offset }) => f"bad-utf8:{offset}",
        Result.Err(JsonExtractError.ParseError { json_err }) => f"json:{json_err.line}:{json_err.column}",
        Result.Err(other) => f"{other}",
    }
}
```

`JsonExtractError.into_response(self) -> Response` renderiza cada variante como uma
resposta `text/plain; charset=utf-8` com seu status HTTP padrão:

- `MissingContentType / WrongContentType` -> 415 Unsupported Media Type
- `PayloadTooLarge` -> 413 Payload Too Large
- `InvalidUtf8 / ParseError / ShapeMismatch` -> 400 Bad Request
- `RefinementViolation` -> **422 Unprocessable Entity** (a requisição
  foi analisada estruturalmente, mas não satisfez um predicado de refinamento)

A distinção entre 400 e 422 importa: clientes devem tentar novamente um 400 com uma
estrutura corrigida, mas **não** um 422 com os mesmos dados.

## Autoria de handlers — formato típico {#handler-authoring-typical-shape}

Implemente `Handler` em um tipo de handler, execute extratores dentro de `handle`
e converta qualquer rejeição em uma `Response` HTTP:

```verum
mount core.net.http.Response;
mount core.net.weft.error.{IntoResponse, WeftError};
mount core.net.weft.handler.{Handler, WeftRequest, path_int};
mount core.net.weft.json_extractor.{JsonExtractorConfig, extract_json};
mount core.net.weft.response_ext.resp_text;

type UpdateScoreHandler is ();

implement Handler for UpdateScoreHandler {
    type Error = WeftError;

    async fn handle(&self, mut req: WeftRequest) -> Result<Response, WeftError> {
        let user_id = match path_int(&mut req, &"id") {
            Result.Ok(p) => p.into_inner(),
            Result.Err(rej) => return Result.Ok(rej.into_response()),
        };
        let score = match extract_json<Int>(&req, JsonExtractorConfig.default()) {
            Result.Ok(v) => v,
            Result.Err(err) => return Result.Ok(err.into_response()),
        };
        Result.Ok(resp_text(f"updated user {user_id} to {score}"))
    }
}
```

Como `Handler.Error` possui o limite `IntoResponse`, um handler pode
usar o `WeftError` padrão ou definir um tipo de erro de domínio que implemente
`IntoResponse`. Roteadores e `Next.from_handler` convertem erros retornados na
fronteira HTTP via `into_response()`.

## `ClosureHandler<F>` — closures ad-hoc como handlers {#closurehandler-ad-hoc-closures-as-handlers}

```verum
public type ClosureHandler<F> is { f: F };

implement<F> ClosureHandler<F> {
    public fn new(f: F) -> ClosureHandler<F> {
        ClosureHandler { f: f }
    }
}

implement<F> Handler for ClosureHandler<F>
    where F: fn(WeftRequest) -> Result<Response, WeftError>
{
    async fn handle(&self, req: WeftRequest) -> Result<Response, WeftError> {
        (self.f)(req)
    }
}
```

Útil para testes e protótipos rápidos quando o corpo do handler é síncrono.
Handlers de produção devem implementar `Handler` diretamente em tipos nomeados para
corpos assíncronos, tipos de erro personalizados e rastreabilidade.

## Comparação com frameworks convencionais {#comparison-with-mainstream-frameworks}

| Aspecto | Estilo axum convencional | Weft |
|---|---|---|
| Mecanismo extrator | Trait `FromRequest` com impls de tupla-handler | Protocolo `FromRequest` (`BodyBytes`, `BodyText`, `Json<T>`) mais auxiliares nomeados (`path_text`, `path_int`, `query_*`, `extract_json`) |
| Parâmetros com tipo de refinamento | Invólucros newtype personalizados | `PathRefinement<T>` (`refined_path_int`, `refined_path_text`) e `JsonExtractError.RefinementViolation` |
| Erros tipados de `Json<T>` | Enum único de rejeição | Sete variantes com mapeamentos de status 400 / 413 / 415 / 422 distintos |
| 422 para violação de refinamento | Mapeamento manual de status | Integrado em `JsonExtractError.into_response()` |
| Continuação de middleware | Invólucro de função / struct `Next` | Tipo afim `Next` impondo consumo único |
| Injeção de dependência | Invólucros extratores (`State<T>`, `Extension<T>`) | Cláusulas de contexto explícitas `using [...]` em funções Verum |

## Documentação relacionada {#related-documentation}

- [Service / Layer / ServiceBuilder](./service)
- [Roteador](./router)
- [Rotas com tipos de refinamento](./refined_routes)
- [Modelo de erro](./error)
