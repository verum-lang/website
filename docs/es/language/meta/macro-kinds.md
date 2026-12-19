---
sidebar_position: 3
title: Los cuatro tipos de macros
description: "Macros de derivación, de atributo, de tipo función y declarativas: cuándo usar cada una, qué aspecto tienen y cómo las maneja el compilador."
locale: "es"
canonicalId: "language/meta/macro-kinds"
canonicalSha256: "88e2273036511d43"
slug: "/es/docs/language/meta/macro-kinds"
---

# Los cuatro tipos de macros {#the-four-macro-kinds}

Verum ofrece cuatro formas superficiales para las macros. Se diferencian en
dónde aparecen sintácticamente, qué entradas reciben y qué forma de salida se
espera que produzcan. En última instancia, las cuatro son `meta fn` —funciones
puras en tiempo de compilación que operan sobre árboles de tokens—, pero el
compilador trata cada forma de manera distinta para mantener limpia la sintaxis
superficial.

| Tipo                 | Sintaxis                           | Entrada                         | Salida típica                     |
|----------------------|------------------------------------|---------------------------------|-----------------------------------|
| **Derivación**       | `@derive(Protocol)` en un tipo     | El AST de declaración del tipo  | Uno o más bloques `implement`     |
| **Atributo**         | `@name(args)` en cualquier ítem    | AST del ítem + argumentos       | Ítem(s) transformado(s)           |
| **Tipo función**     | `@name(…)` en posición de expr/sent| Árbol de tokens arbitrario      | Una expresión o bloque            |
| **Declarativa**      | Patrones estilo `macro_rules`      | Tokens emparejados por patrón   | Tokens sustituidos por patrón     |

El resto de esta página trata cada una por turno.

## Macros de derivación {#derive-macros}

Una derivación integrada lee una declaración de tipo y genera
implementaciones de protocolos. `Clone`, `PartialEq`, `Eq` y `Hash` utilizan
los campos almacenados de registros y variantes de suma. El compilador del
proyecto también genera ordenación y valores predeterminados para registros no
vacíos. Véase [implementaciones de protocolos derivadas](./derives).

Una `meta fn` define una función en tiempo de compilación. El registro de
derivaciones definidas por el usuario no está disponible. Una solicitud
`@derive` no admitida en el código fuente del proyecto produce `W0507`.

## Macros de atributo {#attribute-macros}

Una macro de atributo se adjunta a una declaración y la transforma. La entrada
es el AST del ítem anotado; la salida reemplaza al ítem. Esta es la forma más
flexible y la que corre mayor riesgo de abuso: use macros de atributo cuando
las macros de derivación sean demasiado restrictivas pero las macros de tipo
función ocultarían demasiado la estructura del ítem.

### Forma {#shape}

```verum
@proc_macro_attribute(traced)
pub meta fn traced_fn(f: FnAst) -> TokenStream
    using [AstAccess, Hygiene, CompileDiag]
{
    // f.name es un Ident, f.params es List<Param>, f.body es BlockAst, etc.
    let span_var = Hygiene.gensym("_tracer_span");
    quote {
        fn ${f.name}(${f.params}) -> ${f.return_type} using ${f.contexts} {
            let ${span_var} = Tracer.start_span(${lift(f.name.to_text())});
            let _result = ${f.body};
            Tracer.end_span(${span_var});
            _result
        }
    }
}
```

### Uso {#usage}

```verum
@traced
fn compute(x: Int) -> Int using [Tracer] {
    x * x + 1
}
```

### Composición {#composition}

Los atributos se componen de arriba hacia abajo. Si escribe

```verum
@traced
@verify(formal)
@traced
pure fn add(x: Int, y: Int) -> Int { x + y }
```

el expansor ejecuta `@derive`, luego `@verify(formal)`, luego `@traced`. El
autor de la macro puede consultar el orden de invocación actual mediante
`AstAccess.attribute_chain()` y decidir si preprocesar o posprocesar.

### Mutación frente a envoltura {#mutating-vs-wrapping}

Las macros de atributo suelen presentarse en dos variantes convencionales:

- **Envoltura** (`@traced` más arriba): toma la función original y emite una
  función nueva que la invoca.
- **Mutación** (estilo `@derive`): examina la estructura, sintetiza ítems
  adicionales y deja el original en su lugar.

Ambas son expresables. La convención es preferir la envoltura cuando el
atributo añade comportamiento y la mutación cuando añade implementaciones de
protocolos.

## Macros de tipo función {#function-like-macros}

Las macros de tipo función aparecen en posición de expresión o sentencia y
consumen árboles de tokens arbitrarios. Son la herramienta indicada cuando
desea un DSL, un generador de código en línea o una sintaxis concisa para un
patrón que el compilador no incluye de serie.

### Forma {#shape-1}

```verum
@proc_macro(sql_query)
pub meta fn sql_query(tokens: TokenStream) -> TokenStream
    using [AstAccess, CompileDiag]
{
    // `TokenStream` no tiene `as_text_literal`: sus miembros son
    // `TokenTree`, y se llega a un literal de cadena recorriendo uno:
    // `first()` -> `as_token()` -> `Literal.String`. Véase
    // [token-api](/docs/language/meta/token-api) para ver el recorrido completo.
    let query_text = text_literal_of(&tokens)?;
    let parsed = match sql.parse(&query_text) {
        Result.Ok(p) => p,
        Result.Err(e) => {
            CompileDiag.emit_error(&f"sql: {e.message}", e.span);
            return TokenStream.empty();
        }
    };
    quote {
        Database.execute(${lift(query_text)}, ${lift(parsed.param_names())})
    }
}
```

### Uso {#usage-1}

```verum
let rows = @sql_query("SELECT * FROM users WHERE id = :id");
```

Las formas con delimitadores `@name[…]` y `@name{…}` existen para los DSL
que prefieren corchetes (estilo arreglo) o llaves (estilo bloque):

```verum
let m = @matrix[
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1]
];

```

`@matrix` representa aquí cualquier DSL de ese tipo, más que una macro
incluida: no hay registrado ningún nombre con esa forma, por lo que escribirlo
produce `warning<E0410>: unknown meta-function` y la expresión toma el tipo
`Unit`. Los corchetes son el punto central del bloque.

Una invocación delimitada por llaves se analiza sintácticamente como una
EXPRESIÓN, no como un árbol de tokens sin procesar, por lo que un DSL cuyo
contenido no sea Verum —como HTML— no pasa hoy por el analizador.
`quote { <div> }` sí lo hace porque `quote` toma un árbol de tokens;
`@html_block{ <div> }` da «standalone comparison operator is not a valid
expression». La forma prevista para una macro DSL es:

```text
let dsl = @html_block{
    <div class="card">
      <h2>{title}</h2>
    </div>
};
```

Las tres formas tienen exactamente la misma semántica; solo difieren en qué
delimitador de cierre espera el analizador sintáctico.

### Posición de expresión frente a posición de ítem {#expression-vs-item-position}

Una macro de tipo función puede aparecer:

- En posición de **expresión**: la salida debe analizarse como una expresión.
- En posición de **sentencia**: la salida puede analizarse como una sentencia
  o un bloque.
- En posición de **ítem**: la salida puede contener una o más declaraciones.

El compilador elige la forma esperada a partir del contexto sintáctico e
informa de un diagnóstico si la expansión no coincide.

## Macros declarativas (basadas en patrones) {#declarative-macros-pattern-based}

Una macro declarativa es reescritura pura dirigida por sintaxis, sin
necesidad de un cuerpo de función `meta`. Es la respuesta de Verum a
`macro_rules!` de Rust o `syntax-rules` de Scheme.

### Forma {#shape-2}

```text
@declarative
pub macro vec3 {
    ( $x:expr , $y:expr , $z:expr ) => quote {
        Vec3 { x: $x, y: $y, z: $z }
    };

    ( $v:expr ; $n:expr ) => quote {
        {
            let value = $v;
            Vec3 { x: value, y: value, z: value }
        }
    };
}
```

### Uso {#usage-2}

```verum
let a = @vec3!(1.0, 2.0, 3.0);   // coincide con la primera regla
let b = @vec3!(0.0; 3);          // coincide con la segunda regla
```

### Fragmentos de árbol de tokens {#token-tree-fragments}

Dentro de un patrón, `$name:kind` captura un árbol de tokens de un tipo dado.
Tipos admitidos:

| Tipo          | Coincide con                                       |
|---------------|----------------------------------------------------|
| `expr`        | Una expresión completa                             |
| `stmt`        | Una sentencia                                      |
| `ty`          | Una expresión de tipo                              |
| `pat`         | Un patrón                                          |
| `ident`       | Un identificador                                   |
| `literal`     | Un token literal                                   |
| `path`        | Una ruta separada por puntos o `::`                |
| `block`       | Un bloque `{ ... }`                                |
| `meta`        | Un token meta (usado en composición de atributos)  |
| `tt`          | Un único árbol de tokens (cualquier forma)         |

### Repetición {#repetition}

Los fragmentos pueden repetirse con `$( … )sep`, donde `sep` es un token
separador opcional:

```text
@declarative
pub macro println {
    ( $fmt:literal $( , $arg:expr )* ) => quote {
        IO.println(&f"${fmt}"$(, ${arg})*)
    };
}

@println("x = {}, y = {}", x, y);
```

### Cuándo elegir cada forma {#when-to-reach-for-each-form}

Elija la potencia mínima necesaria:

1. Si está derivando un protocolo a partir de la forma de un tipo →
   **macro de derivación**.
2. Si está transformando un único ítem (función, tipo, `implement`) →
   **macro de atributo**.
3. Si su entrada es coincidencia sintáctica pura de patrones sin análisis
   semántico → **macro declarativa**.
4. Si necesita cómputo arbitrario sobre árboles de tokens, intercalado con
   reflexión de tipos o acceso a recursos de compilación → **macro de tipo
   función**.

Usar una forma más potente de lo necesario hace que las macros sean más
difíciles de leer, más difíciles de mantener y más lentas de compilar. La
forma declarativa es estrictamente más rápida de expandir que la de tipo
función porque no necesita invocar al intérprete `meta`.

## Manejo de errores dentro de las macros {#error-handling-inside-macros}

Todas las formas pueden emitir errores de compilación mediante `CompileDiag`:

```verum
CompileDiag.emit_error("can only derive for records", span);
CompileDiag.emit_warning("this macro is deprecated — prefer @NewApi",
                         Span.call_site());
CompileDiag.emit_note("see docs at /docs/language/meta/...",
                      Span.call_site());
return TokenStream.empty();   // nada que empalmar; el error ya queda emitido
```

Los diagnósticos emitidos participan en la canalización normal de errores de
Verum: aparecen en la salida de `verum build`, el LSP los muestra en línea y
están completamente estructurados (gravedad, clase, intervalos primarios y
secundarios, notas, ayuda) para que las suites de pruebas puedan comprobarlos
programáticamente. Véase [Diagnósticos](./error-codes).

## Integración con el sistema de contextos {#integration-with-the-context-system}

Cada macro declara sus capacidades mediante `using [...]`. El conjunto de
contextos que una macro *puede* solicitar son los 14 metacontextos en tiempo
de compilación documentados en [stdlib → meta](/es/docs/stdlib/meta). Las
combinaciones más habituales:

| Para …                                             | Use                                               |
|----------------------------------------------------|---------------------------------------------------|
| una derivación simple                              | `[TypeInfo, AstAccess]`                           |
| una derivación que emite diagnósticos              | `[TypeInfo, AstAccess, CompileDiag]`              |
| una derivación que necesita identificadores nuevos | `[TypeInfo, AstAccess, Hygiene]`                  |
| un atributo que lee el estado del proyecto         | `[AstAccess, ProjectInfo, CompileDiag]`           |
| un manejador de literales                          | `[AstAccess, CompileDiag]`                        |
| un generador de código guiado por esquema          | `[BuildAssets, TypeInfo, Schema, CompileDiag]`    |
| una bandera de característica en compilación       | `[ProjectInfo, CompileDiag]`                      |

Una macro que solicita un contexto que nunca usa emite una advertencia del
linter. Una macro que usa un contexto que no declaró produce un `MacroError`:
el compilador rechaza expandirla.

## Véase también {#see-also}

- **[Modelo de compilación](./compilation-model)** — cómo se planifican las
  macros en la canalización multipasada.
- **[Citas e higiene](./quote-and-hygiene)** — el lenguaje de plantillas
  `quote { ... }`.
- **[API de flujo de tokens](./token-api)** — `TokenStream`, `FnAst` y tipos
  relacionados que manipulan los cuerpos de las macros.
- **[Derivaciones](./derives)** — el catálogo de derivaciones incluidas con
  la semántica exacta del código generado.
- **[Diagnósticos](./error-codes)** — categorías y estructura de los
  diagnósticos.
