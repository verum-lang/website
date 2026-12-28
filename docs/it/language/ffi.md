---
sidebar_position: 19
title: FFI
description: "Documentazione di Verum: FFI."
locale: "it"
canonicalId: "language/ffi"
canonicalSha256: "6f0d9ad132fe5ddd"
slug: "/it/docs/language/ffi"
---

# Interfaccia per funzioni esterne (FFI) {#foreign-function-interface}

Verum parla C. Ogni confine FFI utilizza l'ABI del C — non C++, non
`extern "Rust"` di Rust, né un binding di livello superiore che nasconda
il marshalling. Questa è **onestà semantica** applicata all'interoperabilità:
il confine è un contratto a livello di sistema e Verum rifiuta di fingere
altrimenti.

## Avvio rapido {#quick-start}

Definisci un record `@repr(C)` compatibile con l'ABI C (`CMetrics`) dotato di
campi FFI a larghezza fissa (`Int64`, `Float64`), pronto per attraversare un
confine `extern "C"`:

```verum
@repr(C)
type CMetrics is {
    samples: Int64,
    sum: Float64,
};

fn mean_c(m: &CMetrics) -> Float64 {
    if m.samples == 0 { 0.0 } else { m.sum / (m.samples as Float64) }
}

fn main() {
    let m = CMetrics { samples: 4, sum: 10.0 };
    assert_eq(mean_c(&m), 2.5);
    print(f"ffi-lang ok: mean={mean_c(&m)}");
}
```

## Blocchi `extern "C"` {#extern-c-blocks}

```verum
extern "C" {
    fn malloc(size: Int) -> *mut Byte;
    fn free(ptr: *mut Byte);
    fn printf(fmt: *const Byte, ...) -> Int;
}
```

Dichiarano funzioni C disponibili in Verum. Queste dichiarazioni non
generano codice — descrivono la firma del simbolo esterno.

:::caution{title="Un Text non è una stringa C"}

Una chiamata variadica funziona — `snprintf(buf, 32, fmt, 42)` restituisce 2 e
scrive `42` a entrambi i livelli — ma l'argomento di formato sopra è un
`const char *` del C, e `Text.as_ptr()` non te ne fornisce uno. `Text` è
prefissato da una lunghezza e privo di terminatore, quindi il chiamato legge
oltre la fine finché non trova un byte zero da qualche parte nello heap.

Il fallimento dipende dalla memoria adiacente nello heap, il che lo rende
facile da non notare. Stringhe di uguale lunghezza possono comportarsi in modo
diverso a seconda di quale byte si trovi a seguirle in memoria:

```
"%ld"      ha successo se seguito da 0      "%d"       ha successo se seguito da 0
"%ld-x"    ha successo se seguito da 0      "abcde"    ha successo se seguito da 0
"%ld-%ld"  legge oltre la fine nei byte adiacenti
```

Costruisci tu stesso la stringa C con un byte `0` esplicito, oppure passa una
slice di byte insieme alla sua lunghezza quando il chiamato ne accetta una.

:::

:::note{title="Ampiezze nella coda variadica"}

Gli argomenti della coda non hanno tipi dichiarati, quindi viaggiano alle
ampiezze proprie di Verum: `Int` a 64 bit, `Float` a 64 bit. Ciò corrisponde a
quanto leggono `%ld`, `%lld`, `%f` e `%p`. **Non** corrisponde invece a `%d`,
che legge 32 bit — e il troncamento è silenzioso:

```
%d   con 4294967338   stampa 42
%ld  con 4294967338   stampa 4294967338
```

Usa lo specificatore a 64 bit, oppure restringi il valore esplicitamente prima della chiamata.

:::

## Convenzione di chiamata {#calling-convention}

```verum
@extern("C", calling_convention = "stdcall")
fn win_api_call(x: Int) -> Int;
```

Convenzioni di chiamata: `C`, `stdcall`, `fastcall`, `sysv64`, `system`,
`interrupt` e `naked` (per l'interoperabilità con l'assembly).

## Esporre Verum al C {#exposing-verum-to-c}

```verum
@extern("C")
public fn verum_add(a: Int, b: Int) -> Int {
    a + b
}
```

Una `public fn` annotata con `@extern("C")` viene emessa con collegamento C. Il
suo nome deve essere un identificatore C valido.

## Contratti di confine {#boundary-contracts}

Ogni confine FFI deve dichiarare un contratto di confine — non solo i tipi,
ma le garanzie:

```verum
ffi MyLib {
    @extern("C")
    fn my_lib_process(
        input: *const Byte,
        len:   Int,
        out:   *mut Byte,
    ) -> Int;

    requires      len >= 0 && len <= 1024;
    requires      !out.is_null();
    ensures       result >= 0 => bytes_written_up_to(out, result);
    memory_effects = Reads(input);
    memory_effects = Writes(out);
    thread_safe   = true;
    errors_via    = ReturnCode(result < 0);
    @ownership(transfer_to = "caller")
}
```

I componenti del contratto:

- **`requires`** — precondizioni che il chiamante deve garantire.
- **`ensures`** — postcondizioni promesse dalla libreria.
- **`memory_effects`** — ciò che la chiamata legge, scrive, alloca o
  dealloca. Opzioni:
  - `Pure` — nessun effetto collaterale sulla memoria (letture, scritture, allocazioni o deallocazioni).
  - `Reads(path, ...)` — legge dalla regione o dalle regioni di memoria indicate (il parser attivo accetta percorsi separati da virgola; `grammar/verum.ebnf` elenca la forma base a percorso singolo).
  - `Writes(path, ...)` — scrive nella regione o nelle regioni di memoria indicate.
  - `Allocates` — alloca nuova memoria nello heap (il chiamante ne assume la proprietà).
  - `Deallocates(path)` — rilascia la memoria in `path`.
  - Combinabili con `+`: `Reads(input) + Writes(out) + Allocates`.
- **`thread_safe`** — booleano. Indica se la chiamata è sicura da invocare
  in concorrenza senza sincronizzazione esterna.
- **`errors_via`** — come vengono segnalati gli errori:
  - `None` — infallibile.
  - `Errno` — `errno` locale al thread.
  - `ReturnCode(pattern)` — valore di ritorno sentinella. Il parser attivo accetta anche espressioni di confronto come `ReturnCode(result < 0)` («i valori di ritorno negativi sono errori») accanto alle forme di pattern di `grammar/verum.ebnf`.
  - `ReturnValue(expr)` — la chiamata restituisce un valore distinto; se
    equivale a `expr`, l'errore è stato segnalato. Il suffisso opzionale
    `with Errno` indica che `errno` trasporta il codice di errore:
    `ReturnValue(0) with Errno` (oppure controllando `result.is_null()` per i puntatori restituiti).
  - `Exception` — confine di unwind/eccezione esterno nella grammatica del
    protocollo di errore FFI (`extern "C++"` in sé non è supportato; avvolgi
    le librerie C++ in uno shim `extern "C"`).
- **`@ownership(...)`** — dichiara un'unica modalità di ownership per il
  confine:
  - `transfer_to = "caller"` — la chiamata restituisce una risorsa posseduta;
    il chiamante deve rilasciarla.
  - `transfer_from = "caller"` — la chiamata assume la proprietà di un
    argomento; il chiamante non deve più usarlo.
  - `borrow` — nessun cambio di proprietà; il chiamante mantiene la proprietà.
  - `shared` — entrambe le parti mantengono una vista con conteggio dei riferimenti.

Questi contratti diventano obblighi SMT in ogni punto di chiamata.

## Puntatori grezzi {#raw-pointers}

```verum
*const T            // puntatore grezzo immutabile
*mut T              // puntatore grezzo mutabile
*volatile T         // lettura volatile
*volatile mut T     // scrittura volatile
```

- La dereferenziazione è `unsafe`.
- Un puntatore grezzo può essere nullo — costruiscine uno con `core.intrinsics.memory.null_ptr<T>()` / `null_ptr_mut<T>()` e verificalo con `ptr.is_null()` (Verum non ha la parola chiave `null`).
- Nessuna protezione CBGR (riferimenti generazionali basati su capability) — sono puri indirizzi.
- **Parametri di output mutabili su alias di puntatori**: prendere
  `&mut handle as *mut Handle` su una variabile locale o un parametro mutabile
  il cui tipo è un alias di puntatore grezzo (come `type Handle is *mut Byte;`
  o `PthreadT`) indirizza lo slot di stack del binding anziché il valore del
  puntatore memorizzato. Le funzioni C che popolano un parametro di output
  (`*mut Handle`) scrivono il nuovo handle direttamente nel binding del
  chiamante sia in Livello 0 sia in Livello 1 AOT, mentre i prestiti immutabili
  (`&ptr`) continuano a imporre l'accesso in sola lettura.

## Layout {#layout}

I tipi che attraversano il confine FFI devono avere un layout stabile. Usa
`@repr(C)`:

```verum
@repr(C)
type CStruct is {
    id:      Int32,
    name:    *const Byte,   // UTF-8 terminato da null
    padding: [UInt8; 4],
};
```

I campi array a dimensione fissa inline `[T; N]` all'interno di record
`@repr(C)` e di record referenziati da codice esterno mantengono estensione,
allineamento e memorizzazione degli elementi conformi all'ABI del C sia durante
la compilazione da sorgente sia nel formato wire serializzato del VBC (bytecode Verum),
inclusi array di record e array annidati. La risoluzione del layout si espande
attraverso alias di tipo dichiarati (come `type CcBytes is [Byte; 20];`),
newtype trasparenti a campo singolo (`type Handle is (*mut Byte);`), enum unitarie
con una rappresentazione intera esplicita (`@repr(UInt8)`, `@repr(Int32)` e altre
rappresentazioni intere a larghezza fissa), moduli inline annidati e dichiarazioni
`@ffi("...") extern fn` a funzione singola, oltre ai blocchi `extern "C"` e `ffi`.

L'interprete esegue il marshalling tra il layout C dichiarato e la memorizzazione
viva degli elementi di Verum in entrambe le direzioni; un array fisso inline è
disposto direttamente all'interno del record anziché essere sostituito da un puntatore.

La validazione del layout fallisce in modo chiuso a tempo di compilazione
anziché fabbricare silenziosamente campi della dimensione di un puntatore:

- Le estensioni degli array devono risolversi in costanti positive entro il
  limite di dimensione del layout, e l'annidamento di aggregati e l'espansione
  degli alias sono limitati in profondità (al massimo 8 livelli).
- I tipi di campo non C non supportati — `Tuple`, `Slice` senza dimensione nota,
  `Text`, tipi generici, percorsi di tipo non risolti, tipi somma senza un
  `@repr(...)` intero esplicito, alias di tipo ciclici o troppo profondi e record
  ricorsivi per valore — costituiscono errori a tempo di compilazione.
- Gli array fissi `[T; N]` (direttamente o tramite un alias di tipo) non possono
  essere passati né restituiti per valore nelle firme di funzioni esterne. Passa
  invece un puntatore o un riferimento: `&[T; N]`, `&mut [T; N]`,
  `&unsafe [T; N]`, `*const [T; N]` e `*mut [T; N]` restano parametri puntatore
  validi.

Sulle architetture target ARM e x86 a 64 bit, un chiamante AOT può prestare un
record `@repr(C)` piatto costruito localmente, composto da campi booleani e
interi, a una funzione esterna a firma fissa. Il compilatore dispone ciascun
campo al suo offset C dichiarato. Per un parametro mutabile ricopia i campi
indietro dopo la chiamata. Ad esempio, `kevent` su Darwin segnala quattro byte
disponibili per una pipe contenente quattro byte. Il suo filtro con segno e
l'intero valore utente della dimensione di un puntatore raggiungono il chiamante.

Il backend AOT nativo deve essere in grado di identificare l'allocazione del
record e far corrispondere i nomi e i tipi dei campi dichiarati. Il lowering
nativo fallisce in modo chiuso — anziché passare intestazioni di oggetti Verum
grezze — su ritorni di aggregati per valore, parametri aggregati per valore che
richiedono adattamento dei campi, chiamate variadiche o indirette non adattate su
aggregati, record con memorizzazione sconosciuta e layout con array inline o
record annidati che richiedono conversione.

`@repr(transparent)` per i wrapper newtype:

```verum
@repr(transparent)
type Handle is (*mut Byte);
```

## Interoperabilità delle stringhe {#string-interop}

Le stringhe C sono `*const Byte` (terminate da null). Verum non dispone di
`from_c_str`: un puntatore non è una slice, quindi devi fornire la lunghezza e
decodificare esplicitamente.

```verum
mount core.intrinsics.memory.{slice_from_raw_parts};

let c: *const Byte = ...;
let bytes          = unsafe { slice_from_raw_parts(c, len) };
let text: Text     = Text.from_utf8(bytes)?;
```

`Text.from_utf8` restituisce `Result<Text, Utf8Error>` — la validazione è un
valore che gestisci tu, non qualcosa che accade invisibilmente durante una
conversione. `Text.from_utf8_lossy` sostituisce invece i caratteri invalidi con
caratteri sostitutivi. Le sequenze di byte grezze non terminate da null usano
`&unsafe [Byte]`.

## Callback {#callbacks}

Passa una funzione Verum con nome a un parametro di tipo funzione di una
dichiarazione `extern "C"`. Il compilatore nativo utilizza i tipi dei parametri
e del risultato per generare il punto di ingresso C. Il seguente comparatore
riceve due puntatori a byte vivi e restituisce un `Int32` negativo, zero o
positivo.

```verum
extern "C" {
    fn bsearch(key: *const Byte, base: *const Byte, count: USize, width: USize,
               compare: fn(*const Byte, *const Byte) -> Int32) -> *mut Byte;
}

fn compare_bytes(left: *const Byte, right: *const Byte) -> Int32 {
    let a = @intrinsic("load_byte", left as Int);
    let b = @intrinsic("load_byte", right as Int);
    if a < b { -1 } else if a == b { 0 } else { 1 }
}
```

Una callback può accettare puntatori grezzi e valori scalari supportati. I suoi
argomenti e il valore di ritorno devono corrispondere alla firma C dichiarata.
Il punto di ingresso nativo ha durata pari a quella del programma. Il chiamante
deve mantenere vivi tutti i dati raggiunti tramite puntatore per ciascuna
invocazione. Stato catturato, contesti di runtime, funzioni asincrone, firme
che lanciano eccezioni e aggregati passati per valore richiedono un'interfaccia
diversa.

## Integrazione con il sistema di build {#build-system-integration}

`Verum.toml` (la grafia minuscola `verum.toml` è accettata come fallback legacy):

```toml
[linker]
library_paths = ["/usr/local/lib"]
libraries = ["ssl", "crypto"]
extra_flags = ["-Wl,--as-needed"]

[linker.linux]
libraries = ["ssl", "crypto"]

[linker.macos]
extra_flags = ["-framework", "Security"]

[linker.windows]
libraries = ["kernel32", "user32"]
```

Oppure usa uno script di build per configurazioni complesse. Consulta **[Sistema di build](/it/docs/tooling/build-system)**.

## Ciò che Verum non fa {#what-verum-does-not-do}

- **Nessun bindgen**: Verum non genera automaticamente binding FFI dagli header
  C. Collegare una libreria C è un atto deliberato di stesura del contratto.
- **Nessun `extern "C++"`**: C++ con la sua giungla di ABI è fuori ambito.
  Avvolgi il C++ in uno shim C.
- **Nessun auto-marshalling**: `Text` non diventa silenziosamente `char*`.
  La conversione la scrivi tu.

## Esempio completo — un binding minimale per `libsodium` {#worked-example-a-minimal-libsodium-binding}

```verum
ffi Sodium {
    @extern("C")
    fn sodium_init() -> Int;

    @extern("C")
    fn randombytes_buf(buf: *mut Byte, size: Int);

    @extern("C")
    fn crypto_secretbox_easy(
        ciphertext: *mut Byte,
        message:    *const Byte,
        message_len: Int,
        nonce:      *const Byte,
        key:        *const Byte,
    ) -> Int;

    requires      message_len >= 0;
    memory_effects = Reads(message, nonce, key);
    memory_effects = Writes(ciphertext);
    thread_safe   = true;
    errors_via    = ReturnCode(result != 0);
    @ownership(borrow)
}

const KEY_BYTES:     Int = 32;
const NONCE_BYTES:   Int = 24;
const MAC_BYTES:     Int = 16;
const MAX_MSG_BYTES: Int = 1024;

// I buffer di byte FFI DEVONO attraversare i confini C come array impaccati `[Byte; N]`
// (o sottoslice `&[Byte]` / `&mut [Byte]` appoggiate a memoria byte impaccata),
// mai tramite `List<Byte>.as_mut_ptr()`, poiché `List<Byte>` memorizza slot NaN-boxed
// da 8 byte anziché byte `uint8_t` contigui.
public fn seal(message: &[Byte], key: &[Byte; 32]) -> List<Byte> {
    assert(message.len() <= MAX_MSG_BYTES);
    assert(Sodium.sodium_init() >= 0);

    let mut nonce: [Byte; NONCE_BYTES] = [0_u8; NONCE_BYTES];
    unsafe {
        Sodium.randombytes_buf((&mut nonce[..]).as_mut_ptr(), NONCE_BYTES);
    }

    let out_len = message.len() + MAC_BYTES;
    let mut out_buf: [Byte; MAX_MSG_BYTES + MAC_BYTES] = [0_u8; MAX_MSG_BYTES + MAC_BYTES];
    let rc = unsafe {
        Sodium.crypto_secretbox_easy(
            (&mut out_buf[0..out_len]).as_mut_ptr(), message.as_ptr(), message.len(),
            (&nonce[..]).as_ptr(), (&key[..]).as_ptr(),
        )
    };
    assert(rc == 0);

    let mut framed: List<Byte> = List.with_capacity(NONCE_BYTES + out_len);
    let mut i = 0;
    while i < NONCE_BYTES {
        framed.push(nonce[i]);
        i = i + 1;
    }
    let mut j = 0;
    while j < out_len {
        framed.push(out_buf[j]);
        j = j + 1;
    }
    framed
}
```

Ogni blocco unsafe ha un ambito ristretto, il contratto di confine stabilisce
con precisione cosa la libreria legge e scrive, e la verifica SMT assolve il
`requires` in ogni punto di chiamata. Consulta **[Ricettario → FFI](/it/docs/cookbook/ffi)**
per una guida completa che include la traduzione degli errori.

## Vedi anche {#see-also}

- **[Ricettario → FFI](/it/docs/cookbook/ffi)** — guida end-to-end con
  traduzione degli errori attraverso il confine.
- **[Linguaggio → attributi](/it/docs/language/attributes)** — `@extern`,
  `@repr`.
- **[Libreria standard → sys](/it/docs/stdlib/sys)** — il livello di bootstrap
  del kernel V-LLSI, che utilizza gli stessi meccanismi FFI.
- **[Architettura → codegen](/it/docs/architecture/codegen)** — come il
  backend LLVM emette i trampolini FFI.
