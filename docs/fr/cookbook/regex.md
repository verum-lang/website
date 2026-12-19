---
title: Correspondance par expressions régulières
description: "Expressions régulières vérifiées à la compilation — correspondance, captures, remplacement, itération, drapeaux, Unicode."
locale: "fr"
canonicalId: "cookbook/regex"
canonicalSha256: "b86931339ec79336"
slug: "/fr/docs/cookbook/regex"
---

# Regex {#regex}

:::danger{title="rx#&quot;...&quot; ne fonctionne pas aujourd’hui — utilisez Regex.new"}

Vérifié avec les deux écritures du même motif dans un seul programme :

```verum
Regex.new("abc")?.find("xabcy")     // Some(abc)   correct
rx#"abc".find("xabcy")              // None        FAUX, et silencieux
rx#"abc".is_match("xabcy")          // plante : déréférencement de pointeur nul
```

Le littéral passe le contrôle de types comme un `Regex` mais reste un simple
`Text` à l’exécution, si bien que `.find` se résout vers `Text.find` et cherche
le SUJET dans le MOTIF. L’indice révélateur est qu’inverser les deux fait que
cela « marche » : `rx#"xabcy".find("abc")` répond `Some(1)`, identique à
l’octet près à `"xabcy".find("abc")` sur une chaîne ordinaire.

**C’est silencieux sur l’appel courant.** Un motif testé sur une entrée qui ne
doit PAS correspondre renvoie la bonne réponse pour la mauvaise raison ;
l’échec n’apparaît que sur une entrée qui devrait correspondre.

En attendant la correction, construisez vos expressions régulières via le
constructeur, qui retourne un `Result` :

```verum
mount core.text.regex.{Regex};

match Regex.new("^[^@\s]+@[^@\s]+\.[^@\s]+$") {
    Result.Ok(rx)  => { if rx.is_match(input) { print("valid"); } }
    Result.Err(e)  => { print("bad pattern"); }
}
```

Chaque bloc `rx#` de cette page est écrit dans la syntaxe prévue et conservé
tel quel ; lisez-les comme la forme que vise l’API, et utilisez `Regex.new` dans
le code que vous exécutez.
:::

Toutes les expressions régulières en Verum ont vocation à passer par le littéral
étiqueté `rx#`, qui valide le motif à la **compilation**. Une expression
régulière invalide est une erreur de compilation, pas une exception à l’exécution.

Pour la grammaire lexicale complète de `rx#"..."`, consultez
[language/tagged-literals](/fr/docs/language/tagged-literals#pattern-matching).

## Correspondance de base {#basic-match}

```verum
let email = rx#"^[^@\s]+@[^@\s]+\.[^@\s]+$";

if email.is_match(input) {
    print("valid");
}
```

`matches` teste si l’entrée **entière** satisfait le motif (équivalent à une
correspondance ancrée). Pour une correspondance partielle, utilisez `is_match`.

```verum
rx#"error".is_match(line)           // true si la ligne contient "error"
rx#"^error".is_match(line)          // uniquement si la ligne commence par "error"
rx#"error$".is_match(line)          // uniquement si la ligne se termine par "error"
```

## Find — première correspondance {#find-first-match}

```verum
let date = rx#"(\d{4})-(\d{2})-(\d{2})";

if let Maybe.Some(m) = date.find(&text) {
    print(f"match at {m.start()}..{m.end()}: {m.as_str()}");
}
```

`find` retourne `Maybe<Match>` ; `Match` fournit :

- `.start() -> Int` — décalage en octets du début de la correspondance.
- `.end() -> Int` — décalage en octets juste après la correspondance.
- `.as_str() -> &Text` — la sous-chaîne correspondante.
- `.range() -> Range<Int>` — raccourci pour `start()..end()`.

## Captures {#captures}

```verum
if let Maybe.Some(caps) = date.captures(&"Event on 2026-04-15 today") {
    let year  = caps.get(1).unwrap().as_str();      // "2026"
    let month = caps.get(2).unwrap().as_str();      // "04"
    let day   = caps.get(3).unwrap().as_str();      // "15"
}
```

Groupes numérotés :

- `caps.get(0)` — la correspondance entière.
- `caps.get(n)` — le *n*-ième groupe de capture (indexation à partir de 1).
- `caps.len()` — nombre de groupes + 1 (pour la correspondance complète).

## Captures nommées {#named-captures}

:::danger{title="Non accepté par l’analyseur syntaxique — utilisez des groupes positionnels"}

`(?P<name>...)` comme `(?<name>...)` sont tous deux rejetés à la compilation,
tandis que `([0-9]{4})` est accepté. Le moteur ne déclare que des groupes de
capture positionnels, avec le groupe 0 pour la correspondance complète.

```verum
// prévu, et rejeté aujourd'hui
let pat = rx#"(?<year>\d{4})-(?<month>\d{2})-(?<day>\d{2})";

// accepté
let pat = rx#"(\d{4})-(\d{2})-(\d{2})";
```

`captures` retourne les groupes dans l’ordre : lisez-les donc par position.
:::

## Itérer sur toutes les correspondances {#iterate-all-matches}

```verum
// `find_all` renvoie une `List<Text>`, IMMÉDIATEMENT (non paresseuse) — il n'existe pas
// de `find_iter`, et les correspondances sont déjà des Text, donc pas de `.as_str()`.
let tokens = rx#"\w+";
for m in tokens.find_all(text) {
    print(f"token: {m}");
}

// `captures` renvoie `Maybe<List<Text>>` pour la PREMIÈRE correspondance seulement —
// le groupe 0 est la correspondance entière, 1.. sont les groupes. Il n'existe ni
// `captures_iter` ni objet `Captures` avec `.get(i)`.
let pairs = rx#"(\w+)\s*=\s*(\w+)";
match pairs.captures(config) {
    Maybe.Some(caps) => apply(caps[1], caps[2]),
    Maybe.None       => {}
}
```

:::caution{title="Aucune des deux n’est paresseuse, et il n’existe pas de captures sur toutes les correspondances"}

`Regex` se compose de `as_str` / `captures` / `find` / `find_all` / `is_match` /
`new` / `replace` / `replace_all` / `split`. `find_all` construit toute la
`List<Text>` avant de retourner, donc sur une grande entrée il alloue toutes les
correspondances, que vous les consommiez ou non — cette section prétendait
auparavant que les deux formes étaient paresseuses, ce qui constituait une
promesse de performance sur des méthodes qui n’existent pas.

Pour parcourir les captures de CHAQUE correspondance, vous devez actuellement
boucler vous-même : `find_all` pour les textes correspondants, puis `captures`
sur chacun d’eux.

:::

## Remplacer {#replace}

```verum
// Remplacer la première occurrence :
let first = rx#"\bfoo\b".replace(&s, "bar");

// Tout remplacer :
let all = rx#"\bfoo\b".replace_all(&s, "bar");

// Références de groupe dans le remplacement (numérotées) :
let reformat = rx#"(\d{4})-(\d{2})-(\d{2})".replace_all(&text, "$3/$2/$1");

// Groupes nommés dans le remplacement :
let rewritten = rx#"(?<year>\d{4})-(?<month>\d{2})"
    .replace_all(&text, "${month}-${year}");
```

### Remplacer avec une fonction {#replace-with-a-function}

Pour placer de la logique dans le remplacement :

```verum
let censored = rx#"\b\w{8,}\b".replace_all_with(&text, |m| {
    m.as_str().chars().map(|_| '*').collect<Text>()
});
```

La fermeture reçoit chaque `Match` et retourne le `Text` de remplacement.

## Découper {#split}

```verum
let sep = rx#"[\s,]+";
let tokens: List<Text> = sep
    .split(&text)
    .filter(|s| !s.is_empty())
    .map(|s| s.to_text())
    .collect();
```

`split` retourne un itérateur des sous-chaînes séparées par l’expression régulière.

### Découper avec une limite {#split-with-a-limit}

```verum
let first_three: List<Text> = sep.splitn(&text, 3).collect();
// Au plus 3 éléments ; tout texte restant se trouve dans le dernier.
```

## Comme prédicat de type {#as-a-type-predicate}

Voici la forme prévue par la conception, conservée telle quelle ici :

```verum
type Email  is Text { self.matches(rx#"^[^@\s]+@[^@\s]+\.[^@\s]+$") };
type UUIDv4 is Text { self.matches(rx#"^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$") };
type Slug   is Text { self.matches(rx#"^[a-z0-9]+(-[a-z0-9]+)*$") };
type Phone  is Text { self.matches(rx#"^\+?\d[\d\s-]{7,}$") };
```

:::warning{title="Rien de tout cela n’est appliqué aujourd’hui, et cette page affirmait auparavant le contraire"}

Vérifié — trois raisons distinctes, dont chacune suffit à elle seule :

* `Text.matches(&self, pattern: &Text) -> TextMatches` prend un **`Text`** et
  retourne un **itérateur**, pas un `Bool`. Ce n’est pas un prédicat, et il ne
  prend pas d’expression régulière.
* `rx#"..."` est un `Text` à l’exécution (voir l’encadré en haut de page), donc
  l’argument n’est pas non plus une expression régulière.
* Un prédicat de raffinement qui APPELLE une fonction n’est pas décidé par le
  solveur — il compile avec un `W0500` indiquant que la contrainte n’est pas
  appliquée. Cet avertissement est le signal honnête ; le type admet toujours
  n’importe quelle valeur.

La ligne `Slug` ci-dessus a également perdu son `(?:` : les groupes non
capturants sont rejetés par l’analyseur du moteur. Un groupe ordinaire `(` fait
le même travail ici et est accepté.

Vérifiez la première raison par vous-même — la déclaration indique ce qu’elle
prend et ce qu’elle retourne :

```bash
grep -n 'public fn matches' core/text/text.vr
```

Validez dans le code en attendant que cela soit disponible — construisez l’expression
régulière avec `Regex.new` et vérifiez son `is_match` à la frontière où la
valeur entre dans votre programme.
:::

## Drapeaux {#flags}

:::danger{title="Le moteur n’accepte aucun drapeau en ligne"}

Chacun de ceux-ci est REJETÉ par l’analyseur de motifs — vérifié via
`Regex.new`, avec un motif sans drapeau comme témoin :

| écrit | verdict |
|---|---|
| `(?i)hello` | rejeté à la compilation |
| `(?m)^start` | rejeté à la compilation |
| `(?s).` | rejeté à la compilation |
| `(?x)…` | rejeté à la compilation |
| `(?-u)\d+` | rejeté à la compilation |
| `hello` (témoin) | correspond |

Exécutez-le vous-même — le témoin de la dernière ligne permet de distinguer
« le drapeau n’est pas pris en charge » de « le banc d’essai est cassé » :

```verum
mount core.text.regex.{Regex};

fn probe(pat: Text, subj: Text) {
    match Regex.new(pat) {
        Result.Ok(r)  => { print(f"{pat} -> {r.is_match(subj)}"); }
        Result.Err(_) => { print(f"{pat} -> rejected at compile"); }
    }
}

fn main() {
    probe("(?i)hello", "HELLO");
    probe("hello", "hello");       // le témoin
}
```

Les groupes non capturants `(?:…)` sont également rejetés ; un simple groupe
`(…)` est accepté et produit le même effet lorsque vous n’avez pas besoin de
la capture.

Ce que le moteur prend effectivement en charge, d’après sa propre déclaration :
les littéraux et littéraux échappés, les classes de caractères avec intervalles
et négation, les quantificateurs avides `*` `+` `?` `{m}` `{m,}` `{m,n}` sur
tout atome y compris les groupes, l’alternance `|` au premier niveau et dans
les groupes, les ancres `^` et `$`, et les groupes de capture positionnels.
`\d` `\w` `\s` et leurs négations sont **ASCII**, et `.` correspond à tout
octet sauf un saut de ligne.

Pour l’insensibilité à la casse, passez le sujet en minuscules avant la
recherche, ou écrivez explicitement les alternatives dans la classe : `[Hh]ello`.
:::

## Prise en charge Unicode {#unicode-support}

:::danger{title="Il n’y en a aucune — le moteur est orienté octets et ses classes sont ASCII"}

Cette section affirmait auparavant le contraire.

```verum
Regex.new("\\w+")?.is_match("привет")   // false
Regex.new("\\w+")?.is_match("abc")      // true   — le témoin
Regex.new("\\p{L}+")                    // rejeté à la compilation
```

`\d` `\w` `\s` et leurs négations sont ASCII ; `.` correspond à tout octet sauf
un saut de ligne. Toute forme `\p{...}` / `\P{...}` est rejetée par l’analyseur,
tout comme `(?-u)` — il n’y a pas de mode Unicode à désactiver.

Faites correspondre du texte non-ASCII en écrivant explicitement les octets ou les
caractères souhaités dans une classe, ou en filtrant l’entrée avant qu’elle
n’atteigne l’expression régulière.
:::

## Groupes non capturants {#non-capturing-groups}

:::danger{title="(?:...) est rejeté par l’analyseur syntaxique"}

`(?:abc)+` est refusé à la compilation alors que `(abc)+` est accepté. Lorsque
vous n’avez pas besoin de la capture, utilisez un groupe ordinaire et ignorez-le
— l’alternance et le quantificateur se comportent à l’identique.

```verum
// prévu, et rejeté aujourd'hui
let words = rx#"(?:word1|word2|word3)";

// accepté
let words = rx#"(word1|word2|word3)";
```
:::

## Lookaround {#lookaround}

:::danger{title="Aucun lookaround n’est accepté, et l’affirmation de linéarité était également erronée"}

`(?=...)`, `(?!...)`, `(?<=...)` et `(?<!...)` sont tous rejetés à la
compilation.

Cette section affirmait aussi que le lookaround « maintient le moteur linéaire
(classe RE2) — aucun retour arrière catastrophique n’est possible ». La
propre déclaration du moteur dit l’inverse : il s’agit d’un moteur à retour
arrière (backtracking) dont le pire cas est exponentiel, comme tout backtracker.
Traitez en conséquence tout motif exécuté sur une entrée non fiable.

Les deux affirmations se vérifient chacune en une commande :

```bash
# le verdict de l'analyseur — exécutez la sonde de l'encadré Drapeaux avec "foo(?=bar)"
# les propres mots du moteur sur sa complexité :
grep -n 'backtrack' core/text/regex_engine.vr
```

Exprimez le contexte environnant comme partie de la correspondance puis rognez-le
ensuite, ou scindez la décision en deux correspondances.
:::

## Substitution dans un constructeur {#substitution-in-a-builder}

:::caution{title="Le remplacement par fermeture n’est pas disponible"}
Il n’existe ni `RegexReplaceBuilder`, ni `with_closure`, ni `replace_all_with`.
`Regex` propose deux remplacements et tous deux prennent une **chaîne** de
remplacement :

```verum
rx.replace(text, replacement)        // première correspondance
rx.replace_all(text, replacement)    // toutes les correspondances
```

Pour un calcul par correspondance, itérez vous-même sur les correspondances et
construisez la sortie — le moteur n’appellera pas votre code en rappel.
:::

Utile pour les transformations de casse, le balisage englobant ou les
réécritures sensibles au contexte.

## Notes de performance {#performance-notes}

Vérifié par rapport à la déclaration du moteur lui-même et à
`core/text/regex.vr`. Trois des cinq affirmations que cette section contenait
auparavant étaient fausses, et toutes trois étaient fausses dans un sens
préjudiciable au lecteur.

- **La compilation a lieu à chaque appel, pas une seule fois.** Chaque méthode
  passe le motif brut au moteur, qui le réanalyse. Lier l’expression régulière
  à un `const` ou à un `static` stocke le motif, pas un programme compilé — la
  section recommandait auparavant cela comme accélération et cela n’apporte rien.
- **C’est un BACKTRACKER, pas RE2.** Le moteur déclare « pire cas exponentiel
  comme tout backtracker » ; le corpus de conformité et les motifs de validation
  courants sont quasi linéaires, ce qui ne constitue pas une garantie.
  **N’exécutez pas de motif provenant d’une source non fiable, et soyez prudent
  avec les quantificateurs imbriqués sur des entrées non fiables.**
- **ASCII, pas Unicode.** Voir la section Unicode ci-dessus.
- **Préférez les correspondances littérales** : si vous avez simplement besoin de
  « contient » ou « commence par », utilisez `Text.contains` / `Text.starts_with`.
  Ce conseil reste valable ; le chiffre « 10× plus rapide » qui l’accompagnait
  est retiré, car rien dans le dépôt ne le mesure.

## Pièges courants {#pitfalls}

### Échappement des métacaractères {#metacharacter-escaping}

En mode brut multiligne (`rx#"""..."""`), les barres obliques inverses n’ont
pas besoin d’être doublées :

```verum
rx#"""\d+"""                   // correspond à un ou plusieurs chiffres
rx#"\d+"                        // identique, sur une seule ligne
```

Dans `rx#"..."` entre guillemets simples, les barres obliques inverses suivent
les règles habituelles d’échappement des chaînes, donc `\\d+` devient `\d+`
après traitement. Privilégiez les guillemets triples pour les motifs complexes.

### Ancrage {#anchoring}

- `rx#"\d+"` — correspond **partout** où apparaissent des chiffres.
- `rx#"^\d+$"` — correspond **uniquement** si toute la chaîne est constituée de chiffres.
- `rx#"^\d+"` — correspond uniquement si des chiffres apparaissent au début.

Utilisez `matches()` pour la chaîne complète, `is_match()` pour n’importe où.

### N’utilisez pas de regex pour analyser du HTML/JSON/SQL {#don-t-use-regex-for-html-json-sql-parsing}

Utilisez plutôt les littéraux étiquetés (`html#`, `json#`, `sql#`) — ils
analysent avec de véritables grammaires, gèrent correctement l’imbrication et les
commentaires, et offrent un accès typé. Les regex servent aux motifs réellement
réguliers.

### `\b` est sensible à Unicode {#b-is-unicode-aware}

Par défaut, `\b` utilise les frontières de mots Unicode ; c’est plus lent que
l’ASCII seul. Utilisez `(?-u)\b` si vous savez que votre entrée est ASCII.

### Avide par défaut {#greedy-by-default}

`rx#"<.+>"` correspond *autant que possible* — dans `<a><b>`, il correspond à
toute la chaîne. Utilisez `<.+?>` pour un quantificateur non avide, ou `<[^>]+>`
pour une exclusion par classe de caractères.

## Voir aussi {#see-also}

- **[language/tagged-literals](/fr/docs/language/tagged-literals)** —
  la famille `rx#`.
- **[`stdlib/text`](/fr/docs/stdlib/text)** — `Regex`, `Match`,
  `Captures`, `RegexBuilder`.
- **[Validation](/fr/docs/cookbook/validation)** — validation basée sur les
  raffinements intégrant des vérifications par regex.
- **[Motifs de raffinement](/fr/docs/cookbook/refinements)** — expressions
  régulières dans les raffinements.
