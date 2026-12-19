---
sidebar_position: 5
title: Mode script
description: Scripts Verum en un seul fichier via un shebang, avec instructions de haut niveau, propagation du code de sortie et exécution par interpréteur ou native.
locale: "fr"
canonicalId: "getting-started/script-mode"
canonicalSha256: "bd7ef26b67c5fdb9"
slug: "/fr/docs/getting-started/script-mode"
---

# Mode script {#script-mode}

Les scripts Verum sont des fichiers `.vr` autonomes contenant des instructions
de haut niveau. Ils tirent parti du système de types, du modèle mémoire et de
la bibliothèque standard du langage sans nécessiter de fichier `verum.toml` ni
de fonction `fn main()` explicite.

Cette page constitue la référence faisant autorité sur le fonctionnement du
mode script, la manière d'écrire un script Verum aujourd'hui et le contrat
précis appliqué par l'analyseur syntaxique, la CLI et l'environnement
d'exécution.

---

## Forme du source et moteur d'exécution {#two-execution-roles-three-invocation-modes}

Verum établit une frontière stricte entre deux **rôles** qu'un fichier source
`.vr` peut jouer. Le rôle est déterminé par le contenu du fichier :

- Une **application Verum** déclare `fn main()`. Elle peut être exécutée par
  l'interpréteur ou compilée en binaire natif par compilation AOT — les deux
  voies utilisent le même point d'entrée `main`. Aucun shebang.

- Un **script Verum** commence par un shebang `#!` à l'octet 0 et ne comporte
  **pas de `fn main()`** — les instructions de haut niveau constituent le
  programme. Une fonction `fn main` écrite dans un script est une fonction
  ordinaire, et non le point d'entrée. L'enveloppe synthétisée autour des
  instructions de haut niveau reste toujours le point d'entrée.

La forme du source sélectionne le point d'entrée. Le moteur d'exécution
détermine si ce point d'entrée s'exécute dans l'interpréteur ou dans un
binaire natif :

| Moteur | Forme du source | Invocation | Signal requis dans le source |
|---|---|---|---|
| **Interpréteur** | Application | `verum run file.vr [-- args…]` | `fn main()` (synchrone ou asynchrone) |
| **AOT** | Application | `verum run --aot file.vr` | `fn main()` |
| **Interpréteur** | Script | `verum file.vr [args…]` *ou* `./file.vr` | shebang `#!` à l'octet 0 |
| **Interpréteur** | Script | `verum run --interp file.vr [-- args…]` | shebang `#!` à l'octet 0 |
| **AOT** | Script | `verum run --aot file.vr [-- args…]` | shebang `#!` à l'octet 0 |

La ligne de shebang est **le** signal qui distingue un script d'un fichier
source de bibliothèque ou de binaire. Un fichier `.vr` sans shebang doit être
invoqué via `verum run` ; tenter le raccourci direct sur un tel fichier
affiche un message d'aide précis :

```text
$ verum hello.vr
error: `hello.vr` looks like a Verum source file but is missing a `#!` shebang line.

The bare `verum hello.vr` shorthand is reserved for **scripts**, which must
declare a shebang at byte 0 (e.g. `#!/usr/bin/env verum`). Choose one of:

  • Run as a library/binary entry point:  verum run hello.vr
  • Convert to a script:                  add `#!/usr/bin/env verum` as the first line
```

Cet avertissement se déclenche avant toute répartition vers les sous-commandes,
de sorte qu'une invocation erronée obtient immédiatement un correctif en une
ligne au lieu d'une erreur déroutante de type « unknown subcommand ».

---

## Votre premier script {#your-first-script}

Enregistrez ce code dans `hello.vr` et rendez-le exécutable :

```verum
#!/usr/bin/env verum
print("hello from Verum");
```

```bash
chmod +x hello.vr
./hello.vr            # via l'exécution shebang du système d'exploitation
verum hello.vr        # invocation directe
verum run hello.vr    # forme explicite, fonctionne également
```

Les trois formes produisent une sortie identique. L'exécution du shebang au
niveau du noyau sous Unix et le raccourci direct `verum hello.vr` aboutissent
tous deux au même point d'entrée de script dans le compilateur.

### Ce qui se passe en coulisses {#what-happens-behind-the-scenes}

Lorsque le source commence par `#!` (avec tolérance au BOM — les éditeurs qui
insèrent un BOM UTF-8 en tête sont acceptés), le compilateur autorise les
instructions de haut niveau aux côtés des déclarations habituelles et les
enveloppe dans une fonction d'entrée implicite. Toutes les phases suivantes —
vérification de types, vérification des raffinements, analyse mémoire,
génération de code — traitent le script exactement comme un programme
`fn main()` ordinaire. Le mode script se résume à un signal unique en tête de
fichier ; tout le reste de la chaîne traverse le même compilateur que celui
qui construit vos binaires.

---

## Instructions de haut niveau {#top-level-statements}

En mode script, des instructions qui provoqueraient des erreurs d'analyse
syntaxique au niveau module d'une bibliothèque sont acceptées. Voici l'ensemble
complet :

```verum
#!/usr/bin/env verum

// 1. Liaisons let — variables locales de type Python limitées à l'enveloppe.
let greeting = "hello";
let target = "world";

// 2. Instructions d'expression — appeler n'importe quelle fonction, print, etc.
print(f"{greeting}, {target}!");

// 3. defer / errdefer — nettoyage RAII en fin de script.
defer print("(cleanup ran)");

// 4. Mélangées aux déclarations de haut niveau — déclarée ici, appelée plus bas.
fn shout(s: Text) -> Text {
    return s.to_uppercase();
}

print(shout("done"));
```

L'ordre du source est conservé tel quel : les éléments de déclaration
apparaissent avant l'enveloppe dans l'AST, mais le corps de l'enveloppe
contient les instructions dans l'ordre exact où vous les avez écrites, si
bien qu'un `let x = …` référence la fonction `fn` déclarée au-dessus sans
aucune cérémonie supplémentaire.

Un fichier `.vr` qui n'est pas un script (sans shebang) n'accepte **pas** ces
formes de haut niveau — `let user = "x"` serait analysé comme le raccourci de
constante en mode bibliothèque, et `print(user); defer cleanup()` échouerait
car ce ne sont pas des déclarations. L'exigence stricte du shebang maintient
les deux grammaires non ambiguës afin qu'un même fichier ne bascule jamais
silencieusement d'un mode à l'autre.

---

## Codes de sortie {#exit-codes}

Le bénéfice unique de la rencontre entre le mode script et le système de types
de Verum est que **la valeur d'un script est son code de sortie**. Trois
règles couvrent tous les cas :

### Règle 1 — l'expression finale devient le code de sortie {#rule-1-tail-expression-becomes-the-exit-code}

Si la dernière instruction de haut niveau est une expression *sans* point-virgule
final, l'analyseur syntaxique la place en position finale de l'enveloppe et
renvoie sa valeur. Une valeur `Int` constitue le statut de sortie du
processus :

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

Il s'agit de la sémantique standard des blocs-expressions de Verum — la même
règle qui fait que `fn f() -> Int { print("x"); 7 }` renvoie 7 — appliquée à
l'enveloppe implicite du script. Pas de nouvelle syntaxe, pas de contorsions
avec `return`, aucune heuristique spéciale pour une « dernière valeur ».

### Règle 2 — `Bool` suit la convention Unix {#rule-2-bool-follows-unix-convention}

Une valeur finale de type `Bool` correspond à la convention des codes de
sortie Unix : `true` → 0 (succès), `false` → 1 (échec) :

```verum
#!/usr/bin/env verum
let ok = check_thing();
ok    // sortie 0 si check_thing() a renvoyé true, 1 sinon
```

### Règle 3 — tout autre type vaut succès {#rule-3-anything-else-is-success}

`Unit` (`()`), `Nil`, `Float`, `Text`, objets, pointeurs — aucun n'a de
sémantique de code de sortie. Le script se termine avec 0 à moins qu'une
panique ne survienne ou qu'un `Int` non nul ou `false` ne soit renvoyé. Ainsi,
un script qui se contente d'afficher du texte se termine avec succès :

```verum
#!/usr/bin/env verum
print("done");        // sortie 0
```

### Parité entre niveaux avec `fn main()` {#tier-parity-with-fn-main}

La même propagation s'applique lorsqu'une fonction explicite `fn main() -> Int`
s'exécute sous l'interpréteur — sa valeur de retour devient le code de
sortie, à l'identique de ce que produit la compilation AOT (où le runtime C
passe la valeur de retour de `main` comme argument à `_exit`). Ainsi :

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

Les voies interpréteur et AOT produisent des codes de sortie identiques —
toute divergence entre le Niveau 0 et le Niveau 1 constitue une violation
stricte du contrat.

---

## Arguments {#arguments}

Un script lit les arguments de la ligne de commande via la bibliothèque
standard — `core.base.env.args()` les renvoie sous forme de `List<Text>` avec
le nom du programme à l'index 0 :

```verum
#!/usr/bin/env verum
mount core.base.env;

let args = env.args();
if args.len() < 2 {
    print("usage: greet.vr <name>");
    2
} else {
    print(f"hello, {args[1]}!");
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

Un script ne doit pas déclarer `fn main`. Si vous ressentez le besoin d'écrire
`fn main`, votre fichier n'est pas un script — c'est une application ; retirez
le shebang et exécutez-le avec `verum run file.vr`.

---

## Pourquoi écrire des scripts dans un langage vérifié {#why-scripts-in-a-verified-language}

La plupart des langages de « script » sont dynamiques pour une raison
précise : ils privilégient la vitesse d'itération au détriment de la
correction. Le pari de Verum est que ces deux objectifs ne sont pas réellement
en tension lorsque l'inférence de types est suffisante, que la latence de
démarrage à froid est suffisamment faible et que le compilateur est
suffisamment incrémental.

Concrètement, un script Verum bénéficie de :

- **Types de raffinement.** `let port: Int { self >= 1024 && self <= 65535 } = …`
  est vérifié au chargement du script. Un littéral erroné échoue avant même
  que le processus n'effectue la moindre opération d'E/S.
- **Sûreté mémoire.** CBGR à trois niveaux (**références générationnelles à
  capacités**). Par défaut, `&T` dispose d'un budget cible de vérification
  `< 15 ns` par déréférencement ; `&checked T` est prouvé sûr à la
  compilation avec un surcoût de `0 ns`. Un script remplaçant du shell obtient
  le même modèle de sûreté mémoire en `O(1)` qu'un service de longue durée.
- **Propriétés computationnelles et contextes explicites.** Le compilateur
  infère les propriétés computationnelles (`Pure`, `IO`, `Async`, `Fallible`,
  `Mutates`) à la compilation, tandis que les dépendances d'exécution
  traversent des frontières de contexte explicites `using [...]`. Un script qui
  enfreint une contrainte de pureté ou franchit une frontière de contexte non
  déclarée échoue à la compilation, et non trois minutes après un déploiement.
- **Toute la bibliothèque standard.** Clients HTTP, SQLite, JSON, pépinières
  de concurrence — les primitives qui rendent un binaire digne d'être livré
  sont aussi celles qui rendent un script de 30 lignes digne d'être conservé.
- **Le même solveur SMT.** Ajoutez `@verify(formal)` à une fonction dans un
  script, et le même acheminement SMT qui audite une bibliothèque de
  protocoles vérifie les contrats du script.

Le coût du mode script pour les utilisateurs qui ne l'emploient pas est
**nul**. Un fichier `.vr` sans shebang se compile exactement comme il l'aurait
fait avant l'existence du mode script, et un source en mode script ne
contenant que des déclarations ne génère aucune enveloppe.

---

## Confinement des scripts par permissions {#sandboxing-scripts-with-permissions}

La CLI accepte des octrois de permissions explicites et les applique aux
portes de permissions prises en charge à l'exécution et en natif. Il s'agit
d'un mécanisme d'application partielle, et non d'une isolation complète pour
du code non fiable. Un source sans déclaration de permissions ni indicateur
d'exécution conserve l'ancien mode sans restriction. Les directives explicites
`permissions = []`, `default-permissions = []` ou `--deny-all` installent
une politique sans aucun octroi ; une politique vide ne sélectionne jamais
l'exécution sans restriction.

### Déclarer des octrois {#declaring-grants}

Les permissions résident dans le frontmatter du script, le bloc de
métadonnées en ligne délimité par des lignes `// /// script`. Le frontmatter
se place immédiatement après le shebang :

```verum
#!/usr/bin/env verum
// /// script
// permissions = []
// ///
print("sandboxed script");
0
```

Chaque octroi possède une **catégorie** (*kind*) et une **cible** (*target*)
optionnelle :

| Catégorie    | Signification                                   | Ciblage possible         |
|--------------|-------------------------------------------------|--------------------------|
| `fs:read`    | Lire des fichiers                               | Oui (`fs:read=./data`)   |
| `fs:write`   | Écrire/créer/supprimer des fichiers             | Oui                      |
| `net`        | TCP/UDP/HTTP sortant + écoute                   | Oui (`net=host:port`)    |
| `run`        | Lancer des sous-processus, signaux, code non nul | Oui (chemin du programme)|
| `ffi`        | FFI brut / assembleur en ligne                  | Oui (nom du symbole)     |
| `time`       | Lecture de l'horloge murale / monotone          | Non                      |
| `random`     | Amorçage du CSPRNG hôte                         | Non                      |
| `env`        | Lecture/écriture de l'environnement du processus| Non                      |

Une catégorie seule octroie le **joker** pour cette portée :
`permissions = ["net"]` autorise toute combinaison hôte:port, tandis que
`permissions = ["net=internal.svc:5432"]` déclare la cible indiquée.
L'application effective sur la cible dépend de la présence de cette identité
de cible au niveau de la porte ; consultez les limites ci-dessous. Plusieurs
cibles dans une même déclaration se combinent de manière additive
(`["net=a:80", "net=b:80"]` autorise les deux).

### Surcharges en CLI {#cli-overrides}

Vous pouvez également sélectionner les permissions depuis la ligne de
commande :

```bash
$ verum run --allow=fs:read=./logs script.vr  # ajoute un octroi sur le système de fichiers
$ verum run --deny-all script.vr            # refuse tous les octrois
$ verum run --allow-all script.vr           # octroie toutes les portées
$ verum script.vr                          # utilise la politique du frontmatter
```

Les indicateurs de la CLI **complètent** les octrois du frontmatter : un
frontmatter déclarant `["net"]` associé à `--allow=fs:read=./tmp` aboutit aux
deux permissions. `--deny-all` représente l'ensemble vide ; `--allow-all`
représente l'ensemble universel. Ces deux indicateurs sont mutuellement
exclusifs et priment sur les octrois `--allow` individuels. Chacun de ces deux
indicateurs installe une politique de permissions même si le source ne possède
pas de frontmatter, y compris pour des fichiers `.vr` ordinaires.

Utilisez `verum run` pour passer des options au lanceur. L'invocation directe
`verum script.vr ...` transmet les arguments suivant le fichier au script, y
compris les arguments qui ressemblent à des indicateurs de permissions.

Le mode de permissions et les octrois du lanceur contribuent aux identités de
cache VBC et AOT aux côtés du source, du compilateur et des autres indicateurs
d'exécution. Une requête restreinte ne peut pas réutiliser un binaire mis en
cache lors d'une exécution sans restriction.

### Application : même porte sur les deux niveaux {#enforcement-same-gate-both-tiers}

Les deux constructeurs de politique utilisent les mêmes octrois CLI résolus
et le même mappage de portées. Cela aligne les décisions aux portes
correspondantes ; cela n'établit pas que chaque opération dans les deux
niveaux d'exécution atteigne une porte. Voici le mécanisme :

* **Interpréteur (Niveau 0).** Un `PermissionRouter` d'exécution réside dans
  la boucle de répartition. Chaque appel FFI contrôlé (`open`, `connect`,
  `socket`, `_exit`, `mmap`, …) et chaque porte d'appel système brut interroge
  le routeur. Un appel refusé déclenche une panique avec
  `permission denied: <scope>(<target>)` et quitte avec le code 143 (de type
  SIGTERM, distinct du code de sortie 1 d'une panique logique).

* **AOT (Niveau 1).** La CLI transmet la politique résolue à l'abaisseur LLVM,
  qui **intègre directement les octrois dans le binaire généré à la
  compilation**. Chaque opcode `PermissionAssert` du bytecode s'abaisse vers
  l'une des quatre formes suivantes — choisie par site d'appel à la
  compilation, et non à l'exécution :

  | État de la politique pour cette portée | IR émis |
  |---|---|
  | Autorisée sans condition (joker / toujours autoriser) | **Aucun code** (l'assertion est entièrement élidée ; LLVM ne voit aucun surcoût) |
  | Entièrement refusée (aucun octroi d'aucune sorte) | `puts("permission denied …") + _exit(143) + unreachable` inconditionnel (LLVM supprime le corps de l'intrinsèque protégé par élimination de code mort) |
  | Cibles spécifiques listées | `switch i64 %target_id { T1 => ok, T2 => ok, default => panic }` (LLVM compile le switch en séquences compactes de branchements sur égalité) |
  | Aucune politique en mode script installée (voie applicative de confiance) | **Aucun code** (chaque porte est élidée ; correspond au comportement par défaut tout-autoriser de l'interpréteur) |

  La branche de refus est émise à chaque site d'assertion de permission, ce
  qui permet à LLVM de fusionner les branches équivalentes. Cela n'offre pas
  d'isolation au niveau du système d'exploitation et ne protège pas les
  opérations dépourvues d'assertion de permission.

* **Scellée à la construction.** La clé de cache AOT inclut le mode de
  permissions et les octrois, de sorte qu'un binaire mis en cache pour une
  politique n'est jamais réutilisé pour une autre. Le `.bin` compilé d'un
  script reflète toujours la politique qui était active lors de sa
  construction.

### Limites de l'application {#enforcement-limits}

La CLI mappe actuellement les octrois de lecture et d'écriture sur le système
de fichiers vers une seule portée d'exécution. Certaines frontières FFI
transportent une cible générique de substitution plutôt qu'un chemin ou un
hôte, de sorte que les octrois par cible fine ne sont pas uniformément
applicables. Les symboles FFI non classifiés contournent la table de
frontières actuelle. La mémoire et la cryptographie restent autorisées
indépendamment des octrois déclarés.

L'exécution via `Engine` embarqué, `Session` compilée et `World` imbriqué
possède également des chemins d'héritage de capacités différents. Ne considérez
pas une politique CLI ou `Engine.sandboxed()` comme un confinement complet de
code tiers. Les frontières d'implémentation concernées sont
[`file.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/commands/file.rs),
[`ffi_extended.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/dispatch_table/handlers/ffi_extended.rs)
et [`script_engine.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/script_engine.rs).

### Contrat de format filaire {#wire-format-contract}

L'interpréteur et l'abaisseur LLVM AOT s'accordent sur un mappage stable
d'**étiquettes de portée** pour l'opcode `PermissionAssert` encodé sur le fil
(un seul octet, immédiatement après l'opcode) :

| Octet | Portée       |
|-------|--------------|
| 0     | Syscall      |
| 1     | FileSystem   |
| 2     | Network      |
| 3     | Process      |
| 4     | Memory       |
| 5     | Cryptography |
| 6     | Time         |

Les octets inconnus se replient sur **Syscall** — la portée la plus
restrictive — afin qu'un site d'appel mal formé ou muni d'une future étiquette
pèche par excès de restriction, jamais par laxisme.

### Diagnostics {#diagnostics}

Un appel refusé produit une erreur typée. L'interpréteur affiche :

```text
permission denied: Network(0xDEADBEEF)
```

Le binaire AOT, s'il est compilé avec le prologue de panique standard,
affiche :

```text
permission denied: script lacks `network` grant for this operation
```

et se termine avec le code 143. Les outils (exécuteurs de tests, tableaux de
bord d'astreinte) peuvent distinguer les violations de capacité des paniques
logiques grâce au code de sortie : 143 = capacité, 1 = logique.

---

## Le contrat {#the-contract}

Les invariants sur lesquels vous pouvez compter :

1. **Le shebang `#!` à l'octet 0 est le seul signal de script.**
   Pas l'extension `.vr`, ni une convention d'arborescence de répertoires.
   Soit les deux premiers octets sont `#!` (ou un BOM `EF BB BF` suivi de
   `#!`), soit le fichier est un source ordinaire de bibliothèque ou de
   binaire.

2. **Les rôles ne se chevauchent pas.** Une application possède `fn main()` et
   aucun shebang ; un script possède un shebang et aucune `fn main()`. Une
   fonction `fn main` déclarée dans un source marqué comme script est une
   fonction ordinaire — ce n'est pas le point d'entrée du programme. Pour
   promouvoir un script en application, retirez le shebang et ajoutez
   `fn main()` ; pour rétrograder une application en script, faites l'inverse.

3. **Les sources de bibliothèques pures ne sont pas affectés.** Un fichier
   `.vr` sans shebang et sans instructions de haut niveau se compile
   exactement comme il l'a toujours fait, sans enveloppe supplémentaire ni
   coût à l'exécution.

4. **L'absence de point d'entrée est une erreur.** Un fichier `.vr` sans
   shebang ET sans `fn main()` produit un diagnostic clair « No entry point
   found » qui énumère les deux voies de résolution (ajouter un shebang ou
   définir `fn main()`).

5. **Les codes de sortie de l'interpréteur et de l'AOT correspondent.** Que
   vous exécutiez le script via l'interpréteur ou que vous le compiliez en
   amont (`verum run --aot script.vr`), le code de sortie du processus est
   identique : la valeur de l'expression `Int` finale ou du retour de
   `fn main` parvient au système d'exploitation de manière identique à travers
   les deux niveaux.
