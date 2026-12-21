---
title: core.net.proxy — Boîte à outils de mandataire inverse L7
description: "Pools de connexions amont, contrôles d’intégrité actifs, répartiteurs de charge (round-robin, aléatoire, moindre nombre de connexions pondéré), disjoncteurs de style Hystrix, couches de réessai avec budgets et limiteurs de débit à jetons, à seau percé ou à fenêtre glissante. Les briques de base des passerelles d’API et des plans de données de maillage de services."
status: partial
locale: "fr"
canonicalId: "stdlib/proxy"
canonicalSha256: "63d9925787427192"
slug: "/fr/docs/stdlib/proxy"
---

# `core.net.proxy` — Boîte à outils de mandataire inverse {#core-net-proxy-reverse-proxy-toolkit}

`core.net.proxy` constitue la moitié *intergiciel composable* de la pile
mandataire inverse de Verum. Là où `core.net.weft` fournit le cadre complet côté
serveur (routage, pipeline d’intergiciels, types de requête/réponse,
gestion d’arènes), `core.net.proxy` fournit les primitives individuelles de
résilience présentes dans tout mandataire de production : pools amont,
contrôles d’intégrité, répartiteurs de charge, disjoncteurs, couches de réessai, limiteurs
de débit.

Chaque module est utilisable de façon autonome — le disjoncteur peut envelopper un
pilote de base de données, le limiteur de débit peut être indexé sur l’utilisateur authentifié — mais
tous se composent proprement dans un pipeline Weft via les
protocoles partagés `Layer` / `Handler`.

## Justification de conception {#design-rationale}

Le découpage en six briques (limitation de débit, réessai, délai d’attente,
pool amont, contrôle d’intégrité, disjoncteur) est l’architecture convergente
à laquelle aboutit tout mandataire L7 de production — Envoy, HAProxy et
Pingora exposent tous le même ensemble sous des noms différents. Partager
ce vocabulaire (états, seuils, budgets) rend les composants du mandataire
Verum directement compatibles au niveau opérationnel :
les opérateurs lisant un manuel d’exploitation Envoy peuvent piloter la pile Verum
sans réapprendre de concepts.

## Organisation du module {#module-layout}

| Sous-module | Rôle |
|-------------|------|
| `core.net.proxy.upstream_pool` | `Upstream`, `UpstreamPool`, `ConnectionLease` — réutilisation TCP par origine |
| `core.net.proxy.health_check` | `ProxyHealthStatus`, `HealthProbe`, `ActiveHealthChecker` — résultats des sondes et transitions d’état |
| `core.net.proxy.loadbalancer` | `LoadBalancer` (RoundRobin / Random / WeightedLeastConn), `UpstreamEntry` |
| `core.net.proxy.circuit_breaker` | `CircuitBreakerLayer` — automate à trois états de style Hystrix |
| `core.net.proxy.retry` | `RetryLayer`, `RetryBudget` — temporisation exponentielle avec budget global |
| `core.net.proxy.rate_limit` | protocole `RateLimiter` + `TokenBucket` / `LeakyBucket` / `SlidingWindow` |

## `Upstream` + pool {#upstream-pool}

`Upstream` identifie une origine par schéma, hôte et port. Son étiquette et son poids peuvent varier sans changer sa clé de pool de connexions. `UpstreamPool.acquire` ouvre un flux TCP ou extrait un flux inactif encore valide pour cette origine. Le `ConnectionLease` renvoyé possède exclusivement le flux jusqu’à sa libération.

```verum
mount core.net.http.HttpPoolConfig;
mount core.net.proxy.upstream_pool.{Upstream, UpstreamPool};

let origin = Upstream.new("http", "127.0.0.1", 8080);
let pool = UpstreamPool.new(HttpPoolConfig.new().with_max_idle(20).with_max_per_host(4));
```

### Libération d’un flux {#releasing-a-stream}

Abandonner le bail rend son flux disponible pour réutilisation. Après une erreur applicative ou protocolaire, appelez `lease.close()` pour écarter le flux. `lease.stream_mut()` emprunte le flux TCP tant que le bail est actif. Appliquez TLS séparément lorsqu’une origine exige une connexion chiffrée.

Le pool par défaut conserve jusqu’à 100 flux inactifs toutes origines confondues et 10 par origine. Une capacité nulle désactive la rétention. Lorsqu’une origine est pleine, le pool remplace son flux inactif le plus ancien. Lorsque le plafond total est atteint, une libération vers une origine en dessous de son plafond ferme le flux entrant. `idle_count(&origin)` indique les entrées stockées. L’extraction écarte les entrées dont l’âge d’inactivité a atteint `idle_timeout_ms` ou dont l’âge depuis l’ouverture a atteint la durée de vie maximale configurée. Les deux âges utilisent le temps monotone. Le délai d’inactivité par défaut est de 90 secondes et une durée de vie maximale nulle autorise un âge illimité.

## Contrôles d’intégrité {#health-checks}

`ActiveHealthChecker` associe un `Upstream` et un `ProxyHealthStatus`
partagé à une politique `HealthCheck`. Un transport implémente
la méthode asynchrone `HealthProbe.probe(&self, upstream, path, timeout_ms)`
et renvoie `Result<Bool, HealthCheckError>`. Une sonde réussie renvoie
`Ok(true)`, une réponse en échec renvoie `Ok(false)` et une défaillance de
transport renvoie `Err`.

`tick` comptabilise une tentative et enregistre une réponse. Il renvoie les erreurs
de transport à l’appelant. La boucle périodique `run` enregistre chacune de ces erreurs comme
une sonde échouée et poursuit après l’intervalle configuré.
`HealthCheck.active(period_ms, path)` utilise un délai d’attente de 1 000 ms, marque
l’amont comme défaillant après trois échecs consécutifs et le rétablit
après deux succès consécutifs. `stop()` demande la fin de la boucle.
Les politiques désactivées et passives reviennent immédiatement de `run`.

## Répartiteurs de charge {#load-balancers}

```verum
public type LoadBalancer is
    | RoundRobin
    | Random
    | WeightedLeastConn;

public type UpstreamEntry is {
    upstream: Upstream,
    health: ProxyHealthStatus,
    in_flight: Shared<AtomicInt>,
};
```

| Politique | Quand l’utiliser |
|-----------|------------------|
| `RoundRobin` | Charge uniforme, amonts homogènes — l’option la plus simple |
| `Random` | Charge asymétrique ; évite le coût de coordination et l’effet troupeau sur un compteur « suivant » |
| `WeightedLeastConn` | Capacité hétérogène ; choisit `argmin(in_flight / weight)` — valeur par défaut d’Envoy / HAProxy |

`LbPool.pick(request_salt)` renvoie l’indice de l’entrée sélectionnée sous forme de `Maybe<Int>`.
Un pool vide ou un pool sans entrée saine renvoie `Maybe.None`.
`entry(index)` emprunte l’entrée correspondante et renvoie `Maybe.None` pour
un indice négatif ou hors bornes. Appelez `mark_acquire()` lors de l’affectation de la
requête et `mark_release()` lorsqu’elle se termine. La politique du moindre nombre de connexions pondéré
traite les poids inférieurs à un comme valant un. Dans l’interpréteur, marquer une entrée met à jour
la sélection suivante. La compilation de ce pool pour macOS natif peut échouer lors de la
spécialisation des compteurs atomiques partagés dans son constructeur.

## Disjoncteur (à trois états selon la RFC) {#circuit-breaker-rfc-shaped-three-state}

```mermaid
stateDiagram-v2
    [*] --> Closed
    Closed --> Open: consecutive_failures ≥ failure_threshold
    Open --> HalfOpen: now - opened_at ≥ reset_timeout
    HalfOpen --> Closed: consecutive_successes ≥ success_threshold
    HalfOpen --> Open: any failure
```

```verum
mount core.net.proxy.circuit_breaker.{CircuitBreakerLayer};

let breaker = CircuitBreakerLayer.new(
    /* failure_threshold   */ 5,
    /* reset_timeout_ms    */ 10_000,
    /* success_threshold   */ 3,
);
```

### Classification des défaillances {#failure-classification}

Le disjoncteur comptabilise un appel comme un *échec* si et seulement si **l’une ou l’autre** des conditions suivantes est vérifiée :

- Le gestionnaire interne a renvoyé `Err(_)` ET le champ
  `ErrorCategory` de l’erreur est `Transient` ou `Upstream` (selon la matrice de réessayabilité
  §5.6 de la spécification du cadre réseau).
- Le statut de la réponse est `502 / 503 / 504`.

Les réponses 4xx ne sont **pas** des échecs — une requête client mal formée ne doit
pas déclencher le disjoncteur pour tous les autres clients. C’est l’idée clé de la
spécification qui évite la classe de bogues du « réessai aveugle sur 400 Bad Request ».

## Couche de réessai avec budgets {#retry-layer-with-budgets}

```verum
mount core.net.proxy.retry.{RetryLayer, RetryBudget};
mount core.time.duration.{Duration};

let budget = RetryBudget.new(/* plafond réessais/s */ 100);
// `new` prend UNIQUEMENT le plafond de tentatives ; temporisation et budget sont des
// étapes du monteur, pas des arguments du constructeur.
let retry = RetryLayer.new(3)
    .with_backoff(25, 1000)
    .with_budget(budget.clone());
```

Temporisation exponentielle : le *i*-ième réessai attend `2^i × backoff_base_ms`,
plafonné à `backoff_max_ms`. Le `RetryBudget` optionnel est un seau à jetons
partagé qui empêche les *tempêtes de réessais* — lorsque tous les amonts sont
dégradés, réessayer ne fait qu’amplifier la panne. Une configuration typique
alloue 10 % du RPS en direct comme marge ; le budget exécute `refill` périodiquement via
une tâche temporisée.

### Réessayabilité {#retryability}

Par défaut, la couche transmet une requête non idempotente telle que POST une seule fois et
renvoie sa réponse amont, statut et corps inclus.
Pour une requête idempotente telle que GET, les codes HTTP 502, 503 et 504 ainsi que les erreurs des
catégories `Transient` ou `Upstream` sont éligibles à une nouvelle tentative.
La couche vérifie le budget partagé avant d’attendre la temporisation. Si le budget
est épuisé, elle renvoie la dernière erreur amont. Pour un HTTP 503, cette erreur est
`WeftError.UpstreamIo("upstream 503")`. Un réessai réussi renvoie la nouvelle
réponse amont.

## Limitation de débit {#rate-limiting}

```verum
public type RateDecision is
      Admit
    | NotNow(Duration);  // retry-after pour les réponses 429

public type RateLimiter is protocol {
    fn try_admit(&mut self, cost: UInt64, now: Instant) -> RateDecision;
};
```

Trois algorithmes classiques, implémentant tous `RateLimiter` :

| Limiteur | Sémantique | Cas d’usage |
|----------|------------|-------------|
| `TokenBucket` | Capacité *C*, taux de recharge *R* — autorise des rafales jusqu’à *C*, débit moyen *R* | Limites équitables avec rafales tolérées (clés d’API) |
| `LeakyBucket` | Vidange à débit fixe via une file de capacité *C* — lisse la sortie à exactement *R* req/s | Régulation du trafic sortant, alignement du débit sortant |
| `SlidingWindow` | *N* événements au cours des *W* dernières secondes avec bascule lissée | Quotas stricts « *N* par minute », sans rafales |

Un paramètre `cost` permet aux appelants de facturer des opérations non uniformes : par exemple,
`try_admit(cost = 10)` pour un point de terminaison coûteux permet à une requête de consommer
dix jetons dans le même seau.

### Limiteurs indexés par clé {#keyed-limiters}

```verum
public type KeyedRateLimiter<K> is { /* Map<K, Heap<RateLimiter>> */ };
```

Ventilation d’un limiteur par clé — par IP, par utilisateur authentifié,
par jeton d’API. L’espace des clés est borné par la capacité de la table plus une
politique d’éviction LRU afin qu’un appelant malveillant ne puisse pas épuiser la mémoire avec
de nouvelles clés.

## Composition dans un pipeline Weft {#composition-in-a-weft-pipeline}

```verum
mount core.net.weft.service.{Layer, ServiceBuilder};
mount core.net.weft.backpressure.{RateLimitLayer};
mount core.net.proxy.{circuit_breaker.CircuitBreakerLayer,
                      retry.{RetryLayer, RetryBudget},
                      upstream_pool.UpstreamPool};

fn build_proxy(pool: UpstreamPool) -> Service {
    // `Service` est un PROTOCOLE (`core/net/weft/service.vr`) et ne possède pas de
    // `builder` ; le type qui compose les couches est `ServiceBuilder`, et il
    // enveloppe le service LE PLUS INTERNE — ici le gestionnaire, qui POSSÈDE le pool —
    // puis appelle `build()`.
    ServiceBuilder.new(proxy_handler(pool))
        .layer(RateLimitLayer.new(1000, 1000))      // rate_per_sec, burst
        .layer(CircuitBreakerLayer.new(5, 10_000, 3))
        .layer(RetryLayer.new(3)
                   .with_backoff(25, 1000)
                   .with_budget(RetryBudget.new(100)))
        .build()
}
```

Chaque `Layer` implémente le même protocole (envelopper un `Handler`, produire
un nouveau `Handler`), de sorte que l’ordre d’empilement ci-dessus se lit de *l’intérieur vers l’extérieur* :
limitation de débit d’abord, puis disjoncteur, puis réessai, et enfin le
gestionnaire qui interroge le pool amont.

Les API de couches utilisent ces déclarations :

* la couche de limitation de débit est **`RateLimitLayer`**
  (`core/net/weft/backpressure.vr`), construite par
  `new(rate_per_sec, burst)`. `RateLimiter` est le PROTOCOLE qu’implémentent
  `TokenBucket` et les types associés, et il ne possède pas de constructeur
  `token_bucket` ;
* `RetryLayer.new` prend **un seul** argument, `max_attempts`. Temporisation et
  budget sont des méthodes de monteur — `.with_backoff(base_ms, max_ms)` et
  `.with_budget(..)` — et non des paramètres positionnels, et l’enveloppe est
  `Maybe.Some`, jamais `Some` nu ;
* **`UpstreamPool` n’est pas une couche.** Il n’a pas de `as_layer`, et le placer
  dans la pile décrit mal l’architecture : le pool est une ressource
  que détient le gestionnaire le plus interne, pas un adaptateur autour d’un gestionnaire. Une couche enveloppe un
  `Handler` ; le pool est l’endroit où le gestionnaire enveloppé envoie finalement des octets.

## Notes de performance {#performance-notes}

| Opération | Coût |
|-----------|------|
| `TokenBucket.try_admit` | 1 × fetch-sub atomique + lecture d’horloge — ~15 ns |
| Traversée `CircuitBreaker` (état Closed) | 1 × chargement atomique — ~5 ns |
| `UpstreamPool.acquire` (succès en cache) | 1 × Mutex + dépilement FIFO — ~80 ns |
| `UpstreamPool.acquire` (échec, nouvelle connexion TCP) | borné par l’OS — 0,1 ms à 100 ms |
| `LoadBalancer.WeightedLeastConn.pick` | O(amonts) — 1 chargement atomique / entrée |

Toutes les opérations atomiques utilisent `MemoryOrdering.AcqRel` sur le chemin de consommation et
`Release` sur le chemin de recharge — suffisant pour empêcher le réordonnancement
sans pénaliser le chemin chaud avec `SeqCst`.

## Limitations actuelles {#deferred}

| Fonctionnalité | État actuel |
|----------------|-------------|
| Maglev / hachage cohérent | Pas encore implémenté |
| Power-of-two-choices | Pas encore implémenté |
| Multiplexage HTTP/2 par connexion amont | Pas encore implémenté — actuellement une requête par connexion TCP |
| Passage de relais KTLS / `io_uring send-zc` | Pas encore implémenté |
| Santé passive basée sur observateur | Point d’accroche interne câblé ; surface publique pas encore stabilisée |

## Voir aussi {#see-also}

- [`stdlib/net/weft`](/fr/docs/stdlib/net/weft/overview) — le cadre général de
  mandataire inverse dans lequel s’inscrivent ces primitives.
- [`stdlib/net`](/fr/docs/stdlib/net) — couches de base TCP, TLS, HTTP.
- [`stdlib/metrics`](/fr/docs/stdlib/metrics) — chaque couche présentée ici expose
  des compteurs / histogrammes au format Prometheus pour la visibilité.
