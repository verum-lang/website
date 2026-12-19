---
sidebar_position: 9
title: Meta-funciones
description: "El registro completo de funciones en tiempo de compilación con prefijo `@`."
locale: "es"
canonicalId: "reference/meta-functions"
canonicalSha256: "f07059fd05e73d0b"
slug: "/es/docs/reference/meta-functions"
---

# Meta-funciones {#meta-functions}

Verum usa el prefijo `@` de forma consistente para construcciones en **tiempo de compilación**:
atributos (`@derive(Debug)`), macros definidas por el usuario (`@sql_query("...")`),
y un conjunto de **meta-funciones** integradas en el compilador documentadas aquí. No
existe ningún sufijo `!` al estilo de Rust en todo el lenguaje.

Toda meta-función:

- Se ejecuta en **tiempo de compilación**, no en tiempo de ejecución.
- Tiene **coste cero en tiempo de ejecución** — su resultado se pliega directamente en la salida.
- Puede aparecer **en cualquier lugar donde se espere una expresión** (y algunas también en
  posiciones de atributo).

Gramática:

```ebnf
meta_function      = '@' , meta_function_name , [ '(' , [ argument_list ] , ')' ] ;
meta_function_name = 'const' | 'error' | 'warning' | 'stringify' | 'concat' | 'cfg'
                   | 'file' | 'line' | 'column' | 'module' | 'function'
                   | 'type_name' | 'type_fields' | 'field_access'
                   | 'type_of' | 'fields_of' | 'variants_of'
                   | 'is_struct' | 'is_enum' | 'is_tuple' | 'implements' ;
```

:::info{title="Qué hace un nombre fuera de esa producción"}

La producción anterior es la enumeración de la gramática. El compilador reconoce
un conjunto más amplio — la familia numérica (`@abs`, `@sqrt`, `@min`, `@max`,
`@clamp`, `@pow`, …), las vías de escape al backend (`@intrinsic`, `@vbc`, `@asm`),
y un puñado de auxiliares de tiempo de ejecución — y **todo nombre fuera de lo que
reconoce es rechazado, por nombre, en la llamada.**

```verum
let v = @zzznotathing(1);
// error<E0410>: unknown meta-function `@zzznotathing`: no compiler builtin
//               and no `meta` declaration of that name is in scope
```

La aridad y los tipos de argumento también se comprueban:

```verum
@abs(1, 2, 3)   // error<E0443>: `@abs` takes exactly 1 argument, but 3 were given
@abs()          // error<E0443>: `@abs` takes exactly 1 argument, but 0 were given
@sqrt("text")   // error<E0444>: `@sqrt` argument 1 must be a number, but it is `Text`
```

Un nombre que el lenguaje reserva y que el compilador aún no puede reducir también es
rechazado, e indica cuál de los dos casos es:

```verum
@type_name(Int)
// error<E0442>: `@type_name` is not implemented: the grammar's
//               `meta_function_name` production lists it, but no lowering
//               exists, so the call has no value to produce
```

:::

:::note{title="Cómo solía comportarse y por qué importa el cambio"}

Hasta que esto se corrigió, ninguna de las cuatro llamadas anteriores detenía la compilación. El
analizador sintáctico emitía `warning<E0410>: unknown meta-function`, la expresión tomaba
el tipo `Unit` y la llamada se reducía a `nil`.

`nil` es indistinguible de una respuesta legítima, por lo que el fallo era
ruidoso solo donde `Unit` casualmente no encajaba:

```verum
const REV: Text = @project_git_revision();
// warning: unknown meta-function `@project_git_revision`
// error<E400>: Type mismatch: expected 'Text', found 'Unit'
```

Esa es la mitad ruidosa. La mitad silenciosa no tenía segunda línea alguna — en
posición de *sentencia* `Unit` es exactamente lo que esa posición espera, así que nada
desencajaba y nada se reportaba:

```verum
// Llamadas al sistema Linux codificadas directamente para ceder el hilo actual:
@cfg(target_arch = "x86_64")  { @syscall(24); }
@cfg(target_arch = "aarch64") { @syscall(124); }
// warning: unknown meta-function `@syscall`
// …y nada más. Ambas ramas compilaban a nada, de modo que un bucle de espera activa
// que llamaba a yield_now nunca cedía el paso al planificador — sin fallo, sin
// valor erróneo, sin diagnóstico que nadie leyera.
```

El mismo silencio le costó su respuesta a `File.size()`: `core/io/file.vr` construía el
búfer de `fstat(2)` con `@zeroed()`, que no es una meta-función, por lo que el
búfer era un objeto de cero bytes entregado a una FFI.

:::

Las secciones marcadas como **Aún no invocable** más abajo se encuentran en este estado: la función integrada
está implementada en el compilador, pero ninguna forma sintáctica la alcanza todavía. Llamar a una
es ahora un error que nombra el identificador, no un `nil` silencioso.

:::

## Evaluación y diagnósticos {#evaluation-and-diagnostics}

### `@const(expr)` {#const-expr}

Fuerza la evaluación en tiempo de compilación de una expresión. Resulta útil cuando el
compilador no ha plegado automáticamente una llamada constante en un contexto
donde se requiere constancia (p. ej., tamaños de arreglos, refinamientos).

```verum
const MAX_WINDOW: Int = @const(compute_max_window(128, 16));

type Buffer is [Byte; @const(max_size())];
```

`@const` solo puede aplicarse a expresiones que sean *semánticamente*
puras y evaluables únicamente con entradas de tiempo de compilación. Una llamada que lea
estado (`&mut`, E/S, contadores de ticks) es un error de compilación.

### `@error("msg")` {#error-msg}

Emite un error en tiempo de compilación con el mensaje dado y aborta
la compilación.

```verum
@cfg(target_endian = "big")
@error("verum_foo requires little-endian");
```

A menudo se usa condicionalmente bajo `@cfg(...)` para evitar compilaciones
no soportadas.

### `@warning("msg")` {#warning-msg}

Emite una advertencia en tiempo de compilación pero continúa la compilación. El
mensaje aparece en la salida de `verum build` con un marcador `[W]`.

```verum
@warning("Deprecated: use the new API");
```

## Manipulación de tokens {#token-manipulation}

### `@stringify(tokens)` {#stringify-tokens}

Toma tokens arbitrarios y devuelve su forma fuente como un literal `Text`,
literalmente (con el espacio en blanco normalizado).

```verum
let lhs = @stringify(x + 2 * y);       // "x + 2 * y"
```

Se usa principalmente dentro de macros para producir mensajes de error legibles
por humanos.

### `@concat(a, b, ...)` {#concat-a-b}

Concatena sus argumentos — todos literales — en un único `Text`,
`Ident` o entero en tiempo de compilación.

```verum
const GREETING: Text = @concat("Hello, ", "world!");
```

Se usa dentro de macros para sintetizar nuevos identificadores:

```verum
meta fn getter(name: ident) -> TokenStream {
    let g = @concat("get_", name);
    quote { fn $g(&self) -> Self.$name { self.$name } }
}
```

## Configuración de compilación {#build-configuration}

### `@cfg(condition)` {#cfg-condition}

Evalúa un predicado de configuración en **tiempo de compilación**. Devuelve un `Bool`.

Las condiciones pueden comprobar:

- Una bandera de compilación: `@cfg(feature = "async")`
- Un destino:                 `@cfg(target_os = "linux")`
- Un perfil:                  `@cfg(profile = "release")`
- Una combinación:            `@cfg(all(unix, feature = "foo"))`
- Una negación:               `@cfg(not(windows))`
- Cualquiera de:              `@cfg(any(debug, test))`

```verum
fn handle(duration: Int) {
    if @cfg(feature = "metrics") {
        record_metric("request", duration);
    }
}

// Rama en tiempo de compilación — código muerto eliminado:
@cfg(target_os = "linux")
type Backend is EpollBackend;
@cfg(target_os = "macos")
type Backend is KqueueBackend;
```

Como atributo, `@cfg` selecciona la declaración que anota. Colóquelo en la
cabecera `module` del archivo para seleccionar todo el archivo; una condición en un `mount`
selecciona solo esa importación. La selección usa el destino de compilación, incluso
al recolectar firmas y compilar cuerpos incrementales. Un padre inactivo
no puede habilitar a un hijo, y las condiciones de módulo mal formadas son errores
incluso después de una condición que evalúa a falso.

Consulte las condiciones `@cfg` en su forma completa en
[reference/attribute-registry](/es/docs/reference/attribute-registry).

## Ubicación en el código fuente {#source-location}

Estas meta-funciones no toman **ningún argumento** y devuelven la posición
del sitio de llamada.

:::caution{title="`@line()` y `@column()` responden 0, y `@file()` responde un módulo"}

Medido contra el compilador distribuido: `@line()` y `@column()` devuelven
**0** en todas partes, y `@file()` devuelve el prefijo de módulo de la función
contenedora en lugar de una ruta. La generación de código no transporta la posición fuente para
la llamada, y los accesores detrás de estas tres dicen `Placeholder` en sus
propios cuerpos.

Las firmas a continuación son el contrato; los valores aún no son los que el
contrato promete. Se documentan aquí y no en un registro de cambios
porque un lector que registra `@line()` y ve `0` necesita saber que es el
compilador, no su programa.

`@module()` y `@function()` sí responden correctamente.

:::

### `@file()` {#file}

Devuelve la ruta del archivo fuente como un `Text`.

```verum
print(f"logged from {@file()}");       // logged from src/foo.vr
```

### `@line()` {#line}

Devuelve el número de línea fuente como un `Int`.

```verum
print(f"at line {@line()}");           // at line 42
```

### `@column()` {#column}

Devuelve la columna (basada en 1) como un `Int`.

### `@module()` {#module}

Devuelve la ruta con puntos del módulo actual como un `Text`.

```verum
@module()   // "crate.net.server"
```

### `@function()` {#function}

Devuelve el nombre de la función actual como un `Text`.

```verum
fn handle(req: Request) -> Response {
    log(@function(), req);   // "handle"
    ...
}
```

## Numéricas {#numeric}

Trece meta-funciones numéricas se pliegan a una única instrucción VBC cada una.
No están en la producción `meta_function_name` de la gramática — llegan a
posición de expresión a través de `meta_call`, que admite cualquier ruta — pero el
compilador implementa cada una de ellas.

`@abs`, `@min`, `@max`, `@clamp` y `@pow` son polimórficas sobre `Ord`, de modo que
argumentos enteros producen una respuesta entera. El resto reciben flotantes y devuelven flotantes.

```verum
@abs(0 - 5)          // 5
@min(3, 7)           // 3
@max(3, 7)           // 7
@clamp(9, 1, 5)      // 5
@pow(2, 3)           // 8

@sqrt(4.0)           // 2.0
@floor(1.7)          // 1.0
@ceil(1.2)           // 2.0
@round(1.5)          // 2.0
@sin(x) @cos(x) @tan(x) @log(x) @exp(x)
```

El tipo de resultado polimórfico es lo que hace que funcione la forma habitual — una
recurrencia de programación dinámica sobre `Int` sigue siendo `Int`:

```verum
dp[i][j] = @max(dp[i - 1][j], dp[i][j - 1]);
```

La aridad de cada nombre es fija y se verifica: `@pow(2)` y `@clamp(9, 1)` son
errores, no llamadas con valores por defecto silenciosos.

Una meta-función no puede pasarse como valor — `integrate(@sin, a, b, n)`
se rechaza. Envuélvala en una lambda, lo cual el diagnóstico le indica explícitamente:

```verum
integrate(|x| @sin(x), 0.0, 3.14159265, 100000)
```

Los nombres sin argumentos son la excepción, porque para ellos la forma simple
*es* la llamada: `@file` y `@file()` significan lo mismo.

## Introspección de tipos {#type-introspection}

:::caution{title="Aún no invocable"}

Cada nombre de esta sección está **reservado y rechazado**. El compilador
reconoce cada uno — están en la propia producción `meta_function_name` de la
gramática — y no tiene reducción para ninguno de ellos, porque la reducción necesita
que la vista que el verificador de tipos tiene del argumento pase a la generación de código y
esa ruta aún no existe.

```verum
@type_name(Int)
// error<E0442>: `@type_name` is not implemented: the grammar's
//               `meta_function_name` production lists it, but no lowering
//               exists, so the call has no value to produce
```

Las firmas siguientes describen el comportamiento previsto y son el contrato
que una implementación debe cumplir. Hasta entonces, un rechazo que nombra el identificador es la
respuesta honesta — estas solían evaluarse a `nil` en silencio.

:::

La introspección de tipos en tiempo de compilación permite que las macros inspeccionen la estructura de los tipos.
Todas estas devuelven valores en tiempo de compilación usados dentro de cuerpos `meta fn`.

### `@type_name<T>()` {#typename}

Nombre canónico de `T` como un `Text`. Equivalente a `T.name` (véase
[Propiedades de tipos](/es/docs/language/type-properties)).

```verum
@type_name<User>()            // "crate.models.User"
@type_name<List<Int>>()       // "core.collections.List<core.base.Int>"
```

### `@type_of(expr)` {#typeof-expr}

El tipo de `expr`, como un valor de tipo en tiempo de compilación.

```verum
let t = @type_of(user.email);       // Text
if @is_struct(@type_of(x)) { ... }
```

### `@type_fields<T>()` {#typefields}

Devuelve un `List<FieldDescriptor>` en tiempo de compilación que describe los campos de `T`
— nombre, tipo, desplazamiento, atributos.

```verum
meta fn describe<T>() {
    for field in @type_fields<T>() {
        @println(f"  {field.name}: {field.type_name}");
    }
}
```

### `@field_access<T>(instance, field_name)` {#fieldaccess-instance-fieldname}

Produce una expresión que accede al campo nombrado en un valor de
tipo `T`. Equivalente a `instance.field_name`, pero computable en
tiempo de compilación dentro de macros.

### `@fields_of<T>()` {#fieldsof}

Devuelve un `List<Text>` en tiempo de compilación con los nombres de los campos de `T` (en
orden de declaración). Para registros y tipos similares a tuplas.

### `@variants_of<T>()` {#variantsof}

Devuelve los nombres de las variantes de un tipo variante (tipo suma) como un
`List<Text>` en tiempo de compilación.

```verum
type Event is Click | Keypress | Tick;

const NAMES: List<Text> = @variants_of<Event>();   // ["Click", "Keypress", "Tick"]
```

### `@is_struct<T>()` {#isstruct}

¿Es `T` un tipo registro? Devuelve `Bool` en tiempo de compilación.

### `@is_enum<T>()` {#isenum}

¿Es `T` un tipo variante (tipo suma)?

### `@is_tuple<T>()` {#istuple}

¿Es `T` un tipo tupla?

### `@implements(T, P)` {#implements-t-p}

¿Implementa `T` el protocolo `P`?

```verum
meta fn debug_if_possible<T>(x: T) {
    if @implements(T, Debug) {
        @println("{x:?}");
    } else {
        @println("<{@type_name<T>()}>");
    }
}
```

## Incrustación de recursos de compilación {#build-asset-embedding}

:::caution{title="Aún no invocable"}

`@embed`, `@embed_glob` y `@codegen` están implementados en el registro de
funciones integradas del compilador, pero ninguna forma con `@` los alcanza: escritos tal como se muestran
emiten la advertencia `E0410` y se evalúan a `Unit`. El comportamiento descrito en esta
sección es el diseño; trate los bloques de código como la superficie prevista, no
como ejemplos funcionales.

Ambas mitades de esto son un comando cada una, por lo que este recuadro puede comprobarse
en lugar de creerse a ciegas:

```
grep -c '"embed"'  crates/verum_compiler/src/meta/builtins/build_assets.rs
grep -rc '"@embed"' crates/ --include='*.rs'     # 0 — la forma con sigilo
```

La primera encuentra el registro; la segunda no encuentra nada.
:::

La carga de archivos en tiempo de compilación está aislada en un entorno seguro (sandbox) tras el contexto
`BuildAssets`. Todas las rutas están restringidas a la raíz del proyecto y a los
directorios de recursos configurados — las rutas absolutas y el recorrido mediante `..`
se rechazan con un error meta.

### `@embed(path)` — literal de bytes de archivo {#embed-path-file-bytes-literal}

Carga el archivo en `path` (relativo a la raíz del proyecto) y
sustituye sus bytes como una constante `Bytes` en el AST. Equivalente
a llamar a `include_bytes(path)` desde dentro de una `meta fn`, pero
escrito como una llamada macro estilo atributo para que se componga
de forma natural con declaraciones constantes.

```verum
const ICON: Bytes = @embed("assets/icon.png");
const FONT: Bytes = @embed("fonts/Inter-Regular.ttf");
```

La llamada macro se evalúa en tiempo de compilación; los bytes resultantes
se integran en el binario. El recorrido de rutas (`..`) y las rutas absolutas
producen un error de compilación en lugar de alcanzar el
sistema de archivos.

### `@embed_glob(pattern)` — literal de bytes por coincidencia múltiple {#embedglob-pattern-match-many-bytes-literal}

Recorre el árbol del proyecto y devuelve cada archivo que coincida con el
patrón como un `List<(Text, Bytes)>` indexado por la ruta relativa.

```verum
// Hijos directos de assets/icons/
const ICONS: List<(Text, Bytes)> = @embed_glob("assets/icons/*.png");

// Cada PNG en cualquier lugar bajo assets/, a cualquier profundidad
const ALL_IMAGES: List<(Text, Bytes)> = @embed_glob("assets/**/*.png");

// Cada archivo del proyecto, a cualquier profundidad
const ALL_FILES: List<(Text, Bytes)> = @embed_glob("**");
```

Gramática de patrones:

| Token   | Significado |
|---------|-------------|
| `*`     | cero o más caracteres dentro de un componente de ruta (no cruza `/`) |
| `?`     | exactamente un carácter dentro de un componente de ruta |
| `**`    | cero o más componentes de ruta — descenso recursivo. Debe ser un componente independiente (`a**b` es rechazado) |
| literal | coincidencia literal |

La salida se ordena lexicográficamente por ruta relativa para que
el bytecode generado sea reproducible entre plataformas independientemente
del ordenamiento de `readdir`. La profundidad de recorrido está limitada a 64 niveles para
evitar que los ciclos inducidos por enlaces simbólicos agoten la pila.

Entorno seguro (sandbox): las rutas absolutas y el recorrido mediante `..` se rechazan antes de que
comience el recorrido del sistema de archivos; los enlaces simbólicos que cruzan la raíz del proyecto
son rechazados por la comprobación previa por archivo `resolve_path`.

### `include_bytes(path)` — forma `meta-fn` {#includebytes-path-meta-fn-form}

```verum
meta fn embed_icon(name: Text) -> Bytes using [BuildAssets] {
    let path = text_concat("icons/", name, ".png");
    include_bytes(path)
}
```

Mismo despachador que `@embed`; elija la forma que mejor se componga
con el código circundante. La forma `meta-fn` es la opción adecuada
cuando la ruta se calcula (bucles, prefijos basados en información del `cog`,
etc.); `@embed` es la opción adecuada para una declaración constante literal.

### `load_text(path)` / `include_str(path)` — texto UTF-8 {#loadtext-path-includestr-path-utf-8-text}

Lee un archivo como `Text` en lugar de `Bytes`. Ambos nombres registran
el mismo despachador; elija el que resulte más legible en el sitio de
llamada.

```verum
meta fn load_template(name: Text) -> Text using [BuildAssets] {
    let path = text_concat("templates/", name, ".html");
    include_str(path)
}
```

### `@codegen(path)` / `load_toml(path)` — análisis declarativo de especificaciones {#codegen-path-loadtoml-path-declarative-spec-parsing}

Analiza un documento TOML en tiempo de compilación y lo eleva a un
`Map<Text, Any>` para consumo posterior por una `meta-fn`. La base MVP
para la invocación de `meta-fn` de usuario `@codegen`: una vez que una
`meta fn` puede tomar la especificación analizada como un `Map`, puede construir
cualquier declaración que necesite a partir de los datos — tipos registro a partir de una
tabla de esquema, stubs de intrínsecos a partir de una lista de llamadas al sistema, tablas
de consulta a partir de un archivo de configuración.

```verum
const SPEC: Map<Text, Any> = @codegen("schemas/users.toml");
// SPEC["table"]   == Text("users")
// SPEC["columns"] == Array([Map{name=..., kind=...}, ...])
```

| Forma TOML            | Forma `MetaValue`                |
|-----------------------|----------------------------------|
| cadena                | `Text`                           |
| entero                | `Int`                            |
| flotante              | `Float`                          |
| booleano              | `Bool`                           |
| fecha-hora (RFC 3339) | `Text` (forma Display)           |
| arreglo               | `Array<MetaValue>`               |
| tabla                 | `Map<Text, MetaValue>`           |

El documento raíz **debe** ser una tabla de nivel superior. Los valores sueltos
(`name = "x"` es una tabla con una clave, pero `[42, 43]` como
documento completo) se rechazan con un diagnóstico claro.

Tanto `load_toml` (forma de llamada a función) como `codegen` (forma de atributo de llamada
macro) resuelven al mismo despachador; elija el que resulte más legible
en el sitio de llamada. Ambos heredan el entorno seguro estándar de
`BuildAssets`: las rutas absolutas, el recorrido mediante `..` y los
enlaces simbólicos que cruzan la raíz del proyecto fallan antes de que se
toque el sistema de archivos.

### Consultas de recursos {#asset-queries}

| Función                 | Firma                                                | Descripción                                   |
|-------------------------|------------------------------------------------------|-----------------------------------------------|
| `asset_exists(path)`    | `(Text) -> Bool`                                     | Verdadero si el archivo existe                | aún no invocable |
| `asset_list_dir(path)`  | `(Text) -> List<Text>`                               | Lista las entradas del directorio             | aún no invocable |
| `asset_metadata(path)`  | `(Text) -> (UInt, UInt, Bool, Bool, Bool)`           | tamaño, mtime ns, es_dir/archivo/enlace_simb  | aún no invocable |

Las cuatro requieren `using [BuildAssets]` en una `meta fn`; las
formas de atributo (`@embed`, `@include_str`) heredan el mismo
entorno seguro automáticamente.

### Garantías del entorno seguro {#sandbox-guarantees}

- **Rutas absolutas rechazadas.** `/etc/passwd` y similares fallan
  la comprobación previa antes de que se dispare cualquier llamada al sistema de archivos.
- **Sin recorrido mediante `..`.** Una ruta que contiene `..` devuelve
  `MetaError.Other("Path traversal …")`.
- **Sin enlaces simbólicos que crucen el límite de la raíz.** Un enlace simbólico bajo la
  raíz del proyecto que resuelve fuera de la raíz falla la misma
  comprobación previa.
- **Sin expansión de variables de entorno.** Las rutas se toman como
  rutas literales relativas al código fuente.

## Sellado de versión {#version-stamping}

:::caution{title="Aún no invocable"}

`@version_stamp`, `@project_git_revision` y `@project_build_time_ms`
están implementados en el registro de funciones integradas del compilador, pero ninguna forma con `@`
los alcanza: escritos tal como se muestran emiten la advertencia `E0410` y se evalúan a `Unit`.
La salida medida se encuentra en la nota al inicio de esta página; las dos
mitades del PORQUÉ son un grep cada una:

```
grep -rn '"version_stamp"\|"project_git_revision"\|"project_build_time_ms"' crates/ --include='*.rs'
# tres coincidencias, todas en verum_compiler/src/meta/builtins/project_info.rs
#   — las implementaciones existen

grep -c 'version_stamp\|project_git_revision\|project_build_time_ms' crates/verum_fast_parser/src/expr.rs
# 0 — y KNOWN_META_FUNCTIONS en ese archivo es la lista que consulta el
#     ANALIZADOR SINTÁCTICO, así que ninguna forma con `@` puede alcanzar las tres implementaciones
```

Dos registros, y un nombre en uno pero no en el otro es exactamente este
fallo. Trate los bloques de código siguientes como la superficie prevista.

:::

Inyección en tiempo de compilación de (versión del cog, revisión de git, hora de compilación)
sin forzar a la compilación a arrastrar acceso de red o a variables de
entorno. El controlador del pipeline puebla el sustrato de datos
subyacente (`ProjectInfoData.git_revision`,
`build_time_unix_ms`); las funciones integradas lo leen.

### `@version_stamp()` — tripleta canónica {#versionstamp-canonical-triple}

```verum
const STAMP: (Text, Text, UInt) = @version_stamp();
// (versión del cog, SHA-1 de git, hora de compilación en ms desde la época Unix)
```

La tripleta es la forma canónica. Cada componente tiene un
valor de respaldo determinista para que el bytecode generado sea idéntico
independientemente de si `git` está en PATH o de si la compilación se
ejecuta en modo reproducible `--no-version-stamp`:

| Componente | Fuente | Respaldo |
|------------|--------|----------|
| versión | campo `version` de `Verum.toml` | el propio campo (los cogs DEBEN declarar una versión) |
| revisión git | `git rev-parse HEAD` al inicio del pipeline | cadena vacía `""` |
| hora de compilación ms | `SystemTime.now()` al inicio del pipeline | `0` |

### `@project_git_revision()` — SHA simple {#projectgitrevision-bare-sha}

```verum
const REV: Text = @project_git_revision();
```

Devuelve únicamente el SHA-1 (o una cadena vacía cuando no está disponible).
Útil para encabezados de registro, `User-Agent` de HTTP, migas de pan del
manejador de pánico — en cualquier lugar donde solo se necesite la revisión y traer
versión + marca de tiempo sería ruido.

### `@project_build_time_ms()` — marca de tiempo simple {#projectbuildtimems-bare-timestamp}

```verum
const BUILT_AT: UInt = @project_build_time_ms();
```

Devuelve únicamente la marca en milisegundos (o `0` cuando está suprimida).

## Uso en macros {#usage-in-macros}

Las meta-funciones alcanzan su máxima utilidad dentro de cuerpos `meta fn`,
donde cooperan con `quote { ... }`:

```verum
meta fn derive_display<T>() -> TokenStream {
    let name = @type_name<T>();
    let fields = @type_fields<T>();

    quote {
        implement Display for $T {
            fn fmt(&self, f: &mut Formatter) -> FmtResult {
                f.write(f"{$name} {{");
                $[for field in fields {
                    f.write(f"  {${field.name}}: {self.${field.name}}");
                }]
                f.write("}")
            }
        }
    }
}
```

## Resumen {#summary}

La columna **Estado** es la propia respuesta del compilador, no un plan: un nombre
marcado como *rechazado* es rechazado en la llamada con un diagnóstico que lo nombra.

| Función             | Devuelve                 | Etapa   | Estado |
|---------------------|--------------------------|---------|--------|
| `@const(e)`         | valor de `e`             | compilación | funciona |
| `@error(msg)`       | `!` (aborta)             | compilación | funciona |
| `@warning(msg)`     | `()`                     | compilación | funciona |
| `@stringify(t)`     | `Text`                   | compilación | funciona |
| `@concat(a, b, …)`  | literal                  | compilación | funciona |
| `@cfg(cond)`        | `Bool`                   | compilación | funciona |
| `@file()`           | `Text`                   | compilación | responde un nombre de módulo |
| `@line()`           | `Int`                    | compilación | responde 0 |
| `@column()`         | `Int`                    | compilación | responde 0 |
| `@module()`         | `Text`                   | compilación | funciona |
| `@function()`       | `Text`                   | compilación | funciona |
| `@abs(x)`           | `Int` o `Float`          | compilación | funciona |
| `@min(a, b)`        | `Int` o `Float`          | compilación | funciona |
| `@max(a, b)`        | `Int` o `Float`          | compilación | funciona |
| `@clamp(v, lo, hi)` | `Int` o `Float`          | compilación | funciona |
| `@pow(a, b)`        | `Int` o `Float`          | compilación | funciona |
| `@sqrt(x)` `@sin` `@cos` `@tan` `@log` `@exp` `@floor` `@ceil` `@round` | `Float` | compilación | funciona |
| `@size_of(T)` / `@align_of(T)` | `Int` | compilación | rechazado; use propiedades de tipos |
| `@type_name<T>()`   | `Text`                   | compilación | rechazado |
| `@type_of(e)`       | tipo                     | compilación | rechazado |
| `@type_fields<T>()` | `List<FieldDescriptor>`  | compilación | rechazado |
| `@fields_of<T>()`   | `List<Text>`             | compilación | rechazado |
| `@variants_of<T>()` | `List<Text>`             | compilación | rechazado |
| `@is_struct<T>()`   | `Bool`                   | compilación | rechazado |
| `@is_enum<T>()`     | `Bool`                   | compilación | rechazado |
| `@is_tuple<T>()`    | `Bool`                   | compilación | rechazado |
| `@implements(T,P)`  | `Bool`                   | compilación | rechazado |
| `@field_access<T>(e, f)` | expresión           | compilación | rechazado |
| `@embed(path)`      | `Bytes`                  | compilación (BuildAssets) | aún no invocable |
| `@embed_glob(pat)`  | `List<(Text, Bytes)>`    | compilación (BuildAssets) | aún no invocable |
| `@codegen(p)` / `load_toml(p)` | `Map<Text, Any>` | compilación (BuildAssets) | aún no invocable |
| `include_bytes(p)`  | `Bytes`                  | compilación (BuildAssets, forma `meta-fn`) | aún no invocable |
| `load_text(p)` / `include_str(p)` | `Text`     | compilación (BuildAssets) | aún no invocable |
| `asset_exists(p)`   | `Bool`                   | compilación (BuildAssets) | aún no invocable |
| `asset_list_dir(p)` | `List<Text>`             | compilación (BuildAssets) | aún no invocable |
| `asset_metadata(p)` | `(UInt, UInt, Bool, Bool, Bool)` | compilación (BuildAssets) | aún no invocable |
| `@version_stamp()`  | `(Text, Text, UInt)`     | compilación (ProjectInfo) | aún no invocable |
| `@project_git_revision()` | `Text`             | compilación (ProjectInfo) | aún no invocable |
| `@project_build_time_ms()` | `UInt`            | compilación (ProjectInfo) | aún no invocable |

## Véase también {#see-also}

- **[Atributos](/es/docs/language/attributes)** — `@derive`, `@verify`,
  `@repr`, etc.
- **[Metaprogramación](/es/docs/language/meta/overview)** — `meta fn`,
  `quote`, macros por etapas.
- **[Funciones integradas](/es/docs/reference/builtins)** — contrapartes en tiempo de ejecución
  (`print`, `assert`, `panic`).
- **[Propiedades de tipos](/es/docs/language/type-properties)** — `T.name`,
  `T.size`, metadatos reflejados en tiempo de ejecución.
