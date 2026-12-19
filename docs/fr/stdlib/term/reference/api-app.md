---
sidebar_position: 2
title: "Référence API — framework applicatif"
description: "Framework applicatif : Model, Command, Subscription, run et run_async."
locale: "fr"
canonicalId: "stdlib/term/reference/api-app"
canonicalSha256: "1e5f02e46a6ccad6"
slug: "/fr/docs/stdlib/term/reference/api-app"
---

# Référence API — framework applicatif {#api-reference-application-framework}

Tous les symboles se trouvent dans `core.term.app` ; la plupart sont réexportés depuis
`core.term.app.*`.

## Protocole `Model` {#model-protocol}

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

## `Command<Msg>` {#command}

```verum
public type Command<Msg> is
    | Noop
    | Perform(fn() -> Msg)
    | Async(Heap<dyn Future<Output = Msg>>)
    | Batch(List<Command<Msg>>)
    | Sequence(List<Command<Msg>>)
    | Tick(Duration, fn() -> Msg)
    | Quit;

// constructeurs
public fn none<Msg>() -> Command<Msg>
public fn perform<Msg>(f: fn() -> Msg) -> Command<Msg>
public fn task<Msg, F: Future<Output = Msg>>(fut: F) -> Command<Msg>
public fn batch<Msg>(cmds: List<Command<Msg>>) -> Command<Msg>
public fn sequence<Msg>(cmds: List<Command<Msg>>) -> Command<Msg>
public fn tick<Msg>(delay: Duration, f: fn() -> Msg) -> Command<Msg>
public fn quit<Msg>() -> Command<Msg>

// combinateurs
implement<Msg> Command<Msg> {
    fn is_noop(&self) -> Bool
    fn and(self, other: Command<Msg>) -> Command<Msg>    // diffusion en parallèle ; absorbe Noop
    fn then(self, other: Command<Msg>) -> Command<Msg>   // séquentiel ; aplatit Sequence
}
```

## `Subscription<Msg>` {#subscription}

```verum
public type Subscription<Msg> is
    | None
    | Interval(Duration, fn() -> Msg)
    | Every(Duration, fn(Instant) -> Msg)
    | Once(Duration, fn() -> Msg)
    | StreamSub(Heap<dyn Stream<Item = Msg>>)
    | Batch(List<Subscription<Msg>>);

public fn none<Msg>() -> Subscription<Msg>
public fn interval<Msg>(period: Duration, f: fn() -> Msg) -> Subscription<Msg>
public fn every<Msg>(period: Duration, f: fn(Instant) -> Msg) -> Subscription<Msg>
public fn once<Msg>(delay: Duration, f: fn() -> Msg) -> Subscription<Msg>
public fn from_stream<Msg>(s: Heap<dyn Stream<Item = Msg>>) -> Subscription<Msg>
public fn batch<Msg>(subs: List<Subscription<Msg>>) -> Subscription<Msg>
```

## Points d’entrée {#entry-points}

```verum
/// Entrée synchrone — bloque en interne sur le moteur d’exécution asynchrone.
public fn run<M: Model>(model: M) -> IoResult<()>;

/// Entrée asynchrone — s’intègre aux futures utilisateur via select / join.
public async fn run_async<M: Model>(model: M) -> IoResult<()>;
```

## Invites interactives {#prompts}

```verum
public fn confirm(message: Text) -> IoResult<Bool>;
public fn select(message: Text, options: &List<Text>) -> IoResult<Maybe<Int>>;
public fn input(message: Text) -> IoResult<Text>;
public fn multi_select(message: Text, options: &List<Text>) -> IoResult<List<Int>>;
public fn password(message: Text) -> IoResult<Text>;
```

Une invite interactive effectue le rendu d’une image avant de lire l’événement clavier suivant sur
l’entrée standard. À la sortie, elle tente de restaurer le terminal. Les échecs de configuration,
d’affichage et de lecture se propagent via `IoResult`. Si une réponse
a été acceptée ou annulée, un échec de restauration est retourné à l’appelant.

Les deux fonctions de sélection retournent des indices de base zéro. Des options vides produisent
immédiatement `Maybe.None` ou une liste vide. Échap retourne les mêmes
valeurs. Dans `confirm`, Entrée, Échap et `n` répondent `false`, tandis que `y`
répond `true`. Les deux lettres acceptent également les majuscules.

`input` et `password` utilisent l’approximation de frontière de graphèmes du widget
texte. Par exemple, ils déplacent et suppriment une lettre avec son
accent combiné en une seule fois, et `password` affiche un unique glyphe de masquage pour
cette paire. Entrée retourne le texte saisi et un événement Échap retourne un texte
vide.

Un terminal peut envoyer le même octet initial pour Échap, Alt et les touches fléchées.
Le lecteur d’événements attend jusqu’à 30 millisecondes l’octet suivant. Appuyer
sur Échap seul annule l’invite après cet intervalle.

## Accessibilité {#accessibility}

```verum
public type SemanticZone is
    | Prompt
    | CommandInput
    | CommandOutput
    | CommandEnd { exit_code: Int }
    | Region { role: Text, label: Text }
    | Live { politeness: Politeness };

public type Politeness is Off | Polite | Assertive;

public fn write_semantic_zone(writer: &mut (dyn EscapeWriter), zone: SemanticZone) -> IoResult<()>;
public fn mark_prompt_start(writer: &mut (dyn EscapeWriter))      -> IoResult<()>;
public fn mark_command_input(writer: &mut (dyn EscapeWriter))     -> IoResult<()>;
public fn mark_command_output(writer: &mut (dyn EscapeWriter))    -> IoResult<()>;
public fn mark_command_end(writer: &mut (dyn EscapeWriter), exit_code: Int) -> IoResult<()>;
```

Ces fonctions émettent des séquences OSC 133 ; les shells compatibles (`iTerm`, `WezTerm`,
`Ghostty`, `Kitty`) les exploitent pour la sémantique de défilement et l’intégration avec les
lecteurs d’écran.
