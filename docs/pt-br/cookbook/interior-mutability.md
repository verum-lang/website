---
title: Mutabilidade interior
description: "Mutação através de uma referência imutável — Cell, RefCell, OnceCell, LazyCell, Atomics, Mutex, RwLock, OnceLock."
locale: "pt-br"
canonicalId: "cookbook/interior-mutability"
canonicalSha256: "ce4c5acc7319096a"
slug: "/pt-br/docs/cookbook/interior-mutability"
---

# Mutabilidade interior {#interior-mutability}

Às vezes você precisa mutar através de uma `&T` — caches,
inicialização preguiçosa, contagem de referências, memoização e estado
compartilhado mutável ocasional. Verum oferece uma célula para cada cenário.

A regra prática é: **prefira a posse direta; use uma célula apenas quando
não for possível**. A mutabilidade interior é uma saída explícita das regras
usuais de imutabilidade, e cada escape adiciona custo cognitivo e de tempo
de execução.

## Matriz de decisão {#decision-matrix}

| Célula            | Sync? | Quando usar                                                    |
|-------------------|-------|----------------------------------------------------------------|
| `Cell<T>`         | Não   | `T: Copy`, single-thread, apenas trocar valores.               |
| `RefCell<T>`      | Não   | Single-thread, empréstimos verificados em tempo de execução.   |
| `OnceCell<T>`     | Não   | Single-thread, **escrita única**.                              |
| `LazyCell<T>`     | Não   | Single-thread, inicialização no primeiro acesso.               |
| `AtomicU64`, …    | Sim   | Multi-thread, tipos primitivos.                                |
| `Mutex<T>`        | Sim   | Multi-thread, qualquer `T: Send`; um escritor por vez.         |
| `RwLock<T>`       | Sim   | Multi-thread, predominância de leituras.                       |
| `OnceLock<T>`     | Sim   | Multi-thread, escrita única.                                   |
| `AtomicArc<T>`    | Sim   | Multi-thread, troca de valores inteiros atomicamente.          |

## `Cell<T>` — troca por cópia {#cell-copy-swap}

```verum
type Counter is { n: Cell<Int> };

implement Counter {
    public fn new() -> Counter { Counter { n: Cell.new(0) } }

    public fn inc(&self) { self.n.set(self.n.get() + 1); }
    public fn get(&self) -> Int { self.n.get() }
}
```

Observe `inc(&self)` — recebe uma referência compartilhada, não `&mut`. Os
métodos `set` / `get` de `Cell` funcionam através de `&self` porque a célula
é a exceção explícita.

**`T` deve implementar `Copy`** para usar `.get()`. Para `Clone`, use `.take()`
(substitui o valor da célula por `Default.default()`) + restauração.

```verum
let v: Text = cell.take();               // move para fora, deixa ""
process(&v);
cell.set(v);                              // restaura
```

## `RefCell<T>` — verificação de empréstimo em tempo de execução {#refcell-runtime-borrow-check}

```verum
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
let r = cell.borrow_mut();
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
static LOG_LEVEL: OnceCell<LogLevel> = OnceCell.new();

fn log_level() -> LogLevel {
    *LOG_LEVEL.get_or_init(|| {
        env.var("LOG_LEVEL")
            .and_then(|s| LogLevel.parse(&s).ok())
            .unwrap_or(LogLevel.Info)
    })
}
```

`.get_or_init(|| ...)` é idempotente — o inicializador executa no máximo
uma vez, e o resultado fica em cache.

### `.set()` vs `.get_or_init()` {#set-vs-getorinit}

- `.set(v)` — define se não estiver inicializada; caso contrário retorna `Err(v)`.
- `.get_or_init(|| compute())` — inicializa se necessário e retorna `&T`.
- `.get_or_try_init(|| compute_result())` — idem, mas com `Result<T, E>`.

## `LazyCell<T>` — preguiçosa e em cache {#lazycell-lazy-cached}

```verum
type Config is { data: LazyCell<Data> };

implement Config {
    public fn new() -> Config {
        Config { data: LazyCell.new(|| load_config_from_disk()) }
    }
    public fn get(&self) -> &Data { self.data.force() }
}
```

Semelhante a `OnceCell.get_or_init`, mas o inicializador já é embutido na
célula. Ideal para computações caras das quais você talvez nunca precise.

## Equivalentes thread-safe (`core.sync`) {#thread-safe-equivalents-core-sync}

```verum
// Cell<u64> single-thread     →   AtomicU64 multi-thread
static HITS: AtomicU64 = AtomicU64.new(0);
HITS.fetch_add(1, MemoryOrdering.Relaxed);

// RefCell<T> single-thread    →   Mutex<T> multi-thread
let state = Shared.new(Mutex.new(State.default()));

// OnceCell<T> single-thread   →   OnceLock<T> multi-thread
static CONFIG: OnceLock<Config> = OnceLock.new();
let cfg = CONFIG.get_or_init(|| load_config());

// Estado compartilhado com leitura intensiva → RwLock<T>
let cache = Shared.new(RwLock.new(Map.new()));
```

Os formatos das APIs espelham-se deliberadamente — o código migra de
single-thread para multi-thread substituindo os tipos e
(ocasionalmente) usando `await`.

## Operações atômicas {#atomics}

Operações atômicas de tamanho primitivo passam pelos tipos `AtomicT` em
`core.sync.atomic`:

```verum
type AtomicInt32  is core.sync.atomic.AtomicI32;
type AtomicInt64  is core.sync.atomic.AtomicI64;
type AtomicU64    is core.sync.atomic.AtomicU64;
type AtomicBool   is core.sync.atomic.AtomicBool;
type AtomicUsize  is core.sync.atomic.AtomicUsize;
```

API:

```verum
counter.fetch_add(1, MemoryOrdering.Relaxed);
counter.compare_exchange(old, new, MemoryOrdering.AcqRel, MemoryOrdering.Acquire);
flag.store(true, MemoryOrdering.Release);
let v = flag.load(MemoryOrdering.Acquire);
```

As ordenações de memória — `Relaxed`, `Acquire`, `Release`, `AcqRel`,
`SeqCst` — seguem o modelo do C++. Use `SeqCst` se não souber
de qual ordenação precisa; é a escolha conservadora.

## `Mutex<T>` — escritor único, múltiplos consumidores {#mutex-single-writer-multi-consumer}

```verum
let cache = Shared.new(Mutex.new(Map.new()));

async fn record(key: Text, value: Int, cache: &Shared<Mutex<Map<Text, Int>>>) {
    let mut guard = cache.lock().await;
    guard.insert(key, value);
}                                           // o guarda é descartado, trava liberada
```

Em Verum, **mutexes são assíncronos por padrão** — adquirir uma trava
contendida suspende a tarefa atual em vez de bloquear a thread do sistema
operacional. Use `.lock_blocking()` apenas em código não assíncrono (e
pense duas vezes antes).

### Envenenamento {#poisoning}

Se uma tarefa entrar em pânico enquanto segura um `Mutex`, o mutex fica
**envenenado**. Chamadas subsequentes a `lock()` retornam `Err(PoisonError)`
carregando o valor interno ainda acessível (embora possivelmente
inconsistente). Você decide se deseja recuperá-lo.

## `RwLock<T>` — muitos leitores, um escritor {#rwlock-many-readers-one-writer}

```verum
context Settings {
    fn read() -> Shared<RwLock<SettingsData>>;
    fn write() -> Shared<RwLock<SettingsData>>;
}

async fn read_setting(key: &Text) -> Maybe<Value>
    using [Settings]
{
    Settings.read().await.get(key).cloned()
}

async fn write_setting(key: Text, value: Value)
    using [Settings]
{
    Settings.write().await.set(key, value);
}
```

O valor concreto é fornecido onde o contexto é provido, e não na
cláusula `using` — `provide Settings = Shared.new(RwLock.new(...));`. Uma
cláusula `using` apenas nomeia contextos (opcionalmente com alias via `as`);
ela não vincula seus tipos.

`read()` retorna um guarda somente leitura; vários podem coexistir. `write()`
retorna um guarda exclusivo. A inanição de escritores (*writer starvation*) é
evitada pela política padrão de escalonamento.

## Trocando valores inteiros — estado com leitura intensiva {#swapping-whole-values-read-heavy-state}

:::caution{title="`AtomicArc<T>` não existe"}
`core/sync/atomic.vr` possui `AtomicBool`, `AtomicInt`, `AtomicU8` …
`AtomicU64` e `AtomicPtr<T>` — células escalares e um ponteiro bruto. Não
existe um ponteiro compartilhado trocável atomicamente, portanto não há
caminho de leitor livre de espera (*wait-free*) para um valor inteiro.
:::

O que a biblioteca fornece é `RwLock<Shared<T>>`: os leitores compartilham,
o escritor substitui o manipulador e o valor antigo permanece vivo enquanto
algum leitor ainda mantiver seu `Shared<_>`.

```verum
let config = RwLock.new(Shared.new(Config.default()));

// Leitor — compartilhado e barato, mas não livre de espera:
{
    let snapshot = config.read().clone();     // clona o manipulador, não o Config
    process(&snapshot);
}

// Escritor — raro, substitui todo o manipulador:
let fresh = Config.new();          // o construtor que esta página declara acima
*config.write() = Shared.new(fresh);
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
let guard = cache.lock().await;
let resp = Http.get(&url).await?;     // MANTÉM O MUTEX durante E/S
guard.insert(key, resp);
```

Isso trava todos os outros chamadores até que a requisição HTTP termine.
Reestruture para computar fora da trava:

```verum
let resp = Http.get(&url).await?;
cache.lock().await.insert(key, resp);
```

### Cell para tipos não-`Copy` e não-`Clone` {#cell-for-non-copy-non-clone-types}

`Cell<Large>` em que `Large: !Copy` obriga a usar `.take() + restauração` —
pouco ergonômico. Prefira `RefCell` para esses tipos.

### Inicializador de `OnceLock` entrando em pânico {#oncelock-initialiser-panicking}

Se o inicializador passado para `OnceLock.get_or_init` entrar em pânico, a
célula **permanece não inicializada** — a próxima chamada tentará
novamente. Se você quiser indicar "falhou permanentemente", use
`OnceLock.get_or_try_init(|| ...)` e trate o `Err`.

## Veja também {#see-also}

- **[`stdlib/base`](/pt-br/docs/stdlib/base)** — `Cell`, `RefCell`,
  `OnceCell`, `LazyCell`.
- **[`stdlib/sync`](/pt-br/docs/stdlib/sync)** — primitivas thread-safe.
- **[Estado compartilhado](/pt-br/docs/cookbook/shared-state)** — estratégias
  de compartilhamento entre tarefas.
- **[Posse compartilhada](/pt-br/docs/cookbook/shared-ownership)** — `Shared`,
  `Rc`, `Weak`.
- **[language/memory-model](/pt-br/docs/language/memory-model)** — a base de
  posse da qual a mutabilidade interior é uma exceção explícita.
