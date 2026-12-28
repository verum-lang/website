---
sidebar_position: 15
title: "Autoaplicación — ATS-V anotado por ATS-V"
description: "ATS-V se tipa a sí mismo. Cada primitiva del sistema de tipos arquitectónicos se declara en un cog de Verum cuyo propio ModuleShape es comprobado por el mismo verificador de tipos arquitectónicos."
slug: "/es/docs/architecture-types/self-application"
locale: "es"
canonicalId: "architecture-types/self-application"
canonicalSha256: "a4b641d7a7935b9e"
---

# Autoaplicación — ATS-V anotado por ATS-V {#self-application-ats-v-annotated-by-ats-v}

Una afirmación de solidez en un sistema que clasifica a otros es más sólida
cuando *el sistema sobrevive a su propia clasificación*. Un sistema de tipos
arquitectónicos que no puede anotar sus propias primitivas es más débil que los
artefactos que pretende gobernar.

ATS-V es **autoaplicable**. Cada primitiva del sistema de tipos arquitectónicos
—`Capability`, `Boundary`, `Composition`, `Lifecycle`, `Foundation`, `Tier`,
`MsfsStratum` y `CveClosure`, agregadas en `ModuleShape` (espejo de
`verum_kernel::arch::Shape` en el núcleo)— se declara en módulos Verum cuyas
propias formas `@arch_module(...)` son comprobadas por el mismo verificador de
tipos arquitectónicos.

Esta página documenta la autoaplicación: qué cog declara los tipos de ATS-V,
qué afirma su forma, cómo se fundamenta la recursión sin circularidad y qué
registra `verum audit --arch-corpus`.

## 1. El cog que declara ATS-V {#1-the-cog-that-declares-ats-v}

Las primitivas de ATS-V residen en `core.architecture.types`. Su declaración
`@arch_module(...)` real y sus montajes en `core/architecture/types.vr`:

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum: MsfsStratum.LFnd,
    lifecycle: Lifecycle.Definition
)
module core.architecture.types;

mount core.prelude.{Maybe, List, Text};
mount core.io.{File};

public type Capability is
    | Read(ResourceTag)
    | Write(ResourceTag)
    | Exec(ExecTarget)
    | Escalate(PrivilegeRealm)
    | Spawn(TaskLifetime)
    | TimeBound(ExpirationPolicy)
    | Persist(PersistenceMedium)
    | Network(NetProtocol, NetDirection)
    | CustomCapability(Text);

public type Boundary is {
    messages_in: List<MessageType>,
    messages_out: List<MessageType>,
    capability_handoff: List<Capability>,
    invariants: List<BoundaryInvariant>,
    wire_encoding: WireEncoding,
    physical_layer: BoundaryPhysicalLayer,
};

public type Lifecycle is
    | Hypothesis(ConfidenceLevel)
    | Plan(Text)
    | Postulate(Text)
    | Definition
    | Conditional(List<Text>)
    | Theorem(Text)
    | Interpretation(Text)
    | Retracted(Text, Maybe<Text>)
    | Obsolete(Text, Maybe<Text>);
```

`core.architecture.types` —al igual que los módulos hermanos bajo `core/architecture/`
(`mod`, `types`, `capability_ontology`, `mtac`, `counterfactual`,
`adjunction`, `yoneda`, `composition`, `corpus`, `phase`, `parse`)— se
declara a sí mismo como `Lifecycle.Definition`, `Foundation.ZfcTwoInacc` y
`MsfsStratum.LFnd` (`anti_patterns` escribe `@arch_module(lifecycle = Lifecycle.Definition)`
y hereda los valores predeterminados `Foundation.ZfcTwoInacc` y
`MsfsStratum.LFnd` de `Shape::default_for_unannotated()`). Esa disciplina de
autoatestación se extiende a toda la biblioteca estándar: el **100 %** de los
archivos `.vr` con módulo bajo `core/` llevan declaraciones `@arch_module(...)`,
aplicadas estructuralmente por `pin_universal_arch_module_coverage_in_core` en
`crates/verum_kernel/tests/k_arch_v_alignment.rs`. El compilador comprueba estas
afirmaciones frente a cada módulo exactamente igual que comprueba cualquier otro
cog anotado.

## 2. La disciplina — sin vía de escape privilegiada {#2-the-discipline-no-privileged-escape}

**No existe ninguna vía de escape privilegiada**. El verificador de tipos
arquitectónicos que valida el código de aplicación también valida
`core.architecture.types` y sus módulos hermanos `core.architecture.*`.
Cualquier violación de forma en los módulos ATS-V de la biblioteca estándar
aflora a través de la misma canalización de diagnósticos que el código de
usuario.

Tres consecuencias concretas:

1. **Honestidad de ciclo de vida a nivel de definición.** Debido a que
   `core.architecture.types` define tipos y funciones auxiliares de datos puros
   en lugar de reclamar un teorema independiente sobre un cuerpo de prueba
   externo, declara `Lifecycle.Definition` (`[D]`), en consonancia con la
   taxonomía CVE donde las definiciones son constructivas y ejecutables con
   verificación trivial.
2. **Coherencia de fundamento frente a los montajes.** Su declaración
   `Foundation.ZfcTwoInacc` se comprueba frente a su par montado (`core.io`),
   que también ocupa `ZfcTwoInacc`.
3. **Disciplina del grafo entre cogs.** Los módulos aguas abajo en
   `core.architecture` —incluidos `anti_patterns`, `composition`, `corpus`,
   `phase`, `mtac`, `counterfactual`, `adjunction` y `yoneda`— montan
   `core.architecture.types` limpiamente sin ciclos (`AP-003`) ni regresiones de
   ciclo de vida (`AP-009`).

## 3. Por qué la autoaplicación es más que estética {#3-why-self-application-is-more-than-aesthetics}

Una primitiva que el propio ATS-V necesita pero no puede expresar en su propia
superficie señalaría un vocabulario incompleto. La autoaplicación comprueba que
las primitivas canónicas son suficientes para describir los propios módulos de
ATS-V.

Tres comprobaciones concretas:

### 3.1 Prueba: ¿puede ATS-V expresar su propio carácter fundacional? {#3-1-test-can-ats-v-express-its-own-foundational-character}

`core.architecture.types` declara `Foundation.ZfcTwoInacc` y
`MsfsStratum.LFnd`. No se requiere ninguna variante especial de fundamento o
estrato para tipar los propios módulos de ATS-V.

### 3.2 Prueba: ¿puede ATS-V expresar su propia disciplina de capacidades? {#3-2-test-can-ats-v-express-its-own-capability-discipline}

`core.architecture.types` define tipos de datos puros y funciones auxiliares
totales (`tier_tag`, `tier_compatible_with`, `lifecycle_rank`,
`stratum_is_admissible`, `foundation_directly_subsumed_by` y anclajes de
solidez) sin exponer ni requerir capacidades ambientales. Omitir `exposes` y
`requires` (que por defecto son listas vacías con indicadores de presencia no
declarada en `CapabilityFieldPresence`) expresa esto directamente.

### 3.3 Prueba: ¿puede ATS-V expresar sus propias reglas de composición? {#3-3-test-can-ats-v-express-its-own-composition-rules}

`core.architecture.types` monta `core.io` y es montado por los demás submódulos
`core.architecture.*`. El grafo acíclico de composición estándar, la
compatibilidad de fundamentos y las reglas de ordenación de ciclo de vida tipan
estas relaciones sin exenciones.

## 4. Fundamentación de la recursión sin circularidad {#4-the-recursion-grounded-by-lifecycle-theorem}

La autoaplicación sería circular si la solidez del verificador dependiera de
ejecutar las mismas definiciones Verum que se están comprobando. La recursión
queda fundamentada por dos fronteras estructurales:

1. **`Lifecycle.Definition` evita afirmaciones de prueba circulares.**
   `core.architecture.types` declara `[D]` `Definition` en lugar de un `[T]`
   `Theorem` autorreferencial sin fundamento. Sus anclajes de solidez de datos
   puros (`lifecycle_rank_strict_order_holds`,
   `stratum_l_abs_unique_inadmissible`, `foundation_canonical_inclusions_hold`,
   `tier_check_runs_nothing`) son funciones totales decidibles sobre esas
   definiciones.
2. **La base confiable del verificador es independiente.** Los tipos de
   superficie de ATS-V viven en Verum (`core/architecture/*.vr`), mientras que
   el analizador arquitectónico, el álgebra de composición y el verificador de
   antipatrones están implementados en Rust en
   `crates/verum_kernel/src/arch*.rs`. El núcleo en Rust es auditable de forma
   independiente y los módulos en Verum reflejan sus tipos.

La recursión es, por tanto, de *autodescripción* (los módulos de superficie de
ATS-V llevan anotaciones ATS-V válidas comprobadas por el compilador) y no de
*arranque circular* (el núcleo no depende del espejo en Verum para validarse a
sí mismo).

## 5. La perspectiva CVE de siete capas {#5-the-cve-seven-layer-perspective}

La autoaplicación es una pregunta CVE-L6: *¿satisface el marco la disciplina
C-V-E cuando se aplica a sí mismo?* Véase
[CVE — higiene de articulación](./cve/articulation-hygiene.md) para las reglas
L6 de prohibición de registros.

Para `core.architecture.types` en `[D]` `Definition`:

- **C (Constructivo):** las primitivas y los auxiliares de datos puros se
  realizan directamente como tipos y funciones Verum.
- **V (Verificable):** el módulo es comprobado por ATS-V durante la compilación
  y fijado contra el núcleo en Rust mediante pruebas de alineación.
- **E (Ejecutable):** los tipos y funciones auxiliares de datos puros se
  compilan y ejecutan como código estándar de la biblioteca estándar de Verum.

## 6. El registro en la crónica de auditoría {#6-the-audit-chronicle-s-record}

`verum audit --arch-corpus` recorre cada archivo `.vr` anotado del proyecto y de
`core/`, construye el grafo global de montajes entre cogs, ejecuta
`check_all_anti_patterns` por cog y escribe
`target/audit-reports/arch-corpus.json`. Cada entrada de cog en `cogs` sigue el
esquema emitido por `audit_arch_corpus_with_format`:

```json
{
  "cog": "core.architecture.types",
  "foundation": "zfc_two_inacc",
  "stratum": "l_fnd",
  "lifecycle_tag": "definition",
  "mount_count": 2,
  "annotated_mount_count": 1,
  "violation_count": 0,
  "violations": []
}
```

El informe contenedor registra `schema_version`, `kernel_version`, `discipline`
(`"ats_v_arch_corpus"`), `load_bearing` (`true` si y solo si
`total_violation_count == 0`), `annotated_cog_count`, `total_violation_count`,
`violations_by_code` y `cogs`. El informe de corpus trata
`core.architecture.types` con exactamente el mismo esquema y las mismas
comprobaciones de violaciones que cualquier otro cog anotado: no existe ningún
indicador de exención especial.

## 7. El espejo del lado del núcleo {#7-the-kernel-side-mirror}

Los módulos `core.architecture.*` del lado Verum reflejan los módulos de Rust
bajo `crates/verum_kernel/src/arch*.rs` (`arch`, `arch_parse`,
`arch_anti_pattern`, `arch_composition`, `arch_corpus`, `arch_phase`,
`arch_mtac`, `arch_counterfactual`, `arch_adjunction`, `arch_yoneda`). El
conjunto de pruebas de alineación entre lados en
`crates/verum_kernel/tests/k_arch_v_alignment.rs` verifica las listas de
variantes, funciones auxiliares, entradas de la ontología de capacidades y
nombres de axiomas de descargo del núcleo en ambos lados.

El lado del núcleo es la *base confiable* que realiza la comprobación
arquitectónica; el lado Verum es la *superficie de autoaplicación* disponible
para las bibliotecas de Verum y las herramientas de auditoría. Cualquier
divergencia entre ambos se manifiesta como un fallo en `k_arch_v_alignment`.

## 8. El cierre final {#8-the-final-closure}

La autoaplicación cierra la disciplina del marco: cada cog anotado declara su
`ModuleShape`, el núcleo comprueba esa forma frente al catálogo de antipatrones
y las violaciones afloran como diagnósticos con código RFC (`ATS-V-AP-NNN`).
ATS-V incluye sus propios módulos de la biblioteca estándar en esa comprobación
en lugar de eximirlos.

## 9. Referencias cruzadas {#9-cross-references}

- [Vista general de Arquitectura-como-Tipos](./index.md) — el marco aplicado al
  código de usuario.
- [Las ocho primitivas arquitectónicas](./primitives/overview.md) — el conjunto
  canónico que ejercita la autoaplicación.
- [CVE — higiene de articulación](./cve/articulation-hygiene.md) — la
  disciplina L6 de prohibición de registros que satisface la autoaplicación.
- [Protocolo de auditoría](./audit-protocol.md) — el flujo de trabajo de
  auditoría y los informes de corpus.
