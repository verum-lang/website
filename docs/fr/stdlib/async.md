---
sidebar_position: 1
title: async
description: "Futures, tâches, canaux, flux, temporisateurs, nursery, select et parallélisme."
status: partial
status_detail: "La couverture de conformité varie selon l'API et le backend. Certains programmes asynchrones compilent et s'exécutent nativement, mais cela n'établit pas la parité pour chaque exécuteur, échéance, annulation ou chemin de nettoyage. La séquence LocalExecutor prescrite par cette page panique dès qu'elle a une tâche à exécuter, et block_on échoue également ; spawn suivi de l'attente du handle fonctionne — voir la section LocalExecutor."
locale: "fr"
canonicalId: "stdlib/async"
canonicalSha256: "46951bc403ce7c5f"
slug: "/fr/docs/stdlib/async"
---

# `core.async` — Exécution asynchrone {#core-async-asynchronous-execution}

**Vérifications des backends :** les vérifications HTTP de l'interpréteur couvrent
les réponses binaires, les échéances d'en-têtes, l'annulation avant la lecture et une
échéance globale sur des en-têtes arrivant lentement. Ce même chemin HTTP complet
n'a pas encore été validé nativement. Les vérifications natives couvrent le succès
des gestionnaires avides, les erreurs typées et les paniques interceptées ; elles n'établissent pas
la correction générale de l'annulation ni du nettoyage des ressources. Voir
[l'évaluation asynchrone avide](/fr/docs/language/async-concurrency#async-functions)
et [la durée de vie des gardes](/fr/docs/language/async-concurrency#mutex-rwlock).

Boîte à outils asynchrone complète : protocole `Future`, exécuteurs, canaux,
flux asynchrones, temporisateurs, concurrence structurée (`nursery`), mise en course (`select`),
disjoncteurs, politiques de nouvelle tentative et utilitaires parallèles.

## Statut des modules {#module-status}

Chaque module `core.async.*` porte un statut de conformité explicite afin que
vous sachiez sur quoi vous pouvez compter aujourd'hui par rapport à ce qui est encore en cours.
Le statut constitue la table de vérité de la surface d'API du module telle qu'elle est
exercée par `core-tests/async/<module>/` sous `verum test
--interp` (interpréteur VBC (Verum Bytecode) de Niveau 0) et `verum test --aot` (LLVM
AOT de Niveau 1, `--test-threads 1`).

| Statut | Signification |
|---|---|
| **complete** | Tout ce que **stable** exige, plus le seuil de couverture fixé par l'inventaire de conformité pour sa mention maximale : lois algébriques épinglées par des tests basés sur les propriétés, intégration inter-stdlib vérifiée, et constats d'audit du module intégrés ou routés. L'achèvement exige également des vérifications de bout en bout dans l'interpréteur et le backend AOT natif ; **stable** seul n'implique pas cela. |
| **stable** | La suite couverte réussit sous l'interpréteur. La couverture native doit être indiquée séparément ; ce statut n'établit pas la parité entre backends. Voir la [convention de statut partagée](./status-convention.md#status-keywords). |
| **partial** | Seul un sous-ensemble de l'API dispose d'une couverture mesurée. Consultez les limitations spécifiques aux backends avant utilisation ; un test passant ou non ignoré ne garantit pas à lui seul la sûreté en production. |
| **regression-only** | Le module est bloqué par des défauts en amont dans la stdlib ou au niveau du langage. Les tests d'API publique ne passent pas encore — seuls des tests de régression marqués `@ignore` existent pour verrouiller la forme des bogues. À éviter en production jusqu'à promotion. |
| **undocumented** | La documentation de cette référence fait autorité, mais le module n'a pas encore été routé via la suite de conformité `core-tests/`. La page actuelle est un instantané au mieux de la source ; elle peut diverger du comportement à l'exécution. |
| **unverified** | La suite de conformité n'a pas été exécutée sur ce module, donc rien sur cette ligne ne constitue une mesure. Distinct de **undocumented** : le module EST routé dans `core-tests/`, mais aucun résultat n'a été enregistré depuis la vérification de vivacité qui a commencé à en exiger un. |

| Module | Statut | Suite de conformité |
|---|---|---|
| `poll.vr`          | **partial** | [core-tests/async/poll](https://github.com/verum-lang/verum/tree/main/core-tests/async/poll) — 42 unitaires + 21 propriétés + 14 intégration + 7 régressions comme garde-fou (79 fonctionnels, 0 épinglé) |
| `waker.vr` | **partial** | `Waker.will_wake` compare l'adresse des données et les deux callbacks de réveil. Un clone est égal à sa source. Deux valeurs `noop_waker()` construites indépendamment peuvent être inégales dans l'interpréteur. [Tests d'identité Waker](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/async/cancellation/address_backed_waker.vr) |
| `future.vr`        | **partial**  | [core-tests/async/future](https://github.com/verum-lang/verum/tree/main/core-tests/async/future) — construction, variantes de SelectResult et interopérabilité Maybe. Les futures auto-pilotés peuvent retourner une valeur possédée ou une référence détenue pour l'appelant. Les `join` et `select` génériques comportent des restrictions d'ownership supplémentaires. |
| `backoff.vr`       | **partial**  | [core-tests/async/backoff](https://github.com/verum-lang/verum/tree/main/core-tests/async/backoff) — 14 fonctionnels (variante BackoffStrategy + couverture par filtrage) + 7 régressions épinglées (`Backoff.<ctor>` bloqué par un manque d'intrinsèque CSPRNG en amont partagé avec `reservoir`) |
| `task.vr`          | **partial**  | [core-tests/async/task](https://github.com/verum-lang/verum/tree/main/core-tests/async/task) — les identités de tâches et l'algèbre des erreurs de jointure disposent d'une couverture ciblée ; l'exécution complète par l'ordonnanceur reste limitée par l'intégration runtime. |
| `diagnostics.vr`   | **partial**  | [core-tests/async/diagnostics](https://github.com/verum-lang/verum/tree/main/core-tests/async/diagnostics) — 15 fonctionnels (cycle de vie à 6 variantes `TaskLifecycleState` + partition + classification des états terminaux + histogramme `List`). Module de types de données purs — aucune dépendance runtime. |
| `cancellation.vr` | **partial** | Un observateur en attente peut remplacer son waker ou se désinscrire lorsqu'il est libéré. L'annulation réveille les observateurs inscrits et publie le motif avant d'invoquer les callbacks. [Tests d'observateur d'annulation](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/async/cancellation/observer_lifecycle.vr) |
| `channel.vr`       | **partial**  | [core-tests/async/channel](https://github.com/verum-lang/verum/tree/main/core-tests/async/channel) — 12 fonctionnels (algèbre des variantes `TrySendError` + `TryRecvError` + récupération de charge utile + classification du signal de nouvelle tentative). |
| `broadcast.vr`     | **partial**  | [core-tests/async/broadcast](https://github.com/verum-lang/verum/tree/main/core-tests/async/broadcast) — 18 fonctionnels (`BroadcastRecvError` + `TryRecvResult<T>` à 4 variantes + `LagPolicy` à 3 variantes + interopérabilité Maybe). |
| `select.vr`        | **partial**  | [core-tests/async/select](https://github.com/verum-lang/verum/tree/main/core-tests/async/select) — 12 fonctionnels (`Either<A,B>` + `SelectError` + comptabilité du résultat de course). |
| `nursery.vr`       | **partial**  | [core-tests/async/nursery](https://github.com/verum-lang/verum/tree/main/core-tests/async/nursery) — 8 fonctionnels (`NurseryErrorBehavior` à 3 politiques + ordre de priorité/sévérité). |
| `spawn_config.vr`  | **partial**  | [core-tests/async/spawn_config](https://github.com/verum-lang/verum/tree/main/core-tests/async/spawn_config) — 21 fonctionnels (`RestartPolicy` + `IsolationLevel` + ordre à 4 rangs `Priority` + classification `will-restart`). |
| `spawn_with.vr`    | **partial**  | [core-tests/async/spawn_with](https://github.com/verum-lang/verum/tree/main/core-tests/async/spawn_with) — 10 fonctionnels (cycle de vie du disjoncteur `CircuitState` à 3 variantes Closed → Open → HalfOpen → Closed + classification `can-attempt`). |
| `executor.vr`      | **partial** (surface de configuration) | [core-tests/async/executor](https://github.com/verum-lang/verum/tree/main/core-tests/async/executor) — toute la surface de configuration est exercée et passe sous l'interpréteur : construction de `RuntimeBuilder`, ses accesseurs en écriture et chaînes complètes de monteur, les préréglages `AsyncRuntimeConfig` (`default` / `cpu_bound` / `io_bound`) et leur surface de configuration, les conteneurs en masse de monteurs et les lois algébriques auxquelles obéissent les préréglages. Un aller-retour réel `block_on(future)` attend la compilation AOT. |
| `stream.vr`        | **partial**  | [core-tests/async/stream](https://github.com/verum-lang/verum/tree/main/core-tests/async/stream) — les suites unitaires, de propriétés, d'intégration et de régression sont toutes vertes sous l'interpréteur. Le comportement épinglé inclut les lois de `size_hint` aux bornes `empty` / `once` / `repeat`, le maintien de l'épuisement de la boucle de poll, la terminaison pilotée par générateur via `stream_from_fn`, le drainage d'une `List` par un pilote de poll manuel et le clonage d'un type d'élément générique. La couverture des adaptateurs chaînés (`map` / `filter` / `take` les uns sur les autres) est différée en attendant la distribution via des blocs `implement` contraints. |
| `generator.vr`     | unverified   | — lié au runtime ; différé en attendant le banc d'essai de l'exécuteur |
| `timer.vr`         | **partial**  | [core-tests/async/timer](https://github.com/verum-lang/verum/tree/main/core-tests/async/timer) — la surface de construction pour `Sleep`, `SleepUntil` et `Delay`, la partition immédiat contre premier tic de `TimerInterval`, les allers-retours de la machine à états de rebond (`debounce`) et de régulation (`throttle`), le refus d'un instant non monotone, la réinitialisation suivie d'acquisition sur des intervalles représentatifs et l'égalité `TimeoutError`. Les repères de régression couvrent le mauvais routage de `Duration.from_millis` décrit sous Limitations connues. |
| `parallel.vr` | **partial** (interpréteur) | Les utilitaires de collection traitent les éléments dans l'ordre. L'interpréteur prend en charge les captures possédées et rejette les captures de pile mutables dans un visiteur. [Tests de collection](https://github.com/verum-lang/verum/tree/main/core-tests/async/parallel) |
| `panic_fence.vr` | **partial** (interpréteur) | Enveloppez un future explicite avec `panic_safe(future)`. Un poll en attente peut être réessayé. Un poll prêt retourne `Result.Ok(value)`, et une panique pendant le poll interne retourne `Result.Err(info)` avec son message et sa localisation optionnelle. Les deux issues terminent la barrière. Le poller à nouveau provoque une panique. La barrière conserve son future interne jusqu'à sa libération, afin qu'une valeur prête puisse l'emprunter. [Test du cycle de vie de panic_fence](https://github.com/verum-lang/verum/blob/main/vcs/specs/core/async/panic_fence_lifecycle.vr) |
| `semaphore.vr` | **cycle de vie des permis** (interpréteur) | L'acquisition en file d'attente, l'annulation, la restitution de permis et la fermeture sont exercées sur la bibliothèque standard. [Test du cycle de vie des sémaphores](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/tests/semaphore_waiters.rs) |
| `async_iterator.vr`| **complete** (surface de protocole) | [core-tests/async/async_iterator](https://github.com/verum-lang/verum/tree/main/core-tests/async/async_iterator) — 4 unitaires + 3 propriétés + 2 intégration + 1 régression VERTS sous l'interpréteur. Épingle : les deux protocoles (`AsyncIterator`, `IntoAsyncIterator`) se montent proprement sans panique de chargement d'archive ; les fonctions génériques bornées par protocole compilent (`A: AsyncIterator`, `B: IntoAsyncIterator + Clone`) ; l'implémentation générique d'auto-conversion `IntoAsyncIterator` compile via un corps `@inline`-identité ; la projection de type associé `B.IntoAsyncIter` se résout à la frontière de fonction ; la signature aller-retour `List<A: AsyncIterator>` compile. L'implémentation générique Stream→AsyncIterator est différée en attendant les travaux en amont sur la réduction de projection du résolveur de protocoles (chaque type de forme `Stream` porte sa propre implémentation directe `AsyncIterator` dans son module propriétaire jusqu'à l'arrivée du résolveur). |
| `intrinsics.vr`    | **partial**  | Les [tests de polling](https://github.com/verum-lang/verum/tree/main/core-tests/async/intrinsics) couvrent les charges utiles prêtes, un future en attente et une notification de réveil fournie par l'appelant. Les opérations `spawn` et `sleep` nécessitent un exécuteur configuré. |

### Couverture des backends {#backend-coverage}

Un programme asynchrone avide élémentaire compile vers un exécutable natif :

```verum
async fn work() -> Int { 21 }

async fn main() {
    let v = work().await;
    print(f"async={v + v}");
}
```

`verum build` produit un binaire natif dont la sortie enregistrée est `async=42`.
Ce contrôle établit l'exécution asynchrone avide de base, et non la correction complète de l'exécuteur ou
du nettoyage des ressources.

Un permis de sémaphore acquis consomme un emplacement. La libération explicite et la sortie de
portée restituent toutes deux cet emplacement une fois. Les tâches en attente acquièrent dans l'ordre de la file. Si une tâche en attente notifiée
est libérée avant de prendre le permis, la prochaine tâche en attente active est réveillée.
La fermeture du sémaphore réveille les acquéreurs en attente avec `SemaphoreError.Closed`.

## `Poll<T>` — l'algèbre à deux états {#poll-the-two-state-algebra}

> **Statut : complete.**
> Conformité complète de l'API publique sous Niveau 0 (interpréteur) et Niveau 2
> (LLVM AOT, `--test-threads 1`). 42 tests unitaires + 21 tests de propriétés + 14 tests
> d'intégration + 7 tests de régression en garde-fou ; chaque loi algébrique
> sur la forme `Functor` (identité, composition, `Pending` comme élément
> absorbant), l'aller-retour d'isomorphisme avec `Maybe` et les protocoles `Eq` / `Clone`
> / `Default` sont épinglés de manière exhaustive sur un domaine représentatif
> de charges utiles `Int`. Suite de conformité :
> [core-tests/async/poll](https://github.com/verum-lang/verum/tree/main/core-tests/async/poll).

L'algèbre fondamentale des états de poll. Chaque surface asynchrone de la stdlib
(`Future.poll`, `Stream.poll_next`, `AsyncIterator.poll_next`, vérifications
d'annulation, …) retourne `Poll<T>` comme signal de complétion sur le chemin critique.

```verum
public type Poll<T> is
    | Ready(T)      // calcul terminé avec une valeur
    | Pending;      // pas encore terminé — l'appelant doit relancer le poll
```

### Prédicats {#predicates}

```verum
p.is_ready() -> Bool         // O(1), mis en ligne
p.is_pending() -> Bool       // O(1), mis en ligne ; is_ready ⊕ is_pending = true ∀ p
```

### Application fonctorielle (`map`) {#functorial-map}

```verum
p.map<U, F: fn(T) -> U>(self, f: F) -> Poll<U>
```

`Pending` est l'élément absorbant : `Pending.map(f) == Pending` pour tout
`f` ; la fermeture n'est jamais invoquée. `Ready(t).map(f)` matérialise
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

`p.ready()` est le pont canonique vers `Maybe<T>` : `Ready(t) ↔ Some(t)`
et `Pending ↔ None`. La direction inverse est l'implémentation `From<Maybe<T>>`
ci-dessous ; les deux forment ensemble un isomorphisme structurel entre
`Poll<T>` et `Maybe<T>` sur la surface observable.

### Conversions {#conversions}

```verum
From<Maybe<T>> for Poll<T>           // Some(t) -> Ready(t), None -> Pending
```

> **Implémentation générique supprimée.** Une implémentation générique antérieure
> `From<T> for Poll<T>` a été supprimée : sous toute substitution `T = Maybe<U>`, elle
> chevauchait `From<Maybe<T>>` et le sélecteur de cohérence d'implémentations
> routait silencieusement `Poll.from(non_maybe_value)` via la branche `Maybe` —
> réduisant le résultat à `Poll.Pending` quelle que soit l'entrée. Écrivez
> directement `Poll.Ready(value)` ; c'est la forme explicite et sans ambiguïté,
> et elle produit un code octet pour octet identique.

### `Poll<Result<T, E>>` — composition de résultats asynchrones {#poll-async-result-composition}

`map_ok` / `map_err` vivent sur la forme `Poll<Result<T, E>>` afin que les fonctions
asynchrones dont le type `Output` est `Result<T, E>` se composent sans
déstructuration intermédiaire.

```verum
Poll.ready_ok(t: T)   -> Poll<Result<T, E>>     // raccourci pour Ready(Ok(t))
Poll.ready_err(e: E)  -> Poll<Result<T, E>>     // raccourci pour Ready(Err(e))

p.map_ok<U, F>(self, f: F) -> Poll<Result<U, E>>      // F: fn(T) -> U
p.map_err<U, F>(self, f: F) -> Poll<Result<T, U>>     // F: fn(E) -> U
```

`Pending` reste l'élément absorbant sur les deux branches :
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

Toutes épinglées par `core-tests/async/poll/property_test.vr` :

| Loi | Énoncé |
|---|---|
| **Identité du foncteur** | `p.map(\|x\| x) == p` |
| **Composition du foncteur** | `p.map(g).map(f) == p.map(\|x\| f(g(x)))` |
| **Pending absorbe map** | `Pending.map(f) == Pending` |
| **Aller-retour Maybe** | `Poll.from(p.ready()) == p` |
| **Préservation des branches Result** | `Ready(Err(e)).map_ok(f) == Ready(Err(e))` ; symétrique pour `map_err` |
| **Eq réflexif / symétrique / transitif** | lois d'égalité standard sur le porteur à deux variantes |
| **Invariance de Default** | `Poll.default() = Pending` pour chaque type de charge utile |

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

`FutureExt.map` appelle son callback une seule fois, lorsque le future d'entrée produit `Ready`.
Par exemple, supposons que `reading` produise `Pending` deux fois, puis `Ready(41)`.
Si `adjust` ajoute `32` à un entier, `reading.map(adjust).await` retourne `73`.

`FutureExt.block()` consomme le future et effectue son poll avec un waker sans effet. Après
`Pending`, il cède le fil courant et effectue un nouveau poll. Utilisez-le pour les futures qui
progressent lors de polls successifs. Utilisez le runtime asynchrone pour les futures qui ont besoin
d'un événement d'E/S, d'un temporisateur ou d'un canal pour les réveiller.

Un future peut retourner une référence fournie par son appelant. Par exemple, un future
détenant `source: &Int` peut retourner `Pending` pendant qu'il met à jour un champ `Bool`,
puis retourner `Poll.Ready(self.source)`. L'appelant doit maintenir l'entier
d'origine en vie pendant qu'il utilise le résultat. Une référence vers un champ propre du future
consommé ou vers le contexte de poll temporaire ne peut pas s'échapper de `block()`.

Lorsqu'un future concret retourne une référence fournie par son appelant, `.await`
préserve la durée de vie de cette référence à travers `Pending` et `Ready`. Si
`poll` retourne `&self.value`, conservez le future dans une liaison locale. Utilisez la
référence avant d'effectuer un nouveau poll ou de modifier le future.

Dans l'interpréteur, attendre avec `.await` un future temporaire le libère une fois lorsque le poll
retourne `Ready` ou lève une exception. L'appelant reçoit la valeur levée d'origine.
Attendre un future nommé le maintient en vie jusqu'à ce que son propriétaire le libère.

Attendre un paramètre de type `F: Future` appelle sa méthode `poll` sélectionnée.
Une fonction asynchrone générique peut transmettre le future et retourner `F.Output`.
Pour un résultat qui emprunte une valeur de l'appelant, maintenez cette valeur en vie jusqu'à la
dernière utilisation du résultat. En code natif, déréférencer une référence capturée par
une branche de `select` peut actuellement retourner son adresse.

Une fonction générique peut publier quel future elle attend. Par exemple,
`async fn finish<F: Future>(job: F) -> F.Output { job.await }` peut être
importée et appelée avec un future qui retourne une référence fournie par l'appelant.
L'appelant a besoin d'une preuve que la méthode `poll` sélectionnée retourne cette
référence. Un résultat pointant vers le future consommé ou son contexte de poll
temporaire reçoit `E312`. Une fonction qui ne fait que retourner une valeur de repli
séparée peut accepter le même future sans effectuer son poll.

Une implémentation importée dont l'archive ne fournit que la déclaration de
`poll` peut produire `E312` pour un résultat par référence, y compris un résultat retourné par
`Poll.Ready(self.source)`. Le vérificateur a besoin de l'origine de cette référence.

### Fabriques {#factories}

```verum
ready(value) -> ReadyFuture<T>             // se termine immédiatement
pending<T>() -> PendingFuture<T>         // ne se termine jamais
lazy(|| compute()) -> Lazy<F, T>           // fermeture différée
```

### Combinateurs (également disponibles sur `FutureExt`) {#combinators-also-available-on-futureext}

```verum
join(fut1, fut2)               -> Join2<Fut1, Fut2>      // (O1, O2)
join3(fut1, fut2, fut3)        -> Join3                   // (O1, O2, O3)
join_all(futures).await        -> List<Output>
try_join_all(futures).await    -> Result<List<T>, E>      // pour des enfants retournant Result<T, E>
try_join(fut1, fut2)           -> Result<(O1, O2), E>     // échec immédiat sur Err
select(fut1, fut2)             -> Select2                 // le premier terminé gagne
select_either(fut1, fut2)      -> Either<A, B>
race(fut1, fut2)               -> T                       // gagnant ; perdant annulé
select_all(futures).await      -> Result<SelectAllResult<T, F>, SelectError>
try_first(futures).await       -> Result<T, TryFirstError<E>>
timeout(fut, duration)         -> Result<T, TimeoutError>
```

`core.async.select.select_all` effectue le poll des futures dans l'ordre d'entrée jusqu'à ce que l'un d'eux soit
prêt. Sa `value` et son `index` basé sur zéro identifient le gagnant. La liste
`remaining` transfère les autres futures à l'appelant dans leur ordre
d'origine. Une entrée vide retourne `SelectError.EmptyInput`.

`core.async.select.try_first` attend chaque future dans l'ordre d'entrée jusqu'à ce que l'un d'eux
réussisse. Elle retourne cette valeur et libère les futures non soumis au poll. Si chaque
future échoue, elle retourne `TryFirstError.LastError` avec la dernière erreur. Une entrée
vide retourne `TryFirstError.EmptyInput`.

`try_join_all(futures).await` effectue le poll des enfants dans l'ordre d'entrée. Lorsqu'un enfant
retourne une erreur, l'appel retourne immédiatement cette erreur et libère les autres
enfants. En cas de succès, les valeurs apparaissent dans l'ordre d'entrée même lorsque des enfants ultérieurs
terminent plus tôt. Une entrée vide réussit avec une liste vide.

`join(left, right).await` préserve l'ordre des deux entrées. Si chaque enfant
retourne une référence fournie par l'appelant, la paire détient ces deux références.
Les deux références pointent toujours vers les entiers d'origine. Par exemple, déréférencer
les résultats pour des entrées qui pointent vers `41` et `32` donne une somme de `73`.

Un poll en attente maintient les deux enfants en vie. Lorsque les deux se terminent au poll suivant,
`join` retourne leurs sorties et libère chaque enfant une fois. Avec `select`, si l'enfant
de gauche est en attente et que l'enfant de droite retourne `73`, le résultat est
`SelectResult.Right(73)`. Les deux enfants ont été libérés lorsque ce poll retourne.

`core.async.future.select(left, right).await` effectue d'abord le poll de l'enfant de gauche.
Si les deux sont prêts, il retourne `SelectResult.Left` et libère l'enfant de droite.
L'enfant gagnant peut retourner une référence vers une valeur possédée par l'appelant. Chaque enfant
doit conserver les références vers ses propres champs et vers le contexte de poll au sein de son
poll. Si le vérificateur ne peut pas établir cette durée de vie, l'appel reçoit `E312`.

---

## Tâches {#tasks}

Les API de tâches sont déclarées dans
[`core.async.task`](https://github.com/verum-lang/verum/blob/main/core/async/task.vr).
`TaskId` est opaque : obtenez-le depuis `Task.id()` ou `JoinHandle.id()`, comparez
les identifiants avec `PartialEq` / `Eq` et utilisez `as_int()` pour lire leur identité
numérique. Son champ et son constructeur sont privés. `JoinError` prend également en charge
`PartialEq` et `Eq` ; ses cas sont `Cancelled` et `Panicked`.

| Opération | Résultat / comportement |
| --- | --- |
| `spawn(future)` | `JoinHandle<F.Output>` pour le future fourni |
| `spawn_blocking(f)` | `JoinHandle<T>` pour une fonction bloquante retournant `T` |
| `spawn_detached(future)` | Démarre une tâche sans handle de jointure |
| `yield_now()` | `YieldNow`, un future d'ordonnancement coopératif |
| `h.cancel()` | Demande l'annulation d'un `JoinHandle` |
| `h.is_finished()` | `Bool` |
| `h.id()` | `TaskId` |
| `h.await` | `Result<T, JoinError>` via l'implémentation `Future` du handle |

Un callback bloquant peut transférer une valeur possédée à son worker. Passez une fonction
synchrone nommée, ou passez directement une fermeture `move` à `spawn_blocking`.
Les valeurs capturées et le résultat doivent implémenter `Send`. Par exemple, si
`input` possède un enregistrement `Send` avec `n` égal à `74`, alors
`spawn_blocking(move || { input.n + 3 })` produit un handle qui se termine
avec `Result.Ok(77)`. Capturer une référence vers une variable locale de l'appelant
échoue à la vérification de transfert.

Son implémentation de `Future` ajoute le résultat de jointure : pour une tâche dont le `T` est
`Result<Value, WorkError>`, son `Output` est
`Result<Result<Value, WorkError>, JoinError>`. Une erreur applicative et une
erreur de jointure occupent des couches différentes ; `Cancelled` et `Panicked` n'ont pas de
charge utile.

**Limitation connue :** le mot-clé `spawn` dispose également d'un chemin de handle de tâche du compilateur
qui produit directement le résultat du corps de la tâche. Les méthodes de l'enregistrement de bibliothèque
et `Future.Output` ne doivent pas être tenus pour acquis pour chaque handle de mot-clé,
ni obtenus en ajoutant une annotation. Voir
[les contrats de complétion des tâches](/fr/docs/cookbook/async-basics#task-results-and-join-errors)
avant de stocker des handles dans une collection ou une enveloppe générique.

### `JoinSet<T>` — collection dynamique de tâches {#joinset-dynamic-task-collection}

```verum
let mut set: JoinSet<Int> = JoinSet.new();
set.spawn(task_a());
set.spawn(task_b());

// `JoinSet<T>` EST le future — `implement<T> Future for JoinSet<T>`
// avec `Output = Result<T, JoinError>`. L'attendre produit la PREMIÈRE
// tâche terminée et la retire de l'ensemble, donc la condition de boucle
// est la vacuité. Il n'y a pas de `join_next`.
while !set.is_empty() {
    let res = set.await;
    match res {
        Result.Ok(value) => ...,
        Result.Err(JoinError.Cancelled) => ...,
        Result.Err(JoinError.Panicked)  => ...,   // sans charge utile
    }
}
```

---

## Canaux {#channels}

### MPSC — `Sender<T>` / `Receiver<T>` {#mpsc-sender-receiver}

Chaque extrémité est affine. Déplacer un émetteur dans un enregistrement transfère cet émetteur à
l'enregistrement. Appelez `tx.clone()` lorsque deux propriétaires doivent envoyer. Libérer un émetteur
laisse ses pairs connectés. Une fois le dernier émetteur libéré, le récepteur
peut drainer les messages en file, puis `try_recv()` signale `TryRecvError.Disconnected`.
Libérer le récepteur fait que `try_send(value)` retourne la valeur non envoyée dans
`TrySendError.Disconnected(value)`.

```verum
channel<T>() -> (Sender<T>, Receiver<T>)                // sans borne
bounded<T>(capacity) -> (Sender<T>, Receiver<T>)
unbounded_channel<T>()                                  // alias pour channel()
bounded_channel<T>(cap)                                 // alias pour bounded()

// API synchrone
tx.send(value)  -> Result<(), SendError<T>>               // bloque (futex) si le canal borné est plein
tx.try_send(value) -> Result<(), TrySendError<T>>         // Full | Disconnected
tx.send_timeout(value, d) -> Result<(), SendError<T>>     // avec échéance

// API asynchrone — attendable avec contre-pression par waker
tx.send_async(value) -> SendFut<T>                        // Future<Result<(), SendError<T>>>
tx.send_cancellable(value, &token)                        // Future ; Err(Cancelled) au déclenchement du jeton
tx.closed() -> ChannelClosed<T>                           // Future<()> ; se termine à la fermeture

// Inspection
tx.is_closed() -> Bool                                    // == is_disconnected
tx.is_disconnected() -> Bool
tx.capacity() -> Maybe<Int>
tx.len() -> Int

// Récepteur
rx.recv() -> Maybe<T>                                     // bloquant synchrone
rx.recv_fut() -> RecvFut<T>                               // Future asynchrone explicite
rx.recv_cancellable(&token)                               // Future ; Err(Cancelled) au déclenchement du jeton
rx.recv_many(&mut buf, max) -> Int                        // drainage par lot sous un seul verrou
rx.try_recv() -> Result<T, TryRecvError>                  // Empty | Disconnected

// Receiver implémente Stream<Item = T> — fonctionne avec `for await msg in rx { ... }`
// et tous les combinateurs de StreamExt (map, filter, take, etc.).
```

### Contre-pression asynchrone {#async-backpressure}

L'extrémité d'émission peut être clonée. L'extrémité de réception a un seul propriétaire
et peut être déplacée. Un canal borné accepte `send_async(value)` immédiatement
lorsqu'il dispose de place. Un envoi prêt se termine sans cloner son waker. Lorsque la
file est pleine, le poll enregistre le waker de l'émetteur. Si de la place se libère ou si le
récepteur se ferme pendant l'enregistrement, l'émetteur planifie un nouveau poll.
Retirer un message réveille les émetteurs en attente pour qu'ils réessaient. Libérer un envoi en attente
supprime son enregistrement.

Chaque appel à `rx.recv_fut()` crée un future avec son propre enregistrement de réveil.
Plusieurs futures de réception peuvent attendre sur la même extrémité. En libérer un annule
son attente et laisse les autres lecteurs enregistrés. Relancer le poll d'une réception en attente
remplace son waker. Un message en tampon est délivré une fois, et un canal fermé et
drainé retourne `Maybe.None`. Les deux chemins prêts évitent de cloner le waker.

Fermer le récepteur réveille les envois en attente. Le poll suivant retourne
`Result.Err(SendError(value))` avec la valeur d'origine non envoyée. Une référence
stockée dans le message conserve la durée de vie de son référent. Les messages déjà
dans la file restent disponibles pour le récepteur. Un appel synchrone
`send(value)` attend sur la même condition de capacité à l'aide d'un mot d'attente du système d'exploitation.

### Intégration de l'annulation {#cancellation-integration}

Les deux variantes asynchrones acceptent un paramètre `&CancellationToken` via
`*_cancellable` — au déclenchement du jeton, le future se résout immédiatement
avec `Err(CancellationError)` ou `Err(CancellableSendError.Cancelled(..))`,
désinscrit son waker et rend le contrôle. Motif :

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

### Canal ponctuel — `oneshot<T>()` {#one-shot-oneshot}

```verum
mount core.async.channel.{oneshot, RecvError};

async fn one_reply() -> Result<Int, RecvError> {
    let (sender, receiver) = oneshot<Int>();
    let _ = sender.send(73);
    receiver.await
}
```

Chaque extrémité a un seul propriétaire. Libérer l'émetteur avant qu'il n'envoie réveille un
récepteur en attente, qui retourne `Err(RecvError)`. Si le récepteur a déjà
été libéré, `send(value)` retourne la valeur non envoyée dans `Err(value)`.

### Diffusion (MPMC) — `broadcast_channel` {#broadcast-mpmc-broadcastchannel}

```verum
broadcast_channel<T>(capacity) -> (BroadcastSender<T>, BroadcastReceiver<T>)
broadcast_channel_with<T>(capacity, policy) -> (BroadcastSender<T>, BroadcastReceiver<T>)

// Émetteur
tx.send(value) -> Result<Int, BroadcastSendError<T>>      // retourne le nombre d'auditeurs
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

Un récepteur applique sa politique de retard lors du prochain poll ou appel à `try_recv()` après que l'anneau a écrasé un message non lu.

| Variante | Sémantique |
|---|---|
| `LagTolerant` (par défaut) | Retourne `BroadcastRecvError.Lagged(n)` ; avance jusqu'au plus ancien message disponible. |
| `DropOldest` | Avance silencieusement ; ne retourne jamais `Lagged`. Les émetteurs ne bloquent jamais. |
| `DropSlowReceiver` | Ferme cet abonnement et décrémente le nombre de récepteurs actifs une fois. Les réceptions suivantes retournent `Closed`. |

Chaque extrémité est affine. L'assigner à une nouvelle liaison transfère le handle.
Appelez `tx.clone()` pour un second producteur et `tx.subscribe()` pour un récepteur
avec son propre curseur. Un nouveau récepteur démarre à la position de publication courante.

Chaque réception prélève une copie typée de la valeur publiée. Les lecteurs de `Text` possèdent
leur texte, et les copies de `Shared<T>` conservent la même allocation. Pour diffuser
l'accès à un objet affine, publiez un handle `Shared<T>` vers celui-ci. Lire une
valeur affine non enveloppée depuis un canal de diffusion échoue à la vérification d'ownership.

`BroadcastReceiver<T>` implémente à la fois `Future<Output = Result<T, BroadcastRecvError>>`
(`.await` direct) et `Stream<Item = Result<T, BroadcastRecvError>>` (boucles `for await`
et combinateurs). Libérer le dernier émetteur ferme le canal et réveille les récepteurs
en attente. Chaque récepteur peut drainer ses valeurs restantes avant d'observer
`Closed`. Les wakers s'exécutent après que le canal a relâché ses verrous de publication et
d'enregistrement.

---

## Flux {#stream}

```verum
type Stream is protocol {
    type Item;
    fn poll_next(&mut self, cx: &mut Context) -> Poll<Maybe<Self.Item>>;
}
type IntoStream is protocol { ... };
type StreamExt is protocol extends Stream { ... };
```

`StreamNext.new(&mut stream)` crée un future pour l'élément suivant. Après un poll en attente, libérer le future relâche son emprunt sur le flux. Un nouveau future peut reprendre le poll du même flux.

### Fabriques {#factories-1}

```verum
iter(iterable) -> Iter<I>                    // tout IntoIterator
once(item) -> StreamOnce<T>
once_future(fut) -> OnceFuture<Fut>
empty<T>() -> StreamEmpty
repeat(item) -> StreamRepeat<T>              // infini (T: Clone)
stream_repeat_n(item, n) -> StreamRepeatN<T>
from_fn(|| produce_next()) -> StreamFromFn
poll_fn(|cx| ...) -> StreamFromFn
stream_unfold(initial, step) -> StreamUnfold
interval(duration) -> Interval
```

`once_future(fut)` continue d'effectuer le poll du même future après `Pending`. Il produit un élément à l'achèvement. Les polls suivants retournent la fin du flux. Le future fourni reste en vie jusqu'à la libération du flux.

`stream_repeat_n(item, n)` appelle `clone()` pour les `n - 1` premiers éléments et déplace la valeur stockée lors du dernier poll. Un compteur non positif donne un flux vide avec une indication de taille exacte de zéro.

`stream_unfold(initial, step)` appelle `step` avec l'état courant et effectue le poll du
future qu'elle retourne. `Maybe.Some((item, next_state))` produit l'élément et enregistre
l'état suivant. Chaque curseur conserve sa propre étape à travers `Pending`.
Libérer un curseur libère aussi son étape en attente. Une fois qu'une étape retourne `Maybe.None`,
les polls suivants signalent l'épuisement sans rappeler la fabrique.

### Adaptateurs (retournent de nouveaux flux) {#adapters-return-new-streams}

`first.chain(second)` accepte deux types de flux ayant le même type d'élément. Lorsque le
premier flux retourne `Pending`, le second flux reste inactif. Libérer l'adaptateur
à ce stade relâche les deux curseurs. Une fois que le premier flux signale l'épuisement,
l'adaptateur le libère et effectue le poll du second dans le même appel.

Un flux `peekable` conserve un élément prêt jusqu'à ce que `poll_next` le transfère à l'appelant.
Des appels répétés à `peek` empruntent le même élément. Libérer le curseur relâche un
élément mis en tampon. Le curseur met également en cache la fin du flux. Après `Pending`, le
`peek` suivant effectue de nouveau le poll de la source.

`then(make)` effectue le poll d'un future transformé à la fois. Si ce future retourne `Pending`,
le poll suivant le reprend avant de demander un autre élément source. Libérer l'adaptateur relâche son future en attente.

Une source en attente laisse le compteur de saut inchangé. Sur l'entrée `3`, `5`, `7`, `9`,
`skip(2)` produit `7` et `9`. Un prédicat `skip_while` qui teste si un élément
est inférieur à `6` examine `3`, `5` et `7`. Il produit `7` et `9` et se termine après
trois appels au prédicat.

`intersperse(separator)` produit un clone du séparateur entre éléments
adjacents. Pour une source qui produit `2`, marque une pause, puis produit `3` et `5`, utiliser
`0` comme séparateur produit `2, 0, 3, 0, 5`. Après avoir produit un séparateur,
l'adaptateur retient l'élément suivant jusqu'à ce que l'appelant relance un poll ou libère le curseur.

`fuse()` libère sa source dès la première fin de flux. Les polls suivants retournent
immédiatement `Poll.Ready(Maybe.None)`. Libérer le curseur alors que sa source
est en attente libère également la source.

`filter`, `take_while`, `find`, `any` et `all` passent chaque élément disponible au prédicat par référence partagée. Une source en attente laisse le prédicat intact. Sur un flux composé de `41`, `6` et `8`, un prédicat de parité fait que `filter` produit `6` et `8` dans l'ordre. Avec la même entrée, `find` retourne `6` après avoir examiné deux éléments. `take_while` s'arrête à `41`, et les polls suivants laissent le prédicat intact.

```verum
s.map(|x| f(x))            s.filter(|x| pred(x))     s.filter_map(|x| ...)
s.take(n)                  s.skip(n)
s.take_while(|x| pred)     s.skip_while(|x| pred)
s.chain(other)             s.zip(other)              s.enumerate()
s.peekable()               s.flatten()               s.fuse()
s.throttle(rate)           s.debounce(duration)      s.chunks(n)
```

`flatten()` appelle `into_stream()` une fois pour chaque élément externe. Il conserve le curseur interne à travers `Pending` et effectue son poll jusqu'à complétion avant d'avancer le flux externe. Libérer l'adaptateur libère également son curseur interne actif. `flat_map(f)` applique `f` à chaque élément externe, convertit son résultat en un flux et conserve ce curseur à travers `Pending`.

`inspect` observe chaque élément prêt puis le produit inchangé. Avec les entrées `2`, `3` et `5`, un callback `scan` qui démarre à `10`, additionne chaque élément et retourne `Maybe.Some(total)` produit `12`, `15` et `20`. Un poll en attente sur la source laisse les deux callbacks inactifs.

`buffered(capacity)` lit à l'avance jusqu'à `capacity` éléments et les produit dans
l'ordre de la source. La capacité doit être positive. Si la source retourne `Pending`,
l'adaptateur peut encore produire un élément en tampon. Il vide le tampon avant
de signaler la fin du flux.

`StreamExt` ne possède pas de méthode `buffer_unordered` ni `timeout_each`. Pour une échéance
par élément, enveloppez chaque future dans un `timeout`.

### Consommateurs (terminaux) {#consumers-terminal}

```verum
s.next() -> Poll<Maybe<Item>>
s.try_next() -> Poll<Maybe<Result<T, E>>>
s.for_each(|x| side_effect(x))
s.fold(init, |acc, x| ...) -> B
s.reduce(|a, b| ...) -> Maybe<Item>
s.collect<C>() -> C
s.find(|x| pred) -> Maybe<Item>
s.any(|x| pred) / s.all(|x| pred)
s.count() / s.last() / s.nth(n)
s.position(|x| pred) -> Maybe<Int>
```

`for_each_concurrent(limit, f)` retourne un future qui appelle `f` pour chaque élément
et effectue le poll des futures résultants. Chacun doit retourner `()`. Utilisez `Maybe.Some(n)`
avec un `n` positif pour borner le nombre de futures inachevés. `Maybe.None`
laisse ce nombre non borné.

Si la source retourne `Pending`, le consommateur reste en attente même lorsqu'aucun
future enfant n'est en cours d'exécution. Il se termine une fois que la source est terminée et que tous
les enfants ont fini. Avec certains callbacks, le compilateur peut rejeter des appels répétés
à `StreamForEachConcurrent.poll` avec `E312`. La logique de poll se trouve dans
`core/async/stream.vr`.

### Exemple {#example}

```verum
async fn monitor(sensor: &Sensor) using [Logger] {
    let mut s = interval(1.secs())
        .map(|_| sensor.read())
        .filter(|r| r.is_ok())
        .map(|r| r.unwrap())
        .throttle_filter(|v| v.delta() > 0.01);

    while let Maybe.Some(reading) = s.next().await {
        Logger.info(&f"reading: {reading}");
    }
}
```

---

## Générateurs {#generators}

Les constructeurs dans `core.async.generator` produisent des éléments à la demande. Un callback
synchrone passé à `Generator.from_fn` ou `generator_from_fn` produit chaque
`Maybe.Some(item)`. Le premier `Maybe.None` libère le callback et ses captures.
`AsyncGenerator.from_fn` accepte un callback de poll de signature
`fn(&mut Context) -> Poll<Maybe<T>>`. Il reçoit le contexte de l'appelant à chaque
poll. `Pending` maintient le callback actif, et `Ready(None)` termine le flux.
`close()` libère de manière anticipée un callback actif. Les polls suivants signalent l'épuisement.

| Constructeur | Séquence |
| --- | --- |
| `generator_range(start, end)` | Entiers de `start` jusqu'à `end` exclu. Un intervalle vide ou décroissant ne produit aucun élément. |
| `generator_repeat(value)` | Clones de la graine jusqu'à ce que `close()` la libère. |
| `generator_successors(first, step)` | La graine, puis les résultats successifs de `step`. L'élément implémente `Copy` et le callback le prend par valeur. |
| `generator_unfold(initial, step)` | Chaque appel prend l'ownership de l'état et retourne `(item, next_state)`. Cela accepte un état affine. |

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

`first_four_powers()` retourne 15. Une boucle `for` peut piloter un itérateur porteur
de callback sur plusieurs éléments. Deux expressions `next()` distinctes sur la même
variable locale porteuse de callback peuvent encore être rejetées lors de la vérification des durées de vie, même pour
une fonction nommée sans captures.

Avec un générateur d'intervalle, chaîner `filter` et `map` peut échouer lors de la recherche
de méthode. Collecter un adaptateur `take` dans une liste peut échouer dans l'interpréteur
lorsqu'il résout `FromIterator`.

### Syntaxe des fonctions génératrices {#generator-function-syntax}

Les fonctions génératrices déclarées avec `fn*` utilisent un cadre de langage suspendu. L'interpréteur
de bytecode peut rejeter la première reprise d'une fonction telle que
`fn* numbers(seed: Int) -> Int { yield seed; }` avec
`incompatible owned parameter calling conventions`. Les constructeurs à callback
ci-dessus s'exécutent via les méthodes ordinaires d'itérateur et de flux. [Syntaxe et exemples des
générateurs](/fr/docs/cookbook/generators).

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

- `fn* name(...) -> T` — générateur synchrone ; retourne `Iterator<Item=T>`.
- `async fn* name(...) -> T` — générateur asynchrone ; retourne `AsyncIterator<Item=T>` (un `Stream<T>`).

Dans un générateur :

```verum
yield value;                // émettre
// `return` (sans valeur) termine le générateur
```

Les générateurs asynchrones prennent en charge `.await` :

```verum
// `Http.get_streaming` et `body.next_chunk()` n'existent pas —
// `Response` contient son corps sous la forme d'un champ `List<Byte>` et une réponse est
// entièrement reçue au moment où vous la détenez. Le `.await` qu'un générateur peut
// utiliser est la requête elle-même.
async fn* stream_events(url: &Text) -> Event using [Http] {
    let resp = Http.get(url).await?;
    for e in parse_events(resp.body_bytes()) {
        yield e;
    }
}

for await event in stream_events("wss://…") using [Http] {
    handle(event);
}
```

---

## Nursery — concurrence structurée {#nursery-structured-concurrency}

```verum
public type NurseryOptions is {
    timeout:   Maybe<Duration>,
    max_tasks: Maybe<Int>,
    on_error:  NurseryErrorBehavior,         // le nom du champ correspond à la syntaxe de surface
};

public type NurseryErrorBehavior is CancelAll | WaitAll | FailFast;

public type NurseryError is
    | Single(Heap<Error>)                    // échec d'une seule tâche
    | Multiple(List<Heap<Error>>)            // WaitAll a collecté plusieurs échecs
    | Timeout { pending_count: Int, completed_count: Int }
    | Closed
    | Cancelled
    | Panic(Text)
    | TaskLimitExceeded { limit: Int, attempted: Int };

// Monteur
implement NurseryOptions {
    public fn new() -> Self;
    public fn default() -> Self;                                   // alias pour new
    public fn with_timeout(self, timeout: Duration) -> Self;
    public fn with_timeout_ms(self, ms: Int) -> Self;
    public fn with_max_tasks(self, max: Int) -> Self;
    public fn with_error_behavior(self, behavior: NurseryErrorBehavior) -> Self;
}

// Fonctions à portée de la bibliothèque standard :
public async fn with_nursery<T, F: fn(Shared<Nursery>) -> T>(
    options: NurseryOptions,
    f: F,
) -> Result<T, NurseryError>;

public async fn with_nursery_timeout<T, F: fn(Shared<Nursery>) -> T>(
    duration: Duration,
    f: F,
) -> Result<T, NurseryError>;
```

`with_nursery` passe au callback un `Shared<Nursery>`. Appelez
`scope.get().try_spawn(future)` pour soumettre un enfant au runtime actif.
Le future et sa sortie doivent satisfaire `Send`. Un appel réussi retourne un
`TaskHandle<T>` permettant d'attendre le résultat ou de demander l'annulation avec
`abort()`. Libérer ce handle laisse la nursery responsable de l'enfant.

```verum
mount core.async.nursery.{Nursery, NurseryOptions, NurseryError, with_nursery};

async fn closed_scope() -> Result<Shared<Nursery>, NurseryError> {
    with_nursery(NurseryOptions.new(), |scope| scope).await
}
```

Toutes les copies du handle observent le même état d'admission. Après l'achèvement normal
de la portée, `try_spawn` retourne `NurseryError.Closed`. L'annulation
retourne `NurseryError.Cancelled`. Atteindre une limite de concurrence configurée
retourne `NurseryError.TaskLimitExceeded { limit, attempted }`. La méthode de commodité `spawn`
panique sur ces échecs.

### Une échéance sur une nursery lexicale {#a-deadline-on-a-lexical-nursery}

Dans l'interpréteur, cette fonction retourne 504. La tâche endormie est interrompue à son point de suspension suivant, et la nursery l'attend avant de retourner. Le budget utilise des millisecondes entières. Une opération bloquante peut prolonger l'attente.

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

- Les fonctions à portée attendent que chaque producteur admis se termine, échoue ou
  acquitte l'annulation. Libérer une `Nursery` directement possédée demande
  l'annulation pour ses enfants restants.
- `spawned_count()` compte les admissions. `pending_count()` et
  `completed_count()` reflètent le retrait des producteurs indépendamment de la consommation
  des résultats.
- `CancelAll` demande l'annulation des tâches sœurs dès le premier échec observé.
  `WaitAll` collecte tous les échecs. `FailFast` conserve le premier échec
  observé, puis annule et draine les enfants restants avant de retourner.
- Un dépassement de délai enregistre les compteurs en attente et terminés et déclenche l'annulation.
  Les fonctions à portée attendent ensuite le retrait des producteurs restants.
- Les tâches créées héritent de la pile de contextes.

---

## Annulation {#cancellation}

L'annulation coopérative est implémentée par `core.async.cancellation`.
Une tâche annulée continue de s'exécuter jusqu'à ce qu'elle atteigne un *point d'annulation* — un
`.await` sur un future sensible à l'annulation, une vérification explicite `throw_if_cancelled`
ou une sortie de `CancelScope`.

### Types fondamentaux {#core-types}

```verum
// Source pour un drapeau d'annulation.
CancellationTokenSource.new()
  .token()     -> CancellationToken                  // handle d'observateur (clonage peu coûteux)
  .cancel()                                          // avec CancelReason.Cancelled par défaut
  .cancel_with(reason)
  .is_cancelled() -> Bool
  .reason() -> Maybe<CancelReason>
  .linked_to(&parent)                                 // source enfant, propage depuis le parent

// Handle pour observer ou annuler le drapeau partagé.
token: CancellationToken
  .is_cancelled() -> Bool
  .reason() -> Maybe<CancelReason>
  .throw_if_cancelled() -> Result<(), CancellationError>
  .cancelled() -> CancelledFuture                    // Future<Output = CancelReason>
  .register(fn()) -> Registration                    // callback synchrone ; désinscription RAII
  .child_source() -> CancellationTokenSource          // arbre de propagation
  .combine(&[t1, t2, ...]) -> CancellationToken       // agrégation quelconque (fn statique)
  .with_timeout(Duration) -> CancellationToken        // auto-annulation (fn statique)
  .with_deadline(Instant) -> CancellationToken
  .never() -> CancellationToken                       // sentinelle ; ne se déclenche jamais
```

`CancellationTokenSource.token()` retourne un observateur possédé. Vous pouvez le retourner
avec sa source ou le conserver après que la source sort de portée. Le jeton retourné par
`GracefulShutdown.token()` partage également le drapeau sans emprunter le contrôleur.

`CancellationToken` implémente `Clone`. L'original et ses copies partagent un même drapeau
d'annulation, y compris lorsqu'un jeton est copié à l'intérieur de `Maybe<CancellationToken>`. Appeler
`cancel()` sur n'importe lequel de ces handles rend `is_cancelled()` vrai pour tous. Un
`CancellationToken.new()` distinct possède son propre drapeau.

### Motifs structurés {#structured-reasons}

```verum
type CancelReason is
    | Cancelled
    | Timeout { deadline: Instant }
    | ParentCancelled
    | Aborted(Text);
```

Les enfants d'un parent annulé voient `ParentCancelled` — et non le motif propre du
parent. Cela rend la traçabilité structurée explicite.

### Intégration attendable {#awaitable-integration}

`token.cancelled()` retourne un `CancelledFuture` qui se termine avec le
`CancelReason` du jeton. Composez avec `select` :

```verum
select {
    r   = work().await           => Ok(r),
    res = token.cancelled().await => Err(res),
}
```

Des polls en attente répétés avec un waker équivalent conservent un seul enregistrement. Lorsque l'adresse
des données ou un callback de réveil change, le poll suivant remplace le waker précédent. Annuler le
jeton réveille le waker courant une fois. Libérer le future en attente supprime son enregistrement.

### Pont de callback synchrone — `Registration` {#sync-callback-bridge-registration}

```verum
let reg = token.register(|| close_file_handle(fd));
// ... effectuer le travail ...
// La libération de `reg` désinscrit AVANT que l'annulation ne se déclenche. Si l'annulation a déjà
// eu lieu, le callback s'est exécuté de manière synchrone à l'intérieur de `register()`.
```

### Annulation à portée — `CancelScope` {#scoped-cancellation-cancelscope}

```verum
let scope = CancelScope.new();
let token = scope.token();
spawn worker(token.clone());
// ... travail ...
// Libérer `scope` annule `token` (sauf si `scope.dismiss()` a été appelé).
```

Variantes de portée :

```verum
CancelScope.new()                              // auto-annulation à la libération
CancelScope.linked_to(&parent_token)           // motif source-enfant
CancelScope.with_timeout(Duration)             // auto-annulation + délai
scope.dismiss()                                // désactiver l'annulation à la libération
scope.cancel()                                 // explicite
```

### Règles de propagation (normatives) {#propagation-rules-normative}

1. **Parent → enfant** : `source.cancel()` se propage à chaque jeton lié
   via `child_source()` / `linked_to()`. Les enfants se déclenchent avec
   `CancelReason.ParentCancelled`.
2. **Combinaison** : les jetons issus de `CancellationToken.combine(&inputs)` se déclenchent lorsqu'une
   entrée quelconque se déclenche.
3. **Idempotence** : les appels ultérieurs à `cancel_with()` après une annulation sont
   sans effet ; le motif du premier appel l'emporte.
4. **Les callbacks et wakers enregistrés** sont drainés sous verrou, puis
   invoqués sans tenir le verrou (pas de réentrance).
5. **Les inscriptions / futures libérés** se désinscrivent automatiquement.

## Abonnement asynchrone aux signaux — `core.signal` {#async-signal-subscription-core-signal}

Sous Linux et macOS, `ctrl_c()`, `terminate()` et `hup()` attendent respectivement SIGINT, SIGTERM et SIGHUP. Tous trois retournent `Result<(), SignalStreamError>`. Les services qui gèrent plusieurs signaux d'arrêt peuvent utiliser le signal retourné pour décider de recharger ou de quitter.

```verum
mount core.signal.{shutdown_signals, SignalStreamError};
mount core.sys.signal.Signal;

async fn next_shutdown_signal() -> Result<Signal, SignalStreamError> {
    shutdown_signals().await
}
```

Pour des notifications répétées, `signal_stream(&signals)?` crée un `AsyncIterator` de `Result<Signal, SignalStreamError>`. Chaque abonné peut observer une livraison indépendamment, et les arrivées d'un même signal peuvent fusionner. Voir la [référence d'abonnement aux signaux](./signal.md).

## Temporisateurs {#timers}

```verum
sleep(duration) -> Sleep                   // attendre pour suspendre
sleep_ms(ms)                               sleep_secs(secs)
sleep_until(deadline: Instant) -> SleepUntil

delay(future) -> Delay<F>                  // différer un future d'une durée
timeout(future, duration) -> Timeout<F>    // -> Result<T, TimeoutError>
debounce(future) -> Debounce<F>            // supprimer les appels rapides
throttle(future) -> Throttle<F>            // limiter le débit

interval(duration) -> Interval              // flux se déclenchant selon un calendrier
```

```verum
let mut ticker = Interval.new(500.millis());
loop {
    ticker.tick().await;
    update_ui();
}
```

---

## Runtime et exécuteur {#runtime-and-executor}

```verum
type RuntimeConfig is { ... };
type AsyncRuntime is { ... };              // `core.async.executor`
type LocalExecutor is { ... };
type TimeoutError is ();
type ExecutionEnv is { ... };               // contexte θ+

RuntimeBuilder.new() -> RuntimeBuilder
builder.stack_size(bytes).max_tasks(n)
       .enable_work_stealing().enable_io().enable_time()
       .build() -> AsyncRuntime

rt.block_on(future) -> Output              // rt: AsyncRuntime
rt.spawn(future) -> JoinHandle<T>
rt.shutdown()                              // aucune variante avec échéance n'existe
```

Dans un `AsyncRuntime` en cours d'exécution, `.await` sur un `Future` lui fournit un waker. Pendant que ce future est en attente, le runtime sert les tâches en file et les temporisateurs échus. Une tâche peut attendre le `JoinHandle` d'une tâche sœur immédiatement après l'avoir créée. En dehors d'un runtime enregistré, attendre un future autonome continue d'effectuer son poll après des cessions coopératives.

### Utilitaires globaux {#global-helpers}

```verum
block_on(future) -> Output                 // utilise le runtime par défaut
spawn(future) -> JoinHandle<T>
current_runtime() -> Maybe<&AsyncRuntime>
```

### `LocalExecutor` {#localexecutor}

Exécuteur mono-thread pour les futures `!Send` :

```verum
let exec = LocalExecutor.new();
exec.spawn_local(future);
exec.spawn_local(main_future);
// `run_until_complete(&mut self) -> Int` ne prend AUCUN future et retourne le
// nombre de tâches qu'il a pilotées. Créez tout d'abord, puis pilotez.
// Il n'existe pas de `run_until`.
let completed = exec.run_until_complete();
```

:::warning

**Limitation connue :** la séquence ci-dessus panique dès
qu'elle a une tâche à piloter.

```text
Panic: GetFieldNamed: receiver is not a heap object (kind=nil)
```

Chaque appel fonctionne isolément — `new()`, un `spawn_local` isolé et
`run_until_complete` sur un exécuteur vide retournent tous. La panique nécessite une
tâche créée qui est effectivement pilotée, si bien qu'une sonde qui s'arrêterait avant
cela déclarerait l'API saine. `block_on` échoue également, différemment :
`method 'poll' not found on receiver of runtime kind Int`.

**Ce qui pilote un future aujourd'hui**, exécuté avant d'être recommandé ici :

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

`spawn` retourne un handle et attendre le handle pilote la tâche jusqu'à
complétion — l'attente fonctionne depuis un `fn main` synchrone. C'est la
forme qu'utilise l'exemple asynchrone livré, et c'est celle qu'il faut privilégier
jusqu'à ce que cette note disparaisse.

:::

---

## Configuration de création de tâches {#spawn-configuration}

`core.async.spawn_config.spawn_with_config` soumet un future au runtime actif et retourne un `JoinHandle` pour sa sortie. Le future et sa sortie doivent tous deux implémenter `Send`. L'ordonnancement utilise les valeurs par défaut du runtime actif. Les réglages de priorité, d'isolation, de récupération, de redémarrage, de délai d'expiration et de nom n'ont actuellement aucun effet sur l'ordonnancement via cette fonction.

```verum
fn submit<F: Future + Send>(future: F) -> JoinHandle<F.Output>
where F.Output: Send
{
    spawn_with_config(SpawnConfig.new(), future)
}
```

---

## Nouvelle tentative et disjoncteur {#retry-and-circuit-breaker}

`execute_with_retry(f, max_attempts, backoff_ms)` appelle une opération synchrone retournant `Result<T, Text>`. Après chaque échec, elle attend pendant le délai de base multiplié par le nombre de tentatives échouées. Elle retourne le premier résultat réussi ou la dernière erreur. Un budget de tentatives vide retourne immédiatement une erreur.

`execute_with_retry_config(f, config)` applique un repli exponentiel. `RetryConfig.new` prend le nombre total de tentatives, le délai initial en millisecondes, le délai maximal en millisecondes et le facteur de croissance entier. Le maximum s'applique à chaque délai, y compris au premier. La valeur par défaut autorise trois tentatives, avec un délai initial de 100 ms, un facteur de deux et un plafond de 5 s.

```verum
let retry = RetryConfig.new(4, 25, 200, 2);
```

### Disjoncteur {#circuit-breaker}

`CircuitBreakerConfig.new` accepte le nombre d'échecs consécutifs qui ouvre le circuit, le temps de refroidissement en millisecondes et le nombre maximal d'appels d'essai pendant la récupération. Les trois valeurs doivent être positives ou nulles. Un seuil d'échec nul ouvre le circuit dès le premier échec. Une limite d'essais nulle empêche un circuit ouvert d'admettre des appels de récupération.

```verum
let mut breaker = CircuitBreaker.new(CircuitBreakerConfig.new(2, 30_000, 1));
assert(breaker.is_call_allowed());
breaker.record_failure();
assert(breaker.is_call_allowed());
breaker.record_failure();
assert(!breaker.is_call_allowed());
```

Après le temps de refroidissement, chaque vérification `is_call_allowed()` réussie réserve un essai. Les vérifications suivantes retournent `false` une fois la limite d'essais atteinte. Un essai réussi referme le circuit. Un essai échoué déclenche un nouveau temps de refroidissement. Un succès signalé alors que le circuit est déjà ouvert le laisse ouvert.

---

## Utilitaires parallèles {#parallel-helpers}

Les utilitaires consomment une liste dans l'ordre d'entrée. `parallel_map` retourne une valeur
par entrée, `parallel_filter_map` conserve chaque charge utile `Some` et
`parallel_for_each` appelle son visiteur une fois par élément. Une fonction de transformation peut retourner
une valeur possédée ou une référence vers un argument externe dont la durée de vie est suffisante.
L'interpréteur prend en charge un visiteur qui capture un `Shared<AtomicInt>` par
valeur. Il rejette un visiteur qui mute une variable de pile capturée.

`parallel_reduce` effectue un pliage à gauche et retourne `Maybe.None` pour une
liste vide. Ces quatre utilitaires traitent leur entrée séquentiellement pour tout
nombre de workers, y compris zéro.

`parallel_scan_exclusive` prend une opération associative et une valeur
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
type ExecutorHandle is { ... };

ExecutorHandle.current() -> Maybe<ExecutorHandle>
ExecutorHandle.in_async_context() -> Bool

spawn_with_env(future) -> JoinHandle<T>
executor_spawn(&exec, future) -> JoinHandle<T>
executor_block_on(future) -> Output
future_poll_sync(&mut future, &mut cx) -> Maybe<Output>

async_sleep_ms(ms) / async_sleep_ns(ns)
```

`future_poll_sync` effectue un poll unique d'un `Future`. Il retourne `Maybe.Some(output)` à l'achèvement et `Maybe.None` tant qu'il est en attente. Le future reçoit le waker issu du `Context` de l'appelant. Pour une boucle de poll manuelle, maintenez le waker en vie et créez un contexte à partir de celui-ci pour chaque poll. Une sortie empruntée suit la durée de vie de sa source.

---

## `Waker` et `Context` {#waker-and-context}

```verum
type Waker is { ... };
type Context<'a> is { waker: &'a Waker };
type RawWaker     is { ... };
type RawWakerVTable is { ... };

noop_waker() -> Waker
Context.from_waker(&waker) -> Context<'a>

waker.wake()         // consomme, met la tâche en file
waker.wake_by_ref()  // met en file sans consommer
waker.clone()
```

Un clone possède son handle de notification et peut survivre au waker d'origine ou
au contexte de poll. Les adaptateurs qui implémentent des callbacks bruts construisent un waker
avec `unsafe { Waker.from_raw(raw) }`. L'appelant transfère un handle actif
et garantit que chaque clone conserve des données et des callbacks valides.
`wake_by_ref` préserve le handle. `wake` comme `drop` le consomment.

---

## Héritage de contexte à travers `.await` et `spawn` {#context-inheritance-across-await-and-spawn}

- `.await` préserve la pile de contextes courante telle quelle.
- `spawn` prend un instantané de la pile de contextes du parent au moment de la création.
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

Utilisez `try_acquire()` pour tenter une acquisition sans attente. Transférez le
permis à l'opération qui possède l'emplacement, ou appelez `permit.release()` pour
le restituer de manière anticipée. `add_permits(n)` augmente la capacité disponible.
Fermer le sémaphore rejette les nouvelles acquisitions et réveille les tâches en attente.

Déploiements typiques :

  - diffusion sortante bornée (N requêtes HTTP simultanées)
  - extraction dans un pool de connexions de base de données
  - limitation du débit des tâches asynchrones liées au CPU (N inférences parallèles)
  - contre-pression producteur/consommateur sans canal

## `backoff` — politiques de délai de nouvelle tentative {#backoff-retry-delay-policies}

```verum
mount core.async.backoff.{Backoff, BackoffStrategy};

let mut bo = Backoff.exponential_full_jitter(
    Duration.from_millis(100),
    Duration.from_secs(30),
).with_max_attempts(5);

loop {
    match try_operation() {
        Ok(r)    => return r,
        Err(_)   => match bo.next_delay() {
            Some(d) => async_sleep(d).await,
            None    => return Err(MaxAttemptsReached),
        },
    }
}
```

Quatre stratégies standard de l'industrie :

| Stratégie | Formule | Notes |
| -------- | ------- | ----- |
| `ExponentialNoJitter` | `base × 2^n` | déterministe |
| `ExponentialFullJitter` | `rand(0, base × 2^n)` | valeur par défaut AWS |
| `ExponentialDecorrelated` | `rand(base, prev × 3)` | livre blanc AWS ; optimal pour les grandes flottes |
| `FibonacciFullJitter` | `base × F(n+1)` avec gigue | montée plus douce |

Arithmétique entière protégée contre le débordement sur les microsecondes. Dès que
`base × 2^attempt` ferait déborder `UInt64`, la valeur brute
sature à `cap_us` — les valeurs pathologiques de `max_attempts`
plafonnent à la limite configurée au lieu de boucler.

---

## Voir aussi {#see-also}

- **[sync](/fr/docs/stdlib/sync)** — atomiques, mutex, variables de condition utilisés par le code asynchrone.
- **[runtime](/fr/docs/stdlib/runtime)** — `ExecutionEnv`, supervision.
- **[time](/fr/docs/stdlib/time)** — `Duration`, `Instant`, intrinsèques temporels.
- **[Langage → asynchrone et concurrence](/fr/docs/language/async-concurrency)** — syntaxe de surface (`async fn`, `.await`, `spawn`, `nursery`, `select`).
- **[Architecture → niveaux d'exécution](/fr/docs/architecture/runtime-tiers)** — fonctionnement interne de l'exécuteur.