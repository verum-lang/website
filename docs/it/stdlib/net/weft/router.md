---
sidebar_position: 4
title: "Router — dispatcher ad albero radix"
description: "Corrispondenza dei percorsi in O(k) su un albero radix. Segmenti statici, parametrici e wildcard. Annidamento di sub-router con rimozione del prefisso. Dispatch sensibile al metodo. Monotonicità dei parametri con tipi di raffinamento verificata tramite SMT."
locale: "it"
canonicalId: "stdlib/net/weft/router"
canonicalSha256: "866282ccd5c454aa"
slug: "/it/docs/stdlib/net/weft/router"
---

# `core.net.weft.router` {#core-net-weft-router}

Il router abbina ciascuna richiesta per metodo HTTP e segmento di percorso.
Implementa esso stesso `Handler`, pertanto un `Router` può essere composto
all'interno di un altro `Router` tramite `.nest()`, può essere avvolto in `.layer()`
e può fungere da handler radice di `WeftApp`.

Sorgente: `core/net/weft/router.vr`.

## Pattern di percorso {#path-patterns}

Tre tipi di segmento:

| Forma | Corrispondenza | Memorizzazione |
|---|---|---|
| `/literal` | esattamente `"literal"` | `Segment.Static(Text)` |
| `/:name` | qualsiasi singolo segmento | `Segment.Param(Text)` |
| `/*name` | coda (uno o più segmenti) | `Segment.Wildcard(Text)` |

Il wildcard deve essere l'**ultimo** segmento del pattern. Un wildcard nel
mezzo provoca un panic di `Router.route` a tempo di compilazione.

I segmenti statici hanno la priorità su `:param`, che ha la priorità su
`*wildcard`. Tra quelli statici vince la corrispondenza esatta più lunga —
questa è la disambiguazione standard dell'albero radix.

```verum
let app = Router.new()
    .route("/users",          Method.Get, list_users)        // esatto
    .route("/users/:id",      Method.Get, get_user)          // parametro
    .route("/users/admin",    Method.Get, get_admin_user)    // vince quello esatto
    .route("/static/*path",   Method.Get, serve_static);     // wildcard
```

`/users/admin` corrisponde a `get_admin_user`, non a `get_user(/users/:id)`.

## Dispatch sensibile al metodo {#method-aware-dispatch}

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

Le cinque scorciatoie per i metodi sono zucchero sintattico su
`.route(pattern, Method.X, handler)`. Per `PUT` condizionale o per
la gestione di `OPTIONS`, usa direttamente `.route`.

Registrare un handler per un metodo e un percorso già esistenti sostituisce quella voce.
Una richiesta il cui metodo non ha alcuna voce prosegue verso i router annidati e verso
il fallback configurato. Senza corrispondenza né fallback, il dispatch restituisce
`WeftError.RouteNotFound`.

Un handler può restituire il proprio tipo di errore che implementa `IntoResponse`.
Per impostazione predefinita il router restituisce la risposta prodotta da tale implementazione,
inclusi il relativo stato e corpo. Un handler che restituisce `WeftError.Timeout`
conserva l'errore per il chiamante del dispatch. Su macOS, un programma nativo
che registra ed esegue il dispatch di più handler di questo tipo può terminare con un
segmentation fault. L'interprete restituisce le singole risposte.

## Annidamento — `.nest()` {#nesting-nest}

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

Il prefisso del percorso viene **rimosso** prima che il router interno veda la
richiesta — `list_users_v1` vede il proprio percorso come `/users`, corrispondente
al pattern interno.

L'ordine di registrazione annidata è rilevante: vince il **primo** prefisso annidato
che corrisponde. L'albero principale viene controllato per primo; i router annidati vengono
eseguiti solo in caso di mancata corrispondenza nel principale; infine `.fallback` viene
eseguito in assenza di corrispondenze in qualsiasi albero.

Un prefisso annidato deve:

- iniziare con `/`,
- non terminare con `/` (eccetto la radice `/`, che è un caso speciale).

`/api/v1/` viene normalizzato in `/api/v1` al momento della registrazione.

## Fallback — `.fallback()` {#fallback-fallback}

```verum
public fn fallback<H: Handler + 'static>(mut self, handler: H) -> Router
```

Rotta catch-all quando nessuna rotta corrisponde. Utilizzo tipico:

```verum
let app = Router.new()
    .get("/", index)
    .nest("/api", api_router)
    .fallback(serve_static);  // ultima risorsa: prova a servire un file statico
```

Senza `.fallback`, una richiesta senza corrispondenza riceve `WeftError.RouteNotFound`,
che viene reso come 404 Not Found.

## Applicazione dei layer {#layer-attachment}

Lo stesso Router è un `Handler`, pertanto:

```verum
// `layer` appartiene a `ServiceBuilder`, non a `Router` — il router è
// il servizio più interno e il builder lo avvolge. Verificato rispetto a
// `core/net/weft/service.vr` (`ServiceBuilder.new / layer / build`) e all'esempio
// guidato in `core/net/weft/timeout.vr`.
let router = Router.new()
    .get("/", index);

let app = ServiceBuilder.new(router)
    .layer(TracingLayer.new())     // il più esterno per primo; avvolge l'intero router
    .layer(TimeoutLayer.ms(5000))
    .layer(RateLimitLayer.new(1000, 100))    // rps, burst
    .build();
```

Puoi anche applicare layer **a singoli sub-router**:

```verum
let admin_router = Router.new()
    .get("/dashboard", admin_dashboard);

let admin = ServiceBuilder.new(admin_router)
    // `jwt` o `mtls`; non esiste `admin_only` — la delimitazione dell'ambito è data dal
    // `nest` qui sotto, non dal layer.
    .layer(SpiffeAuthLayer.jwt(admin_secret()))
    .build();

let routes = Router.new()
    .nest("/admin", admin)        // l'autenticazione si applica solo a /admin/*
    .nest("/api", public_api);

let app = ServiceBuilder.new(routes)
    .layer(TracingLayer.new())    // il tracing si applica a tutto
    .build();
```

## `match_request` — API di corrispondenza diretta {#matchrequest-direct-matching-api}

```verum
public fn match_request(&self, req: &mut WeftRequest)
    -> Maybe<&RouteHandler>
```

Una corrispondenza riuscita popola `req.path_params` e prende in prestito dal router il
`RouteHandler` registrato. Il suo metodo `Handler.handle` restituisce
`Result<Response, WeftError>`.

## Rotte con tipi di raffinamento {#refinement-typed-routes}

La funzionalità di punta. Una rotta può dichiarare vincoli a livello di tipo sui
propri parametri, e il compilatore dimostra durante il type-checking che la
firma dell'handler è compatibile con il pattern dell'URL.

```verum
type ValidApiVersion is Text where |s| {
    s == "v1" || s == "v2" || s == "v3"
};

type UserId is Int where |n| { n >= 1 && n <= 1_000_000_000 };

async fn get_user(
    PathParam(version): PathParam<ValidApiVersion>,
    PathParam(id): PathParam<UserId>,
) -> Json<User> {
    // SMT ha già dimostrato: version è uno tra v1/v2/v3,
    // id è in [1, 10^9]. I controlli difensivi sono dimostrabilmente superflui.
}

let app = Router.new()
    .route("/api/:version/users/:id", Method.Get, get_user);
```

Se dimentichi di aggiornare `ValidApiVersion` per aggiungere `"v4"`, la rotta
`/api/v4/users/42` restituisce 400 (violazione del raffinamento). Se registri un
handler per `/api/:version/users/:id` che si aspetta
`PathParam<DifferentRefinement>`, il compilatore rifiuta la registrazione
con un controesempio derivato da SMT.

Questa è la regola di **composizione monotona dei raffinamenti**:

1. **Restringimento**: il parametro `P` dell'handler accetta un valore `Q`
   dell'estrattore solo se `Q ⊆ P` (SMT dimostra l'implicazione).
2. **Allargamento**: vietato senza un `refinement_cast` esplicito (raro,
   per interoperabilità legacy).
3. **Catena**: estrattore → restringimento nel middleware → parametro dell'handler —
   SMT percorre l'intera catena.
4. **Budget SMT**: ogni obbligo ha un timeout `@verify` (predefinito
   200 ms `static`, 20 ms modalità `fast`, 5 s `thorough`).
5. **Caching**: i risultati sono memoizzati in modo che build ripetute riutilizzino le prove.

Consulta [refined_routes](./refined_routes) per il ponte tra il sistema di
raffinamento del linguaggio e il router.

## Albero di decisione a tempo di compilazione {#compile-time-decision-tree}

Un miglioramento futuro: l'insieme dei pattern del router viene convertito in un
albero di decisione statico a tempo di compilazione tramite `meta fn`. Il risultato è
una funzione costante `dispatch` che compila in una jump table — zero lookup su
hash-map a runtime, zero allocazioni per richiesta.

```verum
@const
fn build_router(routes: List<RouteSpec>) -> CompiledRouter {
    // Verificato tramite SMT per assenza di ambiguità. L'output è un albero di dispatch statico.
}

meta fn expand_router_macro(input: tt) -> TokenStream
    using [AstAccess, TypeInfo, CompileDiag]
{
    let routes = parse_route_list(input)?;
    verify_no_ambiguities(&routes)?;       // SMT: qualche pattern si sovrappone?
    verify_handler_signatures(&routes)?;   // SMT: l'estrattore è un sovrainsieme del raffinamento della rotta?
    let static_table = build_router(routes);
    quote {
        const COMPILED_ROUTER: CompiledRouter = ${lift(static_table)};
        fn dispatch(req: Request) -> Response { COMPILED_ROUTER.dispatch(req) }
    }
}
```

La compilazione delle rotte a tempo di compilazione non è attualmente implementata; l'instradamento a runtime utilizza l'albero radix descritto sopra.

## Stato {#status}

- **Implementazione**: completa (albero radix, nest, fallback, layer).
- **Conformità**: test `router_basic` e `router_nest` superati.
- **Dispatch a tempo di compilazione**: un albero di dispatch compilato non è implementato.
- **Prestazioni**: la ricerca segue l'albero radix e dipende dai segmenti di percorso
  abbinati. Nessun limite di latenza portabile è stabilito da questo riferimento API.

## Documentazione correlata {#related-documentation}

- [Handler ed estrattori](./handler)
- [Service / Layer / ServiceBuilder](./service)
- [Rotte con tipi di raffinamento](./refined_routes)
- [Listener](./listener)
