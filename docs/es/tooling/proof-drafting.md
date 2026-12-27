---
sidebar_position: 12
title: Redacción asistida de pruebas
description: "Documentación de Verum: Redacción asistida de pruebas."
locale: "es"
canonicalId: "tooling/proof-drafting"
canonicalSha256: "5c97ea1bd813ebdb"
slug: "/es/docs/tooling/proof-drafting"
---

# `verum proof-draft` — Redacción de pruebas sin fricción {#verum-proof-draft-zero-friction-proof-drafting}

`verum proof-draft` es la superficie de IDE / REPL / CI para el
**motor de sugerencias de tácticas clasificadas** de Verum. Dado un nombre de teorema + una
descripción del objetivo enfocado + una lista de lemas disponibles, emite
sugerencias de tácticas de siguiente paso clasificadas con justificaciones, puntuaciones y
categorías — los datos exactos que muestra su IDE al pasar el cursor sobre un
objetivo de prueba abierto.

## Inicio rápido {#quick-start}

Un archivo ejecutable con un lema acotado y un teorema cuyos objetivos abiertos pueden enviarse directamente a `verum proof-draft`:

```verum
lemma succ_strictly_greater(n: Int)
    requires n >= 0 && n < 1000000
    ensures n + 1 > n
{
    proof by auto
}

theorem double_nonneg(n: Int)
    requires n >= 0 && n < 1000000
    ensures n + n >= 0
{
    proof by auto
}

fn clamp_nonneg(x: Int) -> Int {
    if x < 0 { 0 } else { x }
}

fn main() {
    let v = clamp_nonneg(7);
    assert(v + 1 > v);
    assert(v + v >= 0);
    print(f"proof-draft goal checked: v={v}");
}
```

## Modelo mental {#mental-model}

Un estado de prueba enfocado tiene:

- Un **objetivo** — la proposición que intenta demostrar en este momento.
- Un **nombre de teorema** — el propietario del cuerpo de la prueba, usado para la atribución de
  diagnósticos.
- Un conjunto de **lemas disponibles** en ámbito, cada uno con un nombre,
  signatura y linaje (`core` / `corpus` / local del proyecto).

El motor de sugerencias proyecta este estado a una lista clasificada de
**sugerencias**. Cada sugerencia incluye:

- `snippet` — una invocación de táctica lista para insertar (p. ej., `apply succ_pos`).
- `rationale` — justificación en una línea.
- `score` — verosimilitud en `[0, 1]`.
- `category` — `lemma` / `tactic` / `navigation` / `rewrite` / `llm`.

La CLI es la capa de transporte: su editor / script de compilación /
shell la invoca externamente y lee la salida estructurada. Las mismas
sugerencias aparecen en los paneles flotantes del IDE, listas de acciones de código y
elementos de autocompletado.

## Subcomando {#subcommand}

```bash
verum proof-draft --theorem <T> --goal <G> \
                  [--lemma name:::signature[:::lineage]]… \
                  [--max <N>] [--format plain|json]
```

El indicador `--lemma` es repetible y usa `:::` como
separador multicomponente (elegido para evitar colisiones con
identificadores, tipos y cualquier metacaracter común de shell):

```text
--lemma name:::signature[:::lineage]

  name      — identificador estable (el nombre que citaría mediante `apply name`)
  signature — representación impresa del tipo / proposición
  lineage   — etiqueta de procedencia; por defecto "corpus" si está ausente
```

Ejemplo:

```bash
$ verum proof-draft \
    --theorem thm \
    --goal "forall x. x > 0 -> succ(x) > 0" \
    --lemma "succ_pos:::forall x. x > 0 -> succ(x) > 0:::core" \
    --max 5
Goal: forall x. x > 0 -> succ(x) > 0
Theorem: thm
Suggestions (5):

  1. [1.00 | lemma] apply succ_pos;
     ↪ lemma succ_pos (core) — score 1.00, signature forall x. x > 0 -> succ(x) > 0
  2. [0.60 | navigation] intro h;
     ↪ goal is a Π-type / implication — introduce the hypothesis as `h`
  3. [0.20 | tactic] apply auto;
     ↪ automated formal verification + tactic-registry search (verify=formal)
  4. [0.18 | tactic] apply lia;
     ↪ linear-integer-arithmetic decision procedure (kernel-checkable witness)
  5. [0.16 | tactic] apply decide;
     ↪ boolean-tautology truth-table decision (kernel-checkable witness)
```

`--max` trunca la lista clasificada (por defecto 5). `--format json`
emite una carga útil estructurada adecuada para la integración en IDEs:

```json
{
  "schema_version": 1,
  "theorem": "thm",
  "goal": "forall x. x > 0 -> succ(x) > 0",
  "suggestion_count": 5,
  "suggestions": [
    { "snippet": "apply succ_pos;", "rationale": "lemma succ_pos (core) — score 1.00, signature forall x. x > 0 -> succ(x) > 0", "score": 1.0000, "category": "lemma" },
    { "snippet": "intro h;", "rationale": "goal is a Π-type / implication — introduce the hypothesis as `h`", "score": 0.6000, "category": "navigation" },
    { "snippet": "apply auto;", "rationale": "automated formal verification + tactic-registry search (verify=formal)", "score": 0.2000, "category": "tactic" },
    { "snippet": "apply lia;", "rationale": "linear-integer-arithmetic decision procedure (kernel-checkable witness)", "score": 0.1800, "category": "tactic" },
    { "snippet": "apply decide;", "rationale": "boolean-tautology truth-table decision (kernel-checkable witness)", "score": 0.1600, "category": "tactic" }
  ]
}
```

## Contrato de clasificación {#ranking-contract}

El motor por defecto sigue tres reglas:

1. **La unificación directa gana.** Un lema cuya conclusión coincide estructuralmente
   con el objetivo obtiene una puntuación de 1.0 y se clasifica primero.
2. **Los objetivos con forma Π ofrecen `intro`.** Cuando el objetivo es un cuantificador o
   implicación, el motor expone el paso de navegación correspondiente
   (`intro h`, `witness e`, etc.) con puntuación ≥ 0.6.
3. **Alternativa siempre disponible.** Incluso cuando no existe coincidencia directa, el
   motor emite tácticas candidatas de respaldo (`apply auto;` con 0.20,
   `apply lia;` con 0.18 y `apply decide;` con 0.16) para que el usuario
   nunca reciba una lista vacía.

Las sugerencias con puntuación cero se filtran: los lemas cuyas signaturas no
comparten ningún elemento estructural con el objetivo se descartan (sin
ruido de `apply unrelated_lemma;`).

## Contrato de validación — `verum proof-draft` {#validation-contract}

El manejador valida las entradas por adelantado y muestra errores
accionables:

| Regla | Mensaje de error |
|---|---|
| `--theorem` vacío | `--theorem must be non-empty` |
| `--goal` vacío | `--goal must be non-empty` |
| `--max 0` | `--max must be > 0` |
| `--format` no es `plain` / `json` | `--format must be 'plain' or 'json', got '<value>'` |
| `--lemma` mal formado (sin `:::`) | ``--lemma must be `name:::signature[:::lineage]`, got `<value>` `` |
| `--lemma` con `name` vacío | `--lemma name component must be non-empty` |
| `--lemma` con `signature` vacía | `--lemma signature component must be non-empty` |

Cada regla produce un código de salida distinto de cero para que los pipelines de CI puedan confiar en el
contrato.

## Integración típica en IDE {#typical-ide-integration}

Un bucle de shell sencillo invocado desde el *hook* «mostrar sugerencias» de cualquier editor:

```bash
verum proof-draft \
  --theorem "$THEOREM" \
  --goal "$FOCUSED_GOAL" \
  --lemma "$LEMMA1:::$SIG1:::$LINEAGE1" \
  --lemma "$LEMMA2:::$SIG2:::$LINEAGE2" \
  --format json \
| jq -r '.suggestions[] | "\(.score)\t\(.snippet)"'
```

El almacenamiento en caché por IDE es responsabilidad del consumidor; la CLI en sí es
sin estado (*stateless*).

## Uso de sugerencias en sus pruebas {#using-suggestions-in-your-proofs}

Cuando el IDE devuelve una lista clasificada, el flujo de trabajo natural es
aplicar la primera sugerencia al cuerpo abierto de la prueba y repetir:

```verum
@verify(formal)
theorem succ_strictly_positive(x: Int)
    requires x > 0
    ensures succ(x) > 0
    proof by {
        // sugerencia #1: apply succ_pos;
        apply succ_pos
    };
```

Si la sugerencia #1 no cierra el objetivo, el motor se ejecutó sobre el
estado **original** — vuelva a invocar `verum proof-draft` sobre el nuevo
objetivo que produjo la prueba parcial. La mayoría de las integraciones en IDE
se actualizan automáticamente en cada pulsación de tecla.

## Composición de motores de sugerencias personalizados {#composing-custom-suggestion-engines}

La CLI `verum proof-draft` ejecuta `DefaultSuggestionEngine`. Las integraciones
de biblioteca e IDE pueden implementar y componer backends adicionales de
`verum_verification::proof_drafting::SuggestionEngine` —como un adaptador
de propuestas o un comparador difuso de búsqueda en el registro—,
combinando y reclasificando sus listas de `Suggestion` por puntuación antes
de presentarlas al usuario.

## Referencias cruzadas {#cross-references}

- **[Catálogo de tácticas](/es/docs/tooling/tactic-catalogue)** — la
  superficie subyacente de combinadores sobre la que se construye cada sugerencia.
- **[Reparación de pruebas](/es/docs/tooling/proof-repair)** — cuando un objetivo
  *falla*, solicite al motor de reparación correcciones estructuradas y clasificadas.
- **[Verificación → DSL de tácticas](/es/docs/verification/tactic-dsl)** —
  la sintaxis de script de prueba a la que se compilan las sugerencias.
- **[Verificación → pruebas](/es/docs/verification/proofs)** — gramática completa
  del cuerpo de prueba y modelo de ejecución.
