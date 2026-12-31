---
sidebar_position: 5
title: intrinsics
description: "Intrinseci del compilatore — aritmetica, bitwise, virgola mobile, memoria, operazioni atomiche, tensori, GPU, runtime e operazioni hardware di basso livello."
status: partial
status_detail: "La copertura di conformità su interprete e nativo abbraccia gli intrinseci arithmetic, bitwise, conversion, float, memory, atomic, control, type_info, simd, tensor e gpu, con lacune documentate di livello Tier-1 AOT per singolo sottomodulo tracciate in INVENTORY.md."
locale: "it"
canonicalId: "stdlib/intrinsics"
canonicalSha256: "af8bf169e8a6ea88"
slug: "/it/docs/stdlib/intrinsics"
---

# `core.intrinsics` — Intrinseci del compilatore {#core-intrinsics-compiler-intrinsics}

Il ponte fornito dal compilatore tra il codice Verum e le operazioni della CPU
e del runtime. I moduli di livello superiore della stdlib racchiudono queste
primitive dietro API sicure; questa pagina elenca la superficie grezza per
autori di runtime, sviluppatori di driver e specialisti di micro-ottimizzazione.

## Preferisci le API di alto livello della stdlib {#prefer-high-level-apis}

La maggior parte del codice applicativo dovrebbe importare i wrapper sicuri di livello superiore anziché chiamare direttamente `core.intrinsics.*`:

| Area intrinseca | Usa invece questo modulo di alto livello |
|---|---|
| `arithmetic` / `bitwise` / `conversion` | Metodi inerenti su `Int`, `Float`, `UInt*`, `Int*` in [`core.base`](./base) |
| `float` (trigonometria elementare, exp, sqrt, arrotondamento) | [`core.math`](./math) |
| `atomic` (load, store, CAS, barriere) | `AtomicInt`, `AtomicBool`, `AtomicPtr`, `MemoryOrdering` in [`core.sync`](./sync) |
| `memory` (allocazione, copia, uninit) | `Heap<T>`, `Shared<T>`, `MaybeUninit<T>` in [`core.base`](./base) e [`core.mem`](./mem) |
| `simd` / `tensor` / `gpu` | [`core.simd`](./simd), `core.math.tensor` e [`core.math`](./math) |
| `lowlevel` / `platform` / `runtime.*` | [`core.sys`](./sys) e [`core.runtime`](./runtime) |

## Scegliere un gruppo di intrinseci {#choosing-an-intrinsic-group}

Usa questa tabella decisionale quando implementi primitive di basso livello per runtime, allocatori o kernel che non possono essere espresse tramite i wrapper di livello superiore della libreria standard:

| Attività | Sottomodulo intrinseco | Anello | Note |
| --- | --- | --- | --- |
| Aritmetica intera checked, wrapping, saturating o widening | `core.intrinsics.arithmetic` | Ring 0 | Primitive esatte per ampiezza alla base delle operazioni inerenti di `Int`/`UInt*` |
| Scorrimenti, rotazioni, funnel shift, `clz`/`ctz`/`popcnt`, scambi di byte | `core.intrinsics.bitwise` | Ring 0 | Deterministico su Livello 0 e Livello 1 |
| Arrotondamento IEEE 754, FMA/FMS, classificazione, reinterpretazione dei bit | `core.intrinsics.float`, `core.intrinsics.conversion` | Ring 0 | Preferisci `core.math` per la matematica scalare portabile |
| Load, store, CAS e operazioni RMW lock-free, barriere di memoria/compilatore | `core.intrinsics.atomic` | Ring 0 | Preferisci `core.sync` (`AtomicInt`, `AtomicBool`, `AtomicPtr`) |
| Copie tramite puntatori grezzi, `uninit`/`zeroed`, blocchi volatili, operazioni grezze su slice | `core.intrinsics.memory` | Ring 0 | Preservano i testimoni di layout; preferisci i wrapper sicuri di `core.mem` |
| Layout dei tipi a tempo di compilazione (`size`, `alignment`, `stride`, `needs_drop`) | `core.intrinsics.type_info` | Ring 0 | Proprietà di layout appartenenti alla dichiarazione |
| Suggerimenti di salto, trap, `catch_unwind`, metadati del target, `spin_hint` | `core.intrinsics.control`, `core.intrinsics.platform` | Ring 0 | RNG del sistema operativo e confini di unwind |
| Corsie vettoriali, operazioni opache su tensori e kernel di dispositivo/stream GPU | `core.intrinsics.simd`, `core.intrinsics.tensor`, `core.intrinsics.gpu` | Ring 0 | Preferisci `core.simd` e `core.math.tensor` |
| Hook diretti dell'ABI di runtime (async, CBGR, memoria grezza, sync, TLS, scripting) | `core.intrinsics.runtime.*` | Ring 0 | Confine interno del runtime; usa `core.async`/`core.runtime`/`core.sys` |
| Registri specifici dell'architettura, funzionalità della CPU, operazioni kernel e MMIO | `core.intrinsics.lowlevel.*` | Ring 1 | `x86_64`, `aarch64` e `kernel` sono `@llvm_only`; `mmio` funziona su entrambi i livelli |

## Avvio rapido {#quick-start}

Chiama direttamente l'aritmetica checked, il conteggio dei bit esatto per ampiezza e le proprietà di layout dei tipi appartenenti alla dichiarazione:

```verum
mount core.intrinsics.arithmetic.{checked_add, saturating_sub};
mount core.intrinsics.bitwise.{clz_u32, popcnt_u32};

fn main() {
    assert_eq(checked_add(40_i32, 2_i32), Maybe.Some(42_i32));
    assert_eq(saturating_sub(3_u8, 10_u8), 0_u8);
    assert_eq(clz_u32(1_u32), 31);
    assert_eq(popcnt_u32(0b1011_u32), 3);
    assert_eq(Int64.size, 8);
    assert_eq(Int64.alignment, 8);
}
```

### Suddivisione a livelli: Ring 0 vs Ring 1 {#ring-layering-ring-0-vs-ring-1}

| Sottoalbero | Anello | Motivazione |
|---|---|---|
| `core.intrinsics` (`arithmetic`, `bitwise`, `float`, `atomic`, `memory`, `type_info`, `conversion`, `control`, `platform`, `simd`, `tensor`, `gpu`, `runtime.*`) | **Ring 0 (`primitive`, coeso)** | Primitive fondamentali riconosciute dal compilatore reciprocamente dipendenti con `core.base` (`Maybe`, `Result`) e `core.types`. |
| `core.intrinsics.lowlevel` (`x86_64`, `aarch64`, `kernel`, `mmio`) | **Ring 1 (`platform`, coeso)** | Il rilevamento delle funzionalità hardware (`lowlevel.aarch64`) legge `core.sys.linux.auxv`, e `core.sys` poggia direttamente su questi intrinseci. |

| Categoria | Modulo / File | Ruolo |
|---|---|---|
| [Aritmetica](#arithmetic) | `arithmetic.vr` | Aritmetica intera e numerica checked, wrapping, saturating, overflowing e widening |
| [Bitwise](#bitwise) | `bitwise.vr` | Manipolazione di bit, scorrimenti, rotazioni, funnel shift, conteggi di bit/zeri, scambi di byte e bit |
| [Virgola mobile](#float) | `float.vr` | Matematica elementare, arrotondamento, FMA/FMS, classificazione IEEE 754 e reinterpretazione dei bit |
| [Operazioni atomiche](#atomic) | `atomic.vr` | Load, store, CAS, operazioni RMW generici e tipizzati per ampiezza e barriere di memoria/compilatore |
| [Memoria](#memory) | `memory.vr` | Copie massive/tipizzate, puntatori grezzi, slice, `uninit`/`zeroed`, `list_storage_move`, blocchi volatili |
| [Informazioni sui tipi](#type-info) | `type_info.vr` | Proprietà di layout a tempo di compilazione (`size`, `alignment`, `stride`, `bits`, `id`, `name`), `needs_drop`, `min_align` |
| [Conversione](#conversion) | `conversion.vr` | Cast numerici, `bitcast`, conversioni di byte con ordine endian, codec bit IEEE 754 |
| [Controllo](#control) | `control.vr` | Suggerimenti di salto (`likely`/`unlikely`/`expect`), `trap`/`abort`/`panic`, `catch_unwind`, RNG del sistema operativo |
| [Piattaforma](#platform) | `platform.vr` | Query sul target (`is_debug`, `target_os`/`arch`, `target_has_atomic`/`feature`), `rdtsc`/`rdtscp`, `spin_hint` |
| [SIMD](#simd) | `simd.vr` | Splat vettoriale a livello di corsia, extract/insert, shuffle, aritmetica, riduzioni, maschere |
| [Tensori](#tensor) | `tensor.vr` | Creazione di tensori con handle opaco, forma, algebra lineare, riduzioni, convoluzioni, normalizzazione |
| [GPU](#gpu) | `gpu.vr` | Gestione dispositivi, allocazione, trasferimenti, stream, eventi, acquisizione di grafi, avvio di kernel |
| [Runtime](#runtime) | `runtime/*.vr` | ABI del runtime per operazioni asincrone, CBGR, motore di I/O, memoria grezza, syscall OS, scripting, sync, text, tier, time, TLS |
| [Basso livello](#low-level) | `lowlevel/*.vr` | Intrinseci hardware specifici dell'architettura di Ring 1 (`x86_64`, `aarch64`, `kernel`, `mmio`) |

Annotazioni che incontrerai sulle dichiarazioni di intrinseci:
- `@intrinsic("…")` — associa una dichiarazione a una chiave intrinseca VBC registrata.
- `@llvm_only` — disponibile solo quando abbassato verso LLVM (non nell'interprete VBC).
- `@inline(always)` — il compilatore effettuerà sempre l'inlining.
- `@target_feature(enable = "…")` — richiede una specifica funzionalità della CPU target.

---

## Chiavi intrinseche non registrate {#unimplemented-intrinsic-keys}

Una funzione dichiarata con una chiave `@intrinsic` non registrata fallisce in
modalità fail-closed: la compilazione del codice utente emette un avviso sulla
chiave sconosciuta e la chiamata alla funzione solleva un trap a runtime che
indica il nome della chiave mancante invece di restituire un valore segnaposto.

Tutte le chiavi intrinseche con namespace `verum.*` dichiarate in `core/`
(`verum.io.write_stderr`, `verum.process.exit` e `verum.x25519.scalar_mult`)
sono registrate nel registro VBC, lasciando zero chiavi `verum.*` non
implementate nella libreria standard. Primitive crittografiche (SHA-2,
SHA-3/SHAKE, BLAKE3, Ed25519, NIST P-256 e schemi post-quantistici), TLS 1.3,
QUIC, HTTP/3, operazioni deterministiche in virgola mobile IEEE 754
(`core.math.ieee754_deterministic`), identità SPIFFE, Kubernetes e client per
archivi di segreti (`core.security.secrets`) sono implementati in puro Verum al
di sopra di primitive VBC registrate anziché tramite intrinseci host non
implementati.

Le primitive del linguaggio e della libreria standard sono implementate
direttamente come intrinseci VBC registrati, abbassati dall'interprete e dal
backend nativo LLVM, con zero shim C/C++ scritti nel progetto. Si applicano la
selezione del target e le restrizioni di livello (ad esempio, gli intrinseci
hardware `@llvm_only` non sono disponibili nell'interprete VBC). Gli
[strumenti CLI](/it/docs/tooling/cli) segnalano la diagnostica sugli intrinseci
specifica della build per il target selezionato.

## Stato di conformità per sottomodulo {#conformance-status-by-submodule}

Gli stati seguono la [convenzione sugli stati](./status-convention.md), con le
suite di conformità in `core-tests/intrinsics/<module>/`.

| Sottomodulo | Stato | Suite di conformità e note |
|---|---|---|
| `arithmetic` | `partial` | [`core-tests/intrinsics/arithmetic`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/arithmetic) — le operazioni intere generiche checked e saturating rispettano le ampiezze dichiarate degli operandi; altre famiglie di operazioni richiedono una validazione separata. |
| `bitwise` | `partial` | [`core-tests/intrinsics/bitwise`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/bitwise) — scorrimenti, rotazioni, conteggi di bit e scambi fondamentali sono coperti; restano tracciate regressioni di sottoinsiemi. |
| `float` | `partial` | [`core-tests/intrinsics/float`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/float) — gli helper elementari, di arrotondamento (`roundeven`/`rint`/`nearbyint` tramite `RoundEvenF64`), gli estremi (`minimum`/`maximum`) e di classificazione sono coperti su entrambi i livelli; la negazione polimorfica in virgola mobile (`fneg`/`fms`) resta limitata nell'abbassamento AOT. |
| `memory` | `partial` | [`core-tests/intrinsics/memory`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/memory) — operazioni a livello di valore e ponte verso i puntatori grezzi; `uninit<T>()` e `zeroed<T>()` preservano i metadati del layout di memoria dichiarato (`InitMemory`) attraverso l'istanziazione generica su entrambi i livelli. |
| `atomic` | `partial` | [`core-tests/intrinsics/atomic`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/atomic) — la suite dell'interprete esercita load/store/RMW/CAS/fences; in AOT la gestione della tupla `(observed, succeeded)` del compare-and-swap e la memoria atomica basata su puntatore grezzo di `List` restano parziali. |
| `type_info` | `partial` | [`core-tests/intrinsics/type_info`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/type_info) — le proprietà dei tipi preservano i testimoni di dichiarazione in entrambi i livelli; `needs_drop<T>()` legge il piano di distruzione dichiarato e rifiuta i testimoni incompleti. |
| `conversion` | `partial` | [`core-tests/intrinsics/conversion`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/conversion) — vedi [limitazioni della conversione in byte](#byte-conversion-limitations); anche la reinterpretazione dei bit di `Float32` presenta una limitazione in AOT. |
| `control` | `partial` | [`core-tests/intrinsics/control`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/control) — suggerimenti di salto, no-op e helper casuali del sistema operativo passano sotto l'interprete; il recupero del payload di panic con `catch_unwind` e l'unboxing generico di `expect<T>` sotto aritmetica rimangono limitati. |
| `platform` | `partial` | [`core-tests/intrinsics/platform`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/platform) — metadati del target, capacità atomiche, query sulle funzionalità della CPU, `rdtsc`/`rdtscp`, `spin_hint`. |
| `tensor` | `partial` | [`core-tests/intrinsics/tensor`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/tensor) — l'interprete esegue kernel CPU completi; AOT abbassa il gruppo fondamentale e solleva un trap esplicito sulle operazioni non supportate. |
| `simd` / `gpu` | `partial` | [`core-tests/intrinsics/simd`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/simd) · [`core-tests/intrinsics/gpu`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/gpu) — `simd` attualmente abbassa a ripiego scalare a corsia singola; `gpu` è privo di una conformità completa del backend. |
| `lowlevel/*` | `partial` | [`core-tests/intrinsics/lowlevel/mod`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/lowlevel/mod) — `lowlevel.mmio` funziona su entrambi i livelli; `x86_64`, `aarch64` e `kernel` sono privilegiati/`@llvm_only` e non sono disponibili nell'interprete. |
| `runtime/tier,time,mem_raw,cbgr,sync,tls` | `partial` | [`core-tests/intrinsics/runtime`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime) — suite ponte del runtime che coprono query sui livelli, orologi, memoria grezza, CBGR, futex/spinlock/fence/waitgroup e slot TLS passano sotto l'interprete. |
| `runtime/text` | `partial` | [`core-tests/intrinsics/runtime/text`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime/text) — il bridge di runtime di basso livello per UTF-8 e codifica del testo supera le suite unitarie e basate su proprietà sotto l'interprete; percorsi di integrazione selezionati restano parziali. |
| `runtime/io,os` | `unverified` | [`core-tests/intrinsics/runtime`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime) — i bridge di intrinseci di basso livello per il motore di I/O e le syscall del sistema operativo restano non verificati. |
| `runtime/scripting` | `partial` | [`core-tests/intrinsics/runtime/scripting`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime/scripting) — l'interprete copre classificazione degli esiti, `last_error_kind`, variabili globali, fuel della sandbox e marshaling di `List`; AOT senza un hook del compilatore segnala il tipo di errore `4`. |
| `runtime/async_ops` / `runtime/syscall` | `unverified` | [`core-tests/intrinsics/runtime/async_ops`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime/async_ops) · [`core-tests/intrinsics/runtime/syscall`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime/syscall) — dichiarazioni ABI grezze; preferisci wrapper tipizzati in `core.async` e `core.sys`. |
| moduli ombrello `mod` | `partial` | [`core-tests/intrinsics/mod`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/mod) · [`core-tests/intrinsics/runtime/mod`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime/mod) — preferisci liste esplicite di riesportazione alle importazioni wildcard tra parentesi graffe. |

Limitazioni trasversali aperte: dereferenziazione di puntatori grezzi sotto i
controlli di Livello 0, risoluzione non deterministica delle importazioni ombrello
con wildcard tra parentesi graffe, corpi generici precompilati selezionati di
intrinseci al di fuori della suite aritmetica, coercizione di letterali `Int`
nudi in parametri `USize`/`ISize` su funzioni libere precompilate, selezione del
ripiego `@cfg` su elementi `const` e isolamento dello stato tra test durante
esecuzioni di test dell'interprete ad alta concorrenza.

---

## Aritmetica {#arithmetic}

Aritmetica generica su `<T>` non vincolato o `<T: Integer>`. Diverse varianti coprono le semantiche
checked / wrapping / saturating / overflowing.

Per argomenti interi dello stesso tipo, `checked_add`, `checked_sub` e
`checked_mul` restituiscono `None` se il risultato esatto esce dall'intervallo
di quel tipo. I corrispondenti `saturating_add`, `saturating_sub` e
`saturating_mul` fissano il risultato al limite più vicino. Ad esempio,
sommare 250 e 10 come `UInt8` restituisce `None` per l'addizione checked e 255
per l'addizione saturante. Con operandi `Int64`, le stesse chiamate
restituiscono `Some(260)` e 260.

```verum
// Base
add<T>(a: T, b: T) -> T         sub<T>(a, b) -> T        mul<T>(a, b) -> T
div<T>(a, b) -> T                rem<T>(a, b) -> T        neg<T>(a) -> T
abs<T>(a) -> T                   signum<T>(a) -> T

// Checked — restituiscono Maybe<T>; None su overflow
checked_add<T>(a, b) -> Maybe<T>    checked_sub / checked_mul / checked_div
checked_rem / checked_neg / checked_abs / checked_shl / checked_shr

// Con segnalazione di overflow — restituiscono (result, overflowed: Bool)
overflowing_add<T>(a, b) -> (T, Bool)
overflowing_sub / overflowing_mul / overflowing_neg
overflowing_shl / overflowing_shr
add_overflow<T>(a, b) -> (T, Bool)  sub_overflow / mul_overflow

// Wrapping — aritmetica modulare, nessun overflow
wrapping_add<T: Integer>(a, b) -> T       wrapping_sub / wrapping_mul
wrapping_div / wrapping_rem / wrapping_neg / wrapping_abs / wrapping_shl / wrapping_shr

// Saturating — bloccano a T.MIN / T.MAX
saturating_add<T>(a, b) -> T      saturating_sub / saturating_mul
saturating_div<T: Integer>(a, b) -> T
saturating_neg / saturating_abs

// Confronto
eq<T>(a, b) -> Bool        ne / lt / le / gt / ge
min<T>(a, b) -> T          max<T>(a, b) -> T        clamp<T>(x, lo, hi) -> T

// Aritmetica estesa
widening_mul<T: Integer>(a, b) -> (T, T)          // parte bassa, parte alta
widening_mul_signed<T: Integer>(a, b) -> (T, T)
carrying_add<T: Integer>(a, b, carry: Bool) -> (T, Bool)
borrowing_sub<T: Integer>(a, b, borrow: Bool) -> (T, Bool)

// Utilità
leading_sign_bits<T>(a) -> Int
ilog2<T>(a) -> Int                       ilog10<T>(a) -> Int
is_power_of_two<T: Integer>(a) -> Bool
checked_next_power_of_two<T: Integer>(a) -> Maybe<T>
wrapping_next_power_of_two<T: Integer>(a) -> T
```

`widening_mul` restituisce le metà bassa e alta del prodotto senza segno
all'ampiezza intera dichiarata. `widening_mul_signed` interpreta entrambi gli
operandi come valori con segno in complemento a due di quell'ampiezza.
`carrying_add` e `borrowing_sub` restituiscono un riporto o un prestito senza
segno alla stessa ampiezza, anche quando gli argomenti hanno un tipo con segno.
Ad esempio, moltiplicare due valori `255_u8` produce `(1_u8, 254_u8)`. Le
operazioni su parola accettano interi primitivi e i loro alias trasparenti
tramite `core.base.protocols.Integer`. La conversione di un valore `UInt128` con
`as T` utilizza l'ampiezza e il segno della destinazione quando `T: Integer`. Ad
esempio, `254_u128` diventa `-2_i8` per `Int8` e `254_u8` per `UInt8`. I record
definiti dall'utente possono fornire l'aritmetica tramite protocolli di
operatore come `Mul`.

Sono fornite varianti specifiche per ampiezza (es. `wrapping_add_u32`,
`saturating_mul_u8`) per evitare l'istanziazione generica nei percorsi critici.

### Condizioni di panic nelle forme con trap {#panic-conditions-on-the-trapping-forms}

Le operazioni non-`checked` / non-`wrapping` / non-`saturating` vanno in panic
sugli input indicati di seguito. Usa la famiglia `checked_*` per gestire
l'errore senza andare in panic.

| Op | Va in panic su (intero con segno T) | Comportamento in virgola mobile |
|----|-------------------------------|-----------------|
| `add` / `sub` / `mul` | overflow / underflow | IEEE 754 — satura a `±inf` |
| `div` | `b == 0`; **inoltre** `T.MIN / -1` (il risultato matematico non è rappresentabile) | `x / 0.0 = ±inf`; `0.0 / 0.0 = NaN` |
| `rem` | `b == 0`; `T.MIN % -1` | IEEE 754 |
| `neg` / `abs` | `T.MIN` (il risultato matematico `\|T.MIN\|` non è rappresentabile) | inverte il segno / `abs(NaN) = NaN`, `abs(±inf) = +inf` |
| `wrapping_div` / `wrapping_rem` | `b == 0` (la coppia `T.MIN / -1` esegue il wrap invece di andare in panic) | n/d |

`signum` è totale: restituisce `-1` / `0` / `1` per gli interi; per un `NaN` in
virgola mobile restituisce `NaN`. `add` / `sub` / `mul` su `T` senza segno sono
le ordinarie operazioni modulari sull'ampiezza in bit e non vanno mai in panic
per overflow.

### Stato di conformità — aritmetica (parziale) {#conformance-status-arithmetic-partial}

Suite: `core-tests/intrinsics/arithmetic/`.

**Coperto sotto `--interp`:** `add`, `sub`, `mul`, `div`, `rem`, `neg`, `abs`,
`abs_signed`, `signum`; `checked_add`/`sub`/`mul`/`div`/`rem`/`neg`/`abs`/`shl`/`shr`
(più `_u64`); `add_overflow`, `sub_overflow`, `mul_overflow`, e
`overflowing_add`/`sub`/`mul`/`neg`/`shl`/`shr`; `wrapping_add`/`sub`/`mul`/`div`/`rem`/`neg`/`abs`/`shl`/`shr`
(`Int`) e le varianti per ampiezza `wrapping_*_u8`/`_i8`/`_u32`;
`saturating_add`/`sub`/`mul`/`div`/`neg`/`abs` e `saturating_*_u8`/`_i8`/`_u16`/`_i16`/`_u32`/`_i32`/`_i64`;
`widening_mul`, `widening_mul_signed`, `carrying_add`, `borrowing_sub`;
wrapper di confronto (`eq`/`ne`/`lt`/`le`/`gt`/`ge`); e utilità intere
(`leading_sign_bits`, `ilog2`, `ilog10`, `is_power_of_two`,
`checked_next_power_of_two`, `wrapping_next_power_of_two`). Le operazioni prive di
opcode VBC dedicati (`checked_rem`, `checked_shl`/`shr`,
`overflowing_neg`/`shl`/`shr`, `saturating_div`, `widening_mul[_signed]`,
`carrying_add`, `borrowing_sub`, `leading_sign_bits`, `ilog10`,
`is_power_of_two`, `checked_next_power_of_two`, `wrapping_next_power_of_two`)
sono implementate direttamente come corpi in puro Verum in
`core/intrinsics/arithmetic.vr`. Le dichiarazioni esplicite `mount X.{name}`
legano direttamente il nome intrinseco montato senza entrare in collisione con
overload non montati. Le funzioni libere generiche `min`, `max` e `clamp`
effettuano il lowering tramite gli intrinseci generici di confronto (`le` / `ge`)
per un ordinamento esatto tra tipi interi e in virgola mobile (corrispondente a
`x.min(y)`, `x.max(y)` e `x.clamp(lo, hi)`).

**Limitazione nota:**

- **Dispatch su chiamate annidate:** chiamate generiche annidate a intrinseci
  come `mul(a, add(b, c))` possono effettuare un dispatch errato della chiamata
  esterna. Preferisci le forme con operatori (`==`, `<`, `+`, `*`, …) e gli
  intrinseci specifici per ampiezza (`saturating_add_u32`, …) nelle espressioni
  generiche annidate.

---

## Bitwise {#bitwise}

```verum
bitand<T>(a, b) -> T        bitor / bitxor
bitnot<T>(a) -> T

shl<T>(a, n: UInt32) -> T   shr (arith)  lshr (logical)  ashr (arith)
rotl<T>(a, n: UInt32) -> T  rotr<T>(a, n: UInt32) -> T
fshl<T>(a, b, n: UInt32) -> T  fshr<T>(a, b, n: UInt32) -> T  // scorrimento a imbuto

clz<T>(a) -> Int            // conteggio zeri iniziali
ctz<T>(a) -> Int            // conteggio zeri finali
popcnt<T>(a) -> Int         // conteggio bit a 1
leading_ones<T>(a) -> Int   trailing_ones<T>(a) -> Int

bswap<T>(a) -> T            bitreverse<T>(a) -> T
byte_swap_bits<T>(a) -> T
```

Varianti dimensionate: `clz_u32`, `ctz_u64`, `popcnt_u64`, ecc.

Tutte le forme generiche operano su **ampiezza a 64 bit** (i valori interi VBC
sono `i64` a runtime — lo stesso modello di [aritmetica](#arithmetic)). Le
varianti di conteggio `_u32` rispettano l'ampiezza: `clz_u32` sottrae i bit
eccedenti del contenitore a 32 bit (`clz64(x) - 32`) e `ctz_u32` imposta un bit
di guardia (`ctz64(x | 1<<32)`) in modo che una parola tutta a zero produca
`32` e non `64`.

`byte_swap_bits` inverte l'ordine dei bit *all'interno* di ciascun byte (le
posizioni dei byte restano invariate) — l'identità
`byte_swap_bits = bswap ∘ bitreverse`. `ashr` estende il segno; `lshr` riempie
con zeri; `shr` semplice è aritmetico.

### Stato di conformità — bitwise (parziale) {#conformance-status-bitwise-complete}

Suite: `core-tests/intrinsics/bitwise/`. Sia `verum test --interp` sia
`verum test --aot` esercitano la superficie bitwise pubblica, incluse le leggi
dell'algebra booleana (commutatività, associatività, De Morgan, distributività,
idempotenza), gli invarianti di manipolazione dei bit (involuzioni,
preservazione di `popcnt`, inversa della rotazione), `clz_u32`/`ctz_u32`
accurati rispetto all'ampiezza, gli scorrimenti a destra logico e aritmetico
(`lshr`/`ashr`) e `byte_swap_bits`. Regressioni selezionate restano tracciate
nell'inventario di conformità.

In modalità di build AOT normale, il cog `core` della libreria standard viene
servito dall'archivio precompilato incorporato, cosicché il codegen nativo
compila solo le funzioni raggiungibili.

---

## Virgola mobile {#float}

```verum
// Elementari
sqrt<T>(x) -> T            cbrt / exp / expm1 / exp2 / exp10
log<T>(x) -> T             log1p / log10 / log2
pow<T>(x, y) -> T          powi<T>(x, n: Int32) -> T
hypot<T>(x, y) -> T

// Arrotondamento
floor<T>(x) -> T           ceil / round / roundeven / trunc / nearbyint / rint

// Fused
fma<T>(a, b, c) -> T       // a*b+c con singolo arrotondamento
fms<T>(a, b, c) -> T       // a*b-c

// Segno / grandezza
copysign<T>(mag, sign) -> T
minnum / maxnum            // gestione NaN IEEE 754
minimum / maximum          // sensibile allo zero con segno
fmod / remquo              fabs / fneg

// Trigonometria
sin / cos / tan / asin / acos / atan / atan2 / sincos

// Iperboliche
sinh / cosh / tanh / asinh / acosh / atanh

// Classificazione
is_nan / is_inf / is_finite / is_normal / is_subnormal
is_sign_negative / is_sign_positive / is_infinite
```

Per `Float32` e `Float64`, `exp10(x)` calcola dieci elevato a `x`. Entrambi gli
zeri con segno danno uno. Meno infinito dà zero positivo e più infinito dà più
infinito.

`remquo(x, y)` restituisce il resto IEEE e un `Int`. Arrotonda il quoziente
all'intero più vicino, risolvendo i pareggi verso l'intero pari. Il risultato
intero conserva i sette bit bassi della grandezza del quoziente con il segno del
quoziente. Un resto nullo conserva il segno di `x`. Un input `NaN`, un
dividendo infinito o un divisore nullo dà `(NaN, 0)`. Per un dividendo finito e
un divisore infinito, il risultato è `(x, 0)`.

### Operazioni sui bit IEEE 754 {#ieee-754-bit-operations}

```verum
f32_to_bits(f: Float32) -> UInt32          f32_from_bits(b: UInt32) -> Float32
f64_to_bits(f: Float64) -> UInt64          f64_from_bits(b: UInt64) -> Float64

f32_infinity() / f32_neg_infinity() / f32_nan()
f64_infinity() / f64_neg_infinity() / f64_nan()

infinity() -> Float       nan() -> Float        epsilon() -> Float
min_positive() -> Float   max_float() -> Float
```

Modello a runtime: i float VBC sono **f64** IEEE (`Float32` viene esteso a `f64`
a runtime); le forme generiche sono nativamente `f64` mentre `_f32`/`_f64`
mantengono la propria ampiezza. La maggior parte delle funzioni effettua il
dispatch tramite un opcode `MathExtended` (~2 ns).

### Stato di conformità — virgola mobile (parziale) {#conformance-status-float-partial}

Suite: `core-tests/intrinsics/float/`. Entrambi i livelli registrano e abbassano
la matematica elementare, l'arrotondamento al pari (`roundeven`, `rint`,
`nearbyint` tramite `MathSubOpcode::RoundEvenF64`), `trunc` (tramite
`trunc_f64`), gli estremi (`minimum`, `maximum`), i predicati di classificazione
(`is_subnormal`, `is_sign_negative`, `is_sign_positive`), `expm1`, `log1p`,
`hypot`, `cbrt`, `powi` e le costanti IEEE-754 (`epsilon`, `min_positive`,
`max_float`).

**Limitazione nota — solo AOT (l'interprete passa):** la negazione polimorfica
in virgola mobile (`fneg`/`fms`) non nega i float nell'abbassamento AOT.

---

## Operazioni atomiche {#atomic}

`MemoryOrder` ha cinque varianti: `Relaxed`, `Acquire`, `Release`, `AcqRel` e
`SeqCst`. Ogni operazione accetta un ordinamento esplicito.

| Operazione | Vincolo generico | Memoria e risultato |
|---|---|---|
| `atomic_load` | `T: Atomic` | Legge `&T`, restituisce `T` |
| `atomic_store` | `T: Atomic` | Scrive un valore in `&mut T` |
| `atomic_xchg` | `T: Atomic` | Scambia attraverso `&mut T`, restituisce il valore precedente |
| `atomic_cmpxchg`, `atomic_cmpxchg_weak` | `T: Atomic` | Confronta e scambia attraverso `&mut T`, restituisce `(T, Bool)` |
| `atomic_add`, `atomic_sub` | `T: Atomic + Integer` | Aggiorna attraverso `&mut T`, restituisce il valore precedente |
| `atomic_max`, `atomic_min` | `T: Atomic + Integer` | Usa il confronto con segno e restituisce il valore precedente |
| `atomic_umax`, `atomic_umin` | `T: Atomic + Integer` | Usa il confronto senza segno e restituisce il valore precedente |
| `atomic_and`, `atomic_nand`, `atomic_or`, `atomic_xor` | `T: Atomic + Integer` | Esegue un aggiornamento bit a bit e restituisce il valore precedente |

Compare-and-exchange accetta ordinamenti separati per successo e fallimento. La
variante debole può fallire in modo spurio. `atomic_fence(order)` e
`compiler_fence(order)` forniscono barriere senza un operando di memoria.

`Atomic` e `Integer` sono capacità indipendenti: l'aritmetica intera include
valori a 128 bit, mentre le implementazioni atomiche standard coprono ampiezze
scalari fino a 64 bit. `target_has_atomic<T>()` verifica il supporto per il
target selezionato; un'implementazione del protocollo da sola non stabilisce il
supporto del target né l'assenza di lock.

Le 11 operazioni RMW generiche (`atomic_xchg`, `atomic_add`, `atomic_sub`,
`atomic_and`, `atomic_nand`, `atomic_or`, `atomic_xor`, `atomic_max`,
`atomic_min`, `atomic_umax`, `atomic_umin`) dispongono di voci di registro
dirette che preservano l'ampiezza (`DeclaredAtomicRmw`); `atomic_load`,
`atomic_store`, `atomic_cmpxchg` e `atomic_cmpxchg_weak` rimandano ancora ad
alias di operazioni VBC a 64 bit, quindi usa le primitive esplicite specifiche
per ampiezza per una memoria più stretta. Anche le funzioni di inoltro
generiche possono essere rifiutate con `E312` mentre il checker stabilisce la
provenienza dei riferimenti memorizzati. Queste limitazioni risiedono nel
percorso del wrapper generico, indipendentemente dalla query sulle capacità del
target. Vedi
[l'implementazione del dispatch degli intrinseci](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/intrinsics/mod.rs).

### Primitive VBC dirette specifiche per ampiezza {#vbc-direct-width-specific-primitives}

```verum
atomic_load_u8/u16/u32/u64/i32/i64/ptr(ptr, order: UInt8) -> T
atomic_store_u8/u16/u32/u64/i32/i64/ptr(ptr, value, order: UInt8)
atomic_cas_u8/u16/u32/u64/i32/i64/ptr(ptr, expected, desired, success_order: UInt8, failure_order: UInt8) -> (T, Bool)
atomic_fetch_add_u8/u16/u32/u64/i64(ptr, delta, order: UInt8) -> T
atomic_fetch_sub_u8/u16/u32/u64/i64(ptr, delta, order: UInt8) -> T
atomic_fetch_and_u8/u16/u32/u64(ptr, mask, order: UInt8) -> T
atomic_fetch_or_u8/u16/u32/u64(ptr, mask, order: UInt8) -> T
atomic_fetch_xor_u8/u32/u64(ptr, mask, order: UInt8) -> T
atomic_exchange_u8/u16/u32/u64/i32/i64(ptr, new, order: UInt8) -> T
```

### Dimensione Int (ampiezza del puntatore della piattaforma) {#int-sized-platform-pointer-width}

```verum
atomic_load_int / atomic_store_int
atomic_cmpxchg_int / atomic_fetch_add_int
```

Ogni intrinseco `atomic_cas_*` restituisce `(T, Bool)` — `(observed_value, succeeded)`:
in caso di successo `observed == expected` e viene installato `desired`
(`succeeded == true`); in caso di fallimento `observed` è il valore corrente
della cella e la cella resta intatta (`succeeded == false`). Le costanti
`ORDERING_*` costituiscono la scala di intensità `UInt8` (`Relaxed` = `0` …
`SeqCst` = `4`) consumata dagli intrinseci tipizzati per ampiezza; il tipo
algebrico `MemoryOrder` è la superficie tipizzata su di esse.

### Stato di conformità — operazioni atomiche (parziale) {#conformance-status-atomic-partial}

Suite: `core-tests/intrinsics/atomic/`. I test di conformità a thread singolo
verificano la semantica dei valori (risultato read-modify-write e valore
precedente restituito) per load/store, `fetch_add`/`sub`/`and`/`or`/`xor`,
`exchange`, compare-and-swap e barriere sotto l'interprete. Le operazioni
atomiche load, store, compare-exchange e RMW operano inoltre in modo uniforme
attraverso i confini di chiamata sia su registri scalari locali esposti sia su
campi di record tra Livello 0 e Livello 1, rifiutando in modo pulito prima
dell'accesso in memoria i vettori incompatibili (intestazioni di oggetti heap
gestiti, ampiezze scalari non corrispondenti, indirizzi di registri esposti
ritirati, operandi non interi e scritture attraverso prestiti in sola lettura).

**Limitazioni note — solo AOT:** i test operativi che guidano operazioni
atomiche attraverso un puntatore grezzo ottenuto da `List.as_mut_ptr()`
falliscono sotto AOT (inclusi semplici `store` e `load`) a causa del percorso di
archiviazione con puntatore grezzo basato su `List` in AOT, piuttosto che delle
istruzioni atomiche stesse. Il tipo `MemoryOrder`, le costanti `ORDERING_*` e le
barriere passano su entrambi i livelli. La semantica di ordinamento tra thread
appartiene a una suite sulla concorrenza (fuori ambito qui).

---

## Memoria {#memory}

```verum
// In blocco
memmove(dst: &mut Byte, src: &Byte, count: USize)
memcpy(dst: &mut Byte, src: &Byte, count: USize)
memset(dst: &mut Byte, val: Byte, count: USize)
memcmp(a: &Byte, b: &Byte, count: USize) -> Int32

// Tipizzate
copy<T>(src: &T, dst: &mut T)
copy_nonoverlapping<T>(src: &T, dst: &mut T, count: USize) // UB se sovrapposte
swap<T>(a: &mut T, b: &mut T)
replace<T>(dst: &mut T, value: T) -> T
forget<T>(value: T)                                // leak, nessun drop
transmute<S, D>(value: S) -> D                    // reinterpreta i bit

// Puntatori
ptr_read<T>(p: *const T) -> T
ptr_read_unaligned<T>(p: *const T) -> T
ptr_read_volatile<T>(p: *const T) -> T
ptr_write<T>(p: *mut T, v: T)
ptr_write_unaligned<T>(p: *mut T, v: T)
ptr_write_volatile<T>(p: *mut T, v: T)
ptr_write_bytes<T>(p: *mut T, byte: Byte, count: USize)
ptr_offset<T>(p: *const T, count: ISize) -> *const T
ptr_offset_mut<T>(p: *mut T, count: ISize) -> *mut T
ptr_add<T>(p, count) / ptr_sub<T>(p, count)
null_ptr<T>() -> *const T          null_ptr_mut<T>() -> *mut T
ptr_is_null<T>(p) -> Bool
ptr_is_aligned<T>(p) -> Bool       ptr_is_aligned_to<T>(p, align: USize) -> Bool
drop_in_place<T>(p: *mut T)

// Slice (unsafe)
slice_from_raw_parts<T>(p: *const T, len: USize) -> &[T]
slice_from_raw_parts_mut<T>(p: *mut T, len: USize) -> &mut [T]
slice_len<T>(s: &[T]) -> USize
slice_as_ptr<T>(s: &[T]) -> *const T
slice_as_mut_ptr<T>(s: &mut [T]) -> *mut T
slice_get_unchecked<T>(s: &[T], i: USize) -> &T
slice_get_unchecked_mut<T>(s: &mut [T], i: USize) -> &mut T
slice_subslice<T>(s: &[T], start: USize, end: USize) -> &[T]
slice_subslice_mut<T>(s: &mut [T], start: USize, end: USize) -> &mut [T]
slice_split_at<T>(s: &[T], at: USize) -> (&[T], &[T])
slice_split_at_mut<T>(s: &mut [T], at: USize) -> (&mut [T], &mut [T])

// Inizializzazione grezza
public unsafe fn uninit<T>() -> T
public unsafe fn zeroed<T>() -> T

// Operazioni su singolo registro da core.intrinsics.lowlevel.mmio
volatile_load<T: Copy>(ptr: *volatile T) -> T
volatile_store<T: Copy>(ptr: *volatile mut T, value: T)
volatile_load_acquire<T: Copy>(ptr: *volatile T) -> T
volatile_store_release<T: Copy>(ptr: *volatile mut T, value: T)

// Operazioni su blocchi unsafe e archiviazione delle liste da core.intrinsics.memory
public unsafe fn list_storage_move<T>(list: &mut List<T>, source: Int, target: Int, count: Int) -> ()
// Helper correlati: list_storage_stride, list_storage_read, list_storage_write, list_storage_resize
volatile_copy<T>(src: *const T, dst: *mut T, count: USize)
volatile_set<T>(dst: *mut T, val: T, count: USize)

// Conversione a riferimento
ptr_to_ref<T>(p: *const T) -> &T                   // UB se nullo
ptr_to_mut_ref<T>(p: *mut T) -> &mut T
```

Una slice grezza su `*const Byte` legge byte contigui a partire dall'indirizzo
fornito. Per scrivere byte sul posto, fornisci un `*mut Byte` a
`slice_from_raw_parts_mut`. La lunghezza conta gli elementi. Quando il
proprietario è un `List<Byte>`, usa il suo metodo `as_slice()` o
`as_mut_slice()` in modo che la vista mantenga il layout di archiviazione della
lista.

`list_storage_move` sposta `count` slot di elementi all'interno di una singola
lista presa in prestito esclusivo e restituisce `()`. Entrambi gli intervalli
devono rientrare nella capacità della lista e possono sovrapporsi. L'operazione
lascia invariata la lunghezza e non esegue né clonazioni né distruzioni degli
elementi. Il chiamante deve tenere traccia di quali slot restano inizializzati
e assicurarsi che ogni valore attivo venga distrutto esattamente una volta. Lo
spostamento di un riferimento tra slot ne preserva il lifetime originale.

Le chiamate dirette a `@intrinsic("replace", slot, replacement)` seguono lo
stesso contratto verificato di scrittura su slot di `core.base.memory.replace`:
il type checker verifica l'arità, richiede un riferimento mutabile esclusivo
allo slot, controlla la tipizzazione della sostituzione, applica le regole di
call-loan e consumo affine, rifiuta le fughe di riferimenti checked, preserva il
tracciamento dell'origine del vecchio payload sul valore restituito e mantiene la
provenienza della scrittura dello stored-loan sullo slot di destinazione.

### Tracciamento dell'inizializzazione {#tracking-initialization}

Usa `Maybe<T>` quando devi verificare se uno slot contiene un valore.
`is_some()` controlla la variante senza leggere la memoria grezza.
`replace(value)` memorizza `Some(value)` e restituisce l'opzione precedente.
`take()` restituisce l'opzione corrente e lascia `None`. Zero è un payload
valido.

```verum
fn main() {
    let mut slot: Maybe<Int> = Maybe.None;
    assert(!slot.is_some());
    let previous = slot.replace(0);
    assert(previous.is_none());
    assert(slot.is_some());
    let value = slot.take();
    assert(value == Maybe.Some(0));
    assert(slot.is_none());
}
```

In `core.intrinsics.memory`, le funzioni unsafe `uninit<T>()` e `zeroed<T>()`
restituiscono direttamente `T` e preservano il layout di archiviazione
dichiarato di `T` (`InitMemory`) attraverso l'istanziazione generica su entrambi
i livelli di esecuzione. Inizializza la memoria ottenuta da `uninit<T>()` prima
di leggerla o distruggerla. Usa il risultato di `zeroed<T>()` come valore solo
quando il pattern di bit tutto a zero è valido per `T`.

Per l'inizializzazione manuale, `core.base.memory.MaybeUninit<T>` racchiude un
singolo `T` senza un tag di inizializzazione. Tieni traccia personalmente delle
scritture riuscite, incluse le scritture tramite `as_mut_ptr()`. Chiama
`assume_init()`, `assume_init_ref()` o `assume_init_mut()` solo dopo aver
stabilito che lo slot contiene un `T` valido. Un riferimento grezzo non può
stabilire tale fatto.

Il metodo `write(value)` del wrapper sovrascrive lo slot senza distruggere il
vecchio payload. Anche la distruzione del wrapper salta il distruttore del
payload. Prima di riutilizzare o rilasciare la memoria, sposta fuori o distruggi
qualsiasi valore attivo esattamente una volta.

### Memoria grezza e allineamento {#raw-memory-and-alignment}

Usa `ptr_is_aligned<T>` per verificare l'indirizzo rispetto a `T.alignment`.
Questo controllo non legge il valore né stabilisce che l'indirizzo sia attivo.
Usa `ptr_read_unaligned<T>` o `ptr_write_unaligned<T>` per un valore a un
indirizzo che potrebbe non avere l'allineamento naturale di `T`. Il chiamante
richiede una regione attiva, leggibile o scrivibile che copra l'intero valore.
Un valore letto dalla memoria deve avere una rappresentazione valida per il
proprio tipo dichiarato. Chiama `volatile_copy` e `volatile_set` in un blocco
`unsafe`. Il conteggio è espresso in elementi. Fornisci un intero concreto di
ampiezza 8, 16, 32 o 64 bit, `Float32`, `Float64`, `Bool` o `Char`. Un
parametro di tipo aperto o un record della stessa dimensione non può stabilire
il tipo di elemento.

Per un conteggio diverso da zero, fornisci puntatori allineati e spazio
scrivibile sufficiente alla destinazione. Una copia richiede inoltre elementi
sorgente inizializzati e leggibili. Sono consentiti intervalli sovrapposti. Una
self-copy esegue ciascuna lettura e scrittura volatile. Un conteggio pari a zero
consente puntatori nulli. L'accesso volatile non fornisce alcuna atomicità né
sincronizzazione.

Una scrittura grezza trasferisce la proprietà del suo argomento e salta il
distruttore del contenuto precedente. Rilascia prima qualsiasi proprietario
precedente. Dopo aver riletto un valore affine, consuma quel proprietario una
sola volta e tratta i vecchi byte come non inizializzati. Un record con più
campi occupa slot di valore Verum completi. Per un formato wire esterno, leggi
i singoli campi scalari e tieni conto esplicitamente dell'ordine dei byte.

---

## Informazioni sui tipi {#type-info}

Usa le proprietà dei tipi per il layout di archiviazione e l'identità. Esse
conservano gli argomenti di tipo esatti attraverso le chiamate generiche e il
bytecode salvato.

| Proprietà | Risultato | Significato |
|----------|--------|---------|
| `T.size` | `Int` | Dimensione di archiviazione dichiarata in byte |
| `T.alignment` | `Int` | Allineamento di archiviazione richiesto |
| `T.stride` | `Int` | Passo allineato tra elementi di un array |
| `T.bits` | `Int` | Dimensione di archiviazione dichiarata in bit |
| `T.id` | `UInt64` | Identità verificata all'interno di un singolo programma collegato |
| `T.name` | `Text` | Nome diagnostico del tipo completo |

Le dimensioni derivano dalla dichiarazione risolta, inclusi alias e argomenti
generici. La scrittura sintattica di un tipo non ne stabilisce il layout. I
metadati di layout mancanti costituiscono un errore; non producono una
dimensione predefinita della parola macchina.

`T.id` identifica il tipo completo risolto all'interno di un singolo programma
collegato. Gli alias condividono l'identità con i propri target; le
dichiarazioni nominali e gli argomenti generici restano distinti.
L'implementazione verifica la chiave completa prima di accettare un
identificatore compatto. Testimoni mancanti o una collisione producono un
errore. Questi numeri non sono schemi persistenti né identificatori validi tra
build diverse. Vedi
[proprietà dei tipi](/it/docs/language/type-properties#names-and-identifiers).

`T.name` risolve gli alias e include i proprietari nominali e gli argomenti
generici. È testo diagnostico, non una chiave univoca né un'autorizzazione a
eseguire il cast di un valore. I tipi chiamabili il cui contratto computazionale
completo non è disponibile al VBC e le proiezioni non risolte vengono rifiutati
anziché ricevere un nome cancellato.

`core.intrinsics.type_info` esporta due query aggiuntive:

- `needs_drop<T>() -> Bool` segnala se il piano di distruzione effettivo
  appartenente alla dichiarazione esegue una pulizia. La mancanza di prove su
  campi o distruttori è un errore. Un record posseduto richiede pulizia anche
  se i suoi campi sono scalari.
- `min_align() -> USize` ottiene l'allineamento primitivo minimo dal layout in
  byte dichiarato.

---

## Conversione {#conversion}

```verum
// Intero ↔ virgola mobile
int_to_float<I, F>(x: I) -> F        uint_to_float<U, F>(x: U) -> F
float_to_int<F, I>(x: F) -> I        float_to_uint<F, U>(x: F) -> U

// Precisione
fpext<S, D>(x: S) -> D               fptrunc<S, D>(x: S) -> D
sext<S, D>(x: S) -> D                zext<S, D>(x: S) -> D
itrunc<S, D>(x: S) -> D

// Reinterpretazione a livello di bit
unsafe fn bitcast<S, D>(x: S) -> D   // scalari numerici di uguale ampiezza

// Layout in byte
to_le_bytes<T, const N: USize>(x: T) -> [Byte; N]
to_be_bytes<T, const N: USize>(x: T) -> [Byte; N]
to_ne_bytes<T, const N: USize>(x: T) -> [Byte; N]
from_le_bytes<T, const N: USize>(bytes: [Byte; N]) -> T
from_be_bytes<T, const N: USize>(bytes: [Byte; N]) -> T
from_ne_bytes<T, const N: USize>(bytes: [Byte; N]) -> T

// Specifici per ampiezza: ingresso/uscita Int, con array di 2, 4 o 8 byte
to_le_bytes_2 / _4 / _8
to_be_bytes_2 / _4 / _8
from_le_bytes_2 / _4 / _8
from_be_bytes_2 / _4 / _8

// Ordine dei byte (endianness)
to_le<T>(x) / to_be<T>(x) / from_le<T>(x) / from_be<T>(x)

// Comodità
int_to_bytes<T, const N: USize>(x: T) -> [Byte; N]
f32_to_bits(f) -> UInt32             f32_from_bits(b) -> Float32
f64_to_bits(f) -> UInt64             f64_from_bits(b) -> Float64
```

Usa `bitcast` all'interno di un blocco `unsafe` per reinterpretare i bit di un
intero o di un valore in virgola mobile IEEE. Entrambi gli argomenti di tipo
devono risolversi in scalari numerici di uguale ampiezza in bit. Un riferimento,
un record o un handle non può fungere da scalare numerico solo perché la sua
memoria ha la stessa dimensione.

Per le coppie IEEE fisse, usa `f32_to_bits`, `f32_from_bits`, `f64_to_bits` e
`f64_from_bits`. L'interprete rifiuta i pattern NaN binary64 che entrerebbero
in conflitto con i suoi tag di valore. Sui target little-endian `to_le` e
`from_le` preservano l'ordine dei byte, mentre `to_be` e `from_be` lo
invertono.

### Stato di conformità — conversione (parziale) {#conformance-status-conversion-partial}

Suite: `core-tests/intrinsics/conversion/`.

Il supporto per la conversione in byte dipende dalla dichiarazione numerica
selezionata e dal backend di esecuzione. Le dichiarazioni in
[`core/intrinsics/conversion.vr`](https://github.com/verum-lang/verum/blob/main/core/intrinsics/conversion.vr)
specificano le forme dei risultati; il produttore selezionato ne determina
inoltre l'archiviazione.

### Limitazioni della conversione in byte {#byte-conversion-limitations}

I normali controlli dell'interprete su macOS arm64 verificano ogni byte di
uscita per queste forme:

| Chiamata e binding del risultato | Interprete |
|---|---|
| `UInt64.to_be_bytes()`, tipo di risultato inferito | I byte attesi passano, incluse le letture indicizzate in un ciclo. |
| `UInt64.to_be_bytes()` o `UInt64.to_le_bytes()`, risultato esplicito `[Byte; 8]` | I byte attesi passano. |
| Letterale tipizzato `[Byte; 8]` | I byte attesi passano. |
| `UInt16.to_be_bytes()` con `[Byte; 2]`, o `UInt32.to_be_bytes()` con `[Byte; 4]` | I byte attesi passano. |

La validazione AOT resta separata. Controlli mirati LLVM/JIT coprono corpi
numerici selezionati e l'archiviazione dei risultati di chiamata di array, ma non
stabiliscono programmi AOT completi, conversioni inverse né usi arbitrari ai
confini delle funzioni. I consumatori nativi con archiviazione non dimostrata
mantengono i
[rifiuti di compilazione documentati](/it/docs/architecture/codegen#storage-of-array-call-results).

Gli array di byte a dimensione fissa non hanno un unico layout di archiviazione
universale. Funzioni selezionate con firme di array identiche possono
restituire valori compattati o supportati da lista. Il binding di un risultato
a `[Byte; N]` non lo copia di per sé in un buffer di byte contiguo. Né un tipo
di ritorno dichiarato né un controllo sugli elementi riuscito stabilisce un
puntatore grezzo ai byte sicuro per FFI. Segui il
[contratto sui buffer di byte](https://github.com/verum-lang/verum/blob/main/docs/architecture/ffi-byte-buffer-contract.md)
per il produttore e il consumatore effettivi sul backend di destinazione.

Anche [`Sha256.digest`](/it/docs/stdlib/hash#core-hash-crypto-the-collision-resistant-digests)
restituisce il digest atteso per un input noto tramite il normale interprete,
inclusa la sua conversione interna della lunghezza in big-endian. Altri hash e
l'esecuzione nativa dei digest richiedono una propria validazione.

La reinterpretazione dei bit di `Float32` presenta una limitazione AOT separata:
`f32_to_bits` e `f32_from_bits` possono restituire `0` invece del pattern di bit
atteso.

---

## Controllo {#control}

```verum
trap() -> !                         // interruzione — «non dovrebbe essere eseguito»
unsafe fn unreachable() -> !         // suggerimento di UB
debugtrap()                          // breakpoint
nop()                                 // segnaposto no-op
unsafe fn assume(cond: Bool)          // suggerimento per l'ottimizzatore
likely(cond: Bool) -> Bool            // suggerimento di predizione dei salti
unlikely(cond: Bool) -> Bool
expect<T>(value: T, expected: T) -> T

prefetch_read<T>(p: *const T, locality: UInt32)
prefetch_write<T>(p: *mut T, locality: UInt32)

panic(msg: Text) -> !
abort() -> !                          // immediato; nessun unwinding
debug_assert(cond, msg)
unsafe fn unreachable_unchecked() -> !
panic_impl(message: Text, file: Text, line: Int, column: Int) -> !

catch_unwind<T>(f: fn() -> T) -> Result<T, IntrinsicPanicInfo>

random_float() -> Float               // RNG del sistema operativo
random_u64() -> UInt64
```

`core.intrinsics.control.catch_unwind` esegue una callback sincrona e
restituisce il suo valore in `Result.Ok`. Se intercetta un panic, l'errore è un
`IntrinsicPanicInfo`. Chiama `message()` per prenderne in prestito il testo e
`location()` per ottenere un `IntrinsicSourceLocation` opzionale in prestito.
Leggi la posizione con `file()`, `line()`, `column()` e `offset()`. Il punto
di ingresso `panic_impl` fornisce file, riga e colonna e registra un offset
pari a zero.
[Test sul payload di panic](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/tests/catch_unwind_payload.rs)

### Stato di conformità — controllo (non verificato) {#conformance-status-control-value-surface-both-tiers}

Suite: `core-tests/intrinsics/control/` (`verum test --interp` e `--aot`).

Gli intrinseci **branch-hint** sono semanticamente trasparenti — guidano
l'ottimizzatore restituendo invariato il loro operando primario: `likely(c)` /
`unlikely(c)` restituiscono `c`, e `expect<T>(v, hint)` restituisce `v` (il
suggerimento è puramente indicativo).

`likely`, `unlikely` ed `expect` vengono abbassati tramite l'intrinseco
registrato `expect`, che restituisce invariato il suo primo argomento e tratta
l'operando di suggerimento come indicativo su entrambi i livelli di esecuzione.

Le operazioni coperte includono identità dei suggerimenti di salto
(`Int` / `Bool` / `Text`), `nop()` / `assume(true)` / `debug_assert(true)`,
`random_float()` ∈ `[0.0, 1.0)`, `random_u64()` e suggerimenti incorporati nel
flusso di controllo.

**Limitazione nota:** il generico `expect<T>` può restituire una
rappresentazione boxed del valore il cui uso aritmetico
(`acc + expect(i * i, 0)`) produce un risultato errato; i suggerimenti non
generici `likely` e `unlikely` non ne sono interessati.

I test sul payload di panic coprono il completamento normale della callback e il
recupero di un panic localizzato nell'interprete, inclusa l'esecuzione da
bytecode serializzato. La copertura per le operazioni divergenti e di prefetch
resta parziale.

---

## Piattaforma {#platform}

Le costanti di target e di modalità di compilazione usano la configurazione di
compilazione selezionata. `is_debug()` segue il proprio flag delle asserzioni di
debug; `is_release()` è il suo complemento. Queste query descrivono il target,
non la macchina su cui gira il compilatore.

```verum
is_debug() -> Bool          is_release() -> Bool

target_os() -> UInt8           // codifica compatta, vedi platform.vr
target_arch() -> UInt8
target_pointer_width() -> UInt32
target_is_little_endian() -> Bool

rdtsc() -> UInt64                         // x86_64
rdtscp() -> (UInt64, UInt32)              // x86_64
spin_hint()                                // istruzione pause / yield
```

Su x86_64, `rdtscp()` legge insieme il contatore time-stamp e `IA32_TSC_AUX`.
Il sistema operativo sceglie il valore ausiliario. Esso può avere un significato
diverso da un ID del processore. L'esecuzione richiede il permesso di usare
CPUID e leggere il contatore, e fallisce su una CPU priva di RDTSCP. Questa
operazione non fornisce una barriera di memoria completa né sincronizzazione tra
core.

`target_has_atomic<T>()` segnala il supporto per l'archiviazione atomica per un
tipo intero, booleano o puntatore dichiarato, inclusi gli alias. Combina il
limite di ampiezza atomica del backend selezionato con le ampiezze
implementate dal VBC. Una dimensione uguale non rende atomico un record; gli
argomenti di tipo non risolti vengono rifiutati. Il bytecode generico conserva
il testimone di tipo e lo valuta rispetto al target di esecuzione.

`target_has_feature(feature: Text)` interroga il catalogo delle funzionalità CPU
selezionato per nome esatto. I nomi disabilitati e sconosciuti restituiscono
`false`; metadati di target non disponibili costituiscono un errore. Le opzioni
di CPU e funzionalità governano sia le query sia la generazione di codice nativo.
Nomi di CPU non validi e selettori di funzionalità vengono rifiutati.

Il supporto all'archiviazione atomica segue il modello di esecuzione del target;
non promette il multithreading a memoria condivisa. Ad esempio, WebAssembly può
supportare operazioni di archiviazione atomica nel proprio modello a thread
singolo senza la funzionalità CPU `atomics`. Usa la query sulle funzionalità
quando questa distinzione conta. Queste funzioni non estendono i predicati
`@cfg` supportati. Gli embedder VBC autonomi devono fornire esplicitamente le
capacità del target; capacità mancanti non diventano mai una risposta stimata.

---

## SIMD {#simd}

Primitive a livello di corsia (`core/intrinsics/simd.vr`). L'API di livello
superiore risiede in [`simd`](/it/docs/stdlib/simd).

```verum
simd_splat<V, T>(val: T) -> V
simd_extract<V, T>(vec: V, idx: UInt32) -> T
simd_insert<V, T>(vec: V, idx: UInt32, val: T) -> V
simd_shuffle<V, M>(a: V, b: V, mask: M) -> V

// Riduzioni orizzontali
simd_reduce_add<V, T>(vec: V) -> T
simd_reduce_mul<V, T>(vec: V) -> T
simd_reduce_min<V, T>(vec: V) -> T
simd_reduce_max<V, T>(vec: V) -> T
simd_reduce_and<V, T>(vec: V) -> T
simd_reduce_or<V, T>(vec: V) -> T
simd_reduce_xor<V, T>(vec: V) -> T

// Aritmetica elemento per elemento
simd_add<V>(a: V, b: V) -> V      simd_sub<V>(a: V, b: V) -> V
simd_mul<V>(a: V, b: V) -> V      simd_div<V>(a: V, b: V) -> V
simd_neg<V>(a: V) -> V            simd_abs<V>(a: V) -> V
simd_sqrt<V>(a: V) -> V           simd_fma<V>(a: V, b: V, c: V) -> V
simd_min<V>(a: V, b: V) -> V      simd_max<V>(a: V, b: V) -> V

// Confronti e selezione mascherata
simd_cmp_eq<V, M>(a: V, b: V) -> M   simd_cmp_ne<V, M>(a: V, b: V) -> M
simd_cmp_lt<V, M>(a: V, b: V) -> M   simd_cmp_le<V, M>(a: V, b: V) -> M
simd_cmp_gt<V, M>(a: V, b: V) -> M   simd_cmp_ge<V, M>(a: V, b: V) -> M
simd_select<M, V>(mask: M, a: V, b: V) -> V

// Operazioni bitwise e di scorrimento
simd_bitwise_and<V>(a: V, b: V) -> V  simd_bitwise_or<V>(a: V, b: V) -> V
simd_bitwise_xor<V>(a: V, b: V) -> V  simd_bitwise_not<V>(a: V) -> V
simd_shift_left<V, S>(a: V, amount: S) -> V
simd_shift_right<V, S>(a: V, amount: S) -> V
```

---

## Tensori {#tensor}

Calcolo tensoriale a runtime su **handle opachi** (`Int` in superficie). Supporta
`math.tensor` e lo stack di autodiff. L'interprete esegue kernel CPU
(`crates/verum_vbc/src/interpreter/tensor.rs`; inclusi SVD/QR/eig/einsum/conv2d);
il Livello 1 abbassa direttamente a LLVM IR senza shim C/C++.

**Contratto wire e codifica dei sub-opcode.** Ogni intrinseco tensoriale emette
`Opcode::TensorExtended` (`0xFC`) con operandi `[dst][mode?][arg-registers…]` —
tutti i valori arrivano nei registri, mai come immediati in linea, e
l'involucro dei byte degli operandi (non le letture del ramo) fa avanzare il
flusso di istruzioni. Questa è l'unica autorità condivisa da emettitore, rami
dell'interprete e abbassamento AOT. All'interno di `TensorSubOpcode`:

- A `TensorSubOpcode::BatchNorm` è assegnato il sub-opcode **`0xB9`**.
- Il byte di sub-opcode **`0xFF`** è riservato in modo permanente come
  `TENSOR_EXT_ESCAPE_SUB_OP` per gli involucri di escape estesi
  `TensorExtSubOpcode` (`[0xFC, 0xFF, varint(1 + payload_len), ext_sub_op, payload...]`).
  `TensorSubOpcode::from_byte(0xFF)` è permanentemente `None`, garantendo che
  gli operandi di `BatchNorm` non possano entrare in collisione con gli
  involucri di escape.

### Tipi di elementi (costanti `DTYPE_*`) {#element-dtypes-dtype-constants}

Passali a `tensor_new` / `tensor_fill` / `tensor_from_slice` / `tensor_cast` —
rispecchiano la codifica in byte del `DType` a runtime:

| Costante | Id | | Costante | Id |
|---|---|---|---|---|
| `DTYPE_F32` | 0 | | `DTYPE_U64` | 8 |
| `DTYPE_F64` | 1 | | `DTYPE_U32` | 9 |
| `DTYPE_F16` | 2 | | `DTYPE_U16` | 10 |
| `DTYPE_BF16` | 3 | | `DTYPE_U8` | 11 |
| `DTYPE_I64` | 4 | | `DTYPE_BOOL` | 12 |
| `DTYPE_I32` | 5 | | `DTYPE_COMPLEX64` | 13 |
| `DTYPE_I16` | 6 | | `DTYPE_COMPLEX128` | 14 |
| `DTYPE_I8` | 7 | | | |

Le letture (`tensor_get_scalar → Float`) e le scritture (`tensor_set_scalar`,
riempimenti, copie `from_slice`) effettuano la **conversione del dtype** in
entrambe le direzioni, inclusi i tensori `F32` e interi. L'allocazione nativa
dei tensori, l'inizializzazione da slice e la deallocazione
(`verum_tensor_free`) calcolano la dimensione in byte del buffer di supporto
dal `dtype` `u8` memorizzato nell'intestazione del tensore (`16` byte per
elemento per `DTYPE_COMPLEX128`, `8` byte per elemento per i dtype scalari), in
modo che le ampiezze di allocazione e deallocazione corrispondano sempre.

### Tabelle degli opcode {#op-code-tables}

| op `tensor_unop` | | op | | op |
|---|---|---|---|---|
| 0 neg | | 5 sin | | 10 relu |
| 1 abs | | 6 cos | | 11 gelu |
| 2 sqrt | | 7 tan | | 12 silu |
| 3 exp | | 8 tanh | | 13 floor |
| 4 log | | 9 sigmoid | | 14 ceil |

`tensor_binop`: 0 add · 1 sub · 2 mul · 3 div · 4 pow · 5 mod · 6 min · 7 max.
`tensor_cmp`: 0 eq · 1 ne · 2 lt · 3 le · 4 gt · 5 ge (tensore Bool).
`tensor_reduce`: 0 sum · 1 **prod** · 2 max · 3 min · 4 **mean** · 5 var
(axis &lt; 0 riduce tutto).
`tensor_cumulative`: 0 sum · 1 prod · 2 max · 3 min.

I valori in byte sono definiti da `TensorUnaryOp`, `TensorBinaryOp`,
`TensorReduceOp` e `CompareOp` nelle definizioni delle istruzioni VBC.

### Superficie per gruppo {#surface-by-group}

```verum
// Creazione                       // Factory
tensor_new(shape, dtype)           tensor_arange(start, end, step)
tensor_fill(shape, value, dtype)   tensor_linspace(start, end, steps)
tensor_from_slice(data, shape, d)  tensor_eye(n)
tensor_from_array(data)            tensor_rand(shape) / tensor_randn(shape)
tensor_clone(t)                    tensor_randint(low, high, shape)

// Forma                           // Indicizzazione
tensor_reshape(t, shape)           tensor_slice(t, ranges)
tensor_transpose(t)                tensor_index(t, indices)
tensor_permute(t, perm)            tensor_index_select(t, dim, idx)
tensor_squeeze(t)                  tensor_gather(t, dim, indices)
tensor_unsqueeze(t, dim)           tensor_concat(tensors, dim)  // List di handle
tensor_repeat(t, times)            tensor_stack(tensors, dim)   // List di handle
tensor_contiguous(t)               tensor_split(t, chunks, dim) // → List
tensor_broadcast(t, shape)

// Elemento per elemento           // Algebra lineare
tensor_binop(a, b, op)             tensor_matmul / tensor_mm / tensor_mv
tensor_unop(t, op)                 tensor_bmm(a, b)   tensor_dot(a, b)
tensor_cmp(a, b, op)               tensor_outer(a, b)
tensor_where(cond, a, b)           tensor_einsum(expr, tensors)
tensor_clamp(t, lo, hi)            tensor_solve(a, b) tensor_tri_solve(a, b)
tensor_cast(t, dtype)              tensor_inverse(t)  tensor_det(t) → Float
tensor_masked_fill(t, mask, v)     tensor_trace(t) → Float  tensor_cholesky(t)
tensor_lerp(a, b, w)

// Riduzioni                       // Normalizzazione
tensor_reduce(t, op, axis)         tensor_softmax(t, axis)      // per corsia
tensor_reduce_all(t, op)           tensor_log_softmax(t, axis)  // LSE stabile
tensor_argmax(t, axis)  // → TENSORE di indici I64 (axis<0 ⇒ globale piatto)
tensor_topk(t, k, axis) // → tensore VALUES, ordinato decrescente
tensor_cumulative(t, op, axis)     tensor_layer_norm(t, ns, w, b)
                                   tensor_batch_norm(t, mean, var, w, b)
tensor_norm(t, p, dim)             tensor_rms_norm(t, w)

// Convoluzioni (padding valid, passo 1)
tensor_conv(input, kernel)     // operandi 1-D adattati automaticamente a NCHW
tensor_conv2d(input, kernel)   // input NCHW, kernel OIHW

// Avanzate
tensor_scatter(t, dim, indices, src)   tensor_nonzero(t)
tensor_one_hot(indices, classes)       tensor_fft(t)
tensor_flash_attention(q, k, v)        // softmax(Q·Kᵀ/√dₖ)·V
```

### Contratti a singolo output {#single-output-contracts}

La superficie `.vr` restituisce UN handle, pertanto ciascuna decomposizione
restituisce il proprio **fattore primario** documentato: `tensor_qr → Q`,
`tensor_svd → valori singolari`, `tensor_lu → U`,
`tensor_eig`/`tensor_eigh → autovalori`, `tensor_topk → valori`,
`tensor_split → handle` (restituisce un handle alla lista suddivisa). Le tuple di ritorno multi-fattore
non sono esposte attraverso questa superficie di handle grezzi; usa le
decomposizioni di `core.math.linalg` quando sono necessari tutti i fattori.

### Contratto per livello {#tier-contract}

* **Interprete (Livello 0)** — superficie completa, kernel CPU;
  conformità: `core-tests/intrinsics/tensor`.
* **AOT (Livello 1)** — il gruppo fondamentale (`new`/`fill`/`from_slice`/
  accesso agli elementi/`binop`/`unop`/`matmul`/`reduce`/`reshape`/
  `transpose`/`softmax`/`clone`) viene abbassato a corpi IR nativi; ogni altra
  operazione viene abbassata a un trap a runtime che nomina l'operazione non
  supportata anziché a un extern non definito, cosicché un'operazione non
  supportata fallisce al sito di chiamata anziché al collegamento. La riduzione
  rispettosa dell'asse e il softmax rientrano tra le operazioni prive di
  abbassamento al Livello 1.

### Limitazioni note {#open-defects}

| Limitazione | Cosa significa per te |
|---|---|
| Il broadcasting non restituisce nulla per una riga-tile rispetto a una matrice | Espandi esplicitamente l'operando prima dell'operazione. |
| `det` e `trace` rispondono attraverso il canale di valore sbagliato | I loro risultati non sono utilizzabili; calcolali invece da una fattorizzazione. |
| La riduzione e il softmax ignorano `axis` quando compilati ahead of time | Riducono su tutto il tensore. Sotto l'interprete `axis` viene rispettato. |
| I tensori sono privi di recupero automatico e formattazione `Display` | I tensori nativi memorizzano metadati interni di intestazione `dtype`/forma per l'allocazione e `verum_tensor_free`, ma i tensori non vengono recuperati automaticamente attraverso cicli lunghi e vengono resi come handle grezzi all'interno delle f-string. |
| L'accesso agli elementi ignora gli stride di una vista | Leggi attraverso il tensore base anziché attraverso una vista. |

---

## GPU {#gpu}

Intrinseci di orchestrazione a basso livello (`core/intrinsics/gpu.vr`) usati da `math.gpu` e `@kernel`. Ogni funzione a questo livello grezzo non è generica e scambia handle/codici di stato opachi di tipo `Int`:

```verum
// Gestione dei dispositivi
gpu_get_device() -> Int
gpu_set_device(device: Int) -> Int
gpu_device_reset() -> Int
gpu_mem_info(device: Int) -> Int
gpu_can_peer(dev_a: Int, dev_b: Int) -> Int
gpu_enable_peer(dev_a: Int, dev_b: Int) -> Int
gpu_disable_peer(dev_a: Int, dev_b: Int) -> Int

// Allocazione
gpu_malloc(size: Int, memory_space: Int) -> Int
gpu_malloc_managed(size: Int, flags: Int) -> Int
gpu_free(ptr: Int) -> Int
gpu_pin_memory(ptr: Int, size: Int) -> Int / gpu_unpin_memory(ptr: Int) -> Int
gpu_prefetch(ptr: Int, size: Int, device: Int) -> Int

// Trasferimenti
gpu_memcpy(dst: Int, src: Int, size: Int) -> Int
gpu_memcpy_async(dst: Int, src: Int, size: Int, stream: Int) -> Int
gpu_memcpy_h2d / d2h / d2d
gpu_memset(ptr: Int, value: Int, size: Int) -> Int
gpu_memset_async(ptr: Int, value: Int, size: Int, stream: Int) -> Int

// Stream ed eventi
gpu_stream_create() -> Int                   gpu_stream_create_prio(priority: Int) -> Int
gpu_stream_destroy(stream: Int) -> Int       gpu_stream_query(stream: Int) -> Int
gpu_stream_wait_event(stream: Int, event: Int) -> Int
gpu_sync(stream: Int) -> Int / gpu_sync_all() -> Int

gpu_event_create() -> Int                    gpu_event_create_f(flags: Int) -> Int
gpu_event_destroy(event: Int) -> Int         gpu_event_record(event: Int, stream: Int) -> Int
gpu_event_sync(event: Int) -> Int            gpu_event_query(event: Int) -> Int
gpu_event_elapsed(start: Int, stop: Int) -> Int

// Avvio di kernel (6 argomenti: kernel_id, grid, block, shared_mem, stream, args)
gpu_launch(kernel_id: Int, grid: Int, block: Int, shared_mem: Int, stream: Int, args: Int) -> Int
gpu_launch_coop(kernel_id: Int, grid: Int, block: Int, shared_mem: Int, stream: Int, args: Int) -> Int

// API dei grafi (acquisizione + riproduzione)
gpu_graph_create() -> Int / gpu_graph_destroy(graph: Int) -> Int
gpu_graph_begin(stream: Int) -> Int / gpu_graph_end(stream: Int) -> Int
gpu_graph_inst(graph: Int) -> Int
gpu_graph_launch(exec: Int, stream: Int) -> Int

// Enumerazione
gpu_enumerate_cuda() -> Int
gpu_enumerate_metal() -> Int
gpu_enumerate_rocm() -> Int / gpu_enumerate_vulkan() -> Int

// Profilazione
gpu_marker_push(name: Int) -> Int
gpu_marker_pop() -> Int
```

---

## Runtime {#runtime}

Intrinseci del livello runtime in `core/intrinsics/runtime/` a supporto delle funzionalità attive del runtime. Vedi [`runtime`](/it/docs/stdlib/runtime)
per le varianti configurate.

### Async (`runtime/async_ops.vr`) {#async-runtime-asyncops-vr}

Questo modulo dichiara l'ABI grezza del runtime. I suoi handle opachi non
implementano `Future`, e una dichiarazione da sola non stabilisce il supporto
del backend.

La funzione tipizzata di polling one-shot è
`core.async.intrinsics.future_poll_sync<F: Future>(future: &mut F, cx: &mut Context) -> Maybe<F.Output>`.
Invoca una volta l'implementazione selezionata di `Future.poll` con il
`&mut Context` del chiamante, restituendo `Some(value)` per
`Poll.Ready(value)` e `None` per `Poll.Pending`. Un future in attesa può clonare
il waker fornito per una notifica successiva, e un valore pronto preserva
qualsiasi lifetime di riferimento fornito dal future o dal contesto. Non guida
un esecutore.

Le operazioni grezze `@intrinsic("future_poll_sync")` e
`@intrinsic("exec_with_recovery")` non hanno alcuna implementazione. Le chiamate
a queste dichiarazioni vengono rifiutate dalla VM; l'abbassamento AOT rifiuta le
dichiarazioni non supportate raggiungibili. Né un risultato pending né un
recupero riuscito possono essere dedotti da queste operazioni grezze. Usa
l'interfaccia tipizzata `Future` per il polling; le API di recupero richiedono
una propria implementazione e validazione.

Altre dichiarazioni grezze riesportate da `core.intrinsics` includono
`spawn_with_env`, `executor_spawn`, `executor_block_on`, `default_executor`,
`default_io_driver`, `global_allocator`, `middleware_chain_empty`,
`single_thread_block_on`, `async_sleep_ms`, `async_sleep_ns`,
`spawn_supervised`, `supervisor_log_escalation` e `supervisor_set_parent`,
insieme a `RecoveryError` (riesportato da `RawRecoveryError`) e ai wrapper
opachi per handle `RawJoinHandleOpaque`, `RawExecutorHandle`, `RawFutureHandle`,
`RawSupervisorHandleOpaque`, `RawChildSpecOpaque`, `RawExecutionEnvOpaque`,
`RawRecoveryContextOpaque`, `RawCircuitBreakerOpaque`, `RawIODriverHandle`,
`RawMiddlewareChainOpaque` e `RawSingleThreadExecutorOpaque`. Vedi
[async](/it/docs/stdlib/async) e [runtime](/it/docs/stdlib/runtime) per le API
tipizzate e le relative limitazioni.

### TLS (`runtime/tls.vr`) {#tls-runtime-tls-vr}

```verum
tls_get_base() -> *mut Byte
tls_slot_get(slot: UInt8) -> *const Byte   tls_slot_set(slot: UInt8, value: *const Byte)
tls_slot_clear(slot)               tls_slot_has(slot) -> Bool
tls_frame_push() -> *const Byte    tls_frame_pop()

unsafe fn tls_read_ptr<T>(offset: Int) -> *const T    unsafe fn tls_write_ptr<T>(offset: Int, ptr: *const T)
unsafe fn tls_read_i32(offset: Int) -> Int32          unsafe fn tls_write_i32(offset: Int, v: Int32)
unsafe fn tls_read_usize(offset: Int) -> USize        unsafe fn tls_write_usize(offset: Int, v: USize)
```

### Syscall (`runtime/syscall.vr`) {#syscalls-runtime-syscall-vr}

```verum
syscall0(num) -> Int
syscall1(num, a0) -> Int
syscall2(num, a0, a1) -> Int
syscall3(num, a0, a1, a2) -> Int
syscall4(num, a0..a3) -> Int
syscall5(num, a0..a4) -> Int
syscall6(num, a0..a5) -> Int
```

### Tempo (`runtime/time.vr`) {#time-runtime-time-vr}

```verum
monotonic_nanos() -> UInt64
realtime_secs() -> Int64       realtime_nanos() -> UInt64
num_cpus() -> Int
sleep_ms(ms) / sleep_ns(ns)
```

`num_cpus()` interroga l'host di esecuzione a runtime. L'abbassamento AOT
fornisce un'implementazione per Linux e macOS; i target non supportati vengono
rifiutati. Un fallimento della query al sistema operativo viene segnalato come
errore anziché con un numero di processori inventato.

### Memoria grezza (`runtime/mem_raw.vr`) {#raw-memory-runtime-memraw-vr}

Operazioni di memoria su indirizzi grezzi (puntatori `Int`) — il livello a
granularità di byte al di sotto dei puntatori tipizzati di
`core/intrinsics/memory.vr`. Gli indirizzi sono semplici interi (ottienine uno
da `cbgr_allocate` o FFI); tutti gli offset sono espressi in byte.

```verum
memcpy_addr(dst: Int, src: Int, n: Int) -> Int      // non sovrapposte (@intrinsic("memcpy"))
memmove_addr(dst: Int, src: Int, n: Int) -> Int     // sicuro con sovrapposizione (@intrinsic("memmove"))
memset_addr(dst: Int, value: Int, n: Int) -> Int    // riempie con value % 256 (@intrinsic("memset"))
memzero(dst: Int, n: Int) -> Int                    // wrapper su memset_addr(dst, 0, n)
memcmp_addr(a: Int, b: Int, n: Int) -> Int          // 0 / <0 / >0 (@intrinsic("memcmp"))

strlen(s: Int) -> Int                               // fino al primo NUL
strcmp(a: Int, b: Int) -> Int

load_byte(addr: Int) -> Int      store_byte(addr: Int, value: Int) -> Int
load_i32(addr: Int) -> Int       store_i32(addr: Int, value: Int) -> Int
load_i64(addr: Int) -> Int       store_i64(addr: Int, value: Int) -> Int
```

Il suffisso `_addr` su `memcpy_addr`, `memmove_addr`, `memset_addr` e
`memcmp_addr` distingue queste funzioni su indirizzi `Int` dalle dichiarazioni
con puntatori tipizzati `memcpy`, `memmove`, `memset` e `memcmp` in
`core.intrinsics.memory`.

### Syscall del sistema operativo (`runtime/os.vr`) {#os-syscalls-runtime-os-vr}

Intrinseci centralizzati al confine del kernel alla base di `core.sys`,
`core.io`, `core.net` e `core.base.panic`. Le dichiarazioni mantengono la
convenzione di denominazione `__*_raw`; il Livello 0 effettua il dispatch tramite
i gestori del runtime VBC mentre il Livello 1 emette LLVM IR specifico della
tripla target (`syscall`/`svc #0` su Linux, `libSystem` su macOS,
`kernel32`/`ntdll` su Windows).

| Gruppo | Funzioni |
|---|---|
| **File I/O** | `__file_open_raw(path, flags, mode)`, `__file_close_raw(fd)`, `__file_read_raw(fd, buf, len)`, `__file_write_raw(fd, buf, len)`, `__file_seek_raw(fd, offset, whence)`, `__file_size_raw(fd)`, `__file_delete_raw(path)`, `__mkdir_raw(path, mode)`, `__file_read_to_string_raw(path)`, `__file_write_string_raw(path, content)`, `__file_write_text_raw(fd, content)` |
| **TCP / UDP** | `__tcp_connect_raw`, `__tcp_listen_raw`, `__tcp_listen_v2_raw(host, port, backlog, flags)` (`TCP_LISTEN_FLAG_REUSEPORT = 1`), `__tcp_local_port_raw`, `__tcp_accept_raw`, `__tcp_send_raw`, `__tcp_recv_raw`, `__tcp_close_raw`, `__udp_bind_raw`, `__udp_send_raw`, `__udp_recv_raw`, `__udp_close_raw` |
| **Reactor timeout I/O** | `__io_wait_readable_raw(fd, timeout_ms)`, `__io_wait_writable_raw(fd, timeout_ms)`, `__tcp_accept_timeout_raw`, `__tcp_send_timeout_raw`, `__tcp_recv_timeout_raw`, `__tcp_connect_timeout_raw`, `__udp_recv_timeout_raw` (stato: `>0` avanzamento, `0` vuoto/nessuno, `-1` EOF, `-2` timeout, `-3` errore reactor, `-4` errore I/O) |
| **Tempo e allocazione grezza** | `__time_monotonic_nanos_raw`, `__time_sleep_nanos_raw`, `__time_now_ms_raw`, `__alloc_raw(size, align)`, `__alloc_zeroed_raw(size, align)`, `__dealloc_raw(ptr, size, align)` |
| **Processi e ambiente** | `__process_spawn_raw(program, args, capture_stdout, capture_stderr)`, `__process_wait_raw(pid)`, `__fd_read_all_raw(fd)`, `__fd_close_raw(fd)`, `__ptr_read_i64(ptr, index)`, `__ptr_free(ptr)`, `__args_count_raw()`, `__arg_bytes_raw(index) -> &[Byte]`, `__environment_bytes_raw() -> List<Byte>` |
| **Contesto, defer e sync** | `__ctx_get_raw`, `__ctx_provide_raw`, `__ctx_end_raw`, `__defer_push_raw`, `__defer_pop_raw`, `__defer_run_to_raw`, `__defer_depth_raw`, `__mutex_{new,lock,unlock,trylock}_raw`, `__cond_{new,wait,timedwait,signal,broadcast}_raw`, `__gen_close_raw` |
| **Stderr e uscita** | `write_stderr(s: &Text)` (`@intrinsic("verum.io.write_stderr")`), `exit_process(code: Int) -> !` (`@intrinsic("verum.process.exit")`) |

### Motore di I/O e socket (`runtime/io.vr`) {#i-o-engine-and-sockets-runtime-io-vr}

Multiplexer di disponibilità a basso livello e intrinseci per opzioni di socket
alla base di `core.io.engine` (`epoll` su Linux, `kqueue` su macOS, IOCP +
WinSock su Windows):

```verum
// Multiplexer di disponibilità
__io_engine_new_raw(capacity: Int) -> Int
__io_engine_destroy_raw(engine: Int) -> Int
__io_submit_raw(engine: Int, fd: Int, events: Int) -> Int
__io_poll_raw(engine: Int, max: Int, timeout_ns: Int) -> Int
__io_remove_raw(engine: Int, fd: Int) -> Int
__io_modify_raw(engine: Int, fd: Int, events: Int) -> Int
__io_is_ready_raw(engine: Int, fd: Int, events: Int) -> Int
__io_take_ready_raw(engine: Int, fd: Int, events: Int) -> Int

// Opzioni dei socket
__socket_set_nonblocking_raw(fd: Int) -> Int
__socket_set_blocking_raw(fd: Int) -> Int
__socket_set_reuseaddr_raw(fd: Int) -> Int
__socket_set_nodelay_raw(fd: Int) -> Int
__socket_set_keepalive_raw(fd: Int) -> Int
__socket_get_error_raw(fd: Int) -> Int

// I/O asincrono su socket mediato dal motore
__async_accept_raw(engine: Int, listen_fd: Int, timeout_ns: Int) -> Int
__async_read_raw(engine: Int, fd: Int, buf: Int, len: Int, timeout_ns: Int) -> Int
__async_write_raw(engine: Int, fd: Int, buf: Int, len: Int, timeout_ns: Int) -> Int
```

### Scripting incorporato (`runtime/scripting.vr`) {#embedded-scripting-runtime-scripting-vr}

Binding host-to-script dell'interprete VBC sottostanti alla più ergonomica API
[`core.script`](/it/docs/stdlib/script). Il codice applicativo dovrebbe preferire
`core.script`; usa questi intrinseci solo quando costruisci binding host
personalizzati. La compilazione dei sorgenti richiede un hook del compilatore
installato (disponibile nella CLI e nella REPL); i binari AOT ridotti privi di
hook del compilatore segnalano il tipo di errore `4` (`compiler-unavailable`).

| Gruppo | Tipi / Funzioni |
|---|---|
| **Handle opachi** | `RawScriptEngine` (`(Int)`), `RawScriptOutcome` (`(*const Byte)`), `RawScriptSession` (`(*const Byte)`), `RawScriptWorld` (`(*const Byte)`) |
| **Motore e sandbox** | `script_engine_new()`, `script_engine_new_sandboxed(memory_limit: USize, instruction_limit: UInt64, time_limit_ms: UInt64)`, `script_engine_free(engine)` |
| **Valutazione e sessioni collegate** | `script_engine_eval(engine, source)`, `script_engine_call(engine, source, fn_name)`, `script_engine_call_args<T>(engine, source, fn_name, args)`, `script_engine_link2(engine, a, b)`, `script_engine_link(engine, sources)`, `script_session_call(session, fn_name)`, `script_session_free(session)`, `script_engine_stdout`, `script_engine_last_error`, `script_engine_last_error_kind` (`0` nessuno, `1` compilazione, `2` runtime, `3` ingresso non trovato, `4` compilatore non disponibile, `5` interno) |
| **Ispezione degli esiti** | `script_outcome_is_ok`, `script_outcome_kind` (`0` Nil, `1` Bool, `2` Int, `3` Float, `4` Text, `5` List, `6` Map, `7` opaco), `script_outcome_as_{int,float,bool,text}`, `script_outcome_error`, `script_outcome_stdout`, `script_outcome_free` |
| **Marshaling di collezioni** | `script_outcome_list_{len,elem_kind,elem_int,elem_float,elem_bool,elem_text,elem_sub}`, `script_outcome_map_{len,key_kind,value_kind,key_*,value_*,key_sub,value_sub}` |
| **Variabili globali e callback** | Lato host: `script_engine_set_global_{int,text,bool,float,value}`, `script_engine_register(engine, name, f: fn(Int) -> Int)`. Lato script: `script_global_{kind,int,text,bool,float,list,map}`, `script_host_call_int(name, arg)` |
| **Mondi condivisi** | `script_world_new()`, `script_world_eval(world, source)`, `script_world_free(world)`, `script_set_{int,text,bool,float,list,map}` |

### Sincronizzazione (`runtime/sync.vr`) {#sync-runtime-sync-vr}

```verum
futex_wait(addr: *const UInt32, expected: UInt32, timeout_ns: UInt64) -> Int32
futex_wake(addr: *const UInt32, count: UInt32) -> Int32
futex_wake_one(addr: *const UInt32) -> Int32 / futex_wake_all(addr: *const UInt32) -> Int32

spinlock_try_lock(uaddr) -> Bool
spinlock_lock(uaddr)                        spinlock_unlock(uaddr)
spinlock_is_locked(uaddr) -> Bool

spin_hint()  spin_loop_hint()
memory_fence(order)  compiler_fence(order)

// Primitive grezze WaitGroup:
// __waitgroup_new_raw, __waitgroup_add_raw, __waitgroup_done_raw,
// __waitgroup_wait_raw, __waitgroup_try_wait_raw, __waitgroup_destroy_raw
```

### CBGR (`runtime/cbgr.vr`) {#cbgr-runtime-cbgr-vr}

```verum
// Validazione — senza trap (restituisce il verdetto; i trap in stile ChkRef
// sono i controlli al sito di dereferenziazione, non questa API)
cbgr_validate<T>(reference: &T) -> Bool
cbgr_current_epoch() -> UInt64
cbgr_advance_epoch()
unsafe fn cbgr_get_generation(ptr: *const Byte) -> UInt32

// Ponte pubblico di allocazione — API a puntatore utente sul modello
// AllocationHeader a 32 byte (size@0, align@4, generation@8, epoch@12,
// flags@20). Entrambi i livelli condividono il layout: AOT tramite il runtime
// verum_cbgr_*, l'interprete tramite un'implementazione bit-identica.
// L'allineamento è rispettato fino a 32 (potenza di due); 0 = fallimento.
unsafe fn cbgr_allocate(size: Int, align: Int) -> Int
unsafe fn cbgr_deallocate(user_ptr: Int)            // no-op su 0
unsafe fn cbgr_realloc(user_ptr: Int, new_size: Int) -> Int  // preserva min(old,new)

// Ulteriori primitive runtime per ciclo di vita e controlli:
// cbgr_validate_ref, cbgr_invalidate, cbgr_epoch_begin, cbgr_new_generation,
// cbgr_revoke, cbgr_register_root, cbgr_check, cbgr_check_fat,
// cbgr_check_write, cbgr_ref_count, cbgr_ref_release
```

### Testo (`runtime/text.vr`) {#text-runtime-text-vr}

```verum
mount core.intrinsics.runtime.text.{text_copy, text_byte_len};

fn snapshot(source: &Text) -> (Text, Int) {
    (text_copy(source), text_byte_len(source))
}
```

La copia possiede i propri byte UTF-8 e preserva i NUL incorporati. La
lunghezza conta i byte. Entrambe le operazioni accettano testo preso in
prestito, inclusi i valori creati a runtime.

| Operazione | Risultato |
| --- | --- |
| `text_capacity(&Text)` | Capacità di archiviazione utilizzabile in byte |
| `text_as_bytes(&Text)`, `text_adopt_owned`, `text_release_storage` | Vista grezza dei byte e helper per il ciclo di vita dell'archiviazione posseduta |
| `text_parse_int(&Text)`, `text_parse_float(&Text)` | `Maybe<Int>` e `Maybe<Float>` |
| `int_to_text(Int)`, `float_to_text(Float)` | `Text` posseduto |
| `utf8_decode_char(bytes, byte_idx)`, `utf8_decode_char_len(bytes, byte_idx)` | `Char` e `(Char, Int)` per una slice di byte |
| `char_encode_utf8(ch, buf)` | Numero di byte UTF-8 scritti nella slice di byte mutabile |
| `char_is_alphabetic`, `char_is_numeric`, `char_is_alphanumeric`, `char_is_whitespace`, `char_is_control`, `char_is_uppercase`, `char_is_lowercase` | Predicati di classificazione dei caratteri Unicode (`Char -> Bool`) |
| `char_to_uppercase`, `char_to_lowercase`, `char_escape_debug`, `char_general_category` | Mappatura di maiuscole/minuscole, escaping di debug e ricerca della categoria generale Unicode |
| `panic(&Text)`, `debug_assert(Bool, &Text)` | Hook di runtime per panic con messaggio testuale e asserzioni di debug |

### Livello di esecuzione (`runtime/tier.vr`) {#execution-tier-runtime-tier-vr}

```verum
is_interpreted() -> Bool        // true nell'interprete VBC (Livello 0); false in AOT
get_tier() -> UInt8             // 0 = interprete VBC, 3 = LLVM AOT
tier_promote(func_id: UInt32)   // suggerimento di promozione di livello
```

`get_tier()` segnala il livello di esecuzione VBC/AOT (`0` per l'interprete VBC,
`3` per LLVM AOT); Verum compila verso l'interprete VBC o AOT nativo senza un
JIT. I livelli di sicurezza dei riferimenti CBGR (`ExecutionTier`) sono un tipo
separato definito in `core.runtime.env`.

---

## Basso livello (Ring 1, `@llvm_only`) {#low-level}

`core.intrinsics.lowlevel` risiede nel **Ring 1 (`platform`)** anziché nel Ring 0
perché il rilevamento hardware interagisce con `core.sys` (ad esempio,
`lowlevel.aarch64` ispeziona `core.sys.linux.auxv`). Gli intrinseci specifici
dell'architettura in `x86_64`, `aarch64` e `kernel` sono `@llvm_only` e non
sono disponibili nell'interprete VBC; le primitive sui registri volatili in
`lowlevel.mmio` sono supportate su entrambi i livelli.

### `lowlevel/mod.vr` {#lowlevel-mod-vr}

```verum
type CpuCapabilities is {
    has_128bit_simd: Bool,  has_256bit_simd: Bool,  has_512bit_simd: Bool,
    has_fma: Bool,           has_aes: Bool,          has_sha: Bool,
    has_crc32: Bool,         has_popcnt: Bool,       has_lzcnt: Bool,
    has_atomic_16b: Bool,
};
```

| Elemento | Firma / Tipo | Descrizione |
|---|---|---|
| `detect_capabilities` | `fn detect_capabilities() -> CpuCapabilities` | Istantanea portabile delle capacità della CPU target. |
| `MAX_SIMD_WIDTH` | `const MAX_SIMD_WIDTH: Int` | Ampiezza massima in bit dei registri SIMD del target. |
| `PREFERRED_SIMD_WIDTH` | `const PREFERRED_SIMD_WIDTH: Int` | Ampiezza preferita in bit dei registri SIMD del target. |

### `lowlevel/mmio.vr` {#lowlevel-mmio-vr}

Accessi volatili ai registri di I/O mappati in memoria e barriere di memoria,
condivisi tra driver bare-metal (`core.sys.mmio`) e sincronizzazione a basso
livello. Sia l'interprete sia AOT nativo emettono accessi volatili
dell'ampiezza del registro (i puntatori devono indirizzare memoria attiva e
naturalmente allineata).

```verum
// Letture e scritture volatili su registro
@intrinsic("volatile_load")
public fn volatile_load<T: Copy>(ptr: *volatile T) -> T;

@intrinsic("volatile_store")
public fn volatile_store<T: Copy>(ptr: *volatile mut T, value: T);

@intrinsic("volatile_load_acquire")
public fn volatile_load_acquire<T: Copy>(ptr: *volatile T) -> T;

@intrinsic("volatile_store_release")
public fn volatile_store_release<T: Copy>(ptr: *volatile mut T, value: T);

// Barriere di memoria (BarrierKind è riesportato da core.sys.mmio)
public type BarrierKind is
    | Compiler    // Impedisce il riordinamento del solo compilatore
    | Acquire     // Barriera di lettura
    | Release     // Barriera di scrittura
    | AcqRel      // Acquire + release
    | SeqCst;     // Consistenza sequenziale completa

public fn barrier(kind: BarrierKind);

@intrinsic("dsb")
public fn dsb();   // Barriera di sincronizzazione dei dati

@intrinsic("isb")
public fn isb();   // Barriera di sincronizzazione delle istruzioni
```

Sui target ospitati (interprete e AOT), `barrier(kind)` è attualmente un wrapper
no-op, mentre `volatile_load_acquire` / `volatile_store_release` e gli
intrinseci atomici trasportano una semantica di ordinamento esplicita; le build
kernel ed embedded abbinano `volatile_*` a `dsb()` e `isb()`.

### `lowlevel/x86_64.vr` (solo x86_64) {#lowlevel-x8664-vr-x8664-only}

```verum
public type X86CpuFeatures is {
    has_sse3: Bool,    has_ssse3: Bool,   has_sse41: Bool,   has_sse42: Bool,
    has_avx: Bool,     has_avx2: Bool,    has_avx512f: Bool, has_avx512dq: Bool,
    has_avx512bw: Bool, has_avx512vl: Bool, has_fma: Bool,   has_bmi1: Bool,
    has_bmi2: Bool,    has_popcnt: Bool,  has_lzcnt: Bool,   has_aes: Bool,
    has_pclmulqdq: Bool, has_sha: Bool,   has_cx16: Bool,
};
public type CpuFeatures is X86CpuFeatures;
cpu_features() -> X86CpuFeatures
cpuid(leaf, subleaf) -> (UInt32, UInt32, UInt32, UInt32)

// SSE/SSE2
sqrtps(v: Vec4f) -> Vec4f       rcpps(v) -> Vec4f       rsqrtps(v) -> Vec4f
dpps<MASK: meta UInt8>(a, b) -> Vec4f

// AVX/AVX2
haddps_256(a, b)    phaddd(a, b)    permd(a, indices)
gatherd_ps_256(base, indices, mask, scale: UInt8)
fmadd_ps_256(a, b, c)    fmsub_ps_256(a, b, c)

// AVX-512
add_ps_512_mask(src: Vec16f, mask, a, b)
fmadd_ps_512_mask(a, b, c, mask, rounding: UInt32)
compress_ps_512(a, mask) / expand_ps_512(src: Vec16f, mask, a)
conflict_d_512(a)

// Manipolazione dei bit
tzcnt / lzcnt / popcnt / bextr / pdep / pext

// Crittografici
aesenc / aesenclast / aesdec
pclmulqdq<IMM: meta UInt8>(a, b)
sha256msg1 / sha256rnds2

// Privilegiati e controllo del kernel
rdmsr(reg) / wrmsr(reg, val)
read_cr0 / read_cr2 / read_cr3 / write_cr3 / read_cr4 / write_cr4 / read_cr8 / write_cr8 / invlpg
lidt / sidt / lgdt / sgdt / ltr / x86_str / lldt / sldt
cli / sti / hlt / iretq / swapgs / syscall_fast / sysretq
wbinvd / clflush / clflushopt / clwb

// Temporizzazione / serializzazione
rdtsc / rdtscp / mfence / lfence / sfence / pause

// I/O su porte
inb(port) / outb(port, val) / inw / outw / inl / outl
```

### `lowlevel/aarch64.vr` (solo aarch64) {#lowlevel-aarch64-vr-aarch64-only}

```verum
// Ogni campo di capacità porta il prefisso `has_`, inclusi quelli
// abbreviati qui in precedenza; `sve_width` è l'unico UInt32.
type Aarch64CpuFeatures is {
    has_neon: Bool,
    has_sve: Bool, has_sve2: Bool, sve_width: UInt32,
    has_dotprod: Bool, has_fp16: Bool, has_bf16: Bool, has_i8mm: Bool,
    has_sha256: Bool, has_sha512: Bool, has_aes: Bool, has_crc32: Bool,
    has_lse: Bool, has_rdm: Bool,
};
type CpuFeatures is Aarch64CpuFeatures;      // l'alias portabile
cpu_features() -> Aarch64CpuFeatures

// NEON virgola mobile
vfmaq_f32(a, b, c) / vfmsq_f32(a, b, c)
vsqrtq_f32(v)  vrecpeq_f32(v)  vrsqrteq_f32(v)   vrecpsq_f32(a, b)
vpaddq_f32(a, b)   vmaxvq_f32(v) / vminvq_f32(v) / vaddvq_f32(v)

// NEON interi
vpaddq_s16 / vmlal_s16 / vabdq_s8 / vqtbl1q_u8 / vrev32q_u8 / vrev64q_u8

// Prodotto scalare (dot-product, con accumulo: acc + dot(a, b))
vdotq_s32(acc, a, b) / vdotq_u32(acc, a, b)

// Crittografici
vaeseq_u8 / vaesmcq_u8 / vaesdq_u8
vsha256hq_u32 / vsha256h2q_u32 / vsha256su0q_u32
vmull_p64

// Operazioni atomiche LSE
ldadd_i64 / swp_i64 / cas_i64

// Registri di sistema ed eccezioni
read_id_aa64isar0_el1 / isar1 / pfr0
read_cntvct_el0 / cntfrq_el0
read_tpidr_el0 / write_tpidr_el0
read/write_{ttbr0,ttbr1,sctlr,tcr,mair,vbar}_el1 / read_{esr,far}_el1
eret / hvc / smc

// Barriere di memoria
dmb_sy / dmb_ish / dmb_ishst / dmb_ishld
dsb_sy / isb

// Cache e TLB
dc_cvac / dc_civac / dc_ivac / dc_cvau / ic_ivau / ic_iallu
tlbi_vmalle1 / tlbi_vaae1 / tlbi_vmalle1is

// Suggerimenti
yield_cpu / wfi / wfe / sev
```

### `lowlevel/kernel.vr` {#lowlevel-kernel-vr}

```verum
// Punti di ingresso di avvio
linux_x86_64_start()                 linux_aarch64_start()
baremetal_x86_64_start()             baremetal_aarch64_start()

// Prologhi / epiloghi di interrupt e controllo degli interrupt
x86_64_interrupt_prologue() / epilogue / error_prologue
aarch64_exception_prologue() / epilogue
disable_interrupts() / restore_interrupts(flags) / enable_interrupts()
interrupts_enabled() -> Bool / save_and_disable_interrupts() -> UInt64
```

---

## Riferimenti incrociati {#cross-references}

- **[simd](/it/docs/stdlib/simd)** — wrapper di alto livello attorno agli intrinseci SIMD.
- **[math](/it/docs/stdlib/math)** — livelli libm, tensori e GPU costruiti su questi intrinseci.
- **[mem](/it/docs/stdlib/mem)** — CBGR utilizza gli intrinseci atomici e di memoria.
- **[sys](/it/docs/stdlib/sys)** — gli intrinseci di syscall guidano le operazioni di piattaforma.
- **[Linguaggio → attributi](/it/docs/language/attributes)** — `@llvm_only`, `@intrinsic`, `@target_feature`.
