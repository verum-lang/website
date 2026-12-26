---
sidebar_position: 16
title: "Gestion des erreurs"
description: "Documentation de Verum : Gestion des erreurs."
locale: "fr"
canonicalId: "language/error-handling"
canonicalSha256: "319eef3518946566"
slug: "/fr/docs/language/error-handling"
---

# Gestion des erreurs {#error-handling}

Verum dispose d'une défense à cinq niveaux contre les erreurs :

1. **Prévenir par les types** — les types de raffinement rendent des classes entières d'erreurs irreprésentables.
2. **Vérification statique** — le solveur SMT prouve les obligations avant l'exécution.
3. **Gestion explicite** — `Result<T, E>` et `Maybe<T>` sont des valeurs.
4. **Tolérance aux pannes** — supervision, redémarrage, disjoncteurs.
5. **Confinement des paniques** — `panic` en dernier recours, isolé.

## `Result<T, E>` {#result}

Le type d'erreur canonique :

```verum
type Result<T, E> is
    | Ok(T)
    | Err(E);
```

### Propager avec `?` {#propagating-with}

```verum
fn load_config() -> Result<Config, Error> {
    let bytes = fs.read("config.toml")?;    // en cas d'Err, retour anticipé
    let text  = Text.from_utf8(&bytes)?;
    toml.parse(&text)
}
```

`?` déballe `Result.Ok` ou `Maybe.Some`. En dehors d'un bloc `try` dans le même élément appelable, un échec provoque un retour anticipé depuis la fonction ou la fermeture englobante la plus proche. Son type de retour sélectionne la conversion `FromResidual`. Un champ d'enregistrement, un argument de fonction ou une variable locale annotée peut fournir un type attendu pour une expression ; cela ne modifie pas cette frontière de retour.

Une contrainte de rappel telle que `F: fn(Int) -> Result<Int, E>` fournit le type d'erreur `E` de la fermeture à partir de l'appel sélectionné. Une fonction de rappel imbriquée propage `?` via son propre type de résultat.

Une fonction générique nommée peut également fournir l'opération de récupération. Étant donné `value: Result<T, ParseError>`, passer `recover<X>(ParseError) -> Result<X, FrameError>` à `value.or_else(recover)` sélectionne `X = T` et produit `Result<T, FrameError>`. Chaque paramètre de type de la fonction nommée doit être déterminé par l'appel.

Lorsque l'opérande et le type de retour utilisent des types d'erreur différents, `Result<_, F>` se propage dans `Result<_, E>` via `E.from(error)` avec la contrainte `E: From<F>`. Propager `Maybe.None` dans un `Result` requiert `E: Default` et renvoie `Result.Err(E.default())`. À l'inverse, propager un `Result.Err` dans `Maybe` renvoie `Maybe.None` et écarte l'erreur. Utilisez `ok_or` ou `ok_or_else` avant `?` lorsqu'une valeur absente requiert une erreur spécifique.

Consultez [le tableau de conversion de la bibliothèque standard](/fr/docs/stdlib/base#controlflow-and-try) pour les contrats `Try` et `FromResidual`.

### Collecter et partitionner des résultats {#collecting-and-partitioning-results}

`collect_results` renvoie les valeurs réussies dans l'ordre et s'arrête dès qu'il rencontre une erreur. `partition_results` consomme toute l'entrée et conserve l'ordre d'origine dans chacune de ses deux listes de sortie.

```verum
mount core.base.iterator.IntoIterator;
mount core.base.result.{Result, collect_results, partition_results};
mount core.collections.list.List;

fn main() {
    let batch: List<Result<Int, Text>> = [Result.Ok(1), Result.Err("late")];
    match collect_results(batch.into_iter()) {
        Result.Err(message) => assert(message == "late"),
        Result.Ok(_) => panic("expected an error"),
    }

    let items: List<Result<Int, Text>> = [Result.Ok(3), Result.Err("bad"), Result.Ok(5)];
    let (values, errors) = partition_results(items.into_iter());
    assert(values.len() == 2 && values[0] == 3 && values[1] == 5);
    assert(errors.len() == 1 && errors[0] == "bad");
}
```

Les sources paresseuses personnalisées implémentent `core.base.iterator.ConsumingIterator`. Déclarez son `Item` comme `Result<T, E>`. Chaque appel à `into_next(self) -> Maybe<(Self.Item, Self)>` consomme le curseur courant. Renvoyez `Maybe.Some((item, next_cursor))` pour un élément et `Maybe.None` à la fin. Cela permet à un collecteur de conserver chaque élément tout en avançant ou en abandonnant le reste du curseur. Une référence renvoyée doit avoir un référent dont la durée de vie dépasse celle du curseur consommé. La méthode optionnelle `remaining_lower_bound` fournit un indice de capacité et vaut zéro par défaut.

## `throws` {#throws}

Certaines fonctions déclarent une frontière d'erreur typée :

```verum
fn parse_addr(s: Text) throws(ParseError | DnsError) -> Addr {
    let text_addr = validate_syntax(s)?;   // peut lever ParseError
    resolve(text_addr)?                    // peut lever DnsError
}
```

- `throws(E)` déclare les types d'erreur susceptibles d'être levés. Un `throw` en dehors d'un `try/recover` avec une déclaration `throws` manquante ou incompatible produit actuellement un avertissement. Cette annotation n'établit pas que chaque défaillance est traitée.
- `throw ErrorValue` construit et propage.
- Plusieurs types d'erreur s'écrivent `throws(A | B | C)` — le compilateur synthétise le type somme.

## `try` / `recover` / `finally` {#try-recover-finally}

Gestion structurée des erreurs :

```verum
try {
    risky_op()
} recover {
    Error.NotFound     => default_value(),
    Error.Timeout      => retry_op()?,
} finally {
    cleanup();
}
```

- `try` — bloc susceptible de lever une erreur.
- `recover` — filtrage par motif sur l'erreur.
- `finally` — s'exécute toujours (succès, échec ou retour anticipé).

Une variante de style fermeture :

```verum
try { risky_op() } recover |e| {
    log_error(&e);
    default_value()
}
```

Chaque gestionnaire de récupération possède ses propres liaisons de motif. Elles sont disponibles dans la garde et le corps de ce gestionnaire, et indisponibles dans les gestionnaires frères ou après `recover`. Une garde doit être de type `Bool`, que le type de l'expression englobante soit inféré ou annoté. Un gestionnaire peut masquer une liaison externe sans la remplacer après la sortie du gestionnaire.

Lorsqu'une exception quitte une portée, le nettoyage retire les propriétaires actifs avant que le gestionnaire englobant ne reçoive l'exception. Si un destructeur synchrone `Drop.drop` émet un `throw` explicite lors d'une sortie de portée ordinaire — qu'il s'agisse d'une valeur scalaire ou d'un enregistrement à propriété unique, y compris les destructions de `Heap<T>` et des éléments frères de tuples — la valeur lancée est préservée à travers `try ... recover` sur les images VBC sources et sérialisées, distinctement des paquets `PanicInfo` d'exécution produits par `panic(...)`. Les variables locales propriétaires transférées dans `throw` et les liaisons propriétaires capturées par `recover` sont chacune détruites proprement une seule fois. Si une méthode `Drop` lève une exception alors qu'une exception antérieure est déjà en cours de déroulement, l'environnement d'exécution signale l'échec secondaire sur la sortie d'erreur standard, poursuit le nettoyage et remet l'exception d'origine à `recover`.


### Callables imbriqués et récupération {#nested-callables-and-recovery}

À l'intérieur d'un bloc `try`, `?` achemine un échec vers le gestionnaire de récupération de cet élément appelable. Une fonction imbriquée ou une fermeture possède sa propre portée de récupération : déclarer une fermeture à l'intérieur d'un `try` externe ne fait pas gérer par le `recover` externe le `?` propre à la fermeture. Sans `try` local, une fermeture renvoyant un `Result` renvoie son erreur à son appelant, y compris lorsqu'elle est invoquée après la fin du `try` englobant.

Un `try` à l'intérieur de la fermeture gère les échecs localement. L'élément appelable englobant conserve son propre gestionnaire pour les expressions suivantes. Si l'appelant applique `?` au `Result` renvoyé par la fermeture dans son propre `try`, cette propagation distincte utilise le gestionnaire de récupération de l'appelant.

## Prévenir les erreurs avec les types de raffinement {#preventing-errors-with-refinements}

Les types de raffinement rendent des catégories entières d'erreurs inaccessibles :

```verum
fn divide(a: Int, b: Int { self != 0 }) -> Int { a / b }
```

Il n'y a pas de cas `Err(DivByZero)` parce que `b` ne peut pas valoir zéro — appeler `divide` avec un `b` qui pourrait l'être est une erreur de typage.

## Supervision {#supervision}

Pour les systèmes concurrents de longue durée, `SupervisorHandle` (implémentant le
protocole `Supervisor` dans `core.runtime.supervisor`) supervise et redémarre les
tâches enfants défaillantes selon une `SupervisionStrategy` :

```verum
mount core.runtime.supervisor.{
    ChildSpec,
    SupervisorConfig,
    SupervisorError,
    SupervisorHandle,
};

async fn start_workers() -> Result<SupervisorHandle, SupervisorError> {
    let sup = SupervisorHandle.new(SupervisorConfig.one_for_one("workers"));
    sup.supervise(worker_loop, ChildSpec.permanent("worker")).await?;
    Result.Ok(sup)
}
```

`supervise` accepte une fabrique de futur (`fn() -> F`) afin que le superviseur
puisse construire un nouveau futur à chaque redémarrage, associée à un
`ChildSpec` configuré avec une `SupervisorRestartStrategy` (`Permanent`,
`Transient` ou `Temporary`). Appelez `sup.shutdown().await` pour arrêter
proprement le superviseur et tous les enfants supervisés.

Stratégies de supervision (`SupervisionStrategy`) :
- `OneForOne` — redémarre uniquement l'enfant défaillant, laisse les enfants frères en cours d'exécution.
- `OneForAll` — redémarre l'enfant défaillant et tous ses frères.
- `RestForOne` — redémarre l'enfant défaillant et tous les enfants démarrés après lui.

## Disjoncteurs {#circuit-breakers}

Pour les dépendances aval instables :

```verum
let mut breaker = CircuitBreaker.new(CircuitBreakerConfig {
    failure_threshold:   5,
    reset_timeout_ms:    30_000,
    half_open_max_calls: 1,
});

// Le disjoncteur n'enveloppe pas directement les fermetures — vérifiez l'autorisation avant l'appel.
// Il indique si un appel est autorisé et reçoit le résultat de l'appel.
async fn call_remote() -> Result<Data, Error> {
    if !breaker.is_call_allowed() {
        return Result.Err(Error.CircuitOpen);
    }
    match remote_api.fetch().await {
        Result.Ok(d)  => { breaker.record_success(); Result.Ok(d) }
        Result.Err(e) => { breaker.record_failure(); Result.Err(e) }
    }
}
```

`CircuitBreaker.with_defaults()` produit la même chose avec les valeurs ci-dessus. Après `failure_threshold` échecs consécutifs, le disjoncteur s'ouvre ; `is_call_allowed` répond `false` jusqu'à ce que `reset_timeout_ms` se soit écoulé, puis admet `half_open_max_calls` sondes avant de se refermer.

Séparer la décision et le compte rendu est délibéré : le disjoncteur ne possède jamais le futur, de sorte qu'il fonctionne de la même manière pour un appel asynchrone, un appel bloquant ou un lot que vous comptabilisez vous-même.

## Nouvelles tentatives {#retries}

Passez la politique par référence mutable et fournissez une fonction qui crée un futur par tentative. Le futur renvoie la valeur ou l'erreur de cette tentative.

```verum
mount core.async.future.{ready, ReadyFuture};
mount core.base.result.Result;
mount core.runtime.recovery.{execute_with_retry, RecoveryRetryPolicy};

fn read_value() -> ReadyFuture<Result<Int, Text>> {
    ready(Result.Ok(73))
}

async fn read_with_retry(policy: &mut RecoveryRetryPolicy) -> Result<Int, Text> {
    execute_with_retry(policy, read_value).await
}
```

## `panic` et `assert` {#panic-and-assert}

```verum
assert(x > 0);
assert_eq(left, right);
panic("invariant violated");
```

- `assert(cond)` panique si `cond` est faux (ou est supprimé dans les builds release avec `@cfg(release)` + preuve `@verify(static)`).
- `panic(msg)` déroule la tâche courante. Dans un contexte supervisé, le superviseur décide de la marche à suivre. En dehors d'un superviseur, `panic` interrompt le processus.

`unreachable()` et `todo()` sont des paniques ayant la sémantique conventionnelle.

## Ne pas utiliser `panic` pour le flot de contrôle {#don-t-use-panic-for-control-flow}

Les paniques sont réservées au cas « cela ne devrait jamais arriver ». Utilisez `Result` / `Maybe` pour « cela pourrait ne pas réussir ».

## Erreurs et `Drop` {#errors-and-drop}

Traitez `Drop.drop` comme un nettoyage infaillible dans la conception d'API. Bien qu'un `throw` explicite émis lors d'une destruction synchrone ordinaire se propage vers le gestionnaire `recover` englobant (et qu'un échec secondaire du destructeur pendant le déroulement soit signalé sur la sortie d'erreur standard tout en conservant l'exception d'origine comme principale), un nettoyage pouvant légitimement échouer doit exposer une méthode faillible `close()` renvoyant un `Result` afin que l'appelant traite les erreurs explicitement.

## Exemple commenté — composer les cinq couches {#worked-example-composing-the-five-layers}

Un client résilient pour un service distant instable sollicite chaque couche dans le bon ordre :

```verum
type Error is
    | InvalidInput(Text)
    | Upstream { status: Int, body: Text }
    | CircuitOpen
    | Exhausted;

type NonEmpty<T> is List<T> { self.len() > 0 };

async fn push_all(events: NonEmpty<Event>) -> Result<(), Error>
    using [Http, Logger]
{
    let mut breaker = CircuitBreaker.new(CircuitBreakerConfig {
        failure_threshold: 3, reset_timeout_ms: 10_000,
        half_open_max_calls: 1,
    });

    for ev in events.iter() {
        // Retry est une fonction LIBRE prenant une configuration, pas une méthode sur un
        // objet `retry` : `execute_with_retry_config(f, config)` dans
        // `core.async.spawn_with`. Elle rend la main après `max_retries`, donc
        // L'ÉPUISEMENT EST LE `Err` — il n'y a pas de prédicat `retry.exhausted()`
        // à interroger, et les nouvelles tentatives ont lieu à l'intérieur.
        if !breaker.is_call_allowed() {
            return Result.Err(Error.CircuitOpen);
        }
        let outcome = execute_with_retry_config(
            || post_event(ev),
            RetryConfig.default(),
        );
        if outcome.is_ok() { breaker.record_success(); }
        else               { breaker.record_failure(); }

        match outcome {
            Result.Ok(_)  => Logger.info(&f"sent {ev.id}"),
            Result.Err(_) => return Result.Err(Error.Exhausted),
        }
    }
    Result.Ok(())
}
```

Couche par couche :

1. **Prévenir** — `events: NonEmpty<Event>` élimine le cas limite du lot vide à la frontière de l'appel.
2. **Vérifier** — le budget de tentatives est porté par `RetryConfig`, de sorte que le compilateur sait que la branche n'est atteignable qu'une fois le budget épuisé.
3. **Gérer** — `Result` est propagé explicitement, sans raccourcis `?` qui masqueraient le signal d'ouverture du disjoncteur.
4. **Tolérer** — `CircuitBreaker` et `RetryConfig` se composent ; un superviseur au-dessus de cette fonction la redémarrerait en cas de panique.
5. **Confiner** — aucun `panic` nulle part ; l'appelant voit toujours un `Error` typé.

Consultez **[Livre de recettes → résilience](/fr/docs/cookbook/resilience)** pour le câblage de l'arbre de supervision autour de cette fonction.

## Voir aussi {#see-also}

- **[Fonctions](/fr/docs/language/functions)** — `throws`, `ensures`, `requires`.
- **[Stdlib → base](/fr/docs/stdlib/base)** — `Result`, `Maybe`, types d'erreurs.
- **[Vérification → contrats](/fr/docs/verification/contracts)** — comment les contrats transforment les erreurs en obligations à la compilation.
- **[Livre de recettes → résilience](/fr/docs/cookbook/resilience)** — nouvelles tentatives + disjoncteur + supervision dans un pipeline complet.
- **[Asynchrone et concurrence](/fr/docs/language/async-concurrency)** — comment la concurrence structurée et l'annulation interagissent avec le flot d'erreurs.
