---
sidebar_position: 8
title: Test
description: "Documentazione di Verum: Test."
locale: "it"
canonicalId: "tooling/testing"
canonicalSha256: "871bee634414414e"
slug: "/it/docs/tooling/testing"
---

# I test in Verum {#testing-in-verum}

L'infrastruttura di test di Verum è integrata direttamente nel binario `verum`. Non è necessario installare un runner di test separato, non serve creare file di configurazione iniziali e non esiste alcuna frammentazione equivalente a `cargo test` vs `nextest` vs `proptest` vs `insta` vs `criterion` vs `tap-junit`: ogni stile di test richiesto da una codebase di produzione è accessibile da un unico comando.

Ogni esempio in questa pagina utilizza attributi standard, asserzioni della libreria standard e flag da riga di comando accettati da `verum test` e `verum bench`. Ciascuna sezione rimanda a un riferimento più approfondito dove opportuno.

```bash
verum test                    # esegue ogni @test, @property, @test_case
verum test --interp           # uguale, ma tramite l'interprete di Livello 0
verum test --list             # non esegue, stampa solo quanto rilevato
verum test --format junit     # genera XML JUnit per la CI
verum bench                   # esegue ogni @bench con campionamento a budget di tempo
```

## Avvio rapido {#quick-start}

Verifica il comportamento ai limiti con le funzioni integrate `assert_eq` e
`assert_ne` di Verum (senza suffisso macro `!`) prima di organizzare i casi
sotto `@test`:

```verum
fn clamp_unit(x: Float) -> Float {
    if x < 0.0 { 0.0 } else if x > 1.0 { 1.0 } else { x }
}

fn main() {
    assert_eq(clamp_unit(-0.5), 0.0);
    assert_eq(clamp_unit(0.4), 0.4);
    assert_eq(clamp_unit(1.8), 1.0);
    assert_ne(clamp_unit(0.4), 0.5);
    print(f"tooling-testing ok: {clamp_unit(0.4)}");
}
```

## Scegliere uno stile di test o di verifica {#choosing-a-testing-style}

| Meccanismo | Ambito | Quando usarlo |
|---|---|---|
| `@test` | Esempio concreto / regressione | Scenari specifici, casi limite, flussi di integrazione sotto `tests/` |
| `@test_case(...)` | Tabella parametrizzata | Eseguire un singolo corpo di asserzione su righe curate di input/output |
| `@property` | Casuale (predefinito `256` casi + shrinking) | Leggi algebriche, round-trip, invarianti su domini di input ampi |
| `@bench` | Campionamento statistico a budget di tempo | Monitoraggio delle prestazioni e confronti con baseline tramite `verum bench` |
| `verum verify` | Dimostrazione SMT esaustiva | Garanzie matematiche (`requires`, `ensures`, raffinamenti) su *tutti* gli input |

## Rilevamento dei test {#discovery}

Solo per un pacchetto chiamato `core` nella directory `core/` contenente `mod.vr` la ricerca include anche `../core-tests/`.

`verum test` esplora `tests/*.vr` e `core-tests/*.vr` (ricorsivamente) e raccoglie:

| Attributo | Cosa diventa |
|-----------|--------------|
| `@test fn f() { … }` | una voce di test denominata `modulename::f` |
| `@property fn f(args…) { … }` | una voce **basata su proprietà** — l'harness fornisce input casuali e li riduce (shrink) in caso di fallimento |
| `@test_case(args…)` su una funzione | N voci, `modulename::f[0]`, `modulename::f[1]`, … |
| `@ignore` / `@ignored` | la voce è presente ma viene saltata per impostazione predefinita |
| test su intero file (il file contiene `fn main()` e nessun `@test`, `@test_case` o `@property`) | una voce denominata come il file |

Se una fixture sotto `tests/` contiene un pacchetto con un proprio `Verum.toml`
o `verum.toml`, il rilevamento salta la directory di build `target/` di quel
pacchetto. È comunque possibile usare `tests/target/` per sorgenti di test
ordinari quando `tests/` non ha un manifest di pacchetto.

Il runner analizza ciascun file e valuta `@cfg` prima di elencare o eseguire i
test. La modalità test abilita `@cfg(test)`. L'elenco `[features].default` del
manifest fornisce le feature abilitate. Un test disabilitato non produce alcuna
voce, anche quando lo stesso file definisce una funzione ausiliaria `main`. Se
tutti i test sono disabilitati, la suite JSON e il riepilogo riportano zero test.

L'interprete compila ciascun file di test separatamente. Due file sotto
`tests/` o `core-tests/` possono definire entrambi `main` e helper privati con
gli stessi nomi. L'esecuzione di uno script nella radice del pacchetto non
carica queste directory di test come moduli applicativi. Una directory come
`src/tests/` appartiene invece ancora all'applicazione.

Usa `src/lib.vr` per le dichiarazioni condivise con i test. In un pacchetto che
ha solo `src/main.vr` come punto di ingresso dei sorgenti, un file di test che
definisce un proprio `main` viene eseguito indipendentemente dal punto di
ingresso dell'applicazione. Un file di test privo di `main` può utilizzare le
dichiarazioni del punto di ingresso dell'applicazione.

Errori di sintassi e condizioni `@cfg` malformate interrompono il rilevamento.
Il messaggio indica la riga e la colonna nel file analizzato dal runner. Un
corpo mancante o ambiguo provoca un errore di compilazione all'esecuzione del
test. L'interprete verifica la dichiarazione selezionata nel rispettivo file
sorgente, anche quando un altro modulo definisce una funzione con lo stesso nome.

Per ispezionare l'elenco dei test attivi, esegui uno dei comandi seguenti.

```bash
verum test --list
verum test --list --format json     # leggibile automaticamente
```

## Livelli di esecuzione {#execution-tiers}

Come `verum run`, il runner dei test può utilizzare sia l'interprete VBC (bytecode Verum)
sia il binario nativo compilato AOT. Sui test superati si comportano in modo
identico; le differenze riguardano la segnalazione dei fallimenti e le prestazioni:

|  | Interprete (`--interp`) | AOT (`--aot`, predefinito) |
|--|-------------------------|----------------------------|
| Modalità di esecuzione del test | compila sorgente verificato → VBC | compila file → binario nativo → avvia processo |
| Segnalazione dei panic | enum `Panic` di Verum, diagnostica completa dell'interprete | codice di uscita + stdout/stderr catturati |
| `@property` | Supportato (l'unico livello che supporta il PBT — l'iniezione degli argomenti per iterazione richiede la costruzione di `Value` in-process) | effettua automaticamente il downgrade all'interprete |
| Copertura (`--coverage`) | n/d | strumentazione con contatore di ingresso per funzione (solo in memoria; nessuna esportazione di profili su disco) |
| Uso tipico | iterazione locale rapida, riproduzione di test instabili | CI, validazione di rilascio |

`--interp` — Se si selezionano più file di test, Verum di norma avvia un processo per ciascun file.

Sia `--interp` sia `--aot` vengono eseguiti direttamente contro l'archivio
precompilato della libreria standard incorporato nel binario `verum`
(`runtime.vbca` e `runtime.core_metadata`), perciò i binari autonomi dell'SDK
eseguono i test senza richiedere una directory sorgente `core/` adiacente.

Le esecuzioni con la stessa directory di stato condividono due posti tra `--interp` e `--aot`. Usa `--test-threads 1` per eseguire la suite in serie. Ogni richiesta di uno slot può attendere fino a 120 secondi. I file di blocco si trovano di norma in `~/.verum/state/test-workers`. Per cambiare la directory di stato, assegna un percorso assoluto a `VERUM_STATE_DIR`.

`verum test --interp` esegue il type-checking e compila il file di test
selezionato, la radice del cog (`src/lib.vr` o `src/main.vr`, se presente) e i
moduli fratelli di `src` che esso importa. Una funzione radice può usare un
tipo fratello nella propria firma, chiamare una funzione fratello o restituire
un valore calcolato con `@const`. Un'incompatibilità di tipo punta alla riga
errata, anche in una funzione fratello che il test non chiama mai. Anche una
radice malformata blocca il test prima dell'esecuzione. I test ignorati
selezionati con `--ignored` o `--include-ignored` attraversano la stessa
verifica.

I flag da riga di comando sono identici a quelli di `verum run`:

```bash
verum test --interp                  # Livello 0
verum test --aot                     # Livello 1 (predefinito)
verum test --tier interpret          # forma estesa, uguale a --interp
```

Puoi anche fissare il valore predefinito in `verum.toml`:

```toml
[codegen]
tier = "interpret"     # livello preferito per l'intero progetto

[test]
parallel = true        # esegue i test attivi su un pool rayon
timeout_secs = 30      # termina i test che superano questo limite
deny_warnings = true   # compila con -D warnings
coverage = false
```

## Filtraggio {#filtering}

Tutti gli idiomi di `cargo test` / libtest:

```bash
verum test --filter my_module        # corrispondenza per sottostringa sul nome
verum test --filter foo --exact      # richiede corrispondenza esatta
verum test --skip slow               # esclude per sottostringa (ripetibile)
verum test --include-ignored         # esegue anche le voci con @ignore
verum test --ignored                 # esegue SOLO le voci con @ignore
```

## Formati di output — `verum test` {#output-formats}

Un singolo flag cambia la presentazione; il runner raccoglie i risultati ed
emette la serializzazione scelta. I formati sono distribuiti in due gruppi:

**Per lettura umana** (predefinito `pretty`, alternativa `terse`):

```text
     Testing my_cog v0.1.0 (interpret)

running 4 tests (tier=interpret, parallel=false)
test arith.add        ... ok (0.21ms)
test arith.overflow   ... FAILED (0.35ms)
test math.commutative ... ok (0.24ms)
test math.unsupported ... ignored

failures:

  --- arith.overflow ---
  property failed after 1 iterations
    seed: 0x22e0bfe6f2e1b043
    original: (-6305485829015946)
    shrunk: (0) [1 shrink steps]
    error: AssertionFailed { message: "overflow", pc: 15 }
    replay: verum test --filter 'arith.overflow' -Z test.property_seed=0x22e0bfe6f2e1b043

test result: FAILED. 2 passed; 1 failed; 1 ignored; 4 total; finished in 4ms
```

**Per elaborazione automatica** — sopprime il preambolo ed emette un singolo
documento analizzabile:

| `--format …` | Destinatario |
|--------------|--------------|
| `json` | JSON delimitato da newline con un evento `suite`, un evento `test` nominato per ciascun risultato e un evento finale `summary`. |
| `junit` / `junit-xml` | JUnit XML 2.x — GitHub Actions, GitLab, Jenkins, CircleCI, Buildkite. |
| `tap` | TAP v13 con blocchi di errore YAML — meta-runner CI classici, toolchain Perl, `prove` e la maggior parte delle dashboard aziendali. |
| `sarif` | SARIF 2.1.0 — caricamenti per GitHub Code Scanning, dashboard di sicurezza di Azure DevOps, pipeline di aggregazione per analisi statica. |

Un test eseguito segnala il proprio `outcome` e `duration_ms`. Un rifiuto in
fase di compilazione ha esito `compile-error`. Il relativo campo `error`
contiene la motivazione del compilatore, inclusi codici e messaggi diagnostici
del sorgente quando disponibili. In caso di dichiarazioni di funzioni
conflittuali (ad esempio, quando un file di test ridichiara un helper già
definito in `src/main.vr`), sia `--interp` sia `--aot` riportano entrambe le
posizioni fisiche `file:line:column` nel sorgente sia nell'output `pretty` sia
in `json`, senza esporre identificatori interni di funzione.
`stdout` e `stderr` catturati compaiono quando non sono vuoti. Un fallimento
AOT isolato include `exit_code` o il `signal` Unix del processo di test quando
noto. Un worker che termina prima di produrre uno stato nativo del test
segnala la propria terminazione.

Esempio (abbreviato):

```bash
verum test --interp --format junit > target/test/results.xml
verum test --interp --format tap  | prove -
verum test --interp --format sarif > target/test/results.sarif
```

## Asserzioni {#assertions}

Da `core.base.panic` — importate automaticamente, senza alcuna cerimonia:

```verum
// Base
assert(cond, "optional message");
assert_eq(left, right);
assert_ne(left, right);

// Optional / Result
assert_some(value);
assert_none(value);
assert_ok(result);
assert_err(result);

// Aggiunte per test di qualità di riferimento
assert_approx_eq(left, right, 1e-9);              // Confronto Float (tolleranza posizionale)
assert_between(value, lo, hi);                    // intervallo inclusivo
assert_is_sorted(&list);                          // ordine crescente
assert_contains(&list, &needle);                  // appartenenza
```

Ogni asserzione va in panic in caso di fallimento con un prefisso di messaggio
stabile; il runner legge il risultante `InterpreterError.Panic` o il codice di
uscita 1 del processo e classifica il test come fallito.

:::caution{title="Usa catch_unwind per asserire i panic attesi"}
Per i test che si aspettano un panic, invoca direttamente `catch_unwind` invece
di chiamare `assert_panics`:

```verum
mount core.base.panic.{catch_unwind, PanicInfo};

let r: Result<Int, PanicInfo> = catch_unwind(|| withdraw(50, 100));
assert(r.is_err());
```

Il corpo della closure deve produrre un tipo di espressione concreto. Un blocco
che termina con un punto e virgola — `|| { something_bad(); }` — non vincola
il tipo di ritorno generico e viene rifiutato con
`expected '_', found 'Unit'`; termina i blocchi che restituiscono unit con un
`()` esplicito. Le trap a runtime come la divisione per zero interrompono
l'esecuzione invece di effettuare l'unwinding, quindi `catch_unwind` non le
intercetta.
:::

## Test basati su proprietà {#property-based-testing}

I test basati su proprietà accettano parametri tipizzati. L'harness sintetizza
generatori a partire dai tipi dei parametri (inclusi i **tipi di raffinamento**
— così `Int{ it > 0 && it < 1024 }` viene generato automaticamente entro i
limiti), esegue la funzione 256 volte per impostazione predefinita (`[test].proptest_cases = 256`) e riduce
(shrink) qualsiasi fallimento a un controesempio minimo.

```verum
@property
fn addition_is_commutative(x: Int, y: Int) {
    assert_eq(x + y, y + x);
}

@property(runs = 10_000)
fn bounded_square(x: Int{ it > 0 && it <= 100 }) {
    let y = x * x;
    assert_between(y, 1, 10_000);
}
```

La trattazione approfondita è nella propria pagina dedicata: **[Strumenti → Test
basati su proprietà](/it/docs/tooling/property-testing)**.

## Test parametrizzati {#parametrised-tests}

Ogni `@test_case` fornisce una riga di argomenti. Puoi omettere `@test`.
Il runner assegna a ciascuna riga un risultato separato, in modo che un'asserzione
fallita identifichi esattamente gli input coinvolti. Questo esempio definisce
quattro righe.

```verum
@test_case(0, 0, 0)
@test_case(1, 2, 3)
@test_case(-5, 5, 0)
@test_case(100, -50, 50)
fn add_table(a: Int, b: Int, expected: Int) {
    assert_eq(a + b, expected);
}
```

Salvando il file come `tests/prop_cases.vr`, `verum test --list` include le voci
da `prop_cases::add_table[0]` a `prop_cases::add_table[3]`.

Fornisci un letterale per ciascun parametro posizionale. Usa una funzione
separata per i test `@property`.

- I letterali interi devono rientrare sia nel tipo del parametro sia in
  eventuali suffissi espliciti. `Int` è con segno a 64 bit. Un parametro
  `UInt64` può accettare `9223372036854775808u64`. Un parametro `Byte` accetta
  valori da 0 a 255.
- I letterali in virgola mobile devono essere finiti. Un parametro `Float32` o
  un suffisso `f32` richiede inoltre un risultato finito in precisione singola.
- Usa `true` o `false` per `Bool`. Un parametro `Text` riceve il contenuto
  della stringa senza le virgolette esterne. Se un helper richiede `&Text`,
  accetta `input: Text` e passa `&input` all'helper all'interno del test.

Il rilevamento rifiuta argomenti mancanti, letterali fuori intervallo ed
espressioni come `1 + 2`. Una riga ignorata può restare fuori da un'esecuzione
normale. Il runner ne convalida gli argomenti quando elenchi i test, richiedi
la riga con nome esatto oppure la selezioni con `--ignored` o `--include-ignored`.
Gli errori di sintassi interrompono comunque il rilevamento.

Entrambi i livelli di esecuzione verificano i tipi della chiamata per ogni riga
selezionata. Per eseguire solo la terza riga sopra, usa
`verum test --exact --filter 'prop_cases::add_table[2]'`. Il filtraggio limita
quali chiamate genera il runner. Errori di tipo nei corpi delle funzioni attive
del file di test possono comunque impedire la compilazione.

## Copertura del codice {#coverage}

```bash
verum test --coverage
```

Strumenta ogni binario di test AOT con un array di contatori di ingresso per
funzione (`__verum_coverage_counters`) e stampa quante funzioni sono state
strumentate.

:::caution{title="Contatori solo in memoria (nessuna esportazione di profili su disco)"}
`--coverage` emette un array interno di contatori `__verum_coverage_counters`
che viene incrementato a ogni ingresso di funzione nel binario di test AOT
compilato, ma i contatori rimangono nella memoria del processo e non vengono
scritti su disco. La toolchain non genera file `.profraw` o `.profdata` per
`llvm-cov`.
:::

## Benchmark {#benchmarking}

`verum bench` è parallelo a `verum test`: rileva le funzioni `@bench` sotto
`src/`, `tests/`, `benches/`, compila ciascuna e le misura utilizzando la
convenzione di campionamento guidato da budget di Criterion.

```bash
verum bench                                            # valori predefiniti
verum bench --interp                                   # Livello 0
verum bench --filter hot_path                          # filtro
verum bench --warm-up-time 0.5 --measurement-time 3.0  # regola i budget
verum bench --save-baseline main
verum bench --baseline main --noise-threshold 2.0      # confronto regressioni
verum bench --format json | tee target/bench/latest.json
```

Ciascun benchmark riporta:

- **Mediana** (valore principale), **media**, **stddev**, **min**, **MAD**
  (deviazione mediana assoluta).
- **Intervallo di confidenza bootstrap al 95 %** per la mediana (1 000
  ricampionamenti) — stampato come `±X%` per distinguere se una regressione sia
  reale o rumore.
- **Soglie per outlier di Tukey** (1,5 × IQR e 3 × IQR) — riportate come
  conteggio (rapporto `N/M` tra outlier e campioni); non vengono scartate
  silenziosamente.

Le baseline sono file JSON sotto `target/bench/` e includono l'intero vettore
dei campioni, così da poter eseguire analisi offline arbitrarie.

Il rilevamento delle regressioni usa sia una soglia di rumore SIA la
sovrapposizione degli IC al 95 %: una variazione del valore principale inferiore
alla soglia OPPURE IC sovrapposti vengono segnalati come *noise*; solo le
variazioni non sovrapposte oltre la soglia vengono marcate come *slower* o
*faster*.

## Database delle regressioni (PBT) {#regression-database-pbt}

Quando una `@property` fallisce, il seed che ha prodotto il fallimento viene
salvato in `target/test/pbt-regressions.json`. Ogni esecuzione successiva
**riesegue prima quei seed** prima di estrarne di nuovi. Ne derivano due
proprietà utili:

1. **I test instabili diventano determinati.** Un fallimento da uno su un
   milione che ha colpito un seed specifico diventa ora un elemento permanente
   della suite di test finché non lo correggi.
2. **Pulizia automatica alla correzione.** Quando un seed rieseguito ora supera
   il test, il bug che aveva catturato è scomparso: la voce viene rimossa
   automaticamente dal database.

Ogni fallimento stampa un comando di replay su una riga:

```text
replay: verum test --filter 'my_mod.prop' -Z test.property_seed=0x…
```

Copialo e incollalo in un terminale per riprodurre il fallimento esatto, senza
dover scavare nella cronologia Git.

## Configurazione del progetto (`verum.toml`) {#project-configuration-verum-toml}

Chiavi relative ai test:

```toml
[test]
parallel = true              # pool di thread rayon per i test attivi
timeout_secs = 30            # 0 = nessun limite
deny_warnings = false        # -D warnings durante la build per singolo test
coverage = false             # copertura sempre attiva per questo progetto

[codegen]
tier = "aot"                 # livello predefinito per run/test/bench
```

Vedi **[Riferimento → `verum.toml`](/it/docs/reference/verum-toml)** per lo
schema completo del manifest.

## Panoramica delle funzionalità {#capability-overview}

Un riepilogo per funzionalità del runner di test e benchmark:

| Funzionalità | Cosa offre |
|--------------|------------|
| `@test`, `@test_case`, `@property` | Tre forme di test — singolo, parametrizzato, randomizzato — gestite da un'unica CLI |
| Asserzioni estese | `assert_approx_eq`, `assert_between`, `assert_is_sorted`, `assert_contains`, oltre a `catch_unwind` per i panic attesi — ciascuna stampa diagnostica strutturale, non solo *"assertion failed"* |
| Runner di proprietà | Shrinking integrato in stile Hedgehog, generatori guidati dai tipi di raffinamento, replay basato su seed, database delle regressioni con pulizia automatica |
| Integrazione CI | Formati di output JUnit XML, TAP v13, SARIF 2.1.0, NDJSON — tutti con schemi stabili |
| Copertura | `verum test --coverage` strumenta i binari di test AOT con contatori di ingresso per funzione (solo in memoria; nessuna esportazione di profili su disco) |
| Harness di benchmark | Budget di tempo in stile Criterion, IC bootstrap al 95 %, classificazione degli outlier di Tukey, salvataggio / caricamento / confronto delle baseline |
