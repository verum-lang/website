---
sidebar_position: 18
title: Attributi
description: "Annotazioni @name a compile-time in Verum: derivazioni, layout di memoria, verifica, FFI, ottimizzazione, test e compilazione condizionale."
locale: "it"
canonicalId: "language/attributes"
canonicalSha256: "dcc57fdaa9cb0238"
slug: "/it/docs/language/attributes"
---

# Attributi {#attributes}

Gli attributi (scritti `@name` o `@name(args)`) sono annotazioni a
compile-time associate alla dichiarazione, al blocco, al campo, alla
variante, al ramo di match o al ciclo che li segue immediatamente.
Controllano la derivazione di protocolli, il layout di memoria, la strategia
di verifica, il collegamento FFI, i suggerimenti di ottimizzazione, i test
e la compilazione condizionale.

Questa pagina è la guida d'uso. Per la tabella completa per singolo
attributo e i codici di convalida, consulta il
**[Registro degli attributi](/it/docs/reference/attribute-registry)**.

## Avvio rapido {#quick-start}

Combina `@derive(Clone, PartialEq, Eq)`, `@repr(C)` e `@inline(always)` su un
tipo e una funzione di utilità in un unico file eseguibile:

```verum
@derive(Clone, PartialEq, Eq)
@repr(C)
type PacketHeader is {
    version: UInt16,
    flags: UInt16,
};

@inline(always)
fn is_v2(h: &PacketHeader) -> Bool {
    h.version == 2_u16
}

fn main() {
    let hdr = PacketHeader { version: 2_u16, flags: 1_u16 };
    let copy = hdr.clone();
    assert(hdr == copy);
    assert(is_v2(&copy));
    print(f"attributes ok: v={copy.version}");
}
```

## Sintassi {#syntax}

```verum
@derive(Clone, PartialEq)                  // su un tipo
@verify(thorough)                          // su una funzione
@cfg(feature = "gpu")                      // su qualsiasi elemento o blocco
@test                                      // contrassegna un unit test
public fn api_entry() { ... }
```

Forme:

- `@name` — attributo semplice.
- `@name(arg1, arg2)` — argomenti posizionali.
- `@name(key = value)` o `@name(key: value)` — argomenti con nome (`=` è
  preferito nel nuovo codice; sia `=` sia `:` sono accettati dalla
  grammatica).

Gli attributi si associano sempre all'elemento **successivo**. Gli
attributi a livello di modulo (come `@profile(systems)`,
`@no_implicit_prelude` o `@cfg(...)`) vanno posizionati direttamente sopra
l'intestazione `module`. Verum utilizza uniformemente il prefisso `@` e
non ha una sintassi di attributi tra parentesi quadre.

## Famiglie comuni di attributi {#common-attribute-families}

### Derivazioni — `@derive(...)` {#derives-derive}

```verum
@derive(Clone, PartialEq, Eq, Hash, Ord, Default)
type Config is {
    retries: Int,
    timeout_ms: Int,
};
```

Nel normale percorso di compilazione dei sorgenti, il compilatore espande:

- `Clone` (con `@clone(copy)` opzionale sui campi `Copy`), `PartialEq`,
  `Eq` e `Hash` per record nominali e tipi somma.
- `Ord` e `Default` per record di progetto non vuoti (`PartialOrd` è
  fornito automaticamente dall'implementazione blanket della libreria
  standard per `Ord`).

La richiesta di un protocollo non supportato in `@derive(...)` emette
l'avviso `W0507`; implementa tale protocollo esplicitamente con
`implement Proto for T { ... }`. Vedi
**[Implementazioni derivate di protocolli](/it/docs/language/meta/derives)**.

### Layout — `@repr`, `@align`, `@packed`, `@bitfield` {#layout-repr-align-packed-bitfield}

```verum
@repr(C)           type CStruct is { x: Int32, y: Int32 };  // layout compatibile con C
@repr(transparent) type Wrapper is (Int);                   // layout identico all'interno
@repr(align(16))   type Aligned is { data: [Byte; 16] };    // forza allineamento a 16 byte
@repr(packed)      type Packed  is { tag: Byte, val: Int }; // rimuove il padding tra campi

@bitfield
@endian(big)
type Flags is {
    @bits(1) @offset(0) enabled: Bool,
    @bits(3) @offset(4) mode: UInt,
};
```

`@repr` è valido **solo sui tipi** (mai sulle funzioni). `@bitfield` non
può essere combinato con `@repr` o `@packed`.

### Verifica — `@verify` {#verification-verify}

```verum
@verify(runtime)           // solo asserzioni a runtime
@verify(static)            // controlli statici a livello di tipo e CBGR
@verify(formal)            // verifica SMT completa (predefinito consigliato in produzione)
@verify(fast)              // timeout breve; può rinunciare sugli obiettivi difficili
@verify(proof)             // prova a tattiche fornita dall'utente, riverificata dal kernel
@verify(thorough)          // gara a portfolio con timeout esteso + controlli di terminazione
@verify(reliable)          // thorough + accordo unanime di doppio risolutore
@verify(certified)         // reliable + certificato di prova esportabile riverificato dal kernel
@verify(synthesize)        // sintetizza un termine dalla specifica
@verify(complexity_typed)  // verifica in tempo polinomiale ad aritmetica limitata
@verify(coherent_static)   // controlli statici di coerenza operazionale
@verify(coherent_runtime)  // coherent_static + emissione di monitor a runtime
@verify(coherent)          // verifica completa bidirezionale della coerenza statica + a runtime
```

La strategia controlla **quale tipo di garanzia** desideri; il
sottosistema di risoluzione sceglie **quale backend** scarica
l'obbligazione tramite il router delle capability.

**Semantica delle strategie:**

| Strategia | SMT? | Moltiplicatore timeout | Convalida incrociata | Esportazione cert. | Quando usarla |
|---|:---:|:---:|:---:|:---:|---|
| `runtime` | — | n/d | — | — | sviluppo / debug, accetta il costo a runtime |
| `static` | — | n/d | — | — | soli controlli strutturali / CBGR |
| `formal` | ✓ | 1× | — | — | predefinito per obbligazioni di raffinamento |
| `proof` | ✓ / tattica | 1× | riverifica kernel | — | prove a tattiche fornite dall'utente |
| `fast` | ✓ | 0.3× | — | — | IDE / durante la digitazione, accetta copertura parziale |
| `thorough` | ✓ | 2× | portfolio | — | build di rilascio, invarianti obbligatori e terminazione |
| `reliable` | ✓ | 2× | accordo doppio risolutore | — | codice ad alta affidabilità che richiede accordo tra risolutori |
| `certified` | ✓ | 3× | portfolio + replay del kernel | ✓ | distribuzione di certificati di prova esportabili |
| `synthesize` | ✓ | 5× | — | — | derivazione di corpi di funzione dalle specifiche |
| `complexity_typed` | ✓ | limitato | — | — | frammenti in tempo polinomiale ad aritmetica limitata |
| `coherent_static` | ✓ | 1× | — | — | controlli di coerenza operazionale a compile-time |
| `coherent_runtime` | ✓ | 1× | — | — | `coherent_static` più emissione di monitor a runtime |
| `coherent` | ✓ | 2× | bidirezionale | — | convalida completa della coerenza statica + a runtime |

Le impostazioni lato risolutore (timeout, limiti di memoria, strategia per
i quantificatori, caching) risiedono in `verum.toml` sotto
`[verify.solver]` — vedi
**[verifica → messa a punto del risolutore](/it/docs/verification/solver-tuning)**
e **[verifica → instradamento SMT](/it/docs/verification/smt-routing)**.

**Precedenza** (dalla più alta alla più bassa):

1. Flag CLI (`verum verify --mode thorough` o `-m thorough`).
2. `[verify.profiles.<name>]` se è impostato `--verify-profile <name>`.
3. Attributo `@verify(<strategy>)` sull'elemento.
4. `[verify].default_strategy` a livello principale.
5. Predefinito integrato (`formal`).

:::note{title="Sovrascritture per singolo modulo nel manifest"}
`[verify.modules."<path>"]` è accettato dal parser del manifest `verum.toml`
come sezione riservata per estensioni future, ma il dispatch per singolo
modulo non è ancora collegato nella pipeline di verifica. Usa gli attributi
`@verify(...)` a livello di elemento oppure i profili con nome
`[verify.profiles.<name>]` tramite `--verify-profile` per sovrascritture
attive.
:::

`@verify` non è ripetibile (`W0403` se impilato due volte su un unico
elemento). Concatena strategie di fallback in un singolo attributo
(`@verify([proof, static, runtime])`):

```verum
@verify(certified)
fn signature_verify(msg: &Bytes, sig: &Bytes, pk: &PublicKey) -> Bool {
    // ... corpo della prova formale ...
}
```

La verifica di fallback a livello di progetto si configura in `verum.toml` tramite
`[verify].default_strategy` (per la pipeline di verifica) e
`[profile.<name>].verification` (per i profili di compilazione):

```toml
[verify]
default_strategy = "formal"       # una qualsiasi delle 13 strategie grammaticali

[profile.release]
verification = "certified"        # qualsiasi strategia o "none" (minuscolo, senza trattini bassi)
```

| Impostazione | Predefinito | Valori accettati |
|---|---|---|
| `[verify].default_strategy` | `"formal"` | Una qualsiasi delle 13 strategie grammaticali (`runtime`, `static`, `formal`, `proof`, `fast`, `thorough`, `reliable`, `certified`, `synthesize`, `complexity_typed`, `coherent_static`, `coherent_runtime`, `coherent`). |
| `[profile.<name>].verification` | `"runtime"` | `"none"` o qualsiasi livello di verifica serializzato in minuscolo (`runtime`, `static`, `fast`, `formal`, `proof`, `thorough`, `reliable`, `certified`, `synthesize`, `complexitytyped`, `coherentstatic`, `coherentruntime`, `coherent`). |

### Determinismo — `@deterministic_fp` {#determinism-deterministicfp}

```verum
@deterministic_fp                 // avviso su chiamati non deterministici (predefinito)
fn cptp_step(rho: &Matrix7x7, h_eff: &Matrix7x7, dt: Float) -> Matrix7x7 { ... }

@deterministic_fp(strict)         // errore su chiamati non deterministici
fn consensus_state_root(state: &State) -> [Byte; 32] { ... }
```

`@deterministic_fp` è un **contratto portante di determinismo FP** che
vincola la funzione a una semantica in virgola mobile riproducibile bit a
bit:

1. **Modalità di arrotondamento** — round-to-nearest-even; il corpo non
   può aprire uno scope `with_rounding(...)`.
2. **Nessuna contrazione FMA** — il codegen emette istruzioni `mul` +
   `add` separate anche su hardware con FMA nativo.
3. **Restrizione sulla libreria matematica** — le chiamate trascendenti
   sono limitate al sottoinsieme canonico
   [`core.math.ieee754_deterministic`](/it/docs/stdlib/math). Le chiamate
   alle funzioni `libm` della piattaforma vengono segnalate.

La proprietà si propaga: chiamare una funzione priva di determinismo FP
emette un avviso con `@deterministic_fp` e un errore bloccante con
`@deterministic_fp(strict)`.

#### Perché è distinto da `pure fn` {#why-this-is-separate-from-pure-fn}

`pure fn` (e il suo alias `@pure`) dichiara la proprietà computazionale a
compile-time `Pure` (nessun effetto collaterale, costo zero a runtime). Il
determinismo FP è un asse indipendente: una funzione può essere pura ma
dipendente dall'hardware (usando FMA o `libm` di piattaforma), oppure
impura ma deterministica in virgola mobile (registrando log pur
limitando le operazioni in virgola mobile al sottoinsieme deterministico).

| Percorso | Raccomandazione |
|---|---|
| Calcolo di block-hash / state-root di consenso | `@deterministic_fp(strict)` |
| Passo CPTP / Lindbladiano su matrici di densità di holon | `@deterministic_fp(strict)` |
| Generazione di polinomi di traccia STARK / Halo2 | `@deterministic_fp(strict)` |
| Kernel numerico per build riproducibili | `@deterministic_fp(strict)` |
| Rendering UI vincolato alle prestazioni, cicli critici di simulazione | lasciare non annotato (FMA + matematica nativa consentiti) |

### FFI — `@extern` {#ffi-extern}

```verum
@extern("C")
fn c_function(x: Int) -> Int;

@extern("C", calling_convention = "stdcall")
fn windows_call(handle: Int) -> Int;
```

### Ottimizzazione — `@inline`, `@cold`, `@hot`, `@vectorize`, `@unroll` {#optimisation-inline-cold-hot-vectorize-unroll}

```verum
@hot
@inline
fn tight_inner_loop(x: Int) -> Int { x * 2 + 1 }

@cold
fn error_path() { panic("unexpected state"); }

@vectorize(width: 8)
fn sum(xs: &[Float]) -> Float {
    let mut total = 0.0;
    for x in xs {
        total = total + *x;
    }
    total
}

fn process(xs: &[Int]) -> Int {
    let mut acc = 0;
    @unroll(4)
    for x in xs {
        acc = acc + *x;
    }
    acc
}
```

- `@vectorize` accetta `@vectorize`, `@vectorize(force)` o
  `@vectorize(width: N)` su cicli o funzioni.
- `@unroll(N)` e `@unroll(full)` si applicano ai **cicli** (`@no_unroll`
  disabilita l'unrolling).
- Le coppie in conflitto (`@cold` + `@hot`, `@cold` + `@inline`, `@likely`
  + `@unlikely`, `@vectorize` + `@no_vectorize`, `@unroll` + `@no_unroll`)
  emettono `W0402`.

### Test — `@test`, `@property`, `@bench` {#testing-test-property-bench}

```verum
@test
fn foo_works() {
    assert_eq(1 + 1, 2);
}

@property
fn sort_is_idempotent(xs: List<Int>) {
    let once = sorted(&xs);
    let twice = sorted(&once);
    assert_eq(once, twice);
}

@property(runs = 500, seed = 0x1234)
fn reverse_involution(xs: List<Int>) {
    assert_eq(reversed(&reversed(&xs)), xs);
}

@bench
fn throughput_bench() {
    let _ = work(1024);
}
```

### Compilazione condizionale — `@cfg` {#conditional-compilation-cfg}

Le condizioni impilate su una dichiarazione devono valere tutte. Una
condizione su un caso di somma controlla se il caso esiste. Una
condizione su un campo con nome del payload controlla i campi disponibili
ai costruttori e ai pattern.

```verum
public type Packet is
    Data { always: Int, @cfg(target_os = "windows") extra: Bool }
    | @cfg(target_arch = "aarch64") @cfg(target_os = "windows") ArmWindows
    | @cfg(target_os = "macos") Darwin;
```

Su macOS, `Data` ha un solo campo e `Darwin` è disponibile. Su Windows,
`Data` ha anche `extra`, e `ArmWindows` è disponibile su AArch64.

`@cfg` non è limitato alle dichiarazioni. Seleziona anche un **blocco di
istruzioni**, un **metodo all'interno di un blocco `implement`** e può
essere letto come un **valore `Bool`**:

```verum
fn tune() {
    // Blocco di istruzioni: i blocchi esclusi non vengono compilati E non vengono
    // sottoposti a type-check, quindi possono riferirsi a nomi specifici della piattaforma.
    @cfg(target_arch = "x86_64") {
        let _ = arch_prctl(ARCH_SET_FS, tcb);
    }

    // Posizione di valore: il valore di verità del predicato stesso.
    let wide: Bool = @cfg(target_pointer_width = "64");
}
```

Un blocco condizionato è un'**istruzione** e non produce alcun valore,
quindi una sequenza di blocchi `@cfg` non può essere l'espressione finale
di una funzione:

```verum
// ERRATO — il corpo consiste di due istruzioni, quindi `pick` restituisce Unit:
fn pick() -> Text {
    @cfg(target_os = "windows")      { ";" }
    @cfg(not(target_os = "windows")) { ":" }
}
```

Usa istruzioni `return` esplicite (con un'espressione finale di ripiego
per le piattaforme non elencate), oppure porta il predicato in
un'espressione `if` quando i rami sono valori:

```verum
fn pick() -> Text {
    if @cfg(target_os = "windows") { ";" } else { ":" }
}

fn page_size() -> Int {
    @cfg(target_os = "linux") { return 4096; }
    @cfg(target_os = "macos") { return getpagesize(); }
    4096
}
```

All'interno dei blocchi `implement`, condiziona direttamente le definizioni
dei metodi per singola piattaforma:

```verum
implement UnixStream {
    @cfg(target_os = "linux")
    public fn peer_cred(&self) -> Result<PeerCred, UnixError> { ... }

    @cfg(target_os = "macos")
    public fn peer_cred(&self) -> Result<PeerCred, UnixError> { ... }

    @cfg(target_os = "windows")
    public fn peer_cred(&self) -> Result<PeerCred, UnixError> { ... }
}
```

Un corpo escluso viene scartato prima del controllo dei tipi, quindi può
usare import e intrinseci specifici del proprio target. Qualsiasi import
necessario solo a un blocco condizionato deve portare il corrispondente
`@cfg(...)`.

### Supporto alla serializzazione {#serialisation-helpers}

```verum
type Message is {
    @serialize(rename = "user_id")
    id: Maybe<Int>,
    @skip_serialize
    internal_token: Text,
    payload: Bytes,
};
```

### Convalida {#validation}

```verum
type User is {
    @range(min = 1, max = 120)
    age: Int,
    @pattern("^[a-z0-9]+$")
    username: Text,
};
```

### Documentazione {#documentation}

I commenti `///` si riducono (desugar) a `@doc("...")`. Associa
`@doc("...")` esplicitamente quando generi documentazione in modo
programmatico.

### Estrazione del programma {#program-extraction}

```verum
// Estrae una prova costruttiva come codice eseguibile (target Verum predefinito).
@extract
public fn double(n: Int) -> Int { n + n }

// Estrae in Lean 4.
@extract(lean)
public theorem add_comm(a: Int, b: Int) -> Int { a + b }

// Collega una specifica verificata a un intrinseco di runtime senza perdere
// la firma superficiale verificata dalla prova.
@extract(realize = "verum_runtime_x25519_scalar_mult")
public fn x25519(scalar: [Byte; 32], u: [Byte; 32]) -> [Byte; 32] { ... }
```

Vedi **[Verifica → Estrazione del programma](/it/docs/verification/program-extraction)**
e **[Riferimento → Registro degli attributi](/it/docs/reference/attribute-registry#program-extraction)**.

## Destinatari degli attributi {#attribute-targets}

Ogni attributo registrato specifica quali destinatari AST può annotare
(funzioni, tipi, campi, varianti, blocchi `implement`, protocolli, moduli,
cicli, istruzioni, espressioni, parametri o elementi statici).

Il compilatore applica direttamente le regole sui destinatari:

- Applicare `@repr(...)` a una funzione è **rifiutato incondizionatamente**
  in `verum check`, `verum verify` e `verum run`:

```verum
@repr(C)
fn invalid_target() {}
// error: `@repr` controls the memory layout of a TYPE and cannot be applied to a function
//   help: move it to the type declaration, or drop it
```

- Altre mancate corrispondenze di destinatario emettono `W0401`
  (`@name is not valid on <target>`), nomi di attributo sconosciuti
  emettono `W0400` (o `W0402` in modalità di convalida rigorosa), i
  conflitti emettono `W0402` e i duplicati non ripetibili emettono
  `W0403`.

Consulta il **[Registro degli attributi](/it/docs/reference/attribute-registry)**
per i destinatari consentiti di ciascun attributo.

## Attributi personalizzati {#custom-attributes}

I gestori a compile-time si scrivono come dichiarazioni `meta fn` usando i
meta-contesti standard (`AstAccess`, `TypeInfo`, `CompileDiag`,
`Hygiene`), e si registrano con `@derive_macro("Name")`,
`@tagged_literal("tag")` o `@interpolation_handler("name")`. Gli attributi
informativi possono anche essere ispezionati direttamente tramite
`core.meta.attribute.Attribute`.

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.{AstAccess, CompileDiag};

@tagged_literal("hex")
public meta fn parse_hex(content: Text) -> TokenStream
    using [AstAccess, CompileDiag]
{
    // Convalida `content` a compile-time ed emette token tramite `quote { ... }`.
    quote { Bytes.from_hex($content) }
}
```

Vedi **[Metaprogrammazione](/it/docs/language/meta/overview)** e
**[I quattro tipi di macro](/it/docs/language/meta/macro-kinds)** per il
modello completo di registrazione ed espansione.

## Impilamento {#stacking}

Più attributi si impilano dall'alto verso il basso su una dichiarazione:

```verum
@cfg(feature = "gpu")
@verify(thorough)
@inline
public fn gpu_entry(n: Int) -> Int {
    n * 2
}
```

Il compilatore convalida ogni attributo nella pila rispetto all'elemento
destinatario e verifica eventuali conflitti e duplicati non ripetibili.
