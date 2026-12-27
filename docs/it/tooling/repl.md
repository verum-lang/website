---
sidebar_position: 6
title: REPL
description: "Sessione interattiva da terminale per Verum supportata dal type checker completo, dalla libreria standard, dal preludio per gli script e dall'interprete VBC."
locale: "it"
canonicalId: "tooling/repl"
canonicalSha256: "703157d07efc84f1"
slug: "/it/docs/tooling/repl"
---

# REPL {#repl}

`verum repl` fornisce una sessione interattiva da terminale supportata
dalla pipeline di compilazione completa di Verum, dalla libreria
standard incorporata, dal preludio per gli script caricato su richiesta e
dall'interprete VBC (bytecode Verum). Usare
[Studio](/it/docs/tooling/studio) quando si desidera un'area di lavoro
grafica con navigazione del progetto, diagnostica nell'editor e
risultati registrati.

## Avvio rapido {#quick-start}

Esegui questa funzione autonoma in un file oppure incolla `fib` direttamente in
`verum repl` per valutare espressioni interattive:

```verum
fn fib(n: Int) -> Int {
    let mut a = 0;
    let mut b = 1;
    for _ in 0..n {
        let next = a + b;
        a = b;
        b = next;
    }
    a
}

fn main() {
    assert_eq(fib(0), 0);
    assert_eq(fib(10), 55);
    print(f"repl ok: fib(10)={fib(10)}");
}
```

## Avvio {#launching}

```bash
verum repl
```

Inserire espressioni, binding o dichiarazioni direttamente al prompt:

```text
verum[1]> 1 + 2 * 3
7
verum[2]> let xs = [10, 20, 30]
✓ bound xs
verum[3]> xs.len() * 10
30
verum[4]> :type xs
xs : List<Int>
verum[5]> fn twice(value: Int) -> Int { value * 2 }
✓ 1 item(s) defined
verum[6]> twice(21)
42
verum[7]> :quit
Goodbye!
```

Le espressioni pure valutano e mostrano automaticamente il proprio
valore. Le chiamate di output esplicite (`print(...)`, `println(...)`) e
le istruzioni di controllo del flusso vengono eseguite senza stampa
duplicata.

## Espressioni, binding e ridefinizione {#expressions-bindings-and-redefinition}

- **Binding a runtime persistenti**: i binding `let` (`let x = ...`,
  `let mut count = 0`) persistono tra un prompt e l'altro per qualsiasi
  valore a runtime (`List`, `Map`, `Text`, record, closure e valori
  estratti con `?`) senza richiedere annotazioni di tipo. Reinserire
  `let x = ...` oscura in modo pulito il binding precedente.
- **Dichiarazioni ridefinibili**: gli elementi top-level `fn`, `type`,
  `protocol`, `const`, `static`, `implement`, `context` e `mount`
  persistono tra i prompt. Ridefinire un elemento `fn`, `type`,
  `protocol`, `const` o `static` con nome sostituisce in modo pulito la
  definizione precedente invece di produrre un errore di simbolo
  duplicato.
- **Gli input falliti non corrompono la sessione**: un errore di
  sintassi, di tipo o a runtime esegue il rollback della cella fallita
  preservando tutti i binding e le dichiarazioni validi precedenti.
- **Preludio per script su richiesta**: gli helper per lo scripting
  (`args`, `env`, `read_file`, `write_file`, `json`, `toml`, `Regex`,
  `sh#"..."`, `glob`, `Duration`, `Instant`, `Http1Client`) sono
  disponibili automaticamente senza istruzioni `mount` manuali.

## Modifica interattiva e input su più righe {#interactive-editing-and-multi-line-input}

Sui terminali Unix interattivi, `verum repl` offre modifica della riga
integrata:

- **Cursore e modifica della riga**: frecce Sinistra/Destra, Inizio
  (`Ctrl-A`), Fine (`Ctrl-E`), Backspace, Canc, cancella fino alla fine
  (`Ctrl-K`), cancella fino all'inizio (`Ctrl-U`), cancella parola
  (`Ctrl-W`), pulisci schermo (`Ctrl-L`) e annulla riga (`Ctrl-C`).
- **Cronologia persistente**: le frecce Su/Giù sfogliano la cronologia
  dei comandi salvata tra le sessioni in `~/.verum/repl_history`.
- **Completamento con Tab**: completa i `:commands`, le parole chiave di
  Verum, i nomi del preludio per script e i binding o le dichiarazioni
  attive nella sessione.
- **Ripiego non-TTY**: quando stdin proviene in pipe da un file o da un
  comando shell, la REPL passa automaticamente alla lettura semplice per
  righe senza sequenze di escape.

Il prompt passa a `...` finché restano aperte parentesi tonde `()`,
quadre `[]` o graffe `{}` (ignorando i delimitatori dentro i letterali
stringa e i commenti). Usare `:clear` o `Ctrl-C` per scartare un buffer
su più righe in sospeso.

## Comandi (`:`) {#commands}

| Comando | Azione |
| --- | --- |
| `:help`, `:h` | Mostra la guida ai comandi e gli esempi. |
| `:quit`, `:q`, `:exit` | Esce dalla sessione REPL e salva la cronologia. |
| `:type`, `:t <expr>` | Inferisce e mostra il tipo Verum di `<expr>` usando il type checker. |
| `:load`, `:l <file>` | Analizza, valida e carica nella sessione le dichiarazioni da un file `.vr`. |
| `:time <expr>` | Valuta `<expr>` e riporta le durate di compilazione e di esecuzione. |
| `:bindings`, `:b` | Elenca i `mount`, le dichiarazioni e i binding `let` attivi nella sessione. |
| `:history` | Stampa la cronologia recente dei comandi della sessione. |
| `:source` | Stampa il sorgente assemblato della sessione. |
| `:status` | Mostra il riepilogo della pipeline e della sessione. |
| `:clear`, `:c` | Scarta il buffer su più righe in sospeso. |
| `:reset`, `:r` | Cancella tutti i binding, le dichiarazioni e l'input in sospeso della sessione. |

Una valutazione riuscita nella REPL è un'evidenza di esecuzione a
runtime, non una prova formale. Usare la
[verifica da CLI](../verification/gradual-verification.md) per
verificare formalmente i contratti delle funzioni.

## Opzioni CLI e sovrascritture delle funzionalità del linguaggio {#cli-options-and-language-feature-overrides}

```bash
verum repl [--preload FILE] [--skip-verify] [LANGUAGE_FEATURE_FLAGS...]
```

| Flag | Effetto |
| --- | --- |
| `--preload FILE` | Analizza, valida e carica le dichiarazioni da `FILE` prima di mostrare il primo prompt. |
| `--skip-verify` | Avvia la sessione in modalità di verifica a runtime anziché in modalità di verifica automatica, saltando lo scarico statico delle prove per un'iterazione interattiva più rapida. |
| `--tier interpret\|aot\|check` | Sovrascrive `[codegen].tier`. |
| `--cbgr managed\|checked\|mixed\|unsafe` | Sovrascrive `[runtime].cbgr_mode`. |
| `--scheduler single_threaded\|multi_threaded\|work_stealing` | Sovrascrive `[runtime].async_scheduler`. |
| `--gpu` / `--no-gpu`, `--gpu-backend metal\|cuda\|rocm\|vulkan\|auto` | Attiva/disattiva la generazione di codice GPU e seleziona il backend. |
| `--no-refinement`, `--no-cubical`, `--no-dependent`, `--universe-poly` | Attiva/disattiva i gate delle funzionalità del sistema di tipi (`[types]`). |
| `--no-unsafe`, `--capabilities`, `--mls public\|secret\|top_secret` | Sovrascrive i vincoli di sicurezza (`[safety]`). |
| `--no-compile-time`, `--no-derive` | Disabilita la valutazione a tempo di compilazione o l'espansione di `@derive(...)` (`[meta]`). |
| `--dap` / `--no-dap`, `--dap-port PORT` | Configura i flag di integrazione DAP (`[debug]`). |
| `-Z KEY=VAL` / `--set KEY=VAL` | Sovrascrittura ripetibile in stile manifest applicata sopra i flag ad alto livello (ad esempio `-Z types.universe_polymorphism=true` o `-Z runtime.cbgr_mode=checked`). |

`verum repl` sintetizza un insieme base di funzionalità del profilo Application
e applica eventuali flag ad alto livello seguiti dalle sovrascritture `-Z` (in
caso di conflitto vince `-Z`).

## Precaricamento di file {#preloading-files}

Caricare dichiarazioni prima del primo prompt con `--preload`, oppure
dinamicamente dentro una sessione con `:load`:

```bash
verum repl --preload helpers.vr --skip-verify
```

```text
verum[1]> :load helpers.vr
✓ Preloaded: helpers.vr
```

## Eseguire script fuori dalla REPL {#running-scripts-outside-the-repl}

Per one-liner, pipeline su stdin o script su file senza entrare in una
sessione interattiva, usare `verum -e '<expr>'`, `verum -`,
`verum script.vr` o `verum watch script.vr`. Vedere
[modalità script](../getting-started/script-mode.md) e
[La tua prima ora](../getting-started/first-hour.md).

## Vedi anche {#see-also}

- [Studio](./studio.md)
- [Riferimento CLI](../reference/cli-commands.md)
- [Modalità script](../getting-started/script-mode.md)
