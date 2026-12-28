---
sidebar_position: 1
title: Gramática (EBNF)
description: A gramática léxica e sintática completa de Verum — a especificação oficial.
locale: "pt-br"
canonicalId: "reference/grammar-ebnf"
canonicalSha256: "77cd440f464c49cc"
slug: "/pt-br/docs/reference/grammar-ebnf"
---

# Gramática — EBNF {#grammar-ebnf}

A gramática formal (`grammar/verum.ebnf`) define a sintaxe de superfície completa
de Verum; todo analisador sintático, integração de IDE e ferramenta de prova no
projeto está em conformidade com ela.

:::info{title="Especificação oficial"}
Versão 3.0 — Especificação Formal da Gramática.
Todos os analisadores sintáticos, ferramentas de IDE e ferramentas de prova estão em conformidade com `grammar/verum.ebnf`.
:::

## Início rápido {#quick-start}

Veja as produções EBNF centrais do Verum (tipo soma `type ... is`, expressão `match`,
literal de formatação `f"..."` e `fn main()`) funcionando em conjunto em um único arquivo:

```verum
type TokenKind is Ident(Text) | Number(Int);

fn format_tok(tok: &TokenKind) -> Text {
    match tok {
        TokenKind.Ident(name) => f"ident:{name}",
        TokenKind.Number(n) => f"num:{n}",
    }
}

fn main() {
    let a = TokenKind.Ident("main");
    let b = TokenKind.Number(42);
    assert_eq(format_tok(&a), "ident:main");
    assert_eq(format_tok(&b), "num:42");
    print(f"grammar-ebnf ok: {format_tok(&a)}, {format_tok(&b)}");
}
```

## Convenções de leitura {#reading-conventions}

A gramática usa **EBNF no estilo ISO** com estes metassímbolos:

| Notação | Significado |
|---|---|
| `=` | definição de regra |
| `,` | concatenação |
| `\|` | alternância |
| `[...]` | opcional (zero ou um) |
| `{...}` | repetição (zero ou mais) |
| `(...)` | agrupamento |
| `'literal'` ou `"literal"` | símbolo terminal |
| `..` | intervalo de caracteres (por exemplo, `'a'..'z'`) |
| `(* ... *)` | comentário no código-fonte |
| `epsilon` | produção vazia |

Os nomes das regras são escritos em **`snake_case`**. Os terminais são delimitados por aspas.

## Princípios de design codificados na gramática {#design-principles-encoded-in-the-grammar}

Cada produção reflete uma decisão deliberada da linguagem. Seis delas permeiam toda a especificação:

1. **Vocabulário reservado nuclear mínimo** — `let`, `fn` e `is` são as 3
   palavras-chave reservadas nucleares, com 51 tokens adicionais recusados na
   posição de vinculação de variável (54 identificadores não vinculáveis no total);
   todas as demais palavras-chave são contextuais. Veja [Palavras-chave](/pt-br/docs/reference/keywords).
2. **Definições de tipos unificadas** — `type T is …` abrange registros, variantes,
   protocolos, tipos sigma, tipos indutivos/coindutivos, aliases e tipos
   existenciais.
3. **Sistema de contextos explícito** — `using [...]` declara os contextos de
   tempo de execução dos quais uma função depende.
4. **Referências em três níveis** — `&T`, `&checked T`, `&unsafe T`.
5. **Sem macros com sufixo `!`** — toda construção em tempo de compilação usa `@`.
6. **O operador `is` substitui macros de teste de padrão** — padrões são cidadãos
   de primeira classe em expressões (`value is Some(x)`).

---

## Camada 1 — Gramática Léxica {#layer-1-lexical-grammar}

### 1.1 Espaços em branco e comentários {#1-1-whitespace-and-comments}

```ebnf
whitespace      = ' ' | '\t' | '\r' | '\n' ;
line_comment    = '//' , { char_except_newline } , '\n' ;
block_comment   = '/*' , { char_except_star_slash } , '*/' ;
comment         = line_comment | block_comment ;
```

Comentários de bloco **aninhados** são permitidos até profundidade arbitrária (`/* externo /* interno */ ainda externo */`),
rastreados iterativamente com espaço de pilha `O(1)` pelo scanner nativo em Rust puro
(`crates/verum_lexer/src/scanner.rs`, `Scanner::skip_trivia`).
Comentários de documentação são açúcar sintático de superfície (`///` → `@doc("…")`).

### 1.2 Identificadores {#1-2-identifiers}

```ebnf
ident_start     = letter | '_' ;
ident_continue  = letter | digit | '_' ;
identifier      = ident_start , { ident_continue } ;
type_param_name = uppercase_letter , { ident_continue } ;
```

`letter` e `digit` admitem Unicode (`unicode_letter`, `unicode_digit`)
além de ASCII — o código-fonte Verum é totalmente compatível com Unicode.
Nomes de parâmetros de tipo seguem convencionalmente o padrão UpperCamelCase.

### 1.3 Palavras-chave {#1-3-keywords}

#### Reservadas nucleares (3) {#core-reserved-3}

```ebnf
reserved_keyword = 'let' | 'fn' | 'is' ;
```

Esses três tokens nucleares são reservados em toda parte e nunca podem ser usados
como identificadores.

#### Grupos de palavras-chave da gramática e `lexer_only_reserved` {#grammar-keyword-groups-and-lexeronlyreserved}

```ebnf
primary_keyword     = 'type' | 'where' | 'using' ;
control_flow        = 'if' | 'else' | 'match' | 'return'
                    | 'for' | 'while' | 'loop' | 'break' | 'continue' ;
async_keywords      = 'async' | 'await' | 'spawn' | 'defer' | 'errdefer'
                    | 'try' | 'yield' | 'throws' | 'select' | 'nursery' ;
modifiers           = 'pub' | 'mut' | 'const' | 'unsafe' | 'pure' ;
ffi_keywords        = 'ffi' ;
module_keywords     = 'module' | 'mount' | 'implement' | 'context' | 'protocol' | 'extends' ;
additional_keywords = 'self' | 'super' | 'cog' | crate_alias | 'static' | 'meta'
                    | 'provide' | 'finally' | 'recover' | 'invariant'
                    | 'decreases' | 'stream' | 'tensor' | 'affine' | 'linear'
                    | 'public' | 'internal' | 'protected'
                    | 'ensures' | 'requires' | 'result' | 'some' ;
proof_keywords      = 'theorem' | 'lemma' | 'axiom' | 'corollary' | 'proof' | 'calc'
                    | 'have' | 'show' | 'suffices' | 'obtain' | 'by' | 'qed'
                    | 'induction' | 'cases' | 'contradiction' | 'forall' | 'exists' ;

(* Tokens do lexer reservados na posição de vinculação que não pertencem aos grupos acima *)
lexer_only_reserved = 'as' | 'checked' | 'cofix' | 'coinductive' | 'extern'
                    | 'false' | 'in' | 'inductive' | 'inject' | 'lift'
                    | 'move' | 'private' | 'quote' | 'ref' | 'throw'
                    | 'true' | 'typeof' | 'unknown' | 'view' | 'with' ;

keyword             = reserved_keyword | primary_keyword | control_flow
                    | async_keywords | modifiers | ffi_keywords
                    | module_keywords | additional_keywords | proof_keywords
                    | lexer_only_reserved ;
```

Na posição de vinculação de variável (`let <name> = ...`, parâmetros de função e
vinculações de padrão), **54 identificadores são não vinculáveis**:

- As **3 palavras-chave reservadas nucleares**: `let`, `fn`, `is`.
- **45 palavras-chave adicionais rejeitadas com `error<E071>`** em
  `crates/verum_fast_parser/src/pattern.rs` (48 palavras-chave `E071` no total,
  incluindo palavras de fluxo de controle, `view`, `checked`, `async`, `move`, `in`,
  `as`, `type`, `where`, `with`, `const`, `static`, `unsafe`, `public`,
  `pub`, `private`, `mount`, `try`, `throw`, `throws`, `defer`, `errdefer`,
  `finally`, `ffi`, `extern`, `affine`, `linear`, `tensor`, `inductive`,
  `coinductive`, `cofix`, `decreases`, `inject`, `quote`, `lift`, `typeof`,
  `unknown`).
- **6 tokens especiais de padrão, literal ou receptor**: `mut`, `ref`, `true`,
  `false`, `self`, `Self`.

Veja [Palavras-chave](/pt-br/docs/reference/keywords) para a classificação completa em
3 níveis de todas as palavras-chave reservadas, não vinculáveis e contextuais.

`default` não é uma palavra-chave do lexer — é analisada como um identificador comum e
verificada contextualmente dentro de `impl_item` para que `fn default()` e `T.default()`
sejam analisados sem conflito. `cog` é a palavra-chave canônica de módulo raiz; `crate_alias = 'crate'`
gera o mesmo token léxico por compatibilidade.

### 1.4 Literais {#1-4-literals}

#### 1.4.1 Numéricos {#1-4-1-numeric}

```ebnf
decimal_lit     = dec_digit , { dec_digit | '_' } ;
hexadecimal_lit = '0x' , hex_digit , { hex_digit | '_' } ;
octal_lit       = '0o' , oct_digit , { oct_digit | '_' } ;
binary_lit      = '0b' , bin_digit , { bin_digit | '_' } ;

int_suffix      = 'i8' | 'i16' | 'i32' | 'i64' | 'i128' | 'isize'
                | 'u8' | 'u16' | 'u32' | 'u64' | 'u128' | 'usize' ;
float_suffix    = 'f32' | 'f64' ;

integer_lit     = ( decimal_lit | hexadecimal_lit | octal_lit | binary_lit )
                , [ int_suffix ] ;
float_lit       = decimal_lit , '.' , decimal_lit , [ exponent ] , [ float_suffix ] ;
exponent        = ( 'e' | 'E' ) , [ '+' | '-' ] , decimal_lit ;
```

Sublinhados são permitidos em qualquer lugar dentro dos dígitos (`1_000_000`); não é
necessário sublinhado antes de um sufixo decimal, octal ou binário (`42i32`).
Literais hexadecimais usam um sublinhado antes do sufixo (`0xFF_u8`) para evitar
ambiguidade com dígitos hexadecimais. O lexer também suporta pontos flutuantes
científicos sem ponto decimal (`1e10`) e pontos flutuantes hexadecimais IEEE 754 (`0x1.8p10`).

#### 1.4.2 Texto, bytes e caracteres {#1-4-2-text-bytes-and-characters}

Verum possui **duas formas literais de texto** (intencionalmente mínimas):

```ebnf
plain_string    = '"' , { string_char | escape_seq } , '"' ;
raw_multiline   = '"""' , raw_multiline_content , '"""' ;
string_lit      = plain_string | raw_multiline ;

byte_string_lit = 'b' , '"' , { byte_string_char | byte_escape_seq } , '"' ;
byte_lit        = 'b' , "'" , ( byte_string_char | byte_escape_seq ) , "'" ;
char_lit        = "'" , ( char | escape_seq ) , "'" ;
```

Aspas triplas (`"""..."""`) são **sempre brutas (raw) e com suporte a múltiplas linhas**. Para incorporar
`"""` literalmente, duplique as aspas (`"""" ... """"`). Strings brutas no estilo Rust `r#"…"#`
não fazem parte da sintaxe canônica. Literais de byte único (`b'x'`,
`b'\n'`, `b'\x41'`) produzem um `Byte` (`UInt8`) e são válidos tanto em
expressões quanto em padrões.

```ebnf
escape_seq      = '\' , ( 'n' | 'r' | 't' | '0' | 'a' | 'b' | 'f' | 'v'
                        | '\' | '"' | "'"
                        | 'x' , hex_digit , hex_digit
                        | 'u' , '{' , hex_sequence , '}' ) ;
byte_escape_seq = '\' , ( 'n' | 'r' | 't' | '0' | '\' | "'" | '"'
                        | ( 'x' , hex_digit , hex_digit ) ) ;
```

#### 1.4.3 Strings formatadas (interpolação) {#1-4-3-format-strings-interpolation}

```ebnf
interpolated_string = interpolated_prefix , '"' , { string_char | interpolation } , '"' ;
interpolated_prefix = 'f' | 'fmt' ;
interpolation       = '{' , expression , [ ':' , format_spec ] , '}' ;
format_spec         = { format_spec_char } ;
format_spec_char    = letter | digit | '.' | '<' | '>' | '^' | '+' | '-' | ' ' | '#' | '0' ;
```

Expressões arbitrárias podem ser interpoladas: `f"x = {x}, y = {y + 1:.3}"`.
`f"""..."""` com aspas triplas combina texto bruto de múltiplas linhas com interpolação `{...}`.

#### 1.4.4 Literais etiquetados {#1-4-4-tagged-literals}

```ebnf
tagged_literal       = format_tag , '#' , tagged_content ;
tagged_content       = plain_string | raw_multiline ;

tagged_interpolated  = format_tag , '#' , tagged_interpolated_content ;
tagged_interpolation = '${' , expression , '}' ;
```

A etiqueta de formato atribui um tipo semântico nominal dedicado por categoria:

| Categoria | Etiquetas |
|---|---|
| Intercâmbio de dados | `json`, `json5`, `yaml`, `toml`, `xml`, `html`, `csv` |
| Linguagens de consulta | `sql`, `gql`, `graphql`, `cypher`, `sparql` |
| Correspondência de padrões | `rx`, `re`, `regex`, `glob`, `xpath`, `jpath` |
| Identificadores | `url`, `uri`, `email`, `path`, `mime`, `uuid`, `urn` |
| Temporal | `d`, `dur`, `tz`, `date`, `time`, `datetime` |
| Redes | `ip`, `cidr`, `mac`, `host` |
| Versionamento / codificação | `ver`, `semver`, `b64`, `hex`, `pct` |
| Estruturado | `mat`, `vec`, `interval`, `ratio`, `tensor` |
| Código / DSL | `sh`, `cli`, `css`, `lua`, `asm`, `contract` |
| Científico | `chem`, `music`, `geo` |
| Personalizado | qualquer `identifier` |

Durante a verificação de tipos, etiquetas como `json#"…"`, `sql#"""…"""`, `rx#"…"`
e `url#"…"` recebem seus respectivos tipos semânticos (`JsonValue`,
`SqlQuery`, `Regex`, `Url`, …) em vez de `Text`. A validação de conteúdo em
tempo de compilação via `LiteralRegistry` executa em `MacroExpansionPhase`
(`verum_compiler::api::compile` / `verum_compiler::api::run_common_pipeline`),
ao passo que o pipeline padrão da CLI `verum check` / `verum run` atualmente
atribui o tipo nominal sem validar o conteúdo do literal; veja
[Literais etiquetados](/pt-br/docs/language/tagged-literals).

#### 1.4.5 Literais compostos e adaptativos ao contexto {#1-4-5-composite-context-adaptive-literals}

```ebnf
composite_literal = identifier , '#' , composite_body ;
composite_body    = composite_string | composite_paren | composite_bracket | composite_brace ;
                    (* identifier#"…" | #( … ) | #[ … ] | #{ … } *)

context_adaptive_lit = bare_token ;
bare_token        = identifier | hex_color_literal | at_literal | dollar_literal ;
hex_color_literal = '#' , hex_digit , hex_digit , hex_digit
                  , hex_digit , hex_digit , hex_digit
                  , [ hex_digit , hex_digit ] ;
```

#### 1.4.6 Booleanos {#1-4-6-boolean}

```ebnf
bool_lit = 'true' | 'false' ;
```

### 1.5 Operadores {#1-5-operators}

```ebnf
arith_op       = '+' | '-' | '*' | '/' | '%' | '**' ;
compare_op     = '==' | '!=' | '<' | '>' | '<=' | '>=' ;
logical_op     = '&&' | '||' | '!' ;
spec_op        = 'implies' | '<->' ;
bitwise_op     = '&' | '|' | '^' | '<<' | '>>' | '~' ;
assign_op      = '=' | '+=' | '-=' | '*=' | '/=' | '%='
               | '&=' | '|=' | '^=' | '<<=' | '>>=' ;
range_op       = '..' | '..=' ;
pipe_op        = '|>' ;
compose_op     = '>>' | '<<' ;
arrow_op       = '->' | '=>' ;
optional_chain = '?.' ;
null_coalesce  = '??' ;
```

`implies` e `<->` são conectivos de especificação aceitos em `requires`,
`ensures` e proposições de prova. Em uma expressão comum de tempo de execução, escreva
`!a || b` para implicação.

```verum
fn preserve_positive(x: Int) -> Int
    requires x > 0 <-> x >= 1
    ensures  result > 0 implies x > 0
{ x }
```

Para a precedência completa, veja [Operadores](/pt-br/docs/reference/operators).

### 1.6 Pontuação {#1-6-punctuation}

```ebnf
punctuation = '(' | ')' | '[' | ']' | '{' | '}'
            | '<' | '>' | ',' | ';' | ':' | '.' | '@'
            | '?' | '&' | '|' | '%' | '!' | '#' | '_' ;
```

---

## Camada 2 — Gramática Sintática {#layer-2-syntactic-grammar}

### 2.1 Programas e itens {#2-1-programs-and-items}

```ebnf
program      = { program_item } ;
program_item = item | statement ;

item            = function_def
                | type_def
                | impl_block
                | extern_block
                | context_def
                | context_protocol_def
                | context_type_protocol_def
                | context_group_def
                | const_def
                | static_def
                | mount_stmt
                | module_def
                | meta_def
                | pattern_def
                | layer_def
                | ffi_declaration
                | attribute_item ;

layer_def       = visibility , 'layer' , identifier ,
                  ( '{' , { provide_stmt } , '}'
                  | '=' , identifier , { '+' , identifier } , ';' ) ;
```

Uma **layer** (camada) é um grupo nomeado de vinculações `provide`, e camadas
se compõem com `+`:

```verum
layer DbLayer  { provide Pool = Pool.new(1); }
layer AppLayer = DbLayer + LogLayer;
```

A forma de composição recebe camadas da esquerda para a direita; a ordem de
inicialização é derivada das dependências entre os contextos fornecidos, de modo
que a ordem escrita não é a ordem de execução.

### 2.2 Visibilidade e atributos {#2-2-visibility-and-attributes}

```ebnf
visibility             = ( 'public' | 'pub' ) , [ visibility_restriction ]
                       | 'internal' | 'protected' | 'private' | epsilon ;
visibility_restriction = '(' , ( 'cog' | crate_alias | 'super' | 'in' , path ) , ')' ;

attribute_item = '@' , attribute , item ;
attribute      = std_attribute
               | specialize_attribute
               | derive_attribute
               | verify_attribute
               | identifier , [ '(' , attribute_args , ')' ] ;
attribute_args = expression_list | named_arg_list ;
named_arg_list = named_arg , { ',' , named_arg } , [ ',' ] ;
named_arg      = identifier , ( '=' | ':' ) , expression ;

std_attribute        = 'std' , [ '(' , context_group_identifier , ')' ] ;
specialize_attribute = 'specialize' ;
derive_attribute     = 'derive' , '(' , identifier , { ',' , identifier } , ')' ;

verify_attribute     = 'verify' , '(' , verify_strategy_list , ')' ;
verify_strategy_list = verify_strategy , { ',' , verify_strategy }
                     | '[' , verify_strategy , { ',' , verify_strategy } , ']' ;
verify_strategy      =
      'runtime' | 'static' | 'formal' | 'proof'
    | 'fast' | 'thorough' | 'reliable'
    | 'certified' | 'synthesize'
    | 'coherent' | 'coherent_static' | 'coherent_runtime'
    | 'complexity_typed' ;
```

`@verify` seleciona uma **estratégia semântica** em vez de um resolvedor
específico — o compilador escolhe um adaptador ou portfólio conforme o roteador.
Veja [Roteamento SMT](/pt-br/docs/verification/smt-routing).

As treze estratégias canônicas em `verify_strategy` são organizadas em uma
escada ν-ordinal estritamente monótona (veja
[Verificação gradual](/pt-br/docs/verification/gradual-verification) para
a escada completa). A forma de lista encadeia uma sequência de fallback:
`@verify([proof, static, runtime])` executa `proof` primeiro; em caso de falha,
recorre a `static` e depois a `runtime`. As cadeias são escritas da mais confiável para a menos confiável; o núcleo rejeita
cadeias que violam a monotonicidade, como `@verify([runtime, proof])`.

#### Classificação de atributos {#attribute-classification}

Os atributos de Verum dividem-se em duas classes arquiteturais:

**1. Atributos tipados internos do compilador** — reconhecidos pelo nome no
analisador sintático; sua forma semântica reside em
`verum_ast::attr::typed::*` porque passes do compilador (TCB, pipeline,
percorredor de auditoria e driver da CLI) despacham sobre eles em tempo de compilação:

| Atributo | Papel | Ponto de despacho |
|---|---|---|
| `@verify(strategy)` | Seleção na escada de verificação | `verum_smt::verify_strategy::extract_from_attributes` |
| `@framework(name, "cite")` | Axioma de framework de fronteira confiável | `verum_kernel::axiom::load_framework_axioms` |
| `@framework_translate(s, t, "cite")` | Ponte de tradução entre frameworks | `verum_cli::commands::audit::collect_framework_markers_from` |
| `@extract[(target)]` / `@extract_witness[(target)]` / `@extract_contract[(target)]` | Extração de programa, testemunha e contrato | `verum_cli::commands::extract::collect_extract_requests` |
| `@enact(epsilon = "...")` | Anotação de promulgação áctica | `verum_cli::commands::audit::audit_epsilon` |
| `@accessibility(λ)` | Marcador de acessibilidade Diakrisis | percorredor de auditoria |
| `@quantity(0 \| 1 \| omega)` | Multiplicidade de tipo quantitativo | verificador de tipos |
| `@derive(Protocol, ...)` | Derivação de protocolo | macros derive |
| `@cfg(...)` | Compilação condicional (cobre um item, ou `@cfg(...) { ... }`) | passe de compilação condicional |
| `@inline` / `@cold` / `@repr(C)` / etc. | Dicas de geração de código e layout | geração de código |
| `@arch_module(...)` | Forma arquitetural de módulo do [ATS-V](../architecture-types/index.md) | `verum_kernel::arch` e a fase ATS-V do compilador |

**2. Atributos consultivos do meta-sistema** — analisados por meio da forma genérica
`identifier(args)`; a validação semântica reside em
`core/meta/diakrisis_attrs.vr` (e outros meta-módulos). Nenhuma extensão do
analisador sintático é necessária, e usuários podem definir classificadores análogos
em seus próprios meta-módulos:

| Atributo | Papel | Meta-fn |
|---|---|---|
| `@effect(kind)` | Marcador de categoria computacional áctica | `parse_effect_attr` |
| `@infinity_category(level)` | Marcador de nível superior de categoria | `parse_infinity_category` |
| `@autopoietic(epsilon, depth)` | Anotação de sistema autopoiético | `parse_autopoietic` |
| `@ludic_design` | Classificação de design lúdico | `parse_ludic_design` |
| `@cut_elimination[(bound)]` | Limitante de normalização por eliminação de corte | `parse_cut_elimination` |

**Princípio arquitetural:** *atributos tipados são reservados para
despacho interno do compilador onde desempenho ou restrições da TCB importam*.
Marcadores consultivos que não participam do despacho interno do compilador pertencem
ao meta-sistema — zero inchaço da gramática, extensível pelo usuário e uma única
fonte da verdade em código-fonte `.vr`.

#### ATS-V `@arch_module(...)` — Sistema de Tipos Arquitetural {#ats-v-archmodule-architectural-type-system}

O atributo tipado `@arch_module(...)` recebe **argumentos nomeados** analisados por meio
da forma genérica `attribute_args = named_arg_list` (sem nova produção na gramática).
Cada campo reutiliza a sintaxe canônica de Verum: construtores de variante para campos
tipados como enum, literais de lista para coleções e caminhos de identificadores para referências.

```verum
@arch_module(
    exposes = [Capability.Authenticate, Capability.IssueToken],
    requires = [Capability.HashPassword, Capability.RandomBytes],
    preserves = [SessionInvariant.NoTokenLeak],
    at_tier = Tier.MultiTier([Tier.Aot, Tier.Interp]),
    foundation = Foundation.ZfcTwoInacc,
    stratum = MsfsStratum.LFnd,
    lifecycle = Lifecycle.Theorem("v0.1"),
    cve_closure_C = synthesize_session_token,    // C — Construtivo
    cve_closure_V_strategy = certified,          // V — escada @verify
    cve_closure_E = AuthenticationServer,        // E — Ponto de entrada executável
    composes_with = [Database.transactional, Network.tls_v13],
    strict = true,
)
public module authentication { ... }
```

A fase ATS-V analisa os argumentos nomeados de `@arch_module(...)` em um registro
canônico `Shape`, executa verificações de antipadrões arquiteturais em todo o catálogo e
emite diagnósticos estruturados projetados tanto para consumidores de máquina quanto humanos.

Veja [Arquitetura como Tipos](../architecture-types/index.md) para a superfície completa do
sistema de tipos arquitetural e o
[catálogo de antipadrões](../architecture-types/anti-patterns/overview.md) para
a referência dos padrões.

### 2.3 Módulos e importações {#2-3-modules-and-imports}

```ebnf
mount_stmt   = visibility , ( 'mount' | 'link' ) , mount_tree
             , [ 'as' , identifier ] , ';' ;
mount_tree   = mount_item , [ 'as' , identifier ]
             | path , '.' , '{' , mount_list , '}'
             | path , '.' , '*' ;
mount_list   = mount_tree , { ',' , mount_tree } ;

module_def   = visibility , 'module' , module_path , module_body ;
module_path  = identifier , { '.' , identifier } ;
module_body  = '{' , { program_item } , '}' | ';' ;

path         = [ '.' ] , path_segment , { '.' , path_segment } ;
path_segment = identifier | 'self' | 'super' | 'cog' | crate_alias ;
crate_alias  = 'crate' ;
```

`cog` é a grafia canônica de módulo raiz (`cog.math.Vector`, `public(cog)`);
`crate` gera o mesmo token léxico por compatibilidade. Um `mount` com visibilidade `public`
reexporta os itens montados como parte da superfície pública do módulo envolvente.

### 2.4 Definições de tipos — sintaxe unificada `is` {#2-4-type-definitions-unified-is-syntax}

```ebnf
linearity_qualifier = 'linear' | 'affine' ;

type_def        = visibility , 'type' , [ linearity_qualifier ] , identifier , [ generics ]
                , [ meta_where_clause ]
                , [ '(' , [ param_list ] , ')' ]
                , 'is' , type_definition_body ;

type_definition_body = type_expr , [ type_refinement ] , ';'
                     | sigma_bindings , ';'
                     | '(' , type_list , ')' , ';'
                     | '{' , field_list , '}' , [ type_refinement ] , ';'
                     | variant_list , ';'
                     | inductive_def , ';'
                     | coinductive_def , ';'
                     | protocol_def , ';' ;

inductive_def   = 'inductive' , '{' , [ variant_list ] , '}' ;
coinductive_def = ( 'coinductive' | 'codata' ) ,
                  ( '{' , protocol_items , '}' | '{' , field_list , '}' ) ;
```

Um tipo **indutivo** é dado por seus construtores e é bem-fundado — todo
valor é finito, de modo que a recursão estrutural sobre ele termina:

```verum
type Nat is inductive { | Zero | Succ(Nat) };
```

Um tipo **coindutivo** é dado por seus destrutores — as observações que podem ser
feitas sobre ele — e seus valores podem ser infinitos. É o que funções `cofix`
produzem, julgadas pela produtividade em vez da terminação:

```verum
type Str<A> is coinductive { fn head(&self) -> A; fn tail(&self) -> Str<A>; };
```

`codata` é uma grafia aceita da mesma ideia em forma de registro, em que cada
campo é uma observação. É um identificador comum para o lexer, não uma
palavra-chave:

```verum
type Str<A> is codata { head: A, tail: Str<A> };
```

#### Registros, variantes e tipos indutivos superiores {#records-variants-and-higher-inductive-types}

```ebnf
field_list    = [ field , { ',' , field } , [ ',' ] ] ;
field         = { attribute } , [ visibility ] , identifier , ':' , type_expr , [ field_default ] ;
field_default = '=' , expression ;

(* Tipos registro em posição de tipo aceitam uma extensão de linha opcional para
   polimorfismo de linha. Um registro fechado omite `| r`; um registro extensível
   captura campos adicionais na variável de linha. *)
record_type    = '{' , [ field_list ] , [ '|' , identifier ] , '}' ;

variant_list   = [ '|' ] , variant , { '|' , variant } ;
variant        = { attribute } , identifier , [ variant_data ] , [ path_endpoints ] ;
variant_data   = '{' , field_list , '}' | '(' , tuple_payload , ')' ;
tuple_payload  = [ tuple_slot , { ',' , tuple_slot } ] ;
tuple_slot     = [ identifier , ':' ] , type_expr ;
path_endpoints = '=' , expression , '..' , expression ;
```

Tipos indutivos superiores (HITs) declaram construtores de caminho com extremos de
intervalo (`= a..b`, aninhando intervalos entre parênteses para células superiores) ou com
anotações de tipo de caminho, como usado em `core/math/hott.vr`:

```verum
type Interval is Zero | One | Seg() = Zero..One;

type S1 is
    | base
    | loop_path() = base..base;

type Susp<A> is
    | north
    | south
    | merid(a: A) = north..south;

type Pushout<A, B, C>(f: fn(C) -> A, g: fn(C) -> B) is
    | inl(a: A)
    | inr(b: B)
    | push(c: C): HottPath<Pushout<A, B, C>(f, g)>(inl(f(c)), inr(g(c)));
```

Nomes de variantes vivem em seu próprio espaço de nomes (`Type.Variant`), de modo que palavras
contextuais e nomes de construtores não colidem com variáveis locais.
#### Tipos sigma (pares dependentes) {#sigma-dependent-pair-types}

```ebnf
sigma_bindings = sigma_binding , { ',' , sigma_binding } ;
sigma_binding  = identifier , ':' , type_expr , [ 'where' , expression ] ;
```

```verum
type SizedVec is n: Int, data: [Int; n];
type Matrix   is rows: Int, cols: Int, data: [[Float; cols]; rows];
```

#### Protocolos {#protocols}

```ebnf
protocol_def       = 'protocol' , protocol_body ;
protocol_body      = [ protocol_extension ] , [ generic_where_clause ] , '{' , protocol_items , '}' ;
protocol_extension = 'extends' , trait_path , { '+' , trait_path } ;
```

#### Refinamentos {#refinements}

```ebnf
type_refinement       = inline_refinement | value_where_clause ;
inline_refinement     = '{' , refinement_predicates , '}' ;
refinement_predicates = refinement_predicate , { ',' , refinement_predicate } ;
value_where_clause    = 'where' , [ 'value' ] , refinement_expr ;
```

```verum
type Probability is Float { 0.0 <= self && self <= 1.0 };
type SortedList<T: Ord> is List<T> where self.is_sorted();
```

### 2.5 Funções {#2-5-functions}

```ebnf
function_def = visibility , function_modifiers , fn_keyword , identifier
             , [ generics ] , '(' , param_list , ')'
             , [ throws_clause ]
             , [ '->' , type_expr ]
             , { function_contract_clause }
             , [ context_clause ]
             , [ generic_where_clause ]
             , [ meta_where_clause ]
             , function_body ;

fn_keyword          = 'fn' , [ '*' ] ;             (* fn* = gerador *)
function_modifiers  = [ 'pure' ] , [ meta_modifier ] , [ 'async' ] , [ 'cofix' ] , [ 'unsafe' ] | epsilon ;
meta_modifier       = 'meta' , [ '(' , stage_level , ')' ] ;
stage_level         = integer_lit ;

throws_clause       = 'throws' , '(' , error_type_list , ')' ;
error_type_list     = type_expr , { '|' , type_expr } ;

(* Contratos de função em tempo de execução: sequência de cláusulas após a assinatura,
   independente do tipo de retorno. `@ghost` marca cláusulas apagadas exclusivas de prova. *)
function_contract_clause =
      [ '@ghost' ] , requires_clause
    | [ '@ghost' ] , ensures_clause
    | [ '@ghost' ] , where_ensures_clause
    | contract_literal ;
requires_clause      = 'requires' , expression , { ',' , expression } ;
ensures_clause       = 'ensures' , expression , { ',' , expression } ;
where_ensures_clause = 'where' , ensures_item , { ',' , ensures_item } ;
ensures_item         = 'ensures' , expression ;

function_body       = copattern_body | block_expr | '=' , expression , ';' | ';' ;
copattern_body      = '{' , copattern_arm , { ',' , copattern_arm } , [ ',' ] , '}' ;
copattern_arm       = '.' , identifier , '=>' , expression ;
```

A **ordem dos modificadores** é fixa e imposta pela gramática: `pure → meta(N) → async → cofix → unsafe`.

| Modificador | Semântica |
|---|---|
| `pure` | Propriedade computacional pura verificada pelo compilador (sem E/S nem mutação externa) |
| `meta`, `meta(N)` | Execução em tempo de compilação; escalonada no estágio `N` |
| `async` | Contexto de função assíncrona que permite `.await` em seu corpo (chamadas executam imediatamente e retornam o tipo de resultado declarado; use `spawn` ou valores `Future<Output = T>` explícitos para execução diferida) |
| `cofix` | Ponto fixo coindutivo; o corpo deve ser `copattern_body` |
| `unsafe` | Permite operações inseguras que exigem provas manuais de segurança |

#### Parâmetros {#parameters}

```ebnf
param_list    = [ param , { ',' , param } , [ ',' ] ] ;
param         = param_pattern | self_param ;
param_pattern = { attribute } , pattern , ':' , type_expr ;
self_param    = { attribute } , [ ref_modifier ] , 'self' ;
ref_modifier  = '&' , [ lifetime ] , [ ref_kind ] , [ 'mut' ] ;
ref_kind      = 'checked' | 'unsafe' | epsilon ;
```

Uma função síncrona segura pode aplicar `@noescape` a uma referência
gerenciada nomeada ou a um receptor gerenciado. O empréstimo termina na
fronteira da chamada. Uma sobrescrita de protocolo herda a exigência no
receptor ou argumento correspondente.

### 2.6 Genéricos {#2-6-generics}

```ebnf
generics       = '<' , generic_params , '>' ;
generic_params = generic_param , { ',' , generic_param } ;
generic_param  = extended_generic_param ;

extended_generic_param =
      kind_annotated_param
    | extended_type_param
    | hk_type_param
    | meta_param
    | context_param
    | universe_param
    | level_param ;

extended_type_param = identifier , [ hk_params ] , [ ':' , bounds ] , [ '=' , type ] ;
hk_params           = '<' , hk_placeholder_list , '>' ;
kind_expr           = 'Type' , [ '->' , kind_expr ]
                    | '(' , kind_expr , ')' ;

context_param       = 'using' , identifier ;                  (* polimorfismo de contexto *)
universe_param      = 'universe' , identifier ;
level_param         = identifier , ':' , 'Level' ;
meta_param          = identifier , ':' , 'meta' , type_expr , [ refinement ] ;

bounds              = bound , { '+' , bound } ;
bound               = protocol_bound | function_type | rank2_function_type
                    | associated_type_bound | negative_bound ;
negative_bound      = '!' , protocol_path ;
```

#### Recursos em nível de tipo {#type-level-features}

```ebnf
type_function_def      = 'type' , identifier , '<' , type_function_params , '>' , '=' , type_expr , ';' ;
constrained_type_alias = 'type' , identifier , '<' , constrained_params , '>'
                       , '=' , type_expr , [ type_alias_where ] , ';' ;

existential_type       = 'some' , identifier , ':' , existential_bounds ;
existential_bounds     = existential_bound , { '+' , existential_bound } ;

type_level_literal     = integer_lit | bool_lit | char_lit ;
extended_type_arg      = type_expr | expression | type_level_literal | meta_type_expr ;
```

### 2.7 Tipos {#2-7-types}

```ebnf
type_expr       = simple_type , [ type_refinement ] ;

simple_type     = primitive_type
                | never_type
                | unknown_type
                | path_type_expr
                | path_type
                | grouped_type
                | tuple_type
                | record_type
                | array_type
                | slice_type
                | managed_reference_type
                | checked_reference_type
                | unsafe_reference_type
                | pointer_type
                | function_type
                | rank2_function_type
                | generic_type
                | genref_type
                | higher_kinded_type
                | existential_type
                | inferred_type
                | dynamic_type
                | static_protocol_type
                | capability_type ;

primitive_type  = 'Int' | 'Float' | 'Bool' | 'Char' | 'Text' | '()' | 'Interval' | 'Prop' ;
never_type      = '!' ;
unknown_type    = 'unknown' ;
grouped_type    = '(' , type_expr , ')' ;
array_type      = '[' , type_expr , ';' , ( '_' | expression ) , ']' ;
slice_type      = '[' , type_expr , ']' ;
```

#### Referências (três níveis), ponteiros brutos e tempos de vida {#references-three-tiers-raw-pointers-and-lifetimes}

```ebnf
managed_reference_type = '&' , [ lifetime ] , [ 'mut' ] , type_expr ;
checked_reference_type = '&' , 'checked' , [ 'mut' ] , type_expr ;
unsafe_reference_type  = '&' , 'unsafe' , [ 'mut' ] , type_expr ;
pointer_type           = '*' , ( 'const' | 'mut' | 'volatile' , [ 'mut' ] ) , type_expr ;
lifetime               = "'" , ( letter | '_' ) , { letter | dec_digit | '_' } ;
```

- `&T` / `&mut T` — Referência CBGR gerenciada de Nível 0 (`ThinRef` de 16 bytes ou `FatRef` de 32 bytes).
- `&checked T` / `&checked mut T` — Referência verificada por análise de escape de Nível 1 (verificação de 0 ns em tempo de execução).
- `&unsafe T` / `&unsafe mut T` — Referência não verificada de Nível 2 (0 ns, prova manual de segurança).
- `*const T`, `*mut T`, `*volatile T`, `*volatile mut T` — ponteiros brutos e de MMIO para FFI e código de sistemas bare-metal.
- `lifetime` (`'a`, `'static`) — analisado léxica e sintaticamente por compatibilidade e diagnósticos, e então **descartado pelo CBGR**; anotações de tempo de vida não impõem nenhuma restrição de verificação de tipos porque a segurança de memória é garantida por meio de gerações do CBGR.

#### Tipos de função {#function-types}

```ebnf
function_type       = [ 'async' | 'pure' ] , 'fn' , '(' , callable_input_list , ')' ,
                      [ '->' , type_expr ] , [ context_clause ] ;

(* Rank-2: o tipo de função quantifica seus próprios parâmetros de tipo *)
rank2_function_type = [ 'async' | 'pure' ] , 'fn' , generics , '(' , callable_input_list , ')' ,
                      [ '->' , type_expr ] , [ context_clause ] , [ generic_where_clause ] ;

callable_input_list = [ callable_input , { ',' , callable_input } ] ;
callable_input      = identifier , ':' , type_expr , [ 'where' , expression ]
                    | type_expr ;
```

Um parâmetro nomeado em `callable_input` entra em escopo sobre os tipos de
parâmetros posteriores e o tipo de retorno, dando suporte a assinaturas de função dependentes.

#### Tipos de protocolo estáticos e dinâmicos {#static-and-dynamic-protocol-types}

```ebnf
dynamic_type             = 'dyn' , protocol_bounds , [ associated_type_bindings ] ;
static_protocol_type     = ( 'implement' | 'impl' ) , protocol_bounds ,
                           [ associated_type_bindings ] ;
protocol_bounds          = protocol_bound , { '+' , protocol_bound } ;
associated_type_bindings = '<' , type_binding , { ',' , type_binding } , [ ',' ] , '>' ;
type_binding             = identifier , '=' , type_expr ;
```

`implement P` é o tipo de protocolo estático canônico (monomorfizado em tempo de
compilação, correspondendo a `implement P for T` no nível de item); `impl P` é aceito como
um identificador contextual na mesma posição. `dyn P` seleciona o despacho dinâmico.

#### Tipos de função dependentes (Π) {#dependent-function-types-π}

Não há produção `Pi`, porque não há sintaxe de superfície `Pi`.
`Π` é o nome do núcleo para o tipo de função dependente; um programa
escreve a própria função dependente e deixa que ela seja elaborada:

```verum
fn replicate<T>(n: Int { self >= 0 }, x: T) -> [T; n] { [x; n] }

fn push<T>(v: List<T>, x: T) -> List<T>
    ensures result.len() == v.len() + 1
{
    let mut out = v;
    out.push(x);
    out
}
```

Ambas as formas são elaboradas para o mesmo nó `Ty::Pi`. `type X is Pi (n: Int) . T;`
é um erro de análise sintática — o analisador para no `.`. Veja
[tipos dependentes](../language/dependent-types.md#the-two-surface-forms-of-π).

#### Hierarquia de universos {#universe-hierarchy}

```ebnf
universe_type       = 'Type' , [ '(' , universe_level_expr , ')' ] ;
universe_level_expr = integer_lit | identifier
                    | 'max' , '(' , universe_level_expr , ',' , universe_level_expr , ')' ;
```

- `Type(0) : Type(1) : Type(2) : ...` é a hierarquia predicativa.
- `Prop : Type(1)` classifica proposições; a verificação de universo por si só não estabelece apagamento de prova.
- `max(u, v)` retém ambos os operandos de nível. `imax` não é suportado.
- O polimorfismo de nível usa `universe u` ou `u: Level` em genéricos.

Veja [language/universes.md](../language/universes.md).

#### Literais de tensor e tensores da biblioteca padrão {#tensor-literals-and-standard-library-tensors}

Literais de tensor em CPU de formato fixo usam a produção de expressão
`tensor<shape> Element { ... }` (`tensor_literal_expr`, §2.11), na qual
extensões concretas são inferidas e verificadas quanto à forma entre
vinculações `let` e operações elemento a elemento. Tensores com formato
dinâmico na biblioteca padrão usam `core.math.tensor.Tensor<T>` (um apelido
para `DynTensor<T>`):

```verum
let vec3 = tensor<3> Float { 1.0, 2.0, 3.0 };
let matrix = tensor<2, 3> Float32 { { 1.0, 2.0, 3.0 }, { 4.0, 5.0, 6.0 } };
```

Veja [language/tensor-types.md](../language/tensor-types.md).

#### Linearidade em definições de tipos {#linearity-on-type-definitions}

```ebnf
linearity_qualifier = 'linear' | 'affine' ;
```

Anexa-se a `type_def` (veja §2.4). `linear T` deve ser consumido
exatamente uma vez; `affine T` no máximo uma vez. Tipos sem qualificador são
irrestritos. A regra de contágio propaga a linearidade para cima através de
campos e variantes; veja [language/linearity.md](../language/linearity.md).

#### Cúbico / dependente {#cubical-dependent}

```ebnf
path_type_expr     = 'Path' , type_args , '(' , expression , ',' , expression , ')' ;
dependent_app_type = path , [ type_args ] , '(' , expression_list , ')' ;
                     (* generaliza Path<A>(a, b) para construtores de tipos
                        dependentes arbitrários indexados por valores em tempo de execução:
                        Glue<A>(phi, T, e), IsContrMap<A, B>(f),
                        Fiber<A, B>(f, b), C.cells(0) *)
interval_endpoint  = 'i0' | 'i1' ;
genref_type        = 'GenRef' , '<' , type_expr , '>' ;
higher_kinded_type = path , '<' , '_' , '>' ;
```

#### Tipos restritos por capacidades {#capability-restricted-types}

```ebnf
capability_type    = path_type , 'with' , capability_list ;
capability_list    = '[' , capability_item , { ',' , capability_item } , ']' ;
capability_item    = capability_name | capability_or_expr ;
capability_name    = 'Read' | 'Write' | 'ReadWrite' | 'Admin' | 'Transaction'
                   | 'Network' | 'FileSystem' | 'Query' | 'Execute'
                   | 'Logging' | 'Metrics' | 'Config' | 'Cache' | 'Auth'
                   | identifier ;
capability_or_expr = capability_name , '|' , capability_name , { '|' , capability_name } ;
```

```verum
type DatabaseReadOnly is Database with [Read];
fn analyse(db: Database with [Read]) -> Stats { ... }
```

Regra de subtipagem: `T with [A, B, C] <: T with [A, B]` quando as capacidades
formam um superconjunto.

### 2.8 Protocolos e implementações {#2-8-protocols-and-implementations}

```ebnf
protocol_item     = protocol_function
                  | protocol_type
                  | protocol_const
                  | axiom_decl ;

protocol_function = visibility , function_modifiers , 'fn' , identifier , [ generics ]
                  , '(' , param_list , ')' , [ '->' , return_type_with_refinement ]
                  , [ context_clause ] , [ where_clause ] , [ default_impl ] ;

protocol_type      = 'type' , identifier , [ type_params ] , [ ':' , type_bounds ]
                   , [ protocol_type_tail ] , ';' ;
protocol_type_tail = where_clause , [ default_type ]
                   | default_type , [ where_clause ] ;

protocol_const    = 'const' , identifier , ':' , type_expr , ';' ;

(* Bloco de implementação — suporta especialização, itens padrão e provas de axiomas *)
impl_block        = [ attribute ] , [ 'unsafe' ] , 'implement' , [ generics ] , impl_type
                  , [ where_clause ] , '{' , { impl_item } , '}' ;

impl_type         = type_expr , 'for' , type_expr     (* implement P for T *)
                  | type_expr ;                       (* implement T (impl inerente) *)

impl_item         = visibility , [ 'default' ] , ( function_def
                                                 | type_alias
                                                 | const_def
                                                 | proof_clause ) ;

(* Quita um axioma nomeado declarado no protocolo implementado *)
proof_clause      = 'proof' , identifier , 'by' , tactic_expr , ';' ;

(* Vinculação de tipo associado dentro de blocos `implement` / `protocol`.
   Definições de tipos de nível superior sempre usam `is`; apenas vinculações
   de tipo associado usam `=`. *)
type_alias        = 'type' , identifier , [ type_params ] , [ ':' , type_bounds ]
                  , '=' , type_expr , ';' ;
```

### 2.9 Contextos {#2-9-contexts}

#### Definições de contextos {#context-definitions}

```ebnf
context_def      = visibility , ( 'context' , [ 'async' ] | 'async' , 'context' )
                 , identifier , [ generics ] , '{' , { context_item } , '}' ;

context_item     = context_function | context_type | context_const ;
context_function = visibility , [ 'async' ] , [ 'unsafe' ] , 'fn' , identifier , [ generics ]
                 , '(' , param_list , ')' , [ '->' , type_expr ]
                 , [ context_clause ] , ';' ;
```

#### Protocolos de contexto duais {#dual-kind-context-protocols}

```ebnf
(* Forma primária *)
context_protocol_def      = visibility , 'context' , 'protocol' , identifier
                          , [ generics ] , protocol_body ;

(* Alternativa (simetria completa com definições de tipo) *)
context_type_protocol_def = visibility , 'context' , 'type' , identifier
                          , [ generics ] , [ meta_where_clause ]
                          , 'is' , 'protocol' , protocol_body , ';' ;
```

Um protocolo de contexto pode ser usado **tanto** como restrição de tipo (`T: Logger`,
0 ns) quanto como contexto injetável (`using [Logger]`, 5–30 ns).

#### Cláusulas de contexto (o sistema `using [...]` — 5 formas) {#context-clauses-the-using-system-5-forms}

```ebnf
context_clause      = 'using' , context_spec ;
context_spec        = single_context_spec | extended_context_list ;
single_context_spec = [ '!' ] , context_path , [ context_alias ] , [ context_condition ] ;

extended_context_list = '[' , extended_context_item , { ',' , extended_context_item } , ']' ;
extended_context_item = negative_context
                      | conditional_context
                      | transformed_context
                      | named_context
                      | simple_context ;

negative_context     = '!' , context_path ;                                 (* using [!IO] *)
conditional_context  = context_path , [ context_alias ] , 'if' , compile_time_condition ;
transformed_context  = context_path , context_transform , { context_transform } , [ context_alias ] ;
named_context        = identifier , ':' , context_path
                     | context_path , 'as' , identifier ;
simple_context       = context_path , [ context_alias ] ;

context_transform    = '.' , identifier , [ '(' , [ transform_args ] , ')' ] ;
context_alias        = 'as' , identifier ;
context_condition    = 'if' , compile_time_condition ;

compile_time_condition = config_condition       (* cfg.foo *)
                       | const_condition
                       | type_constraint_condition
                       | platform_condition
                       | boolean_condition ;
```

```verum
fn handler(req: Request) -> Response
    using [
        Database.transactional(),               // transformado
        Logger as primary,                      // com alias
        Analytics if cfg.analytics_enabled,     // condicional
        !Random,                                // negativo — proíbe Random
    ]
{ ... }
```

#### Grupos de contextos e `provide` {#context-groups-provide}

```ebnf
context_group_def = 'using' , identifier , '=' , context_list_def , ';' ;

provide_stmt      = 'provide' , ( provide_layer | provide_single | provide_multi ) ;
provide_layer     = provide_context , ';' ;
provide_single    = provide_binding , ( ';' | [ 'in' ] , block_expr ) ;
provide_multi     = provide_binding , ',' , provide_binding ,
                    { ',' , provide_binding } , block_expr ;
provide_binding   = provide_context , [ ':' , type_expr ] ,
                    [ 'as' , identifier ] , '=' , expression ;
provide_context   = identifier , { '.' , identifier } , [ type_args ] ;
```

```verum
using Pure = [!IO, !State<_>, !Random];

provide AppLayer;                                   // expansão de camada
provide Database = db;                              // vinculação com escopo de instrução
provide Database = db in { fetch_user(id) };        // escopo de bloco explícito
provide Db = prod_db, Logger = stderr_log { run() } // bloco com múltiplos provide
```

### 2.10 FFI {#2-10-ffi}

```ebnf
ffi_declaration = visibility , 'ffi' , identifier , [ 'extends' , identifier ]
                , '{' , ffi_items , '}' ;

ffi_item = ffi_function_decl
         | ffi_requires_clause
         | ffi_ensures_clause
         | ffi_memory_effects
         | ffi_thread_safety
         | ffi_error_protocol
         | ffi_ownership_spec ;

ffi_function_decl = '@extern' , '(' , string_lit , [ ',' , calling_convention_attr ] , ')' ,
                    'fn' , identifier , [ generics ] , '(' , ffi_param_list , ')' ,
                    [ '->' , type_expr ] , ';' ;

(* Uma declaração externa pode terminar em `...`, espelhando protótipos variádicos em C
   tais como `int open(const char *path, int oflag, ...)`. *)
ffi_param_list    = [ param , { ',' , param } , [ ',' , '...' ] , [ ',' ] ]
                  | '...' ;

extern_block      = 'extern' , [ string_lit ] , '{' , { extern_fn_decl } , '}' ;
extern_fn_decl    = [ visibility ] , 'fn' , identifier , [ generics ] ,
                    '(' , ffi_param_list , ')' , [ '->' , type_expr ] , ';' ;

(* Contratos de fronteira *)
ffi_memory_effects = 'memory_effects' , '=' , memory_effect_spec , ';' ;
memory_effect_spec = 'Pure'
                   | 'Reads' , '(' , path , ')'
                   | 'Writes' , '(' , path , ')'
                   | 'Allocates'
                   | 'Deallocates' , '(' , path , ')'
                   | memory_effect_spec , '+' , memory_effect_spec ;

ffi_error_protocol = 'errors_via' , '=' , error_mechanism , ';' ;
error_mechanism    = 'None'
                   | 'Errno'
                   | 'ReturnCode' , '(' , pattern , ')'
                   | 'ReturnValue' , '(' , expression , ')' , [ 'with' , 'Errno' ]
                   | 'Exception' ;

ffi_ownership_spec = '@ownership' , '(' , ownership_mode , ')' ;
ownership_mode     = 'transfer_to' , '=' , string_lit
                   | 'transfer_from' , '=' , string_lit
                   | 'borrow'
                   | 'shared' ;
```

Toda fronteira FFI carrega um **contrato tipado** — pré-condições,
pós-condições, anotações de efeitos de memória, segurança entre threads, protocolo de
erros e transferência de propriedade. Veja [FFI](/pt-br/docs/language/ffi).

### 2.11 Expressões {#2-11-expressions}

A escada de precedência, de cima para baixo (ligação mais frouxa → mais forte):

```ebnf
expression          = pipeline_expr ;

pipeline_expr       = assignment_expr , { '|>' , ( pipe_method_call | assignment_expr ) } ;
pipe_method_call    = '.' , identifier , [ type_args ] , '(' , [ arg_list ] , ')' ;
assignment_expr     = destructuring_assign | simple_assign ;

simple_assign       = implication_expr , [ assign_op , assignment_expr ] ;
implication_expr    = null_coalesce_expr , [ implication_op , implication_expr ] ;
implication_op      = '->' | 'implies' | '=>' | '<->' | 'iff' ;
null_coalesce_expr  = range_expr , [ '??' , null_coalesce_expr ] ;
range_expr          = logical_or_expr , [ range_op , logical_or_expr ] ;
logical_or_expr     = logical_and_expr , { '||' , logical_and_expr } ;
logical_and_expr    = comparison_expr , { '&&' , comparison_expr } ;
comparison_expr     = bitor_expr ,
                      { ( comparison_op , bitor_expr )
                      | ( 'is' , [ 'not' ] , pattern ) } ;
comparison_op       = '==' | '!=' | '<' | '>' | '<=' | '>=' | 'in' ;
bitor_expr          = bitxor_expr , { '|' , bitxor_expr } ;
bitxor_expr         = bitand_expr , { '^' , bitand_expr } ;
bitand_expr         = shift_expr  , { '&' , shift_expr } ;
shift_expr          = additive_expr , { ( '<<' | '>>' ) , additive_expr } ;
additive_expr       = mult_expr , { ( '+' | '-' ) , mult_expr } ;
mult_expr           = power_expr , { ( '*' | '/' | '%' ) , power_expr } ;
power_expr          = cast_expr , [ '**' , power_expr ] ;        (* associativa à direita *)
cast_expr           = unary_expr , { 'as' , type_expr } ;

unary_expr          = unary_op , unary_expr | postfix_expr ;
unary_op            = '!' | '-' | '~'
                    | '&' | '&' , 'mut'
                    | '&' , 'checked' | '&' , 'checked' , 'mut'
                    | '&' , 'unsafe'  | '&' , 'unsafe'  , 'mut'
                    | '*' ;

postfix_expr        = primary_expr , { postfix_op } ;
postfix_op          = '.' , identifier , [ type_args ] , [ call_args ]
                    | '?.' , identifier , [ type_args ] , [ call_args ]
                    | '.' , integer_lit          (* índice de tupla *)
                    | '.' , 'await'
                    | '[' , expression , ']'
                    | [ type_args ] , call_args
                    | '?' ;                      (* propagação *)

(* `as` NÃO é pós-fixo: um operador prefixo liga mais forte que ele, portanto
   `-a as Int` é analisado como `(-a) as Int`. *)
```

`x |> .method(args)` (`pipe_method_call`) é dessugarado para `x.method(args)`.

:::warning{title="Sem comparações encadeadas"}
`a < b < c` é analisado como `(a < b) < c` (associativo à esquerda) — um erro de tipo.
Use `a < b && b < c`. A gramática rejeita deliberadamente encadeamentos
no estilo Python para maior previsibilidade.
:::

#### Atribuição com desestruturação {#destructuring-assignment}

```ebnf
destructuring_assign = destructuring_target , assign_op , assignment_expr ;
destructuring_target = '(' , expression_list , ')'                   (* (a, b) = (b, a) *)
                     | '[' , expression_list , ']'                   (* [h, ..t] = list *)
                     | path , '{' , field_expr_list , '}'            (* Point { x, y } = pt *)
                     | '(' , destructuring_target , ')' ;
```

#### Expressões primárias {#primary-expressions}

```ebnf
primary_expr    = literal_expr
                | path_expr
                | '(' , ')'
                | '(' , expression , ')'
                | tuple_expr
                | array_expr
                | tensor_literal_expr
                | map_expr
                | set_expr
                | comprehension_expr
                | map_comprehension
                | set_comprehension
                | generator_expr
                | stream_expr
                | record_expr
                | block_expr
                | if_expr
                | match_expr
                | loop_expr
                | try_expr
                | closure_expr
                | meta_expr
                | meta_call
                | meta_function
                | quote_expr
                | async_expr
                | unsafe_expr
                | return_expr
                | throw_expr
                | break_expr
                | continue_expr
                | spawn_expr
                | yield_expr
                | select_expr
                | nursery_expr
                | forall_expr
                | exists_expr
                | inject_expr
                | typeof_expr ;

inject_expr         = 'inject' , path ;
tensor_literal_expr = 'tensor' , '<' , [ shape_params ] , '>' , type_expr , '{' , [ tensor_elements ] , '}' ;
```

`using [Log]` torna `Log.note(...)` invocável pelo nome; `inject Log`
nomeia a instância de contexto fornecida como um valor, para repassar ou armazenar.

#### Fluxo de controle {#control-flow}

```ebnf
if_expr        = 'if' , if_condition , block_expr
               , [ 'else' , ( if_expr | block_expr ) ] ;

(* cadeias if-let *)
if_condition   = let_condition , { '&&' , let_condition } ;
let_condition  = 'let' , pattern , '=' , expression | expression ;

match_expr     = [ expression , '.' ] , 'match' , [ expression ] , '{' , match_arms , '}' ;
match_arm      = { attribute } , pattern , [ guard ] , '=>' , expression ;
guard          = 'if' , expression | 'where' , expression ;

loop_expr      = infinite_loop | while_loop | for_loop | for_await_loop ;
while_loop     = 'while' , expression , { loop_annotation } , block_expr ;
for_loop       = 'for' , pattern , 'in' , expression , { loop_annotation } , block_expr ;
for_await_loop = 'for' , 'await' , pattern , 'in' , expression
               , { loop_annotation } , block_expr ;

loop_annotation = 'invariant' , expression | 'decreases' , expression ;
```

#### Clausuras (closures) {#closures}

```ebnf
closure_expr   = [ 'async' ] , [ 'move' ] , closure_params , [ '->' , type_expr ] , expression ;
closure_params = '|' , [ param_list_lambda ] , '|' ;
```

#### Assincronia / concorrência estruturada {#async-structured-concurrency}

```ebnf
async_expr      = 'async' , block_expr ;
spawn_expr      = 'spawn' , [ 'using' , '[' , identifier_list , ']' ] , expression ;
yield_expr      = 'yield' , expression ;

select_expr     = 'select' , [ 'biased' ] , '{' , select_arms , '}' ;
select_arm      = { attribute } , pattern , '=' , await_expr , [ select_guard ] , '=>' , expression ;
await_expr      = expression , '.' , 'await' ;
select_else     = 'else' , '=>' , expression , [ ',' ] ;

nursery_expr    = 'nursery' , [ nursery_options ] , block_expr , [ nursery_handlers ] ;
nursery_options = '(' , nursery_option , { ',' , nursery_option } , ')' ;
nursery_option  = 'timeout' , ':' , expression
                | 'on_error' , ':' , ( 'cancel_all' | 'wait_all' | 'fail_fast' )
                | 'max_tasks' , ':' , expression ;
nursery_cancel  = 'on_cancel' , block_expr ;
nursery_recover = 'recover' , recover_body ;
```

#### Try / recover / finally {#try-recover-finally}

```ebnf
try_expr        = 'try' , block_expr , [ try_handlers ] ;
try_handlers    = try_recovery , [ try_finally ] | try_finally ;
try_recovery    = 'recover' , recover_body ;
recover_body    = recover_match_arms | recover_closure ;
```

#### Literais de stream e compreensões {#stream-literals-comprehensions}

```ebnf
stream_expr     = stream_comprehension_expr | stream_literal_expr ;

comprehension_expr = '[' , expression , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , ']' ;
map_comprehension  = '{' , expression , ':' , expression , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , '}' ;
set_comprehension  = 'set' , '{' , expression , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , '}' ;
generator_expr     = 'gen' , '{' , expression , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , '}' ;

comprehension_clause = 'for' , pattern , 'in' , expression
                     | 'let' , pattern , [ ':' , type_expr ] , '=' , expression
                     | 'if' , expression ;

stream_literal_expr  = 'stream' , '[' , stream_literal_body , ']' ;
stream_literal_body  = stream_range_body | stream_elements_body ;
```

#### Quote / metaprogramação em estágios {#quote-staged-metaprogramming}

```ebnf
quote_expr          = 'quote' , [ quote_stage ] , '{' , token_tree , '}' ;
quote_interpolation = splice_operator , ( identifier | '{' , expression , '}' ) ;
splice_operator     = '$' , { '$' } ;       (* um $ por nível de estágio escapado *)
quote_repetition    = splice_operator , '[' , 'for' , pattern , 'in' , expression , '{' , token_tree , '}' , ']' ;
quote_stage_escape  = '$' , '(' , 'stage' , stage_level , ')' , '{' , expression , '}' ;
quote_lift          = 'lift' , '(' , expression , ')' ;
```

`$var` faz emenda (splice) no `quote` imediatamente envolvente (estágio `N - 1`);
`$$var` no pai (`N - 2`); `$$$var` em `N - 3`; e assim por diante.

#### Quantificadores (especificações e provas) {#quantifiers-specifications-proofs}

```ebnf
forall_expr         = 'forall' , quantifier_bindings , '.' , expression ;
exists_expr         = 'exists' , quantifier_bindings , '.' , expression ;
quantifier_bindings = quantifier_binding , { ',' , quantifier_binding }
                    | '(' , quantifier_binding , { ',' , quantifier_binding } , ')' ;

quantifier_binding  =
    pattern , [ ':' , type_expr ] , [ 'in' , expression ] , [ 'where' , expression ] ;
```

Três formas são suportadas: baseada em tipo (`x: Int`), baseada em coleção (`x in items`)
e combinada (`x: Int in 0..100 where x > 0`).

#### `typeof` e teste de padrão {#typeof-and-pattern-test}

```ebnf
typeof_expr     = 'typeof' , '(' , expression , ')' ;        (* info de tipo em tempo de execução *)

(* `is` é uma alternativa de comparison_expr (§2.11): liga na precedência de
   comparação e recebe um padrão à direita. *)
comparison_expr = bitor_expr ,
                  { ( comparison_op , bitor_expr )
                  | ( 'is' , [ 'not' ] , pattern ) } ;
```

### 2.12 Padrões {#2-12-patterns}

```ebnf
pattern         = or_pattern ;
or_pattern      = guarded_pattern , { '|' , guarded_pattern } ;
guarded_pattern = and_pattern , [ guard ] ;
and_pattern     = primary_pattern , { '&' , primary_pattern } ;
primary_pattern = simple_pattern | active_pattern ;

simple_pattern  = literal_pattern
                | type_test_pattern
                | identifier_pattern
                | wildcard_pattern
                | rest_pattern
                | tuple_pattern
                | array_pattern
                | slice_pattern
                | stream_pattern
                | record_pattern
                | variant_pattern
                | reference_pattern
                | range_pattern ;

literal_pattern    = [ '-' ] , ( integer_lit | float_lit )
                   | string_lit | char_lit | byte_lit | bool_lit ;
type_test_pattern  = identifier , 'is' , type_expr ;
identifier_pattern = [ 'ref' ] , [ 'mut' ] , identifier , [ '@' , pattern ] ;
wildcard_pattern   = '_' ;
rest_pattern       = '..' ;
slice_pattern      = '[' , slice_pattern_elements , ']' ;
slice_pattern_elements = [ pattern , { ',' , pattern } , ',' ] , '..'
                       , [ ',' , pattern , { ',' , pattern } ] ;
stream_pattern     = 'stream' , '[' , stream_pattern_elements , ']' ;
record_pattern     = path , '{' , field_patterns , '}' ;
variant_pattern    = path , [ variant_pattern_data ] ;
variant_pattern_data = '(' , pattern_list , ')' | '{' , field_patterns , '}' ;
reference_pattern  = '&' , [ 'mut' ] , pattern ;
range_pattern      = range_bound , range_op , [ range_bound ]
                   | range_op , range_bound ;
range_bound        = [ '-' ] , integer_lit | char_lit | byte_lit ;
```

#### Padrões ativos (estilo F#) {#active-patterns-f-style}

```ebnf
active_pattern        = identifier , active_pattern_tail ;
active_pattern_tail   = '(' , ')'                                      (* total, sem params *)
                      | '(' , ')' , '(' , pattern_list_nonempty , ')'  (* parcial, sem params *)
                      | '(' , expression_list , ')' , '(' , [ pattern_list ] , ')' ; (* com params *)

pattern_def           = visibility , 'pattern' , identifier , [ pattern_type_params ]
                      , '(' , pattern_params , ')' , '->' , type_expr , '=' , expression , ';' ;
```

Padrões totais retornam `Bool`; padrões parciais retornam `Maybe<T>` para
extração.

### 2.13 Instruções {#2-13-statements}

```ebnf
statement       = let_stmt
                | let_else_stmt
                | provide_stmt
                | item
                | defer_stmt
                | expression_stmt ;

let_stmt        = 'let' , pattern , [ ':' , type_expr ] , [ '=' , expression ] , ';' ;
let_else_stmt   = 'let' , pattern , [ ':' , type_expr ] , '=' , expression , 'else' , block_expr ;
defer_stmt      = 'defer' , defer_body | 'errdefer' , defer_body ;
defer_body      = expression , ';' | block_expr ;
expression_stmt = expression , ';' ;
```

### 2.14 Constantes e estáticas {#2-14-constants-and-statics}

```ebnf
const_def       = visibility , ( 'const' | 'let' ) , identifier , [ generics ]
                , [ ':' , type_expr ] , '=' , const_expr , ';' ;
static_def      = visibility , 'static' , [ 'mut' ] , identifier
                , ':' , type_expr , [ '=' , const_expr ] , ';' ;
```

### 2.15 Metaprogramação {#2-15-metaprogramming}

```ebnf
meta_def        = visibility , 'meta' , identifier , meta_args , '{' , meta_rules , '}' ;
meta_args       = '(' , [ meta_params_meta ] , ')' ;
meta_param_def  = identifier , [ ':' , meta_fragment ] ;
meta_fragment   = 'expr' | 'stmt' | 'type' | 'pattern' | 'ident'
                | 'path' | 'tt' | 'item' | 'block' ;

meta_rules      = meta_rule , { '|' , meta_rule } ;
meta_rule       = pattern , '=>' , expression ;

(* Invocação de macro — apenas prefixo @ *)
meta_call       = '@' , path , meta_call_args ;
meta_call_args  = '(' , [ argument_list ] , ')'
                | '[' , token_tree , ']'
                | '{' , token_tree , '}' ;

(* Funções em tempo de compilação embutidas *)
meta_function      = '@' , meta_function_name , [ '(' , [ argument_list ] , ')' ] ;
meta_function_name = 'const' | 'error' | 'warning' | 'stringify' | 'concat' | 'cfg'
                   | 'file' | 'line' | 'column' | 'module' | 'function'
                   | 'type_name' | 'type_fields' | 'field_access'
                   | 'type_of' | 'fields_of' | 'variants_of'
                   | 'is_struct' | 'is_enum' | 'is_tuple' | 'implements' ;
```

Prioridade de análise sintática com prefixo `@` (resolvida pelo analisador):
1. `@name item …` → `attribute_item`
2. `@builtin` (em que `builtin ∈ meta_function_name`) → `meta_function`
3. `@name(args)` / `@name[…]` / `@name{…}` → `meta_call`
4. `@name` isolado → `at_literal`

Veja [Meta-funções](/pt-br/docs/reference/meta-functions) para o registro completo de
funções `@name(...)` em tempo de compilação.

### 2.16 Propriedades de tipo (introspecção em tempo de compilação) {#2-16-type-properties-compile-time-introspection}

```ebnf
type_property_expr = type_expr , '.' , type_property_name ;
type_property_name = 'size' | 'alignment' | 'stride'
                   | 'min'  | 'max'       | 'bits'
                   | 'name' | 'id' ;
```

```verum
const PTR_SIZE: Int = (&Int).size;            // 16 (ThinRef)
const FLOAT_ALIGN: Int = Float.alignment;     // 8
```

Propriedades de tipo são a superfície canônica para layout e identidade declarados.

### 2.17 Funções embutidas (sem sufixo `!`) {#2-17-built-in-functions-no-suffix}

```ebnf
builtin_call         = builtin_name , '(' , [ argument_list ] , ')' ;
builtin_io           = 'print' | 'eprint' ;
builtin_assertion    = 'assert' | 'assert_eq' | 'assert_ne' | 'debug_assert' ;
builtin_control_flow = 'panic' | 'unreachable' | 'unimplemented' | 'todo' ;
builtin_async        = 'join' | 'try_join' | 'join_all' | 'select_any' | 'ready' | 'pin' ;
builtin_name         = builtin_io | builtin_assertion | builtin_control_flow | builtin_async ;
```

Estas são **funções**, não macros. Escreva `print(f"x = {x}")` usando sintaxe comum
de chamada de função sem macros com sufixo `!`.
Veja [Funções embutidas](/pt-br/docs/reference/builtins).

### 2.18 Provas formais e verificação {#2-18-formal-proofs-and-verification}

```ebnf
theorem_decl = { attribute } , visibility , 'theorem' , theorem_tail ;
lemma_decl   = { attribute } , visibility , 'lemma' , theorem_tail ;

theorem_tail =
    theorem_name , [ generics ] , [ '(' , [ param_list ] , ')' ] ,
    [ '->' , type_expr ] ,
    ( ':' , expression , [ where_clause ] , theorem_proof_tail
    | { theorem_contract_clause } , [ ':' , expression ] ,
      [ where_clause ] , theorem_proof_tail
    ) ;

theorem_name = identifier | keyword ;

theorem_contract_clause =
      [ 'ghost' ] , 'requires' , expression , { ',' , expression }
    | [ 'ghost' ] , 'ensures' , expression , { ',' , expression }
    | 'given' , identifier , ':' , expression
    | 'from' , identifier
    | attribute ;

(* Caudas de prova podem ser delimitadas por chaves, `proof ...` direto ou sem corpo `;`.
   Ambas as chaves são obrigatórias em um corpo de prova entre chaves (`}` ausente é E029). *)
theorem_proof_tail =
      braced_proof_body , [ ';' ]
    | proof_body , [ ';' ]
    | ';' ;

braced_proof_body =
    '{' , ( proof_body | { proof_step } | tactic_expr ) , '}' ;

(* Axiomas podem aparecer no escopo de módulo ou dentro de corpos de protocolo, onde
   se tornam obrigações de prova quitadas via `proof_clause` em cada ponto de
   `implement` (§2.8). *)
axiom_decl     = 'axiom' , identifier , [ generics ] , '(' , [ param_list ] , ')'
               , [ '->' , type_expr ]
               , [ requires_clause ]
               , [ ensures_clause ]
               , [ where_clause ]
               , ';' ;

corollary_decl = 'corollary' , identifier , [ generics ] , '(' , [ param_list ] , ')'
               , [ '->' , type_expr ] , [ requires_clause ] , 'from' , identifier , proof_body ;

tactic_decl    = 'tactic' , identifier , [ generics ]
               , '(' , [ tactic_param_list ] , ')'
               , [ where_clause ] , tactic_body ;

tactic_param_list = tactic_param , { ',' , tactic_param } ;
tactic_param      = identifier , ':' , tactic_param_type
                  , [ '=' , expression ] ;
tactic_param_type = 'Expr' | 'Type' | 'Tactic' | 'Hypothesis' | 'Int'
                  | 'Prop' | type_expr ;

tactic_body       = tactic_expr | '{' , { tactic_stmt } , '}' ;
tactic_stmt =
      'let'   , identifier , [ ':' , type_expr ] , '=' , expression , ';'
    | 'if'    , expression , '{' , tactic_expr , '}' ,
                [ 'else' , ( 'if' , expression , '{' , tactic_expr , '}'
                           | '{' , tactic_expr , '}' ) ]
    | 'match' , expression , '{' ,
                match_arm , { ( ',' | ';' ) , match_arm } , [ ',' | ';' ] , '}'
    | 'fail'  , '(' , expression , ')'
    | tactic_expr , [ ';' ] ;

requires_clause = 'requires' , expression , { ',' , expression } ;

proof_body       = 'proof' , ( proof_by_tactic | proof_by_term | proof_structured ) ;
proof_by_tactic  = 'by' , tactic_expr ;
proof_by_term    = '=' , expression ;
proof_structured = '{' , { proof_step } , '}' ;

proof_step          = have_step | show_step | obtain_step | calc_chain | tactic_application ;
have_step           = 'have'   , identifier , ':' , expression , proof_justification ;
show_step           = 'show'   , expression , proof_justification ;
obtain_step         = 'obtain' , pattern , 'from' , expression ;
tactic_application  = tactic_expr , ';' ;

(* Em um passo estruturado, um ponto e vírgula não agrupado encerra a justificativa;
   use vírgulas ou uma sequência de táticas entre parênteses/chaves para passos intermediários. *)
proof_justification = 'by' , tactic_expr , { ',' , tactic_expr } ;

(* Expressões e combinadores de táticas — veja Verificação → DSL de Táticas *)
tactic_expr =
      rewrite_tactic
    | intro_tactic
    | ( 'cases' | 'induction' ) , identifier
    | 'exact' , expression
    | tactic_name , [ type_args ] , [ '(' , [ argument_list ] , ')' ]
    | tactic_expr , ';' , tactic_expr
    | '(' , tactic_expr , ')'
    | '{' , { tactic_expr , [ ';' ] } , '}'
    | 'try' , '{' , tactic_expr , '}' , [ 'else' , '{' , tactic_expr , '}' ]
    | 'repeat' , [ '(' , integer_lit , ')' ] , '{' , tactic_expr , '}'
    | 'first' , '{' , tactic_expr , { ';' , tactic_expr } , '}'
    | 'first' , '[' , tactic_expr , { ',' , tactic_expr } , ']'
    | 'all_goals' , '{' , tactic_expr , '}'
    | 'focus' , '(' , integer_lit , ')' , '{' , tactic_expr , '}' ;

rewrite_tactic = ( 'rewrite' | 'rw' ) , [ '<' ] , expression ,
                 [ 'at' , identifier ] ;
intro_tactic   = 'intro' , [ identifier | '(' , [ identifier ,
                 { ',' , identifier } ] , ')' ] ;

tactic_name = 'auto' | 'simp' | 'ring' | 'field' | 'omega' | 'blast' | 'smt'
            | 'trivial' | 'assumption' | 'contradiction' | 'induction' | 'cases'
            | 'rewrite' | 'unfold' | 'apply' | 'exact' | 'intro' | 'intros'
            | 'cubical' | 'category_simp' | 'category_law' | 'descent_check'
            | identifier ;

(* Cadeias de provas calculacionais *)
calc_chain    = 'calc' , '{' , expression , calc_step , { calc_step } , '}' ;
calc_step     = calc_relation , '{' , proof_justification , '}' , expression ;
calc_relation = '==' | '<' | '<=' | '>' | '>=' | '!=' ;
```

Exemplo de teorema com uma cadeia de prova calculacional:

```verum
theorem sum_first_n(n: Int { self >= 0 })
    ensures sum(0..=n) == n * (n + 1) / 2
{
    proof by induction n {
        case 0 => qed
        case k + 1 => calc {
            sum(0..=k + 1)
            == { by unfold(sum) }
            sum(0..=k) + (k + 1)
            == { by ih }
            k * (k + 1) / 2 + (k + 1)
            == { by ring }
            (k + 1) * (k + 2) / 2
        }
    }
}
```

---

## Camada 3 — Recuperação de Erros {#layer-3-error-recovery}

As estratégias de recuperação do analisador sintático são codificadas na gramática para que
as ferramentas se comportem de forma consistente entre implementações.

```ebnf
error_recovery  = synchronize_on_semicolon
                | synchronize_on_brace
                | synchronize_on_keyword
                | insert_missing_delimiter
                | skip_invalid_tokens ;

synchronize_on_semicolon = { token - ';' } , ';' ;
synchronize_on_brace     = { token - '}' } , '}' ;
synchronize_on_keyword   = { token - keyword } , keyword ;

insert_missing_delimiter = insert_semicolon | insert_closing_brace | insert_closing_paren ;

unclosed_delimiter_error = '(' , { token - ')' } , end_of_file
                         | '[' , { token - ']' } , end_of_file
                         | '{' , { token - '}' } , end_of_file ;
```

Pontos de recuperação: `;`, `}`, `{`, `fn`, `type`, `implement`, `module`,
`mount`. O analisador sintático pula tokens até alcançar um deles e retoma,
emitindo um diagnóstico por recuperação sem erros em cascata.

---

## Referências cruzadas {#cross-references}

| Se você quiser ler sobre… | Veja |
|---|---|
| Apresentação amigável destas produções | [Linguagem → Sintaxe](/pt-br/docs/language/syntax) |
| Superfície do sistema de tipos | [Linguagem → Tipos](/pt-br/docs/language/types), [Tipos de refinamento](/pt-br/docs/language/refinement-types), [Tipos dependentes](/pt-br/docs/language/dependent-types) |
| Padrões em profundidade | [Linguagem → Padrões](/pt-br/docs/language/patterns) |
| Funções, contratos | [Linguagem → Funções](/pt-br/docs/language/functions) |
| Referências, CBGR | [Linguagem → Referências](/pt-br/docs/language/references), [CBGR](/pt-br/docs/language/cbgr) |
| Semântica do sistema de contextos | [Linguagem → Sistema de contextos](/pt-br/docs/language/context-system) |
| Async / nursery / select | [Linguagem → Async](/pt-br/docs/language/async-concurrency) |
| Sistema de macros / quote | [Linguagem → Metaprogramação](/pt-br/docs/language/meta/overview) |
| Contratos de fronteira FFI | [Linguagem → FFI](/pt-br/docs/language/ffi) |
| Semântica da DSL de provas | [Verificação → Provas](/pt-br/docs/verification/proofs) |
| Tabela de precedência de operadores | [Referência → Operadores](/pt-br/docs/reference/operators) |
| Índice completo de palavras-chave | [Referência → Palavras-chave](/pt-br/docs/reference/keywords) |
| Semântica de atributos | [Referência → Registro de atributos](/pt-br/docs/reference/attribute-registry) |

## Ferramentas {#tooling}

Verifique qualquer arquivo-fonte `.vr` com o analisador sintático e o verificador de
tipos em tempo real usando `verum check`:

```bash
verum check path/to/file.vr
```

Erros de sintaxe relatam o intervalo exato do token e a construção gramatical esperada.
Para inspecionar diretamente o código-fonte completo da gramática legível por máquina, abra
`grammar/verum.ebnf` no repositório do compilador.