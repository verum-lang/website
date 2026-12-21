---
sidebar_position: 4
title: Router — Radix-Baum-Dispatcher
description: O(k)-Pfadabgleich auf einem Radix-Baum. Statische, Parameter- und Wildcard-Segmente. Verschachtelung von Sub-Routern mit Präfixentfernung. Methodenbewusstes Dispatching. SMT-verifizierte Monotonie von Parametern mit Verfeinerungstypen.
locale: "de"
canonicalId: "stdlib/net/weft/router"
canonicalSha256: "866282ccd5c454aa"
slug: "/de/docs/stdlib/net/weft/router"
---

# `core.net.weft.router` {#core-net-weft-router}

Der Router gleicht jede Anfrage anhand der HTTP-Methode und des Pfadsegments ab.
Er implementiert selbst `Handler`, sodass ein Router über `.nest()` in einen
anderen Router komponiert, in `.layer()` eingewickelt und als Wurzel-Handler
von `WeftApp` eingesetzt werden kann.

Quelle: `core/net/weft/router.vr`.

## Pfadmuster {#path-patterns}

Drei Segmenttypen:

| Form | Abgleich | Gespeichert |
|---|---|---|
| `/literal` | exakt `"literal"` | `Segment.Static(Text)` |
| `/:name` | beliebiges einzelnes Segment | `Segment.Param(Text)` |
| `/*name` | Rest (ein oder mehrere Segmente) | `Segment.Wildcard(Text)` |

Ein Wildcard muss das **letzte** Segment des Musters sein. Ein Wildcard in
der Mitte löst eine `Router.route`-Panic zur Kompilierzeit aus.

Statische Segmente haben Vorrang vor `:param`, was wiederum Vorrang vor
`*wildcard` hat. Innerhalb statischer Segmente gewinnt die längste exakte
Übereinstimmung — dies ist die übliche Disambiguierung eines Radix-Baums.

```verum
let app = Router.new()
    .route("/users",          Method.Get, list_users)        // exakt
    .route("/users/:id",      Method.Get, get_user)          // Parameter
    .route("/users/admin",    Method.Get, get_admin_user)    // exakt gewinnt
    .route("/static/*path",   Method.Get, serve_static);     // Wildcard
```

`/users/admin` trifft `get_admin_user`, nicht `get_user(/users/:id)`.

## Methodenbewusstes Dispatching {#method-aware-dispatch}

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

Die fünf Methoden-Kurzformen sind syntaktischer Zucker über
`.route(pattern, Method.X, handler)`. Für bedingtes `PUT` oder die Behandlung
von `OPTIONS` verwenden Sie direkt `.route`.

Das Registrieren eines Handlers für eine bereits vorhandene Methode und einen
Pfad ersetzt diesen Eintrag. Eine Anfrage, für deren Methode kein Eintrag
vorliegt, wandert weiter zu verschachtelten Routern und dem konfigurierten
Fallback. Ohne Treffer oder Fallback gibt das Dispatching
`WeftError.RouteNotFound` zurück.

Ein Handler kann seinen eigenen Fehlertyp zurückgeben, der `IntoResponse`
implementiert. Standardmäßig gibt der Router die von dieser Implementierung
erzeugte Antwort samt Status und Body zurück. Ein Handler, der
`WeftError.Timeout` zurückgibt, bewahrt den Fehler für den Aufrufer des
Dispatchings. Unter macOS kann ein natives Programm, das mehrere solcher
Handler registriert und dispatcht, mit einem Segmentation Fault abbrechen. Der
Interpreter gibt die einzelnen Antworten zurück.

## Verschachtelung — `.nest()` {#nesting-nest}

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

Das Pfadpräfix wird **entfernt**, bevor der innere Router die Anfrage sieht —
`list_users_v1` sieht seinen Pfad als `/users`, passend zum inneren Muster.

Die Registrierungsreihenfolge bei Verschachtelung ist entscheidend: Das
**erste** passende verschachtelte Präfix gewinnt. Zuerst wird der Hauptbaum
geprüft; verschachtelte Router laufen nur bei einem Fehlschlag im Hauptbaum;
zuletzt läuft `.fallback`, wenn kein Baum einen Treffer liefert.

Ein verschachteltes Präfix muss:

- mit `/` beginnen,
- nicht mit `/` enden (außer bei der Wurzel `/`, die einen Sonderfall darstellt).

`/api/v1/` wird bei der Registrierung zu `/api/v1` normalisiert.

## Fallback — `.fallback()` {#fallback-fallback}

```verum
public fn fallback<H: Handler + 'static>(mut self, handler: H) -> Router
```

Auffang-Handler, wenn keine Route passt. Typische Verwendung:

```verum
let app = Router.new()
    .get("/", index)
    .nest("/api", api_router)
    .fallback(serve_static);  // letzter Ausweg: versuchen, eine statische Datei auszuliefern
```

Ohne `.fallback` erhält eine nicht zugeordnete Anfrage
`WeftError.RouteNotFound`, was als 404 Not Found gerendert wird.

## Layer-Anbindung {#layer-attachment}

Der Router selbst ist ein `Handler`, daher:

```verum
// `layer` gehört zu `ServiceBuilder`, nicht zu `Router` — der Router ist
// der innerste Service und der Builder umschließt ihn. Verifiziert gegen
// `core/net/weft/service.vr` (`ServiceBuilder.new / layer / build`) und das
// ausgearbeitete Beispiel in `core/net/weft/timeout.vr`.
let router = Router.new()
    .get("/", index);

let app = ServiceBuilder.new(router)
    .layer(TracingLayer.new())     // äußerster zuerst; umschließt den gesamten Router
    .layer(TimeoutLayer.ms(5000))
    .layer(RateLimitLayer.new(1000, 100))    // rps, Burst
    .build();
```

Sie können Layer auch **auf einzelne Sub-Router** anwenden:

```verum
let admin_router = Router.new()
    .get("/dashboard", admin_dashboard);

let admin = ServiceBuilder.new(admin_router)
    // `jwt` oder `mtls`; es gibt kein `admin_only` — die Abgrenzung leistet
    // das `nest` unten, nicht der Layer.
    .layer(SpiffeAuthLayer.jwt(admin_secret()))
    .build();

let routes = Router.new()
    .nest("/admin", admin)        // Auth gilt nur für /admin/*
    .nest("/api", public_api);

let app = ServiceBuilder.new(routes)
    .layer(TracingLayer.new())    // Tracing gilt für alles
    .build();
```

## `match_request` — direkte Abgleich-API {#matchrequest-direct-matching-api}

```verum
public fn match_request(&self, req: &mut WeftRequest)
    -> Maybe<&RouteHandler>
```

Ein erfolgreicher Abgleich befüllt `req.path_params` und leiht den
registrierten `RouteHandler` vom Router aus. Dessen Methode `Handler.handle`
gibt `Result<Response, WeftError>` zurück.

## Routen mit Verfeinerungstypen {#refinement-typed-routes}

Die zentrale Besonderheit: Eine Route kann Einschränkungen auf Typebene für
ihre Parameter deklarieren, und der Compiler beweist zur Typprüfungszeit, dass
die Handler-Signatur mit dem URL-Muster kompatibel ist.

```verum
type ValidApiVersion is Text where |s| {
    s == "v1" || s == "v2" || s == "v3"
};

type UserId is Int where |n| { n >= 1 && n <= 1_000_000_000 };

async fn get_user(
    PathParam(version): PathParam<ValidApiVersion>,
    PathParam(id): PathParam<UserId>,
) -> Json<User> {
    // SMT hat bereits bewiesen: version ist eines von v1/v2/v3,
    // id liegt in [1, 10^9]. Defensive Prüfungen sind nachweislich unnötig.
}

let app = Router.new()
    .route("/api/:version/users/:id", Method.Get, get_user);
```

Wenn Sie vergessen, `ValidApiVersion` um `"v4"` zu erweitern, liefert die Route
`/api/v4/users/42` den Status 400 (Verfeinerungsverletzung). Wenn Sie für
`/api/:version/users/:id` einen Handler registrieren, der
`PathParam<DifferentRefinement>` erwartet, weist der Compiler die Registrierung
mit einem vom SMT-Solver abgeleiteten Gegenbeispiel zurück.

Dies ist die Regel der **monotonen Verfeinerungskomposition**:

1. **Verengung**: Der Handler-Parameter `P` akzeptiert einen Extraktorwert
   `Q` nur dann, wenn `Q ⊆ P` (SMT beweist die Implikation).
2. **Erweiterung**: Verboten ohne explizites `refinement_cast` (selten, für
   Legacy-Interoperabilität).
3. **Kette**: Extraktor → Middleware-Verengung → Handler-Parameter — SMT
   durchläuft die gesamte Kette.
4. **SMT-Budget**: Jede Verifikationspflicht hat ein `@verify`-Timeout
   (Standard 200 ms `static`, 20 ms `fast`-Modus, 5 s `thorough`).
5. **Caching**: Ergebnisse werden memoisiert, sodass wiederholte Builds
   Beweise wiederverwenden.

Siehe [refined_routes](./refined_routes) für die Brücke zwischen dem
Verfeinerungssystem der Sprache und dem Router.

## Entscheidungsbaum zur Kompilierzeit {#compile-time-decision-tree}

Eine künftige Erweiterung: Die Menge der Router-Muster wird zur Kompilierzeit
über `meta fn` in einen statischen Entscheidungsbaum umgewandelt. Das Ergebnis
ist eine konstante `dispatch`-Funktion, die zu einer Sprungtabelle kompiliert
wird — null Hash-Map-Nachschlagen zur Laufzeit, null Allokationen pro Anfrage.

```verum
@const
fn build_router(routes: List<RouteSpec>) -> CompiledRouter {
    // SMT-geprüft auf Mehrdeutigkeit. Ausgabe ist ein statischer Dispatch-Baum.
}

meta fn expand_router_macro(input: tt) -> TokenStream
    using [AstAccess, TypeInfo, CompileDiag]
{
    let routes = parse_route_list(input)?;
    verify_no_ambiguities(&routes)?;       // SMT: überlappen sich Muster?
    verify_handler_signatures(&routes)?;   // SMT: Extraktor-Obermenge der Routenverfeinerung?
    let static_table = build_router(routes);
    quote {
        const COMPILED_ROUTER: CompiledRouter = ${lift(static_table)};
        fn dispatch(req: Request) -> Response { COMPILED_ROUTER.dispatch(req) }
    }
}
```

Die Routenkompilierung zur Übersetzungszeit ist derzeit nicht implementiert; das Laufzeit-Routing verwendet den oben beschriebenen Radix-Baum.

## Status {#status}

- **Implementierung**: vollständig (Radix-Baum, Verschachtelung, Fallback, Layer).
- **Konformität**: Die Tests `router_basic` und `router_nest` bestehen.
- **Kompilierzeit-Dispatch**: Ein kompilierter Dispatch-Baum ist nicht implementiert.
- **Leistung**: Die Suche folgt dem Radix-Baum und hängt von den abgeglichenen
  Pfadsegmenten ab. Durch diese API-Referenz wird keine portierbare Latenzgrenze
  zugesichert.

## Weiterführende Dokumentation {#related-documentation}

- [Handler & Extraktoren](./handler)
- [Service / Layer / ServiceBuilder](./service)
- [Routen mit Verfeinerungstypen](./refined_routes)
- [Listener](./listener)
