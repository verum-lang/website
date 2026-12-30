---
sidebar_position: 1
title: async
description: Futures, tâches, canaux, flux, temporisateurs, nursery, select, exécution parallèle.
status: partial
status_detail: "La couverture de conformité varie selon l'API et le backend. Certains programmes asynchrones compilent et s'exécutent nativement, mais cela n'établit pas la parité pour chaque exécuteur, échéance, annulation ou chemin de nettoyage. La séquence LocalExecutor prescrite par cette page panique dès qu'elle a une tâche à piloter, et block_on échoue également ; spawn suivi de l'attente sur le handle fonctionne — voir la section LocalExecutor."
locale: "fr"
canonicalId: "stdlib/async"
canonicalSha256: "1702f2246259f528"
slug: "/fr/docs/stdlib/async"
---

# `core.async` — Exécution asynchrone {#core-async-asynchronous-execution}

**Vérifications des backends :** les vérifications HTTP dans l’interpréteur couvrent
les réponses binaires, les échéances sur les en-têtes, l’annulation avant la lecture et une
échéance globale sur des en-têtes arrivant lentement. Ce même chemin HTTP complet
manque de validation AOT native. Les vérifications natives couvrent le succès des
gestionnaires évalués de manière stricte, les erreurs typées et les paniques interceptées ; elles n’établissent pas
la correction générale de l’annulation ni du nettoyage des ressources. Voir
[l’évaluation asynchrone stricte](/fr/docs/language/async-concurrency#async-functions)
et [la durée de vie des gardes](/fr/docs/language/async-concurrency#mutex-rwlock).

Boîte à outils asynchrone complète dans l’**Anneau 3 (`runtime`)** : protocole `Future`,
exécuteurs, canaux, flux asynchrones, temporisateurs et intervalles, concurrence
structurée (`nursery`), mise en compétition (`select`), protocoles d’E/S asynchrones,
barrières de panique, diagnostics, disjoncteurs, politiques de réessai et
fonctions auxiliaires parallèles.

## Choisir une primitive asynchrone {#choosing-an-async-primitive}

Commencez par la primitive de haut niveau qui correspond à votre motif de coordination ; ne descendez vers `Poll<T>` et `Waker` ci-dessous que lorsque vous implémentez des futures ou des flux personnalisés.

| Besoin | Utiliser | Module |
|---|---|---|
| Opération asynchrone unique | `async fn` + `.await` | Construction intégrée du langage + `core.async.future` |
| Tâches enfants concurrentes bornées à une portée | `nursery { ... }` / `NurseryErrorBehavior` | `core.async.nursery` |
| Tâche détachée en arrière-plan | `spawn` + `JoinHandle<T>` | `core.async.task`, `core.async.spawn_with` |
| Échange de messages point à point (MPSC / borné) | `channel` / `Sender` / `Receiver` | `core.async.channel` |
| Diffusion d’événements un-à-plusieurs | `BroadcastChannel` / `LagPolicy` | `core.async.broadcast` |
| Mettre en compétition plusieurs branches asynchrones | `select { ... }` / `Either<A, B>` | `core.async.select` |
| Séquence asynchrone de valeurs | `Stream` / `AsyncIterator` | `core.async.stream`, `core.async.async_iterator` |
| Limiter les opérations concurrentes | `Semaphore` / `SemaphorePermit` | `core.async.semaphore` |
| Pause, délai d’expiration ou battement périodique | `sleep`, `timeout`, `Interval`, `Backoff` | `core.async.timer`, `core.async.interval`, `core.async.backoff` |
| Isoler les paniques à l’intérieur d’une future explicite | `panic_safe(future)` | `core.async.panic_fence` |

## Démarrage rapide {#quick-start}

Écrivez directement `async fn` et `.await`, ou composez des machines à états typées `Poll<T>` lorsque vous implémentez des futures personnalisées :

```verum
mount core.async.poll.Poll;

async fn compute(x: Int) -> Int {
    x * 2
}

async fn main() {
    let doubled = compute(21).await;
    assert_eq(doubled, 42);

    let ready: Poll<Int> = Poll.Ready(doubled);
    assert(ready.is_ready());
}
```

## Statut des modules {#module-status}

Chaque module `core.async.*` porte un statut de conformité explicite
décrivant la couverture mesurée et la portée par backend de chaque surface d’API.
Ce statut constitue la table de vérité de la surface d’API du module telle qu’elle est
exercée par `core-tests/async/<module>/` sous `verum test
--interp` (interpréteur VBC de Niveau 0) et `verum test --aot` (AOT LLVM de Niveau 1,
`--test-threads 1`).

| Statut | Signification |
|---|---|
| **complete** | Tout ce que requiert **stable**, plus le seuil de couverture fixé par l’inventaire de conformité pour sa note maximale : lois algébriques figées par des tests basés sur les propriétés, intégration inter-stdlib vérifiée et conclusions d’audit du module intégrées ou routées. La complétude exige également des vérifications de bout en bout à la fois dans l’interpréteur et dans le backend natif AOT ; **stable** seul n’implique pas cela. |
| **stable** | La suite couverte passe sous l’interpréteur. La couverture native doit être indiquée séparément ; ce statut n’établit pas la parité entre backends. Voir la [convention de statut partagée](./status-convention.md#status-keywords). |
| **partial** | Seul un sous-ensemble de l’API dispose d’une couverture mesurée. Consultez les limitations spécifiques au backend avant de l’utiliser ; un test réussi ou non ignoré ne garantit pas à lui seul la sûreté en production. |
| **regression-only** | Le module est bloqué par des défauts amont dans la stdlib ou au niveau du langage. Les tests de l’API publique ne passent pas ; seules des régressions marquées `@ignore` figent les formes d’échec connues. À éviter en production. |
| **undocumented** | La documentation de cette référence fait foi, mais le module n’est pas routé à travers la suite de conformité `core-tests/` ; consultez les déclarations sources pour les détails d’exécution. |
| **unverified** | La suite de conformité n’a pas été exécutée sur ce module, donc rien sur cette ligne ne constitue une mesure. Distinct de **undocumented** : le module EST routé dans `core-tests/`, mais aucun résultat n’est enregistré dans l’inventaire de conformité. |

| Module | Statut | Suite de conformité |
|---|---|---|
| `poll.vr`          | **partial** | [core-tests/async/poll](https://github.com/verum-lang/verum/tree/main/core-tests/async/poll) — des suites unitaires, de propriétés, d’intégration et de garde-fous de régression couvrent l’algèbre à deux états. |
| `waker.vr` | **partial** | [core-tests/async/waker](https://github.com/verum-lang/verum/tree/main/core-tests/async/waker) — `Waker.will_wake` compare l’adresse des données et les deux rappels de réveil. Un clone est égal à sa source. Deux valeurs `noop_waker()` construites indépendamment peuvent être inégales dans l’interpréteur. |
| `future.vr`        | **partial**  | [core-tests/async/future](https://github.com/verum-lang/verum/tree/main/core-tests/async/future) — construction, variantes de `SelectResult` et interopérabilité avec `Maybe`. Les futures auto-pilotées peuvent renvoyer une valeur possédée ou une référence détenue pour l’appelant. Les fonctions génériques `join` et `select` présentent des restrictions de propriété supplémentaires. |
| `backoff.vr`       | **partial**  | [core-tests/async/backoff](https://github.com/verum-lang/verum/tree/main/core-tests/async/backoff) — les variantes de `BackoffStrategy`, la couverture par `match` et les générateurs de délais avec gigue de `Backoff` (`exponential_no_jitter`, `exponential_full_jitter`, `exponential_decorrelated`, `fibonacci_full_jitter`) adossés à `random_u64` passent sous `--interp`. |
| `task.vr`          | **partial**  | [core-tests/async/task](https://github.com/verum-lang/verum/tree/main/core-tests/async/task) — les identités de tâches et l’algèbre des erreurs de jonction disposent d’une couverture ciblée ; l’exécution complète par l’ordonnanceur reste limitée par l’intégration du runtime. |
| `diagnostics.vr`   | **partial**  | [core-tests/async/diagnostics](https://github.com/verum-lang/verum/tree/main/core-tests/async/diagnostics) — variantes de cycle de vie de `TaskLifecycleState`, partition, classification des états terminaux et histogrammes `List`. Module de types de données purs — aucune dépendance au runtime. |
| `cancellation.vr` | **partial** | [core-tests/async/cancellation](https://github.com/verum-lang/verum/tree/main/core-tests/async/cancellation) — un observateur en attente peut remplacer son waker ou se désenregistrer lorsqu’il est détruit. L’annulation réveille les observateurs enregistrés et publie le motif avant d’invoquer les rappels. |
| `channel.vr`       | **partial**  | [core-tests/async/channel](https://github.com/verum-lang/verum/tree/main/core-tests/async/channel) — algèbre des variantes de `TrySendError` et `TryRecvError`, récupération de la charge utile et classification du signal de réessai. |
| `broadcast.vr`     | **partial**  | [core-tests/async/broadcast](https://github.com/verum-lang/verum/tree/main/core-tests/async/broadcast) — `BroadcastRecvError`, `TryRecvResult<T>`, `LagPolicy` et interopérabilité avec `Maybe`. |
| `select.vr`        | **partial**  | [core-tests/async/select](https://github.com/verum-lang/verum/tree/main/core-tests/async/select) — `Either<A,B>`, `SelectError` et comptabilité des issues de course. |
| `nursery.vr`       | **partial**  | [core-tests/async/nursery](https://github.com/verum-lang/verum/tree/main/core-tests/async/nursery) — politiques `NurseryErrorBehavior` et ordonnancement de priorité/sévérité. |
| `spawn_config.vr`  | **partial**  | [core-tests/async/spawn_config](https://github.com/verum-lang/verum/tree/main/core-tests/async/spawn_config) — `RestartPolicy`, `IsolationLevel`, ordonnancement de `Priority` et classification des redémarrages. |
| `spawn_with.vr`    | **partial**  | [core-tests/async/spawn_with](https://github.com/verum-lang/verum/tree/main/core-tests/async/spawn_with) — cycle de vie du disjoncteur `CircuitState` (`Closed` → `Open` → `HalfOpen` → `Closed`) et classification des tentatives. |
| `executor.vr`      | **partial** (surface de configuration) | [core-tests/async/executor](https://github.com/verum-lang/verum/tree/main/core-tests/async/executor) — la surface de configuration passe sous `--interp` : construction de `RuntimeBuilder`, ses modificateurs et chaînes complètes de constructeur, les préréglages `AsyncRuntimeConfig` (`default` / `cpu_bound` / `io_bound`) et la surface des modificateurs, les conteneurs en masse de constructeurs ainsi que les lois algébriques auxquelles obéissent les préréglages. Les allers-retours réels `block_on(future)` manquent de parité avec le runtime natif. |
| `stream.vr`        | **partial**  | [core-tests/async/stream](https://github.com/verum-lang/verum/tree/main/core-tests/async/stream) — les suites unitaires, de propriétés, d’intégration et de régression passent sous `--interp`, couvrant les lois de `size_hint` aux bornes `empty` / `once` / `repeat`, le maintien de l’état d’épuisement dans la boucle d’interrogation, la terminaison pilotée par générateur via `stream_from_fn`, le drainage d’une `List` par un pilote d’interrogation manuel et le clonage d’éléments génériques. La couverture des adaptateurs chaînés (`map` / `filter` / `take` l’un sur l’autre) reste partielle derrière la répartition via des blocs `implement` contraints. |
| `generator.vr`     | **unverified** | [core-tests/async/generator](https://github.com/verum-lang/verum/tree/main/core-tests/async/generator) — lié au runtime ; nécessite une couverture par banc de test de l’exécuteur |
| `timer.vr`         | **partial**  | [core-tests/async/timer](https://github.com/verum-lang/verum/tree/main/core-tests/async/timer) — surface de construction pour `Sleep`, `SleepUntil` et `Delay`, partition immédiat-contre-premier-tic de `TimerInterval`, allers-retours de la machine à états de debounce et de throttle, refus d’un instant non monotone, réinitialisation puis acquisition sur des intervalles représentatifs et égalité de `TimeoutError`. |
| `interval.vr`      | **stable**   | [core-tests/time/interval](https://github.com/verum-lang/verum/tree/main/core-tests/time/interval) · [core-tests/async/interval](https://github.com/verum-lang/verum/tree/main/core-tests/async/interval) — compensation de dérive de `Interval.tick()` bloquant, constructeurs de `AsyncInterval`, `reset()` et bornage des périodes négatives ; l’interrogation en direct d’un flux `AsyncInterval` requiert un exécuteur actif. |
| `io_protocols.vr`  | **partial**  | [core-tests/io/async_protocols](https://github.com/verum-lang/verum/tree/main/core-tests/io/async_protocols) — interrogation de `AsyncRead`, `AsyncWrite`, `AsyncBufRead` et `WriteFuture<W>` possédé en cas d’attente, de progression partielle, de `WriteZero` et d’erreurs d’E/S. |
| `parallel.vr` | **partial** (interpréteur) | Les fonctions auxiliaires sur collections traitent les éléments dans l’ordre. L’interpréteur prend en charge les captures possédées et rejette les captures mutables sur la pile dans un visiteur. [Tests de collections](https://github.com/verum-lang/verum/tree/main/core-tests/async/parallel) |
| `panic_fence.vr` | **partial** (interpréteur) | [core-tests/async/panic_fence](https://github.com/verum-lang/verum/tree/main/core-tests/async/panic_fence) — encapsulez une future explicite avec `panic_safe(future)`. Une interrogation en attente peut être retentée. Une interrogation prête renvoie `Result.Ok(value)`, et une panique pendant l’interrogation interne renvoie `Result.Err(info)` avec son message et sa localisation optionnelle. Les deux issues terminent la barrière. L’interroger à nouveau panique. La barrière conserve sa future interne jusqu’à ce que la barrière soit détruite, de sorte qu’une valeur prête peut l’emprunter. |
| `semaphore.vr` | **partial** | [core-tests/async/semaphore](https://github.com/verum-lang/verum/tree/main/core-tests/async/semaphore) — acquisition en file d’attente, annulation, retour de permis et fermeture. |
| `async_iterator.vr`| **complete** (surface du protocole) | [core-tests/async/async_iterator](https://github.com/verum-lang/verum/tree/main/core-tests/async/async_iterator) — les suites unitaires, de propriétés, d’intégration et de régression passent sous l’interpréteur. Couvre le montage de `AsyncIterator` et `IntoAsyncIterator`, les génériques contraints par protocole (`A: AsyncIterator`, `B: IntoAsyncIterator + Clone`), l’implémentation générique d’auto-conversion `IntoAsyncIterator`, la projection de type associé `B.IntoAsyncIter` aux frontières de fonction et les signatures aller-retour `List<A: AsyncIterator>`. Aucune implémentation générique `Stream`→`AsyncIterator` n’est fournie ; chaque type de forme `Stream` porte sa propre implémentation directe `AsyncIterator` dans son module propriétaire. |
| `intrinsics.vr`    | **partial**  | [Les tests d’interrogation](https://github.com/verum-lang/verum/tree/main/core-tests/async/intrinsics) couvrent les charges utiles prêtes, une future en attente et une notification de réveil fournie par l’appelant. Les opérations `spawn` et `sleep` nécessitent un exécuteur configuré. |

### Couverture des backends {#backend-coverage}

Un programme asynchrone basique à évaluation stricte compile vers un exécutable natif :

```verum
async fn work() -> Int { 21 }

async fn main() {
    let v = work().await;
    print(f"async={v + v}");
}
```

`verum build` produit un binaire natif dont la sortie enregistrée est `async=42`.
Ce contrôle établit l’exécution asynchrone stricte de base, et non la correction complète de l’exécuteur ou du
nettoyage des ressources.

Un permis de sémaphore acquis consomme un emplacement. La libération explicite et la sortie de
portée rendent toutes deux cet emplacement une seule fois. Les tâches en attente acquièrent dans l’ordre de la file. Si une tâche en attente notifiée
est détruite avant de prendre le permis, la tâche en attente vivante suivante est réveillée.
La fermeture du sémaphore réveille les acquéreurs en attente avec `SemaphoreError.Closed`.

## `Poll<T>` — l’algèbre à deux états {#poll-the-two-state-algebra}

> **Statut : partial.**
> Couvert par des suites unitaires, de propriétés, d’intégration et de garde-fous de régression
> sous l’interpréteur (`--interp`) et en AOT (`--aot --test-threads 1`).
> Couvre les lois de forme `Functor` (identité, composition, `Pending` comme
> élément absorbant), l’aller-retour d’isomorphisme `Maybe` et les protocoles `Eq` /
> `Clone` / `Default` sur un domaine représentatif de charges utiles `Int`.
> Suite de conformité :
> [core-tests/async/poll](https://github.com/verum-lang/verum/tree/main/core-tests/async/poll).

L’algèbre fondamentale des états d’interrogation. Chaque surface asynchrone de la stdlib
(`Future.poll`, `Stream.poll_next`, `AsyncIterator.poll_next`, vérifications d’annulation,
…) renvoie `Poll<T>` comme signal d’achèvement sur le chemin critique.

```verum
public type Poll<T> is
    | Ready(T)      // calcul terminé avec une valeur
    | Pending;      // incomplet — l’appelant doit réinterroger
```

### Prédicats {#predicates}

```verum
p.is_ready() -> Bool         // O(1), inliné
p.is_pending() -> Bool       // O(1), inliné; is_ready ⊕ is_pending = true ∀ p
```

### Application fonctorielle {#functorial-map}

```verum
p.map<U, F: fn(T) -> U>(self, f: F) -> Poll<U>
```

`Pending` est l’élément absorbant : `Pending.map(f) == Pending` pour tout
`f` ; la fermeture n’est jamais invoquée. `Ready(t).map(f)` matérialise
`Ready(f(t))`.

```verum
let p: Poll<Int>  = Poll.Ready(3);
let q: Poll<Int>  = p.map(|x| x * 2);              // Poll.Ready(6)
let r: Poll<Text> = p.map(|x| f"{x}");             // Poll.Ready("3")
```

### Extraction {#extraction}

```verum
p.unwrap(self)            -> T                  // panique si Pending
p.unwrap_or(self, default: T) -> T              // Pending → default
p.ready(self)             -> Maybe<T>           // Pending → None
```

`p.ready()` est la passerelle canonique vers `Maybe<T>` : `Ready(t) ↔ Some(t)`
et `Pending ↔ None`. La direction inverse est l’implémentation `From<Maybe<T>>`
ci-dessous ; ensemble, elles forment un isomorphisme structurel entre
`Poll<T>` et `Maybe<T>` sur la surface observable.

### Conversions {#conversions}

```verum
From<Maybe<T>> for Poll<T>           // Some(t) -> Ready(t), None -> Pending
```

> **Construction de `Poll.Ready`.** Seule l'implémentation `From<Maybe<T>> for Poll<T>`
> est fournie afin que la conversion depuis `Maybe<U>` ne recouvre jamais une
> implémentation générique `From<T>`. Écrivez directement `Poll.Ready(value)`
> pour envelopper une valeur concrète ; c'est explicite, sans ambiguïté et
> directement abaissé vers le constructeur de variante.

### `Poll<Result<T, E>>` — composition de résultats asynchrones {#poll-async-result-composition}

`map_ok` / `map_err` vivent sur la forme `Poll<Result<T, E>>` afin que les fonctions
asynchrones dont `Output` vaut `Result<T, E>` se composent sans
déstructuration intermédiaire.

```verum
Poll.ready_ok(t: T)   -> Poll<Result<T, E>>     // raccourci pour Ready(Ok(t))
Poll.ready_err(e: E)  -> Poll<Result<T, E>>     // raccourci pour Ready(Err(e))

p.map_ok<U, F>(self, f: F) -> Poll<Result<U, E>>      // F: fn(T) -> U
p.map_err<U, F>(self, f: F) -> Poll<Result<T, U>>     // F: fn(E) -> U
```

`Pending` reste l’élément absorbant sur les deux branches :
`Pending.map_ok(f) == Pending` et `Pending.map_err(f) == Pending`.
`Ready(Err(e)).map_ok(f) == Ready(Err(e))` (sans ré-emballage) ; symétrique
pour `map_err`.

```verum
let p: Poll<Result<Int, Text>> = Poll.ready_ok(10);
let mid: Poll<Result<Int, Text>> = p.map_ok(|x| x + 1);
let after: Poll<Result<Int, Text>> = mid.map_ok(|x| x * 2);  // Ready(Ok(22))
```

### Implémentations de protocoles {#protocol-implementations}

```verum
implement<T: Eq>      Eq      for Poll<T>;     // structurel sur Ready/Pending
implement<T: Clone>   Clone   for Poll<T>;
implement<T>          Default for Poll<T>;     // = Pending
implement<T: Debug>   Debug   for Poll<T>;     // "Ready(<t>)" | "Pending"
```

### Lois algébriques {#algebraic-laws}

Toutes figées par `core-tests/async/poll/property_test.vr` :

| Loi | Énoncé |
|---|---|
| **Identité du foncteur** | `p.map(\|x\| x) == p` |
| **Composition du foncteur** | `p.map(g).map(f) == p.map(\|x\| f(g(x)))` |
| **Pending absorbe map** | `Pending.map(f) == Pending` |
| **Aller-retour Maybe** | `Poll.from(p.ready()) == p` |
| **Préservation des branches de Result** | `Ready(Err(e)).map_ok(f) == Ready(Err(e))` ; symétrique pour `map_err` |
| **Eq réflexif / symétrique / transitif** | lois d’égalité usuelles sur le porteur à deux variantes |
| **Invariance de Default** | `Poll.default() = Pending` pour tout type de charge utile |

### Filtrage par motif {#pattern-matching}

`Poll<T>` est exhaustif sur deux branches ; imbriquez-le avec `Maybe` ou `Result` pour
les motifs composites courants :

```verum
fn classify(p: Poll<Result<Int, Text>>) -> Text {
    match p {
        Poll.Ready(Ok(_))  => "ready-ok",
        Poll.Ready(Err(_)) => "ready-err",
        Poll.Pending       => "pending",
    }
}
```

---

## Protocole `Future` {#future-protocol}

```verum
type Future is protocol {
    type Output;
    fn poll(&mut self, cx: &mut Context) -> Poll<Self.Output>;
};

type IntoFuture is protocol {
    type Output;
    type Future: Future<Output = Self.Output>;
    fn into_future(self) -> Self.Future;
};

type FutureExt is protocol extends Future {
    fn map<T, F: fn(Self.Output) -> T>(self, f: F) -> MapFuture<Self, F>;
    fn and_then<Fut2: Future, F: fn(Self.Output) -> Fut2>(self, f: F) -> AndThenFuture<Self, F, Fut2>;
    fn block(mut self) -> Self.Output;
};
```

`FutureExt.map` appelle son rappel une seule fois, lorsque la future d’entrée produit `Ready`.
Par exemple, supposons que `reading` produise `Pending` deux fois, puis `Ready(41)`.
Si `adjust` ajoute `32` à un entier, `reading.map(adjust).await` renvoie `73`.

`FutureExt.block()` consomme la future et l’interroge avec un waker sans effet. Après
`Pending`, elle cède le fil d’exécution courant et interroge à nouveau. Utilisez-la pour des futures qui
progressent lors d’interrogations successives. Utilisez le runtime asynchrone pour les futures qui nécessitent
un événement d’E/S, un temporisateur ou un canal pour être réveillées.

Une future peut renvoyer une référence fournie par son appelant. Par exemple, une future
contenant `source: &Int` peut renvoyer `Pending` pendant qu’elle met à jour un champ `Bool`,
puis renvoyer `Poll.Ready(self.source)`. L’appelant doit maintenir l’entier d’origine
en vie pendant l’utilisation du résultat. Une référence vers le propre champ de la future consommée
ou vers le contexte d’interrogation temporaire ne peut pas s’échapper de `block()`.

Lorsqu’une future concrète renvoie une référence fournie par son appelant, `.await`
préserve la durée de vie de cette référence à travers `Pending` et `Ready`. Si
`poll` renvoie `&self.value`, conservez la future dans une liaison locale. Utilisez la
référence avant d’interroger ou de modifier la future à nouveau.

Dans l’interpréteur, attendre une future temporaire la détruit une seule fois lorsque l’interrogation
renvoie `Ready` ou lève une exception. L’appelant reçoit la valeur levée d’origine.
Attendre une future nommée la garde en vie jusqu’à ce que son propriétaire la détruise.

Attendre un paramètre de type `F: Future` appelle sa méthode `poll` sélectionnée.
Une fonction asynchrone générique peut relayer la future et renvoyer `F.Output`.
Pour un résultat qui emprunte une valeur de l’appelant, maintenez cette valeur en vie jusqu’à la
dernière utilisation du résultat. En code natif, déréférencer une référence capturée par
une branche de `select` peut renvoyer son adresse.

Une fonction générique peut publier la future qu’elle attend. Par exemple,
`async fn finish<F: Future>(job: F) -> F.Output { job.await }` peut être
importée et appelée avec une future qui renvoie une référence fournie par
l’appelant. L’appelant a besoin d’une preuve que le `poll` sélectionné renvoie cette
référence. Un résultat pointant dans la future consommée ou dans son contexte d’interrogation
temporaire reçoit `E312`. Une fonction qui ne renvoie qu’une valeur de repli
distincte peut accepter la même future sans l’interroger.

Une implémentation importée dont l’archive ne fournit que la déclaration de
`poll` peut produire `E312` pour un résultat par référence, y compris un résultat renvoyé par
`Poll.Ready(self.source)`. Le vérificateur a besoin de l’origine de cette référence.

### Fabriques {#factories}

```verum
ready(value) -> ReadyFuture<T>             // termine immédiatement
pending<T>() -> PendingFuture<T>         // ne termine jamais
lazy(|| compute()) -> Lazy<F, T>           // fermeture différée
```

### Combinateurs (également disponibles sur `FutureExt`) {#combinators-also-available-on-futureext}

```verum
join(fut1, fut2)               -> Join2<Fut1, Fut2>      // (O1, O2)
join3(fut1, fut2, fut3)        -> Join3                   // (O1, O2, O3)
join_all(futures).await        -> List<Output>
try_join_all(futures).await    -> Result<List<T>, E>      // pour les enfants renvoyant Result<T, E>
try_join(fut1, fut2)           -> Result<(O1, O2), E>     // échec immédiat sur Err
select(fut1, fut2)             -> Select2                 // la première à terminer gagne
select_either(fut1, fut2)      -> Either<A, B>
race(fut1, fut2)               -> T                       // gagnante ; perdante annulée
select_all(futures).await      -> Result<SelectAllResult<T, F>, SelectError>
try_first(futures).await       -> Result<T, TryFirstError<E>>
timeout(duration, future)      -> Timeout<F>             // Output = Result<F.Output, TimeoutError>
timeout_ms(ms, future)         -> Timeout<F>
```

`core.async.select.select_all` interroge les futures dans l’ordre d’entrée jusqu’à ce que l’une soit
prête. Sa `value` et son `index` basé à zéro identifient la gagnante. La liste
`remaining` transfère les autres futures à l’appelant dans leur ordre
d’origine. Une entrée vide renvoie `SelectError.EmptyInput`.

`core.async.select.try_first` attend chaque future dans l’ordre d’entrée jusqu’à ce que l’une
réussisse. Elle renvoie cette valeur et libère les futures non interrogées. Si toutes les
futures échouent, elle renvoie `TryFirstError.LastError` avec la dernière erreur. Une entrée
vide renvoie `TryFirstError.EmptyInput`.

`try_join_all(futures).await` interroge les enfants dans l’ordre d’entrée. Lorsqu’un enfant
renvoie une erreur, l’appel renvoie immédiatement cette erreur et libère les autres
enfants. En cas de succès, les valeurs apparaissent dans l’ordre d’entrée même lorsque des enfants ultérieurs
terminent en premier. Une entrée vide réussit avec une liste vide.

`join(left, right).await` préserve l’ordre des deux entrées. Si chaque enfant
renvoie une référence fournie par l’appelant, la paire contient ces deux références.
Les deux références pointent toujours vers les entiers d’origine. Par exemple, déréférencer
les résultats pour des entrées qui pointent vers `41` et `32` donne une somme de `73`.

Une interrogation en attente garde les deux enfants en vie. Lorsque les deux terminent à l’interrogation suivante,
`join` renvoie leurs sorties et libère chaque enfant une fois. Avec `select`, si l’enfant de gauche
est en attente et que l’enfant de droite renvoie `73`, le résultat est
`SelectResult.Right(73)`. Les deux enfants ont été libérés lorsque cette interrogation revient.

`core.async.future.select(left, right).await` interroge d’abord l’enfant de gauche.
Si les deux sont prêts, elle renvoie `SelectResult.Left` et détruit l’enfant de droite.
L’enfant gagnant peut renvoyer une référence vers une valeur possédée par l’appelant. Chaque enfant
doit conserver les références vers ses propres champs et vers le contexte d’interrogation à l’intérieur de son
`poll`. Si le vérificateur ne peut pas établir cette durée de vie, l’appel reçoit `E312`.

---

## Tâches {#tasks}

Les API de tâches sont déclarées dans
[`core.async.task`](https://github.com/verum-lang/verum/blob/main/core/async/task.vr).
Obtenez un `TaskId` via `Task.id()`, `JoinHandle.id()` ou `TaskId.new()` (son
champ `public id: Int` est lisible directement ou via `as_int()`), et comparez ou
hachez les identifiants via `PartialEq`, `Eq`, `Hash` et `Debug`. `JoinError`
implémente `PartialEq`, `Eq`, `Debug` et `Display` ; ses variantes sont `Cancelled`
et `Panicked`.

| Opération | Résultat / comportement |
| --- | --- |
| `spawn(future)` | `JoinHandle<F.Output>` pour la future fournie |
| `spawn_blocking(f)` | `JoinHandle<T>` pour une fonction bloquante renvoyant `T` |
| `spawn_detached(future)` | Démarre une tâche sans handle de jonction |
| `yield_now()` | `YieldNow`, une future d’ordonnancement coopératif |
| `h.cancel()` | Demande l’annulation d’un `JoinHandle` |
| `h.detach()` | Détache le handle afin que la tâche continue de s’exécuter indépendamment |
| `h.is_finished()` | `Bool` |
| `h.id()` | `TaskId` |
| `h.await` | `Result<T, JoinError>` via l’implémentation `Future` du handle |

Un rappel bloquant peut transférer une valeur possédée à son travailleur. Passez une fonction
synchrone nommée, ou passez directement une fermeture `move` à `spawn_blocking`.
Les valeurs capturées et le résultat doivent implémenter `Send`. Par exemple, si
`input` possède un enregistrement `Send` avec `n` égal à `74`, alors
`spawn_blocking(move || { input.n + 3 })` produit un handle qui se termine
avec `Result.Ok(77)`. Capturer une référence vers une variable locale de l’appelant
échoue à la vérification de transfert.

Son implémentation de `Future` ajoute le résultat de jonction : pour une tâche dont le `T` est
`Result<Value, WorkError>`, son `Output` est
`Result<Result<Value, WorkError>, JoinError>`. Une erreur applicative et une erreur de
jonction occupent des couches distinctes ; `Cancelled` et `Panicked` n’ont aucune
charge utile.

**Limitation connue :** le mot-clé `spawn` dispose également d’un chemin de handle de tâche du
compilateur qui produit directement le résultat du corps de la tâche. Les méthodes de l’enregistrement
de la bibliothèque et `Future.Output` ne doivent pas être tenus pour acquis pour chaque handle du mot-clé,
ni obtenus en ajoutant une annotation. Voir
[les contrats d’achèvement de tâches](/fr/docs/cookbook/async-basics#task-results-and-join-errors)
avant de stocker des handles dans une collection ou une enveloppe générique.

### `JoinSet<T>` — collection dynamique de tâches {#joinset-dynamic-task-collection}

Importez `JoinSet` explicitement depuis `core.async.task` (la racine `core.async` ne le réexporte pas) :

```verum
mount core.async.task.JoinSet;

let mut set: JoinSet<Int> = JoinSet.new();
set.spawn(task_a());
set.spawn(task_b());

// `JoinSet<T>` EST la future — `implement<T> Future for JoinSet<T>`
// avec `Output = Result<T, JoinError>`. L’attendre produit la PREMIÈRE
// tâche à terminer et la retire de l’ensemble, de sorte que la condition
// de boucle est la vacuité. Il n’existe pas de `join_next`.
// Expose également `len()`, `cancel_all()` et `detach_all()`.
while !set.is_empty() {
    let res = set.await;
    match res {
        Result.Ok(value) => ...,
        Result.Err(JoinError.Cancelled) => ...,
        Result.Err(JoinError.Panicked)  => ...,   // pas de charge utile
    }
}
```

---

## Canaux {#channels}

### MPSC — `Sender<T>` / `Receiver<T>` {#mpsc-sender-receiver}

Chaque extrémité est affine. Déplacer un émetteur dans un enregistrement transfère cet émetteur à
l’enregistrement. Appelez `tx.clone()` lorsque deux propriétaires doivent envoyer. Détruire un émetteur
laisse ses pairs connectés. Après la destruction du dernier émetteur, le récepteur
peut vider les messages en file d’attente, puis `try_recv()` signale `TryRecvError.Disconnected`.
Détruire le récepteur fait que `try_send(value)` renvoie la valeur non envoyée dans
`TrySendError.Disconnected(value)`.

```verum
channel<T>() -> (Sender<T>, Receiver<T>)                // non borné (`core.async`)
bounded<T>(capacity) -> (Sender<T>, Receiver<T>)        // (`core.async.channel`)
unbounded_channel<T>()                                  // alias dans `core.async.channel`
bounded_channel<T>(cap)                                 // alias dans `core.async.channel`

// API synchrone
tx.send(value)  -> Result<(), SendError<T>>               // bloque (futex) si borné plein
tx.try_send(value) -> Result<(), TrySendError<T>>         // Full | Disconnected
tx.send_timeout(value, d) -> Result<(), SendError<T>>     // avec échéance

// API asynchrone — attendable avec contre-pression par waker
tx.send_async(value) -> SendFut<T>                        // Future<Result<(), SendError<T>>>
tx.send_cancellable(value, &token).await                  // Result<(), CancellableSendError<T>>
tx.closed() -> ChannelClosed<T>                           // Future<()>; termine à la fermeture

// Inspection
tx.is_closed() -> Bool                                    // == is_disconnected
tx.is_disconnected() -> Bool
tx.capacity() -> Maybe<Int>
tx.len() -> Int

// Récepteur (implémente aussi Future<Output = Maybe<T>> et AsyncIterator<Item = T>)
rx.recv() -> Maybe<T>                                     // bloquant synchrone
rx.recv_fut() -> RecvFut<T>                               // Future asynchrone explicite
rx.recv_cancellable(&token).await                         // Result<Maybe<T>, CancellationError>
rx.recv_many(&mut buf, max) -> Int                        // drainage par lot dans buf sous un seul verrou
rx.recv_batch(max) -> List<T>                             // drainage par lot renvoyant List<T>
rx.try_recv() -> Result<T, TryRecvError>                  // Empty | Disconnected
rx.close() / rx.len() / rx.is_empty() / rx.is_closed()

// Receiver implémente Stream<Item = T> — fonctionne avec `for await msg in rx { ... }`
// et tous les combinateurs de StreamExt (map, filter, take, etc.).
```

### Contre-pression asynchrone {#async-backpressure}

L’extrémité émettrice peut être clonée. L’extrémité réceptrice a un seul propriétaire
et peut être déplacée. Un canal borné accepte `send_async(value)` immédiatement
lorsqu’il dispose d’espace. Un envoi prêt se termine sans cloner son waker. Lorsque la
file est pleine, l’interrogation enregistre le waker de l’émetteur. Si de l’espace se libère ou si le
récepteur se ferme pendant l’enregistrement, l’émetteur planifie une nouvelle interrogation.
Retirer un message réveille les émetteurs en attente pour qu’ils réessaient. Détruire un envoi en attente
supprime son enregistrement.

Chaque appel à `rx.recv_fut()` crée une future dotée de son propre enregistrement de réveil.
Plusieurs futures de réception peuvent attendre sur la même extrémité. En détruire une annule
son attente et laisse les autres lecteurs enregistrés. Réinterroger une réception en attente
remplace son waker. Un message en tampon est délivré une seule fois, et un canal fermé
et vidé renvoie `Maybe.None`. Les deux chemins prêts évitent de cloner le waker.

Fermer le récepteur réveille les envois en attente. L’interrogation suivante renvoie
`Result.Err(SendError(value))` avec la valeur d’origine non envoyée. Une référence
stockée dans le message conserve la durée de vie de son référent. Les messages déjà
dans la file restent disponibles pour le récepteur. Un appel synchrone
`send(value)` attend sur la même condition de capacité à l’aide d’un mot d’attente du système d’exploitation.

### Intégration de l’annulation {#cancellation-integration}

Les deux variantes asynchrones acceptent un paramètre `&CancellationToken` via
`*_cancellable` — au déclenchement du jeton, la future se résout immédiatement
avec `Err(CancellationError)` ou `Err(CancellableSendError.Cancelled(..))`,
désenregistre son waker et rend la main. Motif :

```verum
select {
    msg = rx.recv_cancellable(&shutdown).await => match msg {
        Ok(Some(v)) => handle(v),
        Ok(None)    => return,   // canal fermé
        Err(_)      => return,   // arrêt déclenché
    },
    _ = idle_timeout.await => return,
}
```

### Canal à usage unique — `oneshot<T>()` {#one-shot-oneshot}

```verum
mount core.async.channel.{oneshot, RecvError};

async fn one_reply() -> Result<Int, RecvError> {
    let (sender, receiver) = oneshot<Int>();
    let _ = sender.send(73);
    receiver.await
}
```

Chaque extrémité a un seul propriétaire. `oneshot<T>()` synchronise la
publication (`OneshotSender.send`), la fermeture à la destruction de l’émetteur
(`Drop for OneshotSender<T>`), le sondage du récepteur
(`Future for OneshotReceiver<T>`) et la destruction du récepteur
(`Drop for OneshotReceiver<T>`) sous un unique verrou d’état, afin que des
appelants concurrents ne puissent pas observer de `RecvError` intempestif
pendant qu’un émetteur publie et qu’une valeur envoyée soit consommée au plus
une fois. Détruire un émetteur n’ayant rien envoyé réveille le récepteur en
attente avec `Err(RecvError)`. Si le récepteur a déjà été détruit,
`send(value)` renvoie la valeur non envoyée dans `Err(value)`. Détruire
`OneshotReceiver` libère immédiatement tout réveilleur en attente ainsi que
toute valeur envoyée non consommée, et tous les rappels de réveilleur ainsi que
les destructions de charge utile ou de réveilleur s’exécutent hors de la garde
du mutex.

### Diffusion (MPMC) — `broadcast_channel` {#broadcast-mpmc-broadcastchannel}

```verum
broadcast_channel<T>(capacity) -> (BroadcastSender<T>, BroadcastReceiver<T>)
broadcast_channel_with<T>(capacity, policy) -> (BroadcastSender<T>, BroadcastReceiver<T>)

// Émetteur
tx.send(value) -> Result<Int, BroadcastSendError<T>>      // renvoie le nombre d’auditeurs
tx.clone() -> BroadcastSender<T>                           // multi-producteurs
tx.subscribe() -> BroadcastReceiver<T>                     // nouveau récepteur démarrant maintenant
tx.receiver_count() -> Int
tx.sender_count() -> Int
tx.is_closed() -> Bool
tx.close()

// Récepteur — implémente Future ET Stream
rx.recv() -> BroadcastRecv<T>                              // future attendable
rx.recv_cancellable(&token) -> Result<Result<T, BroadcastRecvError>, CancellationError>
rx.try_recv() -> TryRecvResult<T>                          // Value/Empty/Closed/Lagged
rx.len() -> Int
rx.is_empty() -> Bool
```

### Politiques de retard — `LagPolicy` {#lag-policies-lagpolicy}

Un récepteur applique sa politique de retard lors de son interrogation suivante ou de son appel à `try_recv()` après que l’anneau a écrasé un message non lu.

| Variante | Sémantique |
|---|---|
| `LagTolerant` (par défaut) | Renvoie `BroadcastRecvError.Lagged(n)` ; avance au plus ancien message disponible. |
| `DropOldest` | Avance silencieusement ; ne renvoie jamais `Lagged`. Les émetteurs ne bloquent jamais. |
| `DropSlowReceiver` | Ferme cet abonnement et décrémente une fois le nombre de récepteurs actifs. Les réceptions ultérieures renvoient `Closed`. |

Chaque extrémité est affine. L’affecter à une nouvelle liaison transfère le handle.
Appelez `tx.clone()` pour un second producteur et `tx.subscribe()` pour un récepteur
doté de son propre curseur. Un nouveau récepteur démarre à la position de publication courante.

Chaque réception effectue une copie typée de la valeur publiée. Les lecteurs de `Text` possèdent
leur texte, et les copies de `Shared<T>` conservent la même allocation. Pour diffuser
l’accès à un objet affine, publiez un handle `Shared<T>` vers celui-ci. Lire une valeur
affine non encapsulée depuis un canal de diffusion échoue à la vérification de propriété.

`BroadcastReceiver<T>` implémente à la fois `Future<Output = Result<T, BroadcastRecvError>>`
(`.await` direct) et `Stream<Item = Result<T, BroadcastRecvError>>` (boucles `for await`
et combinateurs). Détruire le dernier émetteur ferme le canal et réveille les récepteurs
en attente. Chaque récepteur peut vider ses valeurs restantes avant d’observer
`Closed`. Les wakers s’exécutent après que le canal a libéré ses verrous de publication et
d’enregistrement.

---

## Flux (`Stream`) {#stream}

```verum
type Stream is protocol {
    type Item;
    fn poll_next(&mut self, cx: &mut Context) -> Poll<Maybe<Self.Item>>;
}
type IntoStream is protocol { ... };
type StreamExt is protocol extends Stream { ... };
```

`StreamNext.new(&mut stream)` crée une future pour l’élément suivant. Après une interrogation en attente, détruire la future libère son emprunt sur le flux. Une nouvelle future peut reprendre l’interrogation du même flux.

### Fabriques {#factories-1}

```verum
iter(iterator) -> StreamIter<I>              // requiert I: Iterator
once(item) -> StreamOnce<T>
once_future(fut) -> OnceFuture<Fut>
empty<T>() -> StreamEmpty<T>
repeat(item) -> StreamRepeat<T>              // infini (T: Clone)
stream_repeat_n(item, n) -> StreamRepeatN<T>
from_fn(|| produce_next()) -> StreamFromFn<F>
poll_fn(|cx| ...) -> StreamPollFn<F>
stream_unfold(initial, step) -> StreamUnfold<St, F, Fut>
interval(period_ms: Int) -> StreamInterval   // espace réservé de flux léger ; pour des intervalles temporisés, utilisez core.async.interval.interval(Duration)
```

`once_future(fut)` continue d’interroger la même future après `Pending`. Elle produit un élément à l’achèvement. Les interrogations ultérieures renvoient la fin du flux. La future fournie reste en vie jusqu’à ce que le flux soit détruit.

`stream_repeat_n(item, n)` appelle `clone()` pour les `n - 1` premiers éléments et déplace la valeur stockée vers l’extérieur lors de la dernière interrogation. Un compteur non positif donne un flux vide avec une indication de taille exacte de zéro.

`stream_unfold(initial, step)` appelle `step` avec l’état courant et interroge la
future qu’il renvoie. `Maybe.Some((item, next_state))` produit l’élément et sauvegarde
l’état suivant. Chaque curseur conserve sa propre étape à travers `Pending`.
Détruire un curseur détruit également son étape en attente. Une fois qu’une étape renvoie `Maybe.None`,
les interrogations ultérieures signalent l’épuisement sans rappeler la fabrique.


### Adaptateurs (renvoient de nouveaux flux) {#adapters-return-new-streams}

`first.chain(second)` accepte deux types de flux ayant le même type d’élément. Lorsque le
premier flux renvoie `Pending`, le second flux reste inactif. Détruire l’adaptateur
à ce moment libère les deux curseurs. Une fois que le premier flux signale l’épuisement,
l’adaptateur le détruit et interroge le second dans le même appel.

Un flux consultable à l’avance (`peekable`) conserve un élément prêt jusqu’à ce que `poll_next` le transfère à l’appelant.
Des appels répétés à `peek` empruntent le même élément. Détruire le curseur libère un
élément en tampon. Le curseur met également en cache la fin de flux. Après `Pending`, le prochain
`peek` interroge à nouveau la source.

`then(make)` interroge une future transformée à la fois. Si cette future renvoie `Pending`,
l’interrogation suivante la reprend avant de demander un autre élément source. Détruire l’adaptateur libère sa future en attente.

Une source en attente laisse le compteur d’éléments ignorés inchangé. Sur l’entrée `3`, `5`, `7`, `9`,
`skip(2)` produit `7` et `9`. Un prédicat `skip_while` qui teste si un élément
est inférieur à `6` examine `3`, `5` et `7`. Il produit `7` et `9` et se termine après
trois appels au prédicat.

`intersperse(separator)` produit un clone du séparateur entre les éléments
adjacents. Pour une source qui produit `2`, marque une pause, puis produit `3` et `5`, utiliser
`0` comme séparateur produit `2, 0, 3, 0, 5`. Après avoir produit un séparateur,
l’adaptateur conserve l’élément suivant jusqu’à ce que l’appelant interroge à nouveau ou détruise le curseur.

`fuse()` détruit sa source à la première fin de flux. Les interrogations suivantes renvoient
immédiatement `Poll.Ready(Maybe.None)`. Détruire le curseur pendant que sa source
est en attente libère également la source.

`filter`, `take_while`, `find`, `any` et `all` passent chaque élément disponible au prédicat par référence partagée. Une source en attente laisse le prédicat intact. Sur un flux de `41`, `6` et `8`, un prédicat de nombre pair fait que `filter` produit `6` et `8` dans l’ordre. Avec la même entrée, `find` renvoie `6` après avoir examiné deux éléments. `take_while` s’arrête à `41`, et les interrogations suivantes laissent le prédicat intact.

```verum
s.map(|x| f(x))            s.filter(|x| pred(x))     s.filter_map(|x| ...)
s.take(n)                  s.skip(n)
s.take_while(|x| pred)     s.skip_while(|x| pred)
s.chain(other)             s.zip(other)              s.enumerate()
s.peekable()               s.flatten()               s.fuse()
s.throttle(count, per: Duration)   s.debounce(duration)   s.chunks(n)
```

`flatten()` appelle `into_stream()` une fois pour chaque élément externe. Il conserve le curseur interne à travers `Pending` et l’interroge jusqu’à son achèvement avant de faire avancer le flux externe. Détruire l’adaptateur détruit également son curseur interne actif. `flat_map(f)` applique `f` à chaque élément externe, convertit son résultat en un flux et conserve ce curseur à travers `Pending`.

`inspect` observe chaque élément prêt puis le produit inchangé. Avec les entrées `2`, `3` et `5`, un rappel `scan` qui démarre à `10`, additionne chaque élément et renvoie `Maybe.Some(total)` produit `12`, `15` et `20`. Une interrogation de source en attente laisse les deux rappels inactifs.

`buffered(capacity)` lit à l’avance jusqu’à `capacity` éléments et les produit dans
l’ordre de la source. La capacité doit être positive. Si la source renvoie `Pending`,
l’adaptateur peut tout de même produire un élément en tampon. Il vide le tampon avant de
signaler la fin du flux.

`StreamExt` ne possède pas de méthode `buffer_unordered` ni `timeout_each`. Pour une
échéance par élément, enveloppez chaque future dans un `timeout`.

### Consommateurs (terminaux) {#consumers-terminal}

```verum
s.next(&mut self) -> StreamNext<Self>           // Future<Output = Maybe<Self.Item>>
s.for_each(|x| side_effect(x))
s.fold(init, |acc, x| ...) -> StreamFold<Self, B, F>
s.reduce(|a, b| ...) -> StreamReduce<Self, F>
s.collect<C>() -> StreamCollect<Self, C>
s.find(|x| pred) -> StreamFind<Self, P>
s.find_map(|x| ...) -> StreamFindMap<Self, F, B>
s.any(|x| pred) / s.all(|x| pred)
s.count() / s.first() / s.last() / s.nth(n)
s.min() / s.max() / s.sum() / s.product()
```

`StreamExt.next(&mut self)` renvoie une future `StreamNext<Self>` dont `Output`
vaut `Maybe<Self.Item>` (il n’existe pas de méthode `try_next` sur `StreamExt` ; pour
les flux faillibles, filtrez le `Result<T, E>` renvoyé à l’intérieur de `Maybe.Some`).

`for_each_concurrent(limit, f)` renvoie une future qui appelle `f` pour chaque élément
et interroge les futures résultantes. Chacune doit renvoyer `()`. Utilisez `Maybe.Some(n)`
avec un `n` positif pour borner le nombre de futures inachevées. `Maybe.None`
laisse ce nombre non borné.

Si la source renvoie `Pending`, le consommateur reste en attente même lorsqu’aucune
future enfant n’est en cours d’exécution. Il se termine une fois que la source est épuisée et que tous les
enfants ont terminé. Avec certains rappels, le compilateur peut rejeter des appels répétés
à `StreamForEachConcurrent.poll` avec `E312`. La logique d’interrogation se trouve dans
`core/async/stream.vr`.

### Exemple {#example}

```verum
mount core.async.interval.interval;
mount core.async.stream.StreamExt;

async fn monitor(sensor: &Sensor) using [Logger] {
    let mut s = interval(1.secs())
        .map(|_| sensor.read())
        .filter(|r| r.is_ok())
        .map(|r| r.unwrap())
        .filter(|v| v.delta() > 0.01)
        .throttle(1, 5.secs());

    while let Maybe.Some(reading) = s.next().await {
        Logger.info(f"reading: {reading}");
    }
}
```

---

## Générateurs {#generators}

Les constructeurs de `core.async.generator` produisent des éléments à la demande. Tous les
types de générateurs synchrones (`Generator<T>`, `FnGenerator<T, F>`,
`UnfoldGenerator<T, St, F>`, `RangeGenerator`, `RepeatGenerator<T>` et
`SuccessorGenerator<T, F>`) implémentent à la fois `Iterator` et `IntoIterator`, de sorte
qu’ils peuvent être pilotés directement dans des boucles `for`. Un rappel
synchrone passé à `Generator.from_fn` ou `generator_from_fn` produit chaque
`Maybe.Some(item)`. Le premier `Maybe.None` libère le rappel et ses captures.
`AsyncGenerator.from_fn` accepte un rappel d’interrogation de signature
`fn(&mut Context) -> Poll<Maybe<T>>`. Il reçoit le contexte de l’appelant à chaque
interrogation. `Pending` maintient le rappel en vie, et `Ready(None)` met fin au flux.
`close()` libère prématurément un rappel actif. Les interrogations suivantes signalent l’épuisement.

| Constructeur | Séquence |
| --- | --- |
| `generator_range(start, end)` | Entiers de `start` jusqu’à `end` exclu. Un intervalle vide ou décroissant ne produit aucun élément. |
| `generator_repeat(value)` | Clones de la graine jusqu’à ce que `close()` la libère. |
| `generator_successors(first, step)` | La graine, puis les résultats successifs de `step`. L’élément implémente `Copy` et le rappel le prend par valeur. |
| `generator_unfold(initial, step)` | Chaque appel prend la propriété de l’état et renvoie `(item, next_state)`. Cela accepte un état affine. |

```verum
mount core.async.generator.generator_successors;

fn double(n: Int) -> Int { n * 2 }

fn first_four_powers() -> Int {
    let mut total = 0;
    for n in generator_successors(1, double) {
        total = total + n;
        if n == 8 { break; }
    }
    total
}
```

`first_four_powers()` renvoie 15. Une boucle `for` peut piloter un itérateur portant un
rappel à travers plusieurs éléments. Deux expressions `next()` distinctes sur une même
variable locale portant un rappel peuvent être rejetées lors de la vérification des durées de vie, même pour
une fonction nommée sans captures.

Avec un générateur d’intervalle, chaîner `filter` et `map` peut échouer lors de la recherche
de méthode. Collecter un adaptateur `take` dans une liste peut échouer dans l’interpréteur
lorsqu’il résout `FromIterator`.

### Syntaxe des fonctions génératrices {#generator-function-syntax}

Les fonctions génératrices déclarées avec `fn*` utilisent un cadre d’exécution suspendu du langage.
L’interpréteur de bytecode peut rejeter la première reprise d’une fonction telle que
`fn* numbers(seed: Int) -> Int { yield seed; }` avec
`incompatible owned parameter calling conventions`. Les constructeurs à rappels
ci-dessus s’exécutent via des méthodes ordinaires d’itérateur et de flux. [Syntaxe des générateurs et
exemples](/fr/docs/cookbook/generators).

```verum
fn* fibonacci() -> Int {
    let (mut a, mut b) = (0, 1);
    loop {
        yield a;
        (a, b) = (b, a + b);
    }
}

for n in fibonacci().take(10) {
    print(f"{n}");
}
```

- `fn* name(...) -> T` — générateur synchrone ; renvoie `Iterator<Item=T>`.
- `async fn* name(...) -> T` — générateur asynchrone ; renvoie `AsyncIterator<Item=T>` (un `Stream<T>`).

À l’intérieur d’un générateur :

```verum
yield value;                // émettre
// `return` (sans valeur) termine le générateur
```

Les générateurs asynchrones prennent en charge `.await` :

```verum
// `Http.get_streaming` et `body.next_chunk()` n’existent pas —
// `Response` contient son corps sous forme de champ `List<Byte>` et une réponse est
// entièrement reçue au moment où vous la détenez. Le `.await` qu’un générateur peut
// utiliser est la requête elle-même.
async fn* stream_events(url: &Text) -> Event using [Http] {
    let resp = Http.get(url).await?;
    for e in parse_events(resp.body_bytes()) {
        yield e;
    }
}

for await event in stream_events("wss://…") {
    handle(event);
}
```

---

## `Nursery` — concurrence structurée {#nursery-structured-concurrency}

```verum
public type NurseryOptions is {
    timeout:   Maybe<Duration>,
    max_tasks: Maybe<Int>,
    on_error:  NurseryErrorBehavior,         // le nom du champ correspond à la syntaxe de surface
};

public type NurseryErrorBehavior is CancelAll | WaitAll | FailFast;

public type NurseryError is
    | Single(Heap<Error>)                    // échec d’une seule tâche
    | Multiple(List<Heap<Error>>)            // WaitAll a collecté plusieurs échecs
    | Timeout { pending_count: Int, completed_count: Int }
    | Closed
    | Cancelled
    | Panic(Text)
    | TaskLimitExceeded { limit: Int, attempted: Int };

// Constructeur
implement NurseryOptions {
    public fn new() -> Self;
    public fn default() -> Self;                                   // alias de new
    public fn with_timeout(self, timeout: Duration) -> Self;
    public fn with_timeout_ms(self, ms: Int) -> Self;
    public fn with_max_tasks(self, max: Int) -> Self;
    public fn with_error_behavior(self, behavior: NurseryErrorBehavior) -> Self;
}

// Fonctions délimitées de la bibliothèque standard :
public async fn with_nursery<T, F: fn(Shared<Nursery>) -> T>(
    options: NurseryOptions,
    f: F,
) -> Result<T, NurseryError>;

public async fn with_nursery_timeout<T, F: fn(Shared<Nursery>) -> T>(
    duration: Duration,
    f: F,
) -> Result<T, NurseryError>;
```

`with_nursery` passe au rappel une `Shared<Nursery>`. Appelez
`scope.get().try_spawn(future)` pour soumettre un enfant au runtime actif.
La future et sa sortie doivent satisfaire `Send`. Un appel réussi renvoie un
`TaskHandle<T>` pour attendre le résultat ou demander l’annulation via
`abort()`. Détruire ce handle laisse la nursery responsable de l’enfant.

```verum
mount core.async.nursery.{Nursery, NurseryOptions, NurseryError, with_nursery};

async fn closed_scope() -> Result<Shared<Nursery>, NurseryError> {
    with_nursery(NurseryOptions.new(), |scope| scope).await
}
```

Toutes les copies du handle observent le même état d’admission. Après l’achèvement
normal de la portée, `try_spawn` renvoie `NurseryError.Closed`. L’annulation
renvoie `NurseryError.Cancelled`. Atteindre une limite de concurrence configurée
renvoie `NurseryError.TaskLimitExceeded { limit, attempted }`. La méthode de commodité
`spawn` panique sur ces échecs.

### Échéance sur une nursery lexicale {#a-deadline-on-a-lexical-nursery}

Dans l’interpréteur, cette fonction renvoie 504. La tâche en sommeil est interrompue à son prochain point de suspension, et la nursery l’attend avant de revenir. Le budget utilise des millisecondes entières. Une opération bloquante peut prolonger l’attente.

```verum
mount core.async.nursery.NurseryError;
mount core.async.timer.sleep_ms;

async fn read_part() { sleep_ms(650).await; }

public async fn probe_batch_status() -> Int {
    nursery(timeout: 140) {
        spawn read_part();
        200
    } recover |fault| {
        match fault {
            NurseryError.Timeout { .. } => 504,
            _ => 500,
        }
    }
}
```

### Garanties {#guarantees}

- Les fonctions délimitées attendent que chaque producteur admis termine, échoue ou
  accuse réception de l’annulation. Détruire une `Nursery` possédée directement demande
  l’annulation de ses enfants restants.
- `spawned_count()` compte les admissions. `pending_count()` et
  `completed_count()` reflètent le retrait des producteurs indépendamment de la consommation
  des résultats.
- `CancelAll` demande l’annulation des tâches sœurs dès le premier échec observé.
  `WaitAll` collecte tous les échecs. `FailFast` conserve le premier échec
  observé, puis annule et vide les enfants restants avant de revenir.
- Un dépassement d’échéance enregistre les compteurs en attente et terminés et déclenche l’annulation.
  Les fonctions délimitées attendent ensuite le retrait des producteurs restants.
- Les tâches lancées héritent de la pile de contextes.

---

## Annulation {#cancellation}

L’annulation coopérative est implémentée par `core.async.cancellation`.
Une tâche annulée poursuit son exécution jusqu’à atteindre un *point d’annulation* — un
`.await` sur une future sensible à l’annulation, une vérification explicite `throw_if_cancelled`,
ou une sortie de `CancelScope`.

### Types fondamentaux {#core-types}

```verum
// Source pour un drapeau d’annulation.
CancellationTokenSource.new()
CancellationTokenSource.linked_to(&parent)            // constructeur statique ; source enfant propageant depuis le parent
  .token()     -> CancellationToken                  // handle d’observateur (peu coûteux à cloner)
  .cancel()                                          // avec CancelReason.Cancelled par défaut
  .cancel_with(reason)
  .is_cancelled() -> Bool
  .reason() -> Maybe<CancelReason>

// Handle pour observer ou annuler le drapeau partagé.
token: CancellationToken
  .is_cancelled() -> Bool
  .reason() -> Maybe<CancelReason>
  .throw_if_cancelled() -> Result<(), CancellationError>
  .cancelled() -> CancelledFuture                    // Future<Output = CancelReason>
  .register(fn()) -> Registration                    // rappel synchrone ; désenregistrement RAII
  .child_source() -> CancellationTokenSource          // arbre de propagation
  .combine(&[t1, t2, ...]) -> CancellationToken       // agrégation OU logique (fn statique)
  .with_timeout(Duration) -> CancellationToken        // annulation auto (fn statique)
  .with_deadline(Instant) -> CancellationToken
  .never() -> CancellationToken                       // sentinelle ; ne se déclenche jamais
```

`CancellationTokenSource.token()` renvoie un observateur possédé. Vous pouvez le renvoyer conjointement avec sa source ou le conserver après que la source sort de portée. Le jeton renvoyé par `core.net.shutdown.GracefulShutdown.token()` (dans [`core.net`](/fr/docs/stdlib/net), et non `core.async.cancellation`) partage également le drapeau sans emprunter le contrôleur.

### État partagé — `CancellationFlag` {#shared-state-cancellationflag}

`CancellationFlag` est l’enregistrement d’état atomique public partagé via
`Shared<CancellationFlag>` entre chaque `CancellationToken`,
`CancellationTokenSource` et `CancelScope` d’un groupe d’annulation :

| Méthode | Signature | Comportement |
|---|---|---|
| `CancellationFlag.new` | `fn new() -> CancellationFlag` | Crée un drapeau actif (non annulé) avec des registres vides de tâches en attente, de rappels et d’enfants faibles. |
| `is_cancelled` | `fn is_cancelled(&self) -> Bool` | Vérification `Acquire` sans verrou sur le mot d’état d’annulation. |
| `reason` | `fn reason(&self) -> Maybe<CancelReason>` | Renvoie un clone du motif d’annulation gagnant, ou `Maybe.None` tant que le drapeau est actif. |
| `cancel_with` | `fn cancel_with(&self, r: CancelReason) -> Bool` | Passe une seule fois de l’état actif à annulé, vide les tâches en attente, les rappels synchrones et les drapeaux enfants faibles en dehors de leurs verrous, et renvoie `true` uniquement pour l’appelant gagnant. |

`CancellationToken` implémente `Clone`. L’original et ses copies partagent un unique drapeau d’annulation, y compris lorsqu’un jeton est copié à l’intérieur de `Maybe<CancellationToken>`. Appeler `cancel()` sur l’un quelconque de ces handles rend `is_cancelled()` vrai pour tous. Un `CancellationToken.new()` distinct possède son propre drapeau.

### Motifs structurés {#structured-reasons}

```verum
type CancelReason is
    | Cancelled
    | Timeout { deadline: Instant }
    | ParentCancelled
    | Aborted(Text);
```

`CancelReason` implémente `Clone`, `Display`, `Debug`, `PartialEq` et `Eq`,
et expose `message(&self) -> Maybe<&Text>` et `is_timeout(&self) -> Bool`.
Les enfants d’un parent annulé voient `ParentCancelled` — et non le motif propre
du parent. Cela rend la traçabilité structurée explicite.

### Intégration avec `.await` {#awaitable-integration}

`token.cancelled()` renvoie une `CancelledFuture` qui se termine avec le
`CancelReason` du jeton. Composez avec `select` :

```verum
select {
    r   = work().await            => Result.Ok(r),
    res = token.cancelled().await => Result.Err(res),
}
```

Des interrogations en attente répétées avec un waker équivalent conservent un seul enregistrement. Lorsque l’adresse des données ou un rappel de réveil change, l’interrogation suivante remplace le waker précédent. Annuler le jeton réveille le waker courant une seule fois. Détruire la future en attente supprime son enregistrement.

### Pont de rappel synchrone — `Registration` {#sync-callback-bridge-registration}

```verum
let reg = token.register(|| close_file_handle(fd));
// ... faire le travail ...
// La destruction de `reg` désenregistre AVANT que l’annulation ne se déclenche. Si l’annulation
// a déjà eu lieu, le rappel s’est exécuté de manière synchrone dans `register()`.
```

### Annulation délimitée — `CancelScope` {#scoped-cancellation-cancelscope}

```verum
let scope = CancelScope.new();
let token = scope.token();
spawn worker(token.clone());
// ... travail ...
// Détruire `scope` annule `token` (sauf si `scope.dismiss()` a été appelé).
```

Variantes de portée :

```verum
CancelScope.new()                              // annulation auto à la destruction
CancelScope.linked_to(&parent_token)           // motif source enfant
CancelScope.with_timeout(Duration)             // annulation auto + échéance
scope.dismiss()                                // désactive l’annulation à la destruction
scope.cancel()                                 // explicite
```

### Règles de propagation (normatives) {#propagation-rules-normative}

1. **Parent → enfant** : `source.cancel()` se propage à chaque jeton lié
   via `child_source()` / `linked_to()`. Les enfants se déclenchent avec
   `CancelReason.ParentCancelled`.
2. **Combinaison** : les jetons issus de `CancellationToken.combine(&inputs)` se déclenchent lorsque
   n’importe quelle entrée se déclenche.
3. **Idempotence** : les appels ultérieurs à `cancel_with()` après une annulation sont
   sans effet ; le motif du premier appel l’emporte.
4. **Les rappels et wakers enregistrés** sont vidés sous verrou, puis
   invoqués sans détenir le verrou (pas de réentrance).
5. **Les enregistrements / futures détruits** se désenregistrent automatiquement.

## Abonnement asynchrone aux signaux — `core.signal` {#async-signal-subscription-core-signal}

Sur Linux et macOS, `ctrl_c()`, `terminate()` et `hup()` attendent respectivement SIGINT, SIGTERM et SIGHUP. Tous trois renvoient `Result<(), SignalStreamError>`. Les services qui gèrent plusieurs signaux d’arrêt peuvent utiliser le signal renvoyé pour décider de recharger ou de quitter.

```verum
mount core.signal.{shutdown_signals, SignalStreamError};
mount core.sys.signal.Signal;

async fn next_shutdown_signal() -> Result<Signal, SignalStreamError> {
    shutdown_signals().await
}
```

Pour des notifications répétées, `signal_stream(&signals)?` crée un `AsyncIterator` de `Result<Signal, SignalStreamError>`. Chaque abonné peut observer une livraison indépendamment, et les arrivées d’un même signal peuvent fusionner. Voir la [référence d’abonnement aux signaux](./signal.md).

## Temporisateurs {#timers}

Les temporisateurs asynchrones monotones vivent dans `core.async.timer`, et les
types d’intervalles périodiques vivent dans `core.async.interval` (ainsi que
`TimerInterval` dans `core.async.timer`).

### Veille, délai et échéance (`core.async.timer`) {#sleep-delay-and-timeout-core-async-timer}

Notez que **`delay` et `timeout` prennent `duration` EN PREMIER et `future` EN SECOND** :

```verum
sleep(duration: Duration) -> Sleep                     // Future<Output = ()>
sleep_ms(ms: Int) -> Sleep
sleep_secs(secs: Int) -> Sleep
sleep_until(deadline: Instant) -> SleepUntil           // Future<Output = ()>
poll_deadline(deadline: Instant, waker: &Waker) -> Poll<()>

delay<F: Future>(duration: Duration, future: F) -> Delay<F>             // Output = F.Output
timeout<F: Future>(duration: Duration, future: F) -> Timeout<F>         // Output = Result<F.Output, TimeoutError>
timeout_ms<F: Future>(ms: Int, future: F) -> Timeout<F>
```

```verum
mount core.async.timer.{timeout, TimeoutError};
mount core.time.Duration;

async fn fetch_bounded() -> Result<Text, TimeoutError> {
    timeout(Duration.from_secs(5), fetch_data()).await
}
```

### Structures d’état `Debounce` et `Throttle` (`core.async.timer`) {#debounce-and-throttle-state-structs-core-async-timer}

`Debounce` et `Throttle` sont des structures de contrôle de débit à état (et non des
fonctions libres encapsulant une future unique) :

| Type | Constructeurs et méthodes | Sémantique |
|---|---|---|
| `Debounce` | `Debounce.new(delay: Duration)`, `trigger(&mut self)`, `is_settled(&self) -> Bool`, `async fn settled(&self)`, `reset(&mut self)` | Chaque `trigger()` repousse l’échéance de `delay` ; `settled().await` se termine une fois que `delay` s’est écoulé sans nouveau déclenchement. |
| `Throttle` | `Throttle.new(interval: Duration)`, `try_acquire(&mut self) -> Bool`, `async fn acquire(&mut self)`, `reset(&mut self)` | Autorise au plus une opération par `interval` ; le premier appel réussit immédiatement, les appels suivants attendent jusqu’à `last_allowed + interval`. |

```verum
mount core.async.timer.{Debounce, Throttle};

async fn debounced_search() {
    let mut debouncer = Debounce.new(250.millis());
    debouncer.trigger();
    debouncer.settled().await;
}

async fn rate_limited_poll() {
    let mut limiter = Throttle.new(100.millis());
    limiter.acquire().await;   // s'exécute immédiatement au premier appel
    limiter.acquire().await;   // attend jusqu'à 100 ms après l'appel précédent
}
```

### Comparaison des types d’intervalles {#interval-types-comparison}

Quatre types d’intervalles existent dans `core.async` pour des modèles d’exécution distincts —
choisissez celui qui correspond à votre besoin : boucle bloquante, `.tick().await` asynchrone
ou `Stream` composable :

| Type / Fabrique | Module | Forme d’API | Comportement |
|---|---|---|---|
| `Interval` | `core.async.interval` | Bloquant `tick(&mut self) -> Int` | Endort le **fil d’exécution appelant** via `Time.sleep` ; renvoie le nombre de périodes écoulées (`1` normalement, `> 1` si des tics ont été manqués) et rattrape sans dérive. |
| `AsyncInterval` (`interval(period: Duration)`, `interval_ms(ms: Int)`) | `core.async.interval` | `Stream<Item = ()>` | Flux non bloquant produisant `()` à chaque `period` (les périodes négatives sont bornées à `0`) ; se compose avec les combinateurs `StreamExt`. |
| `TimerInterval` | `core.async.timer` | Asynchrone `tick(&mut self).await -> Instant` | Méthode asynchrone renvoyant l’`Instant` monotone planifié de chaque tic à l’aide de `sleep_until`. Constructeurs : `TimerInterval.new(period)` et `TimerInterval.immediate(period)`. |
| `StreamInterval` (`interval(period_ms: Int)`) | `core.async.stream` | `Stream<Item = ()>` | Espace réservé de flux léger en millisecondes entières dont `poll_next` renvoie actuellement `Poll.Ready(Maybe.Some(()))` immédiatement ; privilégiez `core.async.interval.interval(Duration)` ou `TimerInterval` pour une cadence temporisée réelle. |

### Intervalles périodiques (`core.async.interval`) {#periodic-intervals-core-async-interval}

```verum
mount core.async.interval.{Interval, AsyncInterval, interval, interval_ms};
mount core.async.timer.TimerInterval;

// 1. Horloge bloquante sur fil (renvoie le nombre de tics écoulés)
fn blocking_heartbeat() {
    let mut ticker = Interval.new(500.millis());
    let elapsed_ticks = ticker.tick();
    if elapsed_ticks > 1 {
        print(f"missed {elapsed_ticks - 1} tick(s)");
    }
}

// 2. Horloge par méthode asynchrone (renvoie l'Instant planifié)
async fn async_heartbeat() {
    let mut ticker = TimerInterval.new(500.millis());
    loop {
        let _tick_at = ticker.tick().await;
        update_ui();
    }
}

// 3. Horloge basée sur Stream (se compose avec StreamExt)
async fn five_ticks() {
    interval(100.millis())
        .take(5)
        .for_each(|_| { print("tick"); })
        .await;
}
```

| Type | Constructeurs et méthodes |
|---|---|
| `Interval` | `Interval.new(period: Duration)`, `Interval.immediate(period: Duration)`, `tick(&mut self) -> Int`, `period(&self) -> Duration`, `reset(&mut self)` |
| `AsyncInterval` | `AsyncInterval.new(period: Duration)`, `interval(period: Duration) -> AsyncInterval`, `interval_ms(ms: Int) -> AsyncInterval`, `period(&self) -> Duration`, `reset(&mut self)`, `Stream<Item = ()>` |

---

## Runtime et exécuteur {#runtime-and-executor}

```verum
type AsyncRuntimeConfig is { ... };
type AsyncRuntime is { ... };              // `core.async.executor`
type LocalExecutor is { ... };
type ExecutorTimeoutError is ();           // `core.async.executor` (`core.async.select` définit également `TimeoutError` comme alias de `SelectTimeoutError`)
// ExecutionEnv réside dans `core.runtime.env` (`core.runtime`), et non dans `core.async.executor`.

RuntimeBuilder.new() -> RuntimeBuilder
builder.stack_size(bytes).max_tasks(n)
       .enable_work_stealing().enable_io().enable_time()
       .build() -> AsyncRuntime

rt.block_on(future) -> Output              // rt: AsyncRuntime
rt.spawn(future) -> JoinHandle<T>
rt.shutdown()                              // aucune variante avec échéance n’existe
```

Au sein d’un `AsyncRuntime` en cours d’exécution, `.await` sur une `Future` lui fournit un waker. Pendant que cette future est en attente, le runtime dessert les tâches en file et les temporisateurs arrivés à échéance. Une tâche peut attendre le `JoinHandle` d’une tâche sœur immédiatement après l’avoir lancée. En dehors d’un runtime enregistré, attendre une future autonome continue de l’interroger après des cessions coopératives.

### Fonctions auxiliaires globales {#global-helpers}

```verum
block_on(future) -> Output                 // boucle d’interrogation autonome avec noop_context() ; n’entre pas dans AsyncRuntime
spawn(future) -> JoinHandle<T>
current_runtime() -> Maybe<&AsyncRuntime>
```

### `LocalExecutor` {#localexecutor}

Exécuteur monothread pour les futures `!Send` :

```verum
let mut exec = LocalExecutor.new();
exec.spawn_local(future);
exec.spawn_local(main_future);
// `run_until_complete(&mut self) -> Int` ne prend AUCUNE future et renvoie le
// nombre de tâches qu’il a pilotées. Lancez tout d’abord, puis pilotez.
// Il n’existe pas de `run_until`.
let completed = exec.run_until_complete();
```

:::warning

**Limitation connue :** la séquence ci-dessus panique dès
qu’il y a une tâche à piloter.

```text
Panic: GetFieldNamed: receiver is not a heap object (kind=nil)
```

Chaque appel fonctionne isolément — `new()`, un `spawn_local` isolé et
`run_until_complete` sur un exécuteur vide reviennent tous normalement. La panique nécessite une
tâche lancée qui est effectivement pilotée, si bien qu’un test qui s’arrêterait avant
cela déclarerait l’API saine. `block_on` échoue aussi, différemment :
`method 'poll' not found on receiver of runtime kind Int`.

**Piloter une future avec `spawn` et `.await` :**

```verum
mount core.async.{spawn};

async fn work(n: Int) -> Int { return n * 2; }

fn main() {
    let handle = spawn(async {
        let v = work(3).await;
        print(f"spawned={v}");
    });
    handle.await;
    print("joined");
}
```

```text
spawned=6
joined
```

`spawn` renvoie un handle et attendre ce handle pilote la tâche jusqu’à
son achèvement — l’attente fonctionne depuis une fonction synchrone `fn main`.
C’est le point d’entrée pris en charge pour piloter des tâches asynchrones.

:::

---

## Configuration du lancement (`spawn`) {#spawn-configuration}

`core.async.spawn_config.spawn_with_config` soumet une future au runtime actif et renvoie un `JoinHandle` pour sa sortie. La future et sa sortie doivent toutes deux implémenter `Send`. L’ordonnancement utilise les valeurs par défaut du runtime actif. Les réglages de priorité, d’isolation, de reprise, de redémarrage, d’échéance et de nom n’ont aucun effet d’ordonnancement via cette fonction.

```verum
fn submit<F: Future + Send>(future: F) -> JoinHandle<F.Output>
where F.Output: Send
{
    spawn_with_config(SpawnConfig.new(), future)
}
```

---

## Réessai et disjoncteur {#retry-and-circuit-breaker}

`execute_with_retry(f, max_attempts, backoff_ms)` appelle une opération synchrone renvoyant `Result<T, Text>`. Après chaque échec, elle attend le délai de base multiplié par le nombre de tentatives échouées. Elle renvoie le premier résultat réussi ou la dernière erreur. Un budget de tentatives vide renvoie immédiatement une erreur.

`execute_with_retry_config(f, config)` applique un délai exponentiel. `RetryConfig.new` prend le nombre total de tentatives, le délai initial en millisecondes, le délai maximal en millisecondes et le facteur de croissance entier. Le maximum s’applique à chaque délai, y compris au premier. La valeur par défaut autorise trois tentatives, avec un délai initial de 100 ms, un facteur de deux et un plafond de 5 s.

```verum
let retry = RetryConfig.new(4, 25, 200, 2);
```

### Disjoncteur {#circuit-breaker}

`CircuitBreakerConfig.new` accepte le nombre d’échecs consécutifs qui ouvre le circuit, le temps de refroidissement en millisecondes et le nombre maximal d’appels d’essai pendant la reprise. Les trois valeurs doivent être positives ou nulles. Un seuil d’échec nul ouvre le circuit dès son premier échec. Une limite d’essais nulle empêche un circuit ouvert d’admettre des appels de reprise.

```verum
let mut breaker = CircuitBreaker.new(CircuitBreakerConfig.new(2, 30_000, 1));
assert(breaker.is_call_allowed());
breaker.record_failure();
assert(breaker.is_call_allowed());
breaker.record_failure();
assert(!breaker.is_call_allowed());
```

Après le refroidissement, chaque vérification `is_call_allowed()` réussie réserve un essai. Les vérifications suivantes renvoient `false` une fois la limite d’essais atteinte. Un essai réussi ferme le circuit. Un essai échoué déclenche un autre refroidissement. Un succès signalé alors que le circuit est déjà ouvert le laisse ouvert.

---

## Fonctions auxiliaires parallèles {#parallel-helpers}

Les fonctions auxiliaires consomment une liste dans l’ordre d’entrée. `parallel_map` renvoie une valeur
par entrée, `parallel_filter_map` conserve chaque charge utile `Some`, et
`parallel_for_each` appelle son visiteur une fois par élément. Une fonction de projection peut renvoyer
une valeur possédée ou une référence vers un argument externe qui vit assez longtemps.
L’interpréteur prend en charge un visiteur qui capture un `Shared<AtomicInt>` par
valeur. Il rejette un visiteur qui modifie une variable de pile capturée.

`parallel_reduce` effectue un pliage à gauche et renvoie `Maybe.None` pour une
liste vide. Ces quatre fonctions auxiliaires traitent leur entrée séquentiellement quel que soit le
nombre de travailleurs, y compris zéro.

`parallel_scan_exclusive` (importé depuis `core.async.parallel`) prend une opération associative et une valeur
initiale. Sa première sortie est la valeur initiale et chaque sortie suivante
inclut les entrées précédentes. Une liste vide produit une liste vide.
Une longueur non vide doit être une puissance de deux. Les autres longueurs paniquent.

```verum
let inputs: List<Int> = [3, 1, 4, 1];
let doubled = parallel_map(inputs, 0, |n: Int| n * 2);
let prefixes = parallel_scan_exclusive(doubled, 0, |a: Int, b: Int| a + b);
assert(prefixes[3] == 16);
```

---

## Intrinsèques bas niveau (`intrinsics.vr`) {#low-level-intrinsics-intrinsics-vr}

```verum
type ExecutorHandle is { handle: Int };

ExecutorHandle.current() -> Maybe<ExecutorHandle>
ExecutorHandle.in_async_context() -> Bool

spawn_with_env(future) -> JoinHandle<T>
executor_spawn(&exec, future) -> JoinHandle<T>
executor_block_on(future) -> Output
future_poll_sync(&mut future, &mut cx) -> Maybe<Output>
yield_now() -> IntrinsicsYieldNow

async_sleep_ms(ms) / async_sleep_ns(ns)     // réexportées depuis core.intrinsics.runtime.async_ops
```

`ExecutorHandle.current()` lit l’emplacement de contexte local au fil `0` (`SLOT_RUNTIME = 0`)
via `core.sys.common.ctx_get(0_u8)`, renvoyant `Maybe.Some(ExecutorHandle { handle: ptr as Int })`
lorsqu’un `AsyncRuntime` est actif sur le fil et `Maybe.None` sinon.
`ExecutorHandle.in_async_context()` renvoie `ExecutorHandle.current().is_some()`.

`future_poll_sync` interroge une `Future` une seule fois. Elle renvoie `Maybe.Some(output)` à l’achèvement et `Maybe.None` tant qu’elle est en attente. La future reçoit le waker provenant du `Context` de l’appelant. Pour une boucle d’interrogation manuelle, maintenez le waker en vie et créez un contexte à partir de celui-ci pour chaque interrogation. Une sortie empruntée suit la durée de vie de sa source. `yield_now()` renvoie une future `IntrinsicsYieldNow` qui appelle `cx.waker().wake_by_ref()` et renvoie `Poll.Pending` lors de sa première interrogation, puis `Poll.Ready(())` à l’interrogation suivante.

---

## `Waker` et `Context` {#waker-and-context}

```verum
public type affine Waker is { raw: RawWaker };
public type Context is { waker: &Waker };
public type RawWaker is { data: &unsafe Byte, vtable: RawWakerVTable };
public type RawWakerVTable is {
    clone: fn(&unsafe Byte) -> RawWaker,
    wake: fn(&unsafe Byte),
    wake_by_ref: fn(&unsafe Byte),
    drop: fn(&unsafe Byte),
};
```

| Opération | Signature / Comportement |
|---|---|
| `noop_waker()` | `-> Waker` — crée un waker sans effet |
| `noop_context()` | `-> Context` — crée un contexte d’interrogation adossé à un waker sans effet |
| `Context.from_waker(waker: &Waker)` | `-> Context` — encapsule un waker emprunté pour l’interrogation |
| `cx.waker()` | `-> &Waker` — emprunte le waker depuis `Context` |
| `waker.wake()` | consomme le waker et met la tâche en file |
| `waker.wake_by_ref()` | met la tâche en file sans consommer le waker |
| `waker.will_wake(&other)` | `-> Bool` — indique si deux wakers ciblent la même tâche |
| `waker.clone()` | `-> Waker` — clone le handle de notification |

Un clone possède son handle de notification et peut survivre au waker d’origine ou
au contexte d’interrogation. Les adaptateurs qui implémentent des rappels bruts construisent un waker
avec `unsafe { Waker.from_raw(raw) }`. L’appelant transfère un handle vivant
et garantit que chaque clone conserve des données et des rappels valides.
`wake_by_ref` préserve le handle. `wake` ou `drop` le consomme.

---

## Héritage du contexte à travers `.await` et `spawn` {#context-inheritance-across-await-and-spawn}

- `.await` préserve la pile de contextes courante à l’identique.
- `spawn` prend un instantané de la pile de contextes du parent au moment du lancement.
- `nursery { spawn ... }` — les tâches héritent des contextes de la nursery.
- Les canaux ne propagent **pas** les contextes (ce sont de purs tuyaux de données).

Voir **[Langage → système de contextes](/fr/docs/language/context-system)** pour les règles.

---

## `semaphore` — limiteur coopératif de tâches {#semaphore-cooperative-task-limiter}

```verum
mount core.async.semaphore.AsyncSemaphore;

async fn main() {
    let sem = AsyncSemaphore.new(1);
    {
        let permit = sem.acquire().await.unwrap();
        assert_eq(sem.available_permits(), 0);
    }
    assert_eq(sem.available_permits(), 1);
    sem.close();
    assert(sem.acquire().await.is_err());
}
```

Utilisez `try_acquire()` pour tenter une acquisition sans attendre. Transférez le
permis à l’opération qui possède l’emplacement, ou appelez `permit.release()` pour le
rendre plus tôt. `add_permits(n)` augmente la capacité disponible.
Fermer le sémaphore rejette les nouvelles acquisitions et réveille les tâches en attente.

Déploiements typiques :

  - répartition sortante bornée (N requêtes HTTP simultanées)
  - emprunt depuis un pool de connexions à une base de données
  - limitation du débit des tâches asynchrones liées au CPU (N inférences parallèles)
  - contre-pression producteur/consommateur sans canal

## `backoff` — politiques de délai de réessai {#backoff-retry-delay-policies}

```verum
mount core.async.backoff.{Backoff, BackoffStrategy};
mount core.async.timer.sleep;
mount core.time.Duration;

let mut bo = Backoff.exponential_full_jitter(
    Duration.from_millis(100),
    Duration.from_secs(30),
).with_max_attempts(5);

loop {
    match try_operation() {
        Result.Ok(r)  => return Result.Ok(r),
        Result.Err(_) => match bo.next_delay() {
            Maybe.Some(d) => sleep(d).await,
            Maybe.None    => return Result.Err(MaxAttemptsReached),
        },
    }
}
```

Quatre stratégies standards de l’industrie :

| Stratégie | Formule | Remarques |
| -------- | ------- | ----- |
| `ExponentialNoJitter` | `base × 2^n` | déterministe |
| `ExponentialFullJitter` | `rand(0, base × 2^n)` | valeur par défaut AWS |
| `ExponentialDecorrelated` | `rand(base, prev × 3)` | livre blanc AWS ; idéal pour les grandes flottes |
| `FibonacciFullJitter` | `base × F(n+1)` avec gigue | montée plus douce |

Arithmétique entière protégée contre le dépassement sur des microsecondes. Dès que
`base × 2^attempt` dépasserait `UInt64`, la valeur brute
sature à `cap_us` — les valeurs pathologiques de `max_attempts`
plafonnent au seuil configuré au lieu de reboucler.

---

## Protocoles d’E/S asynchrones (`core.async.io_protocols`) {#async-i-o-protocols-core-async-ioprotocols}

Protocoles d’E/S asynchrones fondés sur l’interrogation et adaptateurs de futures
ponctuelles possédées (réexportant `IoResult`, `IoErrorKind` et `StreamError` depuis
`core.io.protocols`) :

```verum
public type AsyncRead is protocol {
    fn poll_read(&mut self, cx: &mut Context, buf: &mut List<Byte>) -> Poll<IoResult<Int>>;
};

public type AsyncWrite is protocol {
    fn poll_write(&mut self, cx: &mut Context, buf: List<Byte>) -> Poll<IoResult<Int>>;
    fn poll_flush(&mut self, cx: &mut Context) -> Poll<IoResult<()>>;
    fn poll_shutdown(&mut self, cx: &mut Context) -> Poll<IoResult<()>>;
};

public type AsyncBufRead is protocol {
    fn poll_fill_buf(&mut self, cx: &mut Context) -> Poll<IoResult<List<Byte>>>;
    fn consume(&mut self, amt: Int);
};
```

| Adaptateur / Fabrique | Signature | Comportement |
|---|---|---|
| `ReadFuture<R>` / `read_async` | `fn read_async<R: AsyncRead>(reader: R, buf: List<Byte>) -> ReadFuture<R>` | `Future<Output = IoResult<Int>>` ; interroge `reader.poll_read(cx, &mut self.buf)`. |
| `WriteFuture<W>` / `write_async` | `fn write_async<W: AsyncWrite>(writer: W, buf: List<Byte>) -> WriteFuture<W>` | `Future<Output = IoResult<Int>>` ; boucle sur les écritures partielles jusqu’à ce que tous les octets soient écrits, signalant `WriteZero` sur une écriture nulle pour une entrée non vide et `InvalidData` pour un décompte d’octets hors plage. |
| `FlushFuture<W>` / `flush_async` | `fn flush_async<W: AsyncWrite>(writer: W) -> FlushFuture<W>` | `Future<Output = IoResult<()>>` ; interroge `writer.poll_flush(cx)`. |

Voir [`core.io`](/fr/docs/stdlib/io) pour les protocoles synchrones `Read`/`Write`/`Seek`/`BufRead`
et les enveloppes concrètes de fichiers et de flux.

---

## Barrière de panique asynchrone (`core.async.panic_fence`) {#async-panic-boundary-core-async-panicfence}

`PanicFence<F>` enveloppe une `Future` explicite afin que les paniques levées pendant
`F.poll` soient interceptées et converties en `Result.Err(IntrinsicPanicInfo)` au lieu
de dérouler silencieusement la tâche de l’exécuteur :

```verum
mount core.async.panic_fence.{PanicFence, panic_safe};
mount core.intrinsics.control.IntrinsicPanicInfo;

public type PanicFence<F: Future> is {
    inner: F,
    complete: Bool,
};

public fn panic_safe<F: Future>(future: F) -> PanicFence<F>;
// implement<F: Future> Future for PanicFence<F> {
//     type Output = Result<F.Output, IntrinsicPanicInfo>;
// }
```

- **Réessayable tant qu’elle est en attente :** `Poll.Pending` réinitialise le drapeau d’achèvement afin que les interrogations suivantes pilotent normalement la future interne.
- **Achèvement unique :** `Poll.Ready(Result.Ok(value))` et une panique interceptée (`Poll.Ready(Result.Err(info))`) terminent tous deux la barrière ; l’interroger à nouveau panique avec `"PanicFence polled after completion"`.
- **Propriété sur place :** la barrière conserve `inner` en vie jusqu’à ce que la barrière elle-même soit détruite, permettant à une valeur prête d’emprunter depuis `inner` ou le contexte de l’appelant.
- **Frontière `Future` explicite :** passez une valeur `Future` explicite ; les appels ordinaires à `async fn` à évaluation stricte s’exécutent au moment de l’invocation et nécessitent une frontière au site d’appel. Réservez `panic_safe` aux frontières de gestionnaires par requête ou par connexion plutôt que d’envelopper globalement l’infrastructure de l’exécuteur.

---

## Diagnostics du runtime (`core.async.diagnostics`) {#runtime-diagnostics-core-async-diagnostics}

Instantanés d’introspection en lecture seule de l’état des tâches asynchrones sans
surface de mutation ni échappement de continuation (pendant de `core.mem.diagnostics`
et `core.diagnostics`) :

### `TaskLifecycleState` {#tasklifecyclestate}

Implémente `Display` (en minuscules `"pending"`..`"failed"`), `Debug`, `PartialEq` et `Eq` :

| Variante | Terminale ? | Signification |
|---|---|---|
| `Pending` | Non | Lancée mais pas encore interrogée. |
| `Running` | Non | En cours d’exécution sur un exécuteur. |
| `Parked` | Non | A renvoyé `Poll.Pending` ; en attente sur un `Waker`. |
| `Completed` | Oui | Terminée normalement avec une valeur. |
| `Cancelled` | Oui | Explicitement annulée avant de produire une valeur. |
| `Failed` | Oui | A paniqué pendant l’exécution (message dans `last_error`). |

### `TaskInfo` {#taskinfo}

Implémente `Display` (résumé de journal sur une ligne) et `Debug` (vidage post-mortem multi-lignes) :

| Membre | Signature / Type | Description |
|---|---|---|
| `TaskInfo.new` | `fn new(id: TaskId, state: TaskLifecycleState, name: Text, poll_count: Int, last_error: Text) -> TaskInfo` | Construit un instantané de tâche. |
| `id` | `fn id(&self) -> &TaskId` | Identifiant de tâche stable. |
| `is_terminal` | `fn is_terminal(&self) -> Bool` | `true` pour `Completed`, `Cancelled` ou `Failed`. |
| `format_panic_context` | `fn format_panic_context(&self) -> Text` | Bloc de contexte de panique indenté de deux espaces incluant `id`, `state`, `name`, `poll_count` et `last_error` optionnel. |

---

## Voir aussi {#see-also}

- **[sync](/fr/docs/stdlib/sync)** — atomiques, mutex et variables de condition utilisés par le code asynchrone.
- **[runtime](/fr/docs/stdlib/runtime)** — `ExecutionEnv`, supervision.
- **[time](/fr/docs/stdlib/time)** — `Duration`, `Instant`, intrinsèques temporelles.
- **[Langage → asynchrone et concurrence](/fr/docs/language/async-concurrency)** — syntaxe de surface (`async fn`, `.await`, `spawn`, `nursery`, `select`).
- **[Architecture → niveaux d’exécution](/fr/docs/architecture/runtime-tiers)** — mécanismes internes de l’exécuteur.
