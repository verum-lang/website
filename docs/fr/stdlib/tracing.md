---
title: "core.tracing — traçage distribué (compatible OpenTelemetry)"
description: "Identifiants, contextes de span, spans, échantillonneurs, processeurs, exportateurs et propagation W3C Trace Context — le substrat sur lequel s’instrumentent les frameworks et pilotes Verum."
status: partial
locale: "fr"
canonicalId: "stdlib/tracing"
canonicalSha256: "61f5cf63ba14e1a5"
slug: "/fr/docs/stdlib/tracing"
---

# `core.tracing` — traçage distribué {#core-tracing-distributed-tracing}

Primitives de traçage compatibles OpenTelemetry. `core.tracing` fournit des
identifiants, des contextes de span, des spans, des échantillonneurs, des
processeurs, des exportateurs et le format filaire W3C Trace Context. Il est
conçu comme le substrat de traçage unique de la plateforme : les middlewares
serveur (Weft), les pilotes de bases de données et les couches RPC sont censés
s’instrumenter sur cette surface afin que les spans de chaque couche s’assemblent
en une trace unique.

Le module suit la séparation OpenTelemetry entre une **API** (les types que
manipule le code d’instrumentation : `Span`, `SpanContext`, attributs) et un
**SDK** (le pipeline configurable : échantillonneur → processeur → exportateur,
câblé via un `TracerProvider`).

Les étapes du pipeline sont sélectionnées via des **types sommes poignées**
(*handle enums*) — `SamplerHandle`, `ProcessorHandle`, `ExporterHandle`,
`IdGeneratorHandle`, `TracerHandle` — des types à variantes fermées couvrant
chaque implémentation intégrée, chacune dotée d’une variante `…Custom` qui porte
une implémentation utilisateur du protocole public correspondant (`Sampler`,
`SpanProcessor`, `SpanExporter`, `IdGenerator`). Les poignées effectuent une
distribution statique ; les variantes `…Custom` constituent la couture de
compatibilité ascendante pour la distribution sur objets de protocole (voir
[Limitations actuelles](#current-limitations)).

## Alignement sur les spécifications {#spec-alignment}

| Spécification | Périmètre |
|---|---|
| [OTel Trace API](https://opentelemetry.io/docs/specs/otel/trace/api/) | API `Span`, `SpanKind`, statut, attributs, événements, liens |
| [OTel Trace SDK](https://opentelemetry.io/docs/specs/otel/trace/sdk/) | Pipeline échantillonneur / processeur / exportateur |
| [W3C Trace Context](https://www.w3.org/TR/trace-context/) | Encodage des en-têtes HTTP `traceparent` / `tracestate` |
| [OTel Resource](https://opentelemetry.io/docs/specs/otel/resource/sdk/) | Attributs à l’échelle du processus (`service.name`, `service.version`) |

## Organisation des modules {#module-layout}

| Sous-module | Surface publique |
|---|---|
| `core.tracing.id` | `TraceId`, `SpanId`, `generate_trace_id`, `generate_span_id`, protocole `IdGenerator`, `DefaultIdGenerator`, `IdGeneratorHandle`, `default_id_generator`, `custom_id_generator` |
| `core.tracing.context` | `SpanContext`, `TraceFlags`, `TraceState` |
| `core.tracing.attribute` | `AttributeValue`, `AttributeKind`, `AttributeSet`, `ATTRIBUTE_COUNT_LIMIT` |
| `core.tracing.resource` | `Resource` — attributs à l’échelle du processus |
| `core.tracing.data` | Couche de données figée : `SpanKind`, `SpanStatus`, `SpanStatusCode`, `SpanEvent`, `SpanLink`, `SpanData`, `TraceExportResult`, `ExportError`, `ExportErrorKind` |
| `core.tracing.sampler` | Protocole `Sampler`, `SamplingDecision`, `SamplingResult`, `SamplerHandle`, `AlwaysOn`, `AlwaysOff`, `TraceIdRatio`, `ParentBased`, fonctions fabriques |
| `core.tracing.exporter` | Protocole `SpanExporter`, `ExporterHandle`, `NoopExporter`, `StdoutExporter`, `InMemoryExporter` |
| `core.tracing.processor` | Protocole `SpanProcessor`, `ProcessorHandle`, `SimpleProcessor`, `BatchProcessor`, `BatchConfig`, `CompositeProcessor` |
| `core.tracing.span` | `Span` (la poignée active), `SpanInner`, `SPAN_EVENT_LIMIT`, `SPAN_LINK_LIMIT` |
| `core.tracing.tracer` | Protocole `Tracer`, `TracerHandle`, `SdkTracer`, `NoopTracer`, `TracerProvider`, `TracerProviderBuilder`, `get_tracer`, `set_global_tracer_provider`, `global_tracer_provider` |
| `core.tracing.propagation` | Protocole `TextMapPropagator`, `W3CTraceContext`, `inject_traceparent`, `extract_traceparent` |

L’espace de noms plat `core.tracing.*` réexporte toute cette surface ; les
chemins de sous-modules ci-dessus constituent la forme canonique utilisée sur cette
page.

## Pipeline {#pipeline}

```mermaid
flowchart LR
    I[Instrumentation] -->|start_span| T[TracerHandle]
    T -->|should_sample| S[SamplerHandle]
    S -->|SamplingDecision| T
    T -->|on_start| P[ProcessorHandle]
    Sp[Span.end] -->|on_end SpanData| P
    P -->|export batch| E[ExporterHandle]
    E --> Back[(Backend)]
```

Le SDK sépare la *décision* (échantillonneur), le *cycle de vie* (processeur) et
l’*expédition* (exportateur) afin que chacun puisse être remplacé indépendamment.
Un `TracerProvider` possède un échantillonneur, une liste de processeurs (répartis
via un composite lorsqu’il y en a plus d’un), un générateur d’identifiants et une
`Resource` ; chaque traceur qu’il délivre les partage. `Span.end()` fige le span
en un `SpanData` et le remet au processeur attaché — terminer un span est ce qui
le rend exportable ; abandonner un span sans appeler `end()` le perd, par
conception.

## Configuration {#setup}

```verum
mount core.tracing.tracer.{TracerProvider, set_global_tracer_provider, global_tracer_provider, get_tracer};
mount core.tracing.resource.{Resource};
mount core.tracing.sampler.{always_on, parent_based};
mount core.tracing.processor.{ProcessorHandle};
mount core.tracing.exporter.{ExporterHandle};
let service_name = "weft-edge".to_text();
let scope_name = "edge.handler".to_text();
let version = "1.0".to_text();
set_global_tracer_provider(
    TracerProvider.builder()
        .with_resource(Resource.service(&service_name, &version))
        .with_sampler(parent_based(always_on()))
        .with_processor(ProcessorHandle.simple(ExporterHandle.stdout()))
        .build()
);

let tracer = get_tracer(&scope_name, &version);

```

Installez un fournisseur une fois au démarrage et résolvez un traceur pour chaque
composant. Lors d’un arrêt ordonné, passez un délai d’expiration à
`global_tracer_provider().shutdown(timeout)`. Le registre global détient une
poignée partagée vers le fournisseur installé. Des appels répétés à
`global_tracer_provider()` renvoient des poignées vers le même fournisseur. Chaque
appel à `get_tracer(name, version)` crée un traceur pour cette portée et cette
version, en utilisant le fournisseur sélectionné sous le mutex.

* Installer un remplaçant laisse le fournisseur précédent et ses traceurs
  utilisables pour les appelants qui les détiennent encore. Pour vider les spans
  en tampon, appelez `shutdown` sur le fournisseur précédent.
* Avant toute installation, `global_tracer_provider()` renvoie un fournisseur
  sans opération (*no-op*) tout neuf. Un fournisseur doté d’une liste de
  processeurs vide crée des traceurs sans opération qui propagent les contextes
  parents. Un processeur configuré sélectionne un traceur SDK.
* `ProcessorHandle.batch(...)` lance son travailleur avec `spawn_detached`, si
  bien que l’export par lots nécessite l’environnement d’exécution asynchrone.
  `ProcessorHandle.simple(...)` est entièrement synchrone.

## Identifiants {#identifiers}

| Type | Octets | Chiffres hex | Sentinelle invalide |
|---|---|---|---|
| `TraceId` | 16 | 32 | tout-à-zéro |
| `SpanId` | 8 | 16 | tout-à-zéro |

Les deux identifiants sont de simples tableaux d’octets de taille fixe
(`bytes: [UInt8; 16]` / `[UInt8; 8]`), construits avec `from_bytes`, inspectés
avec `as_bytes()`, vérifiés avec `is_invalid()`, et comparés grâce aux
implémentations des protocoles `Eq` / `Hash` / `Display` (`Display` affiche
l’hexadécimal minuscule canonique).

Codec hexadécimal :

* `to_hex()` produit la forme minuscule canonique (32 / 16 caractères) utilisée
  par l’en-tête `traceparent`.
* `from_hex(&[Byte]) -> Maybe<TraceId | SpanId>` accepte les chiffres majuscules
  ou minuscules et renvoie `Maybe.None` en cas de mauvaise longueur ou d’octet
  non hexadécimal.

Génération — `generate_trace_id()` / `generate_span_id()` :

* Les identifiants tirent des mots de 64 bits depuis l’intrinsèque CSPRNG de la
  plateforme — la même source que celle utilisée par les UUID RFC 9562 — si bien
  qu’ils sont véritablement aléatoires, satisfont l’exigence d’aléa de W3C Trace
  Context Level 2 et se répartissent uniformément sur les bits de poids faible
  sur lesquels s’appuie `TraceIdRatio`.
* Malgré cela, ne traitez jamais un identifiant de trace ou de span comme un
  jeton de sécurité. Les déploiements nécessitant un autre schéma (formats X-Ray,
  flux de test amorcés) installent un générateur personnalisé :

```verum
public type IdGenerator is protocol {
    fn new_trace_id(&self) -> TraceId;
    fn new_span_id(&self) -> SpanId;
    fn description(&self) -> Text;
};
```

`IdGeneratorHandle` sélectionne la source : `default_id_generator()` (le flux
SplitMix64) ou
`custom_id_generator(Shared.new(MyGen {}) as Shared<dyn IdGenerator>)` (voir la
note sur les étapes personnalisées dans
[Limitations actuelles](#current-limitations)).

## `SpanContext`, `TraceFlags`, `TraceState` {#spancontext-traceflags-tracestate}

`SpanContext` est l’identité propagable d’un span :

```verum
public type SpanContext is {
    trace_id: TraceId,
    span_id: SpanId,
    flags: TraceFlags,
    trace_state: TraceState,
    is_remote: Bool,
};
```

* `SpanContext.invalid()` — la sentinelle « aucun parent » (identifiants tout à zéro).
* `is_valid()` — vrai ssi les deux identifiants sont non nuls.
* `is_remote()` — vrai lorsque le contexte a été extrait d’en-têtes entrants
  plutôt que créé dans le processus.
* `is_sampled()` — raccourci pour `flags.is_sampled()`.
* `clone()` copie les identifiants et les drapeaux, et copie en profondeur les
  entrées de `trace_state` (peu coûteux dans le cas courant où il est vide).

`TraceFlags` encapsule l’unique octet de drapeaux W3C : le bit 0 est
*sampled*, les bits 1–7 sont réservés. `with_sampled(Bool)` renvoie une copie
mise à jour ; `to_byte()` alimente l’encodeur d’en-tête.

`TraceState` est la liste de fournisseurs W3C §3.3 — des membres ordonnés
`clé=valeur` avec les limites de la spécification appliquées au moment de la
mutation :

| Limite | Valeur |
|---|---|
| `TRACESTATE_MAX_MEMBERS` | 32 |
| `TRACESTATE_MAX_KEY_LEN` | 256 |
| `TRACESTATE_MAX_VALUE_LEN` | 256 |

`TraceState` suit un style immuable : `with(key, value)` renvoie un nouvel état
avec le membre **placé en tête** (le dernier modificateur vient en premier,
conformément au W3C), remplaçant tout membre précédent de même clé. Des clés ou
valeurs trop grandes, ou une liste pleine, laissent l’état inchangé. `get(&key)`
renvoie la première correspondance.

## Attributs {#attributes}

`AttributeValue` couvre les formes de valeurs OpenTelemetry — quatre scalaires
plus quatre tableaux homogènes :

```verum
public type AttributeValue is
    | Text(Text)
    | Bool(Bool)
    | Int(Int)
    | Float(Float)
    | TextArray(List<Text>)
    | BoolArray(List<Bool>)
    | IntArray(List<Int>)
    | FloatArray(List<Float>);
```

`kind()` renvoie l’étiquette `AttributeKind` correspondante (`KText`, `KBool`,
…) pour les exportateurs qui distribuent selon la forme sans déstructurer.
`AttributeValue` et `AttributeSet` implémentent `Eq` (sensible à l’ordre pour
l’ensemble — l’ordre d’insertion fait partie de son contrat).

`AttributeSet` est une collection clé/valeur ordonnée par insertion :

* `set(key, value) -> Bool` remplace sur place si la clé existe, et ajoute en
  fin sinon. Il renvoie `false` — et **abandonne silencieusement** l’insertion —
  une fois que `ATTRIBUTE_COUNT_LIMIT` (128) entrées sont atteintes : le traçage
  ne fait jamais échouer une requête parce que l’instrumentation a mal
  dimensionné un ensemble d’attributs. L’indicateur est destiné aux appelants
  qui suivent les compteurs d’abandons.
* `get(&key)` est un balayage linéaire à la première correspondance — l’échelle
  visée est le budget d’attributs par span d’OTel, et non une table de
  correspondance générique.
* `entries()` expose les paires ordonnées `(Text, AttributeValue)` pour les
  exportateurs.

## `Resource` {#resource}

Une `Resource` identifie l’entité produisant la télémétrie et est attachée
(partagée, non copiée) à chaque span démarré par les traceurs du fournisseur.

```verum
let res = Resource.service(&"checkout".into(), &"2.3".into())
    .with_attribute("deployment.environment".into(), AttributeValue.Text("prod".into()))
    .with_schema_url("https://opentelemetry.io/schemas/1.21.0".into());
```

* `Resource.service(name, version)` — la paire usuelle
  `service.name` + `service.version`.
* `Resource.empty()`, `Resource.from_attributes(set)` — formes explicites.
* `merge(&other)` — renvoie une ressource fusionnée où les attributs de `other`
  l’emportent en cas de conflit de clé et où `schema_url` de `other` prend le
  dessus lorsqu’il est présent (selon la règle de fusion du SDK OTel).
* `Eq` compare les ensembles d’attributs par valeur (clés ET valeurs, dans
  l’ordre d’insertion) ainsi que `schema_url`.

## Spans {#spans}

### `SpanKind` {#spankind}

```verum
public type SpanKind is
    | KindInternal   // par défaut — aucun rôle spécifique
    | KindClient     // requête sortante
    | KindServer     // requête entrante
    | KindProducer   // émettre un message pour une livraison asynchrone
    | KindConsumer;  // recevoir un message d'une livraison asynchrone
```

### `SpanStatus` / `SpanStatusCode` {#spanstatus-spanstatuscode}

```verum
public type SpanStatusCode is Unset | Ok | Error;

public type SpanStatus is {
    code: SpanStatusCode,
    description: Maybe<Text>,
};
```

Constructeurs : `SpanStatus.unset()`, `SpanStatus.ok()`,
`SpanStatus.error(description)`. Laissez `Unset` à moins que l’issue ne soit
définitivement connue — sinon les backends déduisent le statut à partir de la
sémantique du protocole. `set_status` applique le treillis de transition OTel :

| Actuel | `Ok` demandé | `Error` demandé |
|---|---|---|
| `Unset` | appliqué | appliqué |
| `Ok` | ignoré | appliqué |
| `Error` | ignoré | ignoré (final) |

### Démarrer un span {#starting-a-span}

`start_span` prend l’ensemble complet des arguments — nom, genre, attributs
initiaux, liens et un contexte parent explicite. Il n’y a aucun paramètre par
défaut ; passez explicitement des valeurs vides :

```verum
mount core.tracing.data.{SpanKind, SpanStatus, SpanLink};
mount core.tracing.attribute.{AttributeSet, AttributeValue};
mount core.tracing.context.{SpanContext};

let parent = SpanContext.invalid();   // ou extrait des en-têtes entrants
let mut attrs = AttributeSet.new();
let _ = attrs.set("http.method".into(), AttributeValue.Text("GET".into()));
let links: List<SpanLink> = List.new();

let span = tracer.start_span(
    &"handle_request".into(),
    SpanKind.KindServer,
    attrs,
    links,
    &parent,
);
```

Pour un span enregistreur, le traceur SDK :

1. hérite du `TraceId` du parent lorsque le parent est valide, et en génère un
   nouveau sinon ;
2. génère un nouveau `SpanId` ;
3. consulte l’échantillonneur ;
4. positionne le drapeau *sampled* ssi la décision était `RecordAndSample` et
   adopte le `TraceState` renvoyé par l’échantillonneur ;
5. sur `Drop`, renvoie un **span non enregistreur qui porte toujours le contexte
   valide** — la continuité de `traceparent` survit aux sauts non échantillonnés ;
6. enregistre `parent_span_id` lorsque le parent est valide ;
7. capture à la fois l’instant de départ monotone et l’heure réelle de départ
   (l’ancre d’export) ;
8. appose la `Resource` partagée et la portée/version d’instrumentation du
   traceur ;
9. invoque `on_start(&context, parent)` sur les processeurs du fournisseur.

### Modifier un span actif {#mutating-a-live-span}

```verum
span.set_attribute("http.status_code".into(), AttributeValue.Int(200));
span.add_event_now("request.validated".into());
span.add_event("cache.miss".into(), event_attrs);   // avec attributs
span.add_link(SpanLink.new(other_ctx, AttributeSet.new()));
span.update_name("handle_request GET /orders".into());
span.record_exception(&"TimeoutError".into(), &"upstream timed out".into());
span.set_status(SpanStatus.ok());
```

Sémantique de concurrence et de cycle de vie :

* `Span.clone()` renvoie une autre poignée vers le même enregistrement. Chaque
  poignée porte le contexte immuable pour la propagation. Formater un span
  enregistreur verrouille brièvement son état pour lire le nom courant.
* Chaque poignée observe les renommages et l’achèvement. Terminer un span scelle
  les données sous son verrou. Les tentatives ultérieures d’enregistrement
  d’attributs, de noms et d’événements sont sans effet.
* `is_recording()` est sans verrou.
* Plafonds par span : `SPAN_EVENT_LIMIT` = 128 événements,
  `SPAN_LINK_LIMIT` = 128 liens, plafond d’attributs issu de
  `ATTRIBUTE_COUNT_LIMIT`. Les ajouts dépassant le plafond sont silencieusement
  abandonnés.
* `record_exception(type, message)` émet un événement `"exception"` avec les
  attributs `exception.type` et `exception.message`.
* `span.context()` renvoie une copie du `SpanContext` à tout moment de la vie
  du span, sans verrouillage.

### Terminer un span {#ending-a-span}

```verum
span.end();                    // fige maintenant + remet au processeur
span.end_at(explicit_instant); // rejeu / tests
```

`end()` enregistre l’instant courant. `end_at(instant)` utilise l’instant
fourni. Le premier appel depuis n’importe quelle poignée scelle le span et libère
son verrou avant de transmettre le `SpanData` immuable au processeur. Les appels
suivants rendent la main immédiatement, y compris via un clone. Le nom final
reste disponible pour le formatage.

`SpanData` est la forme exportée : nom, contexte, `parent_span_id`, genre,
instants de début/fin monotones (`duration()` en est dérivé), ancres d’heure
réelle `start_system_time()` / `end_system_time()`, attributs, événements,
liens, statut final, la `Resource` partagée et la portée/version
d’instrumentation. Les processeurs et exportateurs consomment uniquement
`SpanData`.

## Échantillonneurs {#samplers}

L’échantillonnage en tête décide au moment de `start_span` si le span est
enregistré et s’il est exporté.

```verum
public type SamplingDecision is
    | Drop             // non enregistré, non exporté (le contexte se propage tout de même)
    | RecordOnly       // enregistré pour inspection locale, jamais exporté
    | RecordAndSample; // enregistré ET exporté (positionne le drapeau sampled)

public type SamplingResult is {
    decision: SamplingDecision,
    trace_state: TraceState,   // adopté par le contexte du nouveau span
};
```

`SamplerHandle` sélectionne l’échantillonneur ; des fonctions fabriques
construisent les échantillonneurs standard :

```verum
mount core.tracing.sampler.{always_on, always_off, trace_id_ratio, parent_based};

let sampler = parent_based(trace_id_ratio(0.05));
```

| Poignée | Règle de décision |
|---|---|
| `always_on()` | `RecordAndSample` toujours |
| `always_off()` | `Drop` toujours |
| `trace_id_ratio(r)` | Déterministe selon l’identifiant de trace : échantillonné ssi les 63 bits de poids faible de l’identifiant sont inférieurs à `r · 2^63` ; des identifiants identiques concordent toujours, et `r = 1.0` est exact (aucun cas limite de débordement) |
| `parent_based(root)` | Les spans racines consultent `root` ; les spans enfants suivent le drapeau sampled du parent (câblage OTel par défaut : parents échantillonnés → actif, non échantillonnés → inactif) |
| `custom_sampler(shared_dyn)` | Implémentation utilisateur de `Sampler` — voir la note sur les étapes personnalisées |

La valeur par défaut du constructeur, lorsque `with_sampler` n’est pas appelé,
est `parent_based(always_on())` — suivre le parent, échantillonner toutes les
racines locales.

Le contrat du protocole `Sampler` est **pur** : `should_sample` doit être sans
effet de bord, car il s’exécute en ligne sur le fil qui démarre le span.
`TraceIdRatio` s’indexe sur les 8 octets DE POIDS FAIBLE de l’identifiant de
trace (masqués sur 63 bits) conformément aux recommandations de probabilité
cohérente d’OTel — les mêmes octets que W3C Trace Context Level 2 désigne comme
aléatoires, et les octets que randomise le générateur d’identifiants par défaut.

## Processeurs {#processors}

```verum
public type SpanProcessor is protocol {
    fn on_start(&self, context: &SpanContext, parent: &SpanContext);
    fn on_end(&self, span: SpanData);
    fn force_flush(&self, timeout: Duration) -> TraceExportResult;
    fn shutdown(&self, timeout: Duration) -> TraceExportResult;
};
```

`ProcessorHandle` sélectionne l’étape :

| Poignée | Mode | Quand l’utiliser |
|---|---|---|
| `ProcessorHandle.simple(exporter)` | Synchrone — `on_end` exporte chaque span échantillonné comme un lot d’un élément | Développement, tests, outils à faible volume |
| `ProcessorHandle.batch(exporter)` / `batch_with(exporter, config)` | Canal borné + tâche de travail détachée | Charges de production |
| `ProcessorHandle.composite(children)` | Diffusion en éventail ; chaque enfant reçoit sa propre copie de `SpanData` ; les résultats s’agrègent selon le premier échec | Puits multiples |
| `ProcessorHandle.noop()` | Rejette tout | Valeur par défaut structurelle |
| `ProcessorHandle.custom(shared_dyn)` | Implémentation utilisateur de `SpanProcessor` — voir la note sur les étapes personnalisées | — |

Les exportateurs ne reçoivent que les spans **échantillonnés** : tant `simple`
que `batch` ignorent les spans non échantillonnés (`RecordOnly`) dans `on_end`,
conformément au contrat du SDK OTel.

Configuration de `BatchProcessor` :

```verum
public type BatchConfig is {
    max_queue_size: Int,           // capacité du canal borné ; 2048 par défaut
    scheduled_delay: Duration,     // cadence de vidage ; 5 s par défaut
    max_export_batch_size: Int,    // seuil d'export ; 512 par défaut
    export_timeout: Duration,      // échéance passée au vidage/arrêt de l'exportateur ; 30 s par défaut
};

let bp = ProcessorHandle.batch_with(
    ExporterHandle.stdout(),
    BatchConfig.default()
        .with_queue_size(4096)
        .with_max_export_batch_size(256)
        .with_scheduled_delay(Duration.millis(500)),
);
```

`on_end` met en file un span échantillonné sans bloquer son appelant. Une file
pleine incrémente `BatchProcessor.dropped_spans()`. La tâche en arrière-plan
exporte à `max_export_batch_size` ou lorsque `scheduled_delay` expire. Elle
conserve un récepteur pendant toute la durée de vie du processeur.

`force_flush(timeout)` et `shutdown(timeout)` mettent en file une requête et
attendent que l’exportateur en accuse réception. Le fil appelant peut faire
progresser ce processeur pendant qu’il attend. Les deux opérations utilisent une
échéance unique couvrant la mise en file et l’accusé de réception. Une file
pleine à cette échéance renvoie `QueueFull`, une requête sans réponse renvoie
`Timeout`, et un processeur fermé renvoie `ShutDown`.

## Exportateurs {#exporters}

```verum
public type SpanExporter is protocol extends Send + Sync {
    fn export(&self, spans: &List<SpanData>) -> TraceExportResult;
    fn force_flush(&self, timeout: Duration) -> TraceExportResult;
    fn shutdown(&self, timeout: Duration) -> TraceExportResult;
};
```

`ExporterHandle` sélectionne le puits :

| Poignée | Comportement |
|---|---|
| `ExporterHandle.noop()` | Rejette tout |
| `ExporterHandle.stdout()` | Une ligne lisible par l’humain par span ; un mutex sérialise les lots concurrents |
| `ExporterHandle.in_memory(exp)` | Les clones partagent un tampon de sortie. `lines_len()` compte ses entrées et `take_text()` les draine. |
| `ExporterHandle.custom(shared_dyn)` | Implémentation utilisateur de `SpanExporter` — voir la note sur les étapes personnalisées |

Format d’une ligne de `ExporterHandle.stdout()` :

```
[<trace_id>:<span_id>] <name> kind=SERVER status=OK dur_ns=1523000 attrs={http.method="GET", http.status_code=200}
```

Les exports après `shutdown` échouent avec `ExportErrorKind.ShutDown`. Les
exportateurs sur protocole filaire (OTLP/gRPC, OTLP/HTTP, Jaeger, Zipkin,
formats propriétaires) sont hors arbre par conception : ils vivent dans des
cogs séparés et implémentent le protocole à trois méthodes. Aucun n’est livré
dans `core.tracing` aujourd’hui.

### Erreurs structurées du pipeline {#structured-pipeline-errors}

Chaque étape rend compte via `TraceExportResult` :

```verum
public type TraceExportResult is Success | Failure(ExportError);

public type ExportErrorKind is
    Timeout | Transport | Serialization | QueueFull | ShutDown | Internal;

public type ExportError is {
    kind: ExportErrorKind,
    message: Text,
    retryable: Bool,
};
```

Les constructeurs figent le contrat de réessayabilité (`timeout` / `transport` /
`queue_full` sont réessayables ; `serialization` / `shut_down` / `internal` sont
permanents). `TraceExportResult.combine(other)` agrège les résultats multi-étapes
selon la règle du premier échec — `force_flush` / `shutdown` du fournisseur et
le processeur composite l’utilisent.

## Propagation W3C Trace Context {#w3c-trace-context-propagation}

```verum
public type TextMapPropagator is protocol {
    fn inject(&self, context: &SpanContext, headers: &mut List<(Text, Text)>);
    fn extract(&self, headers: &List<(Text, Text)>) -> SpanContext;
    fn fields(&self) -> List<Text>;
};
```

`W3CTraceContext` est l’implémentation canonique sur la paire d’en-têtes
`traceparent` / `tracestate` :

```verum
mount core.tracing.propagation.{W3CTraceContext, TextMapPropagator};

let prop = W3CTraceContext.new();

// Côté serveur — en-têtes entrants → SpanContext parent
let parent = prop.extract(&request_headers);   // is_remote == true

// Côté client — en-têtes sortants
let mut headers: List<(Text, Text)> = List.new();
prop.inject(&child_span.context(), &mut headers);
```

Format d’en-tête :

```
traceparent: 00-<trace_id:32hex>-<span_id:16hex>-<flags:2hex>
tracestate:  vendor1=value1,vendor2=value2
```

Sémantique du codec :

* **Inject** n’écrit rien pour un contexte invalide ; `tracestate` n’est émis
  que lorsqu’il est non vide.
* **Extract** compare les noms d’en-têtes de manière insensible à la casse
  ASCII, analyse strictement (exactement 55 octets, version littéralement `"00"`,
  tirets aux décalages fixes, chiffres hexadécimaux insensibles à la casse),
  rejette les identifiants de trace ou de span tout à zéro conformément à
  l’exigence W3C, et renvoie `SpanContext.invalid()` sur toute malformation —
  les appelants n’ont jamais qu’à tester `is_valid()`. Les contextes extraits
  sont marqués `is_remote = true`.
* **L’analyse de `tracestate`** supprime les espaces optionnels autour de chaque
  membre, ignore les membres malformés au lieu de faire échouer l’en-tête,
  plafonne strictement les membres acceptés à 32 et ignore purement et
  simplement les en-têtes dépassant 4096 octets, afin qu’un amont hostile ne
  puisse pas faire passer un état non borné.

Fonctions pratiques à en-tête unique, utiles aux frontières où une table
complète d’en-têtes n’est pas en jeu :

```verum
mount core.tracing.propagation.{inject_traceparent, extract_traceparent};

let value: Text = inject_traceparent(&ctx);   // "" lorsque ctx est invalide
let ctx2 = extract_traceparent(&value);       // contexte invalide en cas d'échec d'analyse
```

## Intégration au système de contextes {#context-system-integration}

`core.context.standard` déclare un **contexte** `Tracer` — la couture
d’injection de dépendances pour le code qui souhaite tracer sans nommer de
traceur concret :

```verum
fn process_order(order: Order) using [Tracer, Database] {
    let span = Tracer.start_span("process_order");
    defer Tracer.end_span(span);

    Tracer.add_attribute("order.id", order.id.to_string());
    // ...
}
```

Le type `Span` du contexte **est** `core.tracing.span.Span` — il n’existe
aucune définition parallèle. Les tests fournissent un simulacre ; la production
installe un fournisseur qui délègue à `core.tracing.get_tracer(...)`. Un
fournisseur de production prêt à l’emploi reliant le contexte au
`TracerProvider` global n’a pas encore atterri, donc les applications câblent
elles-mêmes cette délégation pour le moment. Voir
[`stdlib/context`](/fr/docs/stdlib/context) pour le système de contextes
lui-même.

## Référence des limites {#limits-reference}

| Constante | Module | Valeur |
|---|---|---|
| `ATTRIBUTE_COUNT_LIMIT` | `attribute` | 128 par `AttributeSet` |
| `SPAN_EVENT_LIMIT` | `span` | 128 |
| `SPAN_LINK_LIMIT` | `span` | 128 |
| `TRACESTATE_MAX_MEMBERS` | `context` | 32 |
| `TRACESTATE_MAX_KEY_LEN` / `TRACESTATE_MAX_VALUE_LEN` | `context` | 256 / 256 |
| File par lots / taille de lot / délai / expiration d’export | `processor` | 2048 / 512 / 5 s / 30 s (par défaut) |

Toute application de limite s’effectue par *abandon silencieux* —
l’instrumentation ne lève jamais d’erreur, ne bloque jamais et ne fait jamais
échouer la requête tracée. Les seuls indicateurs observables sont le booléen
renvoyé par `AttributeSet.set` et `BatchProcessor.dropped_spans()`.

## Notes de performance {#performance-notes}

Budgets de conception pour le chemin critique :

| Opération | Modèle de coût |
|---|---|
| `generate_trace_id` / `generate_span_id` | deux / un tirage de mot CSPRNG via l’intrinsèque plateforme |
| Mutateur sur un span non enregistreur / terminé | une vérification de Bool + une lecture atomique relâchée, retour immédiat — aucun verrou |
| Mutateur sur un span enregistreur | acquisition de mutex + mise à jour d’état en copie sur écriture (bornée par les limites par span) |
| `tracer.start_span` | une allocation `SpanInner` + une allocation `Shared<Mutex<…>>` + correspondance en ligne sur l’échantillonneur + une lecture d’horloge réelle |
| `on_end` par lots | un seul `try_send` sur un canal borné |
| Distribution par poignée (échantillonneur / processeur / exportateur) | une correspondance de variante — aucune recherche dynamique |
| `W3CTraceContext.inject` | encodage hexadécimal à largeur fixe dans deux chaînes d’en-tête |
| `SpanContext.clone()` | copie les identifiants + drapeaux ; copie en profondeur les entrées de trace-state (généralement zéro) |

## Limitations actuelles {#current-limitations}

1. **Les étapes de pipeline personnalisées (`…Custom`) ne peuvent pas encore être invoquées.**
   La distribution sur objets de protocole (`Shared<dyn Sampler>` et assimilés)
   n’est pas opérationnelle dans l’interpréteur VBC : construire et configurer
   une étape personnalisée fonctionne, mais le premier appel panique. Les
   variantes de poignée à monde fermé couvrent chaque étape intégrée ; les
   variantes `…Custom` deviendront actives dès que la lacune du langage sera
   comblée, sans changement d’API. D’ici là, les échantillonneurs / processeurs /
   exportateurs tiers ne peuvent pas s’exécuter.
2. **`SpanProcessor.on_start` reçoit le contexte du span, et non le `Span` actif**
   — les processeurs personnalisés (une fois distribuables) peuvent observer les
   démarrages de spans mais ne peuvent pas enrichir le span sur place.
3. **Les exportateurs intégrés sont `noop`, `stdout` et `in_memory`.** OTLP et
   les exportateurs fournisseurs sont des cogs séparés derrière le protocole
   `SpanExporter` et héritent pour l’instant de la limitation 1.
4. **Aucune propagation intra-processus du « span courant ».** La parenté est
   explicite — passez le `SpanContext` parent à `start_span` ; la propagation
   inter-processus via les en-têtes W3C est entièrement prise en charge.
5. **Le contexte d’injection de dépendances `Tracer` ne dispose d’aucun fournisseur
   de production prêt à l’emploi** — les applications le relient elles-mêmes à
   `get_tracer`.
6. **Le comportement à l’exécution du travailleur par lots et une partie du Niveau
   AOT sont encore en cours d’épinglage en conformité.** Les suites
   d’identifiants, de contextes, de spans et d’échantillonneurs sont vertes sous
   AOT ; les suites restantes suivent le travail en cours sur le compilateur.

## Voir aussi {#see-also}

- [`stdlib/metrics`](/fr/docs/stdlib/metrics) — instrumentation agrégée ;
  complémentaire des traces par événement.
- [`stdlib/context`](/fr/docs/stdlib/context) — le système de contextes qui
  héberge la couture d’injection de dépendances `Tracer`.
- [`stdlib/net/weft`](/fr/docs/stdlib/net/weft/overview) — la couche middleware
  côté serveur que ce module est conçu pour instrumenter.
