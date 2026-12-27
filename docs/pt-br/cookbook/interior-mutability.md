---
title: "Mutabilidade interior"
description: "Mutação através de uma referência imutável — Cell, RefCell, OnceCell, LazyCell, Atomics, Mutex, RwLock, OnceLock."
locale: "pt-br"
canonicalId: "cookbook/interior-mutability"
canonicalSha256: "9e990ef99d57eeb6"
slug: "/pt-br/docs/cookbook/interior-mutability"
---

# Mutabilidade interior {#interior-mutability}

Às vezes você precisa mutar através de uma `&T` — caches,
inicialização preguiçosa, contagem de referências, memoização e estado
compartilhado mutável ocasional. Verum fornece uma célula para cada cenário.

A regra prática: **prefira a posse direta; use uma célula apenas quando
não for possível**. A mutabilidade interior é uma saída explícita das regras
usuais de imutabilidade, e cada escape adiciona custo cognitivo e de tempo
de execução.

## Início rápido {#quick-start}

Mute estado compartilhado através de `&self` combinando `AtomicInt` para
contadores livres de trava (*lock-free*), `Mutex<T>` para atualizações
protegidas e `OnceLock<T>` para configuração de escrita única:

```verum
mount core.sync.atomic.{AtomicInt, MemoryOrdering};
mount core.sync.mutex.{Mutex};
mount core.sync.once.{OnceLock};

type MetricsState is {
    requests: AtomicInt,
    active: Mutex<Int>,
    env: OnceLock<Text>,
};

implement MetricsState {
    fn new() -> MetricsState {
        MetricsState {
            requests: AtomicInt.new(0),
            active: Mutex.new(0),
            env: OnceLock.new(),
        }
    }

    fn record_hit(&self) {
        self.requests.fetch_add(1, MemoryOrdering.SeqCst);
        let mut guard = self.active.lock().unwrap();
        *guard += 1;
    }
}

fn main() {
    let state = MetricsState.new();
    assert(state.env.set("production").is_ok());
    assert(state.env.set("staging").is_err());

    state.record_hit();
    state.record_hit();
    assert_eq(state.requests.load(MemoryOrdering.SeqCst), 2);
    assert_eq(*state.active.lock().unwrap(), 2);
    assert_eq(*state.env.get().unwrap(), "production");
    print(f"interior ok: env={*state.env.get().unwrap()}, reqs={state.requests.load(MemoryOrdering.SeqCst)}");
}
```

## Matriz de decisão {#decision-matrix}

| Célula            | Sync? | Quando usar                                                  |
|-------------------|-------|--------------------------------------------------------------|
| `Cell<T>`         | Não   | `T: Clone`, single-thread, substituição de valor.            |
| `RefCell<T>`      | Não   | Single-thread, empréstimos verificados em tempo de execução. |
| `OnceCell<T>`     | Não   | Single-thread, **escrita única**.                            |
| `LazyCell<T>`     | Não   | Single-thread, inicialização no primeiro acesso.             |
| `AtomicInt`, `AtomicU64`, … | Sim | Multi-thread, escalar de tipo primitivo ou ponteiro bruto. |
| `Mutex<T>`        | Sim   | Multi-thread, qualquer `T: Send`; um detentor por vez.       |
| `RwLock<T>`       | Sim   | Multi-thread, predominância de leituras.                     |
| `OnceLock<T>`     | Sim   | Multi-thread, escrita única.                                 |

## `Cell<T>` — substituição de valor {#cell-value-replacement}

```verum
mount core.base.cell.Cell;

type Counter is { n: Cell<Int> };

implement Counter {
    public fn new() -> Counter { Counter { n: Cell.new(0) } }

    public fn inc(&self) { self.n.set(self.n.get() + 1); }
    public fn get(&self) -> Int { self.n.get() }
}
```

Observe `inc(&self)` — recebe uma referência compartilhada, não `&mut`.
Os métodos `get`, `set`, `replace`, `update` e `swap` de `Cell` funcionam
através de `&self` porque a célula é a exceção explícita.

**`T` deve implementar `Clone`** para as operações de `Cell<T>` (`.get()`
retorna um valor clonado). Quando você quiser mover um valor `Default` para
fora e mutá-lo sem clonar, use `.take()` (substitui o valor da célula por
`T.default()`) e restaure com `.set()`:

```verum
let mut v: Text = cell.take();            // move para fora, deixa ""
process(&mut v);
cell.set(v);                              // restaura
```

## `RefCell<T>` — verificação de empréstimo em tempo de execução {#refcell-runtime-borrow-check}

```verum
mount core.base.cell.RefCell;

type Notes is { entries: RefCell<List<Text>> };

implement Notes {
    public fn new() -> Notes { Notes { entries: RefCell.new(List.new()) } }

    public fn add(&self, note: Text) {
        self.entries.borrow_mut().push(note);     // entra em pânico em empréstimo concorrente
    }
    public fn count(&self) -> Int {
        self.entries.borrow().len()
    }
    public fn snapshot(&self) -> List<Text> {
        self.entries.borrow().clone()
    }
}
```

`RefCell` impõe **um `borrow_mut` ou vários `borrow`** em tempo de execução.
Qualquer violação gera pânico. Mantenha os escopos de empréstimo pequenos;
descarte explicitamente se necessário:

```verum
let mut r = cell.borrow_mut();
// ... atualiza r ...
drop(r);
// ... próximo empréstimo agora é válido ...
```

Alternativas que não entram em pânico:

```verum
match notes.entries.try_borrow_mut() {
    Result.Ok(mut w) => { w.push(note); }
    Result.Err(_)    => log("contended"),
}
```

## `OnceCell<T>` — inicialização única {#oncecell-initialise-once}

```verum
mount core.base.cell.OnceCell;
mount core.base.env;

type LogSettings is {
    level: OnceCell<LogLevel>,
};

implement LogSettings {
    public fn new() -> LogSettings {
        LogSettings { level: OnceCell.new() }
    }

    public fn level(&self) -> LogLevel {
        self.level.get_or_init(|| {
            env.var_opt(&"LOG_LEVEL")
                .and_then(|s| LogLevel.parse(&s).ok())
                .unwrap_or(LogLevel.Info)
        })
    }
}
```

`.get_or_init(|| ...)` é idempotente — o inicializador executa no máximo
uma vez, o resultado fica em cache e o método retorna `T` por valor
(exigindo `T: Clone`). Use `OnceLock<T>` (`core.sync.once`) para globais
thread-safe ou inicialização falível.

### Operações de `OnceCell` {#oncecell-operations}

- `.set(v)` — define se não estiver inicializada; retorna `Result.Ok(())`,
  ou `Result.Err(v)` se já estiver definida.
- `.get()` — retorna `Maybe<T>` (clonando quando inicializada; `T: Clone`).
- `.get_or_init(|| compute())` — inicializa se estiver vazia e retorna `T`
  por valor (`T: Clone`).
- `.take()` — extrai `Maybe<T>` e redefine a célula como vazia (`T: Clone`).

`OnceCell` não fornece `get_or_try_init`. Quando a inicialização puder
falhar e você precisar de `Result<&T, E>`, use
`core.sync.once.OnceLock.get_or_try_init`.

## `LazyCell<T>` — preguiçosa + em cache {#lazycell-lazy-cached}

```verum
mount core.base.cell.LazyCell;

type Config is { data: LazyCell<Data> };

implement Config {
    public fn new() -> Config {
        Config { data: LazyCell.new(|| load_config_from_disk()) }
    }

    // Clone por valor (exige Data: Clone):
    public fn get(&self) -> Data { self.data.force() }

    // Empréstimo por referência via Deref (não exige Clone):
    public fn as_ref(&self) -> &Data { &*self.data }
}
```

Semelhante a `OnceCell.get_or_init`, mas o inicializador já é embutido na
célula. `force()` retorna `T` por valor (`T: Clone`); desreferenciar
(`*cell` / `&*cell`) força a avaliação no primeiro acesso e toma `&T`
emprestado no lugar sem exigir `Clone`.

## Equivalentes thread-safe (`core.sync`) {#thread-safe-equivalents-core-sync}

```verum
mount core.base.memory.Shared;
mount core.sync.{AtomicU64, MemoryOrdering, Mutex, RwLock};
mount core.sync.once.OnceLock;

// Cell<UInt64> single-thread  →  AtomicU64 multi-thread
static HITS: AtomicU64 = AtomicU64.new(0);
HITS.fetch_add(1, MemoryOrdering.Relaxed);

// RefCell<T> single-thread    →  Mutex<T> multi-thread
let state = Shared.new(Mutex.new(State.default()));

// OnceCell<T> single-thread   →  OnceLock<T> multi-thread
static CONFIG: OnceLock<Config> = OnceLock.new();
let cfg: &Config = CONFIG.get_or_init(|| load_config());

// Estado compartilhado com leitura intensiva  →  RwLock<T>
let cache = Shared.new(RwLock.new(Map<Text, Value>.new()));
```

Os formatos das APIs espelham-se deliberadamente — o código migra de
single-thread para multi-thread substituindo os tipos de `core.base.cell`
por suas contrapartes em `core.sync`.

## Operações atômicas {#atomics}

Operações atômicas de tamanho primitivo passam pelos tipos em
`core.sync.atomic`:

```verum
mount core.sync.atomic.{
    AtomicInt,     // Int com sinal de 64 bits
    AtomicU8,      // Byte sem sinal de 8 bits
    AtomicU16,     // UInt16 sem sinal de 16 bits
    AtomicU32,     // UInt32 sem sinal de 32 bits
    AtomicU64,     // UInt64 sem sinal de 64 bits
    AtomicBool,    // Bool
    AtomicPtr,     // ponteiro bruto (&unsafe T)
    MemoryOrdering,
};
```

API:

```verum
counter.fetch_add(1, MemoryOrdering.Relaxed);
let _ = counter.compare_exchange(
    old,
    new,
    MemoryOrdering.AcqRel,
    MemoryOrdering.Acquire,
);
flag.store(true, MemoryOrdering.Release);
let v = flag.load(MemoryOrdering.Acquire);
```

As ordenações de memória — `Relaxed`, `Acquire`, `Release`, `AcqRel`,
`SeqCst` — seguem o modelo do C++. Use `SeqCst` se não souber
de qual ordenação precisa; é a escolha conservadora.

## `Mutex<T>` — detentor único, múltiplos consumidores {#mutex-single-holder-multi-consumer}

```verum
mount core.base.memory.Shared;
mount core.sync.Mutex;

let cache = Shared.new(Mutex.new(Map<Text, Int>.new()));

fn record(key: Text, value: Int, cache: &Shared<Mutex<Map<Text, Int>>>) {
    let mut guard = cache.get().lock().unwrap();
    guard.insert(key, value);
}                                           // o guarda é descartado, trava liberada
```

`core.sync.Mutex` é uma **trava síncrona apoiada em futex do sistema operacional**.
`lock()` bloqueia a thread chamadora até que a trava esteja disponível e
retorna `LockResult<MutexGuard<T>>`
(`Result<MutexGuard<T>, PoisonError<MutexGuard<T>>>`). Use `try_lock()`
para uma tentativa não bloqueante. Mantenha as seções críticas curtas e
nunca segure um `MutexGuard` através de um ponto `.await`; para estado que
deva permanecer protegido ao longo de trabalho assíncrono, use um ator sobre
um canal (veja [Compartilhando estado entre tarefas](/pt-br/docs/cookbook/shared-state)).

### Envenenamento {#poisoning}

`Mutex` carrega uma flag consultiva de envenenamento. Chamar `mutex.poison()`
marca a trava como envenenada para que chamadas subsequentes a `lock()` e
`try_lock()` retornem `Result.Err(PoisonError)` (carregando o guarda via
`.into_inner()`, `.get_ref()` ou `.get_mut()`) até que
`mutex.clear_poison()` seja chamado. `MutexGuard.drop` não envenena
automaticamente no desenrolamento de pânico; chamadores que detectem estado
inconsistente antes de entrar em pânico ou abortar uma operação devem chamar
`mutex.poison()` explicitamente.

## `RwLock<T>` — muitos leitores, um escritor {#rwlock-many-readers-one-writer}

```verum
mount core.base.memory.Shared;
mount core.sync.RwLock;

type SettingsStore is {
    entries: Shared<RwLock<Map<Text, Text>>>,
};

implement SettingsStore {
    public fn new() -> SettingsStore {
        SettingsStore { entries: Shared.new(RwLock.new(Map.new())) }
    }

    public fn get(&self, key: &Text) -> Maybe<Text> {
        let guard = self.entries.get().read().unwrap();
        guard.get(key.clone())
    }

    public fn set(&self, key: Text, value: Text) {
        let mut guard = self.entries.get().write().unwrap();
        guard.insert(key, value);
    }
}
```

Como `Mutex.lock()`, `RwLock.read()` e `RwLock.write()` são síncronos e
retornam `LockResult<RwLockReadGuard<T>>` e
`LockResult<RwLockWriteGuard<T>>`. Muitos guardas de leitura podem coexistir,
enquanto um guarda de escrita é exclusivo. `core.sync.RwLock` usa justiça
com preferência ao escritor, de modo que leitores entrantes cedem a vez
quando há um escritor na fila.

## Trocando valores inteiros — estado com leitura intensiva {#swapping-whole-values-read-heavy-state}

:::caution{title="AtomicArc<T> não existe"}
`core.sync.atomic` fornece `AtomicBool`, `AtomicInt`, `AtomicU8`,
`AtomicU16`, `AtomicU32`, `AtomicU64` e `AtomicPtr<T>` — células escalares
e um ponteiro bruto. Não há um ponteiro compartilhado trocável
atomicamente, portanto não existe caminho de leitor livre de espera (*wait-free*)
para um valor inteiro.
:::

O que a biblioteca fornece é `RwLock<Shared<T>>`: os leitores compartilham,
o escritor substitui o manipulador e o valor antigo permanece vivo enquanto
algum leitor ainda mantiver seu `Shared<T>`.

```verum
mount core.base.memory.Shared;
mount core.sync.RwLock;

let config = RwLock.new(Shared.new(Config.default()));

// Leitor — compartilhado e barato, embora não livre de espera:
{
    let snapshot = config.read().unwrap().clone(); // clona o manipulador Shared, não o Config
    process(&snapshot);
}

// Escritor — raro, substitui todo o manipulador:
let fresh = load_config();
*config.write().unwrap() = Shared.new(fresh);
```

Clonar o `Shared` dentro do guarda de leitura e descartar o guarda
imediatamente é o ponto central: o trabalho em `process` executa fora da
trava, de modo que um leitor lento não bloqueia o escritor.

## Armadilhas {#pitfalls}

### Dois `borrow_mut` em `RefCell` {#two-borrowmut-on-refcell}

```verum
let r = cell.borrow_mut();
let q = cell.borrow_mut();       // PÂNICO — segundo empréstimo mutável
```

Mantenha os escopos de empréstimo pequenos; encerre-os (`drop(r);`) antes
do próximo `borrow_mut`. Ou reestruture o código para evitar completamente
a mutação aninhada.

### Mantendo um guarda de `Mutex` através de `.await` {#holding-a-mutex-guard-across-await}

```verum
// NÃO FAÇA — mantém uma trava síncrona do SO através de um ponto de suspensão assíncrona
let mut guard = cache.get().lock().unwrap();
let value = fetch_value(&url).await?;
guard.insert(key, value);
```

Isso trava todos os outros chamadores até que a E/S termine e pode causar
deadlock em uma thread de trabalho. Reestruture para computar fora da trava:

```verum
let value = fetch_value(&url).await?;
cache.get().lock().unwrap().insert(key, value);
```

### `Cell` para tipos grandes ou não-`Clone` {#cell-for-large-or-non-clone-types}

`Cell<T>` exige `T: Clone`, e `.get()` clona o valor armazenado a cada
leitura. Para estruturas grandes ou tipos que não implementam `Clone`,
prefira `RefCell<T>` para que leitores possam tomar `&T` emprestado no lugar
sem clonar.

### Inicializador de `OnceLock` entrando em pânico vs retornando `Err` {#oncelock-initialiser-panicking-vs-returning-err}

Se o fechamento passado para `OnceLock.get_or_init` entrar em pânico, o
`Once` subjacente transiciona para `OnceState.Poisoned` e chamadas
subsequentes a `get_or_init` entram em pânico com
`"Once initializer panicked"`. Apenas acesso exclusivo via
`OnceLock.take(&mut self)` redefine a célula para não inicializada.

Se a inicialização puder falhar de forma recuperável e você quiser que
chamadores posteriores tentem novamente, use
`OnceLock.get_or_try_init(|| ...)` e retorne `Result.Err`: retornar um erro
redefine a célula para não inicializada para que um chamador subsequente
possa tentar de novo.

## Veja também {#see-also}

- **[`stdlib/base`](/pt-br/docs/stdlib/base)** — `Cell`, `RefCell`,
  `OnceCell`, `LazyCell`.
- **[`stdlib/sync`](/pt-br/docs/stdlib/sync)** — primitivas thread-safe.
- **[Estado compartilhado](/pt-br/docs/cookbook/shared-state)** — estratégias
  de compartilhamento entre tarefas.
- **[Posse compartilhada](/pt-br/docs/cookbook/shared-ownership)** — `Shared`,
  `Weak`, `Heap`.
- **[language/memory-model](/pt-br/docs/language/memory-model)** — a base de
  posse da qual a mutabilidade interior é uma exceção explícita.
