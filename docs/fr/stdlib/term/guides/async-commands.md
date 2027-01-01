---
sidebar_position: 1
title: Commandes asynchrones et abonnements
description: "Les effets de bord à la manière de Verum — réifiés, annulables, asynchrones."
locale: "fr"
canonicalId: "stdlib/term/guides/async-commands"
canonicalSha256: "34a53845dc1908d9"
slug: "/fr/docs/stdlib/term/guides/async-commands"
status: partial
status_detail: "Guide sur Command et Subscription dans core.term.app ; core-tests/term/app/command est stable et core-tests/term/app/subscription dispose d'une couverture partielle sous l'interpréteur (fabriques et scrutation AppStream), tandis que l'exécution de la boucle d'événements sur un TTY en direct et la parité AOT native sont suivies séparément."
---

# Commandes asynchrones et abonnements {#async-commands-subscriptions}

La dualité `Command` / `Subscription` est ce qui permet à une application TUI de garder `update` pure
tout en effectuant un travail réel — réseau, disque, minuteurs, flux. Cette page est
un guide pratique ; pour les types eux-mêmes, consultez [le motif Elm](../concepts/elm-pattern.md).

## Démarrage rapide {#quick-start}

Composez des commandes parallèles (`batch`) et séquentielles (`sequence`) accompagnées d’abonnements à minuteur (`interval`, `once`, `sub_batch`) :

```verum
mount core.time.Duration;
mount core.term.app.command.{Command, batch, none, quit, sequence};
mount core.term.app.subscription.{
    Subscription, none as sub_none, interval, once, batch as sub_batch,
};

type Msg is Loaded | Tick | Done;

fn emit_tick() -> Msg { Msg.Tick }
fn emit_done() -> Msg { Msg.Done }

fn main() {
    let par: Command<Msg> = batch([none(), quit()]);
    let seq: Command<Msg> = sequence([none(), none()]);
    let sub: Subscription<Msg> = sub_batch([
        sub_none(),
        interval(Duration.from_millis(500), emit_tick),
        once(Duration.from_secs(2), emit_done),
    ]);
    assert(!par.is_noop());
    assert(!seq.is_noop());
    assert(sub is Subscription.Batch(_));
    print("term async commands ok\n");
}
```

## En bref {#tl-dr}

| Vous voulez… | Utilisez ceci |
|---|---|
| Exécuter un thunk synchrone et transformer sa valeur de retour en `Msg` | `perform(thunk)` |
| Lancer une tâche `AppFuture<Msg>` et livrer son résultat sous forme de `Msg` | `task(app_future)` |
| Plusieurs commandes en parallèle | `batch([c1, c2, c3])` |
| Plusieurs commandes séquentiellement | `sequence([c1, c2, c3])` |
| Minuteur unique → Msg après `d` | `tick(d, \|\| Msg.Timeout)` |
| Tick périodique | `interval(d, \|\| Msg.Tick)` |
| Tick avec horodatage | `every(d, \|t\| Msg.Clock(t))` |
| Recevoir depuis un `Heap<dyn AppStream<Msg>>` possédé | `sub_from_stream(stream)` |
| Quitter | `quit()` |

La boucle d'application (`run` et `run_async` dans `core.term.app`) exécute les commandes et les abonnements de manière coopérative dans une unique file `AppPlan` interrogée avec `noop_context()` à chaque trame (jusqu'à 64 pas par plan et par tick). Lorsque le modèle émet `Command.Quit` ou que l'utilisateur appuie sur `Ctrl+C`, la boucle se termine et cesse d'interroger les plans actifs, invoque `model.on_quit()`, restaure le terminal et libère les `AppPlan` restants lorsque la boucle retourne.

## Exemple : récupérer des données {#example-fetch-data}

`task(fut)` accepte tout type implémentant `AppFuture<Msg>` (`fn poll_msg(@noescape &mut self, @noescape cx: &mut Context) -> Poll<Msg>`), et non un simple bloc `async { ... }` (il n'existe pas d'implémentation générique de `Future` vers `AppFuture`) :

```verum
mount core.async.poll.Poll;
mount core.async.waker.Context;
mount core.term.app.command.{AppFuture, Command, none, task};

type FetchUsersTask is { done: Bool };

implement AppFuture<Msg> for FetchUsersTask {
    fn poll_msg(@noescape &mut self, @noescape _cx: &mut Context) -> Poll<Msg> {
        Poll.Ready(Msg.Loaded(fetch_users_sync()))
    }
}

type State is {
    loading: Bool,
    users: List<User>,
    error: Maybe<Text>,
};

type Msg is
    | Load
    | Loaded(Result<List<User>, Text>);

implement Model for State {
    type Msg = Msg;

    fn init(&self) -> Command<Msg> {
        task(FetchUsersTask { done: false })
    }

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Load => {
                self.loading = true;
                self.error = None;
                task(FetchUsersTask { done: false })
            }
            Loaded(Ok(users)) => {
                self.loading = false;
                self.users = users;
                none()
            }
            Loaded(Err(e)) => {
                self.loading = false;
                self.error = Some(e);
                none()
            }
        }
    }

    fn view(&self, f: &mut Frame) { /* … */ }
}
```

* `init` lance la première récupération.
* `update` sur `Load` démarre une autre récupération.
* `Loaded(Ok|Err)` enregistre le résultat. Aucun `.await` dans `update` — uniquement de la
  construction de valeurs.

## Exemple : une horloge {#example-a-clock}

```verum
implement Model for ClockApp {
    type Msg = Msg;
    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Tick(now) => { self.time = now; none() }
        }
    }
    fn subscriptions(&self) -> Subscription<Msg> {
        every(Duration.from_secs(1), |now| Msg.Tick(now))
    }
    fn view(&self, f: &mut Frame) { /* afficher self.time */ }
}
```

## Exemple : combiner minuteur et flux {#example-combining-timer-stream}

```verum
mount core.term.app.subscription.AppStream;

fn timer_and_stream<Msg>(
    log_stream: Heap<dyn AppStream<Msg>>,
    on_tick: fn() -> Msg,
) -> Subscription<Msg> {
    sub_batch([
        interval(Duration.from_millis(60), on_tick),
        sub_from_stream(log_stream),
    ])
}
```

Les deux sont avancés de manière coopérative dans la file `AppPlan` active à chaque trame.

## Annulation et arrêt {#cancellation}

Parce que `run` / `run_async` possèdent directement chaque `AppPlan` actif dans la boucle d'interface (sans lancer de tâches d'arrière-plan détachées ni de canal MPSC), l'arrêt est déterministe :

1. `Command.Quit`, `Ctrl+C`, une fin de fichier en entrée (EOF) ou une erreur d'E/S du terminal provoque la sortie de la boucle et cesse d'interroger les `AppPlan` actifs.
2. `model.on_quit()` s'exécute.
3. `terminal.restore()` quitte le mode brut et restaure l'écran.
4. Les `AppPlan` restants — y compris les nœuds `AppFuture`, `Tick` et `Subscription` en attente — sont libérés lorsque la boucle retourne.

Si vous avez besoin d'E/S non bloquantes en arrière-plan (telles que des requêtes réseau qui ne doivent pas bloquer le tick d'interface), exécutez votre propre tâche avec `core.async.spawn` communiquant via un canal borné et interrogez `try_recv()` à l'intérieur d'un adaptateur `AppFuture` ou `AppStream`.

## Contre-pression {#backpressure}

Chaque `AppPlan` actif est avancé au plus **64 fois par trame**, de sorte qu'un `AppStream` produisant rapidement ne puisse pas affamer le rendu ou la saisie clavier. Gardez toutefois vos implémentations de `AppStream` bornées :

1. **Limitez ou regroupez à l'intérieur de l'adaptateur `AppStream`** (ou lisez depuis un canal borné) afin que `poll_msg_next` retourne `Poll.Pending` une fois le budget de la trame courante épuisé.
   Pour plus de détails sur la boucle d'interrogation coopérative, voir [Contre-pression](../concepts/event-loop.md#backpressure).
2. **Ignorez les doublons dans `update`.** Si le `Msg` le plus récent remplace les précédents, écrasez directement l'état en attente.

## Tester les commandes asynchrones {#testing-async-commands}

Comme `Command` est une *valeur*, et non un effet, vous pouvez l'inspecter :

```verum
@test
fn loaded_starts_no_fetch() {
    let mut m = State { loading: true, users: [], error: None };
    let cmd = m.update(Msg.Loaded(Result.Ok([])));
    assert(!m.loading);
    assert(cmd.is_noop());
}

@test
fn load_starts_fetch_task() {
    let mut m = State { loading: false, users: [], error: None };
    let cmd = m.update(Msg.Load);
    match cmd {
        Command.Async(_) => {}
        _ => panic("expected an async command"),
    }
}
```

Passez à un test d'intégration avec un véritable moteur d'exécution lorsque vous souhaitez exercer
le chemin complet.
