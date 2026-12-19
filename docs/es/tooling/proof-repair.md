---
sidebar_position: 13
title: Reparación de pruebas
description: "Documentación de Verum: Reparación de pruebas."
locale: "es"
canonicalId: "tooling/proof-repair"
canonicalSha256: "318c2c8ea9536530"
slug: "/es/docs/tooling/proof-repair"
---

# `verum proof-repair` — Sugerencias estructuradas de reparación {#verum-proof-repair-structured-repair-suggestions}

Cuando el núcleo rechaza un término o el verificador de tipos falla en una
obligación, las herramientas posteriores (IDE / REPL / CLI) necesitan más que un
simple mensaje de error: necesitan **sugerencias de reparación accionables**
ordenadas por probabilidad, con pistas de teoremas relacionados, enlaces
profundos a la documentación y campos estructurados adecuados para acciones de
código en el IDE.

`verum proof-repair` es la interfaz CLI de ese motor.

## Modelo mental {#mental-model}

Un fallo de prueba o del núcleo se clasifica en una de nueve **clases de
fallo** tipadas:

| Clase | Causa |
|---|---|
| `refine-depth`  | K-Refine rechazado: la comprensión estricta en profundidad incumple `dp(P) < dp(A) + 1`. |
| `positivity`    | K-Pos rechazado: violación de positividad estricta en un tipo inductivo. |
| `universe`      | K-Univ rechazado: inconsistencia de nivel de universo. |
| `fwax-not-prop` | K-FwAx rechazado: el cuerpo de un axioma del marco no está en `Prop`. |
| `adjunction`    | K-Adj-Unit / K-Adj-Counit rechazados: fallo en el viaje de ida y vuelta. |
| `type-mismatch` | Falló la unificación de tipos. |
| `unbound-name`  | Referencia a un nombre no vinculado. |
| `apply-mismatch`| La firma del objetivo de `apply` no coincide con la meta. |
| `tactic-open`   | La táctica devolvió `Open` — no pudo cerrar la obligación. |

Para cada clase, el motor emite de 1 a 4 **sugerencias de reparación**
ordenadas. Cada sugerencia incluye:

- `snippet` — fragmento de código listo para insertar (que un IDE aplica como acción de código).
- `rationale` — justificación en una línea.
- `applicability` — `machine_applicable` / `maybe_incorrect` /
  `has_placeholders` / `speculative`.
- `score` — probabilidad en `[0, 1]`.
- `doc_link` — enlace profundo opcional.

## Subcomando {#subcommand}

```bash
verum proof-repair --kind <K> [--field key=value]… \
                   [--max <N>] [--format plain|json]
```

`--field` es repetible. Los campos obligatorios por clase se validan de
antemano y el mensaje de error indica la clave faltante.

### Esquema de campos por clase {#field-schema-per-kind}

| Clase | Claves `--field` obligatorias |
|---|---|
| `refine-depth`  | `refined_type`, `predicate_depth` |
| `positivity`    | `type_name`, `constructor`, `position` |
| `universe`      | `source_universe`, `expected_universe` |
| `fwax-not-prop` | `axiom_name`, `body_sort` |
| `adjunction`    | `side` (debe ser `unit` o `counit`) |
| `type-mismatch` | `expected`, `actual` |
| `unbound-name`  | `name` |
| `apply-mismatch`| `lemma_name`, `actual_conclusion`, `goal` |
| `tactic-open`   | `tactic`, `reason` |

### Ejemplos {#examples}

```bash
$ verum proof-repair --kind unbound-name --field name=foo_lemma
Failure kind: unbound-name
Suggestions (2):

  1. [0.80 | has_placeholders] mount <module>.{foo_lemma};
     ↪ unbound name — add a `mount` declaration importing the symbol from its defining module
     📖 https://docs.verum.lang/kernel/module-system
  2. [0.50 | speculative]      // `foo_lemma` is undefined.  Did you mean a lemma in scope?
     ↪ unbound name — query the suggestion engine for near-miss alternatives
```

```bash
$ verum proof-repair --kind refine-depth \
    --field refined_type=CategoricalLevel \
    --field predicate_depth=ω·2 \
    --format json
{
  "schema_version": 1,
  "kind": "refine-depth",
  "suggestion_count": 2,
  "suggestions": [
    { "snippet": "// reduce the predicate's modal depth ...",
      "rationale": "K-Refine kernel rule requires the refinement predicate's depth to be strictly below the carrier-type's depth + 1",
      "applicability": "has_placeholders",
      "score": 0.85,
      "doc_link": "https://docs.verum.lang/kernel/k-refine" },
    { "snippet": "@require_extension(vfe_7) ...",
      "rationale": "Opt into the K-Refine-omega rule (ordinal-valued depth) when finite-depth refinement is too restrictive",
      "applicability": "speculative",
      "score": 0.45,
      "doc_link": "https://docs.verum.lang/kernel/k-refine-omega" }
  ]
}
```

## Contrato de validación — `verum proof-repair` {#validation-contract}

| Regla | Mensaje de error |
|---|---|
| `--kind` desconocido | `unknown --kind 'X' (valid: refine-depth, positivity, …)` |
| Falta `--field` obligatorio | `--kind X requires --field <key>=<value>` |
| `--field` mal formado (sin `=`) | `--field must be 'key=value', got '...'` |
| `--field` con clave vacía | `--field key must be non-empty` |
| `adjunction --field side=garbage` | `--field side must be 'unit' or 'counit'` |
| `--max 0` | `--max must be > 0` |
| `--format` distinto de `plain`/`json` | `--format must be 'plain' or 'json'` |

## Contrato de clasificación {#ranking-contract}

Las sugerencias se ordenan por puntuación descendente; los empates se resuelven
por orden de origen. Toda clase produce ≥ 1 sugerencia para que los consumidores
de IDE nunca reciban una lista vacía.

## Catálogo de sugerencias por clase {#per-kind-suggestion-catalogue}

### `refine-depth` {#refine-depth}

K-Refine rechaza el refinamiento estricto en profundidad cuando la profundidad
modal del predicado no es estrictamente menor que la profundidad del tipo
portador + 1. La reparación ofrece:

1. **Reducir la profundidad del predicado** (puntuación 0.85, `has_placeholders`) —
   la corrección de principio; reformula el predicado para que cumpla
   `dp(P) < dp(A) + 1`.
2. **Habilitar K-Refine-omega** (puntuación 0.45, `speculative`) — cuando la
   profundidad finita es realmente demasiado restrictiva, solicita la regla de
   profundidad con valores ordinales mediante `@require_extension(vfe_7)`.

### `positivity` {#positivity}

K-Pos rechaza la recursión no estrictamente positiva (Berardi 1998 deriva
`False` a partir de cualquier ocurrencia negativa).

1. **Reposicionar la referencia recursiva** (puntuación 0.9,
   `has_placeholders`) — mueve el tipo recursivo a una posición estrictamente
   positiva (a la derecha de toda flecha, nunca dentro de un argumento con tipo
   de función).
2. **Convertir a `@coinductive`** (puntuación 0.35, `speculative`) — si
   deseas una autorreferencia productiva (en lugar de bien fundada), declara el
   tipo como coinductivo.

### `universe` {#universe}

K-Univ exige que el universo de origen sea ≤ al universo esperado.

1. **Añadir ascenso explícito de universo** (puntuación 0.8) — envuelve en
   `Lift<T>(_)` o anota el tipo para elevar el nivel de universo.

### `fwax-not-prop` {#fwax-not-prop}

K-FwAx solo admite cuerpos de axiomas del marco tipados con `Prop`. Cualquier
otra cosa permitiría a los usuarios postular funciones computables arbitrarias.

1. **Reformular como predicado con valor en `Prop`** O BIEN
2. **Degradar a `@def`** si deseas una vinculación definicional.

### `adjunction` {#adjunction}

K-Adj-Unit / K-Adj-Counit hacen cumplir la identidad de ida y vuelta α ⊣ ε.

1. **Comprobar la identidad de ida y vuelta** (puntuación 0.7) — verifica
   `alpha_of(epsilon(α)) ≡ α` (o el dual en el lado del counidad) salvo
   equivalencia de calibre.

### `type-mismatch` {#type-mismatch}

El tipo inferido y el tipo esperado difieren.

1. **Añadir conversión / coerción explícita** (puntuación 0.75) o corregir el
   término circundante.

### `unbound-name` {#unbound-name}

El identificador citado no se resuelve en el ámbito actual.

1. **Añadir un `mount`** (puntuación 0.8) — `mount <module>.{name};`.
2. **Consultar al motor de sugerencias** alternativas aproximadas mediante
   `verum proof-draft --suggest`.

### `apply-mismatch` {#apply-mismatch}

La conclusión del lema aplicado no unifica con la meta actual.

1. **Instanciar el lema con argumentos explícitos** (puntuación 0.78,
   `has_placeholders`) — consulta `apply X with [a, b]`.
2. **Recurrir a `apply auto;`** (puntuación 0.35, `maybe_incorrect`) — la
   búsqueda por portafolio SMT puede descargar la meta automáticamente.

### `tactic-open` {#tactic-open}

La táctica no pudo cerrar la meta; encadena alternativas o pasa a una prueba
manual.

1. **Encadenar una estrategia más estricta** (puntuación 0.55, `speculative`) —
   `apply <tactic> || apply auto || apply lia`.

## Integración típica en IDE {#typical-ide-integration}

```bash
# Cuando una ejecución de verify falla por un rechazo de regla del núcleo, el IDE
# invoca el comando con los datos estructurados del fallo y muestra las
# sugerencias principales como acciones de código.
verum proof-repair --kind unbound-name --field name=foo_lemma --format json \
| jq '.suggestions[0]'
```

El enlace `doc_link` de cada sugerencia se abre en el navegador cuando el
usuario selecciona «More info» en la acción de código.

## Composición de motores de reparación personalizados {#composing-custom-repair-engines}

Los motores locales del proyecto se conectan junto al catálogo predeterminado:
adaptadores de reparación con LLM, adaptadores conscientes del corpus MSFS y
catálogos locales de atajos del proyecto. La interfaz CLI permanece idéntica;
las sugerencias combinadas se reordenan por puntuación, resolviendo los empates
por orden de origen.

## Integración futura {#future-integration}

La CLI actual requiere que el usuario proporcione `--kind` + campos
estructurados manualmente. El camino natural en producción es la proyección
automática: cada rechazo del núcleo durante `verum verify` se asigna a una
clase de fallo tipada, el emisor de diagnósticos invoca el motor de reparación
en línea y los consumidores de IDE ven sugerencias de reparación ordenadas en
cada diagnóstico de error de tipo, fallo de refinamiento o rechazo del núcleo
sin necesidad de activación explícita.

Esa proyección está en desarrollo; la interfaz CLI se distribuye ahora para que
las herramientas externas puedan integrarse hoy contra el esquema JSON estable.

## Referencias cruzadas {#cross-references}

- **[Verificación → contraejemplos](/es/docs/verification/counterexamples)** —
  cuando SMT devuelve SAT, el modelo es el detalle del fallo; este motor de
  reparación es el complemento *constructivo*.
- **[Catálogo de tácticas](/es/docs/tooling/tactic-catalogue)** — muchos
  fragmentos de reparación citan una invocación de táctica (`apply auto;`,
  `mount X;`); el catálogo es la fuente de verdad para las formas de las
  tácticas.
- **[Referencia → glosario](/es/docs/reference/glossary)** — enlace cruzado a
  las descripciones de códigos de error.
