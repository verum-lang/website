---
title: "Разделение состояния между задачами"
description: "Mutex, RwLock, акторы, каналы — выбираем правильный инструмент."
locale: "ru"
canonicalId: "cookbook/shared-state"
canonicalSha256: "58ecaf52145b1d2f"
slug: "/ru/docs/cookbook/shared-state"
---

# Разделение состояния между задачами {#sharing-state-across-tasks}

У вас есть один логический фрагмент состояния; несколько задач должны его читать и изменять. Какой примитив подойдёт лучше?

:::caution{title="Время жизни стража мьютекса остаётся неполным"}

Атомарные получатели, обёрнутые в `Shared`, сохраняют хранимое атомарное значение при выполнении в интерпретаторе и в нативном режиме. Эта проверка охватывает идентичность примитивного получателя, а не любую конкурентную композицию ниже.

Владение стражем мьютекса (`Mutex guard`) и его очистка всё ещё различаются между интерпретатором и нативным AOT: блокировка может освободиться слишком рано или остаться захваченной после выхода из области видимости. Рассматривайте примеры на основе мьютексов как ориентир по API, пока их полное поведение времени жизни не будет верифицировано. См. [ограничения синхронизации](/ru/docs/stdlib/sync).
:::

## Матрица выбора {#the-decision-matrix}

| Состояние | Конкуренция | Что использовать |
|---|---|---|
| Только чтение, заморожено при старте | — | `Shared<T>` (без блокировок) |
| Преимущественно чтение, редкие записи | Низкая | `Shared<RwLock<T>>` |
| Чтение-запись, простой CAS | — | `AtomicU64` / `AtomicBool` / `AtomicPtr<T>` |
| Чтение-запись, короткие критические секции | Низкая–средняя | `Shared<Mutex<T>>` |
| Чтение-запись, длинные критические секции | Любая | Актор через `channel` |
| Журнал только на добавление | Высокая | `channel` (MPMC, если много читателей) |
| Аккумулятор с множеством писателей | Высокая | Атомики + сведение (fan-in) |

---

## `Shared<T>` — заморожено при старте {#shared-frozen-at-start}

```verum
let cfg = Shared.new(load_config()?);
for _ in 0..num_workers {
    let c = cfg.clone();
    spawn async move {
        use_config(&c);          // неизменяемо; без блокировок
    };
}
```

Самый дешёвый вариант. Используйте его всегда, когда данные не меняются после создания.

---

## `Shared<Mutex<T>>` — короткие критические секции {#shared-short-critical-sections}

```verum
let state = Shared.new(Mutex.new(Counter { value: 0 }));

let c = state.clone();
spawn async move {
    for _ in 0..1000 {
        let mut g = c.lock().await;
        g.value += 1;
    }
};
```

**Правило**: критические секции не должны содержать `.await` на несвязанных будущих (`future`). Если без этого не обойтись — используйте актор.

---

## `Shared<RwLock<T>>` — преимущественно чтение {#shared-read-mostly}

```verum
let cache = Shared.new(RwLock.new(Map<Text, Value>.new()));

async fn get_or_compute(cache: &Shared<RwLock<Map<Text, Value>>>, key: &Text) -> Value {
    // Быстрый путь: блокировка на чтение
    {
        let r = cache.read().await;
        if let Maybe.Some(v) = r.get(key) { return v.clone(); }
    }
    // Медленный путь: блокировка на запись
    let v = compute_slow(key).await;
    let mut w = cache.write().await;
    w.insert(key.clone(), v.clone());
    v
}
```

Множество параллельных читателей; ровно один писатель. Следите за голоданием писателей при нагрузках с сильным перекосом в сторону чтения.

---

## Атомики — lock-free счётчики и флаги {#atomics-lock-free-counters-flags}

```verum
let counter = Shared.new(AtomicU64.new(0));
let stopped = Shared.new(AtomicBool.new(false));

spawn async move {
    while !stopped.load(MemoryOrdering.Acquire) {
        counter.fetch_add(1, MemoryOrdering.Relaxed);
        sleep(10.millis()).await;
    }
};
```

`MemoryOrdering.Relaxed` — для счётчиков без ограничений упорядочения между потоками; `Acquire`/`Release` — для рукопожатий. При сомнениях используйте `SeqCst`: он корректен, а ослаблять порядок следует только после профилирования.

---

## Актор — длинные критические секции {#actor-long-critical-sections}

Вместо блокировки передайте состояние выделенной задаче и общайтесь с ней через канал:

```verum
type Req is
    | Get { key: Text, reply: OneshotSender<Maybe<Value>> }
    | Put { key: Text, value: Value }
    | Shutdown;

async fn actor_loop(mut rx: Receiver<Req>) {
    let mut store: Map<Text, Value> = Map.new();
    while let Maybe.Some(req) = rx.recv().await {
        match req {
            Req.Get { key, reply } => {
                let _ = reply.send(store.get(&key).cloned());
            }
            Req.Put { key, value } => {
                store.insert(key, value);
            }
            Req.Shutdown => break,
        }
    }
}

// Клиент
fn make_actor() -> (ActorHandle, JoinHandle<()>) {
    let (tx, rx) = bounded<Req>(128);
    let h = spawn actor_loop(rx);
    (ActorHandle { tx }, h)
}

type ActorHandle is { tx: Sender<Req> };

implement ActorHandle {
    async fn get(&self, key: &Text) -> Maybe<Value> {
        let (reply, wait) = oneshot<Maybe<Value>>();
        self.tx.send(Req.Get { key: key.to_string(), reply }).await.unwrap();
        wait.await.unwrap()
    }
    async fn put(&self, key: Text, value: Value) {
        self.tx.send(Req.Put { key, value }).await.unwrap();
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

```verum
// НЕ ДЕЛАЙТЕ ТАК
let mut guard = mu.lock().await;
let response = Http.get(url).await?;     // выстраивает всех вызывающих в последовательную очередь!
guard.commit(response);
```

Получите нужные данные, освободите страж, а затем делайте `await`:

```verum
let req = {
    let g = mu.lock().await;
    g.build_request()
};
let response = Http.get(req.url).await?;
{
    let mut g = mu.lock().await;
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
