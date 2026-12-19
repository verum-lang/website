---
sidebar_position: 9
title: "CVE — primitivas constructivas / verificables / ejecutables"
description: "El lado CVE de ATS-V: declaraciones Purpose con umbrales K/V/E, portador ShapeDeclarations, clasificadores CognitiveSubstrate / FormalAnchoring / ExecutabilitySense, SelfReferenceWitness con FixpointClass. Cada valor que un cog puede poner bajo `declarations: ShapeDeclarations { ... }`."
slug: "/es/docs/architecture-types/primitives/cve"
locale: "es"
canonicalId: "architecture-types/primitives/cve"
canonicalSha256: "df0aba5500f1e070"
---

# CVE — primitivas Constructivo / Verificable / Ejecutable {#cve-constructive-verifiable-executable-primitives}

Las ocho primitivas por cog de ATS-V ([Capability](./capability.md) …
[Shape](./shape.md)) describen **qué hace un cog**. Las
**primitivas CVE** descritas en esta página describen **cómo atestigua
el cog su descarga**: qué afirma que está constructivamente
*presente*, qué afirma que está verificablemente *comprobado* y qué
afirma que es ejecutablemente *demostrable*.

La maquinaria CVE es lo que convierte la intención arquitectónica en
obligación auditable. Un cog que declara
`lifecycle: Theorem("v1.0")` está formulando una afirmación; su
`Purpose` junto con sus `ShapeDeclarations` registran exactamente
qué umbral de descarga K / V / E respalda esa afirmación.

Esta página es el **punto de entrada de primitivas** para CVE: cada
variante, cada constructor inteligente y cada escala de umbrales.
Para la filosofía más profunda (la taxonomía `Lifecycle` de siete
símbolos, el protocolo de auditoría de siete capas, la clausura CVE
de tres ejes), véase el subdirectorio [`cve/`](../cve/overview.md).

## 1. El portador — `ShapeDeclarations` {#1-the-carrier-shapedeclarations}

Cada declaración `@arch_module(...)` puede incluir un campo de nivel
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

Los cinco campos son `Maybe<...>` — toda declaración CVE es
**opcional**. Los cogs en etapas tempranas de `Lifecycle`
(`Hypothesis`, `Postulate`) pueden no declarar ninguno de ellos; los
cogs en `Theorem` suelen declarar al menos `purpose` y `substrate`.
La puerta de auditoría trata las declaraciones faltantes como una
señal de degradación en el eje K (sin `purpose` → el eje K toma por
defecto `ReferenceImplBounded`).

Cinco campos, cinco preocupaciones distintas:

| Campo | Pregunta que responde |
|---|---|
| `purpose`        | ¿Cuál es el rol de este cog y con qué umbrales mínimos K/V/E se compromete? |
| `substrate`      | ¿Qué estilo cognitivo de explicación adopta el cog — analítico / relacional / centrado en la acción / transmisor de tradición? |
| `anchoring`      | ¿Qué aparato matemático formal respalda las pruebas — Curry-Howard? ¿Autómatas? ¿Teoría de control? ¿Protocolos distribuidos? |
| `e_sense`        | ¿Qué sentido de «ejecutable» aplica — estructuralmente listo, ejecutándose actualmente o registrado a posteriori? |
| `self_reference` | Si el cog es autorreferencial, ¿qué operador de punto fijo nombra la clausura y qué teorema canónico de punto fijo (Banach / Tarski / Adámek) la descarga? |

## 2. `Purpose` — rol + umbrales K/V/E {#2-purpose-role-k-v-e-thresholds}

```verum
public type Purpose is {
    role:   Text,
    k_min:  CveThresholdK,
    v_min:  CveThresholdV,
    e_min:  CveThresholdE,
};
```

Un `Purpose` es el **contrato declarativo** del cog con la puerta de
auditoría. El campo `role` es prosa humana («cliente OCSP de
extremo a extremo: codificación de petición + obtención HTTP +
verificación de firma + comprobación de frescura»), y los tres campos
de umbral indican «la puerta de auditoría puede tratar este cog como
que honra al menos estos niveles K/V/E».

### 2.1 El eje K — Constructivo {#2-1-the-k-axis-constructive}

```verum
public type CveThresholdK is
    | FullWitness            // artefacto de prueba constructiva explícito
    | TypedSchema            // superficie tipada pero prueba externalizada
    | ReferenceImplBounded;  // la implementación de referencia sirve de testigo
```

Lectura: ¿qué tan *constructivamente presente* está el artefacto?

| Umbral K | Lectura | Uso típico |
|---|---|---|
| `FullWitness`            | Una prueba constructiva completa o un testigo ejecutable se distribuye con el cog. | Cogs de grado Theorem con pruebas formales |
| `TypedSchema`            | La interfaz está completamente tipada, pero la prueba constructiva reside fuera del cog (p. ej., en un artefacto hermano en `verification/`). | La mayoría de los cogs de stdlib en producción |
| `ReferenceImplBounded`   | Una implementación de referencia (posiblemente parcial) sirve como testigo; pueden existir implementaciones que divergen. | Cogs en etapa temprana, trabajo exploratorio |

### 2.2 El eje V — Verificable {#2-2-the-v-axis-verifiable}

```verum
public type CveThresholdV is
    | FullFormalProof
    | TypecheckPlusTests
    | NamedCertification;
```

Lectura: ¿por qué medio es *verificable* el cog?

| Umbral V | Lectura | Uso típico |
|---|---|---|
| `FullFormalProof`     | Un artefacto de prueba verificado por máquina (Lean / Coq / Isabelle) descarga las afirmaciones del cog. | Primitivas criptográficas, solidez del núcleo |
| `TypecheckPlusTests`  | El comprobador de tipos de Verum más la suite de pruebas son la autoridad de verificación. | La mayoría de los cogs de stdlib |
| `NamedCertification`  | Un organismo de certificación externo ha auditado el cog (FIPS, Common Criteria). | Primitivas de grado de cumplimiento normativo |

### 2.3 El eje E — Ejecutable {#2-3-the-e-axis-executable}

```verum
public type CveThresholdE is
    | StructurallyReady
    | DeployedInOneEnv
    | FunctorialOnly;
```

Lectura: ¿en qué sentido es *ejecutable* el cog?

| Umbral E | Lectura | Uso típico |
|---|---|---|
| `StructurallyReady`  | El cog compila limpiamente y sus tipos resuelven, pero no se ha desplegado en producción. | Cogs nuevos, código de biblioteca |
| `DeployedInOneEnv`   | El cog se ha desplegado en al menos un entorno de producción. | Código de producción probado en batalla |
| `FunctorialOnly`     | El cog existe solo como un funtor categórico; no se reclama ninguna semántica de ejecución. | Cogs de teoría pura en `verification/` |

### 2.4 Composición de los tres umbrales {#2-4-composing-the-three-thresholds}

Los tres umbrales forman conjuntamente una **terna (K, V, E)** que
la puerta de auditoría compara con el estado real de descarga del
cog. Un cog que declara
`Purpose { k_min: FullWitness, v_min: FullFormalProof, e_min: DeployedInOneEnv }`
se ha comprometido con la descarga más fuerte — la puerta de
auditoría lo marca si la descarga real cae por debajo de cualquier
umbral individual.

Composiciones convencionales:

| Tipo de cog | (K, V, E) típico |
|---|---|
| Cog de stdlib en producción | `(TypedSchema, TypecheckPlusTests, StructurallyReady)` |
| Stdlib probado en batalla | `(TypedSchema, TypecheckPlusTests, DeployedInOneEnv)` |
| Primitiva criptográfica | `(FullWitness, FullFormalProof, DeployedInOneEnv)` |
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

Cuatro sustratos canónicos. Esto no es filosofía subjetiva — es una
*indicación de consumo* para el paquete de auditoría y el IDE: un cog
que declara `substrate: ActionCentric` pide al auditor que se centre
en su comportamiento observable en lugar de en su ontología interna;
un cog que declara `substrate: AnalyticDecompositional` pide una
revisión estructural de sus partes.

| Sustrato | Lectura | Enfoque de auditoría |
|---|---|---|
| `AnalyticDecompositional` | «Comprende esto descomponiéndolo en partes.» | Estructura de tipos, disciplina de descomposición |
| `HolisticRelational`      | «Comprende esto leyendo las relaciones entre elementos.» | Composición entre cogs, acuerdo entre observadores |
| `ActionCentric`           | «Comprende esto por lo que hace.» | Disciplina de capacidades, comportamiento en tiempo de ejecución |
| `TraditionTransmitting`   | «Comprende esto leyendo lo que cita.» | Disciplina de citas, alineación con el marco |

La función auxiliar predeterminada:

```verum
public fn cognitive_substrate_default() -> CognitiveSubstrate {
    AnalyticDecompositional
}
```

…reflejando el sesgo de Verum hacia la lectura orientada primero a la
descomposición de la superficie tipada.

## 4. `FormalAnchoring` — fundamento de teoría de pruebas {#4-formalanchoring-proof-theoretic-foundation}

```verum
public type FormalAnchoring is
    | CurryHowardLawvere
    | AutomataTheory
    | ControlTheory
    | DistributedProtocols
    | FunctionalSystems
    | ProcessAlgebra
    | CustomAnchoring(Text);
```

Siete anclajes canónicos. Cada uno nombra el aparato formal sobre el
que descansan las afirmaciones de verificación del cog. El auditor
utiliza esto para elegir la disciplina adecuada de comprobación de
pruebas.

| Anclaje | Aparato |
|---|---|
| `CurryHowardLawvere`  | Correspondencia de Curry-Howard + universales de Lawvere — el sustrato canónico de Verum |
| `AutomataTheory`      | Máquinas de estados finitos / de pila / de Turing |
| `ControlTheory`       | Estabilidad, controlabilidad, observabilidad |
| `DistributedProtocols` | Quórum, consenso, orden total, resiliencia bizantina |
| `FunctionalSystems`   | Cálculo lambda, teoría de tipos, teoría de mónadas |
| `ProcessAlgebra`      | Cálculo π, CSP, CCS — concurrencia en primer plano |
| `CustomAnchoring(...)`| Vía de escape con cita |

Valor predeterminado:

```verum
public fn formal_anchoring_default() -> FormalAnchoring {
    CurryHowardLawvere
}
```

## 5. `ExecutabilitySense` — qué significa «ejecutable» {#5-executabilitysense-what-executable-means}

```verum
public type ExecutabilitySense is
    | StructuralReadiness
    | CurrentExecution
    | PostFactumChronicle;
```

Tres sentidos. Es un acompañante más granular del umbral E en
`Purpose`: el umbral dice «al menos DeployedInOneEnv»; el
`ExecutabilitySense` dice «y la manera en que este cog *entiende*
ejecutable es …».

| Sentido | Lectura |
|---|---|
| `StructuralReadiness`  | El cog está *estructuralmente* listo para ejecutarse: los tipos resuelven, las dependencias se satisfacen. El valor predeterminado canónico. |
| `CurrentExecution`     | El cog *se está ejecutando actualmente* en producción en el momento de la declaración. |
| `PostFactumChronicle`  | El cog *se ha ejecutado* en el pasado; la declaración actual es una crónica de esa ejecución previa. |

La función auxiliar `executability_sense_is_canonical_e(s) -> Bool`
devuelve `true` únicamente para `StructuralReadiness` — el núcleo
trata el eje E canónico como *disponibilidad estructural* en lugar de
presencia en tiempo de ejecución. Una afirmación `CurrentExecution`
solo es débilmente comprobable (una instantánea de `verum run` en un
instante dado), y `PostFactumChronicle` es puramente descriptivo.

## 6. `SelfReferenceWitness` — descarga de punto fijo {#6-selfreferencewitness-fixed-point-discharge}

Cuando un cog *se refiere a sí mismo* en su compromiso funcional (el
registro que publica el registro, el paquete de auditoría que audita
el paquete de auditoría), el cog debe declarar el operador de punto
fijo y el teorema canónico que descarga la recursión. El testigo:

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

Tres subclasificadores — la terna de propiedad universal de todo
teorema de punto fijo:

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

### 6.1 Los tres teoremas canónicos {#6-1-the-three-canonical-theorems}

| Categoría | Endomorfismo | Teorema | Cuándo usarlo |
|---|---|---|---|
| `CompleteMetricSpace` | `Contracting`        | `Banach`  | La recursión es una contracción en alguna métrica (la mayoría de las recursiones de ingeniería: cada iteración converge) |
| `CompleteLattice`     | `Monotone`           | `Tarski`  | La recursión es monótona en un orden de retículo (recursiones de estilo lógico: punto fijo mínimo / máximo) |
| `CocompleteCategory`  | `ContinuousFunctor`  | `Adamek`  | La recursión es un funtor continuo sobre una categoría cocompleta (tipos de datos algebraicos como álgebras iniciales) |

Cuando un cog distribuye `self_reference: Some(witness)`, la puerta
de auditoría verifica que el teorema nombrado realmente aplique al
operador nombrado. Por ejemplo, la clausura de autopublicación del
registro («`registry.publish(registry-cog)` reconstruye
`registry-cog`») debe declarar `FixpointClass { CompleteMetricSpace,
Contracting, Banach }` porque la monotonía de semver convierte cada
republicación en una contracción — las versiones solo crecen hacia
adelante.

### 6.2 Cogs no autorreferenciales {#6-2-non-self-referential-cogs}

Los cogs no autorreferenciales dejan `self_reference: None`. Este es
el caso habitual. El antipatrón AP-040 `SelfReferenceWithoutOperator`
se dispara cuando un cog se autorreferencia *implícitamente*
(`composes_with` se alcanza a sí mismo transitivamente o captura su
propia superficie de publicación) sin proporcionar el testigo.

## 7. `CveAxisMode` — indicador de presencia por eje {#7-cveaxismode-per-axis-presence-flag}

```verum
public type CveAxisMode is
    | Positive
    | Partial
    | Absent;
```

Se utiliza en la salida del paquete de auditoría para resumir el
estado de descarga por cog: cada uno de K / V / E se informa como
positivamente descargado, parcialmente descargado o ausente. La
puerta de auditoría lee tres valores `CveAxisMode` por cog y aplica
la escala de umbrales a partir del `Purpose` declarado del cog.

## 8. `CveClosure` — el registro de forma dual {#8-cveclosure-the-dual-form-record}

```verum
public type CveClosure is {
    constructive:        Maybe<Text>,
    verifiable_strategy: Maybe<VerifyStrategy>,
    executable:          Maybe<Text>,
};
```

La forma de descarga para los tres ejes CVE. Cada campo porta la
cita que respalda ese eje:

| Campo | Porta |
|---|---|
| `constructive`          | Cita del testigo constructivo (p. ej., ruta del artefacto de prueba) |
| `verifiable_strategy`   | Puntero a la rama de `VerifyStrategy` que descarga V (una de nueve: `BasicTypecheck`, `RefinementTypecheck`, `SmtBacked`, `KernelDischarge`, `MetaProgrammatic`, `RuntimeContract`, `ExternalProver`, `ManualReview`, `NoProof`) |
| `executable`            | Cita del artefacto de tiempo de ejecución (URL de despliegue, hash de binario, registro de reproducción) |

El campo `verifiable_strategy: Maybe<VerifyStrategy>` es el puente
hacia la escala de verificación de nueve estrategias existente en
Verum — véase [Protocolo de auditoría](../audit-protocol.md) §3.

## 9. Lectura y escritura de CVE — ejemplo completo {#9-reading-and-writing-cve-full-example}

Un cog gestor del registro que publica paquetes:

```verum
@arch_module(
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LCls,
    lifecycle:     Lifecycle.Theorem("v3.0"),
    declarations:  ShapeDeclarations {
        purpose: Some(Purpose {
            role:   "Registry publish-flow handler — Sigstore keyless pathway".to_text(),
            k_min:  CveThresholdK.TypedSchema,
            v_min:  CveThresholdV.TypecheckPlusTests,
            e_min:  CveThresholdE.DeployedInOneEnv,
        }),
        substrate:      Some(CognitiveSubstrate.ActionCentric),
        anchoring:      Some(FormalAnchoring.DistributedProtocols),
        e_sense:        Some(ExecutabilitySense.CurrentExecution),
        self_reference: Some(SelfReferenceWitness {
            operator:    "registry.publish(registry-cog)".to_text(),
            fixed_point: "the registry republishing itself".to_text(),
            fixpoint_class: FixpointClass {
                category:           FixpointCategory.CompleteMetricSpace,
                endomorphism_class: EndomorphismClass.Contracting,
                theorem:            FixpointTheorem.Banach,
            },
        }),
    },
    exposes:       [...],
    requires:      [...],
)
module verum_registry.http.handlers.publish;
```

Lectura de la declaración:

- El rol del cog es «gestor de flujo de publicación»; se compromete
  con los umbrales `(TypedSchema, TypecheckPlusTests,
  DeployedInOneEnv)`.
- Su sustrato es `ActionCentric` — la revisión se centra en lo que
  hace, no en sus tipos internos.
- Su anclaje es `DistributedProtocols` — las pruebas se apoyan en
  garantías de protocolo Sigstore / OIDC, no en Curry-Howard.
- Su sentido E es `CurrentExecution` — el cog está en producción en
  el momento de la declaración.
- Su testigo de autorreferencia es la clausura «registro publica
  registro», descargada por Banach porque la monotonía de semver
  hace contractivo al operador.

## 10. Etiquetas de diagnóstico estables {#10-stable-diagnostic-tags}

Cada primitiva CVE incluye una función auxiliar `_tag` para la
emisión del paquete de auditoría:

```verum
public fn executability_sense_tag(s: ExecutabilitySense) -> Text;
public fn cognitive_substrate_tag(s: CognitiveSubstrate)   -> Text;
public fn formal_anchoring_tag(a: FormalAnchoring)         -> Text;
public fn cve_threshold_k_tag(t: CveThresholdK)            -> Text;
public fn cve_threshold_v_tag(t: CveThresholdV)            -> Text;
public fn cve_threshold_e_tag(t: CveThresholdE)            -> Text;
public fn cve_axis_mode_tag(m: CveAxisMode)                -> Text;
public fn fixpoint_category_tag(f: FixpointCategory)       -> Text;
public fn endomorphism_class_tag(e: EndomorphismClass)     -> Text;
public fn fixpoint_theorem_tag(t: FixpointTheorem)         -> Text;
public fn fixpoint_class_tag(f: FixpointClass)             -> Text;
```

Cada etiqueta es estable entre versiones de Verum y se verifica
mediante pruebas de pin en [`cross-side-pin`](../cross-side-pin.md).
El JSON del paquete de auditoría utiliza estas etiquetas directamente
— añadir una nueva variante requiere actualizar la función de
etiqueta al unísono.

## 11. Valores predeterminados — qué ocurre cuando se omite CVE {#11-defaults-what-happens-when-cve-is-omitted}

Un cog que declara `@arch_module(...)` sin ningún campo
`declarations:` recibe:

| Campo | Valor predeterminado |
|---|---|
| `purpose`        | `None` (puerta de auditoría: eje K = piso `ReferenceImplBounded`) |
| `substrate`      | `None` (se presenta como valor predeterminado `AnalyticDecompositional` en tiempo de auditoría) |
| `anchoring`      | `None` (se presenta como valor predeterminado `CurryHowardLawvere` en tiempo de auditoría) |
| `e_sense`        | `None` (se presenta como valor predeterminado `StructuralReadiness` en tiempo de auditoría) |
| `self_reference` | `None` (puerta de auditoría: AP-040 solo se dispara si se detecta autorreferencia implícita) |

Esto significa que una declaración mínima
`@arch_module(lifecycle: Theorem("v0.1"))` es auditable pero
conservadora: cada eje CVE cae a su valor predeterminado más débil.
Los cogs que deseen una descarga más fuerte deben optar
explícitamente declarando los campos.

## 12. Autoaplicación — la maquinaria CVE se tipa a sí misma {#12-self-application-the-cve-machinery-types-itself}

Como toda primitiva de ATS-V, la maquinaria CVE se tipa a sí misma:
[`core.architecture.types`](https://github.com/verum-lang/verum/blob/main/core/architecture/types.vr)
declara `@arch_module(foundation: ZfcTwoInacc, stratum: LFnd,
lifecycle: Theorem("v0.1"))` — el cog que define `Purpose` *tiene*
su propio `Purpose`, el cog que define `CognitiveSubstrate` declara
su propio sustrato. La disciplina de testigos es la misma maquinaria
utilizada para verificarla.

Véase [autoaplicación](../self-application.md) para el marco de
operadores recursivos que permite que el verificador se verifique a
sí mismo.

## 13. Referencias cruzadas {#13-cross-reference}

- [Taxonomía de siete símbolos CVE de Lifecycle](../cve/seven-symbols.md)
- [Protocolo de auditoría de siete capas CVE](../cve/seven-layers.md)
- [Siete configuraciones CVE](../cve/seven-configurations.md)
- [Clausura de tres ejes CVE](../cve/three-axes.md)
- [Higiene de articulación — análisis profundo de `FixpointClass`](../cve/articulation-hygiene.md)
- [Crónica de revisiones arquitectónicas](../cve/architectural-revisions.md)
- [Protocolo de auditoría — escala de verificación del eje V](../audit-protocol.md)
- [Autoaplicación](../self-application.md)
- [Pruebas de pin entre lados](../cross-side-pin.md)
