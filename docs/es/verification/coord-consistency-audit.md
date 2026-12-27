---
title: "Auditorías de consistencia de coordenadas + solidez de marcos"
sidebar_position: 19
description: "Documentación de Verum: Auditorías de consistencia de coordenadas + solidez de marcos."
locale: "es"
canonicalId: "verification/coord-consistency-audit"
canonicalSha256: "f4527f260fa2a501"
slug: "/es/docs/verification/coord-consistency-audit"
---

# Auditorías de consistencia de coordenadas + solidez de marcos {#coord-consistency-framework-soundness-audits}

Estos subcomandos inspeccionan la sintaxis de las declaraciones y los metadatos de marco. No
demuestran proposiciones, no establecen consistencia ni reemplazan la comprobación de pruebas.

| Auditoría | Entradas | Qué expone |
|---|---|---|
| `verum audit --framework-soundness` | Sintaxis de proposición de axiomas y honestidad de contratos | Marcadores literales `true`, ecos `requires == ensures` o de precondición contradictoria y errores de análisis sintáctico |
| `verum audit --coord-consistency` | Citas de marco y anotaciones de verificación | Anotaciones de verificación sin linaje de marco registrado, además de clasificaciones de coordenadas |

Ambos comandos admiten salida en texto y JSON por la salida estándar. Redirige el JSON
cuando necesites un archivo de informe. La auditoría de coordenadas falla ante filas con
marco faltante; la auditoría de marcos falla ante errores de análisis sintáctico (los archivos
`.vr` no analizables nunca se omiten en silencio) e informa clasificaciones de axiomas sin
fallar ante marcadores de posición.

## Inicio rápido {#quick-start}

Verifica un invariante transitivo de ordenación de rangos representativo de las propiedades de consistencia comprobadas por `verum audit --coord-consistency`:

```verum
/// Coordinate monotonicity invariant checked alongside framework-soundness audits.
theorem monotonic_rank(lo: Int, mid: Int, hi: Int)
    requires lo <= mid && mid <= hi
    ensures lo <= hi
{
    proof by auto
}

fn main() {
    let lo = 1;
    let mid = 3;
    let hi = 7;
    assert(lo <= mid && mid <= hi && lo <= hi);
    print(f"coord-consistency rank chain: {lo} <= {mid} <= {hi}");
}
```

## `verum audit --framework-soundness` {#verum-audit-framework-soundness}

Recorre cada declaración `axiom` en el proyecto y clasifica su proposición
y cláusulas de contrato mediante `check_axiom_honesty` y `expr_is_trivially_true`:

| Clasificación | Clave `totals` en JSON | Definición | Qué significa |
|---|---|---|---|
| `sound` | `sound` | Proposición no trivial sin eco de suposiciones ni precondiciones contradictorias | Una clasificación sintáctica; no se establecen ni la verdad ni la consistencia |
| `trivial-placeholder` | `trivial_placeholder` | La proposición es `true` (o una cadena `&&` de literales `true`) o está marcada como contrato trivial | La proposición no aporta ninguna afirmación más allá de `true`; revisa su significado previsto |
| `tautological-echo` | `tautological_echo` | `requires == ensures` (eco de suposiciones) o cláusulas `requires` contradictorias | El axioma es vacuamente verdadero por la forma del contrato; refuérzalo o reformúlalo |

La implementación reside en `crates/verum_cli/src/commands/audit.rs`
(`audit_framework_soundness_with_format` y `expr_is_trivially_true`), llamando a
`verum_verification::contract_honesty::check_axiom_honesty`. No invoca las
comprobaciones `AxiomRegistry::register` del núcleo. Incluso el literal `false`
recibe la clasificación `sound` porque no es una expresión trivial `true` ni un
eco de suposición; esa etiqueta no es un veredicto de prueba.

### Salida ilustrativa {#framework-soundness-output}

```text
$ verum audit --framework-soundness
--> Framework-soundness audit (corpus-side K-FwAx light gate)
scanned 33 files (33 parsed, 0 parse errors), 85 axioms classified
  sound                   38
  trivial_placeholder     47
  tautological_echo       0

trivial-placeholder axioms (consider strengthening or promoting to theorem):
  msfs_definition_7_5_lawvere_scope                            [msfs] in theorems/msfs/07_five_axis/...
  msfs_theorem_5_1_proof_template                              [msfs] in theorems/msfs/05_afnt_alpha/...
  ... (etc.)
```

### Esquema JSON (v2) {#json-schema-v2}

```jsonc
{
  "schema_version": 2,
  "scanned_files": 33,
  "parsed_files": 33,
  "parse_errors": 0,
  "parse_error_details": [],
  "total_axioms": 85,
  "totals": {
    "sound": 38,
    "trivial_placeholder": 47,
    "tautological_echo": 0
  },
  "rows": [
    {
      "name": "msfs_theorem_5_1_proof_template",
      "kind": "trivial-placeholder",
      "framework_lineage": "msfs",
      "file": "theorems/msfs/05_afnt_alpha/theorem_5_1.vr"
    }
    // ...
  ]
}
```

### Interpretación de filas de marcadores de posición {#interpreting-placeholder-rows}

Un marcador de posición puede señalar una definición, una cita de fuente o un límite de confianza previsto.
Su nombre o cita no establece la ley matemática asociada. Un
marcador cuya proposición es `true` solo demuestra `true`. Antes de afirmar la ley,
enuncia su proposición real y aporta evidencia comprobada o una suposición explícita
y revisada.

## `verum audit --coord-consistency` {#verum-audit-coord-consistency}

En `verum audit --coord --format json` (esquema 3), `frameworks[].origin` indica el origen de cada etiqueta. Si todas las referencias tienen el valor `catalogue`, `per_theorem[].dependency_max` contiene el mayor ν citado como cadena. `inferred_nu` incluye también `@verify` en el máximo. `inferred_tau` es la conjunción de los valores τ citados.

Una sola referencia con `unregistered` o `meta_classifier` deja los tres campos en `null`, incluso con `@verify`. En `--coord-consistency` cada fila incrementa un único contador.

| Clasificación | Definición | Qué significa |
|---|---|---|
| `consistent` | `dependency_max ≠ null`, `inferred_nu = dependency_max` | La estrategia mantiene el máximo |
| `verify_lift` | `inferred_nu > dependency_max` | La estrategia eleva el máximo |
| `unclassified` | `unregistered` / `meta_classifier` | Solo informativo. Revise las etiquetas citadas |
| `missing_framework` | El teorema tiene `@verify(...)` pero **ninguna** cita `@framework(...)` | **Violación** — la afirmación del teorema carece de linaje de marco registrado |

La auditoría de metadatos permanece separada de la comprobación de pruebas.
`infer_with_full_context` en `crates/verum_kernel/src/infer.rs` propaga la coordenada
del teorema a través de obligaciones de tipado recursivas y comprueba cada referencia a axiomas
cuando ambas coordenadas están disponibles. Las definiciones transparentes conservan el requisito
de cita más estricto de su tipo y cuerpo, de modo que un alias no puede borrarlo.
Los axiomas sin anotar y los llamadores sin coordenada de teorema no reciben esta
comprobación de política de coordenadas; una clasificación de auditoría por sí sola no establece
la validez de una prueba.

### Salida ilustrativa {#coord-consistency-output}

Selección de campos de ambos informes

`verum audit --coord --format json`

```json
{
  "schema_version": 3,
  "frameworks": [
    {"framework": "diakrisis", "origin": "meta_classifier"},
    {"framework": "owl2_fs", "origin": "catalogue"}
  ],
  "per_theorem": [
    {
      "frameworks_cited": ["owl2_fs"],
      "verify_strategy": "fast",
      "dependency_max": "1",
      "inferred_nu": "2",
      "inferred_tau": true,
      "minimum_depth": null,
      "minimum_status": "unproven"
    },
    {
      "frameworks_cited": ["diakrisis", "owl2_fs"],
      "verify_strategy": "fast",
      "dependency_max": null,
      "inferred_nu": null,
      "inferred_tau": null,
      "minimum_depth": null,
      "minimum_status": "unproven"
    }
  ]
}
```

`verum audit --coord-consistency --format json`

```json
{
  "schema_version": 2,
  "totals": {
    "consistent": 0,
    "verify_lift": 1,
    "unclassified": 1,
    "missing_framework": 0
  }
}
```

El rastreador finaliza con código de salida 1 si se encuentra alguna fila `missing_framework`.

### Lectura de las clasificaciones {#reading-the-classifications}

Todas las filas de `per_theorem` llevan `minimum_depth: null` y `minimum_status: "unproven"`. Certificar el mínimo exige un testigo común a esa profundidad y una prueba de que no existe ninguno a menor profundidad.

Sean `k` un número natural cualquiera, `n` la profundidad y `w` un booleano. Definimos `P(n,w) = (w = false ∨ k ≤ n)` y `Q(n,w) = (w = true)`. A profundidad cero, `false` satisface P y `true` satisface Q. El único testigo común posible es `true`, así que la profundidad mínima conjunta es `k`, incluso si `k = 0`.

## Patrón de compuerta en CI {#ci-gate-pattern}

Ambas auditorías se integran en el `Makefile` del lado del corpus:

```makefile
.PHONY: audit-framework-soundness
audit-framework-soundness:
    $(VERUM) audit --framework-soundness --format json > audit-reports/framework-soundness.json
    @$(VERUM) audit --framework-soundness | head -5

.PHONY: audit-coord-consistency
audit-coord-consistency:
    $(VERUM) audit --coord-consistency --format json > audit-reports/coord-consistency.json
    @$(VERUM) audit --coord-consistency | head -10
```

`audit-coord-consistency` devuelve un código de salida distinto de cero ante cualquier violación —
`make audit-coord-consistency` hace fallar la compilación. `audit-framework-soundness`
emite el informe pero no falla (se espera que el conjunto `trivial-placeholder` sea
distinto de cero en un corpus que contenga dichos marcadores).

## Superficies relacionadas {#related-surfaces}

* **[Auditoría de honestidad de pruebas](./proof-honesty.md)** — rastreador `verum audit
  --proof-honesty` para clasificación de la forma del cuerpo de prueba.
* **[`verum audit --coord`](./msfs-coord.md)** — coordenada MSFS `(Framework, ν, τ)`
  por teorema (el sustrato que valida esta auditoría).
* **[`verum audit --coherent`](./coherence.md)** — coherencia operativa
  (correspondencia α-cert ⟺ ε-cert).
* **[Núcleo confiable](./trusted-kernel.md)** — el núcleo LCF +
  compuerta de admisión `K-FwAx` en el módulo `axiom`.
