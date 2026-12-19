---
sidebar_position: 4
title: Citas, empalme e higiene
description: "El lenguaje de plantillas `quote { ... }`, las formas de empalme y el modelo de higiene basado en marcas."
locale: "es"
canonicalId: "language/meta/quote-and-hygiene"
canonicalSha256: "d7a5786e9ba9bb75"
slug: "/es/docs/language/meta/quote-and-hygiene"
---

# `quote { ... }`, empalme e higiene {#quote-splicing-and-hygiene}

Lo más importante que hace una función `meta` es producir código. Verum
expone dos mecanismos para construir código en tiempo de compilación: el
constructor imperativo `TokenStream` (documentado en la página
[API de flujo de tokens](./token-api)) y la plantilla declarativa
`quote { ... }`, que es la forma que usarán casi todos los cuerpos de macros.

Esta página explica la forma `quote`, los operadores de empalme (`splice`) y
el **modelo de higiene** que evita el error clásico de «la macro introdujo
una variable que oculta la mía».

## `quote { ... }` — una expresión con valor de AST {#quote-an-ast-valued-expression}

`quote { tokens }` es una expresión cuyo valor es un `TokenStream` —una
secuencia de tokens que el compilador empalmará de vuelta en el programa en
tiempo de expansión de macros. Los tokens dentro de una cita **no se comprueban
en tipos** respecto a la función `meta` circundante; se comprueban una sola
vez, en el sitio de expansión, después del empalme.

```verum
meta fn simple() -> TokenStream {
    quote {
        print("hello");
        let x = 42;
        x + 1
    }
}
```

El resultado de `simple()` es un `TokenStream`. Cuando se empalma en el
programa, el analizador sintáctico ve esas tres sentencias y las comprueba en
tipos frente al contexto del sitio de empalme.

### Citas multitoken {#multi-token-quotes}

Una cita puede contener cualquier forma que la gramática permita en la
posición destino:

- **Cita de expresión**: `quote { x + 1 }`
- **Cita de sentencia**: `quote { let y = f(); }`
- **Cita de ítem**: `quote { pub fn g(x: Int) -> Int { x * 2 } }`
- **Cita de bloque**: `quote { { let a = 1; a + 1 } }`

El compilador verifica en el momento del empalme que el sitio de empalme sea
compatible con la forma; las discordancias emiten **E0410 unexpected token
in splice** con un puntero de vuelta al `quote { ... }` que los produjo.

## Formas de empalme {#splice-forms}

Una cita solo es útil si puede referenciar su entorno. Verum ofrece cinco
formas de empalme, cada una con semántica distinta.

### `${expr}` — empalme de valor en AST {#expr-value-into-ast-splice}

Evalúa `expr` en tiempo `meta` y empalma su valor dentro de la cita
circundante. El valor empalmado debe ser algo que el compilador pueda volver
a convertir en tokens: un `TokenStream`, un literal, un `Ident` o cualquier
tipo para el que exista una implementación de `Quotable` en el ámbito.

```verum
meta fn answer() -> TokenStream {
    let n: Int = 42;
    quote { let result = ${n}; }          // empalma el literal `42`
}
```

Una expresión, tipo, ítem o patrón proporcionado por el compilador puede emitir
sus tokens mediante `ToTokens`. La entrada conserva su orden de tokens original
y sus posiciones en el código fuente. Un nodo transformado emite su sintaxis
actual. Use `core.meta.contexts.Type` para un parámetro de sintaxis de tipo.
`Type` sin calificar denota un universo.

```verum
mount core.meta.contexts.{AstAccess, MetaExpr, ToTokens};
mount core.meta.token.TokenStream;

public meta fn expression(node: &MetaExpr) -> TokenStream using AstAccess {
    node.to_tokens()
}
```

### `$var` — abreviatura de `${var}` en identificadores {#var-shorthand-for-var-on-identifiers}

Una forma de conveniencia. Estas dos líneas son equivalentes:

```verum
fn both_spellings(name: Text) {
    let a = quote { let $name = 0; };
    let b = quote { let ${name} = 0; };
}
```

La forma `$var` requiere que el nombre de `var` pueda analizarse como un
identificador en la posición destino. Para cualquier otra cosa (expresiones,
rutas, expresiones de tipo), use `${...}`.

### `$[ for ... ]` — iteración {#for-iteration}

Produce una secuencia de tokens mediante iteración. El cuerpo de la
comprensión es en sí mismo una forma similar a `quote` que puede contener
empalmes adicionales.

```verum
meta fn derive_get<T>() -> TokenStream using [TypeInfo] {
    let fields = TypeInfo.fields_of<T>();
    let type_name = TypeInfo.name_of<T>();
    quote {
        implement ${type_name} {
            $[for f in fields.iter() {
                pub fn ${Ident.from(&f"get_{f.name}")}(&self) -> ${f.ty} {
                    self.${f.name}.clone()
                }
            }]
        }
    }
}
```

Puede emitir separadores con `$[ for ..., sep = "," ]` cuando necesite una
lista separada por comas (como en listas de argumentos).

### Emisión condicional {#conditional-emission}

El cuerpo de una cita no tiene una forma dedicada `$[if ...]`. Para emitir
tokens condicionalmente, construya la cita en tiempo `meta`:

```verum
let emit_trace = debug_mode;
let trace = if emit_trace {
    quote { CompileDiag.emit_note(&"generated fn foo", Span.current()); }
} else {
    TokenStream.empty()
};
quote {
    fn foo() {
        let x = 1;
        ${trace}
        x
    }
}
```

El condicional vive en Verum, no en la gramática de empalme, lo que mantiene
las formas superficiales pequeñas y componibles.

### `$$var` — empalme sin procesar (escape multietapa) {#var-raw-splice-multi-stage-escape}

En una cita multietapa (`quote(2) { ... }`, `quote(3) { ... }`), las
referencias desde una etapa exterior deben escribirse con `$$` para cruzar una
frontera de etapa, `$$$` para cruzar dos, y así sucesivamente. Este es el
único lugar donde aparece el doble dólar. Véase la página
[Citación multietapa](./staging) para saber cuándo es necesario.

## Construcción de flujos de tokens {#building-token-streams}

`core.meta.quote.QuoteBuilder` construye flujos de tokens programáticamente.
Use `ident` para nombres y `keyword` para una grafía de código fuente
representada por `core.meta.token.Keyword`. Las grafías distinguen mayúsculas
y minúsculas. Por ejemplo, `"fn"`, `"Some"` y `"mount"` producen tres tokens
de palabra clave distintos. `Keyword.from_name(&name)` devuelve `Maybe.None`
para una grafía no reconocida. Pasarla directamente a `QuoteBuilder.keyword`
provoca un pánico.

`new_spanned(span)` y `with_span(span)` establecen el intervalo (`Span`) para
las hojas y delimitadores de grupo recién emitidos. `splice(stream)` conserva
los árboles suministrados y sus intervalos originales. `operator("->")` emite
dos tokens de puntuación con espaciado `Joint` en el primero y `Alone` en el
segundo.

```verum
fn declaration() -> TokenStream {
    let body = QuoteBuilder.new().let_binding("copy", TokenStream.ident("input")).build();
    QuoteBuilder.new().function("read", TokenStream.ident("input"), TokenStream.ident("Int"), body).build()
}
```

`core.meta.quote.join_with(streams, separator)` inserta una copia del
separador entre flujos vecinos y preserva los límites de sus grupos. Con una
entrada vacía devuelve un flujo vacío. Un singleton conserva sus tokens
originales.

En tiempo de compilación, `QuoteBuilder.interpolate` convierte un
`T: ToTokens` mediante `to_tokens` y empalma el flujo resultante.
`QuoteBuilder.join` toma una `List<T>` con la misma cota y emite el texto del
separador como puntuación entre elementos. Ambos métodos requieren el
contexto `AstAccess`.

## El modelo de higiene {#the-hygiene-model}

El problema que resuelven las macros —«reemplazar este patrón fuente por esa
expansión»— conlleva un riesgo conocido: la expansión puede introducir nombres
que colisionen accidentalmente con los nombres que esperaba el invocador. El
modelo de higiene de Verum elimina esto rastreando un **contexto de
expansión** (un conjunto de *marcas*) en cada identificador.

### Marcas {#marks}

Una marca es un token opaco generado por el compilador cada vez que se entra
en un bloque `quote`. Cada identificador introducido dentro de una cita queda
sellado con la marca actual. Dos identificadores se consideran la misma
vinculación solo si comparten un conjunto compatible de marcas.

```verum
meta fn opaque_bind() -> TokenStream {
    quote {
        let y = 200;
        y
    }
}

fn caller() {
    let y = 100;
    let result = @opaque_bind();    // la `y` de la expansión no es la `y` del invocador
    // result es 200; la `y` del invocador sigue siendo 100
}
```

La `y` de la expansión y la `y` del invocador tienen conjuntos de marcas
distintos, por lo que el compilador las trata como vinculaciones diferentes
aunque compartan nombre.

### Los identificadores empalmados conservan las marcas del invocador {#spliced-identifiers-keep-caller-marks}

Cuando empalma un identificador en una cita mediante `${expr}`, el
identificador lleva las marcas de *donde fue creado*, no de *donde se
empalma*:

```verum
meta fn assign_to(name: Ident, val: Int) -> TokenStream {
    quote {
        let $name = ${val};   // $name lleva las marcas del invocador
    }
}

fn caller() {
    let counter = 0;
    @assign_to(counter, 99);
    // caller.counter ahora es 99: el `counter` empalmado
    // se resuelve a la vinculación del invocador, como se esperaba.
}
```

Esta es la propiedad que hace componibles a las macros: el autor de una macro
puede recibir un identificador del invocador, integrarlo en una cita y el
identificador seguirá refiriéndose a la vinculación del invocador en el sitio
de empalme.

### Captura explícita — las válvulas de escape {#explicit-capture-the-escape-hatches}

El comportamiento opaco predeterminado atrapa toda la clase de errores por
captura accidental. Cuando *desee* que una macro vea la vinculación del
invocador —el caso de una macro verdaderamente similar a código en línea—,
pase el identificador como parámetro y empálmelo con `${name}` o `$name`. El
empalme conserva las marcas del invocador, de modo que el identificador se
resuelve a la vinculación del invocador aunque el cuerpo de la cita nunca lo
haya declarado.

Cuando un identificador dentro de una cita no fue ni introducido allí ni
empalmado desde fuera, el compilador lanza una **violación de higiene**
(clasificada como `MacroError`) con ambos intervalos:

- Intervalo primario: el identificador infractor dentro de la cita.
- Intervalo secundario: la vinculación más cercana en el ámbito del invocador
  a la que se habría resuelto el identificador de otro modo.

La línea de ayuda del diagnóstico sugiere siempre la solución segura: recibir
el identificador como parámetro o usar `Hygiene.gensym` para crear una
vinculación nueva.

### `Hygiene.gensym` {#hygiene-gensym}

Cuando necesite un identificador nuevo —un contador de bucle, una variable
temporal para un préstamo— use `Hygiene.gensym`:

```verum
meta fn with_lock(body: BlockAst) -> TokenStream using [Hygiene] {
    let g = Hygiene.gensym("_lock_guard");
    quote {
        let $g = self.lock.acquire();
        let _result = ${body};
        drop($g);
        _result
    }
}
```

`gensym("foo")` produce un identificador que se representa como `foo_{N}`
para un `N` nuevo y lleva una marca recién creada. Se garantiza que no
colisionará con nada que haya escrito el invocador ni con ningún otro
`gensym` de la misma o cualquier otra macro.

### `Hygiene.call_site()` y `def_site()` {#hygiene-callsite-and-defsite}

Dos intervalos se necesitan con frecuencia en los diagnósticos:

- `Hygiene.call_site()` — el intervalo donde se invocó la macro.
- `Hygiene.def_site()` — el intervalo donde se definió la macro.

Use `call_site()` para errores atribuibles al invocador («su tipo no tiene un
campo `name`») y `def_site()` para errores atribuibles a la macro («interno:
AST mal formado pasado a my_helper»).

## Depuración de citas {#quote-debugging}

Pasar `--show-expansions` a `verum build` (o `verum check`) vuelca el código
fuente posterior a la expansión para cada macro de la compilación,
preservando los intervalos y las marcas de higiene para que pueda ver
exactamente qué identificador lleva qué contexto. El LSP muestra la misma
salida de expansión en línea al situar el cursor sobre una invocación de
macro.

Cuando una cuestión de higiene sea sutil, emita un diagnóstico estructurado
desde dentro de la propia macro mediante `CompileDiag.emit_note(...)`: la nota
participa en la canalización estándar de diagnósticos y su intervalo fuente
lleva el contexto de higiene que asignó el compilador.

### Traza programática de expansión {#programmatic-expansion-trace}

Para herramientas que controlan el expansor directamente (inspectores de
macros del lado del LSP, arneses de expansión personalizados, pruebas de
integración), el expansor registra una traza en orden de cada evento de
vinculación cuando se activa mediante `ExpansionConfig.debug_bindings = true`.
El valor predeterminado es `false`, lo que mantiene la ruta crítica de
generación de código en producción con cero asignaciones.

Se registran seis puntos de control cronológicamente:

| Tipo de evento | Cuándo |
|----------------|--------|
| `EnterQuote` | `enter_quote` incrementó la profundidad de anidamiento. |
| `ExitQuote` | `exit_quote` redujo la profundidad de anidamiento. |
| `Binding(BindingKind)` | Se registró una vinculación mediante `process_binding`. La variante porta `Variable` / `Parameter` / `Function` / `Type` / `Macro` / `Pattern` / `Label`, de modo que los consumidores distinguen un `let` de un parámetro o de una función/tipo/macro/patrón/etiqueta. |
| `Reference` | Se procesó una referencia a un identificador mediante `process_reference`. |
| `Splice` | Un empalme (`$name`) se resolvió en una búsqueda de vinculación. |
| `Lift` | Se procesó un `lift(expr)` (hubiera o no un evaluador configurado). |

Cada evento incluye `kind`, `name` (vacío para entrada/salida de cita),
`span` y `depth` (posterior a la actualización para `EnterQuote`, anterior a
la actualización para `ExitQuote`). Dos métodos de acceso exponen la traza:

- `debug_bindings_log() -> &List<DebugBindingEvent>` — toma prestada la
  traza registrada sin consumirla.
- `take_debug_bindings_log() -> List<DebugBindingEvent>` — vacía el búfer (sin
  clonación), adecuado para consumidores de flujo que deseen vaciar eventos
  entre pasadas.

En concreto, una herramienta consumidora construye un `ExpansionConfig` con
`debug_bindings = true`, se lo pasa a un `QuoteExpander` nuevo, recorre su
propio AST a través del ciclo de vida `enter_quote` / `process_binding` /
`process_reference` / `exit_quote` del expansor y lee de vuelta la traza
resultante mediante `debug_bindings_log()`. Cada evento registrado contiene
el tipo de vinculación, el nombre vinculado, su intervalo fuente y la
profundidad de cita en la que se observó.

Cuando `debug_bindings = false`, el registro se cortocircuita antes de
cualquier asignación: los invocadores de producción no pagan ningún coste.

## Ejemplo práctico — una derivación de getter/setter con higiene {#worked-example-a-getter-setter-derive-with-hygiene}

```verum
@proc_macro_derive(Accessors)
pub meta fn derive_accessors<T>() -> TokenStream
    using [TypeInfo, AstAccess, Hygiene]
{
    let name = TypeInfo.name_of<T>();
    let fields = TypeInfo.fields_of<T>();

    quote {
        implement ${name} {
            $[for f in fields.iter() {
                pub fn ${Ident.from(&f"get_{f.name}")}(&self) -> &${f.ty} {
                    &self.${f.name}
                }

                pub fn ${Ident.from(&f"set_{f.name}")}(&mut self, value: ${f.ty}) {
                    self.${f.name} = value;
                }
            }]
        }
    }
}
```

Cada identificador generado (`get_*`, `set_*`, el parámetro `value`, la
referencia `self`) lleva el contexto de higiene de la macro. Un invocador
que defina un campo llamado `self` o `value` no se ve afectado; los getters y
setters ven *sus propias* vinculaciones, no las del invocador.

## Véase también {#see-also}

- **[Modelo de compilación](./compilation-model)** — cuándo se ejecuta la
  expansión de citas.
- **[Tipos de macros](./macro-kinds)** — cómo se usan las citas en cada
  forma de macro.
- **[Citación multietapa](./staging)** — citas en múltiples etapas, escapes
  `$$`.
- **[API de flujo de tokens](./token-api)** — la cara imperativa de la
  construcción de código.
- **[Diagnósticos](./error-codes)** — la forma de los errores de higiene y
  cómo leerlos.
