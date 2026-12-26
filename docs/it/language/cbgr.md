---
sidebar_position: 12
title: CBGR
description: "Documentazione di Verum: CBGR."
locale: "it"
canonicalId: "language/cbgr"
canonicalSha256: "ddaa91b5cbf15823"
slug: "/it/docs/language/cbgr"
---

# CBGR — Riferimenti generazionali basati su capability {#cbgr-capability-based-generational-references}

**CBGR** (*Capability-Based Generational References*, riferimenti
generazionali basati su capability) è il meccanismo predefinito di
sicurezza della memoria di Verum per i riferimenti `&T`. Rileva
use-after-free e double-free a runtime con un overhead di circa **15
nanosecondi** per dereferenziazione — più veloce di una `malloc`, più
lento di un accesso a un registro.

Questa pagina spiega l'idea. Per i dettagli sulle strutture dati, consulta
**[Interni di CBGR](/it/docs/architecture/cbgr-internals)**.

## Il problema {#the-problem}

La gestione manuale della memoria va in crash quando si dereferenzia un
puntatore dopo che il relativo oggetto è stato liberato. La garbage
collection risolve il problema rifiutando di liberare finché nessuno può
raggiungere l'oggetto; il costo consiste in picchi di latenza e perdita di
controllo.

Verum vuole sia il controllo _sia_ la sicurezza. CBGR è il compromesso.

## L'idea in un paragrafo {#the-idea-in-one-paragraph}

Ogni allocazione sull'heap porta con sé un piccolo **header** con un
**contatore di generazione**. Ogni riferimento include una copia della
generazione rispetto alla quale è stato emesso. Quando dereferenzi, il
runtime confronta i due valori. Se corrispondono, l'oggetto è ancora
quello a cui hai ottenuto un riferimento e l'accesso procede. Se
differiscono, l'oggetto è stato liberato (o revocato) e l'accesso viene
rifiutato.

## Com'è fatto un riferimento {#what-a-reference-looks-like}

**`ThinRef<T>` — 16 byte:**

| Offset | Dimensione | Campo          | Scopo                                  |
|-------:|-----------:|----------------|----------------------------------------|
|      0 | 8 B        | `pointer`      | indirizzo dell'oggetto                 |
|      8 | 4 B        | `generation`   | contatore al momento dell'emissione    |
|     12 | 4 B        | `epoch / caps` | epoca dello scope + bit vector capab.  |

Per tipi non dimensionati, slice, oggetti di protocollo e riferimenti
interni, il runtime usa `FatRef<T>` — 32 byte in totale. Aggiunge tre
campi sopra un `ThinRef`: una word di metadati da 8 byte (lunghezza per
le slice, puntatore alla vtable per `dyn`), un offset da 4 byte (per i
riferimenti interni) e un campo riservato da 4 byte per l'allineamento e
l'uso futuro.

## Com'è fatto un header {#what-a-header-looks-like}

**`AllocationHeader` — 32 byte, `@repr(C, align(32))`, collocato immediatamente prima del payload dell'oggetto (`core/mem/header.vr`):**

| Offset | Tipo | Campo | Scopo |
|-------:|------|-------|-------|
| 0 | `UInt32` | `size` | dimensione del payload in byte (escluso l'header) |
| 4 | `UInt16` | `alignment` | allineamento richiesto dall'utente (validato ≤ 4096) |
| 6 | `UInt16` | `base_offset` | indirizzo dell'header − base di malloc (margine di allineamento iniziale) |
| 8 | `UInt32` | `generation` | contatore di generazione corrente (atomico; incrementato su free/revoke) |
| 12 | `UInt32` | `epoch_and_caps` | word atomica impaccata: `UInt16` epoca (offset 12, 16 bit bassi) + `UInt16` capability (offset 14, 16 bit alti) |
| 16 | `UInt32` | `type_id` | identificatore di tipo a runtime |
| 20 | `UInt32` | `flags` | flag di stato dell'allocazione |
| 24 | `UInt32` | `ref_count` | contatore di riferimenti atomico (parte da 1) |
| 28 | `UInt32` | `total` | estensione completa di malloc (margine iniziale + header da 32 byte + dimensione utente) |

`generation` (`UInt32` all'offset 8) ed `epoch_and_caps` (`UInt32`
all'offset 12) siedono adiacenti su un confine a 8 byte in modo da rientrare
in una singola lettura atomica `Acquire` a 64 bit sul percorso veloce; la
liberazione o la revoca di un oggetto li aggiorna con ordinamento
`Release`/`AcqRel`. Vedi
**[architettura → interni di CBGR](/it/docs/architecture/cbgr-internals#allocationheader)**
per il layout esatto dei bit.

## Il controllo {#the-check}

```
fn deref(r: ThinRef<T>) -> &T {
    let hdr = header_of(r.pointer);
    if hdr.generation != r.generation {
        panic_use_after_free();
    }
    unsafe { &*r.pointer }
}
```

Tre letture, un confronto, un salto condizionale — mantenendo la validazione di
Livello 0 ben entro il budget di progetto `< 15 ns` di Verum (modello di
riferimento a tre livelli). Il meccanismo in sé è descritto in
[Architettura → Interni di CBGR](/it/docs/architecture/cbgr-internals).

In AOT nativo di Livello 1, la convalida a runtime
(`verum_cbgr_validate_ref`, `verum_cbgr_check`, `verum_cbgr_check_write`,
`verum_cbgr_check_fat`) e la revoca (`verum_cbgr_invalidate`) verificano
l'appartenenza all'allocazione attiva sotto il lock del bucket del
registro delle allocazioni prima di leggere i campi `generation`, `epoch`
o `capability`. Ciò impedisce fault su allocazioni non mappate o rilasciate
(incluse grandi pagine non mappate dal sistema operativo) ed elimina le
race condition TOCTOU di ritiro concorrente senza mascheramento dei
segnali né letture non controllate dell'header dopo la convalida.

La dereferenziazione controllata tramite `ThinRef<T>.try_deref` o
`deref_thin` restituisce una guardia `affine` con scope limitato
`ThinRefGuard<T>` (`Deref<Target = T>`, `as_ref`, `as_ptr`, `release` e
`Drop`). Dopo aver rifiutato puntatori nulli e capability di lettura
mancanti, pubblica un hazard pointer con ordinamento `SeqCst` prima di
eseguire la convalida completa di generazione ed epoca su ogni livello di
esecuzione incluso AOT (senza scorciatoie per il solo controllo null) e
mantiene lo slot di hazard attraverso tutte le letture fino al drop,
vincolando staticamente i prestiti derivati allo scope della guardia.
`Heap<T>.drop` e `cbgr_dealloc` revocano immediatamente la generazione
differendo la distruzione del payload e la deallocazione fisica fino al
rilascio delle guardie di hazard attive, recuperando la memoria in modo
deterministico al drop dell'ultima guardia protettiva.

## Perché non usare solo il controllo dei limiti? {#why-not-just-bounds-check}

Il controllo dei limiti (*bounds check*) impedisce l'indicizzazione fuori
intervallo; non fa nulla contro i puntatori obsoleti dopo una
liberazione. Al contrario, CBGR impedisce l'accesso tramite puntatori
obsoleti ma non controlla di per sé i limiti degli indici. Sono
meccanismi di sicurezza ortogonali — e Verum li usa entrambi.

## Wraparound della generazione {#generation-wraparound}

Le generazioni sono a 32 bit. Al ritmo di un'allocazione per oggetto al
nanosecondo, il wraparound richiede ~4,3 secondi. Per impedire il
riutilizzo di una generazione mentre vecchi riferimenti vi puntano ancora,
l'allocatore usa le **epoche**: un contatore di epoca thread-local avanza
periodicamente e i riferimenti vengono invalidati attraverso i confini di
epoca. Questo è gestito automaticamente dal runtime.

## Bit di capability {#capability-bits}

La word `epoch / caps` di un riferimento è suddivisa tra l'identità
dell'epoca e **otto bit di capability**, tratti da un insieme fisso con
**attenuazione monotonica** (le capability possono solo essere rimosse
man mano che il riferimento viene passato):

| Bit | Nome | Significato |
|-----|------|-------------|
| 0 | `READ`       | letture consentite (impostato per ogni riferimento attivo) |
| 1 | `WRITE`      | scritture consentite |
| 2 | `EXECUTE`    | il target è chiamabile |
| 3 | `DELEGATE`   | può essere passato a un altro contesto |
| 4 | `REVOKE`     | il detentore può revocare le copie in circolazione |
| 5 | `BORROWED`   | questo è un prestito, non un proprietario |
| 6 | `MUTABLE`    | semantica `&mut` (accesso esclusivo) |
| 7 | `NO_ESCAPE`  | suggerimento di ottimizzazione — non può fare escape |

È così che `Database with [Read]` diventa un valore a runtime — il
riferimento `Database` ha `Write` azzerato e una chiamata a
`Database.write(...)` fallisce un controllo di capability che consiste in
un AND più un salto (~1 ns).

A compile-time, la sottotipizzazione delle capability impone l'attenuazione
monotonica in una sola direzione:

    un valore [ReadWrite] dove è richiesto [Read]   accettato
    un valore [Read] dove è richiesto [ReadWrite]   error<E411>

`ReadWrite` concede `Read` e `Write`, e `Admin` concede tutto, quindi
cedere una capability non richiede cerimonie — basta passare il valore.
Acquisirne una viene rifiutato: «una capability può essere ceduta, mai
acquisita».

Nei punti di chiamata, l'attenuazione avviene direttamente dall'insieme
di capability dichiarato dal parametro. I riferimenti possono anche essere
attenuati esplicitamente con `r.attenuate(Capability.ReadOnly)` o
`r.attenuate(Capability.ReadWrite)`, che codifica una maschera di bit di
capability CBGR autorevole (`READ` o `READ | WRITE`) e impone la
non-espansione monotonica sia al Livello 0 (interprete VBC) sia al
Livello 1 (AOT nativo) per `ThinRef`, `FatRef`, slot proiettati e prestiti
di campi esposti. Attenuare un riferimento in sola lettura o già
attenuato con `Capability.ReadWrite` non fa mai riacquistare il permesso di
scrittura, e capability non supportate o maschere di capability
contraffatte vengono rifiutate esplicitamente durante il codegen, la
decodifica del bytecode, il dispatch di Livello 0 e il lowering di
Livello 1. Anche le concessioni locali di prestito in sola lettura sono
imposte nativamente tra le scritture raw a larghezza fissa (`store_byte`,
`store_i32`, `store_i64` e `*ptr = value` raw), in modo che un puntatore
derivato da un prestito immutabile non possa aggirare la protezione in
sola lettura.

## Quando il controllo viene eliso {#when-the-check-is-elided}

Il compilatore emette il controllo CBGR completo (con obiettivo `< 15 ns`) per `&T`.
Non emette **nulla** per `&checked T` — l'analisi di escape (una delle
undici analisi a compile-time in `verum_cbgr`) ha dimostrato che il
controllo non è necessario. La prova è attestata negli artefatti di
compilazione; puoi ispezionare quali riferimenti sono stati promossi con:

```bash
$ verum analyze --escape ./src/main.vr
function     total   tier0   tier1   tier2   promoted
process        42       3      39       0          39/42 (92.9%)
tight_loop      8       0       8       0           8/8  (100%)
```

Oppure stampa l'intera suite di analisi con `verum analyze --all`. Su
codice idiomatico il tasso tipico di promozione è del 60–95 %.

## Esecuzione a livelli {#tiered-execution}

Nell'interprete VBC, i controlli CBGR vengono eseguiti via software. Nel
backend AOT LLVM, vengono abbassati a istruzioni native e frequentemente
accorpati dall'ottimizzatore LLVM quando sono adiacenti tra loro o
all'interno di cicli stretti. Nei kernel GPU, CBGR è disabilitato per
costruzione (i kernel operano su un'arena di memoria separata con accessi
verificati staticamente).

## Dati sulle prestazioni {#performance-numbers}

Profilo di costo rappresentativo su hardware moderno a 64 bit (build release con LTO):

| Operazione | Cicli | Nanosecondi |
|------------|-------|-------------|
| Dereferenziazione puntatore non controllato | 2 | 0.5 |
| Dereferenziazione `&checked T` | 2 | 0.5 |
| Controllo CBGR `&T` + dereferenziazione | 55 | 13.8 |
| Controllo `&T` + cache miss sull'header | 220 | 55 |
| Liberazione + incremento generazione | 80 | 20 |

La riga «cache miss» rappresenta il caso peggiore — l'header è progettato
per condividere una cache line con l'oggetto, quindi nei pattern di
accesso tipici è già caldo in cache.

## Modello mentale {#mental-model}

Pensa a CBGR come al **baratto di un piccolo fattore costante di overhead
su ogni dereferenziazione di riferimento in cambio dell'eliminazione
completa di un'intera classe di CVE**. A pochi nanosecondi per controllo tale overhead è
invisibile nella maggior parte del codice. Per i cicli critici, l'analisi di
escape elide il controllo. Per il codice in cui non può farlo, puoi richiedere
esplicitamente `&checked T` e lasciare che il compilatore ti indichi cosa
va rifattorizzato.

## Vedi anche {#see-also}

- **[Riferimenti](/it/docs/language/references)** — i tre livelli dal punto
  di vista dell'utente.
- **[Interni di CBGR](/it/docs/architecture/cbgr-internals)** — il runtime,
  l'algoritmo di analisi di escape e i dettagli implementativi.
- **[Strumenti → analyze](/it/docs/tooling/cli)** — esecuzione del report
  di promozione CBGR.
