---
sidebar_position: 4
title: Contratos
description: "Documentação do Verum: Contratos."
locale: "pt-br"
canonicalId: "verification/contracts"
canonicalSha256: "89babe4124cec2d7"
slug: "/pt-br/docs/verification/contracts"
---

# Contratos {#contracts}

Contratos anexam pré-condições, pós-condições e invariantes a
funções e laços. Eles são a ponte entre «eu acho que isso vale»
e «o compilador provou que isso vale».

:::note{title="`verum check` não executa a passagem de obrigações SMT"}
`verum check` faz a verificação de tipos e, para qualquer coisa que não consiga despachar
estaticamente, recorre a uma asserção em tempo de execução — ele não invoca
o solucionador, portanto não pode relatar nenhum tipo de falha de contrato.
`verum verify` é o ponto de entrada dedicado que descarrega
obrigações de `requires`/`ensures`/refinamento via SMT e pode falhar
nelas. Se você está tentando ver uma violação de contrato e `verum
check` não relata nada, isso é o esperado — recorra a `verum verify`.
:::

## Sintaxe de cláusulas em resumo {#clause-syntax-at-a-glance}

O Verum aceita cláusulas de contrato em duas formas equivalentes.

**Forma simples** — cada palavra-chave de cláusula fica isolada em sua própria
linha da assinatura. Cada pré-condição recebe seu próprio `requires`; cada
pós-condição recebe seu próprio `ensures`. Essa é a forma usada
em toda a biblioteca padrão e nas especificações de conformidade do VCS em
`vcs/specs/L1-core/proof/contracts/`:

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

**Forma `where`** — aceita para assinaturas de uma única linha com um
`ensures`:

```verum
fn abs(x: Int) -> Int where ensures result >= 0 {
    if x >= 0 { x } else { -x }
}
```

Dois detalhes que o compilador impõe atualmente:

1. `where requires` não é aceito pelo analisador sintático — use a palavra-chave simples `requires`
   em sua própria linha da assinatura.
2. Cada pré-condição / pós-condição exige sua própria palavra-chave;
   unir com vírgulas em uma linha (por exemplo, `requires a, b, c` ou
   `ensures x, y`) falha na análise sintática. Repita a palavra-chave por cláusula.

## `requires` — pré-condições {#requires-preconditions}

```verum
fn divide(a: Int, b: Int) -> Int
    requires b != 0
{
    a / b
}
```

Múltiplas pré-condições: repita a palavra-chave `requires` (sem
união por vírgulas em uma única linha).

```verum
fn middle(xs: &List<Int>, i: Int) -> Int
    requires i >= 0
    requires i < xs.len()
{
    xs[i]
}
```

Todo chamador deve estabelecer a conjunção de todas as cláusulas `requires`
— essa é a afirmação feita por esta seção, e ela não
se sustenta atualmente conforme testado. `fn divide(a: Int, b: Int) -> Int requires
b != 0 { a / b }` chamado com um argumento literal `0` foi verificado
diretamente com `verum verify`: tanto `divide` quanto seu chamador relataram
`Proved`, não uma falha. **A transcrição que estava aqui foi
removida em vez de corrigida** — ela nunca correspondeu à saída real de `verum
verify` no formato (um relatório por função com um
contraexemplo bruto, não um bloco `error[...]` ancorado ao código-fonte), e, dado que
a própria afirmação não se reproduz, mostrar uma transcrição «corrigida»
representaria erroneamente uma verificação aprovada como uma falha. Se
o estabelecimento de pré-condições pelo chamador é sequer aplicado é uma questão
em aberto, não uma lacuna de documentação.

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

Cada palavra-chave `ensures` recebe uma expressão booleana; múltiplas
cláusulas são colocadas em conjunção repetindo a palavra-chave. `result` refere-se
ao valor de retorno.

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
    let n: Int64 = s.parse_int()?;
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
            Some(_) => self.len() == old(self.len()) - 1,
            None    => self.len() == 0 && old(self.len()) == 0,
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
