---
title: Writing a derive
description: A small `meta fn` that generates a protocol implementation.
---

# Writing a derive

We'll build `@derive(DisplayAll)` — a `Display` implementation that
prints every field of a record.

### The macro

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

### Using it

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

### How it works

**`public meta fn`** marks a compile-time function directly — no extra
macro-declaration attribute is required.

**`using [TypeInfo, AstAccess, CompileDiag]`** declares the three
compiler-provided capability contexts we need:

- `TypeInfo`: read the type's name and fields.
- `AstAccess`: build the generated tokens with `quote`.
- `CompileDiag`: emit compile-time diagnostics (`emit_warning(message, span)`,
  `emit_error(message, span)`, `emit_note(message, span)`, `emit_help(message, span)`),
  passing a `MetaSpan` such as `MetaSpan.call_site()` or `field.span`.

**`TypeInfo.fields_of<T>()`** returns `List<FieldInfo>` — each entry
has `.name`, `.index`, `.type_name`, `.type_kind`, `.visibility`,
`.is_mutable`, `.attributes`, `.doc`, and `.span`.

**`quote { … }`** is hygienic. Interpolation forms:

- `${expr}` — splice the result of `expr` (a `TokenStream`).
- `$var` — shorthand for `${var}`.
- `$[for x in iter { … }]` — repetition.
- `$[if cond { … }]` — conditional.
- `lift(v)` — convert a compile-time value (`Text`, `Int`, etc.) to a
  splice-able token.

### Debugging the expansion

There is no `verum expand-macros` command or standalone macro-expansion dump.
Use compiler diagnostics (`CompileDiag`) and check the resulting
declaration behavior with `verum check` and `verum run`.

### A more useful example — `@derive(Getters)`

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

Now `@derive(Getters) type Point is { x: Float, y: Float };` gets
`.x()` and `.y()` methods for free.

### Testing a derive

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

### Best practices for derives

- **Use the minimum capability set**. Most derives need
  `[TypeInfo, AstAccess]`; add `CompileDiag` if you need warnings or
  errors; `MacroState` for caching across invocations.
- **Emit clear diagnostics on misuse**. A derive that silently
  produces wrong code is a future hour of debugging.
- **Use `quote` — don't string-concatenate Verum source**. The quote
  system handles hygiene; strings don't.
- **Prefer `lift(value)` over string interpolation (`f"..."`) into the quote**.
  Cleaner, and it preserves `MetaSpan` provenance.

### See also

- **[Language → metaprogramming](/docs/language/meta/overview)**
- **[meta](/docs/stdlib/meta)** — contexts, reflection, `MetaSpan`, `TokenStream`.
