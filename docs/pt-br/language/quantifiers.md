---
sidebar_position: 32
title: Quantificadores
description: "forall e exists — expressões quantificadas universalmente e existencialmente."
locale: "pt-br"
canonicalId: "language/quantifiers"
canonicalSha256: "7e7194128ff50d6a"
slug: "/pt-br/docs/language/quantifiers"
---

# Quantificadores {#quantifiers}

O Verum possui **expressões de quantificadores de primeira classe** — `forall` e
`exists` — utilizáveis em qualquer lugar onde se espere uma expressão: dentro de refinamentos,
cláusulas `ensures` / `requires`, verificações `@verify` e declarações
de teoremas. Eles **não** são primitivas de tempo de execução; o compilador os abaixa
para termos SMT para o verificador.

## As três formas de vinculação {#the-three-binding-forms}

```ebnf
forall_expr =
    'forall' , quantifier_bindings , '.' , expression ;

exists_expr =
    'exists' , quantifier_bindings , '.' , expression ;

quantifier_bindings =
    quantifier_binding , { ',' , quantifier_binding }
    | '(' , quantifier_binding , { ',' , quantifier_binding } , ')' ;

quantifier_binding =
    pattern , [ ':' , type_expr ] , [ 'in' , expression ]
    , [ 'where' , expression ] ;
```

A gramática unifica três estilos:

### Baseado em tipo — *o conjunto é o tipo* {#type-based-the-set-is-the-type}

```text
forall x: Int. x + 0 == x
exists y: Float. y * y == 2.0
```

Leia-se: "para todo inteiro `x`, `x + 0 == x`", "existe um ponto flutuante `y`
com `y² = 2`".

### Baseado em coleção — *o conjunto é um valor* {#collection-based-the-set-is-a-value}

```text
forall x in xs. x > 0
exists u in users. u.is_admin()
```

Leia-se: "todo elemento de `xs` é positivo", "existe um administrador em
`users`".

A expressão de coleção deve implementar `IntoIterator` e o tipo de seu
item é inferido.

### Combinado — *tipo explícito, domínio explícito* {#combined-explicit-type-explicit-domain}

```verum
forall x: Int in 0..100. x * 2 < 200
```

Útil quando o tipo do domínio é ambíguo (genéricos, literais,
intervalos de fatia).

## Guardas — `where Q(x)` {#guards-where-q-x}

Uma cláusula `where` opcional filtra o domínio:

```text
forall x in items where x.is_valid(). x.score > 0
exists n: Int in 0..1000 where n % 7 == 0. n > 500
```

Semanticamente, `forall x in S where Q(x). P(x)` é `∀ x∈S. Q(x) ⇒ P(x)`;
`exists x in S where Q(x). P(x)` é `∃ x∈S. Q(x) ∧ P(x)`.

## Múltiplos vinculadores {#multiple-binders}

Quantificadores aceitam uma lista separada por vírgulas de vinculações:

```text
forall x: Int, y: Int. x + y == y + x

exists i in 0..xs.len(), j in 0..xs.len()
    where i != j. xs[i] == xs[j]     // a lista possui um duplicado
```

Vinculadores posteriores podem referenciar os anteriores — eles são aninhados da esquerda para
a direita:

```verum
forall i in 0..n, j in 0..i. a[i] >= a[j]    // array ordenado
```

Equivalente ao aninhamento explícito `forall i. forall j. ...`.

## Onde são permitidos {#where-they-are-allowed}

### Em refinamentos {#in-refinements}

Quantificadores no refinamento de um campo restringem cada valor:

```verum
type SortedList is List<Int>
    where forall i in 0..self.len()-1. (self)[i] <= (self)[i+1];

type UniqueIds is List<Id>
    where forall i in 0..self.len(), j in 0..self.len()
           where i != j. (self)[i] != (self)[j];
```

:::note{title="Por que os parênteses, e por que uma única linha"}

`self[i]` dentro do corpo de um quantificador é rejeitado — `unexpected operator
'=='` — enquanto `self[0] == 1` em um refinamento sem quantificador, e
`xs[i]` para um parâmetro dentro de um, ambos são analisados sem erro. `(self)[i]` e
`self.get(i)` são as duas grafias que funcionam hoje. Além disso, a lista de vinculadores precisa ficar em uma única
linha: `forall i in …,` com `j in …` na linha seguinte é recusado.

:::

:::caution{title="Um refinamento quantificado em um TIPO ainda não passa no parser"}
O quantificador funciona e o `where` funciona —
é o par, em posição de tipo, que o parser não aceita:

    type C is Int where value > 0;                        analisado sem erro
    fn f(..) where ensures (forall i in 0..3. xs[i] > 0)  analisado sem erro
    type D is List<Int> where forall i in 0..3. self[i] > 0;
      -> error<E018>: Parse error: unexpected operator `>`,
                      expected operator `=>`

`grammar/verum.ebnf` permite — `value_where_clause = 'where',
['value'], refinement_expr` e `refinement_expr = expression`, e um
quantificador é uma expressão. Portanto, a gramática e esta página concordam, e
o parser é quem está desalinhado.

Até que ele acompanhe, escreva a forma quantificada em `requires` /
`ensures` nas funções que constroem ou consomem o valor — a
seção abaixo — o que passa no parser e é verificado.
:::

### Em `requires` / `ensures` {#in-requires-ensures}

Pré e pós-condições de funções:

```verum
fn dedup<T: Eq>(xs: &List<T>) -> List<T>
    where ensures forall x in result.
                    (xs.contains(x)) &&
                    count(result, x) == 1
{
    ...
}
```

### Em `@verify` {#in-verify}

Verificações de especificação apoiadas por SMT:

```verum
@verify(formal)
fn all_positive(xs: &List<Int>) -> Bool
    where ensures result == (forall x in xs. x > 0)
{
    xs.iter().all(|x| **x > 0)
}
```

### Em teoremas e lemas {#in-theorems-and-lemmas}

A DSL de provas os utiliza rotineiramente — veja
[proof-dsl](/pt-br/docs/language/proof-dsl):

```verum
theorem sum_nonneg(xs: &List<Int>)
    requires forall x in xs. x >= 0
    ensures  xs.sum() >= 0
{
    proof by induction xs
}
```

## Padrões como vinculadores {#patterns-as-binders}

O vinculador é um **padrão**, não apenas um identificador, de modo que você pode
desestruturar:

```text
forall (k, v) in map. v > 0
forall Entry { id, priority } in queue. priority >= 0
```

Isso funciona porque a cláusula de vinculação de quantificador usa a produção `pattern`
da gramática.

## O separador `.` {#the-separator}

O corpo de um quantificador é introduzido por `.` (um ponto literal). Ele é
sempre obrigatório — mantém a análise sintática sem ambiguidades entre a lista de
vinculadores e o corpo:

```verum
forall x: Int. x * 2 == x + x        // ok
forall x: Int x * 2 == x + x         // erro de análise sintática — exige `.`
```

## Semântica e terminação {#semantics-and-termination}

Quantificadores são **lógica pura**: eles não têm modelo de execução em tempo de execução.
O Verum não tenta avaliá-los — ele os verifica.

- Sobre uma coleção **finita** (a forma `in`), um solucionador SMT
  tipicamente desdobrará o quantificador em uma conjunção ou disjunção.
- Sobre um tipo **infinito** (por exemplo, `Int`), o verificador apoia-se na
  teoria SMT (`QF_LIA`, `QF_NIA`, `QF_LRA`, arrays, etc.) para descarregar
  o objetivo.

Se o roteador SMT desistir, considere alternar para `@verify(thorough)`
(portfólio paralelo) ou escrever uma prova explícita via
[proof-dsl](/pt-br/docs/language/proof-dsl).

## Escrevendo quantificadores que o solucionador SMT consiga resolver {#writing-quantifiers-that-the-smt-solver-can-solve}

Algumas regras práticas:

1. **Prefira domínios limitados.** `forall i in 0..n. ...` é quase sempre
   mais fácil do que `forall i: Int. (0 <= i && i < n) => ...`.
2. **Desdobre quantificadores aninhados.** `forall i. exists j. P` é mais difícil
   que `exists j. forall i. P` quando a escolha independe de `i`.
   Reordene se a matemática permitir.
3. **Use tipos de refinamento para elidir quantificadores.** Um tipo como
   `List<Int> { forall x in self. x > 0 }` empurra o quantificador para
   a fronteira do tipo, permitindo que cada ponto de chamada dispense a pré-condição.
4. **Evite `exists` em pós-condições.** Um `ensures` com `exists` é
   uma **skolemização** — o solucionador precisa produzir uma testemunha. Forneça
   uma sempre que possível.

## Guia rápido de notação {#notation-cheatsheet}

| Forma ∀ / ∃                    | Sintaxe Verum                            |
|--------------------------------|------------------------------------------|
| `∀x: T. P(x)`                  | `forall x: T. P(x)`                      |
| `∃x: T. P(x)`                  | `exists x: T. P(x)`                      |
| `∀x ∈ S. P(x)`                 | `forall x in S. P(x)`                    |
| `∃x ∈ S. P(x)`                 | `exists x in S. P(x)`                    |
| `∀x ∈ S. Q(x) ⇒ P(x)`          | `forall x in S where Q(x). P(x)`         |
| `∃x ∈ S. Q(x) ∧ P(x)`          | `exists x in S where Q(x). P(x)`         |
| `∀x y. P(x, y)`                | `forall x, y. P(x, y)`                   |
| `∀i. ∀j. 0 ≤ j < i < n ⇒ …`    | `forall i in 0..n, j in 0..i. ...`       |

## Veja também {#see-also}

- **[Tipos de Refinamento](/pt-br/docs/language/refinement-types)**.
- **[DSL de Provas](/pt-br/docs/language/proof-dsl)** — teoremas, táticas.
- **[Tipos Dependentes](/pt-br/docs/language/dependent-types)** — Π/Σ.
- **[verification/smt-routing](/pt-br/docs/verification/smt-routing)**.
