---
sidebar_position: 2
title: Service / Layer / ServiceBuilder
description: "Interroger la disponibilité d'un service Weft, distribuer des requêtes avec un Permit affine, composer des couches middleware par emprunt et appliquer des délais par requête."
status: partial
status_detail: "core-tests/net/weft/service réussit sous l'interpréteur en couvrant ServiceBuilder, Identity, Layer.wrap et la construction de TimeoutLayer ; la répartition générique de types associés de ServiceBuilder.layer et la parité AOT native nécessitent une validation distincte."
locale: "fr"
canonicalId: "stdlib/net/weft/service"
canonicalSha256: "88e30493c896063f"
slug: "/fr/docs/stdlib/net/weft/service"
---

# `core.net.weft.service` et `core.net.weft.timeout` {#core-net-weft-service-core-net-weft-timeout}

`core.net.weft.service` définit les protocoles composables de traitement de
requêtes de Weft (`Service<Req, Resp>` et `Layer<Inner>`), le jeton de
disponibilité affine (`Permit`) et le compositeur fluide de middlewares
(`ServiceBuilder<S>`). `core.net.weft.timeout` bâtit l'application d'échéances
par requête (`TimeoutLayer`) au-dessus de `Layer`.

## Démarrage rapide {#quick-start}

Construisez `Identity`, une couche `TimeoutLayer` par requête et un `ServiceBuilder` :

```verum
mount core.net.weft.service.{Identity, ServiceBuilder};
mount core.net.weft.timeout.{TimeoutLayer};

fn main() {
    let _id = Identity.new();
    let _timeout = TimeoutLayer.ms(5_000);
    let built = ServiceBuilder.new(42).build();
    assert_eq(built, 42);
    print(f"weft service ok: {built}");
}
```

## `Service<Req, Resp>` et `Permit` affine {#service-and-affine-permit}

`Service<Req, Resp>` sépare le sondage de contre-pression (`poll_ready`) de
l'exécution de la requête (`call`) :

```verum
public type Service<Req, Resp> is protocol {
    type Error;

    fn poll_ready(&mut self, cx: &mut Context) -> Poll<Result<(), Self.Error>>;
    async fn call(&mut self, req: Req) -> Result<Resp, Self.Error>;
};
```

Le code applicatif doit obtenir un `Permit<S, Req, Resp>` affine via
`ready(&mut service).await?` au lieu d'appeler `poll_ready` et `call`
manuellement. Les règles des types affines garantissent statiquement que chaque
autorisation de disponibilité autorise au plus un `permit.dispatch(req).await`.

| Résultat de `poll_ready` | Comportement de `ready(&mut svc)` |
| --- | --- |
| `Poll.Pending` | Suspend jusqu'à ce que le réveilleur enregistré notifie et interroge de nouveau |
| `Poll.Ready(Result.Ok(()))` | Se résout en `Result.Ok(permit)` autorisant un `dispatch` |
| `Poll.Ready(Result.Err(error))` | Se termine avec `Result.Err(error)` |

```verum
mount core.net.weft.service.{Service, Permit, ready};
mount core.async.poll.{Poll};
mount core.async.waker.{Context};

type Counter is { polls: Int, total: Int };

implement Service<Int, Int> for Counter {
    type Error = Int;

    fn poll_ready(&mut self, cx: &mut Context) -> Poll<Result<(), Int>> {
        self.polls = self.polls + 1;
        if self.polls == 1 {
            cx.waker().wake_by_ref();
            return Poll.Pending;
        }
        Poll.Ready(Result.Ok(()))
    }

    async fn call(&mut self, amount: Int) -> Result<Int, Int> {
        self.total = self.total + amount;
        Result.Ok(self.total)
    }
}

async fn add(counter: &mut Counter, amount: Int) -> Result<Int, Int> {
    let permit: Permit<Counter, Int, Int> = ready<Counter, Int, Int>(counter).await?;
    permit.dispatch(amount).await
}
```

- `Permit` et `PollReadyFuture` sont `affine` ; consommer `permit` dans
  `dispatch` libère l'emprunt `&mut S` afin qu'un nouveau permis puisse être
  demandé ensuite.
- Interroger un `PollReadyFuture` après qu'il a déjà renvoyé `Poll.Ready`
  déclenche une panique.

## `Layer<Inner>`, `ServiceBuilder<S>` et `Identity` {#layer-servicebuilder-and-identity}

```verum
public type Layer<Inner> is protocol {
    type Wrapped;
    fn wrap(&self, inner: Inner) -> Self.Wrapped;
};

public type ServiceBuilder<S> is {
    inner: S,
};

implement<S> ServiceBuilder<S> {
    public fn new(svc: S) -> ServiceBuilder<S>;
    public fn layer<L: Layer<S>>(self, layer: &L) -> ServiceBuilder<L.Wrapped>;
    public fn build(self) -> S;
}
```

Règles clés de composition :

- **`ServiceBuilder.layer` emprunte `&L`** : passez `&layer` plutôt que de
  déplacer `layer` par valeur. Si une `Layer` personnalisée renvoie une
  enveloppe empruntant `&self`, l'appelant doit maintenir cette couche en vie
  pendant toute la durée de vie du service construit. Les couches standard
  produisent des enveloppes possédées et `'static` : les couches avec état
  (`RateLimitLayer`, `ConcurrencyLimitLayer`, `SpiffeAuthLayer`, ainsi que
  `CircuitBreakerLayer` et `RetryLayer` dans `core.net.proxy`) clonent leurs
  descripteurs internes `Shared<...>` (`RetryLayer` clonant également son
  budget de réessai optionnel lorsqu'il est configuré), tandis que
  `TimeoutLayer` copie sa `Duration` et enveloppe `inner` dans
  `Shared.new(inner)` à l'intérieur de `wrap`.
- **Enveloppement de l'intérieur vers l'extérieur** : `.layer(&a).layer(&b)`
  enveloppe d'abord `inner` avec `a` puis enveloppe ce résultat avec `b`, de
  sorte que `b` s'exécute en premier sur les requêtes entrantes et que `a`
  s'exécute plus près du gestionnaire le plus interne.
- **`Identity.new()`** : laisse passer le service interne inchangé, utile pour
  les piles de middlewares conditionnelles.

### Exemple de couche par emprunt {#borrowing-layer-example}

```verum
mount core.net.weft.service.{Layer, ServiceBuilder};

type Setting is { value: Int };

implement Layer<Int> for Setting {
    type Wrapped = &Int;
    fn wrap(&self, _inner: Int) -> &Int { &self.value }
}

fn setting_value(layer: &Setting) -> &Int {
    let builder: ServiceBuilder<Int> = ServiceBuilder.new(7);
    builder.layer(layer).build()
}
```

## Exemple serveur complet : composer des middlewares avec `TimeoutLayer` {#worked-server-example-composing-middleware-with-timeoutlayer}

Cet exemple enveloppe un `Router` dans `RateLimitLayer`, `TimeoutLayer` et
`LoadShedLayer`, puis le lie avec `WeftApp` :

```verum
mount core.net.http.{Method, Response};
mount core.net.weft.app.{WeftApp};
mount core.net.weft.backpressure.{RateLimitLayer, LoadShedLayer};
mount core.net.weft.error.{WeftError};
mount core.net.weft.handler.{Handler, WeftRequest};
mount core.net.weft.response_ext.{resp_text};
mount core.net.weft.router.{Router};
mount core.net.weft.service.{ServiceBuilder};
mount core.net.weft.timeout.{TimeoutLayer};

type PingHandler is ();

implement Handler for PingHandler {
    type Error = WeftError;

    async fn handle(&self, _req: WeftRequest) -> Result<Response, WeftError> {
        Result.Ok(resp_text("pong"))
    }
}

async fn run_server() -> Result<(), Text> {
    let router = Router.new()
        .route("/ping", Method.Get, PingHandler);

    let rate_limit = RateLimitLayer.new(500, 50);
    let timeout = TimeoutLayer.ms(2_000);
    let load_shed = LoadShedLayer.with_retry_after(2);

    // Ordre entrant : load_shed -> timeout -> rate_limit -> router.
    let app = ServiceBuilder.new(router)
        .layer(&rate_limit)
        .layer(&timeout)
        .layer(&load_shed)
        .build();

    let server = WeftApp.new(app).bind("127.0.0.1:8080")?;
    server.serve().await
}
```

## Échéances par requête (`core.net.weft.timeout`) {#set-a-request-deadline}

`TimeoutLayer.ms(millis)`, `TimeoutLayer.secs(seconds)` et
`TimeoutLayer.new(duration)` enveloppent tout `Handler` dans
`TimeoutHandler<H>` (stockant le gestionnaire interne dans `Shared<H>`).

- Chaque requête reçoit une nouvelle échéance ; les durées négatives ou nulles
  renvoient immédiatement `WeftError.Timeout` avant la répartition. Les durées
  positives sont arrondies au milliseconde entier supérieur si nécessaire.
- Un gestionnaire renvoyant `WeftError` (tel que `WeftError.BadRequest`)
  préserve son erreur via `IntoResponse.into_route_result`. Une erreur
  personnalisée est rendue via son implémentation `IntoResponse` (par exemple
  en conservant HTTP 422). Une échéance expirée renvoie `WeftError.Timeout`
  (HTTP 504).
- Sous l'interpréteur, la couche de délai attend la fin de la tâche de requête
  et de ses enfants ; les points de suspension observent l'interruption, tandis
  qu'un code bloquant sans cession de contrôle peut prolonger l'attente.
  L'abaissement natif de la tâche générique de délai est actuellement
  indisponible.

## Voir aussi {#see-also}

- [Gestionnaires et extracteurs FromRequest](./handler)
- [Routeur](./router)
- [Contre-pression et délestage de charge](./backpressure)
- [Modèle d'erreur](./error)
