---
sidebar_position: 4
title: "Quote, épissure et hygiène"
description: "Le langage de gabarits `quote { ... }`, les formes d’épissure et le modèle d’hygiène fondé sur les marques."
locale: "fr"
canonicalId: "language/meta/quote-and-hygiene"
canonicalSha256: "d7a5786e9ba9bb75"
slug: "/fr/docs/language/meta/quote-and-hygiene"
---

# `quote { ... }`, épissure et hygiène {#quote-splicing-and-hygiene}

La tâche la plus importante d’une méta-fonction est de produire du code.
Verum expose deux mécanismes pour construire du code à la compilation :
le constructeur impératif `TokenStream` (documenté sur la page [API de
flux de tokens](./token-api)) et le gabarit déclaratif `quote { ... }`,
qui est la forme qu’utiliseront presque tous les corps de macros.

Cette page explique la forme quote, les opérateurs d’épissure et le
**modèle d’hygiène** qui empêche le bogue classique « la macro a
introduit une variable qui masque la mienne ».

## `quote { ... }` — une expression à valeur d’AST {#quote-an-ast-valued-expression}

`quote { tokens }` est une expression dont la valeur est un
`TokenStream` — une séquence de tokens que le compilateur épissera dans
le programme au moment de l’expansion des macros. Les tokens à
l’intérieur d’un quote **ne sont pas vérifiés par les types** vis-à-vis
de la méta-fonction englobante ; ils le sont une seule fois, au site
d’expansion, après l’épissure.

```verum
meta fn simple() -> TokenStream {
    quote {
        print("hello");
        let x = 42;
        x + 1
    }
}
```

Le résultat de `simple()` est un `TokenStream`. Lorsqu’il est épissé dans
le programme, l’analyseur syntaxique voit ces trois instructions et
vérifie leurs types dans le contexte du site d’épissure.

### Quotes multi-tokens {#multi-token-quotes}

Un quote peut contenir toute forme autorisée par la grammaire à la
position cible :

- **Quote d’expression** : `quote { x + 1 }`
- **Quote d’instruction** : `quote { let y = f(); }`
- **Quote d’élément** : `quote { pub fn g(x: Int) -> Int { x * 2 } }`
- **Quote de bloc** : `quote { { let a = 1; a + 1 } }`

Le compilateur vérifie au moment de l’épissure que le site d’épissure
est compatible avec cette forme ; les incompatibilités émettent **E0410
unexpected token in splice** avec un pointeur vers le `quote { ... }` qui
les a produites.

## Formes d’épissure {#splice-forms}

Un quote n’est utile que s’il peut référencer son environnement. Verum
fournit cinq formes d’épissure, chacune ayant une sémantique distincte.

### `${expr}` — épissure d’une valeur dans l’AST {#expr-value-into-ast-splice}

Évalue `expr` au temps méta et épisse sa valeur dans le quote englobant.
La valeur épissée doit être quelque chose que le compilateur peut
reconvertir en tokens : un `TokenStream`, un littéral, un `Ident` ou
tout type pour lequel une implémentation de `Quotable` est dans la portée.

```verum
meta fn answer() -> TokenStream {
    let n: Int = 42;
    quote { let result = ${n}; }          // épisse le littéral `42`
}
```

Une expression, un type, un élément ou un motif fourni par le compilateur
peut émettre ses tokens via `ToTokens`. L’entrée conserve son ordre de
tokens et ses positions sources d’origine. Un nœud transformé émet sa
syntaxe courante. Utilisez `core.meta.contexts.Type` pour un paramètre de
syntaxe de type. `Type` nu désigne un univers.

```verum
mount core.meta.contexts.{AstAccess, MetaExpr, ToTokens};
mount core.meta.token.TokenStream;

public meta fn expression(node: &MetaExpr) -> TokenStream using AstAccess {
    node.to_tokens()
}
```

### `$var` — raccourci pour `${var}` sur les identifiants {#var-shorthand-for-var-on-identifiers}

Une forme de commodité. Ces deux lignes sont équivalentes :

```verum
fn both_spellings(name: Text) {
    let a = quote { let $name = 0; };
    let b = quote { let ${name} = 0; };
}
```

La forme `$var` exige que le nom de `var` s’analyse comme un identifiant
à la position cible. Pour tout le reste (expressions, chemins,
expressions de type), utilisez `${...}`.

### `$[ for ... ]` — itération {#for-iteration}

Produit une séquence de tokens par itération. Le corps de la
compréhension est lui-même une forme de type quote qui peut contenir
d’autres épissures.

```verum
meta fn derive_get<T>() -> TokenStream using [TypeInfo] {
    let fields = TypeInfo.fields_of<T>();
    let type_name = TypeInfo.name_of<T>();
    quote {
        implement ${type_name} {
            $[for f in fields.iter() {
                pub fn ${Ident.from(&f"get_{f.name}")}(&self) -> ${f.ty} {
                    self.${f.name}.clone()
                }
            }]
        }
    }
}
```

Vous pouvez émettre des séparateurs avec `$[ for ..., sep = "," ]`
lorsque vous avez besoin d’une liste séparée par des virgules (comme
dans les listes d’arguments).

### Émission conditionnelle {#conditional-emission}

Un corps de quote ne dispose pas d’une forme dédiée `$[if ...]`. Pour
émettre des tokens conditionnellement, construisez le quote au temps
méta :

```verum
let emit_trace = debug_mode;
let trace = if emit_trace {
    quote { CompileDiag.emit_note(&"generated fn foo", Span.current()); }
} else {
    TokenStream.empty()
};
quote {
    fn foo() {
        let x = 1;
        ${trace}
        x
    }
}
```

La condition vit en Verum, et non dans la grammaire d’épissure, ce qui
garde les formes de surface petites et composables.

### `$$var` — épissure brute (échappement multi-étapes) {#var-raw-splice-multi-stage-escape}

Dans un quote multi-étapes (`quote(2) { ... }`, `quote(3) { ... }`), les
références provenant d’une étape englobante doivent être écrites avec `$$`
pour traverser une frontière d’étape, `$$$` pour en traverser deux, et
ainsi de suite. C’est le seul endroit où apparaît le double dollar. Voir
la page [Quotation multi-étapes](./staging) pour savoir quand cela est
nécessaire.

## Construction de flux de tokens {#building-token-streams}

`core.meta.quote.QuoteBuilder` construit des flux de tokens de façon
programmatique. Utilisez `ident` pour les noms et `keyword` pour une
graphie source représentée par `core.meta.token.Keyword`. Les graphies
sont sensibles à la casse. Par exemple, `"fn"`, `"Some"` et `"mount"`
produisent trois tokens de mots-clés distincts.
`Keyword.from_name(&name)` renvoie `Maybe.None` pour une graphie non
reconnue. La passer directement à `QuoteBuilder.keyword` provoque une
panique.

`new_spanned(span)` et `with_span(span)` définissent la portée des
feuilles et des délimiteurs de groupe nouvellement émis. `splice(stream)`
préserve les arbres fournis ainsi que leurs portées d’origine.
`operator("->")` émet deux tokens de ponctuation avec un espacement
`Joint` sur le premier et `Alone` sur le second.

```verum
fn declaration() -> TokenStream {
    let body = QuoteBuilder.new().let_binding("copy", TokenStream.ident("input")).build();
    QuoteBuilder.new().function("read", TokenStream.ident("input"), TokenStream.ident("Int"), body).build()
}
```

`core.meta.quote.join_with(streams, separator)` insère une copie du
séparateur entre les flux voisins et préserve les frontières de leurs
groupes. Avec une entrée vide, il renvoie un flux vide. Un singleton
conserve ses tokens d’origine.

À la compilation, `QuoteBuilder.interpolate` convertit un `T: ToTokens`
via `to_tokens` et épisse le flux résultant. `QuoteBuilder.join` prend
une `List<T>` soumise à la même borne et émet le texte du séparateur sous
forme de ponctuation entre les éléments. Les deux méthodes requièrent le
contexte `AstAccess`.

## Le modèle d’hygiène {#the-hygiene-model}

Le problème que résolvent les macros — « remplacer ce motif source par
cette expansion » — comporte un écueil bien connu : l’expansion peut
introduire des noms qui entrent accidentellement en collision avec des
noms attendus par l’appelant. Le modèle d’hygiène de Verum élimine ce
risque en suivant un **contexte d’expansion** (un ensemble de *marques*)
sur chaque identifiant.

### Marques {#marks}

Une marque est un token opaque généré par le compilateur chaque fois
qu’on entre dans un bloc quote. Chaque identifiant introduit à
l’intérieur d’un quote est estampillé avec la marque courante. Deux
identifiants ne sont considérés comme la même liaison que s’ils partagent
un ensemble de marques compatible.

```verum
meta fn opaque_bind() -> TokenStream {
    quote {
        let y = 200;
        y
    }
}

fn caller() {
    let y = 100;
    let result = @opaque_bind();    // le `y` de l’expansion n’est pas le `y` de l’appelant
    // result vaut 200 ; le `y` de l’appelant vaut toujours 100
}
```

Le `y` de l’expansion et le `y` de l’appelant ont des ensembles de
marques différents, donc le compilateur les traite comme des liaisons
distinctes bien qu’ils portent le même nom.

### Les identifiants épissés conservent les marques de l’appelant {#spliced-identifiers-keep-caller-marks}

Lorsque vous épissez un identifiant dans un quote via `${expr}`,
l’identifiant porte les marques de *l’endroit où il a été créé*, et non
de *l’endroit où il est épissé* :

```verum
meta fn assign_to(name: Ident, val: Int) -> TokenStream {
    quote {
        let $name = ${val};   // $name porte les marques de l’appelant
    }
}

fn caller() {
    let counter = 0;
    @assign_to(counter, 99);
    // caller.counter vaut maintenant 99 — le `counter` épissé
    // se résout vers la liaison de l’appelant, comme attendu.
}
```

C’est cette propriété qui rend les macros composables : un auteur de
macro peut recevoir un identifiant de l’appelant, l’intégrer dans un
quote, et l’identifiant continuera à désigner la liaison de l’appelant au
site d’épissure.

### Capture explicite — les échappatoires {#explicit-capture-the-escape-hatches}

Le comportement opaque par défaut intercepte toute la classe des bogues
de capture accidentelle. Lorsque vous *voulez* qu’une macro voie la
liaison de l’appelant — le cas d’une macro véritablement proche de
l’enveloppement en ligne — passez l’identifiant en paramètre et épissez-le
avec `${name}` ou `$name`. L’épissure conserve les marques de l’appelant,
de sorte que l’identifiant se résout vers la liaison de l’appelant même
si le corps du quote ne l’a jamais déclaré.

Lorsqu’un identifiant à l’intérieur d’un quote n’y a été ni introduit ni
épissé, le compilateur lève une **violation d’hygiène** (classée comme
`MacroError`) avec les deux portées :

- Portée principale : l’identifiant fautif à l’intérieur du quote.
- Portée secondaire : la liaison la plus proche dans la portée de
  l’appelant vers laquelle l’identifiant se serait autrement résolu.

La ligne d’aide du diagnostic suggère toujours le correctif sûr —
recevoir l’identifiant en paramètre ou utiliser `Hygiene.gensym` pour une
liaison fraîche.

### `Hygiene.gensym` {#hygiene-gensym}

Lorsque vous avez besoin d’un identifiant frais — un compteur de boucle,
une variable temporaire pour un emprunt — utilisez `Hygiene.gensym` :

```verum
meta fn with_lock(body: BlockAst) -> TokenStream using [Hygiene] {
    let g = Hygiene.gensym("_lock_guard");
    quote {
        let $g = self.lock.acquire();
        let _result = ${body};
        drop($g);
        _result
    }
}
```

`gensym("foo")` produit un identifiant qui s’affiche comme `foo_{N}` pour
un `N` frais et porte une toute nouvelle marque. Il est garanti sans
collision avec tout ce que l’appelant a écrit, ni avec tout autre
`gensym` dans la même macro ou dans toute autre macro.

### `Hygiene.call_site()` et `def_site()` {#hygiene-callsite-and-defsite}

Deux portées sont fréquemment nécessaires dans les diagnostics :

- `Hygiene.call_site()` — la portée où la macro a été invoquée.
- `Hygiene.def_site()` — la portée où la macro a été définie.

Utilisez `call_site()` pour les erreurs imputables à l’appelant (« votre
type n’a pas de champ `name` ») et `def_site()` pour les erreurs
imputables à la macro (« interne : AST mal formé passé à my_helper »).

## Débogage des quotes {#quote-debugging}

Passer `--show-expansions` à `verum build` (ou `verum check`) affiche le
code source après expansion pour chaque macro de la compilation, en
préservant les portées et les marques d’hygiène afin que vous puissiez
voir exactement quel identifiant porte quel contexte. Le LSP expose la
même sortie d’expansion en ligne lorsque vous survolez une invocation de
macro.

Lorsqu’une question d’hygiène est subtile, émettez un diagnostic
structuré depuis l’intérieur même de la macro via
`CompileDiag.emit_note(...)` — la note participe au pipeline de
diagnostics standard et sa portée source porte le contexte d’hygiène
assigné par le compilateur.

### Trace programmatique d’expansion {#programmatic-expansion-trace}

Pour l’outillage qui pilote directement l’expanseur (inspecteurs de
macros côté LSP, harnais d’expansion personnalisés, tests d’intégration),
l’expanseur enregistre une trace dans l’ordre de chaque événement de
liaison lorsqu’il est activé via `ExpansionConfig.debug_bindings = true`.
La valeur par défaut est `false`, maintenant le chemin critique de
génération de code en production sans aucune allocation.

Six points de passage sont enregistrés chronologiquement :

| Type d’événement       | Quand |
|------------------------|-------|
| `EnterQuote`           | `enter_quote` a augmenté la profondeur d’imbrication. |
| `ExitQuote`            | `exit_quote` a diminué la profondeur d’imbrication. |
| `Binding(BindingKind)` | Une liaison a été enregistrée via `process_binding`. La variante porte `Variable` / `Parameter` / `Function` / `Type` / `Macro` / `Pattern` / `Label`, afin que les consommateurs puissent distinguer un `let` d’un paramètre ou d’une fonction/type/macro/motif/étiquette. |
| `Reference`            | Une référence d’identifiant a été traitée via `process_reference`. |
| `Splice`               | Une épissure (`$name`) s’est résolue vers une recherche de liaison. |
| `Lift`                 | Un `lift(expr)` a été traité (qu’un évaluateur ait été configuré ou non). |

Chaque événement porte `kind`, `name` (vide pour l’entrée/sortie de
quote), `span` et `depth` (après mise à jour pour `EnterQuote`, avant
mise à jour pour `ExitQuote`). Deux accesseurs exposent la trace :

- `debug_bindings_log() -> &List<DebugBindingEvent>` — emprunte la trace
  enregistrée sans la consommer.
- `take_debug_bindings_log() -> List<DebugBindingEvent>` — vide le tampon
  (sans clonage), adapté aux consommateurs en flux qui souhaitent
  vidanger les événements entre les passes.

Concrètement, un outil consommateur construit un `ExpansionConfig` avec
`debug_bindings = true`, le passe à un nouveau `QuoteExpander`, parcourt
son propre AST à travers le cycle de vie `enter_quote` /
`process_binding` / `process_reference` / `exit_quote` de l’expanseur,
et relit la trace résultante via `debug_bindings_log()`. Chaque événement
enregistré porte le type de liaison, le nom lié, sa portée source et la
profondeur de quote à laquelle il a été observé.

Lorsque `debug_bindings = false`, l’enregistrement court-circuite avant
toute allocation — les appelants en production ne paient rien.

## Exemple détaillé — un derive de getters/setters avec hygiène {#worked-example-a-getter-setter-derive-with-hygiene}

```verum
@proc_macro_derive(Accessors)
pub meta fn derive_accessors<T>() -> TokenStream
    using [TypeInfo, AstAccess, Hygiene]
{
    let name = TypeInfo.name_of<T>();
    let fields = TypeInfo.fields_of<T>();

    quote {
        implement ${name} {
            $[for f in fields.iter() {
                pub fn ${Ident.from(&f"get_{f.name}")}(&self) -> &${f.ty} {
                    &self.${f.name}
                }

                pub fn ${Ident.from(&f"set_{f.name}")}(&mut self, value: ${f.ty}) {
                    self.${f.name} = value;
                }
            }]
        }
    }
}
```

Chaque identifiant généré (`get_*`, `set_*`, le paramètre `value`, la
référence `self`) porte le contexte d’hygiène de la macro. Un appelant
qui définit un champ nommé `self` ou `value` n’est pas affecté ; les
accesseurs voient *leurs propres* liaisons, et non celles de l’appelant.

## Voir aussi {#see-also}

- **[Modèle de compilation](./compilation-model)** — quand s’exécute
  l’expansion des quotes.
- **[Types de macros](./macro-kinds)** — comment les quotes sont utilisés
  dans chaque forme de macro.
- **[Quotation multi-étapes](./staging)** — quotes multi-étapes,
  échappements `$$`.
- **[API de flux de tokens](./token-api)** — le versant impératif de la
  construction de code.
- **[Diagnostics](./error-codes)** — la forme des erreurs d’hygiène et
  comment les lire.
