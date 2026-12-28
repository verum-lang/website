---
sidebar_position: 8
title: "Tipi di dati algebrici"
description: "Documentazione di Verum: tipi di dati algebrici."
locale: "it"
canonicalId: "verification/adt-encoding"
canonicalSha256: "24bfc98ec70b2be0"
slug: "/it/docs/verification/adt-encoding"
---

# Tipi di dati algebrici {#algebraic-data-types}

Lo strato di verifica di Verum codifica i tipi variante dichiarati
(`type T is A | B | C;`) con due famiglie complementari di assiomi
SMT: **disgiunzione a coppie** ed **esaustività**. Insieme
forniscono allo strato SMT informazioni complete sugli abitanti della
sorta variante senza introdurre un tipo di dati ADT dedicato nel
contesto del risolutore — la codifica poggia interamente su costanti
intere non interpretate, mantenendo ogni interrogazione SMT in una
combinazione di teorie che i backend gestiscono bene.

Questa pagina descrive la codifica, le asserzioni che supporta e gli
assiomi che il verificatore emette per vostro conto.

## Avvio rapido {#quick-start}

Definisci un tipo somma (`Shape`) e una funzione pura con match esaustivo
(`shape_weight`) i cui costruttori e le cui proiezioni si traducono in
modo pulito in tipi di dati algebrici SMT:

```verum
type Shape is Circle(Int) | Rect(Int, Int);

pure fn shape_weight(s: &Shape) -> Int {
    match s {
        Shape.Circle(r) => r * r,
        Shape.Rect(w, h) => w * h,
    }
}

fn main() {
    let c = Shape.Circle(5);
    let r = Shape.Rect(4, 6);
    assert_eq(shape_weight(&c), 25);
    assert_eq(shape_weight(&r), 24);
    print(f"adt-encoding ok: c={shape_weight(&c)}, r={shape_weight(&r)}");
}
```

## Il contratto di codifica {#the-encoding-contract}

Per ogni dichiarazione di variante a livello di modulo

```verum
public type Color is Red | Green | Blue;
```

il verificatore emette — prima di controllare qualsiasi teorema nel modulo —
due famiglie di fatti:

### 1. Disgiunzione a coppie {#1-pairwise-disjointness}

Un assioma per ogni coppia distinta di costruttori:

```
Color.Red   != Color.Green
Color.Red   != Color.Blue
Color.Green != Color.Blue
```

*N* costruttori producono *N·(N−1)/2* assiomi. Questi vengono asseriti sul
risolutore in `ProofSearchEngine::try_smt_discharge` insieme ai
`requires` a livello utente e agli invarianti della libreria standard.

### 2. Esaustività {#2-exhaustiveness}

Per ogni parametro di teorema `p: Color`, l'ipotesi

```
p == Color.Red || p == Color.Green || p == Color.Blue
```

viene aggiunta all'insieme delle ipotesi dell'obbligo prima che l'obiettivo sia
inviato al risolutore. Combinata con la disgiunzione a coppie, ciò
significa che il risolutore sa che:

* `p` assume esattamente uno dei valori dei costruttori dichiarati, e
* tali valori sono reciprocamente distinti.

L'esaustività viene emessa per singolo parametro — i parametri
tipizzati con tipi non variante non ricevono nulla di aggiuntivo.

## Cosa è possibile dimostrare {#what-you-can-prove}

La codifica supporta ogni asserzione esprimibile su varianti
nullarie (enum):

### Riflessività e identità {#reflexivity-and-identity}

```verum
theorem ctor_reflex(): Color.Red == Color.Red { proof by auto }
```

### Distinzione {#distinctness}

```verum
theorem red_ne_green(): Color.Red != Color.Green { proof by auto }
```

Utilizza un assioma di disgiunzione.

### Esaustività {#exhaustiveness}

```verum
theorem color_enum(c: Color):
    c == Color.Red || c == Color.Green || c == Color.Blue
{ proof by auto }
```

Utilizza l'ipotesi di esaustività per `c`.

### Eliminazione dei casi basata sulla negazione {#negation-based-case-elimination}

```verum
theorem non_red_implies(c: Color) requires c != Color.Red:
    c == Color.Green || c == Color.Blue
{ proof by auto }
```

Deriva dall'esaustività unita al `requires`.

### Pattern matching sulle varianti {#pattern-matching-over-variants}

```verum
fn color_to_int(c: Color) -> Int
    ensures result == 1 || result == 2 || result == 3
{
    match c {
        Color.Red => 1,
        Color.Green => 2,
        Color.Blue => 3,
    }
}
```

Il traduttore di `match` abbassa a una catena `ite` utilizzando gli
assiomi di disgiunzione per propagare l'identità del costruttore attraverso
ciascun ramo.

## Ambito e limiti {#scope-and-limits}

**Nell'ambito** (automazione completa):

* Varianti nullarie — `type T is A | B | C;` senza payload.
* Asserzioni di uguaglianza / distinzione a coppie.
* Asserzioni di esaustività sui costruttori dichiarati.
* Espressioni `match` con discriminatori letterali o a riferimento di
  costruttore.
* Combinazioni di quanto sopra — catene `requires`/`ensures`,
  congiunzioni, disgiunzioni, implicazioni.

**Limitazioni attuali** (non gestite dalla codifica per costruttori nullari):

* Varianti con argomenti payload — `Maybe.Some(T)`, `Cons(T, List<T>)`.
  La codifica attuale può affermare `Maybe.None != Maybe.Some` perché i
  riferimenti ai costruttori sono simboli SMT distinti, ma non può
  scomporre un termine `Maybe.Some(v)` e ragionare su `v`.
* Uguaglianza strutturale modulo gli argomenti del costruttore — due
  termini `Cons(1, [2,3])` uguali perché lo sono i loro
  componenti.
* Principi di ricorsione induttiva — `∀c: T. P(c)` ridotto a
  ragionamento caso per caso.

Per queste asserzioni utilizzate la strategia `@verify(certified)` oppure un
corpo `proof by induction` con corpi espliciti per i casi; lo
strato del risolutore sottostante dispone di supporto nativo per i tipi di dati ADT
(attivato tramite il percorso SyGuS con `@verify(synthesize)`). Verum
emette anche veri tipi di dati SMT per `Type::Variant` tramite il traduttore
dei tipi — ogni variante diventa un costruttore con
campi tipizzati per il payload, e tipi variante strutturalmente identici
vengono messi in cache nella stessa sorta.

## Come viene popolato il registro {#how-the-registry-is-populated}

All'inizio di ogni passo di verifica delle prove,
`proof_verification::variants::ProofVariants::collect` esamina le
dichiarazioni `ItemKind::Type` locali e montate pubblicamente con un
corpo `TypeDeclBody::Variant`, quindi `ProofVariants::register_theorems`
popola il `ProofSearchEngine`:

1. Le **varianti nullarie finite locali** (`FiniteVariant::from_declaration`
   con `constructors.len() > 1`) vengono registrate tramite
   `engine.register_local_variant(finite)`, fornendo disgiunzione a coppie
   dei costruttori ed esaustività chiusa su ogni contesto di risolutore
   `try_smt_discharge`.
2. Gli **altri tipi variante** vengono registrati tramite
   `engine.register_variant_type(name, constructors)` e consultati dal
   passo di elaborazione delle ipotesi quando un parametro di teorema è
   tipizzato come variante.

Nessuna codifica fissa per la libreria standard — lo stesso meccanismo si applica
indistintamente ai tipi definiti dall'utente, ai tipi della libreria standard
(`Maybe`, `Result`) e ai tipi di corpus esterni.

## Correttezza {#soundness}

La codifica è conservativa per costruzione:

* Gli assiomi di disgiunzione affermano `T.A != T.B` — ciò è corretto per
  qualsiasi interpretazione che usi valori distinti per costruttori
  sintattici distinti, che è la semantica dichiarata dal
  linguaggio.
* Gli assiomi di esaustività affermano una disgiunzione sui costruttori
  dichiarati — corretta per qualsiasi tipo variante chiuso. Verum non
  ha varianti aperte/estensibili a questo livello.
* Le asserzioni false falliscono:
  `theorem missing_blue(c: Color): c == Color.Red || c == Color.Green { proof by auto }`
  (omettendo `Color.Blue`) segnala correttamente il controesempio `c = Color.Blue`.

I test di regressione sulla correttezza per teoremi falsi verificano che
l'omissione di qualsiasi costruttore dichiarato provochi il rifiuto
dell'obbligo con la variante mancante come controesempio.

## Riferimenti implementativi {#implementation-pointers}

* Modulo `proof_verification::variants` (`crates/verum_compiler/src/phases/proof_verification/variants.rs`):
  * `ProofVariants::collect(module, mounted)` — raccoglie le dichiarazioni di varianti locali e montate.
  * `ProofVariants::register_theorems(engine)` — registra le varianti locali finite e i tipi variante sul motore di ricerca delle prove.
  * `ProofVariants::register_reflection(registry)` — registra i nomi dei tipi variante per la riflessione dei raffinamenti.
* Modulo `proof_search`:
  * `ProofSearchEngine::register_local_variant` — registrazione di disgiunzione ed esaustività per le varianti finite.
  * `ProofSearchEngine::register_variant_type` — registro delle varianti.
  * `try_smt_discharge` — sito di asserzione.
* Modulo `translate`:
  * Il ramo di accesso ai campi disambigua `Type.Variant` (ricevitore
    maiuscolo) dall'accesso ai campi di record, in modo che entrambi i lati di
    `c == Color.Red` denotino lo stesso simbolo SMT.

## Letture ulteriori {#further-reading}

* [Instradamento SMT](smt-routing.md) — come vengono smistati gli adattatori dei risolutori.
* [Riflessione dei raffinamenti](refinement-reflection.md) — svolgimento delle funzioni
  utente a livello di risolutore.
* [Dimostrazioni](proofs.md) — superficie delle tattiche e forme dei corpi di prova.
