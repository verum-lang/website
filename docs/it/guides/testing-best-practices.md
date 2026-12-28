---
sidebar_position: 7
title: Best practice per i test
description: "Documentazione di Verum: Best practice per i test."
locale: "it"
canonicalId: "guides/testing-best-practices"
canonicalSha256: "adf314482f8984ee"
slug: "/it/docs/guides/testing-best-practices"
---

# Best practice per i test {#testing-best-practices}

Una guida completa per scrivere suite di test manutenibili, veloci e *affidabili*
in Verum. Ogni raccomandazione qui riportata corrisponde al runner dei test —
tutti gli attributi, le asserzioni e i flag CLI mostrati negli esempi sono
supportati da `verum test` e `verum bench`.

:::tip{title="Basato sul runner di test verum"}
Tutte le chiamate alle asserzioni, gli attributi e i flag CLI mostrati di seguito
corrispondono all'implementazione del runner in `test.rs`, `property.rs` e `bench.rs`
insieme a `core/base/panic.vr`. I mock basati sui contesti utilizzano i normali
binding `provide` con implementazioni fittizie definite dall'utente.
:::

Per la panoramica rivolta all'utente (comandi, formati di output, database delle regressioni),
consulta **[Strumenti → Test](/it/docs/tooling/testing)** e **[Strumenti →
Property testing](/it/docs/tooling/property-testing)**. Questa pagina spiega
*come usarli al meglio*.

## Avvio rapido {#quick-start}

Mantieni i controlli unitari deterministici e guidati da tabelle con le
funzioni integrate `assert_eq` e `assert_ne` di Verum:

```verum
fn normalize_tag(raw: &Text) -> Text {
    raw.trim().to_lowercase()
}

fn main() {
    // Table-driven cases verify boundary inputs deterministically
    let cases = List.from([
        ("  Alpha ", "alpha"),
        ("BETA", "beta"),
        ("v1.0", "v1.0"),
    ]);
    for pair in &cases {
        assert_eq(normalize_tag(&pair.0), pair.1);
    }
    assert_ne(normalize_tag(&"alpha"), "beta");
    print(f"testing-bp ok: cases={cases.len()}");
}
```

## In breve {#tl-dr}

1. Preferisci `@property` rispetto a `@test` ogni volta che la funzione accetta
   input tipizzati: i generatori guidati dai tipi di raffinamento offrono copertura gratuita.
2. Un'asserzione per percorso di test; lascia che i report per singolo test
   dell'harness indichino quale percorso è fallito.
3. Marca i test lenti con `@ignore("…")` invece di commentarli:
   `--include-ignored` consente di continuare a eseguirli.
4. Usa `@test_case` per i test guidati da tabelle; evita un ciclo `for`
   all'interno di un unico test: il suffisso `[N]` fornisce indirizzi di fallimento precisi.
5. Usa `assert_approx_eq` per i confronti tra numeri in virgola mobile. Sempre.
6. Esegui il commit di `target/test/pbt-regressions.json`: rende permanenti i
   fallimenti intermittenti e la CI impedisce che ciascuno si ripresenti.
7. Il livello predefinito è AOT per una ragione precisa: `--interp` per iterazioni
   rapide nel ciclo di sviluppo interno, `--aot` per la build che verrà eseguita dall'utente.
8. Preferisci `--format junit` in CI; pretty/terse per l'uso interattivo. JSON
   serve quando desideri una dashboard personalizzata.

## Denominazione, struttura, ambito {#naming-layout-scope}

### Dove collocare i file {#where-files-live}

```
my_cog/
├── src/
│   └── lib.vr           # codice di produzione
├── tests/
│   ├── arith.vr         # un file .vr per area coesa
│   ├── parser.vr
│   └── fixtures/        # file golden, snapshot, fixture JSON
└── verum.toml
```

`verum test` esplora ricorsivamente `tests/*.vr`. Ogni file viene analizzato e
compilato in modo indipendente. Il nome base del file diventa l'etichetta del
modulo nell'output dei test: `tests/arith.vr` → `arith::test_name`.

### Denominazione dei test {#naming-tests}

Scegli nomi che si leggano come affermazioni *sul sistema*, non come comandi
*al runner dei test*:

```verum
// bene — si legge come un'affermazione
@test fn empty_list_has_length_zero() { … }
@test fn cache_invalidates_on_write() { … }

// evitare — ripete l'ovvio
@test fn test_list() { … }
@test fn check_thing() { … }
```

Raggruppa le affermazioni correlate in un unico file. Un singolo nome di test
nascosto in un mare di test non correlati è difficile da ritrovare in seguito.

### Un solo ambito per file {#one-concern-per-file}

Se `tests/parser.vr` supera circa 20 test che coprono ambiti distinti
(ad es. lexer + parser + diffing dell'AST), dividilo. La compilazione del runner
ha granularità per singolo file; file più piccoli offrono iterazioni più rapide durante le modifiche.

## Asserzioni — scegliere quella giusta {#assertions-pick-the-right-one}

| Situazione | Asserzione |
|-----------|-----------|
| Predicato booleano | `assert(cond, "msg")` |
| Uguaglianza su tipi `Eq` | `assert_eq(left, right)` |
| Disuguaglianza | `assert_ne(a, b)` |
| Confronto tra float | `assert_approx_eq(a, b, tol)` |
| Controllo di intervallo | `assert_between(v, lo, hi)` |
| Lista in ordine crescente | `assert_is_sorted(&xs)` |
| Appartenenza | `assert_contains(&xs, &needle)` |
| Attesa di un panic | `catch_unwind(\|\| risky())` (da `core.base.panic`) |
| Successo Optional/Result | `assert_some(opt)`, `assert_ok(res)` |
| Fallimento Optional/Result | `assert_none`, `assert_err` |

Un terzo letterale stringa su `assert_eq` o `assert_ne` associa al fallimento un messaggio specifico del test.

### Confronto tra numeri in virgola mobile — l'errore da non commettere mai {#float-comparison-the-one-bug-to-never-write}

```verum
// Sbagliato. 0.1 + 0.2 != 0.3 in IEEE 754. Questo test fallisce sulle CPU reali.
@test fn add() { assert_eq(0.1 + 0.2, 0.3); }

// Giusto.
@test fn add() { assert_approx_eq(0.1 + 0.2, 0.3, 1e-12); }
```

La tolleranza predefinita è `1e-9`; stringila o allargala per singolo test in base
all'errore atteso dell'operazione.

### Messaggi personalizzati — spiegare cosa non va, non solo cosa è fallito {#custom-messages-say-what-s-wrong-not-what-failed}

```verum
// rumore — la macro di asserzione dice già che X != Y
assert_eq(a, b, "values not equal");

// segnale — ora so perché potrebbe essere successo
assert_eq(a, b, f"after compaction we expected idempotent merge: {a} vs {b}");
```

## `@test` vs `@property` — un albero decisionale {#test-vs-property-a-decision-tree}

```
La funzione accetta parametri tipizzati mappabili ai generatori PBT
(Bool, Int, Int raffinati, Float, Text, Maybe, Result, List, Ordering, tuple)?
├── Sì
│   ├── La proprietà è "per TUTTI gli input nel dominio X, vale P"? →  @property
│   ├── Solo pochi casi specifici?                                 →  @test_case (parametrizza)
│   └── Un singolo caso scelto manualmente?                        →  @test
└── No (mutazione di stato, I/O-bound, async, tipo personalizzato non supportato da PBT)
    └── @test
```

**Esempi:**

```verum
// affermazione su tutti gli interi — @property
@property
fn add_commutes(a: Int, b: Int) {
    assert_eq(a + b, b + a);
}

// casi limite scelti manualmente — @test_case accetta letterali scalari (Int, Float, Bool, Text)
@test
@test_case(0, 0, 0)
@test_case(1, 2, 3)
@test_case(9223372036854775807, 1, -9223372036854775808)   // Int.MAX + 1 esegue il wrap a Int.MIN
fn wrapping_add_cases(a: Int, b: Int, expected: Int) {
    assert_eq(a.wrapping_add(b), expected);
}

// mutazione di stato, senza parametri — @test semplice
@test
fn cache_grows_with_writes() {
    let mut c: LruCache<Text, Int> = LruCache.new(16);
    c.insert("a", 1);
    c.insert("b", 2);
    assert_eq(c.len(), 2);
}
```

## Test basati su proprietà — progettare per lo shrinking {#property-tests-designing-for-shrinking}

L'harness riduce (shrink) ogni controesempio al minimo. Per ottenere riduzioni
utili, scrivi le proprietà in modo che **input di fallimento più piccoli siano
comunque validi**:

```verum
// Bene — ogni Int è un input valido e si riduce liberamente.
@property fn double_is_even(x: Int) { assert((x * 2) % 2 == 0); }

// Male — la proprietà si attiva solo per liste non vuote; lo shrinker non può
// ridurre xs a [] a causa del return anticipato, quindi i fallimenti finiscono
// su qualunque lunghezza abbia estratto il RNG, non su quella minima che fallisce.
@property fn first_unique(xs: List<Int>) {
    if xs.is_empty() { return; }
    let head = xs[0];
    assert_eq(xs.iter().filter(|x| *x == head).count(), 1);
}

// Bene — costruisci una lista non vuota da un elemento di testa separato e da una coda
// così ogni input generato è valido e `tail` si riduce liberamente a [].
@property fn first_unique(head: Int, tail: List<Int>) {
    let mut xs = [head];
    for x in tail.iter() { xs.push(*x); }
    assert_eq(xs[0], head);
}
```

In caso di dubbio, esegui due volte `verum test --filter your_prop` e controlla
i seed nel database delle regressioni. Se fallimenti ripetuti si riducono allo
stesso valore minimo, la tua proprietà è ben formulata.

### Scelta di `runs` e `seed` {#picking-runs-and-seed}

```verum
// Predefinito — esegue `[test].proptest_cases` (256 per impostazione predefinita).
@property fn fast(x: Int) { … }
```

Configura il numero di casi e il seed deterministico di riproduzione in `verum.toml`
(`[test].proptest_cases` e `[test].property_seed = "0x..."`) oppure tramite
override da CLI (`-Z test.proptest_cases=10000`, `-Z test.property_seed=0xDEADBEEFCAFEBABE`).
(Gli argomenti con nome per singolo test come `@property(runs = ...)` o
`@property(seed = ...)` non vengono attualmente analizzati dal gestore degli
argomenti degli attributi e vengono ignorati a runtime.)

## `@test_case` — test guidati da tabelle fatti a regola d'arte {#testcase-table-driven-tests-done-right}

Ogni invocazione di `@test_case` genera un test `name[N]`. Il runner
riporta ciascuno in modo indipendente: i fallimenti puntano alla riga esatta.

```verum
@test
@test_case("",        0)
@test_case("a",       1)
@test_case("ab",      2)
@test_case("abc",     3)
@test_case("ąść",     3)        // unicode — conta i caratteri, non i byte
@test_case("a\u{0301}", 2)      // composto: a + accento combinante
fn char_count(s: Text, expected: Int) {
    assert_eq(s.chars().count(), expected);
}
```

Output:

```text
test text::char_count[0] ... ok
test text::char_count[1] ... ok
test text::char_count[2] ... ok
test text::char_count[3] ... ok
test text::char_count[4] ... ok
test text::char_count[5] ... FAILED  ← riga del carattere composto
```

**Anti-pattern: un ciclo `for` dentro un unico test:**

```verum
@test
fn char_counts() {
    let cases = [("", 0), ("a", 1), ("ab", 2), ("ąść", 3)];
    for (s, expected) in &cases {
        assert_eq(s.chars().count(), *expected);
    }
}
```

Il primo fallimento interrompe il ciclo; non vieni a conoscenza delle righe
successive finché non correggi la prima. Con `@test_case` ogni riga viene eseguita
in modo indipendente e vedi subito l'intera superficie di fallimento.

## Ignorare i test — lasciare una traccia documentata {#ignoring-tests-leave-a-paper-trail}

```verum
@test
@ignore("requires external platform fixture")
fn deletes_directory_recursively() { … }
```

Esegui tutti i test inclusi quelli ignorati:
```bash
verum test --include-ignored
```

Esegui *solo* quelli ignorati (ad es. quando stai esaminando i test instabili):
```bash
verum test --ignored
```

L'argomento `reason` è testo libero opzionale; forniscine sempre uno affinché
i test saltati restino autodocumentati.

## Filtro, corrispondenza esatta e l'opzione `--skip` {#filtering-exact-match-and-the-skip-escape-hatch}

```bash
# corrispondenza di sottostringa — rapida e approssimativa
verum test --filter parser

# corrispondenza esatta — quando il filtro è troppo ampio
verum test --filter "parser::handles_empty_input" --exact

# filtro negativo — esclude qualcosa che corrisponde troppo ampiamente
# alla sottostringa. Ripetibile.
verum test --filter parser --skip slow_parse --skip wip_parser
```

Logica di filtro:
1. `--filter` mantiene qualsiasi nome che contenga la stringa (o che corrisponda esattamente con `--exact`).
2. `--skip <PAT>` rimuove qualsiasi nome rimanente che contenga `PAT`.
3. `--ignored` / `--include-ignored` affinano ulteriormente l'insieme attivo.

## Scelta del livello — quando usare quale {#tier-choice-when-to-use-which}

`verum test --interp` (Livello 0):

| Usalo per | Non usarlo per |
|------------|------------------|
| Iterazioni rapide nel ciclo interno durante lo sviluppo | Test di integrazione che eseguono sottoprocessi |
| Riprodurre un fallimento `@property` con diagnostica completa | Strumentazione della copertura (`--coverage` riguarda le build AOT) |
| Test che usano intensivamente primitive FFI | Verifica finale pre-merge |

`verum test --aot` (Livello 1, predefinito):

| Usalo per | Non usarlo per |
|------------|------------------|
| Gate CI e validazione autonoma dell'SDK | Feedback locale rapido (il riscaldamento di LLVM è significativo) |
| Validazione nativa equivalente al rilascio | Riproduzioni di un singolo test durante il debug |
| Asserzioni sulle prestazioni nel mondo reale | Modifiche interattive nel ciclo interno |

Quando AOT e interprete non concordano, la discordanza *è il bug*. Segnala
il problema.

## Parallelismo dei test {#test-parallelism}

In `verum.toml`:

```toml
[test]
parallel     = true        # predefinito: true (imposta false per l'esecuzione seriale)
timeout_secs = 60          # predefinito: 60; 0 = nessun timeout per test
```

Override da CLI per il numero di thread quando `parallel = true` (per impostazione
predefinita, `--aot` usa 2 worker per limitare la memoria LLVM concorrente mentre
`--interp` usa il numero di CPU dell'host):

```bash
verum test --test-threads 4    # limita a 4 worker
verum test --test-threads 1    # serializza nonostante [test].parallel
```

L'esecuzione parallela è abilitata per impostazione predefinita (`parallel = true`),
quindi i test non devono condividere stato globale mutabile. Se una suite dipende
da stato esterno condiviso, imposta `parallel = false` in `verum.toml` (oppure
passa `--test-threads 1`) e documentane il motivo così che la concorrenza possa
essere esclusa immediatamente durante il triage.

### Test asincroni {#async-tests}

Nota che il wrapper dell'harness generato da `verum test` invoca ciascuna
funzione `@test` in modo sincrono (`public fn {runner}() -> Int { {name}(); 0 }`),
quindi gestisci esplicitamente la logica asincrona tramite un wrapper di test
sincrono o un esecutore runtime locale invece di aspettarti che `@test` esegua
il polling automatico di una semplice `async fn`, e verifica esplicitamente i
valori `Result` (un `@test` che restituisce `()` non può propagare errori con `?`):

```verum
type ApiClient is protocol {
    fn get_profile(&self, id: Int) -> Result<Profile, Error>;
};

@test
fn fetches_user_profile() {
    let client = FakeApiClient.with_alice();
    let profile = assert_ok(client.get_profile(42));
    assert_eq(profile.name, "Alice");
}
```

Ti serve un orologio fittizio o un contesto riservato ai test? Consulta **[Ricettario →
Pattern di resilienza](/it/docs/cookbook/resilience)** per i pattern di test con
orologio fittizio.

## Integrazione CI {#ci-integration}

### GitHub Actions {#github-actions}

```yaml
- name: Run tests
  run: verum test --aot --format junit > results.xml
- name: Publish results
  if: always()
  uses: dorny/test-reporter@v1
  with:
    name: Verum tests
    path: results.xml
    reporter: java-junit
```

Per Code Scanning / SARIF:

```yaml
- run: verum test --aot --format sarif > results.sarif
- uses: github/codeql-action/upload-sarif@v3
  with:
    sarif_file: results.sarif
```

### GitLab {#gitlab}

```yaml
test:
  script:
    - verum test --aot --format junit > results.xml
  artifacts:
    reports:
      junit: results.xml
```

### CI classiche / compatibili con TAP (Jenkins, BuildKite, ecc.) {#classic-tap-aware-ci-jenkins-buildkite-etc}

```bash
verum test --aot --format tap | tee results.tap | prove -e cat -
```

### Dashboard personalizzate (NDJSON) {#custom-dashboards-ndjson}

```bash
verum test --aot --format json \
  | jq -c 'select(.event == "test")' \
  > test-events.ndjson

verum bench --aot --format json > bench.json
```

Lo schema JSON è stabile e segue `verum-pbt-regressions/v1` per il database
delle regressioni e uno schema analogo per i risultati dei benchmark. Confronta
tra loro le esecuzioni in CI per segnalare eventuali regressioni prima del merge.

## Copertura {#coverage}

```bash
verum test --aot --coverage
```

`--coverage` strumenta i binari di test AOT con un array di contatori di
ingresso per funzione e segnala quante funzioni sono state strumentate.
L'esportazione di questi contatori verso formati di profilo esterni (come
`.profraw` / `llvm-cov`) non è ancora implementata; consulta **[Strumenti →
Test (Copertura)](/it/docs/tooling/testing#coverage)** per l'ambito esatto.

### Cosa monitorare {#what-to-track}

Nel valutare l'accuratezza dei test, dai priorità alla **copertura dei rami**
rispetto alla copertura grezza delle righe: un ramo `match` con una singola
istruzione può risultare coperto da un solo input pur nascondendo un ramo non
testato. Per i progetti orientati alla verifica, combina il test dei rami con
i contratti di raffinamento e i generatori `@property`.

## Benchmarking — quando, cosa, come {#benchmarking-when-what-how}

### Quando scrivere un `@bench` {#when-to-write-a-bench}

- La funzione è critica per le prestazioni: compare su un flame graph di
  `--profile` oppure rappresenta una percentuale misurabile di un benchmark
  che ti interessa.
- La funzione ha un'alternativa notoriamente inefficiente che vuoi dimostrare
  di superare (ad es. «la concatenazione di stringhe è 5× più lenta di un Builder»).
- Vuoi proteggere un percorso critico dalle regressioni tramite un controllo
  di baseline in CI.

### Quando NON scrivere un `@bench` {#when-not-to-write-a-bench}

- La funzione non è un hotspot. Scrivere benchmark inutili produce solo rumore.
- La varianza è abbastanza alta da rendere l'intervallo ±CI95 principale più
  ampio della regressione che vuoi rilevare. Riduci prima la varianza.
- La funzione esegue I/O o syscall: questi tempi sovrastano qualsiasi cosa si
  misuri nel corpo della funzione. Usa i micro-benchmark per il solo calcolo puro.

### Convenzioni {#conventions}

```verum
mount core.encoding.json;

const ITERS: Int = 10_000;       // ammortizza il sovraccarico per iterazione

@bench
fn parse_tiny_json() {
    let mut n: Int = 0;
    while n < ITERS {
        let _ = json.decode(&"42").unwrap();
        n = n + 1;
    }
}
```

Scegli `ITERS` in modo che una singola invocazione di `@bench` duri circa 1–10 ms.
Se è troppo breve, domina il rumore del timer; se è troppo lunga, non riesci a
iterare rapidamente nel ciclo modifica-benchmark.

Per i benchmark in modalità interprete (`--interp`), l'harness disabilita il
limite di 100M istruzioni VBC: consulta **[Strumenti → Property
testing](/it/docs/tooling/property-testing#gotchas)**.

### Baseline {#baselines}

```bash
# Salva una baseline rispetto alla quale tutti possano fare confronti
verum bench --aot --save-baseline main

# Dopo la tua modifica, confronta con la baseline salvata (diff leggibile;
# nota che `--format json` sopprime l'output di confronto con la baseline e `BenchResult`
# non include un campo `regressed`)
verum bench --aot --baseline main --noise-threshold 5.0
```

Test di significatività: una regressione viene segnalata solo quando (a) la mediana
si è spostata oltre la soglia di rumore E (b) gli intervalli di confidenza al 95 %
della baseline e del risultato corrente non si sovrappongono. Entrambe le
condizioni devono essere soddisfatte.

## Flusso di lavoro del database delle regressioni {#regression-db-workflow}

Esegui il commit di `target/test/pbt-regressions.json` (è un JSON piccolo e
stabile). Un'esecuzione CI su un clone pulito riesegue **per primi** tutti i
seed storici che avevano causato un fallimento prima di generarne di nuovi: la
tua suite di test *ricorda* i bug passati.

Quando un seed del database delle regressioni supera il test (perché il bug è
stato corretto), la voce viene rimossa automaticamente. Bug risolto = una riga
in meno nel DB, senza manutenzione manuale.

Se il DB è diventato ingombrante dopo un refactoring:
```bash
rm target/test/pbt-regressions.json   # elimina; verrà rigenerato al prossimo fallimento
```

## Mock e fake {#mocks-and-fakes}

Il sistema di contesti di Verum gestisce direttamente la dependency injection.
Definisci un'implementazione fittizia di un contesto e associala per la durata
di un test con `provide`:

```verum
mount core.base.result.Error;
mount core.context.standard.{Database, QueryRow};

type Profile is { name: Text, age: Int };

implement Profile {
    fn from_row(row: &QueryRow) -> Result<Profile, Error> {
        let name = row.get_index(0)
            .ok_or_else(|| Error.new("missing name column"))?;
        let raw_age = row.get_index(1)
            .ok_or_else(|| Error.new("missing age column"))?;
        let age = raw_age.parse_int()
            .map_err(|e| Error.new(f"invalid age: {e}"))?;
        Result.Ok(Profile { name: name.clone(), age })
    }
}

// produzione
fn fetch_profile(id: UserId) -> Result<Profile, Error> using [Database] {
    let result = Database.query(
        "select name, age from users where id = ?",
        [f"{id}"],
    ).map_err(Error.new)?;
    let row = result.rows.first()
        .ok_or_else(|| Error.new(f"user {id} not found"))?;
    Profile.from_row(&row)
}

// test
@test
fn parses_full_profile() {
    let fake = FakeDatabase.with_rows([("alice", 30)]);
    provide Database = fake {
        let p = fetch_profile(UserId(1)).unwrap();
        assert_eq(p.name, "alice");
    }
}
```

Un blocco con ambito `provide Database = fake { ... }` associa il contesto
fittizio per il proprio corpo e ripristina il provider esterno all'uscita. Usa
questo pattern per test deterministici che esercitano `using [Logger]`,
`using [Clock]`, `using [Random]` e contesti simili.

## Anti-pattern comuni {#common-anti-patterns}

### Test = codice di produzione con `assert` qua e là {#test-production-code-with-assert-sprinkled-in}

```verum
// MALE — accoppiamento: questa riscrittura passo-passo del codice di produzione
// non intercetterà proprio la classe di bug presenti in produzione.
@test
fn bigsum() {
    let mut total: Int = 0;
    for x in &xs { total = total + x; }
    assert_eq(total, big_sum(&xs));
}
```

Un test deve essere *indipendente* dal codice di produzione. Verifica rispetto a
un **modello**: un riferimento lento ma ovvio, un valore atteso calcolato a mano
oppure un invariante matematico. Se ti ritrovi a reimplementare la logica di
produzione dentro il test, non stai testando.

### Usare sleep nei test {#sleeping-in-tests}

```verum
@test async fn flushes_eventually() {
    spawn_writer();
    sleep_ms(500);
    assert_eq(read_back(), expected);
}
```

Uno `sleep` è una race condition nascosta legata a ciò che la macchina sta
facendo in quel momento. Porta il sistema in uno stato noto (una primitiva di
sincronizzazione, un ciclo di polling con timeout, un orologio fittizio) e poi
verifica lo stato.

### Disabilitare un test instabile eliminandolo {#disabling-a-flaky-test-by-deletion}

Il test è la sentinella. Non eliminarlo. `@ignore("requires external
platform fixture")` mantiene visibile il fallimento in `--list` e nelle esecuzioni
`--include-ignored` senza bloccare la CI. Poi *risolvi il bug*.

### Nascondere la logica in un helper di test {#hiding-logic-in-a-test-helper}

```verum
fn make_request(...) { /* 60 righe di configurazione */ }

@test fn handles_redirect() { let r = make_request(…); assert_eq(r.status, 301); }
@test fn handles_404()      { let r = make_request(…); assert_eq(r.status, 404); }
```

Gli helper vanno bene; gli helper che nascondono logica condizionale dal corpo
del test no. Se `make_request` ha un proprio albero decisionale, i test qui sopra
stanno testando l'helper, non il tuo sistema.

## Suggerimenti sulle prestazioni per la suite di test stessa {#performance-tips-for-the-test-suite-itself}

- **Compila ciascun file di test una sola volta.** Il runner lo fa automaticamente;
  non fare `mount` di enormi alberi transitivi solo per chiamare un helper.
- **Le asserzioni riservate a `--release`** appartengono a `@cfg(debug_assertions)`,
  non ai test. Mantieni i test veloci in sviluppo.
- **I dati di fixture voluminosi** vanno in `tests/fixtures/`, caricati con
  `fs.read_to_string`. Non incollare un letterale JSON di 10K righe in un file
  di test: il parser ne paga il costo a ogni ricompilazione.
- **Raggruppa i test correlati** in modo che il file abbia pochi import.
  20 test che condividono un modulo importato compilano più velocemente di 20 file
  che importano ciascuno la propria copia.
- **Dimensiona correttamente `[test].proptest_cases`.** Il valore predefinito di 256 casi è
  veloce per i cicli di sviluppo; aumentalo per la CI notturna tramite
  `-Z test.proptest_cases=10000`.

## Vedi anche {#see-also}

- **[Strumenti → Test](/it/docs/tooling/testing)** — riferimento completo ai flag.
- **[Strumenti → Property testing](/it/docs/tooling/property-testing)** — approfondimento PBT.
- **[Riferimento → Comandi CLI](/it/docs/reference/cli-commands#verum-test)** — ogni flag.
- **[Riferimento → Registro degli attributi](/it/docs/reference/attribute-registry#testing)** — ogni attributo.
- **[Riferimento → verum.toml](/it/docs/reference/verum-toml)** — schema `[test]`.
- **[Migrazione da Rust → test](/it/docs/migrating/from-rust#testing)** — tabella comparativa `cargo test` ↔ `verum test`.
