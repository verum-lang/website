---
sidebar_position: 4
title: "Quote, Splice e Higiene"
description: "A linguagem de templates quote { ... }, formas de splice, QuoteBuilder e higiene por conjuntos de escopos."
locale: "pt-br"
canonicalId: "language/meta/quote-and-hygiene"
canonicalSha256: "a0e6f3358e8394db"
slug: "/pt-br/docs/language/meta/quote-and-hygiene"
---

# `quote { ... }`, splicing e higiene {#quote-splicing-and-hygiene}

Verum expõe duas maneiras de construir código em tempo de compilação: o
template declarativo `quote { ... }` (a forma principal dentro de corpos de
`meta fn`) e a API imperativa `QuoteBuilder` / `TokenStream` (abordada em
[Construindo fluxos de tokens](#building-token-streams) e
[API de fluxo de tokens](./token-api)).

Esta página explica o quoting, cada operador de splice em `grammar/verum.ebnf`
e o **modelo de higiene por conjuntos de escopos** que evita captura acidental
de nomes.

## Início rápido {#quick-start}

Capture a grafia de token de um identificador em tempo de compilação com
`@stringify(...)` junto a um cálculo `@const` em tempo de compilação:

```verum
@const
fn slot_stride(count: Int, elem_bytes: Int) -> Int {
    count * elem_bytes
}

const FRAME_BYTES: Int = slot_stride(16, 8);

fn main() {
    let tag = @stringify(FRAME_BYTES);
    assert_eq(FRAME_BYTES, 128);
    assert(tag.len() > 0);
    print(f"meta-quote ok: {tag}={FRAME_BYTES}");
}
```

## `quote { ... }` — uma expressão de fluxo de tokens {#quote-a-token-stream-expression}

`quote { tokens }` avalia para um `TokenStream` contendo a árvore balanceada
de tokens dentro das chaves. Os tokens em quote são verificados sintaticamente
como uma árvore balanceada de tokens no momento do quote e têm seus tipos
verificados no local do splice após a expansão:

```verum
mount core.meta.token.TokenStream;

meta fn simple() -> TokenStream {
    quote {
        print("hello");
        let x = 42;
        x + 1
    }
}
```

### Quotes com múltiplos tokens {#multi-token-quotes}

Um quote pode produzir qualquer unidade gramatical válida no seu local de
splice alvo:

- **Quote de expressão**: `quote { x + 1 }`
- **Quote de instrução**: `quote { let y = f(); }`
- **Quote de item**: `quote { public fn g(x: Int) -> Int { x * 2 } }`
- **Quote de bloco**: `quote { { let a = 1; a + 1 } }`

Sintaxe de quote malformada ou formas de splice incompatíveis emitem `M400`
(`InvalidQuoteSyntax`), `M401` (`UnquoteOutsideQuote`), `M407`
(`InvalidTokenTree`) ou `M409` (`RepetitionMismatch`).

## Formas de splice {#splice-forms}

A gramática (`grammar/verum.ebnf` `quote_expr`) define cinco construções de
splice dentro de `quote { ... }`:

```ebnf
quote_expr          = 'quote' , [ quote_stage ] , '{' , token_tree , '}' ;
quote_stage         = '(' , stage_level , ')' ;
quote_interpolation = splice_operator , ( identifier | '{' , expression , '}' ) ;
splice_operator     = '$' , { '$' } ;
quote_repetition    = splice_operator , '[' , 'for' , pattern , 'in' , expression , '{' , token_tree , '}' , ']' ;
quote_stage_escape  = '$' , '(' , 'stage' , stage_level , ')' , '{' , expression , '}' ;
quote_lift          = 'lift' , '(' , expression , ')' ;
```

### `${expr}` — splice de expressão {#expr-expression-splice}

Avalia `expr` em tempo de compilação e insere os tokens resultantes por splice
no quote envolvente. Aceita `TokenStream`, `Token`, literais ou valores que
implementam `ToTokens`:

```verum
meta fn answer() -> TokenStream {
    let n: Int = 42;
    quote { let result = ${n}; }  // insere o literal 42 por splice
}
```

Quatro handles de AST fornecidos pelo compilador (`MetaExpr`,
`core.meta.contexts.Type`, `Item` e `Pattern`, além de `TokenStream`)
implementam `ToTokens` (`Statement` e `MetaBlock` não implementam `ToTokens`).
Chamar `to_tokens()` preserva a ordem dos tokens e os spans de origem (nota:
escreva o handle de sintaxe de tipo como `core.meta.contexts.Type`, pois `Type`
isolado nomeia um universo):

```verum
mount core.meta.contexts.{AstAccess, MetaExpr, ToTokens};
mount core.meta.token.TokenStream;

public meta fn expression(node: &MetaExpr) -> TokenStream using AstAccess {
    node.to_tokens()
}
```

### `$var` — atalho de identificador {#var-identifier-shorthand}

Atalho para `${var}` ao fazer splice de uma única vinculação de variável:

```verum
fn both_spellings(name: TokenStream) {
    let a = quote { let $name = 0; };
    let b = quote { let ${name} = 0; };
}
```

Use `${expr}` sempre que estiver fazendo splice de expressões compostas,
acessos a campos ou chamadas de método.

### `$[for pattern in iter { ... }]` — repetição {#for-pattern-in-iter-repetition}

Repete um template em quote sobre uma lista de tempo de compilação vinculada a
um identificador simples (`iter` deve ser um identificador, não uma chamada de
método como `fields.iter()`, e o corpo `{ ... }` expande como árvores de tokens
em quote brutas em vez de instruções do estágio 1):

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.TypeInfo;

meta fn derive_getters<T>() -> TokenStream using [TypeInfo] {
    let fields = TypeInfo.fields_of<T>();
    let type_tok = Token.ident(TypeInfo.name_of<T>());
    let mut methods = List<TokenStream>.new();

    for f in fields {
        let getter = Token.ident(f"get_{f.name}");
        let field_tok = Token.ident(f.name.clone());
        let ty_tok = Token.ident(f.type_name.clone());
        methods.push(quote {
            public fn $getter(&self) -> $ty_tok {
                self.$field_tok.clone()
            }
        });
    }

    quote {
        implement $type_tok {
            $[for m in methods { $m }]
        }
    }
}
```

Quando você precisar de separadores explícitos entre fluxos repetidos (como
vírgulas em uma lista de argumentos), construa uma `List<TokenStream>` e
combine-a com `core.meta.quote.join_with(streams, sep)`.

### Emissão condicional {#conditional-emission}

`quote` não introduz uma sintaxe separada `$[if ...]`. Compute fragmentos
condicionais com expressões `if` comuns de Verum e faça o splice do
`TokenStream` resultante:

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.{CompileDiag, Hygiene};

meta fn build_fn(debug_mode: Bool) -> TokenStream
    using [CompileDiag, Hygiene]
{
    let trace = if debug_mode {
        quote { print("entering foo"); }
    } else {
        TokenStream.empty()
    };
    quote {
        fn foo() -> Int {
            let x = 1;
            $trace
            x
        }
    }
}
```

### `$$var`, `$(stage N){ expr }` e `lift(expr)` — splices multiestágio {#var-stage-n-expr-and-lift-expr-multi-stage-splices}

`quote(M) { ... }` direciona para um estágio inferior explícito `M` (sempre
estritamente menor que o estágio envolvente — por exemplo `quote(1) { ... }`
dentro de `meta(2) fn`, e `quote(2) { ... }` dentro de `meta(3) fn`). Dentro
de quotes aninhados:

- `$var` faz splice no quote imediatamente envolvente (estágio `N - 1`).
- `$$var` cruza uma fronteira de quote externa (estágio `N - 2`); `$$$var`
  cruza duas, e assim por diante.
- `$(stage N){ expr }` avalia `expr` explicitamente no estágio `N`.
- `lift(expr)` eleva um valor de tempo de compilação no estágio atual para tokens.

Veja [Quoting multiestágio](./staging) para exemplos completos e aritmética de
estágios.

## Construindo fluxos de tokens {#building-token-streams}

`core.meta.quote.QuoteBuilder` constrói fluxos de tokens programaticamente.
Use `ident` para nomes e `keyword` para uma grafia de origem representada por
`core.meta.token.Keyword`. As grafias diferenciam maiúsculas de minúsculas:
`"fn"`, `"Some"` e `"mount"` produzem tokens de palavra-chave distintos.
`Keyword.from_name(&name)` retorna `Maybe.None` para uma grafia não reconhecida;
passar uma grafia não reconhecida diretamente para `QuoteBuilder.keyword` causa
pânico.

`new_spanned(span)` e `with_span(span)` definem o `MetaSpan` para folhas e
delimitadores de grupo recém-emitidos. `splice(stream)` preserva as árvores
fornecidas e seus spans originais. `operator("->")` emite dois tokens de
pontuação com `Spacing.Joint` no primeiro e `Spacing.Alone` no segundo.

```verum
mount core.meta.quote.QuoteBuilder;
mount core.meta.token.TokenStream;

fn declaration() -> TokenStream {
    let body = QuoteBuilder.new()
        .let_binding("copy", TokenStream.ident("input"))
        .build();
    QuoteBuilder.new()
        .function("read", TokenStream.ident("input"), TokenStream.ident("Int"), body)
        .build()
}
```

`core.meta.quote.join_with(streams, separator)` insere uma cópia do separador
entre fluxos vizinhos preservando as fronteiras de grupo. Com uma lista vazia,
retorna `TokenStream.empty()`; um singleton mantém seus tokens originais.

Em tempo de compilação, `QuoteBuilder.interpolate` converte um `T: ToTokens`
por meio de `to_tokens()` e faz splice do fluxo resultante. `QuoteBuilder.join`
recebe uma `List<T>` com a mesma restrição e emite pontuação separadora entre
os itens. Ambos os métodos exigem o contexto `AstAccess`.

## O modelo de higiene {#the-hygiene-model}

Verum implementa **higiene por conjuntos de escopos**
(`crates/verum_compiler/src/hygiene/`): todo identificador carrega um conjunto
de marcas de escopo opacas (`ScopeSet` / `SyntaxContext`). A resolução seleciona
a vinculação cujo conjunto de escopos é um subconjunto do conjunto de escopos
da referência, preferindo a correspondência mais específica.

### Marcas evitam captura acidental {#marks-prevent-accidental-capture}

Cada expansão de quote cunha uma marca nova. Vinculações introduzidas dentro de
um quote carregam essa marca e não podem colidir com vinculações no código do
chamador:

```verum
meta fn opaque_bind() -> TokenStream {
    quote {
        let y = 200;
        y
    }
}

fn caller() {
    let y = 100;
    // O `y` da macro e o `y` do chamador carregam conjuntos de escopos diferentes;
    // o `y` do chamador permanece 100.
}
```

### Identificadores inseridos por splice mantêm as marcas do chamador {#spliced-identifiers-keep-caller-marks}

Quando um chamador passa um identificador para uma macro e a macro faz splice
dele via `$name` ou `${name}`, o identificador mantém o conjunto de escopos de
sua origem para que continue resolvendo para a vinculação do chamador:

```verum
meta fn assign_to(name: TokenStream, val: Int) -> TokenStream {
    quote {
        $name = ${lift(val)};
    }
}
```

### Violações de higiene {#hygiene-violations}

Após a substituição de splice, o compilador verifica novamente os tokens
expandidos em busca de violações de higiene (`M402` `HygieneViolation`, `M404`
`ScopeResolutionFailed`, `M408` `CaptureNotDeclared`). Se uma macro precisa
referenciar uma vinculação do chamador, receba-a explicitamente como parâmetro
e faça o splice dela em vez de nomeá-la implicitamente dentro de `quote`.

### `Hygiene.gensym` {#hygiene-gensym}

Quando um quote introduz variáveis temporárias ou rótulos que devem permanecer
distintos entre invocações, solicite nomes novos ao contexto `Hygiene`:

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.Hygiene;

meta fn with_lock(body: TokenStream) -> TokenStream using [Hygiene] {
    let g = Token.ident(Hygiene.gensym("lock_guard"));
    let res = Token.ident(Hygiene.gensym("result"));
    quote {
        {
            let $g = self.lock.acquire();
            let $res = $body;
            drop($g);
            $res
        }
    }
}
```

`Hygiene.gensym(base)` retorna um nome `Text` único garantido contra colisões
com código do usuário ou outras expansões. Para código multiestágio,
`Hygiene.stage_unique_ident(base)` incorpora informações de estágio para que
os nomes permaneçam distintos através das fronteiras de estágio.

### `Hygiene.call_site()`, `def_site()` e `mixed_site()` {#hygiene-callsite-defsite-and-mixedsite}

Todos os três retornam um `MetaSpan`:

- **`Hygiene.call_site()`** — localização no código-fonte e contexto de higiene
  onde a macro foi invocada. Use para diagnósticos do lado do chamador.
- **`Hygiene.def_site()`** — localização e contexto de higiene onde a macro foi
  definida. Use para auxiliares internos da macro e erros internos.
- **`Hygiene.mixed_site()`** — localização do local de chamada com semântica de
  resolução do local de definição.

## Depuração de quotes e rastros de expansão {#quote-debugging-and-expansion-traces}

Dentro de uma `meta fn`, emita migalhas diagnósticas com
`CompileDiag.emit_note(...)` para inspecionar tokens e spans gerados durante a
compilação. (Uma flag `--show-expansions` na CLI não está implementada
atualmente em `verum build` ou `verum check`.)

### Rastro de expansão programático {#programmatic-expansion-trace}

Ferramentas de compilação e testes que acionam `QuoteExpander` diretamente
podem habilitar `ExpansionConfig.debug_bindings = true` (padrão `false`, zero
alocação quando desabilitado) para registrar um rastro em ordem de seis pontos
de controle de higiene:

| Tipo de evento | Registrado quando |
|----------------|-------------------|
| `EnterQuote` | `enter_quote` aumenta a profundidade de aninhamento do quote |
| `ExitQuote` | `exit_quote` diminui a profundidade de aninhamento do quote |
| `Binding(BindingKind)` | `process_binding` registra `Variable`, `Parameter`, `Function`, `Type`, `Macro`, `Pattern` ou `Label` |
| `Reference` | `process_reference` processa o uso de um identificador |
| `Splice` | Um splice `$name` resolve para uma busca de vinculação |
| `Lift` | Uma expressão `lift(expr)` é processada |

Cada `DebugBindingEvent` carrega `kind`, `name`, `span` e `depth`, expostos via
`debug_bindings_log()` (empréstimo) e `take_debug_bindings_log()` (drenagem).

## Exemplo prático — gerador higiênico de getter/setter {#worked-example-hygienic-getter-setter-generator}

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.{TypeInfo, AstAccess, Hygiene};

@derive_macro("Accessors")
public meta fn derive_accessors<T>() -> TokenStream
    using [TypeInfo, AstAccess, Hygiene]
{
    let type_tok = Token.ident(TypeInfo.name_of<T>());
    let fields = TypeInfo.fields_of<T>();
    let mut accessors = List<TokenStream>.new();

    for f in fields {
        let getter = Token.ident(f"get_{f.name}");
        let setter = Token.ident(f"set_{f.name}");
        let field_tok = Token.ident(f.name.clone());
        let ty_tok = Token.ident(f.type_name.clone());
        let param = Token.ident(Hygiene.gensym("value"));
        accessors.push(quote {
            public fn $getter(&self) -> &$ty_tok {
                &self.$field_tok
            }

            public fn $setter(&mut self, $param: $ty_tok) {
                self.$field_tok = $param;
            }
        });
    }

    quote {
        implement $type_tok {
            $[for item in accessors { $item }]
        }
    }
}
```

## Veja também {#see-also}

- **[Modelo de compilação](./compilation-model)** — quando a expansão de quote
  executa.
- **[Tipos de macros](./macro-kinds)** — como quotes se encaixam em cada tipo
  de macro.
- **[Estagiamento](./staging)** — quotes multiestágio, `lift` e escapes `$$`.
- **[API de fluxo de tokens](./token-api)** — `TokenStream`, `Token`,
  `MetaSpan` e `CompileDiag`.
- **[Diagnósticos](./error-codes)** — códigos de quote e higiene `M400`–`M409`.
