---
sidebar_position: 7
title: Registro de puentes de Diakrisis
description: "Superficie de frontera confiable: admisiones explícitas y nombradas que exponen en el núcleo de Verum resultados de teoría de tipos bloqueados por prepublicación."
locale: "es"
canonicalId: "verification/diakrisis-bridge-roster"
canonicalSha256: "fea6b06226f67b20"
slug: "/es/docs/verification/diakrisis-bridge-roster"
---

# Registro de puentes de Diakrisis {#diakrisis-bridge-roster}

El mecanismo de **puente de Diakrisis** hace que las dependencias de prepublicación en el
núcleo de Verum sean **explícitas en la superficie del núcleo** en lugar de quedar silenciosas
en los cuerpos de las pruebas. Cada admisión de puente nombra un resultado específico de Diakrisis
(párrafo + número de teorema) y se expone mediante la pista de auditoría
[`BridgeAudit`](#bridgeaudit-api).

## ¿Por qué puentes? {#why-bridges}

Antes de V2, el núcleo tenía una elección binaria al encontrar una obligación de teoría
de tipos fuera de su fragmento decidible: **rechazar** (la
prueba falla) o **admitir silenciosamente** (cualquier `axiom` de usuario descarga
implícitamente). Ninguna de las dos es aceptable para un asistente de pruebas
industrial.

El soporte de puentes nombrados introduce una tercera
opción: **admisiones de puente nombradas** — el núcleo registra QUÉ resultado de
prepublicación se está admitiendo, produce una pista de auditoría estructurada y
expone la dependencia a los auditores posteriores mediante
`verum audit --bridge-admits`.

## Registro {#roster}

El inventario completo de admisiones de puente:

| `BridgeId` | Cadena de auditoría | Resultado de Diakrisis | Consumidor de regla K |
|------------|---------------------|------------------------|-----------------------|
| `ConfluenceOfModalRewrite` | `diakrisis-16.10` | Teorema 16.10 (confluencia de la reescritura modal) | K-Round-Trip V2 |
| `QuotientCanonicalRepresentative` | `diakrisis-16.7` | Teorema 16.7 (representante canónico de cociente) | K-Round-Trip V2 |
| `CohesiveAdjunctionUnitCounit` | `diakrisis-14.3` | Teorema 14.3 (adjunción triple cohesiva) | K-Round-Trip V2 |
| `EpsMuTauWitness` | `diakrisis-A-3` | Axioma A-3 (testigo τ de σ_α / π_α) | K-Eps-Mu V3-final |
| `DrakeReflectionExtended` | `diakrisis-131.L4` | Lema 131.L4 (reflexión de Drake extendida) | K-Universe-Ascent V2 |

### Diakrisis 16.10 — Confluencia de la reescritura modal {#diakrisis-16-10-confluence-of-modal-rewrite}

**Enunciado** (prepublicación, parafraseado): el sistema de reescritura sobre los
operadores modales `Box`, `Diamond`, `Shape`, `Flat`, `Sharp` (modalidades
cohesivas) es confluente. Dos reducciones distintas de un término portador de modalidades
convergen en un reducto posterior común.

**Por qué está bloqueado por prepublicación**: la prueba se apoya en la interacción de la
adjunción triple cohesiva `(∫ ⊣ ♭ ⊣ ♯)` con la necesitatividad de `Box`/`Diamond`,
que aún no ha aterrizado como algoritmo estructural en el núcleo de
Verum. La prepublicación de Diakrisis contiene la prueba completa; hasta que el
resultado esté mecanizado, V2 lo admite.

**Dónde se invoca**: `verum_kernel::round_trip::canonical_form` —
cuando se agota el presupuesto de iteraciones (`CANONICALIZE_ITERATION_BUDGET = 64`),
se registra `admit_confluence_of_modal_rewrite`.

**Ruta de promoción a V3**: reemplazar el cuerpo de
`admit_confluence_of_modal_rewrite` con el cálculo estructural del reducto
común. Cada sitio de llamada admitido previamente muta de
`audit = {16.10}` a `audit = {}`, reduciendo monótonamente la
frontera confiable.

### Diakrisis 16.7 — Representante canónico de cociente {#diakrisis-16-7-quotient-canonical-representative}

**Enunciado**: igualdad decidible de representantes de cociente módulo
la relación de equivalencia, para `Quotient(base, equiv)`.

**Por qué está bloqueado por prepublicación**: el selector de representante canónico
depende de la elección de una sección del mapa de proyección, lo cual es
no trivial para cocientes no finitos. Diakrisis 16.7 establece la
existencia bajo una hipótesis de definibilidad; el contenido algorítmico
aún no ha sido mecanizado.

**Dónde se invoca**: aún no conectado en `canonical_form`; reservado para
la extensión de reescritura de cocientes V2.5.

### Diakrisis 14.3 — Unidad/counidad de la adjunción cohesiva {#diakrisis-14-3-cohesive-adjunction-unit-counit}

**Enunciado**: naturalidad de unidad/counidad para la terna de adjunción
cohesiva `(∫ ⊣ ♭ ⊣ ♯)`.

**Por qué está bloqueado por prepublicación**: necesaria para el colapso de
`Flat(Sharp(x))` y `Sharp(Flat(x))` en el lado apropiado de la adjunción.
Diakrisis 14.3 contiene la prueba.

**Dónde se invoca**: aún no conectado en `canonical_form` — reservado para
la extensión de reescritura adyacente cohesiva.

### Diakrisis A-3 — Testigo τ de K-Eps-Mu {#diakrisis-a-3-k-eps-mu-τ-witness}

**Enunciado**: construcción del testigo τ de σ_α / π_α para la regla de naturalidad
K-Eps-Mu. Concretamente: dado un 2-funtor `M` y una articulación
`α`, construir la equivalencia natural `τ : ε ∘ M ≃ A ∘ ε`.

**Por qué está bloqueado por prepublicación**: el testigo es el morfismo `Code_S`
combinado con la naturalidad de `Perform_{ε_math}` mediante el axioma A-3. La
prepublicación contiene la construcción completa; mecanización pendiente.

**Dónde se invoca**: `verum_kernel::eps_mu::check_eps_mu_coherence_v3_final`
registra `EpsMuTauWitness` para cuadrados de naturalidad canónicos no idénticos
(después de que las compuertas incrementales V3 acepten).

**Cobertura incremental V3**: las compuertas de preservación de profundidad, preservación
de variables libres e invariancia de normalización β son decidibles
y no invocan el puente — cubren completamente el conjunto de admisiones V0/V1
más los subcasos de identidad de K-Adj-Unit/Counit.

### Diakrisis 131.L4 — Reflexión de Drake extendida {#diakrisis-131-l4-extended-drake-reflection}

**Enunciado**: reflexión de Drake `κ_n → κ_n` en niveles inaccesibles arbitrarios
`n ≥ 3`, más allá de la cota ajustada `κ_2` del Teorema 134.T.

**Por qué está bloqueado por prepublicación**: el Teorema 134.T establece que el universo
`κ_2` es suficiente para el modelo de (∞,2)-pilas; el Lema 131.L4
extiende la clausura por reflexión de Drake a niveles superiores de la torre κ, pero
requiere un argumento de ascenso en múltiples pasos que aún no ha sido
mecanizado.

**Dónde se invoca**: `verum_kernel::universe_ascent::check_universe_ascent_v2`
admite esto para cualquier ascenso que involucre `KappaN(n)` con `n ≥ 3` o
saltos en múltiples pasos `κ_s → κ_t` con `t > s + 1`.

## API de `BridgeAudit` {#bridgeaudit-api}

La pista de auditoría es `verum_kernel::diakrisis_bridge::BridgeAudit`.
Su superficie:

`BridgeAudit` es un recolector de auditoría opaco con las siguientes
operaciones:

| Operación       | Efecto |
|-----------------|--------|
| `new()`         | Construye una auditoría vacía. |
| `record(bridge, context)` | Registra que `bridge` fue admitido en `context`. Idempotente en pares `(bridge, context)`. |
| `admits()`      | Devuelve las admisiones registradas en orden de inserción. |
| `is_decidable()`| `true` sii toda admisión cae dentro del corpus de puentes decidibles. |
| `bridges()`     | Enumera los identificadores estáticos de puentes que conoce el corpus. |

**Invariante de idempotencia**: `record(bridge, ctx)` es idempotente en
pares `(bridge, context)`. El mismo puente invocado desde el mismo
sitio de llamada se registra una sola vez.

**Invariante de decidibilidad**: `audit.is_decidable() == audit.admits().is_empty()`.
Una ejecución que se completa dentro del fragmento decidible V0/V1 deja la
auditoría vacía.

## Invariante estrictamente más fuerte {#strict-stronger-invariant}

Cada promoción V2/V3 es **estrictamente más fuerte** que su predecesora
V0/V1:

> ∀ par `p` admitido por V0/V1, `p` también es admitido por V2/V3 con
> auditoría vacía (`audit.is_decidable() == true`).

Los pares que V2/V3 admiten pero V0/V1 rechazan producen **pistas de auditoría
no vacías**. La frontera confiable se reduce monótonamente a medida que los puentes se
promueven a algoritmos estructurales.

## Flujo de trabajo del auditor {#auditor-workflow}

Los auditores externos usan `verum audit --bridge-admits` (publicado con
JSON `schema_v=1`) para enumerar cada teorema en un corpus que
depende de una admisión de puente. Una ejecución limpia informa:

```
scanned files: N
theorems with bridge-admits: 0
  (decidable corpus — every theorem proves within V0/V1 fragment)
```

Una huella no vacía:

```
scanned files: N
theorems with bridge-admits: 12

by bridge:
  diakrisis-16.10       3
  diakrisis-A-3         9

per-theorem footprint:
  msfs_lemma_3_4_outputs_in_s_s_global   diakrisis-A-3 :: core/math/s_definable/lemma_3_4.vr
  ...
```

## Implicaciones entre formatos {#cross-format-implications}

El flujo de exportación de pruebas en cinco formatos (`verum_codegen::proof_export`)
emite términos de **Lean 4 / Coq / Agda / Dedukti / Metamath** para cada
teorema exportable. Las admisiones de puente aparecen en el término exportado como:

| Formato | Admisión de puente descendida a |
|---------|---------------------------------|
| Lean 4 | `axiom diakrisis_16_10 : ...` (con atributo `@axiom`) |
| Coq | `Axiom diakrisis_16_10 : ...` (`Admitted.` a nivel de módulo) |
| Agda | `postulate diakrisis-16-10 : ...` |
| Dedukti | `diakrisis_16_10 : ...` (sin cuerpo — símbolo de Dedukti) |
| Metamath | `$a` (paso de axioma) en la etiqueta correspondiente |

Los verificadores posteriores ven la misma superficie de frontera confiable que
el auditor de Verum — cada verificación externa revalida la
prueba módulo las mismas admisiones de puente.

## Hoja de ruta de promoción a V3 {#v3-promotion-roadmap}

Cuando un puente de Diakrisis se vuelve mecanizable, la promoción a V3 es un
cambio de **un solo commit**:

1. Reemplazar el cuerpo de `admit_<bridge>` con el algoritmo estructural.
2. La maquinaria de `BridgeAudit` permanece sin cambios — cada sitio de llamada que
   previamente registraba una admisión ahora se completa silenciosamente (porque el
   algoritmo estructural tiene éxito sin invocar `audit.record`).
3. El rastreador `verum audit --bridge-admits` informa `0` para el
   puente recién descargado.
4. Los archivos para verificadores externos emitidos mediante `proof_export` ya no
   referencian el axioma correspondiente — `axiom` de Lean se convierte en un
   `theorem`, `Admitted` de Coq se convierte en `Qed`, `postulate` de Agda
   se convierte en una definición.

La frontera confiable se reduce monótonamente.

## Informes de auditoría {#audit-reports}

La auditoría de `bridge-admits` produce JSON analizable por máquina en
`audit-reports/bridge-admits.json` (`schema_v=1`) cuando se invoca con
`--format json`. Ejemplo:

```json
{
  "schema_version": 1,
  "scanned_files": 245,
  "total_with_admits": 12,
  "by_bridge": {
    "diakrisis-16.10": 3,
    "diakrisis-A-3": 9
  },
  "rows": [
    {
      "theorem": "msfs_lemma_3_4_outputs_in_s_s_global",
      "file": "core/math/s_definable/lemma_3_4.vr",
      "bridges": ["diakrisis-A-3"]
    }
  ]
}
```

Consumo en CI:

```yaml
- name: La huella de bridge-admits no debe crecer
  run: |
    verum audit --bridge-admits --format json > audit-reports/bridge-admits.json
    # Comparar contra la línea base; fallar si aumentó algún conteo de puentes.
    python3 scripts/audit-bridge-diff.py \
      --baseline baseline/bridge-admits.json \
      --current  audit-reports/bridge-admits.json
```

## Véase también {#see-also}

- [Núcleo confiable](trusted-kernel.md) — referencia de reglas K de V0/V1
- [Honestidad de pruebas](proof-honesty.md) — auditoría de cuerpos de teoremas en todo el corpus
- [Exportación de pruebas](proof-export.md) — emisión cruzada de verificadores en cinco formatos
- [Axiomas de marco](framework-axioms.md) — atribución `@framework(name, "citation")`
