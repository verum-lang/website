---
sidebar_position: 18
title: REPL de pruebas
description: "Documentación de Verum: REPL de pruebas."
locale: "es"
canonicalId: "tooling/proof-repl"
canonicalSha256: "008b0170a7937cc2"
slug: "/es/docs/tooling/proof-repl"
---

# `verum proof-repl` — REPL de pruebas interactivo con retroalimentación paso a paso {#verum-proof-repl-live-proof-repl-with-stepwise-feedback}

`verum proof-repl` es un controlador por lotes no interactivo para la máquina de
estados del REPL de pruebas. Aplica tácticas, navega con deshacer / rehacer,
solicita pistas y emite el árbol de pruebas resultante como Graphviz DOT, todo
desde la shell y con retroalimentación completa de nivel de núcleo en cada
paso.

Está diseñado para tres audiencias:

- **Matemáticos** que elaboran una prueba paso a paso en un archivo de guion y
  la reproducen de forma determinista.
- **Integraciones IDE / TUI** (el consumidor natural en producción) que
  integran la misma máquina de estados y la presentan en un panel.
- **Guiones de CI** que fijan transcripciones de pruebas como pruebas de
  regresión.

## Inicio rápido {#quick-start}

Un pequeño lema aritmético y una comprobación ejecutable listos para ejecutarse paso a paso en `verum proof-repl`:

```verum
/// A small arithmetic lemma suitable for stepwise replay in `verum proof-repl`.
lemma add_comm_int(a: Int, b: Int)
    ensures a + b == b + a
{
    proof by auto
}

fn sum_pair(a: Int, b: Int) -> Int {
    a + b
}

fn main() {
    let lhs = sum_pair(13, 29);
    let rhs = sum_pair(29, 13);
    assert_eq(lhs, rhs);
    print(f"proof-repl lemma checked: {lhs} == {rhs}");
}
```

## Modelo mental {#mental-model}

Una sesión de REPL consta de tres elementos:

1. Un **teorema** (nombre + proposición enfocada) y un **ámbito de lemas** que
   el verificador del núcleo utiliza para validar los pasos `apply NAME`.
2. Una **pila de historial** de tácticas aceptadas: cada `apply` exitoso apila
   un paso. `undo` desapila la cima hacia una pila de rehacer; un nuevo `apply`
   tras `undo` limpia la pila de rehacer.
3. Un **árbol de pruebas**: el grafo acíclico dirigido de pasos aceptados, apto
   para visualizarse como Graphviz DOT.

Cada comando produce una respuesta tipada que contiene una instantánea del
nuevo estado más el veredicto del paso (`Accepted` / `Rejected` con causa /
`NoOp` / `Hints` / `Tree`). Los pasos rechazados **no mutan el estado**: se
mantiene el contrato de fallo cerrado (*fail-closed*) estilo LCF.

La sesión CLI por lotes (`DefaultReplSession`) valida cada paso de táctica
mediante `PatternKernelChecker` (comprobando las formas canónicas de las tácticas
y resolviendo `apply NAME` frente al ámbito `--lemma` suministrado).
La descarga semántica completa de pruebas la realizan `verum verify` y
`verum elaborate-proof`.

## Referencia de subcomandos {#subcommand-reference}

```bash
verum proof-repl batch --theorem <T> --goal <G> [--lemma ...]
                       [--commands <FILE>] [--cmd <LINE>]…
                       [--format plain|json]

verum proof-repl tree  --theorem <T> --goal <G> [--lemma ...]
                       [--apply <STEP>]…
```

### `batch` {#batch}

Ejecuta una secuencia de comandos del REPL de forma no interactiva. Los comandos
provienen de un archivo (`--commands`) y/o de flags `--cmd` repetidos; ambos
flujos se concatenan en orden de CLI (primero el archivo, luego los comandos en
línea).

#### Sintaxis de guion de comandos {#command-script-syntax}

Un comando por línea. Las líneas en blanco y los comentarios `#` se omiten.

| Línea | Comando |
|---|---|
| `apply <tactic>` (o `<tactic>` sin prefijo) | Aplica una táctica. |
| `undo` | Deshace el último paso aceptado. |
| `redo` | Vuelve a aplicar el paso deshecho más recientemente. |
| `status` | Imprime la instantánea de metas abiertas. |
| `show-goals` | Igual que `status` (alias). |
| `show-context` | Igual que `status` (hipótesis + lemas en ámbito). |
| `visualise` (o `visualize`) | Renderiza el árbol de pruebas actual como DOT. |
| `hint` | Hasta 5 sugerencias ordenadas para el siguiente paso. |
| `hint <N>` | Hasta `N` sugerencias. |
| `# anything` | Comentario, se omite. |

Las líneas sin prefijo que no coinciden con una palabra clave se tratan como
`apply <line>` por ergonomía: `intro` y `apply intro` son equivalentes.

#### Salida en texto plano {#plain-output}

```bash
$ verum proof-repl batch \
    --theorem succ_pos \
    --goal "succ(x) > 0" \
    --lemma "succ_pos_lemma:::forall x. x > 0 -> succ(x) > 0" \
    --cmd "intro h" \
    --cmd "apply succ_pos_lemma" \
    --cmd "auto" \
    --cmd visualise
REPL transcript (4 command(s) executed):

  [  1] ✓ apply  intro h  (0ms)  history=1
  [  2] ✓ apply  apply succ_pos_lemma  (0ms)  history=2
  [  3] ✓ apply  auto  (0ms)  history=3
  [  4] visualise:
         digraph proof_tree { ... }

Summary:
  Accepted      3
  Tree          1

Final state:
  history_depth : 3
  redo_depth    : 0
  applied_steps : 3 step(s)
```

#### Salida JSON {#json-output}

La carga útil estructurada es adecuada para consumo en IDE / CI:

```json
{
  "schema_version": 1,
  "count": 4,
  "responses": [
    { "kind": "Accepted", "tactic": "intro h", "elapsed_ms": 0,
      "snapshot": { "theorem_name": "succ_pos", "goals": [...], "focused_goal_id": 0,
        "focused_proposition": "succ(x) > 0", "open_goals": ["succ(x) > 0"],
        "applied_steps": ["intro h"], "history_depth": 1, "redo_depth": 0 } },
    { "kind": "Accepted", "tactic": "apply succ_pos_lemma", "elapsed_ms": 0, ... },
    { "kind": "Accepted", "tactic": "auto", "elapsed_ms": 0, ... },
    { "kind": "Tree", "dot": "digraph proof_tree {\n  ...\n}" }
  ],
  "summary": { "Accepted": 3, "Tree": 1 },
  "final_state": { "theorem_name": "succ_pos", "goals": [], "focused_goal_id": null,
    "focused_proposition": "", "open_goals": [],
    "applied_steps": ["intro h", "apply succ_pos_lemma", "auto"],
    "history_depth": 3, "redo_depth": 0 }
}
```

#### Código de salida {#exit-code}

`batch` termina con código distinto de cero ante **cualquier rechazo del
núcleo** — este es el contrato amigable con CI: una regresión que rompa una
transcripción previamente `Accepted` hace fallar la compilación.

### `tree` {#tree}

Aplica una secuencia de flags `--apply <STEP>` y emite el árbol de pruebas
resultante como Graphviz DOT. Es equivalente en espíritu a `batch` cuando todos
los comandos son `apply` seguidos de un `visualise` final, pero emite únicamente
el DOT — sin transcripción ni resumen. Redirígelo mediante tubería a Graphviz:

```bash
verum proof-repl tree \
    --theorem succ_pos --goal "succ(x) > 0" \
    --lemma "succ_pos_lemma:::forall x. x > 0 -> succ(x) > 0" \
    --apply "intro h" \
    --apply "apply succ_pos_lemma" \
    --apply auto \
| dot -Tsvg -oproof.svg
```

Sale con código distinto de cero ante cualquier rechazo del núcleo.

## Contrato de validación — `verum proof-repl batch` {#validation-contract}

| Regla | Error |
|---|---|
| `--theorem` vacío | `--theorem must be non-empty` |
| `--goal` vacío | `--goal must be non-empty` |
| `--format` distinto de `plain`/`json` | `--format must be 'plain' or 'json', got '<value>'` |
| `--lemma` mal formado (sin `:::`) | ``--lemma must be `name:::signature[:::lineage]`, got `<value>` `` |
| `--lemma` con nombre o signatura vacíos | `--lemma name + signature must be non-empty` |
| `apply` sin táctica | `line <N>: apply: tactic must be non-empty` |
| Error de sintaxis en guion de comandos | `line <N>: <error>` |
| Cualquier rechazo durante `batch` | salida distinta de cero, ``REPL rejected `<tactic>`: <reason>`` |
| Cualquier rechazo durante `tree` | salida distinta de cero, ``tree: kernel rejected `<tactic>`: <reason>`` |

## Ámbito de lemas {#lemma-scope}

El flag `--lemma name:::signature[:::lineage]` refleja la interfaz de
**[redacción de pruebas](/es/docs/tooling/proof-drafting)**: cada lema en
ámbito es reconocido por el verificador del núcleo como un objetivo válido para
`apply NAME`. El linaje predeterminado es `repl`.

```bash
--lemma "succ_pos:::forall x. x > 0 -> succ(x) > 0:::core"
--lemma "add_comm:::∀ a b. a + b = b + a:::corpus"
```

## El formato DOT del árbol de pruebas {#the-proof-tree-dot-format}

Cada paso aceptado se convierte en un nodo; las aristas encadenan sucesores:

```dot
digraph proof_tree {
  rankdir=TB;
  node [shape=box, style=rounded];
  goal_root [label="goal: succ(x) > 0", style="rounded,filled", fillcolor=lightblue];
  step_1 [label="1: intro h\n(0ms)"];
  step_2 [label="2: apply succ_pos_lemma\n(0ms)"];
  step_3 [label="3: auto\n(0ms)"];
  goal_root -> step_1;
  step_1 -> step_2;
  step_2 -> step_3;
}
```

Redirígelo a `dot -Tsvg` / `dot -Tpng` para visualizarlo; el grafo renderizado
puede incrustarse en la salida del generador automático de artículos (consulta
**[Generador automático de artículos](/es/docs/tooling/auto-paper)**).

## Uso en CI {#ci-usage}

Fija una transcripción de prueba para que cualquier cambio futuro en el corpus
se detecte de inmediato:

```bash
# .github/workflows/proof-regression.yml
verum proof-repl batch \
    --theorem ring_add_comm \
    --goal "forall a b. a + b = b + a" \
    --commands proofs/ring_add_comm.repl
```

Cualquier regresión a nivel del núcleo o cambio de nombre en un objetivo de
`apply` produce una salida distinta de cero y hace fallar la compilación. El
archivo `.repl` es un guion de prueba legible por humanos — fácil de comparar y
fácil de revisar.

## Resumen del modelo mental {#mental-model-summary}

- Una sesión de REPL recorre la pila de metas abiertas desde el teorema inicial
  hasta la pila vacía, un `apply` a la vez.
- Cada comando produce una respuesta tipada (`Accepted` / `Rejected` / `Undone` /
  `Redone` / `NoOp` / `Hints` / `Tree` / `Status` / `Error`).
- La pila de historial (con soporte para rehacer) abarata la exploración
  interactiva: deshaz un paso erróneo y prueba otro distinto.
- El árbol de pruebas registra cada paso aceptado para visualización y
  documentación.
- `batch` es el controlador no interactivo; la TUI interactiva es un consumidor
  independiente de la misma máquina de estados.

## Referencias cruzadas {#cross-references}

- **[Catálogo de tácticas](/es/docs/tooling/tactic-catalogue)** — la interfaz
  de combinadores que toda táctica debe respetar.
- **[Redacción de pruebas](/es/docs/tooling/proof-drafting)** — cuando te
  quedas atascado en una meta, el comando `hint` del REPL consume el mismo motor
  de sugerencias.
- **[Reparación de pruebas](/es/docs/tooling/proof-repair)** — cuando un paso
  falla, el motor de reparación produce correcciones estructuradas ordenadas.
- **[Protocolo de tácticas con LLM](/es/docs/tooling/llm-tactic)** — el bucle
  de fallo cerrado estilo LCF que permite a los LLM proponer tácticas; el
  verificador del núcleo del REPL es la misma interfaz.
- **[Generador automático de artículos](/es/docs/tooling/auto-paper)** — cada
  teorema renderizado puede incrustar su árbol de pruebas (DOT) para el
  borrador del artículo.
