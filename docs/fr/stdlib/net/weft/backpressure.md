---
sidebar_position: 10
title: Contre-pression et délestage
description: ConcurrencyLimitLayer, RateLimitLayer, LoadShedLayer, AdaptiveConcurrencyLayer (Vegas), CoDelLayer (admission par temps de séjour) et WfqLayer équitable entre locataires.
status: partial
status_detail: "core-tests/net/weft/backpressure réussit sous l'interpréteur en couvrant l'épuisement de rafale de RateLimitLayer, LoadShedLayer, CoDelLayer, ConcurrencyLimitLayer et WfqLayer ; AdaptiveConcurrencyLayer et la parité AOT native nécessitent une validation distincte."
locale: "fr"
canonicalId: "stdlib/net/weft/backpressure"
canonicalSha256: "3674ea7b9e025613"
slug: "/fr/docs/stdlib/net/weft/backpressure"
---

# `core.net.weft.backpressure` & `core.net.weft.adaptive` {#core-net-weft-backpressure-core-net-weft-adaptive}

Weft impose une contre-pression explicite et typée selon trois axes :

| Axe | Couche | Mécanisme |
| --- | --- | --- |
| 1. Intergiciel d’admission | `core.net.weft.{backpressure, adaptive}` | Échec rapide `WeftError.Overloaded` (HTTP 503) via sémaphore, seau à jetons CAS, limite Vegas, porte de séjour CoDel ou WFQ par locataire |
| 2. Disponibilité du service et files bornées | `core.net.weft.service`, `core.async` | `Service.poll_ready` / `Permit` affine et canaux bornés |
| 3. Contrôle de flux du transport | `core.net.{tcp, http2, quic}` | Fenêtres de réception TCP, `WINDOW_UPDATE` HTTP/2, crédits de flux et de connexion QUIC |

`ConcurrencyLimitLayer`, `RateLimitLayer`, `CoDelLayer`, `WfqLayer` et `AdaptiveConcurrencyLayer` implémentent `Layer<H>` pour `H: Handler` où `H.Error: From<WeftError>`, en rejetant le trafic excédentaire avec `WeftError.Overloaded` (`WeftErrorCategory.ErrTransient`, HTTP `503 Service Unavailable`). `LoadShedLayer` implémente `Layer<H>` pour tout `H: Handler` (sans contrainte `From<WeftError>`) et appose un en-tête `retry-after` sur les réponses `Result.Ok` `503` sans émettre elle-même `WeftError.Overloaded`. Chaque couche encapsule `H` dans son type de gestionnaire public correspondant (`ConcurrencyLimitHandler<H>`, `RateLimitHandler<H>`, `LoadShedHandler<H>`, `AdaptiveConcurrencyHandler<H>`, `CoDelHandler<H>`, `WfqHandler<H>`).

## Démarrage rapide {#quick-start}

Exercez directement en mémoire les contrôles d’admission `RateLimitLayer`, `LoadShedLayer` et `AdaptiveConcurrencyLayer` Vegas :

```verum
mount core.net.weft.backpressure.{LoadShedLayer, RateLimitLayer};
mount core.net.weft.adaptive.{AdaptiveConcurrencyLayer};

fn main() {
    let limiter = RateLimitLayer.new(100, 2);
    assert(limiter.try_consume());
    assert(limiter.try_consume());
    assert(!limiter.try_consume());

    let shed = LoadShedLayer.with_retry_after(5);
    assert_eq(shed.retry_after_seconds, 5);
    let vegas = AdaptiveConcurrencyLayer.vegas(16, 4, 64);
    assert_eq(vegas.current_limit(), 16);
    assert_eq(vegas.current_inflight(), 0);
    print(f"weft backpressure ok: limit={vegas.current_limit()}, inflight={vegas.current_inflight()}\n");
}
```

## `ConcurrencyLimitLayer` {#concurrencylimitlayer}

Impose un plafond strict sur les appels `handle` simultanés en vol à l’aide d’un `core.sync.Semaphore` :

```verum
public type ConcurrencyLimitLayer is { permits: Shared<Semaphore> }; // champ privé

implement ConcurrencyLimitLayer {
    public fn new(max_in_flight: Int) -> ConcurrencyLimitLayer;
}
```

`ConcurrencyLimitHandler.handle` appelle la méthode non bloquante `permits.try_acquire_guard()`. Lorsque les permis sont épuisés, il échoue immédiatement avec `WeftError.Overloaded` plutôt que de mettre en file d’attente indéfiniment. Le garde de sémaphore se libère automatiquement lorsque le gestionnaire interne se termine.

## `RateLimitLayer` {#ratelimitlayer}

Limiteur de débit par seau à jetons atomique sans verrou partagé entre les requêtes concurrentes :

```verum
public type RateLimitLayer is { state: Shared<TokenBucket> }; // champ privé (`TokenBucket` est interne)

implement RateLimitLayer {
    public fn new(rate_per_sec: Int, burst: Int) -> RateLimitLayer;
    public fn try_consume(&self) -> Bool;
}
```

- Stocke des réserves en sous-jetons (`tokens * 1000`) et se recharge via des boucles CAS utilisant `MemoryOrdering.AcqRel` / `Acquire` afin que les retraits concurrents ne soient jamais perdus pendant le rechargement.
- Lorsque `try_consume()` renvoie `false`, `RateLimitHandler` échoue immédiatement avec `WeftError.Overloaded`.
- Préférez `RateLimitLayer` à `core.net.proxy.rate_limit.TokenBucket` (qui est à propriétaire unique `&mut self`) chaque fois qu’un limiteur est partagé entre des tâches de gestionnaire.

## `LoadShedLayer` {#loadshedlayer}

Appose un en-tête de réponse `retry-after` (en secondes) sur les réponses HTTP `503` `Result.Ok` émises par les gestionnaires en aval (les valeurs `Result.Err` traversent sans modification) :

```verum
public type LoadShedLayer is {
    public retry_after_seconds: Int,
};

implement LoadShedLayer {
    public fn default() -> LoadShedLayer;                    // constructeur inhérent (1 seconde)
    public fn with_retry_after(seconds: Int) -> LoadShedLayer;
}
```

## `AdaptiveConcurrencyLayer` (Vegas) {#adaptiveconcurrencylayer-vegas}

Limite de concurrence auto-ajustée dans `core.net.weft.adaptive` basée sur l’algorithme de congestion TCP Vegas :

```verum
public type AdaptiveConcurrencyLayer is { /* opaque */ };

implement AdaptiveConcurrencyLayer {
    public fn vegas(initial: Int, min_limit: Int, max_limit: Int) -> AdaptiveConcurrencyLayer;
    public fn default() -> AdaptiveConcurrencyLayer;
    public fn current_limit(&self) -> Int;
    public fn current_inflight(&self) -> Int;
}
```

Suit le RTT minimal observé par rapport au RTT courant : lorsque la latence augmente (indiquant une mise en file d’attente en aval), elle resserre la limite de concurrence vers `min_limit` ; lorsque la latence reste proche du minimum, elle l’élargit vers `max_limit`.

## `CoDelLayer` — admission par temps de séjour (RFC 8289) {#codellayer-sojourn-time-admission-rfc-8289}

Contrôle d’admission par délai contrôlé (Controlled Delay) au niveau applicatif :

```verum
// Tous les champs sont privés (`CoDelState` est interne).
public type CoDelLayer is {
    target_ms:   Int,
    interval_ms: Int,
    state:       Shared<CoDelState>,
};

implement CoDelLayer {
    public fn new() -> CoDelLayer;      // cible 5 ms, intervalle 100 ms
    public fn with_target_interval(target_ms: Int, interval_ms: Int) -> CoDelLayer;
    public fn should_drop(&self, sojourn_ms: Int) -> Bool;
}
```

- `CoDelHandler` lit `x-weft-submitted-at` (horodaté par `core.net.weft.connection.serve_http1` et `core.net.weft.http3`) pour calculer le temps de séjour en millisecondes.
- Suit le temps de séjour minimal observé sur chaque fenêtre glissante `interval_ms`. Lorsque le minimum de la fenêtre dépasse `target_ms`, CoDel passe en mode de rejet et refuse les requêtes avec `WeftError.Overloaded` selon l’intervalle de contrôle sous-linéaire `interval_ms / sqrt(drop_count)` jusqu’à ce que le minimum de la fenêtre revienne à ou sous `target_ms`.

## `WfqLayer` — tournoi pondéré équitable entre locataires {#wfqlayer-tenant-fair-deficit-round-robin}

`WfqLayer` assure une admission équitable entre locataires en O(1) par tournoi pondéré avec déficit :

```verum
implement WfqLayer {
    public fn new() -> WfqLayer;                             // quantum par défaut 1000 us
    public fn with_quantum_us(quantum: Int) -> WfqLayer;
    public fn register_tenant(&self, name: Text, weight: Int);
    public fn admit(&self, tenant: &Text, cost_us: Int) -> Bool;
}
```

- `register_tenant(name, weight)` prend un `Text` détenu et ajoute ou met à jour le poids positif d’un locataire tout en préservant son solde de déficit accumulé.
- `admit(&tenant, cost_us)` emprunte `&Text`, crédite `quantum_us * weight` et admet la requête si le solde couvre le coût positif `cost_us`, en déduisant `cost_us` en une mise à jour CAS atomique. Les coûts non positifs sont rejetés.
- `WfqHandler` lit `x-weft-tenant` (par défaut `_default` ; les locataires non enregistrés avec un coût positif passent lorsqu’aucun créneau `_default` n’est enregistré) et `x-weft-cost-us` (par défaut `quantum_us`), renvoyant `WeftError.Overloaded` en cas de refus.

## Exemple de composition {#composition-example}

Passez chaque couche **par référence** (`&layer`) à `ServiceBuilder.layer`. Notez que `LoadShedLayer` n’appose `retry-after` que sur les réponses `Result.Ok` `503` ; `Result.Err(WeftError.Overloaded)` renvoyé par `WfqLayer`, `CoDelLayer` ou `AdaptiveConcurrencyLayer` traverse `LoadShedHandler` sans modification à moins d’être converti en `Response` au préalable :

```verum
mount core.net.weft.service.{ServiceBuilder};
mount core.net.weft.backpressure.{WfqLayer, CoDelLayer, LoadShedLayer};
mount core.net.weft.adaptive.{AdaptiveConcurrencyLayer};
mount core.net.weft.handler.{Handler};
mount core.net.weft.error.{WeftError};

fn wrap_edge<H: Handler<Error = WeftError>>(handler: H) {
    let wfq = WfqLayer.new();
    wfq.register_tenant("gold", 4);
    wfq.register_tenant("_default", 1);

    let codel = CoDelLayer.new();
    let vegas = AdaptiveConcurrencyLayer.vegas(16, 4, 256);
    let shed = LoadShedLayer.with_retry_after(2);

    // Ordre d’exécution à l’entrée : shed -> vegas -> codel -> wfq -> handler.
    let _svc = ServiceBuilder.new(handler)
        .layer(&wfq)
        .layer(&codel)
        .layer(&vegas)
        .layer(&shed)
        .build();
}
```

## `select biased` dans les boucles de gestionnaire personnalisées {#select-biased-in-custom-handler-loops}

Lors de l’écriture de boucles événementielles priorisées sur mesure, `select biased` interroge les branches dans l’ordre de déclaration (un `select` simple tire au sort parmi les branches prêtes pour l’équité) :

```verum
select biased {
    _ = shutdown_signal.await => return drain_and_stop(),
    req = high_priority_queue.recv().await => handle_critical(req).await,
    req = normal_queue.recv().await => handle(req).await,
    _ = sleep_ms(100).await => continue,
}
```

## Limitations connues {#known-limitations}

- Le délestage sensible à la priorité via les en-têtes de requête n’est pas encore implémenté dans `LoadShedLayer` (toutes les requêtes sont traitées uniformément).
- La préemption de SLA entre locataires n’est pas implémentée dans `WfqLayer`.

## Voir aussi {#see-also}

- [Service / Layer / ServiceBuilder](./service)
- [Connexion — pipeline HTTP/1.1](./connection)
- [Modèle d’erreurs](./error)
- [`core.net.proxy`](/fr/docs/stdlib/proxy) — limiteurs de débit autonomes, disjoncteur et budgets de nouvelle tentative.
