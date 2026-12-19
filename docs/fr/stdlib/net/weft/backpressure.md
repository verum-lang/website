---
sidebar_position: 10
title: Contre-pression et délestage
description: Contre-pression à trois couches (poll_ready / canaux bornés / contrôle de flux). ConcurrencyLimitLayer, RateLimitLayer, LoadShedLayer, AdaptiveConcurrencyLayer (Vegas), CoDelLayer (admission par temps de séjour), WFQ sensible aux locataires.
locale: "fr"
canonicalId: "stdlib/net/weft/backpressure"
canonicalSha256: "6dc8b82ad3e29ae5"
slug: "/fr/docs/stdlib/net/weft/backpressure"
---

# `core.net.weft.backpressure` {#core-net-weft-backpressure}

Trois couches de contre-pression, aucune dissimulable, toutes typées et
explicites.

Sources :

- `core/net/weft/backpressure.vr` — couches à limites fixes et admission
  CoDel par temps de séjour.
- `core/net/weft/adaptive.vr` — concurrence adaptative Vegas.

## Modèle à trois axes {#three-axis-model}

| Axe | Emplacement | Mécanisme |
|---|---|---|
| 1. `Service.poll_ready` | Niveau du protocole Service | Renvoie `Pending` (capacité) ou `Err(Overloaded)` (rejet). |
| 2. Canaux bornés de pépinière | Communication inter-tâches | Le producteur se bloque lorsque la file en aval est pleine. |
| 3. Contrôle de flux du transport | Niveau du fil | `WINDOW_UPDATE` HTTP/2, crédits de flux HTTP/3, fenêtre de réception TCP. |

Les files cachées (`mpsc` non bornés, lancement hâtif de tâches sans suivi)
sont **impossibles** à introduire par construction — le canal borné de Verum
est la valeur par défaut et la variante non bornée ne figure pas dans la
bibliothèque standard publique.

## Couche 1 : `ConcurrencyLimitLayer` {#layer-1-concurrencylimitlayer}

Borne le nombre de requêtes disponibles à un entier fixe.

```verum
// Un sémaphore actif, pas une borne stockée : la couche détient les permis,
// si bien que le compteur en vol est celui du sémaphore, sans rien devoir
// garder synchronisé en parallèle.
public type ConcurrencyLimitLayer is { permits: Shared<Semaphore> };

implement ConcurrencyLimitLayer {
    public fn new(max_in_flight: Int) -> ConcurrencyLimitLayer;
}
```

Comportement :

- Suit le décompte courant disponible.
- `poll_ready` renvoie `Pending` lorsque le plafond est atteint.
- `call` incrémente avant la distribution et décrémente ensuite.

Cas d'usage : protéger un service en aval disposant d'une limite de
concurrence connue (par ex. une base de données dotée d'un petit pool de
connexions).

## Couche 1 : `RateLimitLayer` {#layer-1-ratelimitlayer}

Limiteur de débit par seau à jetons.

```verum
// Il n'y a pas de `RateConfig`. Les deux nombres sont des arguments de
// constructeur et ce que la couche conserve est le seau en cours d'exécution.
public type RateLimitLayer is { state: Shared<TokenBucket> };

implement RateLimitLayer {
    public fn new(rate_per_sec: Int, burst: Int) -> RateLimitLayer;
}
```

Comportement :

- Recharge les jetons au rythme de `rps` par seconde.
- Plafonne le seau à `burst`.
- `poll_ready` renvoie `Pending` jusqu'à ce qu'un jeton soit disponible.
- `call` consomme un jeton.

La sémantique `Pending` signifie qu'un client sensible à la contre-pression (ou
une couche en amont) perçoit la limite comme une file d'attente, et non comme
un rejet. Pour rejeter à la place, enveloppez le service interne avec
`LoadShedLayer`.

## Couche 1 : `LoadShedLayer` {#layer-1-loadshedlayer}

Convertit `Pending` provenant de l'intérieur en `Err(Overloaded)` immédiat.

```verum
// Non générique, et il n'enveloppe pas le service interne — c'est une simple
// valeur de politique consultée par la pile, portant le Retry-After qu'il
// annoncera lors du délestage.
public type LoadShedLayer is { retry_after_seconds: Int };

implement LoadShedLayer {
    public fn default() -> LoadShedLayer;                    // 1 seconde
    public fn with_retry_after(seconds: Int) -> LoadShedLayer;
}
```

Un `poll_ready == Pending` du service interne se traduit immédiatement par
`call(req) -> Err(Overloaded)`. La réponse du framework est `503 Service
Unavailable`, avec `retry_after_seconds` comme en-tête `Retry-After`.

Cas d'usage : serveurs périphériques préférant l'échec rapide à une mise en
file indéfinie. Le client réessaie après le délai suggéré, évitant au serveur
de maintenir une profondeur de file.

## Couche 1 : `AdaptiveConcurrencyLayer` (Vegas) {#layer-1-adaptiveconcurrencylayer-vegas}

L'algorithme concurrency-limits de Netflix (Vegas), porté.

```verum
public type AdaptiveConcurrencyLayer is { /* opaque */ };

implement AdaptiveConcurrencyLayer {
    public fn vegas() -> AdaptiveConcurrencyLayer;
}
```

Comportement :

- Mesure en continu le RTT minimal (`alpha`) et le RTT courant.
- Si le RTT courant augmente par rapport à `alpha` — ce qui suggère une
  accumulation en file d'attente en aval — rétrécit la limite de concurrence.
- Si le RTT courant est inférieur ou égal à `alpha` — la capacité n'est pas
  le goulot d'étranglement — élargit la limite.
- Les limites s'ajustent vers le haut jusqu'à un plafond et vers le bas jusqu'à
  un plancher, par pas amortis.

Auto-réglage : aucun `max` manuel à ajuster. Associez-le à `LoadShedLayer`
pour les cas en périphérie où le rejet est préférable à la mise en file en cas
de surcharge.

## Couche 1 : `CoDelLayer` — admission par temps de séjour {#layer-1-codellayer-sojourn-time-admission}

FQ-CoDel au niveau de la couche applicative.

```verum
// Il n'y a ni `CoDelConfig` ni plancher `min_concurrency`. Les deux paramètres
// réglables résident sur la couche aux côtés de l'état courant.
public type CoDelLayer is {
    target_ms:   Int,
    interval_ms: Int,
    state:       Shared<CoDelState>,
};

implement CoDelLayer {
    public fn new() -> CoDelLayer;      // cible 5 ms, intervalle 100 ms
    public fn with_target_interval(target_ms: Int, interval_ms: Int) -> CoDelLayer;
}
```

Comportement :

- Lit l'en-tête `x-weft-submitted-at` horodaté par l'écouteur pour calculer le
  temps de séjour par requête.
- Suit le temps de séjour p95.
- Si le p95 dépasse `target_ms` pendant `interval_ms` secondes consécutives,
  réduit la limite de concurrence interne de 25 %.
- Si le p95 reste en dessous pendant `interval_ms`, élargit de 25 %, jusqu'au
  plafond autorisé par l'intérieur.

Cas d'usage : protéger l'application contre le bufferbloat au niveau
applicatif, indépendamment de la gestion des files du noyau.

## Admission pondérée par locataire {#tenant-weighted-admission}

`WfqLayer.with_quantum_us(quantum)` crée un contrôleur d'admission. Le quantum
par défaut de `WfqLayer.new()` est de 1 000 microsecondes. Enregistrez un
poids positif avec `register_tenant(name, weight)`. La mise à jour d'un poids
préserve le crédit accumulé du locataire.

Chaque appel à `admit(tenant, cost_us)` ajoute `quantum × weight` au crédit de
ce locataire. Si le solde couvre le coût positif, le contrôleur déduit le coût
et admet la requête. Sinon, il conserve le crédit pour la tentative suivante.
Un coût non positif est rejeté. Les locataires non enregistrés partagent le
solde `_default` lorsqu'un défaut a été enregistré. Sans défaut, les requêtes
des locataires non enregistrés à coût positif sont admises.

Le gestionnaire lit `x-weft-tenant` et `x-weft-cost-us`. Un locataire absent
sélectionne `_default`. Un coût absent ou inanalysable sélectionne le quantum
configuré. Un refus renvoie `WeftError.Overloaded` à l'appelant.

## `select biased` pour boucle d'événements de gestionnaire {#select-biased-for-handler-event-loop}

Pour les auteurs de gestionnaires écrivant des boucles d'événements de
connexion :

```verum
select biased {
    _ = shutdown_signal.await => return drain_and_stop(),
    req = high_priority_queue.recv().await => handle_critical(req).await,
    req = normal_queue.recv().await => handle(req).await,
    req = low_priority_queue.recv().await => {
        if admission_limit.try_acquire() {
            handle(req).await
        } else {
            respond(503, "Retry-After: 5")
        }
    },
    _ = timeout(100.millis()).await => continue,
}
```

`select biased` évalue les branches dans l'ordre de déclaration ; sans
`biased`, l'environnement d'exécution randomise l'ordre des branches afin
d'éviter la famine. Utilisez `biased` pour une priorisation explicite, et un
`select` ordinaire pour l'équité.

## Ordre de composition {#composition-order}

Une pile typique de contre-pression pour serveur périphérique :

```verum
let svc = ServiceBuilder.new(handler)
    .layer(WfqLayer.new())                       // ou .with_quantum_us(n)
    .layer(CoDelLayer.new())                     // cible 5 ms, intervalle 100 ms
    .layer(AdaptiveConcurrencyLayer.vegas(16, 4, 256))   // initial/min/max
    .layer(LoadShedLayer.default())              // convertit Pending en Err
    .build();
```

De l'extérieur vers l'intérieur :

1. WFQ ordonnance entre locataires — porte d'équité.
2. CoDel rétrécit la concurrence interne en cas de bufferbloat — porte de santé.
3. Vegas adapte la limite de concurrence — porte de capacité.
4. LoadShed convertit tout `Pending` restant en 503 — porte d'échec rapide.

## Politique de délestage {#load-shedding-policy}

Lorsque `poll_ready() == Err(Overloaded)`, le framework répond :

- HTTP/1.1 / HTTP/2 / HTTP/3 : `503 Service Unavailable` avec un en-tête
  `Retry-After` (en secondes).
- WebSocket : trame `Close` avec le code 1013 (Try Again Later).
- Connect / gRPC : statut `RESOURCE_EXHAUSTED` accompagné de l'indication de
  nouvelle tentative équivalente.

La valeur `retry-after` est reprise de l'indication de la couche en échec, ou
prend par défaut une constante propre à la couche.

## Statut {#status}

- **Implémentation** : ConcurrencyLimit, RateLimit, LoadShed, Vegas adaptatif,
  CoDel, WFQ — tous complets.
- **Conformité** : tests `backpressure_basic`, `adaptive_basic`,
  `codel_wfq_admission`, `slow_loris_pool_exhaustion` réussis.
- **Phase** : 2 close ; la priorisation SLA inter-locataires est un suivi de
  la phase 6.

## Documentation connexe {#related-documentation}

- [Service / Layer / ServiceBuilder](./service)
- [Connexion — pipeline HTTP/1.1](./connection)
- [Modèle d'erreurs](./error)
