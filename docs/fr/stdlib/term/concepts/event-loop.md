---
sidebar_position: 3
title: La boucle d'événements
description: "Comment les événements circulent depuis termios jusqu'à update, et comment les commandes asynchrones effectuent le trajet retour."
locale: "fr"
canonicalId: "stdlib/term/concepts/event-loop"
canonicalSha256: "3f47f7f8137b9321"
slug: "/fr/docs/stdlib/term/concepts/event-loop"
status: partial
status_detail: "Guide conceptuel de la boucle d'événements de core.term ; core-tests/term/app/command est stable, core-tests/term/app/accessibility est complete, et core-tests/term/event/{keys, types} ainsi que app/prompt réussissent sous l'interpréteur (partial), tandis que l'exécution complète de la boucle sur TTY réel nécessite une validation distincte."
---

# La boucle d'événements {#the-event-loop}

Comprendre la boucle du moteur d'exécution est la clé pour raisonner sur les performances,
l'ordonnancement et la concurrence dans une application TUI. Cette page parcourt un tick de
la boucle de bout en bout.

## Démarrage rapide {#quick-start}

Construisez des entrées `Event.Key` et `Event.Resize` et inspectez leurs méthodes de classification :

```verum
mount core.term.event.keys.{KeyCode};
mount core.term.event.types.{Event, KeyEvent, ResizeEvent};

fn main() {
    let esc = KeyEvent.press(KeyCode.Escape);
    let key_ev = Event.Key(esc);
    let resize_ev = Event.Resize(ResizeEvent.new(100, 30));
    assert(esc.is_escape());
    assert(key_ev.is_key());
    assert(resize_ev.is_resize());
    print(f"term event loop ok: {resize_ev.is_resize()}");
}
```

## Le tick {#the-tick}

```mermaid
sequenceDiagram
    autonumber
    participant U as Utilisateur
    participant K as Noyau (tty)
    participant S as EventStream
    participant L as Boucle principale
    participant Q as File AppPlan
    participant M as Model

    L->>+L: draw(frame) { model.view(frame) }
    L->>Q: exécuter les plans actifs (jusqu'à 64 pas / plan, noop_context)
    Q-->>L: Msg prêt
    L->>M: update(msg)
    M-->>L: Command
    L->>Q: enfiler AppPlan
    U->>K: touche pressée
    K->>S: flux d'octets
    L->>S: poll_result(16ms)
    S-->>L: Event
    L->>M: handle_event(Event) -> Maybe<Msg>
    L->>M: update(msg)
    M-->>L: Command
    L->>Q: enfiler AppPlan
    L->>L: tick suivant
```

Chaque tick effectue **rendu → avancement des plans actifs → attente (`poll`)**.
Sans charge, `run_loop` bloque dans `events.poll_result(frame_budget)` pendant
au plus une trame (16 ms), puis se débloque sur un événement ou à l’expiration
du délai — produisant une cadence régulière d’environ 60 FPS même au repos,
afin que les minuteurs `Subscription.Interval` et `Once` se déclenchent à
l’heure.

## Budget d'image {#frame-budget}

Le budget d’image est fixé à 16 ms (~60 FPS) dans `run` et `run_async`. Les
applications nécessitant un autre délai d’attente pilotent directement
`Terminal` et `EventStream.poll_result`.

## Priorité des messages {#message-priority}

Au sein d’un même tick, les plans actifs de commandes et d’abonnements avancent
**avant** l’attente d’événement. Les messages produits par `Command.Async`, les
minuteurs ou les flux mettent donc à jour l’état du modèle avant le traitement
de la prochaine frappe utilisateur. Chaque plan est plafonné à 64 étapes par
tick afin qu’un producteur actif ne puisse pas affamer l’entrée du terminal.

## Commandes asynchrones — aller-retour {#async-commands-round-trip}

```mermaid
flowchart LR
    update -->|"Command.Async(fut)"| P["File AppPlan"]
    P -->|poll_msg| F["AppFuture&lt;Msg&gt;"]
    F -->|"Poll.Ready(msg)"| M["Model.update"]
    M -->|Command| P
```

* `Command.Async` encapsule un `Heap<dyn AppFuture<Msg>>` (construit via
  `task(fut)` de `core.term.app.command`), interrogé de façon coopérative à
  chaque tick dans `run_loop` avec `noop_context()`.
* Lorsque `poll_msg` renvoie `Poll.Ready(msg)`, le message est transmis
  directement à `model.update(msg)` et toute commande résultante rejoint la
  file des plans actifs.
* Sur `Command.Quit` ou `Ctrl+C`, `run_loop` sort de la boucle de ticks,
  appelle `model.on_quit()` et restaure le terminal avec `terminal.restore()`.

## Abonnements — aller-retour {#subscriptions-round-trip}

`model.subscriptions()` est enregistré comme `AppPlan` actif au démarrage :

| Variante | Comportement à l’exécution |
|---|---|
| `Interval(d, f)` | Consulte l’horloge monotone `Instant.now()` à chaque tick et émet `f()` dès que `d` s’est écoulé |
| `Every(d, f)` | Identique à `Interval`, en transmettant l’`Instant` du tick à `f(now)` |
| `Once(d, f)` | Émet `f()` une seule fois après `d` puis se termine |
| `StreamSub(s)` | Interroge `Heap<dyn AppStream<Msg>>` via `poll_msg_next` et émet les éléments jusqu’à `Maybe.None` |
| `Batch([s…])` | Déploie les abonnements enfants comme nœuds de travail concurrents dans le plan |

Lorsque `Command.Quit` ou `Ctrl+C` interrompt la boucle, les plans actifs
cessent d'être interrogés, `model.on_quit()` et `terminal.restore()` s'exécutent,
puis les plans restants sont libérés au retour de la boucle.

## Garanties d'ordonnancement {#ordering-guarantees}

* Les commandes produites par un même appel à `update` sont mises en file dans
  l’ordre écrit à l’intérieur de `Batch`/`Sequence`.
* `Sequence(a, b)` garantit que `a` se termine avant que `b` ne démarre.
* `Batch(a, b)` déploie les commandes enfants sans ordre strict d’achèvement.
* Au sein d’un tick, les nœuds prêts sont traités en FIFO dans la limite de
  64 étapes par plan.

## Raccourcis globaux {#global-hotkeys}

Indépendamment de `handle_event`, le moteur d’exécution intercepte :

* `Ctrl+C` → arrêt gracieux (sort de la boucle, appelle `model.on_quit()` et
  restaure le terminal).
* La suspension / reprise par `Ctrl+Z` en coopération avec `SIGTSTP`/`SIGCONT`
  n’est pas implémentée.

La vérification de `Ctrl+C` s’exécute *avant* `handle_event` et est
inconditionnelle, si bien que `handle_event` ne peut pas la supprimer.

## Contre-pression {#backpressure}

Comme chaque plan actif avance jusqu’à 64 fois par tick, des flux rapides
peuvent saturer leur budget par tick. Enveloppez les producteurs à haute
fréquence avec `throttle`/`debounce` de `core.async.stream.StreamExt` :

```verum
let throttled = raw_stream.throttle(1, Duration.from_millis(50));
```

`sub_from_stream` prend un `Heap<dyn AppStream<Msg>>` possédé. Passez un flux
qui possède déjà ce type d’objet trait. Par exemple, appliquer `Heap.new` au
flux limité issu de `stream_once(7)` produit un tas contenant son type
concret ; passer cette valeur directement à `sub_from_stream` lève `E400`.
