---
title: "core.metrics — instrumentation compatible Prometheus et OTel"
description: "Primitives sans verrou Counter / UpDownCounter / Gauge / Histogram, registre à cardinalité bornée, encodeur texte Prometheus (0.0.4), protocole d'exportateur enfichable et compteurs EWMA de style Dropwizard."
status: regression-only
locale: "fr"
canonicalId: "stdlib/metrics"
canonicalSha256: "4e6fbc4e795daab6"
slug: "/fr/docs/stdlib/metrics"
---

# `core.metrics` — registre de métriques {#core-metrics-metrics-registry}

Le registre regroupe les compteurs, jauges et histogrammes par nom de métrique et valeurs de labels. L’encodeur Prometheus écrit leurs observations dans un tampon texte. Les instruments scalaires utilisent des opérations atomiques. Les observations d’histogramme mettent à jour chaque compartiment cumulatif correspondant, la somme et le nombre total.

## Organisation des modules {#module-layout}

| Sous-module | Rôle |
|-------------|------|
| `core.metrics` (mod) | Réexportations à plat de la surface publique principale |
| `core.metrics.label` | `LabelSet`, `LabelValue` — liste ordonnée indexée par les labels de la famille |
| `core.metrics.value` | `AtomicF64` — flottant IEEE-754 double via le motif binaire d’un `AtomicU64` |
| `core.metrics.instrument` | `Counter`, `UpDownCounter`, `Gauge` |
| `core.metrics.histogram` | `HistogramBuckets`, `Histogram`, `HistogramSnapshot`, `DEFAULT_BUCKETS` |
| `core.metrics.registry` | `Registry`, `MetricFamily`, `MetricKind`, `MetricSample`, `MetricEntry`, `*Config`, `*Handle`, `MAX_LABEL_CARDINALITY_PER_FAMILY` |
| `core.metrics.exporter` | Protocole `MetricsExporter`, `ExportResult` |
| `core.metrics.prometheus` | Encodeur au format texte 0.0.4 (`encode`, `encode_into`) |
| `core.metrics.ewma` | `Ewma`, `TimeDecayingEwma`, `RateMeter`, `LOAD_AVG_1/5/15` — estimateurs lissés de débit |

## Taxonomie des instruments {#instrument-taxonomy}

| Instrument | Sémantique | `# TYPE` Prometheus | Instrument OTel |
|------------|------------|---------------------|-----------------|
| `Counter` | Monotone ; `inc()`, `add(v)` (panique si `v < 0.0` ; ignore `NaN`/infini), `value()` | `counter` | `Counter` |
| `UpDownCounter` | Bidirectionnel ; `add(v)`, `sub(v)`, `inc()`, `dec()`, `value()` (ignore `NaN`/infini) | `gauge` | `UpDownCounter` |
| `Gauge` | `set(v)`, `add(v)`, `sub(v)`, `inc()`, `dec()`, `value()` arbitraires (ignore `NaN`/infini) | `gauge` | `ObservableGauge` |
| `Histogram` | Bornes de compartiments cumulatives fixes + somme + total ; `observe(v)`, `snapshot()` | `histogram` | `Histogram` |

Tous les instruments scalaires s’appuient sur `AtomicF64` (enveloppant un `AtomicU64` dont le motif binaire représente un double IEEE-754). Les compteurs de compartiments d’histogramme utilisent un `AtomicU64` par compartiment ; la somme est un `AtomicF64` et le nombre total un `AtomicU64`. Toutes les opérations atomiques utilisent `MemoryOrdering.Relaxed` — la sémantique de collecte (scrape) tolère un léger décalage de lecture.

## Enregistrement {#registration}

Utilisez un enregistrement de configuration (`CounterConfig`, `UpDownCounterConfig`, `GaugeConfig` ou `HistogramConfig`) pour enregistrer chaque famille de métriques. `labels` donne les noms des labels dans l’ordre. Réenregistrer un nom existant avec le même `MetricKind` renvoie la famille existante ; le faire avec un type différent provoque une panique. Appelez `with` avec des valeurs de labels dans le même ordre, ou `unlabeled()` pour une famille sans labels. Le `Shared<Instrument>` renvoyé détient une référence vers l’instrument partagé ; appelez `get()` pour enregistrer une valeur.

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
```

Le texte produit est :

```text
# HELP http_requests_total Completed requests
# TYPE http_requests_total counter
http_requests_total{method="GET"} 3
```

Résoudre à nouveau la même famille et les mêmes valeurs de labels renvoie le même instrument. Conserver le descripteur résolu évite de parcourir les entrées de la famille à chaque observation.

`LabelSet` fournit également `LabelSet.new()`, `LabelSet.from_slice(&[&Text])`, `LabelSet.from_list(List<LabelValue>)`, `push`, `values`, `len`, `is_empty`, `equals` et `clone`.

## Compartiments d’histogramme {#histogram-buckets}

```text
HistogramBuckets.defaults() -> HistogramBuckets                   // 11 bornes supérieures de 5 ms à 10 s
HistogramBuckets.custom(bounds: &[Float]) -> HistogramBuckets     // triées et dédupliquées à la construction
HistogramBuckets.linear(start: Float, width: Float, count: Int) -> HistogramBuckets
HistogramBuckets.exponential(start: Float, factor: Float, count: Int) -> HistogramBuckets
HistogramBuckets.bounds(&self) -> &List<Float>
HistogramBuckets.len(&self) -> Int
HistogramBuckets.clone(&self) -> HistogramBuckets
```

L’ensemble par défaut (`DEFAULT_BUCKETS`) correspond à celui de `client_golang` de Prometheus : `[0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1.0, 2.5, 5.0, 10.0]`. Chaque compartiment fini inclut toutes les observations inférieures ou égales à sa borne supérieure. Le compartiment `+Inf` contient le nombre total d’observations.

| Recette de compartiments | Cas d’usage |
|--------------------------|-------------|
| `defaults()` | Latence HTTP/RPC, tout phénomène allant de quelques millisecondes à quelques secondes |
| `exponential(start, factor, count)` | Grande plage dynamique (profondeur de file, tailles de fichiers) |
| `linear(start, width, count)` | Plage uniforme étroite (taux d’erreur 0–100 %) |
| `custom(&bounds)` | Alignement sur des seuils SLO (0.2 / 0.5 / 1.0 / … pour les tableaux de bord P95/P99) |

## `Registry` + `MetricKind` {#registry-metrickind}

```verum
public type MetricKind is KCounter | KUpDownCounter | KGauge | KHistogram;

public type MetricSample is Scalar(Float) | Distribution(HistogramSnapshot);
public type MetricEntry is { public labels: LabelSet, public sample: MetricSample };
```

`Registry.snapshot()` renvoie un `List<Shared<MetricFamily>>`. Pour chaque famille, `family.get().snapshot_entries()` lit les séries et renvoie un `List<MetricEntry>` possédé. Chaque entrée conserve ses valeurs de labels ordonnées et l’observation capturée lors de cette lecture. Les enregistrements ultérieurs ne modifient pas cette entrée. Chaque compteur d’histogramme est lu séparément, si bien qu’une observation concurrente peut chevaucher la collecte.

## Format texte Prometheus {#prometheus-text-format}

```verum
mount core.metrics.{Registry, encode, encode_into};

fn append_scrape(registry: &Registry, body: &mut Text) {
    encode_into(registry, body);
}
```

`encode` renvoie le texte complet. `encode_into` l’ajoute au tampon fourni. L’encodeur utilise chaque nom enregistré tel quel. Il échappe les barres obliques inverses et les sauts de ligne dans le texte d’aide, ainsi que les guillemets dans les valeurs de labels. Les caractères UTF-8 sont préservés.

Les histogrammes émettent une ligne cumulative `_bucket` pour chaque borne supérieure, un compartiment `+Inf`, `_sum` et `_count`. Les compteurs bidirectionnels (`UpDownCounter`) utilisent le type Prometheus `gauge`.

## Protocole d’exportateur {#exporter-protocol}

```verum
public type ExportResult is Success | Failure(Text);

public type MetricsExporter is protocol {
    fn export(&self, registry: &Registry) -> ExportResult;
    fn shutdown(&self, timeout: Duration) -> ExportResult;
};
```

Le module `core.metrics.prometheus` fournit l’encodage texte. Une application serveur peut placer ce texte dans une réponse HTTP. D’autres exportateurs peuvent implémenter ce protocole pour leur propre transport.

## `core.metrics.ewma` — estimateurs lissés de débit {#core-metrics-ewma-smoothed-rate-estimators}

Trois primitives superposées pour les grandeurs privilégiant les mesures récentes qui requièrent une mémoire constante plutôt qu’un histogramme complet. Utilisées pour les moyennes de charge Unix, l’estimateur TCP SRTT (RFC 6298 α = 0.125), le suivi du temps de réponse dans les répartiteurs de charge et la surveillance de l’amplification d’écriture du stockage.

### `Ewma` à α fixe {#fixed-α-ewma}

$$S_t = \alpha \cdot x_t + (1 - \alpha) \cdot S_{t-1}$$

```verum
mount core.metrics.ewma.{Ewma};

let mut srtt = Ewma.new(0.125);  // TCP SRTT per RFC 6298
srtt.update(rtt_ms);
let smoothed = srtt.value();
```

`Ewma.new(alpha)` ramène `alpha <= 0.0` à `0.001` et `alpha > 1.0` à `1.0`. Les préréglages s’alignent sur les moyennes de charge Unix `uptime` via `LOAD_AVG_1` (`0.9200`), `LOAD_AVG_5` (`0.9835`) et `LOAD_AVG_15` (`0.9945`) : `Ewma.one_minute()`, `Ewma.five_minute()` et `Ewma.fifteen_minute()`. Le premier appel à `update` initialise sans lissage ; `is_seeded()` et `reset()` exposent et réinitialisent cet état initial.

### `TimeDecayingEwma` (style Dropwizard) {#timedecayingewma-dropwizard-style}

Pour des observations arrivant à cadence non uniforme, le facteur de décroissance tient compte du temps réellement écoulé entre les horodatages `Instant` passés à `update(x, now)` :

$$\text{decay} = e^{-\Delta t / \tau}, \quad S_t = S_{t-1} \cdot \text{decay} + x_t \cdot (1 - \text{decay})$$

Construisez-le avec `TimeDecayingEwma.new(tau: Duration)` ou `TimeDecayingEwma.one_minute()`. Le module calcule `exp(-x)` en interne par réduction d’intervalle et polynôme de Taylor de degré 5 (précision ~1e-6 pour $x \in [0, 20]$) sans dépendre d’un intrinsèque mathématique externe.

### `RateMeter` — débit 1/5/15 minutes (Dropwizard) {#ratemeter-dropwizard-1-5-15-minute-rate}

```verum
mount core.metrics.ewma.{RateMeter};

let mut meter = RateMeter.new();
meter.mark(1_u64);
let one_min: Float = meter.one_minute_rate();
let five_min: Float = meter.five_minute_rate();
let fifteen_min: Float = meter.fifteen_minute_rate();
let total: UInt64 = meter.count();
```

`RateMeter` suit le nombre d’événements par seconde sur des fenêtres de 1, 5 et 15 minutes avec une période de tick par défaut de 5 secondes. `mark(n)` met à jour `count()` immédiatement et déclenche un tick de fenêtre une fois la période écoulée ; avant la fin du premier tick, les trois accesseurs de débit renvoient `0.0`.

## Notes de performance {#performance-notes}

| Opération | Profil de coût | Comportement concurrent |
|-----------|----------------|-------------------------|
| `Counter.inc()` / `add(v)` | Boucle CAS unique sur `AtomicF64` (`MemoryOrdering.Relaxed`) | Sans verrou ; réessaie uniquement en cas de mise à jour concurrente |
| `Gauge.set(v)` | Écriture atomique unique `AtomicU64` (`MemoryOrdering.Relaxed`) | Sans attente (wait-free) |
| `Histogram.observe(v)` | Parcours linéaire des bornes + addition `AtomicU64` par compartiment correspondant + atomiques de compte et de somme | Sans verrou ; aucun mutex sur le chemin d’observation |
| `family.with(&labels)` | Parcours linéaire `O(entries)` sur les séries | Acquiert le `Mutex` de la famille |
| `encode(&registry)` | Proportionnel au nombre total d’entrées `(family × label-set)` | Capture un instantané de la liste des familles et des entrées avant le formatage |

Le parcours linéaire délibéré lors de la recherche de labels évite le surcoût du hachage pour les familles de métriques typiques à faible cardinalité (quelques dizaines d’ensembles de labels). Mettez en cache le descripteur `Shared<Instrument>` résolu sur les chemins chauds au lieu d’appeler `with` à chaque événement, et maintenez la cardinalité des labels bornée.

## Contrôle de cardinalité des labels {#label-cardinality-control}

Chaque famille applique `MAX_LABEL_CARDINALITY_PER_FAMILY` (4096 ensembles de labels distincts). Une fois la table pleine, les séries existantes restent accessibles. Résoudre un nouvel ensemble de labels renvoie un instrument détaché dont les valeurs restent locales au descripteur et sont omises de l’export. Choisissez des labels à ensemble de valeurs borné chaque fois qu’une série doit rester visible.

## Voir aussi {#see-also}

- [`stdlib/tracing`](/fr/docs/stdlib/tracing) — spans de traçage distribué ; complémentaires aux métriques (par événement contre agrégé).
- [`stdlib/sync`](/fr/docs/stdlib/sync) — `AtomicU64` et `MemoryOrdering` utilisés par le chemin atomique rapide.
- [`stdlib/time`](/fr/docs/stdlib/time) — `Duration` et `Instant` utilisés par `shutdown(timeout)` de l’exportateur et par `core.metrics.ewma`.
