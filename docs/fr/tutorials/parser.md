---
sidebar_position: 5
title: "Écrire un parseur de zéro"
description: "Analyse syntaxique par combinateurs avec des tranches &Text et des résultats typés par raffinement."
locale: "fr"
canonicalId: "tutorials/parser"
canonicalSha256: "169dbbd4546684e5"
slug: "/fr/docs/tutorials/parser"
---

# Écrire un parseur de zéro {#write-a-parser-from-scratch}

**Durée : 45 minutes. Prérequis : [Tour du langage](/fr/docs/getting-started/tour),
[Motifs](/fr/docs/language/patterns).**

Nous allons construire un parseur pour un minuscule langage d'expressions :

```
expr   = term { ('+' | '-') term }
term   = factor { ('*' | '/') factor }
factor = number | '(' expr ')'
number = integer | float
```

En chemin, nous allons :

- Représenter le parseur comme un type fonction `fn(&Text, Int) -> Maybe<(T, Int)>`
  où le curseur est un décalage en octets UTF-8.
- Construire des combinateurs (`map`, `alt`, `seq`, `many`, `opt`).
- Exporter une hiérarchie de modules `parser` propre.
- Ajouter des tests unitaires et des tests par propriétés sous `tests/`, ainsi qu'un petit REPL.

## 1. Les types et la racine du module {#1-the-types-and-module-root}

`src/parser/types.vr` :

```verum
/// Un parseur consomme l'entrée à partir du décalage en octets UTF-8 `pos` et
/// renvoie `Maybe.Some((value, new_pos))` ou `Maybe.None` en cas de non-correspondance.
public type Parser<T> is fn(input: &Text, pos: Int) -> Maybe<(T, Int)>;

/// Notre AST.
public type Expr is
    | Num(Float)
    | Add  { public left: Heap<Expr>, public right: Heap<Expr> }
    | Sub  { public left: Heap<Expr>, public right: Heap<Expr> }
    | Mul  { public left: Heap<Expr>, public right: Heap<Expr> }
    | Div  { public left: Heap<Expr>, public right: Heap<Expr> };

/// Les erreurs d'analyse portent la position en octets + la description attendue.
public type ParseError is { public pos: Int, public expected: Text };
```

`src/parser/mod.vr` réexporte la surface publique du module `parser` :

```verum
public mount self.types.*;
public mount self.atoms.*;
public mount self.combinators.*;
public mount self.grammar.parse;
public mount self.eval.eval;
```

## 2. Combinateurs atomiques {#2-atomic-combinators}

`Text.len()` renvoie la longueur en octets UTF-8, `Text.char_at(byte_pos)`
décode le scalaire à une frontière d'octets UTF-8 (renvoyant `Maybe.None` en
fin d'entrée ou au milieu d'un point de code), `Char.len_utf8()` donne sa
largeur en octets, et `Text.slice(start, end)` découpe par plage d'octets.
Maintenir `pos` systématiquement en octets UTF-8 rend chaque combinateur sûr sur
toute entrée Unicode arbitraire.

`src/parser/atoms.vr` :

```verum
mount super.types.Parser;

/// Reconnaître exactement un unique caractère.
public fn char(c: Char) -> Parser<Char> {
    move |input, pos| {
        match input.char_at(pos) {
            Maybe.Some(ch) if ch == c => Maybe.Some((ch, pos + ch.len_utf8())),
            _ => Maybe.None,
        }
    }
}

/// Reconnaître tout caractère satisfaisant le prédicat.
public fn satisfy(pred: fn(Char) -> Bool) -> Parser<Char> {
    move |input, pos| {
        match input.char_at(pos) {
            Maybe.Some(ch) if pred(ch) => Maybe.Some((ch, pos + ch.len_utf8())),
            _ => Maybe.None,
        }
    }
}

/// Reconnaître une suite d'espaces blancs (éventuellement vide).
public fn whitespace() -> Parser<()> {
    |input, pos| {
        let mut p = pos;
        while let Maybe.Some(ch) = input.char_at(p) {
            if !ch.is_whitespace() { break; }
            p += ch.len_utf8();
        }
        Maybe.Some(((), p))
    }
}

/// Reconnaître un mot-clé précis (correspondance exacte non vide).
public fn keyword(k: &Text) -> Parser<Text> {
    let k = k.clone();
    move |input, pos| {
        let end = pos + k.len();
        if end <= input.len() && input.slice(pos, end) == k {
            Maybe.Some((k.clone(), end))
        } else {
            Maybe.None
        }
    }
}
```

### Parseur de nombres {#number-parser}

Ajoutez `number` à `src/parser/atoms.vr` :

```verum
public fn number() -> Parser<Float> {
    |input, pos| {
        let start = pos;
        let mut p = pos;

        // Signe optionnel
        if let Maybe.Some(c) = input.char_at(p) {
            if c == '-' || c == '+' { p += c.len_utf8(); }
        }

        // Chiffres avant la virgule décimale
        let int_start = p;
        while let Maybe.Some(c) = input.char_at(p) {
            if !c.is_ascii_digit() { break; }
            p += c.len_utf8();
        }
        if p == int_start { return Maybe.None; }

        // Point décimal optionnel + chiffres suivants
        if input.char_at(p) == Maybe.Some('.') {
            p += 1;
            while let Maybe.Some(c) = input.char_at(p) {
                if !c.is_ascii_digit() { break; }
                p += c.len_utf8();
            }
        }

        let text = input.slice(start, p);
        text.parse_float().ok().map(|f| (f, p))
    }
}
```

## 3. Combinateurs de combinaison {#3-combinator-combinators}

`src/parser/combinators.vr` :

```verum
mount super.types.Parser;

/// Transformer la valeur analysée.
public fn map<A, B>(p: Parser<A>, f: fn(A) -> B) -> Parser<B> {
    move |input, pos| p(input, pos).map(|(v, p)| (f(v), p))
}

/// Essayer `a` ; en cas d'échec, essayer `b` à la même position.
public fn alt<T>(a: Parser<T>, b: Parser<T>) -> Parser<T> {
    move |input, pos| match a(input, pos) {
        Maybe.Some(r) => Maybe.Some(r),
        Maybe.None    => b(input, pos),
    }
}

/// Séquence : exécuter `a`, puis `b` à sa fin.
public fn seq<A, B>(a: Parser<A>, b: Parser<B>) -> Parser<(A, B)> {
    move |input, pos| {
        let (va, p1) = a(input, pos)?;
        let (vb, p2) = b(input, p1)?;
        Maybe.Some(((va, vb), p2))
    }
}

/// Séquence, en ne conservant que la valeur de gauche.
public fn left<A, B>(a: Parser<A>, b: Parser<B>) -> Parser<A> {
    map(seq(a, b), |(av, _)| av)
}

/// Séquence, en ne conservant que la valeur de droite.
public fn right<A, B>(a: Parser<A>, b: Parser<B>) -> Parser<B> {
    map(seq(a, b), |(_, bv)| bv)
}

/// Zéro ou plusieurs occurrences.
public fn many<T>(p: Parser<T>) -> Parser<List<T>> {
    move |input, mut pos| {
        let mut out = [];
        loop {
            match p(input, pos) {
                Maybe.Some((v, new_pos)) => {
                    out.push(v);
                    pos = new_pos;
                }
                Maybe.None => break,
            }
        }
        Maybe.Some((out, pos))
    }
}

/// Une ou plusieurs occurrences.
public fn many1<T>(p: Parser<T>) -> Parser<List<T>> {
    move |input, pos| {
        let (first, p1) = p(input, pos)?;
        let (rest, p2) = many(p)(input, p1)?;
        let mut out = [first];
        out.extend(rest.into_iter());
        Maybe.Some((out, p2))
    }
}

/// Optionnel.
public fn opt<T>(p: Parser<T>) -> Parser<Maybe<T>> {
    move |input, pos| match p(input, pos) {
        Maybe.Some((v, new_pos)) => Maybe.Some((Maybe.Some(v), new_pos)),
        Maybe.None               => Maybe.Some((Maybe.None,    pos)),
    }
}

/// Entourer par un jeton, en écartant les délimiteurs.
public fn between<A, B, T>(open: Parser<A>, p: Parser<T>, close: Parser<B>) -> Parser<T> {
    right(open, left(p, close))
}

/// Analyser `p` séparé par `sep`, au moins une fois.
public fn sep_by1<T, S>(p: Parser<T>, sep: Parser<S>) -> Parser<List<T>> {
    move |input, pos| {
        let (first, p1) = p(input, pos)?;
        let rest_parser = many(right(sep, p));
        let (rest, p2) = rest_parser(input, p1)?;
        let mut out = [first];
        out.extend(rest.into_iter());
        Maybe.Some((out, p2))
    }
}
```

## 4. La grammaire {#4-the-grammar}

`src/parser/grammar.vr` :

```verum
mount super.types.{Expr, ParseError, Parser};
mount super.atoms.{char, number, whitespace};
mount super.combinators.{alt, left, map, right};

/// Expression : term ((+|-) term)*
public fn expr() -> Parser<Expr> {
    let add_op = map(right(whitespace(), char('+')), |_| "add");
    let sub_op = map(right(whitespace(), char('-')), |_| "sub");
    let op     = alt(add_op, sub_op);

    move |input, pos| {
        let (first, mut p) = term()(input, pos)?;
        let mut acc = first;
        loop {
            let ws = whitespace()(input, p).unwrap();
            p = ws.1;
            match op(input, p) {
                Maybe.Some((which, np)) => {
                    let (rhs, rp) = term()(input, np)?;
                    acc = match which.as_str() {
                        "add" => Expr.Add { left: Heap.new(acc), right: Heap.new(rhs) },
                        "sub" => Expr.Sub { left: Heap.new(acc), right: Heap.new(rhs) },
                        _     => unreachable(),
                    };
                    p = rp;
                }
                Maybe.None => break,
            }
        }
        Maybe.Some((acc, p))
    }
}

/// Terme : factor ((*|/) factor)*
public fn term() -> Parser<Expr> {
    move |input, pos| {
        let (first, mut p) = factor()(input, pos)?;
        let mut acc = first;
        loop {
            let (_, ws_p) = whitespace()(input, p).unwrap();
            let mul_op = char('*');
            let div_op = char('/');
            match alt(map(mul_op, |_| "mul"), map(div_op, |_| "div"))(input, ws_p) {
                Maybe.Some((which, np)) => {
                    let (rhs, rp) = factor()(input, np)?;
                    acc = match which.as_str() {
                        "mul" => Expr.Mul { left: Heap.new(acc), right: Heap.new(rhs) },
                        "div" => Expr.Div { left: Heap.new(acc), right: Heap.new(rhs) },
                        _     => unreachable(),
                    };
                    p = rp;
                }
                Maybe.None => break,
            }
        }
        Maybe.Some((acc, p))
    }
}

/// Facteur : number | '(' expr ')'
public fn factor() -> Parser<Expr> {
    move |input, pos| {
        let (_, p1) = whitespace()(input, pos).unwrap();
        if input.char_at(p1) == Maybe.Some('(') {
            let (e, p2) = right(char('('), left(expr(), right(whitespace(), char(')'))))(input, p1)?;
            Maybe.Some((e, p2))
        } else {
            map(number(), |n| Expr.Num(n))(input, p1)
        }
    }
}

/// Niveau supérieur : analyser une entrée complète ; renvoyer une erreur avec la position en octets en cas d'échec.
public fn parse(input: &Text) -> Result<Expr, ParseError> {
    match expr()(input, 0) {
        Maybe.Some((e, p)) => {
            // Consommer les espaces blancs de fin
            let (_, end) = whitespace()(input, p).unwrap();
            if end == input.len() {
                Result.Ok(e)
            } else {
                Result.Err(ParseError { pos: end, expected: "end of input" })
            }
        }
        Maybe.None => Result.Err(ParseError { pos: 0, expected: "expression" }),
    }
}
```

## 5. Un évaluateur pour l'AST {#5-an-evaluator-for-the-ast}

`src/parser/eval.vr` :

```verum
mount super.types.Expr;

public fn eval(e: &Expr) -> Float {
    match e {
        Expr.Num(n) => *n,
        Expr.Add { left, right } => eval(left) + eval(right),
        Expr.Sub { left, right } => eval(left) - eval(right),
        Expr.Mul { left, right } => eval(left) * eval(right),
        Expr.Div { left, right } => eval(left) / eval(right),
    }
}
```

## 6. REPL dans `src/main.vr` {#6-repl-in-src-main-vr}

```verum
mount core.io.stdio.{eprintln, print, println, stdin};
mount self.parser.{eval, parse};

fn main() {
    let mut input = stdin();
    loop {
        print(&"> ");
        let mut line = Text.new();
        match input.read_line(&mut line) {
            Result.Ok(0) | Result.Err(_) => break,   // EOF ou erreur d'E/S
            Result.Ok(_) => {}
        }

        let trimmed = line.trim();
        if trimmed.is_empty() || trimmed == "quit" { break; }

        match parse(&trimmed) {
            Result.Ok(e)    => println(&f"{eval(&e)}"),
            Result.Err(err) => eprintln(&f"error at byte {err.pos}: expected {err.expected}"),
        }
    }
}
```

Pour de courtes invites sur une seule ligne où vous n'avez pas besoin de
distinguer la fin de fichier (EOF) d'une ligne vide, `core.io.stdio.read_line()`
fournit également un utilitaire sans argument renvoyant `IoResult<Text>`.

## 7. Tests {#7-tests}

`verum test` découvre les fonctions de premier niveau `@test` et `@property`
dans les fichiers situés sous `tests/`. Placez les tests du parseur dans
`tests/parser_test.vr` :

```verum
mount cog.parser.{Expr, eval, parse};

fn p(s: &Text) -> Float { eval(&parse(s).unwrap()) }

@test fn numbers() {
    assert_eq(p(&"42"), 42.0);
    assert_eq(p(&"3.14"), 3.14);
    assert_eq(p(&"-7"), -7.0);
}

@test fn precedence() {
    assert_eq(p(&"2 + 3 * 4"), 14.0);
    assert_eq(p(&"(2 + 3) * 4"), 20.0);
    assert_eq(p(&"10 - 2 - 3"), 5.0);       // associatif à gauche
}

@test fn whitespace_tolerance() {
    assert_eq(p(&"  1  +  2  *  3  "), 7.0);
}

@test fn parens() {
    assert_eq(p(&"(((42)))"), 42.0);
}

@test fn rejects_unbalanced() {
    assert(parse(&"(1 + 2").is_err());
    assert(parse(&"1 + 2)").is_err());
}

@property
fn round_trip(n: Float) {
    if !n.is_finite() { return; }
    // Analyser un flottant fini mis en forme ; s'attendre à le retrouver.
    let s = n.to_text();
    let parsed = parse(&s).unwrap();
    match parsed {
        Expr.Num(got) => {
            // Égal à l'arrondi flottant près.
            assert((got - n).abs() < 0.0001);
        }
        _ => unreachable(),
    }
}
```

## 8. Exécution {#8-run-it}

```bash
$ verum test
   test parser_test::numbers                 ... ok
   test parser_test::precedence              ... ok
   test parser_test::whitespace_tolerance    ... ok
   test parser_test::parens                  ... ok
   test parser_test::rejects_unbalanced      ... ok
   test parser_test::round_trip              ... ok (256 cases)
   all 6 tests passed

$ verum run
> 2 + 3 * (4 - 1)
11
> 100 / 4 + 1
26
> quit
```

## Notes de conception {#design-notes}

### Pourquoi des fermetures, et non un protocole ? {#why-closures-not-a-protocol}

Nous avons défini `Parser<T>` comme un type fonction (`fn(&Text, Int) -> Maybe<(T, Int)>`).
Cela nous offre :
- Surcoût nul — chaque combinateur est une simple fermeture.
- Composabilité — les types de retour sont de simples fonctions, rien à
  envelopper dans un `Heap<dyn Parser>`.
- Aucune gymnastique au niveau des types — les combinateurs se composent via des
  fonctions génériques ordinaires.

### Pourquoi ne pas suivre `pos` avec des raffinements ? {#why-not-track-pos-with-refinements}

Vous pourriez raffiner `pos: Int { 0 <= self && self <= input.len() }` — le
solveur prouve que les indices restent dans les bornes, et les vérifications de
bornes de `input.slice(...)` peuvent être déchargées statiquement. Par souci
pédagogique, nous avons omis cela ici ; pour des parseurs de production, cela
en vaut la peine.

### Pourquoi `Heap<Expr>` dans les variantes récursives ? {#why-heap-in-recursive-variants}

Les types sommes sont des unions étiquetées ; une variante qui contiendrait
directement un autre `Expr` aurait une taille infinie. `Heap<Expr>` est
l'indirection qui brise la récursion — exactement une allocation sur le tas par
nœud d'AST.

### Messages d'erreur {#error-messages}

Les parseurs réels accumulent du contexte d'erreur (ensembles attendus, position
d'erreur la plus éloignée, affichage soigné du source avec un curseur). Cette
version de départ suffit pour un REPL ; un type de résultat de combinateur
accumulant les erreurs constitue l'étape suivante.

## Ce que vous avez appris {#what-you-learned}

- **Combinateurs de parseurs** : fonctions de première classe + génériques + fermetures.
- **Suivi de curseur sûr en UTF-8** : `Text.char_at`, `Char.len_utf8` et
  `Text.slice`.
- **Forme d'AST récursive** : types sommes + indirection `Heap<T>`.
- **Interpréteur par filtrage par motif** : `match` sur les variantes d'`Expr`.
- **Tests par propriétés** : invariants aller-retour sous `tests/`.

## Étape suivante {#next}

- **[Tutoriel sur les structures de données vérifiées](/fr/docs/tutorials/verified-data-structure)** —
  annotez ce parseur avec des invariants (par ex. `AST size ≤ input length`).
- Étendez la grammaire avec des variables, `let` et des fonctions — vous aurez
  besoin d'un `ParserCtx` pour propager l'état. C'est la porte d'entrée vers un
  véritable compilateur.

## Voir aussi {#see-also}

- **[Motifs](/fr/docs/language/patterns)** — le filtrage utilisé dans `eval` et
  la gestion des erreurs.
- **[base → Maybe](/fr/docs/stdlib/base#maybe-optional-value)** — l'opérateur `?`
  excelle dans l'analyse syntaxique par combinateurs.
