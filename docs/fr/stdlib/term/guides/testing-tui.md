---
sidebar_position: 5
title: Tester les applications TUI
description: "Tests unitaires pour update, tests par instantané pour view et tests d’intégration avec un terminal virtuel."
locale: "fr"
canonicalId: "stdlib/term/guides/testing-tui"
canonicalSha256: "a8f02f15a4983446"
slug: "/fr/docs/stdlib/term/guides/testing-tui"
status: partial
status_detail: "Guide pour tester les modèles core.term et les instantanés Buffer ; core-tests/term/app/command est stable et core-tests/term/app/accessibility est complete, tandis que les suites Layer 3 rendu et boucle d'application complète restent non vérifiées dans INVENTORY.md."
---

# Tester les applications TUI {#testing-tui-applications}

Parce que l’architecture Elm réifie les actions d’exécution à effets de bord sous forme de valeurs `Command` et que
`view` est une fonction pure, les applications TUI Verum se prêtent remarquablement bien aux
tests. Trois couches de tests couvrent l’ensemble de la pile :

## Démarrage rapide {#quick-start}

Exécutez une transition déterministe de modèle directement dans `main()` sans démarrer de backend de terminal :

```verum
mount core.term.app.command.{Command, none};

type Msg is Increment | Decrement;
type Counter is { count: Int };

implement Counter {
    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Increment => { self.count += 1; none() }
            Msg.Decrement => { self.count -= 1; none() }
        }
    }
}

fn main() {
    let mut m = Counter { count: 0 };
    let cmd = m.update(Msg.Increment);
    assert_eq(m.count, 1);
    assert(cmd.is_noop());
    print(f"term testing ok: count={m.count}");
}
```

## 1. Tester unitairement `update` {#1-unit-test-update}

Les deux modèles ci-dessous sont LES VÔTRES, pas ceux de la bibliothèque — un modèle TUI est
n’importe quel enregistrement sur lequel votre `update` est implémenté. `CounterModel` et
`DataModel` sont tous deux entièrement définis ici afin que chaque bloc de test sur cette
page soit autonome :

```verum
mount core.async.poll.Poll;
mount core.async.waker.Context;
mount core.term.app.command.{AppFuture, Command, none, task};
mount core.term.event.{Event, KeyCode};
mount core.term.layout.Rect;
mount core.term.render.Buffer;
mount core.term.style.Style;
mount core.term.widget.{Block, Borders, Line, Paragraph, Widget};

type Msg is Increment | Decrement | Load;

type CounterModel is { count: Int };

implement CounterModel {
    public fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Increment => { self.count += 1; none() }
            Msg.Decrement => { self.count -= 1; none() }
            Msg.Load      => none(),
        }
    }

    public fn handle_event(&self, ev: Event) -> Maybe<Msg> {
        match ev {
            Event.Key(k) if k.code() is KeyCode.Up   => Maybe.Some(Msg.Increment),
            Event.Key(k) if k.code() is KeyCode.Down => Maybe.Some(Msg.Decrement),
            _ => Maybe.None,
        }
    }

    public fn widget(&self) -> Paragraph {
        Paragraph.new().text([Line.raw(" ↑ increment · ↓ decrement ")])
            .block(Block.new().borders(Borders.ALL).title(f" Counter: {self.count} "))
            .style(Style.new())
    }
}

type LoadRowsTask is ();

implement AppFuture<Msg> for LoadRowsTask {
    fn poll_msg(@noescape &mut self, @noescape _cx: &mut Context) -> Poll<Msg> {
        Poll.Ready(Msg.Increment)
    }
}

type DataModel is { rows: List<Text>, loading: Bool };

implement DataModel {
    public fn default() -> DataModel {
        DataModel { rows: [], loading: false }
    }

    public fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Load => {
                self.loading = true;
                task(LoadRowsTask)
            }
            _ => none(),
        }
    }
}

@test
fn increment_bumps_counter() {
    let mut m = CounterModel { count: 0 };
    let cmd = m.update(Msg.Increment);
    assert_eq(m.count, 1);
    assert(cmd.is_noop());
}

@test
fn load_dispatches_async_fetch() {
    let mut m = DataModel.default();
    let cmd = m.update(Msg.Load);
    match cmd {
        Command.Async(_) => {}       // bien — nous avons demandé une tâche
        _ => panic("expected Async"),
    }
}
```

Parce que `update` est pur, vous pouvez dérouler des parcours utilisateur complets à l’aide d’une liste
de `Msg` et vérifier l’état final du modèle — sans aucun mock requis.

## 2. Tester `view` par instantané {#2-snapshot-test-view}

Effectuez le rendu dans un tampon de taille fixe et comparez sa projection en chaîne :

`Frame` n’a pas de constructeur public — un test ne peut pas en construire un — donc un
test par instantané descend d’un niveau, vers le `Buffer` dans lequel un widget effectue son
rendu. `Widget.render(area, buf)` constitue le point d’articulation :

```verum
@test
fn counter_renders_expected_frame() {
    let m = CounterModel { count: 7 };
    let mut buf = Buffer.new(30, 5);
    m.widget().render(Rect.new(0, 0, 30, 5), &mut buf);

    let lines = buf.to_lines();
    assert_eq(lines[0], "╭ Counter: 7 ────────────────╮");
    assert_eq(lines[1], "│ ↑ increment · ↓ decrement  │");
}
```

`Buffer` propose également `from_rect`, `get`, `set_string`, `set_style`,
`fill`, `merge` et `reset`.

:::caution{title="Aucun assistant d’instantané"}
`snapshot_assert` et `core.test.snapshot` n’existent pas — il n’y a pas de
répertoire `core/test/`. Comparez à des littéraux comme ci-dessus, ou écrivez le
fichier vous-même ; rien dans la bibliothèque ne gère le cycle écriture-puis-diff.
:::

## 3. Tests d’intégration avec un terminal virtuel {#3-integration-tests-with-a-virtual-terminal}

:::caution{title="Aucun harnais de terminal virtuel"}
`core.term` fournit sept sous-modules (`raw`, `event`, `style`, `render`,
`layout`, `widget` et `app`). Il ne propose ni module `core.term.testing`, ni
harnais de terminal virtuel, ni exécuteur asynchrone à horloge simulée.
:::

Pour tester en mémoire des allers-retours multi-étapes événement → `Msg` → rendu,
construisez directement des valeurs `Event` avec `KeyEvent.press` (ou décodez des
séquences d’octets brutes via `InputParser` de `core.term.event`), passez-les à
`handle_event` et `update`, puis effectuez le rendu du modèle obtenu dans un `Buffer` :

```verum
mount core.term.event.{Event, KeyCode, KeyEvent};
mount core.term.layout.Rect;
mount core.term.render.Buffer;

@test
fn key_event_updates_and_renders_buffer() {
    let mut m = CounterModel { count: 0 };
    let ev = Event.Key(KeyEvent.press(KeyCode.Up));
    if let Maybe.Some(msg) = m.handle_event(ev) {
        let cmd = m.update(msg);
        assert(cmd.is_noop());
    }
    assert_eq(m.count, 1);

    let mut buf = Buffer.new(30, 5);
    m.widget().render(Rect.new(0, 0, 30, 5), &mut buf);
    assert_eq(buf.to_lines()[0], "╭ Counter: 1 ────────────────╮");
}
```

### Asynchrone déterministe {#deterministic-async}

Comme `core.term.app` ne fournit pas d’exécuteur manuel ni d’horloge simulée,
testez le comportement asynchrone et temporisé en vérifiant les valeurs `Command`
retournées par `update` (`Command.Async`, `Command.Tick`, `Command.Batch`,
`Command.Sequence`) et en testant directement l’`AppFuture<Msg>` sous-jacent ou
les fonctions auxiliaires.

## Ce qu’il faut tester, ce qu’il faut ignorer {#what-to-test-what-to-skip}

À tester :

* Chaque transition `Msg` → état dans `update` (cas nominal + cas limites).
* `view` pour chaque forme significative du modèle (vide, chargement, erreur, rempli).
* Routage des commandes : vérifier que `task(...)` (`Command.Async`) et les autres
  constructeurs de commandes de `core.term.app.command` sont retournés pour les
  bons `Msg`.
* Répartiteurs de touches : associer les entrées `Event` / `KeyEvent` aux `Msg`
  via `handle_event`.

À ne pas tester :

* La boucle d’événements du moteur d’exécution elle-même (faites confiance au framework).
* La sortie exacte en octets des séquences d’échappement (l’algorithme de diff peut changer).
* Les comportements dépendant du temps avec des horloges réelles. Vérifiez la
  `Command` retournée par votre `update` (`Command.Async`, `Command.Tick`) et
  laissez l’attente au moteur d’exécution. Cette vérification est pure et détecte
  une mauvaise transition sans dormir.

## Instantanés en CI {#ci-snapshots}

Versionnez les instantanés de tampons dans git. Lorsque le rendu change intentionnellement,
régénérez manuellement le tampon stocké — il n’existe aucun drapeau de mise à jour des instantanés
aujourd’hui — et le diff dans la PR rend la modification vérifiable
ligne par ligne.
