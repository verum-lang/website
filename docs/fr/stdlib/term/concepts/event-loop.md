---
sidebar_position: 3
title: La boucle d'événements
description: "Comment les événements circulent depuis termios jusqu'à `update`, et comment les commandes asynchrones effectuent le trajet retour."
locale: "fr"
canonicalId: "stdlib/term/concepts/event-loop"
canonicalSha256: "dc0932bb5ec5c7fd"
slug: "/fr/docs/stdlib/term/concepts/event-loop"
---

# La boucle d'événements {#the-event-loop}

Comprendre la boucle du moteur d'exécution est la clé pour raisonner sur les performances,
l'ordonnancement et la concurrence dans une application TUI. Cette page parcourt un tick de
la boucle de bout en bout.

## Le tick {#the-tick}

```mermaid
sequenceDiagram
    autonumber
    participant U as Utilisateur
    participant K as Noyau (tty)
    participant S as EventStream
    participant L as Boucle principale
    participant M as Model
    participant D as Répartiteur
    participant C as channel&lt;Msg&gt;

    L->>+L: draw(frame) { model.view(frame) }
    L->>C: try_recv (draine jusqu'à 64 msgs)
    C-->>L: msgs
    L->>M: update(msg) par msg drainé
    M-->>L: Command
    L->>D: dispatch(Cmd)
    D->>C: send(msg) depuis l'async lancé
    U->>K: touche pressée
    K->>S: flux d'octets
    L->>S: poll(16ms)
    S-->>L: Event
    L->>M: handle_event(Event) -> Maybe<Msg>
    L->>M: update(msg)
    M-->>L: Command
    L->>D: dispatch(Cmd)
    L->>L: tick suivant
```

Chaque tick effectue **rendu → drain → attente (`poll`)**. Sans charge, la boucle
bloque dans `poll` pendant au plus une trame (16 ms par défaut), puis se débloque sur
un événement ou à l'expiration du délai — produisant une cadence régulière d'environ 60 FPS même
au repos, afin que les `Subscription.interval` se déclenchent à temps.

## Budget d'image {#frame-budget}

Le budget par défaut est de 16 ms (~60 FPS). Pour choisir une cadence différente, vous ne pouvez
(actuellement) l'ajuster qu'en enveloppant l'application et en remplaçant le délai d'attente de `poll` ;
la prochaine version exposera ce paramètre via `AppOptions` passé à `run`.

## Priorité des messages {#message-priority}

Au sein d'un même tick, le drain s'exécute **avant** l'attente d'événement (`poll`). Cela signifie
que les messages produits par `Command.Async` ou par les abonnements arrivent en premier et peuvent
modifier l'état du modèle avant le traitement de la prochaine frappe de l'utilisateur. Le drain est
borné (64 par défaut) afin que même un flux malveillant ou trop verbeux ne puisse pas affamer les entrées.

## Commandes asynchrones — aller-retour {#async-commands-round-trip}

```mermaid
flowchart LR
    update -->|Command.Async(fut)| D[dispatch]
    D -->|spawn_detached| Task
    Task -->|fut.await| Msg2[Valeur Msg]
    Msg2 -->|try_send| C["channel&lt;Msg&gt;"]
    C --> Loop
    Loop -->|update| NewCmd
```

* **`spawn_detached`** de `core.async.task` place la future sur l'exécuteur ;
  la tâche est régie par le même `CancellationToken` que la boucle de l'application.
* **`try_send`** est sans verrou sur le chemin chaud (un simple ajout dans une file MPSC
  + réveil).
* Si l'application est en train de quitter, le jeton passe à l'état annulé et la tâche retourne
  de manière anticipée — aucun message n'est remis à un canal en cours de démontage.

## Abonnements — aller-retour {#subscriptions-round-trip}

Chaque variante de `Subscription` est hissée vers une tâche détachée au démarrage :

| Variante | Corps de la tâche |
|---|---|
| `Interval(d, f)` | `loop { sleep(d).await; tx.try_send(f()) }` |
| `Every(d, f)` | `loop { sleep(d).await; tx.try_send(f(Instant.now())) }` |
| `Once(d, f)` | `sleep(d).await; tx.try_send(f())` |
| `StreamSub(s)` | `for await x in s { tx.try_send(x) }` |
| `Batch([s…])` | lance une tâche détachée par abonnement imbriqué |

Toutes les tâches vérifient `cancel.is_cancelled()` autour de chaque `try_send`, si bien qu'un `Quit`
ou un `Ctrl+C` les arrête proprement.

## Garanties d'ordonnancement {#ordering-guarantees}

* Les commandes produites par un même appel à `update` sont distribuées dans l'ordre où
  vous les avez écrites à l'intérieur de `Batch`/`Sequence`.
* `Sequence(a, b)` garantit que `a` se termine avant que `b` ne démarre.
* `Batch(a, b)` n'offre aucune garantie d'ordre ; l'entrelacement est arbitraire.
* Au sein d'un tick, les messages sont drainés en FIFO depuis le canal.

## Raccourcis globaux {#global-hotkeys}

Indépendamment de `handle_event`, le moteur d'exécution intercepte :

* `Ctrl+C` → arrêt gracieux (comme la réception de SIGINT).
* (Prévu) `Ctrl+Z` → suspension / reprise en coopération avec SIGTSTP/SIGCONT.

Vous ne pouvez pas désactiver cela en surchargeant `handle_event` pour capturer `Ctrl+C` en premier
et l'absorber — les vérifications du moteur d'exécution ont lieu *avant* `handle_event`, il n'est donc
*pas* possible d'empêcher `Ctrl+C` de quitter uniquement via `handle_event`. Une future option `AppOptions { intercept_ctrl_c: false }`
permettra de le configurer.

## Contre-pression {#backpressure}

Le canal par défaut est non borné — des producteurs asynchrones rapides peuvent dépasser le
rythme de drain de la boucle. Si cela pose problème, enveloppez vos producteurs avec les
méthodes `throttle`/`debounce` de `core.async.stream.StreamExt` :

```verum
let throttled = raw_stream.throttle(1, Duration.from_millis(50));
```

`sub_from_stream` prend un `Heap<dyn Stream<Item = Msg>>` possédé. Passez un flux
qui possède déjà ce type. Par exemple, appliquer `Heap.new` au flux limité
issu de `stream_once(7)` produit un tas contenant son type concret.
Passer cette valeur directement à `sub_from_stream` lève `E400`.
