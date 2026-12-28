---
sidebar_position: 6
title: "API de Fluxo de Tokens"
description: "Os tipos TokenStream, Token, Literal, TokenGroup, MetaSpan, CompileDiag e core.meta.reflection distribuídos na biblioteca padrão de Verum."
locale: "pt-br"
canonicalId: "language/meta/token-api"
canonicalSha256: "f5336af23ef842ee"
slug: "/pt-br/docs/language/meta/token-api"
---

# A API de fluxo de tokens {#the-token-stream-api}

`quote { ... }` é a forma declarativa de construir sintaxe. Quando uma função
meta precisa inspecionar tokens de entrada, manipular spans, consultar metadados
de tipo ou emitir diagnósticos estruturados, ela usa os módulos da biblioteca
padrão sob `core.meta`:

| Módulo | Declarações principais |
|--------|------------------------|
| `core.meta.token` | `TokenStream`, `TokenTree`, `Token`, `TokenKind`, `TokenGroup`, `Delimiter`, `Spacing`, `Keyword`, `Literal`, `StringKind`, `LexError` |
| `core.meta.quote` | `QuoteBuilder`, `GroupBuilder`, `QuotePart`, `join_with`, `parens`, `braces`, `brackets` |
| `core.meta.span` | `MetaSpan`, `SpanFlags`, `SourceLocation`, `SpanRange`, `MultiSpan` |
| `core.meta.reflection` | `TypeKind`, `FieldInfo`, `VariantInfo`, `VariantKind`, `GenericParam`, `ProtocolInfo`, `FunctionInfo`, `ParamInfo`, `Visibility`, `FieldOffset` |
| `core.meta.attribute` | `Attribute`, `AttributeArg`, `MetaAttributeValue`, `CfgPredicate`, `DeriveInfo`, `ReprInfo` |
| `core.meta.contexts` | Quatorze contextos meta (`TypeInfo`, `AstAccess`, `CompileDiag`, `Hygiene`, `BuildAssets`, `MetaRuntime`, `MacroState`, `StageInfo`, `CodeSearch`, `ProjectInfo`, `SourceMap`, `Schema`, `DepGraph`, `MetaBench`), handles opacos de AST (`MetaExpr`, `core.meta.contexts.Type`, `Item`, `Pattern`, `Statement`, `MetaBlock`) e `ToTokens` |

## Início rápido {#quick-start}

```verum
mount core.meta.token.{TokenStream, Delimiter};

fn build_and_inspect_tokens() {
    let head = TokenStream.ident("point");
    let parsed = TokenStream.from_str("x + y").unwrap();
    let grouped = parsed.wrap(Delimiter.Parenthesis);
    let combined = head + grouped;
    assert(!combined.is_empty());
    assert_eq(combined.len(), 2);
    assert(combined.flatten().len() >= 4);
}
```

## O modelo de dados {#the-data-model}

A metaprogramação inspeciona a sintaxe em dois níveis:

1. **Árvores de tokens (`core.meta.token`)** — sequências balanceadas de itens
   `TokenTree` (`Leaf(Token)` ou `Grouped(TokenGroup)`). Produzidas por
   `quote { ... }`, `QuoteBuilder` e `TokenStream.from_str(...)`.
2. **Reflexão e handles opacos de AST (`core.meta.reflection` e `AstAccess`)**
   — registros estruturados de reflexão (`FieldInfo`, `VariantInfo`,
   `FunctionInfo`, `ProtocolInfo`, `TypeKind`) retornados por `TypeInfo`, ao
   lado de handles opacos de AST do compilador (`MetaExpr`,
   `core.meta.contexts.Type`, `Item`, `Pattern`, `Statement`, `MetaBlock`)
   analisados e visitados por meio de `AstAccess`.

:::info{title="Sem família separada de structs Ident, Punct ou *Ast"}

Identificadores e pontuação são variantes de `TokenKind` em `Token`
(`TokenKind.Ident(Text)` e `TokenKind.Punct(Char, Spacing)`), não tipos struct
autônomos. Da mesma forma, não há structs públicos `FnAst`, `TypeAst`,
`BlockAst` ou `Quotable` em `core.meta`: use `Token` / `TokenStream` para
tokens, `ToTokens` para conversão em tokens, handles de `AstAccess` (`MetaExpr`,
`Item`, `MetaBlock`, …) para nós de AST analisados e `core.meta.reflection`
(`FunctionInfo`, `FieldInfo`, `VariantInfo`) para metadados estruturados.

:::

## `TokenStream` {#tokenstream}

`TokenStream` é uma sequência ordenada de valores `TokenTree` que carrega um
`MetaSpan` abrangente (`core.meta.token`):

```verum
public type TokenTree is
    | Leaf(Token)
    | Grouped(TokenGroup);

public type TokenStream is {
    tokens: List<TokenTree>,
    span: MetaSpan,
};
```

### Operações principais {#core-operations}

| Método | Retorna | Finalidade |
|--------|---------|------------|
| `TokenStream.empty()` | `TokenStream` | Cria um fluxo vazio |
| `TokenStream.from_token(token)` / `.from_tree(tree)` | `TokenStream` | Única folha ou árvore de tokens |
| `TokenStream.from_trees(trees)` | `TokenStream` | Assume a posse de uma `List<TokenTree>` ordenada |
| `TokenStream.ident(name)` / `.literal(lit)` / `.punct(ch, sp)` | `TokenStream` | Construtores convenientes de fluxo com um único token |
| `TokenStream.from_str(source)` | `Result<TokenStream, LexError>` | Faz análise léxica de uma string fonte `Text` em tokens |
| `stream.is_empty()` / `.len()` / `.span()` | `Bool` / `Int` / `MetaSpan` | Tamanho do fluxo e span abrangente |
| `stream.push(tree)` / `.append(other)` / `.prepend(other)` | `TokenStream` | Consome e combina fluxos (também aceita `+` via `Add`) |
| `stream.first()` / `.last()` | `Maybe<&TokenTree>` | Empresta a primeira ou a última árvore de nível superior |
| `stream.trees()` / `.trees_mut()` | `&List<TokenTree>` / `&mut List<TokenTree>` | Empresta árvores de nível superior na ordem do código-fonte |
| `stream.into_trees()` | `List<TokenTree>` | Consome o fluxo em suas árvores de nível superior |
| `stream.clone()` | `TokenStream` | Copia profundamente o fluxo e grupos aninhados com spans |
| `stream.to_trees()` | `List<TokenTree>` | Copia cada árvore, delimitador, folha e span |
| `stream.flatten()` | `List<Token>` | Copia todos os tokens folha na ordem do código-fonte através de grupos aninhados |
| `stream.take(n)` / `.skip(n)` / `.split_at(index)` | `TokenStream` / `(TokenStream, TokenStream)` | Fatia ou divide nos limites de árvore de nível superior |
| `stream.wrap(delimiter)` | `TokenStream` | Envolve o fluxo em um `TokenGroup` |
| `stream.map(f)` / `.filter(p)` / `.filter_map(f)` | `TokenStream` | Transforma árvores de nível superior na ordem do código-fonte |
| `stream.with_span(span)` | `TokenStream` | Aplica `span` ao fluxo e às suas árvores |

### Combinando fluxos de tokens {#combining-token-streams}

`TokenStream` implementa `Add` (`a + b`) e pode ser inserido diretamente por
splice em `quote { ... }`:

```verum
let preamble = quote { let step = 1; };
let body = quote { compute(x + step) };
let full = quote { $preamble $body };
```

### Analisando texto lexicamente em tokens {#lexing-text-into-tokens}

`TokenStream.from_str(source: Text) -> Result<TokenStream, LexError>` executa
apenas o analisador léxico. Ele para na primeira sequência léxica inválida, sem
verificar a gramática de nível superior; passe o fluxo resultante para
`AstAccess.parse_expr` ou `AstAccess.parse_item` para validar a gramática:

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.BuildAssets;

meta fn load_tokens() -> TokenStream using [BuildAssets] {
    match BuildAssets.load_text("codegen/fragment.vr") {
        Result.Ok(raw) => match TokenStream.from_str(raw) {
            Result.Ok(ts) => ts,
            Result.Err(_) => TokenStream.empty(),
        },
        Result.Err(_) => TokenStream.empty(),
    }
}
```

## `Token`, `TokenKind` e `Spacing` {#token-tokenkind-and-spacing}

Uma folha em uma `TokenTree` é um `Token { kind: TokenKind, span: MetaSpan }`:

```verum
public type TokenKind is
    | Ident(Text)
    | Kw(Keyword)
    | Lit(Literal)
    | Punct(Char, Spacing)
    | DocComment(Text)
    | Eof;

public type Spacing is
    | Joint   // seguido imediatamente por outra pontuação (ex.: `-` em `->`)
    | Alone;  // separado dos tokens seguintes
```

### Construtores e acessores em `Token` {#constructors-and-accessors-on-token}

| Método | Retorna | Finalidade |
|--------|---------|------------|
| `Token.ident(name)` / `Token.ident_spanned(name, span)` | `Token` | Cria um token de identificador |
| `Token.keyword(kw)` | `Token` | Cria um token de palavra-chave |
| `Token.literal(lit)` | `Token` | Cria um token literal |
| `Token.punct(ch, spacing)` | `Token` | Cria um token de pontuação |
| `token.is_ident()` / `token.as_ident()` | `Bool` / `Maybe<Text>` | Testa e extrai um nome de identificador |
| `token.is_keyword()` / `token.as_keyword()` | `Bool` / `Maybe<Keyword>` | Testa e extrai uma palavra-chave |
| `token.is_literal()` / `token.as_literal()` | `Bool` / `Maybe<&Literal>` | Testa e empresta um payload literal |
| `token.is_punct()` / `token.as_punct()` | `Bool` / `Maybe<(Char, Spacing)>` | Testa e extrai pontuação |
| `token.with_span(span)` | `Token` | Substitui o `MetaSpan` do token |

Para construir nomes de identificadores higiênicos novos, chame
`Hygiene.gensym("prefix")` ou `Hygiene.stage_unique_ident("prefix")` (ambos
retornam `Text`), e então envolva com `Token.ident(...)` ou
`TokenStream.ident(...)`.

## `Literal` {#literal}

Empreste o payload literal de um token com `token.as_literal()`. Os
construtores `Literal.int`, `Literal.float`, `Literal.string`, `Literal.char` e
`Literal.bool` constroem literais padrão; `Literal.raw_string` e
`Literal.format_string` preservam metadados do tipo de string.

| Acessor | Resultado |
|---------|-----------|
| `literal.as_int()` | `Maybe<Int>` |
| `literal.as_float()` | `Maybe<Float64>` |
| `literal.as_string()` | `Maybe<&Text>` (emprestado do literal) |

Cada acessor retorna `Maybe.None` para outros tipos de literal. Faça
correspondência de padrões com `Literal.Char(c)` e `Literal.Bool(b)`
diretamente para literais de caractere e booleanos. O `Token` envolvente carrega
o `MetaSpan` de origem.

## `TokenGroup` e `Delimiter` {#tokengroup-and-delimiter}

Um `TokenGroup` representa um subfluxo delimitado e balanceado:

```verum
public type Delimiter is
    | Parenthesis   // ( ... )
    | Brace         // { ... }
    | Bracket       // [ ... ]
    | Invisible;    // agrupamento sem delimitadores visíveis

public type TokenGroup is {
    delimiter: Delimiter,
    tokens: TokenStream,
    span: MetaSpan,
};
```

`Delimiter.Invisible` preserva a precedência de operadores durante a expansão
sem introduzir parênteses visíveis em diagnósticos ou na saída formatada. Use
`group.delimiter()`, `group.tokens()`, `group.tokens_mut()` e
`group.into_tokens()` para inspecionar ou desembrulhar grupos.

## `AstAccess` e handles opacos de AST {#astaccess-and-opaque-ast-handles}

`core.meta.contexts.AstAccess` analisa valores `TokenStream` em handles opacos
do compilador (`MetaExpr`, `core.meta.contexts.Type`, `Item`, `Pattern`,
`Statement`, `MetaBlock`), oferece suporte à análise com recuperação de erros
(`parse_*_recovery`), visitação de AST (`visit_expr`, `visit_type`,
`visit_item`, `visit_all_exprs`) e formatação legível (`pretty_print`,
`pretty_print_expr`, `pretty_print_type`).

Quatro desses tipos de handle (`MetaExpr`, `core.meta.contexts.Type`, `Item` e
`Pattern`, junto com `TokenStream`) implementam `ToTokens`
(`meta fn to_tokens(&self) -> TokenStream using AstAccess`), preservando a
ordem original dos tokens e os spans (`Statement` e `MetaBlock` não implementam
`ToTokens`).

## Reflexão — `TypeInfo` e `core.meta.reflection` {#reflection-typeinfo-and-core-meta-reflection}

Use `TypeInfo` ao inspecionar um parâmetro de tipo genérico `T` em tempo de
compilação:

| Método | Retorna |
|--------|---------|
| `TypeInfo.name_of<T>()` | Nome canônico do tipo separado por pontos (`Text`) |
| `TypeInfo.simple_name_of<T>()` | Nome não qualificado do tipo (`Text`) |
| `TypeInfo.module_of<T>()` | Caminho do módulo definidor (`Text`) |
| `TypeInfo.kind_of<T>()` | `TypeKind` (`Struct`, `Enum`, `Newtype`, `Unit`, `Protocol`, `Tuple`, `Array`, …) |
| `TypeInfo.fields_of<T>()` | `List<FieldInfo>` |
| `TypeInfo.variants_of<T>()` | `List<VariantInfo>` |
| `TypeInfo.generics_of<T>()` | `List<GenericParam>` |
| `TypeInfo.protocols_of<T>()` | `List<ProtocolInfo>` |
| `TypeInfo.implements<T, P>()` | `Bool` |
| `TypeInfo.attributes_of<T>()` | `List<Attribute>` |
| `TypeInfo.functions_of<T>()` | `List<FunctionInfo>` |
| `TypeInfo.is_copy<T>()` / `.is_send<T>()` / `.is_sync<T>()` / `.is_sized<T>()` | `Bool` |
| `TypeInfo.memory_layout_of<T>()` / `.field_offset<T>(name)` | `List<FieldOffset>` / `Maybe<FieldOffset>` |
| `T.size` / `T.alignment` / `T.stride` | `Int` (propriedades de tipo) |

`FieldInfo` e `VariantInfo` carregam `name`, `index`, `attributes`, `doc` e
`span`, além de `has_attribute(name)` e `get_attribute(name) -> Maybe<&Attribute>`
(retornando o primeiro atributo correspondente na ordem do código-fonte). Um
nome de campo vazio ou um nome decimal ASCII identifica um campo de tupla.

`ProtocolInfo.all_methods()` empresta métodos obrigatórios seguidos de métodos
fornecidos em ordem. `FunctionInfo.self_param()` empresta o receptor quando
presente e `non_self_params()` empresta os parâmetros restantes.
`VariantInfo.pattern()`, `FunctionInfo.signature()` e
`LifetimeParam.declaration()` retornam `Text` próprio.

### Verificando restrições antes de emitir {#checking-constraints-before-emitting}

```verum
if !TypeInfo.implements<T, Copy>() {
    CompileDiag.emit_error(
        f"cannot derive TriviallyCopyable for {TypeInfo.name_of<T>()}: not Copy",
        Hygiene.call_site(),
    );
    return TokenStream.empty();
}
```

## `MetaSpan` {#metaspan}

Tokens, atributos e registros de reflexão carregam um `MetaSpan` de
`core.meta.span` (distinto de `core.tracing.data.Span`). Chame `location()`
para resolver um `MetaSpan` para uma `SourceLocation` (arquivo, linha, coluna,
deslocamento) quando a informação de origem estiver disponível.

| Método | Retorna | Finalidade |
|--------|---------|------------|
| `MetaSpan.call_site()` | `MetaSpan` | Local de invocação da macro |
| `MetaSpan.def_site()` | `MetaSpan` | Local de definição da macro |
| `MetaSpan.mixed_site()` | `MetaSpan` | Localização do local de chamada com higiene do local de definição |
| `MetaSpan.synthetic()` | `MetaSpan` | Span sintético sem posição no código-fonte |
| `span.location()` | `Maybe<SourceLocation>` | Arquivo, linha, coluna, deslocamento (quando não sintético) |
| `span.start()` / `span.end()` | `Int` | Deslocamentos em bytes |
| `span.len()` / `span.is_empty()` | `Int` / `Bool` | Largura em bytes |
| `span.join(other)` | `MetaSpan` | Menor span abrangente |
| `span.subspan(start, end)` | `Maybe<MetaSpan>` | Subspan semiaberto mais estreito |
| `span.source_text()` | `Maybe<Text>` | Texto-fonte coberto pelo span |
| `span.overlaps(other)` / `.contains(other)` | `Bool` | Predicados de intervalo |
| `span.is_expansion()` / `.is_synthetic()` | `Bool` | Flags de origem |
| `span.resolved_at_call_site()` / `.resolved_at_def_site()` | `MetaSpan` | Reetiqueta a higiene do span |

Quando chamados em código comum de tempo de execução, os quatro construtores de
local retornam spans sintéticos com identidades de higiene distintas
(`call_site()`, `def_site()` e `mixed_site()` são distintos; `synthetic()`
compartilha a identidade de higiene do local de chamada). Para spans de tempo de
execução sem localização, `a.join(b)` retorna um span com a higiene de `a`, e
`a.subspan(0, 0)` retorna `Maybe.Some(...)` enquanto qualquer outro intervalo
retorna `Maybe.None`.

Sempre faça correspondência de padrões em `location()` e `source_text()`
porque spans sintéticos não possuem arquivo nem bytes de código-fonte:

```verum
match span.location() {
    Maybe.Some(loc) => print(loc.display()),
    Maybe.None => print("<synthetic>"),
}
```

### Iterando spans de diagnóstico (`MultiSpan`) {#iterating-diagnostic-spans-multispan}

`MultiSpan.iter()` retorna um snapshot próprio produzindo o span primário
primeiro com rótulo `Maybe.None`, seguido pelos spans rotulados em ordem de
inserção. Mutar o `MultiSpan` original não afeta um iterador existente; use
`into_iter()` ao transferir a posse.

## Diagnósticos — `CompileDiag` {#diagnostics-compilediag}

`core.meta.contexts.CompileDiag` é a superfície de diagnóstico para funções meta:

```verum
CompileDiag.emit_error(message: Text, span: MetaSpan);
CompileDiag.emit_warning(message: Text, span: MetaSpan);
CompileDiag.emit_note(message: Text, span: MetaSpan);
CompileDiag.emit_help(message: Text, span: MetaSpan);
CompileDiag.emit_error_with_code(code: Text, message: Text, span: MetaSpan);
CompileDiag.emit_warning_with_code(code: Text, message: Text, span: MetaSpan);
CompileDiag.has_errors() -> Bool;
CompileDiag.error_count() -> Int;
CompileDiag.warning_count() -> Int;
```

Não há `abort`: emita um erro e retorne `TokenStream.empty()` para que
múltiplos diagnósticos possam se acumular em um único passo de compilação.

### Diagnósticos estruturados (`DiagnosticBuilder`) {#structured-diagnostics-diagnosticbuilder}

```verum
CompileDiag.diagnostic()
    .error("unsupported variant")
    .code("E9001")
    .primary_span(v.span, "this variant uses a tuple shape")
    .secondary_span(t.span, "this generator only handles records")
    .help("convert the variant to a record")
    .emit();
```

Use `.warning(...)` para diagnósticos não fatais e
`.suggest(message, span, replacement)` para ações de código aplicáveis por
máquina.

## Exemplo prático — extraindo e validando um literal de fluxo de tokens {#worked-example-extracting-and-validating-a-token-stream-literal}

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.{AstAccess, CompileDiag, Hygiene};

fn text_literal_of(ts: &TokenStream) -> Maybe<Text> {
    let tree = ts.first()?;
    let token = tree.as_token()?;
    let literal = token.as_literal()?;
    let text = literal.as_string()?;
    Maybe.Some(text.clone())
}

type ParsedSql is { canonical: Text, bind_params: List<BindParam> };

implement ParsedSql {
    fn to_canonical_sql(&self) -> Text { self.canonical.clone() }
}

public meta fn check_sql(tokens: TokenStream) -> TokenStream
    using [AstAccess, CompileDiag, Hygiene]
{
    let text = match text_literal_of(&tokens) {
        Maybe.Some(t) => t,
        Maybe.None => {
            CompileDiag.emit_error(
                "expected a single string literal argument",
                Hygiene.call_site(),
            );
            return TokenStream.empty();
        }
    };

    let parsed = match SqlParser.parse(&text) {
        Result.Ok(ast) => ast,
        Result.Err(err) => {
            CompileDiag.diagnostic()
                .error(err.message.clone())
                .primary_span(err.span, err.hint.clone())
                .help("check the query against the configured SQL dialect")
                .emit();
            return TokenStream.empty();
        }
    };

    // Valida a sintaxe dos parâmetros de vinculação (todos os erros coletados em um passo).
    // A resolução de escopo acontece depois, na verificação de tipos do Passo 3.
    for param in parsed.bind_params.iter() {
        if TokenStream.from_str(param.name.clone()) is Result.Err(_) {
            CompileDiag.emit_error(
                f"SQL bind parameter :{param.name} is not a valid Verum identifier",
                param.span,
            );
        }
    }

    quote {
        Database.execute(${lift(parsed.to_canonical_sql())})
    }
}
```

## Veja também {#see-also}

- **[Modelo de compilação](./compilation-model)** — quando as funções meta
  executam.
- **[Tipos de macros](./macro-kinds)** — as quatro formas de macro.
- **[Quote e higiene](./quote-and-hygiene)** — `quote { ... }` e
  `QuoteBuilder`.
- **[`stdlib → meta`](/pt-br/docs/stdlib/meta)** — referência completa da API
  para todos os quatorze contextos meta.
- **[Diagnósticos](./error-codes)** — códigos de erro meta e avisos do linter.
