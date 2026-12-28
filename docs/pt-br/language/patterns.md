---
sidebar_position: 9
title: Padrões
description: "Documentação do Verum: Padrões."
locale: "pt-br"
canonicalId: "language/patterns"
canonicalSha256: "a78a727750eca339"
slug: "/pt-br/docs/language/patterns"
---

# Padrões {#patterns}

Padrões aparecem em braços de `match`, vinculações `let`, parâmetros de função,
`if let`, `while let` e `for`.

## Padrões simples {#simple-patterns}

| Padrão | Corresponde a |
|--------|---------------|
| `42`, `"str"`, `true`, `'c'` | literal exato |
| `x`, `name` | vincula o valor |
| `_` | qualquer coisa, sem vinculação |
| `..` | restante (em tuplas / arrays / registros) |
| `mut x` | vincula e marca como mutável |
| `ref x` | toma emprestado o valor correspondido de forma imutável |
| `ref mut x` | toma emprestado o valor correspondido de forma mutável |

## Tomando emprestado cargas úteis de variantes {#borrowing-variant-payloads}

Escolha a entrada do `match` de acordo com a necessidade de inspecionar ou alterar o
valor original. Fazer `match` sobre `&value` toma emprestadas suas cargas úteis de forma imutável; fazer `match` sobre
`&mut value` toma-as emprestadas de forma mutável. Um método chamado em uma vinculação de carga útil mutável
atualiza a carga útil original, inclusive quando a variante é um campo de registro.

Uma referência à carga útil também pode ser o resultado de `match`. Ela continua tomando emprestada
sua origem após o término do escopo do padrão: a variante original não pode ser
substituída enquanto essa referência permanecer ativa. Todo braço que alcança a
continuação contribui com sua possível origem; um braço que retorna da
função não contribui com nenhum resultado ali. Retornar uma referência para armazenamento local
não estende o tempo de vida desse armazenamento.

Alguns empréstimos são mantidos conservadoramente até o fim de seu bloco envolvente.
Use um bloco que retorne um resultado com posse quando o código subsequente precisar mutar
o valor original após a inspeção.

```verum
fn main() {
    let mut description: Maybe<Text> = Maybe.Some("A cog");
    match &mut description {
        Maybe.Some(text) => text.push_str(&" for image processing"),
        Maybe.None => {},
    }
    match description {
        Maybe.Some(text) => assert_eq(text, "A cog for image processing"),
        Maybe.None => panic("expected a description"),
    }
}
```

Um padrão `ref mut` explícito toma emprestado um campo individual da carga útil. Isso funciona
tanto com variantes de tupla quanto com variantes de campos nomeados. Atribua por meio da referência
com `*binding = value`:

```verum
type Counter is Value { amount: Int, untouched: Int } | Empty;

fn main() {
    let mut counter = Counter.Value { amount: 1, untouched: 7 };
    match counter {
        Counter.Value { amount: ref mut value, .. } => { *value = *value + 2; },
        Counter.Empty => {},
    }
    match counter {
        Counter.Value { amount, untouched } => {
            assert_eq(amount, 3);
            assert_eq(untouched, 7);
        },
        Counter.Empty => panic("expected a counter"),
    }
}
```

`mut binding` torna a vinculação local atribuível; ela não solicita um empréstimo
mutável do campo original. Use `ref mut` ou uma entrada mutável no `match` quando a
alteração precisar alcançar o valor original. Um empréstimo imutável não permite
mutação. Os exemplos acima executam por meio do interpretador.

## Tuplas e arrays {#tuples-and-arrays}

```verum
match point {
    (0, 0)       => "origin",
    (0, _)       => "on y-axis",
    (_, 0)       => "on x-axis",
    (x, y) if x == y => "diagonal",
    _            => "elsewhere",
}

match items {
    []             => "empty",
    [only]         => f"one: {only}",
    [first, ..]    => f"first is {first}",
    [first, .., last] => f"{first}..{last}",
}
```

## Registros {#records}

```verum
match user {
    User { age: 0..18, .. }           => "minor",
    User { email, age: 18..=120, .. } => f"adult: {email}",
    User { .. }                       => "other",
}

// Também disponível: forma abreviada de campo
let User { id, email, .. } = user;
```

## Variantes {#variants}

```verum
match shape {
    Shape.Circle   { radius }       => 3.14 * radius * radius,
    Shape.Square   { side }         => side * side,
    Shape.Triangle (a, b, c)        => heron(a, b, c),
}
```

## Intervalos {#ranges}

```verum
match code {
    0..100     => "low",
    100..=999  => "mid",
    _          => "high",
}
```

`..` é exclusivo; `..=` é inclusivo.

## Padrões ou {#or-patterns}

```verum
match event {
    Key.Up | Key.W     => move_up(),
    Key.Down | Key.S   => move_down(),
    Key.Q | Key.Escape => quit(),
    _ => (),
}
```

## Padrões e {#and-patterns}

`&` exige que todo padrão constituinte corresponda. Uma vinculação não remove
a restrição de outro constituinte:

```verum
fn small_positive(value: Int) -> Int {
    match value {
        (n & 1..100) => n,
        _ => 0,
    }
}
```

## Guardas {#guards}

Uma guarda é uma condição booleana avaliada depois que seu padrão corresponde:

```verum
fn sign(value: Int) -> Int {
    match value {
        n if n < 0 => -1,
        0 => 0,
        _ => 1,
    }
}
```

Um braço condicional não fornece cobertura incondicional. O verificador de código-fonte comum
não prova automaticamente expressões de guarda arbitrárias: mesmo
condições matematicamente complementares exigem um braço de cobertura incondicional,
a menos que sua cobertura seja estabelecida de forma independente por um caminho de prova suportado.

## Verificação de cobertura {#coverage-checking}

O compilador verifica a cobertura para booleanos, tipos soma, `Int` e `Float` tanto em
expressões anotadas quanto em inferidas. Intervalos de `Int` são verificados ao longo de todo o
domínio de 64 bits com sinal, com extremos inclusivos e exclusivos exatos. Por exemplo,
esta partição não precisa de curinga:

```verum
fn side(value: Int) -> Int {
    match value {
        ..0 => -1,
        0.. => 1,
    }
}
```

Refinamentos inteiros podem restringir o domínio que precisa ser coberto. O verificador de código-fonte
reconhece comparações entre o sujeito declarado e literais inteiros,
combinadas com `&&`, `||` e `!`, incluindo refinamentos aninhados:

```verum
fn bounded(value: Int{it >= 0 && it <= 100}) -> Int {
    match value {
        0..=100 => value + 1,
    }
}
```

Predicados não suportados não estabelecem um domínio mais estreito nem justificam um
contraexemplo. Por exemplo, uma restrição de módulo precisa de cobertura incondicional
quando o verificador de cobertura não consegue estabelecer seus valores admissíveis. Verificar alguns
valores de um intervalo nunca estabelece a cobertura de todo o intervalo.

Padrões literais de `Float` usam igualdade IEEE. Inclua um caso alternativo: `NaN` não é
igual a nenhum literal de ponto flutuante. Padrões ou combinam cobertura; padrões e
fazem a interseção dela.

Um caso ausente estabelecido produz `E0601`. Quando braços condicionais impedem
estabelecer a cobertura, o diagnóstico informa que **a cobertura não foi estabelecida**;
ele não apresenta um candidato não provado como contraexemplo. Studio e LSP
preservam essa distinção.

A análise de cobertura não é completa para todos os padrões compostos. Alguns padrões aninhados
de registro, array, teste de tipo e visualização (*view*) produzem `W0601` quando a cobertura não pode
ser estabelecida. Esse aviso não certifica totalidade. Se nenhum braço corresponder em tempo de
execução, o interpretador relata um `match` não exaustivo; ele não executa
o braço final incondicionalmente.

## Testes de tipo {#type-tests}

```verum
match value {
    x is Int   => process_int(x),
    x is Text  => process_text(x),
    _          => reject(),
}
```

`x is T` é um padrão que corresponde a valores cujo tipo em tempo de execução é `T`
e estreita a vinculação. Também existe como expressão para predicados
booleanos:

```verum
if value is Maybe.Some(x) && x > 0 { ... }
```

## Padrões de referência {#reference-patterns}

```verum
match &pair {
    &(a, b)      => ...,     // desreferencia e então desestrutura
    &(ref a, _)  => ...,     // mantém `a` como referência
}
```

## Padrões ativos {#active-patterns}

Padrões ativos são verificadores de padrão nomeados e definidos pelo usuário. Eles vêm em duas variantes:

### Total (retorno booleano) {#total-boolean-return}

```verum
fn is_even(n: Int) -> Bool { n % 2 == 0 }
pattern Even(n: Int) -> Bool = is_even(n);

match n {
    Even()  => "even",
    _       => "odd",
}
```

### Parcial (retorno `Maybe` — extrai um valor) {#partial-maybe-return-extracts-a-value}

```verum
fn parse_int(s: Text) -> Maybe<Int> { ... }
pattern ParseInt(s: Text) -> Maybe<Int> = parse_int(s);

match input {
    ParseInt()(n) => f"got {n}",
    _             => "not a number",
}
```

## Restante {#rest}

`..` pula campos ou elementos:

```verum
let Point { x, .. } = p;              // ignora outros campos
let [first, .., last] = xs;           // primeiro e último, ignora o meio
match tuple { (a, _, _, d) => ..., }  // baseado em posição (para tuplas)
```

## Exaustividade {#exhaustiveness}

Expressões `match` têm sua cobertura verificada para `Bool`, tipos soma
(`Variant`), `Int` e `Float` (incluindo referências e refinamentos inteiros
reconhecidos). Casos ausentes produzem `E0601`; padrões aninhados complexos nos quais a
cobertura completa da matriz não pode ser estabelecida emitem `W0601` (veja
[Verificação de cobertura](#coverage-checking)).

### Como a exaustividade é decidida {#how-exhaustiveness-is-decided}

Cada braço torna-se uma linha em uma matriz de cobertura; cada coluna corresponde a
um componente do escrutinado. O algoritmo faz duas perguntas:

1. **Todo valor é alcançável?** — para cada construtor do
   tipo do escrutinado, verifica se alguma linha o cobre. Construtores ausentes
   produzem `E0601`.
2. **Todo braço é útil?** — uma linha posterior só é *útil* se
   corresponder a algo a que nenhuma das linhas anteriores corresponde. Linhas redundantes
   produzem `W0602 unreachable pattern`.

Cobertura para cada espécie de padrão:

| Espécie de padrão | Tratamento |
|-------------------|------------|
| Curinga / identificador | Cobre tudo (encerra a análise) |
| Literal | Cobre exatamente um valor |
| Variante / registro / tupla | Recursivo: decomposição em produto ou soma |
| Intervalo | Aritmética de intervalos — lacunas e sobreposições detectadas |
| Ou | União de alternativas |
| E | Interseção conservadora (mais restritiva que qualquer um dos dois) |
| Guarda | **Conservador** — tratado como *pode falhar* |
| Ativo (`Bool`) | Conservador, como uma guarda |
| Ativo (`Maybe<T>`) | Correspondência de construtor, como `Some/None` |
| Ativo (com retorno de variante) | Exaustividade completa sobre variantes de retorno |
| TypeTest (`x is T`) | Cobertura sobre as variantes do tipo testado |
| Stream | Casos nulo / unitário / dois ou mais |

### Guardas nunca provam exaustividade (por padrão) {#guards-never-prove-exhaustiveness-by-default}

Como uma guarda pode ser avaliada como falsa, um `match` cujos braços são todos
guardados **não** é exaustivo:

```verum
match n {
    x if x > 0 => positive(),
    x if x < 0 => negative(),
    // E0601: `0` não coberto — ambas as guardas são falsas para x == 0
}
```

Adicione um braço sem guarda (`0 => zero()` ou `_ => other()`) para fechar o
`match`.

### Verificação de guardas com SMT {#guard-verification-with-smt}

Opte pela verificação formal via SMT de guardas booleanas e aritméticas com
`@verify(formal)` quando a verificação de guardas por SMT estiver habilitada:

```verum
@verify(formal)
fn classify(n: Int) -> Text {
    match n {
        x if x > 0   => "pos",
        x if x < 0   => "neg",
        x if x == 0  => "zero",   // SMT prova que as três guardas particionam Int
    }
}
```

O solucionador prova (ou refuta) que a disjunção das guardas cobre o
tipo do escrutinado. Casos não prováveis degradam para `W0603 match with all
guarded patterns (may fail)` em vez de passarem silenciosamente.

### Padrões ativos com retorno de variante {#variant-returning-active-patterns}

Um padrão ativo personalizado que retorna um *tipo soma* permite que o compilador
prove a exaustividade mesmo que o `match` pareça definido pelo usuário:

```verum
type Parity is Even | Odd;
pattern Parity(n: Int) -> Parity =
    if n % 2 == 0 { Parity.Even } else { Parity.Odd };

match Parity(x) {
    Parity.Even => "even",
    Parity.Odd  => "odd",   // exaustividade provada — não precisa de curinga
}
```

### Detecção de sobreposição de intervalos {#range-overlap-detection}

Intervalos sobrepostos disparam `W0606`, e o compilador sugere uma
partição:

```
warning[W0606]: range patterns `1..=10` and `5..=15` overlap in `5..=10`
  --> src/main.vr:12:9
   |
11 |         1..=10  => "low",
12 |         5..=15  => "medium",
   |         ^^^^^^^
   |
   = help: consider non-overlapping ranges: 1..=4, 5..=10, 11..=15
```

### Códigos de erro e aviso {#error-and-warning-codes}

| Código | Severidade | Significado |
|--------|------------|-------------|
| E0601  | erro       | correspondência de padrões não exaustiva |
| W0602  | aviso      | padrão inalcançável |
| W0603  | aviso      | todos os braços guardados — o `match` pode falhar |
| E0604  | erro       | padrão inválido para o tipo do escrutinado |
| W0605  | aviso      | `is T` em um tipo concreto (redundante) |
| W0606  | aviso      | padrões de intervalo sobrepostos |
| W0607  | aviso      | intervalo totalmente coberto por braços anteriores |

### Controles de configuração {#configuration-knobs}

O verificador de exaustividade expõe quatro superfícies de configuração, em
que cada campo controla diretamente o comportamento da análise. O
`ExhaustivenessConfig` principal e a variante de padrões dependentes
compartilham a mesma semântica de emissão — alternar `warn_all_guarded` ou
`max_witnesses` produz o mesmo comportamento observável em qualquer um dos
verificadores.

#### `ExhaustivenessConfig` (caminho principal) {#exhaustivenessconfig-main-path}

| Campo               | Padrão  | O que controla                                      |
|---------------------|---------|-----------------------------------------------------|
| `max_witnesses`     | `3`     | Trunca a enumeração de casos não cobertos depois que a verificação padrão / sensível a refinamentos preenche a lista. `0` significa «ilimitado»; qualquer valor positivo limita a enumeração para conter o tamanho do diagnóstico em escrutinados com explosão de cardinalidade. |
| `check_redundancy`  | `true`  | Alterna o passo de redundância sobre a matriz. |
| `warn_all_guarded`  | `true`  | Quando todo padrão em um `match` não vazio possui uma guarda, emite o aviso W0603 `AllGuarded` na lista `warnings` do resultado. |
| `use_refinement`    | `true`  | Roteia tipos refinados (`Int{x: x > 0}` etc.) pela análise sensível a refinamentos que elimina casos impossíveis. |
| `use_smt_guards`    | `false` | Chave mestra sobre o caminho de verificação de guardas apoiado por SMT. O caminho também exige que `guard_verifier` seja `Some` (os chamadores injetam a partir de `verum_smt::exhaustiveness_backend::SmtGuardVerifier`). |
| Tempo limite de consulta de guarda | `100` ms | Encaminhado para `SmtGuardConfig.timeout_ms` quando a verificação formal de guardas é executada. |
| `guard_verifier`    | `None`  | `&dyn GuardVerifier` injetado opcionalmente (trait Rust interno ao compilador em `verum_types`; implementações concretas de adaptadores residem em `verum_smt`). |

#### `CacheConfig` {#cacheconfig}

| Campo                     | Padrão   | O que controla                             |
|---------------------------|----------|--------------------------------------------|
| `max_entries`             | `10_000` | Gatilho de remoção no estilo LRU.          |
| `max_age`                 | `5 min`  | Expiração por entrada antes do recálculo.  |
| `enable_structural_cache` | `true`   | Chave mestra. Quando `false`, `get` sempre resulta em falha (*miss*) e `put` não faz nada — útil para fixar corretude ou depurar invariantes de cache. |
| `track_type_definitions`  | `true`   | Inclui o hash das definições de tipo na chave do cache para que redefinir um tipo invalide entradas dependentes. |

#### `DependentExhaustivenessConfig` {#dependentexhaustivenessconfig}

| Campo                     | Padrão  | O que controla                                      |
|---------------------------|---------|-----------------------------------------------------|
| `max_witnesses`           | `3`     | Limita o número de casos não cobertos enumerados.   |
| `check_redundancy`        | `true`  | Alterna o passo de redundância sobre a matriz.      |
| `warn_all_guarded`        | `true`  | Emite o diagnóstico W0603 `AllGuarded` quando todo padrão possui uma guarda. Exposto via `warn_all_guarded_enabled()`. |
| `use_smt_for_guards`      | `false` | Exposto via `use_smt_for_guards_enabled()`. Orquestradores a jusante que envolvem o verificador com um `SmtGuardVerifier` (de `verum_smt`) consultam isso para decidir se alimentam padrões guardados pelo SMT antes de declarar o `match` exaustivo. |
| `track_index_refinements` | `true`  | Rastreia refinamentos de índice por padrão para escrutinados dependentes e indexados. |

#### `SmtGuardConfig` (interface `verum_types`, implementação `verum_smt`) {#smtguardconfig-verumtypes-interface-verumsmt-implementation}

| Campo               | Padrão | O que controla                                      |
|---------------------|--------|-----------------------------------------------------|
| `timeout_ms`        | `100`  | Tempo limite por consulta encaminhado para o adaptador de solucionador ativo. |
| `max_guards`        | `10`   | Pula a análise SMT quando a contagem de guardas excede este valor — recua para o veredito apenas sintático com `skipped: true`. |
| `extract_witnesses` | `true` | Define se contraexemplos SAT são expostos como entradas `SmtWitness`. |
| `max_witnesses`     | `1`    | Limita o número de testemunhas de contraexemplo de guardas SMT extraídas por `match`. |
| `detect_redundancy` | `true` | Define se o passo de redundância é executado em paralelo com a cobertura. |

## Geração de testemunhas {#witness-generation}

Quando a verificação de cobertura estabelece casos ausentes, `E0601` relata diretamente os padrões
testemunha não cobertos concretos (`non-exhaustive patterns: \`...\` not
covered`, limitados por `max_witnesses`). Quando guardas condicionais ou padrões complexos não
suportados impedem estabelecer um contraexemplo concreto, o diagnóstico
informa explicitamente que a cobertura do `match` não foi estabelecida em vez de fabricar
uma testemunha.

A IDE expõe esses diagnósticos em tempo real por meio do LSP.

## Desempenho {#performance}

O algoritmo de utilidade é tipicamente O(n²) e memoizado entre expressões
`match` por meio de um cache LRU. Orçamentos-alvo: abaixo de 10 ms para `match`es
típicos, abaixo de 100 ms para os profundamente aninhados com dezenas de
padrões ou.

## Padrões irrefutáveis {#irrefutable-patterns}

Em `let` e parâmetros de função, o padrão deve corresponder a todo valor
do tipo (irrefutável). `Point { x, y }` é irrefutável (registros
têm apenas uma forma); `Shape.Circle { .. }` não é (é uma variante
entre várias).

## Veja também {#see-also}

- **[Funções](/pt-br/docs/language/functions)** — como a exaustividade
  interage com `ensures` e totalidade.
- **[Tipos de refinamento](/pt-br/docs/language/refinement-types)** — estreitamento
  de uma vinculação por meio de seu padrão de guarda.
- **[Tipos dependentes](/pt-br/docs/language/dependent-types)** — correspondência de
  padrões indexada por comprimento e formato.
- **[Guia prático → padrões de refinamento](/pt-br/docs/cookbook/refinements)**.
