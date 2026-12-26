---
title: Escribir un derive
description: Una pequeña `meta fn` que genera una implementación de protocolo.
locale: "es"
canonicalId: "cookbook/write-a-derive"
canonicalSha256: "a0014ed7cadf27d1"
slug: "/es/docs/cookbook/write-a-derive"
---

# Escribir un derive {#writing-a-derive}

Construiremos `@derive(DisplayAll)` — una implementación de `Display` que imprime cada
campo de un registro.

### La macro {#the-macro}

`src/derives.vr`:

```verum
mount core.meta.*;

public meta fn derive_display_all<T>() -> TokenStream
    using [TypeInfo, AstAccess, CompileDiag]
{
    let name = TypeInfo.name_of<T>();
    let fields = TypeInfo.fields_of<T>();

    if fields.is_empty() {
        CompileDiag.emit_warning(
            f"DisplayAll has nothing to display for unit type {name}",
            MetaSpan.call_site(),
        );
    }

    quote {
        implement Display for ${name} {
            fn fmt(&self, f: &mut Formatter) -> FmtResult {
                f.write_str(&f"${lift(name)} {{")?;
                $[for (i, field) in fields.iter().enumerate() {
                    $[if i > 0 {
                        f.write_str(&", ")?;
                    }]
                    f.write_str(&${lift(field.name.clone())})?;
                    f.write_str(&": ")?;
                    self.${field.name}.fmt(f)?;
                }]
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

**`public meta fn`** marca directamente una función en tiempo de compilación — no
se requiere ningún atributo adicional de declaración de macro.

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
- `$[for x in iter { … }]` — repetición.
- `$[if cond { … }]` — condicional.
- `lift(v)` — convierte un valor en tiempo de compilación (`Text`, `Int`, etc.) en un
  token insertable.

### Depurar la expansión {#debugging-the-expansion}

No existe ningún comando `verum expand-macros` ni un volcado independiente de expansión de macros.
Usa los diagnósticos del compilador (`CompileDiag`) y comprueba el comportamiento de la
declaración resultante con `verum check` y `verum run`.

### Un ejemplo más útil — `@derive(Getters)` {#a-more-useful-example-derive-getters}

```verum
mount core.meta.*;

public meta fn derive_getters<T>() -> TokenStream
    using [TypeInfo, AstAccess]
{
    let name = TypeInfo.name_of<T>();
    let fields = TypeInfo.fields_of<T>();

    let getters: List<TokenStream> = fields.iter().map(|f| {
        quote {
            public fn ${f.name}(&self) -> ${f.type_name} {
                self.${f.name}.clone()
            }
        }
    }).collect();

    quote {
        implement ${name} {
            $[for g in getters { ${g} }]
        }
    }
}
```

Ahora `@derive(Getters) type Point is { x: Float, y: Float };` obtiene
los métodos `.x()` y `.y()` automáticamente.

### Probar un derive {#testing-a-derive}

```verum
@cfg(test)
module tests {
    @derive(DisplayAll)
    type Pair is { a: Int, b: Int };

    @test
    fn renders_pair() {
        let p = Pair { a: 1, b: 2 };
        assert_eq(f"{p}", "Pair {a: 1, b: 2}");
    }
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
