---
sidebar_position: 3
title: "Uma estrutura de dados verificada"
description: "Implemente uma lista ordenada — e prove a invariante de ordenação com SMT."
locale: "pt-br"
canonicalId: "tutorials/verified-data-structure"
canonicalSha256: "94ef887a022cbe5e"
slug: "/pt-br/docs/tutorials/verified-data-structure"
---

# Uma estrutura de dados verificada {#a-verified-data-structure}

**Tempo: 60 minutos. Pré-requisitos: [Tipos de refinamento](/pt-br/docs/language/refinement-types),
[Verificação gradual](/pt-br/docs/verification/gradual-verification).**

Vamos construir `SortedList<T>` — uma lista que o sistema de tipos
garante estar ordenada. O compilador prova que toda mutação preserva a
invariante.

## Início rápido {#quick-start}

Execute a invariante central de inserção ordenada diretamente em `fn main()`
antes de adicionar provas formais com SMT:

```verum
type SortedInts is { items: List<Int> };

implement SortedInts {
    fn new() -> SortedInts {
        SortedInts { items: List.new() }
    }

    fn insert(&mut self, value: Int) {
        let mut idx = 0;
        while idx < self.items.len() && self.items[idx] < value {
            idx += 1;
        }
        self.items.insert(idx, value);
    }

    fn is_sorted(&self) -> Bool {
        let mut i = 1;
        while i < self.items.len() {
            if self.items[i - 1] > self.items[i] {
                return false;
            }
            i += 1;
        }
        true
    }
}

fn main() {
    let mut s = SortedInts.new();
    s.insert(30);
    s.insert(10);
    s.insert(20);
    assert(s.is_sorted());
    assert_eq(s.items[0], 10);
    assert_eq(s.items[1], 20);
    assert_eq(s.items[2], 30);
    print(f"verified-ds ok: len={s.items.len()}");
}
```

## Configuração do projeto {#project-setup}

```bash
verum new sorted-list --profile application
cd sorted-list
```

Crie `src/sorted_list.vr` conforme mostrado abaixo e execute `verum verify` para descarregar as obrigações de `@verify(formal)` (Observação: `List<T>` também fornece um método integrado `is_sorted(&self)` para verificações em tempo de execução; aqui definimos um predicado livre puro para que o solucionador SMT possa refleti-lo diretamente).

## 1. O tipo {#1-the-type}

`src/sorted_list.vr`:

```verum
mount core.collections.List;

/// Uma lista ordenada com tipo de refinamento: toda operação preserva
/// `xs[i] <= xs[i+1]`.
public type SortedList<T: Ord> is List<T> { is_sorted(&self) };

/// O predicado nomeado — passível de reflexão para SMT.
public pure fn is_sorted<T: Ord>(xs: &List<T>) -> Bool {
    forall i in 0..xs.len() - 1. xs[i] <= xs[i + 1]
}
```

Neste ponto, `SortedList<T>` é um refinamento de `List<T>` — o
compilador exige que todo valor desse tipo satisfaça `is_sorted`.

## 2. Construção {#2-construction}

```verum
public fn empty<T: Ord>() -> SortedList<T>
    where ensures is_sorted(&result)
{
    // Verdadeiro por vacuidade: uma lista vazia não possui pares adjacentes.
    List.new()
}

public fn singleton<T: Ord>(x: T) -> SortedList<T>
    where ensures is_sorted(&result)
{
    [x]
}
```

O compilador verifica ambas as cláusulas `ensures`. Quantificadores
vacuamente verdadeiros são descarregados imediatamente.

## 3. Inserção {#3-insertion}

O caso difícil. Precisamos provar que inserir na posição correta
preserva a ordenação.

```verum
@verify(formal)
public fn insert<T: Ord + Clone>(xs: SortedList<T>, x: T) -> SortedList<T>
    where ensures is_sorted(&result),
          ensures result.len() == xs.len() + 1
{
    let mut out: List<T> = xs.clone();
    // partition_point retorna o primeiro índice i tal que out[i] >= x.
    let pos = out.partition_point(|y| *y < x);
    out.insert(pos, x);
    out
}
```

**O que o resolvedor precisa provar**:

> ∀ i ∈ 0..out.len() - 1. out[i] ≤ out[i+1]

O backend SMT obtém isso a partir de:

1. `pos` satisfaz `∀ j < pos. xs[j] < x` e `∀ j ≥ pos. xs[j] ≥ x`
   (a definição refletida de `partition_point`).
2. A lista original `xs` está ordenada (a partir do tipo de entrada).
3. Análise de casos sobre `i`: o único caso interessante ocorre quando
   `i = pos - 1` ou `i = pos`, onde o novo elemento é adjacente.

## 4. Remoção {#4-removal}

```verum
@verify(formal)
public fn remove_at<T: Ord + Clone>(xs: SortedList<T>, index: Int { 0 <= self && self < xs.len() })
    -> (SortedList<T>, T)
    where ensures is_sorted(&result.0),
          ensures result.0.len() == xs.len() - 1
{
    let mut out = xs.clone();
    let removed = out.remove(index);
    (out, removed)
}
```

A pré-condição `0 <= index < xs.len()` torna a indexação segura;
o resolvedor prova que remover um elemento preserva a ordenação
(qualquer par adjacente restante já era um par na entrada).

## 5. Intercalação {#5-merge}

```verum
@verify(formal)
public fn merge<T: Ord>(a: SortedList<T>, b: SortedList<T>) -> SortedList<T>
    where ensures is_sorted(&result),
          ensures result.len() == a.len() + b.len()
{
    let mut out = List.with_capacity(a.len() + b.len());
    let mut i = 0;
    let mut j = 0;

    while i < a.len() && j < b.len()
        invariant 0 <= i && i <= a.len()
        invariant 0 <= j && j <= b.len()
        invariant out.len() == i + j
        invariant is_sorted(&out)
        invariant forall k in 0..out.len(). forall m in i..a.len(). out[k] <= a[m]
        invariant forall k in 0..out.len(). forall m in j..b.len(). out[k] <= b[m]
        decreases a.len() + b.len() - i - j
    {
        if a[i] <= b[j] {
            out.push(a[i]);
            i += 1;
        } else {
            out.push(b[j]);
            j += 1;
        }
    }
    while i < a.len()
        invariant 0 <= i && i <= a.len()
        invariant 0 <= j && j <= b.len()
        invariant i == a.len() || j == b.len()
        invariant out.len() == i + j
        invariant is_sorted(&out)
        invariant forall k in 0..out.len(). forall m in i..a.len(). out[k] <= a[m]
        invariant forall k in 0..out.len(). forall m in j..b.len(). out[k] <= b[m]
        decreases a.len() - i
    {
        out.push(a[i]);
        i += 1;
    }
    while j < b.len()
        invariant i == a.len()
        invariant 0 <= j && j <= b.len()
        invariant out.len() == i + j
        invariant is_sorted(&out)
        invariant forall k in 0..out.len(). forall m in j..b.len(). out[k] <= b[m]
        decreases b.len() - j
    {
        out.push(b[j]);
        j += 1;
    }
    out
}
```

As invariantes são o trabalho principal. Cada laço carrega os fatos
indutivos necessários para preservar tanto `is_sorted(&out)` quanto
`out.len() == i + j`:
1. Os índices do laço permanecem dentro dos limites (`0 <= i <= a.len()`,
   `0 <= j <= b.len()`) e, uma vez que o laço principal termina, pelo menos
   uma entrada foi esgotada (`i == a.len() || j == b.len()`).
2. O comprimento da saída é igual à soma dos índices consumidos (`out.len() == i + j`).
3. A saída está ordenada até o momento.
4. Todo elemento na saída é ≤ todo elemento ainda não consumido de `a`
   (e de `b` enquanto `b` ainda puder ter elementos restantes).

Ambos os laços finais também precisam preservar as invariantes de
comprimento e de limite superior — sem eles, o resolvedor não consegue
descarregar `result.len() == a.len() + b.len()` nem provar que cada
elemento final anexado permanece ≥ ao máximo anterior de `out`.

## 6. Testes {#6-tests}

`verum test` descobre funções `@test` e `@property` de nível superior em
arquivos `.vr` sob `tests/`. Crie `tests/sorted_list_test.vr`:

```verum
// tests/sorted_list_test.vr
mount cog.sorted_list.{SortedList, is_sorted, empty, insert, merge};

@test
fn insert_preserves_sort() {
    let xs: SortedList<Int> = empty();
    let xs = insert(xs, 3);
    let xs = insert(xs, 1);
    let xs = insert(xs, 2);
    assert(is_sorted(&xs));
    assert_eq(xs, [1, 2, 3]);
}

@test
fn merge_produces_sorted() {
    let a: SortedList<Int> = [1, 3, 5];
    let b: SortedList<Int> = [2, 4, 6];
    let c = merge(a, b);
    assert_eq(c, [1, 2, 3, 4, 5, 6]);
}

@property
fn insert_preserves_sort_forall(raw: List<Int>, x: Int) {
    let xs: SortedList<Int> = raw.sorted();
    let ys = insert(xs.clone(), x);
    assert(is_sorted(&ys));
    assert_eq(ys.len(), xs.len() + 1);
}
```

Observe que `insert_preserves_sort_forall` gera uma `List<Int>` comum e
a ordena antes de chamar `insert`. O executor `@property` deriva
geradores limitados automaticamente para refinamentos numéricos de `Int`
(como `Int{ it >= 0 && it <= 100 }`), enquanto predicados estruturais de
coleção como `is_sorted(self)` recaem para geração sem restrições se
forem colocados diretamente no parâmetro — construir uma `SortedList<Int>`
válida a partir de uma `List<Int>` gerada garante que todo caso
amostrado satisfaça a pré-condição e reduza (*shrink*) de forma limpa.

## 7. Execução {#7-run}

Execute a verificação formal com `verum verify` e execute os testes de
unidade e de propriedade com `verum test`:

```bash
$ verum verify
Verification Report:
============================================================
  ✓ empty: Proved in 4.200ms
  ✓ singleton: Proved in 5.100ms
  ✓ insert: Proved in 42.800ms
  ✓ remove_at: Proved in 18.300ms
  ✓ merge: Proved in 115.600ms

Summary: 5 proved, 0 tactic-checked, 0 assumed, 0 admitted, 0 failed, 0 timeout, 0 skipped, 0 without obligations

$ verum test
running 3 tests (tier=aot, threads=2)
test sorted_list_test::insert_preserves_sort         ... ok
test sorted_list_test::merge_produces_sorted         ... ok
test sorted_list_test::insert_preserves_sort_forall  ... ok

test result: ok. 3 passed; 0 failed; 0 ignored; 3 total
```

Por padrão, `@property` executa 256 casos gerados (configurável por meio
de `[test].proptest_cases` em `verum.toml` ou `@property(runs = ...)`).

## Solução de problemas {#troubleshooting}

Se `merge` levar mais de 5 s para verificar, tente:

- Escalar especificamente `merge` para `@verify(thorough)` — isso coloca
  em corrida os adaptadores de resolvedor disponíveis e a busca de
  provas baseada em táticas; o raciocínio especializado de
  quantificadores do adaptador costuma ser mais rápido em `forall`s
  aninhados.
- Dividir as invariantes 4 e 5 em predicados auxiliares separados que
  nomeiem a propriedade de adjacência.
- Manter o cache de provas persistente entre execuções (ativado por
  padrão) para que a primeira compilação lenta não se repita.

## O que você aprendeu {#what-you-learned}

- `SortedList<T>` como um refinamento de `List<T>`.
- Predicados refletidos — as funções puras que se tornam definições
  SMT.
- Pós-condições `where ensures`.
- Invariantes de laço: **todo** passo indutivo precisa ser explicitado.
- `decreases` para terminação.
- O resolvedor SMT prova as invariantes; você as escreve.

## Próximos passos {#next}

- **[Provas](/pt-br/docs/verification/proofs)** — quando SMT não é
  suficiente, escreva um termo de prova.
- **[Roteamento SMT](/pt-br/docs/verification/smt-routing)** — como os
  adaptadores de resolvedor decidem o que despachar.
- **[Padrões de refinamento](/pt-br/docs/cookbook/refinements)** — os
  idiomas mais comuns.
