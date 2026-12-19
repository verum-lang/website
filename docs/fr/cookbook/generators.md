---
title: "Générateurs (synchrones et asynchrones)"
description: "fn* et async fn* — séquences paresseuses avec yield, combinateurs, propagation d'erreurs et contre-pression."
locale: "fr"
canonicalId: "cookbook/generators"
canonicalSha256: "459156cf8046bff5"
slug: "/fr/docs/cookbook/generators"
---

# Générateurs {#generators}

Un générateur est une fonction qui produit une séquence **paresseusement**,
en se suspendant entre chaque valeur au lieu de tout calculer d'avance.
Verum propose deux variantes :

- `fn*` — générateur synchrone, renvoie `Iterator<T>`.
- `async fn*` — générateur asynchrone, renvoie `Stream<T>` (à consommer avec
  `for await`).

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
        (a, b) = (b, a + b);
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
fn* take_from(n: Int, iter: impl Iterator<Int>) -> Int {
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
    let file = AsyncFile.open(&path.to_text()).await?;
    let mut reader = BufReader.new(file);

    loop {
        // `next_line_async` renvoie `IoResult<Maybe<Text>>` — la fin de fichier est
        // `Maybe.None`, pas un compteur d'octets nul. Il n'existe pas de
        // `read_line_async`.
        match reader.next_line_async().await {
            Result.Ok(Maybe.None)       => return,                  // EOF
            Result.Ok(Maybe.Some(line)) => yield Result.Ok(line.trim_end().to_text()),
            Result.Err(e)               => yield Result.Err(e),
        }
    }
}
```

### Consommer avec `for await` {#consume-with-for-await}

```verum
async fn print_file(path: &Path) using [FileSystem, IO] {
    for await result in lines_from(path) {
        match result {
            Result.Ok(line) => print(line),
            Result.Err(e)   => { eprint(f"{e:?}"); break; }
        }
    }
}
```

`for await` est l'analogue asynchrone de `for`. Chaque itération attend
l'élément suivant avec `await`, afin que le consommateur et le producteur alternent de manière coopérative.

### Les flux se prêtent bien aux combinateurs {#streams-are-combinator-friendly}

Un `async fn*` renvoie `Stream<T>` ; le protocole `Stream` offre :

| adaptateur | adaptateur | adaptateur |
|---|---|---|
| `.map(\|x\| f(x))` | `.filter(\|x\| pred(x))` | `.take(n)` |
| `.skip(n)` | `.chunks(size)` | `.window(size)` |
| `.throttle(duration)` | `.timeout(duration)` | `.flatten()` |
| `.flat_map(\|x\| stream_expr)` | `.buffer(max_in_flight)` | `.buffer_unordered(max_in_flight)` |
| `.merge(other)` | `.zip(other)` | `.scan(init, \|acc, x\| update)` |
| `.fold_async(init, \|acc, x\| future)` |  |  |

Exemple : requêtes HTTP concurrentes avec parallélisme borné :

```verum
async fn fetch_all(urls: &List<Url>) -> List<Bytes>
    using [Http]
{
    stream.iter(urls.iter())
        .map(|u| Http.get(u.clone()))
        .buffer_unordered(16)                   // 16 en parallèle, ordre non défini
        .filter_map(|r| async { r.ok() })
        .map(|resp| resp.body().await.unwrap())
        .collect<List<_>>()
        .await
}
```

## Fermer un générateur {#closing-a-generator}

Les générateurs qui détiennent des descripteurs de fichiers / sockets / récepteurs de canaux
les libèrent dans leur implémentation de `Drop`. Un appel explicite à `close()` est rarement
nécessaire, mais il est disponible :

```verum
let mut gen = fibonacci();
print(f"{gen.next().unwrap()}");       // 0
print(f"{gen.next().unwrap()}");       // 1
gen.close();                             // libérer les ressources capturées
```

Laisser `gen` sortir de portée sans `close()` produit le même effet, sauf si vous
souhaitez un nettoyage déterministe à un instant précis.

## Propagation d'erreurs depuis les générateurs {#error-propagation-from-generators}

Un `async fn*` qui produit des `Result<T, E>` est courant. Un utilitaire :

```verum
async fn* try_lines(path: &Path) throws(IoError) -> Text
    using [FileSystem]
{
    let file = AsyncFile.open(&path.to_text()).await?;
    let mut reader = BufReader.new(file);
    loop {
        match reader.next_line_async().await? {
            Maybe.None       => return,                 // EOF
            Maybe.Some(line) => yield line.trim_end().to_text(),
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
    for &x in xs {
        if x == 0 { yield 0; return; }
        yield x;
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
