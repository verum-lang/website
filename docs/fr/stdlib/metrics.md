---
title: "core.metrics — instrumentation compatible Prometheus et OTel"
description: Primitives sans verrou Counter / UpDownCounter / Gauge / Histogram, un registre à cardinalité bornée, un encodeur au format texte Prometheus (0.0.4), un protocole d’exportateur enfichable et des compteurs EWMA de style Dropwizard.
status: regression-only
locale: "fr"
canonicalId: "stdlib/metrics"
canonicalSha256: "cda8a971219cc5e4"
slug: "/fr/docs/stdlib/metrics"
---

# `core.metrics` — registre de métriques {#core-metrics-metrics-registry}

Le registre regroupe les compteurs, jauges et histogrammes par nom de métrique
et valeurs d’étiquettes. L’encodeur Prometheus écrit leurs observations dans un
tampon texte. Les instruments scalaires utilisent des opérations atomiques. Les
observations d’histogramme mettent à jour chaque compartiment correspondant, la
somme et le décompte total.

## Organisation des modules {#module-layout}

| Sous-module | Rôle |
|-------------|------|
| `core.metrics` (mod) | Réexports plats de l’interface publique |
| `core.metrics.label` | `LabelSet`, `LabelValue` — liste ordonnée indexée par les étiquettes de la famille |
| `core.metrics.value` | `AtomicF64` — flottant IEEE-754 double précision via motif binaire `AtomicU64` |
| `core.metrics.instrument` | `Counter`, `UpDownCounter`, `Gauge` |
| `core.metrics.histogram` | `HistogramBuckets`, `Histogram`, `DEFAULT_BUCKETS` |
| `core.metrics.registry` | `Registry`, `MetricFamily`, `MetricKind`, types `*Config` |
| `core.metrics.exporter` | protocole `MetricsExporter`, `ExportResult` |
| `core.metrics.prometheus` | Encodeur format texte 0.0.4 (`encode`, `encode_into`) |
| `core.metrics.ewma` | `Ewma`, `TimeDecayingEwma`, `RateMeter` — estimateurs de taux lissés |

## Taxonomie des instruments {#instrument-taxonomy}

| Instrument | Sémantique | `# TYPE` Prometheus | Instrument OTel |
|------------|------------|---------------------|-----------------|
| `Counter` | Monotone ; `add(v)` avec `v < 0` déclenche une panique | `counter` | `Counter` |
| `UpDownCounter` | Bidirectionnel ; `add(±v)` | `gauge` | `UpDownCounter` |
| `Gauge` | `set(v)` arbitraire + `add(v)` | `gauge` | `ObservableGauge` |
| `Histogram` | Bornes de compartiments fixes + somme + décompte | `histogram` | `Histogram` |

Tous les instruments scalaires reposent sur `AtomicF64` (un `UInt64` dont le
motif binaire représente un double IEEE-754). Les compteurs de compartiments
d’histogramme utilisent des `AtomicU64` par compartiment ; la somme est un
`AtomicF64` et le décompte total est un `AtomicU64`. Toutes les opérations
atomiques utilisent `MemoryOrdering.Relaxed` — la sémantique de collecte tolère
un léger décalage de lecture.

## Enregistrement {#registration}

Utilisez un enregistrement de configuration pour déclarer chaque famille de
métriques. `labels` donne les noms d’étiquettes dans l’ordre. Appelez `with`
avec les valeurs dans le même ordre, ou `unlabeled()` pour une famille sans
étiquettes. Le descripteur possède une référence vers l’instrument partagé.
Appelez `get()` pour enregistrer une valeur.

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

Le texte produit est

```text
# HELP http_requests_total Completed requests
# TYPE http_requests_total counter
http_requests_total{method="GET"} 3
```

Résoudre à nouveau la même famille et les mêmes valeurs d’étiquettes renvoie le
même instrument. Conserver le descripteur résolu évite un parcours des entrées
de la famille à chaque observation.

## Compartiments d’histogramme {#histogram-buckets}

```verum
implement HistogramBuckets {
    public fn defaults() -> HistogramBuckets;                       // 11 bornes supérieures de 5 ms à 10 s
    public fn custom(bounds: &[Float]) -> HistogramBuckets;         // triées + dédupliquées à la construction
    public fn linear(start: Float, width: Float, count: Int) -> HistogramBuckets;
    public fn exponential(start: Float, factor: Float, count: Int) -> HistogramBuckets;
}
```

L’ensemble par défaut (`DEFAULT_BUCKETS`) est celui de Prometheus
`client_golang` : `[0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1.0, 2.5, 5.0, 10.0]`.
Chaque compartiment fini inclut toutes les observations inférieures ou égales à
sa borne supérieure. Le compartiment `+Inf` contient le décompte total des
observations.

| Recette de compartiments | Quand l’utiliser |
|--------------------------|------------------|
| `defaults()` | Latence HTTP/RPC, tout phénomène de « quelques ms à quelques secondes » |
| `exponential(start, factor, count)` | Grande plage dynamique (profondeur de file, tailles de fichiers) |
| `linear(start, width, count)` | Plage uniforme étroite (compartiments de taux d’erreur 0–100 %) |
| `custom(&bounds)` | Alignement sur les compartiments SLO (0.2 / 0.5 / 1.0 / … pour tableaux de bord P95/P99) |

## `Registry` + `MetricKind` {#registry-metrickind}

```verum
public type MetricKind is KCounter | KUpDownCounter | KGauge | KHistogram;

public type MetricSample is Scalar(Float) | Distribution(HistogramSnapshot);
public type MetricEntry is { public labels: LabelSet, public sample: MetricSample };
```

`Registry.snapshot()` renvoie un `List<Shared<MetricFamily>>`. Pour chaque
famille, `family.get().snapshot_entries()` lit les séries et renvoie un
`List<MetricEntry>` possédé. Chaque entrée conserve ses valeurs d’étiquettes
ordonnées et l’observation relevée lors de cette lecture. Des enregistrements
ultérieurs laissent la valeur de cette entrée inchangée. Chaque compteur
d’histogramme étant lu séparément, une observation concurrente peut chevaucher
la collecte.

## Format texte Prometheus {#prometheus-text-format}

```verum
mount core.metrics.{Registry, encode, encode_into};

fn append_scrape(registry: &Registry, body: &mut Text) {
    encode_into(registry, body);
}
```

`encode` renvoie le texte complet. `encode_into` l’ajoute au tampon fourni.
L’encodeur utilise chaque nom enregistré tel quel. Il échappe les barres
obliques inverses et les sauts de ligne dans le texte d’aide, ainsi que les
guillemets dans les valeurs d’étiquettes. Les caractères UTF-8 sont préservés.

Les histogrammes émettent une ligne cumulative pour chaque borne supérieure,
un compartiment `+Inf`, la somme et le décompte. Les compteurs bidirectionnels
utilisent le type Prometheus `gauge`.

## Protocole d’exportateur {#exporter-protocol}

```verum
public type ExportResult is Success | Failure(Text);

public type MetricsExporter is protocol {
    fn export(&self, registry: &Registry) -> ExportResult;
    fn shutdown(&self, timeout: Duration) -> ExportResult;
};
```

Le module `core.metrics.prometheus` fournit l’encodage texte. Une application
serveur peut placer ce texte dans une réponse HTTP. D’autres exportateurs
peuvent implémenter ce protocole pour leur transport.

## `core.metrics.ewma` — estimateurs de taux lissés {#core-metrics-ewma-smoothed-rate-estimators}

Trois primitives en couches pour les quantités « sensibles au passé récent »
nécessitant une mémoire constante plutôt qu’un histogramme complet. Utilisées
par les moyennes de charge Unix, l’estimateur SRTT de TCP (RFC 6298 α = 0.125),
le suivi du temps de réponse d’équilibreurs de charge et les moniteurs
d’amplification d’écriture du stockage.

### `Ewma` à α fixe {#fixed-α-ewma}

$$S_t = \\alpha \\cdot x_t + (1 - \\alpha) \\cdot S_{t-1}$$

```verum
mount core.metrics.ewma.{Ewma};

let mut srtt = Ewma.new(0.125);  // SRTT TCP selon RFC 6298
srtt.update(rtt_ms);
let smoothed = srtt.value();
```

Des préréglages s’alignent sur les moyennes de charge d’`uptime` Unix :
`Ewma.one_minute()`, `Ewma.five_minute()`, `Ewma.fifteen_minute()`. Le premier
`update` amorce sans mélange ; `is_seeded()` et `reset()` exposent l’état
pré-amorcé.

### `TimeDecayingEwma` (style Dropwizard) {#timedecayingewma-dropwizard-style}

Pour les observations arrivant à cadence non uniforme — le facteur de
décroissance tient compte du temps écoulé réel :

$$\\text{decay} = e^{-\\Delta t / \\tau}, \\quad S_t = S_{t-1} \\cdot \\text{decay} + x_t \\cdot (1 - \\text{decay})$$

Le module fournit sa propre approximation de `exp(-x)` (précision ~1e-6 pour
x ∈ [0, 20]) — sans dépendance envers un intrinsèque mathématique.

### `RateMeter` — taux Dropwizard sur 1/5/15 minutes {#ratemeter-dropwizard-1-5-15-minute-rate}

```verum
mount core.metrics.ewma.{RateMeter};

let mut meter = RateMeter.new();
meter.mark(1_u64);
let one_min: Float = meter.one_minute_rate();
let five_min: Float = meter.five_minute_rate();
let fifteen_min: Float = meter.fifteen_minute_rate();
let total: UInt64 = meter.count();
```

Événements par seconde sur trois fenêtres — le format familier que tout tableau
de bord Prometheus / Grafana / Datadog affiche directement.

## Notes de performance {#performance-notes}

| Opération | Coût (sans contention) | Sous contention |
|-----------|------------------------|-----------------|
| `Counter.inc()` | ~5 ns (une seule addition atomique) | ~40 ns |
| `Gauge.set(v)` | ~5 ns | ~40 ns |
| `Histogram.observe(v)` | ~60 ns (11 compartiments par défaut, parcours linéaire + 2 atomiques) | ~150 ns |
| `family.with(&labels)` | Parcours linéaire O(entries) | identique |
| `prometheus.encode(&registry)` | proportionnel au nombre total de paires (famille × jeu d’étiquettes) | s.o. — instantané |

Le parcours linéaire volontaire lors de la recherche d’étiquettes est ~3× plus
rapide que le hachage pour une famille typique de ≤ 50 entrées ; au-delà, le
coût s’inverse et l’appelant doit revoir le schéma d’étiquettes. Une forte
cardinalité est presque toujours un défaut de conception, pas un défaut du
registre.

## Contrôle de la cardinalité des étiquettes {#label-cardinality-control}

Une famille conserve jusqu’à 4096 jeux d’étiquettes distincts. Une fois la
table pleine, une série existante reste disponible. Résoudre un nouveau jeu
renvoie un instrument dont les valeurs sont locales au descripteur et omises de
l’exportation. Choisissez des étiquettes dotées d’un ensemble borné de valeurs
lorsqu’une série doit rester visible.

## Voir aussi {#see-also}

- [`stdlib/tracing`](/fr/docs/stdlib/tracing) — intervalles de trace distribuée ;
  complémentaire des métriques (par événement vs par agrégat).
- [`stdlib/sync`](/fr/docs/stdlib/sync) — `AtomicU64` / `AtomicF64` utilisés
  par le chemin rapide atomique.
- [`stdlib/time`](/fr/docs/stdlib/time) — `Duration` utilisé par
  `shutdown(timeout)` de l’exportateur et par `RateMeter`.
