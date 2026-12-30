---
sidebar_position: 3
title: text
description: "Text, Char, chaînes de formatage, regex, littéraux étiquetés, pliage de casse, TextBuilder et représentations textuelles numériques."
status: partial
status_detail: "Les API de texte et de caractères disposent d’une couverture partielle dans l’interpréteur et en natif. Les contrôles de modules couverts incluent le texte principal, les caractères, le pliage de casse, le constructeur (builder), le formatage, les expressions régulières, les littéraux étiquetés, les octets, la copie sur écriture et le stockage. Le formatage numérique et les cas de régression en processus partagé conservent des limitations."
status_defects:
  - area: "texte"
    summary: "Deux blocages subsistent et tous deux n’apparaissent que lorsque plusieurs tests partagent un même processus : le tri via une comparaison renvoyant Less, et un repli (fold) construisant une chaîne formatée. Aucun des deux ne se reproduit dans un programme isolé."
  - area: "caractères"
    summary: "Deux sondes sont conservées pour une comparaison ASCII insensible à la casse et pour une classification de catégorie générale."
  - area: "numérique"
    summary: "decimal est le module le plus fragile de l’arborescence — la négation sur un récepteur entier ne se dispatche pas, et les échecs en aval en découlent. bigint est complet."
locale: "fr"
canonicalId: "stdlib/text"
canonicalSha256: "bfc921436386c28b"
slug: "/fr/docs/stdlib/text"
---

# `core.text` — Texte UTF-8, Char, formatage, regex {#core-text-utf-8-text-char-formatting-regex}

> **Légende des statuts.** Voir [le système de badges de statut de la bibliothèque standard](/fr/docs/stdlib/overview#stdlib-status-badge-system).
>
> Le récepteur `Text` est le type le plus utilisé de la bibliothèque standard après `Int`,
> si bien que tout défaut dans `Text` se propage largement. La suite de conformité dans
> `core-tests/text/` épingle chaque comportement de l’API publique avec `@test`, chaque
> loi algébrique avec `@property`/des balayages exhaustifs, chaque intégration
> transversale de la bibliothèque standard avec `@test`, et chaque défaut actif avec
> un test de régression annoté `@ignore`. Lorsqu’un défaut est corrigé, le retrait de `@ignore`
> doit immédiatement faire passer le test au vert.

`Text` est le type chaîne UTF-8 de Verum : mutable sur place via `&mut`, avec
stockage de petites chaînes en ligne pour les valeurs courtes. Ses champs source sont
`{ptr: &unsafe Byte, len: Int, cap: Int}`. L’environnement d’exécution suit également la
propriété du stockage ; la capacité seule n’identifie pas l’allocateur et ne permet pas
de libérer le tampon. Ces champs ne définissent pas une ABI externe portable.

- **Placement en anneaux (`core/rings.toml`) :** `text.text`, `text.char` et `text.binary64` (analyse décimale vers binary64 IEEE 754) résident dans l'**Anneau 0 (`primitive`)**, et `Text` est réexporté automatiquement par `core.prelude`. Le chapeau `core.text` ainsi que `format`, `regex`, `builder`, `case_fold`, `tagged_literals` et `numeric` résident dans l'**Anneau 2 (`data`)**.
- **Chemin de montage :** `Text` est disponible sans montage ; montez les utilitaires supplémentaires depuis `core.text.{...}`, `core.text.prelude.*` ou des sous-modules spécifiques (`core.text.regex`, `core.text.builder`, `core.text.case_fold`, `core.text.numeric.*`).

### Choisir une API de texte {#choosing-a-text-api}

| Besoin | API / Sous-module | Pourquoi |
|---|---|---|
| Chaînes UTF-8 générales | `Text` (`core.prelude`) | Mutation sur place via `&mut`, stockage de petites chaînes, découpage UTF-8 complet et itérateurs |
| Assemblage incrémental dans des boucles | `TextBuilder` (`core.text.builder`) | Tampon préalloué évitant les réallocations quadratiques lors des ajouts |
| Recherche et extraction par motifs | `Regex` (`core.text.regex`) | Moteur d’expressions régulières en pur Verum indépendant du niveau |
| Interpolation et formatage personnalisé | `f"..."` / `core.text.format` | Littéraux de formatage à la compilation plus `Formatter`, conversion de base et assistants `Display`/`Debug` |
| Comparaison ASCII insensible à la casse | `core.text.case_fold` | Pliage de casse et comparaison ASCII `NOCASE` compatibles SQLite |
| Chaînes numériques à précision arbitraire | `core.text.numeric.{bigint, decimal, rational}` | Entiers exacts (`BigInt`), décimaux (`Decimal`, `BigDecimal`) et rationnels |

## Démarrage rapide {#quick-start}

```verum
mount core.text.builder.TextBuilder;
mount core.text.regex.Regex;

fn main() {
    let mut b = TextBuilder.with_capacity(32);
    b.push(&"hello, ");
    b.push(&"verum");
    let greeting = b.into_text();

    let re = Regex.new("v[a-z]+").unwrap();
    assert_eq(re.find(greeting), Maybe.Some("verum".clone()));
}
```

### Conversions en un coup d’œil {#text-conversions}

| De → Vers | Expression idiomatique | Notes |
|---|---|---|
| `Text` → `&Text` | `&s` (ou `&"literal"`) | Emprunt sans copie ; requis par les paramètres `&Text` |
| `Text` → `&[Byte]` | `s.as_bytes()` | Tranche d'octets UTF-8 sans allocation |
| `&[Byte]` → `Result<Text, Utf8Error>` | `Text.from_utf8(bytes)` | Valide l'encodage UTF-8 |
| Concaténation répétée → `Text` | `TextBuilder.with_capacity(n)` → `.push(&part)` → `.into_text()` | Évite les réallocations quadratiques dans les boucles |
| `Text` → `Int` / `Float` | `s.parse_int()` / `s.parse_float()` | Analyse vérifiée retournant un `Result` |
| Entiers / décimaux à précision arbitraire | `core.text.numeric.{bigint, decimal}` | `BigInt` (`complete`) et `Decimal` |

| Fichier | Contenu | Statut |
|---|---|---|
| [`text.vr`](#text) | API UTF-8 de `Text`, itérateurs (`Chars`, `ByteIter`, `CharIndices`, `Lines`, `TextMatches`, `TextMatchIndices`), `Utf8Error`, `Utf16Error` | **partial** — [core-tests/text/text](https://github.com/verum-lang/verum/tree/main/core-tests/text/text) |
| [`char.vr`](#char) | Classification `Char`, encodage UTF-16, `CharPattern`, `GeneralCategory` | **partial** — [core-tests/text/char](https://github.com/verum-lang/verum/tree/main/core-tests/text/char) |
| [`format.vr`](#formatting-write) | `Formatter`, `FormatSpec`, `TextAlignment`, `Sign`, `FmtResult`, `DebugStruct`/`Tuple`/`List`/`Map`, `WriteError`/`WriteErrorKind`, `LowerHex`/`UpperHex`/`Binary`/`Octal`/`LowerExp`/`UpperExp`, `int_to_text`/`int_to_text_radix`, `print`/`println`/`eprint`/`eprintln`, `dbg`, `format_display`, `format_debug` | **stable** — [core-tests/text/format](https://github.com/verum-lang/verum/tree/main/core-tests/text/format) |
| [`regex.vr`](#regex) | `Regex`, `RegexError` — sept opérations sur le moteur pur Verum (`regex_engine.vr`), indépendant du niveau | **stable** — [core-tests/text/regex](https://github.com/verum-lang/verum/tree/main/core-tests/text/regex) |
| [`tagged_literals.vr`](#tagged-literals) | Validateurs d’exécution `validate_json` / `validate_sql` / `validate_uri` | **stable** — [core-tests/text/tagged_literals](https://github.com/verum-lang/verum/tree/main/core-tests/text/tagged_literals) |
| [`case_fold.vr`](#case-folded-comparison) | `fold_char_ascii` / `fold_byte_ascii` / `fold_text_ascii` / `compare_ascii_nocase` / `equal_ascii_nocase` (SQLite `NOCASE` ASCII uniquement) | **stable** — [core-tests/text/case_fold](https://github.com/verum-lang/verum/tree/main/core-tests/text/case_fold) |
| [`builder.vr`](#textbuilder) | `TextBuilder` — construction incrémentale de chaînes | **stable** — [core-tests/text/builder](https://github.com/verum-lang/verum/tree/main/core-tests/text/builder) |
| [`numeric/`](#numeric-text-representations) | `Decimal`, `BigInt`, `BigDecimal`, `Rational`, `modular` | **stable / partial** (`BigInt`, `modular`, `Rational` stable ; `Decimal`, `BigDecimal` partial) — [core-tests/text/numeric](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric) |

Vocabulaire des statuts — partagé avec l’inventaire de conformité (`core-tests/INVENTORY.md`) ; chaque ligne de module ci-dessus et dans [Conformité et limitations connues](#conformance-defects) pointe directement vers son dossier de suite de conformité :

| Statut | Signification |
|---|---|
| **complete** | Tout ce qu’exige **stable**, plus le seuil de couverture que l’inventaire de conformité fixe pour sa note maximale : lois algébriques épinglées par des tests de propriétés, intégration transversale vérifiée dans la bibliothèque standard, et conclusions d’audit du module intégrées ou routées. Un module **stable** passe à **complete** lorsque ces éléments sont en place — les deux ne sont pas synonymes. |
| **stable** | Chaque méthode publique est couverte par des tests de conformité. Les lois algébriques sont épinglées par des tests de propriétés exhaustifs ou sur de grands domaines. L’intégration transversale dans la bibliothèque standard est vérifiée. L’interpréteur et l’AOT concordent sur chaque test. Sûr pour une utilisation en production. |
| **partial** | Un sous-ensemble de l’API publique est testé pour la conformité et stable. Le reste est exercé dans `regression_test.vr` via des tests `@ignore` épinglant les défauts précis qui bloquent la couverture. La surface d’API non ignorée est sûre ; tout le reste est documenté par module sous « Conformité et limitations connues ». |
| **regression-only** | Le module est bloqué par des défauts en amont dans la bibliothèque standard ou le langage. Les tests d’API publique ne passent pas encore — seules des régressions `@ignore` existent pour verrouiller les formes de bogues. À éviter en production jusqu’à promotion. |
| **undocumented** | La documentation de cette référence fait foi, mais le module n’a pas encore été routé dans la suite de conformité `core-tests/`. La page actuelle est un instantané au mieux du code source ; elle peut diverger du comportement à l’exécution. |
| **unverified** | La suite de conformité n’a pas été exécutée sur ce module, donc rien sur sa ligne ne constitue une mesure. Distinct de **undocumented** : le module EST routé dans `core-tests/`, mais aucun résultat n’a été enregistré depuis le contrôle de vivacité qui a commencé à en exiger un. |

`Text` implémente : `Clone`, `Drop`, `PartialEq`, `Eq`, `Ord`, `Hash`, `Default`,
`Length`, `Debug`, `Display`, `AsRef<[Byte]>`, `Unpin`, `Add`, `Add<&Text>`,
`AddAssign<Text>`, `AddAssign<&Text>`, `From<&Text>`, `From<Char>`,
`FromStr` (et `FromStr` pour chaque type primitif via `Text`), `FromIterator<Char>`,
`Extend<Char>`, `Extend<Text>`.

---

## `Text` {#text}

### Construction {#construction}

```verum
let s: Text = "hello";                 // littéral statique (cap = 0)
let s2 = Text.new();                   // vide
let s3 = Text.with_capacity(64);       // pré-alloué ; len() == 0
let s4 = Text.try_with_capacity(1024); // équivalent faillible
let s5 = Text.from_utf8(bytes)?;       // Result<Text, Utf8Error>
let s5a = Text.from_bytes(bytes)?;     // alias de from_utf8 (alias de compatibilité)
let s6 = Text.from_utf8_lossy(bytes);  // remplace l’UTF-8 mal formé par U+FFFD
let s7 = Text.from_utf16(units)?;      // Result<Text, Utf16Error>
let s8 = Text.from_utf16_lossy(units); // U+FFFD sur les substituts non appariés
let s9 = Text.from_char('A');          // Text d’un seul caractère
let sa = Text.from_int(42);            // "42"
let sb = Text.from_float(3.14);        // "3.14"
let sc = Text.from_bool(true);         // "true"
let sd = f"x={x}, y={y + 1}";          // littéral de formatage
```

### Longueur et capacité {#length-capacity}

```verum
mount core.text.text.Text;

fn byte_extents(text: &Text) -> (Int, Int) {
    (text.len(), text.capacity())
}
```

`len()` compte les octets UTF-8 initialisés, y compris les octets NUL imbriqués.
`char_count()` compte les valeurs scalaires Unicode. `as_bytes()` emprunte les
octets initialisés. La capacité disponible et le terminateur NUL final restent en dehors de cette vue.

#### Suivi de la capacité {#capacity-tracking}

`capacity()` est le nombre d’octets que le stockage actuel peut contenir. Une valeur
textuelle fixe rapporte sa longueur en octets. `Text.with_capacity(n)` produit un texte vide
pouvant contenir au moins `n` octets lorsque `n` est positif. Les demandes non positives
produisent un texte vide de capacité nulle.

Un ajout au-delà de la capacité réservée agrandit la même valeur textuelle. Par exemple,
pousser les octets de `a` et `b` dans `Text.with_capacity(1)` laisse la
valeur égale à `"ab"` avec une longueur en octets de deux.

`Text.try_with_capacity(n)` signale les échecs d’allocation via `AllocError`.
Lorsque l’ajout du terminateur provoquerait un dépassement, elle renvoie
`AllocError.CapacityOverflow { requested: n }` avant toute allocation.
`Text.with_capacity(n)` panique en cas d’échec d’allocation.

Une copie possédée conserve les octets initialisés. La capacité excédentaire appartient au
tampon particulier. Utilisez `reserve` sur la copie lorsqu’elle a besoin de place pour davantage d’octets.

La copie native suppose un enregistrement `Text` et un tampon sous-jacent vivants et valides ; elle
ne valide pas les pointeurs `unsafe` arbitraires. Les variables locales et paramètres possédés
utilisent un nettoyage typé avec la propriété du stockage fournie par l’opération d’allocation.
Les affectations à des variables locales possédées et à des champs d’enregistrement libèrent leur stockage précédent ; les octets littéraux mutualisés
restent partagés. La récupération complète dans tous les conteneurs et sorties exceptionnelles
n’est pas encore vérifiée. Voir
[copie des valeurs possédées](../language/references.md#copying-owned-values).

### Indexation (par octet et par caractère) {#indexing-byte-and-char-based}

```verum
s.byte_at(i)         -> Maybe<Byte>            // octet brut
s.char_at(byte_idx)  -> Maybe<Char>            // caractère commençant à byte_idx
s.nth_char(n)        -> Maybe<Char>            // n-ième scalaire Unicode
s.byte_index_of_char(n) -> Maybe<Int>          // décalage en octets du n-ième caractère
s.is_char_boundary(idx) -> Bool                // point de découpe d’octet sûr
```

`Text` n’est **pas** indexé par caractère — `s[i]` serait ambigu sur de l’UTF-8
et n’est délibérément pas fourni.

### Itération {#iteration}

```verum
s.chars()         -> Chars         // Iterator<Char>
s.bytes()         -> ByteIter      // Iterator<Byte>
s.char_indices()  -> CharIndices   // Iterator<(Int, Char)>
s.lines()         -> Lines         // Iterator<Text> (découpé sur '\n')
s.matches(pat)    -> TextMatches       // Iterator<Text>       — voir ci-dessous
s.match_indices(pat) -> TextMatchIndices  // Iterator<(Int, Text)> — voir ci-dessous
s.to_chars()     -> List<Char>     // raccourci de collecte en liste, MATÉRIALISÉ
```

La liste contient un élément par valeur scalaire Unicode, dans l’ordre source. Par exemple, `"Aλ🙂".to_chars()` donne `['A', 'λ', '🙂']`. Un texte vide produit une liste vide.

:::danger{title="matches et match_indices renvoient VIDE au Niveau 0"}
Vérifié, et il s’agit d’une réponse erronée plutôt que d’un plantage :

```verum
let hay = "abcabcabc";
hay.find(&"bc")                    // Some(1)
hay.contains(&"bc")                // true
for _ in hay.matches(&"bc") { … }  // s’exécute zéro fois
```

En pilotant l’itérateur manuellement, on constate que le premier `next()` répond déjà
`Maybe.None`, alors que les deux étapes exécutées par son corps — `slice` puis
`find` — réussissent toutes deux lorsqu’elles sont écrites au site d’appel dans le même
programme. Un appelant qui compte les occurrences obtient donc zéro et poursuit son exécution.

Utilisez `find` dans une boucle, en avançant au-delà de chaque correspondance, jusqu’à ce que le correctif soit intégré.
:::

`lines`, `matches` et `match_indices` produisent des `Text` POSSÉDÉS, et non des `&Text` —
`Lines.next` renvoie `Maybe<Text>`. Chaque ligne est une nouvelle allocation, donc
découper un fichier volumineux en lignes coûte à nouveau la taille du fichier. Le
récepteur est `&self` et reste emprunté pendant toute la durée de vie de l’itérateur ; ce
sont les ÉLÉMENTS qui sont possédés.

Les quatre types d’itérateurs principaux (`Chars`, `ByteIter`, `CharIndices`, `Lines`)
implémentent `Iterator`, `IntoIterator` et `FusedIterator` ; `TextMatches`
et `TextMatchIndices` implémentent `Iterator` et `IntoIterator`.

### Tranchage {#slicing}

```verum
s.slice(start_byte, end_byte) -> Text          // plage d’octets
s.substring(start_byte, end_byte) -> Text      // plage d’octets (délègue à slice)
s.split_at(mid: Int) -> (Text, Text)           // découpe par octet
```

`slice(start_byte, end_byte)` valide à la fois la plage d’octets (`0 <= start <= end <= s.len()`) et les frontières de caractères UTF-8 aux deux extrémités, en paniquant si l’un des indices est hors bornes ou tombe à l’intérieur d’un point de code multi-octets :

```verum
fn main() {
    let s: Text = "hello";
    assert_eq(s.slice(1, 3), "el");
    assert_eq(s.slice(0, s.len()), "hello");
}
```

### Prédicats {#predicates}

```verum
s.starts_with(prefix: &Text) -> Bool
s.ends_with(suffix: &Text) -> Bool
s.contains(needle: &Text) -> Bool
s.contains_any(chars: &List<Char>) -> Bool
s.is_empty() -> Bool
s.is_ascii() -> Bool
s.is_numeric() -> Bool                 // chaque caractère satisfait is_numeric
s.is_alphabetic() -> Bool              // chaque caractère satisfait is_alphabetic
s.is_alphanumeric() -> Bool
s.is_whitespace() -> Bool              // chaque caractère satisfait is_whitespace ; "" → false
s.is_blank() -> Bool                   // vide ou uniquement des espaces blancs
s.is_uppercase() -> Bool
s.is_lowercase() -> Bool
```

### Recherche {#searching}

```verum
s.find(needle: &Text) -> Maybe<Int>            // premier indice d’octet (KMP)
s.rfind(needle: &Text) -> Maybe<Int>           // dernier indice d’octet
s.find_char(ch: Char) -> Maybe<Int>            // premier octet du caractère
s.index_of(needle: &Text) -> Maybe<Int>        // alias de find
s.index_of_any(chars: &List<Char>) -> Maybe<Int>
s.count(needle: &Text) -> Int                  // nombre d’occurrences sans chevauchement
s.count_matches(pattern: &Text) -> Int         // alias de count
```

### Découpage {#splitting}

```verum
s.split(sep: &Text) -> List<Text>
s.splitn(n: Int, sep: &Text) -> List<Text>
s.rsplit(sep: &Text) -> List<Text>        // parties DE DROITE À GAUCHE
s.rsplitn(n: Int, sep: &Text) -> List<Text> // de droite à gauche ; le reste non découpé
                                            //   est le DERNIER élément
s.split_whitespace() -> List<Text>
s.split_ascii_whitespace() -> List<Text>
s.split_inclusive(sep: &Text) -> List<Text>    // conserve le séparateur
s.split_once(sep: &Text) -> Maybe<(Text, Text)>
s.rsplit_once(sep: &Text) -> Maybe<(Text, Text)>
s.words() -> List<Text>                        // alias de split_whitespace
s.lines() -> Lines
```

> **Contrat d’ordre de `rsplit`.**
> `"a,b,c".rsplit(&",")` → `["c", "b", "a"]` et
> `"a,b,c,d".rsplitn(2, &",")` → `["d", "a,b,c"]` — l’ordre standard de l’industrie
> de droite à gauche, épinglé par les contrôles `regression_z_rsplit*` dans
> `core-tests/text/text/regression_test.vr`.

### Suppression des bords et préfixes/suffixes {#trimming-stripping}

```verum
s.trim() -> Text
s.trim_start() -> Text
s.trim_end() -> Text
s.trim_matches(pattern: &Text) -> Text
s.trim_start_matches(pattern: &Text) -> Text
s.trim_end_matches(pattern: &Text) -> Text
s.trim_matches_char(ch: Char) -> Text          // un seul Char sans allouer un Text d'1 caractère
s.trim_start_matches_char(ch: Char) -> Text
s.trim_end_matches_char(ch: Char) -> Text
s.strip_prefix(prefix: &Text) -> Maybe<Text>   // Some(reste) si correspondance, None sinon
s.strip_suffix(suffix: &Text) -> Maybe<Text>
s.remove_prefix(prefix: &Text) -> Text         // reste si correspondance, self sinon
s.remove_suffix(suffix: &Text) -> Text
```

### Conversion de casse {#case-conversion}

```verum
s.to_uppercase() -> Text                       // Unicode complet
s.to_lowercase() -> Text
s.to_upper() -> Text                           // alias
s.to_lower() -> Text
s.to_ascii_uppercase() -> Text                 // plus rapide ; ASCII uniquement
s.to_ascii_lowercase() -> Text
s.capitalize() -> Text                         // premier caractère en majuscule
s.to_title_case() -> Text                      // chaque mot avec initiale en majuscule
s.swapcase() -> Text                           // majuscule↔minuscule
s.eq_ignore_case(other: &Text) -> Bool

s.make_ascii_uppercase()                       // sur place, &mut self
s.make_ascii_lowercase()
```

> **Conversion de casse sur place.** `make_ascii_*` est implémentée par
> reconstruction et affectation (`*self = self.to_ascii_*()`), ce qui est correct
> pour toute forme de `Text` (valeur SSO en ligne, littéral statique, enregistrement sur le tas).
> La couverture distingue chaque représentation via
> `regression_z_make_ascii_*` (une garde par classe de représentation).

### Remplacement {#replacement}

`Text.replace` recherche de gauche à droite et saute au-delà de chaque correspondance.
Par exemple, `"ababa".replace(&"aba", &"X")` renvoie `"Xba"`. Un motif vide
préserve l’entrée. Si l’allocateur rejette la taille du
texte de remplacement, l’appel déclenche une panique d’allocation.

```verum
s.replace(pattern: &Text, replacement: &Text) -> Text       // toutes les correspondances
s.replacen(pattern: &Text, replacement: &Text, count: Int) -> Text
s.replace_range(start: Int, end: Int, replacement: &Text)   // &mut self
s.remove_matches(pattern: &Text)                            // &mut self
```

### Mutation (`&mut self`) {#mutation-mut-self}

| | |
|---|---|
| `s.push(ch: Char)` |  |
| `s.push_int(n: Int)` | Ajoute les chiffres décimaux signés au tampon actuel. |
| `s.push_byte(b: Byte)` | suppose un contexte UTF-8 valide |
| `s.push_str(other: &Text)` |  |
| `s.insert(idx: Int, ch: Char)` |  |
| `s.insert_str(idx: Int, other: &Text)` |  |
| `s.truncate(new_len: Int)` |  |
| `s.clear()` |  |
| `s.pop() -> Maybe<Char>` |  |
| `s.remove(idx: Int) -> Char` |  |
| `s.retain(predicate: fn(Char) -> Bool)` |  |
| `s.reserve(additional: Int)` |  |
| `s.shrink_to_fit()` |  |
| `s.shrink_to(min_capacity: Int)` |  |

### Rembourrage et centrage {#padding-centering}

`pad_left`, `pad_right` et `pad_center` mesurent la largeur en valeurs scalaires
Unicode. Chaque position de rembourrage contient un `Char` complet. Rembourrer `é7` à
gauche jusqu’à une largeur de quatre avec `界` produit `界界é7`.

```verum
s.pad_left(width: Int, fill: Char) -> Text     // aligné à droite, rembourrage à gauche
s.pad_right(width: Int, fill: Char) -> Text    // aligné à gauche, rembourrage à droite
s.pad_start(width: Int, fill: Char) -> Text    // alias de pad_left
s.pad_end(width: Int, fill: Char) -> Text      // alias de pad_right
s.center(width: Int, fill: Char) -> Text
s.zfill(width: Int) -> Text                    // rembourrage numérique par zéros
s.expand_tabs(tab_size: Int) -> Text           // '\t' → tab_size espaces
```

### Concaténation / Jointure / Répétition / Inversion {#concat-join-repeat-reverse}

```verum
s.concat(other: &Text) -> Text
Text.join(parts: &[Text], sep: &Text) -> Text
s.repeat(n: Int) -> Text
s.reverse() -> Text                            // par scalaire Unicode
```

### Analyse syntaxique et conversion {#parsing-conversion}

```verum
s.parse_int() -> Result<Int, ParseError>
s.parse_int_radix(radix: Int) -> Result<Int, ParseError>
s.parse_float() -> Result<Float, ParseError>
s.parse_bool() -> Result<Bool, ParseError>

s.try_to_int() -> Maybe<Int>
s.try_to_float() -> Maybe<Float>
s.to_int() -> Int                              // panique si invalide
s.to_float() -> Float

s.into_bytes() -> List<Byte>                   // consomme
s.encode_utf16() -> List<Int>
```

`parse_float()` accepte un nombre décimal signé complet avec un point et un exposant
optionnels. Elle arrondit à la valeur binary64 la plus proche, en choisissant la mantisse
paire en cas d’égalité exacte. Par exemple, `"0.75"` est représenté
exactement et `"5e-324"` s’arrondit au plus petit sous-normal positif. Les valeurs
au-delà du seuil de dépassement s’arrondissent vers l’infini signé.

`to_float()` lit un préfixe décimal après des espaces blancs initiaux. Par exemple,
`"  +.75tail".to_float()` renvoie `0.75`. La même entrée donne une
`ParseError` avec `parse_float()`.

`FromStr` est implémenté pour `Int`, `Int8`, `Int16`, `Int32`, `Int128`,
`UInt8`, `UInt16`, `UInt32`, `UInt64`, `UInt128`, `Float`, `Float32`,
`Bool` et `Text` lui-même (`Int64`/`ISize`, `USize` et `Float64`
héritent de `FromStr` via leurs alias de cohérence de protocole `Int`,
`UInt64` et `Float`).

### Construction (incrémentale) {#building-incremental}

```verum
let mut s = Text.with_capacity(128);
s.push_str(&"hello ");
s.push('w');
s.push_str(&"orld");
s += "!";                                      // via AddAssign

// Concaténation intensive : privilégiez TextBuilder (voir ci-dessous)
```

### Pièges {#pitfalls}

- **indice d’octet ≠ indice de caractère** — `s.find(&"…") -> Maybe<Int>` renvoie un
  décalage en octets. Trancher par un décalage de caractère nécessite `byte_index_of_char`
  ou `char_indices()`.
- **Le stockage des littéraux est partagé** — `truncate` crée un stockage possédé avant
  de raccourcir une valeur adossée à un littéral. Elle préserve les frontières de caractères UTF-8
  et rejette les longueurs négatives. `clear` utilise la même opération de troncature.
- **Insertion / dépilement sur un `Text` mutable** — les méthodes d’insertion
  et de suppression de caractères faisant appel au déréférencement `&mut Char`
  présentent des limitations connues sur certains chemins de distribution ;
  privilégiez `TextBuilder` ou la construction par tranches pour assembler des
  chaînes incrémentalement.

### Types d’erreur {#error-types}

```verum
public type Utf8Error  is { public valid_up_to: Int }; // implémente Display, Debug, Eq
public type Utf16Error is { index: Int };              // implémente Display, Debug, Eq
public type ParseError is { public message: Text };    // implémente Display, Debug, Eq
```

---

## `Char` {#char}

`Char` est une valeur scalaire Unicode (jusqu’à `U+10FFFF`, à l’exclusion des
substituts).

### Classification ASCII {#ascii-classification}

```verum
c.is_ascii()                c.is_ascii_alphabetic()    c.is_ascii_uppercase()
c.is_ascii_lowercase()      c.is_ascii_digit()         c.is_ascii_hexdigit()
c.is_ascii_alphanumeric()   c.is_ascii_whitespace()    c.is_ascii_control()
c.is_ascii_punctuation()    c.is_ascii_graphic()
```

### Classification Unicode {#unicode-classification}

```verum
c.is_alphabetic()      c.is_numeric()      c.is_alphanumeric()
c.is_whitespace()      c.is_control()
c.is_uppercase()       c.is_lowercase()
c.is_digit(radix)
c.is_valid_unicode()
```

### Conversion {#conversion}

```verum
c.to_ascii_uppercase()       c.to_ascii_lowercase()
c.to_uppercase()             c.to_lowercase()                   // Unicode complet
c.make_ascii_uppercase()                                        // &mut self, sur place
c.make_ascii_lowercase()
c.eq_ignore_ascii_case(other: &Char) -> Bool

c.to_digit(radix: Int) -> Maybe<Int>
Char.from_digit(digit: Int, radix: Int) -> Maybe<Char>
```

### Encodage UTF-8 / UTF-16 {#utf-8-utf-16-encoding}

```verum
c.len_utf8() -> Int                  // 1, 2, 3 ou 4
c.len_utf16() -> Int                 // 1 ou 2
c.encode_utf8(buf: &mut [Byte]) -> Int      // renvoie le nombre d’octets écrits
c.encode_utf16(buf: &mut [Int])  -> Int     // renvoie le nombre d’unités de code écrites
```

### Catégories Unicode {#unicode-categories}

```verum
c.general_category() -> GeneralCategory
c.escape_debug() -> Text
c.escape_unicode() -> Text
c.escape_default() -> Text
```

### `GeneralCategory` {#generalcategory}

`Char.general_category()` renvoie l’une des 30 catégories définies par Unicode 17.0.
Par exemple, `'ǅ'` est une lettre en casse de titre (`GeneralCategory.Lt`), et `'Ⅻ'` est un
nombre lettre (`GeneralCategory.Nl`). La catégorie `Cs` décrit les points de code
substituts, qui sont en dehors de la plage des valeurs `Char` valides.
[Données Unicode General_Category](https://www.unicode.org/Public/17.0.0/ucd/extracted/DerivedGeneralCategory.txt)

```verum
type GeneralCategory is
    | Lu | Ll | Lt | Lm | Lo                      // Lettre
    | Mn | Mc | Me                                // Marque
    | Nd | Nl | No                                // Nombre
    | Pc | Pd | Ps | Pe | Pi | Pf | Po            // Ponctuation
    | Sm | Sc | Sk | So                           // Symbole
    | Zs | Zl | Zp                                // Séparateur
    | Cc | Cf | Cs | Co | Cn;                     // Autre
```

Prédicats de groupe (`public pure fn`) : `is_letter()`, `is_mark()`,
`is_number()`, `is_punctuation()`, `is_symbol()`, `is_separator()`,
`is_other()`. Implémente `Debug`.

### `CharPattern` — protocole de prédicat de caractère {#charpattern-character-predicate-protocol}

`CharPattern` est implémenté par `Char` (correspond à lui-même), `fn(Char) -> Bool`
(prédicat arbitraire), `AnyChar` (construit à partir de `char_any_of(&[c1, c2, ...])`),
et `CharRange` (construit à partir de `char_range(start, end)`).

```verum
type AnyChar is { chars: &[Char] };
type CharRange is { start: Char, end: Char };

public fn char_any_of(chars: &[Char]) -> AnyChar;
public fn any_of(chars: &[Char]) -> AnyChar;        // alias
public fn char_range(start: Char, end: Char) -> CharRange;

pattern.matches(c: Char) -> Bool

// Test de caractères individuels avec CharPattern :
let ws = char_any_of(&[' ', '\t', '\n']);
assert(ws.matches('\t'));

// Text.trim_matches prend &Text ; utilisez trim_matches_char pour un seul Char :
let clean = "---hello---".trim_matches(&"-");
let trimmed = "///path///".trim_matches_char('/');
```

---

## Chaînes de formatage — `f"..."` {#format-strings-f}

```verum
let msg = f"x = {x}, y = {y + 1}";
let deb = f"{value:?}";                  // Format Debug
let hex = f"{byte:02X}";                 // hexadécimal majuscule sur 2 caractères
let pct = f"{ratio:.2%}";                // pourcentage à 2 décimales
let pad = f"{name:>20}";                 // aligné à droite sur une largeur de 20
let lz  = f"{n:05}";                     // rembourré par zéros sur une largeur de 5
```

### Grammaire des spécificateurs de format {#format-specifier-grammar}

```
[fill][align][sign][#][0][width][.precision][type]
```

| Champ | Valeurs |
|---|---|
| `fill` | n’importe quel caractère (par défaut : espace) |
| `align` | `<` gauche, `>` droite, `^` centré |
| `sign` | `+` toujours, `-` négatifs uniquement (par défaut), espace pour un espace initial |
| `#` | forme alternative (`0x` pour l’hexadécimal, `0b` pour le binaire, ...) |
| `0` | rembourrage par zéros pour les numériques |
| `width` | entier ; ou `*` pour lire depuis l’argument suivant |
| `precision` | entier ; contrôle les chiffres flottants / la troncature de chaîne |
| `type` | `?` Debug, `x`/`X` hexadécimal, `o` octal, `b` binaire, `e`/`E` scientifique, `%` pourcentage |

### Exemples {#examples}

```verum
f"{123:+}"         // "+123"
f"{-5:+}"          // "-5"
f"{0xFF:#x}"       // "0xff"
f"{0xFF:#X}"       // "0xFF"
f"{255:08b}"       // "11111111"
f"{3.14159:.3}"    // "3.142"
f"{0.85:.1%}"      // "85.0%"
f"{42:>10}"        // "        42"
f"{name:.5}"       // tronque à 5 caractères
```

---

## Formatage {#formatting-write}

:::note{title="Protocole Write puits d'octets"}
`core.text.format` ne définit pas un protocole `Write` distinct — [`core.io.protocols.Write`](/fr/docs/stdlib/io) est le protocole unique de puits d'octets dans toute la bibliothèque standard. `core.text.format` fournit `WriteError` / `WriteErrorKind`, réexporte les types canoniques de formatage depuis `core.base.protocols` et définit des protocoles spécialisés de formatage numérique ainsi que des fonctions d'impression.
:::

### `WriteError` et `WriteErrorKind` {#writeerror-writeerrorkind}

```verum
public type WriteError      is { public kind: WriteErrorKind };
public type WriteErrorKind  is Io | BufferFull | Encoding;

implement WriteError {
    public fn io()           -> WriteError;
    public fn buffer_full()  -> WriteError;
}
```

`WriteError.io()` et `WriteError.buffer_full()` sont des constructeurs publics.
`WriteErrorKind` et `WriteError` implémentent tous deux `PartialEq`, `Eq`, `Display` et `Debug`.

### `TextAlignment` / `Sign` {#textalignment-sign}

```verum
public type TextAlignment is Left | Center | Right;       // par défaut Left
public type Sign is Minus | Plus | Space;                 // par défaut Minus
```

### `FormatSpec` {#formatspec}

```verum
public type FormatSpec is {
    public fill: Char,
    public align: TextAlignment,
    public sign: Sign,
    public width: Maybe<Int>,
    public precision: Maybe<Int>,
    public alternate: Bool,
    public format_type: Maybe<Char>,
};
```

| Opération | Résultat |
|---|---|
| `FormatSpec.new()`, `FormatSpec.default()` | Alignement à gauche, remplissage par espaces, signe moins pour les nombres négatifs et sortie d’entiers décimaux. |
| `spec.with_width(w)` | Définit la largeur minimale du champ. |
| `spec.with_precision(p)` | Définit la précision. |
| `spec.with_align(a)` | Sélectionne l’alignement à gauche, à droite ou centré. |
| `spec.with_fill(c)` | Sélectionne le caractère de rembourrage. |
| `spec.zero_padded()` | Sélectionne l’alignement à droite et un rembourrage par zéros. |
| `spec.with_type(t)` | Sélectionne la base entière avec `'b'`, `'o'`, `'x'` ou `'X'`. |
| `spec.alternate_form()` | Inclut le préfixe de base, même pour zéro. |

Chaque constructeur renvoie la spécification mise à jour. Par exemple, un formateur utilisant
`FormatSpec.new().with_type('x').alternate_form()` écrit `0x0` pour zéro et
`-0x8000000000000000` pour `Int.MIN`.

### `Formatter` / `TextFormatter` {#formatter-textformatter}

Le récepteur dans chaque implémentation de `Display` / `Debug` (`TextFormatter` est un alias de `Formatter`, défini dans `core.base.protocols` et réexporté par `core.text.format`). `Formatter` fournit des méthodes inhérentes d'écriture (`write_str`, `write_char`, `write_bytes`, `write_int`, `write_float`), des accesseurs de spécification (`width`, `precision`, `align`, `fill`, `alternate`) et des constructeurs de débogage structurés (`debug`, `debug_struct`, `debug_tuple`, `debug_list`, `debug_map`).

```verum
implement Display for Point {
    fn fmt(&self, f: &mut Formatter) -> FmtResult {
        f.write_str(&f"({self.x}, {self.y})")
    }
}
```

### Protocoles de formatage spécialisés {#specialized-formatting-protocols}

`core.text.format` définit six protocoles de formatage spécialisés pour les représentations numériques alternatives :

| Protocole | Spécificateur | Méthode | Implémentation intégrée |
|---|---|---|---|
| `LowerHex` | `{:x}` | `fn fmt_lower_hex(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Int` |
| `UpperHex` | `{:X}` | `fn fmt_upper_hex(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Int` |
| `Binary` | `{:b}` | `fn fmt_binary(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Int` |
| `Octal` | `{:o}` | `fn fmt_octal(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Int` |
| `LowerExp` | `{:e}` | `fn fmt_lower_exp(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Float` |
| `UpperExp` | `{:E}` | `fn fmt_upper_exp(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Float` |

Fonctions de formatage pratiques dans `core.text.format` :

```verum
int_to_text(n: Int) -> Text                      // décimal ; gère Int.MIN en toute sécurité
int_to_text_radix(n: Int, radix: Int) -> Text    // base 2..=36, chiffres minuscules
format_hex(value: &Int) -> Text
format_binary(value: &Int) -> Text
format_octal(value: &Int) -> Text
format_lower_exp(value: &Float) -> Text          // précision par défaut 6
format_upper_exp(value: &Float) -> Text          // précision par défaut 6
```

### Assistants de débogage {#debug-helpers}

Un constructeur emprunte sa destination jusqu’à la fin du formatage. Utilisez `field` pour
une structure ou un tuple, `entry` pour une liste ou une table, et `finish()` pour écrire la
représentation. L’ordre des membres correspond à l’ordre dans lequel vous avez ajouté les valeurs.

| Constructeur | Membres | Exemple de sortie |
|---|---|---|
| `DebugStruct` | Champs étiquetés | `Rect { x: 12, y: 7 }` |
| `DebugTuple` | Champs positionnels | `Pair(12, 7)` |
| `DebugList` | Valeurs | `[start, a, bc]` |
| `DebugMap` | Paires clé/valeur | `{left: 1, right: 2}` |

Par exemple, une fonction peut prendre un constructeur de tuple mutable et formater les deux
coordonnées via leurs implémentations `Debug`.

```verum
mount core.base.protocols.{Formatter, FormatError};
mount core.text.format.DebugTuple;

fn pair_fields(fields: &mut DebugTuple, first: &Int, second: &Int) -> Result<(), FormatError> {
    fields.field(first).field(second).finish()
}
```

Créez le constructeur avec `let mut fields = out.debug_tuple("Pair")`, puis passez
`&mut fields` et les deux coordonnées à `pair_fields`.

`DebugList.entries` accepte un `Iterator` dont l’élément implémente `Debug`.
Les constructeurs de tables formatent chaque clé avant sa valeur. Lorsqu’un membre renvoie une
`FormatError`, le constructeur conserve cette erreur, ignore les membres suivants
et la renvoie depuis `finish()`. La destination conserve son texte précédent.
En cas de succès, le formateur de destination applique sa spécification de format active
à chaque composant qu’il écrit.

### Fonctions d’impression (requièrent `[IO]`) {#print-functions-require-io}

```verum
print(s: &Text)
println(s: &Text)
println_empty()
eprint(s: &Text)
eprintln(s: &Text)

format_debug<T: Debug>(value: &T) -> Text             // pur
format_debug_text(s: &Text) -> Text                   // pur ; Text entre guillemets et échappé
format_display<T: Display>(value: &T) -> Text         // pur
dbg<T: Debug>(value: T) -> T                          // écrit sur stderr, transmet la valeur
```

`FmtResult` est `Result<(), FormatError>` — le type de retour canonique de
`Display.fmt` et `Debug.fmt_debug`.

### Constantes de module et `core.text.prelude` {#module-constants-and-core-text-prelude}

Définies dans `core/text/mod.vr` :

```verum
public const SSO_CAPACITY: Int = 23;                // capacité en octets des petites chaînes en ligne
public const MAX_UTF8_BYTES: Int = 4;               // nombre maximal d'octets UTF-8 par Char
public const REPLACEMENT_CHARACTER: Char = '\u{FFFD}';
```

Pour les fichiers effectuant beaucoup de formatage et d'écritures sur stdout/stderr, `mount core.text.prelude.*;` importe en un seul montage `Text`, `Chars`, `print`, `println`, `eprint`, `eprintln`, `dbg`, `Formatter` et `FormatSpec`.

---

## Regex {#regex}

`Regex.new(pattern)` compile un motif une seule fois. Elle renvoie `Result<Regex, RegexError>`. Une erreur d’analyse signale le décalage en octets où l’analyse s’est arrêtée. Conservez la valeur `Regex` pour rechercher dans plusieurs textes ou appliquer plusieurs opérations au même texte.

| Méthode | Résultat | Signification |
|---|---|---|
| `is_match(text)` | `Bool` | Indique si une correspondance existe |
| `find(text)` | `Maybe<Text>` | Première correspondance |
| `find_all(text)` | `List<Text>` | Toutes les correspondances sans chevauchement |
| `replace(text, replacement)` | `Text` | Remplace la première correspondance |
| `replace_all(text, replacement)` | `Text` | Remplace chaque correspondance |
| `split(text)` | `List<Text>` | Segments de texte entre les correspondances |
| `captures(text)` | `Maybe<List<Text>>` | Correspondance complète suivie des captures numérotées |
| `as_str()` | `Text` | Motif d’origine |

### Moteur {#engine}

Les sept opérations de correspondance empruntent le même programme compilé. Le [moteur de correspondance est écrit en Verum](https://github.com/verum-lang/verum/blob/main/core/text/regex_engine.vr).

Le moteur prend en charge les constructions suivantes.

| Fonctionnalité | Notes |
|---|---|
| littéraux, `\.` `\$` `\\` `\n` `\t` `\r` | littéraux échappés |
| `[a-z]`, `[^…]` | plages + échappements dans les classes |
| `\d \w \s` / `\D \W \S` | sémantique ASCII |
| `.` | tout octet sauf `\n` |
| `*` `+` `?` `{m}` `{m,}` `{m,n}` | avide, sur TOUT atome y compris les groupes |
| `(…)` | captures positionnelles ; les quantificateurs de groupe utilisent la capture de la dernière répétition |
| `a\|b` (haut niveau et groupé) | alternance la plus à gauche d’abord |
| `^` `$` | ancres |

Le moteur utilise le retour sur trace (*backtracking*). Les répétitions ambiguës peuvent prendre un temps exponentiel par rapport à la longueur de l’entrée.

### Syntaxe de remplacement {#replacement-syntax}

Les deux méthodes de remplacement lisent `$0` comme la correspondance complète, `$1`, `$2` et les nombres suivants comme des groupes de capture, et `$$` comme un dollar littéral. Elles consomment tous les chiffres décimaux consécutifs d’un numéro de groupe. Un groupe manquant ou non participant contribue une chaîne vide. Un dollar suivi de texte ordinaire, tel que `$x`, reste littéral.

### Groupes de capture {#capture-groups}

```verum
mount core.text.regex.Regex;

fn main() {
    let regex = Regex.new("(ab)+").unwrap();
    let groups = regex.captures("xabab").unwrap();
    assert_eq(groups[0], "abab");
    assert_eq(groups[1], "ab");
    assert_eq(regex.replace_all("abxab", "($1)"), "(ab)x(ab)");
}
```

Un groupe qui n’a pas participé contribue une chaîne vide.

---

## Littéraux étiquetés {#tagged-literals}

Validateurs à la compilation et à l’exécution pour les littéraux de chaîne étiquetés.
Étiquettes reconnues (chacune se compile vers une vérification à l’exécution `validate_<tag>(literal_text)` ;
panique sur `false`) :

```verum
json#"{ \"x\": 1 }"                            // → JsonValue
sql#"""SELECT * FROM users WHERE id = ${id}""" // → SqlQuery
html#"""<div>${content}</div>"""               // → Html (échappement par défaut)
url#"https://example.com/search?q=${q}"        // → Url (encodé URL)
yaml#"..."   toml#"..."   xml#"..."
rx#"..."     re#"..."     // Regex
```

### Validateurs à l’exécution {#runtime-validators}

```verum
public fn validate_json(s: Text) -> Bool   // doit commencer par { } / [ ] / " "
public fn validate_sql(s: Text)  -> Bool   // doit commencer par SELECT/INSERT/UPDATE/DELETE/CREATE/DROP/ALTER/WITH (insensible à la casse) ;
public fn validate_uri(s: Text)  -> Bool   // doit contenir :// ;
```

Ces validateurs sont des vérifications de **forme structurelle**, et non des analyseurs syntaxiques complets —
ils rejettent les entrées manifestement mal formées mais ne garantissent pas
la validité syntaxique. Pour une validation complète, passez la valeur dans un
analyseur dédié (`json.parse(&t)`, `sql.parse(&t)`, ...).

Les étiquettes inconnues deviennent définissables par l’utilisateur via `@meta_macro` — voir
[métaprogrammation](/fr/docs/language/meta/overview).

---

## `TextBuilder` {#textbuilder}

Construction incrémentale de texte sans allocations répétées. Adossé à un
unique tampon `Text` croissant ; O(1) amorti par octet.

```verum
let mut b = TextBuilder.new();
b.push(&"hello ");
b.push_char('w');
b.push(&"orld");
b.push_line(&"!");                       // ajoute '\n'

let s = b.build();                       // clone le tampon (constructeur réutilisable)
let s2 = b.into_text();                  // consomme le constructeur
```

### API {#api}

```verum
TextBuilder.new()                          -> TextBuilder
TextBuilder.with_capacity(cap: Int)        -> TextBuilder
TextBuilder.default()                      -> TextBuilder

b.push(text: &Text)                        // &mut self
b.push_char(ch: Char)
b.push_byte(b: Byte)
b.push_line(text: &Text)                   // ajoute text + '\n'
b.clear()
b.len()       -> Int
b.is_empty()  -> Bool
b.build()     -> Text                      // clone
b.into_text() -> Text                      // consomme
b.clone()     -> TextBuilder
```

Implémente `Debug`, `Display`, `Clone`, `Default`, `Length`.

---

## Comparaison insensible à la casse {#case-folded-comparison}

Pliage de casse sur le sous-ensemble ASCII — correspond à la sémantique de collation
`NOCASE` documentée de SQLite. Les octets non-ASCII passent sans modification ; pour un
pliage de casse Unicode complet (`CaseFolding.txt`, statut = C+S+T), optez pour
le paquet `cog.verum.collation-icu`.

```verum
mount core.text.case_fold.{
    fold_char_ascii, fold_byte_ascii, fold_text_ascii,
    compare_ascii_nocase, equal_ascii_nocase,
};

// Pliage
let lower: Char = fold_char_ascii('A'.into());          // 'a'
let lb: Byte    = fold_byte_ascii(0x41 as Byte);        // 0x61
let ls: Text    = fold_text_ascii(&"Hello");     // "hello"

// Comparaison — n’alloue pas ; octet par octet, insensible à la casse
let cmp: Ordering = compare_ascii_nocase(&a, &b);
let eq:  Bool     = equal_ascii_nocase(&a, &b);
```

| Fonction | Comportement |
|----------|--------------|
| `fold_char_ascii(c)` | `A..Z` → `a..z` ; identité sinon |
| `fold_byte_ascii(b)` | Variante sur octet — l’appelant a préalablement vérifié l’ASCII (`b < 0x80`) |
| `fold_text_ascii(s)` | Mise en minuscules ASCII sur toute la chaîne ; non-ASCII inchangé |
| `compare_ascii_nocase(a, b)` | `Ordering` — lexicographique sur les octets pliés |
| `equal_ascii_nocase(a, b)` | Égalité booléenne, sortie anticipée |

Utilisé par `core.database.sqlite.native.l2_record.collation.NOCASE`,
qui est la collation exposée prête à l’emploi par le portage SQLite natif.

---

## Représentations textuelles numériques {#numeric-text-representations}

Cinq sous-modules sous `core.text.numeric` (voir [`core.text.numeric`](./decimal.md) pour la référence complète) :

| Module | Type | Objet |
|---|---|---|
| `decimal` | `Decimal` *(champs privés `coefficient`, `scale`)* | Précision fixe (échelle 0..=18, coefficient `Int` signé sur 64 bits). Codec `NUMERIC` PG. Charges financières. |
| `bigint` | `BigInt { public sign: Bool, public digits: List<Int> }` | Entier signé en précision arbitraire (morceaux en base `10^9`, petit-boutiste). |
| `bigdecimal` | `BigDecimal` *(champs privés `coefficient`, `scale`)* | Jumeau de `Decimal` avec coefficient `BigInt`. Échelle jusqu’à 1024. |
| `rational` | `Rational` *(champs privés `numerator`, `denominator`)* | Arithmétique rationnelle exacte sous forme réduite canonique (PGCD d’Euclide). |
| `modular` | (fonctions libres) | `gcd`, `lcm`, `ext_gcd`, `mod_pow`, `mod_inverse`, `mod_sqrt`, `is_probable_prime`, `crt`, `crt2` |

Couverture des protocoles standard dans `core.text.numeric` :

- `Decimal` implémente `Clone`, `Copy`, `Display`, `Debug`, `PartialEq`, `Eq` et `Ord`.
- `RoundingMode` implémente `Clone`, `Copy`, `Display`, `Debug`, `PartialEq` et `Eq`.
- `BigInt`, `BigDecimal` et `Rational` implémentent chacun `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` et `Ord`.
- Les cinq types d’erreur (`DecimalError`, `BigIntError`, `BigDecimalError`, `RationalError`, `ModularError`) implémentent `Clone`, `Display`, `Debug`, `PartialEq` et `Eq`.

### `Decimal` {#decimal}

```verum
mount core.text.numeric.decimal.{
    Decimal, DecimalError, RoundingMode, MAX_SCALE,
    HalfEven, HalfUp, HalfDown, Truncate,
    parse_decimal,
};

Decimal.zero()                                  // (0, 0)
Decimal.one()                                   // (1, 0)
Decimal.from_int(n)                             // (n, 0)
Decimal.from_parts(coef, scale) -> Result<Decimal, DecimalError>

d.is_zero()    d.is_negative()    d.is_positive()
d.abs()    d.neg()
d.add(other)  -> Result<Decimal, DecimalError>
d.sub(other)  -> Result<Decimal, DecimalError>
d.mul(other)  -> Result<Decimal, DecimalError>
d.div(other, precision: Int, mode: RoundingMode) -> Result<Decimal, DecimalError>

parse_decimal(text: &Text) -> Result<Decimal, DecimalError>
```

`MAX_SCALE = 18`. `RoundingMode` est `HalfEven | HalfUp | HalfDown | Truncate`.

`DecimalError` est l’un des cas suivants :
`ParseEmpty | ParseInvalidChar { byte_offset, byte } | ParseInvalidShape { reason } | ScaleOutOfRange { scale } | Overflow { op } | DivByZero`.

### `BigInt` {#bigint}

```verum
mount core.text.numeric.bigint.{
    BigInt, BigIntError, BIGINT_BASE, BIGINT_DIGITS_PER_CHUNK,
    parse_bigint,
};

BigInt.zero()                          // (sign=false, digits=[])
BigInt.one()                           // (sign=false, digits=[1])
BigInt.from_int(n)

b.is_zero()  b.is_negative()  b.is_positive()
b.is_even()  b.is_odd()
b.abs()  b.neg()
b.add(other)  b.sub(other)  b.mul(other)
b.div_rem(other) -> Result<(BigInt, BigInt), BigIntError>

parse_bigint(text: &Text) -> Result<BigInt, BigIntError>
```

Constantes : `BIGINT_BASE = 10^9`, `BIGINT_DIGITS_PER_CHUNK = 9`.
La multiplication est de complexité scolaire O(N×M) ; la division utilise l’algorithme D de Knuth.

### `BigDecimal` {#bigdecimal}

Même surface que `Decimal` mais avec un coefficient `BigInt`. `MAX_SCALE_BIG = 1024`.

### `Rational` {#rational}

Arithmétique rationnelle exacte. Toujours canonique (réduite par PGCD). L’API inclut
`add` / `sub` / `mul` / `div` / `reciprocal` ainsi que `parse_rational`.

### `modular` {#modular}

Fonctions libres de théorie des nombres sur `BigInt` :

```verum
gcd(a: &BigInt, b: &BigInt) -> BigInt
lcm(a: &BigInt, b: &BigInt) -> BigInt
ext_gcd(a: &BigInt, b: &BigInt) -> (BigInt, BigInt, BigInt)   // (g, x, y) avec a*x + b*y = g
mod_pow(base: &BigInt, exp: &BigInt, modulus: &BigInt) -> Result<BigInt, ModularError>
mod_inverse(a: &BigInt, m: &BigInt) -> Result<BigInt, ModularError>
mod_sqrt(a: &BigInt, p: &BigInt) -> Result<BigInt, ModularError>
is_probable_prime(n: &BigInt, witnesses: &List<BigInt>) -> Bool
crt(residues: &List<BigInt>, moduli: &List<BigInt>) -> Result<BigInt, ModularError>
crt2(r1: &BigInt, m1: &BigInt, r2: &BigInt, m2: &BigInt) -> Result<BigInt, ModularError>
```

---

## Notes d’implémentation {#implementation-notes}

- **Stockage** : l’interpréteur peut encoder jusqu’à six octets UTF-8 directement dans
  une valeur. Les valeurs plus grandes utilisent un descripteur et un stockage d’octets. Le stockage natif
  dispose d’une représentation distincte ; aucune des deux dispositions n’est une ABI portable au niveau source.
- **Décodage UTF-8.** En cas d’échec, `from_utf8` renvoie une `Utf8Error` dont
  `valid_up_to()` indique la longueur en octets du préfixe valide.
  `from_utf8_lossy` émet un `U+FFFD` pour chaque sous-partie maximale d’une séquence
  mal formée. Par exemple, `E2 82 41` se décode en `�A`, et `FF FF` se décode en
  `��`. La méthode publique `push_byte` attend de l’appelant qu’il préserve l’UTF-8
  valide. Utilisez une collection d’octets pour des entrées arbitraires.
  [Standard Unicode, §3.9](https://www.unicode.org/versions/Unicode17.0.0/core-spec/chapter-3/)
- **`&Text` vs `Text`** : `&Text` est la forme empruntée (peu coûteuse à passer) ;
  `Text` est possédé. Des protocoles comme `AsRef<Text>` permettent à la plupart des API d’accepter l’un ou l’autre.
- **Coût de concaténation** : `s + &t` alloue un nouveau `Text`. Pour une construction
  intensive, utilisez `TextBuilder`.

## Exemple — compteur de fréquence de mots {#example-word-frequency-counter}

```verum
fn word_freq(text: &Text) -> Map<Text, Int> {
    let mut freq = Map.new();
    for w in text.split_whitespace() {
        let k = w.to_ascii_lowercase();
        *freq.entry(k).or_insert(0) += 1;
    }
    freq
}
```

## Conformité et limitations connues {#conformance-defects}

La suite `core-tests/text/` épingle le contrat pour chaque sous-module :

| Sous-module | Statut | Suite de conformité et notes actuelles |
|---|---|---|
| `text/text` | **partial** | [core-tests/text/text](https://github.com/verum-lang/verum/tree/main/core-tests/text/text) — la levée d’ambiguïté de noms à portée `mount` entre `core.text.ParseError` et `core.cli.error.ParseError` reste limitée dans le code utilisateur AOT. |
| `text/char` | **partial** | [core-tests/text/char](https://github.com/verum-lang/verum/tree/main/core-tests/text/char) — la classification et l’encodage Unicode de base réussissent sous l’interpréteur ; quelques régressions de cas limites restent suivies. |
| `text/case_fold` | **stable** | [core-tests/text/case_fold](https://github.com/verum-lang/verum/tree/main/core-tests/text/case_fold) — le pliage de casse ASCII uniquement (sémantique SQLite `NOCASE` ; les octets non-ASCII passent inchangés) réussit sous l’interpréteur. |
| `text/builder` | **stable** | [core-tests/text/builder](https://github.com/verum-lang/verum/tree/main/core-tests/text/builder) — la construction incrémentale de texte réussit sous l’interpréteur. |
| `text/format` | **stable** | [core-tests/text/format](https://github.com/verum-lang/verum/tree/main/core-tests/text/format) — utilise des liaisons locales explicites de déréférencement pour les utilitaires de formatage sur `&Primitive` (voir ci-dessous). |
| `text/regex` | **stable** | [core-tests/text/regex](https://github.com/verum-lang/verum/tree/main/core-tests/text/regex) — la compilation, la recherche, la capture, le découpage et le remplacement d'expressions régulières en Verum pur réussissent sous l'interpréteur. |
| `text/tagged_literals` | **stable** | [core-tests/text/tagged_literals](https://github.com/verum-lang/verum/tree/main/core-tests/text/tagged_literals) — les validateurs structurels pour les littéraux étiquetés JSON, SQL et URI réussissent sous l'interpréteur. |
| `text/numeric/decimal` | **partial** | [core-tests/text/numeric/decimal](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/decimal) — la négation arithmétique et les opérations dépendantes restent partielles. |
| `text/numeric/bigint` | **stable** | [core-tests/text/numeric/bigint](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/bigint) — l'arithmétique entière en précision arbitraire réussit sous l'interpréteur. |
| `text/numeric/bigdecimal` | **partial** | [core-tests/text/numeric/bigdecimal](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/bigdecimal) — les constructeurs et gardes de signe réussissent ; l’addition et la multiplication restent partielles. |
| `text/numeric/rational` | **stable** | [core-tests/text/numeric/rational](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/rational) — l'arithmétique rationnelle réduite exacte réussit sous l'interpréteur. |
| `text/numeric/modular` | **stable** | [core-tests/text/numeric/modular](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/modular) — PGCD, exponentiation/inverse/racine carrée modulaire, primalité et CRT réussissent sous l'interpréteur. |

### Principales limitations du compilateur et du runtime {#highest-leverage-open-defects}

Deux limitations au niveau du compilateur affectent les utilisateurs de `core.text` :

| Domaine | Limitation actuelle |
|---|---|
| Résolution de noms à portée `mount` en AOT | Dans les compilations natives AOT, un `ParseError` non qualifié dans le code utilisateur peut entrer en collision entre `core.text.ParseError` et `core.cli.error.ParseError` ; qualifiez explicitement le chemin lorsque les deux modules sont montés. |
| Déréférencement automatique des primitives | Appeler directement une méthode à récepteur par valeur sur un paramètre `&Primitive` (`value.to_hex()`) peut passer les bits de référence au lieu du scalaire déréférencé ; `core.text.format` évite ce problème par des liaisons locales explicites. |

#### Contrat de formatage {#formatting-contract}

Les fonctions libres de la bibliothèque standard de la forme `public fn f(value: &Primitive)`
qui appellent une méthode à récepteur par valeur sur `value` matérialisent le
déréférencement via une liaison locale :

```verum
public fn format_hex(value: &Int) -> Text {
    let v: Int = *value;   // matérialise dans un registre Int neuf
    v.to_hex()
}
```

Appeler `value.to_hex()` directement passe le registre de référence CBGR au
lieu de la valeur `Int` déréférencée, et `(*value).to_hex()` se replie sur la
même forme de distribution dans l’interpréteur. Matérialiser
`let v: Int = *value;` garantit le passage propre de la valeur scalaire (même
motif que `format_lower_exp` et `format_upper_exp` via
`float_to_exp(*value, 6, false)`).

#### Contrat de distribution des méthodes primitives {#architectural-rule-pinned-by-the-b-close}

Les types primitifs qui partagent un même genre d’exécution NaN-boxed sous-jacent
(`Char → Int`, `Byte → Int`, `Float32 → Float`) exigent des gestionnaires
explicites de distribution de méthodes pour les méthodes à argument `&mut` dont
l’abaissement `@intrinsic("...")` ne se déclenche pas sur les sites d’appel de
méthode ordinaires côté utilisateur (comme `ch.encode_utf8(...)`), car la
distribution dynamique s’indexe sur le genre d’exécution du récepteur.

## Voir aussi {#see-also}

- [`base`](/fr/docs/stdlib/base) — protocoles `Display`, `Debug`, `FromStr`, `ToString`.
- [`io`](/fr/docs/stdlib/io) — `Read` / `Write` pour les E/S textuelles en flux.
- [`collections`](/fr/docs/stdlib/collections) — `Map<Text, V>`, `Set<Text>`.
- [Langage → types de raffinement](/fr/docs/language/refinement-types) — p. ex. `Email is Text { self.matches(rx#"^[^@]+@[^@]+$") }`.
