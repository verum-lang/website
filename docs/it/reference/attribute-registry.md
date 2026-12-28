---
sidebar_position: 4
title: Registro degli attributi
description: "Riferimento completo degli attributi di dichiarazione di Verum, dei target validi, degli argomenti e delle regole di validazione."
locale: "it"
canonicalId: "reference/attribute-registry"
canonicalSha256: "f23ee3426830ea74"
slug: "/it/docs/reference/attribute-registry"
---

# Registro degli attributi {#attribute-registry}

Tutti gli attributi di dichiarazione standard, organizzati per scopo. Ciascuna
tabella riporta la grafia dell'attributo, i relativi target validi e la sua
semantica.

Gli attributi di dichiarazione sono validati dal validatore degli attributi del
parser (`crates/verum_fast_parser/src/attr_validation.rs`) e dal registro
standard degli attributi (`crates/verum_types/src/attr/standard.rs`). Ogni
attributo in `standard.rs` è riconosciuto da `attr_validation.rs`, insieme agli
attributi di specifica consumati dal compilatore e al prefisso `@builtin_*`.

:::caution{title="Codici di validazione degli attributi e nomi non registrati"}

Il validatore del parser emette quattro codici diagnostici sugli attributi di
dichiarazione:

| Codice | Significato |
|--------|-------------|
| `W0400` | Attributo sconosciuto (accettato come avviso no-op nella modalità predefinita). |
| `W0401` | Attributo valido applicato a un target non supportato (ad esempio `@inline` su un campo o `@value` su una funzione). |
| `W0402` | Coppia di attributi in conflitto sullo stesso elemento (`@cold` + `@hot`, `@cold` + `@inline`, `@likely` + `@unlikely`, `@vectorize` + `@no_vectorize`, `@unroll` + `@no_unroll`), oppure attributo sconosciuto rifiutato in modalità strict (`allow_unknown = false`). |
| `W0403` | Attributo duplicato non ripetibile (`@inline`, `@cold`, `@hot`, `@repr`, `@derive`, `@verify`, `@specialize`, `@align`, `@packed`, `@optimize`, `@test`, `@bench`, `@ignore`, `@profile`, `@feature`). |

Inoltre, `@repr` su una funzione viene rifiutato incondizionatamente come errore
di compilazione durante la validazione dei target nella pipeline
(`crates/verum_compiler/src/pipeline/phases_orchestration.rs::diagnose_attribute_targets`,
invocato da `phase_type_check`).

**Attributi attualmente non registrati (emettono `W0400`):** i seguenti nomi
sono documentati come annotazioni a livello di design o non supportate e **non**
sono registrati in `attr_validation.rs`:

- `@cap` — non supportato come annotazione di autorizzazione predefinita (vedi
  [capabilities](/it/docs/stdlib/security/capabilities)).
- `@fuzz` — annotazione dell'harness di fuzzing VCS (non presente nella tabella degli attributi del compilatore).
- `@requires_runtime` — marcatore di dipendenza da funzionalità runtime non registrato (non implementato; emette `W0400` nel sorgente).
- `@tactic` — le tattiche di prova sono dichiarate tramite la sintassi delle tattiche anziché tramite un attributo.
- `@vbc_direct_lowering` — marcatore interno di lowering, non è un attributo sorgente registrato.

**Convenzioni di denominazione di Verum:** Verum dichiara le macro con `meta fn`,
`meta name(...) { ... }`, `@derive_macro("Name")`, `@tagged_literal("tag")` e
`@interpolation_handler("name")`, tutti regolarmente registrati. Usa le grafie
canoniche `@noreturn`, `@offset(N)` e `@ignore`.

:::

## Avvio rapido {#quick-start}

Combina `@derive(Clone, PartialEq, Eq)`, `@repr(C)` e `@inline(always)` su un
record e su una funzione helper verificati dal registro degli attributi:

```verum
@derive(Clone, PartialEq, Eq)
@repr(C)
type EndpointId is {
    zone: UInt16,
    node: UInt16,
};

@inline(always)
fn is_primary(ep: &EndpointId) -> Bool {
    ep.node == 0_u16
}

fn main() {
    let ep = EndpointId { zone: 1_u16, node: 0_u16 };
    assert(ep == ep.clone());
    assert(is_primary(&ep));
    print(f"attr-registry ok: {ep.zone}#{ep.node}");
}
```

## Derive {#derive}

| Attributo | Target | Risultato |
| --- | --- | --- |
| `@derive(Clone)` | Tipo valore nominale | Ricostruisce il valore usando le operazioni dichiarate dei suoi componenti. |
| `@clone(copy)` | Campo con nome di un tipo che deriva `Clone` | Copia esattamente il valore memorizzato. Richiede `Copy` sul relativo carrier e preserva il raffinamento dichiarato del campo. |
| `@derive(PartialEq)` | Tipo valore nominale | Genera un confronto strutturale usando le implementazioni dei campi. |
| `@derive(Eq)` | Tipo valore nominale | Genera un confronto strutturale e richiede `Eq` sui suoi componenti. |
| `@derive(Hash)` | Tipo valore nominale | Calcola l'hash dei campi e del discriminante attivo per i tipi somma. |
| `@derive(Ord)` | Record di progetto non vuoto | Genera un confronto lessicografico. La libreria standard fornisce `PartialOrd` tramite la sua implementazione blanket per `Ord`. |
| `@derive(Default)` | Record di progetto non vuoto | Costruisce il record a partire dai valori predefiniti dei tipi dei suoi campi. |

Un derive non supportato in un progetto produce `W0507`. Un tipo che richiede
`Copy`, serializzazione, visualizzazione o un builder necessita di
un'implementazione esplicita del contratto corrispondente, a meno che non venga
generato tramite un generatore di derive registrato dallo strumento. Vedi
[implementazioni derivate di protocolli](/it/docs/language/meta/derives).

## Layout {#layout}

| Attributo | Target | Semantica |
|-----------|--------|-----------|
| `@repr(C)` | type | layout compatibile con C, nessun riordino dei campi |
| `@repr(transparent)` | type (un campo) | layout identico a quello del campo interno |
| `@repr(align(N))` | type | forza l'allineamento a `N` byte |
| `@repr(packed)` | type | nessun padding tra i campi |
| `@repr(UInt8)`, `@repr(UInt16)`, `@repr(UInt32)`, `@repr(UInt64)` | tipo somma | seleziona l'ampiezza del discriminante (sono accettati anche i tipi con segno `Int8`..`Int64`, `Byte`, `USize`/`ISize` e gli alias in minuscolo come `u8`..`u64`) |
| `@align(N)` | type, field | forza l'allineamento a `N` byte |
| `@packed` | type | rimuove il padding tra i campi (in conflitto con `@bitfield`) |
| `@bitfield` | type | dichiara un contenitore bitfield compatto (in conflitto con `@repr` e `@packed`) |
| `@bits(N)` | field | specifica l'ampiezza in bit `N` per un campo in un tipo `@bitfield` |
| `@offset(N)` | field | specifica l'offset esplicito in bit `N` in un layout `@bitfield` sparso |
| `@endian(big \| little \| native)` | type, field | specifica l'ordine dei byte per bitfield multi-byte e serializzazione |
| `@register_block` | type | contrassegna un blocco di registri hardware mappato in memoria |
| `@used` | static, const | impedisce l'eliminazione come dead-code del simbolo |

La [query sul layout dei tipi](/it/docs/language/type-properties) può derivare
la dimensione e l'allineamento di un tipo somma con dati in ogni variante per
una singola rappresentazione senza segno a 8, 16 o 32 bit. Il primo campo inizia
al successivo confine di otto byte.

## Verifica {#verification}

L'attributo `@verify` accetta una **strategia semantica** — il solver
sottostante (singolo adattatore, portfolio, …) è un dettaglio implementativo
scelto dal capability router. Le strategie sono disposte su una scala
ν-ordinale strettamente monotona; vedi
**[Verifica → Verifica graduale](../verification/gradual-verification.md)**
per la scala completa e la sua semantica operazionale.

L'insieme completo ammesso dalla grammatica:

| Attributo | Target | ν-ordinale | Semantica |
|-----------|--------|:----------:|-----------|
| `@verify(runtime)` | fn, type | 0 | solo controllo tramite asserzioni a runtime; nessuna prova formale |
| `@verify(static)` | fn, type | 1 | solo verifica statica a livello di tipo |
| `@verify(fast)` | fn, type | 2 | ottimizza per una verifica rapida (capability router con timeout ridotto); può sacrificare la completezza sui goal difficili |
| `@verify(complexity_typed)` | fn, type | < ω (n) | verifica in aritmetica limitata (V₀ / V₁ / S¹₂ / V_NP / V_PH / IΔ₀); tempo polinomiale; budget CI ≤ 30 s. Usare per protocolli crittografici, real-time, embedded |
| `@verify(formal)` | fn, type | ω | verifica SMT completa con la strategia predefinita (valore predefinito raccomandato in produzione) |
| `@verify(proof)` | fn, type | ω + 1 | blocco di tattiche fornito dall'utente; il kernel riesegue il controllo. Domina l'SMT e ammette l'induzione. Usare per teoremi / lemmi fondazionali |
| `@verify(thorough)` | fn, type | ω · 2 | massima completezza; gara di portfolio con timeout esteso; `decreases` / `invariant` / `frame` obbligatori |
| `@verify(reliable)` | fn, type | ω · 2 + 1 | `thorough` + accordo tra solver: due adattatori solver indipendenti devono entrambi restituire UNSAT; qualsiasi disaccordo → UNKNOWN |
| `@verify(certified)` | fn, type | ω · 2 + 2 | `reliable` + materializzazione del certificato, ricontrollo del kernel, esportazione multiformato — necessario per l'esportazione `.verum-cert` (Coq / Lean / Dedukti / Metamath) |
| `@verify(coherent_static)` | fn, type | ω · 2 + 3 | coerenza operazionale debole — α-cert + ε-claim simbolico; polinomiale in `\|P\|·\|φ\|`; CI ≤ 60 s |
| `@verify(coherent_runtime)` | fn, type | ω · 2 + 4 | coerenza operazionale ibrida — α-cert + ε-monitor a runtime; limitata sulla traccia; CI ≤ 5 min |
| `@verify(coherent)` | fn, type | ω · 2 + 5 | coerenza operazionale stretta — controllo bidirezionale α/ε; esponenziale singolo; CI ≤ 30 min. Usare per codice critico per la sicurezza che richiede coerenza operazionale completa |
| `@verify(synthesize)` | fn, type | ≤ ω · 3 + 1 | modalità di sintesi — genera un termine che soddisfa la specifica anziché verificarlo; il capability router indirizza a un adattatore capace di sintesi (basato su SyGuS) |
| `@framework(name, "citation")` | axiom, theorem, lemma | — | contrassegna un enunciato come assioma fidato preso in prestito da un framework esterno. Segnalato da `verum audit --framework-axioms`. |
| `@framework_translate(src, dst, "citation")` | axiom, theorem, lemma | — | citazione del ponte di traduzione tra framework. |

Più strategie possono essere concatenate (`@verify([proof, static, runtime])`)
per esprimere una *catena di fallback* della verifica — vince la prima strategia
che ha successo; le strategie successive fungono da rete di sicurezza per gli
obblighi che le strategie precedenti non sono riuscite a scaricare. Le catene si
scrivono dalla strategia più fidata a sinistra; la scala delle strategie lato
kernel impone una monotonia stretta, pertanto `@verify([runtime, proof])` viene
rifiutata come catena malformata.

## Sicurezza {#safety}

| Attributo | Target | Semantica |
|-----------|--------|-----------|
| `@trusted` | fn | contrassegna la funzione come verificata-sicura nonostante operazioni unsafe (tracciata negli audit) |
| `@unsafe_fn` | fn | contrassegna la funzione come richiedente un contesto unsafe |
| `@must_use` / `@must_use("msg")` | fn, type | avvisa se il valore di ritorno è inutilizzato |
| `@must_consume` | type | alias per `type linear` — il valore deve essere consumato esattamente una volta |
| `@must_handle` | type | tipo di errore/risultato che i chiamanti devono gestire |
| `@noescape` | param | limita un prestito di parametro gestito alla chiamata sincrona |
| `@unreachable` | match arm, expr | documenta che questo percorso di codice è irraggiungibile |
| `@pure` | fn | alias di attributo che asserisce l'assenza di effetti collaterali (preferire il modificatore `pure fn`) |
| `@deterministic_fp` | fn | semantica in virgola mobile riproducibile bit per bit. Blocca la modalità di arrotondamento a round-to-nearest-even; vieta la contrazione FMA; limita le chiamate libm a `core.math.ieee754_deterministic`. Comportamento predefinito: avviso su chiamati non deterministici. |
| `@deterministic_fp(strict)` | fn | modalità strict: qualsiasi chiamata a un chiamato non deterministic-fp è un errore a tempo di compilazione anziché un avviso. |
| `@constant_time` | fn | contrassegna un percorso di codice crittografico come a tempo costante |

Nota: lo stato di funzione pura utilizza canonicamente il modificatore di
parola chiave **`pure fn`** nella firma della funzione (tracciato da
`verum_types::computational_properties` a tempo di compilazione senza alcun
sovraccarico a runtime), anziché `@pure`. Vedi
**[Linguaggio → Attributi](/it/docs/language/attributes)**.

## Estrazione di programmi {#program-extraction}

Gli attributi `@extract*` contrassegnano prove costruttive e teoremi per
l'**estrazione di programmi** tramite `verum extract`: il file emesso contiene
il *contenuto computazionale* della funzione nel linguaggio target scelto. Ciò è
distinto da `verum export`, che emette *certificati di prova* per il ricontrollo
da parte di un dimostratore esterno.

### Grammatica degli argomenti {#argument-grammar}

```text
extract_attr_call    = "(" extract_args? ")"
extract_args         = ( extract_target | realize_kwarg )
                     | extract_target "," realize_kwarg
extract_target       = "verum" | "ocaml" | "lean" | "coq"
realize_kwarg        = "realize" "=" string_literal
```

L'argomento con nome `realize=` cortocircuita il percorso di sintesi del corpo
— l'emettitore genera un wrapper sottile che delega alla funzione nativa
indicata. Ciò preserva la firma di superficie verificata collegando al contempo
lo scaffold estratto a una primitiva runtime scritta a mano (stub crittografico,
wrapper di intrinseco, syscall esterna).

### Tabella degli attributi {#attribute-table}

| Attributo | Target | Semantica |
|-----------|--------|-----------|
| `@extract` | fn, theorem, lemma, corollary | estrae come programma eseguibile nel target predefinito (`verum`). |
| `@extract(<target>)` | stesso | estrae in `verum` \| `ocaml` \| `lean` \| `coq`. |
| `@extract(realize="fn")` | stesso | collega la superficie verificata alla funzione nativa `fn` invece di sintetizzare. Target predefinito = `verum`. |
| `@extract(<target>, realize="fn")` | stesso | combinazione di target esplicito + collegamento nativo. |
| `@extract_witness` | theorem | emette solo il testimone esistenziale da una prova costruttiva di esistenza; l'obbligo di prova è scaricato nella scala di verifica di Verum, non riemesso. |
| `@extract_witness(<target>)` | theorem | stesso comportamento con target esplicito. |
| `@extract_witness(realize="fn")` | theorem | collegamento del testimone a una funzione nativa. |
| `@extract_witness(<target>, realize="fn")` | theorem | combinazione completa. |
| `@extract_contract` | fn con tipi di raffinamento | preserva il raffinamento come controllo di contratto a runtime nel codice estratto. |
| `@extract_contract(<target>)` | stesso | con target esplicito. |
| `@extract_contract(realize="fn")` | stesso | wrapper di contratto collegato a una primitiva nativa. |
| `@extract_contract(<target>, realize="fn")` | stesso | combinazione completa. |

Una singola dichiarazione può portare più attributi `@extract*` — ciascuno
emette un file separato nella directory del rispettivo target.

### Percorsi di output {#output-paths}

`verum extract` scrive un file per ciascuna coppia (dichiarazione, target):

| Target | Percorso | Ricontrollabile da |
|--------|----------|--------------------|
| `verum` | `extracted/<name>.vr` | `verum check` |
| `ocaml` | `extracted/<name>.ml` | `dune build` / OCaml 5.x |
| `lean`  | `extracted/<name>.lean` | `lake build` / Lean 4 |
| `coq`   | `extracted/<name>.v` | `coqc` / Coq 8.x |

Sovrascrivi la directory padre con `verum extract --output <dir>`.

### Esempi {#examples}

```verum
// Default Verum extraction — re-checkable by `verum check`.
@extract
public theorem add_comm(a: Int, b: Int) -> Int { a + b }

// OCaml extraction with full body.
@extract(ocaml)
public fn double(n: Int) -> Int { n + n }

// Witness-only extraction (Coq).
@extract_witness(coq)
public theorem isqrt(n: Int { n >= 0 }) -> Int
    ensures result * result <= n
{ ... }

// Contract-preserving extraction across an FFI boundary.
@extract_contract(ocaml)
public fn safe_divide(a: Int, b: Int { b != 0 }) -> Int { a / b }

// Bind a verified spec to a runtime intrinsic wrapper.
@extract(realize = "verum_runtime_x25519_scalar_mult")
public fn x25519(scalar: [Byte; 32], u: [Byte; 32]) -> [Byte; 32] { ... }

// Coq target + native binding combined.
@extract(coq, realize = "ext_decode")
public fn decode(input: List<Byte>) -> Result<Frame, Error> { ... }

// Multi-target deployment of one verified definition.
@extract(verum)
@extract(coq)
@extract(lean)
public theorem div_uniqueness(
    a: Int,
    b: Int { b != 0 }
) -> Int { a / b }
```

Per la guida completa — matrice di copertura, traccia di audit, insidie comuni
e integrazione nella pipeline di build — vedi
**[Verifica → Estrazione di programmi](/it/docs/verification/program-extraction)**.

I valori predefiniti a livello di progetto e le sostituzioni per modulo
risiedono nella sezione `[verify]` di `verum.toml` — vedi
**[Riferimento → verum.toml](/it/docs/reference/verum-toml#verify-formal-verification)**.

## FFI e piattaforma {#ffi-and-platform}

| Attributo | Target | Semantica |
|-----------|--------|-----------|
| `@extern("C")` | fn, extern block | collegamento C |
| `@extern("C", calling_convention = "X")` | fn | sovrascrive la convenzione di chiamata |
| `@export` / `@export("C")` | fn | esporta il simbolo per FFI |
| `@import(from = "lib", name = "sym")` | fn | importa un simbolo esterno |
| `@link(name = "lib", kind = static \| dylib)` | module | collega una libreria esterna |
| `@calling_convention(C \| stdcall \| ...)` | fn | specifica la convenzione di chiamata della funzione |
| `@no_mangle` | fn, static | preserva il nome del simbolo per il linking |
| `@link_name("name")` | fn | sovrascrive il nome del simbolo per il linker |
| `@link_section("name")` | fn | colloca il simbolo in una sezione ELF / Mach-O / PE con nome |
| `@ownership(transfer_to = "ptr")` / `@ownership(transfer_from = "ptr")` | elemento ffi | trasferimento della proprietà al confine |
| `@ownership(borrow)` / `@ownership(shared)` | elemento ffi | proprietà presa in prestito o condivisa attraverso il confine |
| `@console` | `fn main` | Windows PE `/SUBSYSTEM:CONSOLE` (predefinito; ignorato su sistemi non Windows) |
| `@gui` | `fn main` | Windows PE `/SUBSYSTEM:WINDOWS` (nessuna finestra di console; ignorato su sistemi non Windows) |

## Target, dispatch e concorrenza {#target-dispatch-and-concurrency}

| Attributo | Target | Semantica |
|-----------|--------|-----------|
| `@device(cpu)` | fn | esegue su CPU (predefinito) |
| `@device(gpu)` | fn | instrada attraverso il lowering GPU |
| `@kernel` | fn | contrassegna come kernel GPU con semantica di avvio kernel |
| `@differentiable(wrt = "x, y", mode = ...)` | fn | abilita la differenziazione automatica (sperimentale) |
| `@thread_local` | static, const | archiviazione per-thread |
| `@lock_level(level = N)` | type | dichiara il livello di ordinamento dei lock per prevenire deadlock |
| `@deadlock_detection(enabled = ..., timeout = ...)` | fn, module | abilita il rilevamento dei deadlock a runtime |
| `@naked` | fn | omette prologo ed epilogo della funzione (solo trampolini in assembly) |
| `@interrupt` | fn | contrassegna un gestore di interrupt |
| `@intrinsic("name")` | fn | associa la dichiarazione a un intrinseco VBC fornito dal compilatore |


## Ottimizzazione {#optimisation}

### Inlining {#inlining}

| Attributo | Target | Semantica |
|-----------|--------|-----------|
| `@inline` | fn | suggerisce l'inlining (decide il compilatore — equivalente a `@inline(suggest)`) |
| `@inline(always)` | fn | forza l'inlining in ogni punto di chiamata |
| `@inline(never)` | fn | vieta l'inlining (per percorsi di errore freddi) |
| `@inline(release)` | fn | esegue l'inlining solo nelle build release; trattato come `suggest` nelle build di debug |
| `@hot` | fn | contrassegna come percorso caldo; orienta l'ottimizzazione e il layout (in conflitto con `@cold`) |
| `@cold` | fn | contrassegna come percorso freddo; allontana dal percorso caldo (in conflitto con `@hot` e `@inline`) |
| `@likely` | expr, match arm | suggerimento per la predizione dei salti — ramo probabilmente preso (in conflitto con `@unlikely`) |
| `@unlikely` | expr, match arm | suggerimento per la predizione dei salti — ramo probabilmente non preso (in conflitto con `@likely`) |

### Cicli e vettorizzazione {#loops-vectorisation}

| Attributo | Target | Semantica |
|-----------|--------|-----------|
| `@unroll(N)` | loop | svolge il ciclo per `N` iterazioni (in conflitto con `@no_unroll`) |
| `@unroll(full)` | loop | svolge completamente il ciclo |
| `@no_unroll` | loop | impedisce lo svolgimento del ciclo (in conflitto con `@unroll`) |
| `@vectorize` | loop, fn | abilita l'auto-vettorizzazione (predefinito — equivalente a `@vectorize(auto)`) |
| `@vectorize(force)` | loop, fn | forza la vettorizzazione; emette una diagnostica se il ciclo non può essere vettorizzato |
| `@vectorize(width: N)` | loop, fn | suggerimento opzionale per la larghezza SIMD (es. 4, 8, 16); ortogonale alla modalità |
| `@simd` / `@simd(prefer)` / `@simd(never)` | loop, fn | alias di vettorizzazione SIMD per `@vectorize` |
| `@no_vectorize` | loop, fn | disabilita completamente la vettorizzazione (in conflitto con `@vectorize`) |
| `@no_alias` | loop, fn, param | asserisce che i puntatori non presentano aliasing |
| `@ivdep` | loop | asserisce l'assenza di dipendenze di dati tra iterazioni |
| `@parallel` | loop | contrassegna il ciclo per l'esecuzione parallela |
| `@reduce(op)` | loop | dichiara un operatore di riduzione (`add`, `multiply`, `min`, `max`, `bitand`, `bitor`, `bitxor`, `and`, `or`, o i corrispondenti token operatore) |
| `@prefetch(access = read \| write, locality = N)` | stmt, expr | suggerimento di prefetch della cache; `locality` è 0–3 (0 = streaming; 3 = alta località temporale) |
| `@assume(expr)` | stmt, expr | fornisce un predicato di assunzione per l'ottimizzazione |
| `@access_pattern(sequential \| random \| streaming)` | field, expr | dichiara il pattern di accesso per ottimizzazioni di layout / prefetch |

### Generazione del codice {#code-generation}

| Attributo | Target | Semantica |
|-----------|--------|-----------|
| `@optimize(none \| size \| speed \| balanced)` | fn, module | sovrascrive il livello di ottimizzazione |
| `@multiversion` | fn | emette più versioni per il dispatch in base alle feature della CPU |
| `@cpu_dispatch(features)` | fn | tabella di dispatch per feature di target |
| `@target_cpu("name")` | fn, module | ha come target una CPU specifica (es. `"native"`, `"znver3"`, `"apple-m1"`) |
| `@target_feature("+f1,-f2")` | fn | abilita o disabilita specifiche feature della CPU |
| `@black_box` | expr | barriera di ottimizzazione che impedisce il constant folding su un valore di benchmark |
| `@optimize_barrier` | stmt | impedisce al compilatore di riordinare attraverso un'istruzione |
| `@const_eval` / `@const_fold` / `@const_prop` | fn | forza la valutazione / il folding / la propagazione a tempo di compilazione |
| `@deterministic_fp` / `@deterministic_fp(strict)` | fn | semantica in virgola mobile riproducibile bit per bit — vedi [Sicurezza](#safety) |

### LTO e linkage {#lto-linkage}

| Attributo | Target | Semantica |
|-----------|--------|-----------|
| `@no_lto` | fn, module | esclude dalla link-time optimisation |
| `@lto(always)` | fn, module | forza l'LTO anche nelle build di debug |
| `@lto(thin)` | fn, module | usa Thin LTO per questa unità |
| `@visibility(hidden \| default \| protected)` | fn | visibilità del simbolo |
| `@linkage(external \| internal \| private \| weak \| linkonce \| linkonce_odr \| common \| available_externally)` | fn | linkage a grana fine (`weak` / `linkonce*` / `common` uniscono i duplicati) |
| `@weak` | fn | abbreviazione per `@linkage(weak)` |
| `@noreturn` | fn | la funzione non ritorna mai (genera panic, abort o cicla all'infinito) |
| `@section("name")` | fn | colloca il simbolo in una sezione del linker con nome |

### PGO (ottimizzazione guidata dal profilo) e controllo del modulo {#pgo-profile-guided-optimisation-and-module-control}

| Attributo | Target | Semantica |
|-----------|--------|-----------|
| `@profile(application \| systems \| research)` | module | dichiara il profilo linguistico del modulo |
| `@feature(enable: ["..."])` | module | abilita funzionalità linguistiche opt-in per il modulo |
| `@no_implicit_prelude` | module | disabilita le importazioni implicite del preludio |
| `@frequency(N)` | fn | chiamate attese al secondo fornite manualmente quando non sono disponibili dati PGO |
| `@branch_probability(P)` | expr, match arm | probabilità fornita manualmente che il ramo venga preso (`0.0`–`1.0`) |

### Disciplina dei livelli {#tier-discipline}

| Attributo | Target | Semantica |
|-----------|--------|-----------|
| `@llvm_only` / `@llvm_only(reason = "...")` | fn | la funzione non può essere eseguita nell'interprete VBC di Livello 0; `--tier=interpret` rifiuta le chiamate che la raggiungono |
| `@vbc_direct_lowering` | fn (intrinseco) | marcatore interno non registrato (non è un attributo rivolto all'utente; emette `W0400` nel sorgente) |
| `@requires_runtime` | fn | marcatore non registrato (non implementato; emette `W0400` nel sorgente) |

## Testing {#testing}

| Attributo | Target | Semantica |
|-----------|--------|-----------|
| `@test` | fn (nessun argomento) | registra come test unitario; supera il test se e solo se ritorna senza panic |
| `@property` | fn (parametri tipizzati) | test basato su proprietà — l'harness fornisce input casuali (predefinito 256) e riduce al minimo in caso di fallimento. Vedi **[Tooling → Testing basato su proprietà](/it/docs/tooling/property-testing)**. |
| `@property(runs = N)` | fn | sovrascrive il numero di iterazioni per proprietà (intero positivo). |
| `@property(seed = 0x…)` | fn | fissa un singolo seed deterministico per CI o riproduzione. |
| `@test_case(args…)` | fn (parametri posizionali) | parametrizza un test. Ripetere l'attributo si espande in casi di test separati che accettano letterali `Int`, `Bool`, `Text` e `Float`. |
| `@ignore` / `@ignore("reason")` | fn | salta nelle esecuzioni normali; riabilita con `--include-ignored` o `--ignored`. |
| `@should_panic` / `@should_panic(expected = "...")` | fn | il test ha successo solo se genera panic (opzionalmente corrispondendo alla sottostringa del messaggio). |
| `@bench` / `@bench(group)` | fn | registra come benchmark — vedi **[Tooling → Benchmarking](/it/docs/tooling/testing#benchmarking)**. |
| `@fuzz` | fn | marcatore dell'harness di fuzzing VCS (non registrato nel validatore del parser; emette `W0400`). |

## Compilazione condizionale {#conditional-compilation}

| Attributo | Target | Semantica |
|-----------|--------|-----------|
| `@cfg(feature = "X")` | qualsiasi | include se la feature `X` è abilitata |
| `@cfg(target_os = "X")` | qualsiasi | guardia sul sistema operativo target (`"linux"`, `"macos"`, `"windows"`, …) |
| `@cfg(target_arch = "X")` | qualsiasi | guardia sull'architettura target (`"x86_64"`, `"aarch64"`, …) |
| `@cfg(debug_assertions)` / `@cfg(debug)` / `@cfg(test)` | qualsiasi | guardia per build di debug o test |
| `@cfg(not(X))`, `@cfg(any(...))`, `@cfg(all(...))` | qualsiasi | combinatori di predicati booleani |

## Parametri, serializzazione e validazione {#parameters-serialization-and-validation}

| Attributo | Target | Semantica |
|-----------|--------|-----------|
| `@unused` | param, field, item | silenzia gli avvisi di inutilizzato |
| `@must_use` | fn, type | avvisa se il risultato viene scartato |
| `@validate(min_length = N, max_length = N, min = X, max = Y)` | type, field | vincoli di validazione |
| `@range(min = X, max = Y)` | field | vincolo di intervallo numerico |
| `@length(min = N, max = N, exact = N)` | field | vincolo di lunghezza per testo o collezioni |
| `@pattern("regex")` | field | vincolo tramite espressione regolare |
| `@custom(validator_path)` | type, field | funzione validatrice personalizzata |
| `@serialize(rename = "...", as = ..., with = path)` | type, field, variant | personalizza la serializzazione |
| `@deserialize(rename = "...", default = ..., with = path)` | type, field | personalizza la deserializzazione |
| `@skip_serialize` | field | esclude il campo dalla serializzazione |
| `@skip_deserialize` | field | esclude il campo dalla deserializzazione |
| `@rename(name = "...")` | field, variant | nome serializzato alternativo |
| `@flatten` | field | incorpora in linea i campi annidati durante la serializzazione |
| `@default` / `@default(expr)` | field, variant | valore predefinito quando assente durante la deserializzazione |
| `@flag("-x")` / `@positional` | field | marcatori di argomenti da riga di comando per `ShellRender` |

## Registrazione nel meta-sistema {#meta-system-registration}

| Attributo | Target | Semantica |
|-----------|--------|-----------|
| `@derive_macro("Name")` | `meta fn` | registra un gestore personalizzato per macro derive |
| `@tagged_literal("tag")` | `meta fn` | registra un gestore a tempo di compilazione per letterali etichettati (`tag#"..."`) |
| `@interpolation_handler("name")` | `meta fn` | registra un gestore sicuro per l'interpolazione di stringhe (`name"..."`) |
| `@const_eval` | fn | forza la valutazione a tempo di compilazione |
| `@llvm_only` | fn | non può essere eseguita nell'interprete VBC (bytecode Verum) |

## Documentazione {#documentation}

| Attributo | Target | Semantica |
|-----------|--------|-----------|
| `@doc("...")` | qualsiasi (ripetibile) | commento di documentazione (`///` si desugarizza in `@doc`) |
| `@deprecated(since = "...", use = "...", reason = "...")` | qualsiasi | contrassegna l'elemento come deprecato |
| `@experimental` | qualsiasi | contrassegna l'API come sperimentale / instabile |
| `@todo` / `@todo("...")` | qualsiasi (ripetibile) | contrassegna un'implementazione incompleta |

## Protocolli e varie {#protocols-and-miscellaneous}

| Attributo | Target | Semantica |
|-----------|--------|-----------|
| `@std` / `@std(Group)` | fn | fornitura automatica del contesto standard |
| `@specialize` / `@specialize(negative = ..., rank = N)` | impl | specializzazione dell'implementazione di un protocollo |
| `@marker` | protocol | contrassegna un protocollo come protocollo marcatore (senza metodi) |
| `@auto` | protocol | implementa automaticamente il protocollo per i tipi idonei |
| `@sealed` | protocol, type | impedisce implementazioni o estensioni esterne |
| `@prototype` | fn, module | abilita l'inferenza dei tipi rilassata per prototipazione rapida |
| `@internal` | qualsiasi | solo interno (escluso dalla documentazione generata) |
| `@universe_poly` | fn, type | contrassegna la dichiarazione come polimorfa sugli universi |
| `@sync_cleanup` | type | semantica di pulizia sincrona |
| `@cap(name = "X", domain = "Y")` | fn | non registrato / non supportato come annotazione di autorizzazione predefinita; vedi [limitazioni delle capability](/it/docs/stdlib/security/capabilities). |

## Soppressione e promozione dei lint {#lint-suppression-promotion}

Sovrascritture della severità direttamente nel sorgente per `verum lint`. Il
primo argomento è il nome della regola (corrispondente alle chiavi di
`[lint.severity]`); `reason = "..."` è opzionale e raccomandato.

| Attributo | Target | Semantica |
|-----------|--------|-----------|
| `@allow("rule", reason = "...")` | qualsiasi (ripetibile) | sopprime le diagnostiche della regola indicata nello span dell'elemento |
| `@deny("rule")` | qualsiasi (ripetibile) | forza la regola indicata a **error** nello span dell'elemento |
| `@warn("rule")` | qualsiasi (ripetibile) | forza la regola indicata a **warning** |

Esempi:

```verum
@allow("redundant-refinement", reason = "kept for documentation")
type Always is Int{ self >= 0 || self < 0 };

@deny("todo-in-code")
public fn release_critical() { ... }

@warn("deprecated-syntax")
fn experimental() { ... }
```

In caso di sovrapposizione vince la soppressione più specifica (lo span
sorgente più piccolo); gli attributi nel sorgente prevalgono sempre su
`[lint.severity]` e sui flag da riga di comando. Vedi
**[Riferimento → Configurazione dei lint → Pila di precedenza](/it/docs/reference/lint-configuration#precedence-stack)**.

## Attributi consultivi di Diakrisis {#diakrisis-advisory-attributes}

Questi attributi annotano funzioni, teoremi e tipi lungo gli assi fondazionali
di Diakrisis. Sono *consultivi* — il compilatore li accetta senza dispatch
hard-coded, e l'analisi semantica risiede in `core/meta/diakrisis_attrs.vr` così
che gli strumenti a valle (audit, IDE, scale di verifica) possano ispezionarli.

Nota che `@effect(<kind>)` qui è un classificatore consultivo di Diakrisis — è
distinto dalle **proprietà computazionali** inferite da Verum (`Pure`, `IO`,
`Async`, `Fallible`, `Mutates`) e dai **contesti** runtime (`using [...]`).

| Attributo | Target | Semantica |
|-----------|--------|-----------|
| `@effect(<kind>)` | fn, theorem | Classificatore consultivo Diakrisis. Tipi ammessi: `pure` \| `io` \| `state` \| `async` \| `exception` (alias `exn`) \| `nondet` (alias `non_det`) \| `quantum`. |
| `@infinity_category(<level>)` | type | Livello (∞,∞)-categoriale: intero \| `omega` \| `omega_omega`. |
| `@autopoietic(epsilon = <str>, depth = <int>)` | fn | Coordinata del punto fisso ε + budget di approssimazione a profondità finita. |
| `@ludic_design` | type, value | contrassegna un valore come design ludico (albero di prova valutato pigro). |
| `@cut_elimination` / `@cut_elimination(bound = <int>)` | fn, theorem | limite dei passi di eliminazione dei tagli (predefinito 1000). |

Esempi:

```verum
@effect(io)
public fn read_config() -> Result<Config, Error> { ... }

@infinity_category(omega)
public type Topos is { ... };

@autopoietic(epsilon = "ε_construct", depth = 32)
public fn fold_autonomy(seed: Genome) -> Organism { ... }

@ludic_design
@cut_elimination
public theorem cut_admissible() -> Bool { ... }

@cut_elimination(bound = 100)
public theorem fast_cut() -> Bool { ... }
```

### Lettura degli attributi consultivi {#reading-advisory-attributes}

Leggi il nome e lo span sorgente tramite `Attribute.name()` e
`Attribute.span()`. `first_arg()` e `get_arg(index)` prendono in prestito gli
argomenti nell'ordine del sorgente. Un argomento mancante, un indice negativo o
un indice oltre la fine restituisce `Maybe.None`. `AttributeArg.is_named()`
distingue gli argomenti con nome da quelli posizionali. `has_name(name)`,
`as_ident()`, `as_string()` e `as_int()` verificano il nome dell'argomento e il
tipo del valore.

`get_named_arg(name)` prende in prestito il primo argomento corrispondente.
`named_args()` e `positional_args()` conservano l'ordine del sorgente, inclusi
i duplicati. `as_key_values()` restituisce nomi posseduti e valori presi in
prestito; `into_key_values()` consuma l'attributo per produrre coppie
chiave-valore possedute. Entrambi preservano i nomi duplicati e omettono le
voci posizionali.

`as_ident_list()` copia i valori identificatore dagli argomenti posizionali e
con nome nell'ordine del sorgente, saltando letterali stringa e numeri.

I parser consultivi in `core.meta.diakrisis_attrs` (`parse_effect_attr`,
`parse_infinity_category`, `parse_autopoietic`, `parse_ludic_design`,
`parse_cut_elimination`) preservano lo span sorgente fornito. Ad esempio, un
identificatore `ExN` passato a `parse_effect_attr` produce
`DiakrisisEffectKind.Exception`, mentre un letterale stringa con la stessa
grafia produce `Maybe.None`. Leggi i valori validati con `kind()`, `level()`,
`epsilon()` e `depth()`, oppure `bound()`.

## Attributi personalizzati {#custom-attributes}

I gestori definiti dall'utente a tempo di compilazione si scrivono con `meta fn`
e si registrano con `@derive_macro("Name")`, `@tagged_literal("tag")` o
`@interpolation_handler("name")` (vedi
**[Linguaggio → Metaprogrammazione](/it/docs/language/meta/overview)**). I
classificatori consultivi possono anche essere analizzati direttamente dai valori
`Attribute` usando `core.meta.attribute`, proprio come fa
`core.meta.diakrisis_attrs`.

## Vedi anche {#see-also}

- **[Linguaggio → Attributi](/it/docs/language/attributes)** — guida a livello d'uso.
- **[Linguaggio → Metaprogrammazione](/it/docs/language/meta/overview)** —
  scrivere funzioni meta e gestori.
- **[Riferimento → Funzioni meta](/it/docs/reference/meta-functions)** —
  funzioni `@name(...)` in posizione di espressione.
- **[Riferimento → Grammatica](/it/docs/reference/grammar-ebnf#2-2-visibility-and-attributes)** —
  produzioni grammaticali degli attributi.
