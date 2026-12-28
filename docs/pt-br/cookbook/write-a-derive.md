---
title: Escrevendo um derive
description: "Uma pequena meta fn que gera uma implementação de protocolo."
locale: "pt-br"
canonicalId: "cookbook/write-a-derive"
canonicalSha256: "65222e1531722c2c"
slug: "/pt-br/docs/cookbook/write-a-derive"
---

# Escrevendo um derive {#writing-a-derive}

Vamos construir `@derive(DisplayAll)` — uma implementação de `Display` que imprime cada
campo de um registro.

### A macro {#the-macro}

:::note{title="Status atual de expansão para derives definidos pelo usuário"}
O registro de um manipulador de derive personalizado usa `@derive_macro("Name")`
em uma `meta fn`. No caminho comum de compilação hoje, `@derive(...)` despacha
para derives integrados (`Clone`, `PartialEq`, `Eq`, `Hash`, `TypedRow`,
`MysqlTypedRow`, `Debug`, `Default`, `Serialize`, `Deserialize`, `Display`,
`Error`, `Builder`, `ShellRender`, `Command`), enquanto manipuladores
`@derive_macro` personalizados definidos pelo usuário são registrados em
`MetaRegistry` e produzem `W0507` quando não aplicados. Veja
[Linguagem → Meta → Derives](/pt-br/docs/language/meta/derives).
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

    // Calcule as instruções de formatação por campo no código meta: `$[for ...]`
    // itera sobre um identificador simples vinculado a uma lista/tupla, e condicionais
    // executam no código meta antes da interpolação em `quote { ... }`.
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

**`@derive_macro("DisplayAll")` + `public meta fn`** registra pelo nome o
manipulador de derive em tempo de compilação em `MetaRegistry` (interpolar
nomes `Text` em posições de tipo ou campo usa `Token.ident(...)` para que
emitam tokens identificadores em vez de literais de string).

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
- `$[for x in list { … }]` — repetição sobre um identificador simples vinculado a uma lista, array ou tupla (calcule condicionais e transformações no código meta antes da interpolação).
- `lift(v)` — converte um valor de tempo de compilação (`Text`, `Int`, etc.) em um
  token interpolável.

### Depurando a expansão {#debugging-the-expansion}

Não há comando `verum expand-macros` nem dump autônomo de expansão de macros.
Use os diagnósticos do compilador (`CompileDiag`) e verifique o
comportamento resultante da declaração com `verum check` e `verum run`.

### Um exemplo mais útil — `@derive(Getters)` {#a-more-useful-example-derive-getters}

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

Agora `@derive(Getters) type Point is { x: Float, y: Float };` ilustra o padrão
dos métodos acessadores `.x()` e `.y()` gerados.

### Testando um derive {#testing-a-derive}

`verum test` descobre funções `@test` de nível superior em arquivos `.vr` sob
`tests/` (não `module tests` com `@cfg(test)` inline dentro de `src/`). Coloque
os testes de derive em `tests/derives_test.vr`:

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
