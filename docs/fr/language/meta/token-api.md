---
sidebar_position: 6
title: "API de flux de tokens"
description: "Les types TokenStream, Token, Literal, TokenGroup, MetaSpan, CompileDiag et core.meta.reflection fournis dans la bibliothèque standard de Verum."
locale: "fr"
canonicalId: "language/meta/token-api"
canonicalSha256: "f5336af23ef842ee"
slug: "/fr/docs/language/meta/token-api"
---

# L’API de flux de tokens {#the-token-stream-api}

`quote { ... }` est le moyen déclaratif de construire de la syntaxe. Lorsqu’une méta-fonction doit inspecter les tokens entrants, manipuler des plages source (`spans`), interroger des métadonnées de type ou émettre des diagnostics structurés, elle utilise les modules de la bibliothèque standard sous `core.meta` :

| Module | Déclarations clés |
|--------|-------------------|
| `core.meta.token` | `TokenStream`, `TokenTree`, `Token`, `TokenKind`, `TokenGroup`, `Delimiter`, `Spacing`, `Keyword`, `Literal`, `StringKind`, `LexError` |
| `core.meta.quote` | `QuoteBuilder`, `GroupBuilder`, `QuotePart`, `join_with`, `parens`, `braces`, `brackets` |
| `core.meta.span` | `MetaSpan`, `SpanFlags`, `SourceLocation`, `SpanRange`, `MultiSpan` |
| `core.meta.reflection` | `TypeKind`, `FieldInfo`, `VariantInfo`, `VariantKind`, `GenericParam`, `ProtocolInfo`, `FunctionInfo`, `ParamInfo`, `Visibility`, `FieldOffset` |
| `core.meta.attribute` | `Attribute`, `AttributeArg`, `MetaAttributeValue`, `CfgPredicate`, `DeriveInfo`, `ReprInfo` |
| `core.meta.contexts` | Quatorze méta-contextes (`TypeInfo`, `AstAccess`, `CompileDiag`, `Hygiene`, `BuildAssets`, `MetaRuntime`, `MacroState`, `StageInfo`, `CodeSearch`, `ProjectInfo`, `SourceMap`, `Schema`, `DepGraph`, `MetaBench`), poignées AST opaques (`MetaExpr`, `core.meta.contexts.Type`, `Item`, `Pattern`, `Statement`, `MetaBlock`) et `ToTokens` |

## Démarrage rapide {#quick-start}

```verum
mount core.meta.token.{TokenStream, Delimiter};

fn build_and_inspect_tokens() {
    let head = TokenStream.ident("point");
    let parsed = TokenStream.from_str("x + y").unwrap();
    let grouped = parsed.wrap(Delimiter.Parenthesis);
    let combined = head + grouped;
    assert(!combined.is_empty());
    assert_eq(combined.len(), 2);
    assert(combined.flatten().len() >= 4);
}
```

## Le modèle de données {#the-data-model}

La métaprogrammation inspecte la syntaxe à deux niveaux :

1. **Arbres de tokens (`core.meta.token`)** — des séquences équilibrées d’éléments `TokenTree` (`Leaf(Token)` ou `Grouped(TokenGroup)`). Produits par `quote { ... }`, `QuoteBuilder` et `TokenStream.from_str(...)`.
2. **Réflexion et poignées AST opaques (`core.meta.reflection` et `AstAccess`)** — des enregistrements de réflexion structurés (`FieldInfo`, `VariantInfo`, `FunctionInfo`, `ProtocolInfo`, `TypeKind`) retournés par `TypeInfo`, ainsi que des poignées AST opaques du compilateur (`MetaExpr`, `core.meta.contexts.Type`, `Item`, `Pattern`, `Statement`, `MetaBlock`) analysées et visitées via `AstAccess`.

:::info{title="Pas de famille de structures séparées Ident, Punct ou *Ast"}

Les identificateurs et la ponctuation sont des variantes de `TokenKind` sur `Token` (`TokenKind.Ident(Text)` et `TokenKind.Punct(Char, Spacing)`), et non des types structures autonomes. De même, il n’existe pas de structures publiques `FnAst`, `TypeAst`, `BlockAst` ou `Quotable` dans `core.meta` : utilisez `Token` / `TokenStream` pour les tokens, `ToTokens` pour la conversion en tokens, les poignées `AstAccess` (`MetaExpr`, `Item`, `MetaBlock`, …) pour les nœuds AST analysés, et `core.meta.reflection` (`FunctionInfo`, `FieldInfo`, `VariantInfo`) pour les métadonnées structurées.

:::

## `TokenStream` {#tokenstream}

`TokenStream` est une séquence ordonnée de valeurs `TokenTree` portant un `MetaSpan` englobant (`core.meta.token`) :

```verum
public type TokenTree is
    | Leaf(Token)
    | Grouped(TokenGroup);

public type TokenStream is {
    tokens: List<TokenTree>,
    span: MetaSpan,
};
```

### Opérations principales {#core-operations}

| Méthode | Retourne | Rôle |
|---------|----------|------|
| `TokenStream.empty()` | `TokenStream` | Créer un flux vide |
| `TokenStream.from_token(token)` / `.from_tree(tree)` | `TokenStream` | Feuille ou arbre de tokens unique |
| `TokenStream.from_trees(trees)` | `TokenStream` | Prendre possession d’une `List<TokenTree>` ordonnée |
| `TokenStream.ident(name)` / `.literal(lit)` / `.punct(ch, sp)` | `TokenStream` | Constructeurs pratiques de flux à un seul token |
| `TokenStream.from_str(source)` | `Result<TokenStream, LexError>` | Effectuer l’analyse lexicale d’une chaîne source `Text` en tokens |
| `stream.is_empty()` / `.len()` / `.span()` | `Bool` / `Int` / `MetaSpan` | Taille du flux et plage couvrante |
| `stream.push(tree)` / `.append(other)` / `.prepend(other)` | `TokenStream` | Consommer et combiner des flux (prend aussi en charge `+` via `Add`) |
| `stream.first()` / `.last()` | `Maybe<&TokenTree>` | Emprunter le premier ou le dernier arbre de premier niveau |
| `stream.trees()` / `.trees_mut()` | `&List<TokenTree>` / `&mut List<TokenTree>` | Emprunter les arbres de premier niveau dans l’ordre du source |
| `stream.into_trees()` | `List<TokenTree>` | Consommer le flux en ses arbres de premier niveau |
| `stream.clone()` | `TokenStream` | Copier en profondeur le flux et les groupes imbriqués avec leurs plages |
| `stream.to_trees()` | `List<TokenTree>` | Copier chaque arbre, délimiteur, feuille et plage |
| `stream.flatten()` | `List<Token>` | Copier tous les tokens feuilles dans l’ordre du source à travers les groupes imbriqués |
| `stream.take(n)` / `.skip(n)` / `.split_at(index)` | `TokenStream` / `(TokenStream, TokenStream)` | Découper ou scinder aux frontières d’arbres de premier niveau |
| `stream.wrap(delimiter)` | `TokenStream` | Envelopper le flux dans un `TokenGroup` |
| `stream.map(f)` / `.filter(p)` / `.filter_map(f)` | `TokenStream` | Transformer les arbres de premier niveau dans l’ordre du source |
| `stream.with_span(span)` | `TokenStream` | Appliquer `span` au flux et à ses arbres |

### Combinaison de flux de tokens {#combining-token-streams}

`TokenStream` implémente `Add` (`a + b`) et peut être inséré directement dans `quote { ... }` :

```verum
let preamble = quote { let step = 1; };
let body = quote { compute(x + step) };
let full = quote { $preamble $body };
```

### Analyse lexicale de texte en tokens {#lexing-text-into-tokens}

`TokenStream.from_str(source: Text) -> Result<TokenStream, LexError>` exécute uniquement l’analyseur lexical. Il s’arrête à la première séquence lexicale invalide, sans vérifier la grammaire de plus haut niveau ; passez le flux résultant à `AstAccess.parse_expr` ou `AstAccess.parse_item` pour valider la grammaire :

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.BuildAssets;

meta fn load_tokens() -> TokenStream using [BuildAssets] {
    match BuildAssets.load_text("codegen/fragment.vr") {
        Result.Ok(raw) => match TokenStream.from_str(raw) {
            Result.Ok(ts) => ts,
            Result.Err(_) => TokenStream.empty(),
        },
        Result.Err(_) => TokenStream.empty(),
    }
}
```

## `Token`, `TokenKind` et `Spacing` {#token-tokenkind-and-spacing}

Une feuille dans un `TokenTree` est un `Token { kind: TokenKind, span: MetaSpan }` :

```verum
public type TokenKind is
    | Ident(Text)
    | Kw(Keyword)
    | Lit(Literal)
    | Punct(Char, Spacing)
    | DocComment(Text)
    | Eof;

public type Spacing is
    | Joint   // suivi immédiatement d’une autre ponctuation (p. ex. `-` dans `->`)
    | Alone;  // séparé des tokens suivants
```

### Constructeurs et accesseurs sur `Token` {#constructors-and-accessors-on-token}

| Méthode | Retourne | Rôle |
|---------|----------|------|
| `Token.ident(name)` / `Token.ident_spanned(name, span)` | `Token` | Créer un token identificateur |
| `Token.keyword(kw)` | `Token` | Créer un token mot-clé |
| `Token.literal(lit)` | `Token` | Créer un token littéral |
| `Token.punct(ch, spacing)` | `Token` | Créer un token de ponctuation |
| `token.is_ident()` / `token.as_ident()` | `Bool` / `Maybe<Text>` | Tester et extraire un nom d’identificateur |
| `token.is_keyword()` / `token.as_keyword()` | `Bool` / `Maybe<Keyword>` | Tester et extraire un mot-clé |
| `token.is_literal()` / `token.as_literal()` | `Bool` / `Maybe<&Literal>` | Tester et emprunter la charge utile d’un littéral |
| `token.is_punct()` / `token.as_punct()` | `Bool` / `Maybe<(Char, Spacing)>` | Tester et extraire la ponctuation |
| `token.with_span(span)` | `Token` | Remplacer le `MetaSpan` du token |

Pour construire des noms d’identificateurs hygiéniques frais, appelez `Hygiene.gensym("prefix")` ou `Hygiene.stage_unique_ident("prefix")` (les deux retournent `Text`), puis enveloppez avec `Token.ident(...)` ou `TokenStream.ident(...)`.

## `Literal` {#literal}

Empruntez la charge utile littérale d’un token avec `token.as_literal()`. Les constructeurs `Literal.int`, `Literal.float`, `Literal.string`, `Literal.char` et `Literal.bool` construisent les littéraux standard ; `Literal.raw_string` et `Literal.format_string` préservent les métadonnées de genre de chaîne.

| Accesseur | Résultat |
|-----------|----------|
| `literal.as_int()` | `Maybe<Int>` |
| `literal.as_float()` | `Maybe<Float64>` |
| `literal.as_string()` | `Maybe<&Text>` (emprunté depuis le littéral) |

Chaque accesseur retourne `Maybe.None` pour les autres genres de littéraux. Effectuez un filtrage par motif sur `Literal.Char(c)` et `Literal.Bool(b)` directement pour les littéraux caractère et booléen. Le `Token` englobant porte le `MetaSpan` source.

## `TokenGroup` et `Delimiter` {#tokengroup-and-delimiter}

Un `TokenGroup` représente un sous-flux délimité équilibré :

```verum
public type Delimiter is
    | Parenthesis   // ( ... )
    | Brace         // { ... }
    | Bracket       // [ ... ]
    | Invisible;    // regroupement sans délimiteurs visibles

public type TokenGroup is {
    delimiter: Delimiter,
    tokens: TokenStream,
    span: MetaSpan,
};
```

`Delimiter.Invisible` préserve la précédence des opérateurs lors de l’expansion sans introduire de parenthèses visibles dans les diagnostics ou la sortie formatée. Utilisez `group.delimiter()`, `group.tokens()`, `group.tokens_mut()` et `group.into_tokens()` pour inspecter ou désenvelopper des groupes.

## `AstAccess` et poignées AST opaques {#astaccess-and-opaque-ast-handles}

`core.meta.contexts.AstAccess` analyse des valeurs `TokenStream` en poignées opaques du compilateur (`MetaExpr`, `core.meta.contexts.Type`, `Item`, `Pattern`, `Statement`, `MetaBlock`), prend en charge l’analyse avec récupération d’erreurs (`parse_*_recovery`), la visite d’AST (`visit_expr`, `visit_type`, `visit_item`, `visit_all_exprs`) et l’impression structurée (`pretty_print`, `pretty_print_expr`, `pretty_print_type`).

Quatre de ces types de poignées (`MetaExpr`, `core.meta.contexts.Type`, `Item` et `Pattern`, ainsi que `TokenStream`) implémentent `ToTokens` (`meta fn to_tokens(&self) -> TokenStream using AstAccess`), en préservant l’ordre des tokens et les plages d’origine (`Statement` et `MetaBlock` n’implémentent pas `ToTokens`).

## Réflexion — `TypeInfo` et `core.meta.reflection` {#reflection-typeinfo-and-core-meta-reflection}

Utilisez `TypeInfo` pour inspecter un paramètre de type générique `T` à la compilation :

| Méthode | Retourne |
|---------|----------|
| `TypeInfo.name_of<T>()` | Nom canonique pointé du type (`Text`) |
| `TypeInfo.simple_name_of<T>()` | Nom non qualifié du type (`Text`) |
| `TypeInfo.module_of<T>()` | Chemin du module de définition (`Text`) |
| `TypeInfo.kind_of<T>()` | `TypeKind` (`Struct`, `Enum`, `Newtype`, `Unit`, `Protocol`, `Tuple`, `Array`, …) |
| `TypeInfo.fields_of<T>()` | `List<FieldInfo>` |
| `TypeInfo.variants_of<T>()` | `List<VariantInfo>` |
| `TypeInfo.generics_of<T>()` | `List<GenericParam>` |
| `TypeInfo.protocols_of<T>()` | `List<ProtocolInfo>` |
| `TypeInfo.implements<T, P>()` | `Bool` |
| `TypeInfo.attributes_of<T>()` | `List<Attribute>` |
| `TypeInfo.functions_of<T>()` | `List<FunctionInfo>` |
| `TypeInfo.is_copy<T>()` / `.is_send<T>()` / `.is_sync<T>()` / `.is_sized<T>()` | `Bool` |
| `TypeInfo.memory_layout_of<T>()` / `.field_offset<T>(name)` | `List<FieldOffset>` / `Maybe<FieldOffset>` |
| `T.size` / `T.alignment` / `T.stride` | `Int` (propriétés de type) |

`FieldInfo` et `VariantInfo` portent `name`, `index`, `attributes`, `doc` et `span`, ainsi que `has_attribute(name)` et `get_attribute(name) -> Maybe<&Attribute>` (retournant le premier attribut correspondant dans l’ordre du source). Un nom de champ vide ou un nom décimal ASCII identifie un champ de tuple.

`ProtocolInfo.all_methods()` emprunte les méthodes requises suivies des méthodes fournies dans l’ordre. `FunctionInfo.self_param()` emprunte le récepteur lorsqu’il est présent et `non_self_params()` emprunte les paramètres restants. `VariantInfo.pattern()`, `FunctionInfo.signature()` et `LifetimeParam.declaration()` retournent un `Text` possédé.

### Vérification des contraintes avant l’émission {#checking-constraints-before-emitting}

```verum
if !TypeInfo.implements<T, Copy>() {
    CompileDiag.emit_error(
        f"cannot derive TriviallyCopyable for {TypeInfo.name_of<T>()}: not Copy",
        Hygiene.call_site(),
    );
    return TokenStream.empty();
}
```

## `MetaSpan` {#metaspan}

Les tokens, attributs et enregistrements de réflexion portent un `MetaSpan` issu de `core.meta.span` (distinct de `core.tracing.data.Span`). Appelez `location()` pour résoudre un `MetaSpan` en un `SourceLocation` (fichier, ligne, colonne, décalage) lorsque les informations source sont disponibles.

| Méthode | Retourne | Rôle |
|---------|----------|------|
| `MetaSpan.call_site()` | `MetaSpan` | Site d’invocation de la macro |
| `MetaSpan.def_site()` | `MetaSpan` | Site de définition de la macro |
| `MetaSpan.mixed_site()` | `MetaSpan` | Emplacement du site d’appel avec hygiène du site de définition |
| `MetaSpan.synthetic()` | `MetaSpan` | Plage synthétique sans position source |
| `span.location()` | `Maybe<SourceLocation>` | Fichier, ligne, colonne, décalage (lorsque non synthétique) |
| `span.start()` / `span.end()` | `Int` | Décalages en octets |
| `span.len()` / `span.is_empty()` | `Int` / `Bool` | Largeur en octets |
| `span.join(other)` | `MetaSpan` | Plus petite plage couvrante |
| `span.subspan(start, end)` | `Maybe<MetaSpan>` | Sous-plage semi-ouverte plus étroite |
| `span.source_text()` | `Maybe<Text>` | Texte source couvert par la plage |
| `span.overlaps(other)` / `.contains(other)` | `Bool` | Prédicats d’intervalle |
| `span.is_expansion()` / `.is_synthetic()` | `Bool` | Drapeaux d’origine |
| `span.resolved_at_call_site()` / `.resolved_at_def_site()` | `MetaSpan` | Ré-étiqueter l’hygiène de la plage |

Lorsqu’ils sont appelés dans du code d’exécution ordinaire, les quatre constructeurs de site retournent des plages synthétiques avec des identités d’hygiène distinctes (`call_site()`, `def_site()` et `mixed_site()` sont distincts ; `synthetic()` partage l’identité d’hygiène du site d’appel). Pour les plages d’exécution sans emplacement, `a.join(b)` retourne une plage avec l’hygiène de `a`, et `a.subspan(0, 0)` retourne `Maybe.Some(...)` tandis que tout autre intervalle retourne `Maybe.None`.

Effectuez toujours un filtrage par motif sur `location()` et `source_text()` car les plages synthétiques n’ont ni fichier ni octets source :

```verum
match span.location() {
    Maybe.Some(loc) => print(loc.display()),
    Maybe.None => print("<synthetic>"),
}
```

### Itération sur les plages de diagnostic (`MultiSpan`) {#iterating-diagnostic-spans-multispan}

`MultiSpan.iter()` retourne un instantané possédé produisant d’abord la plage principale avec l’étiquette `Maybe.None`, suivi des plages étiquetées dans l’ordre d’insertion. Muter le `MultiSpan` d’origine n’affecte pas un itérateur existant ; utilisez `into_iter()` lors du transfert de propriété.

## Diagnostics — `CompileDiag` {#diagnostics-compilediag}

`core.meta.contexts.CompileDiag` est la surface de diagnostic pour les méta-fonctions :

```verum
CompileDiag.emit_error(message: Text, span: MetaSpan);
CompileDiag.emit_warning(message: Text, span: MetaSpan);
CompileDiag.emit_note(message: Text, span: MetaSpan);
CompileDiag.emit_help(message: Text, span: MetaSpan);
CompileDiag.emit_error_with_code(code: Text, message: Text, span: MetaSpan);
CompileDiag.emit_warning_with_code(code: Text, message: Text, span: MetaSpan);
CompileDiag.has_errors() -> Bool;
CompileDiag.error_count() -> Int;
CompileDiag.warning_count() -> Int;
```

Il n’existe pas d’`abort` : émettez une erreur et retournez `TokenStream.empty()` afin que plusieurs diagnostics puissent s’accumuler en une seule passe de compilation.

### Diagnostics structurés (`DiagnosticBuilder`) {#structured-diagnostics-diagnosticbuilder}

```verum
CompileDiag.diagnostic()
    .error("unsupported variant")
    .code("E9001")
    .primary_span(v.span, "this variant uses a tuple shape")
    .secondary_span(t.span, "this generator only handles records")
    .help("convert the variant to a record")
    .emit();
```

Utilisez `.warning(...)` pour les diagnostics non fatals et `.suggest(message, span, replacement)` pour les actions de code applicables automatiquement.

## Exemple guidé — extraction et validation d’un littéral de flux de tokens {#worked-example-extracting-and-validating-a-token-stream-literal}

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.{AstAccess, CompileDiag, Hygiene};

fn text_literal_of(ts: &TokenStream) -> Maybe<Text> {
    let tree = ts.first()?;
    let token = tree.as_token()?;
    let literal = token.as_literal()?;
    let text = literal.as_string()?;
    Maybe.Some(text.clone())
}

type ParsedSql is { canonical: Text, bind_params: List<BindParam> };

implement ParsedSql {
    fn to_canonical_sql(&self) -> Text { self.canonical.clone() }
}

public meta fn check_sql(tokens: TokenStream) -> TokenStream
    using [AstAccess, CompileDiag, Hygiene]
{
    let text = match text_literal_of(&tokens) {
        Maybe.Some(t) => t,
        Maybe.None => {
            CompileDiag.emit_error(
                "expected a single string literal argument",
                Hygiene.call_site(),
            );
            return TokenStream.empty();
        }
    };

    let parsed = match SqlParser.parse(&text) {
        Result.Ok(ast) => ast,
        Result.Err(err) => {
            CompileDiag.diagnostic()
                .error(err.message.clone())
                .primary_span(err.span, err.hint.clone())
                .help("check the query against the configured SQL dialect")
                .emit();
            return TokenStream.empty();
        }
    };

    // Valider la syntaxe des paramètres liés (toutes les erreurs collectées en une passe).
    // La résolution de portée a lieu plus tard lors de la passe 3 (vérification de types).
    for param in parsed.bind_params.iter() {
        if TokenStream.from_str(param.name.clone()) is Result.Err(_) {
            CompileDiag.emit_error(
                f"SQL bind parameter :{param.name} is not a valid Verum identifier",
                param.span,
            );
        }
    }

    quote {
        Database.execute(${lift(parsed.to_canonical_sql())})
    }
}
```

## Voir aussi {#see-also}

- **[Modèle de compilation](./compilation-model)** — quand les méta-fonctions s’exécutent.
- **[Types de macros](./macro-kinds)** — les quatre formes de macros.
- **[Quote et hygiène](./quote-and-hygiene)** — `quote { ... }` et `QuoteBuilder`.
- **[`stdlib → meta`](/fr/docs/stdlib/meta)** — référence complète de l’API des quatorze méta-contextes.
- **[Diagnostics](./error-codes)** — codes d’erreur méta et recommandations du linter.
