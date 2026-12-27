---
title: "Compartir estado entre tareas"
description: "Mutex, RwLock, actores, canales: elige la herramienta adecuada."
locale: "es"
canonicalId: "cookbook/shared-state"
canonicalSha256: "c8491e457eaa496e"
slug: "/es/docs/cookbook/shared-state"
---

# Compartir estado entre tareas {#sharing-state-across-tasks}

Tienes una pieza lógica de estado; varias tareas necesitan leerla o
escribirla. ¿Qué primitiva encaja mejor?

:::caution{title="El ciclo de vida de los guardas de mutex sigue incompleto"}

Los receptores atómicos envueltos en `Shared` conservan el valor atómico
almacenado tanto en el intérprete como en la ejecución nativa. Esa
comprobación cubre la identidad primitiva del receptor, no toda composición
concurrente de abajo.

La propiedad y limpieza de los guardas de mutex siguen difiriendo entre el
intérprete y AOT nativo: un bloqueo puede liberarse demasiado pronto o seguir
retenido tras salir del ámbito. Trata los ejemplos basados en mutex como guía
de API hasta que se verifique su comportamiento completo de tiempo de vida.
Consulta [limitaciones de sincronización](/es/docs/stdlib/sync).
:::

## Inicio rápido {#quick-start}

Comparte configuración de solo lectura con `Shared<T>` y contadores mutables sin bloqueos
entre clones con `Shared<AtomicInt>`:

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

## Matriz de decisión {#the-decision-matrix}

| Estado | Contención | Usar |
|---|---|---|
| Solo lectura, congelado al inicio | — | `Shared<T>` (sin bloqueo) |
| Lecturas mayoritarias, escrituras raras | Baja | `Shared<RwLock<T>>` |
| Lectura-escritura, CAS simple | — | `AtomicU64` / `AtomicBool` / `AtomicPtr<T>` |
| Lectura-escritura, secciones críticas cortas | Baja–media | `Shared<Mutex<T>>` |
| Lectura-escritura, secciones críticas largas | Cualquiera | Actor mediante `channel` |
| Registro de solo adición | Alta | `channel` / `broadcast_channel` (si hay muchos lectores) |
| Acumulador multiescritor | Alta | Atómico + *fan-in* |

---

## `Shared<T>` — congelado al inicio {#shared-frozen-at-start}

```verum
let cfg = Shared.new(load_config()?);
for _ in 0..num_workers {
    let c = cfg.clone();
    spawn async {
        use_config(&c);          // inmutable; sin bloqueo
    };
}
```

La opción más barata. Úsala siempre que los datos no cambien después de su
creación.

---

## `Shared<Mutex<T>>` — secciones críticas cortas {#shared-short-critical-sections}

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

`Mutex.lock()` es síncrono y devuelve `Result<MutexGuard<T>, PoisonError<MutexGuard<T>>>`.
**Regla**: las secciones críticas no deben abarcar ningún punto `.await`. Si
necesitan esperar E/S u otros futuros mientras poseen el estado, usa en su
lugar un actor.

---

## `Shared<RwLock<T>>` — lecturas mayoritarias {#shared-read-mostly}

```verum
mount core.sync.{RwLock};

let cache = Shared.new(RwLock.new(Map<Text, Value>.new()));

async fn get_or_compute(cache: &Shared<RwLock<Map<Text, Value>>>, key: &Text) -> Value {
    // Ruta rápida: bloqueo de lectura (síncrono)
    {
        let r = cache.get().read().unwrap();
        if let Maybe.Some(v) = r.get(key.clone()) { return v; }
    }
    // Ruta lenta: calcular sin mantener el bloqueo y luego adquirir el bloqueo de escritura
    let v = compute_slow(key).await;
    let mut w = cache.get().write().unwrap();
    w.insert(key.clone(), v.clone());
    v
}
```

Múltiples lectores concurrentes; exactamente un escritor. `core.sync.RwLock`
aplica equidad con preferencia al escritor (*writer-preference fairness*): los
nuevos lectores ceden el paso mientras haya un escritor en cola.

---

## Atómicos — contadores / indicadores sin bloqueos {#atomics-lock-free-counters-flags}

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

`MemoryOrdering.Relaxed` para contadores sin restricciones de orden entre
hilos; `Acquire`/`Release` para apretones de manos (*handshakes*). En caso de
duda, usa `SeqCst`: es correcto; relájalo solo después de perfilar.

---

## Actor — secciones críticas largas {#actor-long-critical-sections}

En lugar de bloquear, entrega el estado a una tarea dedicada y comunícate
mediante un canal:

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

Ventajas:

- Sin contención de bloqueos: las peticiones hacen cola.
- Asincronía arbitraria dentro del actor (llamadas a BD, etc.).
- Las mutaciones de estado se linealizan en el actor.
- Fácil de intercambiar implementaciones para pruebas.

Contrapartida: una latencia de ida y vuelta por operación.

---

## Trampa — `await` dentro de un mutex {#pitfall-await-inside-a-mutex}

Dado que `core.sync.Mutex` es un bloqueo síncrono respaldado por futex,
mantener su guarda a través de un `.await` serializa a los invocadores y puede
atascar o bloquear indefinidamente (*deadlock*) el ejecutor:

```verum
// NO HAGAS ESTO
let mut guard = mu.lock().unwrap();
let response = fetch_remote(&url).await?;     // ¡bloquea a los invocadores durante el await!
guard.commit(response);
```

Obtén lo que necesitas, libera el guarda y luego haz `await`:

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

## Trampa — interbloqueo por orden de adquisición {#pitfall-deadlock-from-lock-ordering}

Dos bloqueos + dos tareas + orden de adquisición opuesto = interbloqueo
(*deadlock*). Mitigación:

- Define un **orden canónico de bloqueos** (¡documéntalo!). Todas las tareas
  adquieren en el mismo orden.
- Prefiere **un único bloqueo** (o un actor) frente a varios.
- Usa `try_lock` con reintentos si debes adquirir varios.

---

## Véase también {#see-also}

- **[sync](/es/docs/stdlib/sync)** — atómicos, mutex, rwlock, condvar.
- **[async → channels](/es/docs/stdlib/async#channels)** — la primitiva de
  comunicación del actor.
- **[Rendimiento](/es/docs/guides/performance)** — cuándo el bloqueo se
  convierte en el cuello de botella.
