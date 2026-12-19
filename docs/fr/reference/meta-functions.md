---
sidebar_position: 9
title: Méta-fonctions
description: Le registre complet des fonctions de compilation à préfixe `@`.
locale: "fr"
canonicalId: "reference/meta-functions"
canonicalSha256: "f07059fd05e73d0b"
slug: "/fr/docs/reference/meta-functions"
---

# Méta-fonctions {#meta-functions}

Verum utilise systématiquement le préfixe `@` pour les constructions **évaluées à la compilation** :
attributs (`@derive(Debug)`), macros définies par l’utilisateur (`@sql_query("...")`),
et un ensemble de **méta-fonctions** intégrées au compilateur documentées ici. Aucun
suffixe `!` de style Rust n’existe dans le langage.

Chaque méta-fonction :

- S’exécute à la **compilation**, et non à l’exécution.
- A un **coût nul à l’exécution** — son résultat est replié dans le code généré.
- Peut apparaître **partout où une expression est attendue** (et certaines également en
  position d’attribut).

Grammaire :

```ebnf
meta_function      = '@' , meta_function_name , [ '(' , [ argument_list ] , ')' ] ;
meta_function_name = 'const' | 'error' | 'warning' | 'stringify' | 'concat' | 'cfg'
                   | 'file' | 'line' | 'column' | 'module' | 'function'
                   | 'type_name' | 'type_fields' | 'field_access'
                   | 'type_of' | 'fields_of' | 'variants_of'
                   | 'is_struct' | 'is_enum' | 'is_tuple' | 'implements' ;
```

:::info{title="Ce que fait un nom hors de cette production"}

La production ci-dessus correspond à l’énumération de la grammaire. Le compilateur reconnaît
un ensemble plus large — la famille numérique (`@abs`, `@sqrt`, `@min`, `@max`,
`@clamp`, `@pow`, …), les trappes d’accès aux backends (`@intrinsic`, `@vbc`, `@asm`),
et une poignée d’assistants d’exécution — et **tout nom en dehors de ce qu’il
reconnaît est refusé, nommément, à l’appel.**

```verum
let v = @zzznotathing(1);
// error<E0410>: unknown meta-function `@zzznotathing`: no compiler builtin
//               and no `meta` declaration of that name is in scope
```

L’arité et les sortes d’arguments sont également vérifiées :

```verum
@abs(1, 2, 3)   // error<E0443>: `@abs` takes exactly 1 argument, but 3 were given
@abs()          // error<E0443>: `@abs` takes exactly 1 argument, but 0 were given
@sqrt("text")   // error<E0444>: `@sqrt` argument 1 must be a number, but it is `Text`
```

Un nom que le langage réserve mais que le compilateur ne sait pas encore abaisser est refusé
aussi, et précise duquel des deux cas il s’agit :

```verum
@type_name(Int)
// error<E0442>: `@type_name` is not implemented: the grammar's
//               `meta_function_name` production lists it, but no lowering
//               exists, so the call has no value to produce
```

:::

:::note{title="Comment cela se comportait auparavant, et pourquoi le changement importe"}

Jusqu’à la correction de ce comportement, aucun des quatre appels ci-dessus n’arrêtait la compilation. L’analyseur
syntaxique émettait `warning<E0410>: unknown meta-function`, l’expression prenait
le type `Unit`, et l’appel s’abaissait vers `nil`.

`nil` étant indiscernable d’une réponse légitime, l’échec n’était
bruyant que là où `Unit` ne convenait pas par hasard :

```verum
const REV: Text = @project_git_revision();
// warning: unknown meta-function `@project_git_revision`
// error<E400>: Type mismatch: expected 'Text', found 'Unit'
```

C’est la moitié bruyante. La moitié silencieuse n’avait pas de seconde ligne du tout — en
position d’*instruction*, `Unit` est précisément ce que cette position attend, donc rien
n’était incompatible et rien n’était signalé :

```verum
// Appels système Linux codés en dur pour céder le fil d’exécution courant :
@cfg(target_arch = "x86_64")  { @syscall(24); }
@cfg(target_arch = "aarch64") { @syscall(124); }
// warning: unknown meta-function `@syscall`
// …et rien d’autre. Les deux branches compilaient vers le vide, si bien qu’une boucle d’attente
// active appelant yield_now ne cédait jamais la main à l’ordonnanceur — aucun plantage, aucune
// valeur erronée, aucun diagnostic lu par quiconque.
```

Le même silence a coûté sa réponse à `File.size()` : `core/io/file.vr` construisait le
tampon de `fstat(2)` avec `@zeroed()`, qui n’est pas une méta-fonction, si bien que le
tampon était un objet de zéro octet transmis à une FFI.

:::

Les sections marquées **Pas encore appelable** ci-dessous sont dans cet état : l’élément
intégré est implémenté dans le compilateur, mais aucune graphie ne l’atteint encore. En appeler un
produit désormais une erreur nommant l’identifiant, et non un `nil` silencieux.

:::

## Évaluation et diagnostics {#evaluation-and-diagnostics}

### `@const(expr)` {#const-expr}

Force l’évaluation à la compilation d’une expression. Utile lorsque le
compilateur n’a pas automatiquement effectué de repliement de constantes pour un appel dans un contexte
où la constance est exigée (par ex. tailles de tableaux, raffinements).

```verum
const MAX_WINDOW: Int = @const(compute_max_window(128, 16));

type Buffer is [Byte; @const(max_size())];
```

`@const` ne peut s’appliquer qu’à des expressions *sémantiquement*
pures et évaluables avec des entrées uniquement connues à la compilation. Un appel qui lit
un état (`&mut`, E/S, compteurs de ticks) provoque une erreur de compilation.

### `@error("msg")` {#error-msg}

Émet une erreur de compilation avec le message donné et interrompt la
compilation.

```verum
@cfg(target_endian = "big")
@error("verum_foo requires little-endian");
```

Souvent utilisé conditionnellement sous `@cfg(...)` pour empêcher les compilations
non prises en charge.

### `@warning("msg")` {#warning-msg}

Émet un avertissement à la compilation tout en poursuivant la compilation. Le
message apparaît dans la sortie de `verum build` précédé d’un marqueur `[W]`.

```verum
@warning("Deprecated: use the new API");
```

## Manipulation de jetons {#token-manipulation}

### `@stringify(tokens)` {#stringify-tokens}

Prend des jetons arbitraires et renvoie leur forme source sous forme de littéral
`Text`, mot pour mot (avec normalisation des espaces).

```verum
let lhs = @stringify(x + 2 * y);       // "x + 2 * y"
```

Principalement utilisé à l’intérieur de macros pour produire des messages d’erreur
lisibles par l’humain.

### `@concat(a, b, ...)` {#concat-a-b}

Concatène ses arguments — tous des littéraux — en un unique `Text`,
`Ident` ou entier à la compilation.

```verum
const GREETING: Text = @concat("Hello, ", "world!");
```

Utilisé à l’intérieur de macros pour synthétiser de nouveaux identifiants :

```verum
meta fn getter(name: ident) -> TokenStream {
    let g = @concat("get_", name);
    quote { fn $g(&self) -> Self.$name { self.$name } }
}
```

## Configuration de compilation {#build-configuration}

### `@cfg(condition)` {#cfg-condition}

Évalue un prédicat de configuration **à la compilation**. Renvoie un `Bool`.

Les conditions peuvent tester :

- Un drapeau de compilation : `@cfg(feature = "async")`
- Une cible :                 `@cfg(target_os = "linux")`
- Un profil :                 `@cfg(profile = "release")`
- Une combinaison :           `@cfg(all(unix, feature = "foo"))`
- Une négation :              `@cfg(not(windows))`
- Au moins un parmi :         `@cfg(any(debug, test))`

```verum
fn handle(duration: Int) {
    if @cfg(feature = "metrics") {
        record_metric("request", duration);
    }
}

// Branchement à la compilation — code mort éliminé :
@cfg(target_os = "linux")
type Backend is EpollBackend;
@cfg(target_os = "macos")
type Backend is KqueueBackend;
```

En tant qu’attribut, `@cfg` sélectionne la déclaration qu’il annote. Placez-le sur
l’en-tête `module` du fichier pour sélectionner le fichier entier ; une condition sur un `mount`
ne sélectionne que cet import. La sélection utilise la cible de compilation, y compris
lors de la collecte des signatures et de la compilation incrémentale des corps. Un parent
inactif ne peut pas activer un enfant, et les conditions de module mal formées provoquent des erreurs
même après une condition évaluée à faux.

Consultez la forme complète des conditions `@cfg` dans
[reference/attribute-registry](/fr/docs/reference/attribute-registry).

## Localisation dans la source {#source-location}

Ces méta-fonctions ne prennent **aucun argument** et renvoient la position
du site d’appel.

:::caution{title="`@line()` et `@column()` renvoient 0, et `@file()` renvoie un module"}

Mesuré sur le compilateur livré : `@line()` et `@column()` renvoient
**0** partout, et `@file()` renvoie le préfixe de module de la fonction englobante
plutôt qu’un chemin. La génération de code ne transporte aucune position source pour
l’appel, et les accesseurs derrière ces trois fonctions portent `Placeholder` dans leurs
propres corps.

Les signatures ci-dessous constituent le contrat ; les valeurs ne sont pas encore celles que le
contrat promet. Elles sont documentées ici plutôt que dans un journal des modifications
car un lecteur qui journalise `@line()` et voit `0` doit savoir que cela vient du
compilateur, et non de son programme.

`@module()` et `@function()` répondent bien correctement.

:::

### `@file()` {#file}

Renvoie le chemin du fichier source sous forme de `Text`.

```verum
print(f"logged from {@file()}");       // logged from src/foo.vr
```

### `@line()` {#line}

Renvoie le numéro de ligne source sous forme d’`Int`.

```verum
print(f"at line {@line()}");           // at line 42
```

### `@column()` {#column}

Renvoie la colonne (indexée à partir de 1) sous forme d’`Int`.

### `@module()` {#module}

Renvoie le chemin pointé du module courant sous forme de `Text`.

```verum
@module()   // "crate.net.server"
```

### `@function()` {#function}

Renvoie le nom de la fonction courante sous forme de `Text`.

```verum
fn handle(req: Request) -> Response {
    log(@function(), req);   // "handle"
    ...
}
```

## Numérique {#numeric}

Treize méta-fonctions numériques se replient chacune en une seule instruction VBC (Verum Bytecode).
Elles ne figurent pas dans la production `meta_function_name` de la grammaire — elles atteignent
la position d’expression via `meta_call`, qui accepte n’importe quel chemin — mais le
compilateur implémente chacune d’entre elles.

`@abs`, `@min`, `@max`, `@clamp` et `@pow` sont polymorphes sur `Ord`, donc
des arguments entiers donnent une réponse entière. Les autres prennent un flottant en entrée et renvoient un flottant.

```verum
@abs(0 - 5)          // 5
@min(3, 7)           // 3
@max(3, 7)           // 7
@clamp(9, 1, 5)      // 5
@pow(2, 3)           // 8

@sqrt(4.0)           // 2.0
@floor(1.7)          // 1.0
@ceil(1.2)           // 2.0
@round(1.5)          // 2.0
@sin(x) @cos(x) @tan(x) @log(x) @exp(x)
```

Le type de résultat polymorphe permet au motif courant de fonctionner — une
récurrence de programmation dynamique sur `Int` reste de type `Int` :

```verum
dp[i][j] = @max(dp[i - 1][j], dp[i][j - 1]);
```

L’arité de chaque nom est fixe et vérifiée : `@pow(2)` et `@clamp(9, 1)` sont des
erreurs, et non des appels avec valeurs par défaut silencieuses.

Une méta-fonction ne peut pas être passée comme valeur — `integrate(@sin, a, b, n)`
est refusé. Enveloppez-la dans une lambda, ce que le diagnostic indique explicitement :

```verum
integrate(|x| @sin(x), 0.0, 3.14159265, 100000)
```

Les noms sans argument font exception, car pour eux la forme nue
*est* l’appel : `@file` et `@file()` signifient la même chose.

## Introspection de type {#type-introspection}

:::caution{title="Pas encore appelable"}

Chaque nom de cette section est **réservé et refusé**. Le compilateur
reconnaît chacun d’entre eux — ils figurent dans la production `meta_function_name`
de la grammaire — et ne dispose d’aucun abaissement pour aucun d’eux, car l’abaissement exige
que la vue de l’argument par le vérificateur de types soit propagée jusqu’à la génération de code, et
ce chemin n’existe pas encore.

```verum
@type_name(Int)
// error<E0442>: `@type_name` is not implemented: the grammar's
//               `meta_function_name` production lists it, but no lowering
//               exists, so the call has no value to produce
```

Les signatures ci-dessous décrivent le comportement attendu et constituent le contrat
qu’une implémentation devra respecter. D’ici là, un refus mentionnant le nom est la
réponse honnête — auparavant, ces appels s’évaluaient silencieusement à `nil`.

:::

L’introspection de type à la compilation permet aux macros d’inspecter la structure des types.
Toutes ces fonctions renvoient des valeurs de compilation utilisées dans les corps de `meta fn`.

### `@type_name<T>()` {#typename}

Nom canonique de `T` sous forme de `Text`. Équivalent à `T.name` (voir
[Propriétés de type](/fr/docs/language/type-properties)).

```verum
@type_name<User>()            // "crate.models.User"
@type_name<List<Int>>()       // "core.collections.List<core.base.Int>"
```

### `@type_of(expr)` {#typeof-expr}

Le type de `expr`, en tant que valeur de type à la compilation.

```verum
let t = @type_of(user.email);       // Text
if @is_struct(@type_of(x)) { ... }
```

### `@type_fields<T>()` {#typefields}

Renvoie une `List<FieldDescriptor>` à la compilation décrivant les champs de `T`
— nom, type, décalage, attributs.

```verum
meta fn describe<T>() {
    for field in @type_fields<T>() {
        @println(f"  {field.name}: {field.type_name}");
    }
}
```

### `@field_access<T>(instance, field_name)` {#fieldaccess-instance-fieldname}

Produit une expression qui accède au champ nommé sur une valeur de
type `T`. Équivalent à `instance.field_name`, mais calculable à la
compilation à l’intérieur des macros.

### `@fields_of<T>()` {#fieldsof}

Renvoie une `List<Text>` à la compilation des noms de champs de `T` (dans
l’ordre de déclaration). Pour les types enregistrement et les types assimilés aux tuples.

### `@variants_of<T>()` {#variantsof}

Renvoie les noms des variantes d’un type somme (à variantes) sous forme de
`List<Text>` à la compilation.

```verum
type Event is Click | Keypress | Tick;

const NAMES: List<Text> = @variants_of<Event>();   // ["Click", "Keypress", "Tick"]
```

### `@is_struct<T>()` {#isstruct}

`T` est-il un type enregistrement ? Renvoie `Bool` à la compilation.

### `@is_enum<T>()` {#isenum}

`T` est-il un type somme (à variantes) ?

### `@is_tuple<T>()` {#istuple}

`T` est-il un type tuple ?

### `@implements(T, P)` {#implements-t-p}

`T` implémente-t-il le protocole `P` ?

```verum
meta fn debug_if_possible<T>(x: T) {
    if @implements(T, Debug) {
        @println("{x:?}");
    } else {
        @println("<{@type_name<T>()}>");
    }
}
```

## Incorporation de ressources de compilation {#build-asset-embedding}

:::caution{title="Pas encore appelable"}

`@embed`, `@embed_glob` et `@codegen` sont implémentées dans le registre des
fonctions intégrées du compilateur, mais aucune graphie en `@` ne les atteint : écrites telles quelles, elles
émettent l’avertissement `E0410` et s’évaluent à `Unit`. Le comportement décrit dans cette
section correspond à la conception ; considérez les blocs de code comme l’interface prévue, et non
comme des exemples fonctionnels.

Les deux volets de ce constat se vérifient chacun en une commande, afin que cet encadré puisse être contrôlé
plutôt que cru sur parole :

```
grep -c '"embed"'  crates/verum_compiler/src/meta/builtins/build_assets.rs
grep -rc '"@embed"' crates/ --include='*.rs'     # 0 — la forme avec sigil
```

La première trouve l’enregistrement ; la seconde ne trouve rien.
:::

Le chargement de fichiers à la compilation est confiné dans un bac à sable derrière le contexte
`BuildAssets`. Tous les chemins sont restreints à la racine du projet et aux
répertoires de ressources configurés — les chemins absolus et la traversée par `..`
sont rejetés avec une méta-erreur.

### `@embed(path)` — littéral d’octets de fichier {#embed-path-file-bytes-literal}

Charge le fichier situé à `path` (relatif à la racine du projet) et
substitue ses octets sous forme d’une constante `Bytes` dans l’AST. Équivalent
à l’appel de `include_bytes(path)` depuis une `meta fn`, mais
écrit comme un appel de macro de style attribut afin de se composer
naturellement avec les déclarations de constantes.

```verum
const ICON: Bytes = @embed("assets/icon.png");
const FONT: Bytes = @embed("fonts/Inter-Regular.ttf");
```

L’appel de macro s’évalue à la compilation ; les octets résultants
sont intégrés dans le binaire. La traversée de chemin (`..`) et les chemins absolus
produisent une erreur de compilation plutôt que d’atteindre le
système de fichiers.

### `@embed_glob(pattern)` — littéral d’octets multi-correspondances {#embedglob-pattern-match-many-bytes-literal}

Parcourt l’arborescence du projet et renvoie chaque fichier correspondant au
motif sous forme de `List<(Text, Bytes)>` indexée par le chemin relatif.

```verum
// Enfants directs de assets/icons/
const ICONS: List<(Text, Bytes)> = @embed_glob("assets/icons/*.png");

// Chaque PNG n’importe où sous assets/, à toute profondeur
const ALL_IMAGES: List<(Text, Bytes)> = @embed_glob("assets/**/*.png");

// Chaque fichier du projet, à toute profondeur
const ALL_FILES: List<(Text, Bytes)> = @embed_glob("**");
```

Grammaire des motifs :

| Jeton   | Signification |
|---------|---------------|
| `*`     | zéro ou plusieurs caractères au sein d’un composant de chemin (ne franchit pas `/`) |
| `?`     | exactement un caractère au sein d’un composant de chemin |
| `**`    | zéro ou plusieurs composants de chemin — descente récursive. Doit être un composant autonome (`a**b` est rejeté) |
| littéral | correspondance exacte |

La sortie est triée lexicographiquement par chemin relatif afin que le
bytecode généré soit reproductible entre plateformes indépendamment
de l’ordre de `readdir`. La profondeur de parcours est plafonnée à 64 niveaux pour
éviter que des cycles induits par des liens symboliques n’épuisent la pile.

Bac à sable : les chemins absolus et la traversée par `..` sont rejetés avant
que le parcours du système de fichiers ne commence ; les liens symboliques sortant de la racine du projet
sont rejetés par la pré-vérification par fichier `resolve_path`.

### `include_bytes(path)` — forme meta-fn {#includebytes-path-meta-fn-form}

```verum
meta fn embed_icon(name: Text) -> Bytes using [BuildAssets] {
    let path = text_concat("icons/", name, ".png");
    include_bytes(path)
}
```

Même répartiteur que `@embed` ; choisissez la forme qui se compose le
mieux avec le code environnant. La forme meta-fn est le bon
choix lorsque le chemin est calculé (boucles, préfixes pilotés par
les informations du cog, etc.) ; `@embed` est le bon choix pour une déclaration
de constante littérale.

### `load_text(path)` / `include_str(path)` — texte UTF-8 {#loadtext-path-includestr-path-utf-8-text}

Lit un fichier en tant que `Text` au lieu de `Bytes`. Les deux noms enregistrent
le même répartiteur ; choisissez celui qui se lit le mieux sur le site
d’appel.

```verum
meta fn load_template(name: Text) -> Text using [BuildAssets] {
    let path = text_concat("templates/", name, ".html");
    include_str(path)
}
```

### `@codegen(path)` / `load_toml(path)` — analyse déclarative de spécifications {#codegen-path-loadtoml-path-declarative-spec-parsing}

Analyse un document TOML à la compilation et l’élève en une
`Map<Text, Any>` pour consommation ultérieure par des `meta fn`. La base
MVP de l’invocation `@codegen` de `meta fn` utilisateur : une fois qu’une `meta fn`
peut recevoir la spécification analysée sous forme de `Map`, elle peut construire toutes les
déclarations dont elle a besoin à partir des données — des types enregistrement à partir d’une
table de schéma, des ébauches d’intrinsèques à partir d’une liste d’appels système, des tables de
correspondance à partir d’un fichier de configuration.

```verum
const SPEC: Map<Text, Any> = @codegen("schemas/users.toml");
// SPEC["table"]   == Text("users")
// SPEC["columns"] == Array([Map{name=..., kind=...}, ...])
```

| Forme TOML          | Forme `MetaValue`                |
|---------------------|----------------------------------|
| chaîne              | `Text`                           |
| entier              | `Int`                            |
| flottant            | `Float`                          |
| booléen             | `Bool`                           |
| date-heure (RFC 3339) | `Text` (forme Display)         |
| tableau             | `Array<MetaValue>`               |
| table               | `Map<Text, MetaValue>`           |

Le document racine **doit** être une table de premier niveau. Les valeurs nues
(`name = "x"` est une table à une clé, mais `[42, 43]` comme
document complet) sont rejetées avec un diagnostic clair.

`load_toml` (forme d’appel de fonction) et `codegen` (forme d’attribut
d’appel de macro) se résolvent tous deux vers le même répartiteur ; choisissez celui qui
se lit le mieux au site d’appel. Tous deux héritent du bac à sable standard
`BuildAssets` : les chemins absolus, la traversée par `..` et les
liens symboliques sortant de la racine du projet échouent tous avant même
d’accéder au système de fichiers.

### Requêtes de ressources {#asset-queries}

| Fonction                | Signature                                            | Description                       |
|-------------------------|------------------------------------------------------|-----------------------------------|
| `asset_exists(path)`    | `(Text) -> Bool`                                     | Vrai si le fichier existe         | pas encore appelable |
| `asset_list_dir(path)`  | `(Text) -> List<Text>`                               | Liste les entrées du répertoire   | pas encore appelable |
| `asset_metadata(path)`  | `(Text) -> (UInt, UInt, Bool, Bool, Bool)`           | taille, mtime ns, is_dir/file/symlink | pas encore appelable |

Toutes les quatre requièrent `using [BuildAssets]` dans une `meta fn` ; les
formes d’attribut (`@embed`, `@include_str`) héritent automatiquement du même
bac à sable.

### Garanties du bac à sable {#sandbox-guarantees}

- **Chemins absolus rejetés.** `/etc/passwd` et analogues échouent
  à la pré-vérification avant qu’aucun appel système de fichiers ne soit déclenché.
- **Aucune traversée `..`.** Un chemin contenant `..` renvoie
  `MetaError.Other("Path traversal …")`.
- **Aucun lien symbolique franchissant la limite de la racine.** Un lien symbolique sous la
  racine du projet qui se résout en dehors de la racine échoue à la même
  pré-vérification.
- **Aucune expansion de variables d’environnement.** Les chemins sont interprétés comme
  des chemins littéraux relatifs aux sources.

## Estampillage de version {#version-stamping}

:::caution{title="Pas encore appelable"}

`@version_stamp`, `@project_git_revision` et `@project_build_time_ms`
sont implémentées dans le registre des fonctions intégrées du compilateur, mais aucune graphie en `@`
ne les atteint : écrites telles quelles, elles émettent l’avertissement `E0410` et s’évaluent à `Unit`.
La sortie mesurée figure dans la note en haut de cette page ; les deux
volets du POURQUOI tiennent chacun en un `grep` :

```
grep -rn '"version_stamp"\|"project_git_revision"\|"project_build_time_ms"' crates/ --include='*.rs'
# trois occurrences, toutes dans verum_compiler/src/meta/builtins/project_info.rs
#   — les implémentations existent

grep -c 'version_stamp\|project_git_revision\|project_build_time_ms' crates/verum_fast_parser/src/expr.rs
# 0 — et KNOWN_META_FUNCTIONS dans ce fichier est la liste que l’ANALYSEUR SYNTAXIQUE
#     consulte, donc aucune graphie en `@` ne peut atteindre les trois implémentations
```

Deux registres, et un nom présent dans l’un mais absent de l’autre produit exactement cet
échec. Considérez les blocs de code ci-dessous comme l’interface prévue.

:::

Injection à la compilation de `(version du cog, révision git, heure de compilation)`
sans forcer la compilation à dépendre du réseau ou de l’accès aux variables
d’environnement. Le pilote du pipeline remplit le substrat de données
sous-jacent (`ProjectInfoData.git_revision`,
`build_time_unix_ms`) ; les fonctions intégrées le lisent.

### `@version_stamp()` — triplet canonique {#versionstamp-canonical-triple}

```verum
const STAMP: (Text, Text, UInt) = @version_stamp();
// (version du cog, SHA-1 git, temps de compilation en ms depuis l’époque Unix)
```

Le triplet est la forme canonique. Chaque composante dispose d’une valeur de repli
déterministe afin que le bytecode généré soit identique
que `git` soit dans le PATH ou non, et que la compilation s’exécute
en mode reproductible `--no-version-stamp` ou non :

| Composante | Source | Repli |
|------------|--------|-------|
| version | champ `version` de `Verum.toml` | le champ lui-même (les cogs DOIVENT déclarer une version) |
| révision git | `git rev-parse HEAD` au démarrage du pipeline | chaîne vide `""` |
| temps de compilation ms | `SystemTime.now()` au démarrage du pipeline | `0` |

### `@project_git_revision()` — SHA nu {#projectgitrevision-bare-sha}

```verum
const REV: Text = @project_git_revision();
```

Renvoie uniquement le SHA-1 (ou une chaîne vide lorsqu’il est indisponible).
Utile pour les bannières de journaux, l’en-tête HTTP `User-Agent`, les traces de
gestionnaire de panique — partout où seule la révision est nécessaire et où l’ajout
de la version et de l’horodatage serait du bruit.

### `@project_build_time_ms()` — horodatage nu {#projectbuildtimems-bare-timestamp}

```verum
const BUILT_AT: UInt = @project_build_time_ms();
```

Renvoie uniquement l’horodatage en millisecondes (ou `0` lorsqu’il est supprimé).

## Utilisation dans les macros {#usage-in-macros}

Les méta-fonctions atteignent leur plein potentiel à l’intérieur des corps de `meta fn`,
où elles coopèrent avec `quote { ... }` :

```verum
meta fn derive_display<T>() -> TokenStream {
    let name = @type_name<T>();
    let fields = @type_fields<T>();

    quote {
        implement Display for $T {
            fn fmt(&self, f: &mut Formatter) -> FmtResult {
                f.write(f"{$name} {{");
                $[for field in fields {
                    f.write(f"  {${field.name}}: {self.${field.name}}");
                }]
                f.write("}")
            }
        }
    }
}
```

## Récapitulatif {#summary}

La colonne **Statut** reflète la réponse propre du compilateur, et non un plan : un nom
marqué *refusé* est rejeté à l’appel avec un diagnostic qui le nomme.

| Fonction            | Retourne                 | Phase   | Statut |
|---------------------|--------------------------|---------|--------|
| `@const(e)`         | valeur de `e`            | compilation | fonctionne |
| `@error(msg)`       | `!` (interrompt)         | compilation | fonctionne |
| `@warning(msg)`     | `()`                     | compilation | fonctionne |
| `@stringify(t)`     | `Text`                   | compilation | fonctionne |
| `@concat(a, b, …)`  | littéral                 | compilation | fonctionne |
| `@cfg(cond)`        | `Bool`                   | compilation | fonctionne |
| `@file()`           | `Text`                   | compilation | renvoie un nom de module |
| `@line()`           | `Int`                    | compilation | renvoie 0 |
| `@column()`         | `Int`                    | compilation | renvoie 0 |
| `@module()`         | `Text`                   | compilation | fonctionne |
| `@function()`       | `Text`                   | compilation | fonctionne |
| `@abs(x)`           | `Int` ou `Float`         | compilation | fonctionne |
| `@min(a, b)`        | `Int` ou `Float`         | compilation | fonctionne |
| `@max(a, b)`        | `Int` ou `Float`         | compilation | fonctionne |
| `@clamp(v, lo, hi)` | `Int` ou `Float`         | compilation | fonctionne |
| `@pow(a, b)`        | `Int` ou `Float`         | compilation | fonctionne |
| `@sqrt(x)` `@sin` `@cos` `@tan` `@log` `@exp` `@floor` `@ceil` `@round` | `Float` | compilation | fonctionne |
| `@size_of(T)` / `@align_of(T)` | `Int` | compilation | refusé ; utiliser les propriétés de type |
| `@type_name<T>()`   | `Text`                   | compilation | refusé |
| `@type_of(e)`       | type                     | compilation | refusé |
| `@type_fields<T>()` | `List<FieldDescriptor>`  | compilation | refusé |
| `@fields_of<T>()`   | `List<Text>`             | compilation | refusé |
| `@variants_of<T>()` | `List<Text>`             | compilation | refusé |
| `@is_struct<T>()`   | `Bool`                   | compilation | refusé |
| `@is_enum<T>()`     | `Bool`                   | compilation | refusé |
| `@is_tuple<T>()`    | `Bool`                   | compilation | refusé |
| `@implements(T,P)`  | `Bool`                   | compilation | refusé |
| `@field_access<T>(e, f)` | expression          | compilation | refusé |
| `@embed(path)`      | `Bytes`                  | compilation (BuildAssets) | pas encore appelable |
| `@embed_glob(pat)`  | `List<(Text, Bytes)>`    | compilation (BuildAssets) | pas encore appelable |
| `@codegen(p)` / `load_toml(p)` | `Map<Text, Any>` | compilation (BuildAssets) | pas encore appelable |
| `include_bytes(p)`  | `Bytes`                  | compilation (BuildAssets, forme meta-fn) | pas encore appelable |
| `load_text(p)` / `include_str(p)` | `Text`     | compilation (BuildAssets) | pas encore appelable |
| `asset_exists(p)`   | `Bool`                   | compilation (BuildAssets) | pas encore appelable |
| `asset_list_dir(p)` | `List<Text>`             | compilation (BuildAssets) | pas encore appelable |
| `asset_metadata(p)` | `(UInt, UInt, Bool, Bool, Bool)` | compilation (BuildAssets) | pas encore appelable |
| `@version_stamp()`  | `(Text, Text, UInt)`     | compilation (ProjectInfo) | pas encore appelable |
| `@project_git_revision()` | `Text`             | compilation (ProjectInfo) | pas encore appelable |
| `@project_build_time_ms()` | `UInt`            | compilation (ProjectInfo) | pas encore appelable |

## Voir aussi {#see-also}

- **[Attributs](/fr/docs/language/attributes)** — `@derive`, `@verify`,
  `@repr`, etc.
- **[Métaprogrammation](/fr/docs/language/meta/overview)** — `meta fn`,
  `quote`, macros par phases.
- **[Fonctions intégrées](/fr/docs/reference/builtins)** — équivalents
  à l’exécution (`print`, `assert`, `panic`).
- **[Propriétés de type](/fr/docs/language/type-properties)** — `T.name`,
  `T.size`, métadonnées réfléchies à l’exécution.
