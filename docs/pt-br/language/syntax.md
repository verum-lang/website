---
sidebar_position: 2
title: Sintaxe
description: A superfície léxica e sintática completa de Verum.
locale: "pt-br"
canonicalId: "language/syntax"
canonicalSha256: "4a486258e0f74b73"
slug: "/pt-br/docs/language/syntax"
---

# Sintaxe {#syntax}

A sintaxe concreta de Verum é definida pela
[referência da gramática](/pt-br/docs/reference/grammar-ebnf). Esta página é um
guia acessível ao leitor, um nível abaixo da gramática EBNF e um nível
acima das páginas de referência por recurso.

Se você vem de Rust, TypeScript, Go ou C++, comece por
**[Modelo Mental e Pedra de Roseta](/pt-br/docs/getting-started/mental-model)**
para um mapa lado a lado das principais convenções de superfície:

- **Uma única forma de tipo**: `type Name is ...;` define registros, tipos soma, newtypes, aliases, refinamentos e protocolos.
- **Pontos em todo lugar**: `.` separa módulos, tipos, variantes e itens associados — Verum nunca usa `::`.
- **`@` para tempo de compilação, nunca `!`**: atributos (`@derive(...)`), metafunções (`@cfg(...)`) e macros (`@sql_query(...)`) usam `@`; funções embutidas (`print(...)`, `assert(...)`, `panic(...)`) são chamadas comuns.
- **Blocos orientados a expressões**: `if`, `match`, `loop` e `{ ... }` produzem valores; um `;` ao final descarta o valor de um bloco para `()`.

```verum
mount core.io.print;

type Point is { x: Float, y: Float };

public fn norm_sq(p: &Point) -> Float
    ensures result >= 0.0
{
    p.x * p.x + p.y * p.y
}

fn main() {
    let origin = Point { x: 3.0, y: 4.0 };
    print(f"norm^2 = {norm_sq(&origin)}");
}
```

## Tabela de referência rápida de sintaxe {#syntax-quick-reference}

| Construção | Sintaxe Verum | Observação |
|---|---|---|
| Registro (struct) | `type Point is { x: Float, y: Float };` | Ponto e vírgula encerra declarações `type` |
| Tipo soma (enum) | `type Result<T, E> is Ok(T) \| Err(E);` | Qualificado com `.` (`Result.Ok(v)`) |
| Protocolo (trait) | `type Show is protocol { fn show(&self) -> Text; };` | Implementado via `implement Show for T { ... }` |
| Newtype e refinamento | `type Port is Int { 1 <= self && self <= 65535 };` | Verificado estaticamente ou via SMT |
| Importação | `mount core.collections.{List, Map};` | Pontos em todo lugar — nunca `::` |
| String de formato | `f"x={x}, y={y:.2}"` | Sem macro `format!` |
| Embutidas e macros | `print("hi")`, `assert(ok)`, `@derive(Clone)` | `@` para tempo de compilação; nunca `!` |
| Teste de padrão | `val is Maybe.Some(x)` | Substitui `matches!` |

## Estrutura léxica {#lexical-structure}

### Palavras-chave {#keywords}

Verum mantém seu vocabulário reservado central pequeno: apenas **3 palavras-chave centrais**
são reservadas incondicionalmente em toda a gramática:

```
let   fn   is
```

Além disso, **51 palavras-chave adicionais** são recusadas em posição de vinculação
(`let <name> = ...`, parâmetros de função e vinculações de padrão) —
abrangendo palavras de fluxo de controle (`if`, `else`, `match`, `for`, `while`,
`loop`, `return`, `break`, `continue`), palavras de declaração e modificadores
(`type`, `mount`, `async`, `mut`, `ref`, `const`, `static`, `unsafe`,
`public`, `pub`, `private`, `where`, `move`, `with`, `checked`, `view`),
e literais booleanos (`true`, `false`).

As demais palavras-chave são **contextuais** — atuam como palavras-chave apenas
onde a gramática as espera e como identificadores comuns nos demais lugares.
Por exemplo, `protocol` introduz um protocolo em
`type Show is protocol { ... };` e é um nome de variável comum em
`let protocol = "https";`.

Categorias de palavras-chave (veja **[Palavras-chave](/pt-br/docs/reference/keywords)** para
a decomposição normativa completa das 3 palavras-chave centrais reservadas, das 51
palavras-chave recusadas em posição de vinculação e de todas as palavras-chave contextuais):

| Categoria            | Membros representativos                                              |
|----------------------|----------------------------------------------------------------------|
| **Reservadas centrais** | `let`, `fn`, `is`                                                 |
| **Primárias**        | `type`, `where`, `using`                                             |
| **Controle**         | `if`, `else`, `match`, `for`, `while`, `loop`, `break`, `continue`, `return`, `in` |
| **Async e erros**    | `async`, `await`, `spawn`, `defer`, `errdefer`, `yield`, `throw`, `throws`, `select`, `nursery`, `biased`, `try`, `recover`, `finally`, `on_cancel` |
| **Modificadores**    | `mut`, `const`, `unsafe`, `pure`, `static`, `meta`, `cofix`, `extern`, `move`, `ref`, `volatile`, `default` |
| **Visibilidade**     | `public`, `pub`, `internal`, `protected`, `private`                  |
| **Módulo e contexto**| `module`, `mount`, `link`, `implement`, `context`, `protocol`, `extends`, `self`, `super`, `cog`, `as`, `provide`, `inject`, `layer`, `ffi` |
| **Contratos**        | `requires`, `ensures`, `invariant`, `decreases`, `result`, `some`    |
| **Provas**           | `theorem`, `lemma`, `axiom`, `corollary`, `proof`, `calc`, `have`, `show`, `suffices`, `obtain`, `by`, `qed`, `induction`, `cases`, `contradiction`, `forall`, `exists`, `implies`, `tactic` |
| **Tipos**            | `affine`, `linear`, `inductive`, `coinductive`, `stream`, `tensor`, `dyn`, `checked`, `view`, `with`, `unknown`, `typeof`, `Self`, `Type`, `Prop`, `Level`, `universe` |
| **Valores**          | `true`, `false`                                                      |

Verum não possui a palavra-chave nem o literal `null`; a ausência é representada
por `Maybe.None`. A enumeração completa é normativa e está em
**[Palavras-chave](/pt-br/docs/reference/keywords)**.

### Identificadores {#identifiers}

```ebnf
ident_start    = letter | '_' ;
ident_continue = letter | digit | '_' ;
identifier     = ident_start , { ident_continue } ;
```

Identificadores são sequências de letras Unicode, dígitos e sublinhados,
começando com uma letra ou sublinhado. Nomes de tipos e construtores
convencionalmente usam `UpperCamelCase`; funções e variáveis usam
`snake_case`; constantes usam `SCREAMING_SNAKE_CASE`. Essas convenções
não são impostas pelo compilador.

### Literais numéricos {#numeric-literals}

Literais inteiros e de ponto flutuante podem incluir sublinhados como separadores de dígitos
e sufixos de tipo opcionais.

```verum
42             // Int (default, 64-bit signed)
42i32          // Int32
42u64          // UInt64
1_000_000      // underscore separator
0xFF           // hex
0o77           // octal
0b1010         // binary
0xDEAD_BEEF    // hex with separator
0xFF_u8        // hex with suffix (underscore separates hex digits from suffix)

3.14           // Float (default, Float64)
3.14f32        // Float32
2.7e-3         // scientific notation
1.5e10f64      // explicit Float64
```

Literais inteiros decimais, binários e octais aceitam sufixos diretos
(`42u64`, `0b1010u8`) ou sufixos separados por sublinhado (`42_u64`).
Literais hexadecimais exigem um sublinhado antes do sufixo (`0xFF_u8`)
para que os dígitos hexadecimais `a–f` não sejam ambíguos.

Sufixos inteiros:

```
i8  i16  i32  i64  i128  isize
u8  u16  u32  u64  u128  usize
```

Sufixos de ponto flutuante:

```
f32  f64
```

### Literais de string {#string-literals}

Quatro formas:

```verum
"hello"                           // plain string, escapes processed
"""raw
multiline
no \n escapes"""                  // raw multiline string

b"bytes only, ASCII"              // byte string — produces &[Byte]
f"interpolated {expr}"            // format literal — produces Text
```

Literais de string de bytes produzem valores `&[Byte]` imutáveis. Seu comprimento
inclui bytes nulos embutidos. Um escape `\xNN` codifica um byte. Tornar
a vinculação mutável permite substituir a referência preservando o
armazenamento somente leitura do literal.

### `format(fmt, …args)` {#format-fmt-args}

`format("…", args…)` é um **desugar em tempo de compilação** que reescreve para um
literal de string interpolado e compartilha o mesmo pipeline de abaixamento de
`f"…"`. Ambas as formas produzem um valor `Text`.

```verum
format("released_{}", id)          // ≡  f"released_{id}"
format("a={}, b={}", 1, 2)         // ≡  f"a={1}, b={2}"
format("spec {:?}", v)             // ≡  f"spec {v}"  (spec is stripped)
format("escaped {{ and }}")        // ≡  f"escaped {{ and }}"
```

Formas de espaço reservado compatíveis com `format`:

| Forma        | Significado                                   |
|--------------|-----------------------------------------------|
| `{}`         | interpolação posicional anônima               |
| `{:spec}`    | anônima com especificador (especificador descartado) |
| `{{` / `}}`  | `{` / `}` literais escapados                  |

Espaços reservados posicionais (`{0}`) e nomeados (`{x}`) **não** são compatíveis
com o desugar `format(...)`. Use `f"{x}"` diretamente para interpolações nomeadas.

Regra de aridade: o número de espaços reservados `{…}` deve ser igual ao número de
argumentos fornecidos após `fmt`. Uma incompatibilidade mantém a chamada inalterada,
e a verificação de tipos relata `undefined function: format`.

### Especificadores de formato em `f"…"` {#format-specifiers-in-f}

Ao contrário do desugar `format(...)` acima — que descarta especificadores — uma
**f-string literal os renderiza**. As seguintes formas são aplicadas ao
valor interpolado:

| Especificador | Efeito | Exemplo → saída |
|---------------|--------|-----------------|
| `{:?}` | Representação de depuração | `f"{Some(5):?}"` → `Some(5)` |
| `{:x}` / `{:X}` | Hexadecimal, minúsculas / maiúsculas | `f"{255:x}"` → `ff` |
| `{:b}` | Binário | `f"{5:b}"` → `101` |
| `{:o}` | Octal | `f"{8:o}"` → `10` |
| `{:N}` | Largura mínima `N` | `f"[{42:6}]"` → `[    42]` |
| `{:0N}` | Largura preenchida com zeros | `f"{42:06}"` → `000042` |
| `{:<N}` / `{:>N}` | Alinhamento à esquerda / direita | `f"[{42:<6}]"` → `[42    ]` |
| `{:^N}` | Alinhamento centralizado | `f"[{42:^6}]"` → `[  42  ]` |
| `{:.N}` | Precisão de ponto flutuante (`N` dígitos fracionários) | `f"{3.14159:.2}"` → `3.14` |
| `{:+}` | Sinal explícito | `f"{42:+}"` → `+42` |

Números alinham-se à direita por padrão; `<`, `>` e `^` sobrescrevem o alinhamento.
Precisão e largura compõem-se (`f"{3.14159:8.2}"` → `    3.14`).

:::note{title="`{:e}` é aceito e ignorado"}
`f"{31415.9:e}"` imprime `31415.9`, não `3.14159e4` — o especificador é
analisado e descartado em vez de rejeitado, portanto um programa que solicita
notação científica recebe saída decimal simples sem diagnóstico.
Os protocolos `LowerExp` e `UpperExp` existem em `core/text/format.vr`,
mas o abaixamento de especificadores de formato ainda não despacha para eles.
:::

Strings multilinhas brutas (`"""..."""`) não processam sequências de escape e
não interpolam. Aspas `"` e `""` embutidas não exigem escape; uma sequência de
três ou mais `"` consecutivas fecha o literal, com quaisquer aspas excedentes
além do `"""` de fechamento retidas como aspas finais literais:

```verum
let r1 = """content with " inside""";        // content with " inside
let r2 = """"quoted value"""";               // "quoted value" (4 aspas de fechamento -> 1 " literal + """)
let r3 = """""double-quoted""""";            // ""double-quoted"" (5 aspas de fechamento -> 2 "" literais + """)
```

Para strings multilinhas com interpolação, use `f"""..."""` (com
interpolações `{expr}` e segmentos literais brutos) ou literais multilinhas com tag
como `sql#"""..."""` (que suportam interpolação `${expr}`).

### Literais com tag {#tagged-literals}

```verum
json#"{...}"           sql#"""SELECT..."""
rx#"[0-9]+"            url#"https://example.com"
d#"2026-04-17"         ip#"2001:db8::1"
```

Literais com tag carregam uma etiqueta de domínio que atribui um tipo nominal
(`Json`, `SqlQuery`, `Regex`, `Uri`, `DateTime`, `IpAddr`, `ShellCommand`, …)
em vez de `Text` simples. No pipeline padrão da CLI, `json#` e `sh#` recebem
verificações estruturais em tempo de análise sintática e `sh#` é rebaixado
diretamente para `ShellCommand`; a análise completa de conteúdo em tempo de
compilação via `LiteralRegistry` executa em `MacroExpansionPhase`
(`verum_compiler::api::compile_with_config`). Veja
**[Literais com tag](/pt-br/docs/language/tagged-literals)** para o registro
completo e os limites atuais de validação.

### Literais de caractere {#character-literals}

```verum
'a'          // simple Unicode scalar
'\n'         // escape
'\\'         // backslash
'\''         // apostrophe
'\x7F'       // hex byte
'\u{1F600}'  // Unicode scalar by hex code point
```

Literais de caractere de byte único usam o prefixo `b` (`b'a'`, `b'\n'`,
`b'\x41'`) e têm tipo `Byte`.

### Sequências de escape {#escape-sequences}

| Escape        | Significado                  |
|---------------|------------------------------|
| `\n`          | quebra de linha              |
| `\r`          | retorno de carro             |
| `\t`          | tabulação                    |
| `\0`          | byte nulo                    |
| `\a`          | campainha                    |
| `\b`          | retrocesso                   |
| `\f`          | avanço de página             |
| `\v`          | tabulação vertical           |
| `\\`          | barra invertida              |
| `\'`          | apóstrofo                    |
| `\"`          | aspas duplas                 |
| `\xNN`        | byte hexadecimal             |
| `\u{NN..NN}`  | ponto de código Unicode      |

Escapes são processados em `"..."` e `f"..."`, mas **não** em `"""..."""`,
`f"""..."""` ou literais com tag brutos (`tag#"""..."""`).

### Literais booleanos {#boolean-literals}

```verum
true   false
```

### Literais adaptativos ao contexto {#context-adaptive-literals}

Literais de cor hexadecimal possuem sintaxe dedicada para literais autônomos:

```verum
#FF0000             // hex colour (RGB — 6 hex digits)
#FF0000FF           // hex colour (RGBA — 8 hex digits)
```

Literais de cor hexadecimal recebem 6 (RGB) ou 8 (RGBA) dígitos hexadecimais sem sufixo
de tipo. Outras formas com sigilo pertencem a contextos sintáticos específicos, e não a
literais autônomos: `@name(...)` invoca uma metafunção em tempo de compilação (nomes
desconhecidos geram `E0410`), e `$ident` / `${expr}` são emendas (*splices*) de estágio
válidas apenas dentro de blocos `quote { ... }` / corpos `meta` (`M401` fora deles).

### Comentários {#comments}

```verum
// line comment
/* block comment /* nested block comments are supported */ */
/// doc comment — attaches to the following item
//! inner doc comment — attaches to the enclosing item
```

Comentários de bloco (`/* ... */`) **aninhavam-se de forma limpa** em profundidade arbitrária, permitindo
comentar regiões que já contêm comentários de bloco.

### Operadores {#operators}

Tabela completa de precedência e sobrecarga de protocolos em
**[Operadores](/pt-br/docs/reference/operators)**. As famílias em alto nível:

| Família             | Operadores                                       |
|---------------------|--------------------------------------------------|
| Aritméticos         | `+` `-` `*` `/` `%` `**`                         |
| Comparação          | `==` `!=` `<` `>` `<=` `>=`                      |
| Lógicos             | `&&` `\|\|` `!`                                  |
| Bit a bit           | `&` `\|` `^` `<<` `>>` `~`                       |
| Atribuição          | `=` `+=` `-=` `*=` `/=` `%=` `&=` `\|=` `^=` `<<=` `>>=` |
| Intervalo           | `..` `..=`                                       |
| Pipe                | `\|>`                                            |
| Seta                | `->` `=>`                                        |
| Especificação       | `implies` `<->`                                  |
| Opcional            | `?.` `??` `?`                                    |
| Caminho / membro    | `.`                                              |

Verum usa `.` uniformemente para caminhos de módulos, itens associados, construtores de
variantes, acesso a campos e chamadas de métodos — nunca `::`.

Operadores especiais com comportamento semelhante ao de palavras-chave:

- `is` — teste de padrão e tipo (`value is Some(x)`, `x is Int`, `value is not None`).
- `as` — conversão / coerção explícita de tipo (`x as Int`, `x as &T`).
- `in` — teste de pertinência (`k in keys`) e iteração de laços/quantificadores.
- `.await` — espera por futuro (`fut.await`).


## Itens de nível superior {#top-level-items}

Um arquivo (módulo) é uma sequência de itens. Um **item** é qualquer um dos seguintes:

```verum
mount core.io;                                           // import (stdlib module)
public type Color is Red | Green | Blue;                 // type definition
public const MAX: Int = 1024;                            // constant
public static mut LOG_LEVEL: Int = 0;                    // mutable static
module net { /* nested module */ }                       // submodule
fn main() { /* … */ }                                    // function
implement Display for Color { /* … */ }                  // protocol implementation
context Database { /* … */ }                             // context definition
layer AppLayer { provide Database = Pool.new(); }        // context layer
type Serializable is protocol { /* … */ };               // protocol (as a type kind)
extern "C" { fn c_fn(x: Int) -> Int; }                   // extern FFI block
ffi OpenSSL extends Crypto { /* … */ }                   // FFI boundary
pattern Even(n: Int) -> Bool = n % 2 == 0;               // active pattern
meta fn derive_eq<T>() -> TokenStream { /* … */ }        // meta function
theorem add_comm(a: Int, b: Int) -> Bool
    ensures a + b == b + a
{ proof by auto }                                        // theorem
@framework(lurie_htt, "HTT 6.1.0.6")
axiom infinity_topos_presentable<E: InfinityTopos>(e: E) -> Bool
    ensures e.is_presentable();                          // framework axiom
@verify(formal) fn critical() { /* … */ }                // attributed item
```

### Visibilidade {#visibility}

`public` é o modificador de visibilidade canônico (`pub` também é aceito como
uma forma abreviada equivalente). O verificador de acesso de módulos distingue essas
formas quando uma declaração chega até ele:

- `public` — visível para qualquer módulo.
- `public(cog)` — visível dentro do mesmo `cog`.
- `public(super)` — visível apenas para o módulo pai imediato.
- `public(in path)` — visível dentro do módulo nomeado e de sua subárvore.
- *(nenhum)* ou `private` — privado ao módulo definidor.
- `internal` e `protected` — limitados ao módulo definidor pelo
  verificador atual. `internal` não é um alias de `public(cog)`;
  `protected` não concede acesso a tipos implementadores nem a submódulos.

Importações de código-fonte podem rejeitar declarações restritas antes que essas regras sejam
aplicadas, e alguns caminhos de carregamento de projeto não preservam suas
restrições. Veja **[Módulos → Visibilidade](/pt-br/docs/language/modules#visibility)**
para as limitações de importação e de acesso qualificado.

### Atributos em itens {#attributes-on-items}

Itens podem ser prefixados com um ou mais atributos `@`:

```verum
@derive(Clone, Eq)
@repr(C)
public type Point is { x: Float, y: Float };

@verify(formal)
fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires amount > 0, from.balance >= amount
    ensures  to.balance - old(to.balance) == amount
{
    from.balance -= amount;
    to.balance   += amount;
}
```

Veja **[Atributos](/pt-br/docs/language/attributes)** e
**[Registro de atributos](/pt-br/docs/reference/attribute-registry)**.

## Orientado a expressões {#expression-oriented}

Quase tudo é uma expressão. `if`, `match`, `{}`, `loop` e
construções de fluxo de controle produzem valores.

```verum
let status = if code < 300 {
    "ok"
} else if code < 500 {
    "client-error"
} else {
    "server-error"
};

let count = match classify(msg) {
    Priority.High   => 10,
    Priority.Normal => 1,
    Priority.Low    => 0,
};
```

Um bloco `{ s1; s2; expr }` retorna `expr`. Um `;` ao final converte
`expr` em uma instrução cujo valor é `()`.

```verum
fn two() -> Int { 1 + 1 }       // returns 2
fn unit() -> ()  { 1 + 1; }     // returns ()
```

### Expressões divergentes {#divergent-expressions}

Expressões que nunca retornam têm tipo `!` (never). O compilador
trata qualquer expressão após elas como inalcançável.

```verum
fn choose(x: Int) -> Int {
    if x < 0 { panic("negative") }     // panic : !
    else     { x }
}
```

`panic`, `unreachable`, `unimplemented`, `todo`, `return`, `break`,
`continue` e `throw` são divergentes.

## Instruções {#statements}

```verum
let x = 42;                        // binding
let (a, b) = pair;                 // destructuring binding
let mut counter = 0;               // mutable binding
let Some(user) = find(id) else {   // `let else` — diverge on pattern fail
    return not_found();
};
counter += 1;                      // assignment
(a, b) = (b, a);                   // destructuring assignment
defer cleanup();                   // always runs at scope exit
errdefer log_error();              // runs only on error exit
provide Clock = SystemClock.new(); // context provision
foo();                             // expression statement
```

Instruções terminam com `;`, exceto expressões semelhantes a blocos em posição de
instrução (`if`, `match`, `loop`, `{}`), que se encerram automaticamente.

### Posições de padrão {#pattern-positions}

Padrões aparecem em:

- ramos `match`
- vinculações `let`
- parâmetros de função
- guardas `if let` / `while let`
- vinculações de laço `for`
- `let else` (refutável)
- alvos de atribuição por desestruturação

```verum
for User { id, name, email: _ } in users { ... }
if let Maybe.Some(x) = opt && x > 0 { ... }
while let Maybe.Some(line) = reader.next() { ... }
```

Veja **[Padrões](/pt-br/docs/language/patterns)** para a gramática completa.

## Quebras de linha e ponto e vírgula {#line-endings-and-semicolons}

Pontos e vírgulas separam instruções. A última expressão em um bloco é o seu
valor e **não** é seguida por `;`. Adicionar um `;` transforma-a em uma
instrução avaliada como `()`.

```verum
fn two() -> Int { 1 + 1 }          // returns 2
fn unit() -> ()  { 1 + 1; }        // returns ()
```

Quebras de linha não são significativas — um programa Verum é insensível ao
fato de instruções abrangerem uma linha ou várias.

## Caminhos {#paths}

Um **caminho** é uma sequência de identificadores separados por pontos que nomeia um item:

| Caminho | Papel |
|---------|-------|
| `core.io.print` | Função da biblioteca padrão |
| `core.collections.Map` | Tipo da biblioteca padrão |
| `core.math.frameworks.lurie_htt.infinity_topos_characterization` | Axioma de framework |
| `self.field` | Instância atual ou módulo atual |
| `super.function` | Item do módulo pai |
| `cog.types.User` | Item da raiz do `cog` atual |

Raízes:

- `core` — a raiz da biblioteca padrão incluída em toda instalação do Verum
  (`core.io`, `core.collections`, `core.math`, `core.async`, `core.net`,
  `core.security`, …).
- `cog` — a raiz do `cog` (pacote) atual.
- `self` — o módulo atual.
- `super` — o módulo pai.

## Genéricos e argumentos de tipo {#generics-and-type-arguments}

Parâmetros de tipo são escritos entre colchetes angulares após o nome do item:

```verum
fn identity<T>(x: T) -> T { x }

type Pair<A, B> is (A, B);

implement<T: Ord> SortedList for List<T> { ... }
```

A invocação com tipos explícitos usa os mesmos colchetes angulares — tanto em
posição de tipo quanto como argumentos de tipo no ponto de chamada:

```verum
let xs: List<Int> = List.new();
let xs = List.new<Int>();
let n  = identity<Text>("hi");
```

Verum **não tem turbofish no estilo Rust**: `::<T>` não é sintaxe válida
em Verum na [referência da gramática](/pt-br/docs/reference/grammar-ebnf). O
analisador sintático desambigua `foo<T>(args)` de `foo < T` apenas por antecipação (*lookahead*).

## Cláusulas de contexto `using` {#using-context-clauses}

A cláusula `using [...]` declara dependências em tempo de execução (contextos) e
aparece canonicamente após o tipo de retorno de uma função ou tipo de função:

```verum
fn fetch(url: &Url) -> Response using [Http];

fn send_to_all(msg: &Text) -> ()
    using [Database, Logger, Metrics]
{
    ...
}
```

Um único contexto pode dispensar os colchetes:

```verum
fn read(path: &Path) -> Text using FileSystem;
```

A sintaxe completa suporta especificações de contexto **negativas**, **condicionais**, **transformadas**
e **com alias**:

```verum
fn pure_calc() using [!IO, !Random, !State<_>]       // negative — must not use
fn maybe_track() using [Analytics if cfg.prod]       // conditional
fn tx() using [Database.transactional()]             // transformed
fn dual() using [Database as primary,                // aliased
                 Database as replica]
```

:::note{title="Gramática de transformação de contexto vs. transformadores distribuídos"}
A forma de contexto transformada é analisada via
`transformed_context = context_path, context_transform, { ... }` com
`context_transform = '.', identifier, ['(', [transform_args], ')']` na
gramática. A posição de transformação aceita qualquer identificador; nomes como
`transactional()` e `scoped()` ilustram o formato gramatical e
não são transformadores embutidos distribuídos em `core/`.
:::

Veja **[Sistema de contextos](/pt-br/docs/language/context-system)** para mais detalhes.

## Cláusulas where e contratos {#where-clauses-and-contracts}

```verum
fn sort<T>(xs: &mut List<T>) where T: Ord { ... }

fn process<T, U>(xs: &List<T>) -> List<U>
    where T: Clone + Debug,
          U: From<T>,
          type U.Item: Display
{ ... }

@verify(formal)
fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires amount > 0, from.balance >= amount
    ensures  to.balance == old(to.balance) + amount
    ensures  from.balance == old(from.balance) - amount
{ ... }

fn abs(x: Int) -> Int where ensures result >= 0 {
    if x >= 0 { x } else { -x }
}
```

Restrições de assinatura e cláusulas de contrato seguem quatro formas distintas:

- **`where T: Bound`** / **`where type U.Item: Bound`** — restrições genéricas e
  de tipos associados.
- **`where meta ...`** — invariantes em tempo de compilação sobre parâmetros
  `meta` genéricos.
- **`requires` / `ensures` / `decreases` diretos** — cláusulas de contrato em
  assinaturas de funções e teoremas. Tanto expressões separadas por vírgula
  (`requires a > 0, b > 0` / `ensures result >= a, result >= b`) quanto
  cláusulas repetidas em linhas separadas são analisadas e combinam seus predicados em conjunção.
  `decreases m, n` declara uma medida de terminação lexicográfica.
- **`where ensures ...`** — forma abreviada compacta de pós-condição
  (`where ensures result >= 0`, ou separada por vírgula
  `where ensures p1, ensures p2`), conveniente em assinaturas de uma única linha.
  Pré-condições sempre usam `requires` direto (`where requires` não é
  analisado).

Qualquer cláusula de contrato pode ser prefixada com `@ghost` para especificações
exclusivas de prova apagadas em tempo de execução, e literais de contrato `contract#"..."` /
`contract#"""..."""` também são aceitos. Veja
**[Verificação → Contratos](/pt-br/docs/verification/contracts)** para a semântica
completa de contratos.

## Anotações e refinamentos {#annotations-and-refinements}

Tipos e funções podem carregar refinamentos (predicados que devem ser satisfeitos):

```verum
type Probability is Float { 0.0 <= self && self <= 1.0 };

fn safe_divide(a: Int, b: Int { self != 0 }) -> Int { a / b }
```

Veja **[Tipos de refinamento](/pt-br/docs/language/refinement-types)**.

## Atribuições {#assignments}

A atribuição por desestruturação reutiliza a gramática de padrões. Veja
**[Desestruturação](/pt-br/docs/language/destructuring)** para a matriz completa
de formas.

```verum
(a, b) = (b, a);
[first, ..rest] = items;
Point { x, y, .. } = origin();
(x, y) += (dx, dy);
```

## O que esta página omite {#what-this-page-omits}

Muitos recursos têm suas próprias páginas dedicadas. Esta página cobre a
superfície **estrutural** — o formato da gramática e as regras para
terminais. Semântica e detalhes:

- Tipos: **[Tipos](/pt-br/docs/language/types)**
- Funções: **[Funções](/pt-br/docs/language/functions)**
- Padrões: **[Padrões](/pt-br/docs/language/patterns)**
- Memória: **[Modelo de memória](/pt-br/docs/language/memory-model)** e **[Referências](/pt-br/docs/language/references)**
- Async: **[Async e concorrência](/pt-br/docs/language/async-concurrency)**
- Contextos: **[Sistema de contextos](/pt-br/docs/language/context-system)**
- Provas: **[DSL de provas](/pt-br/docs/language/proof-dsl)**

## Veja também {#see-also}

- **[Modelo Mental e Pedra de Roseta](/pt-br/docs/getting-started/mental-model)** — mapa rápido de sintaxe a partir de Rust, TypeScript, Go e C++.
- **[Gramática (EBNF)](/pt-br/docs/reference/grammar-ebnf)** — gramática normativa.
- **[Palavras-chave](/pt-br/docs/reference/keywords)** — lista completa de palavras-chave.
- **[Operadores](/pt-br/docs/reference/operators)** — tabela de precedência.
- **[Literais com tag](/pt-br/docs/language/tagged-literals)** — registro de tags.
