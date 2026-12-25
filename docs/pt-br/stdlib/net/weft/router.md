---
sidebar_position: 4
title: Roteador — despachante em árvore radix
description: "Correspondência de caminhos em O(k) em uma árvore radix. Segmentos estáticos, de parâmetro e curinga. Aninhamento de sub-roteadores com remoção de prefixo. Despacho sensível ao método. Monotonicidade de parâmetros com tipos de refinamento verificada por SMT."
locale: "pt-br"
canonicalId: "stdlib/net/weft/router"
canonicalSha256: "866282ccd5c454aa"
slug: "/pt-br/docs/stdlib/net/weft/router"
---

# `core.net.weft.router` {#core-net-weft-router}

O roteador faz a correspondência de cada requisição por método HTTP e segmento de caminho. Ele próprio implementa `Handler`, de modo que um `Router` pode ser composto dentro de outro `Router` via `.nest()`, envolvido em `.layer()` e servir como o handler raiz de `WeftApp`.

Código-fonte: `core/net/weft/router.vr`.

## Padrões de caminho {#path-patterns}

Três tipos de segmento:

| Forma | Correspondência | Armazenado como |
|---|---|---|
| `/literal` | `"literal"` exatamente | `Segment.Static(Text)` |
| `/:name` | qualquer segmento único | `Segment.Param(Text)` |
| `/*name` | cauda (um ou mais segmentos) | `Segment.Wildcard(Text)` |

O curinga deve ser o **último** segmento do padrão. Um curinga no meio provoca um pânico de `Router.route` em tempo de compilação.

Segmentos estáticos têm prioridade sobre `:param`, que tem prioridade sobre `*wildcard`. Entre segmentos estáticos, vence a correspondência exata mais longa — essa é a desambiguação padrão de árvore radix.

```verum
let app = Router.new()
    .route("/users",          Method.Get, list_users)        // exato
    .route("/users/:id",      Method.Get, get_user)          // parâmetro
    .route("/users/admin",    Method.Get, get_admin_user)    // exato vence
    .route("/static/*path",   Method.Get, serve_static);     // curinga
```

`/users/admin` corresponde a `get_admin_user`, e não a `get_user(/users/:id)`.

## Despacho sensível ao método {#method-aware-dispatch}

```verum
implement Router {
    public fn route<H: Handler + 'static>(
        mut self, pattern: Text, method: Method, handler: H,
    ) -> Router

    public fn get<H: Handler + 'static>(self, pattern: Text, handler: H) -> Router
    public fn post<H: Handler + 'static>(self, pattern: Text, handler: H) -> Router
    public fn put<H: Handler + 'static>(self, pattern: Text, handler: H) -> Router
    public fn delete<H: Handler + 'static>(self, pattern: Text, handler: H) -> Router
    public fn patch<H: Handler + 'static>(self, pattern: Text, handler: H) -> Router
}
```

Os cinco atalhos de método são açúcar sintático para `.route(pattern, Method.X, handler)`. Para tratamento condicional de `PUT` ou para `OPTIONS`, use `.route` diretamente.

Registrar um handler para um método e caminho já existentes substitui essa entrada. Uma requisição cujo método não tenha entrada continua para roteadores aninhados e para o fallback configurado. Sem correspondência nem fallback, o despacho retorna `WeftError.RouteNotFound`.

Um handler pode retornar seu próprio tipo de erro implementando `IntoResponse`. Por padrão, o roteador retorna a resposta produzida por essa implementação, incluindo seu status e corpo. Um handler que retorna `WeftError.Timeout` preserva o erro para o chamador do despacho. No macOS, um programa nativo que registra e despacha múltiplos handlers desse tipo pode terminar com falha de segmentação (*segmentation fault*). O interpretador retorna as respostas individuais.

## Aninhamento — `.nest()` {#nesting-nest}

```verum
let api_v1 = Router.new()
    .get("/users",      list_users_v1)
    .post("/users",     create_user_v1);

let api_v2 = Router.new()
    .get("/users",      list_users_v2)
    .post("/users",     create_user_v2);

let app = Router.new()
    .nest("/api/v1", api_v1)
    .nest("/api/v2", api_v2)
    .fallback(static_fallback);
```

O prefixo do caminho é **removido** antes de o roteador interno ver a requisição — `list_users_v1` enxerga seu caminho como `/users`, correspondendo ao padrão interno.

A ordem de registro aninhado importa: vence o **primeiro** prefixo aninhado que corresponder. A árvore principal é verificada primeiro; os aninhados só executam quando não há correspondência na principal; por fim, `.fallback` executa quando não há correspondência em nenhuma árvore.

Um prefixo aninhado deve:

- começar com `/`,
- não terminar com `/` (exceto a raiz `/`, que é um caso especial).

`/api/v1/` é normalizado para `/api/v1` no momento do registro.

## Fallback — `.fallback()` {#fallback-fallback}

```verum
public fn fallback<H: Handler + 'static>(mut self, handler: H) -> Router
```

Captura geral quando nenhuma rota corresponde. Uso típico:

```verum
let app = Router.new()
    .get("/", index)
    .nest("/api", api_router)
    .fallback(serve_static);  // último recurso: tentar servir um arquivo estático
```

Sem `.fallback`, uma requisição sem correspondência recebe `WeftError.RouteNotFound`, que é renderizado como 404 Not Found.

## Anexo de camadas {#layer-attachment}

O próprio `Router` é um `Handler`, portanto:

```verum
// `layer` pertence a `ServiceBuilder`, não a `Router` — o roteador é o
// serviço mais interno e o construtor o envolve. Verificado em
// `core/net/weft/service.vr` (`ServiceBuilder.new / layer / build`) e no
// exemplo prático em `core/net/weft/timeout.vr`.
let router = Router.new()
    .get("/", index);

let app = ServiceBuilder.new(router)
    .layer(TracingLayer.new())     // mais externo primeiro; envolve todo o roteador
    .layer(TimeoutLayer.ms(5000))
    .layer(RateLimitLayer.new(1000, 100))    // rps, burst
    .build();
```

Você também pode aplicar camadas **em sub-roteadores individuais**:

```verum
let admin_router = Router.new()
    .get("/dashboard", admin_dashboard);

let admin = ServiceBuilder.new(admin_router)
    // `jwt` ou `mtls`; não existe `admin_only` — o escopo é o
    // `nest` abaixo, não a camada.
    .layer(SpiffeAuthLayer.jwt(admin_secret()))
    .build();

let routes = Router.new()
    .nest("/admin", admin)        // a autenticação aplica-se apenas a /admin/*
    .nest("/api", public_api);

let app = ServiceBuilder.new(routes)
    .layer(TracingLayer.new())    // o rastreamento aplica-se a tudo
    .build();
```

## `match_request` — API de correspondência direta {#matchrequest-direct-matching-api}

```verum
public fn match_request(&self, req: &mut WeftRequest)
    -> Maybe<&RouteHandler>
```

Uma correspondência bem-sucedida preenche `req.path_params` e empresta o `RouteHandler` registrado a partir do roteador. Seu método `Handler.handle` retorna `Result<Response, WeftError>`.

## Rotas com tipos de refinamento {#refinement-typed-routes}

O recurso de destaque. Uma rota pode declarar restrições em nível de tipo sobre seus parâmetros, e o compilador prova em tempo de verificação de tipos que a assinatura do handler é compatível com o padrão de URL.

```verum
type ValidApiVersion is Text where |s| {
    s == "v1" || s == "v2" || s == "v3"
};

type UserId is Int where |n| { n >= 1 && n <= 1_000_000_000 };

async fn get_user(
    PathParam(version): PathParam<ValidApiVersion>,
    PathParam(id): PathParam<UserId>,
) -> Json<User> {
    // O SMT já provou: version é um de v1/v2/v3,
    // id está em [1, 10^9]. Verificações defensivas são provadamente desnecessárias.
}

let app = Router.new()
    .route("/api/:version/users/:id", Method.Get, get_user);
```

Se você esquecer de atualizar `ValidApiVersion` para adicionar `"v4"`, a rota `/api/v4/users/42` retorna 400 (violação de refinamento). Se você registrar um handler para `/api/:version/users/:id` que espera `PathParam<DifferentRefinement>`, o compilador rejeita o registro com um contraexemplo derivado por SMT.

Esta é a regra de **composição monotônica de refinamentos**:

1. **Estreitamento (*narrowing*)**: o parâmetro `P` do handler aceita um valor de extrator `Q` somente se `Q ⊆ P` (o SMT prova a implicação).
2. **Alargamento (*widening*)**: proibido sem `refinement_cast` explícito (raro, para interoperabilidade com código legado).
3. **Cadeia**: extrator → estreitamento de middleware → parâmetro do handler — o SMT percorre a cadeia.
4. **Orçamento de SMT**: cada obrigação possui um tempo limite em `@verify` (padrão de 200 ms em modo `static`, 20 ms em `fast`, 5 s em `thorough`).
5. **Cache**: resultados memoizados para que compilações repetidas reutilizem provas.

Consulte [refined_routes](./refined_routes) para a ponte entre o sistema de refinamentos da linguagem e o roteador.

## Árvore de decisão em tempo de compilação {#compile-time-decision-tree}

Uma melhoria futura: o conjunto de padrões do roteador é convertido em uma árvore de decisão estática em tempo de compilação via `meta fn`. O resultado é uma função `dispatch` constante que compila para uma tabela de saltos (*jump table*) — zero buscas em mapa de hash em tempo de execução, zero alocações por requisição.

```verum
@const
fn build_router(routes: List<RouteSpec>) -> CompiledRouter {
    // Verificado por SMT quanto a ambiguidade. A saída é uma árvore de despacho estática.
}

meta fn expand_router_macro(input: tt) -> TokenStream
    using [AstAccess, TypeInfo, CompileDiag]
{
    let routes = parse_route_list(input)?;
    verify_no_ambiguities(&routes)?;       // SMT: algum padrão se sobrepõe?
    verify_handler_signatures(&routes)?;   // SMT: o extrator é superconjunto do refinamento da rota?
    let static_table = build_router(routes);
    quote {
        const COMPILED_ROUTER: CompiledRouter = ${lift(static_table)};
        fn dispatch(req: Request) -> Response { COMPILED_ROUTER.dispatch(req) }
    }
}
```

A compilação de rotas em tempo de compilação não está implementada atualmente; o roteamento em tempo de execução usa a árvore radix descrita acima.

## Estado {#status}

- **Implementação**: completa (árvore radix, nest, fallback, layer).
- **Conformidade**: testes `router_basic` e `router_nest` aprovados.
- **Despacho em tempo de compilação**: uma árvore de despacho compilada não está implementada.
- **Desempenho**: a busca segue a árvore radix e depende dos segmentos de caminho correspondidos. Nenhum limite portátil de latência é estabelecido por esta referência de API.

## Documentação relacionada {#related-documentation}

- [Handler e extratores](./handler)
- [Service / Layer / ServiceBuilder](./service)
- [Rotas com tipos de refinamento](./refined_routes)
- [Listener](./listener)
