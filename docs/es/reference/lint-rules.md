---
sidebar_position: 12
title: Reglas de lint
description: "Documentación de Verum: Reglas de lint."
locale: "es"
canonicalId: "reference/lint-rules"
canonicalSha256: "2c3c10c6d8c3156f"
slug: "/es/docs/reference/lint-rules"
---

# Catálogo de reglas de lint {#lint-rules-catalogue}

Las reglas de lint agrupadas aquí se dividen en cuatro categorías —
**seguridad**, **verificación**, **rendimiento** y **estilo** — cada una
con un significado distinto al elegir un ajuste predefinido:

- El ajuste predefinido `strict` promueve cada advertencia de **seguridad**
  y **verificación** a *error*. Las barreras de CI que exigen una línea
  estricta «sin concesiones» utilizan esta opción.
- El ajuste predefinido `relaxed` degrada las advertencias a *info* y los
  *info* a *hint*. Modo de sugerencias amigable para el IDE que nunca
  rompe una compilación.
- El ajuste predefinido `recommended` (predeterminado) mantiene cada regla
  en su severidad integrada. El punto intermedio.

Cada regla tiene un nombre estable en kebab-case. Ese nombre es el que
se pasa a `[lint.severity]`, a los atributos `@allow / @deny / @warn` y
al filtro `--severity` — el analizador nunca le pide escribir lo mismo
de dos maneras distintas.

Para inspeccionar o imprimir reglas desde el propio binario, sin salir
de la terminal:

```bash
verum lint --list-rules                # listado alfabético con categorías
verum lint --explain unused-import     # documentación completa y ejemplo de una regla
```

Para la configuración, véase **[Referencia → Configuración de lint](/es/docs/reference/lint-configuration)**.
Para el uso de la CLI, véase **[Referencia → Comandos de CLI → `verum lint`](/es/docs/reference/cli-commands#verum-lint)**.

:::tip{title="Plantilla de documentación de reglas"}
Cada entrada de regla siguiente sigue la misma estructura:

- Encabezado `` ### `<rule-name>` — *<nivel>* [— <categoría>] ``.
- Resumen de una línea que describe el patrón de error que detecta la regla.
- Un ejemplo **donde se dispara** — el fragmento mínimo que activa la regla.
- Un ejemplo **donde permanece en silencio** que muestra la forma corregida.
- Parámetros de configuración (cuando la regla los tiene) bajo `[lint.<section>]`.
- Referencias cruzadas a reglas relacionadas.

Cuando escriba una regla personalizada, siga la misma plantilla — la
página de documentación generada se lee igual que el resto del catálogo.
:::

## Verificación {#verification}

Exclusivo de Verum. Estas reglas cubren tipos de refinamiento,
verificación formal y brechas de corrección en demostraciones que ningún
otro analizador puede expresar porque ningún otro lenguaje dispone de
esta capa.

### `unchecked-refinement` — *warn* {#unchecked-refinement-warn}

Función con parámetros o valor de retorno con tipos de refinamiento que
carece de una anotación `@verify`. Los tipos de refinamiento describen una
obligación; una función que nunca la demuestra está pidiendo al entorno
de ejecución que haga el trabajo.

```verum
// se dispara
public fn divide(a: Int, b: Int{ it != 0 }) -> Int {
    a / b
}

// silencia el lint — la obligación ahora se comprueba formalmente.
@verify(formal)
public fn divide(a: Int, b: Int{ it != 0 }) -> Int {
    a / b
}
```

### `redundant-refinement` — *hint* — basada en AST {#redundant-refinement-hint-ast-driven}

Un predicado de refinamiento que siempre se evalúa a `true` no aporta
nada sobre el tipo base sin refinar — elimine `{ … }` para simplificar.

```verum
// se dispara (el predicado siempre es true)
type Always is Int{ true };

// silenciada — la cota es significativa
type Pos is Int{ it > 0 };
```

### `empty-refinement-bound` — *error* — basada en AST {#empty-refinement-bound-error-ast-driven}

Una cota de refinamiento **sin habitantes** — el tipo nunca puede tener
un valor. Casi siempre se trata de un error de copiar y pegar. El
diagnóstico muestra el rango vacío:

```verum
type Empty is Int{ it > 100 && it < 50 };
//   ^^^^^ refinement predicate has no inhabitants:
//         bound `101..=49` is empty
```

### `unrefined-public-int` — *warn* {#unrefined-public-int-warn}

Una función pública recibe o devuelve un parámetro `Int` / `Text` sin
refinar. El sistema de tipos no puede expresar restricciones de uso, por
lo que cualquier llamador puede pasar cualquier valor; los errores solo se
detectan en tiempo de ejecución. Desactivada por defecto; actívela con:

```toml
[lint.refinement_policy]
public_api_must_refine_int  = true
public_api_must_refine_text = false
```

```verum
// se dispara (parámetros Int sin refinar)
public fn add(a: Int, b: Int) -> Int { a + b }

// silenciada — el uso es explícito a nivel de tipos
public fn add(a: Int{ it > 0 }, b: Int{ it > 0 }) -> Int { a + b }
```

### `verify-implied-by-refinement` — *warn* {#verify-implied-by-refinement-warn}

Una función usa tipos de refinamiento en alguna posición de su firma,
pero carece de `@verify(...)`. En ese caso la obligación a nivel de tipos
solo se comprueba en tiempo de ejecución, anulando el valor de la
verificación estática de los refinamientos. Actívela con:

```toml
[lint.refinement_policy]
require_verify_on_refined_fn = true
```

```verum
// se dispara
public fn pos_only(x: Int{ it > 0 }) -> Int { x }

// silenciada — tiene @verify (cualquier estrategia)
@verify(formal)
public fn pos_only(x: Int{ it > 0 }) -> Int { x }
```

### `public-must-have-verify` — *hint* {#public-must-have-verify-hint}

Toda función pública debería declarar su estrategia de verificación —
`runtime`, `static`, `formal`, etc. El valor predeterminado es `hint`
porque no todos los proyectos quieren verificar formalmente cada función
pública. Actívela con:

```toml
[lint.verification_policy]
public_must_have_verify = true
```

En bases de código críticas para la seguridad, esto convierte «olvidaste
`@verify`» en un error de compilación.

## Seguridad {#safety}

### `parse-error` — *error* {#parse-error-error}

Metarregla. Muestra los fallos del analizador sintáctico como un
diagnóstico estructurado para que el usuario sepa que la mitad basada en
AST de la tubería de lint se omitió para ese archivo. Las reglas de
escaneo de texto anteriores sí se ejecutaron; las pasadas basadas en AST
(refinamiento / capacidades / contextos / linealidad / entre archivos) NO
lo hicieron, porque necesitan un `Module` analizado.

Un problema por error del analizador sintáctico (el analizador puede
informar una lista pequeña cuando logra recuperarse). El diagnóstico
contiene el rango y el mensaje propios del analizador sintáctico; el
campo `suggestion`, cuando está presente, es la sugerencia de
recuperación del analizador.

```text
// se dispara — llave sin emparejar
fn main() { let x = 1;
            ^                   // parser error: expected `}` before EOF

// silenciada — bien formada
fn main() { let x = 1; }
```

Esta regla está siempre activa. No puede suprimirse mediante
`[lint.severity]` ni `@allow` porque perder la cobertura del AST nunca es
una elección del usuario — siempre refleja un archivo roto. Corrija el
error de sintaxis para silenciarla.

### `missing-context-decl` — *error* {#missing-context-decl-error}

Una función utiliza un contexto (p. ej. `Logger.info(...)`) sin una
declaración `using [Logger]` correspondiente en el ámbito. En tiempo de
ejecución fallaría con un pánico de contexto ausente; esta regla lo
detecta en tiempo de lint.

```verum
// se dispara — Database no declarado
fn save(user: &User) {
    Database.execute("INSERT …", List.new());
}

// silenciada
fn save(user: &User) using [Database] {
    Database.execute("INSERT …", List.new());
}
```

### `mutable-capture-in-spawn` — *error* {#mutable-capture-in-spawn-error}

Una variable `mut` es capturada por un cierre `spawn`. Esto supone un
riesgo de carrera de datos — tanto el padre como la tarea lanzada pueden
escribir en la misma memoria.

```verum
let mut counter: Int = 0;
spawn { counter = counter + 1 };   // se dispara
```

### `missing-error-context` — *warn* {#missing-error-context-warn}

Propagación de error sin contexto — `?` relanza el error interno sin
indicar *qué se estaba intentando hacer*. Añada `.context("…")` para que
el mensaje resultante sea accionable.

```verum
let bytes = fs.read("config.json")?;            // se dispara
let bytes = fs.read("config.json").context("loading project config")?;
```

### `unused-result` — *warn* {#unused-result-warn}

El resultado de una función que devuelve `Result<T, E>` (o cualquier
tipo `@must_use`) se descarta sin inspección. Los errores desaparecen en
silencio.

```verum
// se dispara — se descarta el error
write_to_disk(&buf);

// silenciada — manejo explícito
let _ = write_to_disk(&buf);          // descarte intencionado
write_to_disk(&buf)?;                 // propagar
```

### `missing-cleanup` — *warn* {#missing-cleanup-warn}

Un tipo que define métodos manuales de liberación de recursos (`close()` o
`free()`) carece de una implementación de destructor automático. Depender de
que quienes llaman recuerden invocar `close()` explícitamente provoca fugas de
recursos en retornos anticipados o rutas de error.

El protocolo destructor de la biblioteca estándar de Verum en
`core.base.protocols` es `Drop` (`fn drop(&mut self)`), invocado
automáticamente por el entorno de ejecución cuando un valor en propiedad sale de
ámbito:

```verum
// se dispara — close() manual sin protocolo destructor
type FileHandle is { fd: Int };

implement FileHandle {
    public fn close(&mut self) { close_fd(self.fd); }
}

// limpieza RAII idiomática usando core.base.protocols.Drop
type FileHandle is { fd: Int };

implement Drop for FileHandle {
    fn drop(&mut self) { close_fd(self.fd); }
}
```

:::note{title="Comprobación actual de escaneo de texto"}
La pasada de escaneo de texto de `missing-cleanup` comprueba actualmente un
encabezado `implement Cleanup for <Type>` en lugar de
`implement Drop for <Type>`. Si un tipo de recurso implementa `Drop` y sigue
activando `missing-cleanup`, suprímalo en la declaración con
`@allow("missing-cleanup", reason = "implements Drop")`.
:::

### `missing-timeout` — *warn* {#missing-timeout-warn}

Una llamada bloqueante (`recv`, `await`, `join`) sin tiempo límite. Un
par bloqueado puede dejar colgado al llamador indefinidamente;
especifique un plazo.

```verum
let v = rx.recv();                              // se dispara — bloquea para siempre
let v = timeout(5.secs(), rx.recv_fut()).await; // silenciada
```

No existe `recv_with_timeout`. Un `Receiver` ofrece los métodos síncronos
`recv` / `try_recv` y el esperable `recv_fut()`; el plazo proviene del
combinador genérico `timeout(duration, future)` en `core.async.timer`.
(`send_timeout` sí existe y es la mitad asimétrica — su propio comentario
de documentación nombra un `recv_timeout` que nunca se escribió.)

### `unsafe-ref-in-public` — *warn* {#unsafe-ref-in-public-warn}

Una función pública expone `&unsafe T` en su API. El nivel inseguro
tiene sobrecarga cero pero exige una demostración manual de seguridad en
cada punto de llamada; mantenerlo fuera de las superficies públicas obliga
a que la prueba resida en el código del implementador, no en el de cada
consumidor.

```verum
// se dispara
public fn raw_buffer(buf: &unsafe [Byte]) -> Int { /* ... */ }

// silenciada — envuelve el interior inseguro tras una superficie comprobada
public fn raw_buffer(buf: &checked [Byte]) -> Int {
    // El nivel forma parte de la REFERENCIA, no es un método de conversión: `&unsafe x`,
    // nunca `x.as_unsafe()` — que no está declarado en ningún sitio ni tampoco
    // figura en la gramática.
    let n = unsafe { raw_len(&unsafe buf) };
    /* ... */
}
```

### `unsafe-without-capability` — *warn* {#unsafe-without-capability-warn}

La función declara bloques `unsafe { ... }` pero no lleva un atributo
`@cap(...)`. El sistema de capacidades de Verum hace explícita a nivel de
tipos toda relajación de seguridad; esta regla convierte esa convención en
una comprobación estática. (Nota: `@cap(...)` no está registrado actualmente en
el validador de atributos del compilador y emite `W0400`; véase el
[registro de atributos](/es/docs/reference/attribute-registry).)

```toml
[lint.capability_policy]
require_cap_for_unsafe = true
```

```verum
fn raw_unsafe() -> Int { unsafe { 42 } }            // se dispara

@cap(name = "memory.unsafe", domain = "low_level")
fn declared_unsafe() -> Int { unsafe { 42 } }       // silenciada
```

### `ffi-without-capability` — *warn* {#ffi-without-capability-warn}

La misma idea para declaraciones FFI. Los elementos anotados con
`@ffi(...)` o `@extern(...)` también deberían declarar `@cap(...)` para
que la capacidad en la frontera externa siga siendo rastreable.

```toml
[lint.capability_policy]
require_cap_for_ffi = true
```

```verum
@ffi("libc")
fn raw_ffi() -> Int { 0 }                           // se dispara

@cap(name = "ffi.libc", domain = "ffi")
@ffi("libc")
fn declared_ffi() -> Int { 0 }                      // silenciada
```

### `forbidden-context` — *error* {#forbidden-context-error}

La función usa un contexto (`using [X]`) que `[lint.context_policy.modules]`
del proyecto prohíbe en su ruta de módulo. Desactivada por defecto;
actívela declarando reglas:

```toml
[lint.context_policy.modules]
"core.*"        = { forbid     = ["Database", "Logger"] }
"core.math.*"   = { forbid_all = true }
"app.handlers"  = { allow      = ["Database", "Logger"] }
```

Gana la coincidencia más específica (`"core.math.*"` prevalece sobre
`"core.*"`). El diagnóstico indica la ruta del módulo, el contexto
infractor, el glob coincidente y el motivo:

```text
error: module `core.math.linalg` may not use context `Database`
       (matched pattern `core.math.*`, forbid_all = true)
       [forbidden-context]
```

## Rendimiento {#performance}

### `large-copy` — *warn* {#large-copy-warn}

Un registro ≥ 256 bytes (predeterminado) se pasa por valor en lugar de
por referencia, copiando muchos bytes en cada llamada.

```verum
fn render(scene: Scene) { … }         // se dispara (Scene es grande)
fn render(scene: &Scene) { … }        // silenciada
```

### `cbgr-hotspot` — *info* {#cbgr-hotspot-info}

Un bucle estrecho con muchas desreferencias de referencias gestionadas
por CBGR. Cada desreferencia conlleva una sobrecarga objetivo de `< 15 ns`;
promover a `&checked` (demostrada segura por el compilador) la reduce a
0 ns.

```verum
let n = vec.len();
for i in 0..n {
    process(&data[i]);   // se dispara — &data está gestionada
}
// tras la promoción:
let data: &checked List<Item> = make_checked(&data);
```

### `unbounded-channel` — *warn* {#unbounded-channel-warn}

`unbounded_channel()` sin límite de capacidad puede crecer hasta agotar la
memoria (OOM) en producción bajo cargas desiguales. Especifique una
cota explícitamente.

```verum
let (tx, rx) = unbounded_channel();              // se dispara
let (tx, rx) = bounded(1024);       // silenciada
```

### `redundant-clone` — *warn* {#redundant-clone-warn}

`.clone()` sobre un valor que no vuelve a utilizarse después de este
punto — moverlo habría sido gratuito. Habitual al refactorizar para
eliminar préstamos.

```verum
// se dispara — `name` se consume en el último uso, no hace falta clonar
fn greet(name: Text) {
    print(f"hello, {name.clone()}");
}

// silenciada — la versión con movimiento es más corta y rápida
fn greet(name: Text) {
    print(f"hello, {name}");
}
```

`--fix` elimina el `.clone()` sobrante automáticamente; la carga útil
`fix.edits` del bot contiene el rango exacto de bytes para las acciones
de código del LSP.

### `cbgr-budget-exceeded` — *warn* {#cbgr-budget-exceeded-warn}

Hace cumplir los presupuestos por módulo de coste de desreferencia CBGR
declarados bajo `[lint.cbgr_budgets]`. Una referencia gestionada por CBGR
(`&` / `&mut`) dentro de un módulo cuyo presupuesto `max_check_ns` está por
debajo del coste efectivo por desreferencia dispara esta regla; promueva las
referencias críticas a `&checked` (demostrada por el compilador, 0 ns) o
`&unsafe` (prueba de seguridad manual, 0 ns).

```toml
[lint.cbgr_budgets]
default_check_ns = 15
measurements     = "target/cbgr-profile.json"   # JSON de perfil opcional

[lint.cbgr_budgets.modules]
"app.handlers.*" = { max_check_ns = 30 }
"core.runtime.*" = { max_check_ns = 0 }         # 0 = referencias gestionadas prohibidas
```

La resolución selecciona el patrón de módulo más específico y recurre a
`default_check_ns`. Cuando `measurements` apunta a un perfil JSON legible que
coincide con el esquema siguiente, el valor `deref_ns_p99` registrado del
módulo se compara con `max_check_ns` (disparándose cuando
`max_check_ns < deref_ns_p99`):

```json
{
  "schema_version": 1,
  "modules": {
    "app.handlers": { "deref_ns_p99": 25 }
  }
}
```

Cuando `measurements` se omite, falta o no se puede analizar, la aplicación
utiliza la estimación estática de 15 ns por desreferencia (emitiendo una
advertencia por stderr si falla el análisis de un archivo configurado):
cualquier módulo cuyo presupuesto sea inferior a 15 ns marca estáticamente
toda referencia gestionada `&` / `&mut`.

## Estilo {#style}

### `unused-import` — *warn* {#unused-import-warn}

Una sentencia `mount` cuyas importaciones nunca se utilizan en el
archivo. Se basa en el AST cuando el archivo se analiza sintácticamente;
de lo contrario, recurre al escaneo de texto.

### `deprecated-syntax` — *error* {#deprecated-syntax-error}

Construcciones propias de Rust u otra sintaxis obsoleta que no compila a
Verum válido o que alguna vez fue válida y se eliminó. El diagnóstico
muestra el reemplazo correcto:

| Construcción de Rust | Verum |
|----------------------|-------|
| `Box::new(x)` | `Heap.new(x)` |
| `Vec<T>` | `List<T>` |
| `String` | `Text` |
| `struct Name { … }` | `type Name is { … };` |
| `enum Name { A, B }` | `type Name is A \| B;` |
| `impl Trait for T` | `implement Trait for T` |
| separador de ruta `::` | `.` |

Para `Box::new(x)`, aplique manualmente el cambio sugerido. Otros
hallazgos, como `Vec<T>`, disponen de ediciones que `verum lint --fix`
puede aplicar.

### `empty-match-arm` — *warn* {#empty-match-arm-warn}

Una rama de `match` con cuerpo vacío o solo `()`. Elimine la rama (deje
que el comodín `_` la gestione) o añada un cuerpo.

### `todo-in-code` — *warn* {#todo-in-code-warn}

Un comentario `TODO` / `FIXME` / `HACK` en código de producción (es decir,
no en `tests/` / `benches/`). Configure la severidad o suprímala por ruta
mediante `[lint.severity]` o `[lint.per_file_overrides]`.

### `single-variant-match` — *hint* {#single-variant-match-hint}

Un `match` con una sola rama distinta de `_`. Un `if let` es más corto y
más claro.

```verum
// se dispara
match maybe_value {
    Some(v) => use_value(v),
    _ => {},
}
// preferido
if let Some(v) = maybe_value {
    use_value(v);
}
```

### `missing-type-annotation` — *hint* {#missing-type-annotation-hint}

Una expresión compleja (llamadas a métodos encadenadas, llamada genérica)
sin una anotación de tipo explícita. Las anotaciones hacen visible el
tipo inferido para quienes leen el código.

### `shadow-binding` — *info* {#shadow-binding-info}

Un enlace `let` oculta un enlace de un ámbito externo. Suprímalo
localmente con `@allow("shadow-binding")` o ajuste la severidad bajo
`[lint.severity]`.

```verum
let x = 1;
{
    let x = 2;     // se dispara
}
```

### `naming-convention` — *warn* {#naming-convention-warn}

El identificador no coincide con la convención `[lint.naming]` del
proyecto. Por construcción: `fn`, `type`, `const`, `variant`, `field`,
`module`, `generic`. Valores reconocidos:

`snake_case | kebab-case | PascalCase | camelCase | SCREAMING_SNAKE_CASE | lowercase | UPPERCASE`.

```toml
[lint.naming]
fn       = "snake_case"
type     = "PascalCase"
const    = "SCREAMING_SNAKE_CASE"

[lint.naming.exempt]
fn   = ["__init", "drop_impl"]    # excepciones de FFI / convención
type = ["I32", "F64"]
```

```verum
fn camelFn() { … }       // se dispara (fn debe usar snake_case)
type bad_type is Int;    // se dispara (type debe usar PascalCase)
```

### `max-line-length` — *hint* {#max-line-length-hint}

La línea de código fuente supera `[lint.style].max_line_length`
caracteres. Cuenta *caracteres* UTF-8, no bytes. Predeterminado 100;
establezca 0 para desactivar.

```toml
[lint.style]
max_line_length = 100
```

### `max-fn-lines` — *hint* {#max-fn-lines-hint}

El cuerpo de la función supera `[lint.style].max_fn_lines`. La longitud
se calcula a partir del rango fuente del elemento — desde la palabra clave
`fn` hasta la llave de cierre. Predeterminado 80.

```toml
[lint.style]
max_fn_lines = 80
```

### `max-fn-params` — *hint* {#max-fn-params-hint}

La función declara más parámetros que `[lint.style].max_fn_params`.
Predeterminado 5.

```toml
[lint.style]
max_fn_params = 5
```

### `max-match-arms` — *hint* {#max-match-arms-hint}

Una expresión `match` tiene más ramas que `[lint.style].max_match_arms`.
Recorre el AST, por lo que los `match` anidados se comprueban de forma
independiente. Predeterminado 12.

```toml
[lint.style]
max_match_arms = 12
```

### `public-must-have-doc` — *hint* {#public-must-have-doc-hint}

Una función o tipo público carece de un comentario de documentación `///`.
La detección explora las líneas fuente inmediatamente anteriores al
elemento, omitiendo líneas en blanco y atributos `@`, hasta encontrar
`///` (silenciada) o cualquier otra cosa (se dispara).

```toml
[lint.documentation]
public_must_have_doc = true
```

```verum
public fn no_doc() -> Int { 0 }    // se dispara

/// Devuelve cero.
public fn yes_doc() -> Int { 0 }   // silenciada
```

### `architecture-violation` — *error* {#architecture-violation-error}

Un `mount` cruza una frontera de capa (no está en `allow_imports`) o
coincide con una prohibición explícita. Desactivada por defecto;
actívela declarando capas y/o prohibiciones:

```toml
[lint.architecture.layers]
core   = { allow_imports = ["core"] }
domain = { allow_imports = ["core", "domain"] }

[lint.architecture.bans]
"core.crypto" = ["core.testing"]
"app.ui"      = ["app.persistence", "app.network"]
```

Resolución de capas: coincidencia por prefijo de segmento superior más
específica. Resolución de prohibiciones: una clave como `"core.crypto"`
cubre `core.crypto` y toda ruta anidada debajo (`core.crypto.sign`, …);
los patrones glob también funcionan (`"core.*"`).

```text
error: module `core.util` (layer `core`) may not import `domain.users`
       — not in `allow_imports`
       [architecture-violation]
error: module `core.crypto.sign` may not import `core.testing`
       — explicit ban (matched `core.crypto`)
       [architecture-violation]
```

### `custom-ast-rule` — *warn* {#custom-ast-rule-warn}

Metarregla que cubre cada entrada definida por el usuario en
`[[lint.custom]]` que usa el bloque `[lint.custom.ast_match]` en lugar
de una expresión regular `pattern`. Cada regla de usuario emite
diagnósticos bajo su propio `name` y participa en el flujo estándar de
severidad (`[lint.severity]`, anulaciones por archivo, `@allow(...)` en
el código fuente, el filtro `--severity`).

El emparejador de AST expone cuatro formas — cobertura exhaustiva de los
patrones que la mayoría de los equipos necesitan expresar sin escribir
una pasada en Rust:

| `kind` | Selectores | Se dispara en |
|--------|------------|---------------|
| `method_call` | `method = "<name>"` | llamadas `recv.method(args)` |
| `call` | `path = "<a.b.c>"` | llamadas libres con ruta punteada (`a.b.c(args)`) |
| `attribute` | `name = "<attr>"` | elementos anotados con `@attr` |
| `unsafe_block` | (ninguno) | todo bloque `unsafe { … }` |

Ejemplo práctico:

```toml
# verum.toml
[[lint.custom]]
name        = "no-unwrap-in-prod"
description = "use `?` or `expect(\"why\")` instead of unwrap()"
severity    = "error"
paths       = ["src/**"]
exclude     = ["src/legacy/**"]
[lint.custom.ast_match]
kind   = "method_call"
method = "unwrap"
```

```text
error: use `?` or `expect("why")` instead of unwrap() [no-unwrap-in-prod]
  --> src/main.vr:8:13
```

Las reglas de patrón AST son estrictamente más precisas que las reglas
regex — recorren el módulo analizado mediante `verum_ast.Visitor`, por
lo que no se disparan sobre texto dentro de literales de cadena o
comentarios. El esquema completo está documentado en
[`[[lint.custom]]` · Reglas de patrón AST](/es/docs/reference/lint-configuration#ast-pattern-rules).

## Reglas entre archivos {#cross-file-rules}

Estas reglas operan sobre el corpus ensamblado, no sobre un archivo cada
vez. Se ejecutan en la fase posterior a la agregación, una vez completadas
todas las pasadas por archivo, de modo que ven el grafo completo de
`mount` + el conjunto completo de símbolos públicos + el código fuente
de cada archivo. Resultan útiles para reglas que requieren una vista
global del proyecto: detección de ciclos, búsqueda de código muerto y
coherencia de la API pública.

### `circular-import` — *error* {#circular-import-error}

Búsqueda en profundidad (DFS) sobre el grafo de `mount`; informa cada
ciclo una vez en su nodo de entrada, con la cadena completa en el mensaje
(`a → b → c → a`). Solo se dispara en ciclos completamente contenidos en
el corpus — `mount-cycle-via-stdlib` detecta la variante más compleja en
la que el ciclo pasa a través de una reexportación de la biblioteca
estándar.

```verum
// se dispara — src/a.vr ↔ src/b.vr
// src/a.vr
mount b;          // a depende de b
public fn from_a() { b.from_b(); }

// src/b.vr
mount a;          // y b depende de a — ciclo
public fn from_b() { a.from_a(); }
```

Solución estándar: extraer los tipos compartidos a un tercer módulo hoja
que ambos puedan montar.

### `orphan-module` — *hint* {#orphan-module-hint}

Un archivo `.vr` bajo `src/` que ningún otro archivo monta. Omite las
convenciones de punto de entrada (`main.vr` / `lib.vr` / `mod.vr`) y
cualquier archivo cuyo nombre punteado tenga un prefijo que ya esté
montado — `mount foo` cubre implícitamente a `foo.bar`.

### `dead-module` — *hint* {#dead-module-hint}

Un archivo al que no se llega desde ningún punto de entrada a lo largo del
grafo de `mount`. Se diferencia de `orphan-module`: `orphan-module` es
*«nadie lo monta»*; `dead-module` es *«ninguna cadena de `mount` desde un
punto de entrada lo alcanza»* — un archivo puede estar montado y ser
inalcanzable cuando la propia cadena está muerta.

### `unused-public` — *hint* — opcional {#unused-public-hint-opt-in}

Símbolo público cuyo nombre no aparece como identificador independiente
en ningún otro archivo. Heurística — los renombramientos cualificados y
el uso reflexivo quedan fuera de alcance; desactivada por defecto para
evitar avisos molestos en proyectos de biblioteca cuyos consumidores viven
fuera del espacio de trabajo. Actívela mediante:

```toml
[lint.rules.unused-public]
enabled = true
```

### `unused-private` — *hint* {#unused-private-hint}

Símbolo no público sin llamadores en su propio archivo. Complementa a
`unused-public`; juntos cubren el código muerto a ambos lados de la
frontera de visibilidad. Omite `main` / `init` / `_start` — los puntos de
entrada del entorno de ejecución se referencian externamente.

```verum
// se dispara — helper es privado y nunca se llama
fn helper() -> Int { 0 }
fn main() {}
```

```verum
// silenciada — main llama a helper
fn helper() -> Int { 0 }
fn main() { let _ = helper(); }
```

Use `@allow("unused-private")` en la declaración cuando el símbolo se
conserve intencionadamente para uso futuro; la regla guarda silencio para
ese elemento concreto sin desactivarse en todo el archivo.

### `inconsistent-public-doc` — *hint* — opcional {#inconsistent-public-doc-hint-opt-in}

Un módulo exporta K símbolos públicos y M de ellos tienen comentarios de
documentación `///`. Se dispara cuando 0 < M < K — el caso de
inconsistencia. Se dejan intactos los casos de todo o nada (algunos
módulos legítimamente no necesitan documentación; esa es decisión del
usuario). Actívela mediante:

```toml
[lint.rules.inconsistent-public-doc]
enabled = true
```

### `mount-cycle-via-stdlib` — *warn* {#mount-cycle-via-stdlib-warn}

Un archivo del corpus de usuario monta una ruta de la biblioteca estándar
(`core.X`, o la heredada `stdlib.X`) cuyo primer segmento tras el prefijo
coincide con un espacio de nombres de usuario de nivel superior. Detecta el
ciclo de ida y vuelta que `circular-import` pasa por alto porque la biblioteca
estándar es una caja negra desde el punto de vista del analizador. Los
falsos positivos son raros pero posibles — suprímalos con
`@allow("mount-cycle-via-stdlib")` cuando la ruta sea una redirección legítima
con otro nombre.

### `pub-exports-unsafe` — *warn* {#pub-exports-unsafe-warn}

La firma de un símbolo público menciona `&unsafe` o `unsafe fn`. Detecta
fugas involuntarias de superficie insegura en la frontera de la API
pública del proyecto. El escaneo de firma opera a nivel de texto sobre el
código fuente de la declaración; la tasa de falsos positivos es baja
porque esos tokens prácticamente nunca aparecen en código seguro.

### `bool-eq-in-conjunction` — *warn* {#bool-eq-in-conjunction-warn}

Una pasada de verificación basada en el AST (`BoolEqInConjunctionPass`
en `lint_engine.rs`) que marca comprobaciones de igualdad booleana
dentro de conjunciones lógicas (por ejemplo `flag == true && ...` o
`a == false && ...`) donde un predicado booleano directo o una negación
es más claro y evita codificación SMT redundante.

## Referencia cruzada de severidad / categoría {#severity-category-cross-reference}

| Regla | Cat. | Predeterminado | Implementación |
|-------|------|----------------|----------------|
| `missing-context-decl` | seguridad | error | escaneo de texto |
| `deprecated-syntax` | estilo | error | escaneo de texto + autocorrección |
| `mutable-capture-in-spawn` | seguridad | error | escaneo de texto |
| `empty-refinement-bound` | verificación | error | **AST** (lint_engine.rs) |
| `unchecked-refinement` | verificación | warn | escaneo de texto |
| `bool-eq-in-conjunction` | verificación | warn | **AST** (lint_engine.rs) |
| `unused-import` | estilo | warn | escaneo de texto |
| `missing-error-context` | seguridad | warn | escaneo de texto |
| `large-copy` | rendimiento | warn | escaneo de texto |
| `unused-result` | seguridad | warn | escaneo de texto |
| `missing-cleanup` | seguridad | warn | escaneo de texto |
| `unbounded-channel` | rendimiento | warn | escaneo de texto |
| `missing-timeout` | seguridad | warn | escaneo de texto |
| `redundant-clone` | rendimiento | warn | escaneo de texto |
| `empty-match-arm` | estilo | warn | escaneo de texto |
| `todo-in-code` | estilo | warn | escaneo de texto |
| `unsafe-ref-in-public` | seguridad | warn | escaneo de texto |
| `cbgr-hotspot` | rendimiento | info | escaneo de texto |
| `single-variant-match` | estilo | hint | escaneo de texto |
| `missing-type-annotation` | estilo | hint | escaneo de texto |
| `redundant-refinement` | verificación | hint | **AST** (lint_engine.rs) |
| `unrefined-public-int` | verificación | warn | **AST**  |
| `verify-implied-by-refinement` | verificación | warn | **AST**  |
| `public-must-have-verify` | verificación | hint | **AST**  |
| `unsafe-without-capability` | seguridad | warn | **AST**  |
| `ffi-without-capability` | seguridad | warn | **AST**  |
| `forbidden-context` | seguridad | error | **AST**  |
| `architecture-violation` | estilo | error | **AST**  |
| `cbgr-budget-exceeded` | rendimiento | warn | **AST**  |
| `naming-convention` | estilo | warn | **AST**  |
| `max-line-length` | estilo | hint | **AST**  |
| `max-fn-lines` | estilo | hint | **AST**  |
| `max-fn-params` | estilo | hint | **AST**  |
| `max-match-arms` | estilo | hint | **AST**  |
| `public-must-have-doc` | estilo | hint | **AST**  |
| `circular-import` | estilo | error | **AST** (corpus) |
| `orphan-module` | estilo | hint | **AST** (corpus) |
| `unused-public` | estilo | hint | **AST** (corpus, opcional) |
| `unused-private` | estilo | hint | **AST** (corpus) |
| `dead-module` | estilo | hint | **AST** (corpus) |
| `inconsistent-public-doc` | estilo | hint | **AST** (corpus, opcional) |
| `mount-cycle-via-stdlib` | estilo | warn | **AST** (corpus) |
| `pub-exports-unsafe` | seguridad | warn | escaneo de texto |
| `parse-error` | seguridad | error | metarregla del analizador sintáctico |
| `custom-ast-rule` | estilo | warn | **AST** (definida por el usuario) |
| `shadow-binding` | estilo | info | escaneo de texto |

Las reglas basadas en AST (construidas sobre `verum_ast.Visitor`) tienen
cero falsos positivos en su ámbito — `redundant-refinement` no puede ser
engañada por un `{ true }` dentro de un literal de cadena o un
comentario, como sí le ocurriría a una regla de escaneo de texto. Ambos
motores se complementan entre sí: las reglas de AST leen *estructura*,
las de escaneo de texto leen *cadenas*, y cada uno es la herramienta
adecuada para un tipo de evidencia.

## Familias de lint internas del compilador {#compiler-internal-lint-families}

Las reglas independientes de `verum lint` anteriores usan identificadores en
**kebab-case** y se enumeran mediante `verum lint --list-rules`. Un conjunto
independiente de lints internos del compilador (definidos en
`verum_compiler::lint`) se dispara durante la compilación (`verum build`)
para detectar desajustes en los subsistemas de intrínsecos, meta por etapas y
la biblioteca estándar. Estos usan identificadores en **snake_case** y
códigos `Wxxxx` / `Exxxx` extraídos de tres rangos:

* `09xx` — diagnósticos de llamadas a intrínsecos (`W0900`–`W0903`, `E0900`–`E0906`).
* `10xx` — diagnósticos de evaluación meta por etapas (`W1000`–`W1002`, `E1000`–`E1005`).
* `05xx` — riesgos de la API de la biblioteca estándar (`W0505` / `E0500`).

En `verum build`, `-D <name>`, `-W <name>`, `-A <name>` y `-F <name>`
configuran los lints de compilación aceptados por
`verum_compiler::lint::LintConfig` (todas las reglas `intrinsic_*` /
`missing_intrinsic`, `missing_docs`, `missing_param_docs`, `doc_integrity` y
`warnings`). Estas familias internas del compilador son distintas del catálogo
de `verum lint` y no aparecen en `verum lint --list-rules`.

### `intrinsic_*` — diagnósticos de llamadas a intrínsecos {#intrinsic-intrinsic-call-diagnostics}

Se dispara cuando se hace referencia a una función anotada con
`@intrinsic("name")` de una manera que no coincide con la forma del
registro.

| Regla                        | Predeterminado | Código Warn / Error | Se dispara en                                                              |
|------------------------------|----------------|---------------------|----------------------------------------------------------------------------|
| `missing_intrinsic`          | warn           | `W0901` / `E0901`   | Referencia a un `@intrinsic("name")` cuya entrada en el registro falta.    |
| `intrinsic_arg_count`        | error          | `W0900` / `E0902`   | Número incorrecto de argumentos en una llamada a un intrínseco registrado. |
| `intrinsic_arg_type`         | error          | `W0900` / `E0903`   | Tipo de argumento incorrecto — la comprobación de tipos del intrínseco rechazó la forma de llamada. |
| `intrinsic_protocol_bound`   | error          | `W0900` / `E0904`   | El tipo del argumento no cumple el límite de protocolo del intrínseco (p. ej. `Add` para `+`). |
| `intrinsic_platform`         | error          | `W0900` / `E0905`   | El intrínseco no está disponible en la plataforma de destino actual.       |
| `intrinsic_const_eval`       | error          | `W0900` / `E0906`   | Llamada a intrínseco evaluada con `@const` que divergió o produjo un error tipado. |
| `intrinsic_deprecated`       | warn           | `W0902` / `E0900`   | Referencia a un intrínseco registrado pero obsoleto; sugiere el reemplazo. |
| `intrinsic_unstable`         | warn           | `W0903` / `E0900`   | Referencia a un intrínseco inestable; promover a `allow` desactiva la advertencia. |

### Diagnósticos de meta por etapas {#staged-meta-diagnostics}

Se dispara desde el evaluador de meta por etapas (pasadas de evaluación
en tiempo de `meta fn` / `meta(N)` / `@const` / `@derive` / `@cfg`) cuando se
viola la disciplina de etapas.

| Regla                   | Predeterminado | Código Warn / Error | Se dispara en                                                                                   |
|-------------------------|----------------|---------------------|-------------------------------------------------------------------------------------------------|
| `stage_mismatch`        | error          | `W1000` / `E1001`   | `quote { ... }` en una función `meta` / `meta(N)` genera código para la etapa incorrecta (la Etapa N debe generar Etapa N−1). |
| `cross_stage_call`      | error          | `W1000` / `E1002`   | Una función `meta` de etapa superior llama directamente a una función de etapa inferior en lugar de generar código que la llame. |
| `stage_overflow`        | error          | `W1000` / `E1003`   | La función declara una etapa que supera `max_stage_level` configurado en `Verum.toml`.          |
| `cyclic_stage`          | error          | `W1000` / `E1004`   | El grafo de llamadas entre etapas de funciones `meta` contiene un ciclo (no terminaría en tiempo de compilación). |
| `invalid_stage_escape`  | error          | `W1000` / `E1005`   | El escape de etapa `$(stage N){ expr }` (o `lift(expr)`) especifica una etapa inválida o no enlazada. |
| `unused_stage`          | warn           | `W1001` / `E1000`   | Se define una función `meta(N)`, pero nunca se invoca durante la compilación.                   |
| `stage_downgrade`       | warn           | `W1002` / `E1000`   | Una función `meta(N)` solo genera código para la Etapa N−2 o inferior y puede degradarse a una etapa menor. |

### Riesgos de la API de stdlib {#stdlib-api-hazards}

| Regla             | Predeterminado | Código Warn / Error | Se dispara en                                                                                     |
|-------------------|----------------|---------------------|---------------------------------------------------------------------------------------------------|
| `map_get_hazard`  | warn           | `W0505` / `E0500`   | Uso de `Map.get(key)` donde el idioma recomendado es `Map.get_or(key, default)` o coincidencia de patrones sobre el `Maybe` devuelto. |

## Cómo controlar la severidad de las reglas {#how-to-control-rule-severity}

Tres formas, de la más granular a la más general:

```toml
# 1. Por regla, mediante nombre (la más precisa)
[lint.severity]
deprecated-syntax = "off"
todo-in-code = "warn"

# 2. Por ajuste predefinido
[lint]
extends = "strict"           # promueve advertencias de seguridad/verificación a errores

# 3. Por categoría — implícito mediante la tabla de ajustes predefinidos anterior.
```

Además del control en el punto de llamada dentro del propio código
fuente — los nombres de reglas en kebab-case deben entrecomillarse como
literales de cadena (sin comillas, `unused-import` se analiza como una
resta). Gana el ámbito de origen más específico en caso de solapamiento, y
`@allow` suprime los diagnósticos coincidentes antes de que se ejecute la
consulta de severidad en la configuración:

```verum
@allow("unused-import", reason = "necesario para que la macro derive lo vea")
mount core.base.protocols.*;

@deny("unused-result")
fn must_use_result() -> Result<Int, Error> { /* ... */ }

@warn("redundant-clone")
type LegacyShim is { /* vuelve a someter este tipo a una comprobación más estricta */ };
```

El nombre de regla pasado a `@allow` / `@deny` / `@warn` es el mismo
identificador kebab-case mostrado en `verum lint --list-rules`.

## Véase también {#see-also}

- **[Referencia → Configuración de lint](/es/docs/reference/lint-configuration)** — esquema completo.
- **[Referencia → Comandos de CLI → `verum lint`](/es/docs/reference/cli-commands#verum-lint)** — opciones.
- **[Referencia → Registro de atributos](/es/docs/reference/attribute-registry)** — `@allow` / `@deny` / `@warn`.
