---
sidebar_position: 15
title: Asynchronisme et concurrence
description: "Documentation Verum : Asynchronisme et concurrence."
locale: "fr"
canonicalId: "language/async-concurrency"
canonicalSha256: "b899641aafa9e83f"
slug: "/fr/docs/language/async-concurrency"
---

# Asynchronisme et concurrence {#async-and-concurrency}

Verum fournit la syntaxe `async` / `.await`, des futures explicites, des tâches engendrées (`spawn`)
et la concurrence structurée. Pour les composer correctement, il faut distinguer une
opération déjà exécutée d’une valeur qui doit encore être interrogée (*polled*).

## Fonctions `async` {#async-functions}

```verum
async fn answer() -> Int { 7 }
```

L’appel d’une fonction `async fn` exécute son corps de manière immédiate (*eager*) et renvoie son
résultat déclaré. C’est le modèle d’appel du langage dans l’interpréteur et dans l’abaissement
natif. Le marqueur `async` n’enveloppe pas ce résultat dans une future, et ajouter
`.await` à un appel direct ne diffère pas le travail déjà effectué.

Un bloc `async { … }` suit la même règle d’exécution immédiate : il s’exécute aussitôt
et a le type du résultat de son corps. Il autorise `.await` à l’intérieur du bloc
sans transformer la fonction englobante en contexte asynchrone. Les références renvoyées
par le bloc conservent leurs restrictions ordinaires d’emprunt et de durée de vie ;
`async` ne prolonge pas la durée de vie d’une valeur locale. Utilisez `spawn { … }` lorsque le
travail doit appartenir à une tâche distincte.

Les futures explicites et les tâches engendrées disposent de mécanismes d’achèvement distincts.
Leurs limites d’ordonnancement, d’annulation et d’interopérabilité entre niveaux sont décrites ci-dessous ;
la loi d’appel immédiat n’établit pas que ces mécanismes sont complets.

```verum
async fn answer() -> Int { 7 }
fn takes_int(value: Int) -> Int { value }

fn main() {
    // L'appel immédiat fournit directement Int.
    print(takes_int(answer()));
}
```

Cela importe lorsqu’on passe un travail à un délai d’expiration (*timeout*), une frontière d’annulation ou
un gestionnaire de panique : les arguments sont évalués avant que la fonction réceptrice
ne s’exécute. Une enveloppe recevant un `Result` déjà calculé ne peut ni interrompre ni
intercepter le travail qui l’a produit. Utilisez la forme d’opération différée de l’API
(une fermeture ou une future explicite) lorsque la frontière doit entourer l’opération
elle-même. Différer l’appel n’est que la première exigence pour
un délai d’expiration : une fermeture bloquante peut encore occuper son fil d’exécution jusqu’à son
retour. L’opération et l’API de délai d’expiration doivent prendre en charge l’interrogation coopérative
ou un autre mécanisme explicite d’interruption.

## `.await` {#await}

On distingue trois cas :

| Expression attendue | Ce qui pilote l’achèvement |
|---|---|
| Une valeur explicite implémentant `Future` | Sa méthode `poll` renvoie `Poll.Pending` ou `Poll.Ready(value)` ; `.await` produit le type `Output` déclaré. |
| Un descripteur inféré depuis le mot-clé `spawn` | L’achèvement de la tâche engendrée, produisant le résultat de son corps. |
| Un appel direct à `async fn` | Son résultat calculé immédiatement ; l’appel lui-même ne crée pas de future. |

Le protocole explicite est déclaré dans `core.async.future`. Son `Output`
est un type associé, de sorte qu’une future peut produire un scalaire, un enregistrement ou
`Result<T, E>`. `Poll.Ready(Result.Err(error))` signifie que la future s’est
achevée avec une erreur ; c’est distinct de `Poll.Pending`.

Les futures propriétaires issues d’archives dont le `Output` se développe à
travers des alias de types génériques ou renommés — telles que
`WriteFuture<TcpStream>` produisant `IoResult<Int>` — résolvent directement la
disposition de leur résultat propriétaire lors de `.await`, tandis que les
futures transportant des références empruntées au-delà des frontières de
suspension ou de retour sont rejetées par la vérification d’emprunts (`E312`).

**Limitation connue :** les sorties arbitraires de futures génériques imbriquées
et les combinaisons personnalisées de types associés en dehors des enveloppes
propriétaires vérifiées nécessitent une vérification dans le mode d’exécution
utilisé par votre application.

## `spawn` {#spawn}

```verum
let handle = spawn { 7 };
let result = handle.await;
```

`spawn` produit un descripteur de tâche. Utilisez un bloc lorsque l’opération elle-même
doit s’exécuter à l’intérieur de la tâche enfant :

```verum
let handle = spawn { fetch(url).await };
```

L’achèvement d’un descripteur et l’appel explicite à `Future.poll` sont des mécanismes distincts
de l’abaissement immédiat d’un appel direct à `async fn`.

La bibliothèque `core.async.task.JoinHandle<T>` déclare un `Future.Output` de type
`Result<T, JoinError>`. La représentation de tâche du mot-clé et cet enregistrement de bibliothèque
ne partagent pas un chemin d’achèvement vérifié unique : un descripteur inféré par le mot-clé
peut produire `T` directement. Une annotation de type de bibliothèque n’établit pas
la prise en charge de l’annulation ni n’insère de couche d’erreur de jonction. Voir
[frontières de résultat des tâches](/fr/docs/cookbook/async-basics#task-results-and-join-errors)
pour cette distinction, en particulier lorsque `T` est lui-même un `Result`.

**Limitation connue :** attendre deux fois le même descripteur
est actuellement accepté. Ne comptez pas sur le vérificateur pour imposer une discipline de
descripteur à consommateur unique. Consommez les descripteurs par valeur lors de la collecte des résultats de tâches.

### Transmission de contextes {#context-forwarding}

Par défaut, une tâche engendrée **hérite de la pile de contextes du parent** —
la tâche voit les mêmes contextes `Database`, `Logger`, `Http` et autres
que le parent possédait lorsqu’il a appelé `spawn`.

La transmission explicite nomme les contextes qui traversent vers l’enfant ; les
autres sont abandonnés :

```verum
spawn using [Database, Logger] async { ... }
// ─ l'enfant ne voit que Database et Logger, ni Http / ni Clock / ...
```

C’est à la fois une fonctionnalité de sûreté (évite les fuites de capacités à travers
les frontières de tâches) et un outil d’audit (chaque `spawn` liste exactement ce que
l’enfant a le droit d’utiliser).

## `select` {#select}

`select` interroge des valeurs `Future` explicites ou des descripteurs produits par le mot-clé
`spawn`. Une branche prête fournit son résultat au corps de la branche. Une branche en attente
n’empêche pas les autres branches d’être interrogées.

```verum
mount core.async.future.Future;
mount core.async.poll.Poll;
mount core.async.waker.Context;

type Countdown is { remaining: Int, value: Int };
implement Future for Countdown {
    type Output = Int;
    fn poll(&mut self, _context: &mut Context) -> Poll<Int> {
        if self.remaining > 0 {
            self.remaining = self.remaining - 1;
            Poll.Pending
        } else {
            Poll.Ready(self.value)
        }
    }
}

async fn main() {
    let result = select biased {
        first = Countdown { remaining: 2, value: 1 }.await => first,
        second = Countdown { remaining: 0, value: 7 }.await => second,
    };
    assert(result == 7);
    print(result);
}
```

Cet exemple affiche `7` : la première branche est en attente lorsque la seconde devient
prête. Chaque opérande doit utiliser `.await`. Le résultat direct d’une `async fn`
immédiate ne peut pas participer, sauf si la valeur renvoyée implémente elle-même `Future`.

Les gardes s’exécutent une fois, dans l’ordre du source, à l’entrée de la sélection. Une garde fausse
empêche la construction de la future de cette branche. Un résultat achevé qui ne
correspond pas à son motif désactive définitivement la branche pour cette sélection ;
elle n’est plus interrogée. Une branche `else` s’exécute après un balayage si aucune branche
activée ne produit de résultat prêt correspondant. Sans `else`, épuiser toutes les
branches éligibles lève une erreur.

Avec `biased`, chaque balayage commence par la première branche. Sinon, la sélection
choisit une branche de départ aléatoire et visite les branches cycliquement. L’ordre aléatoire
ne fournit pas de borne déterministe d’équité ni de latence.

Les futures nommées et les futures atteintes via des champs ou des références sont empruntées :
les mutations effectuées par `poll`, y compris le remplacement du récepteur, restent
visibles pour leur propriétaire. Les futures temporaires appartiennent à la sélection. Leur
nettoyage s’exécute avant le corps sélectionné, et un résultat prêt écarté est
nettoyé selon son type de sortie déclaré. Les métadonnées de possession non prises en charge
sont refusées ; les graphes de déclarations possédées récursives ne sont pas pris en charge par
ce chemin de nettoyage.

**Limite d’exécution :** le pilote cède la main coopérativement entre les balayages en attente.
Il ne se met pas en veille sur des notifications de disponibilité. Une méthode `poll`
bloquante bloque le pilote, et une sélection perpétuellement en attente continue d’interroger.
L’abaissement complet en machine à états asynchrone et l’intégration du réacteur sont nécessaires
pour une exécution asynchrone extensible générale.

## `nursery` — concurrence structurée {#nursery-structured-concurrency}

Une *nursery* délimite la portée des tâches engendrées dans son corps. Dans l’interpréteur, chaque
sortie attend les enfants avant de libérer les valeurs locales du corps. Cela
inclut un `return` anticipé, une sortie de boucle et une exception. Un `spawn` ordinaire
à l’intérieur d’un enfant appartient également à la portée. Une nursery imbriquée suit ses propres
enfants et hérite de l’échéance la plus proche.

Le paramètre `recover` a pour type `core.async.nursery.NurseryError`. Cet
exemple renvoie `37`. L’enfant fournit le message inspecté par le
parent.

```verum
mount core.async.nursery.NurseryError;

async fn checked_step() -> Int {
    throw NurseryError.Panic("child 37")
}

public async fn recover_step() -> Int {
    nursery(on_error: wait_all) {
        spawn checked_step();
        0
    } recover |fault| {
        match fault {
            NurseryError.Panic(message) => if message == "child 37" { 37 } else { -1 },
            _ => -2,
        }
    }
}
```

### Options {#options}

| Option | Type ou valeurs sources acceptés | Comportement de l’interpréteur |
|---|---|---|
| `timeout` | `Duration` ou entier en millisecondes | Un entier fixe une échéance monotone en millisecondes. Son expiration interrompt les enfants en attente aux points de suspension coopératifs et signale `NurseryError.Timeout` après leur arrêt. |
| `max_tasks` | `Int` | Enregistre la limite configurée. L’ordonnanceur de l’interpréteur peut démarrer davantage de tâches. |
| `on_error` | `cancel_all`, `wait_all`, `fail_fast` | Enregistre la politique. À la fin du corps, l’interpréteur attend les enfants, y compris les tâches sœurs restantes après un échec. La valeur par défaut est `cancel_all`. |

### Achèvement et récupération {#completion-and-recovery}

Une nursery qui réussit renvoie la valeur de son corps. En cas d’échec d’un enfant,
le parent reçoit une `NurseryError`. Un bloc `recover` peut renvoyer une
valeur de remplacement du même type que le corps. Une nursery sans bloc
`recover` propage l’échec. Un `throw 37` dans le source qui s’échappe d’un
enfant apparaît comme `NurseryError.Panic` avec le message
`unhandled exception: 37`.

Le délai d’expiration enregistre combien d’enfants directs étaient en attente et combien
s’étaient terminés avec succès lorsque l’ordonnanceur a constaté l’expiration. Une tâche
qui bloque son fil d’exécution, ou qui intercepte l’interruption, peut prolonger l’attente.
L’exception d’origine du corps survit au nettoyage. La syntaxe `on_cancel`
nécessite une prise en charge de l’annulation par un ordonnanceur externe qui
est indisponible dans l’interpréteur.

## Générateurs : `fn*` et `async fn*` {#generators-fn-and-async-fn}

Verum dispose de générateurs comme fonctionnalités de première classe, orthogonales à
l’asynchronisme. Un **générateur synchrone** `fn*` produit un itérateur ; un **générateur
asynchrone** `async fn*` produit un itérateur asynchrone.

```verum
context Http {
    async fn get_page(base: &Url, cursor: &Maybe<Text>) -> Result<Page, HttpError>;
}

fn* range(n: Int) -> Int {
    for i in 0..n { yield i; }
}

async fn* fetch_pages(base: &Url) -> Page
    using [Http]
{
    let mut cursor: Maybe<Text> = Maybe.None;
    loop {
        let page = Http.get_page(base, &cursor).await?;
        yield page.clone();
        cursor = page.next_cursor;
        if cursor.is_none() { break; }
    }
}
```

### Consommation {#consumption}

```verum
// Générateur synchrone → boucle for ordinaire :
for i in range(10) { print(i); }

// Générateur asynchrone → `for await` :
for await page in fetch_pages(&base) {
    process(&page);
}
```

### Grammaire {#grammar}

```ebnf
fn_keyword  = 'fn' , [ '*' ] ;
yield_expr  = 'yield' , expression ;
for_await_loop = 'for' , 'await' , pattern , 'in' , expression
              , { loop_annotation } , block_expr ;
```

- `yield` n’est valide qu’à l’intérieur du corps d’un `fn*` ou `async fn*`.
- Les générateurs ne peuvent pas utiliser `return expr` (seulement `return` nu pour s’arrêter).
- Toutes les expressions `yield` doivent produire des types compatibles.

### Générateurs vs `cofix` {#generators-vs-cofix}

Les générateurs sont la forme de producteur *impérative* ; `cofix` est la
forme de producteur *observationnelle*. Voir
[comotifs](/fr/docs/language/copatterns) pour savoir quand chacun constitue le meilleur
choix.

## Annulation {#cancellation}

L’annulation est coopérative. Une tâche est marquée comme annulée ; le prochain
`.await` (ou point de contrôle d’annulation) observe le drapeau et le propage.
Le contrat de concurrence structurée inclut le nettoyage et les gestionnaires `on_cancel`.
Le nettoyage des ressources natives présente la limitation décrite sous
[Mutex / RwLock](#mutex-rwlock) ; la syntaxe d’annulation seule ne
garantit pas qu’une garde a été libérée.

## `join` / `try_join` {#join-tryjoin}

```verum
let (a, b)    = join(fetch(u1), fetch(u2)).await;
let (a, b, c) = join3(fetch(u1), fetch(u2), fetch(u3)).await;
let (a, b)    = try_join(fetch(u1), fetch(u2)).await?;
```

`join`, `join3`, `join4`, `join5` et `join_all` attendent toutes les futures ;
`try_join`, `try_join3` et `try_join_all` échouent rapidement dès le premier
`Err`.

## Canaux {#channels}

```verum
let (tx, rx) = bounded<Event>(64);

spawn produce(tx);
consume(rx).await
```

Types de canaux, selon le constructeur qui les crée :
- `bounded<T>(n)` / `channel<T>()` — MPSC : plusieurs producteurs, UN SEUL consommateur.
  La paire est `(Sender<T>, Receiver<T>)` ; `Sender` est clonable,
  `Receiver` ne l’est délibérément pas.
- `broadcast_channel<T>(n)` — plusieurs producteurs, plusieurs consommateurs (chaque
  récepteur voit chaque message). La paire est
  `(BroadcastSender<T>, BroadcastReceiver<T>)`, et `tx.subscribe()`
  fournit de nouveaux récepteurs.
- `oneshot<T>()` — envoi unique, réception unique :
  `(OneshotSender<T>, OneshotReceiver<T>)`. La publication, la destruction de
  l’émetteur, le sondage du récepteur et la destruction du récepteur se
  synchronisent sous un unique verrou d’état afin qu’une valeur envoyée soit
  consommée au plus une fois sans `RecvError` intempestif, que la destruction
  de l’une ou l’autre extrémité libère sans délai les réveilleurs en attente et
  les valeurs non consommées, et que tous les rappels de réveilleur et
  destructions s’exécutent hors de la garde du mutex.

`Channel<T>` lui-même est l’anneau borné simple sous-jacent — construisez-le
avec `Channel.new(capacity)` lorsque vous voulez un seul objet plutôt qu’une
paire émetteur/récepteur.

Les canaux sont sûrs pour `Send` lorsque `T: Send`.

## Send / Sync {#send-sync}

- `Send` — les valeurs de ce type peuvent être déplacées d’un fil d’exécution à un autre.
- `Sync` — `&T` peut être partagé entre fils d’exécution (équivalent à `&T: Send`).

Tous deux sont dérivés automatiquement. Utilisez `!Send` / `!Sync` pour vous en exclure explicitement.

## Atomiques {#atomics}

```verum
mount core.sync.atomic.{AtomicInt, MemoryOrdering};

let counter = AtomicInt.new(0);
counter.fetch_add(1, MemoryOrdering.SeqCst);
```

`core.sync.atomic` expose les types atomiques standard avec un ordre mémoire
explicite (`Relaxed`, `Acquire`, `Release`, `AcqRel`, `SeqCst`).

## Mutex / RwLock {#mutex-rwlock}

`core.sync.mutex.Mutex.lock()` est une opération **synchrone et bloquante**.
Elle renvoie `Result<MutexGuard<T>, PoisonError<MutexGuard<T>>>` ; elle ne
devient pas asynchrone en écrivant `.await` après l’appel. Évitez de
bloquer un fil d’exécution d’un exécuteur coopératif en attendant un verrou disputé.

Une garde donne accès à sa valeur protégée via `Deref`. L’accès et la
durée de vie de la ressource sont des contrats distincts : une lecture réussie à travers une
garde ne démontre pas que sa destruction déverrouille le mutex.

**Limitation connue :** la durée de vie des gardes est incomplète
dans les deux moteurs d’exécution. L’interpréteur peut signaler un mutex déverrouillé alors que sa
garde demeure dans la portée. Le nettoyage natif peut laisser un verrou détenu après la
sortie de portée. Vérifiez la possession pendant l’utilisation de la garde ainsi qu’à sa libération ;
le RAII natif général et le nettoyage sur annulation ne sont pas garantis. Voir
[références et durée de vie des ressources](/fr/docs/language/references#resource-lifetime).

## Exécuteur à vol de travail {#work-stealing-executor}

L’environnement d’exécution contient un ordonnanceur à vol de travail (*work-stealing*) et des pilotes d’E/S de plateforme.
Ces composants ne rendent pas suspendable un corps de fonction immédiat. Pour qu’une
opération participe à l’interrogation coopérative, son API doit effectivement
renvoyer une future et signaler sa disponibilité via cette future.

L’interpréteur et le moteur natif nécessitent une validation distincte pour l’API
choisie. Voir [modes d’exécution](/fr/docs/architecture/runtime-tiers#axis-1-execution-mode).

## Configurations d’exécution {#runtime-configurations}

La configuration de l’ordonnanceur utilise la section `[runtime]` :

```toml
[runtime]
async_scheduler = "work_stealing"
async_worker_threads = 0          # nombre automatique de travailleurs
```

Le mode d’exécution est sélectionné séparément via `[codegen].tier` ou les
options de ligne de commande. Les profils d’exécution proposés sont décrits dans
[profils d’exécution](/fr/docs/architecture/runtime-tiers#axis-3-runtime-profiles) ;
`[runtime] kind = "full"` n’est pas un sélecteur de profil pris en charge.

## Motifs pratiques {#worked-patterns}

### Déploiement / regroupement avec concurrence bornée {#fan-out-fan-in-with-bounded-concurrency}

```verum
mount core.async.semaphore.AsyncSemaphore;

async fn process_bounded<T, U, F: Future<Output = U>>(
    items: List<T>,
    workers: Int,
    f: fn(T) -> F,
) -> List<U>
{
    let sem = Shared.new(AsyncSemaphore.new(workers));
    nursery(on_error: cancel_all) {
        let handles: List<_> = items.into_iter().map(|item| {
            let sem = sem.clone();
            spawn async {
                let _permit = sem.acquire().await.unwrap();
                f(item).await
            }
        }).collect();
        join_all(handles).await
    }
}
```

Voir **[Cookbook → nursery](/fr/docs/cookbook/nursery)** pour en savoir plus.

### Producteur / consommateur avec contre-pression {#producer-consumer-with-backpressure}

```verum
let (tx, mut rx) = bounded<Event>(128);

nursery {
    spawn async {
        while let Maybe.Some(ev) = fetch_next().await {
            tx.send_async(ev).await.unwrap();    // suspend si plein
        }
    };
    spawn async {
        while let Maybe.Some(ev) = rx.recv_fut().await {
            process(ev).await;
        }
    };
}
```

Pipeline complet dans le **[tutoriel sur les pipelines asynchrones](/fr/docs/tutorials/async-pipeline)**.

### Course avec délai d’expiration {#racing-with-timeout}

Démarrez le délai d’expiration autour d’une opération différée. Si `fetch(url)` est une
`async fn` immédiate, passer `fetch(url)` à un utilitaire de délai évalue
la requête avant que cet utilitaire ne démarre. Passer une fermeture ou une future
explicite n’est utile que lorsque l’API de cet utilitaire l’accepte et la pilote. Une
fermeture qui bloque sans céder la main ne devient pas interruptible simplement
en étant passée en rappel.

Pour une opération en plusieurs étapes, décidez si l’échéance couvre
l’opération complète ou chaque tentative individuelle. Réinitialiser un délai après
chaque octet reçu, par exemple, permet à un pair lent de prolonger indéfiniment le
temps total de la requête.

Voir [Cookbook → résilience](/fr/docs/cookbook/resilience) pour le
vocabulaire de composition, et vérifiez le contrat d’évaluation de chaque API.

## Voir aussi {#see-also}

- **[Stdlib → async](/fr/docs/stdlib/async)** — futures, exécuteurs, temporisateurs.
- **[Stdlib → sync](/fr/docs/stdlib/sync)** — atomiques, verrous, barrières.
- **[Système de contextes](/fr/docs/language/context-system)** — propagation.
- **[Niveaux d’exécution](/fr/docs/architecture/runtime-tiers)** — fonctionnement interne.
- **[Architecture → environnement d’exécution (θ+)](/fr/docs/architecture/execution-environment)**
  — structure de contexte par tâche.
- **[Cookbook → bases asynchrones](/fr/docs/cookbook/async-basics)**
- **[Cookbook → canaux](/fr/docs/cookbook/channels)**
- **[Cookbook → générateurs](/fr/docs/cookbook/generators)**
- **[Cookbook → nursery](/fr/docs/cookbook/nursery)**
- **[Cookbook → ordonnanceur](/fr/docs/cookbook/scheduler)**
- **[Tutoriel pipeline asynchrone](/fr/docs/tutorials/async-pipeline)**
