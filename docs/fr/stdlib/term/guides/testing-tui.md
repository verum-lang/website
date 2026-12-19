---
sidebar_position: 5
title: Tester les applications TUI
description: "Tests unitaires pour `update`, tests par instantané pour `view` et tests d’intégration avec un terminal virtuel."
locale: "fr"
canonicalId: "stdlib/term/guides/testing-tui"
canonicalSha256: "1ca0ea433fcdc824"
slug: "/fr/docs/stdlib/term/guides/testing-tui"
---

# Tester les applications TUI {#testing-tui-applications}

Parce que l’architecture Elm réifie tous les effets sous forme de valeurs `Command` et que
`view` est une fonction pure, les applications TUI Verum se prêtent remarquablement bien aux
tests. Trois couches de tests couvrent l’ensemble de la pile :

## 1. Tester unitairement `update` {#1-unit-test-update}

Les deux modèles ci-dessous sont LES VÔTRES, pas ceux de la bibliothèque — un modèle TUI est
n’importe quel enregistrement sur lequel votre `update` est implémenté. `CounterModel` est
introduit sur la page du modèle ; `DataModel` est le second utilisé par ce fichier, et il est
entièrement défini ici afin que le bloc soit autonome :

```verum
type DataModel is { rows: List<Text>, loading: Bool };

implement DataModel {
    public fn default() -> DataModel {
        DataModel { rows: [], loading: false }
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
    assert_eq(lines[0], "╭─ Counter: 7 ──────────────╮");
    assert_eq(lines[2], "│ ↑ increment · ↓ decrement │");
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

:::caution{title="Non livré"}
Rien de cette section n’existe actuellement. `VirtualTerminal`, `ManualRuntime`,
`type_keys`, `expect_row`, `run_one_frame` et
`block_on_with_fake_clock` sont absents de `core/`. La recherche dans les sources
pour cette surface de test envisagée est :

```
grep -rlE 'VirtualTerminal|ManualRuntime|type_keys|expect_row|\
run_one_frame|block_on_with_fake_clock' core/ --include='*.vr' | wc -l   # 0
```

La forme ci-dessous montre à quoi
ressemblerait un tel harnais de test ; aujourd’hui, les couches 1 et 2 constituent
toute l’histoire, et elles couvrent plus qu’il n’y paraît parce que
`update` est pur et que `view` effectue son rendu dans un `Buffer` que vous possédez.
:::

Pour les tests qui nécessitent de véritables allers-retours événement → Msg → rendu, pilotez un
terminal simulé :

```verum
// FORME UNIQUEMENT — aucun de ces noms n’existe ; voir l’avertissement ci-dessus.
let mut vt = VirtualTerminal.new(80, 24);
let mut app = MyModel.new();

vt.type_keys("hello\n");
vt.run_one_frame(&mut app);
vt.expect_row(0).contains("Hello, hello!");

vt.paste("pasted text");
vt.run_one_frame(&mut app);
vt.expect_row(1).contains("pasted text");
```

Un tel `VirtualTerminal` POSSÉDERAIT un `EscapeWriter` en mémoire, un faux
`EventStream` et un `Buffer`, de sorte qu’en lui fournissant des événements et en exécutant
des battements d’horloge, il reproduirait de manière déterministe la vraie boucle de terminal. Il n’existe pas de
module `core.term.testing` aujourd’hui — l’ensemble de `core/term` se compose de `app`,
`event`, `layout`, `raw`, `render`, `style` et `widget`.

### Asynchrone déterministe {#deterministic-async}

Pour tester `Command.Async`, remplacez l’exécuteur du moteur d’exécution par un
exécuteur manuel :

```verum
// FORME UNIQUEMENT — `ManualRuntime` et `block_on_with_fake_clock`
// n’existent pas non plus.
let mut rt = ManualRuntime.new();
let (done_rx, result) = rt.block_on_with_fake_clock(
    run_async(my_model),
    |events| {
        events.push(Msg.Tick(Instant.from_nanos(0)));
        events.push(Msg.Tick(Instant.from_nanos(0) + Duration.from_secs(1)));
    },
);
```

Un tel `ManualRuntime` NE planifierait jamais de véritables temporisateurs, et `sleep(d)`
RETOURNERAIT instantanément avec l’horloge simulée avancée de `d`. Le
temps verbal compte : rien dans `core/` ne fait cela aujourd’hui.

## Ce qu’il faut tester, ce qu’il faut ignorer {#what-to-test-what-to-skip}

À tester :

* Chaque transition `Msg` → état dans `update` (cas nominal + cas limites).
* `view` pour chaque forme significative du modèle (vide, chargement, erreur, rempli).
* Routage des commandes : vérifier que `Command.task` est retourné pour les bons
  `Msg` et avec les bonnes entrées.
* Répartiteurs de touches : associer les combinaisons de touches aux `Msg`.

À ne pas tester :

* La boucle d’événements du moteur d’exécution elle-même (faites confiance au framework).
* La sortie exacte en octets des séquences d’échappement (l’algorithme de diff peut changer).
* Les comportements dépendant du temps avec des horloges réelles. Il n’existe pas de fausse horloge
  à invoquer — `ManualRuntime` est la forme esquissée ci-dessus, pas un
  type que vous pouvez nommer — donc vérifiez plutôt la `Command` que votre `update`
  RETOURNE (`Command.Async`, `Command.Tick`) et laissez l’attente au
  moteur d’exécution. Cette vérification est pure, et c’est elle qui détecte une
  mauvaise transition ; un test qui dort réellement ne détecte rien de plus.

## Instantanés en CI {#ci-snapshots}

Versionnez les instantanés de tampons dans git. Lorsque le rendu change intentionnellement,
régénérez manuellement le tampon stocké — il n’existe aucun drapeau de mise à jour des instantanés
aujourd’hui — et le diff dans la PR rend la modification vérifiable
ligne par ligne.
