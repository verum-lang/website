---
sidebar_position: 2
title: Le motif Elm
description: "Modèle / mise à jour / vue / abonnements en Verum, avec intégration asynchrone complète."
locale: "fr"
canonicalId: "stdlib/term/concepts/elm-pattern"
canonicalSha256: "2ca7c0be08c31d84"
slug: "/fr/docs/stdlib/term/concepts/elm-pattern"
status: partial
status_detail: "Guide conceptuel de l'architecture Model / Command / Subscription de core.term.app ; core-tests/term/app/command est stable et core-tests/term/app/accessibility est complete, tandis que la boucle d'événements complète et les invites restent non vérifiées dans INVENTORY.md."
---

# Le motif Elm en Verum {#the-elm-pattern-in-verum}

Le framework TUI de Verum est construit autour de The Elm Architecture (TEA) : une fonction
de transition d'état pure, une fonction de vue pure et une description réifiée
des actions d'exécution à effets de bord (commandes) que le moteur d'exécution doit accomplir
— distinctes des propriétés de calcul à la compilation de Verum. TEA n'est pas un simple choix
stylistique — c'est ce qui permet au framework de vous offrir une concurrence structurée,
des tests déterministes et une annulation sûre sans effort supplémentaire.

```mermaid
flowchart LR
    subgraph Runtime
      E["Event<br/>Clavier / Souris / Redimensionnement"] --> H["handle_event"]
      H --> Msg
      Msg --> U["update(self, msg)"]
      U --> Cmd[Command]
      U --> State[(Nouvel état)]
      Cmd --> Disp["dispatch<br/>Sync · Async · Tick · Batch · Sequence"]
      Disp --> Msg
      Sub["Subscription<br/>Interval · Stream · Signal"] --> Msg
      State --> V[view]
      V --> F[(Frame)]
      F --> R[Rendu]
    end
```

## Le protocole `Model` {#the-model-protocol}

```verum
public type Model is protocol {
    type Msg;

    fn init(&self) -> Command<Self.Msg> { none() }
    fn update(&mut self, msg: Self.Msg) -> Command<Self.Msg>;
    fn view(&self, frame: &mut Frame);
    fn handle_event(&self, event: Event) -> Maybe<Self.Msg> { None }
    fn subscriptions(&self) -> Subscription<Self.Msg> { Subscription.None }
    fn on_quit(&mut self) {}
};
```

Seules `update` et `view` sont obligatoires. Les autres méthodes disposent de valeurs par défaut pertinentes.

### `init` {#init}

Retourne la première `Command` à distribuer au démarrage. Utilisez-la pour charger
l'état persisté, préchauffer des caches ou enregistrer un tick d'accueil ponctuel.

### `update` {#update}

Doit être **pure**. À partir d'un `Msg`, met à jour `self` et retourne une `Command`
décrivant *ce que le moteur d'exécution doit faire ensuite*. N'effectuez pas d'E/S ici ;
réifiez-les sous forme de `Command.Async(future)` ou `Command.Tick(duration, msg)`.

### `view` {#view}

Doit être **pure** et **déterministe** par rapport à `self`. Appelée au plus une fois par
trame ; aucune mutation en dehors de la `Frame` fournie.

### `handle_event` {#handleevent}

Transforme un `Event` de bas niveau en un `Msg` de haut niveau. Retournez `None` pour ignorer
l'événement. Cette méthode est également l'endroit idéal pour filtrer les événements qui ne vous
intéressent pas — par ex. retourner `None` pour `Event.Mouse(_)` lorsque votre application est
uniquement pilotée au clavier.

### `subscriptions` {#subscriptions}

Décrit de manière déclarative les sources de messages que le moteur d'exécution doit maintenir actives pour
vous : minuteurs, flux, gestionnaires de signaux. Chaque `Subscription` retournée est
hissée vers une tâche détachée qui observe le `CancellationToken` global.

### `on_quit` {#onquit}

Invoquée après la sortie de la boucle d'événements et avant la restauration du terminal.
Utilisez-la pour vider les tampons d'état, journaliser un résumé final, etc.

## Commandes — actions d'exécution sortantes {#commands-out-going-effects}

```verum
public type Command<Msg> is
    | Noop
    | Perform(fn() -> Msg)                          // thunk synchrone
    | Async(Heap<dyn AppFuture<Msg>>)         // future asynchrone
    | Batch(List<Command<Msg>>)                     // exécution parallèle en éventail
    | Sequence(List<Command<Msg>>)                  // chaîne séquentielle
    | Tick(Duration, fn() -> Msg)                   // thunk différé
    | Quit;                                         // quitter le moteur d'exécution
```

### Constructeurs {#builders}

| Fabrique | Exemple |
|---|---|
| `none()` | `none()` |
| `perform(thunk)` | `perform(\|\| Msg.Loaded(read_file()))` |
| `task(fut)` | `task(async { fetch(url).await })` |
| `batch([a, b])` | lance les deux en parallèle |
| `sequence([a, b])` | `a` se termine avant que `b` ne démarre |
| `tick(Duration.from_millis(500), \|\| Msg.Timeout)` | exécution unique |
| `quit()` | arrêt gracieux |

### Combinateurs {#combinators}

`Command` fournit un DSL de style applicatif :

```verum
let c = task(load_profile())
    .and(task(load_friends()))          // en parallèle
    .then(perform(|| Msg.Ready));       // séquentiel
```

`and` absorbe `Noop` et aplatit les `Batch` imbriqués ; `then` aplatit les
`Sequence` imbriquées. Les deux préservent la sémantique d'ordonnancement.

## Abonnements — flux entrants {#subscriptions-incoming-streams}

```verum
public type Subscription<Msg> is
    | None
    | Interval(Duration, fn() -> Msg)
    | Every(Duration, fn(Instant) -> Msg)
    | Once(Duration, fn() -> Msg)
    | StreamSub(Heap<dyn AppStream<Msg>>)
    | Batch(List<Subscription<Msg>>);
```

Pour un tick d'animation toutes les 60 ms, passez un rappel de type `fn() -> Msg`
à `interval(Duration.from_millis(60), on_tick)`.
Pour combiner une horloge et un observateur du système de fichiers, passez le flux possédé par l'observateur à l'abonnement.

```verum
fn clock_and_watcher<Msg>(
    watcher: Heap<dyn Stream<Item = Msg>>,
    on_clock: fn(Instant) -> Msg,
) -> Subscription<Msg> {
    sub_batch([
        every(Duration.from_secs(1), on_clock),
        sub_from_stream(watcher),
    ])
}
```

## Modèle d'exécution {#execution-model}

En interne, `run(model)` exécute `block_on(run_async(model))`. La version asynchrone
crée un `CancellationTokenSource`, un canal MPSC non borné de `Msg`,
lance la commande initiale sur le moteur d'exécution et entre dans la boucle d'événements :

```mermaid
flowchart LR
    R[Rendu] --> D[Drain<br/>try_recv ×N]
    D --> P[Attente d'événement<br/>budget 16 ms]
    P --> R
    P --> U[update sur Event→Msg]
    U --> Disp[Distribuer Cmd]
    Disp --> D
```

Le drain est borné par tick (64 messages par défaut) afin d'éviter qu'un flot de messages
n'affame le rendu. Le budget de trame est par défaut de 16 ms (≈ 60 FPS).

À la sortie — `Command.Quit`, `Ctrl+C`, ou une méthode `view` qui a levé une erreur — le moteur d'exécution :

1. annule le `CancellationToken` (tous les abonnements et commandes asynchrones se réveillent
   et observent l'annulation lors de leur prochaine vérification) ;
2. invoque `model.on_quit()` ;
3. restaure l'état du terminal (sortie de l'écran alternatif, désactivation du mode brut, réaffichage du curseur) ;
4. retourne l'`IoResult<()>` de la boucle à l'appelant.

## Tester `update` {#testing-update}

Comme `update` est pure, les tests unitaires sont triviaux :

```verum
@test
fn increments_counter() {
    let mut m = CounterModel { counter: 0 };
    let cmd = m.update(Msg.Increment);
    assert_eq(m.counter, 1);
    assert(cmd.is_noop());
}
```

La fonction `view` est tout aussi testable face à un `Frame`/`Buffer` simulé.
Les tests par instantané comparent le `Buffer.to_lines()` résultant à une sortie attendue
enregistrée dans le dépôt — consultez le [guide de test](../guides/testing-tui.md).
