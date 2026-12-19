---
title: Спільний доступ до стану між завданнями
description: Mutex, RwLock, актори, канали — як обрати правильний примітив.
locale: "uk"
canonicalId: "cookbook/shared-state"
canonicalSha256: "58ecaf52145b1d2f"
slug: "/uk/docs/cookbook/shared-state"
---

# Спільний доступ до стану між завданнями {#sharing-state-across-tasks}

Ви маєте один логічний фрагмент стану; кільком завданням потрібно читати й записувати
його. Який примітив підійде?

:::caution{title="Час життя вартового м'ютекса залишається неповним"}

Одержувачі з атомарними типами, обгорнуті в `Shared`, зберігають збережене атомарне значення в
інтерпретаторі та нативному виконанні. Ця перевірка охоплює ідентичність примітивного одержувача,
а не кожну конкурентну композицію нижче.

Володіння вартовим м'ютекса та його очищення все ще відрізняються між інтерпретатором
і нативним AOT: блокування може звільнятися занадто рано або залишатися утриманим після
виходу з області видимості. Сприймайте приклади з м'ютексами як орієнтир щодо API, доки їхню повну
поведінку часу життя не буде верифіковано. Див. [обмеження синхронізації](/uk/docs/stdlib/sync).
:::

## Матриця рішень {#the-decision-matrix}

| Стан | Конкуренція | Використовуйте |
|---|---|---|
| Лише читання, заморожений на старті | — | `Shared<T>` (без блокування) |
| Переважно читання, рідкісний запис | Низька | `Shared<RwLock<T>>` |
| Читання-запис, просте CAS | — | `AtomicU64` / `AtomicBool` / `AtomicPtr<T>` |
| Читання-запис, короткі критичні секції | Низька–середня | `Shared<Mutex<T>>` |
| Читання-запис, довгі критичні секції | Будь-яка | Актор через `channel` |
| Журнал лише на додавання (append-only) | Висока | `channel` (MPMC, якщо багато читачів) |
| Акумулятор з багатьма записувачами | Висока | Атомарні операції + зведення (fan-in) |

---

## `Shared<T>` — заморожений на старті {#shared-frozen-at-start}

```verum
let cfg = Shared.new(load_config()?);
for _ in 0..num_workers {
    let c = cfg.clone();
    spawn async move {
        use_config(&c);          // незмінний; без блокування
    };
}
```

Найдешевший варіант. Використовуйте щоразу, коли дані не змінюються після створення.

---

## `Shared<Mutex<T>>` — короткі критичні секції {#shared-short-critical-sections}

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

**Правило**: критичні секції не повинні містити `.await` на сторонніх
майбутніх (futures). Якщо це необхідно, розгляньте актора.

---

## `Shared<RwLock<T>>` — переважно читання {#shared-read-mostly}

```verum
let cache = Shared.new(RwLock.new(Map<Text, Value>.new()));

async fn get_or_compute(cache: &Shared<RwLock<Map<Text, Value>>>, key: &Text) -> Value {
    // Швидкий шлях: блокування читача
    {
        let r = cache.read().await;
        if let Maybe.Some(v) = r.get(key) { return v.clone(); }
    }
    // Повільний шлях: блокування записувача
    let v = compute_slow(key).await;
    let mut w = cache.write().await;
    w.insert(key.clone(), v.clone());
    v
}
```

Кілька конкурентних читачів; рівно один записувач. Пильнуйте щодо голодування
записувачів за дуже інтенсивного читання.

---

## Атомарні операції — неблокувальні лічильники / прапорці {#atomics-lock-free-counters-flags}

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

`MemoryOrdering.Relaxed` — для лічильників без обмежень упорядкування між потоками;
`Acquire`/`Release` — для синхронізації передачі. Якщо сумніваєтеся, використовуйте
`SeqCst` — це коректно; послаблюйте лише після профілювання.

---

## Актор — довгі критичні секції {#actor-long-critical-sections}

Замість блокування передайте стан виділеному завданню і
спілкуйтеся через канал:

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

// Клієнт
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

Переваги:

- Немає конкуренції за блокування — запити стають у чергу.
- Довільний async усередині актора (виклики БД тощо).
- Мутації стану лінеаризуються в акторі.
- Легко підміняти реалізації для тестів.

Компроміс: затримка на один цикл запит-відповідь на кожну операцію.

---

## Пастка — `await` усередині м'ютекса {#pitfall-await-inside-a-mutex}

```verum
// НЕ РОБІТЬ ТАК
let mut guard = mu.lock().await;
let response = Http.get(url).await?;     // серіалізує всіх викликачів!
guard.commit(response);
```

Візьміть те, що потрібно, звільніть вартового, а потім робіть `await`:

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

## Пастка — взаємоблокування через порядок блокувань {#pitfall-deadlock-from-lock-ordering}

Два блокування + два завдання + протилежний порядок захоплення = взаємоблокування (deadlock). Як запобігти:

- Визначте **канонічний порядок блокувань** (задокументуйте його!). Усі завдання захоплюють
  блокування в одному й тому самому порядку.
- Надавайте перевагу **одному блокуванню** (або актору) замість багатьох.
- Використовуйте `try_lock` із повторними спробами, якщо потрібно захопити кілька блокувань.

---

## Дивіться також {#see-also}

- **[sync](/uk/docs/stdlib/sync)** — атомарні типи, mutex, rwlock, condvar.
- **[async → channels](/uk/docs/stdlib/async#channels)** — комунікаційний примітив
  актора.
- **[Продуктивність](/uk/docs/guides/performance)** — коли блокування стає
  вузьким місцем.
