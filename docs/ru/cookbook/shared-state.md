---
title: "Разделение состояния между задачами"
description: "Mutex, RwLock, акторы, каналы — выбираем правильный инструмент."
locale: "ru"
canonicalId: "cookbook/shared-state"
canonicalSha256: "c8491e457eaa496e"
slug: "/ru/docs/cookbook/shared-state"
---

# Разделение состояния между задачами {#sharing-state-across-tasks}

У вас есть один логический фрагмент состояния; несколько задач должны его читать и изменять. Какой примитив подойдёт лучше?

:::caution{title="Время жизни стража мьютекса остаётся неполным"}

Атомарные получатели, обёрнутые в `Shared`, сохраняют хранимое атомарное значение при выполнении в интерпретаторе и в нативном режиме. Эта проверка охватывает идентичность примитивного получателя, а не любую конкурентную композицию ниже.

Владение стражем мьютекса (`Mutex guard`) и его очистка всё ещё различаются между интерпретатором и нативным AOT: блокировка может освободиться слишком рано или остаться захваченной после выхода из области видимости. Рассматривайте примеры на основе мьютексов как ориентир по API, пока их полное поведение времени жизни не будет верифицировано. См. [ограничения синхронизации](/ru/docs/stdlib/sync).
:::

## Быстрый старт {#quick-start}

Разделяйте доступную только для чтения конфигурацию через `Shared<T>` и
неблокирующие изменяемые счётчики между клонами через `Shared<AtomicInt>`:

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

## Матрица выбора {#the-decision-matrix}

| Состояние | Конкуренция | Что использовать |
|---|---|---|
| Только чтение, заморожено при старте | — | `Shared<T>` (без блокировок) |
| Преимущественно чтение, редкие записи | Низкая | `Shared<RwLock<T>>` |
| Чтение-запись, простой CAS | — | `AtomicU64` / `AtomicBool` / `AtomicPtr<T>` |
| Чтение-запись, короткие критические секции | Низкая–средняя | `Shared<Mutex<T>>` |
| Чтение-запись, длинные критические секции | Любая | Актор через `channel` |
| Журнал только на добавление | Высокая | `channel` / `broadcast_channel` (если много читателей) |
| Аккумулятор с множеством писателей | Высокая | Атомики + сведение (fan-in) |

---

## `Shared<T>` — заморожено при старте {#shared-frozen-at-start}

```verum
let cfg = Shared.new(load_config()?);
for _ in 0..num_workers {
    let c = cfg.clone();
    spawn async {
        use_config(&c);          // неизменяемо; без блокировок
    };
}
```

Самый дешёвый вариант. Используйте его всегда, когда данные не меняются после создания.

---

## `Shared<Mutex<T>>` — короткие критические секции {#shared-short-critical-sections}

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

`Mutex.lock()` выполняется синхронно и возвращает `Result<MutexGuard<T>, PoisonError<MutexGuard<T>>>`. **Правило**: критические секции не должны пересекать точку `.await`. Если при владении состоянием требуется ожидать ввод-вывод или другие future, используйте актор.

---

## `Shared<RwLock<T>>` — преимущественно чтение {#shared-read-mostly}

```verum
mount core.sync.{RwLock};

let cache = Shared.new(RwLock.new(Map<Text, Value>.new()));

async fn get_or_compute(cache: &Shared<RwLock<Map<Text, Value>>>, key: &Text) -> Value {
    // Быстрый путь: блокировка на чтение (синхронная)
    {
        let r = cache.get().read().unwrap();
        if let Maybe.Some(v) = r.get(key.clone()) { return v; }
    }
    // Медленный путь: вычисляем без удержания блокировки, затем берём блокировку на запись
    let v = compute_slow(key).await;
    let mut w = cache.get().write().unwrap();
    w.insert(key.clone(), v.clone());
    v
}
```

Множество параллельных читателей; ровно один писатель. `core.sync.RwLock` использует политику справедливости с приоритетом писателей (writer-preference fairness) — вновь приходящие читатели уступают очередь, пока в ней ожидает писатель.

---

## Атомики — lock-free счётчики и флаги {#atomics-lock-free-counters-flags}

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

`MemoryOrdering.Relaxed` — для счётчиков без ограничений упорядочения между потоками; `Acquire`/`Release` — для рукопожатий. При сомнениях используйте `SeqCst`: он корректен, а ослаблять порядок следует только после профилирования.

---

## Актор — длинные критические секции {#actor-long-critical-sections}

Вместо блокировки передайте состояние выделенной задаче и общайтесь с ней через канал:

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

// Клиент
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

Преимущества:

- Нет конкуренции за блокировку — запросы выстраиваются в очередь.
- Внутри актора допустим произвольный `async`-код (вызовы БД и т. п.).
- Мутации состояния линеаризуются на самом акторе.
- Реализацию легко подменить в тестах.

Компромисс: задержка одного кругового обмена (round-trip) на каждую операцию.

---

## Подводный камень — `await` внутри мьютекса {#pitfall-await-inside-a-mutex}

Поскольку `core.sync.Mutex` — это синхронная блокировка на основе futex, удержание её стража через точку `.await` сериализует вызывающих и способно затормозить или привести к взаимной блокировке исполнителя:

```verum
// НЕ ДЕЛАЙТЕ ТАК
let mut guard = mu.lock().unwrap();
let response = fetch_remote(&url).await?;     // блокирует вызывающих на всё время await!
guard.commit(response);
```

Получите нужные данные, освободите страж, а затем делайте `await`:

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

## Подводный камень — взаимная блокировка из-за порядка захвата {#pitfall-deadlock-from-lock-ordering}

Две блокировки + две задачи + противоположный порядок захвата = взаимная блокировка (deadlock). Как избежать:

- Задайте **канонический порядок блокировок** (и задокументируйте его!). Все задачи захватывают их в одном и том же порядке.
- Предпочитайте **одну блокировку** (или актор) множеству.
- Используйте `try_lock` с повторами, если всё же нужно захватить несколько.

---

## Смотрите также {#see-also}

- **[sync](/ru/docs/stdlib/sync)** — атомики, mutex, rwlock, condvar.
- **[async → каналы](/ru/docs/stdlib/async#channels)** — коммуникационный примитив для акторов.
- **[Производительность](/ru/docs/guides/performance)** — когда блокировки становятся узким местом.
