---
sidebar_position: 5
title: "Mode script"
description: "Scripts Verum mono-fichier via un shebang, avec instructions au niveau supérieur, propagation du code de sortie et exécution par interpréteur ou binaire natif."
locale: "fr"
canonicalId: "getting-started/script-mode"
canonicalSha256: "1f23e3bcf6dbfbe5"
slug: "/fr/docs/getting-started/script-mode"
---

# Mode script {#script-mode}

Les scripts Verum sont des fichiers `.vr` autonomes contenant des
instructions au niveau supérieur. Ils utilisent le système de types,
le modèle mémoire et la bibliothèque standard du langage sans
`verum.toml` ni `fn main()` explicite.

Cette page constitue la référence faisant autorité sur ce que fait
le mode script, comment écrire un script Verum aujourd'hui, et le
contrat précis appliqué par l'analyseur syntaxique, la CLI et
l'environnement d'exécution.

---

## Forme du source et moteur d'exécution {#two-execution-roles-three-invocation-modes}

Verum trace une frontière stricte entre deux **rôles** qu'un fichier
source `.vr` peut jouer. Le rôle est déterminé par le contenu du
fichier :

- Une **application Verum** déclare `fn main()`. Elle peut être
  exécutée par l'interpréteur ou compilée en binaire natif par AOT —
  les deux chemins utilisent le même point d'entrée `main`. Pas de
  shebang.

- Un **script Verum** commence par un shebang `#!` à l'octet 0 et
  n'a **pas de `fn main()`** — les instructions au niveau supérieur
  constituent le programme. Une fonction `fn main` écrite dans un
  script est une fonction ordinaire, et non le point d'entrée.
  L'enveloppe synthétisée autour des instructions de niveau supérieur
  est toujours le point d'entrée.

La forme du source sélectionne le point d'entrée. Le moteur
d'exécution détermine si ce point d'entrée s'exécute dans
l'interpréteur ou dans un binaire natif :

| Moteur | Forme du source | Invocation | Signal source requis |
|---|---|---|---|
| **Interpréteur** | Application | `verum run file.vr [-- args…]` | `fn main()` (synchrone ou asynchrone) |
| **AOT** | Application | `verum run --aot file.vr` | `fn main()` |
| **Interpréteur** | Script | `verum file.vr [args…]` *ou* `./file.vr` | shebang `#!` à l'octet 0 |
| **Interpréteur** | Script | `verum run --interp file.vr [-- args…]` | shebang `#!` à l'octet 0 |
| **AOT** | Script | `verum run --aot file.vr [-- args…]` | shebang `#!` à l'octet 0 |

La ligne shebang est **le** signal qui distingue un script d'un
source de bibliothèque ou de binaire. Un fichier `.vr` sans shebang
doit être invoqué via `verum run` ; tenter la forme raccourcie
directe affiche un avis précis :

```text
$ verum hello.vr
error: `hello.vr` looks like a Verum source file but is missing a `#!` shebang line.

The bare `verum hello.vr` shorthand is reserved for **scripts**, which must
declare a shebang at byte 0 (e.g. `#!/usr/bin/env verum`). Choose one of:

  • Run as a library/binary entry point:  verum run hello.vr
  • Convert to a script:                  add `#!/usr/bin/env verum` as the first line
```

Cet avis se déclenche avant toute résolution de sous-commande, de
sorte qu'une invocation mal saisie obtient un correctif en une ligne
au lieu d'une erreur déroutante « unknown subcommand ».

---

## Votre premier script {#your-first-script}

Enregistrez ceci sous `hello.vr` et rendez-le exécutable :

```verum
#!/usr/bin/env verum
print("hello from Verum");
```

```bash
chmod +x hello.vr
./hello.vr            # via l'exécution shebang du système
verum hello.vr        # invocation directe
verum run hello.vr    # forme explicite, fonctionne également
```

Les trois formes produisent une sortie identique. L'exécution du
shebang au niveau du noyau sous Unix et le raccourci direct
`verum hello.vr` aboutissent tous deux au même point d'entrée de
script dans le compilateur.

### Ce qui se passe en coulisses {#what-happens-behind-the-scenes}

Lorsque le source commence par `#!` (tolérant au BOM — les éditeurs
qui insèrent un BOM UTF-8 en tête sont acceptés), le compilateur
accepte des instructions au niveau supérieur aux côtés des
déclarations habituelles et les encapsule dans une fonction d'entrée
implicite. Chaque phase ultérieure — typage, vérification des
raffinements, analyse mémoire, génération de code — traite le script
de manière identique à un programme `fn main()` classique. Le mode
script n'est qu'un unique signal en haut du fichier ; tout le
pipeline en aval passe par le même compilateur que celui qui produit
vos binaires.

---

## Instructions au niveau supérieur {#top-level-statements}

En mode script, des instructions qui constitueraient des erreurs de
syntaxe au niveau module d'une bibliothèque sont acceptées. L'ensemble
complet :

```verum
#!/usr/bin/env verum

// 1. Liaisons let — variables locales à la Python portées par l'enveloppe.
let greeting = "hello";
let target = "world";

// 2. Instructions d'expression — appeler n'importe quelle fonction, print, etc.
print(f"{greeting}, {target}!");

// 3. defer / errdefer — nettoyage RAII à la fin du script.
defer print("(cleanup ran)");

// 4. Mélangées avec des déclarations de niveau supérieur — déclarées ici, appelées plus bas.
fn shout(s: Text) -> Text {
    return s.to_uppercase();
}

print(shout("done"));
```

L'ordre du source est préservé à l'identique : les éléments déclarés
apparaissent avant l'enveloppe dans l'AST, mais le corps de l'enveloppe
contient les instructions dans l'ordre exact où vous les avez écrites,
de sorte qu'un `let x = …` référence la fonction `fn` déclarée
au-dessus sans aucune cérémonie supplémentaire.

Un fichier `.vr` hors script (sans shebang) n'accepte **pas** ces
formes au niveau supérieur — `let user = "x"` serait analysé comme le
raccourci de constante en mode bibliothèque, et `print(user); defer
cleanup()` échouerait parce qu'il ne s'agit pas de déclarations.
L'exigence stricte du shebang maintient les deux grammaires sans
ambiguïté afin qu'un même fichier ne bascule jamais silencieusement
d'un mode à l'autre.

---

## Codes de sortie {#exit-codes}

L'avantage unique de la rencontre entre le mode script et le système
de types de Verum est que **la valeur d'un script est son code de
sortie**. Trois règles couvrent tous les cas :

### Règle 1 — l'expression terminale devient le code de sortie {#rule-1-tail-expression-becomes-the-exit-code}

Si la dernière instruction au niveau supérieur est une expression
*sans* point-virgule final, l'analyseur syntaxique l'élève en position
terminale de l'enveloppe et retourne sa valeur. Une valeur `Int`
constitue le statut de sortie du processus :

```verum
#!/usr/bin/env verum
print("doing work");
42
```

```bash
$ ./script.vr; echo "exit=$?"
doing work
exit=42
```

C'est la sémantique standard des blocs comme expressions en Verum —
la même règle qui fait que `fn f() -> Int { print("x"); 7 }` retourne
`7` — appliquée à l'enveloppe implicite du script. Pas de nouvelle
syntaxe, pas de gymnastique autour de `return`, pas d'heuristique
spéciale sur la « dernière valeur ».

### Règle 2 — `Bool` suit la convention Unix {#rule-2-bool-follows-unix-convention}

Une valeur terminale `Bool` correspond à la convention Unix des codes
de sortie : `true` → 0 (succès), `false` → 1 (échec) :

```verum
#!/usr/bin/env verum
let ok = check_thing();
ok    // sortie 0 si check_thing() a retourné true, 1 sinon
```

### Règle 3 — tout autre type est un succès {#rule-3-anything-else-is-success}

`Unit` (`()`), `Nil`, `Float`, `Text`, objets, pointeurs — aucun n'a
de sémantique de code de sortie. Le script se termine avec `0` sauf en
cas de panique ou de retour d'un `Int` non nul ou de `false`. Ainsi, un
script qui se contente d'afficher des messages réussit :

```verum
#!/usr/bin/env verum
print("done");        // sortie 0
```

### Parité de niveau avec `fn main()` {#tier-parity-with-fn-main}

La même propagation s'applique lorsqu'une fonction explicite
`fn main() -> Int` s'exécute sous l'interpréteur — sa valeur de retour
devient le code de sortie, ce qui correspond au comportement produit
par la compilation AOT (où le runtime C passe la valeur de retour de
`main` comme argument à `_exit`). Ainsi :

```verum
fn main() -> Int {
    print("checking…");
    if check_failed() { return 2; }
    return 0;
}
```

```bash
$ verum run main.vr; echo "exit=$?"
checking…
exit=2
```

Les chemins interpréteur et AOT produisent des codes de sortie
identiques — toute divergence entre le Niveau 0 et le Niveau 1
constitue une violation stricte du contrat.

---

## Arguments {#arguments}

Un script lit les arguments de ligne de commande via la bibliothèque
standard — `core.base.env.args()` les retourne sous forme de
`List<Text>` avec le nom du programme à l'index 0 :

```verum
#!/usr/bin/env verum
mount core.base.env;

let args = env.args();
if args.len() < 2 {
    print("usage: greet.vr <name>");
    2
} else {
    print("hello, ");
    print(args[1]);
    0
}
```

```bash
$ ./greet.vr Alice
hello, Alice!
$ ./greet.vr; echo "exit=$?"
usage: greet.vr <name>
exit=2
```

Un script ne doit pas déclarer `fn main`. Si vous ressentez le besoin
d'écrire `fn main`, votre fichier n'est pas un script — c'est une
application ; supprimez le shebang et exécutez-le via
`verum run file.vr`.

---

## Pourquoi des scripts dans un langage vérifié {#why-scripts-in-a-verified-language}

La plupart des langages de « script » sont dynamiques pour une bonne
raison : ils privilégient la vitesse d'itération au détriment de la
correction. Le pari de Verum est que ces deux objectifs ne sont pas
réellement en tension si le système de types est suffisamment inféré,
si la latence de démarrage à froid est suffisamment faible et si le
compilateur est suffisamment incrémental.

Concrètement, un script Verum bénéficie de :

- **Types de raffinement.** `let port: Int{1024..=65535} = …` est
  vérifié au chargement du script. Un littéral erroné échoue avant
  même que le processus n'effectue la moindre entrée/sortie.
- **Sûreté mémoire.** CBGR à trois niveaux (références
  générationnelles à capacités). Le type `&T` par défaut coûte
  **1,2–1,7 ns** par déréférencement ; `&checked T` est prouvé sûr à
  la compilation et sans surcoût. Un script remplaçant un script shell
  obtient la même garantie sans fuite en `O(1)` qu'un service de
  longue durée.
- **Propriétés computationnelles.** Le type de retour de la fonction
  indique déjà si elle peut échouer, allouer ou effectuer des
  entrées/sorties. Un script qui franchit une frontière de propriétés
  inattendue échoue à la compilation, et non trois minutes après un
  déploiement.
- **La bibliothèque standard complète.** Clients HTTP, SQLite, JSON,
  pépinières de concurrence — les primitives qui rendent un binaire
  digne d'être livré sont aussi celles qui rendent un script de
  30 lignes digne d'être conservé.
- **Le même solveur SMT.** Ajoutez `@verify(formal)` à une fonction
  dans un script et le même routage SMT qui audite une bibliothèque de
  protocoles vérifie les contrats du script.

Le coût du mode script pour les utilisateurs qui ne s'en servent pas
est **nul**. Un fichier `.vr` sans shebang se compile exactement comme
avant l'existence du mode script, et un source en mode script ne
contenant que des déclarations ne produit aucune enveloppe.

---

## Cloisonnement des scripts par permissions {#sandboxing-scripts-with-permissions}

La CLI accepte des autorisations explicites et les applique aux
points de contrôle d'exécution et natifs pris en charge. Il s'agit
d'un mécanisme de restriction partiel, et non d'une isolation complète
pour du code non fiable. Un source sans déclaration de permission ni
drapeau d'exécuteur conserve le mode historique sans restriction.
Spécifier explicitement `permissions = []`, `default-permissions = []`
ou `--deny-all` installe une politique sans aucune autorisation ; une
politique vide ne sélectionne jamais l'exécution sans restriction.

### Déclarer des autorisations {#declaring-grants}

Les permissions résident dans le frontmatter du script, le bloc de
métadonnées en ligne délimité par les lignes `// /// script`. Le
frontmatter se place immédiatement après le shebang :

```verum
// /// script
// permissions = []
// ///
fn main() -> Int { 42 }
```

Chaque autorisation comporte un **type** (*kind*) et une **cible**
(*target*) optionnelle :

| Type | Signification | Ciblable |
|--------------|-------------------------------------------------|--------------------------|
| `fs:read` | Lire des fichiers | Oui (`fs:read=./data`) |
| `fs:write` | Écrire/créer/supprimer des fichiers | Oui |
| `net` | Connexions TCP/UDP/HTTP sortantes + écoute | Oui (`net=host:port`) |
| `run` | Lancer des sous-processus, envoyer des signaux, quitter avec code non nul | Oui (chemin du programme) |
| `ffi` | FFI brut / assembleur en ligne | Oui (nom du symbole) |
| `time` | Lectures de l'horloge système / horloge monotone | Non |
| `random` | Amorçage du CSPRNG hôte | Non |
| `env` | Lire/écrire l'environnement du processus | Non |

Un type seul accorde le **joker** pour cette portée :
`permissions = ["net"]` autorise toute combinaison hôte:port, tandis
que `permissions = ["net=internal.svc:5432"]` déclare la cible
listée. L'application effective sur cible dépend du fait que le point
de contrôle porte cette identité de cible ; voir les limitations
ci-dessous. Plusieurs cibles dans une même déclaration se combinent de
manière additive (`["net=a:80", "net=b:80"]` autorise les deux).

### Surcharges en ligne de commande {#cli-overrides}

Vous pouvez également sélectionner les permissions depuis la ligne de
commande :

```bash
$ verum run --allow=fs:read=./logs script.vr  # ajouter une autorisation système de fichiers
$ verum run --deny-all script.vr            # refuser toute autorisation
$ verum run --allow-all script.vr           # accorder toutes les portées
$ verum script.vr                          # utiliser la politique du frontmatter
```

Les drapeaux CLI **complètent** les autorisations du frontmatter : un
frontmatter déclarant `["net"]` plus `--allow=fs:read=./tmp` aboutit
aux deux. `--deny-all` représente l'ensemble vide ; `--allow-all`
représente l'ensemble universel. Ces deux drapeaux sont mutuellement
exclusifs et prévalent sur les drapeaux `--allow` individuels. L'un
comme l'autre installe une politique de permissions même si le source
ne contient pas de frontmatter, y compris pour les fichiers `.vr`
ordinaires.

Utilisez `verum run` pour passer des options à l'exécuteur.
L'invocation directe `verum script.vr ...` transmet les arguments
suivant le fichier au script, y compris ceux qui ressemblent à des
drapeaux de permission.

Le mode de permission et les autorisations de l'exécuteur contribuent
aux identités de cache VBC et AOT au même titre que le source, le
compilateur et les autres drapeaux d'exécution. Une requête restreinte
ne peut pas réutiliser un binaire mis en cache sous exécution sans
restriction.

### Application : même point de contrôle aux deux niveaux {#enforcement-same-gate-both-tiers}

Les deux constructeurs de politiques utilisent les mêmes autorisations
CLI résolues et le même mappage de portées. Cela aligne les décisions
aux points de contrôle correspondants ; cela n'établit pas que chaque
opération dans les deux niveaux d'exécution atteint un point de
contrôle. Le mécanisme est le suivant :

* **Interpréteur (Niveau 0).** Un `PermissionRouter` d'exécution vit
  dans la boucle de répartition. Chaque appel FFI contrôlé (`open`,
  `connect`, `socket`, `_exit`, `mmap`, …) et chaque point de contrôle
  d'appel système brut interroge le routeur. Un appel refusé panique
  avec `permission denied: <scope>(<target>)` et se termine avec le
  code 143 (de style SIGTERM, distinct du code de sortie 1 d'une
  panique logique).

* **AOT (Niveau 1).** La CLI transmet la politique résolue à la passe
  d'abaissement LLVM, qui **inscrit les autorisations directement dans
  le binaire généré à la compilation**. Chaque opcode
  `PermissionAssert` dans le bytecode est abaissé vers l'une des
  quatre formes — choisie par site d'appel à la compilation, et non à
  l'exécution :

  | État de la politique pour cette portée | IR émis |
  |-------------------------------------------|--------------------------------------------------|
  | Autorisée inconditionnellement (joker / toujours autorisée) | **Aucun code** (l'assertion est entièrement élidée ; LLVM ne voit aucun surcoût) |
  | Entièrement refusée (aucune autorisation d'aucune sorte) | `puts("permission denied …") + _exit(143) + unreachable` inconditionnel (LLVM supprime le corps de l'intrinsèque contrôlé par élimination de code mort) |
  | Cibles spécifiques listées | `switch i64 %target_id { T1 => ok, T2 => ok, default => panic }` (LLVM compile le `switch` en séquences compactes de branchements sur égalité) |
  | Aucune politique de mode script installée (chemin d'application fiable) | **Aucun code** (chaque point de contrôle est élidé ; correspond au comportement permissif par défaut de l'interpréteur) |

  La branche de refus est émise à chaque site d'assertion de
  permission, permettant à LLVM de fusionner les branches
  équivalentes. Cela ne fournit pas d'isolation au niveau du système
  d'exploitation et ne protège pas les opérations dépourvues
  d'assertion de permission.

* **Scellé à la compilation.** La clé de cache AOT inclut le mode de
  permission et les autorisations, de sorte qu'un binaire mis en cache
  pour une politique n'est jamais réutilisé pour une autre. Le fichier
  `.bin` compilé d'un script reflète toujours la politique active lors
  de sa compilation.

### Limites de l'application {#enforcement-limits}

La CLI mappe actuellement les autorisations de lecture et d'écriture
sur le système de fichiers vers une unique portée d'exécution.
Certaines frontières FFI transportent une cible fictive plutôt qu'un
chemin ou un hôte, de sorte que les autorisations ciblées à grain fin
ne sont pas uniformément applicables. Les symboles FFI non classifiés
contournent la table de frontières actuelle. La mémoire et la
cryptographie restent autorisées indépendamment des autorisations
déclarées.

Les exécutions intégrées via `Engine`, `Session` compilée et `World`
imbriqué suivent également des chemins d'héritage de capacités
différents. Ne considérez pas une politique CLI ni `Engine.sandboxed()`
comme un confinement complet de code tiers. Les frontières
d'implémentation pertinentes sont
[`file.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/commands/file.rs),
[`ffi_extended.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/dispatch_table/handlers/ffi_extended.rs)
et [`script_engine.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/script_engine.rs).

### Contrat de format binaire {#wire-format-contract}

L'interpréteur et la passe d'abaissement AOT s'accordent sur un
mappage stable de **balises de portée** pour l'opcode
`PermissionAssert` encodé dans le format binaire (un seul octet,
immédiat après l'opcode) :

| Octet | Portée |
|------|---------------|
| 0 | Syscall |
| 1 | FileSystem |
| 2 | Network |
| 3 | Process |
| 4 | Memory |
| 5 | Cryptography |
| 6 | Time |

Les octets inconnus se rabattent sur **Syscall** — la portée la plus
restrictive — afin qu'un site d'appel mal formé ou étiqueté pour une
version future penche vers un filtrage plus strict, jamais plus
permissif.

### Diagnostics {#diagnostics}

Un appel refusé produit une erreur typée. L'interpréteur affiche :

```text
permission denied: Network(0xDEADBEEF)
```

Le binaire AOT, s'il est compilé avec le prologue de panique
standard, affiche :

```text
permission denied: script lacks `network` grant for this operation
```

et se termine avec le code 143. Les outils (exécuteurs de tests,
tableaux de bord d'astreinte) peuvent distinguer les violations de
capacités des paniques logiques par le code de sortie : 143 =
capacité, 1 = logique.

---

## Le contrat {#the-contract}

Les invariants sur lesquels vous pouvez compter :

1. **Le shebang `#!` à l'octet 0 est le seul signal de script.**
   Pas l'extension `.vr`, pas une convention de répertoire. Soit les
   deux premiers octets sont `#!` (ou un BOM `EF BB BF` suivi de `#!`),
   soit le fichier est un source ordinaire de bibliothèque ou de
   binaire.

2. **Les rôles ne se chevauchent pas.** Une application a `fn main()`
   et pas de shebang ; un script a un shebang et pas de `fn main()`.
   Une fonction `fn main` déclarée dans un source marqué comme script
   est une fonction ordinaire — elle n'est pas le point d'entrée du
   programme. Pour promouvoir un script en application, supprimez le
   shebang et ajoutez `fn main()` ; pour rétrograder une application en
   script, faites l'inverse.

3. **Les sources de bibliothèque pure ne sont pas affectés.** Un
   fichier `.vr` sans shebang et sans instructions au niveau supérieur
   se compile exactement comme il l'a toujours fait, sans enveloppe
   supplémentaire ni surcoût à l'exécution.

4. **L'absence de point d'entrée est une erreur.** Un fichier `.vr`
   sans shebang ET sans `fn main()` produit un diagnostic clair
   « No entry point found » qui liste les deux chemins de correction
   (ajouter un shebang ou définir `fn main()`).

5. **Les codes de sortie de l'interpréteur et de l'AOT concordent.**
   Que vous exécutiez le script via l'interpréteur ou que vous le
   compiliez à l'avance (`verum run --aot script.vr`), le code de
   sortie du processus est identique : la valeur entière terminale ou
   la valeur de retour de `fn main` parvient au système
   d'exploitation de la même manière dans les deux niveaux.
