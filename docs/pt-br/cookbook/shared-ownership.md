---
title: "Shared<T> e quebra de ciclos com Weak<T>"
description: "Heap com múltiplos proprietários, contagem de referências e quebra de ciclos sem vazamentos."
locale: "pt-br"
canonicalId: "cookbook/shared-ownership"
canonicalSha256: "7f4988af211e5d55"
slug: "/pt-br/docs/cookbook/shared-ownership"
---

# `Shared<T>` + `Weak<T>` {#shared-weak}

`Heap<T>` é posse única; `Shared<T>` são múltiplos proprietários via
contagem atômica de referências. `Weak<T>` quebra ciclos.

## Início rápido {#quick-start}

Mute um `Shared<Int>` de posse exclusiva no local via `get_mut()` e, em seguida,
clone-o para compartilhar posse somente leitura entre handles e observar
`strong_count()`:

```verum
fn main() {
    let mut s: Shared<Int> = Shared.new(42);
    assert_eq(s.strong_count(), 1);
    *s.get_mut().unwrap() += 1;
    assert_eq(*s, 43);

    let copy1 = s.clone();
    let copy2 = s.clone();
    assert_eq(s.strong_count(), 3);
    assert_eq(*copy1, 43);
    assert_eq(*copy2, 43);
    print(f"shared ok: count={s.strong_count()}, val={*s}");
}
```

### Quando recorrer a `Shared` {#when-to-reach-for-shared}

- Múltiplas tarefas precisam dos mesmos dados.
- Você quer que os dados sejam liberados automaticamente quando ninguém mais os referenciar.
- Você não pode (ou não quer) impor um único proprietário.

```verum
let config: Shared<Config> = Shared.new(load_config());
let copy1 = config.clone();        // incrementa a contagem forte para 2
let copy2 = config.clone();        // 3
config.strong_count();            // -> 3
```

Todos os clones apontam para o mesmo payload. O último proprietário forte descarta o
payload. Handles fracos podem sobreviver a ele e retêm a alocação usada para
as contagens de referência.

### Acesso exclusivo com `get_mut` {#exclusive-access-with-getmut}

```verum
let mut s: Shared<Int> = Shared.new(42);
*s.get_mut().unwrap() += 1;
```

Use `borrow()` (ou `get()`) para uma leitura compartilhada. Uma escrita por meio de `get_mut()`
exige um handle mutável, um proprietário forte e zero handles fracos.
`is_unique()` verifica apenas a contagem forte.

Internamente em `core/base/memory.vr`, `get_mut()` adquire um estado de lock atômico
na palavra de contagem fraca (`WEAK_COUNT_LOCKED`) via compare-and-swap enquanto
verifica `strong_count == 1`, serializando em relação a chamadas simultâneas de
`downgrade()`. Para mutação copy-on-write quando `T: Clone`, use `make_unique()`; para
mover `T` para fora quando você for o último proprietário forte, use `try_unwrap()`. Para um
valor atualizado simultaneamente por várias tarefas, compartilhe um contador atômico ou um
contêiner sincronizado.

### Ciclos vazam sem `Weak` {#cycles-leak-without-weak}

Filhos apontando para pais via `Shared` cria um ciclo de referências
que a ARC não consegue quebrar:

```verum
type Node is {
    value: Int,
    parent: Maybe<Shared<Node>>,
    children: List<Shared<Node>>,
};
// O pai possui o filho; o filho possui o pai. Nenhuma contagem chega a 0.
// Memória vaza.
```

### Quebre com `Weak` {#break-with-weak}

Este esboço de declaração mostra arestas filhas com posse e links fracos para o pai:

```verum
type Node is {
    value: Int,
    parent: Maybe<Weak<Node>>,           // sem posse
    children: List<Shared<Node>>,
};

implement Node {
    fn new(value: Int) -> Shared<Node> {
        Shared.new(Node { value, parent: Maybe.None, children: List.new() })
    }

    fn parent(&self) -> Maybe<Shared<Node>> {
        self.parent.as_ref().and_then(Weak.upgrade)
    }
}
```

Atualizar um nó compartilhado precisa de uma API de mutação explícita. A topologia de
posse acima não torna válida a mutação através de um handle clonado;
`clone().get_mut().unwrap()` não pode estabelecer acesso único enquanto o
handle forte original permanecer vivo.

- `s.downgrade() -> Weak<T>` — cria um handle sem posse.
- `Weak<T>.upgrade() -> Maybe<Shared<T>>` — retorna `Some` se o
  alvo ainda estiver vivo; `None` se o último `Shared` tiver sido descartado.
- `Weak` não mantém a alocação viva; ciclos envolvendo apenas
  `Shared` + `Weak` são liberados corretamente.

### Casos típicos {#typical-cases}

| Relacionamento | Padrão |
|---|---|
| Árvore (pais possuem filhos) | pais `Shared`, filhos com ponteiro reverso `Weak` |
| Observer | sujeito mantém `List<Weak<Observer>>`; observadores mantêm `Shared<Subject>` (ou nada) |
| Cache com referências fracas para valores carregados | `Map<Key, Weak<Value>>` |
| Grafo com nós compartilhados | `Shared<Mutex<GraphData>>` — dados centralizados, evitando ciclos por completo |

### Inspeção de contagens {#count-inspection}

```verum
let strong = s.strong_count();      // número atual de clones Shared
let weak = s.weak_count();          // número atual de clones Weak
```

### Segurança entre threads {#thread-safety}

- `Shared<T>` é `Send` e `Sync` quando `T: Send + Sync`.
- Clonar / descartar é atômico.
- **Mutação interior ainda precisa de sincronização** — envolva em `Mutex<T>`
  / `RwLock<T>` ou use tipos atômicos (`AtomicInt`, `AtomicU64`, `AtomicBool`,
  `AtomicPtr<T>`) para escritas por múltiplas tarefas.

### Armadilha — construir um ciclo acidentalmente {#pitfall-accidentally-constructing-a-cycle}

Audite sempre *ambas as direções*: se um `Shared<Parent>` guarda uma
`List<Shared<Child>>` e `Shared<Child>` guarda um `Shared<Parent>`,
você tem um ciclo. Uma das duas setas **precisa** ser `Weak`.

### Por que não há um `Rc<T>` separado de thread única? {#why-no-separate-single-threaded-rc}

Verum expõe um único handle com contagem de referências, `Shared<T>`, com contadores
atômicos. O custo é um atomic-fetch-add em `.clone()` e um
atomic-fetch-sub no drop — tipicamente 1–2 ns em CPUs modernas, e
atômicas sem contenção na mesma linha de cache são quase gratuitas em relação
ao tráfego de memória ao redor.

Para o caso raro em que o custo atômico importa em um laço apertado
de thread única, prefira as alternativas em linha — passe referências `&T`,
mantenha a posse atrás de um `Heap<T>` pai ou use
`Cow.Borrowed`. O modelo de custo fica então explícito na fronteira
de tipos em vez de escondido atrás de um tipo paralelo com contagem de referências.

### Veja também {#see-also}

- **[base → memory](/pt-br/docs/stdlib/base#heap-shared-cow-pin)** —
  `Heap`, `Shared`, `Weak`.
- **[mem](/pt-br/docs/stdlib/mem#shared-atomically-ref-counted)** —
  detalhes de implementação.
- **[Estado compartilhado](/pt-br/docs/cookbook/shared-state)** — padrões de
  mutação entre múltiplas tarefas.
