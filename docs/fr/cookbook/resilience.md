---
title: "Délais d'expiration, nouvelles tentatives, disjoncteurs, cloisonnements"
description: "Modèles pour gérer gracieusement les défaillances face à des services distants instables — délais d'expiration, recul exponentiel, disjoncteurs, cloisonnements et limiteurs de débit bornés par clé."
locale: "fr"
canonicalId: "cookbook/resilience"
canonicalSha256: "ab736159ac2d06cd"
slug: "/fr/docs/cookbook/resilience"
---

# Résilience {#resilience}

Cinq primitives se composent pour bâtir des clients et des services robustes :

- **Délai d'expiration (timeout)** — finir par abandonner.
- **Nouvelle tentative (retry)** — réessayer après un recul avec gigue.
- **Disjoncteur (circuit breaker)** — cesser de harceler un service amont défaillant.
- **Cloisonnement (bulkhead)** — isoler les sous-systèmes défaillants des sous-systèmes sains.
- **Limiteur de débit (rate limiter)** — plafonner la fréquence des requêtes sortantes ou par client.

Cette page présente chacune de ces primitives individuellement, puis montre comment les empiler.

## Démarrage rapide {#quick-start}

Exercez directement les couches intégrées de contre-pression et de concurrence
adaptative de Verum sans dépendances réseau externes :

```verum
mount core.net.weft.adaptive.{AdaptiveConcurrencyLayer};
mount core.net.weft.backpressure.{LoadShedLayer, RateLimitLayer};

fn main() {
    let limiter = RateLimitLayer.new(50, 2);
    assert(limiter.try_consume());
    assert(limiter.try_consume());
    assert(!limiter.try_consume());

    let shed = LoadShedLayer.with_retry_after(5);
    assert_eq(shed.retry_after_seconds, 5);

    let vegas = AdaptiveConcurrencyLayer.vegas(16, 4, 64);
    assert_eq(vegas.current_limit(), 16);
    print(f"resilience ok: limit={vegas.current_limit()}, retry_after={shed.retry_after_seconds}");
}
```

## Point de jonction HTTP partagé et type d'erreur {#shared-http-seam-and-error-type}

`core.context.standard` ne fournit pas de contexte `Http` global ; les
applications déclarent généralement un contexte `context Http` léger adossé à
`core.net.Http1Client` en production et à un bouchon en mémoire dans les tests,
aux côtés d'un type somme d'erreur métier :

```verum
mount core.collections.list.{List};
mount core.net.http.{HttpError, Request, Response};

context Http {
    async fn send(req: Request) -> Result<Response, HttpError>;
}

type ServiceError is
    | Timeout
    | Deadline
    | CircuitOpen
    | Overloaded
    | Http(HttpError)
    | Status(Int)
    | Database(Text);
```

## 1. Délais d'expiration {#1-timeouts}

`core.net.http.Response` met en mémoire tampon son corps avant de revenir, donc
la lecture de la charge utile (`resp.into_body()` ou `resp.body_bytes()`) est
synchrone. Enveloppez l'appel HTTP asynchrone lui-même dans
`core.async.timeout` :

```verum
mount core.async.{timeout};
mount core.collections.list.{List};
mount core.net.http.{Request};

async fn call_with_budget(url: Text) -> Result<List<Byte>, ServiceError>
    using [Http]
{
    match timeout(5.secs(), Http.send(Request.get(url))).await {
        Result.Ok(Result.Ok(resp)) => {
            if resp.is_success() {
                Result.Ok(resp.into_body())
            } else {
                Result.Err(ServiceError.Status(resp.status_code().code()))
            }
        }
        Result.Ok(Result.Err(e)) => Result.Err(ServiceError.Http(e)),
        Result.Err(_)            => Result.Err(ServiceError.Timeout),
    }
}
```

`timeout(duration, future)` annule la future interne si elle ne s'est pas
achevée avant `duration` et renvoie `Result<F.Output, TimeoutError>`.
L'annulation est coopérative — elle se déclenche aux points `.await` de la
future interne.

### Propagation de l'échéance {#deadline-propagation}

Une **échéance (deadline)** est l'instant absolu avant lequel toute une chaîne
d'appels doit se terminer, plutôt qu'un nouveau délai accordé à chaque appel.
Déclarez un contexte `Deadline`, liez un fournisseur concret via l'instruction
`provide`, puis lisez le budget restant dans les appels en aval :

```verum
mount core.async.{timeout};
mount core.collections.list.{List};
mount core.context.standard.{Clock, Database};
mount core.net.http.{Response};
mount core.net.weft.handler.{WeftRequest};
mount core.time.{Duration, Instant};

context Deadline {
    fn get(&self) -> Instant;
}

type FixedDeadline is {
    at: Instant,
};

implement Deadline for FixedDeadline {
    fn get(&self) -> Instant { self.at }
}

async fn handle(req: WeftRequest) -> Result<Response, ServiceError>
    using [Database, Clock]
{
    let budget = parse_timeout_header(&req.headers).unwrap_or(3.secs());
    let deadline = Clock.now() + budget;

    provide Deadline = FixedDeadline { at: deadline };

    let user = lookup_user(&req).await?;        // observe Deadline
    let orders = fetch_orders(user.id).await?;  // observe Deadline
    Result.Ok(compose(user, orders))
}

async fn fetch_orders(uid: UserId) -> Result<List<Order>, ServiceError>
    using [Database, Clock, Deadline]
{
    let remaining = Deadline.get() - Clock.now();
    if remaining <= Duration.zero() {
        return Result.Err(ServiceError.Deadline);
    }
    match timeout(remaining, query_orders(uid)).await {
        Result.Ok(res) => res,
        Result.Err(_)  => Result.Err(ServiceError.Deadline),
    }
}
```

Un contexte `Deadline` répartit un même budget entre les appels imbriqués : le
gestionnaire le plus externe le fixe avec `provide`, et chaque fonction appelée
en aval respecte ce qu'il en reste.

## 2. Nouvelle tentative avec recul exponentiel {#2-retry-with-exponential-backoff}

Pour les opérations asynchrones, associez `core.async.backoff.Backoff` à
`core.async.timer.sleep` :

```verum
mount core.async.backoff.{Backoff};
mount core.async.timer.{sleep};
mount core.collections.list.{List};

async fn robust(url: &Text) -> Result<List<Byte>, ServiceError>
    using [Http]
{
    let mut backoff = Backoff.exponential_full_jitter(200.millis(), 10.secs())
        .with_max_attempts(5);

    loop {
        match call_with_budget(url.clone()).await {
            Result.Ok(bytes) => return Result.Ok(bytes),
            Result.Err(err) if !is_transient(&err) => return Result.Err(err),
            Result.Err(err) => match backoff.next_delay() {
                Maybe.Some(wait) => sleep(wait).await,
                Maybe.None       => return Result.Err(err),
            },
        }
    }
}
```

Pour les opérations synchrones, la bibliothèque standard fournit également :

- `core.base.retry` : `RetryOptions<E>`, `RetryBackoff` (`None`, `Immediate`,
  `Linear`, `Exponential`, `ExponentialJitter`, `Jittered`), ainsi que
  `retry_with_strategy(operation, options)` (et `retry`, `retry_jittered`,
  `retry_linear`, `retry_immediate`).
- `core.async` : `RetryConfig.new(max_attempts, initial_delay_ms, max_delay_ms, backoff_factor)`
  et `execute_with_retry_config(op, config)` pour des fermetures synchrones
  `fn() -> Result<T, Text>`.

### Gigue {#jitter}

Préférez `Backoff.exponential_full_jitter` ou
`Backoff.exponential_decorrelated` (ou `RetryBackoff.ExponentialJitter` pour
les nouvelles tentatives synchrones). Sans gigue, *N* clients qui échouent au
même instant réessaient tous en cadence synchronisée, amplifiant la charge sur
un service amont en cours de rétablissement.

### Prédicat de nouvelle tentative {#retry-predicate}

Filtrez les erreurs afin que les défaillances permanentes échouent rapidement au
lieu de gaspiller des tentatives :

```verum
mount core.net.http.{HttpError};

fn is_transient(e: &ServiceError) -> Bool {
    match e {
        ServiceError.Timeout => true,
        ServiceError.Http(HttpError.Timeout) => true,
        ServiceError.Http(HttpError.ConnectionFailed(_)) => true,
        ServiceError.Http(HttpError.IoFailure(_)) => true,
        ServiceError.Status(429 | 502 | 503 | 504) => true,
        ServiceError.Status(_) => false,     // erreur 4xx permanente / statut non réessayable
        _ => false,
    }
}
```

Les réponses 4xx (à l'exception de `429`) indiquent généralement une erreur
permanente de l'appelant ; ne les réessayez pas.

## 3. Disjoncteur {#3-circuit-breaker}

`CircuitBreaker` (`core.async.spawn_with`, réexporté depuis `core.async`) fait
muter sa machine à états lors de `is_call_allowed`, `record_success` et
`record_failure` (tous trois prennent `&mut self`). Enveloppez-le dans
`Shared<Mutex<CircuitBreaker>>` lors d'un partage entre tâches, et relâchez le
verrou avant tout `.await` :

```verum
mount core.async.{CircuitBreaker, CircuitBreakerConfig};
mount core.collections.list.{List};
mount core.sync.{Mutex};

let breaker = Shared.new(Mutex.new(CircuitBreaker.new(
    CircuitBreakerConfig.new(5, 30_000, 1),
)));

async fn call_breaker(b: &Mutex<CircuitBreaker>, url: &Text)
    -> Result<List<Byte>, ServiceError>
    using [Http]
{
    let allowed = {
        let mut guard = b.lock().unwrap_or_else(|p| p.into_inner());
        guard.is_call_allowed()
    };
    if !allowed {
        return Result.Err(ServiceError.CircuitOpen);
    }

    match call_with_budget(url.clone()).await {
        Result.Ok(v) => {
            let mut guard = b.lock().unwrap_or_else(|p| p.into_inner());
            guard.record_success();
            Result.Ok(v)
        }
        Result.Err(e) => {
            let mut guard = b.lock().unwrap_or_else(|p| p.into_inner());
            guard.record_failure();
            Result.Err(e)
        }
    }
}
```

Pour les gestionnaires HTTP Weft, `core.net.proxy.circuit_breaker.CircuitBreakerLayer`
fournit un enveloppeur intergiciel atomique sans verrou (`CircuitBreakerLayer.new(5, 30_000, 2)`
ou `CircuitBreakerLayer.default()`).

Machine à états :

```mermaid
stateDiagram-v2
    [*] --> Closed
    Closed --> Open: N échecs
    Open --> HalfOpen: refroidissement écoulé
    HalfOpen --> Closed: succès
    HalfOpen --> Open: échec
```

- **Closed** : les appels passent ; les échecs incrémentent `failure_count`.
- **Open** : les appels échouent immédiatement jusqu'à l'expiration de `reset_timeout_ms`.
- **HalfOpen** : jusqu'à `half_open_max_calls` appels d'essai sont admis ; un
  succès repasse à **Closed**, tandis que tout échec rebascule vers **Open**.

Inspectez à tout moment le `CircuitState` actuel du disjoncteur et son compteur
d'échecs consécutifs via `breaker.state()` et `breaker.failure_count()` (ou
examinez ses seuils configurés via `breaker.configuration()`).
`CircuitBreakerConfig.new(5, 30_000, 1)` se déclenche après cinq échecs, attend
30 s avant de passer en **HalfOpen** et n'admet qu'un seul appel d'essai à la
fois.

## 4. Cloisonnement — isolation {#4-bulkhead-isolation}

Un cloisonnement (bulkhead) est un plafond de concurrence qui empêche un
sous-système lent d'affamer les sous-systèmes sains. Utilisez
`core.async.semaphore.AsyncSemaphore` dans le code asynchrone
(`core.sync.semaphore.Semaphore` en est le pendant bloquant pour les fils) :

```verum
mount core.async.semaphore.{AsyncSemaphore};
mount core.context.standard.{Database, QueryResult};
mount core.net.http.{Response};
mount core.net.weft.response_ext.{resp_json};

context Summarizer {
    async fn summarise(rows: &QueryResult) -> Result<Summary, ServiceError>;
}

async fn handle_request(
    sql: Text,
    db_sem: &AsyncSemaphore,
    ai_sem: &AsyncSemaphore,
) -> Result<Response, ServiceError>
    using [Database, Summarizer]
{
    let db_permit = db_sem.acquire().await.map_err(|_| ServiceError.Overloaded)?;
    let rows = Database.query(sql, List.new())
        .map_err(|msg| ServiceError.Database(msg))?;
    drop(db_permit);

    let ai_permit = ai_sem.acquire().await.map_err(|_| ServiceError.Overloaded)?;
    let summary = Summarizer.summarise(&rows).await?;
    drop(ai_permit);

    Result.Ok(resp_json(summary.to_json()))
}
```

`AsyncSemaphore` gère son état partagé en interne et délivre un
`SemaphorePermit` RAII qui se libère à sa destruction. Isoler `db_sem` (par
exemple 20 jetons) de `ai_sem` (par exemple 2 jetons) garantit qu'une rafale
d'appels de synthèse lents ne puisse pas épuiser la concurrence de la base de
données.

## 5. Limiteur de débit {#5-rate-limiter}

`RateLimiter` (`core.net.proxy.rate_limit`) est un protocole doté d'une unique
méthode synchrone renvoyant une `RateDecision` :

```verum
mount core.net.proxy.rate_limit.{RateDecision, RateLimiter, TokenBucket};
mount core.time.{Duration, Instant};

public type RateLimiter is protocol {
    fn try_admit(&mut self, cost: UInt64, now: Instant) -> RateDecision;
};

public type RateDecision is Admit | NotNow(Duration);
```

### Seau à jetons à clé unique, seau percé et fenêtre glissante {#single-key-token-bucket-leaky-bucket-and-sliding-window}

`TokenBucket.new(capacity, rate_per_s)` prend d'abord la capacité de rafale,
puis le taux de remplissage, si bien que « 100/s avec une rafale de 10 » s'écrit
`TokenBucket.new(10_u64, 100_u64)` :

```verum
mount core.async.timer.{sleep};
mount core.net.http.{Request, Response};
mount core.net.proxy.rate_limit.{RateDecision, TokenBucket};
mount core.time.{Instant};

async fn outbound(req: Request, limiter: &mut TokenBucket)
    -> Result<Response, ServiceError>
    using [Http]
{
    match limiter.try_admit(1_u64, Instant.now()) {
        RateDecision.Admit        => Http.send(req).await.map_err(ServiceError.Http),
        RateDecision.NotNow(wait) => {
            sleep(wait).await;          // l'appelant choisit sa politique de régulation
            Http.send(req).await.map_err(ServiceError.Http)
        }
    }
}
```

`try_admit` ne bloque et ne suspend jamais une tâche. Lorsque le seau est vide,
il renvoie `RateDecision.NotNow(Duration)` afin que l'appelant décide de dormir,
d'écrêter la charge ou de renvoyer un code HTTP `429`. Lorsqu'il est partagé
entre tâches asynchrones, protégez le limiteur avec `Shared<Mutex<TokenBucket>>`
et libérez le verrou avant `sleep(wait).await`.

`LeakyBucket.new(capacity, rate_per_s)` lisse la sortie à un débit d'écoulement
régulier, et `SlidingWindow.new(limit, window_ms)` applique des plafonds stricts
à fenêtre glissante à deux seaux sans dépassement au-dessus de `limit`.

### Limitation de débit bornée par clé avec `KeyedRateLimiter` {#bounded-per-key-rate-limiting-with-keyedratelimiter}

Pour les quotas par IP, par utilisateur ou par clé d'API,
`KeyedRateLimiter<K, L>` (`core.net.proxy.rate_limit`) instancie paresseusement
un limiteur par clé et borne la mémoire grâce à un cache LRU en O(1)
(`DEFAULT_MAX_KEYS = 65_536`).

Construisez-le soit avec une simple fonction fabrique via
`KeyedRateLimiter.from_fn(builder, max_keys)`, soit avec un
`Heap<dyn LimiterFactory<L>>` encapsulé via `KeyedRateLimiter.new(factory)` /
`KeyedRateLimiter.with_max_keys(factory, max_keys)` :

```verum
mount core.net.proxy.rate_limit.{
    CHEAP_COST, KeyedRateLimiter, RateDecision, TokenBucket,
};
mount core.time.{Instant};

fn build_tenant_limiter() -> KeyedRateLimiter<Text, TokenBucket> {
    KeyedRateLimiter.from_fn(
        || TokenBucket.new(20_u64, 100_u64),
        4_096,
    )
}

fn admit_tenant(
    limiters: &mut KeyedRateLimiter<Text, TokenBucket>,
    tenant_id: Text,
) -> RateDecision {
    limiters.try_admit(tenant_id, CHEAP_COST, Instant.now())
}
```

Inspectez et gérez la table des clés actives avec :

| Méthode | Rôle |
| --- | --- |
| `try_admit(key, cost, now)` | Admet ou rejette `key`, en construisant paresseusement un limiteur et en évinçant la clé la moins récemment utilisée lorsque la table est pleine. |
| `keys()` / `len()` | Nombre de clés actuellement suivies. |
| `max_keys()` | Plafond de capacité LRU configuré (`DEFAULT_MAX_KEYS` vaut `65_536`). |
| `evictions()` | Décompte cumulé `UInt64` des clés évincées sous la pression de capacité LRU. |
| `contains_key(&key)` | Vérifie si `key` est actuellement en cache. |
| `remove(&key)` / `clear()` | Supprime explicitement une clé ou réinitialise le cache (en préservant `evictions()`). |

## La pile complète — tout composer {#the-full-stack-composing-everything}

```verum
mount core.async.{CircuitBreaker, timeout};
mount core.async.backoff.{Backoff};
mount core.async.timer.{sleep};
mount core.collections.list.{List};
mount core.net.proxy.rate_limit.{RateDecision, TokenBucket};
mount core.sync.{Mutex};
mount core.time.{Instant};

async fn resilient_call(
    url: &Text,
    breaker: &Mutex<CircuitBreaker>,
    limiter: &Mutex<TokenBucket>,
) -> Result<List<Byte>, ServiceError>
    using [Http]
{
    let mut backoff = Backoff.exponential_full_jitter(200.millis(), 5.secs())
        .with_max_attempts(3);

    loop {
        // Limiter le débit de chaque tentative (nouvelles tentatives comprises)
        let decision = {
            let mut guard = limiter.lock().unwrap_or_else(|p| p.into_inner());
            guard.try_admit(1_u64, Instant.now())
        };
        if let RateDecision.NotNow(wait) = decision {
            sleep(wait).await;
        }

        // Délai d'expiration par tentative enveloppant l'appel protégé par disjoncteur
        let attempt = match timeout(10.secs(), call_breaker(breaker, url)).await {
            Result.Ok(res) => res,
            Result.Err(_)  => Result.Err(ServiceError.Timeout),
        };

        match attempt {
            Result.Ok(bytes) => return Result.Ok(bytes),
            Result.Err(err) if !is_transient(&err) => return Result.Err(err),
            Result.Err(err) => match backoff.next_delay() {
                Maybe.Some(wait) => sleep(wait).await,
                Maybe.None       => return Result.Err(err),
            },
        }
    }
}
```

De l'intérieur vers l'extérieur : **disjoncteur → délai d'expiration par
tentative → nouvelle tentative → limitation de débit**. Vérifier le limiteur de
débit à chaque tentative maintient les tempêtes de nouvelles tentatives dans
votre budget sortant. Envelopper chaque tentative dans `timeout` donne à chaque
essai son propre budget ; enveloppez toute la boucle `loop` dans `timeout`
lorsque vous avez besoin d'une unique échéance de bout en bout.

## L'annulation coopère proprement {#cancellation-plays-nicely}

Les cinq primitives coopèrent avec l'annulation structurée :

```verum
nursery(timeout: 30.secs()) {
    spawn resilient_call(&url_a, &breaker, &limiter);
    spawn resilient_call(&url_b, &breaker, &limiter);
}
// En cas d'expiration : les deux appels s'annulent proprement à leur prochain point .await.
```

## Observabilité {#observability}

Émettez la télémétrie de résilience via le contexte standard `Metrics`
(`core.context.standard.Metrics`) :

```verum
mount core.async.{CircuitBreaker, CircuitState};
mount core.context.standard.{Metrics};

fn report_breaker(breaker: &CircuitBreaker)
    using [Metrics]
{
    let state_code = match breaker.state {
        CircuitState.Closed   => 0.0,
        CircuitState.Open     => 1.0,
        CircuitState.HalfOpen => 2.0,
    };
    Metrics.gauge("upstream.breaker.state", state_code);
    Metrics.gauge("upstream.breaker.failures", breaker.failure_count as Float);
}
```

Incrémentez un compteur chaque fois que `try_admit` renvoie
`RateDecision.NotNow(_)` ou qu'une nouvelle tentative se déclenche
(`Metrics.increment("upstream.rate_limited")`), et surveillez
`limiters.evictions()` sur `KeyedRateLimiter` pour détecter tôt une saturation
de cardinalité. Voir [`stdlib/context`](/fr/docs/stdlib/context).

## Tester le code de résilience {#testing-resilience-code}

Vérifiez les transitions du disjoncteur de manière déterministe dans des tests
unitaires sans trafic réseau réel :

```verum
mount core.async.{CircuitBreaker, CircuitBreakerConfig, CircuitState};

@test
fn breaker_trips_after_five_failures() {
    let mut breaker = CircuitBreaker.new(CircuitBreakerConfig.new(5, 30_000, 1));

    for _ in 0..5 {
        assert(breaker.is_call_allowed());
        breaker.record_failure();
    }

    assert(breaker.state is CircuitState.Open);
    assert(!breaker.is_call_allowed());
}
```

Pour les tests asynchrones de bout en bout, installez des implémentations
simulées de `Clock` et `Http` avec `provide Clock = mock_clock, Http = mock_http { ... }`
(forme en bloc d'instructions) afin que les échéances et modes de défaillance
soient déterministes sans attentes sur l'horloge réelle.

## Voir aussi {#see-also}

- **[`stdlib/async`](/fr/docs/stdlib/async)** — `timeout`, `AsyncSemaphore`,
  `Backoff`, `CircuitBreaker`, `execute_with_retry_config`.
- **[Client HTTP](/fr/docs/cookbook/http-client)** — nouvelles tentatives sur des requêtes réelles.
- **[Serveur HTTP](/fr/docs/cookbook/http-server)** — contre-pression côté serveur et couches intergicielles.
- **[TCP](/fr/docs/cookbook/tcp)** — résilience des sockets à plus bas niveau.
- **[Ordonnanceur](/fr/docs/cookbook/scheduler)** — composition de cloisonnements au niveau des tâches.
- **[Performances](/fr/docs/guides/performance)** — compromis entre résilience et latence de queue.
