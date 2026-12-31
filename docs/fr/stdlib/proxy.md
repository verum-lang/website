---
sidebar_position: 39
title: core.net.proxy — Boîte à outils de mandataire inverse L7
description: "Pools de connexions amont, contrôles d’intégrité actifs, répartiteurs de charge (round-robin, aléatoire, moindre nombre de connexions pondéré), disjoncteurs de style Hystrix, couches de réessai avec budgets et limiteurs de débit à jetons, à seau percé ou à fenêtre glissante."
status: partial
status_detail: "Les tests de conformité sous l’interpréteur réussissent sur 6 suites sur 7 dans core-tests/net/proxy (chapeau, upstream_pool, loadbalancer, circuit_breaker, health_check et retry) ; rate_limit passe sa suite de régression tandis que sa suite unitaire reste bloquée sur une borne générique Hash dans KeyedRateLimiter.from_fn. Les montages d’horloge en direct et de transport amont ainsi que la parité AOT native sont suivis séparément."
locale: "fr"
canonicalId: "stdlib/proxy"
canonicalSha256: "7b4bde549aa0d262"
slug: "/fr/docs/stdlib/proxy"
---

# `core.net.proxy` — Boîte à outils de mandataire inverse L7 {#core-net-proxy-l7-reverse-proxy-toolkit}

`core.net.proxy` constitue la moitié « résilience composable » de la pile de mandataire inverse de Verum (**Anneau 5 — domaine** dans `core/rings.toml`). Là où [`core.net.weft`](/fr/docs/stdlib/net/weft/overview) fournit le cadre de serveur HTTP (routage, pipeline d’intergiciels, types de requête/réponse, gestion des connexions), `core.net.proxy` fournit les briques de résilience requises par les passerelles d’API et les plans de données de maillage de services : pools amont, contrôles d’intégrité actifs, répartiteurs de charge, disjoncteurs, couches de réessai avec budgets et limiteurs de débit autonomes.

Chaque primitive peut être utilisée isolément — par exemple pour envelopper un client backend avec `CircuitBreakerLayer` ou appliquer des quotas par appelant avec `TokenBucket` — et les types de couches se composent directement dans une pile d’intergiciels Weft via `core.net.weft.service.{Layer, ServiceBuilder}`.

## Choisir une primitive de mandataire {#choosing-a-proxy-primitive}

| Besoin | Utiliser | Module |
| --- | --- | --- |
| Réutilisation de flux TCP inactifs par origine avec baux bornés et éviction par TTL | `Upstream`, `UpstreamPool`, `ConnectionLease` | `core.net.proxy.upstream_pool` |
| Sondes périodiques en arrière-plan et état d’intégrité atomique partagé | `ActiveHealthChecker`, `HealthCheck`, `HealthProbe`, `ProxyHealthStatus` | `core.net.proxy.health_check` |
| Répartir les requêtes entre serveurs amont sains (round-robin, aléatoire, moindre nombre de connexions pondéré) | `LoadBalancer`, `LbPool`, `UpstreamEntry` | `core.net.proxy.loadbalancer` |
| Isoler les backends défaillants avec un disjoncteur à trois états ouvert/semi-ouvert/fermé | `CircuitBreakerLayer`, `CircuitBreakerHandler` | `core.net.proxy.circuit_breaker` |
| Réessayer les défaillances transitoires sous un budget partagé et une politique d’idempotence | `RetryLayer`, `RetryHandler`, `RetryBudget`, `NonIdempotentPolicy` | `core.net.proxy.retry` |
| Appliquer des quotas d’admission par requête ou par clé (seau à jetons, seau percé, fenêtre glissante) | `RateLimiter`, `TokenBucket`, `LeakyBucket`, `SlidingWindow`, `KeyedRateLimiter` | `core.net.proxy.rate_limit` |
| Routage complet de serveur HTTP, extracteurs et pipelines d’intergiciels | [`core.net.weft`](/fr/docs/stdlib/net/weft/overview) (`Layer`, `ServiceBuilder`) | `core.net.weft` |

## Démarrage rapide {#quick-start}

Définissez un serveur amont et autorisez une requête à travers un limiteur de débit à seau à jetons :

```verum
mount core.net.proxy.upstream_pool.Upstream;
mount core.net.proxy.rate_limit.{RateLimiter, RateDecision, TokenBucket, CHEAP_COST};
mount core.time.instant.Instant;

fn main() {
    let backend = Upstream.new("http", "127.0.0.1", 8080)
        .with_name("api-primary")
        .with_weight(2);
    let _ = backend;

    let mut bucket = TokenBucket.new(10_u64, 5_u64);
    assert(bucket.try_admit(CHEAP_COST, Instant.now()) is RateDecision.Admit);
}
```

## Organisation des modules {#module-layout}

| Sous-module | Chemin d’importation | Types principaux et rôle |
| --- | --- | --- |
| Pool amont | `core.net.proxy.upstream_pool` | `Upstream`, `UpstreamPool`, `ConnectionLease` — réutilisation de connexions TCP inactives par origine |
| Contrôles d’intégrité | `core.net.proxy.health_check` | `ProxyHealthStatus`, `HealthCheck`, `HealthProbe`, `ActiveHealthChecker`, `HealthCheckError` |
| Répartiteur de charge | `core.net.proxy.loadbalancer` | `LoadBalancer` (`RoundRobin`, `Random`, `WeightedLeastConn`), `UpstreamEntry`, `LbPool` |
| Disjoncteur | `core.net.proxy.circuit_breaker` | `CircuitBreakerLayer`, `CircuitBreakerHandler` — disjoncteur à trois états sur défaillances |
| Réessai | `core.net.proxy.retry` | `RetryLayer`, `RetryHandler`, `RetryBudget`, `NonIdempotentPolicy` |
| Limitation de débit | `core.net.proxy.rate_limit` | `RateLimiter`, `RateDecision`, `TokenBucket`, `LeakyBucket`, `SlidingWindow`, `KeyedRateLimiter`, `LimiterFactory`, `DEFAULT_MAX_KEYS` |

## Pool de connexions amont (`upstream_pool`) {#upstream-connection-pool-upstreampool}

`Upstream` identifie une origine par `(scheme, host, port)` ainsi qu’un `name` lisible optionnel et un poids d’ordonnancement `weight` (`1` par défaut). `PartialEq` compare `(scheme, host, port)` afin qu’une modification de `name` ou `weight` ne change pas la clé du pool.

`UpstreamPool.acquire(&upstream)` prélève un flux TCP inactif disponible pour cette origine ou établit une nouvelle connexion `TcpStream` de façon asynchrone en relâchant le mutex du pool. Le `ConnectionLease` affine renvoyé possède exclusivement le flux jusqu’à sa destruction ou sa fermeture explicite.

```verum
mount core.net.http.{HttpPoolConfig};
mount core.net.proxy.upstream_pool.{Upstream, UpstreamPool};

async fn checkout_upstream() -> Result<(), Text> {
    let origin = Upstream.new("http", "127.0.0.1", 8080)
        .with_name("backend-a")
        .with_weight(2);

    let cfg = HttpPoolConfig.new()
        .with_max_idle(20)
        .with_max_per_host(4);
    let pool = UpstreamPool.new(cfg);

    let mut lease = pool.acquire(&origin).await?;
    let _stream = lease.stream_mut();

    // Laisser tomber `lease` remet le flux dans le pool.
    // Après une erreur de protocole, écartez plutôt que de remettre :
    lease.close();
    Result.Ok(())
}
```

### Sémantique de rétention du pool {#pool-retention-semantics}

- `UpstreamPool.default()` conserve jusqu’à 100 flux inactifs au total, 10 par origine, et expire les flux inactifs après 90 secondes (avec une durée de vie maximale illimitée lorsque `max_lifetime_ms <= 0`).
- Une capacité nulle (`max_idle <= 0`, `max_per_host <= 0` ou `idle_timeout_ms <= 0`) désactive la rétention.
- Lorsqu’une origine atteint son plafond par hôte, le retour d’une connexion évince le flux inactif le plus ancien pour cette origine. Lorsque le plafond global est atteint pour une origine en dessous de son plafond par hôte, le flux entrant est fermé lors de sa libération.
- `acquire` écarte les entrées dont l’âge d’inactivité a atteint `idle_timeout_ms` ou dont l’âge depuis l’ouverture a atteint `max_lifetime_ms` (tous deux mesurés sur `Instant` monotone).
- `idle_count(&origin)` signale le nombre de flux inactifs actuellement stockés pour cette origine. Appliquez TLS séparément lorsqu’une origine requiert un transport chiffré.

## Contrôles d’intégrité (`health_check`) {#health-checks-healthcheck}

`ActiveHealthChecker` associe un `Upstream` et un `ProxyHealthStatus` partagé (cloné via `status.clone_handle()` afin que les répartiteurs de charge observent les mêmes compteurs atomiques) avec une politique `HealthCheck` (`Disabled`, `Active { ... }` ou `Passive { ... }`).

Les appelants fournissent un transport implémentant `HealthProbe` :

```verum
public type HealthProbe is protocol {
    async fn probe(
        &self,
        upstream: &Upstream,
        path: &Text,
        timeout_ms: Int,
    ) -> Result<Bool, HealthCheckError>;
};
```

- Renvoyez `Result.Ok(true)` pour une réponse 2xx saine, `Result.Ok(false)` pour un statut HTTP défaillant et `Result.Err(HealthCheckError)` (`Connect(Text)`, `Timeout`, `InvalidResponse`) pour les échecs au niveau du transport.
- `ActiveHealthChecker.tick(&probe)` incrémente `probes_attempted()`, exécute une sonde, enregistre le résultat via `record_outcome` et renvoie les erreurs de transport à l’appelant.
- `ActiveHealthChecker.run(&probe)` boucle toutes les `period_ms`, en traitant les erreurs de transport comme des sondes échouées afin que les défauts réseau transitoires n’arrêtent pas la boucle. `stop()` demande un arrêt progressif. Les politiques `Disabled` et `Passive` sortent immédiatement de `run`.
- `HealthCheck.active(period_ms, path)` utilise un délai d’attente de `1000` ms, marque l’amont comme défaillant après `3` échecs consécutifs et le rétablit après `2` succès consécutifs.

## Répartition de charge (`loadbalancer`) {#load-balancing-loadbalancer}

```verum
public type LoadBalancer is
    | RoundRobin
    | Random
    | WeightedLeastConn;

public type UpstreamEntry is {
    public upstream: Upstream,
    public health: ProxyHealthStatus,
    in_flight: Shared<AtomicInt>,
};
```

| Politique | Règle de sélection | Quand l’utiliser |
| --- | --- | --- |
| `RoundRobin` | Curseur atomique modulo la taille du pool, cherchant la première entrée saine | Charge uniforme sur des amonts homogènes |
| `Random` | Décalage déterministe depuis le `req_salt` fourni par l’appelant, cherchant une entrée saine | Charge asymétrique sans contention sur un curseur partagé |
| `WeightedLeastConn` | Minimise `(in_flight * 1000) / max(weight, 1)` parmi les entrées saines | Flottes à capacités hétérogènes ou latence de requête variable |

`LbPool.pick(req_salt)` renvoie `Maybe<Int>` indexant `entries`, ou `Maybe.None` lorsque le pool est vide ou ne contient aucune entrée saine. `LbPool.entry(index)` emprunte `&UpstreamEntry` (renvoyant `Maybe.None` pour les indices hors limites). Appelez `entry.mark_acquire()` lors de l’envoi d’une requête et `entry.mark_release()` lorsqu’elle s’achève.

:::note{title="Note sur la spécialisation native"}
Sous l’interpréteur, le marquage des entrées met à jour les sélections pondérées ultérieures comme prévu. La spécialisation AOT macOS native des compteurs atomiques partagés à l’intérieur de `LbPool.new` présente actuellement une limitation de génération de code.
:::

## Disjoncteur (`circuit_breaker`) {#circuit-breaker-circuitbreaker}

```mermaid
stateDiagram-v2
    [*] --> Closed
    Closed --> Open: consecutive_failures >= failure_threshold
    Open --> HalfOpen: now - opened_at >= reset_timeout_ms
    HalfOpen --> Closed: probe succeeds
    HalfOpen --> Open: failure count reaches threshold
```

```verum
mount core.net.proxy.circuit_breaker.{CircuitBreakerLayer};

let breaker = CircuitBreakerLayer.new(
    5,       // failure_threshold
    10_000,  // reset_timeout_ms
    3,       // success_threshold (stocké ; HalfOpen se ferme actuellement après 1 succès de sonde)
);
```

### Classification des défaillances {#failure-classification}

`CircuitBreakerHandler` traite une invocation comme une défaillance si et seulement si :

- Le gestionnaire interne a renvoyé `Result.Err(e)` où `e.category().is_retryable()` vaut `true` (`Transient` ou `Upstream`), ou
- Le statut de réponse est `502`, `503` ou `504`.

Les réponses client `4xx` ne sont **pas** comptabilisées comme des défaillances du disjoncteur, ce qui évite que des requêtes client mal formées ne fassent déclencher le disjoncteur pour les autres appelants. Lorsqu’il est ouvert, les requêtes échouent immédiatement avec `WeftError.Overloaded` sans solliciter le gestionnaire interne.

## Couche de réessai avec budgets (`retry`) {#retry-layer-with-budgets-retry}

```verum
mount core.net.proxy.retry.{RetryLayer, RetryBudget};

let budget = RetryBudget.new(100);  // plafond de réessais par fenêtre de recharge
// RetryLayer.new ne prend que max_attempts ; temporisation et budget sont des étapes du constructeur.
let retry = RetryLayer.new(3)
    .with_backoff(25, 1_000)
    .with_budget(budget);
```

- **Temporisation exponentielle :** la tentative *i* (à partir de `1` pour le premier réessai) attend `2^i * backoff_base_ms`, plafonné à `backoff_max_ms` (par défaut : `50` ms de base, `5_000` ms maximum).
- **Budget de réessai :** `RetryBudget` utilise un compteur atomique partagé (`try_consume` / `refill`) afin qu’une panne à l’échelle d’une flotte ne puisse pas déclencher une tempête de réessais. Planifiez une tâche de temporisation périodique appelant `budget.refill()`. Si le budget est épuisé avant une attente de réessai, la couche renvoie immédiatement la dernière erreur amont (`WeftError.UpstreamIo("upstream 503")` pour un HTTP 503, ou `WeftError.Overloaded` si aucune n’a été enregistrée).
- **Idempotence :** par défaut (`NonIdempotentPolicy.Disabled`), seules les méthodes HTTP idempotentes (`Method.is_idempotent()`) réessaient ; les méthodes non idempotentes telles que `POST` ne sont transmises qu’une fois. Activez les réessais pilotés par clé d’idempotence avec `.with_idempotency_key_retry()` (vérifie `idempotency-key`) ou `.with_idempotency_header(name)`.

## Limitation de débit (`rate_limit`) {#rate-limiting-ratelimit}

```verum
public type RateDecision is
      Admit
    | NotNow(Duration);

public type RateLimiter is protocol {
    fn try_admit(&mut self, cost: UInt64, now: Instant) -> RateDecision;
};
```

`core.net.proxy.rate_limit` fournit trois algorithmes de limitation de débit à propriétaire unique (`&mut self`) utilisant une arithmétique entière à la microseconde :

| Limiteur | Constructeur | Sémantique | Cas d’usage |
| --- | --- | --- | --- |
| `TokenBucket` | `TokenBucket.new(capacity, rate_per_s)` | Se recharge à `rate_per_s` jusqu’à `capacity` ; rafales jusqu’à `capacity` | Limites équitables avec rafales bornées (clés d’API) |
| `LeakyBucket` | `LeakyBucket.new(capacity, rate_per_s)` | Vide le volume en file à un débit fixe `rate_per_s` | Lissage du trafic sortant |
| `SlidingWindow` | `SlidingWindow.new(limit, window_ms)` | Estimation pondérée par bascule à deux seaux en espace et temps O(1) | Quotas stricts par fenêtre sans pics de rafale |

```verum
mount core.net.proxy.rate_limit.{
    RateLimiter, RateDecision, TokenBucket, CHEAP_COST, HEAVY_COST,
};
mount core.time.instant.{Instant};

fn check_quota(bucket: &mut TokenBucket) -> Bool {
    let now = Instant.now();
    match bucket.try_admit(HEAVY_COST, now) {
        RateDecision.Admit => true,
        RateDecision.NotNow(_retry_after) => false,
    }
}
```

:::note{title="Propriété et concurrence"}
`TokenBucket`, `LeakyBucket` et `SlidingWindow` sont des types à propriétaire unique `&mut self` sans atomiques ni verrous internes. Pour partager un même limiteur entre tâches concurrentes, enveloppez-le dans `Shared<Mutex<TokenBucket>>`, ou utilisez `core.net.weft.backpressure.RateLimitLayer` pour une couche intergicielle à seau à jetons atomique sans verrou.
:::

### Limiteurs indexés par clé (`KeyedRateLimiter`) {#keyed-limiters-keyedratelimiter}

`KeyedRateLimiter<K: Hash + Eq, L>` crée paresseusement un limiteur indépendant par clé (telle que l’IP client, le locataire ou un jeton d’API) lors de la première admission et borne la cardinalité des clés en temps O(1) via [`core.collections.lru.LruCache<K, L>`](/fr/docs/stdlib/collections#caches) :

```verum
public const DEFAULT_MAX_KEYS: Int = 65_536;

public type LimiterFactory<L> is protocol {
    fn build(&self) -> L;
};

public type KeyedRateLimiter<K: Hash + Eq, L> is {
    limiters: LruCache<K, L>,
    factory:  KeyedFactory<L>,
};
```

| Méthode | Signature | Comportement |
| --- | --- | --- |
| `new` | `fn(factory: Heap<dyn LimiterFactory<L>>) -> KeyedRateLimiter<K, L>` | Construit un limiteur par clé avec une capacité `DEFAULT_MAX_KEYS` (`65_536`) |
| `with_max_keys` | `fn(factory: Heap<dyn LimiterFactory<L>>, max_keys: Int) -> KeyedRateLimiter<K, L>` | Construit un limiteur par clé avec une borne LRU explicite (`max_keys < 1` est ramené à `1`) |
| `from_fn` | `fn(builder: fn() -> L, max_keys: Int) -> KeyedRateLimiter<K, L>` | Construit un limiteur par clé à partir d’une simple fonction fabrique sans encapsuler `dyn LimiterFactory<L>` |
| `try_admit` | `fn(&mut self, key: K, cost: UInt64, now: Instant) -> RateDecision` *(exige `K: Hash + Eq + Clone`, `L: RateLimiter`)* | Met à jour la récence et délègue au limiteur existant via `LruCache.get_mut` ; construit paresseusement un nouveau limiteur pour les clés inédites, en évinçant la clé la moins récemment utilisée lorsque `max_keys` est atteint |
| `len` / `keys` | `fn(&self) -> Int` | Renvoie le nombre de clés actives actuellement conservées |
| `max_keys` | `fn(&self) -> Int` | Renvoie la capacité maximale de clés LRU configurée |
| `evictions` | `fn(&self) -> UInt64` | Renvoie le nombre cumulé de clés évincées sous la pression de la capacité LRU |
| `contains_key` | `fn(&self, key: &K) -> Bool` | Vérifie l’appartenance sans modifier la récence |
| `remove` | `fn(&mut self, key: &K) -> Bool` | Supprime immédiatement `key` ; renvoie `true` si elle existait |
| `clear` | `fn(&mut self)` | Supprime toutes les clés suivies et réinitialise l’ordre LRU tout en préservant `evictions()` |

```verum
mount core.net.proxy.rate_limit.{
    KeyedRateLimiter, TokenBucket, RateDecision, CHEAP_COST,
};
mount core.time.instant.{Instant};

fn make_bucket() -> TokenBucket {
    TokenBucket.new(10_u64, 5_u64)
}

fn admit_client(client_ip: Text) -> Bool {
    let mut limiter: KeyedRateLimiter<Text, TokenBucket> =
        KeyedRateLimiter.from_fn(make_bucket, 4_096);
    match limiter.try_admit(client_ip, CHEAP_COST, Instant.now()) {
        RateDecision.Admit => true,
        RateDecision.NotNow(_) => false,
    }
}
```

Comme les limiteurs autonomes, `KeyedRateLimiter` est un type à propriétaire unique `&mut self` ; enveloppez-le dans `Shared<Mutex<KeyedRateLimiter<K, L>>>` lorsque vous le partagez entre tâches concurrentes.

## Composition dans un pipeline Weft {#composition-in-a-weft-pipeline}

`ServiceBuilder.layer` accepte chaque couche **par référence** (`&L`) et enveloppe les gestionnaires de l’intérieur vers l’extérieur :

```verum
mount core.net.weft.service.{ServiceBuilder};
mount core.net.weft.handler.{Handler};
mount core.net.weft.backpressure.{RateLimitLayer, RateLimitHandler};
mount core.net.proxy.circuit_breaker.{CircuitBreakerLayer, CircuitBreakerHandler};
mount core.net.proxy.retry.{RetryLayer, RetryHandler, RetryBudget};

fn build_proxy<H: Handler<Error = core.net.weft.error.WeftError>>(
    inner: H,
) -> RetryHandler<CircuitBreakerHandler<RateLimitHandler<H>>> {
    let rate_limit = RateLimitLayer.new(1_000, 1_000);
    let breaker = CircuitBreakerLayer.new(5, 10_000, 3);
    let retry = RetryLayer.new(3)
        .with_backoff(25, 1_000)
        .with_budget(RetryBudget.new(100));

    ServiceBuilder.new(inner)
        .layer(&rate_limit)
        .layer(&breaker)
        .layer(&retry)
        .build()
}
```

Frontières architecturales clés lors de la composition de couches :

- **Couche de limitation de débit vs protocole :** `core.net.weft.backpressure.RateLimitLayer` (`RateLimitLayer.new(rate_per_sec, burst)`) est la `Layer` atomique de Weft. `core.net.proxy.rate_limit.RateLimiter` est le protocole autonome `&mut self` implémenté par `TokenBucket`, `LeakyBucket` et `SlidingWindow`.
- **`ServiceBuilder.layer` emprunte `&L` :** liez chaque couche avant de passer `&layer` à `.layer(&layer)`.
- **`UpstreamPool` n’est pas une couche :** conservez `UpstreamPool` à l’intérieur de votre implémentation `Handler` la plus interne ; les couches d’intergiciels enveloppent le gestionnaire plutôt que d’envelopper le pool.

## Concurrence et profil de coût {#concurrency-cost-profile}

| Composant | Modèle de synchronisation | Coût sur le chemin critique |
| --- | --- | --- |
| `TokenBucket` / `LeakyBucket` / `SlidingWindow` | Propriétaire unique `&mut self` (sans atomiques) | Arithmétique entière + `Instant` fourni par l’appelant |
| `KeyedRateLimiter.try_admit` | Propriétaire unique `&mut self` (envelopper dans `Shared<Mutex<...>>` pour le partage) | Touche `LruCache.get_mut` en O(1) amorti + éviction LRU en O(1) en cas de dépassement de capacité |
| `RateLimitLayer` (`weft.backpressure`) | Boucle CAS atomique sans verrou (`AcqRel` / `Acquire`) | Recharge atomique sous-jeton + retrait CAS |
| `CircuitBreakerLayer` | Atomiques partagés (`Acquire` / `Release` / `AcqRel`) | Lecture de `SystemTime.now()` + chargement atomique d’état à l’état `Closed` |
| `RetryBudget.try_consume` | `AtomicInt` partagé (`AcqRel` fetch-sub, restauration en cas de sous-dépassement) | Un RMW atomique par tentative de réessai |
| `UpstreamPool.acquire` (succès) | `Mutex<IdlePool>` + dépilement de pile | Acquisition/libération de verrou + contrôle d’âge monotone |
| `UpstreamPool.acquire` (échec) | L’établissement de connexion s’exécute hors du mutex | Borné par la connexion TCP du système d’exploitation |
| `LbPool.pick` (`WeightedLeastConn`) | `AtomicInt` par entrée (`Acquire`) | Balayage linéaire O(amonts) |

## Limitations connues {#deferred}

| Fonctionnalité | État actuel |
| --- | --- |
| Hachage cohérent / Maglev et power-of-two-choices | Non implémenté |
| Multiplexage HTTP/2 par connexion amont | Non implémenté — `UpstreamPool` prête un flux TCP à la fois |
| Mise à niveau TLS à l’intérieur d’`UpstreamPool` | TCP en clair uniquement ; enveloppez les flux prêtés avec `core.net.tls.TlsStream` |
| Transfert sans copie KTLS / `io_uring` splice | Non implémenté |
| Contrôles d’intégrité passifs basés sur un observateur | La configuration de données existe (`HealthCheck.Passive`) ; le câblage d’un observateur de trafic en direct est incomplet |

## Statut {#status}

| Sous-module | Statut | Suite de conformité |
| --- | --- | --- |
| `core.net.proxy` (chapeau) | **partial** | [core-tests/net/proxy](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy) |
| `core.net.proxy.upstream_pool` | **partial** | [core-tests/net/proxy/upstream_pool](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/upstream_pool) |
| `core.net.proxy.loadbalancer` | **partial** | [core-tests/net/proxy/loadbalancer](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/loadbalancer) |
| `core.net.proxy.rate_limit` | **partial** | [core-tests/net/proxy/rate_limit](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/rate_limit) (la suite de régression réussit ; les tests unitaires de `KeyedRateLimiter.from_fn` restent bloqués sur l’inférence générique de `Hash`) |
| `core.net.proxy.circuit_breaker` | **partial** | [core-tests/net/proxy/circuit_breaker](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/circuit_breaker) |
| `core.net.proxy.health_check` | **partial** | [core-tests/net/proxy/health_check](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/health_check) |
| `core.net.proxy.retry` | **partial** | [core-tests/net/proxy/retry](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/retry) |

## Voir aussi {#see-also}

- [`core.net.weft`](/fr/docs/stdlib/net/weft/overview) — cadre de serveur HTTP et d’intergiciels typé.
- [`core.net.weft.backpressure`](/fr/docs/stdlib/net/weft/backpressure) — `ConcurrencyLimitLayer`, `RateLimitLayer` atomique, `LoadShedLayer`, `CoDelLayer` et `WfqLayer`.
- [`core.net`](/fr/docs/stdlib/net) — couches de base TCP, UDP, DNS, TLS 1.3 et HTTP.
- [`core.metrics`](/fr/docs/stdlib/metrics) — compteurs, jauges et histogrammes pour la télémétrie du mandataire.
