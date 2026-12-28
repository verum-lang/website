---
sidebar_position: 9
title: "CVE — primitivas Constructivo / Verificable / Ejecutable"
description: "El lado CVE de ATS-V: declaraciones Purpose con umbrales K/V/E, portador ShapeDeclarations, clasificadores CognitiveSubstrate / FormalAnchoring / ExecutabilitySense y SelfReferenceWitness con FixpointClass. Todo valor que un cog puede incluir bajo declarations: ShapeDeclarations { ... }."
slug: "/es/docs/architecture-types/primitives/cve"
locale: "es"
canonicalId: "architecture-types/primitives/cve"
canonicalSha256: "8369a7fe0fb48889"
---

# CVE — primitivas Constructivo / Verificable / Ejecutable {#cve-constructive-verifiable-executable-primitives}

Las ocho primitivas por cog de ATS-V ([Capability](./capability.md) …
[Shape](./shape.md)) describen **qué hace un cog**. Las **primitivas
CVE** descritas en esta página describen **cómo certifica el cog su
descargo**: qué afirma que está constructivamente *presente*, qué afirma
que está verificablemente *comprobado* y qué afirma que está
ejecutablemente *listo*.

La maquinaria CVE es lo que convierte la intención arquitectónica en
obligación auditable. Un cog que declara
`lifecycle: Lifecycle.Theorem("v1.0")` está formulando una afirmación;
su `CveClosure` junto con sus `ShapeDeclarations` registran las citas de
descargo y los umbrales K / V / E que acotan la auditoría de esa
afirmación.

Esta página es el **punto de entrada de primitivas** para CVE: cada
variante, cada constructor inteligente y cada escala de umbrales en
`core.architecture.types` (reflejados en `verum_kernel::arch`). Para el
marco conceptual (la taxonomía `Lifecycle` de siete símbolos, el
protocolo de auditoría de siete capas y la clausura CVE de tres ejes),
véase el subdirectorio [`cve/`](../cve/overview.md).

## 1. El portador — `ShapeDeclarations` {#1-the-carrier-shapedeclarations}

Toda declaración `@arch_module(...)` puede incluir un campo de nivel
superior `declarations: ShapeDeclarations { ... }`. El registro
portador:

```verum
public type ShapeDeclarations is {
    purpose:        Maybe<Purpose>,
    substrate:      Maybe<CognitiveSubstrate>,
    anchoring:      Maybe<FormalAnchoring>,
    e_sense:        Maybe<ExecutabilitySense>,
    self_reference: Maybe<SelfReferenceWitness>,
};
```

Los cinco campos son `Maybe<...>`: toda declaración CVE es **opcional**
en modo suave (`shape_declarations_empty()` rellena cada ranura con
`Maybe.None`). Los cogs en etapas tempranas de `Lifecycle` (`Hypothesis`,
`Postulate`) pueden omitir `declarations`; en modo `strict: true`,
omitir `purpose` dispara
[`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037), y
para un cog estricto `[T]` `Theorem`, omitir `substrate` dispara
[`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038).

Cinco campos, cinco preocupaciones distintas:

| Campo | Pregunta que responde |
|---|---|
| `purpose`        | ¿Cuál es el rol de este cog y qué umbrales mínimos K/V/E terminan su auditoría? |
| `substrate`      | ¿Qué modo cognitivo de articulación adopta el cog: analítico-descomposicional, holístico-relacional, centrado en la acción o transmisor de tradición? |
| `anchoring`      | ¿Qué tradición formal respalda la clausura tri-eje: Curry-Howard-Lawvere, teoría de autómatas, teoría de control, protocolos distribuidos, sistemas funcionales o diseño institucional? |
| `e_sense`        | ¿Qué sentido de «ejecutable» se aplica: disponibilidad estructural (canónico para CVE-E), ejecución actual o crónica *post factum*? |
| `self_reference` | Si el cog exhibe una forma autorreferencial, ¿qué operador `T_X`, punto fijo `Fix(T_X)` y teorema de punto fijo (`Banach` / `Tarski` / `Adamek` / `Custom`) la descargan? |

## 2. `Purpose` — rol + umbrales K/V/E {#2-purpose-role-k-v-e-thresholds}

```verum
public type Purpose is {
    role:   Text,
    k_min:  CveThresholdK,
    v_min:  CveThresholdV,
    e_min:  CveThresholdE,
};
```

Un `Purpose` es el **contrato de terminación de auditoría** del cog. El
campo `role` es una etiqueta concisa legible por humanos para el rol del
cog, y los tres campos de umbral establecen los niveles mínimos K / V / E
suficientes para cerrar la auditoría de ese rol. Cuando se omite en modo
suave, `purpose_default()` suministra `role: "unspecified"` con umbrales
`(FullWitness, TypecheckPlusTests, StructurallyReady)`.

### 2.1 El eje K — Constructivo {#2-1-the-k-axis-constructive}

```verum
public type CveThresholdK is
    | FullWitness            // testigo explícito, computable y de primera clase
    | TypedSchema            // basta un esquema tipado con parámetros
    | ReferenceImplBounded;  // basta una implementación de referencia acotada
```

Lectura: ¿cuán *constructivamente presente* debe estar el artefacto para
su rol?

| Umbral K | Lectura | Uso típico |
|---|---|---|
| `FullWitness`            | Un testigo constructivo explícito, computable y de primera clase sin huecos. | Cogs de grado teorema con testigos formales |
| `TypedSchema`            | Basta un esquema con parámetros tipados (por ejemplo, una interfaz genérica bajo restricciones de tipos). | La mayoría de los cogs de producción de la stdlib |
| `ReferenceImplBounded`   | Basta una implementación de referencia acotada a un dominio declarado. | Cogs en fase temprana o de dominio acotado |

### 2.2 El eje V — Verificable {#2-2-the-v-axis-verifiable}

```verum
public type CveThresholdV is
    | FullFormalProof
    | TypecheckPlusTests
    | NamedCertification;
```

Lectura: ¿mediante qué umbral de verificación se cierra la auditoría en
V?

| Umbral V | Lectura | Uso típico |
|---|---|---|
| `FullFormalProof`     | Una prueba mecanizada comprobada por el núcleo en la metateoría elegida descarga las afirmaciones del cog. | Primitivas criptográficas, solidez del núcleo |
| `TypecheckPlusTests`  | El verificador de tipos de Verum más una batería de pruebas nombrada con cobertura declarada. | La mayoría de los cogs de la stdlib |
| `NamedCertification`  | Superación de una auditoría externa o conjunto de conformidad nombrado (como FIPS o Common Criteria). | Primitivas de grado cumplimiento normativo |

### 2.3 El eje E — Ejecutable {#2-3-the-e-axis-executable}

```verum
public type CveThresholdE is
    | StructurallyReady
    | DeployedInOneEnv
    | FunctorialOnly;
```

Lectura: ¿en qué sentido de ejecutabilidad (dentro del marco canónico
`StructuralReadiness`) debe cerrarse el cog en E?

| Umbral E | Lectura | Uso típico |
|---|---|---|
| `StructurallyReady`  | Desplegable en cualquier entorno de la clase declarada. | Bibliotecas portables y cogs de producción |
| `DeployedInOneEnv`   | Basta la capacidad de despliegue en un entorno objetivo específico. | Servicios e integraciones ligados a un entorno |
| `FunctorialOnly`     | Basta un funtor en una categoría; no se requiere despliegue autónomo en tiempo de ejecución. | Cogs puramente matemáticos o metateóricos |

### 2.4 Composición de los tres umbrales {#2-4-composing-the-three-thresholds}

Los tres umbrales forman conjuntamente una **terna (K, V, E)** que acota
la auditoría. Un cog que declara
`Purpose { role: "...", k_min: FullWitness, v_min: FullFormalProof, e_min: StructurallyReady }`
se compromete con el descargo portable más fuerte.

Composiciones convencionales:

| Clase de cog | (K, V, E) típico |
|---|---|
| Cog de producción de la stdlib | `(TypedSchema, TypecheckPlusTests, StructurallyReady)` |
| Servicio ligado a un entorno | `(TypedSchema, TypecheckPlusTests, DeployedInOneEnv)` |
| Primitiva criptográfica | `(FullWitness, FullFormalProof, StructurallyReady)` |
| Cog de teoría pura | `(FullWitness, FullFormalProof, FunctorialOnly)` |
| Cog exploratorio | `(ReferenceImplBounded, TypecheckPlusTests, StructurallyReady)` |

## 3. `CognitiveSubstrate` — estilo de explicación {#3-cognitivesubstrate-explanation-style}

```verum
public type CognitiveSubstrate is
    | AnalyticDecompositional
    | HolisticRelational
    | ActionCentric
    | TraditionTransmitting;
```

Cuatro sustratos canónicos. El propio CVE opera bajo
`AnalyticDecompositional`; los sustratos alternativos son equivalentes
en sus dominios propios de validez, y declarar explícitamente el
sustrato forma parte de la higiene operacional de CVE:

| Sustrato | Lectura | Foco de auditoría |
|---|---|---|
| `AnalyticDecompositional` | Artefacto descompuesto en proyecciones K / V / E separadas cuyos veredictos se ensamblan. | Estructura de tipos, disciplina de descomposición (predeterminado en CVE) |
| `HolisticRelational`      | Artefacto evaluado como un nodo no descomponible en una red de relaciones. | Composición entre cogs, acuerdo de observadores |
| `ActionCentric`           | La acción misma es el objeto primario (dominio del oficio, desempeño). | Disciplina de capacidades, comportamiento observable en tiempo de ejecución |
| `TraditionTransmitting`   | Identidad preservada mediante reproducción multigeneracional a lo largo de un linaje. | Disciplina de citas, alineación de linaje |

El auxiliar predeterminado:

```verum
public fn cognitive_substrate_default() -> CognitiveSubstrate {
    AnalyticDecompositional
}
```

En modo estricto, un cog `[T]` `Lifecycle.Theorem` sin un `substrate`
declarado dispara
[`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038).

## 4. `FormalAnchoring` — fundamento de teoría de la demostración {#4-formalanchoring-proof-theoretic-foundation}

```verum
public type FormalAnchoring is
    | CurryHowardLawvere
    | AutomataTheory
    | ControlTheory
    | DistributedProtocols
    | FunctionalSystems
    | InstitutionalDesign
    | CustomAnchoring(Text);
```

Siete variantes (seis tradiciones nombradas más una vía de escape
abierta). Cada una nombra el anclaje formal de tres registros que
sustenta la clausura K / V / E del cog:

| Anclaje | Aparato de tres registros |
|---|---|
| `CurryHowardLawvere`   | Lógica ↔ tipos ↔ categorías — el anclaje canónico para artefactos matemáticos y de ingeniería de software |
| `AutomataTheory`       | Gramáticas ↔ autómatas ↔ lenguajes — lenguajes formales y analizadores sintácticos |
| `ControlTheory`        | Ecuaciones de estado ↔ funciones de transferencia ↔ realizaciones — sistemas dinámicos |
| `DistributedProtocols` | Especificaciones ↔ modelos de ejecución ↔ trazas observables — sistemas distribuidos |
| `FunctionalSystems`    | Síntesis aferente ↔ programa de acción ↔ aceptor de resultados — sistemas conductuales y de fisiología cognitiva |
| `InstitutionalDesign`  | Estructura normativa ↔ procedimiento de decisión ↔ prácticas estabilizadas — instituciones sociales y de gobernanza |
| `CustomAnchoring(name)`| Anclaje registrado por el usuario fuera de las seis tradiciones nombradas |

Valor predeterminado:

```verum
public fn formal_anchoring_default() -> FormalAnchoring {
    CurryHowardLawvere
}
```

Cuando un cog `[T]` `Lifecycle.Theorem` utiliza un `Foundation` fuera de
los seis perfiles del dominio CHL (`ZfcTwoInacc`, `Cic`, `Mltt`, `Hott`,
`Cubical`, `Eff`) sin declarar `anchoring`, se dispara
[`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)
(`Error` en modo estricto, `Warning` en modo suave). Tenga en cuenta que
`@arch_module(declarations: ShapeDeclarations { anchoring: ... })`
analiza las seis variantes unitarias directamente mediante resolución de
nombres serde.

## 5. `ExecutabilitySense` — qué significa «ejecutable» {#5-executabilitysense-what-executable-means}

```verum
public type ExecutabilitySense is
    | StructuralReadiness
    | CurrentExecution
    | PostFactumChronicle;
```

Tres sentidos que desambiguan el eje CVE-E (véase
[Tres ejes de CVE §3.0](../cve/three-axes.md#three-senses)):

| Sentido | Lectura |
|---|---|
| `StructuralReadiness`  | El artefacto admite una representación funcional desplegable en un entorno adecuado. El **único sentido canónico** de CVE-E. |
| `CurrentExecution`     | El artefacto está ejecutándose actualmente en producción en el momento de la declaración. Más fuerte que E, pero no equivalente a redesplegabilidad estructural. |
| `PostFactumChronicle`  | Historia acumulada de ejecuciones pasadas (material para la crónica de antifragilidad, no evidencia de CVE-E). |

El auxiliar `executability_sense_is_canonical_e(s: ExecutabilitySense) -> Bool`
(anclado por `executability_sense_canonical_unique()`) devuelve `true`
exclusivamente para `StructuralReadiness`.

## 6. `SelfReferenceWitness` — descargo de punto fijo {#6-selfreferencewitness-fixed-point-discharge}

Cuando el `ModuleShape` de un cog exhibe un patrón autorreferencial —su
propia ruta de módulo aparece en `composes_with`, o su propia ruta
aparece en un objetivo de capacidad en `exposes` o `requires`—, el cog
debe declarar un `SelfReferenceWitness` que nombre el operador `T_X`, el
punto fijo `Fix(T_X)` y la clase de teorema de punto fijo que descargan
la recursión:

```verum
public type SelfReferenceWitness is {
    operator:       Text,
    fixed_point:    Text,
    fixpoint_class: FixpointClass,
};

public type FixpointClass is {
    category:           FixpointCategory,
    endomorphism_class: EndomorphismClass,
    theorem:            FixpointTheorem,
};
```

Tres subclasificadores codifican la terna de propiedad universal
`(category, endomorphism_class, theorem)`:

```verum
public type FixpointCategory is
    | CompleteMetricSpace
    | CompleteLattice
    | CocompleteCategory
    | CustomCategory(Text);

public type EndomorphismClass is
    | Contracting
    | Monotone
    | ContinuousFunctor
    | CustomEndomorphismClass(Text);

public type FixpointTheorem is
    | Banach
    | Tarski
    | Adamek
    | Custom(Text);
```

`core.architecture.types` proporciona cuatro constructores inteligentes
que reflejan `verum_kernel::arch::FixpointClass`:

- `fixpoint_class_banach()` → `(CompleteMetricSpace, Contracting, Banach)`
- `fixpoint_class_tarski()` → `(CompleteLattice, Monotone, Tarski)`
- `fixpoint_class_adamek()` → `(CocompleteCategory, ContinuousFunctor, Adamek)`
- `fixpoint_class_custom_fixpoint(citation: Text)` → `(CustomCategory, CustomEndomorphismClass, Custom)`

Dentro de
`@arch_module(declarations: ShapeDeclarations { self_reference: ... })`,
`verum_kernel::arch_parse::parse_fixpoint_class` acepta estas cuatro
llamadas de constructor inteligente (por ejemplo
`fixpoint_class: fixpoint_class_banach()`).

### 6.1 Los tres teoremas canónicos {#6-1-the-three-canonical-theorems}

| Categoría | Endomorfismo | Teorema | Constructor inteligente | Cuándo usarlo |
|---|---|---|---|---|
| `CompleteMetricSpace` | `Contracting`        | `Banach`  | `fixpoint_class_banach()` | Endomorfismo contractivo en un espacio métrico (punto fijo único convergente) |
| `CompleteLattice`     | `Monotone`           | `Tarski`  | `fixpoint_class_tarski()` | Operador monótono en un retículo completo (punto fijo mínimo / máximo) |
| `CocompleteCategory`  | `ContinuousFunctor`  | `Adamek`  | `fixpoint_class_adamek()` | Endofuntor continuo en una categoría cocompleta (punto fijo de álgebra inicial) |

Para teoremas de punto fijo personalizados
(`fixpoint_class_custom_fixpoint("...")`), empareje la cita con
`@framework(...)` para que `verum audit --framework-axioms` enumere la
base citada. (Obsérvese que `check_self_reference_without_operator` en sí
comprueba únicamente `d.self_reference.is_some()` cuando
`ctx.self_module_path` no está vacío — no inspecciona el ciclo de vida
del cog operador ni realiza comprobación cruzada con `@framework(...)` de
forma automática.)

### 6.2 Cogs no autorreferenciales {#6-2-non-self-referential-cogs}

Los cogs no autorreferenciales dejan `self_reference: Maybe.None`. En
`verum_kernel::arch_anti_pattern`,
[`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040)
se dispara (`Error` en modo estricto, `Warning` en modo suave) siempre
que `ctx.self_module_path` no está vacío y aparece en `composes_with` o
en un objetivo de capacidad de `exposes` / `requires` mientras
`self_reference` es `Maybe.None`. (`ctx.self_module_path` se ejercita
en las pruebas del núcleo y en `arch_probe`; todavía no lo pueblan
`phase_ats_v`, `verum arch check` ni `verum audit --arch-corpus`.)

## 7. `CveAxisMode` — indicador de presencia por eje {#7-cveaxismode-per-axis-presence-flag}

```verum
public type CveAxisMode is
    | Positive
    | Partial
    | Absent;
```

`CveAxisMode` modela las tres valoraciones por eje sobre el espacio de
configuraciones de 3³ = 27 celdas `CveAxisMode³`. El auxiliar total de
27 ramas `seven_configurations_closure_witness(c, v, e) -> Text`
(anclado por `seven_configurations_closure_exhaustive()`) proyecta cada
celda sobre su glifo CVE productivo canónico (`"[T]"`, `"[D]"`, `"[C]"`,
`"[P]"`, `"[H]"` o `"[I]"`; `"[✗]"` Retracted es un metaestado de
retirada fuera de `CveAxisMode³`).

## 8. `CveClosure` — el registro de doble forma {#8-cveclosure-the-dual-form-record}

```verum
public type CveClosure is {
    constructive:        Maybe<Text>,
    verifiable_strategy: Maybe<VerifyStrategy>,
    executable:          Maybe<Text>,
};
```

La terna de descargo para los tres ejes CVE:

| Campo | Porta |
|---|---|
| `constructive`          | Ruta de función o constructor que produce el testigo constructivo |
| `verifiable_strategy`   | Estrategia de la escalera estrictamente ordenada de nueve peldaños `VerifyStrategy`: `Runtime` (0) < `Static` (1) < `Fast` (2) < `Formal` (3) < `Proof` (4) < `Thorough` (5) < `Reliable` (6) < `Certified` (7) < `Synthesize` (8) |
| `executable`            | Punto de entrada ejecutable o comando de compilación/auditoría que demuestra el testigo |

Dentro de `@arch_module(...)`, `verum_kernel::arch_parse::parse_arch_module`
acepta tanto la escritura como registro `cve_closure: CveClosure { ... }`
como los tres campos planos `cve_closure_C`, `cve_closure_V_strategy` y
`cve_closure_E`. Los auxiliares `cve_closure_degree(cve) -> Int` (0..=3)
y `cve_closure_is_fully_closed(cve) -> Bool` inspeccionan directamente
la completitud de la clausura. Véase
[verificación gradual](../../verification/gradual-verification.md) para
la semántica de la escalera de verificación.

## 9. Lectura y escritura de CVE — ejemplo completo {#9-reading-and-writing-cve-full-example}

Un cog manejador del registro que declara tanto `cve_closure` como
`ShapeDeclarations` completas:

```verum
@arch_module(
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LCls,
    lifecycle:     Lifecycle.Theorem("v3.0"),
    cve_closure:   CveClosure {
        constructive:        Maybe.Some("verum_registry.http.handlers.publish.handle"),
        verifiable_strategy: Maybe.Some(VerifyStrategy.Formal),
        executable:          Maybe.Some("verum build"),
    },
    declarations:  ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:   "Registry publish-flow handler — Sigstore keyless pathway",
            k_min:  CveThresholdK.TypedSchema,
            v_min:  CveThresholdV.TypecheckPlusTests,
            e_min:  CveThresholdE.DeployedInOneEnv,
        }),
        substrate:      Maybe.Some(CognitiveSubstrate.ActionCentric),
        anchoring:      Maybe.Some(FormalAnchoring.DistributedProtocols),
        e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
        self_reference: Maybe.Some(SelfReferenceWitness {
            operator:       "verum_registry.publish_operator",
            fixed_point:    "verum_registry.http.handlers.publish",
            fixpoint_class: fixpoint_class_banach(),
        }),
    },
    exposes: [
        Capability.Network(NetProtocol.Http2, NetDirection.Inbound),
        Capability.Persist(PersistenceMedium.DatabaseMedium("registry")),
    ],
    requires: [
        Capability.Network(NetProtocol.Http, NetDirection.Outbound),
        Capability.Persist(PersistenceMedium.DatabaseMedium("registry")),
    ],
    strict: true,
)
module verum_registry.http.handlers.publish;
```

Lectura de la declaración:

- El cog porta una `cve_closure` completa (`constructive`,
  `verifiable_strategy`, `executable`), satisfaciendo `AP-010` y los
  requisitos de análisis en modo estricto.
- Su `purpose` se compromete con los umbrales `(TypedSchema,
  TypecheckPlusTests, DeployedInOneEnv)`, satisfaciendo `AP-037`.
- Su `substrate` es `ActionCentric`, satisfaciendo `AP-038`.
- Su `anchoring` es `DistributedProtocols`, nombrando la disciplina de
  verificación por trazas de protocolo.
- Su `e_sense` es el canónico `StructuralReadiness`.
- Su testigo `self_reference` nombra el cog operador, el cog de punto
  fijo y `fixpoint_class_banach()`, satisfaciendo `AP-040`
  (`d.self_reference.is_some()`).

## 10. Etiquetas estables de diagnóstico y auxiliares {#10-stable-diagnostic-tags-and-helpers}

Toda primitiva CVE incluye auxiliares de etiquetas y constructores de
datos puros en `core.architecture.types` (reflejados en el lado del
núcleo en `verum_kernel::arch`):

```verum
public fn executability_sense_tag(s: ExecutabilitySense) -> Text;
public fn executability_sense_is_canonical_e(s: ExecutabilitySense) -> Bool;
public fn cognitive_substrate_tag(s: CognitiveSubstrate) -> Text;
public fn cognitive_substrate_default() -> CognitiveSubstrate;
public fn formal_anchoring_tag(a: FormalAnchoring) -> Text;
public fn formal_anchoring_default() -> FormalAnchoring;
public fn cve_threshold_k_tag(t: CveThresholdK) -> Text;
public fn cve_threshold_v_tag(t: CveThresholdV) -> Text;
public fn cve_threshold_e_tag(t: CveThresholdE) -> Text;
public fn purpose_default() -> Purpose;
public fn cve_axis_mode_tag(m: CveAxisMode) -> Text;
public fn seven_configurations_closure_witness(c: CveAxisMode, v: CveAxisMode, e: CveAxisMode) -> Text;
public fn fixpoint_class_banach() -> FixpointClass;
public fn fixpoint_class_tarski() -> FixpointClass;
public fn fixpoint_class_adamek() -> FixpointClass;
public fn fixpoint_class_custom_fixpoint(citation: Text) -> FixpointClass;
public fn fixpoint_class_tag(f: FixpointClass) -> Text;
public fn fixpoint_class_is_canonical(f: FixpointClass) -> Bool;
public fn self_reference_witness_unspecified() -> SelfReferenceWitness;
public fn shape_declarations_empty() -> ShapeDeclarations;
public fn cve_closure_degree(cve: CveClosure) -> Int;
public fn cve_closure_is_fully_closed(cve: CveClosure) -> Bool;
public fn verify_strategy_tag(s: VerifyStrategy) -> Text;
public fn verify_strategy_rank(s: VerifyStrategy) -> Int;
public fn defect_kind_tag(k: DefectKind) -> Text;
public fn resolution_tag(r: Resolution) -> Text;
```

Cada cadena de etiqueta se verifica mediante pruebas de anclaje para la
alineación entre lados a través de
[`cross-side-pin`](../cross-side-pin.md).

## 11. Valores predeterminados — qué ocurre cuando se omite CVE {#11-defaults-what-happens-when-cve-is-omitted}

Un cog que declara `@arch_module(...)` sin un campo `declarations:`
recibe `declarations: Maybe.None`. En tiempo de auditoría, los valores
predeterminados y las reglas de modo estricto son:

| Campo | Valor predeterminado cuando se omite | Comportamiento en modo estricto / comprobación |
|---|---|---|
| `purpose`        | `Maybe.None` (respaldo `purpose_default()`: `FullWitness` / `TypecheckPlusTests` / `StructurallyReady`) | `strict: true` sin `purpose` dispara `AP-037 BoundlessAudit` (`Error`) |
| `substrate`      | `Maybe.None` (predeterminado `AnalyticDecompositional`) | `strict: true` + `Lifecycle.Theorem` sin `substrate` dispara `AP-038 ImplicitSubstrate` (`Error`) |
| `anchoring`      | `Maybe.None` (predeterminado `CurryHowardLawvere`) | `Lifecycle.Theorem` bajo fundamento no CHL sin `anchoring` dispara `AP-039 AnchoringOverextension` (`Error` en estricto, `Warning` en suave); obsérvese que `parse_foundation` solo acepta hoy los 6 fundamentos CHL, por lo que `AP-039` se ejercita programáticamente |
| `e_sense`        | `Maybe.None` (predeterminado canónico `StructuralReadiness`) | Los sentidos no canónicos se distinguen de CVE-E mediante `executability_sense_is_canonical_e` |
| `self_reference` | `Maybe.None` (no autorreferencial) | Un shape autorreferencial sin testigo dispara `AP-040 SelfReferenceWithoutOperator` (`Error` en estricto, `Warning` en suave) cuando se suministra `ctx.self_module_path` (todavía no conectado en el compilador/CLI) |

## 12. Autoaplicación — la maquinaria CVE se tipa a sí misma {#12-self-application-the-cve-machinery-types-itself}

Como toda primitiva de ATS-V, la maquinaria CVE se tipa a sí misma:
[`core.architecture.types`](https://github.com/verum-lang/verum/blob/main/core/architecture/types.vr)
declara `@arch_module(foundation: Foundation.ZfcTwoInacc, stratum:
MsfsStratum.LFnd, lifecycle: Lifecycle.Definition)`: el cog que define
`Purpose`, `CognitiveSubstrate`, `FormalAnchoring`,
`ExecutabilitySense`, `SelfReferenceWitness` y `ShapeDeclarations` es
comprobado él mismo por el mismo verificador de tipos arquitectónicos.

Véase [autoaplicación](../self-application.md) para saber cómo ATS-V
anota su propia implementación.

## 13. Referencias cruzadas {#13-cross-reference}

- [Taxonomía Lifecycle de siete símbolos CVE](../cve/seven-symbols.md)
- [Protocolo de auditoría CVE de siete capas](../cve/seven-layers.md)
- [Siete configuraciones CVE](../cve/seven-configurations.md)
- [Clausura CVE de tres ejes](../cve/three-axes.md)
- [Higiene de articulación — análisis en profundidad de `FixpointClass`](../cve/articulation-hygiene.md)
- [Crónica de revisiones arquitectónicas](../cve/architectural-revisions.md)
- [Protocolo de auditoría — terminación y puertas](../audit-protocol.md)
- [Autoaplicación](../self-application.md)
- [Pruebas de anclaje entre lados](../cross-side-pin.md)
