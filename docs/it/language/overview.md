---
sidebar_position: 1
title: Panoramica del linguaggio
description: La mappa della superficie linguistica di Verum — struttura lessicale, tipi, memoria, contesti, proprietà computazionali, metaprogrammazione e prove.
locale: "it"
canonicalId: "language/overview"
canonicalSha256: "3a5cc3262e843e16"
slug: "/it/docs/language/overview"
---

# Riferimento del linguaggio — Panoramica {#language-reference-overview}

Questa sezione è la **descrizione normativa** della superficie linguistica
di Verum. Laddove questa sezione e il [riferimento della grammatica](/it/docs/reference/grammar-ebnf)
discordino, prevale la grammatica — tutto ciò che è documentato qui corrisponde a una
produzione nella grammatica.

Se sei nuovo in Verum, leggi
**[Modello mentale e stele di Rosetta](/it/docs/getting-started/mental-model)**
per una mappa comparativa di 5 minuti sui principali cambiamenti di paradigma, oppure segui il
**[Primi passi → Tour](/it/docs/getting-started/tour)** pratico. Torna
qui ogni volta che desideri le regole esatte alla base di una funzionalità.

## I sette strati concentrici del linguaggio {#the-seven-concentric-layers-of-the-language}

La sintassi concreta di Verum si sovrappone in **sette** livelli concettuali (Livello 0
fino a Livello 6). Ogni livello è ortogonale e ogni livello aggiunge un
tipo preciso di significato.

| Livello | Nome | Forme rappresentative |
|---------|------|-----------------------|
| **6** | DSL delle prove | `theorem`, `lemma`, `tactic`, `calc`, `forall`, `exists` |
| **5** | Meta | `meta fn`, `quote { … }`, `@`-macro, `@cfg`, splice |
| **4** | Contesti, proprietà e capability | `using [...]`, `provide`, `with [...]`, `throws(...)`, `pure fn`, `@verify` |
| **3** | Memoria | copia per valore predefinita, `affine` / `linear`, `&T`, `&checked T`, `&unsafe T`, CBGR |
| **2** | Tipi | raffinamento, dipendenti, protocolli, HKT, generici |
| **1** | Espressioni | flusso di controllo, pattern matching, closure, comprehension |
| **0** | Lessicale | letterali, identificatori, operatori, 3 parole chiave riservate di base |

```mermaid
flowchart BT
    L0["Livello 0 — Lessicale<br/><i>letterali · identificatori · 3 parole chiave riservate di base</i>"]
    L1["Livello 1 — Espressioni<br/><i>flusso di controllo · pattern match · closure</i>"]
    L2["Livello 2 — Tipi<br/><i>raffinamento · dipendenti · protocolli · HKT</i>"]
    L3["Livello 3 — Memoria<br/><i>copia per valore · &T · &checked T · &unsafe T · CBGR</i>"]
    L4["Livello 4 — Contesti, proprietà e capability<br/><i>using · provide · with · throws · pure · @verify</i>"]
    L5["Livello 5 — Meta<br/><i>meta fn · quote · macro @ · @cfg</i>"]
    L6["Livello 6 — DSL delle prove<br/><i>theorem · lemma · tactic · calc</i>"]
    L0 --> L1 --> L2 --> L3 --> L4 --> L5 --> L6
```

Puoi scrivere codice Verum produttivo a qualsiasi livello. I Livelli 0–1 ti offrono un linguaggio
di sistema pulito, orientato alle espressioni, con copia per valore predefinita e senza
dover lottare con il borrow checker fin dal primo giorno. Aggiungi il Livello 2 per invarianti più forti,
il Livello 3 per il controllo dei riferimenti a costo zero e le risorse `affine`/`linear`,
e il Livello 4 per l'iniezione esplicita delle dipendenze a runtime (`using [...]`)
e l'attenuazione delle capability (`with [...]`). I Livelli 5–6 sono facoltativi —
paghi solo per ciò che usi.

## Scegliere l'astrazione giusta {#choosing-the-right-abstraction}

| Esigenza | Costrutto | Esempio di sintassi |
|---|---|---|
| Campi di dati con nome (struct) | Tipo record | `type User is { id: Int, name: Text };` |
| Insieme chiuso di alternative (enum / ADT) | Tipo somma | `type State is Idle \| Running(Int);` |
| Wrapper di dominio distinto a costo zero | Newtype | `type UserId is (Int);` |
| Valore vincolato da un predicato | Tipo di raffinamento | `type Port is Int { self >= 1 && self <= 65535 };` |
| Risorsa che non può essere duplicata o scartata silenziosamente | Tipo `affine` / `linear` | `type affine FileHandle is { fd: Int };` |
| Contratto di comportamento polimorfico | Protocollo | `type Hash is protocol { fn hash(&self) -> Int; };` |
| Iniezione delle dipendenze a runtime (sostituibile, con scope) | Contesto + `using` / `provide` | `fn load() using [Database, Logger]` |
| Attenuazione di metodi/autorità a tempo di compilazione | Restrizione di capability | `conn: Connection with [Read]` |

:::info{title="Contesti vs proprietà computazionali (nessun effetto algebrico)"}
Verum separa intenzionalmente l'**iniezione delle dipendenze a runtime** dal
**tracciamento degli effetti collaterali a tempo di compilazione**, e **non** utilizza
effetti algebrici:

| Meccanismo | Sintassi | Cosa modella | Fase |
|------------|----------|--------------|------|
| **Sistema di contesti** | `context`, `provide`, `using [...]` | Dipendenze a runtime sostituibili (`Database`, `Logger`, `FileSystem`, `Clock`) | Runtime (DI esplicita) |
| **Proprietà computazionali** | Inferite automaticamente (`Pure`, `IO`, `Async`, `Fallible`, `Mutates`, …); verificate da `pure fn` | Effetti collaterali osservati nel corpo di una funzione e nelle funzioni chiamate | Tempo di compilazione (`0 ns`) |

Non confondere mai i due concetti: `using [...]` elenca *quali servizi devono essere
forniti a runtime*, mentre le proprietà computazionali descrivono *quali
operazioni il compilatore deduce che una funzione esegua*.
:::

## Pagine in questa sezione {#pages-in-this-section}

### Struttura lessicale e sintattica {#lexical-syntactic-structure}

- **[Sintassi](/it/docs/language/syntax)** — la forma lessicale e sintattica
  di un programma Verum: parole chiave, letterali, operatori, percorsi, contratti
  ed elementi di primo livello.
- **[Letterali con tag](/it/docs/language/tagged-literals)** — `sql#`,
  `json#`, `rx#` e altri tag con validazione della grammatica a tempo di compilazione.

### Il sistema dei tipi {#the-type-system}

- **[Tipi](/it/docs/language/types)** — grammatica unificata `type ... is`:
  primitivi, record, varianti, tuple, array, slice, funzioni,
  generici e tipi di capability.
- **[Tipi di raffinamento](/it/docs/language/refinement-types)** — sottotipizzazione
  a predicati, verificata tramite SMT a tempo di compilazione.
- **[Tipi dipendenti](/it/docs/language/dependent-types)** — tipi Σ,
  parametri di funzione dipendenti, tipi di cammino cubici e famiglie di tipi
  indicizzate da valori.
- **[Linearità](/it/docs/language/linearity)** — tipi `linear` e `affine`
  per risorse usate esattamente una volta o al più una volta, applicati a
  tempo di compilazione con costo zero a runtime.
- **[Universi](/it/docs/language/universes)** — la gerarchia `Type(n)` / `Prop`,
  irrilevanza delle prove, polimorfismo sugli universi e aritmetica dei
  livelli (`max`).
- **[Polimorfismo di riga](/it/docs/language/row-polymorphism)** — tipi record
  aperti `{ x: Int | r }` e attuali confini dell'implementazione.
- **[Tipi tensore](/it/docs/language/tensor-types)** — tensori CPU
  tipizzati per forma (`tensor<3, 224, 224> Float32`) con verifica della
  forma e del broadcast a tempo di compilazione, insieme al tipo dinamico
  a forma determinata a runtime `Tensor<Float32>` in `core.math.tensor`.
- **[Protocolli](/it/docs/language/protocols)** — le interfacce di Verum:
  metodi, tipi associati, GAT, specializzazione e vincoli negativi.
- **[Generici](/it/docs/language/generics)** — parametri di tipo, vincoli,
  annotazioni di kind, funzioni di rango 2, HKT e polimorfismo sugli universi.
- **[Proprietà dei tipi](/it/docs/language/type-properties)** — metadati dei tipi
  a tempo di compilazione: `T.size`, `T.alignment`, `T.stride`, `T.name`.
- **[Tipi di capability](/it/docs/language/capability-types)** —
  `Database with [Read]`, attenuazione del controllo degli accessi a livello di tipo.

### Organizzazione del codice {#code-organisation}

- **[Funzioni](/it/docs/language/functions)** — definizioni, modificatori
  (`pure`, `meta`, `async`, `cofix`, `unsafe`), proprietà computazionali,
  generatori (`fn*`), `throws(...)`, `using [...]` e clausole contrattuali
  (`requires`, `ensures`, `where ensures`).
- **[Pattern](/it/docs/language/patterns)** — la grammatica completa dei pattern:
  letterali, wildcard, varianti, record, slice, intervalli, test di tipo `is`,
  pattern OR/AND e pattern con guardia.
- **[Pattern attivi](/it/docs/language/active-patterns)** — matcher definiti dall'utente:
  totali `Even()`, parametrizzati `InRange(0, 100)()`,
  parziali `ParseInt()(n)`.
- **[Destrutturazione](/it/docs/language/destructuring)** — pattern a
  sinistra di `let`, assegnamento e parametri; catene `let else` e `if let`.
- **[Comprehension](/it/docs/language/comprehensions)** — comprehension per liste, stream,
  mappe, insiemi e generatori con sintassi unificata delle clausole.
- **[Quantificatori](/it/docs/language/quantifiers)** — espressioni `forall` ed `exists`
  per specifiche e prove.
- **[Copattern e coinduzione](/it/docs/language/copatterns)** — funzioni `cofix`,
  dati infiniti tramite osservazioni e produttività.

### Memoria {#memory}

- **[Modello di memoria](/it/docs/language/memory-model)** — copia per valore
  predefinita, `Heap<T>` / `Shared<T>`, proprietà `affine` / `linear`,
  profondità della copia per valore e architettura dell'allocatore.
- **[Riferimenti](/it/docs/language/references)** — il sistema di riferimenti
  a tre livelli `&T`, `&checked T`, `&unsafe T`.
- **[CBGR](/it/docs/language/cbgr)** — CBGR (riferimenti generazionali basati su
  capability): il meccanismo a runtime dietro il Livello 0.

### Moduli e contesti {#modules-contexts}

- **[Moduli](/it/docs/language/modules)** — `mount`, livelli di visibilità,
  coerenza e cog.
- **[Sistema di contesti](/it/docs/language/context-system)** — iniezione delle
  dipendenze con `context`, `provide`, `layer` e `using [...]`: contesti negativi,
  condizionali, trasformati e con alias; gruppi di contesti.

### Computazione {#computation}

- **[Asincronia e concorrenza](/it/docs/language/async-concurrency)** —
  `async` / `.await`, `select`, `nursery`, `spawn`, `yield`,
  `for await`, combinatori di stream e concorrenza strutturata.
- **[Gestione degli errori](/it/docs/language/error-handling)** — `Result<T, E>`,
  `throws(...)` tipizzato, `try` / `recover` / `finally`, `defer` /
  `errdefer` e `let else`.
- **[Metaprogrammazione](/it/docs/language/meta/overview)** — `meta fn`,
  `quote { ... }`, splice a N stadi, alberi di token e macro definite dall'utente
  tramite prefisso `@`.
- **[DSL delle prove](/it/docs/language/proof-dsl)** — teoremi, lemmi,
  tattiche, prove calcolative e `by auto` / `by smt`.

### Confini {#boundaries}

- **[Attributi](/it/docs/language/attributes)** — `@derive`, `@verify`,
  `@repr`, `@cfg`, `@specialize` e l'intero vocabolario degli attributi.
- **[FFI](/it/docs/language/ffi)** — blocchi `extern "C"` e confini `ffi { ... }`
  con contratti di accesso alla memoria (`memory_effects`), thread safety,
  protocolli di errore e proprietà.

## Collegare le pagine alla grammatica {#relating-pages-to-grammar}

Ogni pagina in questa sezione corrisponde a produzioni nel
[riferimento della grammatica](/it/docs/reference/grammar-ebnf):

| Funzionalità | Pagina | Sezione della grammatica e produzioni |
|--------------|--------|---------------------------------------|
| Livello lessicale | Sintassi, Letterali con tag | §1 (grammatica lessicale) |
| Tipi di base | Tipi | §2.3 (`type_def`), §2.8 (`type_expr`) |
| Predicati di raffinamento | Tipi di raffinamento | §2.3 (`type_refinement`) |
| Tipi Σ, parametri dipendenti, cammini | Tipi dipendenti | §2.3 (`sigma_bindings`), §2.8 (`callable_input`, `path_type_expr`, `dependent_app_type`) |
| Linearità (`linear`, `affine`) | Linearità | §2.3 (`linearity_qualifier`) |
| Gerarchia degli universi | Universi | §2.4.1 (`universe_type`, `universe_level_expr`) |
| Polimorfismo di riga | Polimorfismo di riga | §2.8 (`record_type`) |
| Tipi e letterali tensore | Tipi tensore | §2.8 (`generic_type`), §2.12 (`tensor_literal_expr`) |
| Protocolli | Protocolli | §2.3 (`protocol_def`), §2.5, §2.18 |
| Generici, vincoli | Generici | §2.4, §2.4.1–2.4.8 |
| `T with [Read]` | Tipi di capability | §2.8 (`capability_type`) |
| Funzioni | Funzioni | §2.4 (`function_def`, `throws_clause`, `function_contract_clause`) |
| Grammatica dei pattern | Pattern | §2.14 |
| Pattern attivi | Pattern attivi | §2.14 (`active_pattern`), §2.14.1 (`pattern_def`) |
| `forall` / `exists` | Quantificatori | §2.19.9 |
| Comprehension e stream | Comprehension | §2.11 (`stream_expr`), §2.12 (`comprehension_expr`) |
| Copattern | Copattern | §2.4 (`copattern_body`) |
| Riferimenti a tre livelli | Riferimenti, CBGR | §2.8 (`managed_reference_type`, `checked_reference_type`, `unsafe_reference_type`) |
| Moduli e visibilità | Moduli | §2.1, §2.2 |
| Sistema di contesti | Sistema di contesti | §2.1 (`layer_def`), §2.4 (`context_clause`), §2.6 |
| Async, nursery, select | Asincronia e concorrenza | §2.12.1.1, §2.12.2, §2.12.3 |
| `try` / `recover` / `finally` | Gestione degli errori | §2.12.1, §2.13 |
| `meta fn`, `quote`, splice | Metaprogrammazione | §2.4, §2.12.0.1, §2.16 |
| Teoremi, tattiche, calc | DSL delle prove | §2.19 |
| `@derive`, `@verify`, ecc. | Attributi | §2.1 (`attribute_item`) |
| FFI | FFI | §2.7 (`ffi_declaration`, `extern_block`) |

## Vocabolario essenziale {#core-vocabulary}

| Termine | Significato |
|---------|-------------|
| **Elemento** (*Item*) | Dichiarazione di primo livello: funzione, tipo, `implement`, `const`, `static`, `module`, `context`, `layer`, `ffi`, `pattern`, `theorem`, `axiom`, oppure elemento con attributi. |
| **Raffinamento** (*Refinement*) | Un predicato associato a un tipo (`Int { self >= 0 }`). Ogni valore del tipo deve soddisfarlo; verificato staticamente tramite SMT quando soggetto a verifica. |
| **Protocollo** (*Protocol*) | Un'interfaccia: un insieme di firme di metodi, tipi associati, costanti e assiomi. Implementato con `implement ... for ...`. |
| **Contesto** (*Context*) | Una dipendenza a runtime tipizzata dichiarata tramite `context` e iniettata tramite `provide` / `using [...]`. Esplicita; nessuno stato globale nascosto. |
| **Proprietà computazionale** | Una classificazione degli effetti collaterali inferita a tempo di compilazione (`Pure`, `IO`, `Async`, `Fallible`, `Mutates`, `Divergent`, …) tracciata a costo `0 ns` a runtime. Distinta dal Sistema di contesti. |
| **Capability** | Un permesso a livello di tipo (`Database with [Read, Write]`) che restringe quali metodi sono chiamabili su un valore tramite attenuazione monotona. |
| **Cog** | Un pacchetto — un'unità distribuibile di codice Verum con un manifest `verum.toml`. |
| **Livello** (*Tier*) | Un livello nel modello di riferimento a tre livelli: `&T` (Livello 0), `&checked T` (Livello 1), `&unsafe T` (Livello 2). |
| **CBGR** | Riferimenti generazionali basati su capability — il meccanismo predefinito di sicurezza della memoria di Verum (budget target di controllo `< 15 ns`; eliso a `0 ns` quando l'analisi di escape promuove a `&checked T`). |
| **VBC** | Bytecode Verum — la rappresentazione intermedia unificata del linguaggio, interpretata direttamente o abbassata a codice macchina nativo tramite LLVM. |
| **Stadio** (*Stage*) | Livello di metaprogrammazione: `0` = runtime, `1` = `meta fn`, `N` = `meta(N) fn`. Ogni `quote` ha come destinazione lo stadio `N − 1`. |
| **Assioma di framework** | Un risultato esterno postulato tramite `@framework(identifier, "citation")`. Ogni utilizzo emerge in `verum audit --framework-axioms` — nessun assioma nascosto. |
| **Kernel** | `verum_kernel` — il verificatore di prove fidato in stile LCF. Ogni tattica, backend SMT e passo di elaborazione produce un termine di prova che il kernel ricontrolla. **L'unico verificatore nella base di calcolo fidata di Verum** oltre alla toolchain host e agli assiomi di framework registrati. |
| **TCB** | Base di calcolo fidata (*Trusted Computing Base*) — l'insieme dei componenti i cui bug potrebbero far accettare teoremi falsi: toolchain host + `verum_kernel` + assiomi di framework registrati (enumerabili tramite `verum audit --framework-axioms`). |

## Convenzioni di lettura {#reading-conventions}

- I blocchi `verum` sono illustrativi — alcuni omettono le dichiarazioni circostanti
  o le clausole di contesto per brevità. Gli esempi completi sono contrassegnati con `// complete`.
- I frammenti di grammatica (in EBNF) sono parti del
  [riferimento della grammatica](/it/docs/reference/grammar-ebnf).
- `→` indica la direzione di compilazione o valutazione.
- `⊢` indica un giudizio di controllo dei tipi.
- Le annotazioni di livello `(layer 2)` indicano in quale punto della pila a sette strati
  risiede una funzionalità.

## Tre modi per esplorare la sezione {#three-ways-to-enter-the-section}

- **Lettore orientato ai sistemi**: inizia con
  **[Modello mentale e stele di Rosetta](/it/docs/getting-started/mental-model)**
  → **[Sintassi](/it/docs/language/syntax)** → **[Tipi](/it/docs/language/types)**
  → **[Modello di memoria](/it/docs/language/memory-model)** → **[Riferimenti](/it/docs/language/references)**.
- **Lettore orientato alla teoria dei tipi**: inizia con
  **[Tipi](/it/docs/language/types)** → **[Tipi di raffinamento](/it/docs/language/refinement-types)**
  → **[Tipi dipendenti](/it/docs/language/dependent-types)** → **[DSL delle prove](/it/docs/language/proof-dsl)**.
- **Lettore orientato alla concorrenza**: inizia con
  **[Asincronia e concorrenza](/it/docs/language/async-concurrency)** →
  **[Sistema di contesti](/it/docs/language/context-system)** →
  **[Copattern e coinduzione](/it/docs/language/copatterns)**.

Le pagine si richiamano a vicenda; non esiste un ordine lineare rigido.

## Un programma minimo ben formato per ogni livello {#a-smallest-well-formed-program-per-layer}

### Livelli 0–1 — espressioni e primitive integrate {#layers-0-1-expressions-and-built-ins}

```verum
fn main() {
    print("hello, world");
}
```

`print` è una funzione integrata che non richiede un contesto; le dipendenze
a runtime (`Database`, `Logger`, `Clock`, …) vengono dichiarate esplicitamente
nelle clausole `using [...]` — vedi il Livello 4 qui sotto.

### Aggiungere il Livello 2 — tipi di raffinamento {#add-layer-2-refined-types}

```verum
type NonNegative is Int { self >= 0 };

fn double(n: NonNegative) -> NonNegative { n * 2 }
```

### Aggiungere il Livello 3 — riferimenti {#add-layer-3-references}

```verum
fn sum(xs: &List<Int>) -> Int {
    let mut acc = 0;
    for x in xs { acc += x; }
    acc
}
```

### Aggiungere il Livello 4 — contesti e capability {#add-layer-4-contexts-and-capabilities}

```verum
fn read_config(path: &Path) throws(IoError) -> Config
    using [FileSystem]
{
    let text = FileSystem.read_to_string(path)?;
    Config.parse(&text)
}
```

Qui `using [FileSystem]` dichiara la dipendenza a runtime (sistema di
contesti), `throws(IoError)` dichiara il confine di errore tipizzato, e il
compilatore inferisce separatamente le proprietà computazionali a tempo di compilazione (`IO`,
`Fallible`) con sovraccarico zero a runtime.

### Aggiungere il Livello 5 — meta {#add-layer-5-meta}

```verum
meta fn derive_serialize<T>() -> TokenStream using TypeInfo {
    let type_ident = Token.ident(TypeInfo.simple_name_of<T>());
    let fields = TypeInfo.fields_of<T>();
    quote {
        implement Serialize for $type_ident {
            fn write(&self, out: &mut Writer) {
                $[for f in fields {
                    let fname = Token.ident(f.name.clone());
                    out.write(self.$fname);
                }]
            }
        }
    }
}
```

### Aggiungere il Livello 6 — prove {#add-layer-6-proof}

```verum
theorem double_monotone(a: Int, b: Int)
    requires a <= b
    ensures  2 * a <= 2 * b
{
    proof by omega
}
```

Ogni programma — da `print("hi")` a un sistema formalmente verificato — è
la composizione di un sottoinsieme di questi sette livelli. Imparali
nell'ordine di cui il tuo progetto ha bisogno.

## Pronto? {#ready}

Consulta la mappa rapida della sintassi in
**[Modello mentale e stele di Rosetta](/it/docs/getting-started/mental-model)**,
oppure tuffati direttamente in **[Sintassi](/it/docs/language/syntax)**.
