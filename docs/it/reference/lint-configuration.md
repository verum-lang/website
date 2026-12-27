---
sidebar_position: 11
title: Configurazione di lint
description: "Documentazione Verum: Configurazione di lint."
locale: "it"
canonicalId: "reference/lint-configuration"
canonicalSha256: "4485597efed66d56"
slug: "/it/docs/reference/lint-configuration"
---

# Configurazione di `[lint]` {#lint-configuration}

`verum lint` legge la propria policy dal blocco `[lint]` in `verum.toml`,
oppure — quando preferisci mantenere il manifest pulito — da un file dedicato
`.verum/lint.toml`. Lo schema rispecchia il resto del manifest (`[verify]`,
`[linker]`, `[codegen]`), quindi risulta subito familiare non appena hai
configurato qualsiasi altro aspetto di Verum.

Ciò che lo distingue dai linter che hai già usato è che le regole sono
**consapevoli del linguaggio** in modi preclusi a un generico visitor dell'AST:

- **Consapevole dei raffinamenti** — le regole possono leggere le forme dei
  predicati (`Int{ x > 0 }`) e reagire a vincoli ridondanti o mancanti.
- **Consapevole delle capability** — le regole `[lint.capability_policy]` sono
  configurate per annotazioni esplicite di capability (nota: `@cap(...)` non è
  attualmente registrato nel validatore degli attributi ed emette `W0400`;
  vedi il [registro degli attributi](/it/docs/reference/attribute-registry)).
- **Consapevole dei contesti** — la clausola `using [Database, Logger]` è un
  input di prima classe per le regole.
- **Consapevole dei livelli CBGR** — i riferimenti gestiti `&` (~15 ns) rispetto
  a `&checked` (0 ns) rispetto a `&unsafe` compaiono nella diagnostica, con
  regole di budget che impongono tetti di costo per singolo modulo.

Il riferimento seguente documenta lo schema completo di configurazione di
`verum lint`.

## Avvio rapido {#quick-start}

I valori predefiniti sono sensati — un progetto privo di blocco `[lint]` usa
il preset `recommended`. Per personalizzare:

```toml
# verum.toml
[lint]
extends = "recommended"           # oppure "minimal" | "strict" | "relaxed"

# regola la severità per singola regola
[lint.severity]
todo-in-code        = "off"
deprecated-syntax   = "error"

# parametri specifici per regola
[lint.rules.large-copy]
size-threshold-bytes = 256
exempt-types         = ["UserId", "Hash"]

# override per singolo file
[lint.per_file_overrides]
"tests/**" = { allow = ["unused-result", "todo-in-code"] }
```

Tutto qui. Le sezioni rimanenti mostrano ogni opzione disponibile.

### Esempio eseguibile conforme al lint {#runnable-lint-clean-example}

Salva il seguente file ed esegui `verum lint` insieme a `verum run` per confermare che i tipi raffinati, i parametri presi in prestito e le asserzioni esplicite superino senza errori i preset `recommended` e `strict`:

```verum
/// Clean refined code that passes the `recommended` and `strict` `[lint]` profiles
/// without redundant refinements, unused bindings, or unchecked borrows.
type NonEmptyPort is Int{>= 1 && <= 65535};

fn format_bind(host: &Text, port: NonEmptyPort) -> Text {
    f"{host}:{port}"
}

fn main() {
    let host = "127.0.0.1";
    let endpoint = format_bind(&host, 8080);
    assert_eq(endpoint, "127.0.0.1:8080");
    print(f"lint-clean endpoint: {endpoint}");
}
```

## Sezione principale `[lint]` {#top-level-lint}

```toml
[lint]
extends  = "recommended"          # preset di base (§ Preset)
disabled = []                     # regole da silenziare (sinonimo: severity = "off")
denied   = ["deprecated-syntax"]  # regole forzate alla severità error
allowed  = []                     # regole silenziate (verbo "allow" della classe lint)
warned   = []                     # regole forzate a warn

include  = ["src/**/*.vr", "tests/**/*.vr"]
exclude  = ["target/**", "vendor/**", "**/*.generated.vr"]
```

| Chiave | Tipo | Predefinito | Significato |
|---|---|---|---|
| `extends` | stringa | `"recommended"` | Preset integrato da cui ereditare. Vedi [§ Preset](#presets). |
| `disabled` | lista di stringhe | `[]` | Regole da disabilitare completamente. Stesso effetto di `severity.<rule> = "off"`. |
| `denied` | lista di stringhe | `[]` | Forza la severità a `error`. |
| `warned` | lista di stringhe | `[]` | Forza la severità a `warn`. |
| `allowed` | lista di stringhe | `[]` | Silenzia (sinonimo di `disabled`; convenzione libtest). |
| `include` | lista di glob | `["src/**/*.vr", "tests/**/*.vr", "benches/**/*.vr"]` | File attraversati dal linter. |
| `exclude` | lista di glob | `["target/**", "vendor/**"]` | Sottratti da `include`. |

## Severità per singola regola {#per-rule-severity}

Sostituisci il livello predefinito di una regola senza disabilitarla:

```toml
[lint.severity]
unused-import      = "warn"
deprecated-syntax  = "error"
cbgr-hotspot       = "info"
todo-in-code       = "off"        # equivalente a disabled = ["todo-in-code"]
```

Valori accettati: `error | warn | info | hint | off`.

L'elenco dei nomi delle regole viene validato al caricamento — gli errori di
battitura emergono come
`error: unknown lint rule 'unbounded-cahnnel' — did you mean 'unbounded-channel'?`.

## Configurazione per singola regola {#per-rule-configuration}

Le regole dotate di parametri risiedono sotto `[lint.rules.<rule_name>]`:

```toml
[lint.rules.cbgr-hotspot]
loop-iteration-threshold = 1000
hot-deref-threshold      = 50
exempt-fn-attribute      = "@hot"

[lint.rules.large-copy]
size-threshold-bytes = 256
exempt-types         = ["UserId", "Hash", "Span"]

[lint.rules.max-fn-lines]
soft-limit          = 80
hard-limit          = 200
exempt-fn-attribute = "@long_fn_ok"

[lint.rules.max-cognitive-complexity]
threshold           = 15
exempt-fn-attribute = "@complex_ok"

[lint.rules.todo-in-code]
exempt-tags         = ["TODO(release)"]
require-issue-link  = true              # richiede il formato TODO

[lint.rules.unbounded-channel]
exempt-modules      = ["test.fixtures", "core.runtime.*"]

[lint.rules.shadow-binding]
allow-shadow-of-loop-var = true
allow-mut-shadow         = false

[lint.rules.unused-import]
report-glob-imports      = true         # `mount foo.*` che non corrisponde a nulla

[lint.rules.missing-error-context]
required-fns        = ["?", "Result.context"]

[lint.rules.public-must-have-doc]
require-since-tag    = false
require-example-block = false
```

Ciascuna regola documenta le proprie opzioni sotto `verum lint --explain <rule>`.
Le chiavi sconosciute all'interno della sezione di una regola nota costituiscono
un errore.

## Override per singolo file {#per-file-overrides}

Corrispondenza glob (o sottostringa) rispetto al percorso relativo:

```toml
[lint.per_file_overrides]
"tests/**"          = { allow = ["unused-result", "todo-in-code"] }
"core/intrinsics/*" = { allow = ["deprecated-syntax"], deny = ["unsafe-ref-in-public"] }
"benches/**"        = { allow = ["redundant-clone"] }
```

Ogni override accetta le stesse chiavi del livello principale: `allow`, `deny`,
`warn`, `disable`, `include` (sostituisce il genitore), `exclude`.

## Profili {#profiles}

I profili nominati si selezionano tramite `verum lint --profile <name>` (o la
variabile d'ambiente `VERUM_LINT_PROFILE`). I profili ereditano per impostazione
predefinita e possono sovrascrivere qualsiasi chiave di livello principale:

```toml
[lint.profiles.ci]
extends                  = "strict"
auto_fix                 = "off"
treat_warnings_as_errors = true
output.format            = "sarif"

[lint.profiles.dev]
extends                  = "recommended"
auto_fix                 = "safe-only"

[lint.profiles.legacy]
extends                  = "relaxed"
include                  = ["src/legacy/**/*.vr"]
public_must_have_doc     = false
```

Questo rispecchia `[verify.profiles.<name>]`.

## Architettura / stratificazione {#architecture-layering}

La stratificazione e le liste di divieto trasformano i vincoli di importazione
dei moduli in regole applicate meccanicamente:

```toml
[lint.architecture]
strict_layering = true                 # errore su qualsiasi import vietato
report_metrics  = true                 # mostra suggerimenti su fan-in / fan-out

[lint.architecture.layers]
core    = { allow_imports = ["core"] }
domain  = { allow_imports = ["core", "domain"] }
adapter = { allow_imports = ["core", "domain", "adapter"] }
ui      = { allow_imports = ["core", "domain", "adapter", "ui"] }

[lint.architecture.bans]
# sensibile alla direzione: "X non può importare da Y"
"app.ui"      = ["app.persistence", "app.network"]
"core.crypto" = ["core.testing"]
```

Risoluzione: ogni `mount X.Y.Z` viene confrontato con le regole del livello del
file che importa più eventuali divieti espliciti. Le violazioni emergono come
segnalazioni lint `architecture-violation`.

## Convenzioni di denominazione {#naming-conventions}

```toml
[lint.naming]
fn        = "snake_case"
type      = "PascalCase"
const     = "SCREAMING_SNAKE_CASE"
variant   = "PascalCase"
field     = "snake_case"
module    = "snake_case"
generic   = "PascalCase"

[lint.naming.exempt]
fn   = ["__init", "drop_impl"]
type = ["I32", "F64"]                  # i tipi FFI seguono la convenzione esterna
```

Valori riconosciuti: `snake_case`, `kebab-case`, `PascalCase`, `camelCase`,
`SCREAMING_SNAKE_CASE`, `lowercase`, `UPPERCASE`. I valori non riconosciuti
causano errori di caricamento della configurazione.

## Blocchi di policy esclusivi di Verum {#verum-unique-policy-blocks}

Questi blocchi rappresentano il punto di forza distintivo del linter — nessun
altro linguaggio li possiede perché nessun altro linguaggio espone tipi di
raffinamento, un sistema di contesti, capability e un modello di memoria a
livelli direttamente a livello di tipo.

### `[lint.refinement_policy]` {#lint-refinementpolicy}

```toml
[lint.refinement_policy]
public_api_must_refine_int        = true   # fn pubbliche: Int → Int{ … }
public_api_must_refine_text       = false
require_verify_on_refined_fn      = true   # parametri raffinati implicano @verify
disallow_redundant_refinements    = true   # `Int{ true }` ecc.
disallow_post_hoc_refinement      = false
```

### `[lint.capability_policy]` {#lint-capabilitypolicy}

:::note{title="Stato futuro dell'attributo @cap(...)"}
Le chiavi dello schema `[lint.capability_policy]` seguenti vengono analizzate
in `verum.toml`, ma `@cap(...)` non è ancora registrato nel validatore degli
attributi del compilatore (l'uso di `@cap(...)` emette attualmente `W0400`;
vedi [Riferimento → Registro degli attributi](/it/docs/reference/attribute-registry)).
:::

```toml
[lint.capability_policy]
require_cap_for_unsafe   = true            # `unsafe { … }` ⇒ dichiarazione @cap
require_cap_for_ffi      = true
require_cap_for_io       = false
unauthorised_cap_use     = "error"
allowed_caps             = ["fs.read", "fs.write", "net.outbound"]
```

### `[lint.context_policy]` {#lint-contextpolicy}

```toml
[lint.context_policy]
allow_io_in_pure_modules = false

[lint.context_policy.modules]
"core.*"        = { forbid = ["Database", "Logger", "Clock"] }
"core.math.*"   = { forbid_all = true }
"app.handlers"  = { allow = ["Database", "Logger", "Tracing", "Auth"] }
```

Le chiavi `forbid`, `allow`, `forbid_all` rispecchiano liste esplicite in stile
VPN. La risoluzione segue la precedenza glob delle sezioni del manifest (vince
il percorso più specifico).

### `[lint.cbgr_budgets]` {#lint-cbgrbudgets}

```toml
[lint.cbgr_budgets]
default_check_ns = 15
measurements     = "target/cbgr-profile.json"

[lint.cbgr_budgets.modules]
"app.handlers.*" = { max_check_ns = 30 }
"core.runtime.*" = { max_check_ns = 0 }    # 0 ⇒ richiesto &checked / &unsafe
```

Letto da `cbgr-budget-exceeded`. Quando un file di profilo valido è configurato
tramite `measurements`, il lint confronta il valore `deref_ns_p99` registrato
con il budget; in caso contrario ricorre alla stima statica di 15 ns per
dereferenziazione.

### `[lint.verification_policy]` {#lint-verificationpolicy}

```toml
[lint.verification_policy]
public_must_have_verify       = true       # fn pubblica ⇒ @verify(...) richiesto
default_strategy_for_lint     = "fast"     # modalità usata dal suggerimento automatico
```

## Policy di documentazione {#documentation-policy}

```toml
[lint.documentation]
public_must_have_doc      = true
public_must_have_example  = false          # impegno elevato — opzionale
example_must_compile      = true           # i blocchi /// @example devono superare `verum check`
```

## Policy di stile oltre alla denominazione {#style-policy-beyond-naming}

```toml
[lint.style]
max_line_length             = 100
max_fn_lines                = 80
max_fn_params               = 5
max_match_arms              = 12
max_cognitive_complexity    = 15
trailing_whitespace         = "error"
```

## Policy di severità / output / correzione {#severity-output-fix-policy}

```toml
[lint.policy]
auto_fix                  = "safe-only"    # off | safe-only | all | manual
max_issues_per_file       = 50
treat_warnings_as_errors  = false
sort_issues_by            = "severity"     # severity | path | rule
group_by                  = "rule"         # rule | file | layer
emit_disabled_summary     = true
error_on_unknown_rule     = true           # protezione contro errori di battitura

[lint.output]
format     = "pretty"        # pretty | human | json | sarif | github-actions | tap
colour     = "auto"
file       = ""              # "" = stdout
```

Livelli di `auto_fix`:

- `off` — non applicare mai, limita il comportamento ai suggerimenti
  nell'output.
- `safe-only` (predefinito) — applica le regole per le quali è formalmente
  dimostrato che non alterano la semantica (spazi bianchi, clone ridondanti,
  import glob trasformati in import espliciti).
- `all` — applica ogni regola dotata di un campo `suggestion`. Può
  riformattare per leggibilità; verifica il diff.
- `manual` — emette un diff unificato in `target/lint/fixes.diff` affinché
  l'utente lo applichi manualmente.

## Schemi di output {#output-schemas}

Ogni `--format` produce uno stream stabile e documentato — gli script CI e le
dashboard possono fare affidamento sul fatto che la struttura rimanga invariata
tra le release patch.

### `--format human` — diagnostica con sottolineatura dello span {#format-human-span-underlined-diagnostics}

Il formato che ogni sviluppatore Rust / Python / JS riconosce: codice della
regola tra parentesi quadre, percorso del file con `--> `, la riga sorgente
interessata, una sottolineatura con accenti circonflessi alla colonna a cui
punta il problema e una riga di aiuto quando la regola fornisce un
suggerimento. Per `Box::new(5)`, la diagnostica di allocazione appare alla
colonna 13. Una seconda diagnostica punta al separatore `::` alla colonna 16.

```text
error[deprecated-syntax]: Use 'Heap.new(x)' instead of 'Box::new(x)'
  --> src/main.vr:2:13
     |
 2 |     let x = Box::new(5);
     |             ^^^
   = help: Use 'Heap.new(x)' instead of 'Box::new(x)'
```

La lunghezza della sottolineatura segue il token simile a un identificatore a
partire dalla colonna, con un limite massimo di 80 caratteri in modo che una
riga eccessivamente lunga non riempia mai lo schermo. Il colore ANSI viene
aggiunto attraverso il percorso esistente sensibile a `--color`; impostare
`NO_COLOR=1` produce la stessa diagnostica in monocromatico — utile per i log
CI che rimuovono i codici ANSI.

Questo formato è l'impostazione predefinita consigliata per i lettori umani. Il
formato `pretty` rimane disponibile (ed è il valore predefinito) per
compatibilità con gli script esistenti che ne analizzano l'output.

### `--format json` — JSON delimitato da newline {#format-json-newline-delimited-json}

Un problema per riga. Ogni riga contiene `schema_version` affinché un
consumatore possa verificare di comprendere la struttura prima di analizzare i
campi. L'aggiunta di nuovi campi è retrocompatibile; la ridenominazione o la
rimozione di campi incrementa la versione. La diagnostica di allocazione qui
sotto è espansa per leggibilità.

```json
{
  "event": "lint",
  "schema_version": 1,
  "rule": "deprecated-syntax",
  "level": "error",
  "file": "src/main.vr",
  "line": 2,
  "column": 13,
  "message": "Use 'Heap.new(x)' instead of 'Box::new(x)'",
  "fixable": false,
  "suggestion": "Use 'Heap.new(x)' instead of 'Box::new(x)'"
}
```

| Campo | Tipo | Note |
|---|---|---|
| `event` | stringa | Sempre `"lint"` per le righe diagnostiche |
| `schema_version` | intero | `1` |
| `rule` | stringa | Nome della regola in kebab-case |
| `level` | stringa | `error` \| `warning` \| `info` \| `hint` \| `off` |
| `file` | stringa | Percorso relativo alla directory di invocazione |
| `line` | intero | Indicizzato da 1 |
| `column` | intero | Indicizzato da 1 |
| `message` | stringa | Riepilogo leggibile |
| `fixable` | booleano | `true` quando `--fix` sa come riparare questo problema |
| `suggestion` | stringa | Testo sostitutivo / suggerimento. Presente quando `fixable` è `true`; può apparire anche su problemi non correggibili automaticamente come indicazione manuale |
| `fix.edits` | array | Modifiche strutturate in stile LSP quando è disponibile una correzione automatica. Presente solo su problemi `fixable` che hanno una sostituzione precisa. Ogni elemento: `{start_line, start_column, end_line, end_column, new_text}`, tutto indicizzato da 1. L'aggiunta di questo campo è retrocompatibile — `schema_version` resta 1; i consumatori che non comprendono `fix` lo ignorano |

#### Streaming e ordinamento {#streaming-ordering}

`--format json` viene eseguito in **modalità streaming** quando l'esecuzione
non utilizza né `--baseline` (lettura o `--write-baseline`) né `--fix`. La
diagnostica viene inviata a stdout man mano che si completa la fase per singolo
file di ciascun file, mentre i risultati trasversali ai file vengono emessi al
termine della fase cross-file. Il tempo al primo byte scende dalla «latenza
dell'intero corpus» alla «latenza del singolo file» — utile per i consumatori
IDE / CI che vogliono mostrare i primi problemi mentre i file successivi sono
ancora in fase di analisi.

Conseguenza: **l'ordine non è ordinato per file**. L'ordine di streaming segue
il completamento dei thread worker, che non è deterministico sotto parallelismo
rayon. L'identità stabile rispetto allo schema di una diagnostica è
`(rule, file, line, column)` — i consumatori che necessitano di una lista
ordinata dovrebbero ordinare a posteriori su queste chiavi.

Quando è attivo uno qualsiasi tra `--baseline`, `--write-baseline` o `--fix`,
il runner ripiega sul percorso non-streaming: ogni diagnostica viene raccolta in
buffer, ordinata, filtrata ed emessa come un unico blocco. Lo schema e l'insieme
dei campi sono identici; cambia solo l'ordine.

### `--format sarif` — SARIF 2.1.0 {#format-sarif-sarif-2-1-0}

Un documento JSON per esecuzione, conforme allo schema OASIS SARIF 2.1.0.
Utilizzato da GitHub Code Scanning, Azure DevOps e dalla maggior parte degli
aggregatori di analisi statica. Il vocabolario dei livelli mappa come segue:

| Livello Verum | Livello SARIF |
|---|---|
| error | error |
| warning | warning |
| info, hint | note |
| off | (omesso) |

### `--format tap` — TAP v13 {#format-tap-tap-v13}

`TAP version 13` seguito da un piano `1..N` e da una riga `ok` / `not ok` per
ciascun problema. Errori e avvisi emettono `not ok`; info e suggerimenti
emettono `ok ... # SKIP info` affinché i consumatori TAP rigorosi non
falliscano su problemi non bloccanti. Ogni `not ok` reca un blocco diagnostico
YAML con regola, livello, file, riga e colonna.

### `--format github-actions` {#format-github-actions}

Una riga di annotazione del workflow per ciascun problema:
`::error file=path,line=N,col=M,title=<rule><message>`. I caratteri di nuova
riga nel messaggio sono codificati come `%0A` affinché i messaggi multiriga
sopravvivano al parser di annotazioni orientato alle righe di GitHub.

## Attributi nel sorgente {#in-source-attributes}

Sostituisci la configurazione per un singolo elemento senza toccare `verum.toml`.
I nomi delle regole in kebab-case devono essere racchiusi tra virgolette come
letterali stringa (senza virgolette, `unused-import` viene analizzato come la
sottrazione `unused - import`):

```verum
@allow("unused-import", reason = "needed by derive macro")
mount core.base.protocols.*;

@deny("todo-in-code")
public fn ship_critical() { /* ... */ }

@warn("deprecated-syntax")
fn experiment() { /* ... */ }
```

`reason = "..."` è obbligatorio quando `require_allow_reason = true`
(predefinito nel preset `strict`). La motivazione finisce nell'output
`--format json` affinché i revisori vedano *perché* un lint è stato silenziato.

Ambito dell'attributo:

- su una `fn` → copre lo span sorgente della funzione
- su un `type` → copre lo span sorgente della dichiarazione di tipo
- su un `theorem`, `lemma`, `corollary` o `axiom` → copre lo span sorgente di
  tale dichiarazione
- a livello di modulo (file) → copre ogni riga del file

## Deprecazioni e migrazione delle regole {#rule-deprecations-migration}

Quando una regola viene rinominata (o pianificata per la rimozione), non
scompare immediatamente — ciò comprometterebbe ogni configurazione che vi fa
riferimento. La regola passa invece allo stato *Deprecated*: non emette più
diagnostica propria, ma i riferimenti ad essa (`[lint.severity]`,
`@allow / @deny / @warn`, flag CLI) continuano a funzionare per una release
minore ed emettono un suggerimento che indica il sostituto.

Il ciclo di deprecazione:

1. **Contrassegno come deprecata.** La regola viene spostata nella mappa
   ausiliaria `DEPRECATED_RULES` con `since: "<version>"` e
   `replacement: Some(...)`. `--list-rules` la annota con:
   `[DEPRECATED — use new-name]`.
2. **Periodo di grazia di una release.** Durante questa finestra entrambi i
   nomi funzionano; le soppressioni del vecchio nome continuano ad applicarsi
   alle attivazioni del nuovo.
3. **Rimozione.** La release minore successiva elimina la voce sia dal
   catalogo sia dalla mappa delle regole deprecate. Le configurazioni che fanno
   ancora riferimento al vecchio nome falliscono `--validate-config`.

L'elenco delle regole deprecate è vuoto finché nessuna regola viene rinominata
o ritirata attraverso questo workflow di deprecazione.

## Gruppi di lint {#lint-groups}

`extends` accetta i quattro preset integrati *e* gli handle `verum::<group>`
per famiglie di regole attivabili esplicitamente. Usa un gruppo quando vuoi
attivare un pacchetto nominato di regole senza elencare ciascun nome in
`[lint.severity]`.

```toml
[lint]
extends = "verum::strict"
```

Gruppi disponibili:

| Gruppo | Membri |
|---|---|
| `verum::correctness` | ogni regola di livello error. Il gate minimo indispensabile che intercetta i bug reali. |
| `verum::strict` | ogni regola di sicurezza e verifica, più ogni regola di livello error. Adatto alla CI. |
| `verum::pedantic` | ogni regola di livello hint. Modalità refactoring del codebase. |
| `verum::nursery` | regole sperimentali (`inconsistent-public-doc`, `unused-public`, `mount-cycle-via-stdlib`). Disattivate per impostazione predefinita in tutti gli altri preset. |
| `verum::deprecated` | regole pianificate per la rimozione; vuoto quando nessuna regola è deprecata. |

Esegui `verum lint --list-groups` per stampare ogni gruppo con le rispettive
regole attualmente incluse — il registro è la fonte di verità, quindi questo
comando concorda sempre con quanto il binario applica effettivamente.

## Regole personalizzate {#custom-rules}

Due varianti: regole **regex** (scansione testuale — veloci, approssimative,
utili per intercettare convenzioni testuali come i formati dei TODO) e regole
**AST-pattern** (consapevoli dell'AST, strettamente più precise — attraversano
il modulo analizzato e quindi non possono attivarsi su sottostringhe all'interno
di letterali stringa o commenti). Una regola fornisce esattamente uno tra
`pattern` o `[lint.custom.ast_match]`.

### Regole regex {#regex-rules}

```toml
[[lint.custom]]
name        = "no-todo-without-issue"
pattern     = "\\bTODO(?!\\(#\\d+\\))"
message     = "TODO must reference an issue: TODO"
level       = "error"
paths       = ["src/**"]
exclude     = ["src/legacy/**"]
suggestion  = "TODO(#XXXX)"   # sostituzione per correzione automatica (opzionale)
```

### Regole AST-pattern {#ast-pattern-rules}

```toml
# 1. Corrispondenza su chiamata a metodo: qualsiasi invocazione `.method(...)`.
[[lint.custom]]
name        = "no-unwrap-in-prod"
description = "use `?` or `expect(\"why\")` instead of unwrap()"
severity    = "error"
paths       = ["src/**"]
[lint.custom.ast_match]
kind   = "method_call"
method = "unwrap"

# 2. Corrispondenza su chiamata libera: percorso puntato del chiamato.
[[lint.custom]]
name        = "no-direct-panic"
description = "panics belong behind a refinement-checked precondition"
severity    = "warn"
[lint.custom.ast_match]
kind = "call"
path = "panic"

# 3. Corrispondenza su attributo: qualsiasi elemento con questo @attribute.
[[lint.custom]]
name        = "no-deprecated"
description = "@deprecated items must be removed before release"
severity    = "warn"
[lint.custom.ast_match]
kind = "attribute"
name = "deprecated"

# 4. Corrispondenza su blocco unsafe: qualsiasi blocco `unsafe { ... }`.
[[lint.custom]]
name        = "no-unsafe-blocks-in-app"
description = "unsafe is reserved for the runtime / FFI bridges"
severity    = "error"
paths       = ["src/app/**"]
[lint.custom.ast_match]
kind = "unsafe_block"
```

I quattro valori di `kind` coprono in modo esaustivo le forme AST necessarie
alla maggior parte dei team — chiamate a metodo, chiamate libere, controlli su
attributi e blocchi `unsafe`. Ciascuna regola attraversa il modulo analizzato
tramite `verum_ast.Visitor` ed emette diagnostica sotto il proprio `name`,
così gli stessi `[lint.severity]`, override per singolo file, attributi
`@allow(...)` e filtro `--severity` usati dalle regole integrate si applicano
uniformemente alle regole definite dall'utente.

| Campo | Obbligatorio | Significato |
|---|---|---|
| `name` | sì | nome della regola (kebab-case, senza conflitti con quelle integrate) |
| `pattern` | uno tra pattern / ast_match | regex in stile PCRE |
| `ast_match.kind` | uno tra pattern / ast_match | `method_call \| call \| attribute \| unsafe_block` |
| `ast_match.method` | per `method_call` | il nome del metodo (ad es. `"unwrap"`); vuoto corrisponde a qualsiasi metodo |
| `ast_match.path` | per `call` | percorso puntato del chiamato (ad es. `"core.unsafe.from_raw"`); vuoto corrisponde a qualsiasi chiamata libera |
| `ast_match.name` | per `attribute` | nome dell'attributo senza `@` (ad es. `"deprecated"`) |
| `message` / `description` | sì | testo da visualizzare |
| `level` / `severity` | no | `error \| warn \| info \| hint`; predefinito `warn` |
| `paths` | no | glob di inclusione |
| `exclude` | no | glob di esclusione |
| `suggestion` | no | testo sostitutivo per `--fix` (solo regole regex) |

## Preset {#presets}

Valori integrati di `extends`. Ciascun preset popola la mappa delle severità
dalla tabella sottostante; le voci esplicite in `[lint.severity]` prevalgono
sempre sulle scelte del preset, quindi `extends = "strict"` e
`severity.deprecated-syntax = "warn"` mantengono il comportamento strict ovunque
eccetto che per quella singola regola.

| Preset | Comportamento |
|---|---|
| `minimal` | Solo le regole di livello `Error` restano a livello error; tutto il resto è `Off`. Utile quando si effettua il porting di codice legacy in Verum senza un'ondata di avvisi. |
| `recommended` *(predefinito)* | Ogni regola mantiene il proprio livello integrato. Comportamento standard quando non è impostato alcun preset. |
| `strict` | Ogni errore rimane errore; gli avvisi di **Sicurezza** e **Verifica** vengono *promossi a errori*; tutto il resto mantiene il proprio livello. Adatto alla CI. |
| `relaxed` | Gli errori rimangono errori; gli avvisi → info; le info → hint. Utile come «modalità suggerimento» solo in IDE senza interrompere la build. |

La tabella mostra come i preset influiscono sulle regole comuni. Usa
`verum lint --list-rules` per il catalogo completo.

| Regola | categoria | predefinito | minimal | recommended | strict | relaxed |
|---|---|---|---|---|---|---|
| `missing-context-decl` | safety | error | error | error | error | error |
| `deprecated-syntax` | style | error | error | error | error | error |
| `mutable-capture-in-spawn` | safety | error | error | error | error | error |
| `empty-refinement-bound` | verification | error | error | error | error | error |
| `unchecked-refinement` | verification | warn | off | warn | error | info |
| `unused-import` | style | warn | off | warn | warn | info |
| `missing-error-context` | safety | warn | off | warn | error | info |
| `large-copy` | performance | warn | off | warn | warn | info |
| `unused-result` | safety | warn | off | warn | error | info |
| `missing-cleanup` | safety | warn | off | warn | error | info |
| `unbounded-channel` | performance | warn | off | warn | warn | info |
| `missing-timeout` | safety | warn | off | warn | error | info |
| `redundant-clone` | performance | warn | off | warn | warn | info |
| `empty-match-arm` | style | warn | off | warn | warn | info |
| `todo-in-code` | style | warn | off | warn | warn | info |
| `unsafe-ref-in-public` | safety | warn | off | warn | error | info |
| `cbgr-hotspot` | performance | info | off | info | info | hint |
| `single-variant-match` | style | hint | off | hint | hint | hint |
| `missing-type-annotation` | style | hint | off | hint | hint | hint |
| `redundant-refinement` | verification | hint | off | hint | hint | hint |
| `shadow-binding` | style | info | off | info | info | hint |

Implementazione: vedi `LintPreset.level_for` nel modulo `lint`.

## Catena di precedenza {#precedence-stack}

Quando `verum lint` risolve la severità effettiva per `(rule, file, item)`,
applica le regole in questo ordine — la priorità più alta viene per prima:

1. **Attributi nel sorgente** — `@allow("rule")`, `@deny("rule")`,
   `@warn("rule")` sull'elemento o sul file racchiudente (vince lo span di
   righe corrispondente più piccolo). `@allow` scarta le diagnostiche
   corrispondenti prima che venga eseguita la ricerca della severità nella
   configurazione; `@deny` e `@warn` impostano il livello diagnostico
   dell'elemento a meno che non vengano sovrascritti da una voce di
   configurazione per file o per regola.
2. **Profilo attivo** — selezionato tramite `--profile <name>` o
   `$VERUM_LINT_PROFILE` (`[lint.profiles.<name>]`), unito sopra la
   configurazione di base.
3. **Override per singolo file** — `[lint.per_file_overrides]` (vince il
   pattern glob corrispondente più lungo).
4. **Severità per singola regola** — `[lint.severity]`.
5. **Liste allow / deny / warn / disable** — `[lint]` principale (`disabled`,
   `allowed`, `denied`, `warned`).
6. **Preset o gruppo di `extends`** — `recommended` / `strict` / `minimal` /
   `relaxed` oppure `verum::<group>`.
7. **Valore predefinito integrato** — il livello intrinseco della regola.

Le voci vuote o non impostate proseguono al livello successivo. Un `off`
esplicito (o `allow` / `disable`) sopprime la regola a quel livello. Dopo aver
risolto la severità per singola regola, si applicano le opzioni di runtime
della CLI: `--severity <level>` filtra l'output alle diagnostiche di soglia
pari o superiore, `--baseline` silenzia i problemi nella baseline e
`--deny-warnings` / `--max-warnings <N>` controllano lo stato di uscita.

## Interfaccia CLI {#cli-surface}

Oltre a `--fix` e `--deny-warnings`:

```bash
verum lint --profile ci                  # profilo attivo
verum lint --explain unused-import       # documentazione + esempi per una regola
verum lint --list-rules                  # ogni regola nota + categoria
verum lint --list-groups                 # ogni gruppo di lint + regole incluse
verum lint --validate-config             # sola validazione della configurazione, esce con 0/non-0
verum lint --since origin/main           # solo file modificati rispetto al ref
verum lint --new-only-since origin/main  # solo i nuovi problemi introdotti rispetto al ref
verum lint --severity error              # segnala da questo livello in su
verum lint --format human                # output leggibile con sottolineatura dello span
verum lint --format sarif > x.sarif      # leggibile dalle macchine
verum lint --format github-actions       # annotazioni ::warning file=…::msg
verum lint --max-warnings 50             # fallisce se gli avvisi superano il budget
verum lint --no-cache                    # ignora la cache dei digest per file
verum lint --clean-cache                 # svuota target/lint-cache/ ed esce
verum lint --watch                       # osserva le modifiche e riesegue il lint al salvataggio
verum lint --threads 4                   # numero di worker (0 = sequenziale)
```

`verum lint` **non** accetta i flag `-D`, `-W`, `-A` o `-F` — tali flag
appartengono a `verum build` per i lint di compilazione (come
`missing_intrinsic`, `missing_docs`, `missing_param_docs` e `doc_integrity`).
Per regolare singole regole di `verum lint`, usa `[lint.severity]`,
`[lint.per_file_overrides]`, `[lint.profiles.*]` oppure gli attributi nel
sorgente `@allow` / `@deny` / `@warn`.

### Budget `--max-warnings N` — `verum lint` {#--max-warnings-n-budget}

Fa fallire l'esecuzione quando vengono emessi più di N avvisi (dopo ogni
filtro — `severity_map`, override per file, `--severity`, baseline, `@allow`).
Gli errori falliscono sempre indipendentemente da N — il budget riguarda
esclusivamente gli avvisi.

| Invocazione | Effetto |
|---|---|
| `--max-warnings 0` | Qualsiasi avviso fallisce. Equivalente a `--deny-warnings`. |
| `--max-warnings 50` | Superato finché gli avvisi ≤ 50, fallisce quando > 50. |
| (omesso) | Nessun tetto. Si applica la semantica di `--deny-warnings` se impostato. |

Un gate CI tipico durante una pulizia graduale:

```bash
verum lint --severity warn --max-warnings 50
```

Man mano che il team risolve gli avvisi, riduci il budget. La build fallisce
nel momento stesso in cui qualcuno aggiunge il 51º avviso, così l'asticella
non arretra mai.

## Validazione {#validation}

Gli errori di configurazione devono essere chiari e utili. Il caricatore valida,
nell'ordine:

1. **Schema** — ogni chiave riconosciuta; le chiavi sconosciute emettono
   `error: unknown lint config key 'auto_ix' — did you mean 'auto_fix'?`.
2. **Nomi delle regole** — ogni regola referenziata deve essere una regola
   nota. Gli errori di battitura includono suggerimenti.
3. **Intervalli di soglia** — valori negativi o fuori intervallo vengono
   rifiutati.
4. **Cicli tra profili** — i cicli di `extends` tra profili vengono
   intercettati con una traccia del ciclo.
5. **Riferimenti ai layer** — i divieti che fanno riferimento a layer non
   dichiarati generano un avviso.

`verum lint --validate-config` esegue soltanto il validatore. Il codice di
uscita è 0 / non-zero — utilizzabile negli hook pre-commit e in CI.

## Configurazioni di esempio {#sample-configs}

### Una piccola libreria — cerimonia minima {#a-small-library-minimum-ceremony}

```toml
[lint]
extends = "recommended"

[lint.per_file_overrides]
"tests/**" = { allow = ["unused-result"] }
```

### Un'applicazione di produzione — strict {#a-production-application-strict}

```toml
[lint]
extends = "strict"

[lint.severity]
cbgr-hotspot = "error"           # i percorsi critici devono essere promossi di livello

[lint.refinement_policy]
public_api_must_refine_int   = true
require_verify_on_refined_fn = true

[lint.capability_policy]
require_cap_for_unsafe = true
require_cap_for_ffi    = true

[lint.context_policy.modules]
"core.*"      = { forbid = ["Database", "Logger", "Clock"] }
"core.math.*" = { forbid_all = true }

[lint.architecture]
strict_layering = true
[lint.architecture.layers]
core    = { allow_imports = ["core"] }
domain  = { allow_imports = ["core", "domain"] }
adapter = { allow_imports = ["core", "domain", "adapter"] }

[lint.documentation]
public_must_have_doc     = true
public_must_have_example = false

[lint.profiles.ci]
treat_warnings_as_errors = true
output.format            = "sarif"
auto_fix                 = "off"
```

### Un codebase di ricerca — suggerimenti solo in IDE {#a-research-codebase-ide-only-suggestions}

```toml
[lint]
extends = "relaxed"

[lint.severity]
todo-in-code = "off"

[lint.per_file_overrides]
"experiments/**" = { allow = ["redundant-clone", "shadow-binding"] }
```

## Vedi anche {#see-also}

- **[Riferimento → Comandi CLI → verum lint](/it/docs/reference/cli-commands#verum-lint)** — ogni flag.
- **[Riferimento → verum.toml](/it/docs/reference/verum-toml)** — schema completo del manifest.
- **[Riferimento → Registro degli attributi](/it/docs/reference/attribute-registry)** — `@allow` / `@deny` / `@warn`.
- **[Strumenti → CLI](/it/docs/tooling/cli)** — il riferimento rapido.
