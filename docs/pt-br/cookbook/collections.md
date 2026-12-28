---
title: "Coleções"
description: "List, Map, Set, Deque, BinaryHeap, BTreeMap — expressões idiomáticas e receitas para cada operação."
locale: "pt-br"
canonicalId: "cookbook/collections"
canonicalSha256: "c037fb2ff29cf7eb"
slug: "/pt-br/docs/cookbook/collections"
---

# Coleções {#collections}

As coleções padrão de Verum — `List`, `Map`, `Set`, `Deque`,
`BinaryHeap`, `BTreeMap`, `BTreeSet` — compartilham um esquema consistente
de nomenclatura semanticamente honesta. Coleções implementam `IntoIterator`,
`Clone`, `Debug`, `Eq` e `Default`, e expõem iteradores `.iter()` /
`.iter_mut()`.

Para a superfície normativa de API de cada tipo, consulte
[`stdlib/collections`](/pt-br/docs/stdlib/collections).

## Construção {#constructing}

```verum
// Vazia
let xs: List<Int> = List.new();
let xs: List<Int> = [];

// Literal e construtor explícito
let xs = [1, 2, 3, 4, 5];                    // literal de lista
let ys = [0; 10];                             // 10 cópias de 0
let zs = List.from([1, 2, 3]);               // construtor explícito a partir de array

// A partir de iterador
let fibs: List<Int> = (0..10).map(|n| fib(n)).collect();

// Construtor com capacidade
let big: List<Int> = List.with_capacity(1024);

// A partir de intervalo
let r: List<Int> = (0..100).collect();
```

De forma semelhante para `Map`, `Set`, etc.:

```verum
let m = Map.new();
let m = Map.from([("a", 1), ("b", 2)]);
let m = Map.from([("a", 1), ("b", 2), ("c", 3)]);

let s = Set.new();
let s = Set.from([1, 2, 3]);

let d = Deque.new();
let d = Deque.from_list(&list);
```

## Acesso {#access}

As formas de chamada abaixo são trechos de referência de API, não programas independentes.

```verum
xs[0]                                // entra em pânico se fora dos limites (OOB)
xs.get(i)                            // -> Maybe<T>
xs.get_mut(i)                        // -> Maybe<&mut T>
xs.first() / xs.last()               // -> Maybe<T>

map[key]                             // entra em pânico se ausente
map.get(key)                         // -> Maybe<V>
map.get_mut(&key)                    // -> Maybe<&mut V>
map.contains_key(key) -> Bool

set.contains(value) -> Bool
```

Prefira `.get` em vez de `[]` quando o índice ou a chave puder estar ausente — `.get`
retorna `Maybe` e faz curto-circuito de forma limpa com `?`.

### Valores de Map e acesso mutável {#map-values-and-mutable-access}

`get` recebe sua chave por valor. Seu resultado `Maybe<V>` não é um empréstimo
do armazenamento do mapa, embora referências dentro de `V` ainda possam fazer
*aliasing* com outros objetos. `get_mut` recebe uma chave emprestada e retorna
uma referência mutável para o compartimento de valor existente. Mantenha esse
empréstimo dentro do tempo de vida do mapa e encerre-o antes de inserções,
remoções, limpeza, alterações de capacidade ou outras reconstruções da tabela.
A sintaxe de empréstimo não é garantia de que toda referência invalidada seja
detectada.

O exemplo completo abaixo contrasta um valor escalar retornado por `get`
com uma escrita por meio de `get_mut`. Ele executa sob o interpretador; AOT nativo
e outras operações de Map possuem
[limites de suporte](/pt-br/docs/stdlib/collections#map-support) separados.

```verum
mount core.collections.map.Map;
mount core.base.maybe.Maybe;

fn main() {
    let mut counts: Map<Text, Int> = Map.new();
    counts.insert("apple", 3);
    let before = counts.get("apple").unwrap();
    assert(counts.get("pear") is Maybe.None);
    assert(counts.get_mut(&"pear") is Maybe.None);

    match counts.get_mut(&"apple") {
        Maybe.Some(value) => { *value = *value + 1; },
        Maybe.None => panic("missing key"),
    }

    assert_eq(before, 3);
    assert_eq(counts.get("apple").unwrap(), 4);
    print("map-access: ok");
}
```

```text
map-access: ok
```

## Mutação {#mutation}

```verum
xs.push(value)
xs.pop() -> Maybe<T>
xs.insert(index, value)
xs.remove(index) -> T
xs.swap_remove(index) -> T          // O(1); reordena

map.insert(key, value) -> Maybe<V>  // retorna o valor antigo
map.remove(key) -> Maybe<V>

set.insert(value) -> Bool           // true se recém-inserido
set.remove(value) -> Bool           // true se estava presente
```

## A API entry {#the-entry-api}

A **API entry** é a forma que a biblioteca padrão declara para
"inserir ou atualizar":

```verum
let mut counts: Map<Text, Int> = Map.new();
for word in words.iter() {
    *counts.entry(word.clone()).or_insert(0) += 1;
}
```

Uma única busca em vez da dança `.contains_key + .get + .insert`.

:::warning

**Limitação conhecida:** a API `entry` do interpretador está incompleta.
Ela pode falhar tanto em mapas populados quanto em vazios. O interpretador
mantém uma representação separada de entrada de `Map` que métodos-fonte como
`entry`, `get_key_value` e `remove_entry` não conseguem ler de forma confiável.
Os trechos com `entry` aqui descrevem a API declarada; eles não são receitas
suportadas. Consulte [Suporte de Map](/pt-br/docs/stdlib/collections#map-support) para
o limite atual do *backend*.

Operações básicas de busca e atualização são tratadas pelo caminho de tempo de
execução do interpretador; uma busca bem-sucedida não valida a API `entry`.

Use uma busca explícita seguida de inserção:

```verum
mount core.collections.{Map, List};

fn main() {
    let words: List<Text> = List.from([ "a", "b", "a" ]);
    let mut counts: Map<Text, Int> = Map.new();
    for word in words.iter() {
        let n = counts.get_or(word.clone(), 0);
        counts.insert(word.clone(), n + 1);
    }
    print(f"a={counts.get_or(\"a\", 0)} b={counts.get_or(\"b\", 0)}");
}
```

```text
a=2 b=1
```

Isso custa uma segunda busca e evita a API `entry` incompleta.

:::

```verum
// Or-insert, or-insert-with, or-default:
map.entry(key).or_insert(default_value);
map.entry(key).or_insert_with(|| compute_default());
map.entry(key).or_default();             // T: Default

// And-modify:
map.entry(key).and_modify(|v| *v += 1).or_insert(1);

// Casamento de padrão na entrada:
match map.entry(key) {
    MapEntry.Occupied(mut entry) => {
        *entry.get_mut() = new_value;
    }
    MapEntry.Vacant(entry) => {
        entry.insert(default);
    }
}
```

## Iteração {#iteration}

Toda coleção itera:

```verum
for x in &xs { ... }                  // iter()  - &T
for x in &mut xs { ... }              // iter_mut() - &mut T
for x in xs { ... }                   // into_iter() - T com posse (consome xs)

for (k, v) in map.iter() { ... }       // (&K, &V)
for (k, v) in map.iter_mut() { ... }   // (&K, &mut V)
for (k, v) in map { ... }             // (K, V) com posse (consome map)
```

Para `Map`, `iter_mut` e `values_mut` produzem valores emprestados, ao passo que
`drain` remove entradas e produz pares `(K, V)` com posse. Encerre iteradores
e empréstimos pendentes antes de alterar a estrutura da tabela. Consulte
[Suporte de Map](/pt-br/docs/stdlib/collections#map-support) para limites de iteradores.

### Pilha de combinadores {#combinator-stack}

```verum
let primes: List<Int> = (2..1000)
    .filter(|n| is_prime(*n))
    .take(100)
    .collect();

// Agrupamento é um método em `List`, não um adaptador de iterador: não existe
// `into_group_map`. `group_by` responde um `Map<K, List<T>>` diretamente,
// então uma contagem é `len()` sobre cada grupo.
let groups: Map<Int, List<Text>> = words.group_by(|w| w.len());
let by_len: Map<Int, Int> = groups
    .into_iter()
    .map(|(k, vs)| (k, vs.len()))
    .collect();
```

## Contagem {#counting}

```verum
let counts: Map<Text, Int> = words
    .iter()
    .fold(Map.new(), |mut acc, w| {
        *acc.entry(w.clone()).or_insert(0) += 1;
        acc
    });
```

Isto usa a API `entry`, portanto carrega a mesma limitação do interpretador que
[A API entry](#the-entry-api) acima; use `get_or` + `insert` dentro
do `fold` em vez disso.

Ou com uma compreensão:

```verum
let counts = {w: words.iter().filter(|x| *x == w).count()
              for w in set{x for x in &words}};
```

(Consulte [language/comprehensions](/pt-br/docs/language/comprehensions).)

## Agrupamento {#grouping}

```verum
// `List.group_by(&self, key_fn)` — na própria lista, e ela já
// responde o mapa. `into_group_map_by` não existe.
let grouped: Map<Category, List<Item>> =
    items.group_by(|item| item.category.clone());
```

`core.collections` traz duas funções livres `group_by` além do método,
e elas diferem no que respondem: a de `map.vr` recebe um iterador e responde
`Map<K, List<T>>`, enquanto a de `list.vr` recebe uma `&List` e responde
`List<(K, List<T>)>` — uma lista de associação, não um mapa. Escolha pelo
tipo de retorno que desejar.

Ou manualmente:

```verum
let mut groups: Map<Category, List<Item>> = Map.new();
for item in &items {
    groups.entry(item.category.clone())
          .or_insert_with(List.new)
          .push(item.clone());
}
```

Mesma limitação que [A API entry](#the-entry-api). Leia o grupo com `get_or`,
faça `push` e então faça `insert` de volta.

## Ordenação {#sorting}

```verum
// List<T: Ord>
xs.sort();                            // estável, in-place
xs.sort_unstable();                   // mais rápida, não estável
xs.sort_by(|a, b| a.cmp(b));          // comparador personalizado
xs.sort_by_key(|x| key(x));           // T → K

// Produz uma nova lista ordenada:
let ys = xs.sorted();                 // clona + ordena

// BTreeMap/BTreeSet já são ordenados — itere em ordem de chave.
for (k, v) in &btree_map { ... }
```

### Top-K {#top-k}

Para os K maiores itens, `BinaryHeap` é O(n log k), e não O(n log n):

```verum
// `BinaryHeap` já fornece `top_k` e `bottom_k`; esta é a forma
// que eles têm, mantida porque escrevê-la mostra o invólucro `Reverse`.
// Recorra a `heap.top_k(k)` em código real.
fn top_k<T: Ord + Clone>(items: &List<T>, k: Int) -> List<T> {
    let mut heap: BinaryHeap<Reverse<T>> = BinaryHeap.with_capacity(k);
    for item in items.iter() {
        heap.push(Reverse.new(item.clone()));
        if heap.len() > k { heap.pop(); }
    }
    heap.into_sorted_list().into_iter().map(|r| r.into_inner()).collect()
}
```

`Reverse<T>` transforma um *max-heap* em um *min-heap*. `BinaryHeap` (*max* por
padrão) + `Reverse` é o padrão idiomático de top-K.

## Deduplicação {#deduplication}

```verum
// Preserva a ordem em que foi visto pela primeira vez:
let mut seen: Set<Int> = Set.new();
let mut deduped: List<Int> = List.new();
for x in &xs {
    if seen.insert(*x) {
        deduped.push(*x);
    }
}

// Elementos únicos sem ordem (Set hash não preserva ordem):
let unique: Set<Int> = xs.iter().cloned().collect();

// Ordem ordenada:
xs.sort();
xs.dedup();                           // remove duplicatas consecutivas

// Por chave:
xs.dedup_by_key(|x| x.id);
```

## Janelas deslizantes e blocos {#sliding-windows-and-chunks}

Em `List<T>`, `windows` e `chunks` retornam uma `List<List<T>>` ansiosa
(exigindo `T: Clone`). Em fatias (`&[T]`), retornam iteradores preguiçosos
`Windows<T>` e `Chunks<T>` produzindo `&[T]`:

```verum
let sums: List<Int> = xs.windows(3)   // List<List<Int>>
    .iter()
    .map(|w| w.iter().fold(0, |acc, x| acc + *x))
    .collect();

for chunk in xs.chunks(5).iter() {    // List<List<T>>
    process(chunk);
}
```

## Operações de conjunto {#set-operations}

```verum
let a: Set<Int> = Set.from([1, 2, 3]);
let b: Set<Int> = Set.from([2, 3, 4]);

// Todas as quatro retornam um `Set<T>` diretamente — construído ansiosamente, não uma visão preguiçosa.
// Não há iterador aqui para fazer `.cloned().collect()`.
let union:        Set<Int> = a.union(&b);
let intersection: Set<Int> = a.intersection(&b);
let difference:   Set<Int> = a.difference(&b);
let symmetric:    Set<Int> = a.symmetric_difference(&b);

let is_subset   = a.is_subset(&b);
let is_superset = a.is_superset(&b);
let is_disjoint = a.is_disjoint(&b);
```

## Deque — frente e verso {#deque-front-and-back}

```verum
let mut d: Deque<Int> = Deque.new();
d.push_back(1);
d.push_back(2);
d.push_front(0);                      // [0, 1, 2]
d.pop_front();                        // Maybe.Some(0)
d.pop_back();                         // Maybe.Some(2)
d.rotate_left(3);                     // rotaciona
d.rotate_right(3);
```

## BTreeMap — mapa ordenado {#btreemap-ordered-map}

```verum
let mut m: BTreeMap<Int, Text> = BTreeMap.new();
m.insert(3, "three");
m.insert(1, "one");
m.insert(2, "two");

for (k, v) in m.iter() { ... }        // 1 → one, 2 → two, 3 → three

// Fatia limitada via iteração ordenada (BTreeMap.range espera RangeBounds<K>,
// que os tipos Range embutidos ainda não implementam):
for (k, v) in m.iter() {
    if *k >= 1 && *k < 3 { ... }      // 1 e 2
}
```

Use `BTreeMap` quando precisar de **iteração ordenada** ou travessia
ordenada de chaves (`first_key_value`, `last_key_value`, `keys`, `values`).
`Map` (por hash) é mais rápido para busca simples por chave, mas não mantém ordem.

## Capacidade e realocação {#capacity-and-reallocation}

```verum
let mut xs: List<Int> = List.with_capacity(1000);
xs.reserve(500);                      // garante que cabem mais 500
xs.shrink_to_fit();                   // encolhe espaço não utilizado
xs.shrink_to(100);                    // encolhe para pelo menos 100

let cap = xs.capacity();
let n = xs.len();
```

Pré-alocar evita sobrecarga de *rehashing*/recrescimento quando você conhece o
tamanho final.

## Notas sobre layout de memória {#memory-layout-notes}

Conforme a [honestidade semântica](/pt-br/docs/foundations/semantic-honesty):

- `List<T>` pode ser um buffer contíguo, um buffer circular ou uma *rope* —
  escolhido por otimização guiada por perfil. Não dependa de um layout
  específico.
- `Map<K, V>` pode ser *Swiss-table*, árvore B ou hash perfeito.
- `Set<T>` é `Map<T, ()>` por baixo dos panos.
- `Deque<T>` e `BinaryHeap<T>` comprometem-se com sua implementação pelo
  próprio nome.

A cláusula `with [...]` é atenuação de **capacidades** — ela restringe para
que um valor pode ser usado (`Read`, `Write`, `Network`, `FileSystem`, ou uma
capacidade que você mesmo nomear), não como ele é disposto na memória:

```verum
type ReadOnlyLog is List<Text> with [Read];
```

Para um layout **específico** não há seletor nos tipos semânticos. Use uma
[construção empacotada de buffer de bytes](../language/types.md#byte-buffers-and-ffi)
para FFI orientado a bytes: um tipo como `[Byte; 64]` sozinho não estabelece
o layout de armazenamento de um valor retornado arbitrário. `@repr(C)` fixa
a ordem dos campos de um registro para FFI. A
[conversão suportada de array para lista no retorno](../language/types.md#returning-an-array-as-a-list)
aloca armazenamento de lista e copia os elementos; seu resultado não é uma
promessa de bytes brutos contíguos.

## Armadilhas {#pitfalls}

### `xs.remove(i)` é O(n) {#xs-remove-i-is-o-n}

Desloca todos os elementos posteriores. Para remoção em O(1) que não preserva
ordem, use `.swap_remove(i)`.

### `map[key]` entra em pânico se ausente {#map-key-panics-on-missing}

Use `.get(key)` e `match`/`?` em vez de `map[key]` em código de produção.

### Invalidação de iterador {#iterator-invalidation}

Mutar uma `List`/`Map` invalida empréstimos para dentro dela:

```verum
let first = &xs[0];                   // &T
xs.push(value);                       // ERRO DE COMPILAÇÃO: &xs ativo
```

Mova o empréstimo para fora do escopo ou reestruture.

### Não faça `clone()` de uma coleção para ler {#don-t-clone-a-collection-to-read}

```verum
// Errado — clona a coleção inteira:
for x in xs.clone() { ... }

// Certo:
for x in &xs { ... }
```

## Veja também {#see-also}

- **[`stdlib/collections`](/pt-br/docs/stdlib/collections)** — referência
  normativa de API.
- **[`stdlib/base`](/pt-br/docs/stdlib/base)** — `Iterator`, adaptadores.
- **[language/types](/pt-br/docs/language/types)** — tipos de coleção na
  gramática de tipos.
- **[Compreensões](/pt-br/docs/language/comprehensions)** — compreensões de
  lista/mapa/conjunto.
- **[Genéricos](/pt-br/docs/language/generics)** — parametrização sobre
  tipos de elementos de coleções.
