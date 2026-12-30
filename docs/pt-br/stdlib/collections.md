---
sidebar_position: 2
title: coleções
description: List, Map, Set, Deque, BinaryHeap, BTreeMap, BTreeSet — todas as coleções semanticamente honestas.
status: partial
status_detail: "Suítes de conformidade do interpretador cobrem todos os 21 submódulos de core.collections: LruCache (complete) e List, Map, Set, Multiset, Deque, BinaryHeap, BTree, Slice, TtlCache, BloomFilter, HyperLogLog, CountMinSketch, Reservoir, ConsistentHash, AdjacencyList, AliasSampler, Toposort, ByteTrie, UnionFind e Graph (partial); a paridade AOT nativa é acompanhada separadamente."
locale: "pt-br"
canonicalId: "stdlib/collections"
canonicalSha256: "8312d0800c73a7ba"
slug: "/pt-br/docs/stdlib/collections"
---

# `core.collections` — Listas, Mapas, Conjuntos, Deques {#core-collections-lists-maps-sets-deques}

Estruturas de dados semanticamente honestas distribuídas em dois anéis de dependência em `core/rings.toml`:
`collections.{list, map, set, slice}` vivem no **Ring 0 (`primitive`)** (com `List`, `Map` e `Set` reexportados automaticamente por `core.prelude`), enquanto o módulo agregador `core.collections` e todas as demais estruturas (deques, multiconjuntos, heaps, árvores B, caches, esboços probabilísticos, tries, grafos, florestas de conjuntos disjuntos e amostragem ponderada) vivem no **Ring 2 (`data`)**.

### Escolhendo um contêiner {#choosing-a-container}

| Contêiner | Ordenação | Busca | Inserção / Push | Melhor uso |
|---|---|---|---|---|
| `List<T>` | Inserção / índice | `O(1)` por índice | `O(1)` amortizado no final | Sequência dinâmica padrão (`core.prelude`) |
| `Deque<T>` | Inserção / anel | `O(1)` por índice | `O(1)` em ambas as extremidades | Filas FIFO, janelas deslizantes, listas de trabalho |
| `Map<K, V>` | Não ordenado (hash) | `O(1)` médio | `O(1)` médio | Busca rápida chave-valor (`core.prelude`) |
| `BTreeMap<K, V>` | Ordenado por `K: Ord` | `O(log n)` | `O(log n)` | Varreduras por intervalo, iteração ordenada determinística |
| `Set<T>` | Não ordenado (hash) | `O(1)` médio | `O(1)` médio | Deduplicação e testes de pertinência (`core.prelude`) |
| `BTreeSet<T>` | Ordenado por `T: Ord` | `O(log n)` | `O(log n)` | Conjuntos únicos ordenados e consultas mín./máx. |
| `BinaryHeap<T>` | Max-heap (`Reverse<T>` para mín.) | `O(1)` topo | `O(log n)` | Filas de prioridade, escalonadores, Dijkstra |
| `LruCache<K, V>` | Ordem de uso recente | `O(1)` | `O(1)` com remoção | Caches limitados de capacidade fixa |

## Início rápido {#quick-start}

```verum
mount core.collections.{Deque, BinaryHeap};

fn main() {
    // List, Map e Set estão disponíveis via core.prelude; importe outras estruturas explicitamente.
    let mut scores: Map<Text, Int> = Map.new();
    scores.insert("alice".clone(), 95);
    assert_eq(scores.get(&"alice".clone()), Maybe.Some(95));

    let mut queue: Deque<Int> = Deque.new();
    queue.push_back(10);
    queue.push_back(20);
    assert_eq(queue.pop_front(), Maybe.Some(10));

    let mut heap: BinaryHeap<Int> = BinaryHeap.from_list([3, 9, 1]);
    assert_eq(heap.pop(), Maybe.Some(9));
}
```

### Guia rápido de importação — reexportações da raiz vs. submódulos {#mount-cheat-sheet-root-re-exports-vs-submodule-mounts}

`core/collections/mod.vr` reexporta os contêineres principais e vários esboços na raiz `core.collections`, enquanto estruturas especializadas devem ser importadas a partir de seu submódulo definidor:

| Superfície de importação | Itens disponíveis |
|---|---|
| `core.prelude` *(automático)* | `List`, `Map`, `Set` |
| `mount core.collections.prelude.*;` | `List`, `list`, `Map`, `map`, `Set`, `set`, `Deque`, `deque`, `BinaryHeap`, `BTreeMap`, `BTreeSet` |
| `mount core.collections.{...};` *(reexportações da raiz)* | `List` (+ iteradores, `Drain`, `list`), `SliceIter`/`SliceIterMut`/`SliceEnumerate`/`Chunks`/`ChunksExact`/`Windows`, `Map` (+ `MapEntry`, `OccupiedEntry`, `VacantEntry`, iteradores, `map`), `Set` (+ iteradores, `set`), `Multiset` (+ iteradores), `Deque` (+ iteradores, `deque`), `BinaryHeap`, `MinHeap`, `Reverse`, `heap`, `min_heap`, `list_heap_sort`, `BTreeMap`, `BTreeSet` (+ entradas, iteradores, `RangeBounds`), `TtlCache`/`TtlCacheConfig`/`TtlCacheStats`, `BloomFilter`/`BloomConfig`, `ConsistentHashRing`/`DEFAULT_VIRTUAL_NODES`, `HyperLogLog`/`HllError`/`MIN_PRECISION`/`MAX_PRECISION`/`DEFAULT_PRECISION`, `CountMinSketch`/`CountMinError`, constantes `DEFAULT_CAPACITY` (`4`), `GROWTH_FACTOR` (`2`) |
| **Importação de submódulo obrigatória** *(não reexportado na raiz)* | `core.collections.lru.LruCache`, `core.collections.reservoir.Reservoir`, `core.collections.trie.Trie`, `core.collections.graph.{Edge, UEdge}`, `core.collections.adjacency_list.AdjacencyList`, `core.collections.toposort.{TopoGraph, TopoError}`, `core.collections.union_find.{UnionFindInt, UnionFind}`, `core.collections.alias_sampler.{AliasSampler, AliasError}` |

## Status dos módulos {#module-status}

Cada módulo `core.collections.*` carrega um status de conformidade explícito
para que você saiba o que cada módulo cobre na suíte de conformidade.
O status é a tabela-verdade sobre a superfície de API do módulo conforme exercitada
por `core-tests/collections/<module>/` tanto sob `verum test --interp`
(interpretador VBC de Nível 0) quanto sob `verum test --aot` (LLVM AOT de Nível 1).

:::note{title="Cobertura de backends"}

Os status dos módulos registram a cobertura de conformidade, não uma garantia de que
todas as operações de coleção concordam entre o interpretador e a execução
nativa. Auditorias por módulo cobrem subconjuntos diferentes; utilize as limitações
de backend específicas de cada API ao escolher um modo de execução.

**Limitação conhecida:** a alocação nativa de `List<Byte>`
pode retornar um manipulador inválido no caminho de encolhimento e novo crescimento (shrink-and-regrow). Não dependa
do redimensionamento nativo de listas de bytes em produção até que esse caminho seja verificado.
Verificações de encolhimento, inserção (`push`), reserva (`reserve`) e preservação de valores para
`List<Byte>` e `List<Int>` vazias e não vazias passam no interpretador. Esses resultados
cobrem apenas essas operações, não todos os métodos de `List` nem outra coleção.

:::

| Status | Significado |
|---|---|
| **complete** | Tudo o que **stable** exige, além da barra de cobertura que o inventário de conformidade define para sua nota máxima: leis algébricas fixadas por testes baseados em propriedades, integração entre módulos da stdlib verificada e os achados da auditoria do módulo integrados ou encaminhados. A conclusão também exige verificações de ponta a ponta tanto no interpretador quanto no backend AOT nativo; **stable** por si só não implica isso. |
| **stable** | A suíte coberta passa no interpretador. A cobertura nativa deve ser declarada separadamente; esse status não estabelece paridade entre backends. Veja a [convenção de status compartilhada](./status-convention.md#status-keywords). |
| **partial** | Apenas um subconjunto da API possui cobertura de conformidade. Consulte as limitações específicas de backend antes de utilizá-la; um teste bem-sucedido ou não ignorado, por si só, não garante segurança em produção. |
| **regression-only** | O módulo está bloqueado por defeitos de nível de stdlib/linguagem a montante. Os testes da API pública permanecem desabilitados; apenas regressões marcadas com `@ignore` fixam os formatos dos defeitos. Não utilize em produção. |
| **undocumented** | A documentação nesta referência é autoritativa, e o módulo não é encaminhado pela suíte de conformidade `core-tests/`. A página atual é um retrato aproximado do código-fonte; ele pode divergir do comportamento em tempo de execução. |
| **unverified** | A suíte de conformidade não foi executada contra este módulo, portanto nada em sua linha é uma medição. Distinto de **undocumented**: o módulo É encaminhado para `core-tests/`, mas nenhum resultado foi registrado desde a verificação de atividade que passou a exigi-lo. |

| Módulo | Status | Suíte de conformidade |
|---|---|---|
| `list.vr` | **partial** | [core-tests/collections/list](https://github.com/verum-lang/verum/tree/main/core-tests/collections/list) — verificações de encolhimento/novo crescimento e reserva no interpretador preservam valores `Byte` e `Int`. A alocação nativa de listas de bytes permanece insegura nesse caminho; veja a limitação de backend acima. A cobertura dos demais métodos permanece parcial. |
| `map.vr`            | **partial** | [core-tests/collections/map](https://github.com/verum-lang/verum/tree/main/core-tests/collections/map) — a cobertura do interpretador inclui busca, inserção, remoção e mutação via `get_mut`. Operações de entrada (`entry`), auxiliares de iterador e cópia de mapas permanecem incompletas. Veja [Suporte a Map](#map-support). A cobertura nativa não é estabelecida pelos resultados do interpretador. |
| `set.vr`            | **partial** | [core-tests/collections/set](https://github.com/verum-lang/verum/tree/main/core-tests/collections/set) — cobertura unitária, de propriedades, de integração e de regressões fixadas. `Set.insert` retorna `Bool`; `Set.union` e `Set.intersection` desreferenciam automaticamente referências CBGR passadas como busca. |
| `multiset.vr` | **partial** | [core-tests/collections/multiset](https://github.com/verum-lang/verum/tree/main/core-tests/collections/multiset) — construtores, consultas por empréstimo, álgebra de contagens e retenção interrompida passam no interpretador. A inserção duplicada nativa com uma chave afim pode relatar a contagem errada. [Multiset](#multiset-hash-bag-with-multiplicities). |
| `deque.vr`          | **partial** | [core-tests/collections/deque](https://github.com/verum-lang/verum/tree/main/core-tests/collections/deque) — a cobertura do interpretador inclui `get`, `get_mut` com contorno circular (wrap-around), `contains`, `clear` + reabastecimento, `with_capacity`, casos de borda de singleton, `push_front` repetido, esvaziamento por `drain` com reabastecimento e `push`/`pop` alternados. |
| `heap.vr`           | **partial** | [core-tests/collections/heap](https://github.com/verum-lang/verum/tree/main/core-tests/collections/heap) — construção, `push_pop` e `replace` em todas as variantes, `try_push`, singletons, inserção em qualquer ordem, duplicatas, conversões de lista, `clear` e `drain` em lote são cobertos usando acessores indexados seguros. |
| `btree.vr` | **partial** | [core-tests/collections/btree](https://github.com/verum-lang/verum/tree/main/core-tests/collections/btree) — o interpretador exercita inserção, busca mutável, remoção, divisões de raiz, fusões e ordenação de chaves definidas pelo usuário em suítes unitárias, de propriedades, de integração e de regressão. |
| `slice.vr` | **partial** | [core-tests/collections/slice](https://github.com/verum-lang/verum/tree/main/core-tests/collections/slice) — acesso por empréstimo, busca por chave, ordenação estável de elementos afins, blocos sucessivos e o primeiro resultado dos iteradores de janela e divisão são cobertos no interpretador. [Utilitários de fatia](#slice-utilities-slice-vr) |
| `lru.vr` | **complete** | [core-tests/collections/lru](https://github.com/verum-lang/verum/tree/main/core-tests/collections/lru) — suítes unitárias, de propriedades, de integração e de regressão passam sob `--interp`, cobrindo limitação de capacidade (clamping), atualizações de recência, remoção (eviction), colisões, estatísticas e valores de substituição próprios. [Caches](#caches) |
| `ttl_cache.vr` | **partial** | [core-tests/collections/ttl_cache](https://github.com/verum-lang/verum/tree/main/core-tests/collections/ttl_cache) — empréstimo de valores ativos, expiração por prazo, expurgo e remoção por capacidade passam no interpretador em suítes unitárias, de propriedades, de integração e de regressão. [Caches](#caches) |
| `bloom.vr`          | **partial** | [core-tests/collections/bloom](https://github.com/verum-lang/verum/tree/main/core-tests/collections/bloom) — construtores, pertinência, contadores, reinicialização, `BloomFilter.try_new` e as variantes de erro são cobertos. |
| `hyperloglog.vr`    | **partial** | [core-tests/collections/hyperloglog](https://github.com/verum-lang/verum/tree/main/core-tests/collections/hyperloglog) — os construtores, as constantes de precisão, a variante de erro e o caso de incompatibilidade de precisão de `merge` são todos cobertos. |
| `count_min.vr`      | **partial** | [core-tests/collections/count_min](https://github.com/verum-lang/verum/tree/main/core-tests/collections/count_min) — a construção e a álgebra de erros são cobertas. |
| `reservoir.vr` | **partial** | [core-tests/collections/reservoir](https://github.com/verum-lang/verum/tree/main/core-tests/collections/reservoir) — [Reservoir](#reservoir) cobre preenchimento, substituição uniforme, posse, reinicialização e o limite de contagem de fluxo no interpretador. |
| `consistent_hash.vr`| **partial** | [core-tests/collections/consistent_hash](https://github.com/verum-lang/verum/tree/main/core-tests/collections/consistent_hash) — a superfície de anel vazio (`new`, `with_virtual_nodes`, `node_count`, `position_count`, `node_for_key`, `nodes_for_key`, `DEFAULT_VIRTUAL_NODES`) é coberta; a integração de `add_node` não é coberta na suíte de conformidade. |
| `adjacency_list.vr` | **partial** | [core-tests/collections/adjacency_list](https://github.com/verum-lang/verum/tree/main/core-tests/collections/adjacency_list) — vértices isolados, arestas paralelas, autolaços e listas de arestas emprestadas são cobertos no interpretador. [Coleções de grafos](#graph-collections) |
| `graph.vr` | **partial** | [core-tests/collections/graph](https://github.com/verum-lang/verum/tree/main/core-tests/collections/graph) — construção de `Edge<V, L>` direcionada, acesso a campos, `Clone` e o alias não rotulado `UEdge<V>` são cobertos no interpretador. |
| `alias_sampler.vr`  | **partial** | [core-tests/collections/alias_sampler](https://github.com/verum-lang/verum/tree/main/core-tests/collections/alias_sampler) — suítes unitárias, de propriedades, de integração e de regressão passam no interpretador cobrindo variantes de `AliasError` e metadados do amostrador. |
| `toposort.vr` | **partial** | [core-tests/collections/toposort](https://github.com/verum-lang/verum/tree/main/core-tests/collections/toposort) — [Coleções de grafos](#graph-collections) descreve ordem de dependência, colisões, arestas duplicadas, ciclos e travessia consumidora cobertos no interpretador. |
| `trie.vr` | **partial** | [core-tests/collections/trie](https://github.com/verum-lang/verum/tree/main/core-tests/collections/trie) — busca exata, enumeração por prefixo, chaves vazias e posse afim de valores são cobertos no interpretador. [Trie de bytes](#byte-trie) |
| `union_find.vr` | **partial** | [core-tests/collections/union_find](https://github.com/verum-lang/verum/tree/main/core-tests/collections/union_find) — florestas de conjuntos disjuntos densas (`UnionFindInt`) e genéricas (`UnionFind<T>`) com compressão de caminho e tratamento de colisões são cobertas no interpretador. [Estrutura de conjuntos disjuntos](#unionfindint-and-unionfind-disjoint-set-union) |

### Trie de bytes {#byte-trie}

`Trie<V>` aceita fatias de bytes arbitrárias, incluindo a chave vazia. `insert`
retorna o valor anterior para uma correspondência exata. `remove` transfere esse valor
para o chamador e mantém chaves mais longas alcançáveis. Ambas as operações aceitam
valores não-`Clone`. `contains` testa apenas uma chave exata.

`get`, `longest_prefix` e `entries_with_prefix` retornam cópias próprias e
exigem `V: Clone`. A busca pelo prefixo mais longo pode retornar a chave vazia como
alternativa. A enumeração de prefixos retorna chaves completas em ordem não especificada e
percorre ramos profundos de forma iterativa.

No macOS arm64, inserir, enumerar e remover uma chave apoiada em lista de 2048 bytes
funciona em código nativo. Uma busca pelo prefixo mais longo após popular várias
chaves relacionadas pode falhar com erro de segmentação. O compilador nativo também pode rejeitar chaves de array fixo
ao convertê-las em fatias de bytes.

### Coleções de grafos {#graph-collections}

#### Vocabulário de arestas (`core.collections.graph`) {#edge-vocabulary-core-collections-graph}

`core.collections.graph` define os tipos compartilhados de aresta direcionada usados tanto por `core.collections.adjacency_list` quanto por `core.math.graph`. Importe diretamente via `mount core.collections.graph.{Edge, UEdge};` (não reexportado em `core.collections`).

```verum
public type Edge<V, L> is {
    public src: V,
    public tgt: V,
    public label: L,
};

public type UEdge<V> is Edge<V, ()>;  // aresta direcionada não rotulada
```

`Edge<V, L>` implementa `Clone` quando `V: Clone` e `L: Clone`.

#### `AdjacencyList<V, L>` e `TopoGraph<N>` {#adjacencylist-and-topograph}

`AdjacencyList<V, L>` preserva a ordem de inserção dos vértices. `add_edge` registra
ambas as extremidades, preserva arestas paralelas em sua ordem de inserção e move
o rótulo para dentro da aresta. Para um vértice isolado, `out_edges_ref(&v)` retorna
`Some` com uma lista vazia. Um vértice desconhecido produz `None`. As listas de arestas permanecem
emprestadas do grafo.

`TopoGraph<N>` armazena cada nó distinto uma vez. Os nós implementam `Hash + Eq`.
Quando os hashes coincidem, o grafo compara a igualdade das chaves. Arestas repetidas
contam como um único pré-requisito. Cada onda de nós prontos segue a ordem de inserção dos vértices. Um ciclo retorna `TopoError.Cycle` com rótulos como `"node 0"` para
as posições de inserção baseadas em zero dos nós não resolvidos, incluindo nós
cujos pré-requisitos dependem de um ciclo.

`toposort()` retorna cópias próprias e exige `N: Clone`.
`append_sorted(&mut output)` consome o grafo e move os valores originais
após o prefixo de saída existente. Um ciclo deixa toda a saída inalterada.

No macOS, um cliente nativo que verifica rótulos de arestas paralelas e outro que
ordena chaves de registro com hashes iguais podem retornar resultados diferentes dos do
interpretador.

### Estruturas de dados principais {#core-data-structures}

| Arquivo | O que contém |
|---|---|
| `list.vr` | `List<T>` + adaptadores (`ListIter`, `ListIterMut`, `IntoList`, `Drain`, `list`) |
| `map.vr` | `Map<K,V>` + `MapEntry<K,V>`, `OccupiedEntry`, `VacantEntry`, `MapIter`, `MapIterMut`, `MapIntoIter`, `MapKeys`, `MapValues`, `MapValuesMut`, `MapDrain` |
| `set.vr` | `Set<T>` + `SetIter`, `SetDrain` |
| `multiset.vr` | `Multiset<T>` (multiconjunto hash com multiplicidades estritamente positivas) + `MultisetIter`, `MultisetDistinctIter` |
| `deque.vr` | `Deque<T>` + `DequeIter`, `DequeDrain` |
| `heap.vr` | `BinaryHeap<T>`, `MinHeap<T>`, `HeapDrainSorted`, `Reverse<T>` |
| `btree.vr` | `BTreeMap<K,V>`, `BTreeSet<T>`, `BTreeEntry`, iteradores de intervalo |
| `slice.vr` | utilitários de fatia — `SliceIter`, `SliceIterMut`, `Chunks`, `ChunksExact`, `Windows` |
| `graph.vr` | vocabulário de arestas de grafos — `Edge<V, L>`, `UEdge<V>` |

### Caches + esboços probabilísticos {#caches-probabilistic-sketches}

| Arquivo | O que contém |
|---|---|
| `lru.vr` | `LruCache<K,V>` — LRU puro limitado por capacidade |
| `ttl_cache.vr` | `TtlCache<K,V>` — LRU + TTL por entrada |
| `bloom.vr` | `BloomFilter` — conjunto probabilístico "X está presente?" |
| `hyperloglog.vr` | `HyperLogLog` — cardinalidade "quantos distintos?" |
| `count_min.vr` | `CountMinSketch` — frequência "com que frequência X foi visto?" |
| `reservoir.vr` | `Reservoir<T>` — amostragem uniforme em fluxo pelo Algoritmo R |
| `consistent_hash.vr` | `ConsistentHashRing` — distribuição compatível com Ketama |
| `alias_sampler.vr` | `AliasSampler`, `AliasError` — método de alias de Walker para amostragem ponderada em O(1) |

Cada coleção declara os protocolos disponíveis para seus tipos de elementos.
Por exemplo, `List<T>` implementa `IntoIterator`, e `list.iter()` retorna
um `ListIter<T>` que implementa tanto `Iterator` quanto `IntoIterator`. Todo
iterador de coleção em `core.collections` — incluindo `DequeIter<T>`,
`DequeIntoIter<T>`, `MapIter<K, V>`, `MapIntoIter<K, V>`, `BTreeMapValuesMut<K, V>`,
`MultisetIter<T>` e `MultisetDistinctIter<T>` — implementa `IntoIterator`,
de modo que qualquer iterador retornado por `.iter()`, `.into_iter()` ou `.values_mut()`
funciona diretamente em laços `for`. Um `Set<T>` exige
`T: Hash + Eq` para iteração. As seções de cada coleção fornecem as restrições para
clonagem, comparação e hashing. Coleções iguais devem produzir o mesmo
hash mesmo quando suas ordens de inserção diferirem, se sua igualdade ignorar
a ordem de inserção.

---

## `List<T>` — array dinâmico {#list-dynamic-array}

### Armazenamento próprio e elementos emprestados {#owned-storage-and-borrowed-elements}

`List<T>`, `Map<K, V>`, `Set<T>` e `Deque<T>` possuem seu armazenamento subjacente.
Seus ponteiros de alocação, por si só, não fazem com que um resultado próprio
empreste variáveis locais de seu chamador. O compilador distingue esse
armazenamento das referências carregadas pelos tipos reais de elemento, chave ou valor:
retornar `List<Int>` difere de retornar `List<&Int>` cujos elementos
ainda emprestam outros valores. Registros aninhados e aliases de tipo preservam essa
distinção.

Possuir a alocação não estende o tempo de vida de uma visualização sobre ela.
Um callback que retorna uma referência para dentro de uma coleção deve reter o
tempo de vida da coleção, e uma coleção de referências não pode sobreviver aos seus
referentes. As mesmas regras se aplicam quando as declarações vêm de um cog
compilado. Um tipo de usuário com o mesmo nome curto não herda o contrato de
armazenamento de uma coleção padrão.

### Operações {#operations}

Inserir (`push`) ou remover (`pop`) no final leva tempo O(1) amortizado. A indexação leva
O(1). Inserir no meio leva O(n) porque os elementos posteriores se deslocam.

| Operação | Requisitos dos elementos | Resultado |
| --- | --- | --- |
| `items.join(separator)` | `T: Display` | Formata cada elemento e insere o separador entre elementos adjacentes. Uma lista vazia produz texto vazio. |
| `items.sum()` | `T: Add<Output = T> + Zero + Clone` | Soma os elementos clonados da esquerda para a direita, começando com `T.zero()`. |
| `items.product()` | `T: Mul<Output = T> + One + Clone` | Multiplica os elementos clonados da esquerda para a direita, começando com `T.one()`. |
| `rows.flatten()` | `List<List<T>>` com `T: Clone` | Retorna uma nova `List<T>` contendo os elementos clonados de cada linha em ordem. Linhas vazias não contribuem com elementos. |

### Construção {#construction}

| Operação | Resultado |
| --- | --- |
| `List.new()` | Uma lista vazia. Uma anotação `List<T>` envolvente pode fornecer o tipo do elemento. |
| `List.with_capacity(n)` | Uma lista vazia com espaço para os elementos solicitados. Falha de alocação gera pânico. |
| `List<T>.try_with_capacity(n)` | Um `Result<List<T>, AllocError>`. Uma capacidade negativa produz `AllocError.CapacityOverflow`. |
| `List.from(array)` | Transfere os elementos de um array próprio para uma lista na ordem de origem. |
| `List.from_slice(slice)` | Clona os elementos de uma fatia emprestada para uma lista. |

Um array contendo valores afins é consumido por `List.from`. Use
`List.from_slice(&values[..])` para clonar elementos e manter o array original.
Uma lista também pode carregar referências exclusivas independentes para seus valores originais.

```verum
fn update(first: &mut Int, second: &mut Int) {
    let loans: List<&mut Int> = List.from([first, second]);
    let mut increment: Int = 5;
    for target in loans {
        *target += increment;
        increment += 3;
    }
}
```

Uma reserva bem-sucedida deixa o comprimento inalterado. Se uma lista armazena
referências, o crescimento de seu buffer preserva seus referentes. O empréstimo de uma
posição de elemento deve terminar antes de uma operação que possa realocar o buffer.
O construtor especializado pode aparecer diretamente em uma expressão `match`,
inclusive quando o tipo do elemento é uma referência.

`[1, 2, 3]` constrói um literal de array. `[0; 10]` repete seu elemento dez vezes.
A construção por literal de array utiliza a declaração canônica da coleção e
sua operação de construção suportada. Um tipo de usuário chamado `List`, argumentos de
tipo genérico ou um marcador `ArrayCoercible` por si só não concedem essa
operação.

Uma função ou closure que retorna `List<T>` pode copiar um array numérico empacotado
produzido diretamente para uma nova lista que suporta crescimento. Essa conversão
tem [limites específicos na fronteira de retorno](../language/types.md#returning-an-array-as-a-list);
ela não se aplica a toda expressão de valor de array nem a argumentos de função.

### Capacidade e tamanho {#capacity-size}

```verum
xs.len() -> Int
xs.is_empty() -> Bool
xs.capacity() -> Int
xs.reserve(additional)        xs.reserve_exact(additional)
xs.shrink_to_fit()            xs.shrink_to(min_capacity)
```

`List.is_empty()` e `Deque.len()` podem ser chamados a partir de uma `pure fn`, inclusive quando o contêiner armazena elementos afins. Ambos emprestam o contêiner e mantêm seus elementos vivos.

### Acesso {#access}

| Operação | Resultado | Fora dos limites ou vazio |
|---|---|---|
| `xs[i]` | Elemento no índice `i` | Gera pânico |
| `get(i)`, `first()`, `last()` | `Maybe<T>` | `None` |
| `get_mut(i)`, `first_mut()`, `last_mut()` | `Maybe<&mut T>` | `None` |

Use um acessor mutável para editar um elemento no local. Uma busca bem-sucedida dá
ao chamador acesso exclusivo a essa posição. A lista pode crescer ou ser movida novamente
após o último uso do empréstimo. Índices negativos também retornam `None`.

```verum
mount core.collections.list.List;
mount core.base.maybe.Maybe;

fn main() {
    let mut xs: List<Int> = [10, 20, 30];
    match xs.get_mut(1) {
        Maybe.Some(item) => *item = *item + 3,
        Maybe.None => panic("elemento do meio ausente"),
    };
    assert(xs[1] == 23);
}
```

### Ponteiros brutos {#raw-pointers}

`xs.as_ptr()` retorna `*const T`. Com acesso exclusivo, `xs.as_mut_ptr()` retorna `*mut T`. Mantenha o proprietário vivo e a alocação estável enquanto usar um ponteiro. O intervalo inicializado contém `xs.len()` elementos. Uma lista com capacidade zero pode retornar um ponteiro nulo.

`List<Byte>.new()`, `List<Byte>.with_capacity(n)` e literais com um destino declarado `List<Byte>` armazenam bytes consecutivos. Código genérico obtém o mesmo layout quando seu tipo de elemento se resolve para `Byte`. Essas listas podem fornecer um intervalo bruto de bytes para uma função externa.

Uma lista fornecida por um host ou carregada a partir de bytecode pode armazenar cada byte em um slot de valor mais largo. Ambos os métodos de ponteiro verificam o passo (stride) antes de emitir um intervalo de múltiplos elementos. Indexação, iteração e fatias emprestadas também funcionam com esses slots mais largos. Para obter bytes consecutivos de uma lista desse tipo, crie um proprietário empacotado e copie os elementos.

```verum
let mut packed: List<Byte> = List.with_capacity(xs.len());
for i in 0..xs.len() { packed.push(xs[i]); }
```

Para alocações de `List<Int>` e `Deque<Int>` apoiadas em slots de valor (`Value`-slot), leituras e escritas
brutas de 8 bytes (`ptr_read`, `ptr_write`) por meio de `as_ptr()` e `as_mut_ptr()`
rastreiam o suporte de heap exportado entre Nível 0 e Nível 1 para que a representação de
slot de valor do Verum seja decodificada e codificada de forma consistente e revogada antes de o
suporte ser liberado. Alocações brutas, `List<Byte>` empacotada e buffers externos
mantêm a semântica simples de palavra de máquina; APIs externas ainda exigem seu próprio
layout explícito de escalar ou registro.

### Mutação {#mutation}

| | |
|---|---|
| `xs.push(value)` | Acrescenta um elemento ao final. |
| `xs.try_push(value) -> Result<(), AllocError>` | Em uma falha de crescimento, retorna o erro do alocador e mantém os elementos e a capacidade existentes. O valor rejeitado é descartado. |
| `xs.pop() -> Maybe<T>` | Move para fora o último elemento. |
| `xs.pop_front() -> Maybe<T>` | Move para fora o primeiro elemento. Uma lista vazia retorna `None`. |
| `xs.append(&mut other)` | Move todos os elementos para o final em ordem. A lista esvaziada mantém sua capacidade. |
| `xs.split_off(at) -> List<T>` | Move o sufixo que começa em `at` para uma nova lista. |
| `xs.extract_if(predicate) -> List<T>` | Move os elementos correspondentes para uma nova lista. Ambas as listas preservam sua ordem original. Se o predicado entrar em pânico, a lista de origem mantém todos os seus elementos. |
| `xs.insert(index, value)` | Move o valor para dentro da lista e desloca os elementos seguintes uma posição para a direita. |
| `xs.remove(index) -> T` | Move para fora o elemento armazenado e desloca os elementos seguintes para a esquerda. Referências carregadas pelo valor retornado ainda emprestam seus referentes originais. |
| `xs.swap_remove(index) -> T` | Move para fora o elemento em `index` e preenche a lacuna com o último elemento em tempo O(1). |
| `xs.swap(i, j)` | Troca dois elementos no local. Índices iguais deixam a lista inalterada. |
| `xs.clear()` |  |
| `xs.truncate(len)` |  |
| `xs.extend(other)` | estende a partir de um iterador |
| `xs.retain(\|x\| pred(x))` | mantém apenas os elementos correspondentes |
| `xs.dedup()` | remove duplicatas consecutivas (`T: Eq`) |
| `xs.dedup_by(\|a, b\| same(a, b))` |  |
| `xs.dedup_by_key(\|x\| key(x))` |  |
| `xs.sort()` | T: Ord |
| `xs.sort_by(\|a, b\| a.cmp(b))` |  |
| `xs.sort_by_key(\|x\| key(x))` |  |
| `xs.sort_unstable()` | T: Ord, mais rápido, não estável |
| `xs.reverse()` |  |
| `xs.fill(&value)` | Empresta o valor (`&T`) e o clona uma vez por elemento. Exige `T: Clone`. |
| `xs.fill_with(\|\| make())` | Chama o gerador uma vez por elemento. Uma lista vazia faz zero chamadas. |
| `xs.resize(new_len, value)` | T: Clone |

Tanto `swap` quanto `swap_remove` entram em pânico em um índice fora dos limites. Seu
receptor `@noescape &mut self` limita o empréstimo exclusivo da lista à
chamada. Se você remover um elemento de uma `List<&Int>`, a referência
retornada ainda empresta o inteiro original.

### Fatiamento {#slicing}

```verum
xs[a..b]              // entra em pânico em intervalo fora dos limites
xs.take(n) -> List<T>
xs.skip(n) -> List<T>
xs.slice(a, b) -> List<T>
xs.split_at(i) -> (List<T>, List<T>)
xs.split_first() -> Maybe<(&T, &[T])>
xs.split_last()  -> Maybe<(&T, &[T])>
```

Para `T: Clone`, `xs.take(n)`, `xs.skip(n)` e `xs.slice(start, end)` retornam, cada um,
uma `List<T>` de posse independente. Eles chamam `clone()` do elemento
uma vez por posição selecionada, na ordem de origem. Um resultado vazio não chama nenhum
método do elemento. Os dois limites de `slice` são limitados ao tamanho da lista e o
fim é exclusivo.

### Iteração {#iteration}

```verum
xs.iter()                 // ListIter<T>      preguiçoso, Item = &T
xs.iter_mut()             // ListIterMut<T>   preguiçoso, Item = &mut T
xs.into_iter()            // IntoList<T>      preguiçoso, Item = T; consome xs
xs.drain(start, end)      // Drain<T> possui o intervalo removido, Item = T

xs.chunks(n)              // List<List<T>>    MATERIALIZADO
xs.chunks_exact(n)        // List<List<T>>    MATERIALIZADO, restante DESCARTADO
xs.chunks_exact_remainder(n)  // List<T>      a parte que chunks_exact descarta
xs.windows(n)             // List<List<T>>    MATERIALIZADO
xs.enumerate()            // List<(Int, T)>   MATERIALIZADO
```

Um iterador de lista com posse move seus elementos. Para uma `List<(Int, &Int)>`, cada par mantém sua referência ao inteiro original. Coletar esses pares preserva ambas as referências em sua ordem original.

:::caution{title="Alguns destes retornam endereços de heap em vez de elementos"}
Verificado no Nível 0 em `[1, 2, 3, 4]`, e a divisão não está
onde você imaginaria:

| Responde corretamente | Responde com ponteiros ou pior |
|---|---|
| `chunks(2)`, `windows(2)` | `chunks_exact(2)`, `rchunks(2)` |
| `take(2)`, `skip(2)`, `filter`, `find` | `tail()`, `intersperse(0)`, `unique()` |
| `product()`, `is_sorted()`, `xs[i]` | `reduce(+)`, `take_while`, `split_first()` |

```text
xs.intersperse(0)   ->  [39989593984, 0, 39989593992, 0, 39989594000]
xs.split_first()    ->  Some(mysql)
xs.take_while(|x| *x < 3)  ->  []
```

`split_first` está lendo uma string não relacionada do heap. Os
comprimentos e os separadores estão corretos por toda parte, que é o que torna
isso imperceptível em um teste rápido (smoke test): apenas os ELEMENTOS estão errados.

**Por que a divisão ocorre onde ocorre.** Embora `List<T>` declare `{ len: Int, cap: Int, ptr: *mut T }`, corpos de stdlib em VBC de Nível 0 que indexam diretamente a partir do campo de ponteiro bruto ainda podem resolver elementos incorretamente, enquanto os métodos que respondem corretamente são interceptados nativamente pelo interpretador para que seus corpos nunca sejam executados. Existem 41 dessas interceptações contra 96 métodos que tocam o ponteiro.

Até que isso seja corrigido, prefira as formas interceptadas acima e verifique
qualquer método que retorne uma lista do qual você dependa imprimindo-o uma vez.
:::

`xs.drain(start, end)` remove o intervalo semiaberto imediatamente. A lista
pode ser usada enquanto seus elementos removidos são consumidos de qualquer extremidade.
Descartar o iterador libera cada elemento restante uma vez. Ambos os limites
devem satisfazer `0 <= start <= end <= xs.len()`. Um intervalo vazio deixa a
lista intacta.

**O grupo inferior aloca.** `List` não implementa `Iterator` —
`chunks`, `windows` e `enumerate` são métodos na própria `List` e cada
um constrói o resultado inteiro antes de retorná-lo, de modo que `xs.chunks(n)` em uma
lista de um milhão de elementos aloca blocos equivalentes a um milhão de elementos,
quer você os consuma todos ou não. As formas preguiçosas existem e são alcançadas
por meio de `iter()`, que implementa `Iterator`:

```verum
xs.iter().chunks(n)       // ChunksIter<ListIter<T>>   — preguiçoso
xs.iter().windows(n)      // WindowsIter<ListIter<T>>  — preguiçoso
xs.iter().enumerate()     // preguiçoso
```

### Busca {#searching}

```verum
xs.contains(&value) -> Bool                    // T: Eq
xs.position(&value) -> Maybe<Int>              // T: Eq
xs.rposition(&value) -> Maybe<Int>             // T: Eq
xs.position_by(|x| pred(x)) -> Maybe<Int>
xs.binary_search(&value) -> Result<Int, Int>   // T: Ord
xs.binary_search_by(|probe| cmp)
xs.binary_search_by_key(&target, |x| key(x))
xs.partition_point(|x| pred(x)) -> Int
```

### Conversão {#conversion}

```verum
xs.as_slice() -> &[T]
xs.as_mut_slice() -> &mut [T]
xs.clone()      // clona para uma nova List
```

### Exemplo {#example}

```verum
let mut words = ["hello", "world", "verum"];
words.sort();
words.dedup();
for (i, w) in words.iter().enumerate() {
    print(f"{i}: {w}");
}

let counts: Map<Int, Int> = words.iter()
    .map(|w| w.len())
    .fold(Map.new(), |mut m, len| {
        *m.entry(len).or_insert(0) += 1;
        m
    });
```

### Armadilha — `swap_remove` destrói a ordem {#pitfall-swapremove-destroys-order}

`swap_remove(i)` é O(1) porque troca com o último elemento. Se
a ordem importa, use `remove(i)` (O(n)).

---

## `Map<K, V>` — mapa hash {#map-hash-map}

Mapa hash com `K: Hash + Eq`. A
[implementação de origem](https://github.com/verum-lang/verum/blob/main/core/collections/map.vr)
usa sondagem de Robin Hood; o interpretador usa uma representação em tempo de execução separada. Veja
[Suporte a Map](#map-support) para as limitações de API resultantes.

Dois mapas comparam-se iguais quando contêm as mesmas chaves e cada valor
correspondente compara-se igual, independentemente da ordem de inserção. `V: PartialEq` dá suporte à
comparação. `V: Eq` dá adicionalmente ao mapa igualdade reflexiva. Chaves e
valores podem participar sem implementar `Debug`.

As assinaturas e formatos de chamada nesta seção são trechos de referência,
não programas autônomos. Para um exemplo completo de busca, veja o
[cookbook de coleções](/pt-br/docs/cookbook/collections#map-values-and-mutable-access).

### Construção {#construction-1}

```verum
Map.new() -> Map<K, V>
Map.with_capacity(capacity) -> Map<K, V>
Map.from(pairs: [(K, V); _])
let m: Map<Text, Int> = Map.from([("a", 1), ("b", 2)]);
```

### Tamanho {#size}

```verum
m.len()    m.is_empty()    m.capacity()
m.reserve(additional)      m.shrink_to_fit()
```

### Acesso {#access-1}

```verum
m.get(key) -> Maybe<V>
m.get_mut(&key) -> Maybe<&mut V>
m.get_key_value(&key) -> Maybe<(&K, &V)>
m.contains_key(key) -> Bool
m[key]                               // entra em pânico se ausente
```

`get` recebe sua chave por valor e retorna `V` dentro de `Maybe`; ele não
retorna uma referência para a posição de valor do mapa. Isso não é uma promessa de
cópia profunda: valores contendo referências ainda podem criar aliases para outros objetos.
`get_mut` empresta a chave e, quando presente, retorna uma referência mutável
para o valor armazenado. Substituir `*value` por meio dessa referência atualiza
o mapa original.

Mantenha o mapa vivo e encerre o empréstimo retornado antes de inserir,
remover ou limpar entradas, reservar capacidade, encolher ou, de outra forma,
reconstruir sua tabela. Essas operações podem remover ou realocar posições.
Alterar o valor armazenado por meio de `&mut V` não permite uma mudança
concorrente na estrutura do mapa. Esse é um requisito de validade; não é
uma garantia de que todo uso de referência obsoleta seja detectado.

### Mutação {#mutation-1}

```verum
m.insert(key, value) -> Maybe<V>       // retorna o valor antigo, se houver
m.remove(key) -> Maybe<V>
m.remove_entry(key) -> Maybe<(K, V)>
m.clear()
m.retain(|k, v| pred(k, v))
m.extend(iter)                         // iter produz (K, V)
```

Com `m.insert_if_absent(key, value)`, uma chave ausente retorna `Result.Ok` com uma referência mutável para o valor recém-armazenado. Uma chave duplicada preserva a chave e o valor armazenados. Nesse caso, `Result.Err` retorna o valor fornecido ao chamador. Encerre o empréstimo mutável antes de remover entradas ou reservar capacidade.

### Suporte a Map {#map-support}

Verificações focadas no interpretador cobrem chaves presentes e ausentes, substituição escalar
por meio de `get_mut` e mutação dentro de valores variantes aninhados. Uma chamada `get`
subsequente observa a entrada alterada. Isso não estabelece suporte completo a `Map`.

Os métodos de origem e a representação em tempo de execução não compartilham um mesmo
layout de entrada: o código-fonte usa slots contendo chave, valor, hash e distância de
sondagem, enquanto o interpretador armazena pares chave/valor.

A API Entry e outros métodos que acessam o layout de origem, incluindo
`get_key_value` e `remove_entry`, permanecem incompletos. As falhas não se
restringem a mapas vazios. Um `get` bem-sucedido não garante que esses
métodos consigam ler a mesma tabela corretamente. Auxiliares de iterador e cópia de mapas
também têm limitações separadas listadas em [defeitos em aberto](#open-defects-in-collections).

Use `get` ou `get_or` seguido de `insert` para código de inserção ou atualização;
o [cookbook](../cookbook/collections.md#the-entry-api) mostra esse padrão.
Esses resultados do interpretador não estabelecem suporte nativo AOT, suporte
geral à API Entry ou aplicação de todas as regras de invalidação de empréstimo.

### API Entry — inserção ou atualização sem busca dupla {#entry-api-insert-or-update-without-double-lookup}

```verum
type MapEntry<K: Hash + Eq, V> is
    | Occupied(OccupiedEntry<K, V>)
    | Vacant(VacantEntry<K, V>);

m.entry(key) -> MapEntry<K, V>

entry.or_insert(default) -> &mut V
entry.or_insert_with(|| compute()) -> &mut V
entry.or_insert_with_key(|k| compute(k)) -> &mut V
entry.or_default() -> &mut V           // V: Default
entry.and_modify(|v| mutate(v)) -> MapEntry<K, V>
entry.key() -> &K

// Apenas em Occupied:
occ.get() / occ.get_mut() / occ.into_mut()
occ.insert(value) -> V             // retorna o antigo
occ.remove() -> V
occ.remove_entry() -> (K, V)
```

### Iteração {#iteration-1}

| Método | Iterador | Item |
|---|---|---|
| `iter()` | `MapIter<K, V>` | `(&K, &V)` |
| `iter_mut()` | `MapIterMut<K, V>` | `(&K, &mut V)` |
| `into_iter()` | `MapIntoIter<K, V>` | `(K, V)`; consome o mapa |
| `keys()` | `MapKeys<K, V>` | `&K` |
| `values()` | `MapValues<K, V>` | `&V` |
| `values_mut()` | `MapValuesMut<K, V>` | `&mut V` |
| `drain()` | `MapDrain<K, V>` | `(K, V)`; consome entradas |

Cada chamada a `next()` em um `drain` de mapa move uma chave e um valor ocupados para o chamador. Descartar o `drain` antecipadamente descarta as entradas restantes. O mapa vazio mantém sua capacidade para inserções posteriores.

`keys()` e `values()` retornam iteradores. Chame `next()` para avançá-los;
o esgotamento retorna `Maybe.None`. `keys_list()` e `values_list()` coletam
valores próprios em listas e exigem `Clone` para o tipo de item correspondente.
Para um iterador de chaves ou valores, `len()` conta as entradas ainda disponíveis.
Uma chamada bem-sucedida a `next()` reduz essa contagem em um. Um iterador sobre um mapa
vazio tem comprimento zero.
Essas operações têm cobertura no interpretador para mapas populados e vazios.

O interpretador lê ambos os campos no local e calcula 76 neste exemplo.
No macOS, o programa nativo termina com uma falha de segmentação.

```verum
fn main() {
    let mut scores: Map<Int, Int> = Map.new();
    scores.insert(3, 7);
    scores.insert(5, 11);

    let mut entries = scores.iter();
    let mut total = 0;
    while let Maybe.Some((key, score)) = entries.next() {
        total += *key * *score;
    }
    assert(total == 76);
}
```

**A ordem de iteração é NÃO ESPECIFICADA.** `Map` usa endereçamento aberto com
lápides (tombstones) e `resize` move entradas, portanto a ordem é função dos
hashes e do histórico de inserção — por exemplo, inserir
`zebra, apple, mango, kiwi` e iterar as chaves pode produzir
`mango kiwi apple zebra`. Nada em `core/collections/map.vr` promete
o contrário, e a implementação de `Hash` abaixo é deliberadamente independente de ordem
pelo mesmo motivo. Ordene as chaves quando precisar de uma ordem e nunca
compare a iteração de um `Map` contra um literal em um teste.

A iteração compartilhada mantém a posse no mapa. Chaves e valores afins podem ser
inspecionados por meio das referências retornadas, inclusive quando várias chaves compartilham um
hash. `into_iter()` transfere a posse de cada chave e valor para o chamador.

`iter_mut()` empresta o mapa exclusivamente e produz uma chave compartilhada e um valor
mutável. Uma escrita por meio do valor retornado altera a entrada vista por `get()`.
`values_mut()` produz apenas o valor mutável. Mantenha o mapa vivo até que seu
iterador e suas entradas emprestadas tenham terminado. `drain()` remove entradas
e produz pares próprios.

```verum
let mut scores: Map<Int, Int> = Map.new();
scores.insert(3, 37);
scores.insert(5, 41);
for value in scores.values_mut() { *value = *value * 10; }
for (key, value) in scores.iter_mut() { *value = *value + *key; }
assert(scores.get(3) is Maybe.Some(373));
assert(scores.get(5) is Maybe.Some(415));
```

### Esboços da API Entry {#entry-api-sketches}

Estes esboços de referência descrevem a API Entry declarada e mantêm a
[limitação do interpretador](#map-support) acima.

```verum
// contar palavras
let mut freq: Map<Text, Int> = Map.new();
for w in text.split_whitespace() {
    *freq.entry(w.to_string()).or_insert(0) += 1;
}

// agrupar por chave
let mut groups: Map<Int, List<User>> = Map.new();
for u in users {
    groups.entry(u.dept).or_insert_with(List.new).push(u);
}

// inserir ou atualizar
match map.entry(key) {
    MapEntry.Occupied(mut e) => *e.get_mut() += 1,
    MapEntry.Vacant(e) => { e.insert(1); }
}
```

### Armadilha — mutação durante a iteração {#pitfall-mutating-while-iterating}

Não insira, remova, limpe ou redimensione o mapa enquanto seu iterador estiver em
uso. Colete as alterações e aplique-as após a iteração, ou use `retain`.

---

## `Set<T>` — conjunto hash {#set-hash-set}

`T: Hash + Eq`.

### Construção {#construction-2}

| Construtor | Resultado |
|---|---|
| `Set.new()` | Um conjunto vazio |
| `Set.with_capacity(cap)` | Um conjunto vazio com espaço para pelo menos `cap` elementos |
| `Set.from(values)` | Um conjunto contendo os valores distintos do array |

### Tamanho e acesso {#size-access}

```verum
s.len()  s.is_empty()  s.capacity()
s.contains(v) -> Bool
s.get(&v) -> Maybe<&T>         // retorna o valor armazenado
```

`s.iter()` empresta o conjunto e tem tipo de item `&T`. Tanto `s.into_iter()`
quanto `s.drain()` produzem elementos próprios. Inserir uma duplicata retorna `false`
e preserva a chave armazenada. Clonar um conjunto cujos elementos implementam `Clone`
produz um conjunto independente. No macOS, programas nativos que criam e
copiam um `Set<Text>` ou armazenam chaves com um destrutor personalizado podem terminar
durante a execução.

Um `drain` de conjunto pula chaves removidas. Após o esgotamento, chamadas posteriores a `next()` retornam `Maybe.None`.

`find(predicate)` retorna `Maybe.Some` com a primeira chave correspondente na ordem de travessia, ou `Maybe.None` quando o predicado não corresponde a nenhuma chave. A referência retornada empresta a chave armazenada do conjunto.

### Mutação {#mutation-2}

```verum
s.insert(value) -> Bool        // true se era novo
s.remove(value) -> Bool
s.take(value) -> Maybe<T>     // remove + retorna o valor armazenado
s.replace(value) -> Maybe<T>   // substitui se presente
s.clear()
s.retain(|v| pred(v))
```

`replace(value)` insere uma chave ausente e retorna `Maybe.None`. Para uma chave igual, o conjunto armazena a chave recebida e retorna a chave anterior em `Maybe.Some`.
`into_list()` consome o conjunto e retorna suas chaves em ordem não especificada. A lista mantém a posse de cada chave armazenada.
Ambas as operações aceitam chaves afins que implementam `Hash` e `Eq`.

### Álgebra de conjuntos {#set-algebra}

```verum
a.union(&b)                 // Set<T>   — um NOVO conjunto, não um iterador
a.intersection(&b)          // Set<T>
a.difference(&b)            // Set<T>
a.symmetric_difference(&b)  // Set<T>

a.is_disjoint(&b)   a.is_subset(&b)   a.is_superset(&b)   // Bool
```

**Todos os quatro retornam um `Set<T>` diretamente**, construído de forma ansiosa — `union` clona
`self` e insere os elementos do outro lado. Eles não são visualizações preguiçosas,
não há nada para `.collect()`, e `Set<T>` não tem `.copied()`. Cada um
portanto exige `T: Clone`.

`a.extend_from_set(&b)` adiciona chaves e preserva o representante em `a` quando os conjuntos contêm chaves iguais. `a.remove_from_set(&b)` remove suas chaves em comum. `a.symmetric_difference_update(&b)` remove chaves em comum e adiciona chaves encontradas apenas em `b`. Cada atualização empresta o conjunto de origem pela duração da chamada.

A interseção no local `a.retain_from_set(&b)` remove toda chave de `a` que não tenha chave igual em `b`. Cada chave sobrevivente mantém seu valor original no conjunto receptor. Essa operação também aceita chaves afins.

### Exemplo {#example-1}

```verum
let a: Set<Int> = Set.from([1, 2, 3, 4]);
let b: Set<Int> = Set.from([3, 4, 5, 6]);

let union: Set<Int>      = a.union(&b);                 // {1,2,3,4,5,6}
let intersect: Set<Int>  = a.intersection(&b);          // {3,4}
let diff: Set<Int>       = a.difference(&b);            // {1,2}
```

### Implementações de protocolos {#protocol-implementations}

```verum
implement<T: Hash + Eq + Clone>     Clone        for Set<T>;
implement<T: Hash + Eq>             Default      for Set<T>;
implement<T: Hash + Eq>             PartialEq    for Set<T>;
implement<T: Hash + Eq>             Eq           for Set<T>;
implement<T: Hash + Eq>             Hash         for Set<T>;  // independente de ordem
implement<T: Hash + Eq + Debug>     Debug        for Set<T>;  // {a, b, c}
implement<T: Hash + Eq + Display>   Display      for Set<T>;  // {a, b, c}
implement<T: Hash + Eq>             IntoIterator for Set<T>;
implement<T: Hash + Eq>             FromIterator<T> for Set<T>;
implement<T: Hash + Eq>             Extend<T>    for Set<T>;
implement<T: Hash + Eq>             From<List<T>> for Set<T>;
implement<T: Hash + Eq>             Length       for Set<T>;
// Além de operadores de conjunto em &Set<T>: BitOr (|), BitAnd (&), Sub (-), BitXor (^)
// e no local BitOrAssign, BitAndAssign, SubAssign, BitXorAssign.
```

As implementações de `Eq` e `Hash` são independentes de ordem — dois conjuntos com os
mesmos elementos, mas ordem de inserção diferente, comparam-se iguais e produzem
o mesmo hash. A implementação delega para o
`Map<T, ()>` subjacente, de modo que a semântica de conjunto decorre naturalmente das
invariantes independentes de ordem do mapa.

---

## `Multiset<T>` — multiconjunto hash com multiplicidades {#multiset-hash-bag-with-multiplicities}

`T: Hash + Eq`. Generalização de `Set<T>`: cada elemento carrega
uma **multiplicidade** inteira ≥ 1. Inserir um valor já presente →
a multiplicidade incrementa; remover → decrementa; atingir zero remove
a entrada.

Apoiado por `Map<T, Int>` exatamente da mesma forma que `Set<T>` é apoiado por
`Map<T, ()>` — o mesmo hashing de Robin Hood, as mesmas operações O(1) amortizadas
por elemento.

### Dois tamanhos distintos {#two-distinct-sizes}

Multiconjuntos possuem duas noções naturais de "tamanho", ambas expostas:

| Método | Retorna | Custo |
|---|---|---|
| `distinct_len()` | número de elementos únicos (= \|suporte\|) | O(1) |
| `cardinality()` | soma das multiplicidades (Σ contagens) | O(1) — em cache |

O método obsoleto `len()` **não** é fornecido para forçar a escolha —
`Set.len()` tem uma resposta, `Multiset.len()` teria duas; fazer
o chamador escolher evita erros silenciosos de tamanho incorreto.

### Construção {#construction-3}

| Construtor | Comportamento |
|---|---|
| `Multiset.new()` | Cria um multiconjunto vazio. |
| `Multiset.with_capacity(cap)` | Pré-aloca compartimentos para chaves distintas. |
| `Multiset.try_with_capacity(cap)` | Retorna o multiconjunto ou um `AllocError`. Um estouro de capacidade retém o tamanho solicitado. |
| `Multiset.from(values)` | Recebe um array de chaves e conta cada ocorrência. |
| `Multiset.from_counts(pairs)` | Recebe um array de pares chave e contagem. Contagens positivas são somadas. Contagens zero e negativas não contribuem com nada. |

Ambos os construtores de array assumem a posse de suas chaves. As chaves precisam de `Hash + Eq`. Buscas e remoções por empréstimo também funcionam para chaves sem implementação de `Clone`.

```verum
let mut bag: Multiset<Int> = Multiset.from_counts([(2, 3), (2, 2), (7, 0)]);
assert_eq(bag.cardinality(), 5);
assert_eq(bag.distinct_len(), 1);
assert_eq(bag.remove_n(&2, 2), 3);
```

### Acesso {#access-2}

```verum
m.distinct_len() -> Int        // |suporte|
m.cardinality()  -> Int        // Σ multiplicidades
m.is_empty()                   // cardinality == 0
m.count(&v) -> Int             // multiplicidade de v (0 se ausente)
m.contains(&v) -> Bool         // count(v) > 0
```

### Mutação {#mutation-3}

```verum
m.insert(value)            -> Int      // retorna a nova multiplicidade
m.insert_n(value, n)       -> Int      // incrementa em n; n ≤ 0 não faz nada
m.remove(&value)           -> Int      // decrementa em 1; satura em 0
m.remove_n(&value, n)      -> Int      // decrementa em n; satura
m.remove_all(&value)       -> Int      // remove totalmente; retorna a contagem removida
m.clear()
m.retain(|v, count| pred(v, count))    // mantém `cardinality` consistente
```

Contrapartes falíveis (`try_insert`, `try_insert_n`, `try_reserve`)
retornam `Result<_, AllocError>` em vez de entrar em pânico no crescimento.

### Operações algébricas {#algebraic-operations}

Álgebra padrão de multiconjuntos (Knuth TAOCP §4.6.3) sobre (ℕ, +, max, min):

| Op | Semântica por elemento | Notação |
|---|---|---|
| `union(&other)` | max(count_a, count_b) | A ∪ B |
| `intersection(&other)` | min(count_a, count_b) | A ∩ B |
| `sum(&other)` | count_a + count_b | A ⊎ B (soma disjunta de multiconjuntos) |
| `difference(&other)` | max(0, count_a − count_b) | A − B |

`is_subset / is_superset / is_disjoint` seguem as definições de multiconjunto
(multiplicidade por elemento ≤, ≥, suporte sem elementos em comum, respectivamente).

### Iteração {#iteration-2}

```verum
m.iter()                       // Iterator<(&T, Int)>           — distinto + multiplicidade
m.distinct_iter()              // Iterator<&T>                  — apenas distinto
m.to_list()       -> List<T>   // expande pela multiplicidade (entradas = cardinality)
m.to_count_list() -> List<(T, Int)>   // (elemento, contagem) sem expansão
```

Ambos os cursores emprestam as chaves armazenadas. Criar outro multiconjunto próprio com os métodos algébricos ou expandir seu conteúdo com `to_list` ou `to_count_list` exige `T: Clone`.

Se um predicado de `retain` lançar uma exceção, as entradas já rejeitadas permanecem removidas. O multiconjunto retém a multiplicidade total correta das chaves sobreviventes.

No macOS, adicionar três ocorrências de uma chave afim já presente duas vezes pode retornar uma multiplicidade incorreta em um executável nativo. O interpretador retorna cinco.

### Estatísticas {#statistics}

```verum
m.mode() -> Maybe<&T>          // elemento com maior multiplicidade (empates quebrados arbitrariamente)
```

### Quando escolher Multiset vs Set {#when-to-choose-multiset-vs-set}

* **Set** — apenas identidade / pertinência; "x está presente?".
* **Multiset** — contagem de frequência; "quantas vezes x ocorreu?". Agregações estatísticas, deduplicação com contagens, semântica de multiconjunto MVCC, estruturas de multiconjunto simplicial, multiconjuntos de sub-holons fractal-holon.

### Implementações de protocolos {#protocol-implementations-1}

```verum
implement<T: Hash + Eq + Clone> Clone     for Multiset<T>;
implement<T: Hash + Eq>         PartialEq for Multiset<T>;
implement<T: Hash + Eq>         Eq        for Multiset<T>;   // todo elemento tem a mesma multiplicidade
implement<T: Hash + Eq + Debug> Debug     for Multiset<T>;   // Multiset {a×2, b×3}
```

A igualdade de multiconjuntos é estrutural — mesmo suporte, mesma multiplicidade
por elemento. Dois multiconjuntos com os mesmos elementos, mas ordens de
inserção diferentes, comparam-se iguais.

---

## `Deque<T>` — fila de duas pontas {#deque-double-ended-queue}

Buffer circular. Inserção/remoção em ambas as extremidades em O(1).

| Construtor | Comportamento |
|---|---|
| `Deque.new()` | Cria um deque vazio. |
| `Deque.with_capacity(cap)` | Pré-aloca espaço para pelo menos `cap` elementos (entra em pânico em caso de falha de alocação). |
| `Deque.try_with_capacity(cap)` | Pré-alocação falível retornando `Maybe<Deque<T>>`. |
| `Deque.from(list)` | Move os elementos de uma `List<T>` própria (`From<List<T>>`). |
| `Deque.from_list(&list)` | Clona os elementos de uma `List<T>` emprestada (`T: Clone`). |
| `Deque.from_iter(iter)` | Constrói um deque consumindo qualquer `Iterator<Item = T>`. |
| `deque(&[1, 2, 3])` | Auxiliar conveniente (reexportado em `core.collections`) que clona a partir de uma fatia (`T: Clone`). |

```verum
q.len()  q.is_empty()  q.capacity()
q.push_front(v)   q.push_back(v)
q.pop_front() -> Maybe<T>
q.pop_back()  -> Maybe<T>
q.front() / q.back() -> Maybe<T>
q.front_mut() / q.back_mut() -> Maybe<&mut T>

q.get(i) / q.get_mut(i)   // 0 = frente
q[i]                      // entra em pânico se fora dos limites
q.iter() / q.iter_mut() / q.into_iter() / q.drain()
q.rotate_left(n)  q.rotate_right(n)
q.clear()  q.retain(|x| pred(x))  q.extend(iter)
```

`Deque<T>` implementa `Drop`, `Clone`, `IntoIterator`, `Default`, `Ord`,
`Hash`, `PartialEq`, `Eq`, `Debug`, `Display`, `FromIterator`, `Extend`,
`Index<Int>`, `IndexMut<Int>`, `From<List<T>>` e `Length`.

Use como FIFO (`push_back` + `pop_front`) ou LIFO (`push_back` + `pop_back`).

Remover um elemento da frente de um `Deque<&Int>` retorna a referência
armazenada. Essa referência pode sobreviver ao deque quando seu referente sobrevive.
Retornar uma referência para um inteiro local que entrou na fila é rejeitado.

`Deque.from_iter(cursor)` consome o cursor e acrescenta cada item na ordem
retornada por `next()`. Um deque pode manter referências que o cursor mantinha para valores
externos. Uma referência para dentro do cursor consumido sobreviveria ao seu armazenamento e é
rejeitada.

`q.split_off(at)` move o sufixo para um novo deque em sua ordem original.
Os primeiros `at` elementos permanecem em `q`. A divisão oferece suporte a elementos afins e
entra em pânico se `at` for negativo ou exceder `q.len()`.

`q.truncate(n)` descarta os elementos excedentes do final e retém a capacidade
alocada. Um comprimento negativo esvazia o deque.

`q.resize(n, &value)` chama `value.clone()` uma vez por elemento adicionado. Encolher
descarta elementos do final. `q.intersperse(&separator)` clona os elementos
para um novo deque e insere um clone do separador entre cada par.
Um clone pode reter uma referência à sua origem, portanto o exemplar emprestado deve
sobreviver a qualquer referência desse tipo no resultado.

`q.fold(seed, step)` visita os elementos da frente para trás. Cada chamada a `step`
recebe o acumulador anterior por valor e empresta o elemento atual.
Um deque vazio retorna a semente (`seed`). Referências carregadas pela semente, emprestadas
de um elemento ou capturadas pelo callback mantêm seus tempos de vida originais.

`q.is_sorted()` compara elementos adjacentes em ordem lógica. A função de comparação
passada para `is_sorted_by` e a função de chave passada para
`is_sorted_by_key` emprestam os elementos originais. Essas operações também funcionam
com elementos afins.

`q.extract_if(predicate)` visita cada elemento da frente para trás. Ela move
elementos correspondentes para uma lista e mantém os demais no deque. Ambos mantêm
sua ordem original. Se o predicado lançar uma exceção, todo elemento permanece em sua
posição original.

`q.dedup()` mantém o primeiro elemento em cada sequência contígua de valores iguais e retorna
o número de removidos. `dedup_by` fornece o teste de igualdade, e `dedup_by_key`
compara as chaves do último elemento retido e do elemento atual.
Se uma função de comparação ou de chave lançar uma exceção, o deque mantém todos os seus elementos
originais em ordem.

---

## `BinaryHeap<T>` / `MinHeap<T>` — fila de prioridade {#binaryheap-minheap-priority-queue}

Max-heap: `BinaryHeap<T>`. Min-heap: `MinHeap<T>`. `T: Ord`.

```verum
let mut heap: BinaryHeap<Int> = BinaryHeap.new();
heap.push(8);
heap.push(5);
assert_eq(heap.push_pop(4), 8);
assert_eq(heap.replace(6).unwrap(), 5);
assert_eq(heap.pop().unwrap(), 6);
assert_eq(heap.pop().unwrap(), 4);
```

```verum
BinaryHeap.new()  BinaryHeap.with_capacity(cap)
BinaryHeap.from_list(list)   // constrói o heap em O(n)

h.len()  h.is_empty()  h.capacity()
h.push(v)       h.pop() -> Maybe<T>
h.peek() -> Maybe<&T>
h.peek_mut() -> Maybe<PeekMut<T>>
h.clear()
h.drain()                 // drenagem não ordenada; HeapDrain
h.drain_sorted()          // produz na ordem do heap; HeapDrainSorted
h.into_sorted_list() -> List<T>   // crescente; `to_list` mantém a ordem do heap
h.iter()                  // não ordenado
```

`push_pop(value)` retorna a entrada quando o heap está vazio ou a entrada tem classificação
pelo menos tão alta quanto seu máximo atual. Caso contrário, retorna o máximo antigo e
mantém a entrada. `replace(value)` sempre mantém a entrada e retorna o máximo
anterior como um `Maybe<T>`. Em um heap não vazio, `PeekMut.replace(value)` consome
a guarda e retorna o máximo antigo diretamente. Todas as três operações transferem
a posse do elemento retornado e aceitam valores afins que implementam `Ord`.

`BinaryHeap.from_list(items)` consome a lista e constrói o heap em sua
alocação existente em tempo linear. `into_sorted_list()` retorna os elementos
em ordem crescente nessa alocação. Essas operações e
`heap.extract_if(predicate)` movem elementos, incluindo valores afins.
A extração restaura a ordem do heap para os elementos retidos. Se o predicado
entrar em pânico, o heap mantém todos os seus elementos.

`BinaryHeap.from_iter(cursor)` coleta os itens e constrói um heap em tempo
linear. `extend` e `try_extend` inserem itens no heap existente. Itens
iguais mantêm sua multiplicidade ao serem removidos com `pop`.

`heap.iter()` visita os elementos na ordem do heap. A primeira chamada a `next()` em um
max-heap não vazio produz uma referência para seu maior elemento. A referência
empresta o heap e pode sobreviver ao cursor local que a produziu.

`heap.top_k(k)` clona os maiores elementos em ordem decrescente.
`heap.bottom_k(k)` clona os menores em ordem crescente. Ambos retornam uma
lista vazia quando `k <= 0` e incluem duplicatas.

```verum
let items: List<Int> = [4, 1, 5, 2, 5, 3];
let mut heap = BinaryHeap.from_list(items);
let high = heap.top_k(3);
assert_eq(high[0], 5);
assert_eq(high[2], 4);
let removed = heap.extract_if(|item: &Int| *item % 2 == 0);
assert_eq(removed.len(), 2);
assert_eq(heap.pop().unwrap(), 5);
```

### Min-heap via encapsulamento {#min-heap-via-wrapping}

Para "mínimo por chave personalizada", encapsule valores em `Reverse<T>`:

```verum
let mut h: BinaryHeap<Reverse<(Int, Text)>> = BinaryHeap.new();
h.push(Reverse.new((3, "three".to_string())));
h.push(Reverse.new((1, "one".to_string())));
let (k, v) = h.pop().unwrap().into_inner();  // (1, "one")
```

### Implementações de protocolos {#protocol-implementations-2}

| restrições | protocolo | tipo | |
|---|---|---|---|
| `implement<T: Ord>` | `IntoIterator` | `BinaryHeap<T>` |  |
| `implement<T: Ord + Eq>` | `PartialEq` / `Eq` | `BinaryHeap<T>` | compara elementos em ordem de prioridade |
| `implement<T: Ord + Clone>` | `Clone` | `BinaryHeap<T>` |  |
| `implement<T: Ord>` | `Default` | `BinaryHeap<T>` |  |
| `implement<T: Ord + Debug>` | `Debug` | `BinaryHeap<T>` |  |
| `implement<T: Ord + Display>` | `Display` | `BinaryHeap<T>` |  |
| `implement<T: Ord + Hash>` | `Hash` | `BinaryHeap<T>` | gera hash dos elementos em ordem crescente |
| `implement<T: Ord>` | `FromIterator` | `BinaryHeap<T>` |  |
| `implement<T: Ord>` | `Extend` | `BinaryHeap<T>` |  |
| `implement<T: Ord>` | `From<List<T>>` | `BinaryHeap<T>` |  |
| `implement<T: Ord>` | `Length` | `BinaryHeap<T>` |  |

A igualdade e o hashing classificam as posições dos elementos e deixam os heaps
intactos. Heaps com os mesmos elementos e multiplicidades comparam-se iguais e
produzem o mesmo hash entre diferentes ordens de inserção.

---

## `BTreeMap<K, V>` / `BTreeSet<T>` — ordenados {#btreemap-btreeset-ordered}

Uma árvore B mantém as chaves na ordem definida por `K: Ord`. Cada nó armazena até onze chaves. Quando um nó enche, a inserção o divide e move a chave mediana e seu valor para o pai.

A inserção e a remoção movem chaves e valores. Uma chave afim precisa de uma implementação de `Ord` e o valor também pode ser afim. Uma chave igual substitui o valor armazenado. `insert` retorna o valor anterior em `Maybe.Some` e preserva a contagem de entradas. Inserir uma nova chave retorna `Maybe.None`. `get(&key)` usa a mesma ordenação e retorna `Maybe.None` quando a chave está ausente.

`get_mut(&key)` retorna uma referência mutável para o valor de uma chave existente. Mutar o valor emprestado atualiza a entrada no local. `remove_entry(&key)` remove a entrada cuja chave compara-se igual ao argumento. O par retornado contém a chave armazenada e seu valor. Ambas as operações retornam `Maybe.None` quando a chave está ausente. `pop_first()` remove a menor entrada e `pop_last()` remove a maior.

`iter_mut()` visita as entradas em ordem de chave. Cada par empresta sua chave compartilhada e seu valor mutável do mesmo nó da árvore. Atualizar o valor fica visível por meio de um `get` posterior, inclusive quando a chave ordena por apenas um de seus campos.

`keys_list()` clona chaves, `values_list()` clona valores e `to_entries()` clona ambos os campos de cada par. Todas as três listas seguem a ordenação das chaves. Um clone pode emprestar um campo da entrada armazenada. A árvore deve permanecer viva enquanto essa referência estiver em uso.

`filter` e `partition` chamam o predicado uma vez por entrada em ordem de chave. A filtragem clona apenas as entradas que passam no predicado. `fold` visita as entradas na mesma ordem. Um valor mapeado pode emprestar um campo da entrada original. Mantenha a árvore viva enquanto usar esse campo.

`into_iter()` consome a árvore e produz suas entradas armazenadas em ordem de chave. Um mapa produz `(K, V)` e um conjunto produz `T`. Descartar o iterador descarta suas entradas restantes. Uma referência armazenada permanece utilizável enquanto seu referente estiver vivo. Use `iter()` para emprestar entradas e manter a árvore para operações posteriores.

`drain()` esvazia o mapa e produz seus pares chave-valor armazenados em ordem de chave. O mapa pode aceitar novas entradas enquanto o iterador `drain` ainda estiver em uso. `into_keys()` e `into_values()` consomem o mapa e retornam as chaves ou valores armazenados na mesma ordem. `destination.append(&mut source)` move as entradas para o destino e esvazia a origem. Para chaves iguais, o destino mantém sua chave armazenada e recebe o valor da origem.

```verum
let mut prices: BTreeMap<Int, Int> = BTreeMap.new();
prices.insert(11, 34);
let previous = prices.insert(11, 73);
let current = prices.get(&11);
```

Aqui `previous` é `Maybe.Some(34)`, `current` é `Maybe.Some(73)` e `prices.len()` é `1`.

### Operações comuns (ambos BTreeMap/BTreeSet) {#common-operations-btreemap-btreeset-both}

| | |
|---|---|
| `.new() / .from_iter(iter)` |  |
| `.len()` |  |
| `.is_empty()` |  |
| `.insert(k, v) / .insert(v)` |  |
| `.remove(&k) -> Maybe<V>` / `BTreeSet.remove(&v) -> Bool` | `BTreeSet.remove` exige `T: Clone` |
| `.get(&k) -> Maybe<V>` / `BTreeSet.get(&v) -> Maybe<&T>` | `BTreeMap` também fornece `.get_mut(&k) -> Maybe<&mut V>` |
| `.contains_key(&k) / .contains(&v)` |  |
| `.iter()` | ordenado em ordem crescente |
| `.keys() / .values() / .values_mut()` | apenas mapa |
| `.into_iter()` | consome a árvore e produz entradas próprias |
| `.drain()` | drena todas as entradas (`K: Clone, V: Clone` no mapa; `T: Clone` no conjunto) |
| `.retain(\|k, v\| pred) / \|v\| pred` | exige `Clone` nas chaves/valores retidos |
| `.clear()` |  |

### Operações ordenadas {#ordered-operations}

```verum
m.first_key_value() -> Maybe<(&K, &V)>    // menor
m.last_key_value()  -> Maybe<(&K, &V)>    // maior
m.pop_first() -> Maybe<(K, V)>            // K: Clone (BTreeSet -> Maybe<T>, T: Clone)
m.pop_last()  -> Maybe<(K, V)>            // K: Clone (BTreeSet -> Maybe<T>, T: Clone)

m.range(lo..hi)                  // iterador no intervalo (referências compartilhadas)
m.iter_mut()  m.values_mut()     // iteração mutável é no mapa inteiro
m.split_off(&key) -> BTreeMap<K,V>   // divide em duas metades (K: Clone, V: Clone)
```

### API Entry {#entry-api}

Mesmo formato da API Entry de `Map` (`or_insert`, `or_insert_with`,
`and_modify`, `or_default`), com `where K: Clone, V: Clone` nos métodos de
mutação de `BTreeEntry`.

### Exemplo — métricas em janela {#example-windowed-metrics}

```verum
let mut by_ts: BTreeMap<Instant, Metric> = BTreeMap.new();
// … popular …

let now = Instant.now();
let last_minute: List<&Metric> = by_ts
    .range((now - 1.mins())..=now)
    .map(|(_, m)| m)
    .collect();

let recent_total: Float = last_minute.iter().map(|m| m.value).sum();
```

### Guia de escolha {#choice-guide}

| Necessidade | Use |
|---|---|
| busca por chave, qualquer ordem | `Map<K,V>` (hash) |
| busca por chave **+** iteração ordenada | `BTreeMap<K,V>` |
| pertinência em conjunto, qualquer ordem | `Set<T>` |
| pertinência em conjunto **+** iteração ordenada / consultas por intervalo | `BTreeSet<T>` |
| fila FIFO/LIFO | `Deque<T>` |
| fila de prioridade | `BinaryHeap<T>` (ou encapsule em `Reverse` para min-heap) |
| "apenas uma lista" | `List<T>` |

---

## Utilitários de fatia (`slice.vr`) {#slice-utilities-slice-vr}

> **Status: partial**.
> `&[T]` é o tipo em nível de código-fonte para uma visualização emprestada de uma sequência
> contígua de `T`, mas no runtime VBC receptores de fatia compartilham o tipo de runtime
> `List`, portanto métodos declarados em `implement<T> [T] { ... }` que não
> estão também presentes em `List<T>` são despachados por meio de `CallM` e podem falhar com
> `method 'List.<name>' not found`. A superfície funcional — métodos
> com uma implementação paralela em `List<T>` — tem testes de conformidade
> sob `--interp`:
>
> | Método | Conformidade |
> |---|---|
> | `len`, `is_empty`, `first`, `last`, `get` | suportado |
> | `slice(a,b)`, `slice_from`, `slice_to`, `split_at` | suportado |
> | `min`, `max`, `contains` | suportado |
> | `iter()` → `SliceIter.next()` | suportado |
>
> Métodos exclusivos de fatia — `eq_slice`, `cmp_slice`, `to_list`,
> `binary_search`, `partition_point`, `position` / `rposition`,
> `is_sorted`, `starts_with` / `ends_with` — permanecem limitados porque `&[T]`
> compartilha o tipo de despacho em tempo de execução `List` nesses locais de chamada.

`&[T]` é o tipo compartilhado para "visualização emprestada de uma sequência contígua de
`T`". O `.iter()` e a indexação de todas as coleções produzem fatias onde fizer
sentido.

```verum
s.len()  s.is_empty()
s.first() / s.last() / s.split_first() / s.split_last()
s.iter() / s.iter_mut()
s.chunks(n) / s.chunks_exact(n)
s.windows(n)                     // deslizante, tamanho n, Windows<T>
s.split_at(i) -> (&[T], &[T])
s.split(|x| pred(x))             // iterador de subfatias
s.partition_point(|x| pred(x))
s.binary_search(&v)              // T: Ord
s.contains(&v) -> Bool           // T: Eq
s.starts_with(prefix) / s.ends_with(suffix)     // prefix/suffix: &[T]
s.as_ptr() -> &unsafe T          // ponte insegura (sem as_mut_ptr em [T])
```

`List<T>.as_slice()` e `List<T>.as_mut_slice()` fornecem `&[T]` /
`&mut [T]` para interoperabilidade com funções que aceitam fatias.

### Trocando elementos entre partições {#exchanging-elements-across-a-split}

Para uma fatia mutável, `split_at_mut(middle)` retorna a parte antes de `middle`
e a parte que começa ali. As duas partes emprestam o mesmo proprietário. Um elemento
de cada parte pode ser passado para `swap` na mesma chamada. Dividir em zero
deixa a primeira parte vazia. Dividir no comprimento deixa a segunda vazia.

```verum
mount core.base.memory.{swap as exchange};
mount core.collections.slice;

fn exchange_elements(values: &mut [Int], middle: Int, left_index: Int, right_index: Int) {
    let (left, right) = values.split_at_mut(middle);
    exchange(&mut left[left_index], &mut right[right_index]);
}
```

Uma fatia também possui um método `swap(a, b)`. Ambos os índices são relativos a essa
fatia. Índices iguais deixam o elemento no lugar, e qualquer índice fora da
fatia aciona uma asserção de limites.

### Busca e ordenação de fatias emprestadas {#searching-and-ordering-borrowed-slices}

`binary_search_by_key` recebe uma consulta emprestada e uma função que extrai
uma chave ordenada de cada elemento. A fatia já deve estar ordenada por essa
chave. Um acerto retorna `Result.Ok(index)` em um elemento correspondente. Uma falha
retorna `Result.Err(index)` na posição de inserção, incluindo qualquer extremidade.

`sort_by` e `sort_by_key` preservam a ordem original de elementos iguais.
Eles comparam elementos emprestados e os movem trocando-os, de modo que elementos
e chaves afins podem participar. Seu armazenamento temporário é proporcional ao
comprimento da fatia e armazena posições inteiras.

```verum
mount core.collections.slice.*;

fn decade(element: &Int) -> Int { *element / 10 }

fn main() -> Int {
    let mut rows: List<Int> = [31, 9, 30, 51];
    rows.as_mut_slice().sort_by_key(decade);
    let values = rows.as_slice();
    let target = 3;
    match values.binary_search_by_key(&target, decade) {
        Result.Ok(index) => {
            if (index == 1 || index == 2) && values[1] == 31 && values[2] == 30 {
                0
            } else { 1 }
        },
        Result.Err(_) => 1,
    }
}
```

`fill` empresta seu doador e o clona em cada elemento. Um inteiro como
`fill(42)` é emprestado automaticamente. `copy_from` e `copy_from_slice`
exigem comprimentos de fatia iguais e elementos `Copy`.

`rows.as_slice().chunks(2)` empresta de `rows`. Com `[11, 13, 17]`,
chamadas sucessivas a `next()` produzem `[11, 13]`, depois `[17]`, depois `Maybe.None`.
Você ainda pode ler o primeiro bloco após obter o segundo enquanto `rows`
permanecer vivo. O interpretador também retorna o primeiro bloco exato, janela
deslizante ou parte delimitada por predicado.
No macOS, a compilação nativa também pode rejeitar o alvo de método de fatia para
`binary_search_by_key` ou a chamada do comparador em `sort_by`.


---

## Resumo de implementação {#implementation-summary}

| Coleção | Implementação padrão | Notas |
|---|---|---|
| `List<T>` | buffer contíguo expansível, fator = 2 | substituível via `@repr(contiguous, growth = N)` |
| `Map<K,V>` | sondagem de Robin Hood no código-fonte; armazenamento separado no interpretador | Veja [Suporte a Map](#map-support); o código-fonte e o interpretador usam representações de entrada distintas. |
| `Set<T>` | `Map<T, ()>` de Robin Hood | wrapper fino sobre `Map<T, ()>`; herda `Eq` e `Hash` independentes de ordem |
| `Multiset<T>` | `Map<T, Int>` de Robin Hood | armazena `cardinality()` total em cache e contagem de distintos `distinct_len()` |
| `BTreeMap<K,V>` | árvore B de grau mínimo 6 | até onze chaves por nó |
| `BTreeSet<T>` | `BTreeMap<T, ()>` | ordenado por `T: Ord` |
| `BinaryHeap<T>` | heap binário apoiado em array | layout binário |
| `Deque<T>` | buffer circular | rotação é apenas atualização de ponteiro |

## Comparação de complexidade {#complexity-comparison}

| Coleção | Busca / Acesso | Inserção | Remoção | Empilhar / Desempilhar nas pontas | Iteração ordenada |
|---|---|---|---|---|---|
| `List<T>` | `O(1)` por índice; busca `O(n)` | `O(1)`* no fim, `O(n)` no meio | `O(1)` no fim / `swap_remove`, `O(n)` ordenada | `O(1)`* no fim, `O(n)` na frente | Ordem de índice |
| `Deque<T>` | `O(1)` por índice | `O(1)`* na frente/fim, `O(n)` no meio | `O(1)` na frente/fim, `O(n)` no meio | `O(1)`* em ambas as pontas | Ordem de inserção / fila |
| `Map<K, V>` | `O(1)` méd. | `O(1)`* méd. | `O(1)` méd. | — | Não especificada |
| `Set<T>` | `O(1)` méd. | `O(1)`* méd. | `O(1)` méd. | — | Não especificada |
| `Multiset<T>` | `O(1)` méd. | `O(1)`* méd. | `O(1)` méd. | — | Não especificada |
| `BTreeMap<K, V>` / `BTreeSet<T>` | `O(log n)` | `O(log n)` | `O(log n)` | `O(log n)` mín./máx. (`pop_first`/`pop_last`) | Ordem crescente de `Ord` |
| `BinaryHeap<T>` / `MinHeap<T>` | `O(1)` espiar máx./mín. | `O(log n)` | `O(log n)` remover máx./mín. | `O(log n)` | Via `drain_sorted` / `into_sorted_list` (`O(n log n)`) |
| `LruCache<K, V>` | `O(1)` méd. | `O(1)` méd. | `O(1)` méd. | `O(1)` remoção LRU | Ordem de recência |
| `Trie<V>` | `O(\|chave\|)` bytes | `O(\|chave\|)` bytes | `O(\|chave\|)` bytes | — | Travessia por prefixo |
| `UnionFindInt` / `UnionFind<T>` | `O(α(n))`* (`find`), `O(log n)` (`representative`) | `O(1)` | — | — | — |
| `AliasSampler` | `O(1)` por sorteio ponderado | `O(n)` construção (`from_weights`) | — | — | — |

*\* Complexidade amortizada entre redimensionamentos ou etapas de compressão de caminho.*

---

## Caches {#caches}

### `LruCache<K, V>` {#lrucache}

Inserir uma chave igual substitui seu valor e retorna o valor anterior.
`get(&mut self, key: &K) -> Maybe<V>` move a entrada correspondente para a
posição usada mais recentemente e retorna uma cópia própria (exigindo `V: Clone`).
`get_mut(&mut self, @noescape key: &K) -> Maybe<&mut V>` da mesma forma marca
uma chave presente como usada mais recentemente e atualiza `hits()` / `misses()`,
mas toma emprestado o valor armazenado de forma mutável no local sem exigir
`V: Clone` — adequado para atualizações no local ou valores com estado que não
implementam `Clone` (o limite `@noescape` na chave mantém o `&mut V` retornado
vinculado exclusivamente a `&mut self`; encerre o empréstimo antes de mutar o
cache via `insert`, `remove` ou `clear`).
`peek` deixa a posição da entrada inalterada e retorna uma cópia própria
(`V: Clone`). As chaves exigem `Hash + Eq`. `remove` transfere o valor armazenado
para o chamador, incluindo valores afins.

```verum
mount core.collections.lru.LruCache;

fn main() -> Int {
    let mut cache: LruCache<Int, Int> = LruCache.new(2);
    cache.insert(10, 100);
    cache.insert(20, 200);
    if let Maybe.Some(slot) = cache.get_mut(&10) {
        *slot += 5;
    }
    let value = cache.get(&10).unwrap_or(-1);
    cache.insert(30, 300);
    if value == 105 && !cache.contains(&20) && cache.stats().evicted() == 1_u64 {
        0
    } else { 1 }
}
```

`stats()` fornece os contadores somente leitura `size()`, `hits()`, `misses()` e
`evicted()`. Ambos os caches limitam capacidades menores que um a um
e preservam seus contadores entre chamadas a `clear()`.

### `TtlCache<K, V>` {#ttlcache}

`TtlCacheConfig.new(capacity, default_ttl)` define a capacidade e o
tempo de vida padrão. `insert_with_ttl` define o tempo de vida de uma entrada individual.
`get` verifica o prazo monotônico e retorna uma referência para o valor
armazenado enquanto a entrada estiver ativa. Vincule a consulta antes de manter um
`Maybe<&V>` tipado explicitamente e termine de usar a referência antes de mutar o cache.

```verum
mount core.collections.ttl_cache.{TtlCache, TtlCacheConfig};
mount core.time.duration.Duration;

fn main() -> Int {
    let config = TtlCacheConfig.new(2, Duration.from_secs(300));
    let mut cache: TtlCache<Int, Int> = TtlCache.new(config);
    cache.insert(10, 100);
    cache.insert_with_ttl(20, 200, Duration.zero());
    let removed = cache.purge_expired();
    let query = 10;
    let found = match cache.get(&query) {
        Maybe.Some(value) => *value,
        Maybe.None => -1,
    };
    if removed == 1 && found == 100 { 0 } else { 1 }
}
```

`purge_expired()` retorna o número de entradas removidas. Uma busca ou
expurgo que remove uma entrada expirada incrementa `expired()`. A remoção por
capacidade incrementa `evicted()`. As demais estatísticas usam os mesmos
acessores que `LruCache`.

Em compilações nativas no macOS, o primeiro `insert(5, 19)` é concluído em ambos os
caches e o LRU relata tamanho um. O `get(&5)` subsequente pode
produzir um resultado incorreto em qualquer um dos caches. O interpretador recupera 19
de ambos.

---

## Esboços probabilísticos {#probabilistic-sketches}

O trio Bloom / HLL / Count-Min — respostas com memória limitada para
"X está lá?", "quantos distintos?", "com que frequência?". Cada esboço usa
hashing com chave HMAC-SHA256 semeado com chaves CSPRNG por filtro via
`core.random.secure.fill_secure`, de modo que entradas adversariais não consigam distorcer além do
limite teórico de erro.

### `BloomFilter` {#bloomfilter}

```verum
let mut bf = BloomFilter.with_target(
    100_000,   // itens esperados
    1000,      // taxa de FP alvo × 1.000.000 (0,1%)
);

bf.insert(key);
if bf.contains(key) { ... }
let was_present = bf.check_and_set(key);   // verificação e definição atômicas
bf.clear();                                 // nova chave HMAC gerada
```

Hashing duplo de Kirsch-Mitzenmacher: uma chamada HMAC → duas metades de 64 bits →
k deslocamentos de sondagem via `h1 + i × h2 mod m`. Operação típica:
~150 ns de ponta a ponta.

### `HyperLogLog` {#hyperloglog}

```verum
let mut hll = HyperLogLog.new(DEFAULT_PRECISION);   // p=14 ≈ 12 KiB, 0,81% de erro
hll.add(b"user:alice");
hll.add(b"user:bob");
let approx_distinct: UInt64 = hll.estimate();

// Esboços mescláveis entre processos compartilham uma chave de 32 bytes.
let merged = HyperLogLog.new_with_key(p, shared_key);
merged.merge(&other)?;
```

Flajolet et al. 2007 com correção por contagem linear em intervalos pequenos.
A precisão `p ∈ [MIN_PRECISION, MAX_PRECISION]` (`4..=16`) controla
memória e exatidão; `DEFAULT_PRECISION` (`14`) corresponde ao padrão
`PFCOUNT` do Redis.

### `CountMinSketch` {#countminsketch}

```verum
let mut cms = CountMinSketch.with_target(0.001, 0.001);
// erro ≤ 0,1% (ε) com 99,9% de confiança (1 - δ) — 76 KiB.

cms.add(b"user:alice");
cms.add_n(b"bulk-import", 500);
let upper_bound = cms.estimate(b"user:alice");   // pode superestimar, mas nunca subestimar
```

Cormode & Muthukrishnan 2005. Largura w = ⌈e / ε⌉, profundidade d =
⌈ln(1/δ)⌉. Células `UInt32` saturantes — sem wraparound mesmo em itens
frequentes após 4 bilhões de observações.

### `Reservoir<T>` {#reservoir}

`Reservoir.new(k)` limita a capacidade a pelo menos um. `offer(item)` retém
os primeiros `capacity()` itens. Uma vez cheio, sorteia uma posição não enviesada a partir da
fonte aleatória do sistema operacional. Quando a posição está abaixo da capacidade, o novo
item substitui aquela posição. O valor retornado indica se esta oferta reteve
o item. Após observar `n` itens, cada um tem probabilidade de retenção
`min(1, capacity / n)`.

```verum
mount core.collections.reservoir.Reservoir;

fn main() -> Int {
    let mut sample: Reservoir<Int> = Reservoir.new(1);
    if !sample.offer(17) { return 1; }
    let retained = sample.offer(33);
    let rows = sample.take();
    if (retained && rows[0] == 33) || (!retained && rows[0] == 17) { 0 } else { 1 }
}
```

`len()` conta as amostras retidas e `seen()` conta as chamadas aceitas a
`offer`, incluindo chamadas que descartaram suas entradas. O contador suporta
todo o intervalo de `UInt64`. Oferecer mais um item após `UInt64.MAX` observações
entra em pânico antes que a amostra mude.

`reset()` descarta os elementos retidos, preserva a capacidade e zera a
contagem. `take()` consome o reservatório e transfere suas amostras, incluindo
registros afins, para uma `List<T>` própria. Os elementos da amostra não precisam de `Clone`.

---

## `ConsistentHashRing` {#consistenthashring}

```verum
let mut ring = ConsistentHashRing.new();    // 160 nós virtuais por padrão (Ketama)
ring.add_node(Text.from("cache-a"));
ring.add_node(Text.from("cache-b"));
ring.add_node(Text.from("cache-c"));

let primary: Maybe<Text> = ring.node_for_key(b"session:42");
let replicas: List<Text> = ring.nodes_for_key(b"key", 3);
```

Derivação de posições compatível com Ketama — as posições dos nós virtuais
são `sha256(node_name + "-" + decimal(vnode_idx))[..8]` como `UInt64`
little-endian. Compatível em formato de rede com Ketama do memcached, Redis ring_hash e
balanceador de carga `ring_hash` do Envoy.

Adicionar/remover um nó move apenas `key_count / node_count`
entradas (a propriedade de hashing consistente). `nodes_for_key(key, N)`
retorna N nós distintos em ordem de preferência — o primário primeiro e
depois as réplicas.

---

## `AliasSampler` — amostragem ponderada em O(1) (`core.collections.alias_sampler`) {#aliassampler-o-1-weighted-sampling-core-collections-aliassampler}

O método de alias de Walker (construído pelo algoritmo de duas filas em `O(n)` de Vose) sorteia índices discretos a partir de pesos finitos não negativos arbitrários em tempo `O(1)` por sorteio usando entropia CSPRNG (`random_u64` com amostragem por rejeição para eliminar viés de módulo). Importe explicitamente de `core.collections.alias_sampler` (não reexportado em `core.collections`).

```verum
public type AliasError is
    | EmptyWeights
    | NonFiniteWeight(Int)
    | NegativeWeight(Int);

public type AliasSampler is { /* tabelas de probabilidade + alias */ };

implement AliasSampler {
    public fn from_weights(weights: &[Float]) -> Result<AliasSampler, AliasError>;
    public fn sample(&self) -> Int;                           // índice em 0..self.len()
    public fn sample_from<T: Clone>(&self, items: &[T]) -> T; // clone do item sorteado
    public fn len(&self) -> Int;
}
```

`AliasError` implementa `Display`, `Debug`, `PartialEq` e `Eq`. Os pesos não precisam estar normalizados; um peso zero nunca é sorteado, enquanto uma fatia vazia ou um vetor com todos os pesos zero retorna `AliasError.EmptyWeights`.

```verum
mount core.collections.alias_sampler.{AliasSampler, AliasError};

fn pick_backend() -> Result<Text, AliasError> {
    let weights: [Float; 3] = [1.0, 3.0, 6.0];
    let sampler = AliasSampler.from_weights(&weights[..])?;
    let backends: [Text; 3] = ["canary".clone(), "eu-west".clone(), "us-east".clone()];
    Result.Ok(sampler.sample_from(&backends[..]))
}
```

:::note{title="Status atual de conformidade"}
`core.collections.alias_sampler` carrega o status **partial** no inventário de conformidade: suas suítes unitárias, de propriedades, de integração e de regressão passam no interpretador (variantes de `AliasError` e metadados do amostrador), enquanto a paridade AOT nativa mais ampla permanece acompanhada separadamente.
:::

---

## `UnionFindInt` e `UnionFind<T>` — Estrutura de Conjuntos Disjuntos {#unionfindint-and-unionfind-disjoint-set-union}

Use uma floresta de conjuntos disjuntos para rastrear componentes à medida que arestas chegam. Uma união bem-sucedida mescla dois componentes. Repetir a união retorna `false`. Consultas podem determinar pertinência, tamanho do componente ou o representante compartilhado por todos os membros.

### Chaves inteiras densas {#dense-integer-keys}

`UnionFindInt.new(n)` cria um componente para cada inteiro em `0..n`. Um empréstimo compartilhado pode inspecionar a floresta com `representative`. Com um empréstimo exclusivo, `find` também comprime o caminho, tornando consultas subsequentes mais baratas.

```verum
mount core.collections.union_find.UnionFindInt;

fn connected(forest: &UnionFindInt, left: Int, right: Int) -> Bool {
    forest.representative(left) == forest.representative(right)
}

fn main() -> Int {
    let mut forest = UnionFindInt.new(4);
    assert(forest.union(0, 1));
    assert(forest.union(2, 3));
    assert(!connected(&forest, 0, 3));
    assert(forest.union(1, 2));
    assert(connected(&forest, 0, 3));
    assert(forest.component_size(3) == 4);
    forest.clear();
    assert(forest.component_count() == 4);
    0
}
```

### Chaves genéricas {#generic-keys}

`UnionFind<T>` aceita chaves que implementam `Hash` e `Eq`. Ela armazena cada chave distinta uma vez e resolve colisões de hash usando igualdade. Uma floresta inteira densa rastreia os componentes. Apenas `find`, que retorna uma chave própria, exige `T: Clone`.

```verum
mount core.collections.union_find.UnionFind;

fn main() -> Int {
    let mut forest: UnionFind<Int> = UnionFind.new();
    forest.make(41);
    forest.make(41);
    assert(forest.len() == 1);
    assert(forest.union(41, 93));
    assert(forest.same_set(&41, &93));
    assert(forest.component_count() == 1);
    assert(forest.find(&41) == forest.find(&93));
    assert(forest.component_size(&500) == 1);
    assert(forest.len() == 2);
    0
}
```

`make` registra uma chave e `union` registra ambas as extremidades. Consultas tratam uma chave não registrada como seu próprio singleton e mantêm inalterada a contagem de chaves registradas. O representante pode mudar após uma união. Use `same_set` para testar pertinência.

### Custos das operações {#operation-costs}

| Operação | Floresta densa |
| --- | --- |
| `representative` por meio de empréstimo compartilhado | `O(log n)` no pior caso por união por posto |
| `find`, `union`, `same_set`, `component_size` | `O(α(n))` amortizado com compressão de caminho |
| `len`, `component_count` | `O(1)` |
| `clear` em `UnionFindInt` | `O(n)` |

Operações genéricas também calculam o hash de cada chave consultada e comparam chaves que compartilham seu hash. Quando todas as chaves têm o mesmo hash, uma busca pode examinar todas as chaves registradas.

---

## Defeitos em aberto em coleções {#open-defects-in-collections}

Os controles registrados de mapas populados identificam três famílias de falhas.
Esses resultados se aplicam à superfície testada no interpretador; eles não
estabelecem cobertura nativa completa.

| Defeito | Onde aparece | Evidência |
|---|---|---|
| O acesso ao layout de origem pode falhar: `entry`, `get_key_value`, `get_or_default`, `remove_entry`, `into_keys`, `into_values`, `invert` | inclui mapas populados; método e caminho importam | falhas de acesso a campo; veja [Suporte a Map](#map-support) |
| `clone` e `partition` podem causar armadilha (trap) | copiar e particionar um mapa | uma desreferência nula em `Map.clone` e `Map.partition` |
| `extend` não consegue encontrar `next` em seu receptor de forma alguma | mesclar um mapa em outro | o mapa chega onde um iterador era esperado |

`entry` também possui um controle de mapa populado com falha. Um mapa vazio não é
explicação suficiente para a falha.

Operações básicas de busca e atualização têm cobertura no interpretador. Isso não
estabelece corretude para todas as operações de entrada, auxiliares de iterador,
mudanças de capacidade ou caminhos de execução nativa; consulte [Suporte a Map](#map-support).

Iteradores de chave e valor, incluindo `keys_list()` e `values_list()`,
têm cobertura de execução no interpretador. A cópia de mapas continua sendo uma
limitação separada: `Data.merge` em `core.base.data` chama `Map.clone` e pode
encontrar sua falha.

### Contornos {#workarounds}

`to_entries()` responde, portanto uma busca que produz pares é um filtro sobre ele.
Para código no formato de `entry`, use `get` seguido de `insert` quando uma busca
e atualização separadas se adequarem à operação.

### Controles focados funcionais {#focused-working-controls}

Estes comportamentos possuem controles individuais de execução:

* **`Map.get` em caso de ausência** produz `Maybe.None`.
* **`Map.get_mut`** produz `Maybe.None` em caso de ausência e uma referência mutável
  em caso de acerto. Substituição escalar e mutação em variante aninhada são visíveis
  por meio de uma busca subsequente no interpretador.
* **`Map.contains_key`** responde `true` para uma chave presente e `false` para
  uma ausente.
* **Igualdade de `Text`** em literais idênticos byte a byte é `true`, e `false`
  em literais diferentes.
* **`Text.from_utf8_unchecked`** constrói um `Text` cujo `as_bytes().len()`
  corresponde ao seu `len()` — dois bytes entram, dois bytes saem.
* **`Reservoir.offer`** usa a entropia do sistema operacional fornecida por `random_u64`.

Use os controles executáveis e as auditorias por módulo vinculadas para avaliar a
API relevante e o backend de execução.

## Arquitetura de coleções {#collection-architecture}

A cobertura difere entre os módulos de coleções no interpretador; a tabela
resume as superfícies suportadas e as limitações conhecidas.

| Módulo | Estado | Limitações conhecidas |
|---|---|---|
| `lru` | stable | — |
| `deque` | stable | — |
| `reservoir` | utilizável | [Reservoir](#reservoir) descreve substituição, transferência e estouro de contagem. |
| `toposort` | partial | [Coleções de grafos](#graph-collections) descreve ordenação e cobertura nativa no macOS. |
| `heap` | utilizável | `Heap.into_inner` não despacha em um receptor genérico |
| `set` | utilizável | `into_list` e `extract_if` |
| `map` | partial | [Suporte a Map](#map-support) descreve limitações de busca, mutação, entradas e iteradores. |
| `list` | utilizável | `List.of`, `from_elem`, `fill` e os auxiliares de embaralhamento |
| `slice` | utilizável | `position` despacha para o método errado |
| `multiset` | limitado | `iter()` não despacha através do encapsulador |
| `trie` | partial | O interpretador suporta operações exatas e de prefixo. A execução nativa no macOS tem limites para chaves de array fixo e busca pelo prefixo mais longo. [Trie de bytes](#byte-trie) |
| `btree` | partial | O interpretador suporta inserção, busca mutável, remoção de entradas armazenadas e extração de ambas as extremidades através de divisões e fusões de nós. A execução nativa no macOS pode falhar com erro de segmentação durante um programa que expande o mapa por várias divisões de nós. |
| `bloom` / `hyperloglog` / `count_min` | limitado | o auxiliar de hashing que eles compartilham não resolve através de fronteiras de módulo |
| `alias_sampler` | limitado | a construção é bloqueada pelo mesmo defeito de resolução |

As três estruturas probabilísticas e `alias_sampler` compartilham uma única causa:
uma chamada que atravessa uma fronteira de módulo é resolvida por identificador numérico dentro do
módulo produtor, de modo que um corpo da stdlib alcançado transitivamente — cujo módulo de
origem o programa nunca montou diretamente — pode cair em uma função não
relacionada. Todas as quatro compartilham essa limitação de resolução de chamadas entre módulos.

---

## Veja também {#see-also}

- **[base](/pt-br/docs/stdlib/base)** — protocolo `Iterator` e adaptadores.
- **[text](/pt-br/docs/stdlib/text)** — `Text` (semântica de "coleção de escalares Unicode").
- **[math](/pt-br/docs/stdlib/math)** — vetores de bits de largura fixa (`core.math.bitvec.BitVec`) e coleções matemáticas.
- **[sync](/pt-br/docs/stdlib/sync)** — encapsuladores com bloqueio (`Mutex<List<T>>`, etc.).
- **[Linguagem → padrões](/pt-br/docs/language/patterns)** — padrões de fatia, registro e resto sobre esses tipos.
