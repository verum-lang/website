---
title: Codes de diagnostic
description: Les codes de diagnostic que vous êtes le plus susceptible de rencontrer, leur signification et leurs causes habituelles.
locale: "fr"
canonicalId: "reference/diagnostics"
canonicalSha256: "824d8c73cf220b0c"
slug: "/fr/docs/reference/diagnostics"
---

# Codes de diagnostic {#diagnostic-codes}

Chaque diagnostic du compilateur porte un code stable :

```
error<E400>: Type mismatch: expected 'Int', found 'List<Int>'
  --> src/main.vr:5:18
   │
 5 │     let y: Int = xs;
   │                  ^^
```

Cette page couvre les codes que vous êtes le plus susceptible de rencontrer, et non l’intégralité d’entre eux —
le propre registre du compilateur en contient bien davantage, et `verum explain
<code>` affiche la description de n’importe quel code, qu’il soit listé ici ou non.

Les codes sont regroupés par catégorie, et la plage numérique indique quelle phase
a rejeté le programme. Cela suffit souvent pour savoir où chercher : un `E1xx`
signifie que le compilateur n’a pas trouvé un nom, donc le problème vient d’un `mount` ou d’une
faute d’orthographe ; un `E4xx` signifie qu’il a tout trouvé et que les types sont incompatibles.

| Plage | Catégorie | Phase |
|-------|-----------|-------|
| `E0xx` | Analyse syntaxique | Analyse lexicale et syntaxique |
| `E1xx` | Résolution de noms | Liaison des noms aux déclarations |
| `E2xx` | Module | Résolution de `mount` et visibilité |
| `E3xx` | Mémoire | CBGR : déplacements, emprunts, durées de vie |
| `E4xx` | Typage | Inférence, unification, protocoles |
| `E5xx` | Vérification | Contrats, raffinements, SMT |
| `E6xx` | Contexte | Le système de dépendances `using [...]` |
| `E7xx` | Asynchrone | Futures, tâches, annulation |
| `E8xx` | FFI | Frontière étrangère et ABI |
| `E9xx` | Interne | Bogues du compilateur — veuillez les signaler |

## Les codes à quatre chiffres relèvent d’un autre schéma {#four-digit-codes-are-a-different-scheme}

Un code comportant QUATRE chiffres après le `E` ne suit pas le tableau ci-dessus, et
le lire comme s’il le suivait vous envoie vers la mauvaise phase : `E0101` est une
erreur de **mémoire**, et non une erreur d’analyse syntaxique.

    error<E0101>: use-after-free detected          ← mémoire, pas E0xx analyse syntaxique
    error<E0900>: denied lint: unstable intrinsic  ← lint, une catégorie pour laquelle le
                                                     tableau à trois chiffres n’a aucune
                                                     plage

| Plage | Catégorie | Codes | Exemple |
|-------|-----------|-------|---------|
| `E00xx` | Analyse syntaxique / Interne | 11 | `E0001` expected function body or semicolon |
| `E01xx` | Mémoire | 3 | `E0101` use-after-free detected |
| `E02xx` | Typage | 5 | `E0203` `?` operand error type does not convert |
| `E03xx` | Typage / Contexte / Vérification | 19 | `E0307` advanced protocol constraint unsatisfied |
| `E04xx` | Module / Nom / Analyse syntaxique / Typage | 9 | `E0401` stdlib bootstrap could not resolve a module surface |
| `E05xx` | Lint / Vérification | 2 | `E0500` denied lint (general) |
| `E06xx` | Typage | 2 | `E0601` non-exhaustive patterns |
| `E07xx` | Contexte / Interne | 3 | `E0700` VBC codegen received the wrong input form |
| `E08xx` | Contexte / Interne | 4 | `E0800` VBC monomorphization received the wrong input form |
| `E09xx` | Lint | 7 | `E0900` denied lint: unstable intrinsic |
| `E10xx` | Lint | 6 | `E1000` denied lint: unused stage |

## La famille d’analyse syntaxique est en hexadécimal {#the-parse-family-is-hexadecimal}

Quarante-huit codes comportent une LETTRE là où vous attendez un chiffre — de `E0A0` à
`E0E2`. Ce ne sont pas des fautes de frappe. La famille d’analyse syntaxique est numérotée en HEXADÉCIMAL, et
l’a toujours été : `E010` est l’erreur syntaxique 16, et non 10, et `E0E2` est l’erreur
syntaxique 226. En dessous de `E0A0`, chaque code s’écrit uniquement avec des chiffres, si bien que rien
sur la page ne trahit la base — ce qui explique pourquoi la famille se lit comme du décimal
jusqu’au moment où ce n’est plus le cas.

Chacun de ces 48 codes est une erreur d’analyse syntaxique, donc la ligne `E0xx` du premier tableau reste
le bon endroit où regarder.

    error<E0E2>: Parse error: 'assert!' is Rust macro syntax, not valid in Verum
      help: did you mean `assert(...) (without !)`?

| Plage | Nombre | Premier | Dernier |
|-------|--------|---------|---------|
| `E0Axx` | 13 | `E0A0` throw without expression | `E0AC` invalid yield |
| `E0Bxx` | 16 | `E0B0` generic type args unclosed angle | `E0BF` invalid unary op |
| `E0Cxx` | 10 | `E0C0` tagged literal missing string | `E0C9` invalid let pattern |
| `E0Dxx` | 6 | `E0D0` trailing separator | `E0D5` empty shape params |
| `E0Exx` | 3 | `E0E0` rust keyword used | `E0E2` rust macro syntax |

La plage `E0Exx` est la plage de migration depuis Rust, et elle compte exactement trois codes
— un mot-clé Rust (`E0E0`), un nom de type Rust (`E0E1`), un appel de macro `name!(...)`
(`E0E2`). Ce sont les trois seuls codes de tout le registre dont la
description mentionne Rust.

Le registre contient 361 codes au total — 202
à trois chiffres, 111 à quatre chiffres, 48 hexadécimaux. Les sections ci-dessous couvrent les
familles à trois chiffres, qui sont celles que rencontrent les programmes ordinaires ; pour n’importe quel code
dans n’importe lequel des trois schémas, `verum explain <code>` affiche son entrée, et pour
`E0E2` il affiche l’intégralité du tableau de correspondance Rust-vers-Verum.

## Analyse syntaxique — `E0xx` {#parse-e0xx}

| Code | Signification | Émis ? |
|------|---------------|--------|
| `E001` | littéral de caractère non terminé | oui |
| `E002` | séquence d’échappement invalide | oui |
| `E003` | littéral numérique invalide | oui |
| `E004` | littéral de caractère vide | oui |
| `E005` | syntaxe d’interpolation invalide | oui |
| `E006` | jeton/caractère inconnu | oui |
| `E007` | littéral flottant invalide | **non** |

`E007` est une entrée du registre sans site d’émission : un flottant mal formé est
signalé par le code des littéraux entiers ou par `E001` sur le jeton qui
le suit. Il est cité ici parce que le code existe et qu’un lecteur qui le cherche
doit le savoir plutôt que de se demander pourquoi il n’apparaît jamais.

Une erreur d’analyse syntaxique qui mérite d’être signalée séparément, car elle se lit bizarrement la
première fois : placer un littéral d’enregistrement directement dans le scrutinee d’un `match` amène
l’analyseur syntaxique à prendre le `{` du littéral pour le corps du `match`.

```verum
match Shape.Rect { w: 3, h: 4 } { ... }   // E087 / E018
let s = Shape.Rect { w: 3, h: 4 };        // lier d’abord
match s { ... }
```

## Résolution de noms — `E1xx` {#name-resolution-e1xx}

| Code | Signification | Émis ? |
|------|---------------|--------|
| `E100` | variable non définie | oui |
| `E101` | type introuvable — aucune déclaration de ce nom n’est dans la portée | oui |
| `E102` | mauvais nombre d’arguments pour une fonction ou méthode | oui |
| `E103` | champ introuvable sur le type | oui |
| `E104` | définition dupliquée | **non** |
| `E105` | nom ambigu — il pourrait désigner plusieurs protocoles, ou être importé depuis plus d’un module | oui |
| `E106` | marqueur de type non résolu | oui |

`E104` n’a aucun site d’émission — une redéclaration est signalée par les codes de typage.
`E106` manquait dans ce tableau et est bien émis : c’est celui que vous obtenez
lorsqu’un type est *référencé mais jamais défini*, par opposition à `E101`
(type non défini à un site d’utilisation).

`E102` couvre également l’appel d’une fonction avec trop peu d’arguments — le message
nomme l’arité :

```
error<E102>: Function requires at least 5 arguments, got 4 (calling `verify_pss_prehashed`)
```

`E103` est celui qu’il faut lire attentivement lorsqu’un nom de champ *semble* correct. Il
signifie que le type ne possède pas un tel champ — généralement un renommage que le site d’appel n’a jamais
suivi (`pre_release` vs `prerelease`, `peer_addr` vs `peer`).

## Module — `E2xx` {#module-e2xx}

| Code | Signification | Émis ? |
|------|---------------|--------|
| `E200` | importation introuvable | **non** — voir ci-dessous |
| `E201` | importation circulaire | oui |
| `E202` | erreur de visibilité — l’élément nommé n’est pas visible depuis ce module | oui |
| `E203` | module introuvable | **non** — voir ci-dessous |
| `E204` | dépendance circulaire de constante | oui |

:::note{title="Les importations et modules manquants sont signalés par E401 et E402"}
`E201` (importation circulaire), `E202` (erreur de visibilité — qui applique
la confidentialité des modules et des champs) et `E204` (dépendance circulaire
de constante) sont activement émis par le vérificateur de types.

`E200` et `E203` sont des entrées du registre sans site d’émission. Les modules
introuvables et les symboles importés manquants sont signalés à la place par
les codes de typage `E4xx` :

```verum
mount core.zzz.nothing;                      // error<E402>: module `core.zzz` not found
mount core.collections.list.{NoSuchSymbol};  // error<E401>: cannot find `NoSuchSymbol` in module …
```

Si vous obtenez `E402` pour un module introuvable ou `E401` pour un symbole
introuvable dans une instruction `mount`, consultez le tableau `E4xx`
ci-dessous : ces codes portent plusieurs significations en plus des échecs de
résolution de module.
:::

Si `E202` porte sur un
[champ d’enregistrement](/fr/docs/language/types#field-visibility), utilisez la
fabrique publique ou les accesseurs du type. Si le compilateur signale l’absence de
[métadonnées de visibilité](/fr/docs/architecture/vbc-bytecode#archive-compatibility-and-field-visibility),
recompilez le cog qui déclare le type à partir de ses sources.

## Mémoire — `E3xx` {#memory-e3xx}

| Code | Signification |
|------|---------------|
| `E310` | conflit d’emprunt ; également utilisation après déplacement, indice invalide, et une référence `&checked` qui peut s’échapper |
| `E311` | champ déjà emprunté — impossible d’emprunter pendant qu’un de ses champs l’est |
| `E312` | erreur de durée de vie |
| `E313` | impossible de déplacer une valeur pendant qu’elle est empruntée |
| `E314` | conflit d’emprunt |
| `E302` | valeur affine utilisée dans une boucle |
| `E303` | valeur linéaire non consommée exactement une fois |
| `E304` | valeur affine utilisée plus d’une fois |
| `E305` | utilisation d’une valeur non initialisée ou partiellement initialisée |
| `E306` | violation de capacité |
| `E320` | l’allocation sur la pile dépasse la limite sûre |
| `E321` | récursion non bornée détectée |
| `E370` | violation de positivité dans un type récursif |

Voir [CBGR](../language/cbgr.md) pour le modèle de références à trois niveaux que ces
diagnostics appliquent.

## Typage — `E4xx` {#type-e4xx}

Quatre de ces codes portent plus d’une signification. Le tableau donne le libellé
propre au registre, car la deuxième signification est généralement celle que vous rencontrerez :

| Code | Signification |
|------|---------------|
| `E400` | incompatibilité de types |
| `E401` | un nom est introuvable dans le module nommé ; également une affectation ou une conversion invalide |
| `E402` | **module introuvable** ; également `Send` non implémenté, et arithmétique mixte `Int`/`Float` |
| `E403` | type infini (autoréférentiel) ; également `Sync` non implémenté, et fonction non définie |
| `E404` | le type inféré n’est pas entièrement déterminé — annotez-le ; également une implémentation de protocole manquante, et un champ ou méthode inconnu |
| `E405` | méthode de protocole non implémentée |
| `E406` | échec de l’inférence de types |
| `E407` | type récursif sans indirection |
| `E408` | incompatibilité d’arité d’argument de valeur dépendant |
| `E412` | la valeur n’est pas une fonction |
| `E413` | incompatibilité de paramètre générique constant |
| `E414` | type ambigu : impossible à inférer sans plus de contexte |
| `E415` | le nom n’est pas un type |
| `E416` | `?` utilisé en dehors d’une fonction |
| `E417` | cycle parmi les définitions de types |
| `E418` | le type existentiel s’échappe de sa portée |
| `E419` | borne existentielle non satisfaite |
| `E420` | incompatibilité de sorte (*kind*) |
| `E421` | incompatibilité d’arité de constructeur de type |
| `E422` | le type associé ne peut pas être résolu |
| `E423` | type associé ambigu |
| `E424` | borne négative violée |
| `E425` | chevauchement de spécialisation |
| `E426` | borne d’ordre supérieur (*higher-kinded*) non satisfaite |
| `E429` | un motif réfutable dans une position qui doit toujours correspondre |

`E400` couvre les incompatibilités de types sur les valeurs, les permissions de référence et les propriétés appelables, ainsi que les erreurs de méthode manquante et de receveur non résolu lors du typage des appels de méthodes.

### `E429` — le motif doit correspondre {#e429-the-pattern-has-to-match}

Trois positions lient exactement une fois à exactement une valeur, de sorte qu’un motif
utilisé à cet endroit doit correspondre à chaque fois : un paramètre de fonction (confronté à
ce que l’appelant passe), un `let` simple et la clause `let` d’une compréhension
(liée une fois par ligne).

```verum
let n = 5;
let 7 = n;                       // E429 : un littéral correspond à une valeur parmi beaucoup
let 1..=9 = n;                   // E429 : un intervalle, même objection
let 1 | 2 = n;                   // E429 : un motif « ou », une alternative peut échouer

set{ y for x in xs let 7 = x }   // E429 : la clause lie une fois par ligne
```

Le cas réfutable dispose de sa propre forme — `let … else { … }` — et une
compréhension filtre avec une clause `if` AVANT de lier :

```verum
let Maybe.Some(x) = v else { return; };            // valide

set{ pair.1
     for email in addresses
     if email.split_once(&"@") is Maybe.Some(_)    // filtrer d’abord
     let pair = email.split_once(&"@").unwrap() }  // ensuite lier
```

:::caution{title="Un motif de variante n’est pas encore intercepté"}
`let Maybe.Some(x) = v;` sans `else` est encore accepté, et lie
une charge utile non vérifiée — lire un champ de `x` déréférence alors null.
Décider de la réfutabilité d’une variante nécessite le type résolu, et la
vérification qui lève E429 travaille sur la syntaxe du motif : un newtype à une
seule variante déstructuré par nom (`let UserId(n) = id;`) correspond toujours et
doit rester légal. En attendant que cette moitié atterrisse, écrivez `let … else` dès que le
type comporte plus d’une variante.
:::

Un code à trois significations ne peut pas être consulté de la manière dont cette page est
censée être utilisée — vous lisez le message, pas le numéro. Cette surcharge
explique pourquoi `E200`/`E203` ci-dessus sont morts : leurs conditions ont été fusionnées dans
`E401`/`E402` et l’espace de noms des modules a été laissé en place.

Pour `E400`, lisez le message afin d’identifier quelle information de type est disponible.

**Le compilateur ne peut pas inférer le type du receveur.** Dans `item.consume()`, le
receveur est `item`. Vérifiez sa définition pour une erreur antérieure. Si un appel dans
l’initialiseur a échoué, corrigez d’abord cet appel puis revérifiez. Si le receveur
est un paramètre de fermeture non contraint, fournissez son type. Lorsque le message
nomme un type concret et une méthode manquante, vérifiez l’orthographe de la méthode et
les protocoles dans la portée.

**Une incompatibilité de types** nomme le type attendu et le type produit par
l’expression. Les cas courants sont les suivants.

**Un conteneur n’est pas son élément.**

```verum
let mut xs: List<Int> = List.new();
let y: Int = xs;
// error<E400>: Type mismatch: expected 'Int', found 'List<Int>'
```

L’indexation fournit l’élément — `let y: Int = xs[0];` — et `xs.len()` fournit
un décompte. Une collection ne tient jamais lieu d’entier. Voir
[Marqueurs de coercition](../language/coercion-markers.md) pour savoir quels types peuvent
tenir lieu desquels, et pourquoi les conteneurs sont exclus.

**Un type somme n’est pas sa charge utile.**

```verum
let m: Maybe<Int> = xs.first();
let z: Int = m;
// error<E400>: Type mismatch: expected 'Int', found 'None(Unit) | Some(Int)'
```

Déballez-le délibérément — `match`, `unwrap_or`, `?` — afin que le cas absent ait
une réponse.

**Un `Maybe` enveloppé deux fois.**

```verum
fn head(xs: &List<Int>) -> Maybe<Int> {
    Maybe.Some(xs.first())   // xs.first() est DÉJÀ Maybe<Int>
}
// error<E400>: Type mismatch: expected 'Int', found 'Maybe<Int>'
```

La correction consiste à retourner directement `xs.first()`.

**Un appel indirect nécessite une signature résolue.**

Lorsque le compilateur ne parvient pas à déterminer le type d’une fonction stockée, le
diagnostic identifie un paramètre par sa position à base un ou pointe vers
le type de retour. Vérifiez les arguments de type fournis lors de la construction ou de
l’appel de la fonction. Pour un type associé non résolu, vérifiez quelle
implémentation de protocole le fournit. Une limite d’imbrication ou de taille de type signifie que
le compilateur n’a pas pu achever la vérification de la signature.

**L’accès à un tableau natif nécessite une disposition de stockage connue.**

Un tableau fixe peut utiliser un stockage compact (*packed*) ou une représentation en liste. Pour lire
sa longueur ou accéder à un élément, le compilateur natif doit savoir quelle
disposition atteint cette opération. Vérifiez les valeurs retournées sur chaque branche
et les arguments passés à la fonction nommée dans le diagnostic.

Pour une erreur à l’intérieur d’une fonction, le numéro d’instruction VBC est une position
à base zéro dans le bytecode de la fonction. Un message qui mentionne la vérification des
paramètres pointe plutôt vers la disposition de l’argument entrant. Incluez le
nom de la fonction et le diagnostic complet lors du signalement d’un échec.

**Une borne d’appelable est distincte de ses propriétés observées.**

Lorsque les bornes de propriétés d’un appelable sont en désaccord, le diagnostic affiche à la fois la
borne requise et les informations disponibles sur le corps. Par exemple, `bound: excludes {Async}` promet une
exécution synchrone, tandis que `bound: unrestricted` ne fournit aucune promesse de ce type.
`observed: unknown` signifie qu’aucun ensemble fini de propriétés du corps n’a été établi ;
cela ne signifie pas que la fonction est connue comme étant asynchrone ou synchrone.
Une borne supérieure telle que `bound: at most {Async}` autorise cette propriété sans
prétendre qu’elle a été observée. Un `observed: {Async}` connu est affiché avec le
préfixe `async fn`, et un `observed: Pure` connu n’a aucune propriété asynchrone.

Ces annotations entre crochets sont des preuves de diagnostic, et non de la syntaxe source. Une
fonction de rappel (*callback*) aux propriétés inconnues ne peut toujours pas satisfaire une borne excluant
`Async`. Voir [Fonctions](../language/functions.md) pour les annotations d’appelables.

`E407` signifie qu’un type se contient lui-même sans indirection — une valeur de ce type
nécessiterait une taille infinie. Insérez `Heap<T>`, ce qui place l’occurrence récursive
derrière une allocation :

```verum
type Tree is Leaf(Int) | Node { left: Heap<Tree>, right: Heap<Tree> };

let left: Tree = Tree.Leaf(1);
let right: Tree = Tree.Leaf(2);
let t = Tree.Node { left: Heap.new(left), right: Heap.new(right) };
match t {
    Leaf(v)             => print(v),
    Node { left, right } => print(0),
}
```

Notez qu’un *parcours* récursif d’un tel arbre nécessite d’ouvrir le `Heap`
avant de transmettre l’enfant — passer `left` là où un `&Tree` est attendu
provoque un `E400`, et non un `E407`.

## Vérification — `E5xx` {#verification-e5xx}

| Code | Signification |
|------|---------------|
| `E500` | contrat violé |
| `E501` | prédicat de raffinement invalide ; également : une méta-fonction déclarée pure a des effets de bord |
| `E502` | une méta-fonction utilise des contextes d’exécution, qui ne sont pas disponibles au moment de la compilation |
| `E503` | une fonction pure a des effets de bord |
| `E504` | `.await` utilisé en dehors d’un contexte asynchrone |
| `E505` | une fonction corécursive est non productive |
| `E506` | un méta-argument viole son raffinement |

`E501` **est** un rejet de votre programme, et ce paragraphe disait auparavant
le contraire — que le solveur avait épuisé son budget. C’était le
libellé du registre, pas celui du compilateur. Le code
a exactement deux sites d’émission et aucun ne mentionne un dépassement de délai :

```
grep -rn 'invalid refinement predicate' crates/verum_types/src/lib.rs
grep -rn 'must be pure but has side effects' crates/verum_types/src/lib.rs
```

Faire un `grep` sur le code lui-même est la commande évidente et la mauvaise :
`.code("E501")` et le message qu’il porte se trouvent sur des lignes différentes, donc une
recherche orientée ligne vous montre le code sans le texte ou le texte
sans le code. Les deux messages ci-dessus sont ceux que construisent les sites d’émission.

Lisez-le donc comme « le prédicat lui-même n’est pas un raffinement valide », ou comme une
violation de pureté dans une méta-fonction. Voir
[Types de raffinement](../language/refinement-types.md).

`E504` a été corrigé dans la même passe et pour la même raison. Le
registre l’appelle « postcondition not established » ; son unique producteur
dans le vérificateur de types signale

> `` `.await` can only be used inside an async context (async fn, async
> block, or async closure) ``

ce qui est ce qu’un lecteur verra réellement. Celui-là est invisible pour le
contrôleur des codes d’erreur du site, car le message est assemblé sous la forme
`format!("E504: {}", message)` avec le texte fourni par ailleurs —
bon à savoir si vous comptez sur ce contrôle pour attraper cette catégorie.

## Contexte — `E6xx` {#context-e6xx}

| Code | Signification | Émis ? |
|------|---------------|--------|
| `E600` | contexte non fourni | oui |
| `E601` | conflit de contexte | **non** |
| `E602` | cycle de contexte | **non** |
| `E603` | incompatibilité de contexte | oui |
| `E604` | contexte non autorisé ici | oui |
| `E605` | contexte non défini | oui |
| `E606` | le contexte n’a pas une telle méthode | oui |
| `E607` | sous-contexte invalide | oui |
| `E608` | contexte exclu utilisé | oui |
| `E609` | violation transitive de contexte négatif | oui |
| `E610` | protocole non-contexte dans une clause `using` | oui |
| `E611` | violation directe de contexte négatif | oui |
| `E612` | conflit d’alias de contexte | oui |
| `E613` | contexte utilisé mais non déclaré dans la signature de la fonction | oui |

`E600` signifie qu’une fonction déclarée `using [Database]` a été appelée depuis une portée
sans `provide` pour celui-ci. Voir [Système de contextes](../language/context-system.md).

`E601` et `E602` sont réservés plutôt qu’actifs. Tous deux étaient autrefois émis —
mais pour des conditions appartenant à d’autres catégories : `E601` signalait une
violation de visibilité et `E602` un nom ambigu, dont aucun n’est une
erreur de contexte. Ils sont désormais signalés sous les codes qui les désignaient déjà,
[`E202`](#module-e2xx) et [`E105`](#name-resolution-e1xx), de sorte que le contrat
de plages sur lequel s’ouvre cette page — `E1xx` un nom, `E6xx` le système de contextes —
vaut également pour eux. Rien n’émet `E601` ni `E602` aujourd’hui.

## Asynchrone — `E7xx`, FFI — `E8xx`, Interne — `E9xx` {#async-e7xx-ffi-e8xx-internal-e9xx}

:::warning{title="Aucun de ces neuf codes n’a de site d’émission"}
chaque code ci-dessous est une entrée du registre qu’aucune partie
du compilateur ne produit. Trois catégories entières sont réservées plutôt
qu’actives.

| Code | Signification | Émis ? |
|------|---------------|--------|
| `E700` | future annulée de manière inattendue | non |
| `E701` | violation de frontière asynchrone | non |
| `E702` | erreur de jonction de tâche | non |
| `E800` | violation FFI non sûre | non |
| `E801` | incompatibilité d’ABI | non |
| `E802` | déréférencement de pointeur nul en FFI | non |
| `E803` | type invalide pour un opérande constant d’assembleur en ligne | oui |
| `E804` | l’opérande de sortie d’assembleur en ligne n’est pas une lvalue | oui |
| `E808` | `provide` dupliqué pour un même contexte | oui |
| `E900` | erreur interne du compilateur | non |
| `E901` | échec d’assertion du compilateur | non |
| `E902` | état inattendu du compilateur | non |

Ils sont listés parce que le registre les contient et que `verum --explain`
répondra pour eux — et non parce qu’un programme peut en provoquer un. Une mauvaise utilisation
asynchrone ou une erreur FFI remonte aujourd’hui comme une erreur de type `E4xx`
ordinaire, et un échec interne comme un `panic` avec une trace d’appels plutôt que
comme un diagnostic codé.

`make check-doc-error-codes` maintient ce compte à quatorze codes cités mais non
émis, afin que la liste ne puisse pas croître silencieusement.
:::

Un `E9xx`, s’il devait jamais apparaître, est un bogue du compilateur et jamais un problème
dans votre programme. Signalez-le avec la plus petite entrée qui le reproduit.

## Lire un diagnostic {#reading-a-diagnostic}

Trois habitudes sont payantes :

1. **Commencez par la première expression en échec.** Pour une incompatibilité de types,
   comparez `expected` avec `found`. Soit l’annotation soit l’expression
   doit peut-être changer. Si un appel de méthode ultérieur n’a pas de type de receveur inféré,
   vérifiez-le à nouveau après avoir corrigé l’expression précédente.
2. **Faites confiance au curseur `^` plutôt qu’à la ligne.** Les lignes de contexte sont affichées pour
   l’orientation ; les `^^^^` marquent la sous-expression qui a échoué.
3. **Un `E1xx` avant un `E4xx` l’explique généralement.** Un nom que le compilateur
   n’a pas pu résoudre dégrade tout ce qui suit. Corrigez le premier
   diagnostic et relancez avant de lire la suite.
