---
sidebar_position: 6
title: Modelo de erro — IntoResponse, WeftError, ExtractRejection
description: Erros tipados que sempre são renderizados. Classificação em cinco eixos (Transient / Permanent / Security / Client / Upstream) orienta automaticamente as políticas de nova tentativa, disjuntor e descarte de carga.
locale: "pt-br"
canonicalId: "stdlib/net/weft/error"
canonicalSha256: "7dc7be8ddb77d1c2"
slug: "/pt-br/docs/stdlib/net/weft/error"
---

# `core.net.weft.error` {#core-net-weft-error}

O modelo de erros do Verum torna "todo erro deve ser renderizado em uma resposta"
um contrato tipado, não uma esperança em tempo de execução.

Fonte: `core/net/weft/error.vr`.

## `IntoResponse` — todo erro é renderizado {#intoresponse-every-error-renders}

```verum
public type IntoResponse is protocol {
    fn into_response(self) -> Response;
    fn into_route_result(self) -> Result<Response, WeftError> {
        Result.Ok(self.into_response())
    }
};
```

O erro associado de cada handler implementa `IntoResponse`. Na fronteira da rota,
o método padrão `into_route_result` retorna sua resposta renderizada.
`WeftError` sobrescreve esse método para retornar o erro classificado original.
Um chamador pode, portanto, distinguir um estouro de prazo do handler de uma resposta
da aplicação com status 409 ou 422.

Implementações integradas cobrem os casos comuns:

```verum
implement IntoResponse for Response {
    fn into_response(self) -> Response { self }
}

implement IntoResponse for StatusCode {
    fn into_response(self) -> Response { resp_status(self) }
}

implement IntoResponse for Text {
    fn into_response(self) -> Response { resp_text(self) }
}

implement IntoResponse for () {
    fn into_response(self) -> Response { resp_ok() }
}
```

Portanto, retornar `Ok("hello")` de um handler é suficiente — `Text`
implementa `IntoResponse`. Retornar `Ok(())` retorna 200 com
corpo vazio. Retornar `Err(StatusCode.new(404))` retorna 404 com
um corpo vazio.

## `WeftErrorCategory` — taxonomia que orienta a política {#wefterrorcategory-taxonomy-that-drives-policy}

```verum
public type WeftErrorCategory is
    | ErrTransient
    | ErrPermanent
    | ErrSecurity
    | ErrClient
    | ErrUpstream;
```

Cinco eixos, cada um com um status HTTP padrão e um bit de possibilidade de nova tentativa:

| Variante | Status padrão | Passível de nova tentativa | Quando |
|---|---|---|---|
| `ErrTransient` | 503 Service Unavailable | sim | Esgotamento de capacidade, controle de ritmo, falha transitória de rede. |
| `ErrPermanent` | 500 Internal Server Error | não | Violação de invariante interno, estado não tratado. |
| `ErrSecurity` | 403 Forbidden | não | Falha de autenticação, incompatibilidade de capacidade — nunca ecoar ao cliente. |
| `ErrClient` | 400 Bad Request | não | Entrada malformada, falha de validação. |
| `ErrUpstream` | 502 Bad Gateway | sim | Erro de serviço a jusante, estouro de prazo a montante. |

Acessores:

```verum
implement WeftErrorCategory {
    public fn default_status(&self) -> StatusCode
    public fn is_retryable(&self) -> Bool
}
```

Essa taxonomia orienta diretamente o comportamento do middleware:

- `RetryLayer` lê `category()` no erro do serviço interno.
  Somente `Transient` e `Upstream` são tentados novamente — tentar novamente um
  erro `Client` (400) é um desperdício sem sentido de capacidade.
- `CircuitBreakerLayer` conta apenas `Transient` e `Upstream`
  para a taxa de falhas do disjuntor. Um handler que retorna
  `Client` 1000x seguidas não dispara o disjuntor.
- `TracingLayer` e `MetricsLayer` podem reduzir a verbosidade de
  erros `Client` (esperados) e amplificar erros `Permanent`
  (sempre relevantes).

## `WeftError` — erro base para falhas internas do framework {#wefterror-base-error-for-framework-internal-failures}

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
```

Cada variante possui:

- Um `category()` mapeando para um dos cinco valores de `WeftErrorCategory`
  (por exemplo, `Timeout` é `ErrTransient`, `Internal` é `ErrPermanent`).
- Um `status()` retornando um `StatusCode` específico (por exemplo, `Timeout` é
  504, `Overloaded` é 503).
- Um `public_message()` — a mensagem segura para ecoar no corpo da
  resposta. Erros internos deliberadamente **não** incluem o
  motivo do lado do desenvolvedor na mensagem pública.
- Uma implementação de `IntoResponse` que envia `status()` mais
  `public_message()` ao cliente.

```verum
implement WeftError {
    public fn category(&self) -> WeftErrorCategory;
    public fn status(&self) -> StatusCode;
    public fn public_message(&self) -> Text;
}

implement IntoResponse for WeftError {
    fn into_response(self) -> Response {
        let status = self.status();
        let msg = self.public_message();
        resp_with_body_text(resp_status(status), msg)
    }
}
```

## `ExtractRejection` — erros tipados de extratores {#extractrejection-typed-extractor-errors}

```verum
public type ExtractRejection is
    | MissingParam(Text)
    | InvalidParam { name: Text, value: Text, expected: Text }
    | MissingHeader(Text)
    | InvalidBody(Text)
    | PayloadTooLarge(Int)
    | MissingContext(Text);
```

A `Rejection` de todo extrator é ou `ExtractRejection` diretamente
ou outro tipo que implementa `IntoResponse`. Mapeamentos padrão:

- `PayloadTooLarge` -> 413
- todo o restante -> 400

`public_message()` formata o detalhe estruturado em uma mensagem
legível por humanos: `` parameter `id` = `abc` is not a valid integer ``.

## Padrão de erro de aplicação {#application-error-pattern}

Uma aplicação típica define sua própria taxonomia sobre os erros do
framework:

```verum
type ApiError is
    | NotFound(Text)
    | ValidationError(List<FieldError>)
    | InternalError(Text)
    | Unauthorized;

implement IntoResponse for ApiError {
    fn into_response(self) -> Response {
        match self {
            NotFound(what) =>
                Response.not_found(f"{what} not found"),
            ValidationError(errors) =>
                Response.bad_request(Json { inner: errors }),
            InternalError(msg) => {
                // Para o log: detalhe completo.
                Logger.error(f"internal: {msg}");
                // Para o cliente: mínimo.
                Response.internal_server_error("internal error")
            },
            Unauthorized =>
                Response.unauthorized(),
        }
    }
}
```

Handlers retornam `Result<T, ApiError>`. O compilador verifica se todo caminho
retorna `Ok(T)` (que implementa `IntoResponse` via `T`)
ou `Err(ApiError)` (que o implementa via a implementação acima).
Não há caminho que não seja renderizado.

## Cadeias de erro e origem {#error-chains-and-source}

Um aprimoramento futuro adiciona `Error` como um protocolo de primeira classe:

```verum
public type Error is protocol {
    fn message(&self) -> Text;
    fn source(&self) -> Maybe<&dyn Error>;
    fn backtrace(&self) -> Maybe<Backtrace>;
    fn category(&self) -> ErrorCategory;
};
```

`source()` fornece a cadeia — `HandlerError -> RepositoryError ->
DbError -> IoError`. O middleware de logging desenrola toda a cadeia
em um registro JSON estruturado; o cliente vê apenas o
`public_message()` de nível superior.

A camada de prazo limite da requisição preserva a variante e a carga útil de `WeftError` de um handler. Para um erro personalizado, ela chama `IntoResponse.into_route_result`. A implementação padrão retorna a resposta produzida por `into_response`, incluindo seu status HTTP. Uma requisição expirada produz `WeftError.Timeout`. [Prazos de requisição](./service#set-a-request-deadline)

## `errdefer` — limpeza em caminho de erro {#errdefer-error-path-cleanup}

O `errdefer` do Verum registra um bloco que executa somente se a função
retornar `Err`:

```verum
async fn acquire_and_process(pool: &Pool) -> Result<Data, E> {
    let conn = pool.acquire().await?;
    errdefer { pool.release(conn); }     // limpeza apenas em erro
    let data = conn.query().await?;
    pool.release(conn);                   // caminho normal
    Ok(data)
}
```

O Weft usa isso em caminhos quentes (adquirir buffer -> errdefer liberar ->
usar -> liberar em sucesso). Não é necessário boilerplate de `try-finally`.

## Estado {#status}

- **Implementação**: completa para `WeftError`; um protocolo `Error`
  de primeira classe com `source()` e `backtrace()` ainda não está implementado.
- **Conformidade**: teste `error_shape` passando.

## Documentação relacionada {#related-documentation}

- [Service / Layer / ServiceBuilder](./service) — erros fluem através da composição de camadas.
- [Handler e extratores](./handler) — `ExtractRejection` é o erro tipado de extrator.
- [Contrapressão](./backpressure) — usa `category().is_retryable()`.
