---
sidebar_position: 1
title: FAQ
description: "Risposte alle domande che ti sei posto prima di installare."
locale: "it"
canonicalId: "guides/faq"
canonicalSha256: "6693dc85d640b143"
slug: "/it/docs/guides/faq"
---

# Domande frequenti {#frequently-asked-questions}

## Avvio rapido {#quick-start}

Combina un tipo di raffinamento (`MetricValue`), collezioni semantiche
(`List<T>`) e riferimenti in prestito predefiniti di Livello 0
(`&List<MetricValue>`) in un esempio minimo eseguibile:

```verum
type MetricValue is Int { self >= 0 };

fn total_cost(items: &List<MetricValue>) -> Int {
    let mut sum = 0;
    for item in items {
        sum += *item;
    }
    sum
}

fn main() {
    let items: List<MetricValue> = List.from([10, 20, 12]);
    assert_eq(total_cost(&items), 42);
    print(f"faq ok: total={total_cost(&items)}");
}
```

## Linguaggio {#language}

### Qual è la stabilità attuale? {#what-is-the-current-stability}

L'insieme di funzionalità fondamentali documentato è implementato ed
esercitato dalla suite di conformità: tipi di raffinamento, tipi dipendenti,
cubical HoTT, verifica SMT, interprete VBC e AOT LLVM sono tutti distribuiti
in un unico binario `verum`. Restano aspetti da rifinire attorno alle
funzionalità più recenti (normalizzazione cubica, MLIR GPU). Aspettati gli
attriti tipici di un'adozione iniziale.

### Quanto è veloce? {#how-fast-is-it}

Le build AOT LLVM mantengono una **soglia di parità con il C nativo (1×)** —
un carico di lavoro che gira sotto la parità è trattato come un difetto da
colmare, non come un intervallo da accettare. Il
[modello di riferimenti CBGR](/it/docs/language/cbgr) ha un obiettivo di
progetto **< 15 ns** per le dereferenziazioni di Livello 0 non promosse —
impercettibile nella maggior parte del codice e completamente eliminato (`0 ns`)
dove l'analisi di escape promuove i riferimenti a `&checked T`.

### Posso usarlo per sviluppo embedded / bare-metal? {#can-i-use-it-for-embedded-bare-metal-work}

Sì. La libreria standard separa i target freestanding e minimali tramite
`@cfg(runtime = "embedded")` (solo stack, senza heap) e
`@cfg(runtime = "none")` (nessun runtime, `core/sys/no_runtime.vr`); in
`verum.toml`, `[runtime]` configura il comportamento del runtime (`cbgr_mode`,
`async_scheduler`, `heap_policy`, ecc.) anziché accettare una chiave stringa
`runtime = "..."` — vedi
[Livelli e profili di runtime](/it/docs/architecture/runtime-tiers#axis-3-runtime-profiles)
per la matrice esatta dei profili e le attuali limitazioni del selettore CLI.
I programmi AOT generati richiedono syscall dirette su Linux/FreeBSD,
libSystem su macOS, kernel32/ntdll su Windows e strutture bare-metal per i
target embedded. Rimangono lacune nell'implementazione nativa; consulta lo
[stato AOT senza libc](/it/docs/architecture/no-libc-architecture)
prima di affidarti a un artefatto per un deploy freestanding. La CLI host e
l'interprete hanno un requisito separato di compatibilità su OS pulito e
possono usare libc.

### Ha la garbage collection? {#does-it-have-garbage-collection}

No. CBGR (riferimenti generazionali basati su capability) è il modello di
memoria: ownership univoca (`Heap<T>`), condivisione con conteggio dei
riferimenti atomico (`Shared<T>`) e riferimenti in prestito (`&T`) dotati di
un contatore generazionale verificato alla dereferenziazione (`< 15 ns` come
obiettivo di progetto, oppure `0 ns` quando promosso dall'analisi di escape).
Nessuna pausa di GC.

### E per quanto riguarda async? {#what-about-async}

Di prima classe: `async fn`, `.await`, executor work-stealing, canali asincroni,
broadcast e semafori, concorrenza strutturata tramite `nursery` e `select` come
espressione con parola chiave dedicata (insieme a `Mutex` e `RwLock` sincroni
in `core.sync`). Vedi
[async](/it/docs/stdlib/async).

### Funziona su Windows / macOS / Linux? {#does-it-work-on-windows-macos-linux}

Su tutti e tre, oltre a WASM, embedded e no-runtime. I target iOS e Android
non sono ancora supportati.

---

## Verifica {#verification}

### È un dimostratore di teoremi? {#is-this-a-theorem-prover}

È *in grado* di eseguire dimostrazioni a livello di theorem prover (vedi
[prove](/it/docs/verification/proofs)), ma non sei obbligato a usarle.
La maggior parte del codice usa [tipi di raffinamento](/it/docs/language/refinement-types) +
`@verify(formal)`, che all'uso risulta come un "controllo dei tipi molto forte",
non come "dimostrazione di teoremi".

### Devo dimostrare tutto? {#do-i-have-to-prove-everything}

No. La verifica è uno [spettro graduale](/it/docs/foundations/gradual-verification).
I profili `application` e `systems` usano `runtime` come valore predefinito
(mentre il profilo `research` usa `formal` in `dev`/`test` e `certified` in
`release`, e `[verify].default_strategy` usa `"formal"` come predefinito).
Attivi `@verify(static)`, `@verify(formal)` o livelli superiori solo dove
conta davvero.

### Quale risolutore SMT utilizza? {#which-smt-solver-does-it-use}

Lo strato del linguaggio è agnostico rispetto al backend. La toolchain
include adattatori di risoluzione dietro il router di capability — teorie
diverse (LIA / bitvector / array rispetto a stringhe, aritmetica non lineare,
SyGuS, ricerca di modelli finiti) vengono instradate verso adattatori diversi;
`@verify(thorough)` esegue una validazione incrociata tra essi.
Vedi [Instradamento SMT](/it/docs/verification/smt-routing).

### Cosa succede quando il risolutore va in timeout? {#what-happens-when-the-solver-times-out}

Il valore predefinito è 10 s per obbligo di verifica (`solver_timeout_ms = 10000`).
Al timeout, il fallback riprova con un altro risolutore. È configurabile in
`verum.toml [verify]` tramite `solver_timeout_ms` e tramite profili con nome
`[verify.profiles.<name>]` (selezionati con `--verify-profile <name>`; nota
che `[verify.modules.*]` viene analizzato come predisposizione futura e non è
ancora collegato al dispatch).

### Posso verificare le prove di una libreria esterna senza ri-verificare? {#can-i-check-proofs-of-an-external-library-without-re-verifying}

Sì — proof-carrying code. Un archivio VBC incorpora i `ProofCertificate`
per i propri obblighi; chi lo utilizza verifica il pacchetto offline senza
eseguire l'intero compilatore. Vedi
[proof → PCC](/it/docs/stdlib/proof#proof-carrying-code-pcc-vr).

---

## Tipi {#types}

### I tipi di raffinamento hanno davvero costo zero a runtime? {#do-refinement-types-really-have-zero-runtime-cost}

Sì. Ogni raffinamento viene cancellato dopo il type checking. A runtime il
valore è semplicemente un `Int` (o qualunque sia il tipo base).

### Posso usarli per la modellazione del dominio? {#can-i-use-them-for-domain-modelling}

È il loro uso principale:

```verum
type Port        is Int     { 1 <= self && self <= 65535 };
type AsciiToken  is Text    { self.len() > 0 && self.is_ascii() };
type NonEmpty<T> is List<T> { self.len() > 0 };
```

Per formati completi con espressioni regolari come gli indirizzi email,
valida al confine con `core.text.regex.Regex.new` e avvolgi il risultato in un
newtype. Vedi [pattern di raffinamento](/it/docs/cookbook/refinements).

### Qual è la differenza tra `List<T>` e `Vec<T>`? {#what-s-the-difference-between-list-and-vec}

Non esiste `Vec`. [Onestà semantica](/it/docs/foundations/semantic-honesty):
i tipi descrivono il significato, non il layout in memoria. `List<T>` esprime
il concetto di collezione ordinata. L'implementazione predefinita è un buffer
contiguo espandibile; in futuro potrebbe cambiare senza richiedere modifiche
al sorgente.

### Posso comunque fare operazioni unsafe di basso livello? {#can-i-still-do-unsafe-low-level-stuff}

Sì: `&unsafe T`, `*const T`, `*mut T`, `*volatile T`, `unsafe fn`, blocchi
`extern "C"`. Sono usati per FFI, I/O mappato in memoria, implementazioni di
allocatori e primitive dentro `core.mem`.

---

## Strumenti {#tooling}

### Supporto IDE? {#ide-support}

Supporto LSP 3.17 completo. Estensione VS Code ([Verum for VS Code](https://marketplace.visualstudio.com/items?itemName=MaximSereda.verum-vscode)), configurazione Neovim,
configurazione Emacs `lsp-mode` in [Installazione](/it/docs/getting-started/installation).
Funzionalità: diagnostica in tempo reale con controesempi, completamento,
inlay type hint, hint sul livello dei riferimenti CBGR, hint sui raffinamenti,
correzioni rapide.

### Debugger? {#debugger}

`verum dap` implementa il Debug Adapter Protocol. Funziona con qualsiasi
front-end compatibile con DAP (VS Code, nvim-dap, IntelliJ).

### Registro dei pacchetti? {#package-registry}

`verum package publish`, `search` e `install` utilizzano l'URL `[registry].index`
del progetto. Il servizio di registro e il flusso completo dalla pubblicazione
alla build sono in fase di sviluppo. La pubblicazione dei sorgenti accetta
dipendenze versionate dal registro; le dipendenze locali e Git devono essere
sostituite esplicitamente prima di pubblicare. Il manifest della CLI rifiuta i
campi di dipendenza IPFS. Vedi
[Pacchetti Cog](/it/docs/tooling/cog-packages) per i comandi supportati e le limitazioni.

### Posso scrivere un unico binario che chiami codice C? {#can-i-write-one-binary-that-calls-out-to-c}

Sì. Un blocco `extern "C"` con un contratto di confine (precondizioni,
effetti sulla memoria, thread safety, trasferimento di ownership, protocollo
degli errori). Vedi [FFI](/it/docs/language/ffi).

### Dov'è `cargo add`? {#where-s-cargo-add}

`verum deps add <dep>`. Per i comandi completi della toolchain, vedi
[Riferimento CLI](/it/docs/reference/cli-commands).

---

## Apprendimento {#learning}

### Da dove inizio? {#where-do-i-start}

1. [Installazione](/it/docs/getting-started/installation) (`curl ... | sh`).
2. [Hello, World](/it/docs/getting-started/hello-world) (5 minuti).
3. [Tour del linguaggio](/it/docs/getting-started/tour) (10 minuti).
4. Scegli una [ricetta del cookbook](/it/docs/cookbook) vicina al tuo compito.
5. Leggi la [filosofia](/it/docs/foundations/principles) quando vuoi capire il *perché*.

### Conosco Rust / TypeScript / Go. Dov'è la tabella di riferimento rapido? {#i-know-rust-typescript-go-where-s-the-quick-reference-table}

- [Da Rust](/it/docs/migrating/from-rust)
- [Da TypeScript](/it/docs/migrating/from-typescript)
- [Da Go](/it/docs/migrating/from-go)

### Qual è l'ordine di studio consigliato per le funzionalità avanzate? {#what-s-the-recommended-study-order-for-the-advanced-features}

1. **Tipi di raffinamento** — usati ovunque; parti da qui.
2. **Sistema di contesti** — `using [...]` sostituisce i globali.
3. **Concorrenza strutturata** — `nursery`, `select`.
4. **Riferimenti a tre livelli** — CBGR è invisibile all'inizio; quando le
   prestazioni contano, promuovi a `&checked T`.
5. **`@verify(formal)`** — annota una funzione critica e osserva cosa segnala
   il risolutore.
6. **Tipi dipendenti / cubical** — ricorri a questi quando hai un motivo
   concreto.

---

## Progettazione {#design}

### Perché niente `null`? {#why-no-null}

Perché la nullabilità predefinita porta a errori da miliardi di dollari.
`Maybe<T>` rende l'assenza un caso esplicito che il compilatore ti costringe
a gestire.

### Perché tre livelli di riferimento? {#why-three-reference-tiers}

Perché un solo livello o paga sempre il controllo (`< 15 ns` come obiettivo di
progetto — poco, ma non gratuito in un hot loop) oppure è sempre a costo zero
(troppo insicuro come scelta predefinita). L'analisi di escape promuove
automaticamente `&T` a `&checked T` quando è dimostrabilmente sicuro; tu
mantieni l'ergonomia, il compilatore fa il lavoro.

### Perché `@` e non `!` per le macro? {#why-not-for-macros}

Perché `!` è riservato al NOT logico e al tipo never; Verum utilizza
uniformemente il prefisso `@` per i costrutti a tempo di compilazione
(`@derive`, `@cfg`, `@verify` e le macro definite dall'utente come
`@sql_query`), mentre operazioni built-in come `print(...)` e `assert(...)`
sono funzioni ordinarie e `f"..."` è un letterale di formato.

### Perché chiamare il gestore di pacchetti `cog`? {#why-name-the-package-manager-cog}

Perché "package" è inflazionato, "crate" è già preso, e un **cog** (ingranaggio)
è un elemento che si innesta con altri per azionare un meccanismo più grande.
La metafora si è guadagnata il suo posto.

### Perché il latino? {#why-latin}

*Verum* significa "vero" / "verità". Il linguaggio è costruito attorno all'idea
di rendere le verità di un programma verificabili meccanicamente. Ed è il nome
distintivo più breve che siamo riusciti a trovare.

---

## Vedi anche {#see-also}

- **[Risoluzione dei problemi](/it/docs/guides/troubleshooting)** — quando
  qualcosa va storto.
- **[Buone pratiche](/it/docs/guides/best-practices)** — come gli utenti
  esperti strutturano il codice.
- **[Filosofia](/it/docs/foundations/principles)** — i principi alla base del
  progetto.
