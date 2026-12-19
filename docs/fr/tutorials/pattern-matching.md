---
sidebar_position: 12
title: Filtrage par motifs
description: "Construire un petit interpréteur de langage d'expressions pour voir chaque forme de motif en action."
locale: "fr"
canonicalId: "tutorials/pattern-matching"
canonicalSha256: "49008b275a75c969"
slug: "/fr/docs/tutorials/pattern-matching"
---

# Tutoriel : Filtrage par motifs {#tutorial-pattern-matching}

Le système de motifs de Verum est l'une de ses fonctionnalités les plus expressives. Ce
tutoriel vous guide à travers **la construction d'un petit interpréteur de style Scheme**
— un lexeur, un parseur et un évaluateur — afin que chaque forme de motif apparaisse en
contexte, et non comme un exemple isolé.

**Durée : 30 minutes.**

**Prérequis :** [Hello, World](/fr/docs/getting-started/hello-world).

## Étape 0 — Le langage que nous allons interpréter {#step-0-the-language-we-ll-interpret}

```
(+ 1 2 3)                         ; 6
(if (< x 0) "neg" "pos")          ; "neg" si x < 0 sinon "pos"
(let ((x 5) (y 10)) (* x y))      ; 50
(lambda (n) (* n n))              ; une fonction
```

Un minuscule langage de S-expressions avec des entiers, des chaînes, des symboles, des listes
et des lambdas.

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

Les **motifs de variante** déstructurent les types somme. `Token.IntTok(n)` correspond
à la variante `IntTok` et lie sa charge utile entière à `n`.

Lorsqu'un `match` sélectionne une valeur contenant une référence, la référence conserve
sa durée de vie d'origine. Une fonction peut renvoyer cette valeur lorsque chaque branche qui renvoie
tire ses références de données qui survivent à l'appel. Une référence à une
variable locale dans l'une de ces branches empêche la valeur de s'échapper.

## Étape 2 — Le lexeur (motifs d'intervalle, gardes) {#step-2-the-lexer-range-patterns-guards}

```verum
fn lex(input: &Text) -> List<Token> {
    let mut tokens = List.new();
    let mut chars = input.chars().peekable();

    while let Maybe.Some(c) = chars.next() {
        match c {
            // Motif disjonctif — tout espace blanc :
            ' ' | '\t' | '\n' => continue,

            '('  => tokens.push(Token.LParen),
            ')'  => tokens.push(Token.RParen),

            // Garde — début numérique :
            c if c.is_digit() => {
                let mut num_text = c.to_text();
                while let Maybe.Some(&d) = chars.peek() {
                    if d.is_digit() { num_text.push(d); chars.next(); }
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

            // Cas par défaut — un symbole :
            _ => {
                let mut s = c.to_text();
                while let Maybe.Some(&d) = chars.peek() {
                    if d.is_whitespace() || d == '(' || d == ')' { break; }
                    s.push(d); chars.next();
                }
                tokens.push(Token.SymTok(s));
            }
        }
    }
    tokens
}
```

Les **motifs disjonctifs (ou-motifs)** (`' ' | '\t' | '\n'`) correspondent à l'un quelconque de plusieurs littéraux.
Les **gardes** (`c if c.is_digit()`) testent un prédicat sur la variable déjà
liée. Le **joker** (`_`) correspond à n'importe quoi.

## Étape 3 — L'AST (variante récursive) {#step-3-the-ast-recursive-variant}

```verum
type Expr is
    | IntLit(Int)
    | StrLit(Text)
    | Symbol(Text)
    | List(List<Heap<Expr>>)                // récursif via Heap
    | Lambda { params: List<Text>, body: Heap<Expr> };
```

`List<Heap<Expr>>` est récursif ; `Heap<T>` rompt le cycle pour le
calcul de la taille.

## Étape 4 — Le parseur (motifs de tranche, motifs imbriqués) {#step-4-the-parser-slice-patterns-nested-patterns}

```verum
fn parse(tokens: &mut TokenCursor) -> Maybe<Expr> {
    match tokens.next()? {
        Token.LParen    => parse_list(tokens),
        Token.IntTok(n) => Maybe.Some(Expr.IntLit(n)),
        Token.StrTok(s) => Maybe.Some(Expr.StrLit(s)),
        Token.SymTok(s) => Maybe.Some(Expr.Symbol(s)),
        Token.RParen    => Maybe.None,       // inattendu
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

## Étape 5 — L'évaluateur (motifs d'enregistrement, liaison `@`) {#step-5-the-evaluator-record-patterns-binding}

```verum
fn eval(expr: &Expr, env: &mut Env) -> Value {
    match expr {
        Expr.IntLit(n)    => Value.Int(*n),
        Expr.StrLit(s)    => Value.Str(s.clone()),
        Expr.Symbol(name) => env.lookup(name).unwrap(),

        // Motif de tranche — le premier élément choisit la forme :
        Expr.List(items) => match items.as_slice() {
            [] => Value.Nil,

            // Forme spéciale : (+ a b c ...)
            [op, rest @ ..] if op.as_symbol() == "+" => {
                rest.iter()
                    .map(|e| eval(&*e, env).as_int())
                    .sum<Int>()
                    |> Value.Int
            }

            // Forme spéciale : (if cond then else)
            [op, cond, t, f] if op.as_symbol() == "if" => {
                if eval(cond, env).is_truthy() { eval(t, env) }
                else                           { eval(f, env) }
            }

            // Forme spéciale : (let ((x 1) (y 2)) body)
            [op, bindings, body] if op.as_symbol() == "let" => {
                eval_let(bindings, body, env)
            }

            // Appel de fonction :
            [func, args @ ..] => eval_call(func, args, env),
        }

        // Motif d'enregistrement — filtre sur les champs de Lambda :
        Expr.Lambda { params, body } => Value.Function {
            params: params.clone(),
            body: body.clone(),
            captured_env: env.snapshot(),
        },
    }
}
```

**Motifs de tranche** : `[op, rest @ ..]` lie le premier élément à `op`
et le reste sous forme d'une tranche nommée `rest`. **`rest @ ..`** est la forme de liaison
`@` — elle donne un nom au reste `..`, autrement anonyme.

**Motifs d'enregistrement** : `Expr.Lambda { params, body }` déstructure les
champs de la variante enregistrement.

## Étape 6 — L'opérateur `is` et les motifs de test de type {#step-6-the-is-operator-and-type-test-patterns}

L'opérateur `is` de Verum est un moyen concis de tester un motif sans un
`match` complet :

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
        v is Int         => f"int {v}",       // v restreint à &Int
        v is Text        => f"str {v:?}",
        v is List<Value> => f"list of {v.len()}",
        _                => "unknown",
    }
}
```

## Étape 7 — `if let` et `while let` {#step-7-if-let-and-while-let}

Pour les tests sur une seule variante :

```verum
// Déstructure en cas de correspondance :
if let Expr.Symbol(name) = &first_item {
    print(f"got symbol: {name}");
}

// Boucle tant qu'il y a correspondance :
while let Maybe.Some(tok) = tokens.next() {
    process(tok);
}

// Chaîne avec && pour des vérifications à plusieurs liaisons :
if let Expr.Symbol(op) = &head
   && let Expr.IntLit(n) = &arg
   && op == "double"
{
    return Value.Int(n * 2);
}
```

Une liaison `ref` emprunte la charge utile sélectionnée pour l'utiliser dans la branche réussie. Utilisez `ref mut` lorsque le sujet autorise les écritures. Chaque garde d'une chaîne voit les liaisons des gardes précédentes qui ont réussi. Si une garde échoue, l'exécution entre dans `else` avec les liaisons externes et tout déplacement déjà effectué lors de l'évaluation des gardes.

## Étape 8 — `let else` pour les liaisons réfutables {#step-8-let-else-for-refutable-bindings}

Lorsqu'un motif **doit** correspondre, faute de quoi la fonction ne peut pas continuer :

```verum
fn eval_if(items: &[Heap<Expr>], env: &mut Env) -> Value {
    let [_, cond, t, f] = items else {
        panic("malformed if");
    };
    // Ci-dessous, nous savons avoir exactement 4 éléments, liés sous cond/t/f.
    if eval(cond, env).is_truthy() { eval(t, env) } else { eval(f, env) }
}
```

`let else` exige que le bloc `else` **diverge** (`return`, `panic`,
`continue`, `break`).

## Étape 9 — Motifs actifs {#step-9-active-patterns}

Motifs définis par l'utilisateur :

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

Voir [language/active-patterns](/fr/docs/language/active-patterns) pour
tout savoir sur les motifs actifs.

## Étape 10 — Exhaustivité {#step-10-exhaustiveness}

Pour ce type somme, le compilateur vérifie que le `match` couvre chaque variante. Retirez une branche :

```verum
fn description(t: &Token) -> Text {
    match t {
        Token.LParen     => "left paren".to_text(),
        Token.RParen     => "right paren".to_text(),
        Token.IntTok(n)  => f"int {n}",
        Token.StrTok(s)  => f"str {s:?}",
        // Token.SymTok manquant
    }
}
```

```bash
$ verum check
error[E0601]: non-exhaustive patterns
  --> src/main.vr:3:11
   |
 3 |     match t {
   |           ^ pattern `Token.SymTok(_)` not covered
   |
help: add an arm for `Token.SymTok`, or use `_ =>` to catch remaining variants.
```

## Ce que vous avez construit {#what-you-built}

Un petit interpréteur qui met en œuvre chaque forme de motif :

- **Motifs de variante** : `Token.IntTok(n)`.
- **Motifs disjonctifs** : `' ' | '\t' | '\n'`.
- **Motifs d'intervalle** : correspondances sur des intervalles littéraux.
- **Gardes** : `c if c.is_digit()`.
- **Jokers** : `_`.
- **Motifs de tranche** : `[head, tail @ ..]`.
- **Motifs d'enregistrement** : `Expr.Lambda { params, body }`.
- **Liaison `@`** : `rest @ ..`.
- **Motifs de test de type** : `v is Int`.
- **`if let` / `while let` / `let else`**.
- **Chaînes `if let`** : `if let A = x && let B = y && …`.
- **Motifs actifs** : `Even()`, `Even_Positive()`.

## Pour aller plus loin {#where-to-go-next}

- **[language/patterns](/fr/docs/language/patterns)** — la grammaire
  normative des motifs.
- **[language/active-patterns](/fr/docs/language/active-patterns)** —
  filtres de motifs définis par l'utilisateur.
- **[language/destructuring](/fr/docs/language/destructuring)** —
  déstructuration dans `let`, l'affectation et les paramètres.
- **[tutorials/parser](/fr/docs/tutorials/parser)** — parseur par
  combinateurs plus complet (la suite logique).
