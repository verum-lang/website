---
sidebar_position: 33
title: script
description: Scripting integrado — un programa anfitrión en Verum compila y ejecuta scripts de Verum en tiempo de ejecución, en el mismo proceso y sobre el mismo intérprete VBC.
status: partial
status_detail: "Las pruebas de regresión del intérprete cubren callbacks de anfitrión capturados y genéricos, la identidad del anfitrión y el tiempo de vida del identificador Engine. Session, Outcome y World conservan rutas heredadas de identificadores sin procesar; esto no garantiza aislamiento completo ni paridad nativa."
locale: "es"
canonicalId: "stdlib/script"
canonicalSha256: "0f2aada33186dd21"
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
puede informar de este fallo. `script_engine_eval` produce un resultado para
el cual `script_outcome_is_ok` es falso y `script_engine_last_error_kind`
en el motor devuelve 4. Cada resultado fallido permanece legible después de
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

`Engine`, `Session` y `World` se declaran como afines. `Engine` es la interfaz
de compilación y ejecución. `Session`, obtenido mediante `load`, `link` o
`link2`, conserva un script compilado y su estado entre llamadas. `World`
proporciona un entorno compartido.

Estas declaraciones no garantizan por sí mismas la seguridad de los identificadores en tiempo de ejecución.
El registro de identificadores comprobados cubre actualmente `Engine`; las interfaces `Session`,
`World` y de resultados todavía contienen rutas de identificadores sin procesar que requieren
una validación de tiempo de vida independiente.

## Límites de valores y alcance de validación {#value-boundaries-and-validation-scope}

Los callbacks del anfitrión se ejecutan frente al estado de su anfitrión de origen. La evaluación de scripts
utiliza su propio estado de intérprete; un modelo de ejecución compartido no implica
que cualquier valor pueda cruzar montículos sin conversión.

`Engine.call_args` admite actualmente argumentos escalares autocontenidos.
Los argumentos `Text`, `List` y `Map` requieren reconstrucción en el lado del
script. Los valores visibles a través de un `World` compartido constituyen una interfaz distinta y
no garantizan soporte para estos argumentos de llamada.

La aplicación de capacidades también depende del punto de entrada. La ruta de ejecución
de resultados del motor instala su política de capacidades; las sesiones compiladas y los mundos
anidados aún no heredan esa autoridad de manera uniforme. Reutilizar el intérprete no es
suficiente para garantizar el aislamiento del entorno de pruebas. Consulte
[límites de aplicación de scripts](/es/docs/getting-started/script-mode#enforcement-limits).

Las pruebas de regresión de callbacks e identificadores del intérprete se encuentran en
[`script_host_callable.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/tests/script_host_callable.rs).
Incluyen el envoltorio real de `Engine`, callbacks genéricos capturados y anidados,
propiedad de anfitrión inválida, fallos en callbacks e identificadores obsoletos.
No garantizan la conformidad completa del módulo, el aislamiento de scripts no
confiables ni la paridad con la integración nativa.
