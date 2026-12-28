---
sidebar_position: 4
title: "Composition — álgebra de composición de cogs"
description: "La primitiva Composition: cómo se componen los cogs, las leyes de conservación y la disciplina de composes_with."
slug: "/es/docs/architecture-types/primitives/composition"
locale: "es"
canonicalId: "architecture-types/primitives/composition"
canonicalSha256: "f08de1201b04dbe2"
---

# Composition — álgebra de composición de cogs {#composition-cog-composition-algebra}

Una **composición** en ATS-V es la relación tipada entre dos cogs en la
que uno se compone con (monta / cita) el otro. En la superficie
declarativa de `ModuleShape`, Composition aparece como un único campo de
lista:

```verum
composes_with: List<Text>,    // nombres de cogs pares con los que se compone este cog
```

Detrás de ese campo yace un **álgebra de composición** tipada `A ⊗ B`
implementada en `verum_kernel::arch_composition` y reflejada en
`core.architecture.composition`: qué cogs pueden componerse legalmente,
cómo se combinan las capacidades y metadatos a través de la frontera y
qué invariantes debe satisfacer el grafo resultante.

## 1. El campo `composes_with` {#1-the-composeswith-field}

Cada cog declara los cogs pares con los que se compone mediante
`@arch_module(composes_with: [...])`:

```verum
@arch_module(
    composes_with: ["my_app.crypto", "my_app.config"],
)
module my_app.payment.checkout;
```

Dos regímenes gobiernan `composes_with`:

- **`composes_with: ["a", "b", "c"]`** — lista explícita de pares. La
  fase ATS-V y los verificadores entre cogs resuelven `"a"`, `"b"` y
  `"c"` en el registro de shapes de la sesión para comprobar la
  compatibilidad directa y transitiva de fundamentos
  (`AP-005` / `AP-019`), el ordenamiento de ciclo de vida
  (`AP-009` / `AP-024`), la compatibilidad de niveles (`AP-004`) y las
  citas retractadas (`AP-033`). La aciclicidad (`AP-003` /
  `CorpusInvariant.NoCircularDependencies`) reside en
  `verum_kernel::arch_anti_pattern` y `verum_kernel::arch_corpus`
  (todavía no conectada en `phase_ats_v` desde `composes_with`).
- **`composes_with: []` (u omitido)** — no se declaran pares de
  composición salientes (`shape_default_for_unannotated()` inicializa
  `composes_with` a `[]`). En el nivel de auditoría de corpus,
  `verum audit --arch-corpus` construye su `composes_graph` para
  `AP-003` a partir de aristas `mount` resueltas en los archivos `.vr`
  (en lugar de partir de declaraciones `composes_with`, y sin invocar
  `verify_corpus`).

## 2. El grafo de composición {#2-the-composition-graph}

En un proyecto, las declaraciones `composes_with` impulsan las
comprobaciones de pares mientras que `verum audit --arch-corpus`
construye el grafo de ciclos de `AP-003` a partir de aristas `mount`
resueltas en los archivos `.vr`. Juntos modelan el grafo dirigido de
dependencias: una arista del cog `A` al cog `B` registra que `A` depende
de `B` o se compone con `B`.

El grafo es el *esqueleto arquitectónico* del proyecto. Importan tres
propiedades:

1. **Aciclicidad.** El grafo debe ser un DAG. Un cog que participe en un
   ciclo dispara
   [`AP-003 DependencyCycle`](../anti-patterns/classical.md#ap-003), y la
   comprobación a nivel de corpus
   [`CorpusInvariant.NoCircularDependencies`](./corpus.md#2-1-nocirculardependencies)
   detecta ciclos multisalto en todo el grafo.
2. **Disciplina de entrega de capacidades.** En la composición por pares
   `A ⊗ B`, cada capacidad de `B.requires` debe quedar satisfecha por
   `A.exposes` (`B.requires ⊆ A.exposes`); cualquier capacidad faltante
   dispara
   [`AP-018 MissingHandoff`](../anti-patterns/articulation.md#ap-018).
   Véase [Primitiva Capability](./capability.md#3-capability-conservation-across-composition).
3. **Clausura bajo el ordenamiento de ciclo de vida.** Si `A` cita a `B`
   y el `Lifecycle` de `A` tiene rango `R`, entonces el `Lifecycle` de
   `B` debe tener rango `≥ R` (directa: `AP-009`; transitiva: `AP-024`).
   Véase [Primitiva Lifecycle](./lifecycle.md#3-lifecycle-ordering-and-citation-discipline).

Estas comprobaciones forman la disciplina estructural del *álgebra de
composición*.

## 3. Los cuatro movimientos canónicos de composición {#3-the-four-canonical-composition-moves}

El [analizador de adjunciones](../adjunctions.md)
(`core.architecture.adjunction`, espejo de
`verum_kernel::arch_adjunction`) clasifica las refactorizaciones
arquitectónicas en cuatro pares adjuntos canónicos `F ⊣ G` (más
`CustomAdjunction(Text)`):

| Par adjunto (`CanonicalAdjunction`) | Avance (`F`) / Retroceso (`G`) | Reconocedor de delta de shape |
|-------------------------------------|--------------------------------|-------------------------------|
| **`InlineExtract`** | `Inline ⊣ Extract` | El grado de composición disminuye / aumenta |
| **`SpecialiseGeneralise`** | `Specialise ⊣ Generalise` | El fundamento y el estrato permanecen estables mientras se especializa / generaliza |
| **`DecomposeCompose`** | `Decompose ⊣ Compose` | `composes_with` crece / se reduce cuando un cog se divide o fusiona a lo largo de una costura |
| **`StrengthenWeaken`** | `Strengthen ⊣ Weaken` | `preserves` crece / se reduce |

Cada movimiento porta un manifiesto de cobertura de
preservación/ganancia verificado por `analyze_refactoring` y documentado
en [adjunciones](../adjunctions.md).

## 4. Flujo de capacidades entre cogs {#4-cross-cog-capability-flow}

Cuando `compose(A, B)` (`A ⊗ B`) evalúa dos shapes en
`verum_kernel::arch_composition`, hace cumplir la entrega de capacidades
y calcula de manera determinista los campos del `ModuleShape` compuesto:

```text
   A exposes:  [Cap1, Cap2]         A requires: [Cap0]
   B exposes:  [Cap3]               B requires: [Cap1]
                        │
                        │ A ⊗ B  (requires B.requires ⊆ A.exposes)
                        ▼
   Composed (A ⊗ B):
     exposes  = (A.exposes ∪ B.exposes) \ (B.requires ∩ A.exposes) = [Cap2, Cap3]
     requires = A.requires ∪ (B.requires \ A.exposes)              = [Cap0]
```

En concreto, `compose(A, B)` aplica las siguientes reglas de fusión:

- **`exposes`**: unión de `A.exposes` y `B.exposes`, menos las
  capacidades de `A.exposes` que `B.requires` consumió (esas pasan a ser
  entregas internas y dejan de exponerse externamente).
- **`requires`**: `A.requires` unido a cualquier `B.requires` no
  satisfecho por `A.exposes` (cuando la regla 1 tiene éxito, todo
  `B.requires` queda satisfecho por `A.exposes`, de modo que `requires`
  es igual a `A.requires`).
- **`preserves`**, **`consumes`**, **`composes_with`**: unión de tipo
  conjunto de ambos lados (las entradas fusionadas de `preserves` siguen
  siendo declaraciones y no demuestran por sí solas preservación
  conductual).
- **`foundation`**: el fundamento más específico bajo
  `directly_subsumed_by` (`Mltt ⊑ Cic`, `Hott ⊑ Cubical`).
- **`at_tier`**: intersección de niveles (`compose_tiers`); un nivel
  concreto estrecha un conjunto `MultiTier`, y dos conjuntos `MultiTier`
  se intersecan.
- **`stratum`**: ínfimo (*meet*) en `LFnd < LCls < LClsTop` (`LAbs` es
  rechazado).
- **`lifecycle`**: el ciclo de vida de menor rango
  (`min(A.rank, B.rank)`: la composición es solo tan madura como su
  miembro más débil).
- **`cve_closure`**: ínfimo en todos los ejes (cada eje está cerrado
  solo si ambos lados lo cierran; `verifiable_strategy` toma la
  estrategia de menor rango).
- **`strict`**: Y lógico (`A.strict && B.strict`).
- **`capability_fields`**: `CapabilityFieldPresence { requires: false,
  exposes: false }` porque la composición deriva valores en lugar de
  redactar una nueva declaración.

Cualquier capacidad de `B.requires` ausente en `A.exposes` rechaza
`A ⊗ B` con
[`AP-018 MissingHandoff`](../anti-patterns/articulation.md#ap-018).
A nivel del cuerpo del cog y multisalto,
[`AP-001 CapabilityEscalation`](../anti-patterns/classical.md#ap-001) y
[`AP-022 CapabilityLaundering`](../anti-patterns/articulation.md#ap-022)
protegen frente al uso no declarado en el cuerpo y a la escalada de
privilegios multisalto.

## 5. La ley de asociatividad {#5-the-associativity-law}

La composición arquitectónica está diseñada para ser **asociativa** para
ternas compatibles por pares:

```text
   (A ⊗ B) ⊗ C   ≡   A ⊗ (B ⊗ C)
```

Agrupar con paréntesis de forma distinta una terna compatible debe
coincidir en los campos de shape resultantes (`foundation`, `stratum`,
`tier`, `strict`, `lifecycle`). Esto importa especialmente cuando macros
o flujos de compilación multicog ensamblan composiciones de forma
mecánica.

En el lado de Verum, `core.architecture.composition` declara el puente
de descargo del núcleo `kernel_arch_composition_associative`; en el lado
del núcleo, las pruebas unitarias y de propiedades sobre
`verum_kernel::arch_composition` ejercitan directamente el álgebra de
metadatos (las pruebas de propiedades validan el comportamiento de los
metadatos del álgebra, en lugar de demostrar refinamiento conductual de
las implementaciones compuestas). Un fallo no constituye un código
`AP-NNN` separado en el catálogo canónico de 46 patrones
(`AP-001`..`AP-046`): hace fallar directamente el conjunto de pruebas de
composición del núcleo.

## 6. El elemento identidad {#6-the-identity-element}

El shape unitario trivial es `shape_default_for_unannotated()`
(`verum_kernel::arch::Shape::default_for_unannotated()`):

- `exposes: []`, `requires: []`, `preserves: []`, `consumes: []`,
  `composes_with: []`
- `at_tier: Tier.MultiTier([Tier.Interp, Tier.Aot])`
- `foundation: Foundation.ZfcTwoInacc`
- `stratum: MsfsStratum.LFnd`
- `strict: false`, `declarations: Maybe.None`

Componer dos shapes predeterminados tiene éxito de forma trivial
(`compose(u, u)` devuelve `CompositionResult.Composed(...)`), y componer
un cog no anotado con cualquier shape ZFC/LFnd compatible no añade
nuevos requisitos ni exposiciones de capacidades.

## 7. Composición de paquetes de cogs frente a composición en el árbol de fuentes {#7-cog-package-composition-vs-source-tree-composition}

El campo `composes_with` se basa en el *nombre del cog*, no en la ruta
de archivo. Se aplican las mismas reglas de composición tanto si el cog
compuesto reside en:

- El mismo árbol de fuentes (cog local).
- Una dependencia del espacio de trabajo (cog hermano).
- Un paquete de cog descargado del registro (cog remoto).

El verificador arquitectónico recorre el grafo de nombres de cogs con
independencia de la disposición física de archivos, manteniendo las
declaraciones de composición invariantes ante movimientos de archivos o
repositorios.

## 8. La disciplina de composición transitiva {#8-the-transitive-composition-discipline}

Una pregunta sutil: *si `A` se compone con `B` y `B` se compone con `C`,
¿cómo afecta `C` a `A`?*

Se aplican dos mecanismos distintos:

- **Superficie de capacidades**: en `A ⊗ B`, las capacidades de
  `A.exposes` consumidas por `B.requires` se convierten en entregas
  internas y salen de la lista `exposes` compuesta; las capacidades que
  `B` no vuelve a exponer permanecen encapsuladas tras la `Boundary` de
  `B` (`messages_in` / `messages_out`).
- **Disciplina transitiva de pares**: el recorredor transitivo de pares
  (`verum_kernel::arch_transitive::for_each_transitive_peer`, acotado a
  profundidad `32`) sigue recorriendo `A → B → C` por las aristas
  `composes_with` para detectar regresiones de ciclo de vida multisalto
  ([`AP-024 TransitiveLifecycleRegression`](../anti-patterns/articulation.md#ap-024))
  y degradaciones de fundamento multisalto
  ([`AP-019 FoundationDowngrade`](../anti-patterns/articulation.md#ap-019)).

La encapsulación oculta las capacidades internas a los llamadores aguas
arriba, pero nunca oculta fundamentos más débiles ni ciclos de vida sin
demostrar al recorredor transitivo de auditoría.

## 9. `composes_with` y `Lifecycle` de CVE {#9-composeswith-and-cve-lifecycle}

Declarar un par en `composes_with` actúa como una cita en el sentido de
[CVE](../cve/overview.md). Se siguen tres consecuencias directas y
transitivas:

1. **Ordenamiento de ciclo de vida** — el rango de `Lifecycle` de cada
   par directo `B` debe ser `≥` al rango de `A` (de lo contrario
   `AP-009 LifecycleRegression`), y cada par alcanzable transitivamente
   a profundidad `≥ 2` debe satisfacer igualmente `rank ≥ A.rank` (de lo
   contrario `AP-024 TransitiveLifecycleRegression`). Citar un cog `[✗]`
   `Retracted` desde cualquier ciclo de vida activo dispara
   `AP-033 RetractedCitationUse`.
2. **Compatibilidad de fundamentos** — el `Foundation` de `B` debe ser
   igual o estar directamente subsumido respecto al de `A` (de lo
   contrario `AP-005 FoundationDrift` directamente, o
   `AP-019 FoundationDowngrade` transitivamente).
3. **Admisibilidad de estrato** — ninguno de los dos lados puede
   declarar `MsfsStratum.LAbs` (`AP-011 AbsoluteBoundaryAttempt`).

Por tanto, el álgebra de composición *no* es un monoide libre: está
restringida por las reglas de admisibilidad por eje.

## 10. El motor operacional — `core.architecture.composition` {#10-the-operational-engine-core-architecture-composition}

La exposición anterior cubre la superficie *declarativa*: el campo
`composes_with`, las reglas de admisibilidad y las leyes de
conservación. ATS-V también expone la superficie *operacional* como un
cog del lado de Verum, `core.architecture.composition`, que refleja el
módulo del núcleo `verum_kernel::arch_composition`.

La superficie operacional expone:

```verum
public type CompositionResult is
    | Composed(ModuleShape)
    | Rejected(List<AntiPatternViolation>);

public fn composition_result_is_composed(r: CompositionResult) -> Bool;
public fn composition_result_tag(r: CompositionResult) -> Text;
public fn composition_result_violation_count(r: CompositionResult) -> Int;

@kernel_discharge("kernel_arch_composition_engine")
public axiom kernel_arch_composition_engine() -> Bool;

@kernel_discharge("kernel_arch_composition_associative")
public axiom kernel_arch_composition_associative() -> Bool;
```

El motor del núcleo `verum_kernel::arch_composition::compose` se invoca
a lo largo de cadenas multimódulo mediante `verify_composition_chain` en
`verum_kernel::arch_phase` (reflejado por
[`core.architecture.phase`](../operationalisation.md#2-6-core-architecture-phase)).
Para cada paso `(A, B)` de una cadena, `compose(A, B)` evalúa cuatro
reglas de metadatos por pares:

1. Flujo de capacidades (`B.requires ⊆ A.exposes`, de lo contrario `AP-018 MissingHandoff`).
2. Compatibilidad de fundamentos (`directly_subsumed_by`, de lo contrario `AP-005 FoundationDrift`).
3. Compatibilidad de niveles (`tier_compatible_with`, de lo contrario `AP-004 TierMixing`).
4. Admisibilidad de estrato (ningún lado es `LAbs`, de lo contrario `AP-011 AbsoluteBoundaryAttempt`).

La aciclicidad (`AP-003 DependencyCycle` y
`CorpusInvariant.NoCircularDependencies`) se hace cumplir en los niveles
de grafo y corpus, donde está disponible el grafo completo de
`composes_with`. En caso de éxito, `compose` devuelve
`CompositionResult.Composed(merged_shape)`; en caso de fallo, devuelve
`CompositionResult.Rejected(violations)` portando códigos estables del
catálogo canónico de 46 patrones (`AP-001`..`AP-046`).

`compose` comprueba los metadatos arquitectónicos suministrados; no
inspecciona cuerpos de implementación, no demuestra refinamiento
conductual ni establece correspondencia de propiedad en tiempo de
ejecución.

## 11. Referencias cruzadas {#11-cross-references}

- [Primitiva Capability](./capability.md) — qué fluye a través de la
  composición.
- [Primitiva Lifecycle](./lifecycle.md) — la disciplina de rango que la
  composición debe respetar.
- [Primitiva Foundation](./foundation.md) — el perfil metateórico que la
  composición debe respetar.
- [Primitiva Stratum](./stratum.md) — el estrato de admisibilidad lógica
  que la composición debe respetar.
- [Primitiva Boundary](./boundary.md) — la disciplina del tráfico de
  borde, donde ocurre el tránsito de la composición.
- [Shape](./shape.md) — el portador agregado.
- [Corpus](./corpus.md) — invariantes entre cogs y el recorredor
  transitivo de pares.
- [Adjunciones](../adjunctions.md) — los cuatro pares adjuntos canónicos
  en el grafo de refactorización.
- [Superficie de operacionalización](../operationalisation.md) —
  catálogo completo de auxiliares de datos puros y anclajes de solidez.
- [Pruebas de anclaje entre lados](../cross-side-pin.md) — disciplina de
  alineación.
- [Antipatrón AP-003 DependencyCycle](../anti-patterns/classical.md#ap-003).
- [Antipatrón AP-008 ResourceStraddling](../anti-patterns/classical.md#ap-008).
- [Antipatrón AP-009 LifecycleRegression](../anti-patterns/classical.md#ap-009).
- [Antipatrón AP-018 MissingHandoff](../anti-patterns/articulation.md#ap-018).
