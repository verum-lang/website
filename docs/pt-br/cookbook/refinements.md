---
title: Padrões de refinamento que você realmente vai usar
description: Modelagem de domínio com tipos de refinamento — os idiomas comuns e suas compensações.
locale: "pt-br"
canonicalId: "cookbook/refinements"
canonicalSha256: "b2c5f61abf7c5ecb"
slug: "/pt-br/docs/cookbook/refinements"
---

# Padrões de refinamento {#refinement-patterns}

Tipos de refinamento anexam um predicado a um tipo: todo valor do
refinamento deve satisfazer o predicado. O motor de verificação formal
verifica isso em tempo de compilação; não há custo em tempo de execução, a menos que o
refinamento seja validado em uma fronteira dinâmica (desserialização, FFI).

Para a gramática e os detalhes formais, veja
[language/refinement-types](/pt-br/docs/language/refinement-types). Esta
página é o menu de receitas.

## Início rápido {#quick-start}

Defina aliases de domínio limitados (`Port`, `Percentage`) e um predicado de
parâmetro refinado verificado diretamente pelo sistema de tipos:

```verum
type Port is Int { 1 <= self && self <= 65535 };
type Percentage is Float { 0.0 <= self && self <= 100.0 };

fn double_pos(n: Int { self > 0 }) -> Int {
    n * 2
}

fn main() {
    let port: Port = 8080;
    let pct: Percentage = 99.5;
    let doubled = double_pos(21);
    assert_eq(port, 8080);
    assert(pct > 99.0);
    assert_eq(doubled, 42);
    print(f"refinements ok: port={port}, doubled={doubled}");
}
```

## Escolhendo uma forma de refinamento {#choosing-a-refinement-form}

| Forma | Sintaxe | Escopo | Melhor para |
|---|---|---|---|
| Refinamento de tipo em linha | `Int { self > 0 }` | Valor único ou alias | Escalares de domínio reutilizáveis (`Port`, `Percentage`, `NonEmpty<T>`) |
| `where` de registro completo | `type R is { ... } where self.head < self.capacity;` | Invariante entre campos | Registros cujos campos restringem uns aos outros (buffers circulares, intervalos) |
| `requires` de função | `fn f(a: Int, b: Int) where requires b != 0` | Pré-condição entre parâmetros | Relações entre dois ou mais argumentos |
| `ensures` de função | `where ensures result >= lo && result <= hi` | Pós-condição sobre `result` | Garantir propriedades de saída para os chamadores seguintes |
| Parâmetro dependente `meta` | `type ExactLen<T, N: meta Int> is List<T> { self.len() == N };` | Parâmetro de tamanho em tempo de compilação | Limites parametrizados de comprimento/dimensão sem arrays fixos |

## Limites numéricos {#numeric-bounds}

```verum
type Positive<T: Numeric + Zero + Ord> is T { self > T.zero() };
type NonZero<T: Numeric + Zero + Eq>   is T { self != T.zero() };
type NonNeg<T: Numeric + Zero + Ord>   is T { self >= T.zero() };
type Negative<T: Numeric + Zero + Ord> is T { self < T.zero() };

type Percentage            is Float { 0.0 <= self && self <= 100.0 };
type UnitInterval          is Float { 0.0 <= self && self <= 1.0 };
type Probability           is UnitInterval;
type Octet                 is Int   { 0 <= self && self <= 255 };
type Port                  is Int   { 1 <= self && self <= 65535 };
type HttpStatus            is Int   { 100 <= self && self <= 599 };
type UnixTimestamp         is Int   { 0 <= self && self <= 253_402_300_799 };
```

A aritmética preserva refinamentos sempre que o motor de verificação consegue prová-lo:

```verum
fn double(p: Positive<Int>) -> Positive<Int> {
    p * 2                                // continua positivo; o compilador verifica
}
```

Para operações que não preservam o predicado de forma óbvia, o compilador
pede uma prova — normalmente `@verify(formal)` ou um `ensures` explícito.

## Coleções indexadas por comprimento {#length-indexed-collections}

```verum
type NonEmpty<T>              is List<T> { self.len() > 0 };
type AtLeast<T, N: meta Int>  is List<T> { self.len() >= N };
type AtMost<T, N: meta Int>   is List<T> { self.len() <= N };
type ExactLen<T, N: meta Int> is List<T> { self.len() == N };

fn first<T: Copy>(xs: &NonEmpty<T>) -> T {
    xs[0]                                // indexação segura — o refinamento prova
}

fn average(xs: &NonEmpty<Float>) -> Float {
    let total: Float = xs.sum();
    total / (xs.len() as Float)          // divisão segura — len > 0
}
```

### Vetores indexados por comprimento {#length-indexed-vectors}

Para vetores de tamanho estático, use um tipo de array, não uma lista refinada:

```verum
type Vec3 is [Float; 3];

fn dot(a: &Vec3, b: &Vec3) -> Float {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]   // sem verificação de comprimento
}
```

`[Float; 3]` é um tipo distinto de `List<Float>`; o comprimento está no
tipo, não em um predicado.

## Invariantes estruturais {#structural-invariants}

```verum
type Sorted<T: Ord> is List<T> { self.is_sorted() };
type Unique<T: Eq>  is List<T> {
    forall i in 0..self.len(), j in (i + 1)..self.len(). self[i] != self[j]
};
type Palindrome     is Text { self == self.reverse() };
type UpperCase      is Text { self == self.to_upper() };
type NoWhitespace   is Text { !self.chars().any(|c| c.is_whitespace()) };
type AsciiOnly      is Text { self.is_ascii() };
```

Predicados expressos por meio de funções definidas pelo usuário, em vez de aritmética
embutida ou quantificadores limitados, exigem reflexão; veja
[verification/refinement-reflection](/pt-br/docs/verification/refinement-reflection).

## Texto validado por padrão {#pattern-validated-text}

Para invariantes de comprimento e classe de caracteres, refine `Text` diretamente com
predicados decidíveis:

```verum
type NonEmptyText is Text { self.len() > 0 };
type AsciiToken   is Text {
    self.len() > 0 && self.is_ascii() && !self.chars().any(|c| c.is_whitespace())
};
type Hex64        is Text {
    self.len() == 16 && self.chars().all(|c| c.is_ascii_hexdigit())
};
```

Para formatos completos de expressões regulares (e-mails, slugs, UUIDs), **não**
chame `self.matches(...)` em um predicado de refinamento: `Text.matches`
itera ocorrências literais de substrings em vez de avaliar uma expressão
regular, e a verificação de refinamento em tempo de compilação não descarrega
chamadas arbitrárias de regex em tempo de execução. Valide esses formatos uma vez na
fronteira do sistema com `core.text.regex.Regex.new` e envolva o valor validado em
um newtype nominal:

```verum
mount core.text.regex.{Regex};

type Email is (Text);

fn parse_email(raw: Text) -> Maybe<Email> {
    let pattern = Regex.new("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$").unwrap();
    if pattern.is_match(raw.clone()) {
        Maybe.Some(Email(raw))
    } else {
        Maybe.None
    }
}
```

Veja [cookbook/regex](/pt-br/docs/cookbook/regex) e
[cookbook/validation](/pt-br/docs/cookbook/validation) para padrões completos de
validação de fronteira.

## Refinamentos entre parâmetros {#cross-parameter-refinements}

Quando um parâmetro restringe outro:

```verum
fn clamp(lo: Int, hi: Int { self >= lo }, x: Int) -> Int { self >= lo && self <= hi } {
    if x < lo { lo }
    else if x > hi { hi }
    else { x }
}
```

`hi: Int { self >= lo }` diz que "`hi` não pode ser menor que `lo`". O
refinamento de retorno é o resultado limitado ao intervalo.

Para restrições complexas entre parâmetros, use `requires`:

```verum
fn slice_range(s: &Text, start: Int, len: Int) -> Text
    requires 0 <= start
    requires 0 <= len
    requires start + len <= s.len()
{
    s.substring(start, start + len)
}
```

A obrigação de verificação em cada ponto de chamada é
`0 <= start && 0 <= len && start + len <= s.len()`; se qualquer cláusula
não for satisfeita, a compilação rejeita a chamada.

## Invariantes em nível de registro {#record-level-invariants}

Um refinamento em um tipo registro restringe o valor inteiro, ligando
campos entre si:

```verum
type BankAccount is {
    balance:        Float { self >= 0.0 },
    account_number: Text  { self.len() == 10 },
    owner:          Text  { self.len() > 0 },
    last_activity:  Maybe<Instant>,
}
where self.balance == 0.0 || self.last_activity.is_some();
```

O `where` ao final é um predicado sobre todo o registro: "sempre que `balance` for
diferente de zero, um timestamp `last_activity` deve estar registrado" — o tipo de
invariante que só pode ser enunciada entre múltiplos campos.

### Refinamentos de tuplas {#tuple-refinements}

```verum
type TimeRange is (Instant, Instant) { self.0 <= self.1 };

fn duration(r: TimeRange) -> Duration {
    r.1 - r.0                            // não negativo por refinamento
}
```

## Invariantes que sobrevivem a operações {#invariants-that-survive-operations}

Use cláusulas `ensures` em funções mutadoras para preservar refinamentos:

```verum
fn insert_sorted<T: Ord>(xs: &mut Sorted<T>, x: T)
    ensures xs.is_sorted()
    ensures xs.len() == old(xs.len()) + 1
{
    let pos = xs.partition_point(|y| *y < x);
    xs.insert(pos, x);
}
```

O motor de verificação formal descarrega as pós-condições: a inserção
em `partition_point` preserva a ordenação, e o comprimento aumenta em 1.

### Observação somente leitura {#read-only-observation}

Métodos que apenas *observam* um valor refinado são gratuitos:

```verum
implement<T: Ord> Sorted<T> {
    fn max(&self) -> Maybe<T>
        requires self.len() > 0
    {
        self.last()                      // o último elemento é o máximo (ordenado)
    }
}
```

## Refinamento nos resultados de funções {#refinement-on-function-results}

Marque o tipo de retorno:

```verum
fn abs(x: Int) -> Int { self >= 0 } {
    if x < 0 { -x } else { x }
}

fn is_valid(u: &User) -> Bool {
    u.email.is_some() && u.age >= 0
}

fn validate(u: &User) -> Bool { self implies u.email.is_some() } {
    is_valid(u)
}
```

O refinamento `{ self implies u.email.is_some() }` em um retorno `Bool`
diz: "se o resultado for verdadeiro, `u.email.is_some()` vale." Útil para
*predicados refinados* — retornar um sinalizador e uma invariante.

## Usando refinamentos que o motor já entende {#using-refinements-the-engine-already-understands}

Às vezes o predicado está diretamente em teorias decidíveis embutidas —
aritmética, operações bit a bit, indexação, quantificadores limitados — e
não precisa de nenhuma reflexão:

```verum
type NonNegative is Float { self >= 0.0 };               // aritmética decidível
type Bounded     is Int   { 0 <= self && self <= 100 };  // aritmética decidível
type Power2      is Int   { self > 0 && (self & (self - 1)) == 0 }; // bit a bit
```

Auxiliares estruturais personalizados precisam de reflexão — escreva o auxiliar de modo
que ele se qualifique (puro, expressão única):

```verum
public pure fn is_sorted_asc<T: Ord>(xs: &List<T>) -> Bool {
    forall i in 0..(xs.len() - 1). xs[i] <= xs[i + 1]
}

type SortedAsc<T: Ord> is List<T> { is_sorted_asc(self) };
```

Veja [verification/refinement-reflection](/pt-br/docs/verification/refinement-reflection).

## Conversão e coerção {#conversion-and-coercion}

Tipos refinados são **subtipos** de sua base. O alargamento (widening) de um tipo
refinado para seu tipo base é automático:

```verum
fn demote(p: Positive<Int>) -> Int {
    p                                   // alargamento automático
}
```

Para estreitar (`Int` → `Positive<Int>`), você precisa provar o predicado:

```verum
fn try_positive(x: Int) -> Maybe<Positive<Int>> {
    if x > 0 { Maybe.Some(x) }          // a condição do ramo prova self > 0
    else     { Maybe.None }
}
```

O ramo `if x > 0` fornece ao motor de verificação o fato necessário para
provar que `x` satisfaz `self > 0`. Observe que verificações de refinamento são
aplicadas em parâmetros, retornos, campos, vinculações `let`, payloads de variantes e
tipos de refinamento nomeados — não em predicados em linha simples colocados dentro de um
argumento de tipo genérico (como `Result<Int { self >= 0 }, E>`). Coloque o
refinamento em um tipo de domínio nomeado ou diretamente no tipo de retorno.

## Armadilhas {#pitfalls}

### Restringir demais é caro {#overconstraining-is-expensive}

Uma função que recebe `NonEmpty<T>` exige que todo chamador prove que a lista
não é vazia em tempo de compilação. Reserve refinamentos para invariantes
genuinamente estruturais para a correção.

Prefira refinamentos quando:
- A invariante é uma pré-condição de segurança (indexação, divisão).
- A invariante é essencial para a correção (saldo ≥ 0).
- A fronteira de tipos é onde a invariante importa.

Evite refinamentos quando:
- A invariante é oportunista (dica de desempenho).
- A invariante é fácil de provar localmente, mas difícil de provar globalmente.
- A verificação tem custo desprezível em tempo de execução (`if` + retorno antecipado).

### Refinamentos não monotônicos {#non-monotone-refinements}

`Sorted<T>` é preservado por `.push` somente se o novo elemento for `>=`
ao último. Se você adiciona elementos arbitrários com frequência, use
`List<T>` e converta com `.sort()` apenas quando a ordenação for necessária.

### Refinamentos em estado compartilhado mutável {#refinements-on-mutable-shared-state}

Refinamentos em `&mut T` acompanham invariantes entre observações, mas um
`Shared<Mutex<T>>` contendo um `T` refinado só impõe a invariante nas
fronteiras do lock — entre adquirir o guard via `lock()` e
`drop(guard)`, mutações intermediárias podem deixar o valor interno
transitoriamente fora da especificação. Projete refinamentos para valer nos **pontos de liberação**,
não no meio da mutação.

### Custo em tempo de compilação {#cost-at-compile-time}

Refinamentos pesados aumentam o tempo de verificação. Se os tempos de build crescerem,
anote pontos quentes com `@verify(fast)` ou use `@verify(runtime)` em
caminhos não críticos.

## Veja também {#see-also}

- **[language/refinement-types](/pt-br/docs/language/refinement-types)** —
  a referência de sintaxe.
- **[verification/refinement-reflection](/pt-br/docs/verification/refinement-reflection)** —
  quais funções sofrem reflexão e no que elas se transformam.
- **[language/dependent-types](/pt-br/docs/language/dependent-types)** —
  quando um refinamento precisa de um valor no tipo.
- **[verification/smt-routing](/pt-br/docs/verification/smt-routing)** —
  como refinamentos difíceis são despachados.
- **[tutorials/refinement-types](/pt-br/docs/tutorials/refinement-types)** —
  um exemplo passo a passo.
- **[tutorials/verified-data-structure](/pt-br/docs/tutorials/verified-data-structure)** —
  refinamentos que sobrevivem a mutações.
