---
sidebar_position: 4
title: Kernel fidato
description: "Documentazione di Verum: Kernel fidato."
locale: "it"
canonicalId: "verification/trusted-kernel"
canonicalSha256: "cbc89a65ee4ff435"
slug: "/it/docs/verification/trusted-kernel"
---

# Il kernel fidato {#the-trusted-kernel}

Verum dispone di un piccolo verificatore di termini di prova e di
un'infrastruttura di verifica più ampia nello stesso crate. Questa pagina
descrive il calcolo minimale dei certificati e i meccanismi di audit che lo
affiancano. Un certificato accettato stabilisce il giudizio formale
verificato da quel punto di ingresso, subordinatamente alla sua
implementazione e al suo ambiente di esecuzione.

| Superficie | Ruolo |
|---|---|
| `proof_checker` | Verifica diretta di certificati chiusi con tipi dipendenti e induzione ordinaria |
| `proof_checker_nbe` | Algoritmo alternativo di conversione e verifica per lo stesso frammento |
| `kernel_v0` e `KernelRuleId` | Descrizioni di bootstrap, manifest delle regole e requisiti metateorici dichiarati |

Il [confine architetturale](../architecture/trusted-kernel.md) distingue
questi componenti dal più ampio calcolo `CoreTerm` e dalle attestazioni SMT.
Il [profilo per sistemi di conoscenza](./knowledge-systems.md) descrive
l'ammissione riproducibile e l'utilizzo in Noesis.

---

## Avvio rapido {#quick-start}

Esegui un lemma limitato sul punto medio e la corrispondente funzione eseguibile attraverso la pipeline degli obblighi di prova:

```verum
/// Minimal checked lemma exercising the kernel-verifiable proof obligation pipeline.
lemma midpoint_in_bounds(lo: Int, hi: Int)
    requires lo >= 0 && lo <= hi && hi <= 1_000_000
    ensures lo + (hi - lo) / 2 >= lo && lo + (hi - lo) / 2 <= hi
{
    proof by auto
}

fn midpoint(lo: Int, hi: Int) -> Int
    requires lo >= 0 && lo <= hi && hi <= 1_000_000
    ensures result >= lo && result <= hi
{
    lo + (hi - lo) / 2
}

fn main() {
    let m = midpoint(10, 30);
    assert_eq(m, 20);
    print(f"trusted-kernel midpoint(10, 30) = {m}");
}
```

## 1. Perché LCF e perché così piccolo {#1-why-lcf-and-why-so-small}

Il percorso basato sui termini di prova segue il principio del piccolo
verificatore fidato, centrale anche nei sistemi in stile LCF e nei moderni
assistenti alla dimostrazione. La costruzione della prova può essere
complessa; l'accettazione è determinata da regole di verifica esplicite.

1. Un calcolo fissato specifica i termini, i giudizi e le regole di conversione.
2. Tattiche o altri produttori propongono termini in quel calcolo.
3. Il verificatore convalida ciascun termine rispetto al suo intero tipo dichiarato.

L'argomento condizionale è preciso: se queste regole di verifica sono
corrette e la loro implementazione ed esecuzione le preservano, un termine
accettato stabilisce il proprio giudizio formale sotto le assunzioni
dichiarate. Questo argomento non certifica una traduzione dal sorgente né
sostituisce un testimone di un solver con una derivazione nativa. I percorsi
più ampi basati su SMT e sul registro presentano dipendenze di fiducia
aggiuntive, descritte nel [riferimento sui confini del kernel](../architecture/trusted-kernel.md).

Il verificatore minimale supporta deliberatamente un linguaggio più
ristretto rispetto al compilatore complessivo. Ciò rende il suo contratto
più facile da ispezionare, ma non stabilisce un vantaggio in termini di
dimensione o correttezza rispetto ad altri assistenti alla dimostrazione.
I termini di raffinamento, cubici, modali e gli assiomi SMT non diventano
ammissibili per il solo fatto che le loro implementazioni condividono il
crate `verum_kernel`.

---

## 2. Strato A — `kernel_v0` (bootstrap lato Verum, 10 regole) {#2-layer-a-kernelv0-verum-side-bootstrap-10-rules}

`kernel_v0` è lo specchio in **linguaggio Verum** del verificatore della
base fidata. Risiede in `core/verify/kernel_v0/` e include:

- Un manifest canonico di 10 regole (un file `.vr` per regola sotto
  `rules/`).
- Lemmi di correttezza sotto `lemmas/` (un file per lemma strutturale
  derivato: `beta.vr`, `eta.vr`, `sub.vr`, `subst.vr`, `cartesian.vr`).
- Forme di giudizio per singola regola in `judgment.vr` (al livello
  principale insieme a `context.vr` e `core_term.vr`).

Le dieci regole:

| File | Regola | Funzione |
|------|--------|----------|
| `rules/k_var.vr` | `K-Var` | Ricerca di variabile `Γ, x:A ⊢ x : A` |
| `rules/k_univ.vr` | `K-Univ` | Formazione di universo `Γ ⊢ Universe(n) : Universe(n+1)` |
| `rules/k_pi_form.vr` | `K-Pi-Form` | Formazione di tipo Π `Γ ⊢ A : U`, `Γ, x:A ⊢ B : U` ⊢ `Π x:A.B : U` |
| `rules/k_lam_intro.vr` | `K-Lam-Intro` | Introduzione dell'astrazione λ |
| `rules/k_app_elim.vr` | `K-App-Elim` | Eliminazione tramite applicazione |
| `rules/k_sub.vr` | `K-Sub` | Cumulatività degli universi |
| `rules/k_beta.vr` | `K-Beta` | β-conversione `(λx:A. b) a ↝ b[x ↦ a]` |
| `rules/k_eta.vr` | `K-Eta` | η-equivalenza `λx. f x ≡ f` |
| `rules/k_pos.vr` | `K-Pos` | Positività stretta (Berardi 1998) |
| `rules/k_fwax.vr` | `K-FwAx` | Ammissione di assioma di framework |

Il modello sorgente espone termini grezzi del linguaggio oggetto tramite
`core_term`. Il modulo `judgment` possiede i payload privati di
`Derivation`. Le funzioni di regola controllano i contesti e i tipi delle
loro premesse prima di costruire un risultato. Usare `extend_context` con
una derivazione il cui termine è un tipo. La ricerca di variabile effettua
il lifting del tipo memorizzato del binder nel contesto corrente.
L'introduzione di universo restituisce `None` quando il livello di universo
successivo supera `Int.MAX`. L'applicazione sostituisce l'argomento al
binder nel codominio e rifiuta un indice non rappresentabile. La conversione
riesegue passi di testimone diretti rispetto al tipo portato dalla
derivazione originale.

`term_of` e `type_of` restituiscono valori opzionali. Un testimone di
positività descrive una dichiarazione di costruttore e non possiede né un
termine né un tipo. Un assioma forward ha un tipo dichiarato e richiede
un'autorizzazione sigillata legata al contesto. La libreria sorgente non
espone alcun emittente pubblico per tali autorizzazioni. Il verificatore di
prove nativo e l'audit del manifest forniscono un'evidenza distinta dal
type-checking di questi moduli sorgente.

Il gate di audit `verum audit --kernel-v0-roster` percorre il manifest e
conferma che ogni regola abbia il proprio file `.vr` corrispondente. La
deriva tra il manifest e il filesystem comporta il fallimento della build.

`kernel_v0` è scritto intenzionalmente in sorgente Verum, non nel linguaggio
di implementazione dell'host. Il manifest redatto sotto
`core/verify/kernel_v0/` è consumato da `KernelV0Kernel` — lo slot wrapper
basato su manifest nel [gate differenziale dei kernel](./two-kernel-architecture.md).
Lo slot ancora il controllo strutturale dei tipi, la conformità dell'audit
del manifest, l'impronta di meta-correttezza e il dispatch strict-intrinsic
per regola; revisioni future potranno inoltre compilare il manifest Verum
stesso in un verificatore self-hosted.

---

## 3. Strato B — `proof_checker` (la base fidata) {#3-layer-b-proofchecker-the-trusted-base}

La base fidata risiede nel modulo `proof_checker` e implementa un Calcolo
delle Costruzioni esteso: funzioni dipendenti (Π), coppie dipendenti (Σ) e
tipi identità intensionali (Id), tipi induttivi del primo ordine e
definizioni locali trasparenti, con espressioni di livello polimorfe sugli
universi.

Le regole di verifica sono:

| # | Regola | Segnatura (informale) |
|---|--------|-----------------------|
| 1 | T-Var | `Γ, x:A ⊢ x : A` |
| 2 | T-Univ | `Γ ⊢ Universe(l) : Universe(succ l)` |
| 3 | T-Pi-Form | `Γ ⊢ A : U_i`, `Γ, x:A ⊢ B : U_j` ⟹ `Γ ⊢ Π x:A.B : U_max(i,j)` |
| 4 | T-Lam-Intro | `Γ, x:A ⊢ t : B` ⟹ `Γ ⊢ λx:A.t : Π x:A.B` |
| 5 | T-App-Elim | `Γ ⊢ f : Π x:A.B`, `Γ ⊢ a : A` ⟹ `Γ ⊢ f a : B[x ↦ a]` |
| 6 | T-Sigma-Form | `Γ ⊢ A : U_i`, `Γ, x:A ⊢ B : U_j` ⟹ `Γ ⊢ Σ x:A.B : U_max(i,j)` |
| 7 | T-Pair-Intro | `Γ ⊢ a : A`, `Γ ⊢ b : B[x ↦ a]` ⟹ `Γ ⊢ (a, b) : Σ x:A.B` |
| 8 | T-Fst-Elim | `Γ ⊢ p : Σ x:A.B` ⟹ `Γ ⊢ fst p : A` |
| 9 | T-Snd-Elim | `Γ ⊢ p : Σ x:A.B` ⟹ `Γ ⊢ snd p : B[x ↦ fst p]` |
| 10 | T-Id-Form | `Γ ⊢ A : U_i`, `Γ ⊢ a, b : A` ⟹ `Γ ⊢ Id(A, a, b) : U_i` |
| 11 | T-Refl-Intro | `Γ ⊢ a : A` ⟹ `Γ ⊢ refl a : Id(A, a, a)` |
| 12 | T-J-Elim | `Γ ⊢ P : Π_:A. U_i`, `Γ ⊢ h : P a`, `Γ ⊢ p : Id(A, a, b)` ⟹ `Γ ⊢ J(P, h, p) : P b` |
| 13 | T-Conv | `Γ ⊢ t : A`, `A ≡ B` ⟹ `Γ ⊢ t : B` |
| 14 | T-Data | I domini degli indici e i campi dei costruttori sono ben formati; i campi risiedono nell'universo dichiarato; gli indici ricorsivi e del risultato sono verificati rispetto al telescopio degli indici |
| 15 | T-Construct | Il costruttore appartiene alla dichiarazione completa; i suoi argomenti sono verificati rispetto ai campi dipendenti e determinano gli indici del risultato |
| 16 | T-Induct | Il motivo varia su tutti gli indici e sul valore indicizzato; ciascun ramo è verificato rispetto al telescopio generato, incluse le ipotesi ricorsivamente indicizzate |
| 17 | T-Let | Verifica il valore, poi verifica il corpo con quella definizione trasparente nello scope |

L'uguaglianza definizionale (T-Conv) verifica `α + β + η + level-eq + ι`,
dove `ι` è la regola β dell'induzione sui cammini `J(_, h, refl) → h` e la
β-proiezione `fst(a, _) → a` / `snd(_, b) → b`. L'induzione ordinaria si
riduce su un costruttore, inserendo chiamate ricorsive soltanto nei campi
ricorsivi dichiarati. Una definizione locale si espande per sostituzione
capture-safe. La η per le coppie dipendenti identifica `(fst(p), snd(p))`
con `p` al loro tipo comune verificato; non identifica componenti scambiati
o duplicati.

Il linguaggio `Term` comprende queste varianti:

| Variante | Contenuto | Ruolo |
|---|---|---|
| `Var(i)` | indice di de Bruijn `i` | ricerca di variabile legata |
| `Universe(l)` | espressione di livello `l` | un universo; risiede in `Universe(succ l)` |
| `Pi(A, B)` | dominio + codominio | tipo funzione dipendente `Π x:A. B` |
| `Lam(A, b)` | corpo annotato con il tipo | λ-astrazione tipizzata |
| `App(f, x)` | funzione + argomento | applicazione |
| `Sigma(A, B)` | dominio + codominio | tipo coppia dipendente `Σ x:A. B` |
| `Pair(a, b)` | entrambi i componenti | costruttore di coppia `(a, b)` |
| `Fst(p)` | la coppia | prima proiezione |
| `Snd(p)` | la coppia | seconda proiezione |
| `Id { ty, lhs, rhs }` | supporto + estremi | tipo identità `Id(A, a, b)` |
| `Refl(value)` | il valore | prova di riflessività `refl a` |
| `J { motive, base, scrutinee }` | predicato + caso base + cammino | trasporto dell'uguaglianza dipendente dagli estremi |
| `IdElim { motive, base, scrutinee }` | motivo dipendente dal cammino + caso base + cammino | induzione basata sull'identità (`motive(b, scrutinee)`) |
| `Data { name, level, indices, constructors }` | dichiarazione completa e telescopio degli indici | identità del tipo di dato indicizzato |
| `Construct { data, constructor, args }` | dichiarazione + indice del costruttore + campi | applicazione di costruttore posseduto |
| `Induct { scrutinee, motive, cases }` | valore + famiglia del risultato + rami | induzione dipendente ordinaria |
| `Let { value, body }` | valore verificato + corpo che lega l'indice zero | definizione locale trasparente |

L'identità del tipo di dato include la dichiarazione completa, non solo il
suo nome. Un campo di costruttore è `Value(type)`, `Dependent(type)`,
`Recursive` o `RecursiveAt(indices)`. I tipi `Value` usano il contesto
circostante; i tipi `Dependent` vedono inoltre un binder per ciascun campo
precedente, con il campo più recente all'indice zero. `Recursive` denota la
stessa dichiarazione non indicizzata; `RecursiveAt` applica la famiglia
racchiusa agli indici nel contesto dei campi precedenti. Ciascun costruttore
fornisce anche i propri indici di risultato nel contesto di tutti i suoi
campi. I domini degli indici possono dipendere dagli indici precedenti. La
costruzione verifica ciascun argomento e deriva il risultato da tali indici;
non si fida di un indice di risultato semplicemente dichiarato. Tutti i tipi
di campo devono essere ben formati entro l'universo della dichiarazione. I
rami legano ciascun campo nell'ordine di dichiarazione, seguito
immediatamente dalla relativa ipotesi induttiva quando il campo è ricorsivo.
I campi dipendenti successivi fanno riferimento ai valori dei campi, non
alle ipotesi inserite. Questa rappresentazione verifica la positività per
costruzione e non ammette alias di nomi in avanti.

Le definizioni locali trasparenti conservano i rispettivi tipi verificati.
Riutilizzare una definizione controlla la conversione rispetto a quel tipo
prima di esaminarne il corpo; famiglie attese di coppie dipendenti possono
comunque richiedere il controllo dell'introduzione originale. Il
verificatore a sostituzione mantiene condivisi nei rispettivi frame di
binder originali le definizioni acicliche e i loro tipi. La riduzione in
forma normale di testa debole espande una definizione soltanto quando il suo
valore è necessario; la conversione tiene traccia di ogni binder
aggiuntivo del telescopio. Ciò evita di espandere intere librerie di prove
in ogni punto d'uso, preservando al contempo lo scope lessicale e il budget
di riduzione esistente. Il verificatore per normalizzazione cattura solo
gli slot d'ambiente referenziati, preservando i binder locali del
telescopio. L'inferenza delle lambda verifica ciascun dominio in ordine e
normalizza una sola volta la segnatura dipendente finale, evitando
normalizzazioni ripetute a ogni binder circostante.

L'ammissione nativa limita la dimensione dell'input, i nodi logici e la
profondità dei binder separatamente dall'annidamento JSON fisico. Il worker
isolato applica inoltre budget di CPU e wall-clock e una soglia di
terminazione per la memoria. Il superamento di qualsiasi budget di risorse
produce un rifiuto inconclusivo, mai una prova accettata o un controesempio.

### 3.0 Polimorfismo degli universi — Espressioni di livello {#3-0-universe-polymorphism-level-expressions}

Gli universi non costituiscono una scala piatta a 32 bit; il supporto è
un'espressione strutturata `Level` che abilita schemi polimorfi sugli
universi. Un livello assume le forme seguenti:

- **`Concrete(n)`** — un livello chiuso `Type@n` per un qualche naturale `n`.
- **`Var(u)`** — una variabile di livello `Type@u`, usata dagli schemi
  polimorfi.
- **`Succ(l)`** — il successore `l + 1`.
- **`Max(a, b)`** — il massimo `max(a, b)` di due livelli.
- **`Offset(l, n)`** — addizione esatta `l + n`, memorizzata in forma
  compatta anziché allocare un nodo successore per ogni unità.

L'uguaglianza sui livelli utilizza la normalizzazione algebrica dei
successori e dei massimi. Le espressioni chiuse i cui valori rientrano nel
supporto concreto possono ridursi a un livello `Concrete`. Un successore
oltre tale supporto deve conservare la propria struttura simbolica esatta;
saturarlo al livello concreto più grande identificherebbe universi distinti.
Il verificatore diretto e quello NbE condividono questa algebra dei livelli,
pertanto il solo confronto tra i due non può individuare ogni difetto in
essa presente. Anche il verificatore di riferimento indipendente in Lean
decodifica e normalizza espressioni `Offset` compatte. I suoi controlli di
replay coprono shift grandi e annidati, fattorizzazione del prefisso comune,
overflow concreto e limiti di livello alterati. Entrambi i decoder wire
rifiutano campi interi fuori intervallo e oggetti costruttore ambigui. La
rappresentazione compatta evita un lavoro proporzionale allo shift numerico;
l'uguaglianza resta conservativa per espressioni simbolicamente differenti.

L'inferenza sugli universi concreti può comunque rifiutare un successore
che non può essere rappresentato dalla sua API limitata. La normalizzazione
simbolica esatta non stabilisce la completezza per livelli arbitrariamente
grandi né elimina i limiti di risorse. Il decoder accetta livelli numerici
legacy e le forme strutturate supportate. Un consumatore che non implementi
`Offset` deve rifiutare quel costruttore; non deve reinterpretare tale
costruttore come un livello concreto saturato. Le identità del verificatore e
del formato dei certificati appartengono al profilo di verifica.

Uno schema polimorfo `λ(A : Type@u). λ(x : A). x` supera il type-checking
al tipo `Π(A : Type@u). Π(_ : A). A` per ogni variabile di livello `u` — il
kernel non ha mai bisogno di istanziare `u`.

Un `Concrete(MAX)` saturato al massimo non ha successore concreto
rappresentabile, pertanto `Universe(Concrete(MAX))` viene rifiutato con
`UniverseOverflow` anziché ricadere per avvolgimento a
`Universe(Concrete(0))`, preservando la stratificazione rigorosa degli
universi.

Il kernel espone un'API bidirezionale: `infer` sintetizza un tipo per un
termine in un contesto; `check` verifica che un termine abbia un tipo dato.
Insieme implementano l'intera disciplina di type-checking delle diciassette
regole.

### 3.1 Cosa questo strato NON fa {#3-1-what-this-layer-does-not-do}

Una restrizione deliberata dell'ambito. La base fidata NON:

- Esegue il type-checking dei tipi di raffinamento (`Int { p }` richiede SMT
  — gestito dall'infrastruttura più ampia, non dalla base fidata).
- Decide proposizioni arbitrarie o uguaglianze oltre le regole di
  conversione implementate.
- Esegue il type-checking di primitive cubiche (HComp / Transp / Glue) —
  queste si stratificano sopra la base fidata tramite l'insieme di regole
  del kernel più ampio.
- Ispeziona assiomi citati con `@framework` (sono foglie gestite dall'audit
  del grafo di applicazione).
- Supporta tipi di dati mutuamente ricorsivi, né campi ricorsivi annidati o
  a valore di funzione. I tipi di dati del primo ordine e le famiglie
  indicizzate, inclusi i vettori indicizzati per lunghezza, sono supportati
  direttamente. Un assioma `kernel_v0` non estende `proof_checker::Term`.

Il compromesso è intenzionale. Un kernel più ampio ammette direttamente più
programmi; un kernel più ristretto riduce la *superficie che un revisore
deve ispezionare*. Verum bilancia il compromesso includendo Π / Σ / Id e
l'induzione strutturale del primo ordine. Le operazioni cubiche, i
raffinamenti e le segnature di tipi di dati più ricche restano separati da
questo frammento portabile di certificati. Né un manifest di regole né
un'etichetta di audit suppliscono a un'evidenza mancante.

### 3.1a Costruzioni derivate nella base fidata {#3-1a-derived-constructions-in-the-trusted-base}

Poiché Π / Σ / Id sono tutti verificabili dal kernel, le costruzioni
seguenti sono derivabili senza ulteriori aggiunte di regole:

- **Congiunzione** come `Σ x:A. B` (Σ non dipendente)
- **Esistenziale** come `Σ x:A. P x` (Σ dipendente)
- **Simmetria** dell'uguaglianza: `J(λx. Id(A, x, a), refl_a, p)` ha tipo
  `Id(A, b, a)` dato `p : Id(A, a, b)`
- **Transitività** come `J` annidato
- **Trasporto** lungo un cammino: `J(λx. P x, h, p)` trasporta `h : P a`
  a un valore di tipo `P b`
- **Congruenza** di `f`: motivo `λx. Id(B, f(a), f(x))` scaricato tramite
  `J` su `refl_(f(a))`

Queste derivazioni vengono verificate dal kernel una volta che l'utente le
nomina; la base fidata non ha bisogno di riconoscerle sintatticamente.

L'estensionalità delle funzioni è una fondazione separata, selezionata
esplicitamente. Il [profilo `verum-native-funext/1`](/it/docs/tooling/native-proof-replay#function-extensionality)
verifica una prova universale punto per punto prima di costruire
l'uguaglianza di funzioni dipendenti. Il profilo intensionale predefinito e
`Certificate::verify` rifiutano quella regola aggiuntiva. Il relativo termine
di prova rimane opaco; non introduce né reflection dell'uguaglianza né
irrilevanza delle prove.

### 3.2 Il ciclo di vita di `Certificate` a questo strato {#3-2-the-certificate-lifecycle-at-this-layer}

Un `Certificate` è il testimone strutturato consumato dalla base fidata —
una coppia `(term, claimed_type)` in cui `term` è il termine di prova e
`claimed_type` è il tipo che il termine dichiara di abitare.

`verum check-proof file.vproof` invoca `Certificate::verify` su un
certificato JSON chiuso. Il campo `metadata` ha valore diagnostico, non è
una fonte di assiomi aggiuntivi. `verum audit --proof-term-library` esercita
la collezione di certificati inclusa nel repository, compresi i controlli
di rifiuto.

L'elaborazione dai sorgenti è un'interfaccia più ristretta.
`from_theorem_decl` rifiuta parametri generici/di valore e clausole
`requires`; `from_fn_decl` e `from_refined_type` rifiutano le rispettive
forme sorgente. Ciò mantiene disponibili la costruzione esplicita di goal
formali e la verifica dei termini di prova senza dichiarare una traduzione
fedele dell'AST. Si veda il [confine tra sorgente e goal](./knowledge-systems.md#source-to-goal-boundary).

`verum audit --kernel-recheck` segue un percorso diverso: scansiona i
moduli del progetto e invoca la facade più ampia `KernelRecheck` per
verifiche selezionate di raffinamento, universi e coerenza. Non costituisce
un'asserzione che ogni teorema in quei moduli sia stato tradotto in questo
calcolo minimale. Esaminare i file saltati e il verificatore effettivo
nominato in ciascun report.

---

## 4. Strato C — Registro di audit `KernelRuleId` (7 regole) {#4-layer-c-kernelruleid-audit-registry-7-rules}

Il terzo strato *non* è un verificatore — è un **registro di audit** per
l'enumerazione dell'impronta di meta-correttezza. Risiede nel modulo
`zfc_self_recognition`. Sette regole canoniche recano una decomposizione
esplicita in ZFC + cardinali inaccessibili:

| Tag | Scopo |
|---|---|
| `K-Refine` | comprensione stretta in profondità |
| `K-Univ` | consistenza degli universi |
| `K-Pos` | positività stretta (Berardi 1998) |
| `K-Norm` | normalizzazione forte |
| `K-FwAx` | ammissione di assioma di framework (solo Prop) |
| `K-Adj-Unit` | identità di unità α ⊣ ε (Diakrisis 108.T) |
| `K-Adj-Counit` | identità di counit α ⊣ ε |

Il metodo `required_meta_theory()` di ciascuna regola restituisce gli
assiomi ZFC dichiarati (tra i 9 in `ZfcAxiom::full_list()`) più gli
inaccessibili (tra `InaccessibleLevel = { Kappa1, Kappa2 }`) su cui la
regola si fonda:

| Regola | Assiomi ZFC | Inaccessibili | Citazione |
|--------|-------------|---------------|-----------|
| K-Refine | Separation, Replacement, Foundation | — | Stratificazione in profondità sulla comprensione (Yanofsky 2003) |
| K-Univ | Replacement, Pairing, Union, PowerSet | κ_1 + κ_2 | Modello a universi di Grothendieck: κ_1 ⇒ Type_1, κ_2 ⇒ Type_2 (ospite per classificatore ∞-cat) |
| K-Pos | Foundation, Separation | — | Berardi 1998: ricorsione non positiva ⇒ ⊥; la prova di blocco usa ∈-induzione (Foundation) |
| K-Norm | Foundation, Replacement, Separation | κ_1 | Huber 2019 + condizione collaterale K-FwAx; modello SN transfinito vive in U_κ_1 |
| K-FwAx | Pairing, Union, Separation | — | Ammissione solo Prop; Pairing+Union costruiscono l'insieme di assiomi, Separation filtra il tipo del corpo |
| K-Adj-Unit | Replacement, Pairing, Union | κ_1 | unità α ⊣ ε (Diakrisis 108.T); aggiunzione (∞,1)-categoriale modellata in U_κ_1 |
| K-Adj-Counit | Replacement, Pairing, Union | κ_1 | counit α ⊣ ε (Diakrisis 108.T); stessa forma di aggiunzione dell'Unità |

Prendendo l'unione su tutte e sette le regole, il kernel attinge a **6 dei 9
assiomi ZFC** — Pairing, Union, Separation, Replacement, Foundation, PowerSet
— più **2 cardinali fortemente inaccessibili** (κ_1 e κ_2). Extensionality,
Infinity e Choice non sono utilizzati da alcuna regola attuale del kernel.
L'unione delle sette regole è quindi un sottoinsieme proprio della base
canonica «ZFC + 2-inaccessibles», ed è ciò che rende sostenibile il verdetto
di meta-correttezza (si veda [§4.1](#4-1-the-kernel-meta-soundness-predicate)).

### 4.1 Il predicato di meta-correttezza del kernel {#4-1-the-kernel-meta-soundness-predicate}

`zfc_self_recognition` espone un predicato `kernel_meta_soundness_holds()`
che percorre il `required_meta_theory()` di ogni regola del kernel e
conferma che ciascun requisito è **limitato superiormente da** ZFC +
2-inaccessibles (inclusione insiemistica, non uguaglianza). L'intera base
di nove assiomi + due inaccessibili rappresenta il margine a cui il kernel
si impegna; l'impronta effettiva di sei assiomi + due inaccessibili è ciò
che l'accumulatore di audit segnala.

Si tratta di un controllo di policy sulla tabella dei requisiti dichiarata.
Non deriva normalizzazione, consistenza o correttezza semantica da tale
tabella. L'implementazione lo usa come condizione base di audit per lo
stadio `REF^0` della [torre di riflessione](./reflection-tower.md). Lo strato
[MSFS Theorem 9.6 / 8.2 / 5.1](./reflection-tower.md) lo estende agli stadi
superiori.

---

## 5. Lo strato differenziale multi-kernel {#5-the-multi-kernel-differential-layer}

Lo Strato B dispone di un algoritmo alternativo in `proof_checker_nbe` e di
un wrapper basato su manifest in `KernelV0Kernel`. Quest'ultimo invoca prima
`Certificate::verify`, poi verifica le dichiarazioni di bootstrap e le
policy. Pertanto condivide il verdetto sul termine del verificatore diretto
e non è una terza implementazione indipendente della sostituzione o della
conversione. Anche le implementazioni diretta e NbE condividono le
rappresentazioni `Term`, `Level` e degli errori; l'indipendenza è
algoritmica e ha un ambito dichiarato.

Lo strato differenziale è documentato in dettaglio in
[Verifica differenziale dei kernel](./two-kernel-architecture.md). In
sintesi:

- `verum audit --differential-kernel` — esegue la batteria di certificati
  canonici (`verum_kernel::canonical_battery::canonical_battery()`,
  costruita a partire da voci `CanonicalCert::accept` /
  `CanonicalCert::reject`) su tutti e tre i kernel.
- `verum audit --differential-kernel-fuzz` — concatena 1–3 mutazioni per
  iterazione su un elenco di seed di fuzzing (i certificati sul percorso di
  accettazione della batteria canonica + un seed più profondo del
  combinatore K; si veda
  `verum_kernel::differential_fuzz::seed_certificates`), minimizza
  automaticamente ogni disaccordo a un caso di fallimento minimo tramite
  rimozione greedy di 1 elemento ed espone la strumentazione di copertura per
  mutazione, per seed e per lunghezza della catena. Si veda
  [property-fuzz](../architecture/property-fuzz.md).
- `verum audit --differential-lean-checker` — la stessa batteria canonica
  attraverso il kernel Rust e un eseguibile Lean ReferenceChecker; viene
  verificato l'accordo verdetto per verdetto.
- Uno slot *sintetico sempre-accettante* è registrato come perno di
  liveness: il confronto differenziale non è vacuo perché lo slot sintetico
  *deve* risultare in disaccordo con i kernel reali sui certificati
  rifiutati.

L'accordo è un'evidenza di regressione utile sul frammento testato. Non
esclude difetti condivisi né stabilisce la completezza su tutti gli input.

---

## 6. Il pattern del registro dei kernel {#6-the-kernel-registry-pattern}

I tre strati di regole + lo strato differenziale + il futuro kernel
self-hosted di Verum cooperano tramite un **registro dei kernel** (modulo
`kernel_registry`). Il registro espone un trait uniforme `KernelChecker`
(`name()` + `description()` + `verify(cert) -> Result<(), CheckError>`) così
che la pipeline di audit possa interrogare ogni kernel registrato senza
doversi preoccupare di quale sia.

I verdetti per ciascun kernel sono `Result<(), CheckError>` (accettazione =
`Ok`, rifiuto = `Err` con un `CheckError` tipizzato). Il gate differenziale
invoca `KernelRegistry::verify_all(cert)`, che restituisce
`MultiVerdict { outcomes: Vec<KernelOutcome>, agreement: AgreementVerdict }`
dove `AgreementVerdict` ha quattro varianti: `Unanimous` (tutti i kernel
hanno accettato), `UnanimousReject` (tutti i kernel hanno rifiutato),
`Disagreement { accepting, rejecting }` (i kernel si sono divisi) oppure
`Incomplete` (nessuna decisione unanime completa). Un
disaccordo è un segnale d'indagine. Può esporre un bug implementativo, una
mancata corrispondenza di policy o limiti di completamento differenti; il
report deve preservare la motivazione anziché fondere ogni mancata
accettazione nella falsità.

L'aggiunta di un nuovo kernel è quindi additiva — la pipeline di audit non
deve cambiare quando (ad esempio) il kernel self-hosted di Verum diventerà
eseguibile; cambia soltanto la registrazione nel registro.

---

## 7. Lo strato degli assiomi di framework {#7-the-framework-axiom-layer}

Le dichiarazioni di assiomi di framework associano le assunzioni alle fonti.
Il comando `verum audit --framework-axioms` scansiona le dichiarazioni del
progetto e ne segnala l'attribuzione di framework. La sua copertura
corrisponde all'input scansionato; la copertura completa delle dipendenze
transitive deve essere verificata separatamente.

Una citazione può identificare un teorema in un altro corpus, ma non
fornisce di per sé la prova formale di quel teorema né un'interpretazione
nel calcolo di Verum. I consumatori devono conservare sia la citazione sia
il tipo di evidenza. Il linguaggio minimale dei certificati non possiede
alcun costruttore di assiomi di framework; le assunzioni devono essere
esplicite nel suo enunciato formale oppure utilizzare un altro profilo.

---

## 8. Lo strato di attestazione del codegen {#8-the-codegen-attestation-layer}

Una prova su un programma a livello sorgente e una prova che il suo binario
compilato preservi lo stesso comportamento sono obbligazioni distinte.
`codegen_attestation` registra i passaggi del compilatore e i rispettivi
invarianti di simulazione dichiarati. Il suo `DischargeStatus` distingue
tra prova strutturale, attribuzione di framework, un'obbligazione aperta
nominata e nessuna attestazione.

Un riferimento a CompCert o Vellvm non istanzia i loro risultati per
l'implementazione di Verum. Un'affermazione completa di preservazione
richiede la semantica effettiva di sorgente/target, la trasformazione
implementata e un teorema di simulazione verificato che le colleghi. La
policy di audit può accettare uno stato citato; i consumatori dei sistemi
di conoscenza devono mantenerlo distinto da una prova sottoposta a replay
locale.

---

## 9. Riepilogo della delega di fiducia {#9-the-trust-delegation-summary}

Un certificato minimale chiuso viene verificato rispetto al calcolo
implementato, al suo decoder e all'ambiente di esecuzione. Anche il suo
enunciato formale deve corrispondere all'affermazione intesa. Queste sono
le dipendenze di quel particolare percorso; i risultati di classificazione
MSFS e le bibliografie di framework non diventano premesse di prova
aggiuntive per il solo fatto di comparire altrove nel crate.

I percorsi di verifica più ampi mantengono le proprie assunzioni registrate
e le proprie dipendenze di solver/traduzione. Il requisito è la provenienza
esplicita, non un'etichetta universale «verificato» condivisa da tutti i
percorsi. Si veda il [profilo di integrazione Noesis](./knowledge-systems.md)
per il contratto di ricevuta corrispondente.

---

## 10. Riferimenti incrociati {#10-cross-references}

- [Verifica differenziale dei kernel](./two-kernel-architecture.md) — lo
  strato differenziale che esegue lo Strato B rispetto a `proof_checker_nbe`.
- [Torre di riflessione](./reflection-tower.md) — lo strato di
  meta-correttezza fondato su MSFS sopra lo Strato C.
- [Assiomi di framework](./framework-axioms.md) — l'inventario delle
  citazioni.
- [Gate di correttezza](./soundness-gates.md) — la formalizzazione a livello
  di predicato di ogni gate di audit.
- [Protocollo di audit](../architecture-types/audit-protocol.md) — il
  catalogo completo di audit a 52 gate (più i modificatori `--no-coord` e
  `--docker`; 28 implementazioni predefinite del trait `AuditGate`
  registrate in `AuditGateRegistry::with_builtin_gates`).
- [Architettura → kernel fidato](../architecture/trusted-kernel.md) — i
  confini distinti tra calcolo, solver e assunzioni.
- [Architettura → integrazione SMT](../architecture/smt-integration.md) — i
  punti di integrazione per la sostituzione dei backend.
