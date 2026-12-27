---
sidebar_position: 35
title: Marqueurs de coercition
description: Comment un type opte pour les coercitions inter-types du compilateur — et pourquoi les conteneurs ne doivent jamais y souscrire.
locale: "fr"
canonicalId: "language/coercion-markers"
canonicalSha256: "4f5395a365b236d0"
slug: "/fr/docs/language/coercion-markers"
---

# Marqueurs de coercition {#coercion-markers}

L’unificateur de Verum ne **devine pas** lesquels de vos types peuvent se substituer à
un autre. Un type y souscrit, explicitement, en implémentant un protocole marqueur issu de
`core/base/coercion.vr`. Les marqueurs sont des protocoles vides — aucune méthode, aucun
coût à l’exécution — afin que la surface de coercition soit une **déclaration lisible**,
et non une table enfouie dans le compilateur.

```verum
mount core.base.coercion.{IntCoercible};

type Fd is (Int);

implement IntCoercible for Fd {}   // Fd peut désormais se substituer à Int

fn takes_int(n: Int) -> Int { n + 1 }

takes_int(Fd(7))   // 8
```

Les marqueurs fonctionnent pour vos propres types, pas uniquement pour ceux de la bibliothèque standard.

## Démarrage rapide {#quick-start}

Faites souscrire explicitement un nouveau type personnalisé (`CustomFd`) à la
coercition vers les entiers avec `implement IntCoercible for CustomFd {}` :

```verum
mount core.base.coercion.{IntCoercible};

type CustomFd is (Int);

implement IntCoercible for CustomFd {}

fn next_fd(n: Int) -> Int {
    n + 1
}

fn main() {
    let fd = CustomFd(7);
    assert_eq(next_fd(fd), 8);
    print(f"coercion-markers ok: next={next_fd(fd)}");
}
```

## Les marqueurs {#the-markers}

| Marqueur | Ce que son implémentation apporte | L’implémenter pour |
|----------|-----------------------------------|--------------------|
| `IntCoercible` | Le type s’unifie avec `Int` dans les deux sens. | Un nouveau type dont la représentation à l’exécution **est** un entier : `FileDesc`, `Port`, `Duration` (nanosecondes), `MachPort`, `VmAddress`. |
| `SizedNumeric` | Les types numériques dimensionnés opèrent une coercition mutuelle (`USize` ↔ `UInt64`, `Int32` ↔ `Int64`, `Duration` ↔ `Int64`). | Enveloppes scalaires numériques dimensionnées telles que `Duration` et `Instant`. Rarement nécessaire dans le code utilisateur. |
| `TensorLike` | `Float ↔ Tensor<Float>` en arithmétique, afin que `tensor + 1.0` ne nécessite pas de relèvement. | Valeurs en forme de tenseur : `DynTensor`, `Vector`. |
| `RangeLike` | Le type s’unifie avec un tuple `(start, end)`, afin que la notation de tranche se compose. | Types présentant une forme d’intervalle : `Range`, `RangeInclusive`. |
| `ArrayCoercible` | Les littéraux de tableau (`[1, 2, 3]`) s’unifient avec le type sur les sites d’utilisation. | Conteneurs de séquences : `List`, `Deque`. |
| `BytewiseFfi` | Le type s’unifie avec `[Byte]` / `[UInt8]` pour la FFI. | Types dont la disposition en mémoire **est** un miroir d’octets d’une structure C compactée : `Sockaddr`, `SockaddrIn`. Jamais une enveloppe de plus haut niveau comme `SocketStream`. |

`ArrayCoercible` établit la compatibilité de types. L’implémenter ne fournit
pas de conversion à l’exécution pour un conteneur ni ne modifie le stockage d’une valeur
existante. La [conversion de retour de tableau en liste](./types.md#returning-an-array-as-a-list)
prise en charge alloue et copie à la frontière de retour d’une fonction ou d’une fermeture. D’autres sites
d’utilisation nécessitent leur propre prise en charge de conversion.

`Indexable` réside également dans `core/base/coercion.vr`, mais il s’agit d’un **marqueur
déclaratif uniquement** — l’unificateur ne le lit pas, et son implémentation ne déclenche
aucun comportement de coercition du compilateur. L’indexation (`xs[i]`) fonctionne sans lui.

## Quand ne pas implémenter de marqueur {#when-not-to-implement}

| Scénario | Action recommandée | Pourquoi |
|---|---|---|
| Enveloppe métier devant empêcher tout mélange accidentel (`UserId` vs `OrderId`) | Ne **pas** implémenter `IntCoercible` | Préserve la distinction au niveau des types au lieu de se confondre avec `Int` |
| Poignée réseau ou d’E/S de haut niveau (`TcpStream`, `File`) | Ne **pas** implémenter `BytewiseFfi` | Seuls des miroirs d’octets plats de structures C compactées peuvent s’unifier avec `[Byte]` |
| Conteneur générique nécessitant une conversion à l’exécution | Implémenter `From` / `Into` au lieu de `ArrayCoercible` | Les marqueurs guident l’unification ; ils ne synthétisent pas de logique de conversion à l’exécution |

## La règle essentielle {#the-rule-that-matters}

> N’implémentez un marqueur que pour un type qui **est** la chose avec laquelle il opère une coercition.

`IntCoercible` signifie « une valeur de ce type peut être utilisée là où un `Int` est
déclaré, et réciproquement ». C’est vrai d’un descripteur de fichier. Ce n’est pas vrai
d’un `Maybe`, d’une `List` ou d’un intervalle — ceux-là *contiennent* des éléments, ils ne sont pas
des entiers.

La distinction n’est pas stylistique. Un marqueur sur un conteneur désactive la vérification
de types pour chaque valeur de ce type, et la défaillance est silencieuse :

```verum
// Si Maybe<T> était IntCoercible :
let m: Maybe<Int> = xs.first();
let z: Int = m;        // accepté — rien ne convertit quoi que ce soit
print(z + 1);          // affiche un grand nombre différent à chaque exécution
```

`z` contient la représentation brute de `Maybe`, et `z + 1` ajoute un à un
pointeur. Aucune panique, aucun avertissement, code de sortie 0. Un test qui *exécute* ce code
réussit ; seul un test qui vérifie la sortie le détecte.

Le même schéma s’applique à `let y: Int = xs;` pour une liste, et à un
argument de constructeur : `Maybe.Some(xs.first())` construit `Maybe<Maybe<Int>>`
là où `Maybe<Int>` est promis.

Tous trois sont rejetés par le vérificateur de types :

```
error<E400>: Type mismatch: expected 'Int', found 'List<Int>'
error<E400>: Type mismatch: expected 'Int', found 'None(Unit) | Some(Int)'
error<E400>: Type mismatch: expected 'Int', found 'Maybe<Int>'
```

## L’indexation n’a pas besoin de coercition {#indexing-does-not-need-a-coercion}

Une erreur fréquente consiste à raisonner ainsi : « `xs[i]` renvoie un entier dimensionné, donc le
conteneur doit opérer une coercition avec `Int` ». Cela ne suit pas. Une expression d’index
produit l’**élément**, et l’élargissement élément-vers-`Int` — `slice[i] + 1`
lorsque l’élément est un `USize` — est précisément ce que `IntCoercible` et `SizedNumeric`
couvrent déjà sur le type d’élément. Le conteneur n’entre jamais dans la
comparaison :

```verum
let mut xs: List<Int> = List.new();
xs.push(10); xs.push(20); xs.push(30);

let e: Int = xs[1];      // élément, aucune coercition de conteneur en jeu
let n: Int = xs.len();
for i in 0..3 { ... }    // idem pour les intervalles
```

## Liste de contrôle des marqueurs {#marker-checklist}

Avant d’ajouter `implement <Marker> for MyType {}`, répondez à ces questions :

1. **La représentation à l’exécution est-elle la même chose ?** Un nouveau type sur `Int`
   est éligible à `IntCoercible` ; un enregistrement contenant un `Int` parmi d’autres
   champs ne l’est pas.
2. **Le site d’utilisation nécessite-t-il une conversion à l’exécution ?** Un marqueur seul n’en
   fournit pas. Vérifiez si le compilateur ou une méthode concrète assure la
   conversion requise à ce site d’utilisation ; la compatibilité de types ne suffit pas.
3. **Une méthode est-elle plus claire ?** `fd.as_int()` coûte un appel et ne peut pas être
   appliquée par accident. Préférez-la lorsque la coercition relève de la commodité plutôt
   que de l’identité.

## Voir aussi {#see-also}

- [Types](./types.md) — formes de déclaration, nouveaux types, alias
- [Génériques](./generics.md) — comment les paramètres de type s’unifient
- [FFI](./ffi.md) — `BytewiseFfi` et la frontière des tampons d’octets
