---
sidebar_position: 22
title: "Tipi quantitativi (Atkey QTT)"
description: "Documentazione Verum: Tipi quantitativi (Atkey QTT)."
locale: "it"
canonicalId: "verification/quantitative-types"
canonicalSha256: "1d5cce058c71187d"
slug: "/it/docs/verification/quantitative-types"
---

# Tipi quantitativi — Atkey QTT in Verum {#quantitative-types-atkey-qtt-in-verum}

> Ogni binder in Verum può dichiarare una **quantità** `q ∈ {0, 1, ω}`
> che controlla quante volte il suo corpo può utilizzare la variabile
> legata. I tre livelli — *cancellato* (0), *lineare* (1),
> *senza restrizioni* (ω) — forniscono un unico sistema di tipi che
> sussume indici fantasma, tracciamento delle capability, linearità
> degli handle di file e stato ghost a costo zero.


---

## Avvio rapido {#quick-start}

Modella il possesso di risorse a consumo singolo spostando un valore in una funzione consumatrice che restituisce una nuova ricevuta:

```verum
/// Linear-style single-consumption token: consuming `Ticket` yields a receipt once.
type Ticket is { id: Int };
type Receipt is { ticket_id: Int };

fn redeem(ticket: Ticket) -> Receipt {
    Receipt { ticket_id: ticket.id }
}

fn main() {
    let t = Ticket { id: 701 };
    let r = redeem(t);
    assert_eq(r.ticket_id, 701);
    print(f"quantitative token redeemed: receipt #{r.ticket_id}");
}
```

## 1. Le tre quantità {#1-the-three-quantities}

La Quantitative Type Theory di Atkey 2018 / McBride 2016 suddivide i
binder in tre **classi di risorse**:

| Quantità | Sintassi superficiale | Conteggio d'uso | Presenza a runtime | Caso d'uso |
|---|:-:|:-:|:-:|---|
| `Zero` | `@quantity(0)` | esattamente 0 | cancellato | indici fantasma, stato ghost, parametri solo di specifica |
| `One` | `@quantity(1)` | esattamente 1 | presente a runtime | handle di file, mutex, capability, transazioni |
| `Many` | `@quantity(omega)` | qualsiasi (≥0) | presente a runtime | predefinito della programmazione funzionale standard |

Il valore predefinito del kernel di Verum è `Many` — senza
un'annotazione esplicita di quantità un binder è senza restrizioni,
quindi tutto il codice esistente continua a funzionare. La quantità è
*opt-in*; chi non ha bisogno di linearità non paga alcuna tassa
ergonomica.

---

## 2. Forme sintattiche superficiali {#2-surface-forms}

### 2.1 Attributo tipizzato `@quantity(...)` {#2-1-quantity-typed-attribute}

La forma canonica è l'attributo `@quantity(...)`, apposto prima di un
parametro:

```verum
public fn consume_handle(@quantity(1) handle: FileHandle) -> Result<Bytes, IoError>;
public fn fixed_width(@quantity(0) width: Int, value: Int) -> List<Int>;
public fn read_freely(@quantity(omega) x: Int) -> Int;
```

Tre forme superficiali accettate dal parser dell'attributo `@quantity`:

| Forma | Esempio | Lowering |
|---|---|---|
| Letterale intero | `@quantity(0)` / `@quantity(1)` | `Quantity.Zero` / `Quantity.One` |
| Identificatore di percorso | `@quantity(omega)`, `@quantity(linear)`, `@quantity(erased)` | analizzato tramite `Quantity.parse` |
| Letterale stringa | `@quantity("omega")` | analizzato tramite `Quantity.parse` |

Alias riconosciuti da `Quantity.parse`:

| Grafia | Si risolve in |
|---|---|
| `0`, `Zero`, `zero`, `erased` | `Quantity.Zero` |
| `1`, `One`, `one`, `linear` | `Quantity.One` |
| `omega`, `ω`, `Many`, `many`, `unrestricted` | `Quantity.Many` |

Grafie sconosciute (`@quantity(2)`, `@quantity(affine)`,
`@quantity(infinity)`) vengono **rifiutate** da
`QuantityAttr::from_attribute` (restituendo `Maybe.None`) invece di
essere convertite silenziosamente in un'altra quantità.

### 2.2 Percorsi di rifiuto {#2-2-reject-paths}

| Input | Esito |
|---|---|
| `@quantity(2)` | rifiutato — `2` non appartiene a `{0, 1, omega}` |
| `@quantity(affine)` | rifiutato — `affine` è un modificatore a *livello di tipo* (vedi §6), non una quantità di binder in Atkey QTT |
| `@quantity` (senza argomenti) | rifiutato — argomento obbligatorio mancante |
| `@quantity(0, 1)` | rifiutato — è richiesto esattamente un argomento |
| `@inline(0)` | inerte — `from_attribute` restituisce `Maybe.None` perché il nome dell'attributo non è `quantity` |

Ogni percorso di rifiuto sopra riportato è coperto da fixture di test del
parser nella suite di test dedicata alla gestione degli attributi del
compilatore, quindi l'aggiunta di un nuovo alias (o l'accettazione di una
nuova forma) richiede sia una modifica al codice sia un test associato.

---

## 3. Esempi pratici {#3-worked-examples}

### 3.1 Linearità degli handle di file (q=1) {#3-1-file-handle-linearity-q-1}

```verum
public fn consume_file(@quantity(1) f: FileHandle) -> Bytes {
    let bytes = read_all(f);   // f usato esattamente una volta — VALIDO
    bytes
}

// Segnalato dal verificatore d'uso QTT (`ViolationKind::OverUse`):
public fn double_use(@quantity(1) f: FileHandle) -> (Bytes, Bytes) {
    let a = read_all(f.clone());
    let b = read_all(f);          // OverUse — f usato due volte
    (a, b)
}

// Segnalato dal verificatore d'uso QTT (`ViolationKind::UnderUse`):
public fn never_use(@quantity(1) f: FileHandle) -> Int {
    42                            // UnderUse — f mai referenziato
}
```

### 3.2 Larghezza fantasma (q=0) {#3-2-phantom-width-q-0}

```verum
public fn fixed_width<Width: meta Int>(buf: [Byte; Width]) -> Hash {
    // Width è un parametro `meta` a tempo di compilazione (automaticamente Quantity::Zero) —
    // usato nel tipo, cancellato interamente dal codice generato.
    sha256_of(buf)
}

// Segnalato dal verificatore d'uso QTT (`ViolationKind::ErasedUsedAtRuntime`):
public fn leak_width<Width: meta Int>(buf: [Byte; Width]) -> Int {
    Width                          // ErasedUsedAtRuntime — Width ha q=0
                                   // e non può apparire in una posizione
                                   // a livello di valore (computazionale).
}
```

### 3.3 Valore predefinito (q=ω) {#3-3-default-q-ω}

```verum
// Senza restrizioni — equivalente all'assenza totale di annotazione.
public fn add_self(@quantity(omega) x: Int) -> Int { x + x }

// Anche il valore predefinito (senza annotazione) è q=ω. Le funzioni esistenti restano valide:
public fn id<T>(x: T) -> T { x }    // x ha q=ω implicito
```

### 3.4 Quantità miste {#3-4-mixed-quantities}

```verum
public fn protocol_step(
    @quantity(0) state_invariant: Int,        // cancellato
    @quantity(1) capability:      Capability, // lineare
    @quantity(omega) message:     Message,    // senza restrizioni
) -> NewState {
    consume(capability);                       // lineare: usato una volta
    log(message);                              // ω: qualsiasi conteggio
    log(message);                              // (ancora valido)
    next(message)                              // (e di nuovo)
}
```

---

## 4. Applicazione delle regole e comportamento del front-end {#4-enforcement-current-behavior-and-design}

:::warning{title="Registrazione nel front-end e controllo consultivo dell'utilizzo"}

`@quantity` è registrato nella tabella degli attributi noti del parser
(`crates/verum_fast_parser/src/attr_validation.rs`), quindi `@quantity(...)`
non genera un avviso di attributo sconosciuto (`W0400`). I confini di
applicazione sono:

- **La posizione di destinazione non è vincolata in `attr_validation.rs`.**
  Apporre `@quantity(...)` su un elemento che non è un parametro non viene
  rifiutato dalla validazione degli attributi.
- **Gli argomenti non riconosciuti ricadono su `Quantity::Omega`.**
  `QuantityAttr::from_attribute` (`crates/verum_ast/src/attr/typed.rs`)
  restituisce `Maybe::None` per grafie sconosciute o arità errata; quando
  l'inferenza di tipo invoca `extract_quantity_from_attrs`
  (`crates/verum_types/src/infer/helpers.rs`), un parametro privo di un
  `@quantity(...)` valido e analizzato assume per impostazione predefinita
  il valore senza restrizioni (`Quantity::Omega`) senza interrompere la
  compilazione.
- **Le forme numeriche nude non vengono analizzate.** `@0` e `@1`
  falliscono nel parser con
  `error<E013>: invalid attribute: missing attribute name after @`; usa la
  forma con attributo `@quantity(...)`.
- **Il controllo d'uso nel corpo emette avvisi consultivi.** Dopo
  l'inferenza di tipo del corpo della funzione
  (`crates/verum_types/src/infer/modules/function_scope.rs`), il compilatore registra i
  parametri generici `meta` come `Quantity::Zero` e i parametri normali
  da `@quantity(...)`, attraversa gli statement e le espressioni finali
  (`walk_stmt_for_qtt_usage` e `qtt_walker::walk_expr`) e convalida l'uso
  con `verum_types::qtt_usage::check_usage`. Le violazioni (`OverUse`,
  `UnderUse`, `BranchDisagreement`, `ErasedUsedAtRuntime`) vengono emesse
  come avvisi di tracing consultivi anziché come errori di compilazione
  bloccanti.
:::

Internamente, `verum_types::ty::Quantity` rappresenta `Zero`, `One`,
`Omega`, `AtMost(n)` e `Graded(n)` insieme a
`Type::Quantified { inner, quantity }`. Il tracciatore d'uso autonomo
in `crates/verum_types/src/qtt_usage.rs` segue McBride 2016: la
composizione sequenziale somma i conteggi osservati a runtime, la
composizione ramificata (`if` / `match`) prende il massimo nel caso
peggiore tra i rami e `assert_branches_agree` verifica che i binder
lineari (`One`) vengano consumati lo stesso numero di volte in ogni ramo.

---

## 5. Interazione con altre funzionalità del sistema di tipi {#5-interaction-with-other-type-system-features}

### 5.1 Sottotipi di raffinamento {#5-1-refinement-subtypes}

La quantità si compone ortogonalmente con i sottotipi di raffinamento —
la quantità traccia il *conteggio d'uso* mentre il raffinamento traccia
il *predicato sul valore*. Entrambi possono decorare lo stesso binder:

```verum
public fn read_bounded(@quantity(1) buf: List<Byte> { self.len() <= 4096 }) -> Bytes;
```

Il controllo del raffinamento (`K-Refine` in `verum_kernel`) e
l'attraversamento d'uso QTT (`verum_types::qtt_usage`) operano sullo
stesso nodo AST senza interferire tra loro.

### 5.2 Raffinamento della capability lineare {#5-2-refinement-of-the-linear-capability}

Una capability `q=1` dotata di raffinamento restringe ulteriormente il
punto d'uso:

```verum
public fn debit_account(
    @quantity(1) tx: Transaction { self.state == TxState.Open },
    amount: Int,
) -> Transaction { self.state == TxState.Closed };
```

La disciplina lineare garantisce che la transazione venga consumata
*esattamente una volta* (nessuna doppia spesa); il raffinamento
garantisce che lo stato sia `TxState.Open` all'ingresso e
`TxState.Closed` all'uscita. La combinazione di Verum offre ciò che
F\* / Liquid Haskell fanno ciascuno separatamente.

### 5.3 Sicurezza della memoria CBGR {#5-3-cbgr-memory-safety}

I tipi quantitativi integrano CBGR (riferimenti generazionali basati su
capability) a un livello diverso: CBGR impone la sicurezza *temporale*
della memoria (nessun use-after-free); la quantità impone la disciplina
delle *risorse* (uso esattamente singolo). Una funzione può ricevere sia
un riferimento CBGR sia un valore lineare:

```verum
public fn write_through(
    @quantity(1) handle: FileHandle,
    buf: &checked [Byte],
) -> Result<(), IoError>;
```

### 5.4 Sistema di contesti {#5-4-context-system}

La quantità è **indipendente** dal sistema di contesti `using [...]`.
Un binder lineare può provenire da una chiamata a una funzione vincolata
da contesto:

```verum
public fn dispense(@quantity(1) cap: SerialCap) -> Bytes
    using [Logger]
{
    log("dispensing");
    consume(cap)
}
```

Il grafo dei contesti a runtime è completamente separato dal grafo di
linearità dei binder.

---

## 6. Differenza rispetto ai modificatori a livello di tipo `affine` / `linear` {#6-difference-from-affine-linear-type-level-modifiers}

Verum possiede *due* superfici legate alla linearità, facili da confondere:

| Superficie | Livello | Granularità | Cosa traccia |
|---|---|---|---|
| `type affine Foo is { ... };` (o `type linear`) | dichiarazione di tipo | per tipo | i valori di tipo `Foo` sono consumabili al più una volta / esattamente una volta |
| `fn f(@quantity(1) x: T)` | per binder | per parametro | questo specifico binding di `x` è esattamente-una-volta |

Il modificatore a livello di tipo (`type affine Foo` o `type linear Foo`)
vincola il *contratto di distruzione del tipo* — ogni valore di un tipo
affine porta con sé la stessa regola «al più una volta» per tutta la
propria durata di vita.

La quantità a livello di binder (`@quantity(N)` descritta in questa
pagina) vincola *questo specifico punto d'uso* — parametri diversi della
stessa funzione possono avere quantità diverse anche se i loro tipi sono
identici.

Le due superfici sono **ortogonali** — una funzione può accettare un
argomento di tipo affine con `q=ω` (la funzione usa liberamente il
valore; è il *chiamante* a dover soddisfare la regola dell'«al più una
volta» globalmente) oppure un tipo non affine con `q=1` (questa specifica
occorrenza in questa funzione è lineare; altri siti di chiamata per
valori di quel tipo non sono vincolati).

---

## 7. Flusso di lavoro da CLI {#7-cli-workflow}

```bash
verum check                          # analizza @quantity(...) ed esegue il controllo d'uso QTT post-inferenza
verum verify                         # esegue la verifica formale su contratti e raffinamenti nel progetto
verum verify src/main.vr             # verifica un singolo file .vr
verum audit --epsilon                # @enact (Actic) è indipendente dalla quantità
```

`verum audit --kernel-rules` elenca le 38 regole d'inferenza implementate
da `verum_kernel`; il controllo dell'utilizzo quantitativo risiede in
`verum_types::qtt_usage` come passo del type-checker anziché come regola
di inferenza separata nel kernel.

---

## 8. Letture consigliate {#8-reading-list}

- Atkey, R. 2018. *Syntax and Semantics of Quantitative Type Theory.*
  LICS 2018. — il calcolo QTT seguito dalla sintassi superficiale di Verum.
- McBride, C. 2016. *I Got Plenty o' Nuttin'.* — la trattazione operativa
  di `q ∈ {0, 1, ω}` e delle regole di binding nei pattern usate per
  l'applicazione della linearità a livello di corpo.
- Atkey & Krishnaswami 2015. *Combining Linearity and Dependency.*
  — interazione con i tipi dipendenti.
- Mai, Y. 2017. *On Strict Linearity.* — la disciplina di linearità
  (q=1 stretto, senza rilassamento ad affine) adottata per impostazione
  predefinita da Verum.

---

## 9. Approfondimenti su Verum {#9-further-verum-reading}

- [Kernel fidato](trusted-kernel.md) — il livello degli invarianti del
  kernel che si integra con il controllo della quantità a livello di
  corpo.
- [Riflessione dei raffinamenti](refinement-reflection.md) — i sottotipi
  di raffinamento si combinano ortogonalmente con la quantità.
- [CBGR](../language/cbgr.md) — sicurezza della memoria a runtime;
  completa la quantità a un livello differente.
