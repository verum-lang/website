---
sidebar_position: 9
title: Diagnostics méta
description: Catégories de diagnostics émises par le sous-système de métaprogrammation — erreurs structurées, avis du linter et forme de chaque message.
locale: "fr"
canonicalId: "language/meta/error-codes"
canonicalSha256: "1e4f447d05b12fbc"
slug: "/fr/docs/language/meta/error-codes"
---

# Diagnostics du sous-système méta {#meta-subsystem-diagnostics}

Le sous-système de métaprogrammation émet des diagnostics dans le même format
que le reste du compilateur : gravité, message, un intervalle (*span*) principal
accompagné d’un extrait source annoté, zéro ou plusieurs intervalles secondaires, et une
forme JSON analysable par machine lorsque `--format json` est passé.

Cette page recense les **catégories de diagnostics** — les formes d’erreur
et d’avertissement que le sous-système méta peut produire. Les codes d’erreur
spécifiques et les libellés sont stables entre versions mineures mais pas entre
versions majeures ; lorsqu’un code change, les notes de version le signalent.

## Catégories de diagnostics {#diagnostic-categories}

Les diagnostics méta se regroupent en cinq classes structurées, chacune
représentée en interne par un type d’erreur distinct :

| Classe                  | Produite par                                                           |
|-------------------------|------------------------------------------------------------------------|
| `ParseError`            | Quote malformé, greffe déséquilibrée, `$` isolé hors d’un quote        |
| `MacroError`            | Échec à l’expansion — formes incompatibles, mauvais arguments          |
| `SandboxError`          | Tentative d’opération interdite dans une méta-fonction                 |
| `TypeError` (meta)      | Une expression greffée échoue au contrôle de type au site de greffe    |
| `InterpreterError`      | Violation de limite de ressource ou de déterminisme pendant l’expansion|

Toutes cinq s’intègrent au pipeline standard de diagnostics : elles
apparaissent dans `verum build`, le LSP les affiche en ligne et la CI peut
les filtrer par nom de classe.

## `ParseError` — syntaxe quote / greffe {#parseerror-quote-splice-syntax}

Levée lorsque l’analyseur syntaxique du sous-système méta rejette un corps de quote ou une
forme de greffe. Déclencheurs typiques :

- Accolades déséquilibrées dans `quote { ... }`.
- Un `$ident` ou `${expr}` en dehors de tout `quote` englobant.
- Itération malformée : `$[for x in xs { ... ]` auquel il manque le `]`
  fermant, ou discordance entre séparateur et répétition.
- Un spécificateur d’étape invalide : `quote(abc)` ou `$(stage bad){ expr }`.
- Un arbre de jetons contenant des caractères inconnus après lexicalisation.

Le diagnostic étiquette toujours le caractère fautif et, lorsque le
contexte le permet, suggère la forme correcte :

```
error: unbalanced quote body
  --> src/macros.vr:24:12
   |
24 |     quote { let x = 1 ;
   |            ^ opening `{` is never closed
   |
   = help: add `}` at the end of the quote body, or use `$[for …]` for
           iteration that produces multiple statements.
```

## `MacroError` — échec à l’expansion {#macroerror-expansion-time-failure}

Levée lorsqu’une macro s’expanse mais que sa sortie n’a pas la forme attendue
par le site de greffe. Déclencheurs typiques :

- Le site de greffe est en position d’expression et la macro a produit
  un élément (*item*), ou inversement.
- La clause `using [...]` d’une macro omet un contexte méta requis.
- Une macro analyse un argument censé être un littéral de chaîne et
  reçoit un arbre de jetons non littéral.
- Une macro derive s’exécute sur un type qu’elle ne sait pas traiter (un type protocole,
  un type sans champs, un type dont les génériques ne peuvent pas être bornés).
- Une branche pilotée par `TypeInfo` d’une macro émet un diagnostic via
  `CompileDiag.emit_error(...)` puis retourne un flux inutilisable par le
  site de greffe.

Le diagnostic porte généralement deux intervalles : l’invocation de la macro
et la construction fautive dans la sortie générée.

## `SandboxError` — opération interdite à la compilation {#sandboxerror-forbidden-compile-time-operation}

Levée lorsqu’un corps de méta-fonction référence une opération que le
bac à sable refuse d’autoriser. Les opérations interdites et leurs
alternatives autorisées sont énumérées dans
[Modèle de compilation → bac à sable méta](./compilation-model#the-meta-sandbox) ;
en bref :

- Horloge système (`Clock.*`, `Time.*`) — interdite. Utilisez
  `ProjectInfo.build_id()` si vous avez besoin d’un marqueur déterministe.
- Aléatoire (`Random.*`) — interdit. Si vous avez besoin d’un identifiant
  déterministe par invocation, utilisez `Hygiene.gensym(...)`.
- E/S réseau (`Http`, `tcp_*`, `udp_*`) — interdites à toute étape.
  Les données externes doivent passer par le système de build.
- Système de fichiers (général) — interdit en dehors de `BuildAssets` et uniquement
  à l’intérieur des racines d’actifs déclarées du projet.
- Lancement de processus — entièrement interdit.

Chaque message `SandboxError` se termine par une ligne **help** pointant vers
l’alternative autorisée, lorsqu’il en existe une.

## `TypeError` (au site de greffe) {#typeerror-at-splice-site}

Levée lorsque le code généré par une macro atteint le vérificateur de types de la Passe 3
et que celui-ci le rejette. Ce sont les bogues les plus courants dans
les nouveaux derives et macros d’attribut. Formes typiques :

- Un appel généré passe le mauvais nombre d’arguments (souvent un
  bogue dans un `$[for ...]` qui omet ou duplique une entrée).
- Une expression générée a le mauvais type (souvent dû à l’élévation par `lift`
  d’une valeur dont l’implémentation `Quotable` émet un type inattendu
  au site de greffe).
- Une fonction générée référence un identifiant qui n’est pas dans
  la portée au site de greffe — soit parce que le modèle d’hygiène a
  rejeté la capture, soit parce que l’identifiant a été greffé avec
  le mauvais contexte.

L’intervalle principal du diagnostic est **le site de greffe**, et non le
quote qui a produit le mauvais code. Un intervalle secondaire pointe en retour vers
le quote. C’est important : le bogue se trouve généralement dans la macro, mais l’erreur
se manifeste dans le fichier de l’utilisateur. Les deux intervalles dans la sortie rendent
cette relation évidente.

## `InterpreterError` — limites de ressources {#interpretererror-resource-limits}

Levée lorsqu’une macro dépasse l’un de ses budgets :

- **Limite de récursion** — 256 appels imbriqués par défaut.
- **Limite de temps** — 10 secondes par invocation par défaut.
- **Limite de mémoire** — 256 Mo par invocation par défaut.
- **Déclenchement de non-déterminisme** — le cache incrémental a observé
  une sortie divergente pour des entrées identiques. Devrait être impossible ; cela
  indique un bogue du compilateur.

Toutes quatre peuvent être assouplies (pour une méta-fonction donnée) avec les
attributs `@meta[recursion_limit = N]`, `@meta[timeout = N]`,
`@meta[memory = N]` appliqués à la déclaration de la fonction.

## Gravité {#severity}

Chaque diagnostic méta possède l’une des quatre gravités, héritées du
système de diagnostics général :

| Gravité   | Comportement                                                           |
|-----------|------------------------------------------------------------------------|
| `error`   | Fait échouer le build. L’expansion avorte et aucune sortie n’est produite. |
| `warning` | Affiché mais ne fait pas échouer le build. Configurable via `[lint]`    |
| `note`    | Émis aux côtés d’un message principal ; apporte uniquement du contexte. |
| `help`    | Indique la correction autorisée. Toujours facultatif.                  |

Les auteurs de macros les émettent via le contexte `CompileDiag` :

```verum
CompileDiag.emit_error(message, span);
CompileDiag.emit_warning(message, span);
CompileDiag.emit_note(message, span);
CompileDiag.emit_help(message, span);
CompileDiag.emit_error_with_code(code, message, span);
CompileDiag.emit_warning_with_code(code, message, span);
```

Il n’y a pas de `abort`. Une macro qui ne peut pas continuer émet son
diagnostic et retourne `TokenStream.empty()` ; le build échoue
parce qu’une erreur a été émise. `CompileDiag.has_errors()`,
`.error_count()` et `.warning_count()` permettent à une macro de savoir ce qu’elle a
déjà signalé.

Ou, pour un diagnostic entièrement structuré avec plusieurs intervalles, prenez un
constructeur depuis le contexte — chaque méthode le retourne, et `emit`
le consomme :

```verum
CompileDiag.diagnostic()
    .error("unsupported variant")
    .primary_span(v.span, "this variant uses a tuple shape")
    .secondary_span(t.span, "but the derive only handles records")
    .help("convert the variant to a record, or add `@derive(ClonePartial)`")
    .emit();
```

## Avis du linter (avertissements par défaut) {#linter-advisories-warnings-by-default}

Au-delà des erreurs bloquantes, une passe d’analyse statique émet des avis pour les
motifs autorisés mais suspects. Catégories
représentatives :

- **Macros récursives sans cas de base visible.**
- **Sortie de macro qui référence un contexte exclusivement d’exécution depuis l’intérieur
  d’un quote** — le site de greffe n’aura pas accès à ce contexte.
- **Contexte méta déclaré inutilisé** — la macro a demandé une
  capacité qu’elle n’a jamais utilisée.
- **Bloc `implement` vide** émis par un derive.
- **Gestionnaire d’interpolation dépourvu d’attribut de sûreté** — le
  gestionnaire émet du texte contrôlé par l’utilisateur sans déclarer son comportement
  d’échappement ; le projet peut élever cela en erreur via
  `[lint.require_interpolation_safety = "error"]`.
- **Dépendances cycliques de derives** — `@derive(A)` requiert B qui
  requiert A.
- **Incohérence d’ordre des attributs** — p. ex. `@verify` appliqué
  après `@derive` alors que la convention usuelle place `@verify` en premier.

Chaque avis peut être individuellement tu, rétrogradé en note ou
élevé en erreur sous `[lint]` dans `verum.toml` :

```toml
[lint]
meta = "warn"                              # par défaut
"meta.recursive_macro" = "error"
"meta.unused_context" = "allow"
"meta.interpolation_safety_missing" = "error"
```

## Lire un diagnostic {#reading-a-diagnostic}

Chaque diagnostic méta suit une forme cohérente :

```
error: hygiene violation — accidental capture
  --> src/macros.vr:24:21
   |
24 |         let y = x + 1;
   |                 ^ this identifier resolves to the caller's `x`
   |
   = help: receive `x` as a parameter to the macro and splice it with `${x}`,
           or apply `@capture(x)` to the meta function to inherit the
           caller's binding explicitly.
   = note: see https://verum-lang.org/docs/language/meta/quote-and-hygiene
```

Les quatre composants obligatoires :

1. **Gravité** (`error`) et **message** (le résumé lisible par
   l’humain).
2. **Intervalle principal** (`--> file:line:col`) — où placer le curseur.
3. **Ligne source étiquetée** — la construction fautive mise en évidence.
4. **Ligne d’aide** — la correction autorisée, ou un lien vers l’explication
   approfondie.

Lorsque cela est pertinent, les diagnostics incluent des **intervalles secondaires** (emplacements
liés : la déclaration de type qui a forcé le derive, le paramètre
discordant, etc.) et des **notes** qui renvoient vers cette
documentation.

## Sortie JSON {#json-output}

`verum build --format json` émet un objet JSON par diagnostic :

```json
{
  "level": "error",
  "class": "MacroError",
  "message": "hygiene violation — accidental capture",
  "primary_span": {
    "file": "src/macros.vr",
    "start_line": 24, "start_col": 21,
    "end_line": 24,   "end_col": 22
  },
  "secondary_spans": [],
  "help": [
    "receive `x` as a parameter to the macro and splice it with `${x}`"
  ],
  "notes": [
    "see https://verum-lang.org/docs/language/meta/quote-and-hygiene"
  ]
}
```

Adapté pour alimenter des plugins d’éditeur, des tableaux de bord CI ou des harnais
de test personnalisés.

## Voir aussi {#see-also}

- **[Modèle de compilation](./compilation-model)** — d’où proviennent ces
  diagnostics dans le pipeline.
- **[Quote et hygiène](./quote-and-hygiene)** — la source de la
  plupart des diagnostics liés à `MacroError` / à l’hygiène.
- **[Sortes de macros](./macro-kinds)** — les quatre formes de macros et les
  diagnostics que chacune tend à produire.
- **[stdlib → meta → `CompileDiag`](/fr/docs/stdlib/meta)** — l’API
  utilisée par les auteurs de macros pour émettre des diagnostics.