---
sidebar_position: 2
title: Palavras-chave
description: "Referência completa em 3 níveis das palavras-chave reservadas, não vinculáveis e contextuais do Verum."
locale: "pt-br"
canonicalId: "reference/keywords"
canonicalSha256: "d34372ffb1a2f2de"
slug: "/pt-br/docs/reference/keywords"
---

# Palavras-chave {#keywords}

O Verum mantém sua gramática central compacta enquanto dá espaço para
identificadores do dia a dia. Entender quais palavras você pode usar como
nomes de variáveis resume-se a **três níveis**:

1. **Palavras-chave reservadas centrais (3)** — `let`, `fn`, `is`.
   Reservadas em qualquer lugar.
2. **Recusadas em posição de vinculação (51 adicionais; 54 não
   vinculáveis no total)** — tokens que não podem ser vinculados como uma
   variável simples em `let <name> = ...`, parâmetros de função ou
   vinculações de padrão (`45` palavras-chave `E071` adicionais mais
   `mut`, `ref`, `true`, `false`, `self`, `Self`).
3. **Palavras-chave contextuais** — palavras que carregam significado
   especial apenas em posições gramaticais específicas e permanecem
   identificadores válidos em qualquer outro lugar.

```verum
// Nível 1 e Nível 2 — recusadas em posição de vinculação
// let fn = 1;           // error<E071>: 'fn' is a reserved keyword
// let view = 5;         // error<E071>: 'view' is a reserved keyword
// let async = 42;       // error<E071>: 'async' is a reserved keyword
// let checked = true;   // error<E071>: 'checked' is a reserved keyword
// let match = 0;        // error<E071>: 'match' is a reserved keyword

// Nível 3 — palavras-chave contextuais utilizáveis como variáveis comuns
let protocol = 6;        // válido
let result = protocol + 1;
let meta = "header";
let default = 42;
print(f"{protocol}, {result}, {meta}, {default}");
```

:::tip{title="Correspondência por token completo"}
Palavras-chave são correspondidas como tokens completos. Qualquer
identificador mais longo que comece com uma palavra-chave — como
`fn_pointer`, `is_valid`, `view_id` ou `match_count` — é um
identificador comum em qualquer lugar.
:::

---

## Início rápido {#quick-start}

Veja as três palavras-chave reservadas centrais do Verum (`let`, `fn`, `is`)
junto com correspondência de tipos soma e identificadores contextuais
(`status`, `ready`):

```verum
type Status is Ready | Busy(Int);

fn describe(s: &Status) -> Text {
    match s {
        Status.Ready => "ready",
        Status.Busy(n) => f"busy:{n}",
    }
}

fn main() {
    // Only let, fn, and is are core vocabulary; contextual names remain usable
    let status = Status.Busy(3);
    let ready = status is Status.Ready;
    assert(!ready);
    assert_eq(describe(&status), "busy:3");
    print(f"keywords ok: {describe(&status)}");
}
```

## Nível 1 — Palavras-chave reservadas centrais (3) {#tier-1-core-reserved-keywords-3}

Estes três tokens formam a espinha dorsal estrutural da sintaxe do
Verum e **nunca** podem aparecer como identificadores em qualquer posição:

| Palavra-chave | Papel |
|---|---|
| `let` | Vinculação de variável e de padrão (`let x = ...;`). |
| `fn` | Definição de função e gerador (`fn foo() { ... }`, `fn* gen() { ... }`). |
| `is` | Separador unificado de definição de tipo (`type T is ...;`) e operador de teste de padrão (`x is Some(v)`). |

```verum
let fn_pointer = compute;   // válido — correspondência apenas de token completo
let is_ready = true;        // válido
```

---

## Nível 2 — Recusadas em posição de vinculação (51 adicionais; 54 não vinculáveis no total) {#tier-2-refused-in-binding-position-51-additional-54-total-unbindable}

Além de `let`, `fn` e `is`, o parser ativo
(`crates/verum_fast_parser/src/pattern.rs`) recusa **51 tokens
adicionais** em posição de vinculação de variável (`let <name> = ...`,
parâmetros de função e vinculações de padrão desestruturado), totalizando
**54 identificadores não vinculáveis**.

### 45 palavras-chave `E071` adicionais {#45-additional-e071-keywords}

Tentar vincular qualquer uma das 45 palavras a seguir (ou as 3
palavras-chave de Nível 1 acima — **48 palavras `E071` no total**) falha
com `error<E071>: '<name>' is a reserved keyword and cannot be used as an identifier here`:

| Categoria | Palavras-chave |
|---|---|
| **Fluxo de controle (9)** | `if`, `else`, `match`, `return`, `for`, `while`, `loop`, `break`, `continue` |
| **Vinculações, conversões e padrões (6)** | `as`, `in`, `move`, `checked`, `view`, `with` |
| **Declarações e visibilidade (8)** | `type`, `where`, `mount`, `const`, `static`, `pub`, `public`, `private` |
| **Assincronia, erros e limpeza (7)** | `async`, `try`, `throw`, `throws`, `defer`, `errdefer`, `finally` |
| **Segurança, FFI e injeção (4)** | `unsafe`, `ffi`, `extern`, `inject` |
| **Tipos, linearidade e recursão (8)** | `affine`, `linear`, `tensor`, `inductive`, `coinductive`, `cofix`, `unknown`, `typeof` |
| **Verificação e estágios (3)** | `decreases`, `quote`, `lift` |

:::warning{title="Palavras comuns em inglês que disparam E071"}
Fique atento a substantivos e adjetivos curtos em inglês na tabela acima
ao nomear variáveis ou vinculações de laço: `view`, `checked`, `match`,
`in`, `as`, `async`, `move`, `type`, `where`, `with`, `try`, `mount`,
`lift`, `quote`, `linear`, `unknown` e todas as palavras-chave de fluxo
de controle (`if`, `else`, `for`, `while`, `loop`, `break`, `continue`,
`return`) falham com `E071` em posição de vinculação. Renomeie-as com um
substantivo ou sufixo descritivo (por exemplo, `view_slice`,
`is_checked`, `entry`, `kind`).
:::

### 6 tokens especiais de vinculação, literal e receptor {#6-special-binding-literal-and-receiver-tokens}

Seis tokens adicionais do lexer não podem ser vinculados como variáveis
simples porque possuem significados dedicados de padrão, literal ou
receptor:

| Token | Por que não pode vincular uma variável simples |
|---|---|
| `mut` | Modificador de vinculação mutável (`let mut x = 1;`); exige um identificador em seguida. |
| `ref` | Modificador de vinculação por referência (`let ref x = v;`); exige um identificador em seguida. |
| `true` | Literal booleano; é analisado como padrão literal em vez de vinculação de variável. |
| `false` | Literal booleano; é analisado como padrão literal em vez de vinculação de variável. |
| `self` | Valor receptor de método e segmento de caminho do módulo atual; não é um padrão de vinculação `let`. |
| `Self` | Tipo implementador dentro de blocos `protocol` e `implement`; não é um padrão de vinculação `let`. |

```verum
// Todos os 6 falham em posição simples de vinculação `let`:
// let mut = 1;     // espera nome de vinculação após `mut`
// let ref = 1;     // espera nome de vinculação após `ref`
// let true = 1;    // padrão literal refutável (E429)
// let self = 1;    // `self` inesperado no padrão
// let Self = 1;    // `Self` inesperado no padrão
```

---

## Nível 3 — Palavras-chave contextuais {#tier-3-contextual-keywords}

Palavras-chave contextuais assumem seu significado especial apenas nas
posições gramaticais que as esperam. Elas se dividem em dois grupos:
tokens dedicados do lexer que o parser de padrões admite como nomes de
vinculação, e identificadores contextuais exclusivos do parser que são
tokens `Ident` comuns para o lexer.

### Palavras-chave contextuais do lexer (58 tokens) {#contextual-lexer-keywords-58-tokens}

Estes 58 tokens são declarados em `crates/verum_lexer/src/token.rs` e
admitidos em posição de vinculação por
`crates/verum_fast_parser/src/pattern.rs`:

| Grupo | Palavras-chave |
|---|---|
| **Visibilidade (2)** | `internal`, `protected` |
| **Módulos e declarações (12)** | `module`, `link`, `implement`, `protocol`, `extends`, `context`, `using`, `provide`, `layer`, `pattern`, `cog`, `super` |
| **Modificadores e estágios (4)** | `pure`, `volatile`, `meta`, `stage` |
| **Assincronia, fluxos e compreensões (9)** | `await`, `spawn`, `select`, `nursery`, `recover`, `yield`, `stream`, `set`, `gen` |
| **Contratos e verificação (4)** | `requires`, `ensures`, `invariant`, `result` |
| **DSL de provas e quantificadores (18)** | `theorem`, `lemma`, `axiom`, `corollary`, `proof`, `calc`, `have`, `show`, `suffices`, `obtain`, `by`, `qed`, `induction`, `cases`, `contradiction`, `forall`, `exists`, `implies` |
| **Táticas de prova integradas (9)** | `auto`, `blast`, `simp`, `smt`, `ring`, `field`, `omega`, `trivial`, `assumption` |

:::note{title="Ressalva em posição de expressão para iniciadores de instruções e cláusulas"}
Embora todos os 58 tokens acima passem pela análise de padrões em
`pattern.rs`, um subconjunto de iniciadores de declaração e cláusula —
`await`, `axiom`, `corollary`, `implement`, `lemma`, `module`,
`provide`, `pure`, `theorem` e `using` — **não** é analisado como
expressões primárias isoladas, e `spawn`, `yield`, `forall` e `exists`
iniciam suas formas de expressão quando aparecem no início de uma
expressão. Evite usar essas 14 palavras como nomes de variáveis locais;
nomes contextuais comuns como `protocol`, `context`, `meta`, `result`,
`layer`, `pattern`, `field`, `stage`, `link`, `set`, `gen`, `stream`,
`select`, `nursery`, `recover`, `internal`, `protected`, `volatile`,
`cases`, `proof`, `ring`, `auto` e `requires` funcionam perfeitamente tanto
como vinculações quanto como expressões.
:::

Notas sobre tokens contextuais importantes:

- **`cog`**: palavra-chave canônica do módulo raiz (`cog.math.Vector`,
  `public(cog)`). O lexer também aceita `crate` como um apelido de
  compatibilidade que produz o mesmo token `TokenKind::Cog`, embora
  `cog` seja a grafia canônica do Verum.
- **`link`**: sinônimo aceito para `mount` em `mount_stmt`; prefira
  `mount` em código novo.
- **`layer`**: agrupa instruções `provide` em camadas de contexto
  componíveis (`layer AppLayer { provide Db = db; }`,
  `layer Full = DbLayer + LogLayer;`).
- **`volatile`**: modificador de tipo de ponteiro para E/S mapeada em
  memória (`*volatile UInt32`, `*volatile mut UInt32`).
- **`set`, `gen`, `stream`**: prefixos de compreensão e fluxo
  (`set{x for x in xs}`, `gen{x for x in xs}`, `stream[0..100]`);
  utilizáveis como identificadores comuns sempre que não forem seguidos
  por `{` ou `[`.
- **`select`, `nursery`, `calc`**: formas de expressão quando seguidos
  por `{` (ou opções e `{`), e identificadores comuns nos demais casos
  (por exemplo, `select(fd)`).
- **`result`**: refere-se ao valor de retorno dentro de pós-condições
  `ensures` e permanece um nome de variável local legal em qualquer outro
  lugar.

### Identificadores contextuais exclusivos do parser {#parser-only-contextual-identifiers}

Estas palavras são **identificadores comuns** (`TokenKind::Ident`) para
o lexer. O parser as verifica pela grafia apenas em uma posição
sintática específica, portanto são nomes de variáveis, parâmetros e
funções totalmente irrestritos em qualquer outro lugar:

| Palavra | Posição gramatical em que atua como palavra-chave |
|---|---|
| `default` | Modificador de item sobrescrevível dentro de blocos `implement` (`default fn fmt(&self) -> Text`). |
| `codata` | Definição de tipo coindutivo no estilo registro (`type Str<A> is codata { head: A, tail: Str<A> };`). |
| `impl` | Apelido contextual para `implement` em tipos de protocolo estáticos (`fn f(x: impl Display)`). |
| `biased` | Expressão `select` ordenada por prioridade (`select biased { ... }`). |
| `on_cancel` | Manipulador de cancelamento associado a um bloco `nursery` (`nursery { ... } on_cancel { ... }`). |
| `tactic` | Declaração de tática de prova personalizada (`tactic my_tactic(...) { ... }`). |
| `from` | Origem de premissa ou testemunha em `obtain`, `corollary` e contratos de teoremas. |
| `given` | Cláusula de hipótese em declarações `theorem` e `lemma`. |
| `ghost` | Prefixo de cláusula de contrato apagada exclusiva para provas em declarações `theorem` e `lemma`. |
| `some` | Prefixo de tipo existencial (`some I: Iterator<Item = Int>`). |
| `dyn` | Prefixo de tipo de objeto de protocolo dinâmico (`dyn Display`). |
| `universe` | Parâmetro de nível de universo em genéricos (`fn retain_at<universe u>(value: Type(u)) -> Type(u)`). |
| `Type` | Universo de tipos (`Type`, `Type(0)`, `Type(u)`) e anotação de kind (`F: Type -> Type`). |
| `Prop` | Universo de proposições irrelevantes à prova (`Prop : Type(1)`). |
| `Level` | Anotação de kind de nível de universo (`u: Level`). |
| `max` | Máximo de nível de universo (`Type(max(u, v))`). |

```verum
implement Display for Item {
    default fn fmt(&self, f: &mut Formatter) -> Result<(), FormatError> {
        f.write_str(&self.name)
    }
}

let default = 42;       // identificador comum fora de `implement`
let tactic = "greedy";  // identificador comum fora de declarações de tática
let from = 0;           // identificador comum fora de cláusulas de prova
```

---

## Tokens de variantes integradas do prelúdio (4) {#built-in-prelude-variant-tokens-4}

Quatro nomes de variantes em maiúsculas do prelúdio também são analisados
lexicamente como tokens dedicados em `crates/verum_lexer/src/token.rs`
para que padrões e expressões `Maybe<T>` e `Result<T, E>` sejam
analisados diretamente sem ambiguidade:

```
Some    None    Ok    Err
```

Ao todo, o enum `TokenKind` do lexer define **116** tokens de
palavras-chave e variantes: **3** reservadas centrais + **51** não
vinculáveis adicionais + **58** palavras-chave contextuais do lexer +
**4** tokens de variantes do prelúdio.

---

## Tokens que não são palavras-chave {#tokens-that-are-not-keywords}

Diversos símbolos e palavras familiares de outras linguagens **não** são
palavras-chave em Verum:

- **`!`**: token de operador (NÃO lógico em expressões) e tipo never/bottom
  em posição de tipo (`fn diverge() -> !`). O Verum não possui macros com
  sufixo `!`.
- **`null`**: não é uma palavra-chave. Use `Maybe.None` em código seguro,
  ou `core.intrinsics.memory.null_ptr<T>()` / `null_ptr_mut<T>()` para
  ponteiros brutos.
- **`Pi`**: não é uma palavra-chave. Funções dependentes são escritas
  como declarações `fn` comuns
  (`fn replicate<T>(n: Int { self >= 0 }, x: T) -> [T; n]`).
- **`imax`**: não é suportado em expressões de nível de universo (use
  `max(u, v)`).
- **`struct`, `enum`, `trait`**: não são palavras-chave do Verum — o
  Verum usa definições unificadas `type Name is ...;`
  (`type Point is { ... };`, `type Option<T> is None | Some(T);`,
  `type Display is protocol { ... };`).

---

## Referência da gramática {#grammar-reference}

As produções autoritativas de palavras-chave ficam na especificação
[Gramática (EBNF)](/pt-br/docs/reference/grammar-ebnf):

```ebnf
keyword = reserved_keyword | primary_keyword | control_flow
        | async_keywords | modifiers | ffi_keywords
        | module_keywords | additional_keywords | proof_keywords
        | lexer_only_reserved ;
```

## Veja também {#see-also}

- **[Gramática (EBNF)](/pt-br/docs/reference/grammar-ebnf)** — produções léxicas e sintáticas completas.
- **[Sintaxe](/pt-br/docs/language/syntax)** — guia rápido da sintaxe do Verum.
- **[Operadores](/pt-br/docs/reference/operators)** — precedência e associatividade de operadores.
- **[Funções integradas](/pt-br/docs/reference/builtins)** — funções fornecidas pelo compilador sem `!`.
