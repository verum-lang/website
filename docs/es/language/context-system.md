---
sidebar_position: 14
title: Sistema de contextos
description: "Documentación de Verum: Sistema de contextos."
locale: "es"
canonicalId: "language/context-system"
canonicalSha256: "2059671be41b61af"
slug: "/es/docs/language/context-system"
---

# Sistema de contextos {#context-system}

El sistema de contextos reemplaza el estado ambiental —variables globales,
almacenamiento local por hilo, *singletons*, inyección de dependencias «mágica»—
por capacidades tipadas y declaradas explícitamente.

## Dos niveles {#two-levels}

Verum ofrece dos mecanismos complementarios de inyección de dependencias (DI).

:::info{title="Qué contextos ya existen"}
Un contexto debe **declararse** antes de que `using [...]` lo acepte; de lo
contrario se produce `error<E605>: undefined context`.

Los diez que utilizarás en el código habitual son `Logger`, `Database`,
`Auth`, `Config`, `Cache`, `Metrics`, `Tracer`, `Clock`, `FileSystem`
(todos en `core/context/standard.vr`) y `Random`
(`core/context/random.vr`). Consulta
[stdlib → context](/es/docs/stdlib/context#the-10-standard-contexts).

**Hay otros contextos disponibles.** Lista sus declaraciones con:

```bash
grep -rcE '^ *(public(\([^)]*\))? |pub(\([^)]*\))? )?context +(async +|type +|protocol +)?[A-Za-z_]' core/ --include='*.vr' \
  | grep -v ':0'
```

Treinta y cuatro declaraciones en diez archivos. Además de los diez contextos
estándar de tiempo de ejecución (incluido `context type Logger is protocol` en
`core/base/log.vr` junto a `context Logger` en `core/context/standard.vr`):
catorce contextos de tiempo de compilación en `core/meta/contexts.vr` —`TypeInfo`,
`AstAccess`, `CompileDiag`, `Hygiene`, `StageInfo`, `MacroState`,
`MetaRuntime`, `MetaBench`, `BuildAssets`, `CodeSearch`, `DepGraph`,
`ProjectInfo`, `Schema`, `SourceMap`—, tres para diferenciación automática
(`AutodiffContext`, `GradientTape`, `GradientAccumulation`), dos para trabajo
distribuido (`RdmaContext`, `Supervision`), más `PrecisionMode`,
`ComputeDevice`, `AllocationContext` y `Benchmark`. Declara los tuyos propios
solo después de revisar esa lista.

Cualquier otro nombre que encuentres en estas páginas —`IO`, `Http`, `Store`,
`Network` y similares— es un contexto que **el propio ejemplo declara para
sí mismo**. Son ilustrativos, no vienen incluidos: escribir `using [Http]`
sin un `context Http { ... }` en el ámbito produce un error. Declarar uno
toma una sola línea:

```verum
context Http {
    fn get(url: Text) -> Result<Response, HttpError>;
}
```

Ten en cuenta también que `IO` es un nombre de contexto en estos ejemplos,
no la propiedad computacional `IO`. Las propiedades (`Pure`, `IO`, `Async`,
`Fallible`, `Mutates`) son inferidas por el compilador y nunca aparecen en
una cláusula `using`.
:::

### Nivel 1: `@injectable` estático {#level-1-static-injectable}

Inyección de dependencias en tiempo de compilación con costo nulo en tiempo de ejecución.

```verum
@injectable(Scope.Singleton)
type Logger is { level: LogLevel };

fn process(msg: Message) {
    let log: &Logger = inject Logger;
    log.info(f"processing {msg.id}");
}
```

La expresión `inject Logger` se resuelve en tiempo de compilación. El
compilador recorre el grafo del inyector, ensambla las instancias *singleton* /
por solicitud / transitorias según su ámbito y entrega a `process` el
`&Logger` ya construido.

### Nivel 2: `provide` / `using` dinámico {#level-2-dynamic-provide-using}

Una función declara sus dependencias en tiempo de ejecución con `using`. El
llamador selecciona la implementación con `provide`. Para un protocolo de
contexto, el valor suministrado debe implementar ese protocolo. Un proveedor
genérico puede establecer esto mediante su restricción declarada.

Un contexto puede declarar una operación con `unsafe fn`. Llamarla o tomarla
como valor de función requiere un bloque `unsafe` o el cuerpo de una función
`unsafe`. Suministrar el contexto con `provide` mantiene vigente este
requisito. Las operaciones seguras en el mismo proveedor siguen siendo
invocables desde código seguro.

```verum
context type Store is protocol {
    fn read(&self) -> Int;
};

type Local is { value: Int };
implement Store for Local {
    fn read(&self) -> Int { self.value }
}

type Mirror is { value: Int };
implement Store for Mirror {
    fn read(&self) -> Int { self.value * 2 }
}

fn read() -> Int using [Store] { Store.read() }

fn use_generic<P: Store>(value: P) -> Int {
    provide Store = value in { return read(); }
}

fn main() {
    provide Store = Local { value: 7 };
    assert_eq(read(), 7);
    provide Store = Mirror { value: 4 } in { assert_eq(read(), 8); }
    assert_eq(read(), 7);
    assert_eq(use_generic(Mirror { value: 3 }), 6);
}
```

Aquí la llamada interna lee de `Mirror`. Al salir de ese bloque, la siguiente
llamada vuelve a leer del `Local` exterior. Suministrar un número o un tipo
con un método `read` no relacionado produce un error de compilación en `provide Store`.

Un contexto simple como `context Storage { fn read(key: Int) -> Int; }`
utiliza los métodos accesibles del proveedor concreto. El compilador verifica
cada método requerido frente a los argumentos de tipo de ese proveedor, los
permisos del receptor, los tipos de parámetros y resultado, y las dependencias
declaradas.

Las llamadas a través de un alias de contexto utilizan los métodos seleccionados
en `provide`. En este ejemplo, `lookup()` devuelve `12` antes del bloque interno,
`22` dentro de él y `12` nuevamente después. `scoped_reads()` devuelve `46`.

```verum
context Storage { fn read(key: Int) -> Int; }

type Memory is { offset: Int };
implement Memory {
    fn read(&self, key: Int) -> Int { self.offset + key }
}

fn lookup() -> Int using [Storage as backend] { backend.read(2) }

fn scoped_reads() -> Int {
    provide Storage = Memory { offset: 10 };
    let first = lookup();
    let mut second = 0;
    provide Storage = Memory { offset: 20 } in { second = lookup(); }
    first + second + lookup()
}
```

Un proveedor puede ser una instanciación concreta de un tipo genérico. Un
método que introduce su propio parámetro de tipo, como `echo<T>(value: T) -> T`,
puede pasar la comprobación en código fuente y fallar la validación de bytecode
al instalarse en un contexto simple.

Los proveedores tienen ámbito léxico. `provide Context = value;` dura hasta el
final del bloque que lo encierra; `provide Context = value in { ... }` dura
únicamente durante ese cuerpo. Un proveedor anidado sombrea el valor exterior,
el cual se restaura al salir, incluido un retorno anticipado. Los proveedores
duplicados en el mismo ámbito y los nombres de contexto no declarados son
rechazados.

Una función nombrada anidada declara sus propias dependencias con `using [...]`
o instala proveedores dentro de su propio cuerpo. Un proveedor activo donde se
declara esa función no pasa a formar parte de su contrato. Las llamadas utilizan
el proveedor activo en el sitio de la llamada.

## Cómo elegir entre ambos {#choosing-between-the-two}

| Usa `@injectable` estático | Usa `provide`/`using` dinámico |
|----------------------------|--------------------------------|
| *Singletons* / *backends* bien conocidos | Por solicitud o seleccionados en tiempo de ejecución |
| Se requiere costo nulo | Enlace tardío flexible aceptable |
| Protocolos con una única instancia sensata | Protocolos con múltiples instancias viables |

Puedes combinarlos. Un contexto `Database` puede proveerse dinámicamente
por solicitud; un contexto `Metrics` puede ser un *singleton* en tiempo de
compilación.

## Sintaxis de la cláusula de contexto {#context-clause-syntax}

```verum
fn f_req() using [A, B, C] { /* ... */ }           // contextos requeridos
fn f_neg() using [A, !Network] { /* ... */ }       // A requerido, Network prohibido
fn f_cfg() using [A if cfg.debug] { /* ... */ }    // condicional
fn f_tr()  using [A.readonly()] { /* ... */ }      // capacidad transformada
fn f_als() using [A as primary] { /* ... */ }      // con alias
fn f_nam() using [db: Database] { /* ... */ }      // nombrado (enlace a identificador)
```

La gramática completa permite cinco clases de elementos en una lista de contextos:

```ebnf
extended_context_item = negative_context       (* !Context          *)
                      | conditional_context    (* Context if cond   *)
                      | transformed_context    (* Context.transform()*)
                      | named_context          (* name: Context  OR  Context as alias *)
                      | simple_context ;       (* Context           *)
```

### Contextos negativos {#negative-contexts}

`!Ctx` significa «esta función no puede usar `Ctx`, y tampoco nada de lo que
llame». Una función que declara `using [!Ctx]` y llama a otra cuya cláusula
`using` incluye `Ctx` viola el contrato, y el compilador lo indica así:

    Function 'caller' calls 'callee' which requires context 'Zlog',
    but 'Zlog' is excluded via `using [!Zlog]` in 'caller'

:::info{title="Qué hace el compilador con esto"}
Es un **error** y la compilación falla. `[context] unresolved_policy` en
`Verum.toml` (o el nombre heredado en minúsculas `verum.toml`) controla la
severidad:

| `unresolved_policy` | código de salida | diagnóstico | mensaje |
|---|---|---|---|
| ausente (predeterminado) | distinto de cero | error | mostrado |
| `"error"` | distinto de cero | error | mostrado |
| `"warn"` | 0 | advertencia | mostrado |
| `"allow"` | 0 | ninguno | silencioso |

La exclusión también debe nombrar un contexto real: `using [!Databse]` es
`error<E605>: undefined context`, no una operación nula silenciosa, de modo
que un error tipográfico no pueda interpretarse como una garantía.
:::

Los contextos negativos excluyen contextos en tiempo de ejecución declarados (como `Network` o `Database`); **no** sustituyen la pureza en tiempo de compilación. Marca las funciones sin efectos secundarios con `pure fn` (una propiedad computacional en tiempo de compilación) y usa grupos de contextos negativos para prohibir dependencias inyectadas en tiempo de ejecución específicas:

```verum
using NoExternalIO = [!Network, !Database];

pure fn sum(xs: &List<Int>) -> Int {
    xs.iter().copied().sum()
}

fn format_report(xs: &List<Int>) -> Text using NoExternalIO {
    f"total={sum(xs)}"
}
```

### Grupos de contextos {#context-groups}

```verum
using WebRequest = [Database, Logger, Cache, Metrics, Clock];

fn handle(req: Request) -> Response using [WebRequest] { /* ... */ }
```

Los grupos son simplemente listas con nombre. Se componen entre sí.

### Contextos transformados {#transformed-contexts}

Una entrada de `using` puede invocar métodos sobre el contexto, y el cuerpo
de la función ve entonces el RESULTADO de esas llamadas en lugar del contexto
tal como fue provisto:

```verum
context Store {
    fn read(key: Text) -> Maybe<Text>;
    fn write(key: Text, value: Text);
    fn readonly() -> Store;
}

fn analyse() using [Store.readonly()] { /* ... */ }
```

Cada segmento es un método ordinario sobre el contexto, y así es exactamente
como se reduce: el compilador obtiene el contexto provisto, invoca el método
nombrado sobre él e instala el resultado como contexto para el cuerpo. Los
segmentos se encadenan de izquierda a derecha:

```verum
fn audited() using [Store.readonly().traced()] { /* ... */ }
```

No existe una lista fija de nombres de transformación: puede usarse cualquier
método que el contexto declare. Lo que significa una transformación depende, por
tanto, del contexto que la declara: `readonly()` arriba devuelve un `Store` cuyo
`write` es una operación nula o un `panic`, y el lenguaje no hace cumplir esa
promesa por ti.

:::info{title="Los métodos de contexto se verifican en tiempo de compilación"}
Llamar a un método que el contexto no declara se rechaza en tiempo de
compilación con `error<E606>`:

```text
context Store { fn read(url: Text) -> Text; }
fn f(k: Text) -> Text using [Store] { Store.nonexistent(k) }
  -> error<E606>: context `Store` has no method `nonexistent`
```
:::

### Contextos nombrados y con alias {#named-and-aliased-contexts}

Un requisito escrito como `Database as db` o `db: Database` enlaza el nombre
local `db`. Las llamadas a través de ese nombre utilizan el proveedor registrado
para la declaración de contexto seleccionada.

Dos alias de una misma declaración apuntan a la misma ranura en tiempo de
ejecución. Para suministrar proveedores independientes de forma simultánea,
declara un contexto para cada rol. Un `provide` anidado para la misma
declaración reemplaza temporalmente a su proveedor y restaura el enlace exterior
al salir del ámbito.

### Contextos condicionales (indicadores de funcionalidad) {#conditional-contexts-feature-flags}

```verum
fn maybe_log(msg: &Text)
    using [Logger,
           Analytics if cfg.analytics_enabled,
           Metrics if cfg.metrics_enabled]
{
    Logger.info(msg);
    @cfg(feature = "analytics_enabled") { Analytics.track(msg); }
    @cfg(feature = "metrics_enabled")   { Metrics.increment("msgs"); }
}
```

Dentro de `using [...]`, `cfg.<flag>` es una condición en tiempo de compilación
respaldada por `[features]` en `Verum.toml`; dentro de los cuerpos de función,
usa `@cfg(feature = "...")` (consulta
[Atributos → Compilación condicional](/es/docs/language/attributes#conditional-compilation-cfg)).
Compilar con `--features analytics_enabled` habilita la capacidad condicional;
sin ella, el contexto no se requiere ni se emite.

La condición también puede ser:

- `identifier` — una constante en tiempo de compilación.
- `cfg.identifier` — una característica de compilación.
- `platform.linux`, `platform.windows`, etc. — plataforma de destino.
- `T: Bound` — una condición de restricción de tipo.
- Cualquier combinación booleana de las anteriores con `&&`, `||`, `!`, `(…)`.

## Propagación a través de fronteras asíncronas {#propagation-across-async-boundaries}

Las pilas de contextos son **locales a la tarea**. La concurrencia asíncrona y
estructurada las preserva:

- **`spawn`** clona la pila de contextos del padre.
- **`.await`** preserva la pila a través de la suspensión.
- **`for await`** en un generador preserva las pilas en cada entrega (`yield`).
- **`nursery`** hereda las pilas hacia las tareas hijas.
- **El canal `send`/`recv`** _no_ propaga — los canales son conductos de
  datos, no conductos de capacidades.

```verum
async fn handle(req: Request) using [Database, Logger] {
    nursery {
        spawn background_task();     // hereda Database + Logger
        primary_flow(req).await
    }
}
```

## Protocolos de contexto {#context-protocols}

Un `context protocol` es a la vez un protocolo (los tipos lo implementan) y un
contexto (las funciones lo solicitan). Este es el rol dual que permite que
`Logger` aparezca tanto en `implement Logger for Console {}` como en `using [Logger]`.

```verum
context protocol Clock {
    fn now(&self) -> Instant;
    fn elapsed(&self, since: Instant) -> Duration {
        self.now() - since
    }
}
```

La forma equivalente de definición de tipo es `context type Clock is protocol { ... };`.
Ambas formas preservan los mismos parámetros genéricos, tipos asociados,
restricciones y contratos de métodos de contexto. Un registro de contexto
simple no es un protocolo y no puede usarse como protocolo en una declaración
`implement`; a la inversa, un protocolo de restricción simple declarado sin
`context` no puede solicitarse en una cláusula `using [...]`. Los métodos de
protocolo de contexto también pueden enlazarse como valores de método además de
invocarse directamente.

Un `mount` renombrado conserva la identidad del protocolo seleccionado. Las
llamadas a través de su enlace `using` comprueban los tipos de argumentos y
resultado declarados, incluida cualquier capacidad adicional requerida por el
método. Importar un tipo no importa también los tipos o contextos usados por
sus campos; importa explícitamente cada nombre que utilices en tu propio código
fuente.

## Metacontextos: el espejo en tiempo de compilación {#meta-contexts-the-compile-time-mirror}

El sistema de contextos se extiende a la programación en tiempo de compilación:
las funciones `meta fn` declaran sus capacidades con la **misma sintaxis
`using [...]`** que las funciones en tiempo de ejecución, pero los contextos los
provee el compilador y se ejecutan en tiempo de compilación con costo nulo en
tiempo de ejecución.

```verum
// Contexto en tiempo de ejecución — proveedor explícito en el sitio de llamada
fn handle(req: Request) -> Response
    using [Database, Logger, Clock] { /* ... */ }

// Metacontexto — el proveedor es el compilador, implícito
meta fn derive_eq<T>() -> TokenStream
    using [TypeInfo, AstAccess, CompileDiag] { /* ... */ }
```

Catorce contextos específicos de metaprogramación vienen integrados en el
lenguaje: `BuildAssets`, `TypeInfo`, `AstAccess`, `CompileDiag`, `MetaRuntime`,
`MacroState`, `CodeSearch`, `ProjectInfo`, `SourceMap`, `Schema`, `DepGraph`,
`MetaBench`, `StageInfo`, `Hygiene`. Grupos compuestos como
`MetaCore = [TypeInfo, AstAccess, CompileDiag, Hygiene]` reflejan el patrón
`using WebRequest = [...]` para contextos de tiempo de ejecución. Consulta
**[stdlib → meta](/es/docs/stdlib/meta)** para conocer toda la superficie de la API.

## Dónde se borran los contextos {#where-contexts-are-erased}

Los contextos provistos estáticamente (mediante `@injectable` con resolución en
tiempo de compilación, o `provide` en un grafo de llamadas monomórfico) se
**borran por completo**: el código generado llama directamente a la función concreta.

Los contextos provistos dinámicamente cuestan una carga de puntero desde el
almacenamiento local a la tarea por cada acceso (~5–30 ns).

## Qué *no* son los contextos: una alternativa deliberada a los efectos algebraicos {#what-contexts-are-not-a-deliberate-alternative-to-algebraic-effects}

El sistema de contextos de Verum es **inyección de dependencias basada en
capacidades**, no un sistema de efectos algebraicos. La distinción es una
decisión de diseño consciente y vale la pena desglosarla porque ambos mecanismos
suelen confundirse.

### La tradición de los sistemas de efectos {#the-effect-system-tradition}

En lenguajes como **Koka**, **Effekt**, **Eff**, **Frank** y **OCaml 5**, toda
interacción con el mundo exterior (registro de trazas, E/S, no determinismo,
estado mutable, excepciones) se modela como una *operación de efecto* que un
*manejador* circundante interpreta. Los manejadores pueden reanudar la computación
suspendida con un valor, abortarla, ejecutarla múltiples veces (dando soporte a
búsqueda no determinista) o componerse con otros manejadores para apilar
interpretaciones. Esto subsume la inyección de dependencias, el manejo de
excepciones, las corrutinas, los generadores, el estado transaccional y la
programación lógica en un único mecanismo elegante.

```koka
// Koka — Logger como efecto algebraico
effect log { fun info(msg: string): () }

fun greet(name: string): log () {
  info("greeting " ++ name)   // ¡esto podría suspenderse!
}

fun main() {
  with handler {
    fun info(msg) { println(msg); resume(()) }   // el manejador decide qué hacer
  }
  greet("world")
}
```

### Por qué Verum no hace esto {#why-verum-does-not-do-this}

Las operaciones de efecto no son llamadas a funciones ordinarias. En principio,
una operación puede capturar su propia continuación, por lo que cada sitio de
llamada debe compilarse como si pudiera ocurrir un cambio de pila. La
transformación de paso de evidencia de Koka, el estilo de paso de capacidades
de Effekt y el entorno de ejecución basado en fibras de OCaml 5 reducen este
costo, pero el precio de la maquinaria completa de efectos lo pagan incluso
aquellas operaciones que nunca llegan a reanudar.

La observación empírica que guio el diseño de Verum es que, en el código real,
**la abrumadora mayoría de las operaciones «con efectos» son simple inyección
de dependencias.** «Dame un `Logger`.» «Dame una `Database`.» «Dame un `Clock`.»
Esas llamadas no quieren capturar su continuación. Quieren un despacho por
*vtable* y una forma de ser simuladas en pruebas.

### El compromiso que adopta Verum {#the-tradeoff-verum-makes}

El sistema de contextos de Verum resuelve ese caso común con un mecanismo que
todo programador de sistemas ya comprende:

| Dimensión                  | Efectos algebraicos (Koka, Effekt, OCaml 5)          | Contextos de Verum (`using [...]`)                   |
|----------------------------|------------------------------------------------------|------------------------------------------------------|
| **Potencia**               | Los manejadores pueden `resume`, `abort`, múltiples veces | Despacho virtual simple; sin reanudación        |
| **Compilación**            | Paso de evidencia / CPS / cambio de pila de fibras   | Despacho por *vtable* sobre almacenamiento local a la tarea |
| **Costo por llamada**      | Decenas de nanosegundos incluso para ops triviales   | ~5–30 ns dinámico, cero cuando se monomorfiza        |
| **Modelo de costos**       | Toda operación con efecto puede suspenderse          | Costo de llamada a función, independiente del número de ops |
| **Pruebas**                | Intercambiar el manejador                            | Intercambiar el proveedor (`provide X = mock`)       |
| **Interacción con async**  | Los efectos subsumen `async`                         | `async` ortogonal a los contextos, se componen limpio |
| **Modelo mental**          | Aprender álgebra de manejadores / mónadas libres     | «Es DI con sintaxis a nivel del lenguaje»            |

Para el **5 % de los casos** en los que la reinterpretación *es* el objetivo
—búsqueda no determinista, programación probabilística, analizadores con
retroceso (*backtracking*), búsqueda de pruebas—, Verum ofrece metaprogramación,
combinadores de tácticas y continuaciones explícitas (`async`/`await`,
generadores de estilo corrutina). Ninguno de ellos impone un costo en tiempo de
ejecución a cada función del programa.

### Qué significa esto en la práctica {#what-this-means-in-practice}

- **Una llamada a `Logger.info` es un despacho por *vtable***, no un punto de suspensión.
- **Los proveedores de contexto se componen mediante ámbito léxico**, no mediante
  manejadores apilados.
- **Agregar un contexto a la firma de una función no cambia su ABI** más allá
  de añadir un requisito de capacidad; la ruta del código generado tiene la
  misma forma.
- **La DI en tiempo de compilación y en tiempo de ejecución comparten una misma
  superficie** — `using [...]` para ambas. Los sistemas de efectos no unifican
  de esta forma la metaprogramación en tiempo de compilación con la DI en
  tiempo de ejecución.

Si vienes de Koka o OCaml 5, el ajuste mental es este: **los contextos de Verum
hacen menos por diseño.** Pierdes `resume`. Ganas un modelo de costos que se
mantiene plano a medida que crece tu programa, la capacidad de pasar una pila
de contextos a un `spawn` y que funcione sin más, y toda el álgebra de la
inyección de dependencias sin nada de la ceremonia de *frameworks* que deben
superponer los lenguajes sin un mecanismo de DI a nivel del lenguaje.

## Gramática {#grammar}

De la [referencia de gramática](/es/docs/reference/grammar-ebnf):

```ebnf
context_clause   = 'using' , context_spec ;
context_spec     = single_context_spec | extended_context_list ;
single_context_spec
                 = [ '!' ] , context_path , [ context_alias ] , [ context_condition ] ;
extended_context_list
                 = '[' , extended_context_item , { ',' , extended_context_item } , ']' ;

extended_context_item = negative_context
                      | conditional_context
                      | transformed_context
                      | named_context
                      | simple_context ;

context_group_def = 'using' , identifier , '=' , context_list_def , ';' ;
provide_stmt    = 'provide' , ( provide_layer | provide_single | provide_multi ) ;
```

## Ejemplo resuelto — cableado de un servicio web {#worked-example-wiring-a-web-service}

Un punto de entrada de nivel superior típico organiza cada contexto una sola vez.
Este es un boceto estructural, no un programa independiente: `ConsoleLogger`,
`PrometheusMetrics`, `HttpServer`, `Request`/`Response` y `ok_response` los
suministra la aplicación — `core` incluye `PgConfig`, `PgAdapter`, `LogLevel`
y `SystemClock` (mediante
`core.database.sqlite.native.l0_vfs.clock.system_clock()`).

```verum
context Database {
    fn find_user(auth: Auth) -> Result<User, AppError>;
}

async fn main() -> Result<(), HttpError> {
    let pg_config = PgConfig.new("localhost", 5432, "app", "", "app");
    provide Logger   = ConsoleLogger.new(LogLevel.Info),
            Clock    = system_clock(),
            Database = PgAdapter.connect(&pg_config)?,
            Metrics  = PrometheusMetrics.new()
    {
        let mut server = HttpServer.bind(&":8080").await?;
        server.serve(|req| handle(req)).await?;
    }
    Result.Ok(())
}

async fn handle(req: Request) -> Result<Response, AppError>
    using [Database, Logger, Clock, Metrics]
{
    let now = Clock.now();
    Logger.info(&f"req {req.path} at {now}");
    Metrics.increment("requests.total");
    Result.Ok(ok_response(&Database.find_user(req.auth)?))
}
```

La forma multi-`provide` toma enlaces separados por comas y un bloque
OBLIGATORIO: los enlaces están en ámbito para el bloque y nada más. Un único
enlace puede usar `provide X = v;` para extenderse hasta el final del ámbito
circundante, o `provide X = v { ... }`.

La función `handle` declara todas las capacidades que necesita en su firma.
Invocar una operación de contexto o una función que requiere contexto sin
declarar la capacidad necesaria (o suministrarla mediante `provide`) se rechaza
con `error<E613>: context 'Database' used but not declared in function signature`.

La obligación se propaga. Llamar a `handle(req)` desde una función que no
declara contextos se rechaza:

```verum
fn caller() { handle(req); }
// error<E613>: context `Database` used but not declared in
//              function signature
```

Declarar un contexto *distinto* tampoco la satisface: la comprobación compara
nombres, no la mera presencia de una cláusula `using`. Así, un requisito no
puede perderse envolviendo la llamada en una función, que es lo que debe
significar «sin estado oculto» para que tenga valor.

Las pruebas intercambian un doble (*mock*):

```verum
@test
async fn test_handler() {
    // Varios contextos a la vez: enlaces separados por comas, UN bloque.
    // `in` acota un ÚNICO enlace y no se encadena.
    provide Database = MockDatabase.new(),
            Logger   = NullLogger.new(),
            Clock    = FakeClock.at(epoch()),
            Metrics  = NullMetrics.new() {
        let req = Request.get("/users/42");
        let resp = handle(req).await.unwrap();
        assert_eq(resp.status.code(), 200);
    }
}
```

:::note{title="Cuál de esos cuatro viene incluido y cuáles escribes tú"}
`core/` incluye los contextos estándar de tiempo de ejecución —`Logger`,
`Clock`, `Database`, `Metrics` y otros cinco en `core/context/standard.vr`, más
`Random` en `core/context/random.vr` (junto con otros 24 contextos de dominio y
meta en el resto de `core/`)— y uno de los dobles de prueba anteriores:
`NullLogger` (`core/base/log.vr`). Los otros tres te corresponde definirlos
contra el esquema de tu aplicación:

```verum
// Los tres que el ejemplo intercambia los declara la prueba, no core.
type MockDatabase is {};
type FakeClock is { at: Instant };
type NullMetrics is {};
```
:::

Sin *framework* de *mocking*. Sin contenedor de DI. Los contextos son
interfaces de capacidad declaradas (no tipos de valor ordinarios); `provide`
enlaza una implementación concreta para un ámbito léxico y el compilador
verifica el resto.

Compilación completa en [tutorial de servicio HTTP](/es/docs/tutorials/http-service).

## Véase también {#see-also}

- **[Stdlib → context](/es/docs/stdlib/context)** — los tipos `Provider`,
  `Scope` y `ContextError`.
- **[Asincronía y concurrencia](/es/docs/language/async-concurrency)** —
  cómo fluyen los contextos entre tareas.
- **[Arquitectura → entorno de ejecución (θ+)](/es/docs/architecture/execution-environment)**
  — cómo interactúa el contexto con memoria / recuperación / concurrencia.
- **[Arquitectura → niveles de ejecución](/es/docs/architecture/runtime-tiers)**
  — cómo implementa el entorno de ejecución el almacenamiento local a la tarea.
- **[Tutorial de servicio HTTP](/es/docs/tutorials/http-service)** —
  inyección de contextos de extremo a extremo y pruebas con dobles (*mocks*) en un servicio HTTP.
- **[Recetario → estado compartido](/es/docs/cookbook/shared-state)** — cuándo
  un contexto envuelto en `Mutex` es la forma adecuada.
