---
sidebar_position: 3
title: Los cuatro tipos de macros
description: Macros derive, de atributo, de tipo función y declarativas en Verum — sintaxis, entradas, fragmentos gramaticales y soporte del compilador.
locale: "es"
canonicalId: "language/meta/macro-kinds"
canonicalSha256: "483e5c295592302f"
slug: "/es/docs/language/meta/macro-kinds"
---

# Los cuatro tipos de macros {#the-four-macro-kinds}

Verum utiliza una superficie unificada con prefijo `@` en cuatro formas de macros en tiempo de compilación. No existe el sufijo de macro `!` en ningún lugar del lenguaje; todo manejador en tiempo de compilación se declara mediante `meta`.

| Tipo | Sintaxis | Registro / declaración | Salida típica |
|------|----------|------------------------|---------------|
| **Derive** | `@derive(Protocol)` sobre un tipo | Integrado o `@derive_macro("Name")` sobre `meta fn` | Uno o más bloques `implement` |
| **Atributo** | `@name(args)` sobre un elemento | Atributo de declaración o manejador `meta fn` | Elemento(s) anotado(s) o transformado(s) |
| **De tipo función** | `@name(...)`, `@name[...]`, `@name{...}` | Meta-función del compilador o `meta fn` | Una expresión, sentencia o elemento |
| **Declarativa** | `@name(...)` | `meta name(params) { pattern => expr }` | Expresión reescrita por patrón |

## Inicio rápido {#quick-start}

Combina una macro de atributo declarativa `@derive(...)` con una metafunción
de expresión integrada (`@file()`) en un módulo ejecutable:

```verum
@derive(Clone, PartialEq, Eq)
type BuildTag is {
    major: Int,
    minor: Int,
};

fn main() {
    let tag = BuildTag { major: 1, minor: 4 };
    let copy = tag.clone();
    assert(tag == copy);
    assert(@file().len() > 0);
    print(f"meta-macros ok: v{copy.major}.{copy.minor}");
}
```

## Soporte de extremo a extremo frente a diagnósticos actuales {#macro-support-matrix}

| Forma | Estado actual del compilador | Notas |
|---|---|---|
| `@derive(Clone, PartialEq, Eq, Hash, TypedRow, MysqlTypedRow)` integrado | De extremo a extremo en compilaciones de código fuente ordinario y de proyecto | `Ord` y `Default` se expanden adicionalmente en compilaciones de proyecto |
| `@derive_macro("Name")` personalizado invocado mediante `@derive(...)` | Registrado en `MetaRegistryPhase`; la ruta de código fuente ordinario advierte `W0507` | Use bloques `implement` explícitos cuando se requiera compilación de código fuente portable |
| Atributos de declaración integrados (`@verify`, `@repr`, `@cfg`, `@inline`, `@extern`, `@arch_module`) | De extremo a extremo a través del analizador sintáctico, validación, comprobación de tipos y generación de código | Se comprueba frente al registro de atributos del compilador |
| Meta-funciones de expresión integradas (`@cfg(...)`, `@file()`, `@line()`, …) | De extremo a extremo para las entradas implementadas del catálogo | Las entradas no implementadas en el registro de meta-funciones se rechazan limpiamente en el sitio de llamada |
| Macros `meta` personalizadas de atributo / tipo función / declarativas | Analizadas y preparadas en el evaluador meta | Consulte la [Descripción general de metaprogramación](./overview) para ver la matriz actual de contextos en tiempo de compilación |

## Macros derive {#derive-macros}

Los derives integrados inspeccionan una declaración de tipo y emiten bloques `implement` ordinarios y comprobados por tipos:

- **Ruta de código fuente ordinaria:** `Clone` (incluido `@clone(copy)` en campos `Copy`), `PartialEq`, `Eq`, `Hash`, `TypedRow` y `MysqlTypedRow`.
- **Compilaciones de proyecto:** adicionalmente `Ord` (con `PartialOrd` proporcionado por la implementación general de la biblioteca estándar) y `Default` para registros no vacíos.

Consulte [Implementaciones de protocolos derivadas](./derives) para ver las reglas completas.

En la Pasada 1 (`MetaRegistryPhase`), los manejadores derive personalizados se registran con `@derive_macro("Name")` sobre una `meta fn`:

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.{TypeInfo, AstAccess, CompileDiag, Hygiene};

@derive_macro("Summary")
public meta fn derive_summary<T>() -> TokenStream
    using [TypeInfo, AstAccess, CompileDiag, Hygiene]
{
    let name = Token.ident(TypeInfo.name_of<T>());
    let field_count = TypeInfo.fields_of<T>().len();
    quote {
        implement Summary for $name {
            fn field_count(&self) -> Int {
                ${lift(field_count)}
            }
        }
    }
}
```

En la ruta de compilación de código fuente ordinaria, solicitar un derive no soportado o definido por el usuario en `@derive(...)` emite la advertencia `W0507`.

## Macros de atributo {#attribute-macros}

Los atributos se adjuntan a declaraciones (`type`, `fn`, `implement`, `module`, `field`, `variant`) y se apilan de arriba abajo. Los atributos integrados (`@verify`, `@repr`, `@cfg`, `@inline`, `@extern`, `@extract`, etc.) son validados por `attr_validation.rs` y despachados por las pasadas del compilador.

Una `meta fn` que opera sobre el flujo de tokens de un elemento recibe tokens a través de `AstAccess` y emite sintaxis transformada mediante `quote { ... }`:

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.{AstAccess, Hygiene, CompileDiag};

public meta fn wrap_with_span(fn_name: Text, body: TokenStream) -> TokenStream
    using [AstAccess, Hygiene, CompileDiag]
{
    let guard = Token.ident(Hygiene.gensym("span_guard"));
    let result = Token.ident(Hygiene.gensym("result"));
    quote {
        {
            let $guard = Tracer.start_span(${lift(fn_name)});
            let $result = $body;
            Tracer.end_span($guard);
            $result
        }
    }
}
```

### Apilamiento y composición {#stacking-and-composition}

Múltiples atributos de declaración se apilan en el orden declarado:

```verum
@cfg(feature = "telemetry")
@verify(formal)
@inline
public fn compute(x: Int) -> Int {
    x * x + 1
}
```

La compatibilidad de destino (`W0401`, y error estricto para `@repr` en funciones), los pares en conflicto (`W0402`) y los duplicados no repetibles (`W0403`) se comprueban en toda la pila de atributos.

## Macros de tipo función {#function-like-macros}

Las invocaciones de tipo función utilizan el prefijo `@` con paréntesis, corchetes o llaves (`grammar/verum.ebnf` `meta_call`):

```ebnf
meta_call      = '@' , path , meta_call_args ;
meta_call_args = '(' , [ argument_list ] , ')'
               | '[' , token_tree , ']'
               | '{' , token_tree , '}' ;
```

En posición de expresión, el compilador valida cada llamada `@name(...)` frente a `verum_ast::meta_fn::REGISTRY`:

- Las meta-funciones integradas en posición de expresión (`@const`, `@cfg`, `@stringify`, `@concat`, `@abs`, `@max`, `@intrinsic`, `@vbc`, etc.) se enumeran en [Referencia → Meta-funciones](/es/docs/reference/meta-functions).
- Una `@name(...)` desconocida falla la compilación con **`E0410`** (error estricto, nunca tipado silenciosamente como `Unit`).
- Llamar a una macro `meta` declarada por el usuario en posición de expresión falla con **`E0441`** (nombrando la macro); la expansión de macros a nivel de expresión no está implementada.

```verum
mount core.meta.token.{TokenStream};
mount core.meta.contexts.{AstAccess, CompileDiag, Hygiene};

public meta fn sql_query(tokens: TokenStream) -> TokenStream
    using [AstAccess, CompileDiag, Hygiene]
{
    let query_text = match text_literal_of(&tokens) {
        Maybe.Some(t) => t,
        Maybe.None => {
            CompileDiag.emit_error(
                "@sql_query expects a text literal argument",
                Hygiene.call_site(),
            );
            return TokenStream.empty();
        }
    };
    quote {
        Database.execute(${lift(query_text)})
    }
}
```

```verum
// Sintaxis de invocación (siempre prefijo @, nunca !):
let rows = @sql_query("SELECT id, name FROM users");
```

Nota sobre delimitadores: en el analizador, `@name{ ... }` delimitado por llaves en posición de expresión analiza su interior como expresiones Verum en lugar de sintaxis externa arbitraria (a diferencia de `quote { ... }`, que acepta árboles de tokens balanceados). Para lenguajes de dominio integrados como SQL, JSON o comandos de shell, prefiera los [literales etiquetados](./literal-handlers) (`sql#"..."`, `json#"..."`, `sh#"..."`).

## Macros declarativas (reglas `meta`) {#declarative-macros-meta-rules}

La forma de macro declarativa de Verum utiliza la palabra clave `meta` (no hay una palabra clave `macro` separada). La gramática autoritativa (`grammar/verum.ebnf` `meta_def`, implementada en `crates/verum_fast_parser/src/decl.rs::parse_meta`) es:

```ebnf
meta_def         = visibility , 'meta' , identifier , meta_args
                 , '{' , meta_rules , '}' ;
meta_args        = '(' , [ meta_params_meta ] , ')' ;
meta_params_meta = meta_param_def , { ',' , meta_param_def } ;
meta_param_def   = identifier , [ ':' , meta_fragment ] ;
meta_fragment    = 'expr' | 'stmt' | 'type' | 'pattern' | 'ident'
                 | 'path' | 'tt' | 'item' | 'block' ;
meta_rules       = meta_rule , { '|' , meta_rule } ;
meta_rule        = pattern , '=>' , expression ;
```

### Forma y uso {#shape-and-usage}

```verum
type Vec3 is { x: Float, y: Float, z: Float };

public meta vec3(x: expr, y: expr, z: expr) {
    (a, b, c) => quote { Vec3 { x: $a, y: $b, z: $c } }
}

// Invocada con el prefijo @:
let origin = @vec3(0.0, 0.0, 0.0);
```

Y una regla de registro usando el `print(...)` integrado de Verum:

```verum
public meta log_value(label: expr, value: expr) {
    (lbl, val) => quote {
        print(f"{$lbl} = {$val}")
    }
}

// Invocada como:
@log_value("count", count);
```

:::note{title="Estado de la expansión para reglas meta"}

El analizador acepta declaraciones `meta name(params) { pattern => expr }` y suprime las advertencias de nombre desconocido (`E0410`) para llamadas que coincidan con una declaración `meta` en el mismo módulo. En el momento de la comprobación de tipos, llamar a una macro `meta` declarada por el usuario informa **`E0441`** (la expansión de macros a nivel de expresión no está implementada); utilice una `fn` ordinaria cuando se requiera evaluación.

:::

### Especificadores `meta_fragment` soportados {#supported-metafragment-specifiers}

`grammar/verum.ebnf` define nueve especificadores de fragmento en parámetros `meta`
(nota: `parse_meta_fragment` actualmente solo hace coincidir `TokenKind::Ident`, por lo que
`type` y `pattern` —que el analizador léxico emite como tokens de palabra clave— son rechazados
por el analizador sintáctico hoy en día, mientras que los otros siete se analizan sin problemas):

| Especificador | Coincide con | Estado del analizador |
|---------------|--------------|-----------------------|
| `expr` | Una expresión | Aceptado |
| `stmt` | Una sentencia | Aceptado |
| `type` | Una expresión de tipo | Solo gramática (analizado léxicamente como palabra clave) |
| `pattern` | Un patrón de coincidencia o enlace | Solo gramática (analizado léxicamente como palabra clave) |
| `ident` | Un identificador | Aceptado |
| `path` | Una ruta de módulo o tipo separada por puntos (p. ej. `core.io.print`) | Aceptado |
| `tt` | Cualquier árbol de tokens balanceado | Aceptado |
| `item` | Una declaración de elemento de nivel superior | Aceptado |
| `block` | Un bloque `{ ... }` | Aceptado |

Los nombres de fragmento de Rust (`ty`, `pat`, `literal`, `meta`) **no** son especificadores de fragmento válidos en Verum.

## Elegir la forma adecuada {#choosing-the-right-form}

Elija el mecanismo más específico que se ajuste al caso:

1. **`fn` ordinaria o función genérica** — siempre que la abstracción en tiempo de ejecución o la expansión en línea sea suficiente (cero complejidad en tiempo de compilación).
2. **`@derive(...)`** — siempre que la implementación de un protocolo se deduzca mecánicamente de los campos de un tipo (`Clone`, `PartialEq`, `Eq`, `Hash`, `Ord`, `Default`).
3. **Literal etiquetado (`sql#"..."`, `rx#"..."`, `json#"..."`, `sh#"..."`)** — siempre que necesite validación en tiempo de compilación de sintaxis de dominio integrada.
4. **Regla declarativa `meta`** — reescritura sintáctica pura sobre las nueve categorías de `meta_fragment`.
5. **`meta fn` con `quote { ... }`** — generación de código general en tiempo de compilación que combine reflexión (`TypeInfo`), diagnósticos (`CompileDiag`) y recursos del proyecto (`BuildAssets`).

## Manejo de errores dentro de funciones meta {#error-handling-inside-meta-functions}

Emita diagnósticos a través de `CompileDiag` utilizando tramos `MetaSpan` (provenientes de `Hygiene.call_site()`, `Hygiene.def_site()` o `MetaSpan.call_site()`):

```verum
CompileDiag.emit_error("can only derive for record types", Hygiene.call_site());
CompileDiag.emit_warning("deprecated macro form", Hygiene.call_site());
CompileDiag.emit_note("consider using an explicit implement block", Hygiene.call_site());
return TokenStream.empty();
```

`CompileDiag` no tiene `abort`: emita el error y devuelva `TokenStream.empty()` para que el compilador pueda informar múltiples diagnósticos en una sola compilación.

## Integración con el sistema de contextos meta {#integration-with-the-meta-context-system}

Toda `meta fn` declara sus capacidades requeridas en tiempo de compilación mediante `using [...]` entre los catorce contextos de `core.meta.contexts`:

| Tarea | Contextos recomendados |
|-------|------------------------|
| Derive simple | `[TypeInfo, AstAccess]` o `MetaCore` |
| Derive con diagnósticos y nombres nuevos | `[TypeInfo, AstAccess, CompileDiag, Hygiene]` (`MetaCore`) |
| Generación consciente del proyecto | `[AstAccess, ProjectInfo, CompileDiag]` |
| Manejador de literales | `[AstAccess, CompileDiag]` |
| Generación de código guiada por esquema | `[BuildAssets, TypeInfo, Schema, CompileDiag]` |
| Generador multietapa | `[StageInfo, TypeInfo, AstAccess, CompileDiag, Hygiene]` (`MetaStaged`) |

Usar una función integrada meta sin declarar su contexto requerido produce **`M201`** (`MissingContext`). Consulte **[stdlib → meta](/es/docs/stdlib/meta)** para conocer las API completas de los contextos.

## Véase también {#see-also}

- **[Modelo de compilación](./compilation-model)** — registro multipasada y reglas del entorno aislado.
- **[Citas e higiene](./quote-and-hygiene)** — `quote { ... }`, `QuoteBuilder` e higiene.
- **[API de flujos de tokens](./token-api)** — `TokenStream`, `Token`, `MetaSpan` y `core.meta.reflection`.
- **[Derives](./derives)** — catálogo de derives incluidos.
- **[Diagnósticos](./error-codes)** — `M0xx`–`M6xx` y `E0410`/`E0441`–`E0446`.
