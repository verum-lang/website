---
sidebar_position: 33
title: script
description: "Scriptage embarqué — un programme hôte Verum compile et exécute des scripts Verum à l’exécution, dans le même processus, sur le même interpréteur VBC, avec sérialisation typée des valeurs, rappels hôtes, sessions compilées une fois et mondes partagés."
status: partial
status_detail: "Les tests de conformité de l’interpréteur dans core-tests/script/engine couvrent Engine.{eval, call, load, stdout, last_error_kind}, Session.call, World.eval et la classification ErrorKind, ainsi que les tests de régression pour les rappels hôtes capturés et génériques, l’identité de l’hôte et la durée de vie du handle Engine ; le bac à sable complet et la parité AOT native restent suivis séparément."
locale: "fr"
canonicalId: "stdlib/script"
canonicalSha256: "26d5c33f1d8fabd0"
slug: "/fr/docs/stdlib/script"
---

# `core.script` — Verum en tant que son propre langage de script {#core-script-verum-as-its-own-scripting-language}

**Couche :** Anneau 4 (`language-services`) · **Import :** `mount core.script.{Engine, Session, World, ScriptValue, ScriptResult, ErrorKind};`

`core.script` permet à un programme hôte Verum de compiler et d’exécuter dynamiquement des scripts Verum à l’exécution, dans le même processus, sur le même interpréteur VBC que celui sur lequel s’exécute l’hôte — sans machine virtuelle secondaire. Les scalaires (`Nil`, `Bool`, `Int`, `Float`), `Text`, `List` et `Map` sont sérialisés récursivement à une profondeur d’imbrication arbitraire de part et d’autre de la frontière hôte/script.

Choisissez `core.script` lorsque vous embarquez des greffons fournis par l’utilisateur, des moteurs de règles ou des scripts de jeu/workflow dans un processus hôte Verum. Pour des scripts `.vr` autonomes en ligne de commande exécutés directement depuis le shell, voir [Mode script](/fr/docs/getting-started/script-mode) et [`core.shell.script`](/fr/docs/stdlib/shell#script).

## Choisir une API de script {#choosing-a-scripting-api}

| Besoin | Utiliser | Surface principale |
| --- | --- | --- |
| Évaluation dynamique ponctuelle avec globales et rappels hôtes | `Engine.new()` | `eval`, `call`, `call_args`, `set_*`, `register`, `stdout` |
| Évaluation bornée en ressources avec plafonds mémoire, carburant et horloge murale | `Engine.sandboxed(...)` | `Engine.sandboxed(mem, fuel, ms)`, `last_error_kind`, `ErrorKind` |
| Compiler une fois (mono- ou multi-module) et invoquer de manière répétée sur un même tas partagé | `Session` | `Engine.load`, `Engine.link`, `Engine.link2`, `Session.call` |
| REPL ou carnet à état conservant globales et tas partagés d’une exécution de script entier à l’autre | `World` | `World.new`, `World.eval`, `script_set_*`, `script_global_*` |
| Scripts `.vr` CLI autonomes exécutés directement depuis le shell (sans intégration hôte) | [Mode script](/fr/docs/getting-started/script-mode), [`core.shell.script`](/fr/docs/stdlib/shell#script) | Exécuteur shebang/en-tête, `args`, `arg`, `bootstrap`, `script_main` |

## Prise en main rapide {#quick-start}

```verum
mount core.script.{Engine, ScriptValue, ScriptResult};

fn main() {
    let engine = Engine.new();
    match engine.eval("fn main() -> Int { 7 * 6 }") {
        ScriptResult.Ok(ScriptValue.Int(value)) => assert_eq(value, 42),
        ScriptResult.Err(msg) => panic(f"script failed: {msg}"),
        _ => panic("unexpected script return value"),
    }
}
```

## Surface d’API publique (`core.script.engine`) {#public-api-surface-core-script-engine}

`core.script` réexporte six types principaux depuis `core.script.engine` :

| Type | Rôle |
| --- | --- |
| `Engine` | Surface hôte `affine` de compilation et d’exécution (`new`, `sandboxed`, `set_*`, `register`, `eval`, `call`, `call_args`, `load`, `link`, `link2`, `stdout`, `last_error`, `last_error_kind` ; libérée lors du `Drop`) |
| `Session` | Handle `affine` compilé une fois sur un ou plusieurs scripts liés partageant un unique tas (`call(fn_name)` ; libéré lors du `Drop`) |
| `World` | Environnement d’évaluation persistant `affine` dont la table partagée et le tas persistent d’une évaluation de script entier à l’autre (`new`, `eval(source)` ; libéré lors du `Drop`) |
| `ScriptValue` | Valeur marshalisée à la frontière : `Nil`, `Bool(Bool)`, `Int(Int)`, `Float(Float)`, `Text(Text)`, `List(List<ScriptValue>)`, `Map(List<(ScriptValue, ScriptValue)>)`, `Unknown` |
| `ScriptResult` | Issue d’une évaluation : `Ok(ScriptValue)` ou `Err(Text)` |
| `ErrorKind` | Catégorie d’échec renvoyée par `Engine.last_error_kind()` : `NoError` (0), `Compile` (1), `Runtime` (2), `NotFound` (3), `Unavailable` (4), `Internal` (5) |

### `Engine` vs `Session` vs `World` {#engine-vs-session-vs-world}

| Handle | Modèle de compilation | Durée de vie de l’état et du tas | Globales / rappels hôtes | Idéal pour |
|---|---|---|---|---|
| `Engine` | Compile à chaque `eval` / `call` / `call_args` | Nouveau tas par appel ; limites définies via `Engine.sandboxed(...)` | Prend en charge les globales `set_*` et les rappels `register` | Évaluation ponctuelle de règles, extraits non fiables et création de handles `Session` |
| `Session` | Compilé une fois via `Engine.load` / `link` / `link2`, invoqué de nombreuses fois avec `call(fn_name)` | Tas partagé entre toutes les invocations `call` de la session | Hérite des globales et rappels du moteur au moment de la création | Greffons en boucle chaude, scripts multi-modules et invocations répétées de rappels |
| `World` | Compile dynamiquement chaque `eval(source)` dans un monde existant | Tas persistant et table partagée conservés d’une évaluation de script entier à l’autre | État d’évaluation persistant autonome | REPL interactifs, carnets à état et espaces de travail de script incrémentaux |

### Méthodes de `Engine`, `Session` et `World` {#engine-session-and-world-methods}

| Récepteur | Méthode | Signature | Comportement |
| --- | --- | --- | --- |
| `Engine` | `new` | `fn() -> Engine` | Crée un moteur avec les limites par défaut (permissives) |
| `Engine` | `sandboxed` | `fn(memory_limit: USize, instruction_limit: UInt64, time_limit_ms: UInt64) -> Engine` | Crée un moteur borné en ressources (`0` laisse une limite individuelle non bornée) |
| `Engine` | `set_int` | `fn(&self, name: Text, value: Int)` | Initialise une globale hôte `Int` lisible via `script_global_int` |
| `Engine` | `set_text` | `fn(&self, name: Text, value: Text)` | Initialise une globale hôte `Text` lisible via `script_global_text` |
| `Engine` | `set_bool` | `fn(&self, name: Text, value: Bool)` | Initialise une globale hôte `Bool` lisible via `script_global_bool` |
| `Engine` | `set_float` | `fn(&self, name: Text, value: Float)` | Initialise une globale hôte `Float` lisible via `script_global_float` |
| `Engine` | `set_list<T>` | `fn(&self, name: Text, value: List<T>)` | Sérialise une globale `List` lisible via `script_global_list` |
| `Engine` | `set_map<K: Hash + Eq, V>` | `fn(&self, name: Text, value: Map<K, V>)` | Sérialise une globale `Map` lisible via `script_global_map` |
| `Engine` | `register` | `fn(&self, name: Text, f: fn(Int) -> Int)` | Enregistre un rappel hôte appelable via `script_host_call_int` |
| `Engine` | `eval` | `fn(&self, source: Text) -> ScriptResult` | Compile et exécute `main` dans `source` |
| `Engine` | `call` | `fn(&self, source: Text, fn_name: Text) -> ScriptResult` | Compile `source` et invoque le point d’entrée nommé `fn_name` |
| `Engine` | `call_args<T>` | `fn(&self, source: Text, fn_name: Text, args: List<T>) -> ScriptResult` | Compile `source` et invoque `fn_name` avec des arguments scalaires positionnels |
| `Engine` | `load` | `fn(&self, source: Text) -> Session` | Compile un script une seule fois en une `Session` réutilisable |
| `Engine` | `link2` | `fn(&self, source_a: Text, source_b: Text) -> Session` | Lie deux scripts dans une unique `Session` à tas partagé |
| `Engine` | `link` | `fn(&self, sources: List<Text>) -> Session` | Lie une liste de scripts dans une unique `Session` à tas partagé |
| `Engine` | `stdout` | `fn(&self) -> Text` | Sortie standard capturée lors du dernier `eval` ou `call` du moteur |
| `Engine` | `last_error` | `fn(&self) -> Text` | Diagnostic de compilation/édition de liens du dernier `link` / `link2` en échec |
| `Engine` | `last_error_kind` | `fn(&self) -> ErrorKind` | Catégorie structurée du dernier échec du moteur |
| `Session` | `call` | `fn(&self, fn_name: Text) -> ScriptResult` | Invoque `fn_name` sans recompiler, en partageant l’état entre appels |
| `World` | `new` | `fn() -> World` | Crée un monde d’évaluation persistant vide |
| `World` | `eval` | `fn(&self, source: Text) -> ScriptResult` | Compile et exécute `main` sur le tas persistant et la table partagée du monde |

## Exemples commentés {#worked-examples}

### Exécution en bac à sable et inspection structurée des erreurs {#sandboxed-execution-and-structured-error-inspection}

```verum
mount core.script.{Engine, ErrorKind, ScriptResult};

fn run_untrusted(source: Text) {
    // Plafonne la mémoire à 4 Mio, le carburant à 50 000 instructions, l'horloge murale à 250 ms.
    let engine = Engine.sandboxed(4 * 1024 * 1024, 50_000, 250);

    match engine.eval(source) {
        ScriptResult.Ok(val) => print(f"ok\n"),
        ScriptResult.Err(msg) => {
            match engine.last_error_kind() {
                ErrorKind.Compile     => print(f"compile error: {msg}\n"),
                ErrorKind.Runtime     => print(f"runtime/limit error: {msg}\n"),
                ErrorKind.NotFound    => print(f"missing entry point: {msg}\n"),
                ErrorKind.Unavailable => print(f"compiler hook unavailable: {msg}\n"),
                ErrorKind.Internal    => print(f"internal error: {msg}\n"),
                ErrorKind.NoError     => {},
            }
        }
    }
}
```

### Transmission de globales hôtes typées et capture de `stdout()` {#passing-typed-host-globals-and-capturing-stdout}

```verum
mount core.script.{Engine, ScriptResult, ScriptValue};

fn evaluate_pricing() {
    let engine = Engine.new();
    engine.set_int("qty", 4);
    engine.set_float("unit_price", 12.5);
    engine.set_bool("member", true);
    engine.set_text("currency", "USD");

    let script = """
        mount core.intrinsics.runtime.scripting.{
            script_global_int, script_global_float,
            script_global_bool, script_global_text,
        };
        fn main() -> Float {
            let qty = script_global_int("qty") as Float;
            let unit = script_global_float("unit_price");
            let discount = if script_global_bool("member") { 0.9 } else { 1.0 };
            let total = qty * unit * discount;
            let cur = script_global_text("currency");
            print(f"computed {total} {cur}");
            total
        }
    """;

    match engine.eval(script) {
        ScriptResult.Ok(ScriptValue.Float(total)) => {
            assert(total > 44.9 && total < 45.1);
            let output: Text = engine.stdout();
            assert(output.contains("USD"));
        }
        _ => panic("pricing script failed"),
    }
}

fn main() {
    evaluate_pricing();
}
```

### Enregistrement de rappels hôtes (`register`) {#registering-host-callbacks-register}

`Engine.register(name, callback)` accepte `fn(Int) -> Int`. Les fermetures enregistrées conservent leur environnement capturé et leurs arguments génériques lexicaux (y compris les fermetures imbriquées) ; l’enregistrement préserve la valeur appelable plutôt que de l’aplatir en un simple identifiant de fonction.

```verum
mount core.script.{Engine, ScriptResult, ScriptValue};

fn run_with_callback() {
    let engine = Engine.new();
    let multiplier = 10;
    engine.register("scale", |x: Int| -> Int { x * multiplier });

    let script = """
        mount core.intrinsics.runtime.scripting.script_host_call_int;
        fn main() -> Int {
            script_host_call_int("scale", 7)
        }
    """;

    match engine.eval(script) {
        ScriptResult.Ok(ScriptValue.Int(n)) => assert_eq(n, 70),
        _ => panic("callback script failed"),
    }
}

fn main() {
    run_with_callback();
}
```

Un rappel est lié à son interpréteur hôte et à son module d’origine. Un hôte étranger, un hôte expiré ou une réinitialisation d’hôte invalide cette autorité, et les échecs de rappel se propagent à travers l’évaluation du script. Les opérations du moteur utilisent des handles vérifiés détenus par l’interpréteur avec un bail d’exécution exclusif : les handles périmés et l’accès réentrant à un moteur actif sont refusés.

### Appel de fonctions nommées (`call` et `call_args`) {#calling-named-functions-call-and-callargs}

```verum
mount core.script.{Engine, ScriptResult, ScriptValue};

fn invoke_named_entries() {
    let engine = Engine.new();
    let source = """
        mount core.intrinsics.runtime.scripting.script_global_int;
        fn add_offset() -> Int { script_global_int("base") + 5 }
        fn add_pair(a: Int, b: Int) -> Int { a + b }
    """;

    // Passage de données via globales hôtes + call().
    engine.set_int("base", 37);
    match engine.call(source, "add_offset") {
        ScriptResult.Ok(ScriptValue.Int(v)) => assert_eq(v, 42),
        _ => panic("call failed"),
    }

    // Passage d'arguments scalaires positionnels via call_args().
    match engine.call_args(source, "add_pair", List.from([19, 23])) {
        ScriptResult.Ok(ScriptValue.Int(v)) => assert_eq(v, 42),
        _ => panic("call_args failed"),
    }
}
```

### Sessions compilées une fois et multi-scripts (`load`, `link`, `link2`) {#compile-once-and-multi-script-sessions-load-link-link2}

`Engine.eval`, `call` et `call_args` compilent le source à chaque appel. Utilisez `load`, `link2` ou `link` pour compiler une seule fois dans une `Session` dont les fonctions partagent un même tas entre les invocations de `Session.call`. Si l’édition de liens échoue, inspectez `engine.last_error()` et `engine.last_error_kind()` pour obtenir le diagnostic de compilation ou de liaison.

```verum
mount core.script.{Engine, ErrorKind, ScriptResult, ScriptValue};

fn run_session() {
    let engine = Engine.new();

    // Script unique compilé une seule fois :
    let single = engine.load("fn ping() -> Int { 1 } fn pong() -> Int { 2 }");
    assert(engine.last_error_kind() is ErrorKind.NoError);
    match single.call("pong") {
        ScriptResult.Ok(ScriptValue.Int(n)) => assert_eq(n, 2),
        _ => panic(f"session call failed: {engine.last_error()}"),
    }

    // Deux scripts liés dans une session partagée :
    let mod_a = "fn base_rate() -> Int { 15 }";
    let mod_b = "fn doubled() -> Int { base_rate() * 2 }";
    let linked = engine.link2(mod_a, mod_b);
    match linked.call("doubled") {
        ScriptResult.Ok(ScriptValue.Int(n)) => assert_eq(n, 30),
        _ => panic(f"link2 failed: {engine.last_error()}"),
    }

    // Liste arbitraire de scripts de greffon :
    let plugins = engine.link(List.from([
        "fn step_one() -> Int { 10 }",
        "fn step_two() -> Int { step_one() + 5 }",
    ]));
    match plugins.call("step_two") {
        ScriptResult.Ok(ScriptValue.Int(n)) => assert_eq(n, 15),
        _ => panic(f"link failed: {engine.last_error()}"),
    }
}
```

### Environnements multi-évaluations persistants (`World.new` et `World.eval`) {#persistent-multi-eval-environments-world-new-and-world-eval}

`World` conserve une table clé/valeur partagée et un tas d’un appel `World.eval` à l’autre. Un script écrit des valeurs via `script_set_int` / `script_set_text` (ou `script_set_bool`, `script_set_float`, `script_set_list`, `script_set_map`), et les scripts suivants les relisent via `script_global_*` :

```verum
mount core.script.{World, ScriptResult, ScriptValue};

fn run_shared_world() {
    let world = World.new();

    let producer = """
        mount core.intrinsics.runtime.scripting.{script_set_int, script_set_text};
        fn main() -> Int {
            script_set_int("counter", 99);
            script_set_text("label", "ready");
            1
        }
    """;

    let consumer = """
        mount core.intrinsics.runtime.scripting.{script_global_int, script_global_text};
        fn main() -> Text {
            let n = script_global_int("counter");
            let tag = script_global_text("label");
            f"{tag}:{n}"
        }
    """;

    let _ = world.eval(producer);
    match world.eval(consumer) {
        ScriptResult.Ok(ScriptValue.Text(s)) => assert_eq(s, "ready:99"),
        _ => panic("world consumer failed"),
    }
}

fn main() {
    run_shared_world();
}
```

## Intrinsèques hôtes côté script (`core.intrinsics.runtime.scripting`) {#script-side-host-intrinsics-core-intrinsics-runtime-scripting}

Les scripts s’exécutant dans un `Engine` ou un `World` communiquent avec l’hôte ou le monde partagé par le biais des intrinsèques côté script déclarés dans `core.intrinsics.runtime.scripting` :

| Intrinsèque | Signature | Comportement |
| --- | --- | --- |
| `script_global_kind` | `fn(name: Text) -> Int` | Étiquette de genre dynamique d’une globale hôte/partagée (`0` Nil/absent, `1` Bool, `2` Int, `3` Float, `4` Text, `5` List, `6` Map, `7` autre) |
| `script_global_int` | `fn(name: Text) -> Int` | Lit une globale `Int` (`0` si absente ou mauvais type) |
| `script_global_text` | `fn(name: Text) -> Text` | Lit une globale `Text` (`""` si absente) |
| `script_global_bool` | `fn(name: Text) -> Bool` | Lit une globale `Bool` (`false` si absente ou mauvais type) |
| `script_global_float` | `fn(name: Text) -> Float` | Lit une globale `Float` (`0.0` si absente ou mauvais type) |
| `script_global_list<T>` | `fn(name: Text) -> List<T>` | Reconstruit une `List<T>` de l’hôte/du monde sur le tas du script |
| `script_global_map<K: Hash + Eq, V>` | `fn(name: Text) -> Map<K, V>` | Reconstruit une `Map<K, V>` de l’hôte/du monde sur le tas du script |
| `script_set_int` | `fn(name: Text, value: Int)` | Écrit un `Int` dans la table globale partagée |
| `script_set_text` | `fn(name: Text, value: Text)` | Écrit un `Text` dans la table globale partagée |
| `script_set_bool` | `fn(name: Text, value: Bool)` | Écrit un `Bool` dans la table globale partagée |
| `script_set_float` | `fn(name: Text, value: Float)` | Écrit un `Float` dans la table globale partagée |
| `script_set_list<T>` | `fn(name: Text, value: List<T>)` | Partage une `List<T>` dans la table globale partagée |
| `script_set_map<K: Hash + Eq, V>` | `fn(name: Text, value: Map<K, V>)` | Partage une `Map<K, V>` dans la table globale partagée |
| `script_host_call_int` | `fn(name: Text, arg: Int) -> Int` | Invoque un rappel `fn(Int) -> Int` enregistré sur l’hôte (`0` si non enregistré) |

## Point d’extension compilateur, comportement natif et limites des valeurs {#compiler-hook-native-behavior-and-value-boundaries}

### Exigence du point d’extension compilateur {#compiler-hook-requirement}

`Engine` compile les chaînes source via le point d’extension du compilateur installé sur l’hôte (présent dans le CLI Verum, le REPL et tout hôte liant `verum_compiler`) et les exécute dans l’interpréteur VBC. Sans ce point d’extension, l’évaluation de source échoue avec `ErrorKind.Unavailable`.

Dans les exécutables natifs allégés utilisant directement la surface bas niveau `core.intrinsics.runtime.scripting`, `script_engine_eval` renvoie un résultat où `script_outcome_is_ok` vaut `false` et `script_engine_last_error_kind` renvoie `4` (`ErrorKind.Unavailable`). Les résultats en échec restent lisibles après la libération du moteur ; libérez chaque résultat avec `script_outcome_free` et chaque moteur avec `script_engine_free`. Passer un handle expiré ou un mauvais genre de handle déclenche une erreur d’exécution.

### Handles affines et portée de validation {#affine-handles-and-validation-scope}

`Engine`, `Session` et `World` sont déclarés `affine` afin que chacun possède de façon unique son handle natif et le libère de manière déterministe lors du `Drop`. Le registre de handles vérifiés couvre actuellement `Engine` ; `Session`, `World` et les handles de résultat bruts conservent des chemins à pointeurs bruts nécessitant une gestion disciplinée des durées de vie.

### Sérialisation des valeurs et limites des capacités {#value-marshaling-and-capability-limits}

- Les rappels hôtes s’exécutent sur l’état de leur interpréteur hôte d’origine, tandis que l’évaluation du script s’exécute dans son propre état d’interpréteur ; les valeurs qui traversent la frontière sont sérialisées plutôt que de partager des pointeurs bruts entre des interpréteurs distincts.
- `Engine.call_args` prend en charge les arguments scalaires autonomes. Passez les valeurs `Text`, `List` et `Map` via `set_text`, `set_list` et `set_map` (et lisez-les côté script avec `script_global_*`).
- L’application des capacités dépend du point d’entrée : le chemin d’exécution des résultats du moteur installe sa politique de capacités (`ScriptCaps`), tandis que les sessions compilées et les mondes imbriqués n’héritent pas uniformément de cette autorité. Réutiliser l’interpréteur n’établit pas à lui seul une isolation en bac à sable pour du code non fiable — voir [limites d’application des scripts](/fr/docs/getting-started/script-mode#enforcement-limits).
- Les tests de régression de l’interpréteur dans [`crates/verum_vbc/tests/script_host_callable.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/tests/script_host_callable.rs) couvrent l’enveloppe `Engine`, les rappels génériques capturés et imbriqués, les contrôles d’identité hôte, les échecs de rappels et les handles périmés. Ils n’établissent ni la conformité complète du module, ni l’isolation des scripts non fiables, ni la parité avec le mode natif.

## Voir aussi {#see-also}

- [Mode script](/fr/docs/getting-started/script-mode) — scripts `.vr` autonomes avec shebangs, en-tête `// /// script` et cache adressé par le contenu.
- [`core.shell.script`](/fr/docs/stdlib/shell#script) — `args`, `arg`, `exit`, `die`, `bootstrap` et `script_main` pour les scripts shell en ligne de commande.
- [`core.cog`](/fr/docs/stdlib/cog) — inspection d’archives `.vbca` et manifestes de cog.
