---
sidebar_position: 3
title: "Uma estrutura de dados verificada"
description: "Implemente uma lista ordenada — e prove a invariante de ordenação com SMT."
locale: "pt-br"
canonicalId: "tutorials/verified-data-structure"
canonicalSha256: "496cb43a04995bb3"
slug: "/pt-br/docs/tutorials/verified-data-structure"
---

# Uma estrutura de dados verificada {#a-verified-data-structure}

**Tempo: 60 minutos. Pré-requisitos: [Tipos de refinamento](/pt-br/docs/language/refinement-types),
[Verificação gradual](/pt-br/docs/verification/gradual-verification).**

Vamos construir `SortedList<T>` — uma lista que o sistema de tipos
garante estar ordenada. O compilador prova que toda mutação preserva a
invariante.

## 1. O tipo {#1-the-type}

`src/sorted_list.vr`:

```verum
mount core.collections.List;

/// Uma lista ordenada com tipo de refinamento: toda operação preserva
/// `xs[i] <= xs[i+1]`.
public type SortedList<T: Ord> is List<T> { is_sorted(self) };

/// O predicado nomeado — passível de reflexão para SMT.
public pure fn is_sorted<T: Ord>(xs: &List<T>) -> Bool {
    forall i in 0..xs.len() - 1. xs[i] <= xs[i + 1]
}
```

Neste ponto, `SortedList<T>` é um refinamento de `List<T>` — o
compilador exige que todo valor desse tipo satisfaça `is_sorted`.

## 2. Construção {#2-construction}

```verum
fn empty<T: Ord>() -> SortedList<T>
    where ensures is_sorted(result)
{
    // Verdadeiro por vacuidade: uma lista vazia não possui pares adjacentes.
    List.new()
}

fn singleton<T: Ord>(x: T) -> SortedList<T>
    where ensures is_sorted(result)
{
    [x]
}
```

O compilador verifica ambas as cláusulas `ensures`. Quantificadores
vacuamente verdadeiros são descarregados imediatamente — a primeira
prova leva ~8 ms no resolvedor.

## 3. Inserção {#3-insertion}

O caso difícil. Precisamos provar que inserir na posição correta
preserva a ordenação.

```verum
@verify(formal)
fn insert<T: Ord>(xs: SortedList<T>, x: T) -> SortedList<T>
    where ensures is_sorted(result),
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
fn remove_at<T: Ord>(xs: SortedList<T>, index: Int { 0 <= self && self < xs.len() })
    -> (SortedList<T>, T)
    where ensures is_sorted(result.0),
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
fn merge<T: Ord>(a: SortedList<T>, b: SortedList<T>) -> SortedList<T>
    where ensures is_sorted(result),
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
        invariant is_sorted(&out)
        decreases a.len() - i
    {
        out.push(a[i]);
        i += 1;
    }
    while j < b.len()
        invariant is_sorted(&out)
        decreases b.len() - j
    {
        out.push(b[j]);
        j += 1;
    }
    out
}
```

As invariantes são o trabalho principal. Cada linha codifica:
1. Os índices do laço estão dentro dos limites.
2. O comprimento da saída é a soma dos índices consumidos.
3. A saída está ordenada até o momento.
4. Todo elemento na saída é ≤ todo elemento ainda não consumido de `a`.
5. O mesmo vale para `b`.

Com todas as cinco invariantes, o resolvedor consegue descarregar a
pós-condição. Sem (4) e (5), não consegue — a inserção do elemento
final deixaria uma adjacência não provada.

## 6. Testes {#6-tests}

```verum
@cfg(test)
module tests {
    mount .super.*;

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
    fn insert_preserves_sort_forall(xs: SortedList<Int>, x: Int) {
        let ys = insert(xs.clone(), x);
        assert(is_sorted(&ys));
        assert_eq(ys.len(), xs.len() + 1);
    }
}
```

Testes baseados em propriedades são especialmente valiosos para código
com tipos de refinamento — eles validam as provas do resolvedor contra
entradas aleatórias.

## 7. Execução {#7-run}

```bash
$ verum test
   [verify] SortedList.insert      ✓ (formal,  14 ms)
   [verify] SortedList.remove_at   ✓ (formal,   9 ms)
   [verify] SortedList.merge       ✓ (formal, 210 ms)
   test tests.insert_preserves_sort          ... ok
   test tests.merge_produces_sorted          ... ok
   test tests.insert_preserves_sort_forall   ... ok (100 cases)
   all 3 tests passed
```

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
