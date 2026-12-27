---
sidebar_position: 6
title: "REPL"
description: "Sesión interactiva de terminal de Verum respaldada por el verificador de tipos completo, la biblioteca estándar, el preludio de scripts y el intérprete VBC."
locale: "es"
canonicalId: "tooling/repl"
canonicalSha256: "703157d07efc84f1"
slug: "/es/docs/tooling/repl"
---

# REPL {#repl}

`verum repl` ofrece una sesión interactiva de terminal respaldada por el flujo completo de compilación de Verum, la biblioteca estándar integrada, el preludio de scripts bajo demanda y el intérprete VBC. Usa [Studio](/es/docs/tooling/studio) cuando necesites un espacio de trabajo gráfico con navegación de proyectos, diagnósticos del editor y resultados registrados.

## Inicio rápido {#quick-start}

Ejecuta esta función independiente en un archivo o pega `fib` directamente en `verum repl`
para evaluar expresiones interactivas:

```verum
fn fib(n: Int) -> Int {
    let mut a = 0;
    let mut b = 1;
    for _ in 0..n {
        let next = a + b;
        a = b;
        b = next;
    }
    a
}

fn main() {
    assert_eq(fib(0), 0);
    assert_eq(fib(10), 55);
    print(f"repl ok: fib(10)={fib(10)}");
}
```

## Inicio {#launching}

```bash
verum repl
```

Introduce expresiones, enlaces o declaraciones directamente en el indicador:

```text
verum[1]> 1 + 2 * 3
7
verum[2]> let xs = [10, 20, 30]
✓ bound xs
verum[3]> xs.len() * 10
30
verum[4]> :type xs
xs : List<Int>
verum[5]> fn twice(value: Int) -> Int { value * 2 }
✓ 1 item(s) defined
verum[6]> twice(21)
42
verum[7]> :quit
Goodbye!
```

Las expresiones puras se evalúan y muestran su resultado automáticamente. Las llamadas explícitas de salida (`print(...)`, `println(...)`) y las sentencias de control de flujo se ejecutan sin duplicar la impresión.

## Expresiones, enlaces y redefinición {#expressions-bindings-and-redefinition}

- **Enlaces en tiempo de ejecución persistentes**: los enlaces `let` (`let x = ...`, `let mut count = 0`) persisten entre entradas para cualquier valor de ejecución (`List`, `Map`, `Text`, registros, cierres y valores desenvueltos con `?`) sin exigir anotaciones de tipo. Volver a escribir `let x = ...` sombrea limpiamente el enlace anterior.
- **Declaraciones redefinibles**: los elementos de nivel superior `fn`, `type`, `protocol`, `const`, `static`, `implement`, `context` y `mount` permanecen en la sesión. Redefinir un `fn`, `type`, `protocol`, `const` o `static` con nombre reemplaza la definición anterior sin error de símbolo duplicado.
- **Los errores no contaminan la sesión**: un error sintáctico, de tipos o de ejecución revierte la entrada fallida y conserva todos los enlaces y declaraciones válidos previos.
- **Preludio de scripts bajo demanda**: las utilidades de scripting (`args`, `env`, `read_file`, `write_file`, `json`, `toml`, `Regex`, `sh#"..."`, `glob`, `Duration`, `Instant`, `Http1Client`) están disponibles automáticamente sin declaraciones `mount` manuales.

## Edición interactiva y entrada multilínea {#interactive-editing-and-multi-line-input}

En terminales Unix interactivos, `verum repl` incluye edición de línea integrada:

- **Cursor y edición de línea**: flechas izquierda/derecha, Inicio (`Ctrl-A`), Fin (`Ctrl-E`), Backspace, Delete, borrar hasta el final (`Ctrl-K`), borrar hasta el inicio (`Ctrl-U`), borrar palabra (`Ctrl-W`), limpiar pantalla (`Ctrl-L`) y cancelar línea (`Ctrl-C`).
- **Historial persistente**: las flechas arriba/abajo recorren el historial guardado entre sesiones en `~/.verum/repl_history`.
- **Autocompletado con Tab**: completa `:comandos`, palabras clave de Verum, nombres del preludio de scripts y enlaces o declaraciones activos de la sesión.
- **Modo sin TTY**: cuando `stdin` proviene de un archivo o tubería, el REPL cambia automáticamente a lectura de líneas simple sin secuencias de escape.

El indicador cambia a `...` mientras permanezcan abiertos paréntesis `()`, corchetes `[]` o llaves `{}` (ignorando delimitadores dentro de cadenas y comentarios). Usa `:clear` o `Ctrl-C` para descartar un bloque multilínea pendiente.

## Comandos (`:`) {#commands}

| Comando | Acción |
| --- | --- |
| `:help`, `:h` | Mostrar la ayuda de comandos y ejemplos. |
| `:quit`, `:q`, `:exit` | Salir de la sesión REPL y guardar el historial. |
| `:type`, `:t <expr>` | Inferir y mostrar el tipo Verum de `<expr>` mediante el verificador de tipos. |
| `:load`, `:l <file>` | Analizar, validar y cargar declaraciones de un archivo `.vr` en la sesión. |
| `:time <expr>` | Evaluar `<expr>` y mostrar los tiempos de compilación y ejecución. |
| `:bindings`, `:b` | Listar los `mount`, declaraciones y enlaces `let` activos de la sesión. |
| `:history` | Mostrar el historial reciente de comandos de la sesión. |
| `:source` | Mostrar el código fuente ensamblado de la sesión. |
| `:status` | Mostrar el estado del compilador y un resumen de la sesión. |
| `:clear`, `:c` | Descartar el búfer multilínea pendiente. |
| `:reset`, `:r` | Limpiar todos los enlaces, declaraciones y entrada pendiente. |

Una evaluación exitosa en el REPL constituye evidencia de ejecución, no una prueba formal. Usa la [verificación CLI](../verification/gradual-verification.md) para verificar formalmente los contratos de funciones.

## Opciones de CLI y anulaciones de características del lenguaje {#cli-options-and-language-feature-overrides}

```bash
verum repl [--preload FILE] [--skip-verify] [LANGUAGE_FEATURE_FLAGS...]
```

| Bandera | Efecto |
| --- | --- |
| `--preload FILE` | Analiza, valida y carga las declaraciones de `FILE` antes de mostrar el primer indicador. |
| `--skip-verify` | Inicia la sesión en modo de verificación en tiempo de ejecución en lugar del modo de verificación automático, omitiendo la descarga estática de pruebas para iterar de forma interactiva más rápido. |
| `--tier interpret\|aot\|check` | Anula `[codegen].tier`. |
| `--cbgr managed\|checked\|mixed\|unsafe` | Anula `[runtime].cbgr_mode`. |
| `--scheduler single_threaded\|multi_threaded\|work_stealing` | Anula `[runtime].async_scheduler`. |
| `--gpu` / `--no-gpu`, `--gpu-backend metal\|cuda\|rocm\|vulkan\|auto` | Activa o desactiva la generación de código GPU y la selección del backend. |
| `--no-refinement`, `--no-cubical`, `--no-dependent`, `--universe-poly` | Activa o desactiva las puertas de características del sistema de tipos (`[types]`). |
| `--no-unsafe`, `--capabilities`, `--mls public\|secret\|top_secret` | Anula las restricciones de seguridad (`[safety]`). |
| `--no-compile-time`, `--no-derive` | Desactiva la evaluación en tiempo de compilación o la expansión de `@derive(...)` (`[meta]`). |
| `--dap` / `--no-dap`, `--dap-port PORT` | Configura los indicadores de integración de DAP (`[debug]`). |
| `-Z KEY=VAL` / `--set KEY=VAL` | Anulación repetible al estilo del manifiesto aplicada sobre las banderas de alto nivel (por ejemplo, `-Z types.universe_polymorphism=true` o `-Z runtime.cbgr_mode=checked`). |

`verum repl` sintetiza un conjunto base de características del perfil Application
y aplica cualquier bandera de alto nivel seguida de las anulaciones `-Z`
(prevaleciendo `-Z` en caso de conflicto).

## Precarga de archivos {#preloading-files}

Carga declaraciones antes del primer indicador con `--preload`, o dinámicamente durante una sesión con `:load`:

```bash
verum repl --preload helpers.vr --skip-verify
```

```text
verum[1]> :load helpers.vr
✓ Preloaded: helpers.vr
```

## Ejecutar scripts fuera del REPL {#running-scripts-outside-the-repl}

Para comandos breves, tuberías `stdin` o scripts de archivo sin abrir una sesión interactiva, usa `verum -e '<expr>'`, `verum -`, `verum script.vr` o `verum watch script.vr`. Consulta [modo script](../getting-started/script-mode.md) y [Tu primera hora](../getting-started/first-hour.md).

## Véase también {#see-also}

- [Studio](./studio.md)
- [Referencia CLI](../reference/cli-commands.md)
- [Modo script](../getting-started/script-mode.md)
