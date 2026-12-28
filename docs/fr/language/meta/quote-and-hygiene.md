---
sidebar_position: 4
title: Quote, épissure et hygiène
description: "Le langage de gabarits quote { ... }, les formes d’épissure, QuoteBuilder et l’hygiène par ensembles de portées."
locale: "fr"
canonicalId: "language/meta/quote-and-hygiene"
canonicalSha256: "a0e6f3358e8394db"
slug: "/fr/docs/language/meta/quote-and-hygiene"
---

# `quote { ... }`, épissure et hygiène {#quote-splicing-and-hygiene}

Verum propose deux façons de construire du code à la compilation : le gabarit
déclaratif `quote { ... }` (la forme principale dans les corps de `meta fn`) et
l’API impérative `QuoteBuilder` / `TokenStream` (présentée dans
[Construction de flux de jetons](#building-token-streams) et
[API de flux de jetons](./token-api)).

Cette page explique le quoting, chaque opérateur d’épissure dans
`grammar/verum.ebnf` et le **modèle d’hygiène par ensembles de portées** qui
empêche la capture accidentelle de noms.

## Démarrage rapide {#quick-start}

Capturez l’orthographe lexicale d’un identifiant à la compilation avec
`@stringify(...)` parallèlement à un calcul `@const` à la compilation :

```verum
@const
fn slot_stride(count: Int, elem_bytes: Int) -> Int {
    count * elem_bytes
}

const FRAME_BYTES: Int = slot_stride(16, 8);

fn main() {
    let tag = @stringify(FRAME_BYTES);
    assert_eq(FRAME_BYTES, 128);
    assert(tag.len() > 0);
    print(f"meta-quote ok: {tag}={FRAME_BYTES}");
}
```

## `quote { ... }` — une expression de flux de jetons {#quote-a-token-stream-expression}

`quote { tokens }` s’évalue en un `TokenStream` contenant l’arbre de jetons
équilibré à l’intérieur des accolades. Les jetons cités sont vérifiés
syntaxiquement comme un arbre de jetons équilibré au moment du quote, puis
vérifiés par le système de types au site d’épissure une fois déployés :

```verum
mount core.meta.token.TokenStream;

meta fn simple() -> TokenStream {
    quote {
        print("hello");
        let x = 42;
        x + 1
    }
}
```

### Quotes multi-jetons {#multi-token-quotes}

Un quote peut produire n’importe quelle unité grammaticale valide à son site
d’épissure cible :

- **Quote d’expression** : `quote { x + 1 }`
- **Quote d’instruction** : `quote { let y = f(); }`
- **Quote d’élément** : `quote { public fn g(x: Int) -> Int { x * 2 } }`
- **Quote de bloc** : `quote { { let a = 1; a + 1 } }`

Une syntaxe de quote mal formée ou des formes d’épissure incompatibles émettent
`M400` (`InvalidQuoteSyntax`), `M401` (`UnquoteOutsideQuote`), `M407`
(`InvalidTokenTree`) ou `M409` (`RepetitionMismatch`).

## Formes d’épissure {#splice-forms}

La grammaire (`grammar/verum.ebnf` `quote_expr`) définit cinq constructions
d’épissure à l’intérieur de `quote { ... }` :

```ebnf
quote_expr          = 'quote' , [ quote_stage ] , '{' , token_tree , '}' ;
quote_stage         = '(' , stage_level , ')' ;
quote_interpolation = splice_operator , ( identifier | '{' , expression , '}' ) ;
splice_operator     = '$' , { '$' } ;
quote_repetition    = splice_operator , '[' , 'for' , pattern , 'in' , expression , '{' , token_tree , '}' , ']' ;
quote_stage_escape  = '$' , '(' , 'stage' , stage_level , ')' , '{' , expression , '}' ;
quote_lift          = 'lift' , '(' , expression , ')' ;
```

### `${expr}` — épissure d’expression {#expr-expression-splice}

Évalue `expr` à la compilation et épisse les jetons résultants dans le quote
englobant. Accepte `TokenStream`, `Token`, des littéraux ou des valeurs
implémentant `ToTokens` :

```verum
meta fn answer() -> TokenStream {
    let n: Int = 42;
    quote { let result = ${n}; }  // épisse le littéral 42
}
```

Quatre poignées AST fournies par le compilateur (`MetaExpr`,
`core.meta.contexts.Type`, `Item` et `Pattern`, aux côtés de `TokenStream`)
implémentent `ToTokens` (`Statement` et `MetaBlock` n’implémentent pas
`ToTokens`). L’appel à `to_tokens()` préserve l’ordre des jetons et les empans
sources (remarque : écrivez la poignée de syntaxe de type sous la forme
`core.meta.contexts.Type`, car `Type` nu désigne un univers) :

```verum
mount core.meta.contexts.{AstAccess, MetaExpr, ToTokens};
mount core.meta.token.TokenStream;

public meta fn expression(node: &MetaExpr) -> TokenStream using AstAccess {
    node.to_tokens()
}
```

### `$var` — raccourci d’identifiant {#var-identifier-shorthand}

Raccourci pour `${var}` lors de l’épissure d’une liaison de variable unique :

```verum
fn both_spellings(name: TokenStream) {
    let a = quote { let $name = 0; };
    let b = quote { let ${name} = 0; };
}
```

Utilisez `${expr}` chaque fois que vous épissez des expressions composées, des
accès aux champs ou des appels de méthode.

### `$[for pattern in iter { ... }]` — répétition {#for-pattern-in-iter-repetition}

Répète un gabarit cité sur une liste à la compilation liée à un identifiant nu
(`iter` doit être un identifiant, et non un appel de méthode tel que
`fields.iter()`, et le corps `{ ... }` s’étend sous forme d’arbres de jetons
cités bruts plutôt que d’instructions de niveau 1) :

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.TypeInfo;

meta fn derive_getters<T>() -> TokenStream using [TypeInfo] {
    let fields = TypeInfo.fields_of<T>();
    let type_tok = Token.ident(TypeInfo.name_of<T>());
    let mut methods = List<TokenStream>.new();

    for f in fields {
        let getter = Token.ident(f"get_{f.name}");
        let field_tok = Token.ident(f.name.clone());
        let ty_tok = Token.ident(f.type_name.clone());
        methods.push(quote {
            public fn $getter(&self) -> $ty_tok {
                self.$field_tok.clone()
            }
        });
    }

    quote {
        implement $type_tok {
            $[for m in methods { $m }]
        }
    }
}
```

Lorsque vous avez besoin de séparateurs explicites entre des flux répétés (tels
que des virgules dans une liste d’arguments), construisez une `List<TokenStream>`
et combinez-les avec `core.meta.quote.join_with(streams, sep)`.

### Émission conditionnelle {#conditional-emission}

`quote` n’introduit pas de syntaxe `$[if ...]` distincte. Calculez les fragments
conditionnels avec des expressions `if` Verum ordinaires et épissez le
`TokenStream` résultant :

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.{CompileDiag, Hygiene};

meta fn build_fn(debug_mode: Bool) -> TokenStream
    using [CompileDiag, Hygiene]
{
    let trace = if debug_mode {
        quote { print("entering foo"); }
    } else {
        TokenStream.empty()
    };
    quote {
        fn foo() -> Int {
            let x = 1;
            $trace
            x
        }
    }
}
```

### `$$var`, `$(stage N){ expr }` et `lift(expr)` — épissures multi-niveaux {#var-stage-n-expr-and-lift-expr-multi-stage-splices}

`quote(M) { ... }` cible un niveau inférieur explicite `M` (toujours strictement
inférieur au niveau englobant — par exemple `quote(1) { ... }` dans `meta(2) fn`,
et `quote(2) { ... }` dans `meta(3) fn`). À l’intérieur de quotes imbriqués :

- `$var` épisse dans le quote immédiatement englobant (niveau `N - 1`).
- `$$var` franchit une frontière de quote englobante (niveau `N - 2`) ;
  `$$$var` en franchit deux, et ainsi de suite.
- `$(stage N){ expr }` évalue explicitement `expr` au niveau `N`.
- `lift(expr)` élève une valeur de compilation au niveau courant en jetons.

Voir [Quoting multi-niveaux](./staging) pour des exemples complets et
l’arithmétique des niveaux.

## Construction de flux de jetons {#building-token-streams}

`core.meta.quote.QuoteBuilder` construit des flux de jetons par programme.
Utilisez `ident` pour les noms et `keyword` pour une orthographe source
représentée par `core.meta.token.Keyword`. Les orthographes sont sensibles à la
casse : `"fn"`, `"Some"` et `"mount"` produisent des jetons de mots-clés
distincts. `Keyword.from_name(&name)` retourne `Maybe.None` pour une orthographe
non reconnue ; passer une orthographe non reconnue directement à
`QuoteBuilder.keyword` provoque un panic.

`new_spanned(span)` et `with_span(span)` définissent le `MetaSpan` pour les
feuilles et délimiteurs de groupe nouvellement émis. `splice(stream)` préserve
les arbres fournis et leurs empans d’origine. `operator("->")` émet deux jetons
de ponctuation avec `Spacing.Joint` sur le premier et `Spacing.Alone` sur le
second.

```verum
mount core.meta.quote.QuoteBuilder;
mount core.meta.token.TokenStream;

fn declaration() -> TokenStream {
    let body = QuoteBuilder.new()
        .let_binding("copy", TokenStream.ident("input"))
        .build();
    QuoteBuilder.new()
        .function("read", TokenStream.ident("input"), TokenStream.ident("Int"), body)
        .build()
}
```

`core.meta.quote.join_with(streams, separator)` insère une copie du séparateur
entre les flux voisins tout en préservant les frontières de groupes. Avec une
liste vide, elle retourne `TokenStream.empty()` ; un singleton conserve ses
jetons d’origine.

À la compilation, `QuoteBuilder.interpolate` convertit un `T: ToTokens` via
`to_tokens()` et épisse le flux résultant. `QuoteBuilder.join` prend une
`List<T>` avec la même borne et émet une ponctuation séparatrice entre les
éléments. Les deux méthodes exigent le contexte `AstAccess`.

## Le modèle d’hygiène {#the-hygiene-model}

Verum implémente une **hygiène par ensembles de portées**
(`crates/verum_compiler/src/hygiene/`) : chaque identifiant porte un ensemble
de marques de portée opaques (`ScopeSet` / `SyntaxContext`). La résolution
sélectionne la liaison dont l’ensemble de portées est un sous-ensemble de
l’ensemble de portées de la référence, en préférant la correspondance la plus
spécifique.

### Les marques empêchent la capture accidentelle {#marks-prevent-accidental-capture}

Chaque expansion de quote forge une marque fraîche. Les liaisons introduites à
l’intérieur d’un quote portent cette marque et ne peuvent pas entrer en
collision avec les liaisons du code appelant :

```verum
meta fn opaque_bind() -> TokenStream {
    quote {
        let y = 200;
        y
    }
}

fn caller() {
    let y = 100;
    // Le `y` de la macro et le `y` de l’appelant portent des ensembles de portées différents ;
    // le `y` de l’appelant reste égal à 100.
}
```

### Les identifiants épissés conservent les marques de l’appelant {#spliced-identifiers-keep-caller-marks}

Lorsqu’un appelant passe un identifiant à une macro et que la macro l’épisse via
`$name` ou `${name}`, l’identifiant conserve l’ensemble de portées issu de son
origine afin de continuer à se résoudre vers la liaison de l’appelant :

```verum
meta fn assign_to(name: TokenStream, val: Int) -> TokenStream {
    quote {
        $name = ${lift(val)};
    }
}
```

### Violations d’hygiène {#hygiene-violations}

Après substitution des épissures, le compilateur revérifie les jetons déployés
pour détecter les violations d’hygiène (`M402` `HygieneViolation`, `M404`
`ScopeResolutionFailed`, `M408` `CaptureNotDeclared`). Si une macro doit
référencer une liaison de l’appelant, recevez-la explicitement en paramètre et
épissez-la plutôt que de la nommer implicitement dans `quote`.

### `Hygiene.gensym` {#hygiene-gensym}

Lorsqu’un quote introduit des variables temporaires ou des étiquettes qui
doivent rester distinctes d’une invocation à l’autre, demandez des noms frais au
contexte `Hygiene` :

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.Hygiene;

meta fn with_lock(body: TokenStream) -> TokenStream using [Hygiene] {
    let g = Token.ident(Hygiene.gensym("lock_guard"));
    let res = Token.ident(Hygiene.gensym("result"));
    quote {
        {
            let $g = self.lock.acquire();
            let $res = $body;
            drop($g);
            $res
        }
    }
}
```

`Hygiene.gensym(base)` retourne un nom `Text` unique garanti sans collision avec
le code utilisateur ou d’autres expansions. Pour du code multi-niveaux,
`Hygiene.stage_unique_ident(base)` incorpore les informations de niveau afin que
les noms restent distincts au-delà des frontières de niveaux.

### `Hygiene.call_site()`, `def_site()` et `mixed_site()` {#hygiene-callsite-defsite-and-mixedsite}

Toutes trois retournent un `MetaSpan` :

- **`Hygiene.call_site()`** — emplacement source et contexte d’hygiène où la
  macro a été invoquée. À utiliser pour les diagnostics côté appelant.
- **`Hygiene.def_site()`** — emplacement et contexte d’hygiène où la macro a été
  définie. À utiliser pour les assistants internes à la macro et les erreurs
  internes.
- **`Hygiene.mixed_site()`** — emplacement du site d’appel avec une sémantique
  de résolution du site de définition.

## Débogage des quotes et traces d’expansion {#quote-debugging-and-expansion-traces}

À l’intérieur d’une `meta fn`, émettez des repères de diagnostic avec
`CompileDiag.emit_note(...)` pour inspecter les jetons et empans générés
pendant la compilation. (Un indicateur CLI `--show-expansions` n’est pas
implémenté actuellement sur `verum build` ou `verum check`.)

### Trace d’expansion programmatique {#programmatic-expansion-trace}

Les outils du compilateur et les tests pilotant directement `QuoteExpander`
peuvent activer `ExpansionConfig.debug_bindings = true` (`false` par défaut,
zéro allocation lorsque désactivé) pour enregistrer une trace ordonnée de six
points de passage de l’hygiène :

| Sorte d’événement | Enregistré quand |
|-------------------|------------------|
| `EnterQuote` | `enter_quote` augmente la profondeur d’imbrication des quotes |
| `ExitQuote` | `exit_quote` diminue la profondeur d’imbrication des quotes |
| `Binding(BindingKind)` | `process_binding` enregistre une `Variable`, `Parameter`, `Function`, `Type`, `Macro`, `Pattern` ou `Label` |
| `Reference` | `process_reference` traite l’utilisation d’un identifiant |
| `Splice` | Une épissure `$name` se résout vers une recherche de liaison |
| `Lift` | Une expression `lift(expr)` est traitée |

Chaque `DebugBindingEvent` porte `kind`, `name`, `span` et `depth`, exposés via
`debug_bindings_log()` (emprunt) et `take_debug_bindings_log()` (drainage).

## Exemple détaillé — générateur hygiénique d’accesseurs {#worked-example-hygienic-getter-setter-generator}

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.{TypeInfo, AstAccess, Hygiene};

@derive_macro("Accessors")
public meta fn derive_accessors<T>() -> TokenStream
    using [TypeInfo, AstAccess, Hygiene]
{
    let type_tok = Token.ident(TypeInfo.name_of<T>());
    let fields = TypeInfo.fields_of<T>();
    let mut accessors = List<TokenStream>.new();

    for f in fields {
        let getter = Token.ident(f"get_{f.name}");
        let setter = Token.ident(f"set_{f.name}");
        let field_tok = Token.ident(f.name.clone());
        let ty_tok = Token.ident(f.type_name.clone());
        let param = Token.ident(Hygiene.gensym("value"));
        accessors.push(quote {
            public fn $getter(&self) -> &$ty_tok {
                &self.$field_tok
            }

            public fn $setter(&mut self, $param: $ty_tok) {
                self.$field_tok = $param;
            }
        });
    }

    quote {
        implement $type_tok {
            $[for item in accessors { $item }]
        }
    }
}
```

## Voir aussi {#see-also}

- **[Modèle de compilation](./compilation-model)** — quand l’expansion des quotes
  s’exécute.
- **[Sortes de macros](./macro-kinds)** — comment les quotes s’intègrent dans
  chaque sorte de macro.
- **[Quoting multi-niveaux](./staging)** — quotes multi-niveaux, `lift` et
  échappements `$$`.
- **[API de flux de jetons](./token-api)** — `TokenStream`, `Token`, `MetaSpan`
  et `CompileDiag`.
- **[Diagnostics](./error-codes)** — codes d’erreur de quote et d’hygiène
  `M400`–`M409`.
