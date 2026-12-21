---
title: "Bases de async / await"
description: "Appels async immédiats, futures explicites, tâches lancées avec spawn et gestion correcte de la complétion."
locale: "fr"
canonicalId: "cookbook/async-basics"
canonicalSha256: "bf631415de345f69"
slug: "/fr/docs/cookbook/async-basics"
---

# Bases de async / await {#async-await-basics}

L'implémentation actuelle présente des chemins de complétion différents pour les appels
`async fn`, les valeurs explicites implémentant `Future` et les tâches créées avec
`spawn`. Les limitations ci-dessous comptent lorsque vous les composez. Pour la syntaxe, voir
[Asynchrone et concurrence](/fr/docs/language/async-concurrency).

## Une fonction `async fn` {#an-async-fn}

**Limitation de l'implémentation actuelle :** appeler une `async fn` exécute son
corps immédiatement (eager) et renvoie son résultat. L'abaissement (lowering) ne crée pas de
future suspendu qui attendrait `.await` pour démarrer. Le modificateur `async`
autorise des points d'attente (`await`) à l'intérieur de la fonction ; il ne diffère pas les
effets de bord de l'appel.

Un bloc `spawn` place l'opération dans une tâche enfant. Attendre avec `.await` le
handle de tâche du mot-clé récupère le résultat de cette tâche :

```verum
async fn double(value: Int) -> Int {
    print("double ran");
    value * 2
}

fn main() {
    print("before call");
    let value: Int = double(21);
    print("after call");
    assert(value == 42);

    let handle = spawn { double(3).await };
    let completed = handle.await;
    assert(completed == 6);
    print("async-basics: ok");
}
```

Sortie attendue :

```text
before call
double ran
after call
double ran
async-basics: ok
```

Le premier appel à `double` s'exécute avant que `after call` soit affiché. Le second
s'exécute à l'intérieur du bloc lancé par `spawn`. `.await` sur un appel asynchrone direct est un point
de cession autour d'une valeur calculée immédiatement ; `.await` sur le handle du mot-clé
attend la tâche enfant. Voir la
[sémantique d'appel asynchrone](/fr/docs/language/async-concurrency#async-functions)
et le [gestionnaire await du mot-clé](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/dispatch_table/handlers/async_nursery.rs).

## Piloter un future explicite {#driving-an-explicit-future}

Un future explicite implémente `core.async.future.Future`. Sa méthode `poll`
renvoie `Poll.Pending` tant qu'il reste du travail et `Poll.Ready(output)`
lorsqu'il se termine. `.await` produit le type associé `Output` ; cette
sortie peut elle-même être un `Result`.

C'est différent du fait d'affecter le résultat d'un appel async immédiat à une
variable. Ajouter une annotation de protocole `Future` ne diffère pas un appel
`async fn` immédiat.

`block_on` (`core.async.executor.block_on`) est une API d'exécuteur destinée à un
future explicite. Ne passez pas un
résultat asynchrone déjà calculé en attendant que l'exécuteur rejoue ses effets de bord
antérieurs. Consultez les
[limitations de l'exécuteur](/fr/docs/stdlib/async#localexecutor) avant de choisir
cette voie ; `block_on` et les API d'exécuteur explicites n'ont pas la même
couverture validée que l'exemple avec mot-clé ci-dessus.

## Résultats de tâches et erreurs de jonction {#task-results-and-join-errors}

L'implémentation actuelle expose deux chemins de complétion différents :

| Valeur attendue | Valeur de complétion |
|---|---|
| Un handle inféré depuis le mot-clé `spawn` | Le résultat `T` du corps de la tâche sur le chemin actuel du mot-clé. Si le corps renvoie `Result<T, E>`, c'est ce résultat que vous recevez. |
| Le type de bibliothèque `core.async.task.JoinHandle<T>` via son implémentation déclarée de `Future` | `Result<T, JoinError>`. Si `T` est déjà `Result<Value, WorkError>`, la complétion comporte deux couches de `Result`. |

La fonction de bibliothèque `core.async.task.spawn(future)` ordonnance la valeur
`Future + Send` fournie sur l'`AsyncRuntime` actif (`current_runtime()`)
et renvoie `JoinHandle<F.Output>`. Appeler `core.async.task.spawn`
en dehors d'un `AsyncRuntime` actif déclenche explicitement une panique. À l'inverse,
l'exemple exécutable ci-dessus utilise le mot-clé `spawn { ... }`, qui s'exécute sur
le chemin de tâche du mot-clé du compilateur et renvoie `T` directement.

Pour le contrat de bibliothèque `JoinHandle<T>`, `Result.Ok(Result.Ok(value))`
correspond à un succès applicatif, `Result.Ok(Result.Err(error))` à un refus applicatif,
et `Result.Err(JoinError.Cancelled)` ou `Result.Err(JoinError.Panicked)` à un échec de
jonction. Les deux variantes de `JoinError` n'ont pas de charge utile. Sa méthode
d'annulation est `cancel()`.

**Limitation connue :** la représentation de tâche du mot-clé et l'enregistrement
`JoinHandle<T>` de la bibliothèque ne sont pas interchangeables. Les annotations explicites, les champs d'enregistrement et
les enveloppes génériques importées peuvent sélectionner un chemin de vérification ou d'await différent.
N'ajoutez pas une annotation de handle de bibliothèque à une tâche créée par le mot-clé pour obtenir
l'annulation ou une couche d'erreur supplémentaire. En particulier, il n'est pas établi que l'échec
d'une tâche créée par le mot-clé arrive sous forme de `JoinError` du simple fait que cette
variante est déclarée dans la bibliothèque. La distinction est visible dans les
[règles d'await du vérificateur de types](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/infer/expr.rs),
l'[abaissement de l'await](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/codegen/expressions.rs)
et l'[implémentation des tâches de la bibliothèque](https://github.com/verum-lang/verum/blob/main/core/async/task.vr).

Les handles du mot-clé peuvent être collectés dans une liste inférée, par exemple initialisée
avec `let mut pending = List.new()`. Conservez le type de handle inféré au lieu
d'annoter la collection avec l'enregistrement distinct de la bibliothèque.

Lorsque vous collectez des résultats de tâches, consommez chaque handle une seule fois. Si votre opération
doit attendre la fin de chaque tâche enfant avant de valider des données, conservez les échecs tout en
joignant les enfants restants, puis décidez s'il faut valider. Revenir dès la première
erreur applicative n'établit pas que les tâches sœurs sont terminées. Les exemples qui ne testent
que le cas nominal n'établissent pas le nettoyage en cas de panique ou d'annulation ;
validez ces chemins dans le mode d'exécution que vous déployez.

## Délais d'expiration et annulation {#timeouts-and-cancellation}

Les arguments sont évalués avant qu'une fonction ne les reçoive. Passer un
appel asynchrone immédiat à `timeout`, `join` ou à un autre combinateur de futures ne
rend pas cet appel paresseux. Utilisez un future explicite ou la forme d'opération différée
documentée par l'API lorsque la frontière doit encadrer l'opération.
Même un appel bloquant différé nécessite un mécanisme d'interruption ou
une scrutation coopérative pour qu'un délai d'expiration arrête son travail.

Un `.await` n'est pas un point de contrôle universel d'annulation. L'annulation et le
nettoyage dépendent de l'opération, de l'exécuteur et du backend. Gardez le travail bloquant
hors des sections critiques, et évitez de maintenir un verrou pendant l'attente d'une
E/S indépendante. Voir les
[API d'annulation](/fr/docs/stdlib/async#cancellation) et les
[limitations de durée de vie des gardes](/fr/docs/language/async-concurrency#mutex-rwlock).

## Résultats ignorés {#discarded-results}

Ignorer le résultat d'un appel async immédiat exécute tout de même son corps. Ignorer un
future explicite ne pilote pas son implémentation `poll`, et ignorer
un handle de tâche n'établit pas que sa tâche enfant s'est terminée. Traitez le
résultat applicatif et conservez le future ou le handle de tâche concerné jusqu'à ce que
les exigences de complétion de votre opération soient satisfaites.

## Voir aussi {#see-also}

- [Asynchrone et concurrence](/fr/docs/language/async-concurrency) — syntaxe et frontières d'exécution.
- [`core.async`](/fr/docs/stdlib/async) — signatures d'API et limitations des backends.
- [Nursery](/fr/docs/cookbook/nursery) — portées de tâches.
- [Canaux](/fr/docs/cookbook/channels) — communication entre tâches.
- [Générateurs](/fr/docs/cookbook/generators) — `fn*` et `async fn*`.
