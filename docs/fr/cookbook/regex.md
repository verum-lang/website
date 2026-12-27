---
title: Correspondance par expressions régulières
description: "Expressions régulières avec core.text.regex — correspondance, recherche, captures, remplacement, découpage et syntaxe prise en charge."
locale: "fr"
canonicalId: "cookbook/regex"
canonicalSha256: "d6dddd2a6f34073d"
slug: "/fr/docs/cookbook/regex"
---

# Regex {#regex}

Les expressions régulières en Verum résident dans `core.text.regex`. Construisez
un motif compilé avec `Regex.new(pattern)`, qui valide la syntaxe et compile une
seule fois un programme de correspondance réutilisable `RxProg`, en retournant
`Result<Regex, RegexError>`.

:::caution{title="Utilisez Regex.new plutôt que les littéraux rx# dans le code exécutable"}

Le littéral étiqueté `rx#"..."` passe le contrôle de types comme un `Regex`,
mais s’abaisse en une simple constante `Text` à l’exécution plutôt que
d’appeler `Regex.new`. Appeler `.find` sur un littéral `rx#"..."` renvoie donc
vers `Text.find` (cherchant le sujet dans le motif), et `.is_match` échoue à
l’exécution.

Construisez toujours les motifs avec `Regex.new` dans le code exécutable :

```verum
mount core.text.regex.{Regex};

fn check_email(input: Text) {
    match Regex.new("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$") {
        Result.Ok(rx) => {
            if rx.is_match(input) {
                print("valid");
            }
        }
        Result.Err(e) => {
            print(f"bad pattern: {e}");
        }
    }
}
```

Pour la grammaire lexicale des littéraux étiquetés, consultez
[language/tagged-literals](/fr/docs/language/tagged-literals#pattern-matching).
:::

## Démarrage rapide {#quick-start}

Compilez des expressions régulières avec `Regex.new` et testez des
correspondances sur des chaînes d’entrée :

```verum
mount core.text.regex.{Regex};

fn main() {
    let email = Regex.new("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$").unwrap();
    assert(email.is_match("dev@verum-lang.org"));
    assert(!email.is_match("not-an-email"));

    let digits = Regex.new("^[0-9]+$").unwrap();
    assert(digits.is_match("2026"));
    assert(!digits.is_match("2026a"));
    print("regex ok");
}
```

## Correspondance de base {#basic-match}

`is_match` teste si le motif correspond n’importe où dans le `Text` d’entrée.
Ancrez avec `^` et `$` pour exiger une correspondance sur la chaîne entière.

```verum
mount core.text.regex.{Regex};

fn check_lines(line: Text) -> Result<Bool, Text> {
    let anywhere = Regex.new("error").map_err(|e| e.message)?;
    let at_start = Regex.new("^error").map_err(|e| e.message)?;
    let at_end = Regex.new("error$").map_err(|e| e.message)?;
    let exact = Regex.new("^error$").map_err(|e| e.message)?;

    let _a = anywhere.is_match(line.clone());  // true si la ligne contient "error"
    let _b = at_start.is_match(line.clone());  // true si la ligne commence par "error"
    let _c = at_end.is_match(line.clone());    // true si la ligne se termine par "error"
    Result.Ok(exact.is_match(line))            // true uniquement si la ligne vaut "error"
}
```

## Recherche — première correspondance {#find-first-match}

`find` retourne `Maybe<Text>` contenant la première sous-chaîne correspondante,
ou `Maybe.None` lorsqu’il n’existe aucune correspondance :

```verum
mount core.text.regex.{Regex};

fn first_date(text: Text) {
    let date = Regex.new("(\\d{4})-(\\d{2})-(\\d{2})").unwrap();
    if let Maybe.Some(matched) = date.find(text) {
        print(f"matched date: {matched}");
    }
}
```

## Captures {#captures}

`captures` exécute le motif sur `text` et retourne `Maybe<List<Text>>` pour la
première correspondance :

- `caps[0]` — la correspondance entière.
- `caps[i]` (pour `i >= 1`) — le *i*-ième groupe de capture positionnel
  (indexé à partir de 1).
- Les groupes optionnels n’ayant pas participé apparaissent sous forme de
  valeurs `Text` vides (`""`).

```verum
mount core.text.regex.{Regex};

fn parse_date(text: Text) {
    let date = Regex.new("(\\d{4})-(\\d{2})-(\\d{2})").unwrap();
    if let Maybe.Some(caps) = date.captures(text) {
        let year = caps[1];   // par ex. "2026"
        let month = caps[2];  // par ex. "04"
        let day = caps[3];    // par ex. "15"
        print(f"{year}/{month}/{day}");
    }
}
```

## Captures nommées {#named-captures}

Les groupes de capture nommés (`(?<name>...)` et `(?P<name>...)`) sont rejetés
par l’analyseur de motifs. Le moteur ne prend en charge que les groupes de
capture positionnels, avec le groupe `0` pour la correspondance entière et
`1..N` pour les groupes entre parenthèses lus par indice dans la `List<Text>`
retournée par `captures`.

## Itérer sur toutes les correspondances {#iterate-all-matches}

`find_all` parcourt immédiatement toute l’entrée et retourne chaque
correspondance sans chevauchement sous forme de `List<Text>` :

```verum
mount core.text.regex.{Regex};

fn print_tokens(text: Text) {
    let tokens = Regex.new("\\w+").unwrap();
    for token in tokens.find_all(text) {
        print(f"token: {token}");
    }
}
```

`Regex` expose neuf méthodes : `new`, `is_match`, `find`, `find_all`,
`captures`, `replace`, `replace_all`, `split` et `as_str`. `find_all` comme
`split` allouent une `List<Text>` de manière gloutonne, et `captures` retourne
les groupes pour la première correspondance uniquement. Pour extraire les
groupes de capture de chaque correspondance, exécutez `find_all` puis appelez
`captures` sur chaque sous-chaîne correspondante.

## Remplacer {#replace}

`replace` réécrit la première correspondance et `replace_all` réécrit chaque
correspondance sans chevauchement. Toutes deux acceptent un `Text` de
remplacement prenant en charge les références arrière de capture positionnelle
indexées à partir de 1 (`$1`, `$2`, ...) :

```verum
mount core.text.regex.{Regex};

fn rewrite_examples(input: Text, date_text: Text) {
    let word = Regex.new("foo").unwrap();
    let _first = word.replace(input.clone(), "bar");
    let _all = word.replace_all(input, "bar");

    let date = Regex.new("(\\d{4})-(\\d{2})-(\\d{2})").unwrap();
    let _reformatted = date.replace_all(date_text, "$3/$2/$1");
}
```

### Logique de remplacement personnalisée {#custom-replacement-logic}

`Regex` fournit uniquement un remplacement fondé sur des chaînes (`replace` et
`replace_all`) ; il n’existe pas de rappel de remplacement par fermeture. Pour
des réécritures calculées par correspondance, itérez sur les correspondances
retournées par `find_all` (ou `captures`) et assemblez la chaîne de sortie en
code Verum.

## Découper {#split}

`split` partitionne l’entrée à chaque correspondance et retourne une
`List<Text>` :

```verum
mount core.text.regex.{Regex};

fn split_fields(text: Text) -> List<Text> {
    let sep = Regex.new("[\\s,]+").unwrap();
    let mut tokens: List<Text> = List.new();
    for part in sep.split(text) {
        if !part.is_empty() {
            tokens.push(part);
        }
    }
    tokens
}
```

## Valider des chaînes en entrée {#validating-input-strings}

`Text.matches` itère sur les occurrences littérales de `Text` plutôt que
d’évaluer un prédicat d’expression régulière, et la vérification des
raffinements à la compilation ne décharge pas d’appels arbitraires à des
fonctions d’exécution dans les prédicats. Validez les chaînes structurées aux
frontières du programme en construisant un `Regex` avec `Regex.new` et en
testant `is_match` :

```verum
mount core.text.regex.{Regex};

fn is_valid_slug(candidate: Text) -> Bool {
    let slug = Regex.new("^[a-z0-9]+(-[a-z0-9]+)*$").unwrap();
    slug.is_match(candidate)
}
```

## Syntaxe de motifs et drapeaux pris en charge {#supported-pattern-syntax-and-flags}

L’analyseur de motifs dans `core.text.regex_engine` accepte :

- Les littéraux et littéraux échappés (`\.`, `\$`, `\\`, `\n`, `\t`, `\r`).
- Les classes de caractères `[a-z]` et classes niées `[^...]` avec intervalles
  et échappements internes à la classe.
- Les classes abrégées ASCII `\d`, `\w`, `\s` et leurs négations `\D`, `\W`,
  `\S`.
- `.` correspondant à tout octet sauf `\n`.
- Les quantificateurs avides `*`, `+`, `?`, `{m}`, `{m,}`, `{m,n}` sur tout
  atome, y compris les groupes de capture (avec sémantique de capture de la
  dernière répétition et protection contre les répétitions de largeur nulle).
- L’alternance `|` au premier niveau et à l’intérieur des groupes (le plus à
  gauche d’abord).
- Les ancres de ligne `^` et `$`.
- Les groupes de capture positionnels `(...)`.

Les constructions mal formées ou non prises en charge retournent
`Result.Err(RegexError)` en indiquant le décalage en octets où l’analyse s’est
arrêtée.

:::caution{title="Les drapeaux en ligne ne sont pas pris en charge"}

Les directives de drapeaux en ligne (`(?i)`, `(?m)`, `(?s)`, `(?x)`, `(?-u)`)
sont rejetées par `Regex.new` :

| Motif | Résultat |
|---|---|
| `(?i)hello` | `Result.Err` (rejeté) |
| `(?m)^start` | `Result.Err` (rejeté) |
| `(?s).` | `Result.Err` (rejeté) |
| `(?x)a b` | `Result.Err` (rejeté) |
| `(?-u)\d+` | `Result.Err` (rejeté) |
| `hello` | `Result.Ok` (correspond) |

Pour une correspondance insensible à la casse, normalisez la casse de l’entrée
avant la recherche ou énumérez les alternatives dans une classe de caractères
telle que `[Hh]ello`.
:::

## Prise en charge Unicode {#unicode-support}

Le moteur d’expressions régulières en Verum pur est **orienté octets** et ses
classes abrégées (`\d`, `\w`, `\s`, `\D`, `\W`, `\S`) sont **uniquement
ASCII**. Les classes de propriétés Unicode (`\p{...}`, `\P{...}`) sont rejetées
par `Regex.new`, et `.` correspond à n’importe quel octet unique autre que `\n`.

```verum
mount core.text.regex.{Regex};

fn ascii_demo() {
    let word = Regex.new("\\w+").unwrap();
    assert(!word.is_match("привет"));
    assert(word.is_match("abc"));
}
```

Pour une correspondance non-ASCII, utilisez des littéraux explicites ou
normalisez / classifiez les caractères avant d’appeler le moteur d’expressions
régulières.

## Groupes non capturants {#non-capturing-groups}

Les groupes non capturants `(?:...)` sont rejetés par l’analyseur de motifs.
Utilisez des groupes entre parenthèses ordinaires `(...)` pour regrouper une
alternance ou des quantificateurs lorsque vous n’avez pas besoin de la valeur
capturée :

```verum
mount core.text.regex.{Regex};

let words = Regex.new("(word1|word2|word3)").unwrap();
```

## Lookaround {#lookaround}

Les assertions de recherche avant et arrière (*lookahead* et *lookbehind* :
`(?=...)`, `(?!...)`, `(?<=...)`, `(?<!...)`) sont rejetées par `Regex.new`.
Exprimez le contexte environnant comme partie de la correspondance puis
extrayez le groupe de capture interne, ou scindez la vérification en deux
correspondances.

## Notes de performance {#performance-notes}

- **Compilé une seule fois dans `Regex.new`.** `Regex.new` analyse le motif une
  seule fois dans un programme interne `RxProg` ; chaque méthode emprunte
  `&self.program` sans réanalyser. Construisez les valeurs `Regex` une seule
  fois et réutilisez-les pour des recherches répétées.
- **Complexité par retour arrière.** Le moteur est un analyseur à retour
  arrière (*backtracking*) dont le temps dans le pire cas est exponentiel sur
  les motifs comportant des quantificateurs imbriqués ou ambigus. Évitez
  d’exécuter des motifs non fiables ou des quantificateurs imbriqués sur des
  entrées non fiables.
- **Correspondance ASCII orientée octets.** Les classes abrégées correspondent
  à des plages d’octets ASCII.
- **Préférez les opérations littérales sur `Text`.** Pour tester la présence
  d’une sous-chaîne fixe ou d’un préfixe, préférez `Text.contains`,
  `Text.starts_with` ou `Text.ends_with` à la construction d’une expression
  régulière.

## Pièges courants {#pitfalls}

### Échappement des métacaractères {#metacharacter-escaping}

À l’intérieur des littéraux de chaîne ordinaires (`"..."`), les barres obliques
inverses suivent les règles d’échappement des chaînes ; les échappements
d’expressions régulières requièrent donc des barres obliques inverses doublées
(`"\\d+"`, `"\\s+"`, `"\\."`).

### Ancrage {#anchoring}

- `Regex.new("\\d+")` correspond aux chiffres **n’importe où** dans la chaîne.
- `Regex.new("^\\d+$")` correspond **uniquement** lorsque la chaîne entière
  est composée de chiffres.
- `Regex.new("^\\d+")` correspond uniquement lorsque des chiffres apparaissent
  au début.

### Formats structurés {#structured-formats}

N’analysez pas de HTML, de JSON ou de SQL imbriqués avec des expressions
régulières. Utilisez des analyseurs dédiés ou les décodeurs structurés de la
bibliothèque standard pour les grammaires récursives.

### Quantificateurs avides {#greedy-quantifiers}

Les quantificateurs (`*`, `+`, `?`, `{m,n}`) sont avides — `"<.+>"` correspond
du premier `<` jusqu’au dernier `>` sur `"<a><b>"`. Restreignez plutôt la classe
de caractères, par exemple `"<[^>]+>"`.

## Voir aussi {#see-also}

- **[language/tagged-literals](/fr/docs/language/tagged-literals)** — syntaxe
  lexicale des littéraux étiquetés incluant `rx#`.
- **[`stdlib/text`](/fr/docs/stdlib/text)** — opérations sur `Text` et `Regex`.
- **[Validation](/fr/docs/cookbook/validation)** — schémas de validation aux
  frontières.
- **[Motifs de raffinement](/fr/docs/cookbook/refinements)** — types de
  raffinement pour les valeurs de domaine validées.
