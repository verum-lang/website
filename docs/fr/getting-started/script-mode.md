---
sidebar_position: 7
title: Mode script
description: Scripts Verum mono-fichier sans code répétitif, avec évaluation en ligne, prélude à la demande, propagation des codes de sortie, permissions granulaires et exécution interprétée ou native AOT.
locale: "fr"
canonicalId: "getting-started/script-mode"
canonicalSha256: "fe391abadaafbd1e"
slug: "/fr/docs/getting-started/script-mode"
---

# Mode script {#script-mode}

Les scripts Verum sont des fichiers `.vr` autonomes contenant des instructions de
premier niveau. Ils exploitent pleinement le système de types, le modèle mémoire
et la bibliothèque standard sans fichier `verum.toml`, sans `fn main()` explicite
et sans déclarations `mount` répétitives.

Cette page présente les capacités du mode script, la manière d’écrire et
d’exécuter des scripts Verum, ainsi que le contrat garanti par l’analyseur, la
CLI et le moteur d’exécution.

---

## Démarrage rapide {#quick-start}

Enregistrez ce fichier autonome sous le nom `squares.vr` et exécutez-le
directement avec `verum run squares.vr` — aucun manifeste `Verum.toml` n’est
requis :

```verum
fn sum_squares(nums: &List<Int>) -> Int {
    let mut total = 0;
    for n in nums {
        total += n * n;
    }
    total
}

fn main() {
    let values = List.from([1, 2, 3, 4]);
    assert_eq(sum_squares(&values), 30);
    print(f"script-mode ok: sum_squares={sum_squares(&values)}");
}
```

## Forme du code source et moteur d’exécution {#two-execution-roles-three-invocation-modes}

Verum distingue deux **rôles** pour un fichier `.vr` :

- Une **application Verum** déclare `fn main()` sans en-tête de script. Elle
  s’exécute dans l’interpréteur (`verum run file.vr`) ou se compile en binaire
  natif (`verum run --aot file.vr` / `verum build file.vr`).

- Un **script Verum** commence par un shebang `#!` à l’octet 0 (tolérant au BOM
  UTF-8) ou par un bloc de métadonnées intégré PEP-723 `// /// script`. Les
  instructions de premier niveau s’exécutent dans l’ordre du fichier via un point
  d’entrée synthétisé. Un script avec `#!` peut également déclarer `fn main()`
  sans instructions libres lorsqu’un point d’entrée explicite est souhaité.

Le moteur choisit si l’entrée tourne dans l’interpréteur VBC (Tier 0) ou sous
forme de binaire natif compilé (Tier 1 AOT) :

| Moteur | Forme source | Invocation | Signal |
|---|---|---|---|
| **Interpréteur** | Application | `verum run file.vr [-- args…]` | `fn main()` (sync ou async) |
| **AOT** | Application | `verum run --aot file.vr` / `verum build file.vr` | `fn main()` |
| **Interpréteur** | Script | `verum file.vr [args…]` *ou* `./file.vr` | `#!` à l’octet 0 |
| **Interpréteur** | Script | `verum run [--interp] file.vr [-- args…]` | `#!` ou `// /// script` |
| **AOT** | Script | `verum run --aot file.vr [-- args…]` | `#!` ou `// /// script` |
| **Binaire autonome** | Script | `verum build file.vr` | `#!` ou `// /// script` |
| **En ligne / Stdin** | Script | `verum -e '<code_or_expr>'` / `verum -` | Mode script implicite |
| **Surveillance** | Script | `verum watch file.vr [--aot] [--clear] [-- args…]` | Relance à l’enregistrement |

Un fichier `.vr` dépourvu de shebang ne peut pas être lancé par la forme courte
`verum file.vr` ; la CLI affiche immédiatement la marche à suivre :

```text
$ verum hello.vr
error: `hello.vr` looks like a Verum source file but is missing a `#!` shebang line.

The bare `verum hello.vr` shorthand is reserved for **scripts**, which must
declare a shebang at byte 0 (e.g. `#!/usr/bin/env verum`). Choose one of:

  • Run as a library/binary entry point:  verum run hello.vr
  • Convert to a script:                  add `#!/usr/bin/env verum` as the first line
```

---

## Votre premier script {#your-first-script}

Enregistrez ce fichier sous `hello.vr` et rendez-le exécutable :

```verum
#!/usr/bin/env verum
print("hello from Verum");
```

```bash
chmod +x hello.vr
./hello.vr                  # exécution shebang du système
verum hello.vr              # invocation courte (Tier 0, cache VBC)
verum run --aot hello.vr    # binaire natif (Tier 1, cache AOT avec execve)
verum build hello.vr        # exécutable natif autonome
```

(`-o <FILE>` sur `verum build` est réservé aux sorties terminales avec
`--emit-obj` ou `--emit-asm` ; la construction d’un exécutable natif autonome
écrit vers le chemin de sortie par défaut affiché par `verum build`.)

Le bytecode compilé est mis en cache dans `~/.verum/script-cache/` (compressé
LZ4 avec éviction LRU automatique) et les binaires natifs dans
`~/.verum/script-aot-cache/`. Les deux caches hachent la source, l’identité du
compilateur, les options d’exécution, la politique de permissions, les options
de langage, l’empreinte de la bibliothèque standard et chaque dépendance locale
transitive.

---

## Évaluation en ligne et entrée standard {#inline-eval-and-stdin}

Pour les commandes rapides et les tubes shell, transmettez du code via `-e` /
`--eval` ou via l’entrée standard `-` :

```bash
verum -e '21 * 2'                        # les expressions pures s’affichent : 42
verum -e 'let x = 21; print(x * 2)'      # les scripts multi-instructions s’exécutent tels quels
echo 'print(f"sum={6 * 7}");' | verum -  # lit un script depuis stdin
```

Les appels `-e` et `-` s’exécutent en mémoire sans fichier temporaire ni
pollution du cache disque, avec des numéros de ligne exacts à partir de 1 sous
`<eval>` ou `<stdin>`, même si le répertoire courant contient un `verum.toml`.

---

## Prélude de script à la demande {#script-prelude}

Les scripts ne requièrent aucun `mount` répétitif pour les opérations courantes.
Dès qu’un script référence un identifiant non lié de la liste suivante, le
compilateur injecte uniquement les `mount` sélectifs utilisés, sans surcoût pour
les modules inutilisés et sans polluer `core.prelude` :

- **Processus et environnement** : `args`, `arg`, `args_count`, `env`, `env_var`,
  `var`, `var_opt`, `set_var`, `remove_var`, `exit`, `die`
- **Fichiers et chemins** : `read_file`, `read_to_string`, `write_file`,
  `read_bytes`, `write_bytes`, `File`, `Path`, `PathBuf`, `fs`
- **Données, texte et shell** : `json`, `JsonValue`, `toml`, `Regex`, `sh`,
  `sh_check`, `ShellCommand`, `Escaper`, `glob`, `glob_files`, `glob_dirs`
- **Temps et HTTP** : `Duration`, `Instant`, `Http1Client`

Les déclarations locales, les `mount` explicites et les `let` de premier niveau
l’emportent toujours et masquent proprement le prélude.

```verum
#!/usr/bin/env verum
let path = args()[1];
let raw = read_file(&path)?;
let doc = json.parse(&raw)?;
print(f"loaded {raw.len()} bytes");
```

---

## Instructions de premier niveau, `?` et littéraux `sh#` {#top-level-statements}

En mode script, instructions et déclarations se mêlent librement dans l’ordre :

```verum
#!/usr/bin/env verum

// 1. Liaisons let et propagation d’erreur `?` (Result ou Maybe).
let raw = read_file(&"config.json")?;
let doc = json.parse(&raw)?;

// 2. Littéraux shell avec échappement POSIX automatique de ${expr}.
let user_input = "hello world";
let cmd = sh#"echo ${user_input}";
print(cmd.as_text());

// 3. defer / errdefer et blocs unsafe au premier niveau.
defer print("(cleanup ran)");

// 4. Fonctions utilitaires aux côtés des instructions.
fn shout(s: Text) -> Text {
    s.to_uppercase()
}

print(shout("done"));
```

- **`?` au premier niveau** : fonctionne sur `Result<T, E>` et `Maybe<T>` sans
  déclarer de type de retour. En cas de `Err(e)` ou `None`, Tier 0 et Tier 1 AOT
  affichent l’erreur sur `stderr` et quittent avec un code non nul.
- **Détection locale d’`await`** : un script ne devient asynchrone que lorsqu’un
  `await` figure au premier niveau ; un `await` dans un bloc `async { ... }`, une
  fermeture ou une `async fn` ne rend pas le script asynchrone.
- **Littéraux `sh#"..."`** : chaque interpolation `${expr}` est échappée via
  `Escaper.posix` avant de créer `ShellCommand`. N’utilisez `$unsafe{expr}` que
  pour insérer volontairement une syntaxe shell de confiance.

---

## Codes de sortie {#exit-codes}

La valeur finale d’un script contrôle le code de retour de manière identique en
Tier 0 et en Tier 1 AOT :

### Règle 1 — un `Int` final devient le code de sortie {#rule-1-tail-int-becomes-the-exit-code}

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

### Règle 2 — un `Bool` final suit la convention Unix {#rule-2-tail-bool-follows-unix-convention}

`true` renvoie `0` (succès) ; `false` renvoie `1` (échec) :

```verum
#!/usr/bin/env verum
let ok = check_thing();
ok
```

### Règle 3 — toute autre valeur renvoie `0` {#rule-3-anything-else-exits-0}

`Unit` (`()`), `Float`, `Text` et les valeurs structurées quittent avec `0` sauf
panique, échec propagé par `?` ou appel explicite à `exit(code)`.

---

## Métadonnées intégrées (`// /// script`) et `[profile]` {#frontmatter}

Les scripts peuvent embarquer des métadonnées TOML dans des commentaires
`// /// script` … `// ///` juste après le shebang optionnel ou en tête d’un
fichier sans shebang :

```verum
#!/usr/bin/env verum
// /// script
// verum = ">=0.1.0"
// dependencies = [
//   { name = "helpers", path = "./helpers" }
// ]
// permissions = ["fs:read=./data", "env=APP_MODE"]
//
// [profile]
// tier = 1
// opt-level = 2
// verify = "auto"
// ///

let mode = var(&"APP_MODE")?;
print(f"mode={mode}");
```

Champs reconnus :

- `verum` : version minimale requise de la chaîne d’outils Verum (contrainte semver vérifiée avant l’exécution).
- `dependencies` : dépendances cog en forme courte (`"json@1"`) ou sous forme de
  table détaillée (`{ name = "helpers", path = "./helpers", version = "...", git = "..." }`).
  Les dépendances `path` sont automatiquement résolues par `verum lsp` pour le
  survol, la complétion, les diagnostics et la navigation vers les définitions.
- `permissions` : autorisations granulaires appliquées à l’exécution.
- `edition` : chaîne d’édition du langage (à titre informatif).
- `[profile]` : options d’exécution propres au script (`tier = 0 | 1`,
  `opt-level = 0..=3`, `verify = "auto" | "runtime" | "proof" | "thorough" | "certified"`).
  Définir `tier = 1` active automatiquement le mode AOT en cache sans `--aot`.
- `[run]` : paramètres d’exécution par défaut, dont `default-permissions = [...]`,
  fusionnés avec `permissions` et les options CLI `--allow`.

---

## Mode surveillance {#watch-mode}

Utilisez `verum watch` pour relancer automatiquement un script autonome dès que
son fichier ou un module `.vr` voisin est modifié :

```bash
verum watch deploy.vr --clear               # interpréteur Tier 0
verum watch bench.vr --aot -- --iterations 5 # Tier 1 AOT avec arguments
```

---

## Pourquoi des scripts dans un langage vérifié {#why-scripts-in-a-verified-language}

Les scripts Verum bénéficient des mêmes garanties que les applications compilées :

- **Types de raffinement** : `let port: Int { self >= 1024 && self <= 65535 } = …`
  est vérifié avant toute opération d’E/S.
- **Sécurité mémoire** : le modèle CBGR à trois niveaux protège `&T` avec un
  budget `< 15 ns`, tandis que `&checked T` est vérifié statiquement à `0 ns`.
- **Propriétés computationnelles et contextes explicites** : propriétés statiques
  (`Pure`, `IO`, `Async`, `Fallible`, `Mutates`) et contextes `using [...]`
  s’appliquent de façon identique dans les scripts et les binaires.
- **Bibliothèque standard complète** : JSON, TOML, HTTP, SQLite, regex, glob,
  DSL shell et concurrence structurée disponibles nativement.
- **Le même vérificateur formel** : ajoutez `@verify(formal)` à une fonction de
  script pour vérifier ses contrats avec la même chaîne de vérification.

---

## Bac à sable et permissions des scripts {#sandboxing-scripts-with-permissions}

La CLI applique les permissions explicites sur les portes interprétées et
natives. Une source sans `permissions` ni options CLI conserve une exécution
libre. `permissions = []`, `default-permissions = []` ou `--deny-all` instaurent
une politique de refus total avec zéro autorisation.

### Déclaration des permissions {#declaring-grants}

Chaque permission associe un **type** et une liste facultative de **cibles** séparées par des virgules :

| Type | Signification | Cibles acceptées |
|---|---|---|
| `fs:read` | Lecture de fichiers et métadonnées | Oui (`fs:read=./data`) — préfixe normalisé contre `..` |
| `fs:write` | Écriture, création, renommage ou suppression | Oui (`fs:write=./out`) — distinct de `fs:read` |
| `net` | Connexions TCP/UDP/HTTP sortantes et écoute | Oui (`net=api.example.com:443`, `net=*.example.com:443`, `net=:8080`) |
| `env` | Lecture, énumération (`env.vars()`) et modification d’environnement | Oui (`env=PATH,APP_MODE`) |
| `run` | Lancement de sous-processus et commandes shell | Oui (`run=git`, `run=/usr/bin/env`) |
| `ffi` | Frontières FFI et appels système bruts | Oui (nom du symbole) |
| `time` | Modification privilégiée de l’horloge | Non (global uniquement) |
| `random` | Générateur cryptographique hôte | Non (global uniquement) |

Les permissions fichiers séparent strictement lecture et écriture et normalisent
les chemins : `fs:read=./data` autorise la lecture de `./data/file.txt`, bloque
l’écriture dans `./data/file.txt` et empêche les traversées comme
`./data/../secret.txt`. Les permissions d’environnement filtrent `env.vars()` et
contrôlent lectures (`var`, `var_opt`) et mutations (`set_var`, `remove_var`).

### Surcharges CLI {#cli-overrides}

```bash
verum run --allow=fs:read=./logs script.vr    # ajouter un préfixe en lecture seule
verum run --allow=env=APP_MODE script.vr      # autoriser une variable d’environnement
verum run --deny-all script.vr                # tout refuser
verum run --allow-all script.vr               # tout autoriser
verum script.vr                               # utiliser la politique de l’en-tête
```

Les drapeaux `--allow` complètent les permissions de l’en-tête. `--deny-all` et
`--allow-all` s’excluent mutuellement. Le mode et les permissions entrent dans
les clés de cache VBC et AOT afin qu’une exécution restreinte ne réutilise jamais
une entrée non restreinte.

### Application cohérente entre niveaux {#enforcement-same-policy-model-across-tiers}

* **Interpréteur (Tier 0)** : `PermissionRouter` vérifie les politiques par
  empreinte (`PermissionAssert` / syscalls) et les cibles structurées
  (`check_target`) derrière un cache rapide `(scope, target_id)`. Les refus
  fichiers, réseau et shell renvoient une erreur typée `PermissionDenied` ; les
  refus d’environnement ou de syscalls lèvent une panique d’accès refusé.

* **AOT (Tier 1)** : la politique résolue est intégrée au binaire natif lors de
  la compilation. Les contrôles `PermissionAssert` autorisés sans condition sont
  supprimés ; les refus deviennent des arrêts inconditionnels ; les cibles
  spécifiques produisent des tests compacts.

### Limites d’application {#enforcement-limits}

Les permissions de script forment une couche de capacités au niveau du moteur du
langage, et non un conteneur ou une isolation noyau. Les symboles FFI non classés
hors de la table des frontières contournent le filtre FFI, et les domaines
`Memory` et `Cryptography` restent ouverts par défaut. `Engine`, `Session` et
`World` gèrent l’héritage des capacités indépendamment. Pour du code non fiable,
combinez les permissions Verum avec une isolation système (conteneurs, seccomp
ou profils sandbox macOS).

### Contrat de format binaire {#wire-format-contract}

L’interpréteur et le backend natif partagent une table d’octets stable pour
`PermissionAssert` :

| Octet | Domaine |
|---|---|
| 0 | `Syscall` |
| 1 | `FileSystem` |
| 2 | `Network` |
| 3 | `Process` |
| 4 | `Memory` |
| 5 | `Cryptography` |
| 6 | `Time` |
| 7 | `FsRead` |
| 8 | `FsWrite` |
| 9 | `EnvRead` |
| 10 | `EnvWrite` |

Tout octet inconnu (`>= 11`) se replie sur `Syscall` afin de toujours échouer
dans le sens le plus restrictif.

---

## Le contrat {#the-contract}

1. **Signal de script explicite** : un shebang `#!` à l’octet 0 (tolérant au
   BOM), un bloc `// /// script` ou le mode en ligne/stdin (`verum -e` /
   `verum -`) activent l’analyse en mode script.
2. **Séparation nette des applications** : les bibliothèques et applications sans
   en-tête de script restent inchangées et sans surcoût.
3. **Parité entre niveaux** : l’interpréteur (Tier 0) et l’AOT natif (Tier 1)
   s’accordent sur le point d’entrée, les codes de sortie, `?` au premier niveau,
   l’échappement `sh#` et l’invalidation du cache.
