---
title: Compartilhando estado entre tarefas
description: Mutex, RwLock, atores, canais — escolha a opção certa.
locale: "pt-br"
canonicalId: "cookbook/shared-state"
canonicalSha256: "c8491e457eaa496e"
slug: "/pt-br/docs/cookbook/shared-state"
---

# Compartilhando estado entre tarefas {#sharing-state-across-tasks}

Você tem uma peça lógica de estado; várias tarefas precisam ler/escrever
nela. Qual primitiva se encaixa?

:::caution{title="O tempo de vida do guard de Mutex permanece incompleto"}

Receptores atômicos envolvidos em `Shared` preservam o valor atômico armazenado na
execução do interpretador e na execução nativa. Essa verificação cobre a identidade
do receptor primitivo, não toda composição concorrente abaixo.

A posse e a limpeza do guard de Mutex ainda diferem entre o interpretador
e o AOT nativo: um lock pode ser liberado cedo demais ou permanecer retido após
a saída do escopo. Trate os exemplos baseados em mutex como orientação de API até que seu
comportamento completo de tempo de vida seja verificado. Veja [limitações de sincronização](/pt-br/docs/stdlib/sync).
:::

## Início rápido {#quick-start}

Compartilhe configurações somente de leitura com `Shared<T>` e contadores
mutáveis sem lock entre clones com `Shared<AtomicInt>`:

```verum
mount core.sync.atomic.{AtomicInt, MemoryOrdering};

fn main() {
    let frozen: Shared<Int> = Shared.new(8080);
    let frozen_copy = frozen.clone();
    assert_eq(*frozen_copy, 8080);

    let hits = Shared.new(AtomicInt.new(0));
    let worker = hits.clone();
    hits.fetch_add(1, MemoryOrdering.SeqCst);
    worker.fetch_add(4, MemoryOrdering.SeqCst);
    assert_eq(hits.load(MemoryOrdering.SeqCst), 5);
    assert_eq(worker.load(MemoryOrdering.SeqCst), 5);
    print(f"shared-state ok: port={*frozen}, hits={hits.load(MemoryOrdering.SeqCst)}");
}
```

## A matriz de decisão {#the-decision-matrix}

| Estado | Contenção | Use |
|---|---|---|
| Somente leitura, congelado no início | — | `Shared<T>` (sem lock) |
| Maioria leitura, escritas raras | Baixa | `Shared<RwLock<T>>` |
| Leitura e escrita, CAS simples | — | `AtomicU64` / `AtomicBool` / `AtomicPtr<T>` |
| Leitura e escrita, seções críticas curtas | Baixa–média | `Shared<Mutex<T>>` |
| Leitura e escrita, seções críticas longas | Qualquer | Ator via `channel` |
| Log somente de acréscimo | Alta | `channel` / `broadcast_channel` (se houver muitos leitores) |
| Acumulador com múltiplos escritores | Alta | Atômico + fan-in |

---

## `Shared<T>` — congelado no início {#shared-frozen-at-start}

```verum
let cfg = Shared.new(load_config()?);
for _ in 0..num_workers {
    let c = cfg.clone();
    spawn async {
        use_config(&c);          // imutável; sem lock
    };
}
```

Opção mais barata. Use sempre que os dados nunca mudarem após a criação.

---

## `Shared<Mutex<T>>` — seções críticas curtas {#shared-short-critical-sections}

```verum
mount core.sync.{Mutex};

let state = Shared.new(Mutex.new(Counter { value: 0 }));

let c = state.clone();
spawn async {
    for _ in 0..1000 {
        let mut g = c.get().lock().unwrap();
        g.value += 1;
    }
};
```

`Mutex.lock()` é síncrono e retorna `Result<MutexGuard<T>, PoisonError<MutexGuard<T>>>`.
**Regra**: seções críticas não devem atravessar um ponto `.await`. Se elas precisarem
aguardar I/O ou outros futures enquanto detêm estado, use um ator.

---

## `Shared<RwLock<T>>` — maioria leitura {#shared-read-mostly}

```verum
mount core.sync.{RwLock};

let cache = Shared.new(RwLock.new(Map<Text, Value>.new()));

async fn get_or_compute(cache: &Shared<RwLock<Map<Text, Value>>>, key: &Text) -> Value {
    // Caminho rápido: lock de leitor (síncrono)
    {
        let r = cache.get().read().unwrap();
        if let Maybe.Some(v) = r.get(key.clone()) { return v; }
    }
    // Caminho lento: computa sem segurar o lock e depois adquire lock de escritor
    let v = compute_slow(key).await;
    let mut w = cache.get().write().unwrap();
    w.insert(key.clone(), v.clone());
    v
}
```

Múltiplos leitores simultâneos; exatamente um escritor. `core.sync.RwLock` usa
justiça com preferência ao escritor — leitores entrantes cedem a vez enquanto um escritor estiver na fila.

---

## Atômicos — contadores / flags livres de lock {#atomics-lock-free-counters-flags}

```verum
mount core.sync.{AtomicU64, AtomicBool, MemoryOrdering};
mount core.async.timer.{sleep};

let counter = Shared.new(AtomicU64.new(0));
let stopped = Shared.new(AtomicBool.new(false));

spawn async {
    while !stopped.get().load(MemoryOrdering.Acquire) {
        counter.get().fetch_add(1, MemoryOrdering.Relaxed);
        sleep(10.millis()).await;
    }
};
```

`MemoryOrdering.Relaxed` para contadores sem restrições de ordenação
entre threads; `Acquire`/`Release` para handshakes. Na dúvida, use
`SeqCst` — é correto; enfraqueça apenas após profiling.

---

## Ator — seções críticas longas {#actor-long-critical-sections}

Em vez de travar com locks, entregue o estado a uma tarefa dedicada e
comunique-se via canal:

```verum
mount core.async.channel.{bounded, oneshot, Sender, Receiver, OneshotSender};

type Req is
    | Get { key: Text, reply: OneshotSender<Maybe<Value>> }
    | Put { key: Text, value: Value }
    | Shutdown;

async fn actor_loop(mut rx: Receiver<Req>) {
    let mut store: Map<Text, Value> = Map.new();
    while let Maybe.Some(req) = rx.recv_fut().await {
        match req {
            Req.Get { key, reply } => {
                let _ = reply.send(store.get(key));
            }
            Req.Put { key, value } => {
                store.insert(key, value);
            }
            Req.Shutdown => break,
        }
    }
}

// Cliente
fn start_actor() -> ActorHandle {
    let (tx, rx) = bounded<Req>(128);
    let _task = spawn actor_loop(rx);
    ActorHandle { tx }
}

type ActorHandle is { tx: Sender<Req> };

implement ActorHandle {
    async fn get(&self, key: &Text) -> Maybe<Value> {
        let (reply, wait) = oneshot<Maybe<Value>>();
        self.tx.send_async(Req.Get { key: key.clone(), reply }).await.unwrap();
        wait.await.unwrap()
    }
    async fn put(&self, key: Text, value: Value) {
        self.tx.send_async(Req.Put { key, value }).await.unwrap();
    }
}
```

Benefícios:

- Sem contenção de lock — requisições entram na fila.
- Async arbitrário dentro do ator (chamadas de BD, etc.).
- Mutações de estado são linearizadas no ator.
- Fácil trocar implementações para testes.

Compensação: uma latência de ida e volta (round-trip) por operação.

---

## Armadilha — `await` dentro de um mutex {#pitfall-await-inside-a-mutex}

Como `core.sync.Mutex` é um lock síncrono baseado em futex, segurar seu
guard através de um `.await` serializa chamadores e pode travar ou causar deadlock no
executor:

```verum
// NÃO FAÇA
let mut guard = mu.lock().unwrap();
let response = fetch_remote(&url).await?;     // bloqueia chamadores através do await!
guard.commit(response);
```

Obtenha o que precisa, descarte o guard e então faça `await`:

```verum
type ClientState is { url: Text, last: Maybe<Response> };

implement ClientState {
    fn build_request(&self) -> Request { Request { url: self.url.clone() } }
    fn commit(&mut self, resp: Response) { self.last = Maybe.Some(resp); }
}

let req = {
    let g = mu.lock().unwrap();
    g.build_request()
};
let response = fetch_remote(&req.url).await?;
{
    let mut g = mu.lock().unwrap();
    g.commit(response);
}
```

---

## Armadilha — deadlock por ordenação de locks {#pitfall-deadlock-from-lock-ordering}

Dois locks + duas tarefas + ordem de aquisição oposta = deadlock. Mitigue:

- Defina uma **ordem canônica de locks** (documente-a!). Todas as tarefas adquirem
  na mesma ordem.
- Prefira **um lock** (ou ator) em vez de vários.
- Use `try_lock` com novas tentativas se precisar adquirir múltiplos.

---

## Veja também {#see-also}

- **[sync](/pt-br/docs/stdlib/sync)** — atômicos, mutex, rwlock, condvar.
- **[async → canais](/pt-br/docs/stdlib/async#channels)** — a primitiva de
  comunicação do ator.
- **[Desempenho](/pt-br/docs/guides/performance)** — quando o travamento por lock se torna
  o gargalo.
