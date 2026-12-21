---
sidebar_position: 12
title: Filtrage par motifs
description: "Construisez un petit interpréteur de langage d'expressions pour découvrir chaque forme de motif en action."
locale: "fr"
canonicalId: "tutorials/pattern-matching"
canonicalSha256: "8e19dc3a242f136e"
slug: "/fr/docs/tutorials/pattern-matching"
---

# Tutoriel : Filtrage par motifs {#tutorial-pattern-matching}

Le système de motifs de Verum compte parmi ses fonctionnalités les plus expressives. Ce tutoriel vous guide dans **la construction d’un petit interpréteur de style Scheme** — analyseur lexical, analyseur syntaxique et évaluateur — afin que chaque forme de motif apparaisse en contexte plutôt que dans un exemple isolé.

**Durée : 30 minutes.**

**Prérequis :** [Bonjour le monde](/fr/docs/getting-started/hello-world).

## Étape 0 — Le langage à interpréter {#step-0-the-language-we-ll-interpret}

```text
(+ 1 2 3)                         ; 6
(if (< x 0) "neg" "pos")          ; "neg" if x < 0 else "pos"
(let ((x 5) (y 10)) (* x y))      ; 50
(lambda (n) (* n n))              ; a function
```

Un petit langage de s-expressions comprenant entiers, chaînes, symboles, listes et lambdas.

## Étape 1 — Le type de jeton (motifs disjonctifs, motifs de variante) {#step-1-the-token-type-or-patterns-variant-patterns}

```verum
type Token is
    | LParen
    | RParen
    | IntTok(Int)
    | StrTok(Text)
    | SymTok(Text);

fn display_token(t: &Token) -> Text {
    match t {
        Token.LParen     => "(".to_text(),
        Token.RParen     => ")".to_text(),
        Token.IntTok(n)  => f"{n}",
        Token.StrTok(s)  => f"\"{s}\"",
        Token.SymTok(s)  => s.clone(),
    }
}
```

Les **motifs de variante** déstructurent les types somme. `Token.IntTok(n)` filtre la variante `IntTok` et lie sa charge entière à `n`.

Lorsqu’un `match` sélectionne une valeur contenant une référence, celle-ci conserve sa durée de vie d’origine. Une fonction peut renvoyer cette valeur lorsque chaque branche qui retourne puise ses références dans des données survivant à l’appel. Une référence vers une variable locale dans l’une de ces branches empêche la valeur de s’échapper.

## Étape 2 — L’analyseur lexical (motifs d’intervalle, gardes) {#step-2-the-lexer-range-patterns-guards}

```verum
fn lex(input: &Text) -> List<Token> {
    let mut tokens = List.new();
    let mut chars = input.chars().peekable();

    while let Maybe.Some(c) = chars.next() {
        match c {
            // Or-pattern — ASCII whitespace:
            ' ' | '\t' | '\n' | '\r' => continue,

            '('  => tokens.push(Token.LParen),
            ')'  => tokens.push(Token.RParen),

            // Range pattern — decimal digit start:
            '0'..='9' => {
                let mut num_text = c.to_text();
                while let Maybe.Some(&d) = chars.peek() {
                    if d.is_ascii_digit() { num_text.push(d); chars.next(); }
                    else { break; }
                }
                tokens.push(Token.IntTok(num_text.parse_int().unwrap()));
            }

            '"' => {
                let mut s = Text.new();
                while let Maybe.Some(d) = chars.next() {
                    if d == '"' { break; }
                    s.push(d);
                }
                tokens.push(Token.StrTok(s));
            }

            // Guard — any non-whitespace symbol character:
            c if !c.is_whitespace() => {
                let mut s = c.to_text();
                while let Maybe.Some(&d) = chars.peek() {
                    if d.is_whitespace() || d == '(' || d == ')' { break; }
                    s.push(d); chars.next();
                }
                tokens.push(Token.SymTok(s));
            }

            // Wildcard — skip any remaining Unicode whitespace:
            _ => continue,
        }
    }
    tokens
}
```

Les **motifs disjonctifs** (`' ' | '\t' | '\n' | '\r'`) correspondent à l’un parmi plusieurs littéraux. Les **motifs d’intervalle** (`'0'..='9'`) correspondent à tout caractère dans un intervalle inclusif. Les **gardes** (`c if !c.is_whitespace()`) testent un prédicat sur la variable déjà liée. Le **joker** (`_`) absorbe tout ce qui reste.

## Étape 3 — L’AST (variante récursive) {#step-3-the-ast-recursive-variant}

```verum
type Expr is
    | IntLit(Int)
    | StrLit(Text)
    | Symbol(Text)
    | List(List<Heap<Expr>>)                // recursive via Heap
    | Lambda { params: List<Text>, body: Heap<Expr> };
```

`List<Heap<Expr>>` est récursif ; `Heap<T>` brise le cycle pour le calcul de taille.

## Étape 4 — L’analyseur syntaxique (motifs de tranche, motifs imbriqués) {#step-4-the-parser-slice-patterns-nested-patterns}

```verum
fn parse(tokens: &mut TokenCursor) -> Maybe<Expr> {
    match tokens.next()? {
        Token.LParen    => parse_list(tokens),
        Token.IntTok(n) => Maybe.Some(Expr.IntLit(n)),
        Token.StrTok(s) => Maybe.Some(Expr.StrLit(s)),
        Token.SymTok(s) => Maybe.Some(Expr.Symbol(s)),
        Token.RParen    => Maybe.None,       // unexpected
    }
}

fn parse_list(tokens: &mut TokenCursor) -> Maybe<Expr> {
    let mut items = List.new();
    while let Maybe.Some(t) = tokens.peek() {
        if *t == Token.RParen { tokens.next(); break; }
        items.push(Heap.new(parse(tokens)?));
    }
    Maybe.Some(Expr.List(items))
}
```

**`match tokens.next()?`** — `?` propage `Maybe.None`.

## Étape 5 — L’évaluateur (motifs d’enregistrement, liaison `@`) {#step-5-the-evaluator-record-patterns-binding}

```verum
fn is_symbol(expr: &Heap<Expr>, expected: &Text) -> Bool {
    match &**expr {
        Expr.Symbol(name) => name == expected,
        _ => false,
    }
}

fn eval(expr: &Expr, env: &mut Env) -> Value {
    match expr {
        Expr.IntLit(n)    => Value.Int(*n),
        Expr.StrLit(s)    => Value.Str(s.clone()),
        Expr.Symbol(name) => env.lookup(name).unwrap(),

        // Slice pattern — the first element chooses the form:
        Expr.List(items) => match items.as_slice() {
            [] => Value.Nil,

            // Special form: (+ a b c ...)
            [op, rest @ ..] if is_symbol(op, &"+") => {
                rest.iter()
                    .map(|e| eval(&*e, env).as_int())
                    .sum()
                    |> Value.Int
            }

            // Special form: (if cond then else)
            [op, cond, t, f] if is_symbol(op, &"if") => {
                if eval(cond, env).is_truthy() { eval(t, env) }
                else                           { eval(f, env) }
            }

            // Special form: (let ((x 1) (y 2)) body)
            [op, bindings, body] if is_symbol(op, &"let") => {
                eval_let(bindings, body, env)
            }

            // Function call:
            [func, args @ ..] => eval_call(func, args, env),
        }

        // Record pattern — match on Lambda fields:
        Expr.Lambda { params, body } => Value.Function {
            params: params.clone(),
            body: body.clone(),
            captured_env: env.snapshot(),
        },
    }
}
```

**Motifs de tranche** : `[op, rest @ ..]` lie le premier élément à `op` et le reste en tant que tranche nommée `rest`. **`rest @ ..`** est la liaison avec `@` — elle nomme le reste anonyme `..` (Verum accepte également la forme abrégée `[op, ..rest]`).

**Motifs d’enregistrement** : `Expr.Lambda { params, body }` déstructure les champs de la variante d’enregistrement.

## Étape 6 — L’opérateur `is` et les motifs de test de type {#step-6-the-is-operator-and-type-test-patterns}

L’opérateur `is` de Verum offre une manière concise de tester un motif sans écrire un `match` complet :

```verum
fn is_special_form(e: &Expr) -> Bool {
    e is Expr.List(items) && items.len() > 0 && {
        if let Expr.Symbol(name) = &*items[0] {
            name is "if" | "let" | "lambda" | "+"
        } else { false }
    }
}
```

Et les motifs de test de type :

```verum
fn describe(v: &Value) -> Text {
    match v {
        v is Int         => f"int {v}",       // v narrowed to &Int
        v is Text        => f"str {v:?}",
        v is List<Value> => f"list of {v.len()}",
        _                => "unknown",
    }
}
```

## Étape 7 — `if let` et `while let` {#step-7-if-let-and-while-let}

Pour les tests d’une seule variante :

```verum
// Destructure if a match:
if let Expr.Symbol(name) = &first_item {
    print(f"got symbol: {name}");
}

// Loop while a match:
while let Maybe.Some(tok) = tokens.next() {
    process(tok);
}

// Chain with && for multi-binding checks:
if let Expr.Symbol(op) = &head
   && let Expr.IntLit(n) = &arg
   && op == "double"
{
    return Value.Int(n * 2);
}
```

Une liaison `ref` emprunte la charge sélectionnée pour la branche réussie. Utilisez `ref mut` lorsque le sujet autorise l’écriture. Chaque garde d’une chaîne voit les liaisons établies par les gardes précédentes ayant réussi. Si une garde échoue, l’exécution entre dans `else` avec les liaisons externes et tout déplacement déjà effectué lors de l’évaluation des gardes.

## Étape 8 — `let else` pour les liaisons réfutables {#step-8-let-else-for-refutable-bindings}

Lorsqu’un motif **doit** correspondre, faute de quoi la fonction ne peut pas continuer :

```verum
fn eval_if(items: &[Heap<Expr>], env: &mut Env) -> Value {
    let [_, cond, t, f] = items else {
        panic("malformed if");
    };
    // Below, we know we have exactly 4 elements, bound as cond/t/f.
    if eval(cond, env).is_truthy() { eval(t, env) } else { eval(f, env) }
}
```

`let else` impose que le bloc `else` **diverge** (`return`, `panic`, `continue`, `break`).

## Étape 9 — Motifs actifs {#step-9-active-patterns}

Motifs définis par l’utilisateur :

```verum
pattern Even(n: Int) -> Bool = n % 2 == 0;
pattern Even_Positive(n: Int) -> Bool = n > 0 && n % 2 == 0;

fn describe(v: Value) -> Text {
    match v {
        Value.Int(Even_Positive()) => "positive even",
        Value.Int(Even())          => "even",
        Value.Int(_)               => "odd",
        _                          => "non-integer",
    }
}
```

Consultez [language/active-patterns](/fr/docs/language/active-patterns) pour l’exposé complet sur les motifs actifs.

## Étape 10 — Exhaustivité {#step-10-exhaustiveness}

Pour ce type somme, le compilateur vérifie que le `match` couvre toutes les variantes. Supprimez une branche :

```verum
fn description(t: &Token) -> Text {
    match t {
        Token.LParen     => "left paren".to_text(),
        Token.RParen     => "right paren".to_text(),
        Token.IntTok(n)  => f"int {n}",
        Token.StrTok(s)  => f"str {s:?}",
        // missing Token.SymTok
    }
}
```

```bash
$ verum check
error<E0601>: non-exhaustive patterns: `SymTok(_)` not covered
  --> src/main.vr:2:5
   │
 2 │     match t {
   │     ^
```

## Ce que vous avez construit {#what-you-built}

Un petit interpréteur qui met en œuvre chaque forme de motif :

- **Motifs de variante** : `Token.IntTok(n)`.
- **Motifs disjonctifs** : `' ' | '\t' | '\n' | '\r'`.
- **Motifs d’intervalle** : `'0'..='9'`.
- **Gardes** : `c if !c.is_whitespace()`.
- **Jokers** : `_`.
- **Motifs de tranche** : `[op, rest @ ..]`.
- **Motifs d’enregistrement** : `Expr.Lambda { params, body }`.
- **Liaison `@`** : `rest @ ..`.
- **Motifs de test de type** : `v is Int`.
- **`if let` / `while let` / `let else`**.
- **Chaînes `if let`** : `if let A = x && let B = y && …`.
- **Motifs actifs** : `Even()`, `Even_Positive()`.

## Aller plus loin {#where-to-go-next}

- **[language/patterns](/fr/docs/language/patterns)** — la grammaire normative des motifs.
- **[language/active-patterns](/fr/docs/language/active-patterns)** — filtres de motifs définis par l’utilisateur.
- **[language/destructuring](/fr/docs/language/destructuring)** — déstructuration dans `let`, affectations et paramètres.
- **[tutorials/parser](/fr/docs/tutorials/parser)** — un analyseur par combinateurs plus ambitieux comme suite logique.
