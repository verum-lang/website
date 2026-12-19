---
title: Partage d'état entre tâches
description: "Mutex, RwLock, acteurs, canaux — choisir le bon mécanisme."
locale: "fr"
canonicalId: "cookbook/shared-state"
canonicalSha256: "58ecaf52145b1d2f"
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

## La matrice de décision {#the-decision-matrix}

| État | Contention | Utiliser |
|---|---|---|
| Lecture seule, figé au démarrage | — | `Shared<T>` (sans verrou) |
| Majoritairement en lecture, écritures rares | Faible | `Shared<RwLock<T>>` |
| Lecture-écriture, CAS simple | — | `AtomicU64` / `AtomicBool` / `AtomicPtr<T>` |
| Lecture-écriture, courtes sections critiques | Faible à moyenne | `Shared<Mutex<T>>` |
| Lecture-écriture, longues sections critiques | Quelconque | Acteur via `channel` |
| Journal en ajout seul | Élevée | `channel` (MPMC si plusieurs lecteurs) |
| Accumulateur multi-écrivains | Élevée | Atomique + regroupement (fan-in) |

---

## `Shared<T>` — figé au démarrage {#shared-frozen-at-start}

```verum
let cfg = Shared.new(load_config()?);
for _ in 0..num_workers {
    let c = cfg.clone();
    spawn async move {
        use_config(&c);          // immuable ; sans verrou
    };
}
```

Option la moins coûteuse. À utiliser chaque fois que les données ne changent jamais après leur création.

---

## `Shared<Mutex<T>>` — courtes sections critiques {#shared-short-critical-sections}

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

**Règle** : les sections critiques ne doivent pas contenir de `.await` sur des futures
sans rapport. Si elles le doivent, envisagez un acteur.

---

## `Shared<RwLock<T>>` — majoritairement en lecture {#shared-read-mostly}

```verum
let cache = Shared.new(RwLock.new(Map<Text, Value>.new()));

async fn get_or_compute(cache: &Shared<RwLock<Map<Text, Value>>>, key: &Text) -> Value {
    // Chemin rapide : verrou lecteur
    {
        let r = cache.read().await;
        if let Maybe.Some(v) = r.get(key) { return v.clone(); }
    }
    // Chemin lent : verrou écrivain
    let v = compute_slow(key).await;
    let mut w = cache.write().await;
    w.insert(key.clone(), v.clone());
    v
}
```

Plusieurs lecteurs concurrents ; exactement un écrivain. Surveillez la famine des écrivains
sur les charges de travail très orientées lecture.

---

## Atomiques — compteurs et drapeaux sans verrou {#atomics-lock-free-counters-flags}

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

`MemoryOrdering.Relaxed` pour les compteurs sans contraintes d'ordonnancement
inter-threads ; `Acquire`/`Release` pour les synchronisations. En cas de doute, utilisez
`SeqCst` — c'est correct ; n'affaiblissez qu'après profilage.

---

## Acteur — longues sections critiques {#actor-long-critical-sections}

Au lieu de verrouiller, confiez l'état à une tâche dédiée et
communiquez via un canal :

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

// Client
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

Avantages :

- Aucune contention de verrou — les requêtes s'empilent en file.
- Opérations asynchrones arbitraires dans l'acteur (appels BD, etc.).
- Les mutations d'état se linéarisent sur l'acteur.
- Facile à remplacer par une autre implémentation pour les tests.

Compromis : une latence d'aller-retour par opération.

---

## Piège — `await` à l'intérieur d'un mutex {#pitfall-await-inside-a-mutex}

```verum
// À NE PAS FAIRE
let mut guard = mu.lock().await;
let response = Http.get(url).await?;     // sérialise tous les appelants !
guard.commit(response);
```

Récupérez ce dont vous avez besoin, relâchez la garde, puis faites `await` :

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
