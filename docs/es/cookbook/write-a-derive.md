---
title: Escribir un derive
description: Una pequeña meta fn que genera una implementación de protocolo.
locale: "es"
canonicalId: "cookbook/write-a-derive"
canonicalSha256: "65222e1531722c2c"
slug: "/es/docs/cookbook/write-a-derive"
---

# Escribir un derive {#writing-a-derive}

Construiremos `@derive(DisplayAll)` — una implementación de `Display` que imprime cada
campo de un registro.

### La macro {#the-macro}

:::note{title="Estado actual de la expansión para derives definidos por el usuario"}
Registrar un manejador de derive personalizado usa `@derive_macro("Name")` sobre una `meta fn`.
En la ruta de compilación ordinaria actual, `@derive(...)` despacha a los derives
integrados (`Clone`, `PartialEq`, `Eq`, `Hash`, `TypedRow`, `MysqlTypedRow`,
`Debug`, `Default`, `Serialize`, `Deserialize`, `Display`, `Error`, `Builder`,
`ShellRender`, `Command`), mientras que los manejadores `@derive_macro`
definidos por el usuario se registran en `MetaRegistry` y producen `W0507` cuando
no se aplican. Véase
[Lenguaje → Meta → Derives](/es/docs/language/meta/derives).
:::

`src/derives.vr`:

```verum
mount core.base.fmt.{FormatError, Formatter};
mount core.meta.*;
mount core.meta.contexts.{AstAccess, CompileDiag, TypeInfo};
mount core.meta.token.Token;

@derive_macro("DisplayAll")
public meta fn derive_display_all<T>() -> TokenStream
    using [TypeInfo, AstAccess, CompileDiag]
{
    let name_text = TypeInfo.name_of<T>();
    let name_ident = Token.ident(name_text.clone());
    let fields = TypeInfo.fields_of<T>();

    if fields.is_empty() {
        CompileDiag.emit_warning(
            f"DisplayAll has nothing to display for unit type {name_text}",
            MetaSpan.call_site(),
        );
    }

    // Calcula las sentencias de formato por campo en código meta: `$[for ...]`
    // itera sobre un identificador simple vinculado a una lista o tupla, y los
    // condicionales se ejecutan en código meta antes de insertarse en `quote { ... }`.
    let mut field_stmts: List<TokenStream> = List.new();
    let mut i = 0;
    for field in fields.iter() {
        let fname = Token.ident(field.name.clone());
        let label = if i > 0 { f", {field.name}: " } else { f"{field.name}: " };
        field_stmts.push(quote {
            f.write_str(&${lift(label)})?;
            self.$fname.fmt(f)?;
        });
        i += 1;
    }

    quote {
        implement Display for $name_ident {
            fn fmt(&self, f: &mut Formatter) -> Result<(), FormatError> {
                f.write_str(&${lift(name_text.clone())})?;
                f.write_str(&" {")?;
                $[for stmt in field_stmts { ${stmt} }]
                f.write_str(&"}")?;
                Result.Ok(())
            }
        }
    }
}
```

### Cómo usarla {#using-it}

```verum
mount self.derives.derive_display_all;

@derive(DisplayAll)
type User is { id: Int, name: Text, email: Text };

fn main() {
    let u = User { id: 42, name: "Alice", email: "a@b.c" };
    print(f"{u}");
    // => User {id: 42, name: Alice, email: a@b.c}
}
```

### Cómo funciona {#how-it-works}

**`@derive_macro("DisplayAll")` + `public meta fn`** registra el manejador de
derive en tiempo de compilación por nombre en `MetaRegistry` (empalmar nombres
`Text` en posiciones de tipo o de campo usa `Token.ident(...)` para emitir
tokens de identificador en lugar de literales de cadena).

**`using [TypeInfo, AstAccess, CompileDiag]`** declara los tres
contextos de capacidades proporcionados por el compilador que necesitamos:

- `TypeInfo`: leer el nombre y los campos del tipo.
- `AstAccess`: construir los tokens generados con `quote`.
- `CompileDiag`: emitir diagnósticos en tiempo de compilación (`emit_warning(message, span)`,
  `emit_error(message, span)`, `emit_note(message, span)`, `emit_help(message, span)`),
  pasando un `MetaSpan` como `MetaSpan.call_site()` o `field.span`.

**`TypeInfo.fields_of<T>()`** devuelve `List<FieldInfo>` — cada entrada
tiene `.name`, `.index`, `.type_name`, `.type_kind`, `.visibility`,
`.is_mutable`, `.attributes`, `.doc` y `.span`.

**`quote { … }`** es higiénico. Formas de interpolación:

- `${expr}` — inserta el resultado de `expr` (un `TokenStream`).
- `$var` — forma abreviada de `${var}`.
- `$[for x in list { … }]` — repetición sobre un identificador simple vinculado a una lista, arreglo o tupla (calcula condicionales y transformaciones en código meta antes de insertar).
- `lift(v)` — convierte un valor en tiempo de compilación (`Text`, `Int`, etc.) en un
  token insertable.

### Depurar la expansión {#debugging-the-expansion}

No existe ningún comando `verum expand-macros` ni un volcado independiente de expansión de macros.
Usa los diagnósticos del compilador (`CompileDiag`) y comprueba el comportamiento de la
declaración resultante con `verum check` y `verum run`.

### Un ejemplo más útil — `@derive(Getters)` {#a-more-useful-example-derive-getters}

```verum
mount core.meta.*;
mount core.meta.contexts.{AstAccess, TypeInfo};
mount core.meta.token.Token;

@derive_macro("Getters")
public meta fn derive_getters<T>() -> TokenStream
    using [TypeInfo, AstAccess]
{
    let name_ident = Token.ident(TypeInfo.name_of<T>());
    let fields = TypeInfo.fields_of<T>();

    let getters: List<TokenStream> = fields.iter().map(|f| {
        let fname = Token.ident(f.name.clone());
        let ftype = Token.ident(f.type_name.clone());
        quote {
            public fn $fname(&self) -> $ftype {
                self.$fname.clone()
            }
        }
    }).collect();

    quote {
        implement $name_ident {
            $[for g in getters { ${g} }]
        }
    }
}
```

Ahora `@derive(Getters) type Point is { x: Float, y: Float };` ilustra el
patrón de accesores generados `.x()` y `.y()`.

### Probar un derive {#testing-a-derive}

`verum test` descubre funciones `@test` de nivel superior en archivos `.vr` bajo
`tests/` (no `@cfg(test) module tests` en línea dentro de `src/`). Coloca las
pruebas de derive en `tests/derives_test.vr`:

```verum
// tests/derives_test.vr
@derive(Debug, Clone, PartialEq)
type Pair is { a: Int, b: Int };

@test
fn derives_clone_and_eq() {
    let p = Pair { a: 1, b: 2 };
    assert_eq(p.clone(), Pair { a: 1, b: 2 });
}
```

### Buenas prácticas para los derives {#best-practices-for-derives}

- **Usa el conjunto mínimo de capacidades**. La mayoría de los derives necesitan
  `[TypeInfo, AstAccess]`; añade `CompileDiag` si necesitas advertencias o
  errores; `MacroState` para almacenar en caché entre invocaciones.
- **Emite diagnósticos claros ante un uso indebido**. Un derive que produce
  código incorrecto en silencio se convierte en una hora futura de depuración.
- **Usa `quote` — no concatenes código fuente Verum como cadenas**. El sistema de
  citas gestiona la higiene; las cadenas no.
- **Prefiere `lift(value)` en lugar de interpolación de cadenas (`f"..."`) dentro de quote**.
  Es más limpio y conserva la procedencia de `MetaSpan`.

### Véase también {#see-also}

- **[Lenguaje → metaprogramación](/es/docs/language/meta/overview)**
- **[meta](/es/docs/stdlib/meta)** — contextos, reflexión, `MetaSpan`, `TokenStream`.
