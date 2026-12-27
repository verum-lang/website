---
sidebar_position: 9
title: "Torre de reflexión — diagnósticos estructurales"
description: "Inspeccione huellas de universo declaradas y muestras finitas de reflexión con verum audit --reflection-tower sin confundirlas con pruebas matemáticas comprobadas."
slug: "/es/docs/verification/reflection-tower"
locale: "es"
canonicalId: "verification/reflection-tower"
canonicalSha256: "24117f73cd4c686f"
---

# Torre de reflexión {#reflection-tower}

`verum audit --reflection-tower` inspecciona huellas de reglas del núcleo
declaradas, cuatro descriptores de etapa de reflexión con nombre y muestras
escalares finitas sobre índices de universo. **No** reproduce una prueba de
consistencia, estabilización de metaclasificación, una cota cardinal ni un
estrato absoluto vacío. Su `proof_status` es siempre `structural_only` y
`load_bearing` es siempre `false`, incluso cuando se cumplen todos los
diagnósticos estructurales observados.

:::caution{title="Siempre termina con código distinto de cero como puerta de prueba"}
Dado que esta auditoría no reproduce ningún teorema matemático, `verum audit
--reflection-tower` finaliza con estado `1` después de escribir
`target/audit-reports/reflection-tower.json`. Los diagnósticos estructurales
positivos no pueden convertir un informe `structural_only` en una puerta de
prueba aprobada.
:::

Esta distinción determina cómo usar el informe. Expone desviaciones en
metadatos, infracciones del techo de huella y regresiones en cálculos escalares
muestreados. No puede establecer un teorema universal a partir de un conjunto
finito de índices, convertir una cita bibliográfica en una prueba ni sortear los
teoremas de incompletitud de Gödel.

## Inicio rápido {#quick-start}

Modele el recorrido acotado de estabilidad de punto fijo seguido a través de las etapas de la torre de reflexión:

```verum
/// Fixed-point iteration modeling the bounded stability walk reported by the reflection tower.
fn step_toward_cap(level: Int, cap: Int) -> Int {
    if level < cap { level + 1 } else { cap }
}

fn main() {
    let mut stage = 0;
    let mut steps = 0;
    while stage < 4 {
        stage = step_toward_cap(stage, 4);
        steps = steps + 1;
    }
    assert_eq(stage, 4);
    assert_eq(steps, 4);
    print(f"reflection-tower stabilized at stage {stage} in {steps} steps");
}
```

## Invocación del comando {#command-invocation}

```bash
# Tabla de diagnóstico legible por humanos (también escribe el informe JSON)
verum audit --reflection-tower

# JSON schema v4 legible por máquina en stdout (también escribe el informe JSON)
verum audit --reflection-tower --format json
```

Ambos modos escriben la carga útil JSON completa con `schema_version: 4` en
`target/audit-reports/reflection-tower.json` respecto al directorio del
manifiesto del proyecto, emiten su informe formateado en stdout y luego salen
con código distinto de cero junto con un diagnóstico que apunta a esa ruta de
informe.

## Qué describen las cuatro etapas {#what-the-four-stages-describe}

`verum_kernel::reflection_tower::ReflectionStage` conserva cuatro descriptores
de etapa con nombre en orden canónico, cada uno emparejado con una etiqueta
histórica `MsfsCitation` y una ruta del corpus:

| Constructor | Nombre de etapa | Etiqueta de etapa | Etiqueta de cita | Datos estructurales inspeccionados | Qué no queda demostrado |
|---|---|---|---|---|---|
| `Base` | `REF^0` | `ref_0_base` | `base_footprint` | Axiomas ZFC declarados por regla y huella de cardinales inaccesibles (`kernel_meta_soundness_holds()`). | Que las reglas del núcleo sean derivables o semánticamente sólidas a partir de esas suposiciones. |
| `StableUnderUniverseAscent` | `REF^≥1` | `ref_geq_1_stable` | `msfs_theorem_9_6_meta_stabilisation` | Reutiliza la bandera de huella base junto con descriptores de índices muestreados (`k ∈ {0, 1, 2, 3, 7, 42}`) y un recorrido finito de estabilidad (`k ∈ 0..=10`). | Estabilización en todo índice de universo o equivalencia categórica de las teorías subyacentes. |
| `BoundedByOneInaccessible` | `REF^ω` | `ref_omega_bounded` | `msfs_theorem_8_2_reflective_tower_boundedness` | Compara `max_inaccessible_required()` entre el registro de 7 reglas frente al techo configurado (`<= 3`). | Un teorema de consistencia relativa para toda una torre reflexiva. |
| `AbsoluteBoundaryEmpty` | `REF^Abs` | `ref_abs_empty` | `msfs_theorem_5_1_afnt_alpha` | Registra la bandera de frontera constante del modelo (`true`) y su ruta histórica de cita. | Inexistencia de un objeto matemático que satisfaga el enunciado fuente. |

Nombres históricos de la API como `ConstructiveMetaStabilisationWitness`,
`ConstructiveDischarge` y los campos que contienen `discharge` se conservan por
compatibilidad con consumidores. Sus valores booleanos son observaciones
escalares, no habitantes de las proposiciones nombradas por el modelo. Los
campos autoritativos `proof_status: "structural_only"` y `discharges: false` los
acompañan explícitamente en cada entrada de etapa y muestra.

## Índices muestreados y recorrido finito de estabilidad {#sampled-indices-and-finite-stability-walk}

Cuando `build_tower_report()` construye un `ReflectionTowerReport`, evalúa
`discharge_at_universe_index(k)` en seis índices de universo reproducibles:
`k ∈ {0, 1, 2, 3, 7, 42}`.

Para cada índice muestreado `k`:

1. `synthesize_witness(k)` construye un `ConstructiveMetaStabilisationWitness` con
   `a_m_cls_is_meta_cls_holds = base_discharges()`,
   `b_pi_inf_inf_plus_1_equivalent = (k >= 1)` y
   `b_universe_ascent_with_theory_idempotence = (k >= 1)`.
2. `dispatch_intrinsic` evalúa dos diagnósticos escalares:
   `kernel_truncate_to_level(k, 0)` y
   `kernel_straightening_equivalence(k)`.
3. Para `k = 0`, `diagnostic_holds` equivale a `base_discharges()`. Para `k >= 1`,
   `diagnostic_holds` requiere que las banderas del testigo y ambas decisiones de
   intrínsecos se cumplan.

En paralelo, `walk_stability_up_to(10)` compara los índices `k = 1..=10` frente
al descriptor `k = 1` para comprobar si las banderas escalares permanecen
invariantes en ese intervalo finito.

## Subbloque `base_footprint` incrustado {#embedded-basefootprint-sub-block}

El informe JSON incrusta la huella declarada de 7 reglas `KernelRuleId`
proveniente de `verum_kernel::zfc_self_recognition` bajo `base_footprint`:

| Regla (`KernelRuleId`) | Axiomas de ZFC declarados | Inaccesibles declarados |
|---|---|---|
| `K-Refine` | Separation, Replacement, Foundation | — |
| `K-Univ` | Replacement, Pairing, Union, PowerSet | `κ_1`, `κ_2` |
| `K-Pos` | Foundation, Separation | — |
| `K-Norm` | Foundation, Replacement, Separation | `κ_1` |
| `K-FwAx` | Pairing, Union, Separation | — |
| `K-Adj-Unit` | Replacement, Pairing, Union | `κ_1` |
| `K-Adj-Counit` | Replacement, Pairing, Union | `κ_1` |

A través de las siete reglas, la unión cubre seis de los nueve axiomas de ZFC
(`Pairing`, `Union`, `Separation`, `Replacement`, `Foundation`, `PowerSet`) y dos
niveles inaccesibles (`κ_1`, `κ_2`), dando `max_inaccessible_required: 2`
(dentro del techo `3`).

## Ejemplo de salida en texto plano {#sample-plain-text-output}

Ejecutar `verum audit --reflection-tower` imprime la tabla de etapas, las
observaciones numéricas muestreadas, los recuentos de resumen y la ruta del
informe:

```text
Reflection tower — structural diagnostics (no proof replay)
───────────────────────────────────────────────
  Legacy reflection claims and cited references; these observations are not certificates:

  Stage       Diagnostic  Reference                                         Corpus path
  ──────────  ─────────  ────────────────────────────────────────────────  ────────────────────────────────────────────────────────────
  REF^0       ✓ yes      base_footprint                                    kernel/zfc_self_recognition.rs
  REF^≥1      ✓ yes      msfs_theorem_9_6_meta_stabilisation               theorems/msfs/09_meta_classification/theorems_9_3_9_4_9_6.vr
  REF^ω       ✓ yes      msfs_theorem_8_2_reflective_tower_boundedness     theorems/msfs/08_bypass_paths/theorems_8_1_to_8_8.vr
  REF^Abs     ✓ yes      msfs_theorem_5_1_afnt_alpha                       theorems/msfs/05_afnt_alpha/theorem_5_1.vr

  Numeric observations (sampled at k = 0, 1, 2, 3, 7, 42):
  k       holds    a_m_cls         b_pi_∞,∞+1      b_univ_ascent   intrinsics
  ────────────────────────────────────────────────────────────────────────────────
  0       ✓ yes    true            false           false           trunc=true straight=true
  1       ✓ yes    true            true            true            trunc=true straight=true
  2       ✓ yes    true            true            true            trunc=true straight=true
  3       ✓ yes    true            true            true            trunc=true straight=true
  7       ✓ yes    true            true            true            trunc=true straight=true
  42      ✓ yes    true            true            true            trunc=true straight=true

  Max inaccessible-index required by current kernel: 2
  Stages discharged: 0/4; Constructive discharges held: 0/6

✗ Structural-only report: no reflection theorem has a statement-bound proof replay.

Report: target/audit-reports/reflection-tower.json
```

Observe la separación deliberada en la línea de resumen: las cuatro etapas y
las seis muestras informan `✓ yes` para sus diagnósticos estructurales, mientras
que `Stages discharged: 0/4` y `Constructive discharges held: 0/6` confirman
cero pruebas reproducidas.

## Esquema JSON (`schema_version: 4`) {#json-schema-schemaversion-4}

`verum audit --reflection-tower --format json` escribe el siguiente esquema
tanto en stdout como en `target/audit-reports/reflection-tower.json`:

```json
{
  "schema_version": 4,
  "kernel_version": "0.1.0",
  "discipline": "reflection_structure_inspection",
  "proof_status": "structural_only",
  "structurally_consistent": true,
  "structurally_positive_stage_count": 4,
  "structurally_positive_sample_count": 6,
  "msfs_paper": "Sereda 2026 — The Moduli Space of Formal Systems",
  "load_bearing": false,
  "max_inaccessible_required": 2,
  "stages": [
    {
      "stage_name": "REF^0",
      "stage_tag": "ref_0_base",
      "msfs_citation": "base_footprint",
      "verum_corpus_path": "kernel/zfc_self_recognition.rs",
      "diagnostic_holds": true,
      "proof_status": "structural_only",
      "discharges": false
    }
  ],
  "constructive_discharges_at_sampled_indices": [
    {
      "universe_index": 0,
      "witness": {
        "a_m_cls_is_meta_cls": true,
        "b_pi_inf_inf_plus_1_equivalent": false,
        "b_universe_ascent_with_theory_idempotence": false
      },
      "kernel_truncate_to_level_holds": true,
      "kernel_straightening_equivalence_holds": true,
      "diagnostic_holds": true,
      "proof_status": "structural_only",
      "discharges": false
    }
  ],
  "discharged_stage_count": 0,
  "constructive_discharged_count": 0,
  "base_footprint": {
    "declared_footprint_within_ceiling": true,
    "zfc_axioms_required": [
      "Pairing",
      "Union",
      "Separation",
      "Replacement",
      "Foundation",
      "PowerSet"
    ],
    "inaccessibles_required": ["Kappa1", "Kappa2"],
    "rules": [
      {
        "rule": "K-Refine",
        "zfc_axioms": ["Separation", "Replacement", "Foundation"],
        "inaccessibles": [],
        "citation": "K-Refine = Separation + Replacement + Foundation; depth-stratification over comprehension (Yanofsky 2003)",
        "declared_footprint_within_ceiling": true
      }
    ]
  }
}
```

### Referencia de campos del esquema {#schema-field-reference}

| Campo | Valor / Tipo | Significado |
|---|---|---|
| `schema_version` | `4` | Versión actual del esquema de informe. |
| `discipline` | `"reflection_structure_inspection"` | Identifica la disciplina de auditoría. |
| `proof_status` | `"structural_only"` | Esta auditoría no reprodujo ninguna prueba matemática. |
| `load_bearing` | `false` | Los diagnósticos estructurales no descargan las obligaciones de prueba enunciadas. |
| `structurally_consistent` | `bool` | `true` sii se cumplen los diagnósticos de las cuatro etapas, se cumplen los seis índices muestreados y `walk_stability_up_to(10)` no informa divergencias. |
| `structurally_positive_stage_count` | `0..=4` | Número de etapas con `diagnostic_holds == true`. |
| `structurally_positive_sample_count` | `0..=6` | Número de índices muestreados con `diagnostic_holds == true`. |
| `discharged_stage_count` | `0` | Conteo de etapas descargadas por prueba; nunca es un alias de `structurally_positive_stage_count`. |
| `constructive_discharged_count` | `0` | Conteo de muestras descargadas por prueba; nunca es un alias de `structurally_positive_sample_count`. |
| `max_inaccessible_required` | `u32` | Mayor índice inaccesible declarado en `KernelRuleId::full_list()`. |
| `stages[]` | arreglo de 4 objetos | Cada uno contiene `stage_name`, `stage_tag`, `msfs_citation`, `verum_corpus_path`, `diagnostic_holds`, `proof_status: "structural_only"` y `discharges: false`. |
| `constructive_discharges_at_sampled_indices[]` | arreglo de 6 objetos | Banderas de testigo por índice (`0, 1, 2, 3, 7, 42`), booleanos de intrínsecos, `diagnostic_holds`, `proof_status: "structural_only"` y `discharges: false`. |
| `base_footprint.declared_footprint_within_ceiling` | `bool` | Si la unión de las 7 huellas de regla declaradas se mantiene dentro de ZFC + 2 inaccesibles. |
| `base_footprint.rules[]` | arreglo de 7 objetos | Lista de axiomas ZFC por regla, lista de inaccesibles, cita y comprobación de techo. |

## Ejemplos prácticos de interpretación {#worked-interpretation-examples}

### 1. Distinguir consistencia estructural de descarga de pruebas en CI {#1-distinguishing-structural-consistency-from-proof-discharge-in-ci}

Una canalización de CI que inspeccione `target/audit-reports/reflection-tower.json`
debe leer la salud estructural y la autoridad de prueba desde campos separados:

- `structurally_consistent == true` y
  `base_footprint.declared_footprint_within_ceiling == true` confirman que la
  huella declarada de 7 reglas se mantiene dentro de `ZFC + 2·κ`, se cumple la
  comparación de techo `max_inaccessible_required <= 3` y los seis índices
  muestreados junto con el recorrido de estabilidad `0..=10` siguen siendo
  internamente consistentes.
- `proof_status == "structural_only"`, `load_bearing == false` y
  `discharged_stage_count == 0` confirman que el código de salida `1` es el
  esperado para una puerta de admisión de pruebas: ejecutar este comando no
  demostró ningún teorema de reflexión.

### 2. Diagnosticar un techo de huella o una regresión de intrínsecos {#2-diagnosing-a-footprint-ceiling-or-intrinsic-regression}

Si `structurally_consistent` cae a `false`, inspeccione el informe de arriba hacia
abajo:

1. Compruebe `base_footprint.declared_footprint_within_ceiling` y cada entrada de
   regla en `base_footprint.rules[]`. Una regla recién añadida que supere el
   techo `ZFC + 2·κ` cambia `REF^0` (`base_discharges()`) y `REF^≥1` a
   `diagnostic_holds: false`.
2. Compruebe `max_inaccessible_required`. Superar `3` cambia `REF^ω`
   (`omega_bounded_discharges()`) a `diagnostic_holds: false`.
3. Compruebe `constructive_discharges_at_sampled_indices[]` en busca de
   `kernel_truncate_to_level_holds: false` o
   `kernel_straightening_equivalence_holds: false`, lo que apunta a un cambio en
   `verum_kernel::intrinsic_dispatch` en lugar de una violación de huella.

### 3. Por qué `k = 0` tiene `b_* = false` mientras `diagnostic_holds = true` {#3-why-k-0-has-b-false-while-diagnosticholds-true}

En `k = 0`, las banderas de testigo `b_pi_inf_inf_plus_1_equivalent` y
`b_universe_ascent_with_theory_idempotence` son `false` por construcción porque
la convención del descriptor habilita la rama de índice positivo solo para
`k >= 1`. La fila `k = 0` sigue informando `diagnostic_holds: true` cuando se
cumple `base_discharges()`.

## Frontera de confianza {#trust-boundary}

`VerificationVerdict::StructuralOnly` impide que la agregación de auditorías (como
`verum audit --bundle`) promueva diagnósticos estructurales positivos a pruebas
descargadas. Un certificado nativo aceptado para algún otro enunciado no
relacionado no puede descargar estas obligaciones de reflexión restantes.

Para establecer cualquiera de las afirmaciones matemáticas nombradas, proporcione
su enunciado formal exacto, todas las suposiciones y un término de prueba
comprobado frente a ese enunciado. La ruta de prueba nativa reproduce juicios
cerrados usando los verificadores de sustitución y normalización en
`verum_proof`. La certificación a nivel fuente requiere además una elaboración
fiel de la declaración fuente seleccionada. Ninguna de las dos rutas deriva un
metateorema externo a partir de las banderas del modelo de reflexión.

El modelo de diagnóstico reside en `crates/verum_kernel/src/reflection_tower.rs`
(consumiendo `crates/verum_kernel/src/zfc_self_recognition.rs`); la
serialización de la CLI, la emisión del informe y el comportamiento de salida
residen en `crates/verum_cli/src/commands/audit.rs`.

## Documentación relacionada {#related-documentation}

- [Auditoría de honestidad de pruebas](./proof-honesty.md): forma del cuerpo de pruebas e inventarios de evidencia.
- [Exportación de pruebas](./proof-export.md): correspondencia de origen y fronteras de certificados.
- [Núcleo confiable](./trusted-kernel.md): registro de huellas de 7 reglas de Capa C y predicado de metasolidez.
- [Mapa de módulos del núcleo](./kernel-module-map.md): superficies diferenciadas de verificación y auditoría.
- [Protocolo de auditoría](../architecture-types/audit-protocol.md): interpretación de informes por puerta.
