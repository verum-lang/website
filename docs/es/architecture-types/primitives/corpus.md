---
sidebar_position: 10
title: "Corpus — primitivas entre cogs"
description: "El lado de corpus de ATS-V: variantes de CorpusInvariant, declaraciones @arch_corpus, recorredor transitivo de pares (AP-019 / AP-024) y puentes entre fundamentos. La primitiva arquitectónica que vive un nivel por encima de Shape por cog."
slug: "/es/docs/architecture-types/primitives/corpus"
locale: "es"
canonicalId: "architecture-types/primitives/corpus"
canonicalSha256: "9cfd290d8d8a4f87"
---

# Corpus — primitivas entre cogs {#corpus-cross-cog-primitives}

Las ocho primitivas por cog ([Capability](./capability.md),
[Boundary](./boundary.md), [Composition](./composition.md),
[Lifecycle](./lifecycle.md), [Foundation](./foundation.md),
[Tier](./tier.md), [Stratum](./stratum.md), [Shape](./shape.md))
describen la intención arquitectónica de *un único cog*. Algunos
defectos arquitectónicos no son por cog: solo se manifiestan cuando dos
o más cogs se componen. Las **primitivas de corpus** son la maquinaria
para esas comprobaciones entre cogs.

Esta página completa el catálogo de primitivas. Donde las primitivas por
cog responden «¿qué aspecto tiene *este* cog?», las primitivas de corpus
responden «¿qué aspecto tiene *todo el grafo de cogs* en conjunto?».

## 1. Por qué una primitiva separada {#1-why-a-separate-primitive}

Las comprobaciones por cog de `@arch_module(...)` se disparan durante la
propia compilación del cog: disciplina de capacidades, integridad de
ciclo de vida y el catálogo de 46 patrones (`AP-001`..`AP-046`) de
defectos arquitectónicos. Pero un cog no puede, por sí solo, saber cosas
como:

- Si su cadena `composes_with` forma un ciclo multisalto.
- Si el fundamento que reclama es *consistente* con cada cog al que
  alcanza transitivamente.
- Si las capacidades que `requires` están *expuestas* por algún cog en
  otro lugar del corpus (o registradas como externas).
- Si algún cog a dos o más saltos de distancia degrada el ciclo de vida
  por debajo del rango que este cog reclama.

Cada una de estas es una propiedad emergente de todo el grafo de
composición. ATS-V las modela con el esquema de atributo
`@arch_corpus(...)` y `verum_kernel::arch_corpus::verify_corpus`
(ejercitado por las pruebas del núcleo y `verum audit --arch-discharges`
mediante `arch_probe`), junto con el recorredor de corpus completo de la
CLI `verum audit --arch-corpus`. (Hoy `parse_arch_corpus` todavía no
tiene llamadores en el compilador/CLI, y `verum audit --arch-corpus`
ejecuta el motor de antipatrones por cog sobre los módulos anotados en
lugar de invocar `verify_corpus` directamente.) La superficie del lado de
Verum reside en
[`core.architecture.corpus`](https://github.com/verum-lang/verum/blob/main/core/architecture/corpus.vr);
la implementación del lado del núcleo reside en
[`crates/verum_kernel/src/arch_corpus.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/arch_corpus.rs).

## 2. Los cuatro invariantes canónicos de corpus {#2-the-four-canonical-corpus-invariants}

```verum
public type CorpusInvariant is
    | NoCircularDependencies
    | FoundationConsistency
    | NoLAbsClaim
    | CapabilityClosure;
```

El tamaño del elenco está fijado en exactamente **4** (exigido por
`corpus_invariant_roster_size_invariant()` en el lado de Verum y por
`architectural_pin_4_invariants_in_canonical_list` en el núcleo; véase
[anclaje entre lados](../cross-side-pin.md)).

### 2.1 `NoCircularDependencies` {#2-1-nocirculardependencies}

La clausura transitiva de las aristas `composes_with` es un DAG. Esto es
por corpus y no por cog porque la detección de ciclos requiere el grafo
completo: la declaración local del cog `A` de que se compone con `B` no
porta información sobre si `B` (o la clausura transitiva de `B`) alcanza
a `A`.

El núcleo ejecuta detección de ciclos en profundidad
(`check_no_circular_dependencies`) sobre el grafo `composes_with`
partiendo de cada cog y comunica un `CorpusViolation` que lista cada cog
participante en un ciclo en `affected_cogs` (cubriendo tanto
autobucle directos como anillos multisalto).

**Nota**: el defecto por cog
[`AP-003 DependencyCycle`](../anti-patterns/classical.md#ap-003)
comprueba la participación en ciclos para un cog individual frente al
`composes_graph` suministrado; `NoCircularDependencies` agrega todos los
cogs cíclicos del corpus en un único informe a nivel de corpus.

### 2.2 `FoundationConsistency` {#2-2-foundationconsistency}

Cada par de cogs `(A, B)` del corpus debe habitar fundamentos
compatibles:

- Si `A.foundation == B.foundation`, el par es trivialmente consistente.
- Si `A.foundation` está directamente subsumido por `B.foundation` (o
  viceversa) bajo las inclusiones canónicas `Mltt → Cic` y
  `Hott → Cubical`, el par es consistente sin puente.
- En caso contrario, `check_foundation_consistency` informa una
  `CorpusViolation` (comprueba igualdad y subsunción directa entre los
  shapes del corpus sin consultar `foundation_bridges` ni marcadores
  `@framework(...)`; los puentes explícitos documentan la frontera para
  auditorías humanas y de axiomas de marco).

Sin un puente, refinamientos válidos en el fundamento de `A` pueden
evaluarse de forma incompatible en el de `B`. Las discrepancias de pares
directos disparan
[`AP-005 FoundationDrift`](../anti-patterns/classical.md#ap-005); las
cadenas multisalto disparan
[`AP-019 FoundationDowngrade`](../anti-patterns/articulation.md#ap-019)
a través del recorredor transitivo de pares (§5).

### 2.3 `NoLAbsClaim` {#2-3-nolabsclaim}

Ningún cog del corpus puede declarar `stratum: MsfsStratum.LAbs`. `LAbs`
es la frontera absoluta vacía descartada por AFN-T α (Teorema MSFS 5.1)
— nunca reclamable por un cog productivo. El defecto por cog
[`AP-011 AbsoluteBoundaryAttempt`](../anti-patterns/articulation.md#ap-011)
atrapa la declaración local; `NoLAbsClaim` es su espejo de red de
seguridad en la puerta de corpus sobre cada cog del registro.

### 2.4 `CapabilityClosure` {#2-4-capabilityclosure}

Para todo cog `A` del corpus, toda entrada de `A.requires` debe
satisfacer al menos una de las siguientes condiciones:

- Algún cog `B` del corpus expone la capacidad correspondiente
  (`B.exposes` la contiene).
- La capacidad es una capacidad personalizada cuya etiqueta aparece en
  la ontología canónica base de capacidades
  [`core.architecture.capability_ontology`](https://github.com/verum-lang/verum/blob/main/core/architecture/capability_ontology.vr)
  (`ATS_V_CANONICAL_CAPABILITIES`, 7 entradas base: `logger`, `metrics`,
  `tracing`, `config_read`, `config_admin`, `supervisor_spawn`,
  `kernel_intrinsic`, de las cuales `config_admin` y `kernel_intrinsic`
  establecen `transfers_privilege: true`).

Sin clausura, el corpus tiene *requisitos insatisfechos*: un cog pide
una capacidad que ni ningún cog par expone ni la ontología base registra
como externa.

## 3. Los tipos de diagnóstico estructurados {#3-the-structured-diagnostic-types}

```verum
public type CorpusViolation is {
    kind:           CorpusInvariant,
    summary:        Text,
    human_message:  Text,
    affected_cogs:  List<Text>,
};

public type CorpusReport is {
    total_cogs: Int,
    violations: List<CorpusViolation>,
};
```

En el lado del núcleo en Rust
(`verum_kernel::arch_corpus::CorpusViolation`), el primer campo se llama
`invariant: CorpusInvariant`. `CorpusReport` es el resultado agregado.
Una lista `violations` vacía significa que el corpus superó los cuatro
invariantes:

```verum
public fn corpus_report_is_load_bearing(r: CorpusReport) -> Bool {
    r.violations.len() == 0
}
```

Los auxiliares complementarios de datos puros en
`core.architecture.corpus` incluyen `corpus_invariant_tag`,
`corpus_invariant_name`, `corpus_invariant_full_list`,
`corpus_invariant_roster_size_invariant` y `corpus_report_empty`. En la
CLI, `verum audit --arch-corpus` ejecuta el análisis entre cogs de
corpus completo y termina con código distinto de cero cuando se
encuentran infracciones.

## 4. La anotación — `@arch_corpus(...)` {#4-the-annotation-archcorpus}

Donde `@arch_module(...)` anota un único cog, `@arch_corpus(...)` es el
esquema de atributo a nivel raíz para un binario o biblioteca multicog.
El analizador del núcleo (`verum_kernel::arch_parse::parse_arch_corpus`
— actualmente ejercitado por pruebas unitarias del núcleo y todavía no
conectado en el compilador ni en el controlador CLI) analiza dos campos
nombrados opcionales en `verum_kernel::arch::ArchCorpusAttr`:

- **`invariants`** — `List<CorpusInvariant>` que selecciona qué
  invariantes comprobar (omitirlo o pasar `[]` aplica por defecto los
  cuatro invariantes base).
- **`foundation_bridges`** — lista de tuplas de dos elementos
  `(peer_cog, framework_corpus_label)` que autorizan la composición
  entre fundamentos para el par nombrado.

```verum
@arch_corpus(
    invariants: [
        CorpusInvariant.NoCircularDependencies,
        CorpusInvariant.FoundationConsistency,
        CorpusInvariant.NoLAbsClaim,
        CorpusInvariant.CapabilityClosure,
    ],
    foundation_bridges: [
        ("my_app.external_oidc", "zfc_to_cic_bridge"),
    ],
)
module my_app.root;
```

Pasar nombres de campo no reconocidos a `@arch_corpus(...)` produce
`ArchParseError.UnknownField`. Cuando se omite `invariants`, se aplica
por defecto el elenco canónico completo de 4 invariantes.

## 5. Recorredor transitivo de pares (AP-019 / AP-024) {#5-transitive-peer-walker-ap-019-ap-024}

Dos antipatrones del catálogo de 46 patrones realizan análisis de corpus
**multisalto**: se disparan cuando una cadena `composes_with` de
longitud `≥ 2` alcanza un cog que infringe el predicado, complementando
las comprobaciones de un solo salto `AP-005` y `AP-009`:

| Antipatrón | Predicado (profundidad ≥ 2) | Resolvedor |
|---|---|---|
| AP-019 `FoundationDowngrade` | `start.foundation ≠ peer.foundation` y ninguno subsume directamente al otro | `resolve_transitive_foundation_downgrades` |
| AP-024 `TransitiveLifecycleRegression` | `peer.lifecycle.rank() < start.lifecycle.rank()` a lo largo de la cadena | `resolve_transitive_lifecycle_regressions` |

La primitiva compartida de teoría de grafos reside en
[`crates/verum_kernel/src/arch_transitive.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/arch_transitive.rs)
como un recorredor en profundidad que expone `for_each_transitive_peer`:

| Parámetro | Rol |
|-----------|-----|
| `start`    | El nombre del cog inicial (`&str`). |
| `registry` | El registro de shapes de cogs (`&BTreeMap<String, Shape>`), indexado por nombre. |
| `visit`    | Una retrollamada invocada una vez por cada par alcanzable, que devuelve `ControlFlow<()>`. |

El recorredor emite `PeerVisit { path, shape }` por cada cog alcanzable
a profundidad `≥ 1` (`start` en sí mismo no se emite), donde `path`
registra la cadena desde `start` hasta el cog visitado inclusive. Los
resolvedores por antipatrón filtran por `visit.depth() >= 2`
(equivalente a `path.len() >= 3`, puesto que la profundidad 1 ya está
cubierta por `AP-005` y `AP-009`).

### 5.1 Por qué un recorredor compartido {#5-1-why-a-shared-walker}

Consolidar el recorrido DFS, la deduplicación de ciclos y la cota de
profundidad en un único módulo del núcleo evita la deriva entre
comprobaciones multisalto:

- **Semántica de ciclos coherente** — cada verificador transitivo
  comparte la misma deduplicación por conjunto de visitados.
- **Cota de profundidad compartida** — una única constante
  `MAX_TRANSITIVE_DEPTH` acota todos los recorridos transitivos.
- **Punto único de reutilización** — comprobaciones multisalto
  adicionales (como el análisis multisalto de
  `AP-022 CapabilityLaundering`) se construyen sobre
  `for_each_transitive_peer` en lugar de duplicar lógica DFS.

### 5.2 Prevención de ciclos {#5-2-cycle-prevention}

Los grafos `composes_with` deberían ser acíclicos (`AP-003` y
`NoCircularDependencies` hacen cumplir la aciclicidad). El recorredor
aun así se defiende contra ciclos cuando `AP-003` todavía no se ha
disparado o el registro está parcialmente poblado: cada nombre de cog
visitado se registra en un `BTreeSet<String>`, y volver a visitar
cualquier cog ya visto cortocircuita el recorrido.

### 5.3 Cota de profundidad {#5-3-depth-bound}

`MAX_TRANSITIVE_DEPTH = 32` limita la profundidad de recursión en grafos
adversariales o degenerados. Cuando `path.len() >= MAX_TRANSITIVE_DEPTH`,
el recorredor deja de descender por esa rama y continúa el resto del
recorrido sin emitir visitas más profundas.

## 6. Puentes entre fundamentos — `@framework(...)` {#6-cross-foundation-bridges-framework}

Cuando un corpus mezcla fundamentos que no guardan una relación de
subsunción canónica (por ejemplo `Foundation.ZfcTwoInacc` y
`Foundation.Cic`), la cita de puente se registra en la declaración
puente con `@framework(bridge_corpus, "...")`, mientras que las
transiciones entre niveles emplean el atributo dedicado
`@bridge_tier(from: ..., to: ...)`:

```verum
@framework(bridge_corpus, "ZfcTwoInacc → Cic via Curry-Howard interpretation")
public axiom bridge_zfc_to_cic() -> Bool;

@framework(ats_v, "ATS-V kernel discharge citation for corpus verification")
@kernel_discharge("kernel_arch_corpus_verify")
public axiom kernel_arch_corpus_verify() -> Bool;

@bridge_tier(from: Tier.Aot, to: Tier.Interp)
public fn inspect_in_interpreter() -> ();
```

| Atributo / variante | Descarga / marca | Notas |
|---|---|---|
| `@framework(bridge_corpus, "...")` | Cita de puente de fundamentos | Enumerado por `verum audit --framework-axioms`; nombra el funtor de interpretación citado sin volver a demostrarlo en el núcleo (no suprime `AP-005` / `FoundationConsistency`) |
| `@arch_corpus(foundation_bridges: [...])` | Lista de puentes `(peer_cog, corpus_label)` a nivel de corpus | Analizado por `verum_kernel::arch_parse::parse_arch_corpus` (probado unitariamente en el núcleo; todavía no conectado en comprobaciones del compilador/CLI) |
| `@bridge_tier(from: Tier.X, to: Tier.Y)` | Anotación de llamada entre niveles | Analizado por `verum_kernel::arch_parse::parse_bridge_tier` (todavía no consultado por `check_tier_mixing`) |
| `@framework(ats_v, "...")` | Cita de descargo del núcleo ATS-V | Documenta el contrato de descargo del lado del núcleo |

Los marcadores `@framework(...)` registran la frontera de confianza de
forma transparente para que los auditores (o artefactos de prueba
externos bajo
[`verification/external/`](https://github.com/verum-lang/verum/blob/main/verification/external/))
puedan revisar cada compromiso entre fundamentos mediante
`verum audit --framework-axioms` y `verum audit --foundation-profiles`.

## 7. Disciplina por cog que cierra el corpus {#7-per-cog-discipline-that-closes-the-corpus}

Varias anotaciones ATS-V por cog son portantes para las comprobaciones
de corpus aunque declaren hechos por cog:

| Declaración por cog | Clausura de corpus que la consume |
|---|---|
| `composes_with: [...]` | Arista del grafo de `NoCircularDependencies` + recorredor transitivo de pares |
| `foundation: F` | Comprobación por pares de `FoundationConsistency` + `AP-019` |
| `stratum: S` | Filtro `NoLAbsClaim` (rechaza `LAbs`) |
| `requires: [...]` / `exposes: [...]` | Emparejamiento productor/consumidor de `CapabilityClosure` |
| `lifecycle: L` | Análisis de cadenas de regresión transitiva de ciclo de vida `AP-024` |

Esta es la palanca de ATS-V: cada afirmación por cog alimenta
directamente los invariantes a nivel de corpus. Los cogs individuales
declaran únicamente su `ModuleShape` local; el verificador de corpus
deriva las propiedades entre cogs a partir del registro.

## 8. Composición con `@arch_module` {#8-composition-with-archmodule}

Cada cog de un corpus multicog declara su intención por cog mediante
`@arch_module(...)`; la raíz del corpus declara la disciplina entre cogs
mediante `@arch_corpus(...)`. Ambos se componen *por agregación*:

```verum
// por cog (todo cog del corpus tiene uno)
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LCls,
    lifecycle:  Lifecycle.Definition,
    exposes:    [Capability.Read(ResourceTag.Database("postgres"))],
    requires:   [],
)
module my_app.persistence.users;

// raíz de corpus (uno por binario/biblioteca)
@arch_corpus(
    invariants: [
        CorpusInvariant.NoCircularDependencies,
        CorpusInvariant.FoundationConsistency,
        CorpusInvariant.NoLAbsClaim,
        CorpusInvariant.CapabilityClosure,
    ],
)
module my_app.root;
```

Durante la compilación, la fase ATS-V ejecuta
`verum_kernel::arch_phase::run_arch_phase_one_with(...)` por módulo,
produciendo diagnósticos `AntiPatternViolation` que portan códigos
estables `ATS-V-AP-NNN`. A nivel de corpus del núcleo,
`verum_kernel::arch_corpus::verify_corpus(...)` (ejercitado por
`arch_probe` bajo `verum audit --arch-discharges` y pruebas unitarias
del núcleo) evalúa las cuatro comprobaciones de `CorpusInvariant` sobre
un registro de shapes y emite registros estructurados `CorpusViolation`
que portan la etiqueta del invariante (`"no_circular_dependencies"`,
`"foundation_consistency"`, `"no_l_abs_claim"` o
`"capability_closure"`).

## 9. Integración con el paquete de auditoría {#9-audit-bundle-integration}

Tanto las comprobaciones por cog como las comprobaciones entre cogs
afloran a través de `verum audit`:

- **`verum audit --arch-corpus`** recorre cada archivo `.vr` anotado,
  agrega las aristas `mount` resueltas en `composes_graph`, ejecuta el
  verificador de antipatrones con pares montados,
  tiers/fundamentos/ciclos de vida de pares y resolución transitiva de
  pares (no invoca `verify_corpus` ni puebla campos de recorrido de
  cuerpo no conectados) y escribe
  `target/audit-reports/arch-corpus.json`.
- **`verum audit --arch-discharges`** despacha las 20 intrínsecas de
  descargo del núcleo ATS-V (incluida `kernel_arch_corpus_verify`, que
  ejecuta `verify_corpus` mediante `arch_probe`) y escribe
  `target/audit-reports/arch-discharges.json`.
- **`verum audit --bundle`** ejecuta el conjunto de puertas de auditoría
  y registra diagnósticos ligados a la ejecución en
  `target/audit-reports/bundle.json`.

Un `CorpusReport` limpio (`corpus_report_is_load_bearing(r) == true`) y
cero infracciones en `verum audit --arch-corpus` establecen las
propiedades arquitectónicas entre cogs comprobadas.

## 10. Autoaplicación — el corpus se tipa a sí mismo {#10-self-application-the-corpus-types-itself}

El propio cog `core.architecture.corpus` declara
`@arch_module(foundation: Foundation.ZfcTwoInacc, stratum:
MsfsStratum.LFnd, lifecycle: Lifecycle.Definition)`. El corpus que
incluye al verificador de corpus es comprobado por el propio verificador
de corpus. Esta es la disciplina de
[autoaplicación](../self-application.md): ATS-V tipa su propia
implementación con la misma maquinaria que ofrece al código de usuario.
Los cuatro invariantes canónicos se aplican a `core.architecture.corpus`
tanto como a cualquier cog de usuario:

- **`NoCircularDependencies`** — `core.architecture.corpus` no se
  compone con nada que lo vuelva a importar transitivamente.
- **`FoundationConsistency`** — cada par transitivo de
  `core.architecture.corpus` utiliza `ZfcTwoInacc`.
- **`NoLAbsClaim`** — `core.architecture.corpus` declara `LFnd`, no
  `LAbs`.
- **`CapabilityClosure`** — `core.architecture.corpus` no requiere
  ninguna capacidad no producida.

## 11. Referencias cruzadas {#11-cross-reference}

- [Vista general del catálogo de antipatrones](../anti-patterns/overview.md)
- [Primitiva Capability — ontología AT-1](./capability.md)
- [Pruebas de anclaje entre lados](../cross-side-pin.md)
- [Superficie de operacionalización](../operationalisation.md)
- [Autoaplicación](../self-application.md)
- [Modelado adversarial de amenazas](../red-team.md)
