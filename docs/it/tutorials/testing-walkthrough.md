---
sidebar_position: 12
title: Guida pratica ai test
description: "Documentazione di Verum: Guida pratica ai test."
locale: "it"
canonicalId: "tutorials/testing-walkthrough"
canonicalSha256: "25751323b195cc18"
slug: "/it/docs/tutorials/testing-walkthrough"
---

# Guida pratica ai test — da zero a una suite matura {#testing-walkthrough-from-zero-to-a-mature-suite}

Un tutorial pratico: costruiremo un piccolo cog di utilità per il testo
e faremo crescere la sua suite di test da una banale asserzione fino a
test basati su proprietà, casi parametrizzati, blocco delle regressioni,
benchmark e output per la CI. Ogni frammento compila con il binario
`verum` distribuito — nessuna sintassi ipotetica.

Se preferisci il riferimento invece del percorso guidato, passa a
**[Strumenti → Testing](/it/docs/tooling/testing)**.

## Avvio rapido {#quick-start}

Esegui una verifica autonoma di utilità per il testo che mostra sia asserzioni
concrete sia una proprietà di idempotenza prima di creare lo scaffold completo
di un progetto `verum test`:

```verum
fn slugify(input: &Text) -> Text {
    input.trim().to_lowercase().replace(" ", "-")
}

fn main() {
    assert_eq(slugify(&"  Hello Verum  "), "hello-verum");
    assert_eq(slugify(&"Quick Start"), "quick-start");
    // Idempotence property: slugify(slugify(s)) == slugify(s)
    let once = slugify(&"Refinement Types");
    assert_eq(slugify(&once), once);
    print(f"testing-walkthrough ok: {once}");
}
```

## Configurazione iniziale {#setup}

```bash
verum new tx --lib --profile application
cd tx
```

Costruiremo una piccola libreria per la manipolazione del testo: `reverse`,
`is_palindrome`, `title_case`. Sostituisci `src/lib.vr` con:

```verum
// src/lib.vr
public fn reverse(s: &Text) -> Text {
    let mut chars: List<Char> = [];
    for c in s.chars() {
        chars.push(c);
    }
    chars.reverse();
    let mut out = Text.with_capacity(s.len());
    for c in chars.iter() {
        out.push(*c);
    }
    out
}

public fn is_palindrome(s: &Text) -> Bool {
    let r = reverse(s);
    *s == r
}

public fn title_case(s: &Text) -> Text {
    let mut out = Text.new();
    let mut start_of_word = true;
    for c in s.chars() {
        if c.is_whitespace() {
            out.push(c);
            start_of_word = true;
        } else if start_of_word && !c.is_uppercase() {
            out.push(c.to_uppercase());
            start_of_word = false;
        } else {
            out.push(c.to_lowercase());
            start_of_word = false;
        }
    }
    out
}
```

Nota il sottile bug nascosto in `title_case`: abbiamo cercato di saltare
la conversione in maiuscolo per i caratteri che sono già maiuscoli, il
che li manda nel ramo `else` e li converte invece in minuscolo. Al
passo 4 il property-based testing lo troverà e lo ridurrà automaticamente.

Rimuovi il file generato `tests/lib_test.vr` prima di aggiungere i nostri
file di test.

## Passo 1 — il primo `@test` {#step-1-the-first-test}

Crea `tests/reverse.vr`:

```verum
// tests/reverse.vr
mount tx.lib.{reverse};

@test
fn reverse_hello() {
    assert_eq(reverse(&"hello"), "olleh");
}
```

Eseguilo:

```bash
$ verum test
     Testing tx v0.1.0 (aot)

running 1 test (tier=aot, threads=2)
test reverse::reverse_hello ... ok

test result: ok. 1 passed; 0 failed; 0 ignored; 1 total
```

Due cose da sapere:

- Il runner ha individuato `reverse_hello` grazie all'attributo `@test`,
  nominandolo `reverse::reverse_hello` (`file::fn`).
- Il livello AOT predefinito compila un binario nativo per ciascun file
  di test. Per un ciclo rapido di iterazione locale usa `--interp`:

```bash
$ verum test --interp
test reverse::reverse_hello ... ok
```

## Passo 2 — molti casi con `@test_case` {#step-2-many-cases-with-testcase}

Potremmo scrivere `reverse_world`, `reverse_empty`, … come funzioni
separate. Meglio: impilare `@test_case` su un'unica funzione e lasciare
che il runner li espanda.

```verum
@test
@test_case("",        "")
@test_case("a",       "a")
@test_case("ab",      "ba")
@test_case("hello",   "olleh")
@test_case("racecar", "racecar")
fn reverse_table(input: Text, expected: Text) {
    assert_eq(reverse(&input), expected);
}
```

Ogni caso diventa un proprio nome di test:

```text
test reverse::reverse_table[0] ... ok
test reverse::reverse_table[1] ... ok
test reverse::reverse_table[2] ... ok
test reverse::reverse_table[3] ... ok
test reverse::reverse_table[4] ... ok
```

Se la riga 3 fallisce, vedi `reverse::reverse_table[3] ... FAILED` —
non devi leggere il dettaglio dell'errore per sapere quale riga è rotta.
Confronta questo approccio con l'anti-pattern di un unico grande ciclo
`for`: il primo fallimento interrompe il ciclo e nasconde tutte le righe
successive.

Il filtraggio di una singola riga funziona con l'uguaglianza esatta
della stringa:

```bash
verum test --filter "reverse::reverse_table[3]" --exact
```

## Passo 3 — il primo test di proprietà {#step-3-the-first-property-test}

Notiamo che `reverse(reverse(x)) == x` *per ogni Text*. Questa è una
proprietà — lascia che l'harness generi input casuali (256 per
impostazione predefinita, configurabili tramite `[test].proptest_cases`
in `verum.toml`):

```verum
mount tx.lib.{reverse};

@property
fn reverse_is_involutive(s: Text) {
    assert_eq(reverse(&reverse(&s)), s);
}
```

```bash
$ verum test --interp --filter reverse_is_involutive
test reverse::reverse_is_involutive ... ok
```

L'harness genera stringhe casuali dal generatore `Text` (caratteri ASCII
stampabili oltre a codepoint Unicode multi-byte).

Se desideri un'esplorazione più approfondita:

```verum
@property(runs = 10_000)
fn reverse_is_involutive(s: Text) {
    assert_eq(reverse(&reverse(&s)), s);
}
```

## Passo 4 — trovare un bug con il PBT {#step-4-find-a-bug-with-pbt}

Ora testa `is_palindrome` e `title_case`. Crea `tests/props.vr`:

```verum
// tests/props.vr
mount tx.lib.{reverse, is_palindrome, title_case};

@property
fn palindrome_after_reverse(s: Text) {
    if is_palindrome(&s) {
        assert_eq(reverse(&s), s);
    }
}

@property
fn title_case_idempotent(s: Text) {
    let t1 = title_case(&s);
    let t2 = title_case(&t1);
    assert_eq(t1, t2);
}
```

Esegui:

```bash
$ verum test --interp
     Testing tx v0.1.0 (interpret)

running 9 tests (tier=interpret, threads=16)
test reverse::reverse_hello                   ... ok
test reverse::reverse_table[0]                ... ok
test reverse::reverse_table[1]                ... ok
test reverse::reverse_table[2]                ... ok
test reverse::reverse_table[3]                ... ok
test reverse::reverse_table[4]                ... ok
test reverse::reverse_is_involutive           ... ok
test props::palindrome_after_reverse          ... ok
test props::title_case_idempotent             ... FAILED

failures:

  --- props::title_case_idempotent ---
  property failed after 4 iterations
  seed: 0x81940c8c2cace531
  original: ("c6 2A1.l`G(QmXVI")
  shrunk: ("c") [9 shrink steps]
  error: AssertionFailed { message: "assertion failed: left != right\n  left:  C6 2a1.l`g(qmxvi\n  right: c6 2a1.l`g(qmxvi", ... }
  replay: verum test --exact --filter 'props::title_case_idempotent' -Z test.property_seed=0x81940c8c2cace531

test result: FAILED. 8 passed; 1 failed; 0 ignored; 9 total
```

L'harness ha:

1. Estratto stringhe casuali finché una non ha violato la proprietà (iterazione 4).
2. Ridotto (shrunk) l'input fallito di 16 caratteri fino a un singolo carattere `("c")`.
3. Salvato il seed in `target/test/pbt-regressions.json`.
4. Stampato un comando su una riga per il replay.

Ispeziona il seed salvato:

```bash
$ cat target/test/pbt-regressions.json
{
  "schema": "verum-pbt-regressions/v1",
  "entries": [
    {
      "test": "props::title_case_idempotent",
      "seed": "0x81940c8c2cace531",
      "first_seen": "2026-01-15T08:11:33+00:00",
      "shrunk_input": "(\"c\")"
    }
  ]
}
```

Esegui il commit di questo file. D'ora in poi ogni esecuzione in CI
**rieseguirà prima questo seed**; se il bug dovesse mai ripresentarsi,
la tua suite lo intercetterà immediatamente.

## Passo 5 — correggere il bug e osservare la pulizia del DB {#step-5-fix-the-bug-watch-the-db-prune}

L'input ridotto `("c")` espone subito il difetto: il primo passaggio
trasforma `"c"` in `"C"`, e al secondo passaggio `start_of_word && !c.is_uppercase()`
è `false`, così il ramo `else` riporta `"C"` in minuscolo a `"c"`.
Correggi `title_case` in `src/lib.vr`:

```verum
public fn title_case(s: &Text) -> Text {
    let mut out = Text.new();
    let mut start_of_word = true;
    for c in s.chars() {
        if c.is_whitespace() {
            out.push(c);
            start_of_word = true;
        } else if start_of_word {
            out.push(c.to_uppercase());
            start_of_word = false;
        } else {
            out.push(c.to_lowercase());
        }
    }
    out
}
```

Esegui di nuovo:

```bash
$ verum test --interp --filter title_case
test props::title_case_idempotent ... ok
```

Il seed dal DB delle regressioni è stato rieseguito per primo (ancora
fissato sul seed che falliva), la correzione lo ha superato e la voce
viene **rimossa automaticamente**:

```bash
$ cat target/test/pbt-regressions.json
{ "schema": "verum-pbt-regressions/v1", "entries": [] }
```

Il DB conserva solo i seed *attualmente in fallimento*. Le correzioni
dei bug non richiedono alcuna manutenzione manuale.

## Passo 6 — generatori guidati da tipi di raffinamento delimitati {#step-6-bounded-refinement-driven-generators}

Aggiungi un test limitato sulla lunghezza:

```verum
@property
fn reverse_preserves_length(s: Text) {
    assert_eq(reverse(&s).len(), s.len());
}
```

È già molto conciso. Ma supponi di voler testare una funzione che
*richiede* input piccoli. I tipi di raffinamento alimentano il generatore:

```verum
fn fast_path_only(n: Int{ it >= 1 && it <= 64 }) -> Int {
    // Ottimizzato manualmente per n piccolo; limiti verificati dal tipo.
    n * n
}

@property
fn small_squares_in_bound(n: Int{ it >= 1 && it <= 64 }) {
    let y = fast_path_only(n);
    assert_between(y, 1, 4096);
}
```

Il generatore legge `Int{ it >= 1 && it <= 64 }` ed emette valori in
quell'intervallo; anche lo shrinker rimane all'interno del vincolo. Zero
codice ripetitivo.

## Passo 7 — fissare una regressione con `seed` {#step-7-locking-down-a-regression-with-seed}

Supponi che il bug di `title_case` si sia ripresentato durante un
refactoring. Dopo averlo corretto, vuoi che il seed storico *esatto*
rimanga salvato per sempre nella suite:

```verum
// Test di regressione — caratteri iniziali di parola in maiuscolo in title_case
@property(seed = 0x81940c8c2cace531)
fn title_case_idempotent_regression(s: Text) {
    let t1 = title_case(&s);
    let t2 = title_case(&t1);
    assert_eq(t1, t2);
}
```

Con `seed` impostato, l'harness esegue *esattamente una iterazione* su
quel seed. È di fatto un `@test` con un input storico documentato.

## Passo 8 — scegliere intenzionalmente il livello di esecuzione {#step-8-pick-a-tier-on-purpose}

Il livello predefinito è AOT. Usa `--interp` per un feedback rapido durante
lo sviluppo, `--aot` per la build eseguita dalla CI:

```bash
verum test --interp                       # ciclo di sviluppo
verum test --interp --filter title_case   # focus su una singola area
verum test --aot                          # controllo pre-merge
verum test --aot --coverage               # strumenta i contatori di ingresso per singola funzione
```

`--coverage` strumenta i binari di test AOT con contatori di ingresso per
singola funzione e segnala quante funzioni sono state strumentate
(l'esportazione verso formati esterni come `.profraw` / `llvm-cov` non è
ancora implementata). I test di proprietà vengono **sempre** eseguiti
tramite l'interprete, indipendentemente da `--tier` — consulta
**[Strumenti → Property testing](/it/docs/tooling/property-testing#how-a-property-is-run)**.

## Passo 9 — integrare il tutto nella CI {#step-9-wire-it-into-ci}

```yaml
# .github/workflows/test.yml
name: tests
on: [push, pull_request]
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: verum-lang/setup-verum@v1
      - run: verum test --aot --format junit > target/test/results.xml
      - uses: dorny/test-reporter@v1
        if: always()
        with:
          name: Verum tests
          path: target/test/results.xml
          reporter: java-junit
```

Per Code Scanning (i fallimenti compaiono direttamente nei diff delle PR):

```yaml
      - run: verum test --aot --format sarif > results.sarif
      - uses: github/codeql-action/upload-sarif@v3
        with: { sarif_file: results.sarif }
```

Per infrastrutture compatibili con TAP:

```bash
verum test --aot --format tap | prove -e cat -
```

Non dimenticare di eseguire il commit di `target/test/pbt-regressions.json` —
è un piccolo file JSON che blocca per sempre nella suite ogni fallimento
storico del PBT.

## Passo 10 — scrivere un benchmark {#step-10-write-a-benchmark}

Per misurare il costo di `reverse`, eseguilo ripetutamente sullo stesso
input e confronta i risultati tra una modifica e l'altra. `verum bench`
invoca ripetutamente ciascuna funzione `@bench` priva di argomenti nelle
fasi di warm-up e di misurazione:

```verum
// benches/reverse_bench.vr
mount tx.lib.{reverse};

const ITERS: Int = 10_000;

@bench
fn reverse_short() {
    let mut n: Int = 0;
    while n < ITERS {
        let _ = reverse(&"hello");
        n = n + 1;
    }
}

@bench
fn reverse_long() {
    let mut n: Int = 0;
    while n < ITERS {
        let _ = reverse(&"a long enough string that the inner loop dominates");
        n = n + 1;
    }
}
```

```bash
$ verum bench --aot --warm-up-time 0.5 --measurement-time 1.5
```

Salva una baseline prima dell'ottimizzazione:

```bash
verum bench --aot --save-baseline pre-opt
```

Dopo la modifica, confronta con essa:

```bash
verum bench --aot --baseline pre-opt --noise-threshold 5.0
```

L'harness segnala una regressione solo quando la variazione supera il 5 % E
gli intervalli di confidenza al 95 % della corsa attuale e della baseline
non si sovrappongono — entrambe le condizioni devono valere, così singole
esecuzioni rumorose non generano falsi allarmi.

## Passo 11 — eseguire il debug di un fallimento specifico {#step-11-debugging-a-specific-failure}

Il seed stampato a ogni fallimento rende il debug un comando su una riga:

```bash
verum test --exact --filter 'props::title_case_idempotent' \
  -Z test.property_seed=0x81940c8c2cace531
```

Procedi ulteriormente con l'interprete interattivo — stampa i valori
intermedi, restringi il campo:

```verum
@property(seed = 0x81940c8c2cace531)
fn title_case_idempotent_repro(s: Text) {
    let t1 = title_case(&s);
    print(f"first pass: {t1:?}");          // singola iterazione -> sicuro da stampare
    let t2 = title_case(&t1);
    print(f"second pass: {t2:?}");
    assert_eq(t1, t2);
}
```

```bash
verum test --interp --filter repro --nocapture
```

`--nocapture` consente alle stampe di raggiungere il terminale.

## Passo 12 — riepilogo dei comandi essenziali {#step-12-summary-of-muscle-memory}

| Attività | Comando |
|----------|---------|
| Feedback locale rapido | `verum test --interp` |
| Un solo test | `verum test --interp --filter foo` |
| Replay di un singolo fallimento di proprietà | `verum test --exact --filter 'suite::test' -Z test.property_seed=0x…` |
| Pre-merge | `verum test --aot` |
| Elenca i test individuati | `verum test --list` |
| Esegui solo quelli ignorati | `verum test --ignored` |
| Tutti inclusi gli ignorati | `verum test --include-ignored` |
| CI: JUnit | `verum test --aot --format junit > results.xml` |
| CI: SARIF | `verum test --aot --format sarif > results.sarif` |
| Copertura | `verum test --aot --coverage` |
| Salva baseline dei benchmark | `verum bench --aot --save-baseline main` |
| Confronto rispetto alla baseline | `verum bench --aot --baseline main` |

## Prossimi passi {#what-next}

- **[Strumenti → Testing](/it/docs/tooling/testing)** — riferimento completo.
- **[Strumenti → Property testing](/it/docs/tooling/property-testing)** — approfondimento su generatori e shrinker.
- **[Guide → Buone pratiche di testing](/it/docs/guides/testing-best-practices)** — convenzioni di progettazione, anti-pattern.
- **[Riferimento → Comandi CLI](/it/docs/reference/cli-commands#verum-test)** — ogni flag.
- **[Riferimento → Registro degli attributi](/it/docs/reference/attribute-registry#testing)** — ogni attributo.