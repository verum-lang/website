---
title: "Délais d'expiration, nouvelles tentatives, disjoncteurs, cloisonnements"
description: "Modèles pour gérer gracieusement les défaillances face à des services distants instables."
locale: "fr"
canonicalId: "cookbook/resilience"
canonicalSha256: "b90cf00b25183310"
slug: "/fr/docs/cookbook/resilience"
---

# Résilience {#resilience}

Cinq primitives se composent pour bâtir des clients robustes :

- **Délai d'expiration (timeout)** — finir par abandonner.
- **Nouvelle tentative (retry)** — réessayer après un délai de recul.
- **Disjoncteur (circuit breaker)** — cesser de harceler un service défaillant.
- **Cloisonnement (bulkhead)** — isoler les sous-systèmes défaillants des sous-systèmes sains.
- **Limiteur de débit (rate limiter)** — plafonner la fréquence des requêtes sortantes.

Cette page présente chacune d'elles individuellement, puis montre comment les empiler.

## 1. Délais d'expiration {#1-timeouts}

```verum
mount core.async.{timeout};
mount core.net.http.{HttpError, Response};
mount core.net.url.{Url};

async fn call_with_budget(url: &Url) -> Result<Bytes, Error>
    using [Http]
{
    match timeout(5.secs(), Http.get(url)).await {
        Result.Ok(Result.Ok(resp)) => resp.body().await.map_err(Error.from),
        Result.Ok(Result.Err(e))   => Result.Err(Error.from(e)),
        Result.Err(_)              => Result.Err(Error.Timeout),
    }
}
```

`timeout(duration, future)` annule la future interne si elle ne s'est pas
terminée avant `duration` et renvoie `Result<F.Output, TimeoutError>`.
L'annulation est coopérative — les points `.await` propres de la future interne
sont les endroits où l'annulation s'exécute.

### Propagation de l'échéance {#deadline-propagation}

Une **échéance (deadline)** est l'instant absolu avant lequel toute une chaîne
d'appels doit se terminer, plutôt qu'un délai d'expiration renouvelé à chaque
appel. Utile dans les chaînes RPC :

```verum
mount core.async.{timeout};
mount core.context.standard.{Clock, Database};
mount core.time.{Duration, Instant};

context Deadline {
    fn get() -> Instant;
}

async fn handle(req: Request) -> Result<Response, Error>
    using [Database, Clock]
{
    let budget = parse_timeout_header(&req.headers).unwrap_or(3.secs());
    let deadline = Clock.now() + budget;

    provide Deadline = deadline in {
        let user = lookup_user(req.id).await?;      // voit l'échéance
        let orders = fetch_orders(user.id).await?;  // voit l'échéance
        Result.Ok(compose(user, orders))
    }
}

async fn fetch_orders(uid: UserId) -> Result<List<Order>, Error>
    using [Database, Clock, Deadline]
{
    let remaining = Deadline.get() - Clock.now();
    if remaining <= Duration.zero() {
        return Result.Err(Error.Deadline);
    }
    match timeout(remaining, query_orders(uid)).await {
        Result.Ok(res) => res,
        Result.Err(_)  => Result.Err(Error.Deadline),
    }
}
```

Un contexte `Deadline` répartit un budget unique à travers les appels
imbriqués. L'appel le plus externe le fixe ; chaque appel interne le respecte.

## 2. Nouvelle tentative avec recul exponentiel {#2-retry-with-exponential-backoff}

Pour les opérations asynchrones, utilisez `core.async.backoff.Backoff` avec
`core.async.timer.sleep` :

```verum
mount core.async.backoff.{Backoff};
mount core.async.timer.{sleep};

async fn robust(url: &Url) -> Result<Bytes, Error>
    using [Http]
{
    let mut backoff = Backoff.exponential_full_jitter(200.millis(), 10.secs())
        .with_max_attempts(5);

    loop {
        match fetch_body(url).await {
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
  `Linear`, `Exponential`, `ExponentialJitter`, `Jittered`) et
  `retry_with_strategy(operation, options)` (ainsi que `retry`, `retry_jittered`,
  `retry_linear` et `retry_immediate`).
- `core.async` : `RetryConfig.new(max_attempts, initial_delay_ms, max_delay_ms, backoff_factor)`
  et `execute_with_retry_config(op, config)` pour les fermetures synchrones
  `fn() -> Result<T, Text>`.

### Gigue {#jitter}

Privilégiez `Backoff.exponential_full_jitter` ou
`Backoff.exponential_decorrelated` (ou `RetryBackoff.ExponentialJitter` pour
les nouvelles tentatives synchrones). Sans gigue, *N* clients qui échouent au
même instant réessaieront tous au même instant, submergeant le serveur. Avec la
gigue, chaque client étale sa nouvelle tentative sur la fenêtre.

### Prédicat de nouvelle tentative {#retry-predicate}

Filtrez les erreurs afin que les défaillances permanentes échouent rapidement au
lieu de gaspiller des tentatives :

```verum
mount core.net.http.{HttpError};

fn is_transient(e: &Error) -> Bool {
    match e {
        Error.Timeout => true,
        Error.Http(HttpError.Timeout) => true,
        Error.Http(HttpError.ConnectionFailed(_)) => true,
        Error.Http(HttpError.IoFailure(_)) => true,
        Error.Status(429 | 502 | 503 | 504) => true,
        Error.Status(_) => false,     // code 4xx permanent / statut non réessayable
        _ => false,
    }
}
```

Les réponses 4xx (sauf 429) indiquent généralement un bogue permanent côté
appelant ; ne les réessayez pas.

## 3. Disjoncteur {#3-circuit-breaker}

`CircuitBreaker` (`core.async.spawn_with`, réexporté depuis `core.async`) fait
évoluer sa machine à états via `is_call_allowed`, `record_success` et
`record_failure` (tous trois prennent `&mut self`). Enveloppez-le dans
`Shared<Mutex<CircuitBreaker>>` pour le partager entre tâches, et relâchez le
verrou avant tout `.await` :

```verum
mount core.async.{CircuitBreaker, CircuitBreakerConfig};
mount core.sync.{Mutex};

let breaker = Shared.new(Mutex.new(CircuitBreaker.new(
    CircuitBreakerConfig.new(5, 30_000, 1),
)));

async fn call_breaker(b: &Mutex<CircuitBreaker>, url: &Url)
    -> Result<Bytes, Error>
    using [Http]
{
    let allowed = {
        let mut guard = b.lock().unwrap_or_else(|p| p.into_inner());
        guard.is_call_allowed()
    };
    if !allowed {
        return Result.Err(Error.CircuitOpen);
    }

    match fetch_body(url).await {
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
fournit un middleware atomique sans verrou (`CircuitBreakerLayer.new(5, 30_000, 2)`
ou `CircuitBreakerLayer.default()`).

Machine à états :

```mermaid
stateDiagram-v2
    [*] --> Closed
    Closed --> Open: N échecs
    Open --> HalfOpen: délai écoulé
    HalfOpen --> Closed: succès
    HalfOpen --> Open: échec
```

- **Closed** : les appels passent ; les échecs incrémentent `failure_count`.
- **Open** : les appels échouent immédiatement jusqu'à ce que `reset_timeout_ms` soit écoulé.
- **HalfOpen** : jusqu'à `half_open_max_calls` appels d'essai sont admis ; un
  succès ramène à **Closed**, tandis que tout échec rebascule vers **Open**.

Ajustez les seuils à votre SLO. `CircuitBreakerConfig.new(5, 30_000, 1)` se
déclenche après cinq échecs, attend 30 s avant de passer en **HalfOpen** et
admet un seul appel d'essai à la fois.

## 4. Cloisonnement — isolation {#4-bulkhead-isolation}

Un cloisonnement est un plafond de concurrence qui empêche un sous-système de
consommer toutes les ressources. Utilisez `core.async.semaphore.AsyncSemaphore`
dans le code asynchrone (`core.sync.semaphore.Semaphore` est l'équivalent
bloquant sur fil) :

```verum
mount core.async.semaphore.{AsyncSemaphore};
mount core.context.standard.{Database};

context Summarizer {
    async fn summarise(rows: &QueryResult) -> Result<Summary, Error>;
}

let db_sem = AsyncSemaphore.new(20);    // max 20 appels BD en cours
let ai_sem = AsyncSemaphore.new(2);     // max 2 appels IA (coûteux)

async fn handle_request(
    sql: Text,
    db_sem: &AsyncSemaphore,
    ai_sem: &AsyncSemaphore,
) -> Result<Response, Error>
    using [Database, Summarizer]
{
    let db_permit = db_sem.acquire().await.map_err(|_| Error.Overloaded)?;
    let rows = Database.query(sql, List.new()).map_err(Error.from)?;
    drop(db_permit);

    let ai_permit = ai_sem.acquire().await.map_err(|_| Error.Overloaded)?;
    let summary = Summarizer.summarise(&rows).await?;
    drop(ai_permit);

    Result.Ok(Response.new(summary))
}
```

`AsyncSemaphore` gère déjà son état partagé en interne et délivre un
`SemaphorePermit` RAII qui restitue le permis à sa destruction. Sans `ai_sem`,
une rafale d'appels de synthèse lents pourrait affamer les gestionnaires de base
de données. Avec lui, les appels excédentaires attendent un permis tandis que le
côté base de données reste réactif.

## 5. Limiteur de débit {#5-rate-limiter}

`RateLimiter` est un protocole doté d'une unique méthode synchrone, et la
bibliothèque standard fournit des implémentations concrètes dans
`core.net.proxy.rate_limit` :

```verum
mount core.net.proxy.rate_limit.{RateLimiter, RateDecision, TokenBucket};
mount core.time.{Duration, Instant};

public type RateLimiter is protocol {
    fn try_admit(&mut self, cost: UInt64, now: Instant) -> RateDecision;
};

public type RateDecision is Admit | NotNow(Duration);
```

`TokenBucket.new(capacity, rate_per_s)` prend d'abord la capacité de rafale puis
le débit de remplissage, donc « 100/s avec une rafale de 10 » s'écrit
`TokenBucket.new(10_u64, 100_u64)` :

```verum
mount core.async.timer.{sleep};
mount core.net.proxy.rate_limit.{RateDecision, TokenBucket};
mount core.time.{Instant};

let mut limiter = TokenBucket.new(10_u64, 100_u64);

async fn outbound(req: &Request, limiter: &mut TokenBucket)
    -> Result<Response, Error>
    using [Http]
{
    match limiter.try_admit(1_u64, Instant.now()) {
        RateDecision.Admit        => Http.send(req).await,
        RateDecision.NotNow(wait) => {
            sleep(wait).await;          // l'appelant choisit la politique de cadencement
            Http.send(req).await
        }
    }
}
```

`try_admit` est strictement une décision — il ne bloque, ne met en file ni ne
suspend jamais une tâche. Lorsque le seau est vide, il renvoie
`RateDecision.NotNow(Duration)` en indiquant le délai avant la disponibilité du
prochain jeton, ce qui vous laisse choisir de dormir, de délester la charge ou
d'échouer rapidement avec un code HTTP 429. Lorsqu'il est partagé entre tâches
asynchrones, protégez le limiteur par `Shared<Mutex<TokenBucket>>` et relâchez
le verrou avant `sleep(wait).await`.

`LeakyBucket.new(capacity, rate_per_s)` et
`SlidingWindow.new(limit, window_ms)` implémentent le même protocole pour le
lissage de sortie et le comptage sur fenêtre glissante ; `KeyedRateLimiter`
décline les limiteurs par clé.

## La pile complète — tout composer {#the-full-stack-composing-everything}

```verum
mount core.async.{CircuitBreaker, timeout};
mount core.async.backoff.{Backoff};
mount core.async.timer.{sleep};
mount core.net.proxy.rate_limit.{RateDecision, TokenBucket};
mount core.sync.{Mutex};
mount core.time.{Instant};

async fn resilient_call(
    url: &Url,
    breaker: &Mutex<CircuitBreaker>,
    limiter: &Mutex<TokenBucket>,
) -> Result<Bytes, Error>
    using [Http]
{
    let mut backoff = Backoff.exponential_full_jitter(200.millis(), 5.secs())
        .with_max_attempts(3);

    loop {
        // Limiter le débit à chaque tentative (y compris les nouvelles tentatives)
        let decision = {
            let mut guard = limiter.lock().unwrap_or_else(|p| p.into_inner());
            guard.try_admit(1_u64, Instant.now())
        };
        if let RateDecision.NotNow(wait) = decision {
            sleep(wait).await;
        }

        // Délai d'expiration par tentative autour de l'appel protégé par le disjoncteur
        let attempt = match timeout(10.secs(), call_breaker(breaker, url)).await {
            Result.Ok(res) => res,
            Result.Err(_)  => Result.Err(Error.Timeout),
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
débit à chaque tentative garantit que les tempêtes de nouvelles tentatives
restent dans votre budget sortant. Placer `timeout` autour de chaque tentative
donne à chaque essai son propre budget ; enveloppez plutôt l'ensemble de la
boucle `loop` dans `timeout` lorsque vous souhaitez une échéance globale de bout
en bout.

## L'annulation coopère proprement {#cancellation-plays-nicely}

Toutes ces cinq primitives coopèrent avec l'annulation structurée de Verum :

```verum
nursery(timeout: 30.secs()) {
    spawn resilient_call(&url_a, &breaker, &limiter);
    spawn resilient_call(&url_b, &breaker, &limiter);
}
// À l'expiration du délai : les deux appels sont annulés ; les attentes,
// délais d'expiration et nouvelles tentatives respectent l'annulation à leur prochain point .await.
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
(`Metrics.increment("upstream.rate_limited")`), et acheminez `Metrics` vers
l'exportateur de votre tableau de bord (voir
[`stdlib/context`](/fr/docs/stdlib/context)).

## Tester le code de résilience {#testing-resilience-code}

Vérifiez les transitions du disjoncteur de manière déterministe dans des tests
unitaires sans véritable trafic réseau :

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

Pour les tests asynchrones de bout en bout, fournissez des implémentations
bouchons de `Clock` et `Http` via `provide ... in { ... }` afin que les
échéances et les modes de défaillance soient reproductibles sans attentes en
temps réel.

## Voir aussi {#see-also}

- **[`stdlib/async`](/fr/docs/stdlib/async)** — `timeout`, `AsyncSemaphore`,
  `Backoff`, `CircuitBreaker`, `execute_with_retry_config`.
- **[Client HTTP](/fr/docs/cookbook/http-client)** — nouvelles tentatives sur des
  requêtes réelles.
- **[TCP](/fr/docs/cookbook/tcp)** — pour la résilience au niveau bas des sockets.
- **[Planificateur](/fr/docs/cookbook/scheduler)** — composition de cloisonnements au
  niveau des tâches.
- **[Performance](/fr/docs/guides/performance)** — résilience contre latence de
  queue.
