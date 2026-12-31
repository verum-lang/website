---
sidebar_position: 45
title: "core.metrics — instrumentation compatible Prometheus et OTel"
description: "Primitives sans verrou Counter, UpDownCounter, Gauge et Histogram, instantanés de registre à cardinalité bornée, AtomicF64, encodage au format texte Prometheus (0.0.4), protocole enfichable MetricsExporter et estimateurs de débit EWMA de style Dropwizard."
status: partial
status_detail: "Les tests de conformité dans l’interpréteur passent sur l’ensemble des 8 sous-modules : core.metrics.ewma est stable, tandis que les sous-modules instrument, prometheus, histogram, value, label, registry et exporter disposent d’une couverture partielle ; la parité native AOT nécessite une validation distincte."
locale: "fr"
canonicalId: "stdlib/metrics"
canonicalSha256: "763897461b2be2c8"
slug: "/fr/docs/stdlib/metrics"
---

# `core.metrics` — registre de métriques {#core-metrics-metrics-registry}

**Couche :** Anneau 3 (`runtime`) · **Montage :** `mount core.metrics.*;` (et `mount core.metrics.ewma.*;` / `mount core.metrics.value.AtomicF64;` pour les primitives spécialisées)

`core.metrics` fournit une instrumentation agrégée sans verrou, compatible OpenTelemetry et native Prometheus. Un `Registry` regroupe des instruments scalaires (`Counter`, `UpDownCounter`, `Gauge`) et des distributions cumulatives `Histogram` en familles nommées indexées par des tuples ordonnés `LabelSet`, impose un plafond de cardinalité par famille (`MAX_LABEL_CARDINALITY_PER_FAMILY`) et restitue des instantanés via l’encodeur texte Prometheus 0.0.4 ou des implémentations personnalisées de `MetricsExporter`.

Choisissez `core.metrics` pour les compteurs agrégés, jauges, histogrammes de latence et moyennes mobiles exponentiellement pondérées. Choisissez [`core.tracing`](./tracing.md) pour les segments distribués par requête et la propagation du W3C Trace Context.

## Démarrage rapide {#quick-start}

```verum
mount core.metrics.{Registry, CounterConfig, encode};

fn scrape() -> Text {
    let registry = Registry.new();
    let requests = registry.counter(CounterConfig {
        name: "http_requests_total",
        help: "Completed requests",
        labels: ["method"],
    });
    let method: Text = "GET";
    let counter = requests.with(&[&method]);
    counter.get().inc();
    counter.get().add(2.0);
    encode(&registry)
}

fn main() {
    let body = scrape();
    assert(body.contains(&"# TYPE http_requests_total counter"));
    assert(body.contains(&"http_requests_total{method=\"GET\"} 3"));
}
```

Sortie encodée :

```text
# HELP http_requests_total Completed requests
# TYPE http_requests_total counter
http_requests_total{method="GET"} 3
```

## Choisir un instrument de métriques {#choosing-a-metric-instrument}

| Besoin | Primitive | Sémantique |
| --- | --- | --- |
| Totaux monotones (requêtes servies, octets envoyés, erreurs) | `Counter` | `AtomicF64` non décroissant (`inc`, `add`) ; panique sur les deltas négatifs |
| Valeurs ajustées par incréments et décréments relatifs (requêtes en cours, connexions actives) | `UpDownCounter` | `AtomicF64` bidirectionnel (`inc`, `dec`, `add`, `sub`) ; exporté en tant que `gauge` Prometheus |
| Mesures instantanées à un instant donné (profondeur de file, octets mémoire, température) | `Gauge` | `set` arbitraire plus ajustements relatifs (`inc`, `dec`, `add`, `sub`) |
| Distributions de latence, de taille de charge utile et de quantiles | `Histogram` | `HistogramBuckets` cumulatifs sans verrou (`DEFAULT_BUCKETS`), décompte total et somme |
| Moyennes mobiles exponentiellement pondérées et débits | `Ewma` / `TimeDecayingEwma` / `RateMeter` (`core.metrics.ewma`) | Estimateurs de charge et de taux d’arrivée sur 1/5/15 minutes de style Dropwizard |
| Segments distribués par requête et propagation du W3C Trace Context | [`core.tracing`](./tracing.md) | Arbres de segments causaux et injection/extraction d’en-tête `traceparent` |

## Organisation des modules {#module-layout}

`mount core.metrics.*;` réexporte `LabelSet`, `LabelValue`, `Counter`, `UpDownCounter`, `Gauge`, `Histogram`, `HistogramBuckets`, `DEFAULT_BUCKETS`, `Registry`, `CounterConfig`, `UpDownCounterConfig`, `GaugeConfig`, `HistogramConfig`, `MetricFamily`, `MetricEntry`, `MetricSample`, `MetricKind`, `MetricsExporter`, `ExportResult`, `encode` et `encode_into`.

| Sous-module | Surface publique |
| --- | --- |
| `core.metrics.label` | `LabelSet`, `LabelValue` (`Text`) — valeurs d’étiquettes ordonnées par insertion pour chaque série temporelle |
| `core.metrics.value` | `AtomicF64` — flottant IEEE-754 double précision sans verrou sur des motifs binaires `AtomicU64` |
| `core.metrics.instrument` | `Counter`, `UpDownCounter`, `Gauge` |
| `core.metrics.histogram` | `Histogram`, `HistogramBuckets`, `HistogramSnapshot`, `DEFAULT_BUCKETS` |
| `core.metrics.registry` | `Registry`, `MetricFamily`, `MetricKind`, `MetricSample`, `MetricEntry`, `CounterConfig`, `UpDownCounterConfig`, `GaugeConfig`, `HistogramConfig`, `CounterHandle`, `UpDownCounterHandle`, `GaugeHandle`, `HistogramHandle`, `MAX_LABEL_CARDINALITY_PER_FAMILY` |
| `core.metrics.exporter` | Protocole `MetricsExporter`, `ExportResult` |
| `core.metrics.prometheus` | Format d’exposition texte Prometheus 0.0.4 (`encode`, `encode_into`) |
| `core.metrics.ewma` | `Ewma`, `TimeDecayingEwma`, `RateMeter`, `LOAD_AVG_1`, `LOAD_AVG_5`, `LOAD_AVG_15` |

## Taxonomie des instruments {#instrument-taxonomy}

| Instrument | Méthodes | Sémantique | `# TYPE` Prometheus | Instrument OTel |
| --- | --- | --- | --- | --- |
| `Counter` | `new()`, `inc()`, `add(v: Float)`, `value() -> Float` | Monotone ; panique si `v < 0.0` ; ignore silencieusement les entrées `NaN` et infinies | `counter` | `Counter` |
| `UpDownCounter` | `new()`, `inc()`, `dec()`, `add(v: Float)`, `sub(v: Float)`, `value() -> Float` | Bidirectionnel ; ignore silencieusement les entrées `NaN` et infinies | `gauge` | `UpDownCounter` |
| `Gauge` | `new()`, `set(v: Float)`, `inc()`, `dec()`, `add(v: Float)`, `sub(v: Float)`, `value() -> Float` | Valeur arbitraire ; ignore silencieusement les entrées `NaN` et infinies | `gauge` | `ObservableGauge` |
| `Histogram` | `new(buckets)`, `observe(value: Float)`, `snapshot() -> HistogramSnapshot` | Décomptes `AtomicU64` cumulatifs par compartiment, décompte total `AtomicU64`, somme `AtomicF64` | `histogram` | `Histogram` |

Tous les instruments scalaires (`Counter`, `UpDownCounter`, `Gauge`), `AtomicF64`, `Histogram`, `MetricFamily`, `Registry` et les quatre handles d’enregistrement implémentent `Send` et `Sync` (ainsi que `Default` et `Debug` sur les instruments scalaires, `Default` sur `Registry`, et `Debug` sur `AtomicF64` et `Histogram`). Tous les instruments scalaires stockent leurs valeurs dans `AtomicF64` avec `MemoryOrdering.Relaxed`. Les mises à jour des compartiments d’histogramme utilisent également `MemoryOrdering.Relaxed` afin que les observations restent sans verrou ; des collectes concurrentes peuvent observer un léger décalage de lecture entre les compartiments, le décompte et la somme. Contrairement aux instruments scalaires, `Histogram.observe` ne filtre pas les entrées `NaN` ni infinies.

### Exemple avec `Gauge` et `UpDownCounter` {#gauge-and-updowncounter-example}

```verum
mount core.metrics.{Registry, GaugeConfig, UpDownCounterConfig};

fn track_pool_state(registry: &Registry) {
    let active_conns = registry.up_down_counter(UpDownCounterConfig {
        name: "db_connections_active",
        help: "Active pooled database connections",
        labels: ["pool"],
    });
    let queue_depth = registry.gauge(GaugeConfig {
        name: "worker_queue_depth",
        help: "Current queued jobs",
        labels: [],
    });

    let primary: Text = "primary";
    let conn_metric = active_conns.with(&[&primary]);
    conn_metric.get().inc();
    conn_metric.get().add(3.0);
    conn_metric.get().dec();
    assert_eq(conn_metric.get().value(), 3.0);

    let depth = queue_depth.unlabeled();
    depth.get().set(42.0);
    depth.get().sub(2.0);
    assert_eq(depth.get().value(), 40.0);
}
```

### `Histogram`, `HistogramBuckets` et `HistogramSnapshot` {#histogram-histogrambuckets-and-histogramsnapshot}

| Type | API | Remarques |
| --- | --- | --- |
| `HistogramBuckets` | `defaults()`, `custom(bounds: &[Float])`, `linear(start: Float, width: Float, count: Int)`, `exponential(start: Float, factor: Float, count: Int)`, `bounds(&self) -> &List<Float>`, `len(&self) -> Int`, `clone(&self)` | `custom` trie par ordre croissant et déduplique ; `DEFAULT_BUCKETS` comporte 11 bornes (`0.005` à `10.0`) |
| `Histogram` | `new(buckets: HistogramBuckets)`, `observe(&self, value: Float)`, `snapshot(&self) -> HistogramSnapshot` | Incrémente chaque compartiment où `value <= bound`, plus `count` et `sum` |
| `HistogramSnapshot` | `bounds(&self) -> &List<Float>`, `counts(&self) -> &List<UInt64>`, `count(&self) -> UInt64`, `sum(&self) -> Float` | Instantané possédé en lecture seule (`core.metrics.histogram.HistogramSnapshot`) |

| Recette de compartiments | Cas d’usage adapté |
| --- | --- |
| `HistogramBuckets.defaults()` | Latence HTTP/RPC allant des millisecondes aux secondes |
| `HistogramBuckets.exponential(start, factor, count)` | Plages dynamiques étendues telles que les tailles de charges utiles ou profondeurs de files |
| `HistogramBuckets.linear(start, width, count)` | Plages uniformes telles que des pourcentages |
| `HistogramBuckets.custom(&bounds)` | Seuils SLO explicites pour l’alerte P95/P99 |

```verum
mount core.metrics.{Registry, HistogramConfig, HistogramBuckets};
mount core.metrics.histogram.HistogramSnapshot;

fn record_latency(registry: &Registry) -> HistogramSnapshot {
    let latency = registry.histogram(HistogramConfig {
        name: "http_request_duration_seconds",
        help: "Request duration in seconds",
        labels: ["route"],
        buckets: HistogramBuckets.custom(&[0.01, 0.05, 0.25, 1.0]),
    });

    let route: Text = "/orders";
    let hist = latency.with(&[&route]);
    hist.get().observe(0.032);
    hist.get().observe(0.180);

    let snap: HistogramSnapshot = hist.get().snapshot();
    assert_eq(snap.count(), 2_u64);
    assert(snap.sum() > 0.21);
    snap
}
```

## Enregistrement, `LabelSet` et instantanés (`core.metrics.registry`, `core.metrics.label`) {#registration-labelset-and-snapshots-core-metrics-registry-core-metrics-label}

### Enregistrement et handles {#registration-and-handles}

Enregistrez les familles avec `registry.counter(CounterConfig)`, `registry.up_down_counter(UpDownCounterConfig)`, `registry.gauge(GaugeConfig)` et `registry.histogram(HistogramConfig)`. Réenregistrer un nom de métrique existant renvoie la famille existante lorsque `MetricKind`, la liste ordonnée `label_names` et (pour les histogrammes) les bornes `HistogramBuckets` correspondent tous ; toute discordance de type, de schéma d’étiquettes ou de bornes de compartiments panique.

Chaque enregistrement renvoie un handle (`CounterHandle`, `UpDownCounterHandle`, `GaugeHandle`, `HistogramHandle`) doté de `.with(&[&Text]) -> Shared<Instrument>` et `.unlabeled() -> Shared<Instrument>`. Les deux valident que le nombre de valeurs d’étiquettes fourni correspond au `label_names.len()` déclaré par la famille avant de stocker ou de résoudre une série (paniquant en cas de valeurs manquantes ou excédentaires). Résoudre les mêmes valeurs d’étiquettes renvoie le même instrument partagé ; mettez en cache le handle `Shared<Instrument>` sur les chemins critiques pour éviter de répéter le balayage linéaire protégé par mutex.

### API de `LabelSet` (`core.metrics.label`) {#labelset-api-core-metrics-label}

`LabelSet` stocke des valeurs ordonnées `List<LabelValue>` (correspondant à l’ordre de `label_names` de la famille) et implémente `PartialEq`, `Eq`, `Clone`, `Default` et `Debug` : `LabelSet.new()`, `LabelSet.from_slice(values: &[&Text])`, `LabelSet.from_list(values: List<LabelValue>)`, `push(&mut self, value: LabelValue)`, `values(&self) -> &List<LabelValue>`, `len(&self) -> Int`, `is_empty(&self) -> Bool`, `equals(&self, other: &LabelSet) -> Bool` (sensible à l’ordre) et `clone(&self) -> LabelSet`.

`MetricKind` implémente `PartialEq`, `Eq`, `Clone`, `Copy`, `Display` et `Debug`. `HistogramBuckets` implémente `PartialEq`, `Eq`, `Clone`, `Default` et `Debug`, et `HistogramSnapshot` implémente `PartialEq`, `Eq`, `Clone` et `Debug`.

### `Registry.snapshot()` et `MetricFamily` {#registry-snapshot-and-metricfamily}

```verum
public type MetricKind is KCounter | KUpDownCounter | KGauge | KHistogram;
public type MetricSample is Scalar(Float) | Distribution(HistogramSnapshot);
public type MetricEntry is { public labels: LabelSet, public sample: MetricSample };
```

`MetricFamily` expose `name(&self) -> &Text`, `help(&self) -> &Text`, `kind(&self) -> MetricKind`, `label_names(&self) -> &List<Text>`, `buckets(&self) -> &HistogramBuckets` et `snapshot_entries(&self) -> List<MetricEntry>`.

```verum
mount core.metrics.{Registry, MetricEntry, MetricSample};

fn inspect_registry(registry: &Registry) {
    for family_ref in registry.snapshot() {
        let family = family_ref.get();
        let entries: List<MetricEntry> = family.snapshot_entries();
        for entry in entries {
            match entry.sample {
                MetricSample.Scalar(v) => print(f"{family.name()} = {v}\n"),
                MetricSample.Distribution(h) => print(f"{family.name()} count={h.count()} sum={h.sum()}\n"),
            }
        }
    }
}
```

## Format texte Prometheus et `MetricsExporter` {#prometheus-text-format-and-metricsexporter}

### Exposition Prometheus (`core.metrics.prometheus`) {#prometheus-exposition-core-metrics-prometheus}

`encode(registry: &Registry) -> Text` alloue un tampon et encode toutes les familles enregistrées ; `encode_into(registry: &Registry, out: &mut Text)` ajoute directement dans un tampon fourni par l’appelant. Le nombre de valeurs d’étiquettes est vérifié par rapport aux `label_names` de la famille plutôt que d’être tronqué silencieusement. Les chaînes d’aide échappent `\` et `\n` ; les valeurs d’étiquettes échappent `\`, `\n` et `"`. Les caractères UTF-8 sont transmis tels quels. Les histogrammes émettent des lignes cumulatives `<name>_bucket{...,le="..."}`, un compartiment `+Inf`, `<name>_sum` et `<name>_count`.

### Exportateurs personnalisés (`core.metrics.exporter`) {#custom-exporters-core-metrics-exporter}

```verum
mount core.metrics.{Registry, MetricsExporter, ExportResult, encode};
mount core.time.duration.Duration;

type StdoutPrometheusExporter is {};

implement MetricsExporter for StdoutPrometheusExporter {
    fn export(&self, registry: &Registry) -> ExportResult {
        let payload = encode(registry);
        print(payload);
        ExportResult.Success
    }

    fn shutdown(&self, _timeout: Duration) -> ExportResult {
        ExportResult.Success
    }
}
```

`ExportResult` possède deux variantes — `Success` et `Failure(Text)` — et implémente `PartialEq`, `Eq`, `Clone`, `Display` et `Debug`.

## `AtomicF64` sans verrou (`core.metrics.value`) {#lock-free-atomicf64-core-metrics-value}

`AtomicF64` stocke un `Float` IEEE-754 sous forme de motif binaire `UInt64` dans un `AtomicU64`, offrant des opérations atomiques sur flottants sans verrou sur toutes les cibles :

| Méthode | Signature | Comportement |
| --- | --- | --- |
| `new` | `fn(v: Float) -> AtomicF64` | Encode le motif binaire initial du flottant |
| `load` | `fn(&self, ord: MemoryOrdering) -> Float` | Lecture atomique des bits décodée en `Float` |
| `store` | `fn(&self, v: Float, ord: MemoryOrdering)` | Écriture atomique des bits sans attente |
| `fetch_add` | `fn(&self, v: Float, ord: MemoryOrdering) -> Float` | Boucle de réessai CAS ; renvoie le `Float` précédent |
| `fetch_sub` | `fn(&self, v: Float, ord: MemoryOrdering) -> Float` | Équivalent à `fetch_add(-v, ord)` |

```verum
mount core.metrics.value.AtomicF64;
mount core.sync.atomic.MemoryOrdering;

let total = AtomicF64.new(10.0);
let prev = total.fetch_add(2.5, MemoryOrdering.Relaxed);
assert_eq(prev, 10.0);
assert_eq(total.load(MemoryOrdering.Relaxed), 12.5);
```

## Estimateurs lissés de débit (`core.metrics.ewma`) {#smoothed-rate-estimators-core-metrics-ewma}

Trois estimateurs à mémoire constante pour les moyennes pondérées récentes et les débits d’événements :

| Export | API | Sémantique |
| --- | --- | --- |
| `LOAD_AVG_1` / `LOAD_AVG_5` / `LOAD_AVG_15` | `0.9200`, `0.9835`, `0.9945` | Constantes d’atténuation Unix sur 1, 5 et 15 minutes pour une période d’échantillonnage de 5 secondes |
| `Ewma` | `new(alpha: Float)`, `one_minute()`, `five_minute()`, `fifteen_minute()`, `update(&mut self, x: Float)`, `value(&self) -> Float`, `is_seeded(&self) -> Bool`, `reset(&mut self)` | Lissage à $\alpha$ fixe : $S_t = \alpha \cdot x_t + (1 - \alpha) \cdot S_{t-1}$. Borne $\alpha \le 0$ à `0.001` et $\alpha > 1$ à `1.0`. Le premier `update` initialise directement sans mélange. |
| `TimeDecayingEwma` | `new(tau: Duration)`, `one_minute()`, `update(&mut self, x: Float, now: Instant)`, `value(&self) -> Float`, `is_seeded(&self) -> Bool`, `reset(&mut self)` | Décroissance en temps réel : $\text{decay} = e^{-\Delta t / \tau}$, $S_t = S_{t-1} \cdot \text{decay} + x_t \cdot (1 - \text{decay})$. Calcule $e^{-x}$ en interne par réduction de plage et polynôme de Taylor de degré cinq (précis à ~1e-6 sur $[0, 20]$). |
| `RateMeter` | `new()`, `mark(&mut self, n: UInt64)`, `one_minute_rate(&self) -> Float`, `five_minute_rate(&self) -> Float`, `fifteen_minute_rate(&self) -> Float`, `count(&self) -> UInt64` | Événements/s à la Dropwizard sur des fenêtres de 1, 5 et 15 minutes avec une période de tic de 5 secondes. `count()` se met à jour immédiatement ; les accesseurs de débit renvoient `0.0` jusqu’à ce que le premier tic de 5 secondes s’écoule. |

```verum
mount core.metrics.ewma.{Ewma, TimeDecayingEwma, RateMeter};
mount core.time.duration.Duration;
mount core.time.instant.Instant;

fn sample_estimators(rtt_ms: Float) {
    let mut srtt = Ewma.new(0.125);  // RFC 6298 TCP SRTT
    srtt.update(rtt_ms);
    let _smoothed: Float = srtt.value();

    let mut latency_ema = TimeDecayingEwma.new(Duration.from_secs(30));
    latency_ema.update(rtt_ms, Instant.now());

    let mut meter = RateMeter.new();
    meter.mark(1_u64);
    let _total: UInt64 = meter.count();
    let _rate_1m: Float = meter.one_minute_rate();
}
```

## Performance et contrôle de la cardinalité des étiquettes {#performance-and-label-cardinality-control}

| Opération | Profil de coût | Comportement concurrent |
| --- | --- | --- |
| `Counter.inc()` / `add(v)` | Boucle CAS unique sur `AtomicF64` (`MemoryOrdering.Relaxed`) | Sans verrou ; réessaie uniquement lors d’écritures concurrentes |
| `Gauge.set(v)` | Écriture unique `AtomicU64` (`MemoryOrdering.Relaxed`) | Sans attente |
| `Histogram.observe(v)` | Balayage linéaire sur les bornes de compartiments + `AtomicU64` par compartiment + atomiques count/sum | Sans verrou ; aucun mutex lors de l’observation |
| `family.with(&labels)` | Balayage linéaire en `O(entries)` sur les séries | Acquiert le `Mutex` de la famille |
| `encode(&registry)` | Proportionnel au nombre total de séries dans les familles | Prend un instantané de la liste des familles et des séries avant formatage |

Chaque `MetricFamily` plafonne les séries stockées à `MAX_LABEL_CARDINALITY_PER_FAMILY` (`4096` ensembles d’étiquettes distincts). Une fois pleine, les séries existantes restent actives, tandis que la résolution d’un nouvel ensemble d’étiquettes renvoie un `Shared<Instrument>` non rattaché dont les incréments restent locaux à ce handle et sont omis des instantanés et de l’export — empêchant une croissance mémoire non bornée issue d’étiquettes contrôlées par le pair sans paniquer sur le chemin de requête.

## Statut {#status}

| Sous-module | Statut | Suite de conformité |
| --- | --- | --- |
| `core.metrics.ewma` | **stable** | [core-tests/metrics/ewma](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/ewma) |
| `core.metrics.instrument` | **partial** | [core-tests/metrics/instrument](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/instrument) |
| `core.metrics.prometheus` | **partial** | [core-tests/metrics/prometheus](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/prometheus) |
| `core.metrics.histogram` | **partial** | [core-tests/metrics/histogram](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/histogram) |
| `core.metrics.value` | **partial** | [core-tests/metrics/value](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/value) |
| `core.metrics.label` | **partial** | [core-tests/metrics/label](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/label) |
| `core.metrics.exporter` | **partial** | [core-tests/metrics/exporter](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/exporter) |
| `core.metrics.registry` | **partial** | [core-tests/metrics/registry](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/registry) |

## Voir aussi {#see-also}

- [`core.tracing`](./tracing.md) — segments de trace distribuée ; complémentaires aux métriques agrégées.
- [`core.sync`](./sync.md) — `AtomicU64`, `Mutex` et `MemoryOrdering` sous-tendant le chemin rapide atomique.
- [`core.time`](./time.md) — `Duration` et `Instant` utilisés par `shutdown(timeout)` des exportateurs et `core.metrics.ewma`.
