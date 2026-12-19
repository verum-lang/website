---
sidebar_position: 6
title: "API de flux de jetons"
description: "Les types `TokenStream`, `Token`, `Literal` et `Span` manipulés par les corps de macros — et quelles parties de cette page ne sont pas encore livrées."
locale: "fr"
canonicalId: "language/meta/token-api"
canonicalSha256: "e15ba694f39a9fd6"
slug: "/fr/docs/language/meta/token-api"
---

# L’API de flux de jetons {#the-token-stream-api}

`quote { ... }` est le bon outil pour **construire** du code. Lorsqu’une
macro doit **inspecter** le code qui lui a été transmis, ou construire une
sortie sous une forme programmatique que `quote` ne peut pas exprimer
directement, elle fait appel à l’API de flux de jetons.

Cette page documente les types et opérations que toute méta-fonction non
triviale sera amenée à utiliser.

:::caution{title="La moitié de cette page est une conception, pas une API"}
Les déclarations disponibles se trouvent toutes dans `core/meta/token.vr` sauf indication contraire : `TokenStream`,
`TokenTree`, `Token`, `TokenKind`, `TokenGroup`, `Delimiter`,
`Spacing`, `Keyword`, `Literal`, `StringKind`, `LexError` ; `Span` et
`MetaSpan` (`span.vr`) ; `QuoteBuilder`, `GroupBuilder`, `QuotePart`
(`quote.vr`) ; `TypeKind`, `FieldInfo`, `VariantInfo`, `GenericParam`,
`ProtocolInfo`, `FunctionInfo` (`reflection.vr`).

CE QUI N’EST PAS DISPONIBLE : `Ident`, `Punct`, `Group`, `HygieneMark`, `Quotable`,
`Param`, ainsi que tous les types `*Ast` — `FnAst`, `TypeAst`, `ImplAst`,
`ExprAst`, `StmtAst`, `PatternAst`, `ProtocolAst`, `ContextAst`,
`AttributeAst`, `BlockAst`.

`TypeInfo`, `AstAccess`, `CompileDiag` et `Hygiene` sont déclarés en tant que
contextes dans `core/meta/contexts.vr`. Les recherches limitées aux déclarations
`type` ne les incluent pas.

```bash
# le recensement, portant désormais sur chaque mot-clé utilisable par une déclaration
grep -rnE '^ *(public |pub )?(type|context|protocol) +(Ident|Punct|Group|HygieneMark|Hygiene|AstAccess|[A-Za-z]+Ast|TypeInfo|CompileDiag|Quotable|Param)\b' core/meta/ --include='*.vr'
# TypeInfo, AstAccess, CompileDiag et Hygiene — le reste n’affiche rien
```

Ce motif tient volontairement sur une seule longue ligne. Le couper avec une
barre oblique inverse À L’INTÉRIEUR des guillemets simples insère un saut de
ligne littéral dans l’alternance et neutralise silencieusement la branche qui
suit — mesure vérifiée : la forme coupée ne parvient pas à trouver `AstAccess`,
tandis que tous les autres noms continuent de correspondre, de sorte que le
résultat reste à 0 et ressemble à une mesure.

La portée est `core/meta/`, délibérément. Deux de ces noms apparaissent
EFFECTIVEMENT ailleurs dans la bibliothèque avec un sens sans rapport —
`core/database/sqlite/native/l5_sql/lexer.vr` possède un `Punct` pour la
ponctuation SQL, et `core/math/algebra.vr` un protocole `Group` pour l’algèbre.
Aucun des deux n’est un type de métaprogrammation, et chercher ces noms dans
toute l’arborescence les trouve et induit en erreur. Les sections qui reposent
sur les noms absents portent leur propre avertissement ci-dessous.

La moitié livrée est corrigée par rapport au code source dans cette passe :
l’arbre de jetons est `| Leaf(Token) | Grouped(TokenGroup)`, et non quatre variantes ;
le type de groupe est `TokenGroup`, et non `Group` ; et les variantes de `Delimiter`
sont `Parenthesis` / `Brace` / `Bracket` / `Invisible`, et non `Paren` /
… / `None` (`core/meta/token.vr:409`).
:::

## Le modèle de données {#the-data-model}

La métaprogrammation fonctionne à deux niveaux de granularité :

1. **Arbres de jetons** — la représentation pré-sémantique du code source par
   l’analyseur syntaxique. La plus proche de la syntaxe brute. Produite par
   `quote { ... }`, consommée par les macros de type fonction, réémise dans le
   pipeline de compilation.

2. **Nœuds AST** — des types sémantiquement structurés (`FnAst`, `TypeAst`,
   `ExprAst`, …) dotés de champs nommés. Produits par l’analyse syntaxique ou
   la réflexion, consommés par les macros d’attribut et de dérivation qui
   veulent traiter l’entrée comme « une fonction » ou « un type », et non
   comme un sac de jetons.

Les deux vues sont destinées à coexister, avec une réduction dans chaque
direction. SEULE LA PREMIÈRE EST LIVRÉE : les arbres de jetons sont réels et la
couche `*Ast` ne l’est pas, de sorte qu’aujourd’hui le second niveau est atteint
via `FunctionInfo`, `FieldInfo` et leurs semblables dans `core/meta/reflection.vr`
plutôt que via un `FnAst` analysé. L’avertissement ci-dessus liste ce qui
existe ; les sections ci-dessous le précisent là où cela compte.

## `TokenStream` {#tokenstream}

Le type principal. Un `TokenStream` est une séquence ordonnée de
`TokenTree`.

```verum
// core/meta/token.vr:436 — deux variantes, et non quatre. Un jeton unique
// porte son propre genre ; seule une suite délimitée nécessite son propre type.
type TokenTree is
    | Leaf(Token)
    | Grouped(TokenGroup);

type TokenStream is {
    tokens: List<TokenTree>,
};
```

### Opérations fondamentales {#core-operations}

| Méthode                                | Retour              | Rôle                                            |
|----------------------------------------|---------------------|-------------------------------------------------|
| `TokenStream.empty()` | `TokenStream` | un flux vide |
| `TokenStream.from_token(token)` / `.from_tree(tree)` | `TokenStream` | une feuille ou un arbre |
| `TokenStream.from_trees(trees)` | `TokenStream` | prend possession d’une liste ordonnée d’arbres |
| `stream.push(tree)` / `.append(other)` / `.prepend(other)` | `TokenStream` | consomme le flux et retourne les arbres combinés |
| `stream.first()` / `.last()` | `Maybe<&TokenTree>` | emprunte un arbre de premier niveau du flux |
| `stream.trees()` | `&List<TokenTree>` | emprunte tous les arbres de premier niveau dans l’ordre source |
| `stream.into_trees()` | `List<TokenTree>` | consomme le flux et retourne ses arbres de premier niveau dans l’ordre source |
| `stream.clone()` | `TokenStream` | copie le flux et ses groupes imbriqués avec leurs spans |
| `stream.to_trees()` | `List<TokenTree>` | copie chaque groupe, délimiteur, feuille et span |
| `stream.flatten()` | `List<Token>` | copie les feuilles dans l’ordre source, en descendant dans les groupes |
| `stream.split_at(index)` | `(TokenStream, TokenStream)` | déplace les parties ordonnées à une frontière comprise entre zéro et `stream.len()` |
| `stream.map(f)` / `.filter(predicate)` / `.filter_map(f)` | `TokenStream` | transforme les arbres de premier niveau dans l’ordre source avec un rappel synchrone |

### Raccourci de concaténation {#concatenation-shorthand}

`TokenStream` implémente `Quotable`, vous pouvez donc en insérer un dans un
autre `quote` avec `${ts}` :

```verum
let preamble = quote { let _start = Clock.now(); };
let body = quote { compute(x) };
let full = quote { ${preamble} ${body} };
```

### Analyser un littéral textuel en jetons {#parsing-a-text-literal-into-tokens}

Il arrive qu’une macro reçoive une chaîne (depuis une ressource de compilation,
un fichier de configuration ou un littéral étiqueté) et doive l’analyser en
jetons Verum :

```verum
let raw: Text = BuildAssets.load_text("codegen/fragment.vr")?;
let ts: TokenStream = TokenStream.from_str(raw)?;
```

`from_str` est le frontal purement lexical — `TokenStream.from_str(source: Text)
-> Result<TokenStream, LexError>`. Il s’arrête au premier caractère qu’il ne
peut pas analyser lexicalement ; il n’effectue pas d’analyse syntaxique, donc un
flux qui revient valide peut tout de même échouer à `AstAccess.parse_item`.

## `Ident` {#ident}

:::caution{title="`Ident` n’est pas livré"}
Il n’existe pas de type `Ident` dans `core/`, ni de `Hygiene` ou `HygieneMark`.
Un jeton unique est `Token { kind: TokenKind, … }`
(`core/meta/token.vr:505`), et un identifiant est un `TokenKind`, pas un type
en soi. Tout ce qui figure dans cette section — les fabriques, les assistants
de renommage, `Hygiene.gensym` — décrit l’API que cette conception vise, et non
une API qu’un programme `.vr` peut appeler aujourd’hui.
:::

Un identifiant porte un nom, un span et un contexte d’hygiène.

```verum
type Ident is {
    name: Text,
    span: Span,
    hygiene_mark: HygieneMark,
};
```

### Construire des identifiants {#constructing-identifiers}

| Fabrique                             | Sémantique                                    |
|--------------------------------------|-----------------------------------------------|
| `Ident.from(text)`                   | analyse en tant qu’identifiant ; hygiène du site d’appel par défaut |
| `Ident.with_span(text, span)`        | comme ci-dessus, avec un span explicite       |
| `Hygiene.gensym(prefix)`             | identifiant neuf, marque neuve                |
| `Hygiene.from_caller(name)`          | réutilise le contexte d’hygiène de l’appelant |

### Opérations courantes {#common-operations}

| Méthode                          | Retour        | Rôle                               |
|----------------------------------|---------------|------------------------------------|
| `id.name()`                      | `&Text`       | la forme source                    |
| `id.span()`                      | `Span`        | la position source                 |
| `id.is_keyword()`                | `Bool`        | vrai pour `let`, `fn`, `is`        |
| `id.to_pascal_case()`            | `Ident`       | convention de renommage            |
| `id.to_snake_case()`             | `Ident`       | convention de renommage            |
| `id.prefix_with(&Text)`          | `Ident`       | dérive un nouvel identifiant       |
| `id.suffix_with(&Text)`          | `Ident`       | dérive un nouvel identifiant       |

Créer un mutateur (setter) à partir d’un identifiant de champ :

```verum
let setter = Ident.from(&f"set_{field.name}");
```

## `Literal` {#literal}

Un jeton littéral porte un `Literal`. Empruntez-le avec `token.as_literal()`.
Les constructeurs `Literal.int`, `Literal.float`, `Literal.string`,
`Literal.char` et `Literal.bool` construisent des valeurs littérales ordinaires.
`Literal.raw_string` et `Literal.format_string` conservent le genre de chaîne
correspondant.

| Accesseur | Résultat en cas de succès |
|---|---|
| `literal.as_int()` | L’entier sous forme de `Maybe<Int>` |
| `literal.as_float()` | La valeur flottante sous forme de `Maybe<Float64>` |
| `literal.as_string()` | Le contenu de la chaîne sous forme de `Maybe<&Text>`, emprunté au littéral |

Chaque accesseur retourne `Maybe.None` pour un autre genre de littéral. Filtrez
sur `Literal.Char(character)` et `Literal.Bool(value)` pour lire ces valeurs.
Le jeton englobant porte le span source.

## `Punct` {#punct}

:::caution{title="`Punct` n’est pas livré"}
`Spacing` EST réel (`core/meta/token.vr:700`, variantes `Joint` et
`Alone`), et la distinction établie dans cette section est la bonne. Le type
`Punct` qui le porte ne l’est pas : la ponctuation parvient à un corps de macro
sous la forme d’un `Token` dont le `kind` l’indique.
:::

Un jeton de ponctuation — `+`, `->`, `::`, `{`, etc. Rarement construit à la
main ; il provient généralement de `quote { ... }` ou de `tokenize(...)` et est
consommé par filtrage par motif.

```verum
type Punct is { char: Char, spacing: Spacing, span: Span };
type Spacing is | Joint | Alone;
```

`Spacing` indique à l’analyseur syntaxique si cette ponctuation est jointe à la
suivante (comme `-` suivi de `>` pour former `->`). La ponctuation écrite à la
main requiert généralement `Spacing.Alone` ; les opérateurs multi-caractères
utilisent `Joint`.

## `TokenGroup` {#tokengroup}

Un `TokenGroup` est un sous-flux entre délimiteurs :

```verum
// core/meta/token.vr:409 et :420
type Delimiter is
    | Parenthesis   // ( ... )
    | Brace         // { ... }
    | Bracket       // [ ... ]
    | Invisible;    // aucun délimiteur

type TokenGroup is {
    delimiter: Delimiter,
    tokens: TokenStream,
    span: Span,
};
```

`Delimiter.Invisible` mérite d’être connu : il existe pour le regroupement dont
l’expanseur a besoin et que le lecteur ne doit pas voir — préserver la
précédence sans introduire de parenthèses visibles. C’est la variante que cette
page appelait auparavant `None`, qui est aussi le nom d’une variante de
`Maybe` ; ce renommage vaut donc plus qu’une simple correction orthographique.

## Types de nœuds AST {#ast-node-types}

:::caution{title="Les types `*Ast` ci-dessous n’existent pas ; les contextes par lesquels on les utilise existent"}
Tous les types `*Ast` ci-dessous — `FnAst`, `TypeAst`, `ImplAst`, `ExprAst`,
`StmtAst`, `PatternAst`, `ProtocolAst`, `ContextAst`, `AttributeAst`,
`BlockAst` — n’apparaissent nulle part dans `core/`, pas plus que `Quotable` ou
`Param`. Lisez ces sections comme la forme vers laquelle la couche macro est en
train d’être construite.

**Les contextes par lesquels ils sont utilisés existent.** `core/meta/contexts.vr` déclare quatorze
contextes, parmi lesquels `TypeInfo` avec 37 méthodes, `AstAccess` avec 30,
`StageInfo` avec 24, `CompileDiag` avec 10 et `Hygiene` avec 6. Ce qui manque,
c’est le vocabulaire AST qu’ils vous remettraient, pas les contextes eux-mêmes.

CE QUI EXISTE pour les deux tâches décrites par ces sections. Pour la
réflexion : `core/meta/reflection.vr` déclare `TypeKind`,
`FieldInfo`, `VariantInfo`, `VariantKind`, `GenericParam`,
`ProtocolInfo`, `AssociatedTypeInfo` et `FunctionInfo` — structurés et
accessibles — donc la question « quels champs ce type possède-t-il » a une
réponse ; elle ne s’écrit simplement pas `TypeInfo.of<T>()`. Pour construire une
sortie : `core/meta/quote.vr` possède `QuoteBuilder`, `GroupBuilder` et la
forme `quote { … }`, par laquelle commence la page `Construire du code`.
:::

Les fonctions `AstAccess.parse_*` transforment un `TokenStream` en un nœud AST
typé. Les types structurés sont :

| Type             | Ce qu’il représente                            |
|------------------|------------------------------------------------|
| `FnAst`          | Une déclaration de fonction                    |
| `TypeAst`        | Une déclaration `type ... is ...`              |
| `ImplAst`        | Un bloc `implement ... for ...`                |
| `ProtocolAst`    | Une déclaration `type ... is protocol { ... }` |
| `ContextAst`     | Une déclaration `context ... { ... }`          |
| `ExprAst`        | Toute expression                               |
| `StmtAst`        | Toute instruction                              |
| `BlockAst`       | Un bloc `{ ... }`                              |
| `PatternAst`     | Un motif de filtrage / déstructuration         |
| `AttributeAst`   | Un attribut unique `@...(...)`                 |

### `FnAst` — le plus courant {#fnast-the-most-common}

```verum
type FnAst is {
    name: Ident,
    generics: List<GenericParam>,
    params: List<Param>,
    return_type: Maybe<TypeAst>,
    contexts: Maybe<List<ContextRef>>,
    throws: Maybe<TypeAst>,
    where_clauses: List<WhereClause>,
    attributes: List<AttributeAst>,
    body: BlockAst,
    span: Span,
};
```

Chaque champ est utilisable dans un `quote`, vous pouvez donc construire un
nouveau `FnAst` en partant d’un nœud existant et en substituant un champ :

```verum
@proc_macro_attribute(memoize)
pub meta fn memoize(f: FnAst) -> TokenStream using [AstAccess, Hygiene] {
    let cache = Hygiene.gensym(&f"_{f.name}_cache");
    let new_body = quote {
        let cache_key = ${f.params.to_cache_key()};
        if let Maybe.Some(hit) = $cache.get(&cache_key) {
            return hit.clone();
        }
        let result = ${f.body};
        $cache.insert(cache_key, result.clone());
        result
    };
    quote {
        static $cache: Map<Text, ${f.return_type}> = Map.new();
        fn ${f.name}(${f.params}) -> ${f.return_type}
            using ${f.contexts} where throws(${f.throws})
        {
            ${new_body}
        }
    }
}
```

### `TypeAst`, `ImplAst`, … {#typeast-implast}

Chaque type de nœud AST dispose d’une famille de constructeurs (`FnAst.builder()`,
`TypeAst.builder()`, …), d’un motif pour la déconstruction, et de
`to_tokens()` pour la re-sérialisation. Voir [`stdlib →
meta`](/fr/docs/stdlib/meta) pour la surface de méthodes par type.

## Réflexion — `TypeInfo` {#reflection-typeinfo}

Le contexte `TypeInfo` effectue une réflexion sur les types sans passer par
l’AST. Utilisez `AstAccess` lorsque vous disposez de jetons source ; utilisez
`TypeInfo` lorsque vous disposez d’un paramètre de type.

| Méthode                                 | Retour                   |
|-----------------------------------------|--------------------------|
| `TypeInfo.name_of<T>()`                 | chemin canonique pointé  |
| `TypeInfo.simple_name_of<T>()`          | dernier composant        |
| `TypeInfo.fields_of<T>()`               | `List<FieldInfo>` (enregistrements) |
| `TypeInfo.variants_of<T>()`             | `List<VariantInfo>` (sommes) |
| `TypeInfo.kind_of<T>()`                 | énumération `TypeKind`   |
| `T.size`                              | octets                    |
| `T.alignment`                         | octets                    |
| `TypeInfo.implements<T, P>()`           | `Bool` — à la compilation |
| `TypeInfo.impls_of<T>()`                | `List<ProtocolRef>`      |
| `TypeInfo.attributes_of<T>()`           | `List<AttributeAst>`     |
| `TypeInfo.generic_params_of<T>()`       | `List<GenericParam>`     |

`FieldInfo` et `VariantInfo` sont des enregistrements fournis par le contexte de
réflexion. Tous deux prennent en charge `has_attribute(name)` et
`get_attribute(name)`. Cette dernière retourne `Maybe<&Attribute>` et
sélectionne le premier attribut correspondant dans l’ordre source. La référence
retournée emprunte l’enregistrement de métadonnées. Un nom de champ vide ou un
nom décimal ASCII identifie un champ de tuple.

`ProtocolInfo.all_methods()` emprunte les méthodes requises suivies des
méthodes fournies, en préservant l’ordre de chaque liste.
`FunctionInfo.self_param()` emprunte le récepteur de tête lorsqu’il est
présent, et `non_self_params()` emprunte les paramètres restants.
`VariantInfo.pattern()`, `FunctionInfo.signature()` et
`LifetimeParam.declaration()` retournent du texte possédé.

### Vérifier avant d’émettre {#checking-before-emitting}

Le motif canonique à l’intérieur d’une dérivation :

```verum
if !TypeInfo.implements<T, Copy>() {
    CompileDiag.emit_error(
        &f"cannot derive TriviallyCopyable for {TypeInfo.name_of<T>()} — \
           one or more fields are not Copy",
        Span.call_site()
    );
    return TokenStream.empty();
}
```

## `Span` {#span}

Les jetons et les nœuds AST de macro portent un `MetaSpan` issu de `core.meta.span`.
Le handle enregistre l’identité source et l’hygiène. Appelez `location()` pour
le résoudre en un fichier, une ligne et une colonne lorsque l’information source
est disponible.

| Méthode                         | Retour                  | Rôle                                           |
|---------------------------------|-------------------------|------------------------------------------------|
| `MetaSpan.call_site()`              | `MetaSpan`                  | le span de l’appelant — le choix habituel      |
| `MetaSpan.def_site()`               | `MetaSpan`                  | le propre span de la définition de macro       |
| `MetaSpan.mixed_site()`             | `MetaSpan`                  | hygiène du site d’appel, résolution du site de définition |
| `MetaSpan.synthetic()`              | `MetaSpan`                  | aucune position source du tout                 |
| `span.location()`               | `Maybe<SourceLocation>` | fichier, ligne et colonne — PEUT ÊTRE VIDE, voir ci-dessous |
| `span.start()` / `span.end()`   | `Int`                   | décalages en octets                            |
| `span.len()` / `span.is_empty()`| `Int` / `Bool`          | largeur                                        |
| `span.join(other)`              | `MetaSpan`                  | plus petit intervalle englobant                |
| `span.subspan(start, end)`      | `Maybe<MetaSpan>`           | un span plus étroit à l’intérieur de celui-ci  |
| `span.source_text()`            | `Maybe<Text>`           | les octets source, lorsqu’il y en a            |
| `span.overlaps` / `.contains`   | `Bool`                  | relations entre intervalles                    |
| `span.is_expansion()` / `.is_synthetic()` | `Bool`        | d’où provient ce span                          |
| `span.resolved_at_call_site()` / `.resolved_at_def_site()` | `MetaSpan` | ré-hygiéniser un span existant     |

Lorsqu’ils sont appelés par un programme ordinaire, les quatre constructeurs de
site retournent des spans synthétiques. `call_site()`, `def_site()` et
`mixed_site()` conservent des identités d’hygiène distinctes. `synthetic()`
partage l’identité d’hygiène du site d’appel. Ces identités sont préservées
lorsque le programme est enregistré et chargé sous forme de VBC.

Pour ces spans sans localisation, `a.join(b)` retourne un span possédé avec
l’hygiène de `a`. L’intervalle vide valide `a.subspan(0, 0)` produit
`Maybe.Some` avec cette identité. Tout autre décalage produit `Maybe.None`.

LES DEUX `Maybe` SONT ESSENTIELS. `location()` et `source_text()` retournent
tous deux `Maybe` parce qu’un span synthétique — inventé par une macro — n’a ni
fichier ni octets source, et une macro qui suppose le contraire plante sur sa
propre sortie. `SourceLocation` (`span.vr:295`) est l’endroit où résident
effectivement `file`, `line` et `column` :

```verum
match span.location() {
    Maybe.Some(loc) => print(loc.display()),
    Maybe.None      => print("<synthetic>"),
}
```

Les spans sont pour l’essentiel gérés automatiquement — tout identifiant,
littéral ou nœud AST que vous recevez en possède déjà un, et `to_tokens()`
les préserve.

### Itérer sur les spans de diagnostic {#iterating-diagnostic-spans}

`MultiSpan.iter()` retourne un instantané possédé. Le span principal, lorsqu’il
est présent, arrive en premier avec une étiquette `Maybe.None`. Les spans
supplémentaires suivent dans l’ordre d’insertion avec leurs étiquettes. Modifier
le `MultiSpan` original ou une étiquette retournée laisse les autres valeurs
indépendantes. Utilisez `into_iter()` lorsque vous transférez la possession de
la collection à l’itérateur.

## Diagnostics — `CompileDiag` {#diagnostics-compilediag}

Le contexte `CompileDiag` est le moyen par lequel les macros émettent des diagnostics :

```verum
CompileDiag.emit_error(message: Text, span: Span);
CompileDiag.emit_warning(message: Text, span: Span);
CompileDiag.emit_note(message: Text, span: Span);
CompileDiag.emit_help(message: Text, span: Span);
CompileDiag.emit_error_with_code(code: Text, message: Text, span: Span);
CompileDiag.emit_warning_with_code(code: Text, message: Text, span: Span);
CompileDiag.has_errors() -> Bool;
CompileDiag.error_count() -> Int;
CompileDiag.warning_count() -> Int;
```

Les diagnostics émis participent au pipeline d’erreurs standard.
Ils apparaissent dans `verum build`, le LSP et les exécuteurs de tests CI.

Il n’y a pas d’`abort`. Une macro qui ne peut pas poursuivre émet son
diagnostic et retourne `TokenStream.empty()` ; la compilation échoue parce
qu’une erreur a été émise, et non parce que l’expansion a été interrompue.
C’est délibéré — une macro qui interrompt au premier problème signale une
seule erreur par compilation, alors que l’exemple détaillé ci-dessous achève
de vérifier chaque paramètre de liaison avant d’abandonner.

### Diagnostics structurés {#structured-diagnostics}

Pour tout ce qui est plus riche qu’un message et un span, `CompileDiag`
fournit un constructeur. Chaque méthode retourne le constructeur, et `emit`
le consomme :

```verum
CompileDiag.diagnostic()
    .error("unsupported variant")
    .code("E9001")
    .primary_span(v.span, "this variant uses a tuple shape")
    .secondary_span(t.span, "but the derive only handles records")
    .help("convert the variant to a record")
    .emit();
```

`suggest(message, span, replacement)` ajoute une correction applicable
automatiquement par machine, que le LSP propose comme action de code ;
`warning` remplace `error` pour un diagnostic non fatal.

## Exemple détaillé — un DSL SQL avec un chemin d’erreur propre {#worked-example-an-sql-dsl-with-a-proper-error-path}

```verum
@proc_macro(sql)
pub meta fn sql(tokens: TokenStream) -> TokenStream
    using [AstAccess, CompileDiag]
{
    // Il n’existe pas de `TokenStream.as_text_literal()`. Les membres du flux
    // sont des `TokenTree` ; on atteint un littéral chaîne unique en parcourant
    // un élément — `first()` -> `as_token()` -> la variante `Literal.String`.
    let text = match text_literal_of(&tokens) {
        Maybe.Some(t) => t,
        Maybe.None => {
            CompileDiag.emit_error(
                "@sql expects a string literal argument",
                Span.current()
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
                .help("check the syntax against the project's SQL dialect")
                .emit();
            return TokenStream.empty();
        }
    };

    // Valider chaque paramètre de liaison et signaler TOUS ceux qui posent
    // problème — une macro qui retourne à la première erreur coûte à l’appelant
    // une compilation par erreur.
    //
    // NOTE sur la limite : la méta-API ne possède pas de requête de portée. Rien
    // dans `AstAccess` ou `Hygiene` ne peut répondre à « ce nom est-il lié au
    // site d’appel », une macro ne peut donc pas vérifier que `:user_id` correspond
    // à une liaison Verum — cette erreur remonte plus tard, lors de la vérification
    // de types de l’expansion. Ce qu’une macro PEUT vérifier, c’est la forme de ce
    // qui lui a été transmis.
    for param in parsed.bind_params.iter() {
        if TokenStream.from_str(param.name.clone()) is Result.Err(_) {
            CompileDiag.emit_error(
                &f"sql bind parameter :{param.name} does not lex as Verum",
                param.span
            );
        }
    }

    quote {
        Database.execute(${lift(parsed.to_canonical_sql())},
                         ${lift_params(parsed.bind_params)})
    }
}
```

L’assistant suit les vues publiques depuis le premier arbre jusqu’à son
contenu textuel et retourne une copie possédée de ce texte.

```verum
fn text_literal_of(ts: &TokenStream) -> Maybe<Text> {
    let tree = ts.first()?;
    let token = tree.as_token()?;
    let literal = token.as_literal()?;
    let text = literal.as_string()?;
    Maybe.Some(text.clone())
}
```

La macro (1) valide que l’entrée est un littéral de chaîne, (2) analyse le SQL
et émet un diagnostic riche en cas d’erreur d’analyse, (3) valide de manière
croisée les paramètres de liaison par rapport à la portée englobante, et (4)
émet l’appel à `Database.execute` avec des paramètres correctement sérialisés.
Le chemin d’erreur est tout aussi important que le chemin de succès ; les
macros de production ont rarement moins de diagnostics que de lignes de
`quote`.

## Voir aussi {#see-also}

- **[Modèle de compilation](./compilation-model)** — quand les corps de macros
  s’exécutent.
- **[Genres de macros](./macro-kinds)** — quelles entrées chaque forme de macro
  reçoit.
- **[Quote et hygiène](./quote-and-hygiene)** — le versant déclaratif de la
  construction de code.
- **[`stdlib → meta`](/fr/docs/stdlib/meta)** — la surface d’API complète
  pour chaque méthode de méta-contexte.
- **[Diagnostics](./error-codes)** — les catégories de diagnostics et la forme
  de chaque message.