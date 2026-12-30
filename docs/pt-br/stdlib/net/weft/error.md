---
sidebar_position: 6
title: "Modelo de erro — IntoResponse, WeftError, ExtractRejection"
description: "Erros tipados que sempre são renderizados via IntoResponse, com classificação em cinco eixos WeftErrorCategory orientando middlewares de nova tentativa, disjuntor e descarte de carga."
status: partial
status_detail: "core-tests/net/weft/error e o guarda-chuva core-tests/net/weft passam no interpretador cobrindo WeftError, WeftErrorCategory, ExtractRejection e IntoResponse; a paridade AOT nativa é rastreada separadamente."
locale: "pt-br"
canonicalId: "stdlib/net/weft/error"
canonicalSha256: "c1ab3baec1838ade"
slug: "/pt-br/docs/stdlib/net/weft/error"
---

# `core.net.weft.error` {#core-net-weft-error}

O modelo de erros do Weft torna "todo erro é renderizado em uma resposta HTTP"
um contrato tipado imposto em tempo de compilação via `IntoResponse`, combinado
com `WeftErrorCategory` para que as camadas de resiliência classifiquem falhas
de maneira consistente.

## Início rápido {#quick-start}

Classifique variantes de `WeftError` por categoria de política, status HTTP, capacidade de nova tentativa e mensagem pública sanitizada:

```verum
mount core.net.weft.error.{WeftError, WeftErrorCategory};

fn main() {
    let timeout = WeftError.Timeout;
    assert_eq(timeout.category(), WeftErrorCategory.ErrTransient);
    assert(timeout.category().is_retryable());
    assert_eq(timeout.status().code(), 504);

    let internal = WeftError.Internal("db password leak");
    assert_eq(internal.category(), WeftErrorCategory.ErrPermanent);
    assert(!internal.category().is_retryable());
    assert(!internal.public_message().contains("password"));
    print(f"weft error ok: timeout={timeout.status().code()}, internal={internal.status().code()}\n");
}
```

## `IntoResponse` — todo erro é renderizado {#intoresponse-every-error-renders}

```verum
public type IntoResponse is protocol {
    fn into_response(self) -> Response;
    fn into_route_result(self) -> Result<Response, WeftError> {
        Result.Ok(self.into_response())
    }
};
```

Todo tipo associado `Handler.Error` deve implementar `IntoResponse`. Na
fronteira do roteador, o `into_route_result` padrão converte um erro de
aplicação em `Result.Ok(response)`. `WeftError` sobrescreve `into_route_result`
para preservar a si mesmo como `Result.Err(self)` para que middlewares externos
(como `TimeoutLayer`, `RetryLayer` ou `CircuitBreakerLayer`) possam distinguir
um timeout ou sobrecarga do framework de uma resposta `409` ou `422` em nível
de aplicação.

Implementações integradas de `IntoResponse` cobrem os tipos de retorno comuns:

| Tipo | Resposta renderizada |
| --- | --- |
| `Response` | Repassada sem alterações |
| `StatusCode` | Resposta vazia com esse status (`resp_status(code)`) |
| `Text` | Resposta de texto UTF-8 `200 OK` (`resp_text(text)`) |
| `()` | Resposta vazia `200 OK` (`resp_ok()`) |
| `WeftError` | `self.status()` + `self.public_message()` (preservado como `Result.Err` através das fronteiras de rota) |
| `ExtractRejection` | `413` para `PayloadTooLarge`, `400` para as demais variantes + `self.public_message()` |

## `WeftErrorCategory` — taxonomia de políticas em cinco eixos {#wefterrorcategory-five-axis-policy-taxonomy}

```verum
public type WeftErrorCategory is
    | ErrTransient
    | ErrPermanent
    | ErrSecurity
    | ErrClient
    | ErrUpstream;

implement WeftErrorCategory {
    public fn default_status(&self) -> StatusCode;
    public fn is_retryable(&self) -> Bool;
}
```

| Variante | `Display` | `Debug` | Status padrão | Passível de nova tentativa | Quando |
| --- | --- | --- | --- | :---: | --- |
| `ErrTransient` | `"transient"` | `"ErrTransient"` | `503 Service Unavailable` | Sim | Esgotamento de capacidade, timeout, oscilação transitória de rede |
| `ErrPermanent` | `"permanent"` | `"ErrPermanent"` | `500 Internal Server Error` | Não | Violação de invariante interno, estado não tratado |
| `ErrSecurity` | `"security"` | `"ErrSecurity"` | `403 Forbidden` | Não | Falha de autenticação ou autorização — nunca ecoe detalhes internos |
| `ErrClient` | `"client"` | `"ErrClient"` | `400 Bad Request` | Não | Entrada malformada do cliente ou falha de validação |
| `ErrUpstream` | `"upstream"` | `"ErrUpstream"` | `502 Bad Gateway` | Sim | Erro de serviço downstream ou falha de transporte upstream |

`WeftErrorCategory` implementa `Display`, `Debug`, `PartialEq`, `Eq`, `Copy` e `Clone`, para que categorias possam ser formatadas em logs/métricas e comparadas diretamente com `==` / `!=`.

As camadas de middleware em `core.net.proxy.{retry, circuit_breaker}` inspecionam `category()` diretamente:

- `RetryLayer` (`core.net.proxy.retry`) tenta novamente erros cujo `category().is_retryable()` é
  `true` (`ErrTransient`, `ErrUpstream`), bem como respostas HTTP `502`/`503`/`504` em
  requisições idempotentes ou com chave de idempotência, evitando novas tentativas
  desnecessárias em erros de cliente `400`.
- `CircuitBreakerLayer` (`core.net.proxy.circuit_breaker`) contabiliza apenas erros passíveis de nova tentativa
  (`ErrTransient`, `ErrUpstream`) e respostas HTTP `502`/`503`/`504` para
  disparar o disjuntor.

## `WeftError` — erros do framework {#wefterror-framework-errors}

```verum
public type WeftError is
    | BadRequest(Text)
    | RouteNotFound
    | MethodNotAllowed
    | ExtractionRejected(Text)
    | Timeout
    | Overloaded
    | UpstreamIo(Text)
    | Internal(Text);

implement WeftError {
    public fn category(&self) -> WeftErrorCategory;
    public fn status(&self) -> StatusCode;
    public fn public_message(&self) -> Text;
}
```

- `Timeout` mapeia para `ErrTransient` / HTTP `504`.
- `Overloaded` mapeia para `ErrTransient` / HTTP `503`.
- `Internal(detail)` mapeia para `ErrPermanent` / HTTP `500` e omite
  deliberadamente `detail` de `public_message()` para que diagnósticos
  internos não vazem para os clientes.
- `WeftError` implementa `Display`, `Debug`, `PartialEq`, `Eq` e `IntoResponse`.

## `ExtractRejection` — falhas tipadas de extratores {#extractrejection-typed-extractor-failures}

```verum
public type ExtractRejection is
    | MissingParam(Text)
    | InvalidParam { name: Text, value: Text, expected: Text }
    | MissingHeader(Text)
    | InvalidBody(Text)
    | PayloadTooLarge(Int)
    | MissingContext(Text);

implement ExtractRejection {
    public fn status(&self) -> StatusCode;
    public fn public_message(&self) -> Text;
}
```

`ExtractRejection` implementa `IntoResponse` e `Debug`. `status()` mapeia `PayloadTooLarge` para HTTP `413` e todas as demais
variantes para HTTP `400`, formatando detalhes estruturados por meio de
`public_message()`. Observe que os campos nomeados de `InvalidParam` (`name`, `value`, `expected`) são privados fora de `core.net.weft`; chamadores externos fazem correspondência com `InvalidParam { .. }` e inspecionam diagnósticos via `public_message()`.

## Padrão de erro de aplicação {#application-error-pattern}

Defina erros de domínio implementando `IntoResponse` com os construtores de
`core.net.weft.response_ext` (`resp_not_found`, `resp_bad_request`,
`resp_internal_error`, `resp_status`, `resp_with_body_text`):

```verum
mount core.net.http.{Response, StatusCode};
mount core.net.weft.error.{IntoResponse};
mount core.net.weft.response_ext.{
    resp_not_found, resp_bad_request, resp_internal_error,
    resp_status, resp_with_body_text,
};

type ApiError is
    | NotFound(Text)
    | ValidationError(Text)
    | InternalError(Text)
    | Unauthorized;

implement IntoResponse for ApiError {
    fn into_response(self) -> Response {
        match self {
            ApiError.NotFound(what) =>
                resp_with_body_text(resp_not_found(), f"{what} not found"),
            ApiError.ValidationError(reason) =>
                resp_with_body_text(resp_bad_request(), reason),
            ApiError.InternalError(_detail) =>
                // Registre `_detail` internamente; retorne um corpo genérico ao cliente.
                resp_with_body_text(resp_internal_error(), "internal error"),
            ApiError.Unauthorized =>
                resp_status(StatusCode.unauthorized()),
        }
    }
}
```

Consulte [prazos de requisição](/pt-br/docs/stdlib/net/weft/service#set-a-request-deadline)
para saber como `TimeoutLayer` preserva variantes de `WeftError` enquanto
renderiza erros personalizados de `IntoResponse`.

## `errdefer` para limpeza em caminho de erro {#errdefer-for-error-path-cleanup}

Use `errdefer` do Verum para executar limpeza de recursos exclusivamente quando
uma função retorna com `Result.Err(...)`:

```verum
async fn acquire_and_process(pool: &Pool) -> Result<Data, PoolError> {
    let conn = pool.acquire().await?;
    errdefer { pool.release(conn); }
    let data = conn.query().await?;
    pool.release(conn);
    Result.Ok(data)
}
```

## Veja também {#see-also}

- [Service / Layer / ServiceBuilder](/pt-br/docs/stdlib/net/weft/service) — propagação de erros entre camadas e `TimeoutLayer`.
- [Handler e extratores FromRequest](/pt-br/docs/stdlib/net/weft/handler) — `ExtractRejection` e `JsonExtractError`.
- [Contrapressão e descarte de carga](/pt-br/docs/stdlib/net/weft/backpressure) — `WeftError.Overloaded` e `category().is_retryable()`.
