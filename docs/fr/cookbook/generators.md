---
title: "Générateurs (synchrones et asynchrones)"
description: "fn* et async fn* — séquences paresseuses avec yield, combinateurs, propagation d'erreurs et contre-pression."
locale: "fr"
canonicalId: "cookbook/generators"
canonicalSha256: "34add1fc59528001"
slug: "/fr/docs/cookbook/generators"
---

# Générateurs {#generators}

Un générateur est une fonction qui produit une séquence **paresseusement**,
en se suspendant entre chaque valeur au lieu de tout calculer d'avance.
Verum propose deux variantes :

- `fn*` — générateur synchrone, produit un itérateur (`Iterator<Item = T>`).
- `async fn*` — générateur asynchrone, produit un itérateur asynchrone (`AsyncIterator<Item = T>`, à consommer avec `for await`). L'équivalent de plus bas niveau fondé sur le sondage dans la bibliothèque standard est `Stream<Item = T>` (`core.async.stream`), dont le protocole `StreamExt` fournit les combinateurs de flux.

L'interpréteur de bytecode peut rejeter la première reprise d'un générateur `fn*` lorsqu'il
possède un paramètre par valeur, avant son premier `yield`. La bibliothèque standard fournit
également des itérateurs et des flux basés sur des callbacks capables de céder des valeurs (`yield`), de signaler
du travail en attente et de libérer leur état à la terminaison. [Constructeurs de générateurs
de la bibliothèque standard](/fr/docs/stdlib/async#generators).

Pour l'équivalent coinductif (orienté observation), voir
[language/copatterns](/fr/docs/language/copatterns). Les générateurs sont
impératifs — vous les pilotez avec `yield` ; les fonctions `cofix` sont
observationnelles — les consommateurs les pilotent en demandant `.head` / `.tail`.

## Générateur synchrone — `fn*` {#sync-generator-fn}

```verum
fn* fibonacci() -> Int {
    let (mut a, mut b) = (0, 1);
    loop {
        yield a;
        let next = a + b;
        a = b;
        b = next;
    }
}

for n in fibonacci().take(10) {
    print(f"{n} ");
}
// 0 1 1 2 3 5 8 13 21 34
```

`fn* name() -> T` déclare un générateur. `yield value` produit l'élément
suivant et suspend l'exécution ; celle-ci reprend au prochain appel à
`.next()` sur l'itérateur.

### Avec état {#with-state}

```verum
fn* parser_tokens(src: &Text) -> Token {
    let mut i = 0;
    while i < src.len() {
        let tok = lex_one_token(src, &mut i);
        yield tok;
    }
}
```

En interne, le compilateur transforme le générateur en une **machine à
états** — chaque `yield` est un point de suspension. Les variables
locales du générateur deviennent des champs de cet état.

### Paramétré {#parameterised}

```verum
fn* take_from<I: Iterator<Item = Int>>(n: Int, iter: I) -> Int {
    let mut i = 0;
    for x in iter {
        if i >= n { return; }
        yield x;
        i += 1;
    }
}
```

Les générateurs peuvent accepter des arguments et interagir avec d'autres itérateurs.

## Consommer des générateurs synchrones {#consuming-sync-generators}

Parcourez-en un avec `for`, ou tirez les valeurs avec `next()` jusqu'à épuisement :

```verum
fn* three() -> Int { yield 1; yield 2; yield 3; }

for n in three() {
    print(f"{n} ");            // 1 2 3
}

let mut g = three();
while let Maybe.Some(n) = g.next() {
    print(f"{n} ");            // 1 2 3
}
```

Les générateurs sont des itérateurs, donc la chaîne d'adaptateurs s'applique également —
ici sur une expression génératrice, matérialisée avec `collect` :

```verum
let ten: List<Int> = gen{ x * 2 for x in 0..1_000_000 }
    .take(10)
    .collect();
// [0, 2, 4, 6, 8, 10, 12, 14, 16, 18]
```

Bornez une séquence infinie dès la source — une boucle `while` avec une condition
de sortie dans le corps du générateur, ou un intervalle borné dans un `gen{…}` —
plutôt que de compter sur un adaptateur en aval pour l'arrêter.

Tout le protocole `Iterator` s'applique — `.map`, `.filter`,
`.flat_map`, `.zip`, `.chain`, `.cycle`, `.step_by`, …. Voir
[`stdlib/base`](/fr/docs/stdlib/base).

## Générateur asynchrone — `async fn*` {#async-generator-async-fn}

Pour les séquences impliquant des suspensions (réseau, fichiers, flux) :

```verum
async fn* lines_from(path: &Path) -> Result<Text, IoError>
    using [FileSystem]
{
    // `AsyncFile.open` prend le chemin sous forme de `&Text`, pas `&Path`.
    // `BufReader<R: Read>` enveloppe le `File` sous-jacent via `into_inner()`.
    let file = match AsyncFile.open(&path.to_text()).await {
        Result.Ok(f)  => f,
        Result.Err(e) => {
            yield Result.Err(e);
            return;
        }
    };
    let mut reader = BufReader.new(file.into_inner());

    loop {
        // `next_line_async` renvoie `IoResult<Maybe<Text>>` — la fin de fichier est
        // `Maybe.None`, pas un compteur d'octets nul. Il n'existe pas de
        // `read_line_async`.
        match reader.next_line_async().await {
            Result.Ok(Maybe.None)       => return,                  // EOF
            Result.Ok(Maybe.Some(line)) => yield Result.Ok(line.trim_end()),
            Result.Err(e)               => yield Result.Err(e),
        }
    }
}
```

### Consommer avec `for await` {#consume-with-for-await}

```verum
async fn print_file(path: &Path) using [FileSystem] {
    for await result in lines_from(path) {
        match result {
            Result.Ok(line) => print(line),
            Result.Err(e)   => { eprint(&f"{e:?}"); break; }
        }
    }
}
```

`for await` est l'analogue asynchrone de `for`. Chaque itération attend
l'élément suivant avec `await`, afin que le consommateur et le producteur alternent de manière coopérative.

### Les flux se prêtent bien aux combinateurs {#streams-are-combinator-friendly}

`core.async.stream.StreamExt` étend `Stream` avec des combinateurs et des collecteurs :

| adaptateur | adaptateur | adaptateur |
|---|---|---|
| `.map(\|x\| f(x))` | `.then(\|x\| future)` | `.filter(\|x\| pred(x))` |
| `.filter_map(\|x\| maybe)` | `.take(n)` | `.skip(n)` |
| `.chunks(size)` | `.window(duration)` | `.throttle(count, per)` |
| `.debounce(duration)` | `.sample(interval)` | `.buffered(capacity)` |
| `.flatten()` | `.flat_map(\|x\| stream_expr)` | `.chain(other)` |
| `.merge(other)` | `.zip(other)` | `.scan(init, \|state, x\| update)` |
| `.fold(init, \|acc, x\| next)` | `.for_each_concurrent(limit, \|x\| future)` | `.collect()` |

Exemple : récupération d'une liste d'URLs via un pipeline `Stream` avec `Http1Client` :

```verum
mount core.async.stream.{iter, StreamExt};
mount core.net.http1_client.Http1Client;

async fn fetch_all(client: &Http1Client, urls: List<Text>) -> List<List<Byte>> {
    iter(urls.into_iter())
        .then(|url| client.get(url))
        .filter_map(|res| res.ok())
        .map(|resp| resp.into_body())
        .collect<List<List<Byte>>>()
        .await
}
```

Utilisez `.for_each_concurrent(Maybe.Some(16), |url| ...)` lorsque vous avez besoin
d'un parallélisme borné entre futures en cours au lieu de `.then(...)` séquentiel.

## Fermer un générateur {#closing-a-generator}

Les générateurs du langage (`fn*`) libèrent les ressources capturées à leur
destruction et ne définissent pas de méthode `.close()`. Les types générateurs de
la bibliothèque standard dans `core.async.generator` (`Generator`, `AsyncGenerator`,
`FnGenerator`, `UnfoldGenerator`, `RangeGenerator`, `RepeatGenerator`,
`SuccessorGenerator`) fournissent des méthodes explicites `close()` et `has_next()`
pour un nettoyage anticipé déterministe :

```verum
mount core.async.generator.generator_range;

let mut g = generator_range(0, 100);
print(f"{g.next().unwrap()}");         // 0
print(f"{g.next().unwrap()}");         // 1
g.close();                             // libérer l'état et marquer comme épuisé
assert(!g.has_next());
```

Après `close()`, les appels suivants à `.next()` renvoient `Maybe.None`.

## Propagation d'erreurs depuis les générateurs {#error-propagation-from-generators}

Un `async fn*` qui produit des `Result<T, E>` est courant. Un utilitaire :

```verum
async fn* try_lines(path: &Path) throws(IoError) -> Text
    using [FileSystem]
{
    let file = match AsyncFile.open(&path.to_text()).await {
        Result.Ok(f)  => f,
        Result.Err(e) => {
            yield Result.Err(e);
            return;
        }
    };
    let mut reader = BufReader.new(file.into_inner());
    loop {
        match reader.next_line_async().await? {
            Maybe.None       => return,                 // EOF
            Maybe.Some(line) => yield line.trim_end(),
        }
    }
}
```

Avec `throws(E)` sur un `async fn*`, le générateur produit des valeurs `T` ;
en cas d'erreur, la propagation court-circuite la boucle `for await` :

```verum
for await line in try_lines(path) {
    process(line);
}
// Si le générateur a levé une erreur, `for await` renvoie l'erreur.
```

Équivalent à un générateur qui produit `Result<T, E>`, mais plus
ergonomique.

## Contre-pression {#backpressure}

Les générateurs asynchrones se suspendent aux points `.await`. Un consommateur qui tire
lentement ralentit un producteur rapide — **contre-pression
intégrée**. Aucun canal n'est nécessaire.

```verum
async fn* source() -> Int { loop { yield fetch().await; } }

async fn consumer() {
    for await n in source() {
        slow_process(n).await;                  // la source nous attend
    }
}
```

## Expression génératrice — `gen { ... for ... in ... }` {#generator-expression-gen-for-in}

Pour les séquences paresseuses ponctuelles, utilisez la forme d'expression génératrice —
pas besoin de définir une fonction :

```verum
let nums = gen{ x * 2 for x in 0..1_000_000 };
let first_ten: List<Int> = nums.take(10).collect();
// [0, 2, 4, 6, 8, 10, 12, 14, 16, 18]
```

Voir [language/comprehensions](/fr/docs/language/comprehensions) — `gen`
est l'une des cinq formes de compréhension.

## Pièges {#gotchas}

### `yield` en dehors d'un corps `fn*` {#yield-outside-a-fn-body}

```verum
fn main() {
    yield 42;     // ERREUR DE COMPILATION : yield n'est valide que dans fn* / async fn*
}
```

### `return value;` dans un générateur {#return-value-in-a-generator}

Les générateurs ne peuvent pas faire `return` avec une valeur — seulement un `return` nu pour terminer la
séquence. Si vous avez besoin d'une valeur finale, produisez-la avec `yield` puis faites `return`.

```verum
fn* until_zero(xs: &List<Int>) -> Int {
    for x in xs.iter() {
        if *x == 0 { yield 0; return; }
        yield *x;
    }
}
```

### Générateurs infinis avec `.collect()` {#infinite-generators-on-a-collect}

`fibonacci().collect<List<Int>>()` tourne indéfiniment. Ajoutez un `.take(n)`
avant `.collect()` si vous voulez un préfixe fini.

### Annulation uniquement aux points `.await` {#cancellation-only-at-await-points}

Les générateurs asynchrones ne prennent en compte l'annulation qu'entre les `.await`. Un long
bloc synchrone à l'intérieur d'un `async fn*` retarde l'annulation.
Insérez `yield_now().await` pour ajouter des points de contrôle d'annulation.

## Compilation vs exécution — les générateurs sont du VBC {#compile-time-vs-runtime-generators-are-vbc}

Les générateurs sont compilés en une machine à états en VBC (Verum Bytecode). Les variables
locales capturées par le générateur deviennent des champs ; `yield` devient un retour-avec-reprise.
Le code obtenu est rapide — le surcoût est sensiblement le même que celui d'un
enregistrement itérateur écrit à la main.

## Voir aussi {#see-also}

- **[language/async-concurrency](/fr/docs/language/async-concurrency#generators-fn-and-async-fn)** —
  la grammaire.
- **[language/comprehensions](/fr/docs/language/comprehensions)** —
  les expressions `gen{ ... }`.
- **[language/copatterns](/fr/docs/language/copatterns)** — `cofix` comme
  dual observationnel.
- **[`stdlib/base`](/fr/docs/stdlib/base)** — `Iterator`.
- **[`stdlib/async`](/fr/docs/stdlib/async)** — `Stream`.
