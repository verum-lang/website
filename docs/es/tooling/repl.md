---
sidebar_position: 6
title: REPL
description: Una sesión de terminal para declaraciones de Verum y salida explícita de programas.
locale: "es"
canonicalId: "tooling/repl"
canonicalSha256: "4c70a1e390832041"
slug: "/es/docs/tooling/repl"
---

# REPL {#repl}

`verum repl` proporciona una sesión de terminal orientada a líneas respaldada
por el compilador y el intérprete VBC. Usa [Studio](/es/docs/tooling/studio)
para disponer de un espacio de trabajo gráfico con navegación de proyectos,
diagnósticos en el editor y resultados registrados.

## Inicio {#launching}

```bash
verum repl
```

Escribe una declaración y úsala en un prompt posterior:

```text
verum[1]> fn twice(value: Int) -> Int { value * 2 }
✓ 1 item(s) defined
verum[2]> print(twice(21));
42
verum[3]> :quit
Goodbye!
```

Usa sentencias explícitas `print(...)` para inspeccionar resultados.
Actualmente, las expresiones sueltas se ejecutan sin mostrar su valor de forma
automática.

## Expresiones y definiciones {#expressions-and-definitions}

Las declaraciones se acumulan como código fuente y se vuelven a compilar para
las operaciones siguientes. Una declaración exitosa queda disponible para los
prompts posteriores. Una declaración fallida no se añade a la sesión.

Un `let` a nivel de prompt se eleva a una declaración de sesión: una
vinculación sin anotación se convierte en `const`, mientras que una vinculación
con tipo explícito se convierte en `static`. Esto no proporciona una variable
local mutable ordinaria que persista entre prompts. Usa un guion o una
aplicación cuando importen el orden de ejecución y el estado persistente en
tiempo de ejecución.

## Entrada multilínea {#multi-line-input}

El prompt cambia a `...` mientras queden delimitadores abiertos. Completa la
entrada para enviarla, o usa `:clear` para descartar el búfer pendiente. Se
trata de una entrada básica por líneas y no de un editor completo; Studio ofrece
el flujo de edición gráfica.

## Comandos (`:`) {#commands}

| Comando | Acción |
| --- | --- |
| `:help`, `:h` | Muestra la ayuda de comandos. |
| `:quit`, `:q`, `:exit` | Finaliza la sesión. |
| `:clear`, `:c` | Descarta el búfer multilínea pendiente. |
| `:reset`, `:r` | Limpia las declaraciones acumuladas y el búfer pendiente. |
| `:source` | Imprime el código fuente de las declaraciones acumuladas. |
| `:status` | Muestra información de la tubería y de la sesión. |

No existen comandos `:verify`, `:load`, `:save`, `:type` ni de perfilado en
este REPL de terminal. Guarda un programa completo y usa la
[verificación en CLI](../verification/gradual-verification.md) para los
contratos de función. Una evaluación exitosa en el REPL constituye evidencia de
ejecución, no una prueba formal.

## Repetición de sesión {#session-replay}

Para cargar declaraciones antes del primer prompt, guarda esto como
`helpers.vr`:

```verum
fn twice(value: Int) -> Int {
    value * 2
}
```

```bash
verum repl --preload helpers.vr
```

Luego introduce `print(twice(21));` para imprimir `42`. La precarga valida y
añade las declaraciones del módulo; no es una reproducción de cuaderno ni un
registro de ejecuciones anteriores.

## Ejecución de un guion (sin REPL) {#running-a-script-no-repl}

Usa `verum script.vr` para un archivo que comience con un shebang de guion, o
`verum run --interp app.vr` para una aplicación que declare `fn main()`. Consulta
el [modo guion](../getting-started/script-mode.md) y
[Tu primera hora](../getting-started/first-hour.md) para ver ejemplos completos.

## Uso programático del REPL {#using-the-repl-programmatically}

El REPL de terminal está implementado por el componente de Rust
`verum_compiler::Repl`. No existe un módulo `core.eval.repl` en la biblioteca
estándar que un programa Verum pueda montar.

## Véase también {#see-also}

- [Studio](./studio.md)
- [Referencia de CLI](../reference/cli-commands.md)
- [Modo guion](../getting-started/script-mode.md)
