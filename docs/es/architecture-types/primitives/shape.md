---
sidebar_position: 9
title: "Shape — portador agregado"
description: "El registro Shape: el agregado de cada primitiva arquitectónica que declara un cog. Lectura y escritura de shapes mediante @arch_module."
slug: "/es/docs/architecture-types/primitives/shape"
locale: "es"
canonicalId: "architecture-types/primitives/shape"
canonicalSha256: "e7692aa3c7b09818"
---

# Shape — portador agregado {#shape-aggregate-carrier}

Un **Shape** en ATS-V es el portador agregado: el registro de 13 campos
que contiene *cada* primitiva arquitectónica que declara un cog,
empaquetada como un único valor tipado. `Shape` es lo que lee el
verificador de tipos arquitectónicos, lo que consumen las puertas de
auditoría y aquello sobre lo que razona el álgebra de composición del
proyecto.

Si solo lee un análisis en profundidad de ATS-V, este es el indicado
para completar el panorama: conecta todas las primitivas entre sí.

## 1. El registro Shape {#1-the-shape-record}

El portador de la biblioteca estándar es
`core.architecture.types.ModuleShape`. El compilador utiliza
`verum_kernel::arch::Shape`. Ambos conservan la presencia de los campos
de capacidad por separado de las listas de capacidades almacenadas y
portan los 13 campos al unísono:

| Campo | Tipo | Qué transporta |
|-------|------|----------------|
| `exposes` | `List<Capability>` | Capacidades ofrecidas a otros componentes |
| `requires` | `List<Capability>` | Capacidades requeridas restringidas frente a la inferencia de uso del cuerpo |
| `capability_fields` | `CapabilityFieldPresence` | Si se redactaron `requires` y `exposes`, incluidas listas vacías |
| `preserves` | `List<BoundaryInvariant>` | Invariantes de frontera que el cog declara respetar |
| `consumes` | `List<Text>` | Entradas acotadas de gasto de recursos (`<resource>/<positive_int> <unit>`) |
| `at_tier` | `Tier` | Ubicación de ejecución |
| `foundation` | `Foundation` | Perfil metateórico |
| `stratum` | `MsfsStratum` | Estrato de admisibilidad lógica |
| `cve_closure` | `CveClosure` | Terna de descargo C / V / E |
| `lifecycle` | `Lifecycle` | Estado de maduración en los 7 símbolos CVE |
| `composes_with` | `List<Text>` | Nombres de los cogs pares de composición saliente |
| `strict` | `Bool` | Si se aplican reglas de análisis sintáctico y antipatrones de modo estricto |
| `declarations` | `Maybe<ShapeDeclarations>` | Declaraciones CVE opcionales (`purpose`, `substrate`, `anchoring`, `e_sense`, `self_reference`) |

La octava primitiva de ATS-V —*Boundary*
(`core.architecture.types.Boundary`)— empareja `preserves` en
`ModuleShape` con los tipos de mensajes del cog (`messages_in`,
`messages_out`), `capability_handoff`, `wire_encoding` y
`physical_layer`.

## 2. La terna CveClosure {#2-the-cveclosure-triple}

`ModuleShape.cve_closure` resume las citas de descargo del eje CVE del
cog como un registro:

```verum
public type CveClosure is {
    constructive:        Maybe<Text>,
    verifiable_strategy: Maybe<VerifyStrategy>,
    executable:          Maybe<Text>,
};
```

Tres campos, cada uno con tipo `Maybe`:

- **`constructive`** — `Maybe.Some(path)` que nombra la función o
  constructor que produce el testigo constructivo; `Maybe.None` si está
  ausente.
- **`verifiable_strategy`** — `Maybe.Some(strategy)` que selecciona uno
  de los nueve peldaños ordenados de `VerifyStrategy` (`Runtime`,
  `Static`, `Fast`, `Formal`, `Proof`, `Thorough`, `Reliable`,
  `Certified`, `Synthesize`) de la
  [escalera de verificación](../../verification/gradual-verification.md);
  `Maybe.None` en caso contrario.
- **`executable`** — `Maybe.Some(entry_or_command)` que nombra el punto
  de entrada ejecutable o comando de compilación/auditoría; `Maybe.None`
  en caso contrario.

Dentro de `@arch_module(...)`, `verum_kernel::arch_parse::parse_arch_module`
acepta tanto la escritura de registro `cve_closure: CveClosure { ... }`
como los tres campos planos `cve_closure_C`, `cve_closure_V_strategy` y
`cve_closure_E`. Los auxiliares `cve_closure_degree(cve) -> Int` (0..=3)
y `cve_closure_is_fully_closed(cve) -> Bool` inspeccionan directamente
la terna. Omitir cualquier eje en modo `strict: true` o en un cog
`Lifecycle.Theorem(...)` dispara
[`AP-010 CveIncomplete`](../anti-patterns/classical.md#ap-010).

## 3. El indicador `strict` {#3-the-strict-flag}

`ModuleShape.strict: Bool` controla la aplicación arquitectónica
estricta. Valor predeterminado: `false`.

En modo `strict: true`:

- **Clausura CVE en tiempo de análisis sintáctico**: `parse_arch_module`
  exige los tres campos de clausura CVE (`cve_closure_C`,
  `cve_closure_V_strategy`, `cve_closure_E`, o un registro completo
  `cve_closure: CveClosure { ... }`); omitir cualquiera de ellos lanza
  `ArchParseError.MissingRequired`.
- **Estado transitorio prohibido**: `Lifecycle.Interpretation` se
  rechaza mediante
  [`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035).
- **Declaraciones CVE obligatorias**: omitir `declarations.purpose`
  dispara
  [`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037);
  para `Lifecycle.Theorem(...)`, omitir `declarations.substrate` dispara
  [`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038).
- **Promoción de severidad**: cuatro comprobaciones que emiten `Warning`
  en modo suave —`AP-001 CapabilityEscalation`,
  `AP-034 HypothesisWithoutMaturationPlan`,
  `AP-039 AnchoringOverextension` y
  `AP-040 SelfReferenceWithoutOperator`— ascienden a `Error`.

`strict: true` es la configuración recomendada para cogs maduros de
producción; las bases de código pueden habilitarlo de forma incremental
cog a cog.

## 4. El atributo `@arch_module(...)` — superficie completa {#4-the-archmodule-attribute-full-surface}

```verum
@arch_module(
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LFnd,
    lifecycle:     Lifecycle.Theorem("v3.2"),
    at_tier:       Tier.Aot,
    exposes:       [
        Capability.Write(ResourceTag.Database("settlement")),
    ],
    requires:      [
        Capability.Read(ResourceTag.Database("ledger")),
        Capability.Write(ResourceTag.Database("settlement")),
        Capability.Network(NetProtocol.Grpc, NetDirection.Outbound),
        Capability.Read(ResourceTag.Logger),
    ],
    preserves:     [
        BoundaryInvariant.AllOrNothing,
        BoundaryInvariant.AuthenticatedFirst,
        BoundaryInvariant.BackpressureHonoured,
    ],
    consumes:      ["randomness/16 bytes"],
    composes_with: ["payment.fraud", "payment.audit"],
    cve_closure:   CveClosure {
        constructive:        Maybe.Some("payment.settlement.settle"),
        verifiable_strategy: Maybe.Some(VerifyStrategy.Certified),
        executable:          Maybe.Some("verum build"),
    },
    declarations:  ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:  "Payment settlement ledger commit and fraud-check coordinator",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
        e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
        self_reference: Maybe.None,
    },
    strict:        true,
)
module payment.settlement;
```

En modo suave, cada campo es opcional y toma por defecto
`shape_default_for_unannotated()` (en el núcleo `verum_kernel::arch::Shape::default_for_unannotated()`):

| Campo | Valor predeterminado |
|-------|----------------------|
| `foundation` | `Foundation.ZfcTwoInacc` |
| `stratum` | `MsfsStratum.LFnd` |
| `lifecycle` | `Lifecycle.Plan("unspecified")` |
| `at_tier` | `Tier.MultiTier([Tier.Interp, Tier.Aot])` |
| `exposes` | Restricción omitida (`capability_fields.exposes == false`); lista almacenada `[]` |
| `requires` | Restricción omitida (`capability_fields.requires == false`); lista almacenada `[]` |
| `preserves` | `[]` |
| `consumes` | `[]` |
| `composes_with` | `[]` (no se declaran pares de composición salientes) |
| `cve_closure` | todos `Maybe.None` |
| `strict` | `false` |
| `declarations` | `Maybe.None` |

`core.architecture.parse.arch_module_canonical_fields()` fija los 13
nombres de campo base del atributo (`exposes`, `requires`, `preserves`,
`consumes`, `at_tier`, `foundation`, `stratum`, `lifecycle`,
`cve_closure_C`, `cve_closure_V_strategy`, `cve_closure_E`,
`composes_with`, `strict`), y `parse_arch_module` acepta adicionalmente
los campos de registro `cve_closure` y `declarations`. Repetir un nombre
de campo o adjuntar dos atributos `@arch_module` a una misma frontera de
módulo falla en `parse_arch_module` con `ArchParseError.DuplicateDeclaration`
(un error de análisis sintáctico en el lado del núcleo).

El analizador conserva si cada campo de capacidad estuvo presente. Un
`requires: []` explícito restringe las capacidades requeridas al
conjunto vacío; omitir el campo no formula tal afirmación. `exposes`
tiene su propio indicador de presencia. El portador `ModuleShape` de
Verum conserva ambos indicadores en `capability_fields`; una lista
inferida no se convierte en intención redactada.

Un cog sin `@arch_module(...)` supera de forma vacua las comprobaciones
arquitectónicas, y `verum audit --arch-coverage` lo comunica como una
brecha de cobertura de anotaciones.

## 5. Cómo se comprueba el Shape {#5-how-the-shape-is-checked}

La fase ATS-V (`crates/verum_compiler/src/pipeline/ats_v_phase.rs`, que
invoca `verum_kernel::arch_phase::run_arch_phase_one_with`) verifica el
Shape frente al cuerpo del cog y al registro de pares en cinco etapas:

1. **Análisis sintáctico del atributo.** `parse_arch_module` valida cada
   nombre de campo (`UnknownField` con sugerencia ortográfica), forma
   del valor (`InvalidValue`), ortografía de variante (`UnknownVariant`),
   unicidad (`DuplicateDeclaration`) y presencia de CVE en modo estricto
   (`MissingRequired`).
2. **Cuerpo frente a Shape.** La inferencia transitiva de capacidades
   basada en filas compara las capacidades inferidas del cuerpo con una
   restricción `requires` redactada explícitamente
   (`AP-001 CapabilityEscalation`). Un `requires` omitido permanece sin
   restricción; `exposes` describe una superficie ofrecida y nunca
   amplía los permisos del cuerpo. Las llamadas no resueltas permanecen
   visibles en lugar de adivinarse. AT-5 valida el formato de `consumes`
   (`<resource>/<positive_int> <unit>` con `unit ∈ {bytes, ops, ms, ns}`,
   de lo contrario `AP-025 DeclarationDrift`), y los recolectores de
   honestidad de pruebas comprueban `AP-041`..`AP-046`.
3. **Comprobaciones entre cogs pares y transitivas.** Los pares
   `composes_with` resueltos y el registro de shapes de la sesión
   alimentan `AP-004` (mezcla de niveles), `AP-005` / `AP-019`
   (compatibilidad directa y transitiva de fundamentos),
   `AP-009` / `AP-024` (ordenamiento directo y transitivo de ciclo de
   vida), `AP-026` (constructos del cuerpo de fundamentos ajenos en
   `phase_ats_v`) y `AP-033` (citas retractadas). La detección de ciclos
   (`AP-003`) se ejecuta en `verum audit --arch-corpus` sobre las aristas
   `mount` resueltas (aún no está cableada en `phase_ats_v`).
4. **Clausura CVE e higiene de articulación.** `AP-010` comprueba la
   completitud de la clausura CVE (incondicionalmente para
   `Lifecycle.Theorem` y para todos los cogs con `strict: true`); en
   `phase_ats_v`, `AP-034` (que actualmente se dispara en cada
   `Lifecycle.Hypothesis` porque `@plan` está sin cablear), `AP-035`
   (`strict: true`), `AP-037` (`Purpose`) y `AP-038`
   (`CognitiveSubstrate`) se ejecutan directamente, mientras que
   `AP-036` (`observer_role_register_mismatches`), `AP-039` (fundamentos
   no CHL) y `AP-040` (`self_module_path`) residen en
   `verum_kernel::arch_anti_pattern` y aún no son rellenados por
   `phase_ats_v`.
5. **Estrato y honestidad de pruebas.** `AP-011` rechaza
   `MsfsStratum.LAbs`, y `AP-041`..`AP-046` rechazan contratos vacuos,
   admisiones silenciosas, testigos `Bool` desnudos, testigos de no
   vacuidad faltantes, axiomas sin certificar y controles negativos
   faltantes.

Cada infracción porta un código RFC estable `ATS-V-AP-NNN`, un mensaje
legible por humanos y una corrección sugerida.

## 6. Lectura de los Shapes de un proyecto {#6-reading-a-project-s-shapes}

Cuatro superficies CLI inspeccionan Shapes en archivos individuales y en
corpus completos:

- **`verum arch query --at FILE [--json]`** — imprime filas de
  capacidades inferidas, la fijación redactada `requires`, `exposes`,
  escaladas, derechos muertos (`dead_rights`) y llamadas locales no
  resueltas.
- **`verum arch check FILE [--strict] [--format json]`** — ejecuta la
  fase ATS-V sobre un archivo `.vr`.
- **`verum audit --arch-coverage`** — comunica la densidad de adopción
  de `@arch_module(...)` en los archivos `.vr` dentro de
  `target/audit-reports/arch-coverage.json`.
- **`verum audit --arch-corpus [--format json]`** — recorre cada cog
  anotado, ejecuta el análisis entre cogs y escribe
  `target/audit-reports/arch-corpus.json`:

```text
$ verum audit --arch-corpus

ATS-V whole-corpus cross-cog architectural analysis
─────────────────────────────────────────────────────
  N annotated cogs walked; 0 cross-cog violations.

  Cog                                       Foundation      Stratum   Mounts   Violations
  ────────────────────────────────────────  ──────────────  ────────  ───────  ──────────
  payment.settlement                        zfc_two_inacc   l_fnd     3        0
  payment.fraud                             zfc_two_inacc   l_fnd     1        0
  ...

✓ ATS-V whole-corpus analysis: 0 anti-pattern violations across N cogs.

Report: target/audit-reports/arch-corpus.json
```

## 7. Acceso programático {#7-programmatic-access}

Ambos lados exponen accesores alineados (anclados por
[`cross-side-pin`](../cross-side-pin.md)):

**Lado del núcleo (`verum_kernel::arch::Shape`):**

- `Shape::default_for_unannotated()` — construye el shape base sin
  anotaciones.
- `shape.required_capability_constraint() -> Maybe<&[Capability]>` —
  `Some(&[])` cuando se redactó explícitamente `requires: []`; `None`
  cuando se omitió.
- `shape.exposed_capability_constraint() -> Maybe<&[Capability]>` —
  restricción `exposes` redactada (nunca otorga uso en el cuerpo).
- `shape.lifecycle.meta()`, `.cve_glyph()`, `.tag()`, `.rank()`,
  `.is_mature_corpus_forbidden()` — proyecciones de ciclo de vida.

**Lado de Verum (`core.architecture.types`):**

- `shape_default_for_unannotated() -> ModuleShape`
- `lifecycle_tag`, `lifecycle_cve_glyph`, `lifecycle_rank`,
  `lifecycle_is_mature_corpus_forbidden`
- `cve_closure_degree`, `cve_closure_is_fully_closed`
- `capability_tag`, `foundation_tag`, `stratum_tag`, `tier_tag`

Las herramientas que consumen informes de auditoría deberían utilizar
estos accesores en lugar de volver a derivar cadenas de etiquetas o
rangos.

## 8. Borrado de Shape e inspección de manifiesto AOT {#8-shape-erasure-and-aot-manifest-inspection}

`ModuleShape` se comprueba estáticamente en tiempo de compilación: **no
existe representación por llamada en tiempo de ejecución** y la
sobrecarga de despacho en tiempo de ejecución sobre las llamadas a
función es cero.

Para auditoría de cadena de suministro sin archivos fuente, el generador
de código AOT (`verum_codegen`) incrusta un manifiesto JSON de solo
lectura `VERUM_SHAPE_MANIFEST_v1` (`schema_version`, `tool_version`,
módulos fijados y superficie de capacidades inferida) en una sección
dedicada de los binarios AOT compilados. Inspeccione cualquier binario
AOT compilado directamente con:

```bash
verum inspect ./target/release/my_app
verum inspect ./target/release/my_app --json
```

Esto permite a los auditores verificar qué declaró un artefacto
compilado y qué capacidades se infirieron de él sin necesitar los
fuentes `.vr` originales, añadiendo sobrecarga de ejecución cero por
llamada.

## 9. Referencias cruzadas {#9-cross-references}

- [Capability](./capability.md) · [Boundary](./boundary.md) ·
  [Composition](./composition.md) · [Lifecycle](./lifecycle.md) ·
  [Foundation](./foundation.md) · [Tier](./tier.md) ·
  [Stratum](./stratum.md) — las siete primitivas tipadas que agrega
  Shape.
- [Primitivas CVE](./cve.md) — `ShapeDeclarations` y `CveClosure`.
- [Primitivas Corpus](./corpus.md) — invariantes entre cogs sobre
  Shapes.
- [Vista general de CVE](../cve/overview.md) — el marco subyacente de la
  terna CveClosure.
- [Vista general de antipatrones](../anti-patterns/overview.md) — los 46
  patrones (`AP-001`..`AP-046`) que consumen Shapes.
- [Protocolo de auditoría](../audit-protocol.md) — el ejecutor de
  puertas.
- [Tres ejes ortogonales](../orthogonality.md) — capacidad frente a
  propiedad frente a contexto.
