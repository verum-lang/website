---
sidebar_position: 4
title: Contratos
description: "Documentação do Verum: Contratos."
locale: "pt-br"
canonicalId: "verification/contracts"
canonicalSha256: "a36631c539087c01"
slug: "/pt-br/docs/verification/contracts"
---

# Contratos {#contracts}

Contratos anexam pré-condições, pós-condições e invariantes a
funções e laços. Eles são a ponte entre «eu acho que isso vale»
e «o compilador provou que isso vale».

:::note{title="verum check não executa a passagem de obrigações SMT"}
`verum check` faz a verificação de tipos e, para qualquer coisa que não consiga despachar
estaticamente, recorre a uma asserção em tempo de execução — ele não invoca
o solucionador, portanto não pode relatar nenhum tipo de falha de contrato.
`verum verify` é o ponto de entrada dedicado que descarrega
obrigações de `requires`/`ensures`/refinamento via SMT e pode falhar
nelas. Se você está tentando ver uma violação de contrato e `verum
check` não relata nada, isso é o esperado — recorra a `verum verify`.
:::

## Escolhendo uma forma de contrato {#choosing-a-contract-form}

| Forma | Associada a | Melhor usada para |
|---|---|---|
| Tipo de refinamento (`Int { self != 0 }`) | Definição de tipo ou parâmetro | Invariantes que acompanham o valor em todo lugar onde ele é passado ou armazenado |
| `requires` | Assinatura de função | Pré-condições que relacionam múltiplos argumentos (ex.: `lo <= hi`, `idx < xs.len()`) |
| `ensures` | Assinatura de função | Pós-condições sobre `result` e relações com as entradas |
| `old(expr)` | Dentro de `ensures` | Relacionar pós-estado mutado ao estado anterior à chamada (ex.: `self.len == old(self.len) + 1`) |
| `invariant` / `decreases` | Laços `while` / `for` e recursão | Propriedades indutivas de laço e medidas de terminação bem-fundadas |

## Início rápido — aprovação vs. contraexemplo {#quick-start}

Escreva uma função com uma pré-condição e uma pós-condição e execute
`verum verify` para que o solucionador SMT prove (ou refute) a obrigação:

```verum
@verify(formal)
fn clamp_nonneg(x: Int, hi: Int) -> Int
    requires hi >= 0
    ensures  result >= 0 && result <= hi
{
    if x < 0 { 0 } else if x > hi { hi } else { x }
}
```

Executar `verum verify` descarrega a pós-condição para todas as entradas
que satisfazem `hi >= 0`:

```bash
$ verum verify src/clamp.vr
  ✓ clamp_nonneg — 1 obligation proved (formal, 4 ms)
```

Se você quebrar o ramo `else if` (`if x < 0 { 0 } else { x }`), o
solucionador produz um contraexemplo concreto em vez de um bug silencioso
em tempo de execução:

```bash
$ verum verify src/clamp.vr
  ✗ clamp_nonneg — postcondition `result <= hi` falsified
    counterexample: x = 1, hi = 0  →  result = 1
```

### Verificação de contrato executável {#runnable-contract-check}

Execute uma função protegida por cláusulas `requires` e `ensures` que o verificador checa antes da execução:

```verum
/// Function contracts with `requires`, `ensures`, and a verified integer bound.
fn withdraw(balance: Int, amount: Int) -> Int
    requires balance >= 0 && amount >= 0 && amount <= balance
    ensures result >= 0 && result == balance - amount
{
    balance - amount
}

fn main() {
    let left = withdraw(500, 125);
    assert_eq(left, 375);
    print(f"contract verified: remaining balance = {left}");
}
```

## Sintaxe de cláusulas em resumo {#clause-syntax-at-a-glance}

O Verum aceita cláusulas de contrato em duas formas equivalentes.

**Forma simples** — cada palavra-chave de cláusula introduz um ou mais
predicados separados por vírgulas (`requires_clause` / `ensures_clause` em
`grammar/verum.ebnf`). Repetir a palavra-chave em sua própria linha é a
convenção usada em toda a biblioteca padrão e nas especificações de conformidade
do VCS em `vcs/specs/L1-core/proof/contracts/`:

```verum
fn foo(...) -> T
    requires pre1
    requires pre2
    ensures  post1
    ensures  post2
{
    body
}
```

Listas separadas por vírgulas em uma única cláusula `requires` ou `ensures`
(por exemplo, `requires pre1, pre2` ou `ensures post1, post2`) são analisadas
pela mesma regra e colocadas em conjunção de forma idêntica.

**Forma `where`** — aceita para pós-condições (`where ensures expr`):

```verum
fn abs(x: Int) -> Int where ensures result >= 0 {
    if x >= 0 { x } else { -x }
}
```

Observe que `where requires` não é aceito pelo analisador sintático — sempre
escreva pré-condições com a palavra-chave simples `requires` na assinatura.

## `requires` — pré-condições {#requires-preconditions}

```verum
fn divide(a: Int, b: Int) -> Int
    requires b != 0
{
    a / b
}
```

Múltiplas pré-condições podem repetir a palavra-chave `requires` ou
separar predicados com vírgulas em uma única cláusula `requires`:

```verum
fn middle(xs: &List<Int>, i: Int) -> Int
    requires i >= 0
    requires i < xs.len()
{
    xs[i]
}
```

Semanticamente, cláusulas `requires` são assumidas como hipóteses ao
verificar o corpo do chamado e declaram a pré-condição esperada dos
chamadores.

:::note{title="Limite atual de imposição no lado do chamador"}
`verum verify` assume cláusulas `requires` ao verificar o corpo do
chamado, mas a descarga das cláusulas `requires` no lado do chamador em
pontos de chamada arbitrários ainda não é imposta uniformemente. Quando
for necessária rejeição imediata no ponto de chamada, anexe um tipo de
refinamento diretamente ao parâmetro (como `b: Int { self != 0 }`) ou
proteja a chamada explicitamente.
:::

Pré-condições compõem-se naturalmente com tipos de refinamento. O exemplo acima é
equivalente a:

```verum
fn divide(a: Int, b: Int { self != 0 }) -> Int { a / b }
```

Prefira a forma de refinamento quando a pré-condição diz respeito a um único
parâmetro; prefira a cláusula `requires` quando ela abrange vários
parâmetros ou faz referência a estado externo:

```verum
fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires from.balance >= amount,
             from != to
{ ... }
```

## `ensures` — pós-condições {#ensures-postconditions}

```verum
fn abs(x: Int) -> Int
    ensures result >= 0
    ensures result == x || result == -x
{
    if x >= 0 { x } else { -x }
}
```

Cada cláusula `ensures` aceita uma ou mais expressões booleanas
separadas por vírgulas; repetir `ensures` coloca todas as pós-condições
em conjunção. `result` refere-se ao valor de retorno.

## `invariant` e `decreases` em laços {#loop-invariant-and-decreases}

```verum
while lo < hi
    invariant 0 <= lo && hi <= xs.len()
    invariant forall i in 0..lo. xs[i] < key
    invariant forall i in hi..xs.len(). xs[i] > key
    decreases hi - lo
{
    ...
}
```

- **`invariant`** vale na entrada e após cada iteração.
- **`decreases`** é uma medida bem-fundada que decresce estritamente
  a cada iteração — prova a terminação.

Sem um `decreases` explícito, o compilador tenta inferir um a partir
do formato do laço (`while i < n` com `i += 1`). Quando a inferência falha,
você o fornece.

## `throw` e o quadro de erro {#throw-and-the-error-frame}

Uma função com `throws(E)` compromete-se com um contrato sobre seus casos de erro:

```verum
fn parse_u32(s: Text) throws(ParseError) -> Int
    ensures result >= 0
    ensures result <= U32_MAX
{
    let n: Int = s.parse_int()?;
    if n < 0 || n > U32_MAX {
        throw ParseError.OutOfRange;
    }
    n
}
```

## `forall` / `exists` em contratos {#forall-exists-in-contracts}

Quantificadores limitados são cidadãos de primeira classe:

```verum
fn all_positive(xs: &List<Int>) -> Bool
    ensures result == (forall i in 0..xs.len(). xs[i] > 0)
{
    xs.iter().all(|x| *x > 0)
}
```

Quantificadores não limitados (`forall i: Int. ...`) são permitidos, mas podem
degradar o desempenho da prova; o solucionador frequentemente precisará de gatilhos.

## `old()` — referenciando o estado anterior {#old-referring-to-prior-state}

Em pós-condições de métodos que realizam mutação, `old(self.field)` refere-se ao
valor do campo na entrada da chamada:

```verum
fn push(&mut self, x: T)
    ensures self.len() == old(self.len()) + 1
    ensures self[old(self.len())] == x
{ ... }
```

## Herança de contratos {#contract-inheritance}

Um protocolo pode declarar contratos; as implementações devem satisfazê-los:

```verum
type Stack<T> is protocol {
    fn push(&mut self, x: T)
        ensures self.len() == old(self.len()) + 1;

    fn pop(&mut self) -> Maybe<T>
        ensures match result {
            Maybe.Some(_) => self.len() == old(self.len()) - 1,
            Maybe.None    => self.len() == 0 && old(self.len()) == 0,
        };
};
```

Toda `implement Stack<T> for X` é obrigada a satisfazer os
contratos; o compilador emite uma obrigação por método por
implementação.

## Contratos como documentação {#contracts-as-documentation}

Contratos que passam na verificação servem também como documentação. A ferramenta de geração de documentação
(`verum doc`) extrai-os para a referência gerada:

```verum
/// Transfere `amount` de `from` para `to`, assumindo que ambas as contas
/// são distintas e que `from` possui saldo suficiente.
fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires from.balance >= amount
    requires from != to
    ensures  from.balance == old(from.balance) - amount
    ensures  to.balance   == old(to.balance)   + amount
{ ... }
```

## Lógica de separação (casos selecionados) {#separation-logic-selected-cases}

Asserções de separação expressam posse exata de células de heap e composição
disjunta. A API SMT explícita é
`verum_smt::separation_logic::SepLogicEncoder`. Ela verifica implicações
entre asserções; ela não prova por si só os acessos à memória do corpo de uma função
nem fornece um certificado reproduzível pelo núcleo. Chamadas no código-fonte mantêm
seus significados declarados; um nome de função não seleciona semântica espacial.

O núcleo suportado cobre heaps vazios, posse singleton, conjunção
separadora e lógica escalar com escopo. Partições gerais de arrays e layouts
recursivos não são estabelecidos por esse codificador. Veja [Lógica de separação](./separation-logic.md)
para a semântica exata, casos não suportados e fronteira de integração com o código-fonte.

## Veja também {#see-also}

- **[Verificação gradual](/pt-br/docs/verification/gradual-verification)** —
  quando cada contrato é verificado.
- **[Reflexão de refinamentos](/pt-br/docs/verification/refinement-reflection)**
  — estendendo o vocabulário de contratos com predicados refletidos.
- **[Provas](/pt-br/docs/verification/proofs)** — quando contratos precisam de um
  descarregamento manual.
