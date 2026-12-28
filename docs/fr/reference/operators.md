---
sidebar_position: 3
title: Opérateurs
description: Tableau complet des opérateurs — précédence, associativité et protocole de surcharge.
locale: "fr"
canonicalId: "reference/operators"
canonicalSha256: "aee6969a32f2a1a2"
slug: "/fr/docs/reference/operators"
---

# Opérateurs {#operators}

Tous les opérateurs de Verum, classés par catégorie, avec leur précédence, leur associativité et le protocole à implémenter pour en surcharger le comportement.

## Démarrage rapide {#quick-start}

Mettez en pratique la précédence arithmétique, les masques binaires, la
coalescence nulle (`??`) et les intervalles inclusifs (`..=`) dans un même
exemple exécutable :

```verum
fn main() {
    // Arithmetic, bitwise, range, pipe, and null-coalescing operators
    let sum = (3 + 4) * 6;
    assert_eq(sum, 42);
    assert_eq((0x0F & 0x33) | 0x40, 0x43);

    let fallback = Maybe.None ?? 99;
    let present = Maybe.Some(7) ?? 99;
    assert_eq(fallback, 99);
    assert_eq(present, 7);

    let mut total = 0;
    for i in 1..=5 {
        total += i;
    }
    assert_eq(total, 15);
    print(f"operators ok: sum={sum}, total={total}");
}
```

## Tableau de précédence {#precedence-table}

De la liaison la **plus forte** (évaluée en premier) à la **plus faible**.

| Préc. | Opérateurs                                                       | Associativité | Protocole de surcharge    |
|------:|------------------------------------------------------------------|---------------|---------------------------|
| 1     | `.field`, `.method()`, `?.`, `[idx]`, `()`, `?`, `.await`        | gauche        | `Index`, `IndexMut`       |
| 2     | `-x`, `!x`, `~x`, `&x`, `&mut x`, `&checked x`, `&checked mut x`, `&unsafe x`, `&unsafe mut x`, `*x` | préfixe | `Neg`, `Not`, `Deref` |
| 3     | `as` (transtypage)                                               | gauche        | — (transtypage vérifié par le compilateur) |
| 4     | `**` (exposant)                                                  | droite        | — (numérique intégré)     |
| 5     | `*`, `/`, `%`                                                    | gauche        | `Mul`, `Div`, `Rem`       |
| 6     | `+`, `-`                                                         | gauche        | `Add`, `Sub`              |
| 7     | `<<`, `>>`                                                       | gauche        | `Shl`, `Shr`              |
| 8     | `&` (ET bit à bit)                                               | gauche        | `BitAnd`                  |
| 9     | `^` (OU exclusif bit à bit)                                      | gauche        | `BitXor`                  |
| 10    | `\|` (OU bit à bit)                                              | gauche        | `BitOr`                   |
| 11    | `==`, `!=`, `<`, `<=`, `>`, `>=`, `in`, `is` / `is not`          | gauche        | `Eq` / `PartialEq`, `Ord` / `PartialOrd` |
| 12    | `&&` (ET logique)                                                | gauche        | court-circuit             |
| 13    | `\|\|` (OU logique)                                              | gauche        | court-circuit             |
| 14    | `..`, `..=` (intervalle)                                         | gauche        | —                         |
| 15    | `??` (coalescence nulle), `->` / `implies`, `=>`, `<->` (implication / biconditionnel) | droite | —               |
| 16    | `=`, `+=`, `-=`, `*=`, `/=`, `%=`, `&=`, `\|=`, `^=`, `<<=`, `>>=` | droite      | `AddAssign`, `SubAssign`, … |
| 17    | `\|>` (pipeline)                                                 | gauche        | —                         |

**Plus le numéro est bas, plus la liaison est forte.** `a + b * c` s’analyse comme
`a + (b * c)` car `*` (5) lie plus fortement que `+` (6).

**Les intervalles lient plus fortement que `??` et l’implication, tandis que `??` et les
opérateurs d’implication partagent le niveau 15** : `..` / `..=` est associatif à gauche
au niveau 14, et `??`, `->` / `implies`, `=>` et `<->` partagent tous le
niveau 15 associatif à droite (`a ?? b implies c` se regroupe en
`a ?? (b implies c)`, `a ?? b ?? c` se regroupe en `a ?? (b ?? c)` et
`P implies Q implies R` se regroupe en `P implies (Q implies R)`). Le mot
`iff` n’est accepté que comme relation d’étape dans les chaînes de preuve
`calc { ... }`, et non comme opérateur d’expression général.

**Les trois opérateurs bit à bit occupent trois niveaux distincts, et non un seul** — `&`
lie plus fortement que `^`, qui lie plus fortement que `|`, comme en C. Ainsi, `a | b & c` équivaut à
`a | (b & c)`, et `diff | a ^ b` accumule `a ^ b` dans `diff`
plutôt que d’appliquer un OU exclusif sur `diff | a`.

**La comparaison constitue un seul niveau associatif à gauche**, de sorte que `a == b < c`
se regroupe en `(a == b) < c`. Les comparaisons enchaînées sont analysées puis
rejetées par le vérificateur de types (un `Bool` comparé à un nombre) ; écrivez
plutôt `a < b && b < c`. `is` et `in` se situent également à ce niveau.

**L’affectation englobe tout le membre droit** : `x = a ?? b` équivaut à
`x = (a ?? b)`. Seul le pipeline `|>` (niveau 17) a une précédence plus faible, donc
`x = a |> f` se regroupe en `(x = a) |> f` — mettez des parenthèses si vous souhaitez passer la
valeur au pipeline : `x = (a |> f)`.

**Un opérateur préfixe lie plus fortement que `as`** : `-a as Int` équivaut à
`(-a) as Int`, et `-2 ** 2` équivaut à `(-2) ** 2`.

## Opérateurs surchargeables {#overloadable-operators}

Implémentez le protocole indiqué pour qu’un opérateur fonctionne sur votre type.

| Opérateur      | Protocole                | Signature de méthode                                  |
|----------------|--------------------------|-------------------------------------------------------|
| `a + b`        | `Add<Rhs = Self>`        | `fn add(self, rhs: Rhs) -> Self.Output`               |
| `a - b`        | `Sub`                    | `fn sub(self, rhs: Rhs) -> Self.Output`               |
| `a * b`        | `Mul`                    | `fn mul(self, rhs: Rhs) -> Self.Output`               |
| `a / b`        | `Div`                    | `fn div(self, rhs: Rhs) -> Self.Output`               |
| `a % b`        | `Rem`                    | `fn rem(self, rhs: Rhs) -> Self.Output`               |
| `-a`           | `Neg`                    | `fn neg(self) -> Self.Output`                         |
| `!a`, `~a`     | `Not`                    | `fn not(self) -> Self.Output`                         |
| `a & b`        | `BitAnd`                 | `fn bitand(self, rhs: Rhs) -> Self.Output`            |
| `a \| b`       | `BitOr`                  | `fn bitor(self, rhs: Rhs) -> Self.Output`             |
| `a ^ b`        | `BitXor`                 | `fn bitxor(self, rhs: Rhs) -> Self.Output`            |
| `a << b`       | `Shl`                    | `fn shl(self, rhs: Rhs) -> Self.Output`               |
| `a >> b`       | `Shr`                    | `fn shr(self, rhs: Rhs) -> Self.Output`               |
| `a += b`       | `AddAssign`              | `fn add_assign(&mut self, rhs: Rhs)`                  |
| `a -= b`       | `SubAssign`              | `fn sub_assign(&mut self, rhs: Rhs)`                  |
| (de même pour `*=`, `/=`, `%=`, `&=`, `\|=`, `^=`, `<<=`, `>>=`) |  |  |
| `a == b`       | `Eq`, `PartialEq`        | `fn eq(&self, other: &Self) -> Bool`                  |
| `a < b`        | `Ord`, `PartialOrd`      | `fn cmp(&self, other: &Self) -> Ordering` / `fn partial_cmp(&self, other: &Self) -> Maybe<Ordering>` |
| `a[i]`         | `Index<Idx>`             | `fn index(&self, i: Idx) -> &Self.Output`             |
| `a[i] = v`     | `IndexMut<Idx>`          | `fn index_mut(&mut self, i: Idx) -> &mut Self.Output` |
| `*a`           | `Deref<Target = T>`      | `fn deref(&self) -> &Self.Target`                     |

Pour `T: Neg<Output = Int>`, `-value` renvoie un `Int` même lorsque `value`
est un enregistrement de type `T`. Une contrainte `Neg` héritée fournit le même type de
résultat. Un autre protocole sur `T` peut déclarer son propre `Output`.

Les opérateurs binaires nominaux importés (`==`, `!=`, `<`, `<=`, `>`, `>=`, `-`
et `Ord.cmp` — y compris les constructeurs de types sommes nus et appliqués tels
que `Device.CPU == Device.CPU`, `GPUBackend.Metal` et les enveloppes génériques de
variantes) se résolvent via le propriétaire nominal déclarant canonique de
l’opérande aussi bien au Niveau 0 qu’en AOT de Niveau 1. Un type portant le même
nom dans un autre module ne peut pas détourner l’implémentation d’opérateur d’un
module frère.

## Contraintes sur les appelables {#closure-protocols}

Verum ne définit **pas** de protocoles de style Rust `Fn` / `FnMut` / `FnOnce`.
À la place, les fonctions d’ordre supérieur contraignent directement les appelables avec
la syntaxe de type de fonction :

```verum
fn apply<A, B>(f: fn(A) -> B, x: A) -> B {
    f(x)
}

fn run_with_log<T>(f: fn() -> T using [Logger]) -> T using [Logger] {
    f()
}
```

Les types de fonction se composent également avec `async fn(...) -> ...`, les clauses
de contexte `using [...]` et les lieurs polymorphes de rang 2 (`fn<R>(...) -> ...`).

## Opérateurs non surchargeables {#non-overloadable-operators}

Ces opérateurs ont une sémantique fixe :

| Opérateur | Signification                                                     |
|-----------|-------------------------------------------------------------------|
| `&&`      | ET logique, en court-circuit (le côté droit est ignoré si le gauche est faux). |
| `\|\|`    | OU logique, en court-circuit.                                     |
| `**`      | Exponentiation (opération numérique intégrée ; associative à droite). |
| `=`       | Affectation.                                                      |
| `..`      | Intervalle semi-ouvert (borne supérieure exclue).                 |
| `..=`     | Intervalle fermé (borne supérieure incluse).                      |
| `?`       | Propagation de `Result.Err` / `Maybe.None`.                       |
| `.await`  | Suspension d’un futur.                                            |
| `is`      | Test de motif (`value is Pattern`, `x is Type`).                  |
| `as`      | Conversion de type (`x as Int`, `&x as *mut T`).                  |
| `\|>`     | Pipeline — `a \|> f(args)` se désucrit en `f(a, args)`.           |
| `??`      | Coalescence nulle — `a ?? b` = `a.unwrap_or(b)`.                  |
| `.`       | Accès à un champ ou une méthode.                                  |
| `?.`      | Chaînage optionnel — `a?.b` = `a.and_then(\|x\| x.b)`.            |
| `..`      | Reste / mise à jour d’enregistrement (dans les motifs et expressions d’enregistrement). |
| `@`       | Liaison d’alias de motif ; `x @ Pattern` lie `x` *et* teste le motif. |
| `->`      | Flèche de type de fonction / type de retour.                      |
| `=>`      | Flèche de branche de `match` / fermeture / lambda.                |

## Opérateurs d’intervalle {#range-operators}

Les deux opérateurs bornés construisent un `core.base.iterator.Range<T>`. La valeur
enregistre si l’itération inclut la borne supérieure. Une fonction acceptant
`Range<Int>` peut recevoir l’une ou l’autre syntaxe.

| Expression | Valeurs produites |
|------------|-------------------|
| `1..4`     | 1, 2, 3           |
| `1..=4`    | 1, 2, 3, 4        |
| `2..2`     | Vide              |

Dans un index de tranche, vous pouvez omettre l’une ou l’autre borne. Par exemple, `&bytes[1..]`
emprunte le suffixe à partir du décalage 1 et `&bytes[0..=1]` emprunte les deux
premiers octets. L’itération sur un intervalle nécessite une implémentation d’itérateur pour
son type d’élément.

## Opérateurs de référence unaires {#unary-reference-operators}

```verum
&x              // niveau 0 géré (objectif CBGR < 15 ns)
&checked x      // niveau 1 prouvé par le compilateur (0 ns)
&unsafe x       // niveau 2 prouvé par le programmeur (0 ns), nécessite un bloc `unsafe`
&mut x          // référence mutable
&checked mut x
&unsafe mut x
*x              // déréférencement — sûr pour &T/&checked T ; non sûr pour &unsafe T et les pointeurs bruts
```

Voir [language/references](/fr/docs/language/references).

## Affectation composée {#compound-assignment}

`a += b` est un sucre syntaxique pour `a = a + b`, mais le compilateur appelle le
protocole `AddAssign` lorsqu’il est implémenté, évitant ainsi une copie temporaire :

```verum
let mut total = 10;
total += 4;                     // se désucrit en total.add_assign(4)

let mut label = "hello";
label += " world";              // Text implémente AddAssign<Text>
```

Chaque opérateur arithmétique ou bit à bit binaire possède un équivalent `*Assign`.

## L’opérateur `is` {#the-is-operator}

```verum
if value is Maybe.Some(x)    { ... }                 // test de motif, lie x
while result is Pending()    { poll(); }             // condition de boucle
if x is not None             { use(x); }             // négation
```

`is` a la même précédence que `==`/`<`/`>` (niveau 11). Il s’agit d’un
**test** de motif ; les liaisons introduites par le motif ont une portée extérieure à
l’expression de test là où elles sont accessibles.

:::note{title="is n’accepte pas de garde, et le test de type est un motif"}

**Une garde après le motif provoque une erreur d’analyse syntaxique.** Il n’existe pas de `is P if cond` ;
un test de motif avec garde doit s’écrire comme un `match` muni d’une branche avec garde.

    if v is Some2(n) if n > 0 { ... }
    error<E018>: Parse error: unexpected keyword `if`, expected `{`

**Le test de type est un MOTIF, et non une expression.** `let flag = value is Int;`
est refusé — « Pattern 'Int' is not a defined constant » — car la grammaire
place `x is Type` parmi les motifs. En position de motif, cela fonctionne :

    let v: Int = 7;
    match v { x is Int => "Int", _ => "other" }     // "Int"

Le test de type compare le type à l’exécution de la valeur avec le type déclaré.
Il ne compare pas un indice de chaîne de nom de type avec une étiquette de variante.

Voir [language/patterns](/fr/docs/language/patterns) et
[language/active-patterns](/fr/docs/language/active-patterns).

:::

## L’opérateur `as` {#the-as-operator}

`as` effectue une **conversion vérifiée par le compilateur** entre types
primitifs, numériques, caractères, booléens, pointeurs, références et
objets de protocole compatibles :

```verum
let n: Int = 3.7 as Int;        // tronque vers zéro à 3 (avec avertissement de troncature)
let code: Int = 'A' as Int;     // valeur scalaire Unicode (65)
let p: &unsafe Byte = slice.as_ptr();
let b: Byte = n as Byte;
```

`as` ne délègue **pas** aux protocoles `From` / `Into` et ne peut pas
analyser de `Text` (écrire `"42" as Int` est une erreur de type). Pour analyser
du texte, utilisez `Text.parse_int()` ou `FromStr.from_str` (par exemple
`"42".parse_int()` ou `Int.from_str(&"42")`). Pour les conversions de types
définis par l’utilisateur, appelez `From.from(...)`, `.into()`,
`TryFrom.try_from(...)` ou `.try_into()`.

## Pipeline `|>` et pipeline de méthode `|> .method()` {#pipe-and-method-pipe-method}

```verum
let sum =
    list
    |> .filter(|x| x > 0)
    |> .map(|x| x * 2)
    |> .sum();

// équivalent à :
let sum = list.filter(|x| x > 0).map(|x| x * 2).sum();
```

Pour les fonctions ordinaires :

```verum
value |> transform(extra_arg)
// se désucrit en :
transform(value, extra_arg)
```

La forme en pipeline de méthode (`|> .method(args)`) est un sucre syntaxique au niveau de la grammaire
pour les pipelines chaînables ; voir
[language/syntax](/fr/docs/language/syntax).

## Chaînage optionnel `?.` {#optional-chaining}

*Équivalent à :*

| | |
|---|---|
| `user?.address?.city?.name` | renvoie `Maybe.None` si une étape vaut None |
| `user.and_then(\|u\| u.address)` |  |
| `.and_then(\|a\| a.city)` |  |
| `.and_then(\|c\| c.name)` |  |

Chaque `?.method()` court-circuite sur `Maybe.None` ; le type de résultat est
`Maybe<Final>`.

## Coalescence nulle `??` {#null-coalesce}

```verum
let name = preferred ?? default ?? "anonymous";
// preferred et default sont de type Maybe<Text> ; "anonymous" est la valeur de repli finale
```

`a ?? b` renvoie `a.unwrap()` si `a.is_some()`, sinon `b`. L’enchaînement est
associatif à droite (`a ?? b ?? c` se regroupe en `a ?? (b ?? c)`).

## Propagation d’erreur `?` {#error-propagation}

```verum
fn load() -> Result<Config, Error> {
    let text = read_file(path)?;                     // propage IoError → Error
    let cfg  = parse(&text)?;                        // propage ParseError → Error
    Result.Ok(cfg)
}
```

`?` est postfixe. Sur `Result.Ok(v)`, il s’évalue en `v` ; sur
`Result.Err(e)`, il effectue un retour anticipé avec `Result.Err(From.from(e))`,
ce qui convertit le type d’erreur interne via `From`.

Fonctionne également sur `Maybe` :

```verum
fn first(xs: &List<Int>) -> Maybe<Int> {
    let head = xs.first()?;                          // None se propage
    Maybe.Some(*head * 2)
}
```

## Exemples de précédence {#precedence-examples}

```verum
a + b * c == b * c + a          // s’analyse comme :  ((a + (b * c)) == ((b * c) + a))
let v = x ?? y |> .foo();       // s’analyse comme :  let v = (x ?? y) |> .foo();
a && b || c                     // s’analyse comme :  ((a && b) || c)
match x is Some(v) && v > 0 { ... }   // s’analyse comme : match (x is Some(v) && v > 0)
-x.y                             // s’analyse comme :  -(x.y)
```

Pour du code d’apparence ambiguë, ajoutez des parenthèses.

## Voir aussi {#see-also}

- **[Syntaxe](/fr/docs/language/syntax)** — comment les opérateurs s’intègrent dans la
  grammaire.
- **[Protocoles](/fr/docs/language/protocols)** — `Add`, `Ord`,
  `Display`, …
- **[Motifs](/fr/docs/language/patterns)** — le test de motif `is`.
- **[Gestion des erreurs](/fr/docs/language/error-handling)** — `?` en
  contexte.
- **[Références](/fr/docs/language/references)** — `&T` / `&checked T`
  / `&unsafe T`.
