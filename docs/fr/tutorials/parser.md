---
sidebar_position: 5
title: Écrire un parseur de zéro
description: "Analyse syntaxique par combinateurs avec des tranches `&Text` et des résultats typés par raffinement."
locale: "fr"
canonicalId: "tutorials/parser"
canonicalSha256: "bc868581eee67029"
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

- Représenter le parseur comme un type fonction `fn(&Text, Int) -> Maybe<(T, Int)>`.
- Construire des combinateurs (`map`, `alt`, `seq`, `many`, `opt`).
- Utiliser des types de raffinement sur le curseur afin que « position dans l'entrée » soit
  toujours sûr.
- Ajouter des tests complets et un petit REPL.

## 1. Les types {#1-the-types}

`src/parser/types.vr` :

```verum
/// Un parseur consomme une tranche à partir de `pos` et renvoie soit
/// `Some((value, new_pos))` soit `None` (aucune correspondance à cette position).
public type Parser<T> is fn(input: &Text, pos: Int) -> Maybe<(T, Int)>;

/// Notre AST.
public type Expr is
    | Num(Float)
    | Add  { left: Heap<Expr>, right: Heap<Expr> }
    | Sub  { left: Heap<Expr>, right: Heap<Expr> }
    | Mul  { left: Heap<Expr>, right: Heap<Expr> }
    | Div  { left: Heap<Expr>, right: Heap<Expr> };

/// Les erreurs d'analyse portent la position + le message.
public type ParseError is { pos: Int, expected: Text };
```

## 2. Combinateurs atomiques {#2-atomic-combinators}

`src/parser/atoms.vr` :

```verum
mount .super.types.*;

/// Reconnaît exactement un seul caractère.
fn char(c: Char) -> Parser<Char> {
    |input, pos| {
        if pos < input.len() && input.chars().nth(pos).unwrap() == c {
            Maybe.Some((c, pos + 1))
        } else {
            Maybe.None
        }
    }
}

/// Reconnaît tout caractère satisfaisant le prédicat.
fn satisfy(pred: fn(Char) -> Bool) -> Parser<Char> {
    |input, pos| {
        if pos < input.len() {
            let c = input.chars().nth(pos).unwrap();
            if pred(c) { Maybe.Some((c, pos + 1)) } else { Maybe.None }
        } else { Maybe.None }
    }
}

/// Reconnaît une suite d'espaces blancs (éventuellement vide).
fn whitespace() -> Parser<()> {
    |input, pos| {
        let mut p = pos;
        while p < input.len() && input.chars().nth(p).unwrap().is_whitespace() {
            p += 1;
        }
        Maybe.Some(((), p))
    }
}

/// Reconnaît un mot-clé spécifique (correspondance exacte non vide).
fn keyword(k: &Text) -> Parser<Text> {
    let k = k.to_string();
    move |input, pos| {
        let end = pos + k.len();
        if end <= input.len() && &input[pos..end] == &k {
            Maybe.Some((k.clone(), end))
        } else {
            Maybe.None
        }
    }
}
```

### Parseur de nombres {#number-parser}

```verum
fn number() -> Parser<Float> {
    |input, pos| {
        let start = pos;
        let mut p = pos;

        // Signe optionnel
        if p < input.len() {
            let c = input.chars().nth(p).unwrap();
            if c == '-' || c == '+' { p += 1; }
        }

        // Chiffres avant le point décimal
        let int_start = p;
        while p < input.len() && input.chars().nth(p).unwrap().is_ascii_digit() {
            p += 1;
        }
        if p == int_start { return Maybe.None; }

        // Point décimal optionnel + autres chiffres
        if p < input.len() && input.chars().nth(p).unwrap() == '.' {
            p += 1;
            while p < input.len() && input.chars().nth(p).unwrap().is_ascii_digit() {
                p += 1;
            }
        }

        let text = &input[start..p];
        text.parse_float().ok().map(|f| (f, p))
    }
}
```

## 3. Combinateurs de combinaison {#3-combinator-combinators}

`src/parser/combinators.vr` :

```verum
mount .super.types.*;

/// Transforme la valeur analysée.
fn map<A, B>(p: Parser<A>, f: fn(A) -> B) -> Parser<B> {
    move |input, pos| p(input, pos).map(|(v, p)| (f(v), p))
}

/// Essaie `a` ; en cas d'échec, essaie `b` à la même position.
fn alt<T>(a: Parser<T>, b: Parser<T>) -> Parser<T> {
    move |input, pos| match a(input, pos) {
        Maybe.Some(r) => Maybe.Some(r),
        Maybe.None    => b(input, pos),
    }
}

/// Séquence : exécute `a`, puis `b` à sa fin.
fn seq<A, B>(a: Parser<A>, b: Parser<B>) -> Parser<(A, B)> {
    move |input, pos| {
        let (va, p1) = a(input, pos)?;
        let (vb, p2) = b(input, p1)?;
        Maybe.Some(((va, vb), p2))
    }
}

/// Séquence, en ne conservant que la valeur de gauche.
fn left<A, B>(a: Parser<A>, b: Parser<B>) -> Parser<A> {
    map(seq(a, b), |(av, _)| av)
}

/// Séquence, en ne conservant que la valeur de droite.
fn right<A, B>(a: Parser<A>, b: Parser<B>) -> Parser<B> {
    map(seq(a, b), |(_, bv)| bv)
}

/// Zéro ou plusieurs occurrences.
fn many<T>(p: Parser<T>) -> Parser<List<T>> {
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
fn many1<T>(p: Parser<T>) -> Parser<List<T>> {
    move |input, pos| {
        let (first, p1) = p(input, pos)?;
        let (rest, p2) = many(p)(input, p1)?;
        let mut out = [first];
        out.extend(rest);
        Maybe.Some((out, p2))
    }
}

/// Optionnel.
fn opt<T>(p: Parser<T>) -> Parser<Maybe<T>> {
    move |input, pos| match p(input, pos) {
        Maybe.Some((v, new_pos)) => Maybe.Some((Maybe.Some(v), new_pos)),
        Maybe.None               => Maybe.Some((Maybe.None,    pos)),
    }
}

/// Entoure d'un jeton, ignore ce qui entoure.
fn between<A, B, T>(open: Parser<A>, p: Parser<T>, close: Parser<B>) -> Parser<T> {
    right(open, left(p, close))
}

/// Analyse `p` séparé par `sep`, au moins une fois.
fn sep_by1<T, S>(p: Parser<T>, sep: Parser<S>) -> Parser<List<T>> {
    move |input, pos| {
        let (first, p1) = p(input, pos)?;
        let rest_parser = many(right(sep, p));
        let (rest, p2) = rest_parser(input, p1)?;
        let mut out = [first];
        out.extend(rest);
        Maybe.Some((out, p2))
    }
}
```

## 4. La grammaire {#4-the-grammar}

`src/parser/grammar.vr` :

```verum
mount .super.types.*;
mount .super.atoms.*;
mount .super.combinators.*;

/// Expression : term ((+|-) term)*
fn expr() -> Parser<Expr> {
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
fn term() -> Parser<Expr> {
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
fn factor() -> Parser<Expr> {
    move |input, pos| {
        let (_, p1) = whitespace()(input, pos).unwrap();
        if p1 < input.len() && input.chars().nth(p1).unwrap() == '(' {
            let (e, p2) = right(char('('), left(expr(), right(whitespace(), char(')'))))(input, p1)?;
            Maybe.Some((e, p2))
        } else {
            map(number(), |n| Expr.Num(n))(input, p1)
        }
    }
}

/// Niveau supérieur : analyse une entrée complète ; renvoie une erreur avec la position en cas d'échec.
fn parse(input: &Text) -> Result<Expr, ParseError> {
    match expr()(input, 0) {
        Maybe.Some((e, p)) => {
            // Consomme les espaces blancs finaux
            let (_, end) = whitespace()(input, p).unwrap();
            if end == input.len() {
                Result.Ok(e)
            } else {
                Result.Err(ParseError { pos: end, expected: "end of input".to_string() })
            }
        }
        Maybe.None => Result.Err(ParseError { pos: 0, expected: "expression".to_string() }),
    }
}
```

## 5. Un évaluateur pour l'AST {#5-an-evaluator-for-the-ast}

`src/parser/eval.vr` :

```verum
mount .super.types.Expr;

fn eval(e: &Expr) -> Float {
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
mount .self.parser.*;

fn main() {
    let stdin = stdin();
    loop {
        print(&"> ");
        let line = stdin.read_line().unwrap_or("".to_string());
        let trimmed = line.trim();
        if trimmed.is_empty() || trimmed == "quit" { break; }

        match parse(&trimmed.to_string()) {
            Result.Ok(e)  => print(&f"{eval(&e)}"),
            Result.Err(err) => eprint(&f"error at pos {err.pos}: expected {err.expected}"),
        }
    }
}
```

## 7. Tests {#7-tests}

```verum
@cfg(test)
module tests {
    mount .super.parser.*;

    fn p(s: &'static str) -> Float { eval(&parse(&s.to_string()).unwrap()) }

    @test fn numbers() {
        assert_eq(p("42"), 42.0);
        assert_eq(p("3.14"), 3.14);
        assert_eq(p("-7"), -7.0);
    }

    @test fn precedence() {
        assert_eq(p("2 + 3 * 4"), 14.0);
        assert_eq(p("(2 + 3) * 4"), 20.0);
        assert_eq(p("10 - 2 - 3"), 5.0);       // associatif à gauche
    }

    @test fn whitespace_tolerance() {
        assert_eq(p("  1  +  2  *  3  "), 7.0);
    }

    @test fn parens() {
        assert_eq(p("(((42)))"), 42.0);
    }

    @test fn rejects_unbalanced() {
        assert(parse(&"(1 + 2".to_string()).is_err());
        assert(parse(&"1 + 2)".to_string()).is_err());
    }

    @property
    fn round_trip(n: Float) {
        // Analyse un flottant mis en forme ; s'attend à le retrouver.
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
}
```

## 8. Exécution {#8-run-it}

```bash
$ verum test
   test tests.numbers                 ... ok
   test tests.precedence               ... ok
   test tests.whitespace_tolerance     ... ok
   test tests.parens                   ... ok
   test tests.rejects_unbalanced       ... ok
   test tests.round_trip               ... ok (100 cases)
   all 6 tests passed

$ verum run
> 2 + 3 * (4 - 1)
11
> 100 / 4 + 1
26
> quit
```

## Notes de conception {#design-notes}

### Pourquoi des fermetures, et non un trait ? {#why-closures-not-a-trait}

Nous avons défini `Parser<T>` comme un type fonction (`fn(&Text, Int) -> Maybe<(T, Int)>`).
Cela nous apporte :
- Zéro surcoût — chaque combinateur est simplement une fermeture.
- Composabilité — les types de retour sont de simples fonctions, rien à
  envelopper dans un `Heap<dyn Parser>`.
- Pas de gymnastique au niveau des types — les combinateurs se composent via des
  fonctions génériques ordinaires.

### Pourquoi ne pas suivre `pos` avec des raffinements ? {#why-not-track-pos-with-refinements}

Vous pourriez raffiner `pos: Int { self <= input.len() }` — le solveur
prouve que les indices restent dans les bornes, et `input[pos]` devient
sûr sans vérifications à l'exécution. Par souci pédagogique, nous avons omis cela ici ; pour
des parseurs de production, cela en vaut la peine.

### Pourquoi `Heap<Expr>` dans les variantes récursives ? {#why-heap-in-recursive-variants}

Les types somme sont des unions étiquetées ; une variante qui contiendrait directement un autre
`Expr` aurait une taille infinie. `Heap<Expr>` est l'indirection
qui rompt la récursion — exactement une allocation sur le tas
par nœud de l'AST.

### Messages d'erreur {#error-messages}

Les vrais parseurs accumulent du contexte d'erreur (ensembles d'éléments attendus,
position d'erreur la plus avancée, source joliment formaté avec un curseur). Cette version
de démarrage suffit pour un REPL ; une monade de suivi d'erreur dans le style de `combine`
est l'étape suivante.

## Ce que vous avez appris {#what-you-learned}

- **Combinateurs de parseurs** : fonctions de première classe + génériques + fermetures.
- **Forme récursive d'AST** : types somme + indirection `Heap<T>`.
- **Interpréteur fondé sur les motifs** : `match` sur les variantes d'`Expr`.
- **Tests par propriétés** : invariants d'aller-retour.

## Étape suivante {#next}

- **[Tutoriel sur les structures de données vérifiées](/fr/docs/tutorials/verified-data-structure)** —
  annotez ce parseur avec des invariants (par ex. `AST size ≤ input length`).
- Étendez la grammaire avec des variables, `let`, des fonctions — il vous faudra
  un `ParserCtx` pour propager l'état. C'est la porte d'entrée vers un vrai compilateur.

## Voir aussi {#see-also}

- **[Motifs](/fr/docs/language/patterns)** — le filtrage utilisé dans
  `eval` et la gestion d'erreurs.
- **[base → Maybe](/fr/docs/stdlib/base#maybe-optional-value)** —
  l'opérateur `?` brille dans l'analyse par combinateurs.
