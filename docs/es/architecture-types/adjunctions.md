---
sidebar_position: 12
title: "Adjunciones arquitectónicas"
description: "Cuatro adjunciones canónicas que el analizador reconoce en las refactorizaciones arquitectónicas: Inline ⊣ Extract, Specialise ⊣ Generalise, Decompose ⊣ Compose, Strengthen ⊣ Weaken."
slug: "/es/docs/architecture-types/adjunctions"
locale: "es"
canonicalId: "architecture-types/adjunctions"
canonicalSha256: "a9f5b79e7fc47b6a"
---

# Adjunciones arquitectónicas {#architectural-adjunctions}

Una **adjunción** en sentido arquitectónico es un par de funtores de
refactorización `(F, G)` con `F: Old → New` ⊣ `G: New → Old` — una
transformación directa emparejada con su contraparte inversa y un testigo
explícito de qué proposiciones se preservan y cuáles se ganan. El analizador
de adjunciones de ATS-V reconoce cuatro pares canónicos a partir de las
formas de módulo antes y después (además de adjunciones personalizadas
declaradas por el usuario) y comprueba las afirmaciones de preservación y
ganancia frente a ambas formas.

El analizador está implementado en el lado del núcleo en
`crates/verum_kernel/src/arch_adjunction.rs` con un reflejo de datos en el
lado de Verum en `core/architecture/adjunction.vr`, y se ejercita mediante
la puerta de auditoría `verum audit --adjunctions`.

## 1. Las cuatro adjunciones canónicas {#1-the-four-canonical-adjunctions}

| Adjunto izquierdo (`Forward`) | Adjunto derecho (`Backward`) | Reconocedor de delta de forma (en la dirección `Forward`) |
|---|---|---|
| **Inline** | **Extract** | `after.composes_with.len() < before.composes_with.len()` |
| **Specialise** | **Generalise** | `after.exposes.len() <= before.exposes.len()` con `foundation` y `stratum` sin cambios |
| **Decompose** | **Compose** | `after.composes_with.len() > before.composes_with.len()` |
| **Strengthen** | **Weaken** | `after.preserves.len() > before.preserves.len()` |

Cuando `direction` es `RefactoringDirection.Backward`, el clasificador
intercambia `(before_shape, after_shape)` antes de ejecutar los reconocedores
para que ambas ramas de un par adjunto se asignen a la misma variante
`CanonicalAdjunction`. Los reconocedores se prueban en orden de precedencia:
`StrengthenWeaken`, `DecomposeCompose`, `InlineExtract`,
`SpecialiseGeneralise` y finalmente `CustomAdjunction(name)` cuando no
coincide ninguno de los cuatro deltas canónicos.

```verum
public type CanonicalAdjunction is
    | InlineExtract
    | SpecialiseGeneralise
    | DecomposeCompose
    | StrengthenWeaken
    | CustomAdjunction(Text);

public type RefactoringDirection is
    | Forward
    | Backward;
```

## 2. Cobertura de preservación y ganancia {#2-preservation-and-gain-coverage}

Cada `Refactoring` empareja valores `ModuleShape` de antes y después con un
`AdjunctionWitness` (de `core.architecture.mtac`):

```verum
public type Refactoring is {
    name: Text,
    direction: RefactoringDirection,
    before_shape: ModuleShape,
    after_shape: ModuleShape,
    witness: AdjunctionWitness,
};

public type AdjunctionVerdict is
    | Accepted
    | BrokenAdjointPair
    | PreservationFailure
    | GainClaimFailure;
```

Para cada refactorización, `analyze_refactoring` ejecuta cuatro comprobaciones:

1. **Clasificación** — inspecciona el delta de forma antes/después para
   seleccionar un `CanonicalAdjunction` (o etiqueta personalizada).
2. **Verificación del par adjunto** — comprueba la igualdad estructural en
   espejo de `(forward_name, backward_name)` bajo `is_adjoint_of`
   (`a.forward_name == b.backward_name && a.backward_name == b.forward_name`).
   El fallo produce `AdjunctionVerdict.BrokenAdjointPair`.
3. **Cobertura de preservación (`PreservedCoverage`)** — comprueba cada
   `ArchProposition` en `witness.preserved` frente a `before_shape` y
   `after_shape`:
   - `FoundationStable` exige `before.foundation == after.foundation`.
   - `PublicApiUnchanged` exige `before.exposes == after.exposes`.
   - `HasCapability` y las proposiciones personalizadas exigen que la
     proposición se cumpla en ambas formas (`held_before && held_after`).
   Si falla alguna proposición declarada como preservada, el veredicto es
   `AdjunctionVerdict.PreservationFailure`.
4. **Cobertura de ganancia (`GainedCoverage`)** — comprueba cada
   `ArchProposition` en `witness.gained`, exigiendo
   `!held_before && held_after`. Si alguna ganancia declarada ya era cierta
   antes o deja de cumplirse después, el veredicto es
   `AdjunctionVerdict.GainClaimFailure`.

Cuando todas las comprobaciones tienen éxito, el veredicto es
`AdjunctionVerdict.Accepted` con una lista `diagnostics` vacía.

```verum
public type PreservedCoverage is {
    proposition: ArchProposition,
    held_before: Bool,
    held_after: Bool,
    preserved_actual: Bool,
};

public type GainedCoverage is {
    proposition: ArchProposition,
    held_before: Bool,
    held_after: Bool,
    gained_actual: Bool,
};

public type AdjunctionAnalysis is {
    schema_version: Int,
    refactoring_name: Text,
    canonical: CanonicalAdjunction,
    direction: RefactoringDirection,
    adjoint_pair_present: Bool,
    preserved_coverage: List<PreservedCoverage>,
    gained_coverage: List<GainedCoverage>,
    verdict: AdjunctionVerdict,
    diagnostics: List<Text>,
};
```

## 3. Inline ⊣ Extract {#3-inline-extract}

La adjunción Inline / Extract rastrea la reducción del grado de composición:

- **Inline** (`Forward`) — absorbe cogs auxiliares en el llamador para que
  `after.composes_with` se reduzca
  (`after.composes_with.len() < before.composes_with.len()`).
- **Extract** (`Backward`) — separa lógica en cogs auxiliares para que
  `composes_with` vuelva a crecer hasta la lista de pares extraídos.

**Testigo típico**: `forward_name: "inline"`, `backward_name: "extract"`,
con `preserved: [ArchProposition.FoundationStable, ArchProposition.PublicApiUnchanged]`.

**Ejemplo desarrollado**:

```verum
// ANTES — el llamador compone con my_app.format.user
@arch_module(
    lifecycle: Lifecycle.Definition,
    composes_with: ["my_app.format.user"],
)
module my_app.dashboard;

// DESPUÉS — auxiliar integrado en línea en my_app.dashboard
@arch_module(
    lifecycle: Lifecycle.Definition,
    composes_with: [],
)
module my_app.dashboard;
```

Dado que `composes_with` se redujo de un par a cero mientras `foundation` y
`exposes` permanecieron idénticos, el analizador clasifica el movimiento como
`InlineExtract` (`inline_extract`) y devuelve `Accepted`:

```text
refactoring_name: inline_format_user
canonical:        inline_extract
direction:        forward
adjoint_pair:     true
preserved:        [foundation_stable: true, public_api_unchanged: true]
gained:           []
verdict:          accepted
```

## 4. Specialise ⊣ Generalise {#4-specialise-generalise}

La adjunción Specialise / Generalise rastrea el estrechamiento de interfaz
bajo un fundamento y un estrato estables:

- **Specialise** (`Forward`) — mantiene o estrecha `exposes`
  (`after.exposes.len() <= before.exposes.len()`) mientras `foundation` y
  `stratum` permanecen sin cambios (y los conteos de `preserves` /
  `composes_with` no disparan un reconocedor de mayor precedencia).
- **Generalise** (`Backward`) — vuelve a ampliar `exposes` a la superficie de
  capacidades más general bajo el mismo `foundation` y `stratum`.

Dado que `SpecialiseGeneralise` se sitúa después de `StrengthenWeaken`,
`DecomposeCompose` e `InlineExtract` en la precedencia del clasificador, un
movimiento que además modifique `preserves` o `composes_with` se clasifica
bajo el delta estructural más específico.

## 5. Decompose ⊣ Compose {#5-decompose-compose}

La adjunción Decompose / Compose rastrea la división y fusión de módulos:

- **Decompose** (`Forward`) — divide un cog en sub-cogs de modo que
  `after.composes_with.len() > before.composes_with.len()`.
- **Compose** (`Backward`) — vuelve a fusionar los sub-cogs, revirtiendo el
  incremento en el grado de composición.

Al ejecutar la rama `Backward` (Compose), el clasificador intercambia
`(before_shape, after_shape)` antes de comprobar el delta de forma, de modo
que tanto la división como su fusión inversa se clasifican como
`DecomposeCompose` (`decompose_compose`).

## 6. Strengthen ⊣ Weaken {#6-strengthen-weaken}

La adjunción Strengthen / Weaken rastrea los invariantes de frontera
declarados en `ModuleShape.preserves`:

- **Strengthen** (`Forward`) — añade una o más entradas `BoundaryInvariant` a
  `preserves` (`after.preserves.len() > before.preserves.len()`, por ejemplo
  añadir `BoundaryInvariant.AllOrNothing` o
  `BoundaryInvariant.AuthenticatedFirst`).
- **Weaken** (`Backward`) — elimina invariantes declarados de `preserves`.

`StrengthenWeaken` tiene la precedencia más alta en `classify_refactoring`.
Al igual que los otros tres pares canónicos, se evalúa mediante el mismo
`AdjunctionVerdict` de cuatro ramas (`Accepted`, `BrokenAdjointPair`,
`PreservationFailure`, `GainClaimFailure`): debilitar una forma mientras se
afirma una proposición no preservada en `witness.preserved` produce
`PreservationFailure`.

## 7. Salida de la puerta de auditoría {#7-the-audit-gate-output}

`verum audit --adjunctions` ejecuta una batería de verificación de seis
entradas que cubre cada uno de los cuatro reconocedores canónicos
(`inline_extract`, `specialise_generalise`, `decompose_compose`,
`strengthen_weaken`), un control negativo (`preservation_failure_pin`, donde
`foundation` deriva de `ZfcTwoInacc` a `Hott` bajo `FoundationStable` y DEBE
producir `preservation_failure`) y una fijación de composición de cadena de
dos pasos (`chain_composition`). Escribe
`target/audit-reports/adjunctions.json`:

```json
{
  "schema_version": 1,
  "kernel_version": "0.1.0",
  "discipline": "ats_v_adjunction_analyzer",
  "spec": "ats-v spec §20.6",
  "load_bearing": true,
  "canonical_adjunction_count": 4,
  "battery_size": 6,
  "entries": [
    {
      "entry": "inline_extract",
      "expected_canonical": "inline_extract",
      "expected_verdict": "accepted",
      "observed_canonical": "inline_extract",
      "observed_verdict": "accepted",
      "pin_ok": true,
      "analysis": {
        "schema_version": 1,
        "refactoring_name": "inline_two_helpers",
        "canonical": "InlineExtract",
        "direction": "Forward",
        "adjoint_pair_present": true,
        "preserved_coverage": [],
        "gained_coverage": [],
        "verdict": "Accepted",
        "diagnostics": []
      }
    }
  ]
}
```

El comando tiene éxito (`load_bearing: true`) si y solo si cada fijación de
la batería coincide con su clasificación canónica o veredicto esperados,
incluido el control negativo `preservation_failure_pin`. Si falla alguna
fijación, el comando termina con código distinto de cero.

## 8. Cadenas de adjunciones {#8-adjunction-chains}

Las adjunciones se componen secuencialmente: si `F ⊣ G` y `F' ⊣ G'`, entonces
`(F ∘ F') ⊣ (G' ∘ G)`. Una secuencia de varios pasos se representa mediante
`RefactoringChain` y se analiza con `analyze_chain`:

```verum
public type RefactoringChain is {
    steps: List<Refactoring>,
};

public type ChainAnalysis is {
    schema_version: Int,
    step_analyses: List<AdjunctionAnalysis>,
    chain_accepted: Bool,
};
```

```text
A   ─Decompose→   {A1, A2}   ─Inline→   B
                   ↑                    ↑
                   ─Compose─            ─Extract─
                       ↑                    ↑
                   {A1, A2}                A
```

`chain_accepted` es `true` si y solo si `step_analyses` **no está vacía** y el
veredicto de cada paso es `AdjunctionVerdict.Accepted`. Las cadenas vacías se
rechazan (`empty_chain_rejected_pin`) para que la ausencia de pasos no pueda
aprobar como una cadena válida.

## 9. Por qué importa esto {#9-why-this-matters}

Hacer que las refactorizaciones sean transformaciones tipadas explícitas
convierte los cambios arquitectónicos en artefactos comprobables:

1. **Las afirmaciones de preservación se prueban frente a las formas.** Una
   refactorización que afirma `FoundationStable` o `PublicApiUnchanged`
   mientras altera el `foundation` o la superficie `exposes` del módulo falla
   con `PreservationFailure`.
2. **Las afirmaciones de ganancia no pueden ser vacuas.** Una refactorización
   que afirma ganar una capacidad (`HasCapability`) solo aprueba si la
   capacidad estaba ausente antes y está presente después; en caso contrario
   falla con `GainClaimFailure`.
3. **Se señalan los cambios unidireccionales.** Las refactorizaciones
   declaradas sin una contraparte adjunta correspondiente afloran como
   [`AP-029 MissedAdjoint`](./anti-patterns/mtac.md#ap-029).

## 10. Referencias cruzadas {#10-cross-references}

- [Razonamiento contrafáctico](./counterfactual.md) — evaluación no
  destructiva de proposiciones arquitectónicas a través de formas alternativas.
- [MTAC](./mtac.md) — `AdjunctionWitness`, `ArchProposition` y las primitivas
  modales-temporales compartidas con el analizador de adjunciones.
- [Protocolo de auditoría](./audit-protocol.md) — el ejecutor de la puerta
  `--adjunctions`.
- [Resumen de antipatrones](./anti-patterns/overview.md) — el catálogo de 46
  patrones que incluye `AP-029 MissedAdjoint`.
