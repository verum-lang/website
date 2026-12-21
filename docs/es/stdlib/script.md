---
sidebar_position: 33
title: script
description: Scripting integrado — un programa anfitrión en Verum compila y ejecuta scripts de Verum en tiempo de ejecución, en el mismo proceso y sobre el mismo intérprete VBC.
status: partial
status_detail: "Las pruebas de regresión del intérprete cubren callbacks de anfitrión capturados y genéricos, la identidad del anfitrión y el tiempo de vida del identificador Engine. Session, Outcome y World conservan rutas heredadas de identificadores sin procesar; esto no garantiza aislamiento completo ni paridad nativa."
locale: "es"
canonicalId: "stdlib/script"
canonicalSha256: "ecb42bd2b82df6a2"
slug: "/es/docs/stdlib/script"
---

# `core.script` — Verum como su propio lenguaje de scripting {#core-script-verum-as-its-own-scripting-language}

Un programa anfitrión en Verum puede compilar y ejecutar **scripts** de Verum en tiempo de ejecución,
en el mismo proceso y sobre el mismo intérprete VBC en el que se ejecuta el propio anfitrión.

`Engine` compila el código fuente a través del hook de compilación instalado en el anfitrión y lo ejecuta
en un intérprete. Sin ese hook, la evaluación de código fuente devuelve
`CompilerUnavailable`; ejecutar un módulo ya compilado es una operación
distinta. La integración nativa requiere su propia integración de compilador y tiempo de ejecución.

En código nativo, el motor de bajo nivel `core.intrinsics.runtime.scripting`
informa de este fallo directamente. `script_engine_eval` produce un resultado para
el cual `script_outcome_is_ok` es falso y `script_engine_last_error_kind`
en el motor devuelve `4` (`ErrorKind.Unavailable`). Cada resultado fallido permanece legible después de
liberar el motor. Libere cada resultado con `script_outcome_free` y
cada motor con `script_engine_free`. Pasar un identificador expirado o del
tipo incorrecto desencadena un error en tiempo de ejecución.

```verum
mount core.script.{Engine, ScriptValue, ScriptResult};

fn main() {
    let engine = Engine.new();
    match engine.eval("fn main() -> Int { 42 }") {
        ScriptResult.Ok(ScriptValue.Int(value)) => assert(value == 42),
        _ => panic("script failed"),
    }
}
```

## Superficie de la API pública {#public-api-surface}

`core.script` reexporta seis tipos principales desde `core.script.engine`:

| Tipo | Rol |
|---|---|
| `Engine` | Superficie de anfitrión afín para compilar y ejecutar (`new`, `sandboxed`, `set_*`, `register`, `eval`, `call`, `call_args`, `load`, `link`, `link2`, `stdout`, `last_error`, `last_error_kind`). |
| `Session` | Identificador afín compilado una sola vez sobre uno o más scripts enlazados que comparten un montículo (`Session.call(fn_name)`). |
| `World` | Entorno de evaluación persistente afín cuya tabla compartida y montículo se mantienen entre llamadas a `World.eval(source)` (`World.new`, `World.eval`). |
| `ScriptValue` | Valor serializado en la frontera anfitrión/script: `Nil`, `Bool(Bool)`, `Int(Int)`, `Float(Float)`, `Text(Text)`, `List(List<ScriptValue>)`, `Map(List<(ScriptValue, ScriptValue)>)`, `Unknown`. |
| `ScriptResult` | Resultado de evaluación: `Ok(ScriptValue)` o `Err(Text)`. |
| `ErrorKind` | Categoría estructurada de fallo devuelta por `Engine.last_error_kind()`: `NoError`, `Compile`, `Runtime`, `NotFound`, `Unavailable`, `Internal`. |

Cree un motor con recursos acotados mediante
`Engine.sandboxed(memory_limit, instruction_limit, time_limit_ms)` (pasar `0`
deja sin acotar un límite individual). Pase valores del anfitrión a un script
antes de `eval` o `call` con `set_int`, `set_text`, `set_bool`, `set_float`,
`set_list` y `set_map`, e inspeccione la salida capturada del script mediante
`engine.stdout()`.

## Callbacks del anfitrión {#host-callbacks}

`Engine.register(name, callback)` acepta `fn(Int) -> Int`. Un callback conserva
su entorno capturado y los argumentos genéricos léxicos requeridos por su
cuerpo, incluidos los cierres anidados. El registro preserva el valor invocable;
no convierte un cierre en un identificador de función simple.

Un callback está vinculado a su intérprete y módulo anfitriones de origen. Un anfitrión
externo, un anfitrión expirado o un reinicio del anfitrión invalidan esa autoridad. Los errores
de callback se propagan de vuelta a través de la evaluación del script. Las operaciones de `Engine`
usan identificadores propiedad del intérprete y un préstamo de ejecución exclusivo: se rechazan los
identificadores obsoletos y el acceso reentrante a un motor activo.

## Los tres identificadores afines {#the-three-affine-handles}

`Engine`, `Session` y `World` se declaran como `affine`. `Engine` es la interfaz
de compilación y ejecución. `Session`, obtenido mediante `load`, `link` o
`link2`, conserva scripts compilados y estado compartido entre invocaciones de
`Session.call` sin volver a compilar. `World` proporciona un entorno compartido
de evaluación persistente entre llamadas de script completo a `World.eval`.

Estas declaraciones no garantizan por sí mismas la seguridad de los identificadores en tiempo de ejecución.
El registro de identificadores comprobados cubre `Engine`; las interfaces `Session`,
`World` y de resultados usan rutas de identificadores sin procesar que requieren
una validación de tiempo de vida independiente.

## Límites de valores y alcance de validación {#value-boundaries-and-validation-scope}

Los callbacks del anfitrión se ejecutan frente al estado de su anfitrión de origen. La evaluación de scripts
utiliza su propio estado de intérprete; un modelo de ejecución compartido no implica
que cualquier valor pueda cruzar montículos sin conversión.

`Engine.call_args` admite argumentos escalares autocontenidos.
Los argumentos `Text`, `List` y `Map` requieren reconstrucción en el lado del
script (o pasarse mediante los configuradores globales del anfitrión `set_text`,
`set_list` y `set_map`). Los valores visibles a través de un `World` compartido
utilizan una interfaz distinta y no garantizan soporte para argumentos
posicionales compuestos en `call_args`.

La aplicación de capacidades también depende del punto de entrada. La ruta de ejecución
de resultados del motor instala su política de capacidades (`ScriptCaps`); las sesiones compiladas y los mundos
anidados no heredan esa autoridad de manera uniforme. Reutilizar el intérprete no es
suficiente para garantizar el aislamiento del entorno de pruebas. Consulte
[límites de aplicación de scripts](/es/docs/getting-started/script-mode#enforcement-limits).

Las pruebas de regresión de callbacks e identificadores del intérprete se encuentran en
[`script_host_callable.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/tests/script_host_callable.rs).
Cubren el envoltorio de `Engine`, callbacks genéricos capturados y anidados,
propiedad de anfitrión inválida, fallos en callbacks e identificadores obsoletos.
No garantizan la conformidad completa del módulo, el aislamiento de scripts no
confiables ni la paridad con la integración nativa.

## Scripts independientes y utilidades de shell {#standalone-scripts-and-shell-helpers}

`core.script` incrusta la ejecución de scripts dentro de un programa anfitrión de Verum en ejecución.
Para scripts independientes de línea de comandos —archivos `.vr` sin código repetitivo lanzados
con un shebang `#!/usr/bin/env verum` o un encabezado TOML `// /// script`,
ejecutados en el intérprete de Nivel 0 o mediante AOT de Nivel 1 con almacenamiento en caché
direccionado por contenido `ScriptCache` (`~/.verum/script-cache/` y `~/.verum/script-aot-cache/`)—,
consulte [Modo script](/es/docs/getting-started/script-mode).

Para argumentos de proceso, auxiliares de salida e inicialización de permisos del encabezado
dentro de scripts de shell (`args`, `arg`, `args_count`, `exit`, `exit_success`,
`exit_failure`, `die`, `bootstrap`, `bootstrap_from_file`, `script_main`), use
`core.shell.script`, documentado en [core.shell](/es/docs/stdlib/shell).
