---
title: Writing a derive
description: A small meta fn that generates a protocol implementation.
---

# Writing a derive

We'll build `@derive(DisplayAll)` — a `Display` implementation that
prints every field of a record.

### The macro

:::note{title="Current expansion status for user-defined derives"}
Registering a custom derive handler uses `@derive_macro("Name")` on a `meta fn`.
On the ordinary compilation path today, `@derive(...)` dispatches to built-in
derives (`Clone`, `PartialEq`, `Eq`, `Hash`, `TypedRow`, `MysqlTypedRow`,
`Debug`, `Default`, `Serialize`, `Deserialize`, `Display`, `Error`, `Builder`,
`ShellRender`, `Command`), while custom user-defined `@derive_macro` handlers
are registered in `MetaRegistry` and produce `W0507` when unapplied. See
[Language → Meta → Derives](/docs/language/meta/derives).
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

    // Compute per-field formatting statements in meta code: `$[for ...]`
    // iterates a bare identifier bound to a list/tuple, and conditionals
    // run in meta code before splicing into `quote { ... }`.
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

**`@derive_macro("DisplayAll")` + `public meta fn`** registers the compile-time
derive handler by name in `MetaRegistry` (splicing `Text` names into type or
field positions uses `Token.ident(...)` so they emit identifier tokens rather
than string literals).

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
- `$[for x in list { … }]` — repetition over a bare identifier bound to a list, array, or tuple (compute conditionals and transformations in meta code before splicing).
- `lift(v)` — convert a compile-time value (`Text`, `Int`, etc.) to a
  splice-able token.

### Debugging the expansion

There is no `verum expand-macros` command or standalone macro-expansion dump.
Use compiler diagnostics (`CompileDiag`) and check the resulting
declaration behavior with `verum check` and `verum run`.

### A more useful example — `@derive(Getters)`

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

Now `@derive(Getters) type Point is { x: Float, y: Float };` illustrates the
generated `.x()` and `.y()` accessor pattern.

### Testing a derive

`verum test` discovers top-level `@test` functions in `.vr` files under `tests/`
(not inline `@cfg(test) module tests` inside `src/`). Put derive tests in
`tests/derives_test.vr`:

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
