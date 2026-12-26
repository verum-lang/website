---
title: "Auditorías de consistencia de coordenadas + solidez de marcos"
sidebar_position: 19
description: "Documentación de Verum: Auditorías de consistencia de coordenadas + solidez de marcos."
locale: "es"
canonicalId: "verification/coord-consistency-audit"
canonicalSha256: "ca8fd70c6dd1c336"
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

Recopila coordenadas por declaración a partir de citas de marco y anotaciones de
verificación usando `invert_to_per_theorem`. Compara cada coordenada informada
con la coordenada base del marco citado y clasifica las citas faltantes:

| Clasificación | Definición | Qué significa |
|---|---|---|
| `consistent` | `inferred_nu` coincide con el ν base del marco máximo citado | El ν del teorema proviene puramente de las citas de marco |
| `verify-lift` | `inferred_nu` difiere de la coordenada base del marco inferido | Informa la diferencia de coordenada derivada de la anotación; no comprueba una prueba |
| `missing-framework` | El teorema tiene `@verify(...)` pero **ninguna** cita `@framework(...)` | **Violación** — la afirmación del teorema carece de linaje de marco registrado |

La auditoría de metadatos permanece separada de la comprobación de pruebas.
`infer_with_full_context` en `crates/verum_kernel/src/infer.rs` propaga la coordenada
del teorema a través de obligaciones de tipado recursivas y comprueba cada referencia a axiomas
cuando ambas coordenadas están disponibles. Las definiciones transparentes conservan el requisito
de cita más estricto de su tipo y cuerpo, de modo que un alias no puede borrarlo.
Los axiomas sin anotar y los llamadores sin coordenada de teorema no reciben esta
comprobación de política de coordenadas; una clasificación de auditoría por sí sola no establece
la validez de una prueba.

### Salida ilustrativa {#coord-consistency-output}

```text
$ verum audit --coord-consistency
--> Coord-consistency audit (corpus-side supremum-of-cited-coords gate)
scanned 33 files, 219 per-theorem-coord rows + 0 no-citation @verify items
  consistent           84
  verify_lift          135
  missing_framework    0
```

El rastreador finaliza con código de salida 1 si se encuentra alguna fila `missing_framework`.

### Lectura de las clasificaciones {#reading-the-classifications}

- `consistent` significa que la coordenada informada coincide con la coordenada base
  del marco citado. No es un resultado de validez del teorema.
- `verify-lift` registra una diferencia de coordenada asociada con la estrategia de
  verificación. Una anotación por sí sola no descarga sus obligaciones de prueba.
- `missing-framework` significa que una declaración tiene una anotación de verificación sin
  una cita de marco. Es una violación de política de linaje, no una demostración
  de que la proposición sea falsa.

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
