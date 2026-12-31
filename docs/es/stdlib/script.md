---
sidebar_position: 33
title: script
description: "Scripting integrado — un programa anfitrión en Verum compila y ejecuta scripts de Verum en tiempo de ejecución, en el mismo proceso y sobre el mismo intérprete VBC, con serialización de valores tipados, retrollamadas de anfitrión, sesiones de compilación única y mundos compartidos."
status: partial
status_detail: "Las pruebas de conformidad del intérprete en core-tests/script/engine cubren Engine.{eval, call, load, stdout, last_error_kind}, Session.call, World.eval y la clasificación de ErrorKind, junto con regresiones para retrollamadas de anfitrión capturadas y genéricas, identidad del anfitrión y tiempo de vida del manejador Engine; el aislamiento completo y la paridad AOT nativa siguen bajo seguimiento por separado."
locale: "es"
canonicalId: "stdlib/script"
canonicalSha256: "26d5c33f1d8fabd0"
slug: "/es/docs/stdlib/script"
---

# `core.script` — Verum como su propio lenguaje de scripting {#core-script-verum-as-its-own-scripting-language}

**Capa:** Ring 4 (`language-services`) · **Importación:** `mount core.script.{Engine, Session, World, ScriptValue, ScriptResult, ErrorKind};`

`core.script` permite que un programa anfitrión en Verum compile y ejecute scripts de Verum dinámicamente en tiempo de ejecución, en el mismo proceso y sobre el mismo intérprete VBC en el que se ejecuta el anfitrión, sin un tiempo de ejecución de máquina virtual secundario. Los escalares (`Nil`, `Bool`, `Int`, `Float`), `Text`, `List` y `Map` se serializan recursivamente hasta una profundidad de anidamiento arbitraria a través de la frontera anfitrión/script.

Elige `core.script` cuando integres complementos suministrados por el usuario, motores de reglas o scripts de juego/flujo de trabajo dentro de un proceso anfitrión en Verum. Para scripts `.vr` independientes de línea de comandos ejecutados directamente desde el shell, consulta [Modo script](/es/docs/getting-started/script-mode) y [`core.shell.script`](/es/docs/stdlib/shell#script).

## Cómo elegir una API de scripting {#choosing-a-scripting-api}

| Necesidad | Usar | Superficie principal |
| --- | --- | --- |
| Evaluación dinámica de un solo uso con globales y retrollamadas del anfitrión | `Engine.new()` | `eval`, `call`, `call_args`, `set_*`, `register`, `stdout` |
| Evaluación acotada en recursos con límites de memoria, combustible y tiempo real | `Engine.sandboxed(...)` | `Engine.sandboxed(mem, fuel, ms)`, `last_error_kind`, `ErrorKind` |
| Compilar una vez (uno o varios módulos) e invocar repetidamente sobre un montículo compartido | `Session` | `Engine.load`, `Engine.link`, `Engine.link2`, `Session.call` |
| REPL o cuaderno con estado que conserva globales y montículo compartidos entre ejecuciones completas de scripts | `World` | `World.new`, `World.eval`, `script_set_*`, `script_global_*` |
| Scripts `.vr` independientes de línea de comandos ejecutados directamente desde el shell (sin incrustación en anfitrión) | [Modo script](/es/docs/getting-started/script-mode), [`core.shell.script`](/es/docs/stdlib/shell#script) | Ejecutor con *shebang*/frontmatter, `args`, `arg`, `bootstrap`, `script_main` |

## Inicio rápido {#quick-start}

```verum
mount core.script.{Engine, ScriptValue, ScriptResult};

fn main() {
    let engine = Engine.new();
    match engine.eval("fn main() -> Int { 7 * 6 }") {
        ScriptResult.Ok(ScriptValue.Int(value)) => assert_eq(value, 42),
        ScriptResult.Err(msg) => panic(f"script failed: {msg}"),
        _ => panic("unexpected script return value"),
    }
}
```

## Superficie de API pública (`core.script.engine`) {#public-api-surface-core-script-engine}

`core.script` reexporta seis tipos principales desde `core.script.engine`:

| Tipo | Rol |
| --- | --- |
| `Engine` | Superficie de anfitrión `affine` de compilación y ejecución (`new`, `sandboxed`, `set_*`, `register`, `eval`, `call`, `call_args`, `load`, `link`, `link2`, `stdout`, `last_error`, `last_error_kind`; liberado en `Drop`) |
| `Session` | Manejador `affine` de compilación única sobre uno o más scripts enlazados que comparten un montículo (`call(fn_name)`; liberado en `Drop`) |
| `World` | Entorno de evaluación persistente `affine` cuya tabla compartida y montículo persisten entre evaluaciones completas de scripts (`new`, `eval(source)`; liberado en `Drop`) |
| `ScriptValue` | Valor serializado en la frontera: `Nil`, `Bool(Bool)`, `Int(Int)`, `Float(Float)`, `Text(Text)`, `List(List<ScriptValue>)`, `Map(List<(ScriptValue, ScriptValue)>)`, `Unknown` |
| `ScriptResult` | Resultado de evaluación: `Ok(ScriptValue)` o `Err(Text)` |
| `ErrorKind` | Categoría de fallo devuelta por `Engine.last_error_kind()`: `NoError` (0), `Compile` (1), `Runtime` (2), `NotFound` (3), `Unavailable` (4), `Internal` (5) |

### `Engine` frente a `Session` frente a `World` {#engine-vs-session-vs-world}

| Manejador | Modelo de compilación | Vida útil del estado y el montículo | Globales / retrollamadas del anfitrión | Ideal para |
|---|---|---|---|---|
| `Engine` | Compila en cada `eval` / `call` / `call_args` | Montículo nuevo por llamada; límites fijados mediante `Engine.sandboxed(...)` | Admite globales `set_*` y retrollamadas `register` | Evaluación de reglas de un solo uso, fragmentos no confiables y creación de manejadores `Session` |
| `Session` | Compila una vez mediante `Engine.load` / `link` / `link2` e invoca muchas veces con `call(fn_name)` | Montículo compartido entre todas las invocaciones `call` de la sesión | Hereda los globales y retrollamadas del motor desde el momento de su creación | Complementos en bucles críticos, scripts multimódulo e invocaciones repetidas de retrollamadas |
| `World` | Compila cada `eval(source)` dinámicamente frente a un mundo existente | Montículo persistente y tabla compartida mantenidos entre evaluaciones completas de scripts | Estado de evaluación persistente autocontenido | REPL interactivos, cuadernos con estado y espacios de trabajo de scripting incremental |

### Métodos de `Engine`, `Session` y `World` {#engine-session-and-world-methods}

| Receptor | Método | Signatura | Comportamiento |
| --- | --- | --- | --- |
| `Engine` | `new` | `fn() -> Engine` | Crea un motor con límites predeterminados (permisivos) |
| `Engine` | `sandboxed` | `fn(memory_limit: USize, instruction_limit: UInt64, time_limit_ms: UInt64) -> Engine` | Crea un motor con límites de recursos (`0` deja ilimitado un límite individual) |
| `Engine` | `set_int` | `fn(&self, name: Text, value: Int)` | Siembra un global de anfitrión `Int` legible mediante `script_global_int` |
| `Engine` | `set_text` | `fn(&self, name: Text, value: Text)` | Siembra un global de anfitrión `Text` legible mediante `script_global_text` |
| `Engine` | `set_bool` | `fn(&self, name: Text, value: Bool)` | Siembra un global de anfitrión `Bool` legible mediante `script_global_bool` |
| `Engine` | `set_float` | `fn(&self, name: Text, value: Float)` | Siembra un global de anfitrión `Float` legible mediante `script_global_float` |
| `Engine` | `set_list<T>` | `fn(&self, name: Text, value: List<T>)` | Serializa un global `List` legible mediante `script_global_list` |
| `Engine` | `set_map<K: Hash + Eq, V>` | `fn(&self, name: Text, value: Map<K, V>)` | Serializa un global `Map` legible mediante `script_global_map` |
| `Engine` | `register` | `fn(&self, name: Text, f: fn(Int) -> Int)` | Registra una retrollamada de anfitrión invocable mediante `script_host_call_int` |
| `Engine` | `eval` | `fn(&self, source: Text) -> ScriptResult` | Compila y ejecuta `main` en `source` |
| `Engine` | `call` | `fn(&self, source: Text, fn_name: Text) -> ScriptResult` | Compila `source` e invoca la entrada nombrada `fn_name` |
| `Engine` | `call_args<T>` | `fn(&self, source: Text, fn_name: Text, args: List<T>) -> ScriptResult` | Compila `source` e invoca `fn_name` con argumentos escalares posicionales |
| `Engine` | `load` | `fn(&self, source: Text) -> Session` | Compila un script una vez en una `Session` reutilizable |
| `Engine` | `link2` | `fn(&self, source_a: Text, source_b: Text) -> Session` | Enlaza dos scripts en una única `Session` de montículo compartido |
| `Engine` | `link` | `fn(&self, sources: List<Text>) -> Session` | Enlaza una lista de scripts en una única `Session` de montículo compartido |
| `Engine` | `stdout` | `fn(&self) -> Text` | Salida estándar capturada de la llamada `eval` o `call` más reciente del motor |
| `Engine` | `last_error` | `fn(&self) -> Text` | Diagnóstico de compilación/enlace del `link` / `link2` fallido más reciente |
| `Engine` | `last_error_kind` | `fn(&self) -> ErrorKind` | Categoría estructurada del fallo más reciente del motor |
| `Session` | `call` | `fn(&self, fn_name: Text) -> ScriptResult` | Invoca `fn_name` sin recompilar, compartiendo estado entre llamadas |
| `World` | `new` | `fn() -> World` | Crea un mundo de evaluación persistente vacío |
| `World` | `eval` | `fn(&self, source: Text) -> ScriptResult` | Compila y ejecuta `main` contra el montículo persistente y la tabla compartida del mundo |

## Ejemplos prácticos {#worked-examples}

### Ejecución aislada (*sandboxed*) e inspección estructurada de errores {#sandboxed-execution-and-structured-error-inspection}

```verum
mount core.script.{Engine, ErrorKind, ScriptResult};

fn run_untrusted(source: Text) {
    // Limitar memoria a 4 MiB, combustible a 50_000 instrucciones y tiempo real a 250 ms.
    let engine = Engine.sandboxed(4 * 1024 * 1024, 50_000, 250);

    match engine.eval(source) {
        ScriptResult.Ok(val) => print(f"ok\n"),
        ScriptResult.Err(msg) => {
            match engine.last_error_kind() {
                ErrorKind.Compile     => print(f"compile error: {msg}\n"),
                ErrorKind.Runtime     => print(f"runtime/limit error: {msg}\n"),
                ErrorKind.NotFound    => print(f"missing entry point: {msg}\n"),
                ErrorKind.Unavailable => print(f"compiler hook unavailable: {msg}\n"),
                ErrorKind.Internal    => print(f"internal error: {msg}\n"),
                ErrorKind.NoError     => {},
            }
        }
    }
}
```

### Paso de globales de anfitrión tipados y captura de `stdout()` {#passing-typed-host-globals-and-capturing-stdout}

```verum
mount core.script.{Engine, ScriptResult, ScriptValue};

fn evaluate_pricing() {
    let engine = Engine.new();
    engine.set_int("qty", 4);
    engine.set_float("unit_price", 12.5);
    engine.set_bool("member", true);
    engine.set_text("currency", "USD");

    let script = """
        mount core.intrinsics.runtime.scripting.{
            script_global_int, script_global_float,
            script_global_bool, script_global_text,
        };
        fn main() -> Float {
            let qty = script_global_int("qty") as Float;
            let unit = script_global_float("unit_price");
            let discount = if script_global_bool("member") { 0.9 } else { 1.0 };
            let total = qty * unit * discount;
            let cur = script_global_text("currency");
            print(f"computed {total} {cur}");
            total
        }
    """;

    match engine.eval(script) {
        ScriptResult.Ok(ScriptValue.Float(total)) => {
            assert(total > 44.9 && total < 45.1);
            let output: Text = engine.stdout();
            assert(output.contains("USD"));
        }
        _ => panic("pricing script failed"),
    }
}

fn main() {
    evaluate_pricing();
}
```

### Registro de retrollamadas de anfitrión (`register`) {#registering-host-callbacks-register}

`Engine.register(name, callback)` acepta `fn(Int) -> Int`. Las clausuras registradas conservan su entorno capturado y sus argumentos genéricos léxicos (incluidas clausuras anidadas); el registro preserva el valor invocable en lugar de aplanarlo a un simple identificador de función.

```verum
mount core.script.{Engine, ScriptResult, ScriptValue};

fn run_with_callback() {
    let engine = Engine.new();
    let multiplier = 10;
    engine.register("scale", |x: Int| -> Int { x * multiplier });

    let script = """
        mount core.intrinsics.runtime.scripting.script_host_call_int;
        fn main() -> Int {
            script_host_call_int("scale", 7)
        }
    """;

    match engine.eval(script) {
        ScriptResult.Ok(ScriptValue.Int(n)) => assert_eq(n, 70),
        _ => panic("callback script failed"),
    }
}

fn main() {
    run_with_callback();
}
```

Una retrollamada está vinculada a su intérprete y módulo de anfitrión de origen. Un anfitrión ajeno, un anfitrión expirado o un reinicio del anfitrión invalidan esa autoridad, y los fallos de la retrollamada se propagan de vuelta a través de la evaluación del script. Las operaciones de `Engine` usan manejadores comprobados propiedad del intérprete con una concesión de ejecución exclusiva: los manejadores obsoletos y el acceso reentrante a un motor activo se rechazan.

### Llamada a funciones nombradas (`call` y `call_args`) {#calling-named-functions-call-and-callargs}

```verum
mount core.script.{Engine, ScriptResult, ScriptValue};

fn invoke_named_entries() {
    let engine = Engine.new();
    let source = """
        mount core.intrinsics.runtime.scripting.script_global_int;
        fn add_offset() -> Int { script_global_int("base") + 5 }
        fn add_pair(a: Int, b: Int) -> Int { a + b }
    """;

    // Pasar datos mediante globales de anfitrión + call().
    engine.set_int("base", 37);
    match engine.call(source, "add_offset") {
        ScriptResult.Ok(ScriptValue.Int(v)) => assert_eq(v, 42),
        _ => panic("call failed"),
    }

    // Pasar argumentos escalares posicionales mediante call_args().
    match engine.call_args(source, "add_pair", List.from([19, 23])) {
        ScriptResult.Ok(ScriptValue.Int(v)) => assert_eq(v, 42),
        _ => panic("call_args failed"),
    }
}
```

### Sesiones de compilación única y múltiples scripts (`load`, `link`, `link2`) {#compile-once-and-multi-script-sessions-load-link-link2}

`Engine.eval`, `call` y `call_args` compilan el código fuente en cada llamada. Usa `load`, `link2` o `link` para compilar una sola vez en una `Session` cuyas funciones comparten un montículo entre invocaciones `Session.call`. Si falla el enlace, inspecciona `engine.last_error()` y `engine.last_error_kind()` para obtener el diagnóstico de compilación/enlace.

```verum
mount core.script.{Engine, ErrorKind, ScriptResult, ScriptValue};

fn run_session() {
    let engine = Engine.new();

    // Un único script compilado una sola vez:
    let single = engine.load("fn ping() -> Int { 1 } fn pong() -> Int { 2 }");
    assert(engine.last_error_kind() is ErrorKind.NoError);
    match single.call("pong") {
        ScriptResult.Ok(ScriptValue.Int(n)) => assert_eq(n, 2),
        _ => panic(f"session call failed: {engine.last_error()}"),
    }

    // Dos scripts enlazados en una única sesión compartida:
    let mod_a = "fn base_rate() -> Int { 15 }";
    let mod_b = "fn doubled() -> Int { base_rate() * 2 }";
    let linked = engine.link2(mod_a, mod_b);
    match linked.call("doubled") {
        ScriptResult.Ok(ScriptValue.Int(n)) => assert_eq(n, 30),
        _ => panic(f"link2 failed: {engine.last_error()}"),
    }

    // Lista arbitraria de scripts de complemento:
    let plugins = engine.link(List.from([
        "fn step_one() -> Int { 10 }",
        "fn step_two() -> Int { step_one() + 5 }",
    ]));
    match plugins.call("step_two") {
        ScriptResult.Ok(ScriptValue.Int(n)) => assert_eq(n, 15),
        _ => panic(f"link failed: {engine.last_error()}"),
    }
}
```

### Entornos persistentes multievaluación (`World.new` y `World.eval`) {#persistent-multi-eval-environments-world-new-and-world-eval}

`World` preserva una tabla clave/valor compartida y un montículo a través de llamadas `World.eval` separadas. Un script escribe valores mediante `script_set_int` / `script_set_text` (o `script_set_bool`, `script_set_float`, `script_set_list`, `script_set_map`), y los scripts posteriores los leen mediante `script_global_*`:

```verum
mount core.script.{World, ScriptResult, ScriptValue};

fn run_shared_world() {
    let world = World.new();

    let producer = """
        mount core.intrinsics.runtime.scripting.{script_set_int, script_set_text};
        fn main() -> Int {
            script_set_int("counter", 99);
            script_set_text("label", "ready");
            1
        }
    """;

    let consumer = """
        mount core.intrinsics.runtime.scripting.{script_global_int, script_global_text};
        fn main() -> Text {
            let n = script_global_int("counter");
            let tag = script_global_text("label");
            f"{tag}:{n}"
        }
    """;

    let _ = world.eval(producer);
    match world.eval(consumer) {
        ScriptResult.Ok(ScriptValue.Text(s)) => assert_eq(s, "ready:99"),
        _ => panic("world consumer failed"),
    }
}

fn main() {
    run_shared_world();
}
```

## Intrínsecos de anfitrión del lado del script (`core.intrinsics.runtime.scripting`) {#script-side-host-intrinsics-core-intrinsics-runtime-scripting}

Los scripts que se ejecutan dentro de un `Engine` o `World` se comunican con el anfitrión o el mundo compartido mediante los intrínsecos del lado del script declarados en `core.intrinsics.runtime.scripting`:

| Intrínseco | Signatura | Comportamiento |
| --- | --- | --- |
| `script_global_kind` | `fn(name: Text) -> Int` | Etiqueta dinámica de clase de un global de anfitrión/compartido (`0` Nil/ausente, `1` Bool, `2` Int, `3` Float, `4` Text, `5` List, `6` Map, `7` otro) |
| `script_global_int` | `fn(name: Text) -> Int` | Lee un global `Int` (`0` si falta o tiene clase incorrecta) |
| `script_global_text` | `fn(name: Text) -> Text` | Lee un global `Text` (`""` si falta) |
| `script_global_bool` | `fn(name: Text) -> Bool` | Lee un global `Bool` (`false` si falta o tiene clase incorrecta) |
| `script_global_float` | `fn(name: Text) -> Float` | Lee un global `Float` (`0.0` si falta o tiene clase incorrecta) |
| `script_global_list<T>` | `fn(name: Text) -> List<T>` | Reconstruye un `List<T>` del anfitrión/mundo en el montículo del script |
| `script_global_map<K: Hash + Eq, V>` | `fn(name: Text) -> Map<K, V>` | Reconstruye un `Map<K, V>` del anfitrión/mundo en el montículo del script |
| `script_set_int` | `fn(name: Text, value: Int)` | Escribe un `Int` en la tabla de globales compartidos |
| `script_set_text` | `fn(name: Text, value: Text)` | Escribe un `Text` en la tabla de globales compartidos |
| `script_set_bool` | `fn(name: Text, value: Bool)` | Escribe un `Bool` en la tabla de globales compartidos |
| `script_set_float` | `fn(name: Text, value: Float)` | Escribe un `Float` en la tabla de globales compartidos |
| `script_set_list<T>` | `fn(name: Text, value: List<T>)` | Comparte un `List<T>` en la tabla de globales compartidos |
| `script_set_map<K: Hash + Eq, V>` | `fn(name: Text, value: Map<K, V>)` | Comparte un `Map<K, V>` en la tabla de globales compartidos |
| `script_host_call_int` | `fn(name: Text, arg: Int) -> Int` | Invoca una retrollamada `fn(Int) -> Int` registrada por el anfitrión (`0` si no está registrada) |

## Hook del compilador, comportamiento nativo y límites de valores {#compiler-hook-native-behavior-and-value-boundaries}

### Requisito del hook del compilador {#compiler-hook-requirement}

`Engine` compila cadenas de código fuente a través del hook del compilador instalado en el anfitrión (presente en la CLI de Verum, el REPL y cualquier anfitrión que enlace `verum_compiler`) y las ejecuta en el intérprete VBC. Sin ese hook, la evaluación de código fuente falla con `ErrorKind.Unavailable`.

En ejecutables nativos reducidos que usan directamente la superficie de bajo nivel `core.intrinsics.runtime.scripting`, `script_engine_eval` devuelve un resultado donde `script_outcome_is_ok` es `false` y `script_engine_last_error_kind` devuelve `4` (`ErrorKind.Unavailable`). Los resultados fallidos siguen siendo legibles después de liberar el motor; libera cada resultado con `script_outcome_free` y cada motor con `script_engine_free`. Pasar un manejador expirado o un tipo de manejador incorrecto provoca un error en tiempo de ejecución.

### Manejadores afines y alcance de validación {#affine-handles-and-validation-scope}

`Engine`, `Session` y `World` se declaran `affine` para que cada uno posea de forma única su manejador nativo y lo libere determinísticamente en `Drop`. El registro de manejadores comprobados cubre actualmente `Engine`; `Session`, `World` y los manejadores de resultado sin procesar conservan rutas de punteros sin procesar que exigen un manejo disciplinado del tiempo de vida.

### Serialización de valores y límites de capacidades {#value-marshaling-and-capability-limits}

- Las retrollamadas de anfitrión se ejecutan contra el estado de su intérprete de anfitrión de origen, mientras que la evaluación del script se ejecuta en su propio estado de intérprete; los valores que cruzan la frontera se serializan en lugar de compartir punteros sin procesar entre intérpretes no relacionados.
- `Engine.call_args` admite argumentos escalares autocontenidos. Pasa valores `Text`, `List` y `Map` mediante `set_text`, `set_list` y `set_map` (y léelos en el lado del script con `script_global_*`).
- La aplicación de capacidades depende del punto de entrada: la ruta de ejecución de resultados del motor instala su política de capacidades (`ScriptCaps`), mientras que las sesiones compiladas y los mundos anidados no heredan uniformemente esa autoridad. Reutilizar el intérprete no establece por sí solo aislamiento de entorno protegido para código no confiable — consulta [límites de aplicación en modo script](/es/docs/getting-started/script-mode#enforcement-limits).
- Las regresiones del intérprete en [`crates/verum_vbc/tests/script_host_callable.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/tests/script_host_callable.rs) cubren el envoltorio `Engine`, las retrollamadas genéricas capturadas y anidadas, las comprobaciones de identidad del anfitrión, los fallos de retrollamadas y los manejadores obsoletos. No establecen conformidad completa del módulo, aislamiento de scripts no confiables ni paridad nativa.

## Véase también {#see-also}

- [Modo script](/es/docs/getting-started/script-mode) — scripts `.vr` independientes con *shebangs*, frontmatter `// /// script` y caché direccionada por contenido.
- [`core.shell.script`](/es/docs/stdlib/shell#script) — `args`, `arg`, `exit`, `die`, `bootstrap` y `script_main` para scripts de shell de línea de comandos.
- [`core.cog`](/es/docs/stdlib/cog) — inspección de archivos `.vbca` y manifiestos de cog.
