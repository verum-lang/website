---
sidebar_position: 4
title: Roteador — despachante em árvore radix
description: Roteamento HTTP em árvore radix com segmentos estáticos, parametrizados e curinga, aninhamento de sub-roteadores com remoção de prefixo, manipuladores de fallback e encapsulamento de middleware.
status: partial
status_detail: "core-tests/net/weft/router passa no interpretador cobrindo rotas estáticas, capturas de :param e *wildcard, discriminação de métodos HTTP, aninhamento e fallbacks; a paridade AOT nativa é rastreada separadamente."
locale: "pt-br"
canonicalId: "stdlib/net/weft/router"
canonicalSha256: "de30b8963b056c93"
slug: "/pt-br/docs/stdlib/net/weft/router"
---

# `core.net.weft.router` {#core-net-weft-router}

`Router` faz a correspondência de requisições HTTP recebidas por método e segmentos de caminho em uma árvore radix. Como `Router` implementa `Handler`, um roteador pode servir como o manipulador raiz de `WeftApp`, ser composto em roteadores pais via `.nest()` ou ser envolvido por middleware via `ServiceBuilder`.

## Início rápido {#quick-start}

Monte um `Router` raiz e aninhe um sub-roteador versionado sob um prefixo de caminho:

```verum
mount core.net.weft.router.{Router};

fn main() {
    let api_v1 = Router.new();
    let app = Router.new().nest("/api/v1", api_v1);
    let _r = app;
    print("weft router ok\n");
}
```

## Padrões de caminho e precedência {#path-patterns-and-precedence}

| Sintaxe de segmento | Correspondência | Representação interna (`Segment` privado) |
| --- | --- | --- |
| `/literal` | Segmento literal exato `"literal"` | `Segment.Static(Text)` |
| `/:name` | Qualquer segmento único não vazio, armazenado em `req.path_params["name"]` | `Segment.Param(Text)` |
| `/*name` | Cauda final do caminho (um ou mais segmentos) | `Segment.Wildcard(Text)` |

- Um segmento curinga (`*name`) deve ser o **último** segmento do padrão; colocar um curinga no meio entra em pânico ao registrar a rota.
- Segmentos estáticos têm precedência sobre segmentos `:param`, que têm precedência sobre segmentos `*wildcard`.

`Router.route` aceita qualquer tipo que implemente `Handler` (`core.net.weft.handler.Handler`):

```verum
mount core.net.http.{Method};
mount core.net.weft.router.{Router};

fn build_routes() -> Router {
    Router.new()
        .route("/users",        Method.Get, ListUsersHandler {})    // exato
        .route("/users/:id",    Method.Get, GetUserHandler {})      // parâmetro
        .route("/users/admin",  Method.Get, GetAdminHandler {})     // exato vence :id
        .route("/static/*path", Method.Get, ServeStaticHandler {})  // cauda curinga
}
```

`/users/admin` despacha para `GetAdminHandler` em vez de `GetUserHandler`.

## Despacho sensível ao método {#method-aware-dispatch}

```verum
implement Router {
    public fn new() -> Router;

    public fn route<H: Handler + 'static>(
        mut self, pattern: Text, method: Method, handler: H,
    ) -> Router;

    public fn get<H: Handler + 'static>(self, pattern: Text, handler: H) -> Router;
    public fn post<H: Handler + 'static>(self, pattern: Text, handler: H) -> Router;
    public fn put<H: Handler + 'static>(self, pattern: Text, handler: H) -> Router;
    public fn delete<H: Handler + 'static>(self, pattern: Text, handler: H) -> Router;
    public fn patch<H: Handler + 'static>(self, pattern: Text, handler: H) -> Router;

    public async fn dispatch(&self, mut req: WeftRequest) -> Result<Response, WeftError>;
}
```

- Os cinco métodos abreviados encaminham diretamente para `.route(pattern, Method.<X>, handler)`. Use `.route(...)` para `Head`, `Options`, `Trace` ou `Connect`.
- Registrar um segundo manipulador para o mesmo `(pattern, method)` substitui a entrada anterior.
- Uma requisição cujo caminho não corresponde a nenhum manipulador para seu método HTTP prossegue para os roteadores aninhados e depois para `.fallback(...)`. Sem correspondência ou fallback, o despacho retorna `WeftError.RouteNotFound` (HTTP 404).
- Manipuladores que retornam um erro personalizado implementando `IntoResponse` renderizam sua resposta na fronteira do roteador via `into_route_result`, enquanto variantes de `WeftError` (como `WeftError.Timeout`) propagam-se como `Result.Err(WeftError)` para que middlewares externos possam classificá-las.

:::note{title="Nota sobre despacho nativo no macOS"}
No macOS, um binário nativo AOT que registra e despacha múltiplos manipuladores distintos retornando erros `IntoResponse` personalizados pode atualmente atingir uma falha de segmentação; o interpretador executa esses despachos de forma limpa.
:::

## Aninhando sub-roteadores (`.nest()`) {#nesting-sub-routers-nest}

```verum
public fn nest(mut self, prefix: Text, inner: Router) -> Router;
```

`.nest(prefix, inner)` monta outro **`Router`** sob `prefix`, removendo `prefix` de `req.path` antes de despachar para `inner`:

```verum
mount core.net.weft.router.{Router};

fn build_versioned_api() -> Router {
    let api_v1 = Router.new()
        .get("/users",  list_users_v1)
        .post("/users", create_user_v1);

    let api_v2 = Router.new()
        .get("/users",  list_users_v2)
        .post("/users", create_user_v2);

    Router.new()
        .nest("/api/v1", api_v1)
        .nest("/api/v2", api_v2)
        .fallback(static_fallback)
}
```

- `prefix` deve começar com `/`; barras finais como `/api/v1/` são normalizadas para `/api/v1` no registro.
- A ordem de despacho é: árvore radix principal primeiro, depois roteadores aninhados na ordem de registro (vence o primeiro prefixo correspondente) e depois `.fallback(...)`.

## Manipuladores de fallback (`.fallback()`) {#fallback-handlers-fallback}

```verum
public fn fallback<H: Handler + 'static>(mut self, handler: H) -> Router;
```

Registra um manipulador genérico invocado quando nem a árvore principal nem qualquer roteador aninhado corresponde. Sem um fallback, requisições sem correspondência retornam `WeftError.RouteNotFound`.

## Anexando camadas de middleware {#attaching-middleware-layers}

Camadas de middleware são anexadas via `ServiceBuilder` (passando cada camada por referência `&L`), nunca por meio de um método em `Router`:

```verum
mount core.net.weft.router.{Router};
mount core.net.weft.service.{ServiceBuilder};
mount core.net.weft.tracing.{TracingLayer};
mount core.net.weft.timeout.{TimeoutLayer};
mount core.net.weft.backpressure.{RateLimitLayer};

fn build_app() {
    let router = Router.new()
        .get("/", index);

    let tracing = TracingLayer.new();
    let timeout = TimeoutLayer.ms(5_000);
    let rate_limit = RateLimitLayer.new(1_000, 100);

    let _app = ServiceBuilder.new(router)
        .layer(&tracing)
        .layer(&timeout)
        .layer(&rate_limit)
        .build();
}
```

### Limitando middleware a uma subárvore {#scoping-middleware-to-a-sub-tree}

Como `Router.nest(prefix, inner)` exige `inner: Router` (não um `Handler` encapsulado arbitrário), anexe middleware com escopo de rota envolvendo manipuladores individuais antes de registrá-los no sub-roteador, ou aplicando a camada ao roteador inteiro e verificando o caminho dentro de uma camada de middleware:

```verum
mount core.net.weft.router.{Router};
mount core.net.weft.service.{ServiceBuilder};
mount core.net.weft.spiffe.{SpiffeAuthLayer};
mount core.net.weft.tracing.{TracingLayer};

fn build_scoped_app<P: core.net.weft.spiffe.TrustBundleProvider + Send + Sync + 'static>(bundles: P) {
    let auth = SpiffeAuthLayer.jwt(bundles);

    // Envolve o manipulador admin diretamente e depois o monta em um Router admin.
    let protected_dashboard = ServiceBuilder.new(AdminDashboardHandler)
        .layer(&auth)
        .build();

    let admin_router = Router.new()
        .get("/dashboard", protected_dashboard);

    let routes = Router.new()
        .nest("/admin", admin_router)
        .nest("/api", public_api_router());

    let tracing = TracingLayer.new();
    let _app = ServiceBuilder.new(routes)
        .layer(&tracing)
        .build();
}
```

## Correspondência direta (`match_request`) {#direct-matching-matchrequest}

```verum
public fn match_request(&self, req: &mut WeftRequest) -> Maybe<&RouteHandler>;
```

Popula `req.path_params` em caso de correspondência e empresta o `RouteHandler` registrado (cujo `Handler.handle` retorna `Result<Response, WeftError>`).

## Validando parâmetros de caminho capturados {#validating-captured-path-parameters}

Manipuladores recebem `req: WeftRequest` e validam capturas de caminho explicitamente usando `req.path_param(...)` / `core.net.weft.handler.{path_text, path_int}` ou os extratores verificados por predicado `refined_path_int` e `refined_path_text` em [`core.net.weft.refined_routes`](./refined_routes). Parâmetros inválidos retornam `ExtractRejection`, que é renderizado como HTTP `400 Bad Request`.

## Veja também {#see-also}

- [Extratores Handler & FromRequest](./handler)
- [Validando parâmetros de caminho (`refined_routes`)](./refined_routes)
- [Service / Layer / ServiceBuilder](./service)
- [Listener](./listener)
