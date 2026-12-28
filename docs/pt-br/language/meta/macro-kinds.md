---
sidebar_position: 3
title: "Os quatro tipos de macro"
description: "Macros de derivação, de atributo, do tipo função e declarativas em Verum — sintaxe, entradas, fragmentos de gramática e suporte do compilador."
locale: "pt-br"
canonicalId: "language/meta/macro-kinds"
canonicalSha256: "483e5c295592302f"
slug: "/pt-br/docs/language/meta/macro-kinds"
---

# Os quatro tipos de macro {#the-four-macro-kinds}

Verum usa uma superfície unificada com prefixo `@` em quatro formas de macro em tempo de compilação. Não há sufixo de macro `!` em lugar nenhum da linguagem; todo manipulador em tempo de compilação é declarado usando `meta`.

| Tipo | Sintaxe | Registro / declaração | Saída típica |
|------|---------|-----------------------|--------------|
| **Derivação** | `@derive(Protocol)` em um tipo | Integrado ou `@derive_macro("Name")` em `meta fn` | Um ou mais blocos `implement` |
| **Atributo** | `@name(args)` em um item | Atributo de declaração ou manipulador `meta fn` | Item(ns) anotado(s) / transformado(s) |
| **Tipo função** | `@name(...)`, `@name[...]`, `@name{...}` | Meta-função do compilador ou `meta fn` | Uma expressão, instrução ou item |
| **Declarativa** | `@name(...)` | `meta name(params) { pattern => expr }` | Expressão reescrita por padrão |

## Início rápido {#quick-start}

Combine uma macro de atributo declarativa `@derive(...)` com uma meta-função
de expressão integrada (`@file()`) em um módulo executável:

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

## Suporte de ponta a ponta vs. diagnosticado hoje {#macro-support-matrix}

| Forma | Status atual no compilador | Observações |
|---|---|---|
| `@derive(Clone, PartialEq, Eq, Hash, TypedRow, MysqlTypedRow)` integrado | Ponta a ponta em código-fonte comum e compilações de projeto | `Ord` e `Default` também expandem em compilações de projeto |
| `@derive_macro("Name")` personalizado invocado via `@derive(...)` | Registrado em `MetaRegistryPhase`; o caminho de código-fonte comum emite o aviso `W0507` | Use blocos `implement` explícitos quando a compilação portável de código-fonte for necessária |
| Atributos de declaração integrados (`@verify`, `@repr`, `@cfg`, `@inline`, `@extern`, `@arch_module`) | Ponta a ponta entre analisador sintático, validação, verificação de tipos e geração de código | Verificados contra o registro de atributos do compilador |
| Meta-funções de expressão integradas (`@cfg(...)`, `@file()`, `@line()`, …) | Ponta a ponta para entradas implementadas do catálogo | Entradas não implementadas no registro de meta-funções são recusadas de forma limpa no local da chamada |
| Macros `meta` personalizadas de atributo / tipo função / declarativas | Analisadas sintaticamente e preparadas no avaliador meta | Consulte [Visão geral da metaprogramação](./overview) para a matriz atual de contextos em tempo de compilação |

## Macros de derivação {#derive-macros}

Derivações integradas inspecionam uma declaração de tipo e emitem blocos `implement` comuns e verificados por tipos:

- **Caminho de código-fonte comum:** `Clone` (incluindo `@clone(copy)` em campos `Copy`), `PartialEq`, `Eq`, `Hash`, `TypedRow` e `MysqlTypedRow`.
- **Compilações de projeto:** adicionalmente `Ord` (com `PartialOrd` fornecido pela implementação genérica da biblioteca padrão) e `Default` para registros não vazios.

Consulte [Implementações derivadas de protocolos](./derives) para as regras completas.

Na Passagem 1 (`MetaRegistryPhase`), manipuladores personalizados de derivação são registrados com `@derive_macro("Name")` em uma `meta fn`:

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

No caminho comum de compilação de código-fonte, solicitar uma derivação não suportada ou definida pelo usuário em `@derive(...)` emite o aviso `W0507`.

## Macros de atributo {#attribute-macros}

Atributos são anexados a declarações (`type`, `fn`, `implement`, `module`, `field`, `variant`) e são empilhados de cima para baixo. Atributos integrados (`@verify`, `@repr`, `@cfg`, `@inline`, `@extern`, `@extract`, etc.) são validados por `attr_validation.rs` e despachados pelas passagens do compilador.

Uma `meta fn` que opera no fluxo de tokens de um item recebe tokens por meio de `AstAccess` e emite sintaxe transformada via `quote { ... }`:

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

### Empilhamento e composição {#stacking-and-composition}

Múltiplos atributos de declaração são empilhados na ordem declarada:

```verum
@cfg(feature = "telemetry")
@verify(formal)
@inline
public fn compute(x: Int) -> Int {
    x * x + 1
}
```

Compatibilidade de alvo (`W0401`, e erro rígido para `@repr` em funções), pares conflitantes (`W0402`) e duplicatas não repetíveis (`W0403`) são verificados em toda a pilha de atributos.

## Macros do tipo função {#function-like-macros}

Invocações do tipo função usam o prefixo `@` com parênteses, colchetes ou chaves (`grammar/verum.ebnf` `meta_call`):

```ebnf
meta_call      = '@' , path , meta_call_args ;
meta_call_args = '(' , [ argument_list ] , ')'
               | '[' , token_tree , ']'
               | '{' , token_tree , '}' ;
```

Em posição de expressão, o compilador valida toda chamada `@name(...)` contra `verum_ast::meta_fn::REGISTRY`:

- Meta-funções integradas em posição de expressão (`@const`, `@cfg`, `@stringify`, `@concat`, `@abs`, `@max`, `@intrinsic`, `@vbc`, etc.) estão listadas em [Referência → Meta-funções](/pt-br/docs/reference/meta-functions).
- Uma `@name(...)` desconhecida falha na compilação com **`E0410`** (erro rígido, nunca tipada silenciosamente como `Unit`).
- Chamar uma macro `meta` declarada pelo usuário em posição de expressão falha com **`E0441`** (nomeando a macro); a expansão de macros em nível de expressão não está implementada.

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
// Sintaxe de invocação (sempre prefixo @, nunca !):
let rows = @sql_query("SELECT id, name FROM users");
```

Nota sobre delimitadores: no analisador sintático, `@name{ ... }` delimitado por chaves em posição de expressão analisa seu interior como expressões Verum em vez de sintaxe externa arbitrária (ao contrário de `quote { ... }`, que aceita árvores de tokens balanceadas). Para linguagens de domínio embutidas como SQL, JSON ou comandos shell, prefira [literais com tag](./literal-handlers) (`sql#"..."`, `json#"..."`, `sh#"..."`).

## Macros declarativas (regras `meta`) {#declarative-macros-meta-rules}

A forma declarativa de macro de Verum usa a palavra-chave `meta` (não existe uma palavra-chave `macro` separada). A gramática autoritativa (`grammar/verum.ebnf` `meta_def`, implementada em `crates/verum_fast_parser/src/decl.rs::parse_meta`) é:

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

### Formato e uso {#shape-and-usage}

```verum
type Vec3 is { x: Float, y: Float, z: Float };

public meta vec3(x: expr, y: expr, z: expr) {
    (a, b, c) => quote { Vec3 { x: $a, y: $b, z: $c } }
}

// Invocada com o prefixo @:
let origin = @vec3(0.0, 0.0, 0.0);
```

E uma regra de registro de log usando `print(...)` integrado de Verum:

```verum
public meta log_value(label: expr, value: expr) {
    (lbl, val) => quote {
        print(f"{$lbl} = {$val}")
    }
}

// Invocada como:
@log_value("count", count);
```

:::note{title="Status de expansão para regras meta"}

O analisador sintático aceita declarações `meta name(params) { pattern => expr }` e suprime avisos de nome desconhecido (`E0410`) para chamadas que correspondam a uma declaração `meta` no mesmo módulo. No momento da verificação de tipos, chamar uma macro `meta` declarada pelo usuário relata **`E0441`** (a expansão de macros em nível de expressão não está implementada); use uma `fn` comum quando a avaliação for necessária.

:::

### Especificadores `meta_fragment` suportados {#supported-metafragment-specifiers}

`grammar/verum.ebnf` define nove especificadores de fragmento em parâmetros `meta`
(nota: `parse_meta_fragment` atualmente corresponde apenas a `TokenKind::Ident`, portanto
`type` e `pattern` — que o analisador léxico emite como tokens de palavra-chave — são rejeitados
pelo analisador sintático hoje, enquanto os outros sete são analisados sem erro):

| Especificador | Corresponde a | Status do analisador sintático |
|---------------|---------------|--------------------------------|
| `expr` | Uma expressão | Aceito |
| `stmt` | Uma instrução | Aceito |
| `type` | Uma expressão de tipo | Apenas gramática (tokenizado como palavra-chave) |
| `pattern` | Um padrão de `match` ou vínculo (`binding`) | Apenas gramática (tokenizado como palavra-chave) |
| `ident` | Um identificador | Aceito |
| `path` | Um caminho pontuado de módulo ou tipo (ex.: `core.io.print`) | Aceito |
| `tt` | Qualquer árvore de tokens balanceada | Aceito |
| `item` | Uma declaração de item de nível superior | Aceito |
| `block` | Um bloco `{ ... }` | Aceito |

Nomes de fragmentos de Rust (`ty`, `pat`, `literal`, `meta`) **não** são especificadores de fragmento válidos em Verum.

## Escolhendo a forma certa {#choosing-the-right-form}

Escolha o mecanismo mais restrito que atenda ao caso:

1. **`fn` comum ou função genérica** — sempre que abstração em tempo de execução ou inlining forem suficientes (complexidade zero em tempo de compilação).
2. **`@derive(...)`** — sempre que a implementação de um protocolo decorre mecanicamente dos campos de um tipo (`Clone`, `PartialEq`, `Eq`, `Hash`, `Ord`, `Default`).
3. **Literal com tag (`sql#"..."`, `rx#"..."`, `json#"..."`, `sh#"..."`)** — sempre que você precisar de validação em tempo de compilação de sintaxe de domínio embutida.
4. **Regra declarativa `meta`** — reescrita puramente sintática sobre as nove categorias de `meta_fragment`.
5. **`meta fn` com `quote { ... }`** — geração geral de código em tempo de compilação combinando reflexão (`TypeInfo`), diagnósticos (`CompileDiag`) e ativos de projeto (`BuildAssets`).

## Tratamento de erros dentro de funções meta {#error-handling-inside-meta-functions}

Emita diagnósticos por meio de `CompileDiag` usando spans `MetaSpan` (de `Hygiene.call_site()`, `Hygiene.def_site()` ou `MetaSpan.call_site()`):

```verum
CompileDiag.emit_error("can only derive for record types", Hygiene.call_site());
CompileDiag.emit_warning("deprecated macro form", Hygiene.call_site());
CompileDiag.emit_note("consider using an explicit implement block", Hygiene.call_site());
return TokenStream.empty();
```

`CompileDiag` não possui `abort`: emita o erro e retorne `TokenStream.empty()` para que o compilador possa relatar múltiplos diagnósticos em uma única compilação.

## Integração com o sistema de contextos meta {#integration-with-the-meta-context-system}

Toda `meta fn` declara suas capacidades necessárias em tempo de compilação com `using [...]` a partir dos catorze contextos em `core.meta.contexts`:

| Tarefa | Contextos recomendados |
|--------|------------------------|
| Derivação simples | `[TypeInfo, AstAccess]` ou `MetaCore` |
| Derivação com diagnósticos e nomes novos | `[TypeInfo, AstAccess, CompileDiag, Hygiene]` (`MetaCore`) |
| Geração ciente do projeto | `[AstAccess, ProjectInfo, CompileDiag]` |
| Manipulador de literal | `[AstAccess, CompileDiag]` |
| Geração de código orientada por esquema | `[BuildAssets, TypeInfo, Schema, CompileDiag]` |
| Gerador multiestágio | `[StageInfo, TypeInfo, AstAccess, CompileDiag, Hygiene]` (`MetaStaged`) |

Usar um builtin meta sem declarar seu contexto obrigatório gera **`M201`** (`MissingContext`). Consulte **[stdlib → meta](/pt-br/docs/stdlib/meta)** para as APIs completas de contexto.

## Veja também {#see-also}

- **[Modelo de compilação](./compilation-model)** — registro multipassagem e regras da sandbox.
- **[Quote e higiene](./quote-and-hygiene)** — `quote { ... }`, `QuoteBuilder` e higiene.
- **[API de fluxo de tokens](./token-api)** — `TokenStream`, `Token`, `MetaSpan` e `core.meta.reflection`.
- **[Derivações](./derives)** — catálogo de derivações fornecidas.
- **[Diagnósticos](./error-codes)** — `M0xx`–`M6xx` e `E0410`/`E0441`–`E0446`.
