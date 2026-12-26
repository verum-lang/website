---
title: Escrevendo um derive
description: "Uma pequena `meta fn` que gera uma implementação de protocolo."
locale: "pt-br"
canonicalId: "cookbook/write-a-derive"
canonicalSha256: "a0014ed7cadf27d1"
slug: "/pt-br/docs/cookbook/write-a-derive"
---

# Escrevendo um derive {#writing-a-derive}

Vamos construir `@derive(DisplayAll)` — uma implementação de `Display` que imprime cada
campo de um registro.

### A macro {#the-macro}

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

### Usando {#using-it}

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

### Como funciona {#how-it-works}

**`public meta fn`** marca diretamente uma função em tempo de compilação —
nenhum atributo extra de declaração de macro é necessário.

**`using [TypeInfo, AstAccess, CompileDiag]`** declara os três
contextos de capacidade fornecidos pelo compilador de que precisamos:

- `TypeInfo`: lê o nome e os campos do tipo.
- `AstAccess`: constrói os tokens gerados com `quote`.
- `CompileDiag`: emite diagnósticos em tempo de compilação
  (`emit_warning(message, span)`, `emit_error(message, span)`,
  `emit_note(message, span)`, `emit_help(message, span)`), passando um
  `MetaSpan` como `MetaSpan.call_site()` ou `field.span`.

**`TypeInfo.fields_of<T>()`** retorna `List<FieldInfo>` — cada
entrada possui `.name`, `.index`, `.type_name`, `.type_kind`,
`.visibility`, `.is_mutable`, `.attributes`, `.doc` e `.span`.

**`quote { … }`** é higiênico. Formas de interpolação:

- `${expr}` — insere o resultado de `expr` (um `TokenStream`).
- `$var` — atalho para `${var}`.
- `$[for x in iter { … }]` — repetição.
- `$[if cond { … }]` — condicional.
- `lift(v)` — converte um valor de tempo de compilação (`Text`, `Int`, etc.) em um
  token interpolável.

### Depurando a expansão {#debugging-the-expansion}

Não há comando `verum expand-macros` nem dump autônomo de expansão de macros.
Use os diagnósticos do compilador (`CompileDiag`) e verifique o
comportamento resultante da declaração com `verum check` e `verum run`.

### Um exemplo mais útil — `@derive(Getters)` {#a-more-useful-example-derive-getters}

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

Agora `@derive(Getters) type Point is { x: Float, y: Float };` ganha
os métodos `.x()` e `.y()` gratuitamente.

### Testando um derive {#testing-a-derive}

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

### Boas práticas para derives {#best-practices-for-derives}

- **Use o conjunto mínimo de capacidades**. A maioria dos derives precisa de
  `[TypeInfo, AstAccess]`; adicione `CompileDiag` se precisar de avisos ou
  erros; `MacroState` para cache entre invocações.
- **Emita diagnósticos claros em uso indevido**. Um derive que silenciosamente
  produz código errado é uma hora futura de depuração.
- **Use `quote` — não concatene strings de código-fonte Verum**. O sistema de quote
  cuida da higiene; strings não.
- **Prefira `lift(value)` a interpolação de strings (`f"..."`) dentro do quote**.
  É mais limpo e preserva a proveniência de `MetaSpan`.

### Veja também {#see-also}

- **[Linguagem → metaprogramação](/pt-br/docs/language/meta/overview)**
- **[meta](/pt-br/docs/stdlib/meta)** — contextos, reflexão, `MetaSpan`, `TokenStream`.
