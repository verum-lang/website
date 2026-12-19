---
title: "Délais d'expiration, nouvelles tentatives, disjoncteurs, cloisonnements"
description: "Modèles pour gérer gracieusement les défaillances face à des services distants instables."
locale: "fr"
canonicalId: "cookbook/resilience"
canonicalSha256: "c79903022301d445"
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
async fn call_with_budget(url: &Url) -> Result<Bytes, Error>
    using [Http]
{
    match timeout(5.secs(), Http.get(url)).await {
        Result.Ok(resp) => resp.body().await.map_err(Error.from),
        Result.Err(_)   => Result.Err(Error.Timeout),
    }
}
```

`timeout(duration, future)` annule la future interne si elle ne s'est pas
terminée avant `duration`. L'annulation est coopérative — les points `.await`
propres de la future interne sont les endroits où l'annulation s'exécute.

### Propagation de l'échéance {#deadline-propagation}

Une **échéance (deadline)** est l'instant absolu avant lequel une opération
doit se terminer, plutôt qu'un délai d'expiration renouvelé à chaque appel. Utile dans les chaînes RPC :

```verum
async fn handle(req: Request) -> Response
    using [Database, Clock]
{
    let deadline = Clock.now() + Duration.from_header(&req.headers)
        .unwrap_or(3.secs());

    provide Deadline = deadline in {
        let user = lookup_user(req.id).await?;      // voit l'échéance
        let orders = fetch_orders(user.id).await?;  // voit l'échéance
        compose(user, orders)
    }
}

async fn fetch_orders(uid: UserId) -> List<Order>
    using [Database, Deadline]
{
    let remaining = Deadline.get() - Clock.now();
    if remaining <= Duration.ZERO {
        return Result.Err(Error.Deadline);
    }
    timeout(remaining, query_orders(uid)).await?
}
```

Un contexte `Deadline` répartit un budget unique à travers les appels
imbriqués. L'appel le plus externe le fixe ; chaque appel interne le respecte.

## 2. Nouvelle tentative avec recul exponentiel {#2-retry-with-exponential-backoff}

```verum
async fn robust(url: &Url) -> Result<Bytes, Error>
    using [Http]
{
    execute_with_retry_config(
        || async { Http.get(url).await?.body().await },
        RetryConfig {
            max_attempts: 5,
            initial_backoff_ms: 200,
            max_backoff_ms: 10_000,
            backoff_factor: 2.0,
            jitter: true,
            retry_on: |e| matches_transient_error(e),
        },
    ).await
}
```

### Gigue {#jitter}

Définissez `jitter: true`. Sans gigue, *N* clients qui échouent au même
instant réessaieront tous au même instant, submergeant le serveur.
Avec la gigue, chaque client réessaie à un instant aléatoire dans la fenêtre.

### Prédicat de nouvelle tentative {#retry-predicate}

`retry_on` vous permet de choisir les erreurs qui méritent une nouvelle tentative. Forme
courante :

```verum
fn is_transient(e: &Error) -> Bool {
    match e {
        Error.Timeout => true,
        Error.Network(NetworkError.TemporaryFailure) => true,
        Error.Http(HttpError.Status(503 | 504 | 429)) => true,
        Error.Http(HttpError.Status(_)) => false,     // permanente
        _ => false,
    }
}
```

Les codes 4xx (sauf 429) indiquent généralement un bogue permanent côté appelant ; ne
réessayez pas.

## 3. Disjoncteur {#3-circuit-breaker}

```verum
let breaker = Shared.new(CircuitBreaker.new(CircuitBreakerConfig {
    failure_threshold: 5,
    reset_timeout_ms: 30_000,
    half_open_max_calls: 1,
}));

async fn call_breaker(b: &CircuitBreaker, url: &Url)
    -> Result<Bytes, Error>
    using [Http]
{
    if !b.is_call_allowed() {
        return Result.Err(Error.CircuitOpen);
    }
    match Http.get(url).await {
        Result.Ok(r)  => {
            match r.body().await {
                Result.Ok(v)  => { b.record_success(); Result.Ok(v) }
                Result.Err(e) => { b.record_failure(); Result.Err(Error.from(e)) }
            }
        }
        Result.Err(e) => { b.record_failure(); Result.Err(Error.from(e)) }
    }
}
```

Machine à états :

```mermaid
stateDiagram-v2
    [*] --> Closed
    Closed --> Open: N échecs
    Open --> HalfOpen: délai écoulé
    HalfOpen --> Closed: succès
    HalfOpen --> Open: échec
```

- **Closed** : les appels passent ; les échecs incrémentent un compteur.
- **Open** : les appels échouent immédiatement ; période de refroidissement.
- **HalfOpen** : nombre limité d'appels d'essai ; s'ils réussissent, retour à
  `Closed` ; si l'un échoue, retour à `Open`.

Ajustez les seuils à votre SLO. `failure_threshold: 5` avec
`reset_timeout_ms: 30_000` signifie « cinq échecs en 30 s déclenchent le
disjoncteur ».

## 4. Cloisonnement — isolation {#4-bulkhead-isolation}

Un cloisonnement est un plafond de concurrence qui empêche un sous-système de
consommer toutes les ressources :

```verum
let db_sem = Shared.new(Semaphore.new(20));    // max 20 appels BD en cours
let ai_sem = Shared.new(Semaphore.new(2));     // max 2 appels IA (coûteux)

async fn handle_request(req: Request) -> Response
    using [Database, AiClient]
{
    let db_permit = db_sem.acquire().await;
    let rows = Database.query(&req, List.new()).await?;
    drop(db_permit);

    let ai_permit = ai_sem.acquire().await;
    let summary = AiClient.summarise(&rows).await?;
    drop(ai_permit);

    Response.new(summary)
}
```

Sans `ai_sem`, une rafale d'appels IA pourrait consommer tous les créneaux de tâches
et affamer les gestionnaires de base de données. Avec lui, les appels IA attendent en file tandis que
le côté BD reste réactif.

## 5. Limiteur de débit {#5-rate-limiter}

`RateLimiter` est un PROTOCOLE doté d'une unique méthode synchrone, et les
implémentations livrées sont les types concrets :

```verum
mount core.net.proxy.rate_limit.{RateLimiter, RateDecision, TokenBucket};

public type RateLimiter is protocol {
    fn try_admit(&mut self, cost: UInt64, now: Instant) -> RateDecision;
};

public type RateDecision is Admit | NotNow(Duration);
```

`TokenBucket.new(capacity, rate_per_s)` — `capacity` représente la rafale, donc
« 100/s avec une rafale de 10 » s'écrit `TokenBucket.new(10, 100)` :

```verum
let mut limiter = TokenBucket.new(10, 100);

async fn outbound(req: &Request, limiter: &mut TokenBucket)
    -> Result<Response, Error>
    using [Http]
{
    match limiter.try_admit(1, Instant.now()) {
        RateDecision.Admit       => Http.send(req).await,
        RateDecision.NotNow(wait) => {
            sleep(wait).await;          // VOTRE politique de cadencement
            Http.send(req).await
        }
    }
}
```

**C'est à vous d'écrire l'attente, et c'est une nuance essentielle à
connaître.** `try_admit` DÉCIDE ; il ne met pas en file, ne bloque pas et n'attend pas. Il
renvoie `NotNow(Duration)` — le temps jusqu'au prochain jeton — et
l'appelant choisit s'il faut dormir, rejeter la requête ou échouer rapidement. Cette
page montrait auparavant `limiter.acquire(1).await`, qui promettait un
limiteur mettant la tâche en attente pour vous. Aucune méthode de ce type n'existe, et un code
écrit avec elle ne compilerait pas et ne cadencerait rien.

`LeakyBucket.new(capacity, rate_per_s)` et
`SlidingWindow.new(limit, window_ms)` implémentent le même protocole pour un
cadencement strict et un comptage sur fenêtre fixe ; `KeyedRateLimiter` encapsule
n'importe lequel d'entre eux par clé.

## La pile complète — tout composer {#the-full-stack-composing-everything}

```verum
async fn resilient_call(url: &Url, b: &CircuitBreaker, limiter: &RateLimiter)
    -> Result<Bytes, Error>
    using [Http]
{
    limiter.acquire(1).await;                            // limitation de débit
    timeout(10.secs(),                                   // échéance globale
        execute_with_retry_config(
            || call_breaker(b, url),                     // nouvelle tentative + disjoncteur
            RetryConfig.exponential(3, 200.millis())),
    ).await?
}
```

De l'intérieur vers l'extérieur : **limiteur de débit → disjoncteur → nouvelle tentative → délai d'expiration**. Le limiteur de
débit est le plus externe afin que la régulation s'applique même lors des tempêtes de nouvelles tentatives. Le
délai d'expiration est le plus interne dans la pile de nouvelles tentatives (chaque tentative a son
propre budget) — inversez-les si vous voulez un budget global sur l'ensemble des tentatives.

## L'annulation coopère proprement {#cancellation-plays-nicely}

Toutes ces cinq primitives coopèrent avec l'annulation structurée de
Verum :

```verum
nursery(timeout: 30.secs()) {
    spawn resilient_call(&url_a, &breaker, &limiter);
    spawn resilient_call(&url_b, &breaker, &limiter);
}
// À l'expiration du délai : les deux appels sont annulés ; disjoncteurs et
// nouvelles tentatives respectent l'annulation et rendent la main promptement.
```

## Observabilité {#observability}

Chaque primitive expose des métriques :

```verum
let metrics = breaker.metrics();
print(f"state: {metrics.state}");            // Closed | Open | HalfOpen
print(f"failure count: {metrics.failures}");
print(f"last trip: {metrics.last_trip_at}");

let rl_metrics = limiter.metrics();
print(f"throttled: {rl_metrics.throttled_count}");
```

Acheminez-les vers un contexte `Metrics` (voir
[`stdlib/sys`](/fr/docs/stdlib/sys)) pour les tableaux de bord.

## Tester le code de résilience {#testing-resilience-code}

Utilisez une `FakeClock` et un mock `Http` injectable :

```verum
@test
async fn breaker_trips_after_five_failures() {
    let mut mock_http = MockHttp.new()
        .on_get(url, || Result.Err(HttpError.Timeout));
    let breaker = CircuitBreaker.new(CircuitBreakerConfig {
        failure_threshold: 5, ..Default.default()
    });

    provide Http = mock_http in {
        for _ in 0..5 {
            let _ = call_breaker(&breaker, &url).await;
        }
        assert(!breaker.is_call_allowed());
    }
}
```

## Voir aussi {#see-also}

- **[`stdlib/async`](/fr/docs/stdlib/async)** — `timeout`, `RateLimiter`,
  `CircuitBreaker`, `execute_with_retry_config`.
- **[Client HTTP](/fr/docs/cookbook/http-client)** — nouvelles tentatives sur des
  requêtes réelles.
- **[TCP](/fr/docs/cookbook/tcp)** — pour la résilience au niveau bas des sockets.
- **[Planificateur](/fr/docs/cookbook/scheduler)** — composition de cloisonnements au
  niveau des tâches.
- **[Performance](/fr/docs/guides/performance)** — résilience contre latence de
  queue.
