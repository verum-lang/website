---
sidebar_position: 1
title: Commandes asynchrones et abonnements
description: "Les effets de bord à la manière de Verum — réifiés, annulables, asynchrones."
locale: "fr"
canonicalId: "stdlib/term/guides/async-commands"
canonicalSha256: "02bfb8d41f5a4fd1"
slug: "/fr/docs/stdlib/term/guides/async-commands"
status: partial
status_detail: "Guide sur Command et Subscription dans core.term.app ; core-tests/term/app/command est stable, tandis que les abonnements et l'exécution complète de la boucle d'événements restent non vérifiés dans INVENTORY.md."
---

# Commandes asynchrones et abonnements {#async-commands-subscriptions}

La dualité `Command` / `Subscription` est ce qui permet à une application TUI de garder `update` pure
tout en effectuant un travail réel — réseau, disque, minuteurs, flux. Cette page est
un guide pratique ; pour les types eux-mêmes, consultez [le motif Elm](../concepts/elm-pattern.md).

## En bref {#tl-dr}

| Vous voulez… | Utilisez ceci |
|---|---|
| Exécuter un thunk synchrone et transformer sa valeur de retour en `Msg` | `perform(thunk)` |
| Lancer une future asynchrone et livrer son résultat sous forme de `Msg` | `task(future)` |
| Plusieurs commandes en parallèle | `batch([c1, c2, c3])` |
| Plusieurs commandes séquentiellement | `sequence([c1, c2, c3])` |
| Minuteur unique → Msg après `d` | `tick(d, \|\| Msg.Timeout)` |
| Tick périodique | `interval(d, \|\| Msg.Tick)` |
| Tick avec horodatage | `every(d, \|t\| Msg.Clock(t))` |
| Recevoir depuis un `Heap<dyn Stream<Item = Msg>>` possédé | `sub_from_stream(stream)` |
| Quitter | `quit()` |

Tout travail asynchrone observe le `CancellationToken` global de l'application — lorsque
l'utilisateur quitte, chaque future disponible est notifiée et se termine proprement.

## Exemple : récupérer des données {#example-fetch-data}

```verum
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
        task(async { Msg.Loaded(fetch_users().await) })
    }

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Load => {
                self.loading = true;
                self.error = None;
                task(async { Msg.Loaded(fetch_users().await) })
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
fn timer_and_stream<Msg>(
    log_stream: Heap<dyn Stream<Item = Msg>>,
    on_tick: fn() -> Msg,
) -> Subscription<Msg> {
    sub_batch([
        interval(Duration.from_millis(60), on_tick),
        sub_from_stream(log_stream),
    ])
}
```

Les deux s'exécutent de manière concurrente ; la boucle draine les messages en tourniquet (round-robin).

## Annulation {#cancellation}

Toutes les tâches lancées depuis `Command.Async`, `Command.Tick` et chaque variante
de `Subscription` observent le `CancellationToken` de l'application. À la sortie :

1. La boucle sort (retourne `Ok(())` ou l'erreur survenue).
2. `cancel_src.cancel()` bascule le jeton.
3. Chaque tâche en cours vérifie `token.is_cancelled()` et retourne de manière anticipée.
4. Leurs clones de `Sender<Msg>` sont libérés, fermant le canal.
5. `model.on_quit()` s'exécute ; le terminal est restauré.

Vous n'avez presque jamais besoin d'écrire une gestion explicite de l'annulation ; tout est déjà câblé.
Si vous faites quelque chose d'exceptionnel (par ex. maintenir une connexion TCP ouverte
après la sortie de l'interface), lancez votre propre tâche avec `core.async.spawn` en dehors
du système de commandes.

## Contre-pression {#backpressure}

Le canal de messages est non borné. Un flux qui produit plus vite que la boucle
ne peut exécuter `update` fera croître le tampon du canal jusqu'à exercer une pression mémoire.
Deux remèdes :

1. **Limiter / lisser à la source.**
   ```verum
   let throttled = raw.throttle(1, Duration.from_millis(50));
   ```

   Pour le type de flux accepté par l'abonnement, voir [Contre-pression](../concepts/event-loop.md#backpressure).
2. **Ignorer les doublons dans `update`.** Si le plus récent `Msg` remplace les
   précédents, ignorez simplement la transition d'état obsolète.

## Tester les commandes asynchrones {#testing-async-commands}

Comme `Command` est une *valeur*, et non un effet, vous pouvez l'inspecter :

```verum
@test
fn increment_starts_no_fetch() {
    let mut m = State.default();
    let cmd = m.update(Msg.Increment);
    assert(cmd.is_noop());
}

@test
fn load_starts_fetch_task() {
    let mut m = State.default();
    let cmd = m.update(Msg.Load);
    match cmd {
        Command.Async(_) => {}
        _ => panic("expected an async command"),
    }
}
```

Passez à un test d'intégration avec un véritable moteur d'exécution lorsque vous souhaitez exercer
le chemin complet.
