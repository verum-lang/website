---
sidebar_position: 36
title: Ricette per il linter
description: "Documentazione di Verum: Ricette per il linter."
locale: "it"
canonicalId: "cookbook/linter-recipes"
canonicalSha256: "4ebb9511484db5e5"
slug: "/it/docs/cookbook/linter-recipes"
---

# Ricette per il linter {#linter-recipes}

Frammenti pronti da copiare e incollare per integrare `verum lint` nel flusso
quotidiano di sviluppo. Per lo schema `[lint]` consulta
**[Riferimento → Configurazione del lint](/it/docs/reference/lint-configuration)**;
per la semantica delle singole regole consulta
**[Riferimento → Regole di lint](/it/docs/reference/lint-rules)**.

## Avvio rapido {#quick-start}

Parti da un modulo Verum privo di avvisi di lint che utilizza raffinamenti
espliciti, rami esaustivi e zero binding inutilizzati prima di eseguire `verum lint`:

```verum
type LintScore is Int { 0 <= self && self <= 100 };

fn grade(score: LintScore) -> Text {
    if score >= 90 {
        "pass"
    } else if score >= 70 {
        "warn"
    } else {
        "fail"
    }
}

fn main() {
    let clean: LintScore = 98;
    let borderline: LintScore = 75;
    assert_eq(grade(clean), "pass");
    assert_eq(grade(borderline), "warn");
    print(f"linter ok: {grade(clean)}");
}
```

## Analisi locale "cosa è rotto adesso" {#local-what-s-broken-right-now}

```bash
verum lint                        # esegue tutte le regole integrate con gravità predefinita
verum lint --format human         # sottolineatura degli span, colori, leggibile da umani
verum lint --format json | jq .   # NDJSON per analisi ad-hoc
verum lint --explain todo-in-code # documentazione completa di una regola
verum lint --explain todo-in-code --open  # apre la pagina della doc nel browser
verum lint --list-rules           # tutte le regole note al binario
verum lint --list-groups          # verum::strict / verum::nursery / verum::pedantic / ...
verum lint --watch                # riesegue il lint al salvataggio (debounce 300 ms)
```

Il formato `--format human` è quello familiare agli utenti di rust / clippy /
ruff — codice della regola tra parentesi quadre, percorso del file con `--> `,
riga sorgente sottolineata con accento circonflesso e suggerimento di aiuto.
Imposta `NO_COLOR=1` nei log della CI.

## Adottare la modalità strict gradualmente con una baseline — `verum lint` {#adopting-strict-mode-incrementally-with-a-baseline}

Attivare un preset di lint più severo su una codebase che presenta già 200
warning è il classico problema del *"bella idea, non succederà mai"*.
`--write-baseline` salva uno snapshot dello stato attuale in un file JSON
tracciato nel repository; le esecuzioni future falliranno solo sui problemi che
*non* sono nella baseline.

```bash
# 1. Salva lo snapshot degli N problemi attuali. Esegui il commit del file.
verum lint --write-baseline
git add .verum/lint-baseline.json
git commit -m "chore: seed lint baseline"

# 2. D'ora in poi, la CI fallisce solo sui NUOVI problemi. I 200 warning
#    esistenti restano silenziati finché il team non li affronta.
verum lint --severity warn --max-warnings 0
```

Quando qualcuno risolve un vecchio warning la regola non scatta più, quindi la
successiva esecuzione con `--write-baseline` lo rimuove dalla baseline (le voci
che non compaiono nell'esecuzione corrente vengono eliminate automaticamente).

Politica di corrispondenza:
- (regola, file, message_hash) devono corrispondere esattamente.
- La posizione di riga può spostarsi di ±5 — spostare un commento TODO tre righe
  più in basso non sblocca la soppressione. Oltre ±5 il problema è trattato
  come una nuova occorrenza.

Flag da riga di comando:

| Flag | Effetto |
|------|---------|
| `--baseline FILE` | Legge le soppressioni da FILE (predefinito `.verum/lint-baseline.json` se esiste). |
| `--no-baseline` | Disattiva la lettura della baseline per questa esecuzione. |
| `--write-baseline` | Salva lo snapshot dei problemi correnti in FILE; esce con 0 anche in presenza di problemi. |

Il percorso predefinito della baseline viene rilevato automaticamente — se
`.verum/lint-baseline.json` esiste, viene usato senza alcun flag. Quindi
`verum lint` dopo una baseline inizializzata fa già la cosa giusta.

## Hook pre-commit {#pre-commit-hook}

La via rapida — un solo comando, nessun copia-incolla:

```bash
verum hooks install
```

Questo scrive `.git/hooks/pre-commit` eseguendo
`verum lint --since HEAD --severity error` e `verum fmt --check`.
Lo script contiene un marcatore d'intestazione così `verum hooks uninstall`
rimuove solo gli hook creati da noi — un hook scritto a mano non viene mai
sovrascritto silenziosamente.

```bash
verum hooks status      # l'hook è installato? è nostro?
verum hooks install --force   # sovrascrive un hook esistente
verum hooks uninstall   # rimuove (solo se è di nostra proprietà)
```

Quando hai bisogno di un hook personalizzato (controlli extra, gate specifici
del progetto), ecco la ricetta manuale:

```bash
#!/usr/bin/env bash
set -euo pipefail

# Esce rapidamente con 0 se nessun file .vr è cambiato
if ! git diff --cached --name-only | grep -q '\.vr$'; then
    exit 0
fi

# 1. Validazione dello schema — fallisce subito su verum.toml errato
verum lint --validate-config

# 2. Esegue il linter solo con gravità error — warning / info non
#    bloccano i commit, ma compaiono comunque nell'editor.
verum lint --severity error

# 3. Opzionale: budget di warning per una pulizia graduale
verum lint --severity warn --max-warnings 50
```

Salvalo come `.git/hooks/pre-commit` e rendilo eseguibile con `chmod +x`.

## Fissare un progetto in modalità "strict" {#pin-a-project-to-strict-mode}

`verum.toml`:

```toml
[lint]
extends = "strict"

# Consenti un piccolo insieme di eccezioni per pattern noti.
[lint.severity]
todo-in-code = "warn"        # non far fallire la CI sui TODO

[lint.per_file_overrides]
"tests/**"   = { allow = ["unused-result", "todo-in-code"] }
"benches/**" = { allow = ["redundant-clone"] }
```

`extends = "strict"` promuove a errore ogni warning di Sicurezza / Verifica.
L'override esclude `tests/` e `benches/` così i pattern usati solo nei test non
interrompono la build.

## Segnalazione dei problemi solo per la PR {#pr-only-issue-reporting}

`--since GIT_REF` esegue il lint solo sui file modificati da REF in poi, ma
segnala *ogni* problema in quei file — compresi i problemi preesistenti.
Per i gate del tipo *"mantieni pulita questa PR"* di solito vuoi solo i NUOVI
problemi introdotti dal diff. È proprio ciò che fa `--new-only-since`:

```yaml
# .github/workflows/lint-pr.yml
- name: Lint NEW issues only
  run: |
    git fetch origin "$GITHUB_BASE_REF":"$GITHUB_BASE_REF"
    verum lint --new-only-since "$GITHUB_BASE_REF" \
               --severity error \
               --format human
```

Come funziona:

1. Esegue il lint su HEAD (il branch della PR) → insieme A.
2. Crea un `git worktree add --detach <REF>` in una directory temporanea e
   esegue il lint su quello → insieme B.
3. Segnala A − B (abbinati su regola, file, riga, hash del messaggio).
4. Ripulisce il worktree.

L'approccio con worktree fa sì che l'index e la staging area dell'utente non
vengano mai toccati e che una modifica concorrente sull'albero live non possa
alterare il risultato durante l'esecuzione. È mutuamente esclusivo con `--since`.

## Gate CI (GitHub Actions) {#ci-gate-github-actions}

```yaml
- name: Verify lint config
  run: verum lint --validate-config

- name: Run linter (annotations on PR)
  run: verum lint --format github-actions

- name: SARIF for code-scanning
  if: github.event_name == 'pull_request'
  run: verum lint --format sarif > target/lint.sarif
- uses: github/codeql-action/upload-sarif@v3
  if: github.event_name == 'pull_request'
  with: { sarif_file: target/lint.sarif }
```

`--format github-actions` emette annotazioni
`::error file=…,line=N,col=M,title=<rule>::<msg>` che appaiono *inline sul diff
della PR* nell'interfaccia di GitHub — senza bisogno di altri step di report.

## Gate CI (GitLab) {#ci-gate-gitlab}

```yaml
lint:
  script:
    - verum lint --validate-config
    - verum lint --format json > lint.json
  artifacts:
    when: always
    reports:
      codequality: lint.json
```

## Ricetta CI completa (produzione) {#comprehensive-ci-recipe-production}

Questa pipeline combina tutti i flag stabili nell'ordine raccomandato per una
CI di produzione rigorosa:

```yaml
- name: Validate the lint config itself
  run: verum lint --validate-config

- name: PR-only gate — fail on NEW issues only
  if: github.event_name == 'pull_request'
  run: |
    git fetch origin "$GITHUB_BASE_REF":"$GITHUB_BASE_REF"
    verum lint --new-only-since "$GITHUB_BASE_REF" \
               --severity error \
               --format human

- name: Full corpus warning budget
  run: |
    verum lint --severity warn \
               --max-warnings 50 \
               --baseline .verum/lint-baseline.json \
               --format human

- name: SARIF upload for code-scanning
  if: always() && github.event_name == 'pull_request'
  run: verum lint --format sarif > target/lint.sarif
- uses: github/codeql-action/upload-sarif@v3
  if: always() && github.event_name == 'pull_request'
  with: { sarif_file: target/lint.sarif }
```

Cosa ti garantisce ogni passaggio:

- **validate-config** — fallimento rapido su un `verum.toml` malformato. Economico.
- **--new-only-since** — fa fallire la PR solo sui NUOVI problemi, evitando che
  la baseline di rumore legacy blocchi ogni modifica.
- **--max-warnings + --baseline** — controllo sull'intera codebase dopo il gate
  della PR. La baseline silenzia i vecchi 200; il budget assicura che il team
  non ne aggiunga altri.
- **Upload SARIF** — viene eseguito anche in caso di fallimento (`if: always()`)
  così GitHub Code Scanning riceve il report indipendentemente dall'esito della build.

## Migrare una codebase legacy {#migrating-a-legacy-codebase}

Passo 1 — parti da `minimal` in modo da far emergere solo gli errori bloccanti:

```toml
[lint]
extends = "minimal"
```

Passo 2 — attiva le regole una alla volta:

```toml
[lint]
extends = "minimal"

[lint.severity]
unused-import         = "warn"        # aggiungi quando sei pronto a sistemare gli import
deprecated-syntax     = "error"       # era già error in minimal
empty-refinement-bound = "error"      # guidata dall'AST, zero falsi positivi
```

Passo 3 — una volta ripulita la codebase, passa a `recommended`:

```toml
[lint]
extends = "recommended"
```

## Correzione automatica dei casi semplici {#auto-fix-the-easy-wins}

```bash
verum lint --fix                  # applica il suggerimento di ogni regola correggibile
verum lint --fix && git diff      # esamina il risultato
```

Ad esempio, `--fix` può sostituire `Vec<T>` con `List<T>`. Per una chiamata
Rust `Box::new(x)`, la diagnostica `deprecated-syntax` suggerisce la modifica
manuale `Heap.new(x)`.

## Sopprimere un singolo problema {#suppressing-one-issue}

Usa `@allow / @deny / @warn` nel sorgente per il caso puntuale — quando la
soppressione appartiene *al codice* che spiega, non a un file di configurazione
lontano:

```verum
@allow("unused-import", reason = "needed by derive macro to see it")
mount core.base.protocols.*;

@deny("todo-in-code")
public fn release_critical_path() { /* … */ }

@warn("deprecated-syntax")
fn experimental_path() { /* … */ }
```

Il primo argomento è un **letterale stringa** (i nomi delle regole usano il
kebab-case, che non può essere analizzato come identificatore Verum). L'ambito
di soppressione è lo span sorgente dell'elemento; in caso di sovrapposizione vince
la corrispondenza più specifica (più piccola); gli attributi nel sorgente hanno
sempre la precedenza su `[lint.severity]` e sui flag da riga di comando.
Vedi **[Riferimento → Registro degli attributi → Soppressione dei lint](/it/docs/reference/attribute-registry#lint-suppression-promotion)**.

Puoi anche sopprimere a livello di regola tramite configurazione:

```toml
[lint.severity]
unused-import = "off"       # globalmente
```

…oppure per singolo file, quando il rumore è concentrato in un insieme noto di
percorsi (moduli legacy, codice generato di collegamento, test di integrazione):

```toml
[lint.per_file_overrides]
"src/legacy/**"  = { allow = ["unused-import", "deprecated-syntax"] }
"tests/**"       = { allow = ["unused-result", "todo-in-code"] }
"src/codegen/glue.vr" = { allow = ["unused-import"] }
```

I pattern glob supportano `**`, `**/`, `/**`, `*` (singolo segmento) e una
sottostringa generica `*`. Quando più pattern corrispondono allo stesso file,
vince quello più specifico (più lungo).

## Intercettare le insidie dei tipi di raffinamento {#catching-refinement-type-traps}

Due regole guidate dall'AST individuano bug che nessun altro linter vede:

```verum
type Always is Int{ true };                  // suggerimento: redundant-refinement
type Empty  is Int{ it > 100 && it < 50 };   // ERRORE: empty-refinement-bound
//                                              l'intervallo `101..=49` è vuoto
```

`Empty` non è costruibile — ogni punto di chiamata che credeva di avere un
valore di tipo `Empty` è codice morto. Intercettarlo in fase di lint è molto più
economico che a runtime.

## Scrivere una regola AST locale al progetto {#author-a-project-local-ast-rule}

Vuoi vietare `.unwrap()` nel codice di produzione senza scrivere un pass in
Rust? `[lint.custom.ast_match]` descrive la forma dell'AST in modo dichiarativo:

```toml
# verum.toml
[[lint.custom]]
name        = "no-unwrap-in-prod"
description = "use `?` or `expect(\"why\")` instead of unwrap()"
severity    = "error"
paths       = ["src/"]
exclude     = ["src/legacy/"]
[lint.custom.ast_match]
kind   = "method_call"
method = "unwrap"
```

Altre forme disponibili pronte all'uso:

```toml
# Vieta ogni chiamata diretta a `panic(...)`.
[[lint.custom]]
name        = "no-direct-panic"
severity    = "warn"
description = "panics belong behind a refinement-checked precondition"
[lint.custom.ast_match]
kind = "call"
path = "panic"

# Evidenzia ogni elemento `@deprecated` — utile prima di un taglio di release.
[[lint.custom]]
name        = "no-deprecated"
severity    = "warn"
description = "@deprecated items must be removed before release"
[lint.custom.ast_match]
kind = "attribute"
name = "deprecated"

# Vieta ogni blocco `unsafe { ... }` nel livello applicativo.
[[lint.custom]]
name        = "no-unsafe-blocks-in-app"
severity    = "error"
description = "unsafe is reserved for the runtime / FFI bridges"
paths       = ["src/app/"]
[lint.custom.ast_match]
kind = "unsafe_block"
```

Le regole basate su pattern AST sono strettamente più precise delle regole
regex — attraversano il modulo analizzato tramite `verum_ast::visitor::Visitor`,
quindi non scattano su testo dentro letterali stringa o commenti. Nota che
`paths` ed `exclude` in `[[lint.custom]]` confrontano sottostringhe letterali
del percorso (come `"src/"` o `"src/legacy/"`), a differenza di
`[lint.per_file_overrides]` che utilizza pattern glob. Le regole personalizzate
partecipano a `[lint.severity]`, agli override per file e a `@allow(...)`
esattamente come le regole integrate.

## Leggere l'output del lint in modo programmatico {#reading-lint-output-programmatically}

```bash
verum lint --format json \
  | jq -c 'select(.event == "lint" and .level == "error")' \
  | jq -s '. | length'   # conteggio degli errori
```

Lo schema è stabile tra le versioni — vedi la sezione
[configurazione del lint § formati di output](/it/docs/reference/lint-configuration#severity-output-fix-policy).

## Vedi anche {#see-also}

- **[Riferimento → Configurazione del lint](/it/docs/reference/lint-configuration)** — schema completo.
- **[Riferimento → Regole di lint](/it/docs/reference/lint-rules)** — ogni regola + esempio.
- **[Architettura → Motore di lint](/it/docs/architecture/lint-engine)** — funzionamento interno (scansione testuale + AST).
- **[Strumenti → CLI](/it/docs/tooling/cli)** — riferimento rapido per `verum lint`.
