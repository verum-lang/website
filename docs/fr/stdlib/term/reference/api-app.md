---
sidebar_position: 2
title: "Référence API — framework applicatif"
description: "Model, Command, Subscription, run, run_async, invites interactives et marqueurs d’accessibilité OSC 133."
status: partial
status_detail: "core-tests/term/app/accessibility est complete et core-tests/term/app/command est stable sous l’interpréteur ; core-tests/term/app/{app, prompt, subscription} disposent d’une couverture partielle sous l’interpréteur, tandis que l’exécution de la boucle d’événements sur un TTY en direct et la parité AOT native sont suivies séparément."
locale: "fr"
canonicalId: "stdlib/term/reference/api-app"
canonicalSha256: "6ee9891e9412f363"
slug: "/fr/docs/stdlib/term/reference/api-app"
---

# Référence API — framework applicatif {#api-reference-application-framework}

Tous les types et fonctions de la couche 6 résident dans `core.term.app` (implémentés à travers `core.term.app.{app, command, subscription, prompt, accessibility}`).

## Démarrage rapide {#quick-start}

Construisez et combinez des valeurs `Command<Msg>` et `Subscription<Msg>` typées avec `none()`, `quit()`, `.and(...)`, `interval(...)` et `sub_batch(...)` :

```verum
mount core.time.Duration;
mount core.term.app.command.{Command, none, quit};
mount core.term.app.subscription.{
    Subscription, none as sub_none, interval, batch as sub_batch,
};

type Msg is Inc | Tick | Stop;

fn emit_tick() -> Msg { Msg.Tick }

fn main() {
    let c0: Command<Msg> = none();
    let c1: Command<Msg> = quit();
    let combined = c0.and(c1);
    assert(none<Msg>().is_noop());
    assert(!combined.is_noop());

    let sub: Subscription<Msg> = sub_batch([
        sub_none(),
        interval(Duration.from_millis(250), emit_tick),
    ]);
    assert(sub is Subscription.Batch(_));
    print("term app command + subscription ok\n");
}
```

## Protocole `Model` {#model-protocol}

```verum
public type Model is protocol {
    type Msg;

    fn init(@noescape &self) -> Command<Self.Msg> { Command.Noop }
    fn update(@noescape &mut self, msg: Self.Msg) -> Command<Self.Msg>;
    fn view(@noescape &self, @noescape frame: &mut Frame);
    fn handle_event(@noescape &self, event: Event) -> Maybe<Self.Msg> { Maybe.None }
    fn subscriptions(@noescape &self) -> Subscription<Self.Msg> { Subscription.None }
    fn on_quit(@noescape &mut self) {}
};
```

## `AppMessage<Msg>` {#appmessage}

Enveloppe de message interne transmise à la boucle d’exécution (les
implémentations `Model` utilisateur n’observent que `Self.Msg`) :

```verum
public type AppMessage<Msg> is
    | User(Msg)
    | TermEvent(Event)
    | Tick(Instant)
    | Quit;
```

## `Command<Msg>` {#command}

```verum
public type AppFuture<Msg> is protocol {
    fn poll_msg(@noescape &mut self, @noescape cx: &mut Context) -> Poll<Msg>;
};

public type Command<Msg> is
    | Noop
    | Perform(fn() -> Msg)
    | Async(Heap<dyn AppFuture<Msg>>)
    | Batch(List<Command<Msg>>)
    | Sequence(List<Command<Msg>>)
    | Tick(Duration, fn() -> Msg)
    | Quit;

// Constructeurs en fonctions libres (réexportés par core.term.app)
public fn none<Msg>() -> Command<Msg>;
public fn perform<Msg>(f: fn() -> Msg) -> Command<Msg>;
public fn task<Msg, F: AppFuture<Msg>>(fut: F) -> Command<Msg>;
public fn batch<Msg>(cmds: List<Command<Msg>>) -> Command<Msg>;
public fn sequence<Msg>(cmds: List<Command<Msg>>) -> Command<Msg>;
public fn tick<Msg>(delay: Duration, f: fn() -> Msg) -> Command<Msg>;
public fn quit<Msg>() -> Command<Msg>;

// Combinateurs
implement<Msg> Command<Msg> {
    public fn is_noop(&self) -> Bool;
    public fn and(self, other: Command<Msg>) -> Command<Msg>;   // diffusion ; absorbe Noop
    public fn then(self, other: Command<Msg>) -> Command<Msg>;  // série ; aplatit Sequence
}
```

## `Subscription<Msg>` {#subscription}

```verum
public type AppStream<Msg> is protocol {
    fn poll_msg_next(@noescape &mut self, @noescape cx: &mut Context) -> Poll<Maybe<Msg>>;
};

public type Subscription<Msg> is
    | None
    | Interval(Duration, fn() -> Msg)
    | Every(Duration, fn(Instant) -> Msg)
    | Once(Duration, fn() -> Msg)
    | StreamSub(Heap<dyn AppStream<Msg>>)
    | Batch(List<Subscription<Msg>>);

// Constructeurs en fonctions libres tels que réexportés par `core.term.app` :
public fn sub_none<Msg>() -> Subscription<Msg>;
public fn interval<Msg>(period: Duration, f: fn() -> Msg) -> Subscription<Msg>;
public fn every<Msg>(period: Duration, f: fn(Instant) -> Msg) -> Subscription<Msg>;
public fn once<Msg>(delay: Duration, f: fn() -> Msg) -> Subscription<Msg>;
public fn sub_from_stream<Msg>(s: Heap<dyn AppStream<Msg>>) -> Subscription<Msg>;
public fn sub_batch<Msg>(subs: List<Subscription<Msg>>) -> Subscription<Msg>;
```

:::note{title="Alias des constructeurs d’abonnements dans core.term.app"}
`core.term.app.subscription` définit `none`, `from_stream` et `batch`. Le module chapeau `core.term.app` les réexporte sous les noms **`sub_none`**, **`sub_from_stream`** et **`sub_batch`** afin d’éviter toute collision avec `core.term.app.command.{none, batch}`.
:::

## Points d’entrée {#entry-points}

```verum
/// Point d’entrée synchrone — exécute la boucle de scrutation coopérative `AppPlan`
/// (`noop_context()`) avec l’entrée synchrone `EventStream`.
public fn run<M: Model>(model: M) -> IoResult<()>;

/// Point d’entrée asynchrone — enveloppe `async fn` déléguant à la même boucle
/// de scrutation synchrone (bloque actuellement le thread appelant sans céder la main).
public async fn run_async<M: Model>(model: M) -> IoResult<()>;
```

## Invites {#prompts}

```verum
public fn confirm(message: Text) -> IoResult<Bool>;
public fn select(message: Text, options: &List<Text>) -> IoResult<Maybe<Int>>;
public fn input(message: Text) -> IoResult<Text>;
public fn multi_select(message: Text, options: &List<Text>) -> IoResult<List<Int>>;
public fn password(message: Text) -> IoResult<Text>;
```

Une invite interactive effectue le rendu d’un cadre avant de lire les événements clavier depuis l’entrée standard et restaure le terminal à la sortie. Les erreurs de configuration, de dessin, d’entrée et de restauration du terminal se propagent via `IoResult`.

- `select` et `multi_select` renvoient des indices indexés à zéro ; une liste d’options vide renvoie immédiatement `Maybe.None` ou une liste vide sans ouvrir le terminal. Appuyer sur Échap annule avec le même résultat vide.
- Dans `confirm`, Entrée, Échap, `n` et `N` répondent `false` ; `y` et `Y` répondent `true`.
- `input` et `password` utilisent l’approximation des frontières de graphèmes (déplaçant et supprimant un caractère de base avec sa marque combinante, et affichant un glyphe de masque par grappe dans `password`). Entrée valide ; Échap renvoie un texte vide.
- Parce qu’Échap, les combinaisons Alt et les séquences de flèches partagent l’octet initial `0x1B`, le lecteur d’invite attend jusqu’à 30 ms un octet suivant avant de traiter un Échap isolé comme une annulation.

## Accessibilité (`core.term.app.accessibility`) {#accessibility-core-term-app-accessibility}

`core.term.app` réexporte `SemanticZone`, `Politeness` et `write_semantic_zone`. Les quatre assistants pratiques `mark_*` s’importent directement depuis `core.term.app.accessibility` :

```verum
public type SemanticZone is
    | Prompt
    | CommandInput
    | CommandOutput
    | CommandEnd { public exit_code: Int }
    | Region { public role: Text, public label: Text }
    | Live { public politeness: Politeness };

public type Politeness is Off | Polite | Assertive;

public fn write_semantic_zone(writer: &mut (dyn EscapeWriter), zone: SemanticZone) -> IoResult<()>;
public fn mark_prompt_start(writer: &mut (dyn EscapeWriter)) -> IoResult<()>;
public fn mark_command_input(writer: &mut (dyn EscapeWriter)) -> IoResult<()>;
public fn mark_command_output(writer: &mut (dyn EscapeWriter)) -> IoResult<()>;
public fn mark_command_end(writer: &mut (dyn EscapeWriter), exit_code: Int) -> IoResult<()>;
```

Ces fonctions émettent des séquences OSC 133 exploitées par les shells et émulateurs de terminal (iTerm2, WezTerm, Ghostty, Kitty) pour le saut d’invite, la sélection de sortie de commande et la navigation par lecteur d’écran.
