---
title: "Canaux (MPSC, broadcast, one-shot)"
description: "Échange de messages entre tâches — bornés, non bornés, broadcast, one-shot et les patrons associés."
locale: "fr"
canonicalId: "cookbook/channels"
canonicalSha256: "bea84069617bdc03"
slug: "/fr/docs/cookbook/channels"
---

# Canaux {#channels}

Un canal est une file de messages typée entre tâches. `core.async` propose
quatre variantes :

| Constructeur                | Émetteurs | Récepteurs | Garanties                                 |
|-----------------------------|-----------|------------|-------------------------------------------|
| `bounded<T>(n)`             | plusieurs | un         | FIFO, borné à `n`, contre-pression.       |
| `channel<T>()`              | plusieurs | un         | FIFO, non borné — sans contre-pression.   |
| `broadcast_channel<T>(n)`   | plusieurs | plusieurs  | Chaque récepteur reçoit chaque message ; le retard supprime les plus anciens. |
| `oneshot<T>()`              | un        | un         | Valeur unique ; délivrée ou abandonnée.   |

`bounded_channel<T>(n)` et `unbounded_channel<T>()` sont des alias des
deux premières lignes — la même paire de fonctions sous les noms qu'un lecteur
venant d'un autre langage attend. Chacun d'eux prend sa capacité de manière
positionnelle : un argument d'appel en Verum est une expression, jamais
`name: value`.

## Démarrage rapide {#quick-start}

Créez un canal MPSC borné avec `bounded<Int>(2)`, poussez des éléments jusqu'à déclencher la contre-pression
via `try_send`, puis videz-les dans l'ordre FIFO avec `try_recv` :

```verum
mount core.async.channel.{bounded};

fn main() {
    let (tx, mut rx) = bounded<Int>(2);
    assert(tx.try_send(10).is_ok());
    assert(tx.try_send(20).is_ok());
    assert(tx.try_send(30).is_err());

    assert_eq(rx.try_recv().unwrap(), 10);
    assert_eq(rx.try_recv().unwrap(), 20);
    assert(rx.try_recv().is_err());
    print("channels ok");
}
```

## MPSC — le cheval de bataille {#mpsc-the-workhorse}

```verum
mount core.async.channel.{bounded, Receiver, Sender};

let (tx, mut rx) = bounded<Event>(100);

// Producteur — la forme bloquante, depuis une fonction ordinaire :
for i in 0..10 {
    tx.send(Event.Tick(i)).unwrap();     // bloque tant que le canal est plein
}

// Consommateur — la forme asynchrone, depuis une fonction async :
async fn consume(mut rx: Receiver<Event>) {
    while let Maybe.Some(e) = rx.recv_fut().await {
        handle(e);
    }
}
```

Chaque sens dispose d'une forme bloquante et d'une forme suspendante, et ce sont
des méthodes distinctes — rien n'est implicitement asynchrone :

| Besoin                      | Émetteur                | Récepteur          |
|-----------------------------|-------------------------|--------------------|
| bloquer le fil              | `send(v)`               | `recv()`           |
| suspendre la tâche          | `send_async(v).await`   | `recv_fut().await` |
| ne jamais attendre          | `try_send(v)`           | `try_recv()`       |
| bloquer avec une échéance   | `send_timeout(v, d)`    | —                  |

- **`send`** renvoie `Result<(), SendError<T>>` ; sur un canal borné
  plein, il se met en attente sur un futex jusqu'à ce qu'un récepteur dépile.
- **`send_async`** renvoie un `SendFut<T>` dont la sortie est ce même
  `Result` — s'il est plein, il produit `Pending` et enregistre le waker.
- **`try_send`** renvoie `Result.Err(TrySendError.Full(value))` plutôt
  que d'attendre, en restituant la valeur afin que rien ne soit perdu.
- **`send_timeout`** attend jusqu'à `duration` qu'une place se libère sur un
  canal borné et renvoie `Result.Err(SendError(value))` en cas d'expiration du
  délai ou de fermeture.
- **`recv`** renvoie `Maybe<T>` ; **`try_recv`** renvoie
  `Result<T, TryRecvError>` et répond `TryRecvError.Empty`
  immédiatement. `Receiver<T>` implémente aussi `Future`, `Stream` et
  `AsyncIterator`, si bien que `for await e in rx { ... }` fonctionne directement.
- **`send_cancellable`** et **`recv_cancellable`** acceptent un
  `&CancellationToken` pour l'annulation coopérative.
- **Fermer le canal** fait que les appels `recv` en attente renvoient
  `Maybe.None` et `send` renvoie `Result.Err(SendError(value))` — l'erreur
  restitue la valeur.

### Borné vs non borné {#bounded-vs-unbounded}

Utilisez un canal borné dès qu'un producteur peut dépasser un consommateur :

```verum
let (tx, rx) = bounded<Event>(100);                 // borné
let (tx, rx) = channel<Event>();                    // non borné
```

Un canal non borné n'est approprié que lorsque la profondeur de file est faible par
construction (par ex. un signal par battement de cœur). Un canal non borné
alimenté par un producteur rapide est un **bogue de saturation mémoire** qui n'attend que la
bonne charge.

### Producteurs multiples {#multiple-producers}

`tx.clone()` produit un autre émetteur ; tous les émetteurs alimentent la même
file.

```verum
let (tx, mut rx) = bounded<Event>(100);

for worker_id in 0..N {
    let tx = tx.clone();
    spawn async move {
        let events = produce(worker_id).await;
        for ev in events {
            tx.send_async(ev).await.unwrap();
        }
    };
}
drop(tx);      // libère l'original pour que les N clones == tous les émetteurs disparus à la fin
```

`Sender<T>` implémente `Drop` et `clone` incrémente le même compteur, donc
libérer le dernier émetteur est ce qui signale « plus de données » : le
`recv` du consommateur répond `Maybe.None` une fois la file vidée.

## One-shot — canal de réponse à usage unique {#one-shot-single-use-reply-channel}

```verum
mount core.async.channel.{oneshot, OneshotSender, Sender};

type Job<T> is {
    req:   Request,
    reply: OneshotSender<Result<T, Error>>,
};

async fn with_reply<T>(jobs: &Sender<Job<T>>, req: Request) -> Result<T, Error> {
    let (tx, rx) = oneshot<Result<T, Error>>();
    jobs.send_async(Job { req, reply: tx }).await
        .map_err(|_| Error.new("worker queue closed"))?;
    rx.await.map_err(|_| Error.new("worker dropped"))?
}
```

À utiliser lorsque le récepteur attend **exactement une** réponse à une requête.
Un canal `oneshot` est moins coûteux qu'un canal MPSC de capacité 1.

## Broadcast — diffusion en éventail {#broadcast-fan-out}

```verum
mount core.async.{broadcast_channel};

let (tx, rx_first) = broadcast_channel<ConfigChange>(64);

// `subscribe()` vit sur l'émetteur, et délivre un récepteur supplémentaire.
// Le propre récepteur de la paire est déjà abonné.
let rx_audit = tx.subscribe();

spawn async move {
    let rx = rx_first;
    while let Result.Ok(change) = rx.recv().await {
        apply_config(change);
    }
};

spawn async move {
    let rx = rx_audit;
    while let Result.Ok(change) = rx.recv().await {
        audit(change);
    }
};

// Publier vers tous les abonnés. `send` ici est synchrone : il renvoie
// `Result<Int, BroadcastSendError<T>>`, et l'`Int` indique combien de
// récepteurs le message a atteints.
let reached = tx.send(ConfigChange.Reload).unwrap();
```

Les abonnés qui prennent plus de `capacity` messages de retard reçoivent
`Result.Err(BroadcastRecvError.Lagged(n))` — un type d'erreur différent
du côté MPSC, avec deux variantes, `Closed` et `Lagged(Int)` —
puis reprennent à partir du message le plus ancien encore conservé (utilisez
`broadcast_channel_with(capacity, policy)` avec `LagPolicy` si vous préférez
`DropOldest` ou `DropSlowReceiver`). Stratégies pour gérer le retard :

- **Tolérer** : lisez-le, ignorez le trou, continuez.
- **Abandonner** : sortez de la boucle — l'amont s'attendait à ce que vous suiviez la cadence.
- **Ralentir le producteur** : utilisez un limiteur de débit distinct qui observe la
  progression des abonnés.

## `select` sur plusieurs canaux {#select-over-multiple-channels}

```verum
mount core.async.{Receiver, sleep};

async fn merge(mut a: Receiver<Msg>, mut b: Receiver<Msg>) {
    loop {
        select {
            m = a.recv_fut().await => match m {
                Maybe.Some(msg) => handle_a(msg),
                Maybe.None      => break,
            },
            m = b.recv_fut().await => match m {
                Maybe.Some(msg) => handle_b(msg),
                Maybe.None      => break,
            },
            _ = sleep(5.secs()).await => {
                print("idle");
            }
        }
    }
}
```

`select` scrute chaque branche de manière concurrente ; la première prête l'emporte.
Voir [language/async-concurrency](/fr/docs/language/async-concurrency#select).

## Patron de contre-pression — file de travail bornée {#backpressure-pattern-bounded-work-queue}

Un canal MPSC n'a qu'**un seul** récepteur — `Receiver<T>` n'est pas clonable,
et la déclaration l'indique explicitement. Un pool de workers reçoit donc chacun
son propre canal, et l'alimentateur distribue en tourniquet (round-robin) ; la
contre-pression est identique, car une file de worker pleine suspend
l'alimentateur tout comme le ferait une file partagée.

```verum
mount core.async.{Future};
mount core.async.channel.{bounded, Sender};

async fn process<T, Fut: Future<Output = ()>>(
    items: List<T>,
    workers: Int { self > 0 },
    f: fn(T) -> Fut,
) {
    let mut senders: List<Sender<T>> = List.new();

    nursery {
        // Une file bornée par worker.
        for _ in 0..workers {
            let (tx, rx) = bounded<T>(2);
            senders.push(tx);
            spawn async move {
                while let Maybe.Some(item) = rx.recv_fut().await {
                    f(item).await;
                }
            };
        }

        // Alimentateur — se suspend sur le worker qui est en retard.
        let mut i = 0;
        for item in items {
            senders[i % workers].send_async(item).await.unwrap();
            i = i + 1;
        }

        // Dernier émetteur disparu → la boucle de chaque worker se termine.
        senders.clear();
    }
}
```

La capacité de chaque file plafonne le travail en attente sur ce worker, et
`send_async` suspend lorsque le worker choisi est lent — une
contre-pression naturelle. Utiliser à la place une seule file partagée exigerait
un récepteur que plusieurs tâches puissent lire, ce que ce canal ne fournit
délibérément pas ; voir la recette `select` ci-dessus pour la forme qui fusionne
plusieurs canaux vers un seul consommateur.

## Pub/sub — broadcast avec filtres par sujet {#pub-sub-broadcast-with-topic-filters}

```verum
type TopicMsg is {
    topic: Text,
    body:  List<Byte>,
};

let (tx, _rx) = broadcast_channel<TopicMsg>(1024);

// Abonné avec filtre — un récepteur par abonné, depuis l'émetteur :
let rx = tx.subscribe();
spawn async move {
    while let Result.Ok(msg) = rx.recv().await {
        if msg.topic.starts_with("alerts.") {
            handle_alert(msg);
        }
    }
};
```

Pour un filtrage complexe à fort volume, envisagez un véritable système pub-sub ;
le broadcast de Verum est conçu pour une diffusion légère au sein d'un processus.

## Canal de canaux — requête/réponse {#channel-of-channels-request-reply}

```verum
type Request is {
    body:  List<Byte>,
    reply: OneshotSender<Response>,
};

let (tx, rx) = bounded<Request>(100);

// Worker :
spawn async move {
    while let Maybe.Some(req) = rx.recv_fut().await {
        let resp = process(req.body).await;
        // `OneshotSender.send` consomme l'émetteur et renvoie la valeur
        // dans `Result.Err` si plus personne n'écoute.
        let _ = req.reply.send(resp);
    }
};

// Appelant :
async fn call(tx: &Sender<Request>, body: List<Byte>) -> Response {
    let (reply_tx, reply_rx) = oneshot<Response>();
    tx.send_async(Request { body, reply: reply_tx }).await.unwrap();
    reply_rx.await.unwrap()
}
```

Chaque requête transporte son propre canal de réponse one-shot. Ergonomique ;
passe à l'échelle pour un parallélisme disponible élevé.

## Pièges courants {#pitfalls}

### Lâcher tous les émetteurs sans vider le récepteur {#dropping-every-sender-without-draining-the-receiver}

```verum
let (tx, mut rx) = bounded<T>(10);
drop(tx);
// rx.recv() répond Maybe.None une fois vidé — pas une erreur, simplement EOF
```

C'est le comportement attendu — c'est ainsi que les consommateurs détectent « terminé ». Notez
l'ordre : l'arriéré n'est pas jeté, si bien qu'un consommateur lit encore
tout ce qui est déjà en file avant de voir `Maybe.None`. `rx.close()` est
l'autre extrémité du même interrupteur, pour le cas où c'est le consommateur qui
a terminé.

### Retenir le récepteur pendant un traitement lent par message {#holding-the-receiver-while-doing-slow-work-per-message}

`recv()` bloque tout le fil et `recv_fut().await` met la tâche en attente ;
dans les deux cas, le consommateur ne lit pas pendant qu'il travaille. Si ce travail est
lent *par message*, les producteurs s'accumulent contre la capacité. Déplacez-le
dans une tâche distincte supervisée par une nursery afin que la boucle de réception reste
réactive.

### Les canaux ne sont pas faits pour l'état mutable partagé {#channels-are-not-for-shared-mutable-state}

Ne mettez pas un `Shared<T>` dans un canal comme handle vers de la mémoire partagée.
Pour un état partagé, utilisez directement `Shared<Mutex<T>>`. Les canaux servent à
**transmettre une valeur** d'une tâche à une autre — transfert de propriété,
et non aliasing.

### Broadcast avec un consommateur lent {#broadcast-with-a-slow-consumer}

L'abonné le plus lent d'un canal broadcast plafonne l'utilisation mémoire de
tout le canal (jusqu'à `capacity`). Les consommateurs lents reçoivent
`BroadcastRecvError.Lagged(n)` — `n` est le nombre de messages manqués —
et reprennent à partir du message le plus ancien encore conservé. Si vous ne pouvez pas tolérer
de pertes, donnez à chaque consommateur son propre canal MPSC.

### `drop(tx)` oublié dans les workers {#forgotten-drop-tx-in-workers}

```verum
for _ in 0..4 {
    let tx = tx.clone();
    spawn async move {
        produce(tx).await;
        // manquant : drop(tx); — mais c'est libéré à la sortie de la tâche de toute façon
    };
}
drop(tx);    // libérer le handle principal
```

La sortie de tâche libère les valeurs capturées ; un `drop(tx)` explicite du côté
de l'alimentateur est la manière canonique de signaler la fin de l'entrée aux consommateurs.

## Voir aussi {#see-also}

- **[`stdlib/async`](/fr/docs/stdlib/async)** — API complète des canaux.
- **[Nursery](/fr/docs/cookbook/nursery)** — diffusion supervisée avec
  patrons de parallélisme borné.
- **[Ordonnanceur](/fr/docs/cookbook/scheduler)** — répartition des tâches tenant
  compte des priorités.
- **[Résilience](/fr/docs/cookbook/resilience)** — réessais / coupe-circuits
  superposés aux patrons de canaux.
- **[Tutoriel sur les pipelines asynchrones](/fr/docs/tutorials/async-pipeline)** —
  exemple de format production utilisant les quatre types de canaux.
