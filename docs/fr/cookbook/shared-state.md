---
title: Partage d'état entre tâches
description: "Mutex, RwLock, acteurs, canaux — choisir le bon mécanisme."
locale: "fr"
canonicalId: "cookbook/shared-state"
canonicalSha256: "c8491e457eaa496e"
slug: "/fr/docs/cookbook/shared-state"
---

# Partage d'état entre tâches {#sharing-state-across-tasks}

Vous disposez d'un élément d'état logique ; plusieurs tâches doivent le lire et l'écrire.
Quelle primitive convient ?

:::caution{title="La durée de vie de la garde de mutex reste incomplète"}

Les récepteurs atomiques encapsulés dans `Shared` préservent la valeur atomique stockée
en exécution interprétée et native. Cette vérification couvre l'identité primitive du récepteur,
et non toute composition concurrente ci-dessous.

La propriété et le nettoyage des gardes de mutex diffèrent encore entre l'interpréteur
et le mode natif AOT : un verrou peut être libéré trop tôt ou rester détenu après la
sortie de portée. Considérez les exemples basés sur les mutex comme des indications d'API tant que leur comportement complet
de durée de vie n'est pas vérifié. Voir [limitations de la synchronisation](/fr/docs/stdlib/sync).
:::

## Démarrage rapide {#quick-start}

Partagez une configuration en lecture seule avec `Shared<T>` et des compteurs mutables sans verrou
entre clones avec `Shared<AtomicInt>` :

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

## La matrice de décision {#the-decision-matrix}

| État | Contention | Utiliser |
|---|---|---|
| Lecture seule, figé au démarrage | — | `Shared<T>` (sans verrou) |
| Majoritairement en lecture, écritures rares | Faible | `Shared<RwLock<T>>` |
| Lecture-écriture, CAS simple | — | `AtomicU64` / `AtomicBool` / `AtomicPtr<T>` |
| Lecture-écriture, courtes sections critiques | Faible à moyenne | `Shared<Mutex<T>>` |
| Lecture-écriture, longues sections critiques | Quelconque | Acteur via `channel` |
| Journal en ajout seul | Élevée | `channel` / `broadcast_channel` (si plusieurs lecteurs) |
| Accumulateur multi-écrivains | Élevée | Atomique + regroupement (fan-in) |

---

## `Shared<T>` — figé au démarrage {#shared-frozen-at-start}

```verum
let cfg = Shared.new(load_config()?);
for _ in 0..num_workers {
    let c = cfg.clone();
    spawn async {
        use_config(&c);          // immuable ; sans verrou
    };
}
```

Option la moins coûteuse. À utiliser chaque fois que les données ne changent jamais après leur création.

---

## `Shared<Mutex<T>>` — courtes sections critiques {#shared-short-critical-sections}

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

`Mutex.lock()` est synchrone et renvoie `Result<MutexGuard<T>, PoisonError<MutexGuard<T>>>`.
**Règle** : les sections critiques ne doivent pas franchir un point `.await`. Si elles
doivent attendre des E/S ou d'autres futures tout en détenant l'état, utilisez plutôt un acteur.

---

## `Shared<RwLock<T>>` — majoritairement en lecture {#shared-read-mostly}

```verum
mount core.sync.{RwLock};

let cache = Shared.new(RwLock.new(Map<Text, Value>.new()));

async fn get_or_compute(cache: &Shared<RwLock<Map<Text, Value>>>, key: &Text) -> Value {
    // Chemin rapide : verrou lecteur (synchrone)
    {
        let r = cache.get().read().unwrap();
        if let Maybe.Some(v) = r.get(key.clone()) { return v; }
    }
    // Chemin lent : calculer sans détenir le verrou, puis acquérir le verrou écrivain
    let v = compute_slow(key).await;
    let mut w = cache.get().write().unwrap();
    w.insert(key.clone(), v.clone());
    v
}
```

Plusieurs lecteurs concurrents ; exactement un écrivain. `core.sync.RwLock` applique
une équité à préférence écrivain — les nouveaux lecteurs attendent lorsqu'un écrivain
est en file d'attente.

---

## Atomiques — compteurs et drapeaux sans verrou {#atomics-lock-free-counters-flags}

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

`MemoryOrdering.Relaxed` pour les compteurs sans contraintes d'ordonnancement
inter-threads ; `Acquire`/`Release` pour les synchronisations. En cas de doute, utilisez
`SeqCst` — c'est correct ; n'affaiblissez qu'après profilage.

---

## Acteur — longues sections critiques {#actor-long-critical-sections}

Au lieu de verrouiller, confiez l'état à une tâche dédiée et
communiquez via un canal :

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

// Client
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

Avantages :

- Aucune contention de verrou — les requêtes s'empilent en file.
- Opérations asynchrones arbitraires dans l'acteur (appels BD, etc.).
- Les mutations d'état se linéarisent sur l'acteur.
- Facile à remplacer par une autre implémentation pour les tests.

Compromis : une latence d'aller-retour par opération.

---

## Piège — `await` à l'intérieur d'un mutex {#pitfall-await-inside-a-mutex}

Parce que `core.sync.Mutex` est un verrou synchrone basé sur futex, conserver sa
garde à travers un `.await` sérialise les appelants et peut bloquer ou mettre en
interblocage l'exécuteur :

```verum
// À NE PAS FAIRE
let mut guard = mu.lock().unwrap();
let response = fetch_remote(&url).await?;     // bloque les appelants pendant await !
guard.commit(response);
```

Récupérez ce dont vous avez besoin, relâchez la garde, puis faites `await` :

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

## Piège — interblocage par ordre d'acquisition de verrous {#pitfall-deadlock-from-lock-ordering}

Deux verrous + deux tâches + ordre d'acquisition opposé = interblocage. Mesures préventives :

- Définissez un **ordre canonique des verrous** (documentez-le !). Toutes les tâches acquièrent
  dans le même ordre.
- Préférez **un seul verrou** (ou un acteur) à plusieurs.
- Utilisez `try_lock` avec nouvelles tentatives si vous devez en acquérir plusieurs.

---

## Voir aussi {#see-also}

- **[sync](/fr/docs/stdlib/sync)** — atomiques, mutex, rwlock, condvar.
- **[async → canaux](/fr/docs/stdlib/async#channels)** — la primitive de
  communication de l'acteur.
- **[Performance](/fr/docs/guides/performance)** — lorsque le verrouillage devient
  le goulot d'étranglement.
