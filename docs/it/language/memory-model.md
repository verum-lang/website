---
sidebar_position: 10
title: Modello di memoria
description: "Il modello di memoria di Verum: valori copiati per valore per impostazione predefinita, proprietà affine e lineare su base opt-in, riferimenti CBGR a tre livelli, semantica della copia dei valori e architettura dell'allocatore."
locale: "it"
canonicalId: "language/memory-model"
canonicalSha256: "477ec651d0bff1f7"
slug: "/it/docs/language/memory-model"
---

# Modello di memoria {#memory-model}

Il modello di memoria di Verum è progettato attorno a una sola domanda: **come ottenere
una sicurezza di memoria garantita senza acrobazie con i lifetime fin dal primo giorno?**

## Il modello mentale del primo giorno {#the-day-1-mental-model}

Tre regole coprono quasi ogni programma Verum che scriverai:

1. **I valori ordinari vengono copiati per valore.** Numeri, record (`Point`),
   `List<T>` e `Text` non hanno restrizioni — assegnare `let b = a` o passare `a` a una
   funzione preserva `a` con uno spazio di archiviazione di proprietà indipendente. Non
   devi combattere con un borrow checker per scrivere codice di tutti i giorni.
2. **L'heap e la proprietà monouso sono espliciti e opt-in.** Usa `Heap<T>` per
   un'allocazione univoca su heap, `Shared<T>` per la proprietà condivisa con conteggio
   atomico dei riferimenti e `type affine` / `type linear` quando una risorsa
   (descrittore di file, socket, transazione) non deve essere duplicata né scartata
   silenziosamente.
3. **I riferimenti esistono su tre livelli.** L'impostazione predefinita è `&T`
   (Livello 0, verificato tramite generazione CBGR, budget obiettivo `< 15 ns`, nessuna
   annotazione di lifetime richiesta). L'analisi di escape promuove automaticamente i
   riferimenti che non effettuano escape a `&checked T` (Livello 1, `0 ns`). Riserva
   `&unsafe T` (Livello 2, `0 ns`) alle prove di sicurezza manuali dentro codice `unsafe`.

```verum
type Point is { x: Float, y: Float };          // senza restrizioni: copia per valore
type affine FileHandle is { fd: Int };         // opt-in: risorsa solo-spostamento

fn distance_sq(p: &Point) -> Float {           // prestito Livello 0 (&T) — promosso se non fa escape
    p.x * p.x + p.y * p.y
}

fn main() {
    let mut a = Point { x: 3.0, y: 4.0 };
    let b = a;                                 // copia per valore: a e b sono indipendenti
    a.x = 0.0;
    assert_eq(b.x, 3.0);                       // b non è influenzato

    let d = distance_sq(&b);                   // prestito senza copia
    assert_eq(d, 25.0);

    let boxed: Heap<Point> = Heap.new(b);      // proprietario univoco su heap
    let shared: Shared<Point> = Shared.new(a); // proprietario con refcount atomico
    let shared2 = shared.clone();              // condivide la stessa allocazione
    assert_eq(boxed.y, 4.0);
    assert_eq(shared2.y, 4.0);
}
```

Per le regole VBC/LLVM di livello più basso dietro questi tre pilastri, consulta
**[Dettagli interni CBGR](/it/docs/architecture/cbgr-internals)** e il
**[Contratto di copia dei valori](/it/docs/architecture/intrinsic-and-abi-contracts#value-copy-contract)**.

## Proprietà e valori {#ownership-and-values}

Copiare un valore, prenderlo in prestito e trasferire una risorsa seguono contratti
distinti. `Heap<T>` dichiara la proprietà univoca di un'allocazione; `Shared<T>`
fornisce più handle proprietari verso la stessa allocazione. Un riferimento prende in
prestito l'accesso e non diventa un proprietario quando viene copiato.

### Profondità di copia {#copy-depth}

Il **[Contratto di copia dei valori](/it/docs/architecture/intrinsic-and-abi-contracts#value-copy-contract)**
segue la proprietà dichiarata. Una copia tipizzata supportata duplica i componenti di
proprietà preservando il prestito e la condivisione espliciti:

| Valore copiato | Contratto di profondità di copia |
|----------------|----------------------------------|
| Scalare o testo immutabile | Preserva il valore. |
| Record, variante o tupla | Archiviazione indipendente, con i campi di proprietà copiati secondo le rispettive dichiarazioni. |
| Array fisso | Elementi indipendenti, ciascuno copiato secondo il tipo dichiarato. |
| Archiviazione di collezione supportata (`List<T>`, `Map<K, V>`, `Deque<T>`) | Archiviazione sottostante indipendente con copie degli elementi di proprietà inizializzati. |
| Riferimento (`&T`, `&mut T`, …) | Un altro riferimento allo stesso referente; copiarlo non estende la durata di vita del referente. |
| `Shared<T>` | Un altro handle proprietario alla stessa allocazione, con incremento del conteggio dei riferimenti forti. |

Ad esempio, un record copiato possiede il proprio record annidato in modo
indipendente:

```verum
type Leaf is { value: Int };
type Branch is { leaf: Leaf };

fn main() {
    let mut original = Branch { leaf: Leaf { value: 73 } };
    let copied = original;
    original.leaf.value = 0;
    assert_eq(copied.leaf.value, 73);
}
```

Un campo di proprietà dichiarato come `P.Output` ricava le proprie regole di copia e
pulizia dall'implementazione selezionata per `P`. Se `Output` è un record, i suoi
campi ottengono un'archiviazione indipendente quando il valore che lo racchiude viene
copiato. Se `Output` è affine, anche il valore che lo racchiude richiede un
trasferimento. Informazioni mancanti o ambigue sui tipi associati impediscono al runtime
di autorizzare una copia.

Un campo riferimento o un handle condiviso mantiene il proprio confine di condivisione
esplicito. Copiare un grafo di oggetti arbitrario non produce quindi un'istantanea
profondamente isolata. Il runtime rifiuta i cicli attraverso l'archiviazione di
proprietà e impone limiti di lavoro e allocazione. Non attraversa puntatori grezzi
arbitrari né accetta silenziosamente dichiarazioni di proprietà mancanti.

Le risorse monouso seguono la
**[disciplina affine o lineare](/it/docs/language/linearity)** del tipo. Queste regole
non autorizzano a duplicare una risorsa esclusiva né a creare un secondo obbligo di
distruzione. I confini sorgente supportati e i limiti attuali sono descritti
[più avanti](#move-vs-copy).

## Riferimenti: i tre livelli {#references-the-three-tiers}

### `&T` — gestito (Livello 0, predefinito) {#t-managed-tier-0-default}

```verum
fn process(x: &User) { ... }
```

- **Cos'è**: un riferimento verificato da CBGR.
- **Dimensione**: 16 byte (`ThinRef<T>`) per tipi con dimensione nota; 32 byte
  (`FatRef<T>`) per tipi senza dimensione nota (slice, `dyn`) e prestiti interni.
- **Costo obiettivo**: una validazione di generazione/epoca per dereferenziazione, con
  un budget di progetto `< 15 ns` (eliso a `0 ns` ogniqualvolta l'analisi di escape lo
  promuove al Livello 1).
- **Sicurezza**: use-after-free e double-free vengono rilevati a runtime.

Questa è l'impostazione predefinita. Usa prima `&T` e lascia che il compilatore
promuova automaticamente i riferimenti che non effettuano escape.

### `&checked T` — verificato dal compilatore, costo zero (Livello 1) {#checked-t-compiler-verified-zero-cost-tier-1}

```verum
fn process(x: &checked User) { ... }
```

- **Cos'è**: un riferimento per cui il compilatore ha dimostrato staticamente che non
  può diventare pendente (dangling).
- **Dimensione**: 8 byte (ampiezza del puntatore).
- **Costo a runtime**: `0 ns`.
- **Come ottenerlo**: l'analisi di escape promuove automaticamente `&T` a `&checked T`
  ovunque riesca a dimostrare la sicurezza. Puoi anche scrivere esplicitamente
  `&checked T` quando vuoi che il compilatore imponga quella dimostrazione o rifiuti
  il codice.

### `&unsafe T` — non verificato, costo zero (Livello 2) {#unsafe-t-unchecked-zero-cost-tier-2}

```verum
fn process(x: &unsafe User) { ... }
```

- **Cos'è**: un riferimento non verificato supportato da una prova di sicurezza
  manuale.
- **Dimensione**: 8 byte.
- **Costo a runtime**: `0 ns`.
- **Sicurezza**: garantita dal programmatore — la dereferenziazione richiede un
  blocco `unsafe`.

Usato per FFI, allocatori e cicli interni in cui l'invariante vale per ragioni al di
fuori dell'analisi di escape.

### Scegliere un livello {#choosing-a-tier}

```text
sicurezza predefinita:  usa &T
critico per velocità:   usa &T, lascia che l'analisi di escape promuova a &checked T (o scrivi &checked T per fissarlo)
FFI / prove manuali:    usa &unsafe T dentro unsafe, con un commento // SAFETY:
```

Vedi **[Riferimenti](/it/docs/language/references)** e
**[Dettagli interni CBGR](/it/docs/architecture/cbgr-internals)** per le regole
complete di coercizione tra livelli, gli opcode VBC e i dettagli dell'analisi di
escape.

## Mutabilità {#mutability}

I riferimenti sono immutabili per impostazione predefinita. Varianti mutabili:

```verum
&mut T            // riferimento gestito mutabile (Livello 0)
&checked mut T    // riferimento verificato mutabile (Livello 1)
&unsafe mut T     // riferimento non verificato mutabile (Livello 2)
```

**Regole di aliasing**:

- Più riferimenti `&T` possono coesistere — le letture sono liberamente condivisibili.
- Un riferimento `&mut T` è esclusivo — finché esiste, non può esistere alcun altro
  riferimento allo stesso valore.

Questi sono requisiti di aliasing. Un controllo di generazione stabilisce la vitalità
per l'accesso che convalida; non stabilisce da solo un accesso esclusivo né una
corretta pulizia delle risorse. Vedi
**[Riferimenti → Durata della risorsa](/it/docs/language/references#resource-lifetime)**
per le limitazioni attuali sulla durata.

## Puntatori grezzi {#raw-pointers}

```verum
*const T        // puntatore grezzo immutabile
*mut T          // puntatore grezzo mutabile
*volatile T     // lettura volatile (MMIO)
*volatile mut T // scrittura volatile (MMIO)
```

I puntatori grezzi sono puri indirizzi — nessun metadato di dimensione, nessun
lifetime, nessun controllo di generazione. Interoperano con il C tramite `extern "C"`
e i blocchi `ffi`; la dereferenziazione richiede `unsafe`.

Un puntatore a un elemento restituito da un helper mantiene la propria posizione in
un array di record. Per un record multicampo `Reading`, leggere o scrivere un campo
tramite `*mut Reading` raggiunge quel campo dell'elemento selezionato, e
`*const Reading` consente la lettura dei campi.

Sulle build native macOS, `ptr_write` generico può lasciare un record multicampo
parzialmente inizializzato quando la sua destinazione proviene da `base.offset(i)`.
Le assegnazioni ai singoli campi sull'elemento allocato inizializzano il record in
modo affidabile su entrambi i livelli di esecuzione.

## Allocazione su heap {#heap-allocation}

```verum
let leaf: Tree = Tree.Leaf(42);
let boxed: Heap<Tree> = Heap.new(leaf);
let shared: Shared<Config> = Shared.new(load_config());
let cloned = shared.clone();   // incrementa il refcount atomico
```

- **`Heap<T>`** — allocazione su heap univoca e di proprietà.
- **`Shared<T>`** — allocazione condivisa con conteggio atomico dei riferimenti e
  tracciamento CBGR.

Sia `Heap<T>` sia `Shared<T>` funzionano sia nell'interprete VBC sia nell'esecuzione
AOT nativa.

## Drop e distruttori {#drops-and-destructors}

Il protocollo `Drop` definisce la pulizia per un valore di proprietà:

```verum
implement Drop for File {
    fn drop(&mut self) {
        unsafe { close(self.fd); }
    }
}
```

Una corretta proprietà delle risorse determina quale scope o chiamata consumatrice è
responsabile della pulizia. Copiare un valore o passare un argomento per valore non
stabilisce di per sé un nuovo proprietario con un distruttore indipendente. Il
compilatore di bytecode supporta ritorni affini espliciti da una variabile locale
diretta dimostrata e da costruttori aggregati freschi supportati. Un trasferimento di
proprietà verso un argomento di funzione o metodo non dimostra la proprietà del suo
risultato: restituire quel risultato, anche all'interno di un altro costruttore, viene
rifiutato finché il produttore del risultato portatore della risorsa non viene
stabilito. Un risultato senza restrizioni può comunque essere restituito mentre il
chiamante ripulisce le proprie variabili locali rimanenti. Anche la pulizia differita
o che effettua escape limita questi percorsi di ritorno. La distruzione nativa
generale degli oggetti di proprietà rimane soggetta alle
**[limitazioni sulla durata delle risorse](/it/docs/language/references#resource-lifetime)**.

## Spostamento vs copia {#move-vs-copy}

Per gli ordinari valori copiabili, una copia supportata da un luogo nominato lascia la
sorgente disponibile: `let b = a` dà a `b` il proprio valore esterno. Un temporaneo
fresco viene trasferito direttamente senza una copia aggiuntiva. Questa distinzione è
separata dal protocollo `Copy` e dal trasferimento delle risorse `affine` o `linear`;
l'assenza di `Copy` non significa che ogni assegnazione o argomento sposti
automaticamente la proprietà.

L'assegnazione attraverso un riferimento mutabile sostituisce il valore nello slot
del chiamante. In `*slot = next`, la sostituzione diventa visibile prima che venga
eseguito il distruttore del vecchio proprietario, e il nuovo proprietario viene
distrutto al termine della propria durata. Questo vale anche quando un'altra funzione
inoltra il riferimento. Sovrascrivere un valore `linear` vivo perderebbe il suo
obbligo pendente, perciò il checker rifiuta tale assegnazione, anche attraverso un
campo.

Un `.clone()` esplicito segue il contratto di clone del tipo selezionato. Per un
record ordinario senza alcun metodo `clone` dichiarato, il checker ispeziona i tipi
dei suoi campi prima di consentire alla VM di copiare il record esterno. Un
riferimento esclusivo, una risorsa affine o un record annidato con archiviazione
scrivibile impedisce questo clone implicito. Per dotare un valore annidato di un
proprietario indipendente, definisci un metodo `clone` che costruisca il valore
esterno e copi i suoi campi di proprietà. Un metodo dichiarato con ricevitore mutabile
richiede l'accesso esclusivo. La clonazione campo per campo preserva comunque i confini
espliciti di condivisione: clonare `Shared<T>` mantiene la stessa cella, e copiare un
riferimento mantiene lo stesso referente. Vedi
**[Derive → Clone](/it/docs/language/meta/derives#clone)** per le regole separate del
generatore derive.

Le chiamate sincrone nel sorgente con dichiarazioni di parametri complete stabiliscono
un proprietario al confine dell'argomento. I luoghi copiabili mantengono il proprietario
del chiamante tramite una copia di valore dichiarata; i valori affini trasferiscono la
proprietà e i temporanei freschi passano direttamente. Sia i parametri di valore
immutabili sia quelli mutabili vengono ripuliti al ritorno. Un parametro restituito
mantiene il proprio obbligo, mentre un campo o elemento restituito viene copiato prima
che il parametro che lo racchiude venga ripulito. I riferimenti e gli indirizzi grezzi
non trasferiscono la proprietà del proprio referente.

L'interprete copia funzioni e closure vuote, incluse quelle memorizzate in record e
varianti, solo dopo aver verificato l'effettivo produttore, la firma semantica e la
ricevuta di ambiente vivo; un tipo di funzione da solo è insufficiente. Anche le copie
locali native e le chiamate richiedono l'esatto produttore con ambiente vuoto;
sovrascritture di registri, join del flusso di controllo e operazioni intermedie che
invalidano queste informazioni non possono riutilizzarle. I corpi delle closure
dichiarano esplicitamente il proprio ambiente e i parametri utente, indipendentemente
dai loro nomi generati.

**Limiti di implementazione:** alcuni argomenti di collezioni intercettati a runtime e
percorsi di inizializzazione ripetuta usano ancora produttori di copia più vecchi. La
copia di un oggetto chiamabile all'interno di un aggregato nativo resta non supportata
perché il suo payload non conserva ancora la necessaria evidenza del produttore. Gli
ambienti di oggetti chiamabili catturati privi di un ciclo di vita di proprietà
dimostrato vengono rifiutati durante la copia e la pulizia dei parametri di proprietà.
La pulizia nativa degli oggetti chiamabili richiede tuttora una ricevuta di proprietà
dell'ambiente. Convenzioni di chiamata di archivio incompatibili vengono rifiutate
prima che il corpo selezionato venga eseguito; una dichiarazione da sola non certifica
la pulizia. Questi confini non qualificano tutte le API delle collezioni, i cicli di
vita delle closure né la distruzione nativa.

Inoltre, la pulizia dei parametri non dimostra le durate dei riferimenti. Il checker
può accettare un riferimento a un parametro passato per valore memorizzato nello stato
di proprietà del chiamante; ciò non estende la durata del parametro. Un'API che
promette isolamento tramite snapshot deve dichiarare come vengono trattati i
riferimenti, gli handle condivisi e i componenti annidati mutabili; né un `.clone()`
generico né una copia esterna riuscita stabiliscono tale promessa.

Per la specifica completa di abbassamento tra VBC e LLVM, consulta il
**[Contratto di copia dei valori](/it/docs/architecture/intrinsic-and-abi-contracts#value-copy-contract)**
e il
**[Contratto dei riferimenti restituiti](/it/docs/architecture/intrinsic-and-abi-contracts#returned-reference-contract)**.

## Riepilogo {#summary}

| Concetto | Sintassi | Costo di proprietà / runtime |
|----------|----------|------------------------------|
| Valore ordinario | `let b = a;` | Copia per valore (archiviazione di proprietà indipendente) |
| Tipo affine / lineare | `type affine T`, `type linear T` | Solo spostamento / consumo obbligatorio a tempo di compilazione (`0 ns`) |
| Riferimento gestito (Livello 0) | `&T`, `&mut T` | Obiettivo controllo CBGR `< 15 ns` (`0 ns` se promosso) |
| Riferimento verificato (Livello 1) | `&checked T`, `&checked mut T` | `0 ns` (sicurezza dimostrata dal compilatore) |
| Riferimento non verificato (Livello 2) | `&unsafe T`, `&unsafe mut T` | `0 ns` (prova manuale in `unsafe`) |
| Puntatore grezzo | `*const T`, `*mut T` | `0 ns`, richiede `unsafe` |
| Allocazione univoca su heap | `Heap<T>` | 1 allocazione su heap + intestazione CBGR |
| Handle condiviso su heap | `Shared<T>` | 1 allocazione su heap + refcount atomico |

## Dettagli interni dell'allocazione {#allocation-internals}

Il progetto dell'allocatore nativo utilizza un **allocatore ispirato a mimalloc** con
tre scale gerarchiche per `Heap<T>`, `Shared<T>` e l'archiviazione sottostante delle
collezioni. L'allocazione AOT generata segue l'**[architettura senza libc](/it/docs/architecture/no-libc-architecture)**
(syscall dirette del sistema operativo su Linux/FreeBSD, `libSystem` su macOS,
`kernel32`/`ntdll` su Windows). L'interprete host può usare le librerie dell'host
preservando la stessa semantica di valori e durate. La struttura seguente descrive il
modello di allocazione piuttosto che un'ABI di rappresentazione stabile.

### Gerarchia a tre livelli {#three-tier-hierarchy}

```text
Heap (thread-local)  →  Segment (32 MiB)  →  Page (64 KiB / 512 KiB)
```

- **Heap** — per thread, memorizzato in uno slot di contesto TLS. Possiede 73 code di
  pagine più un array ad accesso diretto per allocazioni ≤ 1 KiB. Nessun lock sul
  percorso rapido.
- **Segment** — un blocco da 32 MiB supportato da una singola `mmap` (Linux) /
  `mach_vm_allocate` (macOS) / `VirtualAlloc` (Windows). Tiene traccia di quali delle
  sue 512 porzioni da 64 KiB sono impegnate e quali sono programmate per lo spurgo.
- **Page** — una sola classe di dimensione per pagina. Tre liste libere: locale al
  thread (`free`), locale differita (`local_free`) e cross-thread (`xthread_free`,
  atomica).

### 73 classi di dimensione (4 sub-bin per ottava) {#73-size-classes-12-5-spacing}

| Intervallo       | Classi | Spaziatura |
|------------------|--------|------------|
| 8 – 64 B         | 8      | bin esatti da 8 byte |
| 80 – 1 024 B     | 16     | logaritmica, 4 bin per ottava |
| 1 280 B – 64 KiB | 24     | logaritmica, 4 bin per ottava |
| 80 KiB – 4 MiB   | 24     | logaritmica, 4 bin per ottava |
| 5 MiB            | 1      | bin regolare massimo (`5 242 880` B) |
| > 5 MiB          | —      | bin `huge` — segmento dedicato |

Classi di allocazione:

| Classe | Dimensione | Dimensione pagina |
|--------|------------|-------------------|
| small  | ≤ 8 KiB    | 64 KiB |
| medium | ≤ 64 KiB   | 512 KiB |
| large  | ≤ 5 MiB    | dedicata |
| huge   | > 5 MiB    | segmento dedicato |

### Percorso rapido (~7 istruzioni) {#fast-path-7-instructions}

Per una piccola allocazione la sequenza è: caricare `CURRENT_HEAP` da TLS, indicizzare
l'array ad accesso diretto per dimensione in word, estrarre la testa della lista libera
locale al thread e incrementare `used`. Nessuna operazione atomica, nessun lock,
nessuna syscall.

### Liberazioni cross-thread {#cross-thread-frees}

Liberare un blocco il cui thread proprietario non è quello corrente inserisce il blocco
in `page.xthread_free` con una singola CAS. Il thread proprietario svuota tale lista
in modo pigro alla successiva allocazione da quella pagina. Ciò mantiene simmetrici i
percorsi di liberazione senza far rimbalzare una linea di cache a ogni liberazione.

### Abbandono del segmento {#segment-abandonment}

Quando un thread termina, i suoi segmenti vengono **abbandonati** anziché liberati
immediatamente — il loro `thread_id` viene impostato a 0. Un altro thread che
dealloca un blocco in un segmento abbandonato può rivendicarne la proprietà tramite CAS
e recuperare le pagine vive del segmento nel proprio heap.

### Spurgo pigro {#lazy-purging}

Quando una pagina si svuota, le sue porzioni vengono aggiunte a una `purge_mask` con
un timestamp. Un passaggio di spurgo emette `madvise(MADV_FREE)` (Linux), `MADV_FREE`
(macOS) o `VirtualFree(MEM_DECOMMIT)` (Windows) una volta trascorsa la finestra di
tolleranza di 10 ms, mantenendo residente la memoria del working set durante picchi
transitori di allocazione.

### Integrazione CBGR {#cbgr-integration}

L'allocazione restituisce una tripla `(ptr, generation, epoch)`:

- **`ptr`** identifica lo slot,
- **`generation`** è la generazione base della pagina più il contatore di generazione
  del blocco,
- **`epoch`** è l'epoca memorizzata all'inizializzazione della pagina (un'allocazione
  `huge` dedicata utilizza la generazione e l'epoca nell'intestazione del proprio
  segmento).

Un `ThinRef<T>` memorizza `(ptr, generation, epoch_caps)` in 16 byte (`FatRef<T>` è di
32 byte per riferimenti senza dimensione nota e riferimenti interni). Alla
dereferenziazione, il percorso di validazione carica atomicamente la word combinata di
`generation` ed `epoch` dell'intestazione di allocazione e genera una trap se una
delle due è avanzata. Liberare un blocco incrementa la generazione del relativo slot,
quindi qualsiasi riferimento residuo rileva la mancata corrispondenza alla
dereferenziazione successiva.

### Obiettivi di prestazioni {#performance-targets}

| Operazione                      | Budget obiettivo |
|---------------------------------|------------------|
| Piccola allocazione, percorso caldo | `< 20 ns` |
| Piccola allocazione, percorso freddo (nuova pagina) | `< 100 ns` |
| Grande allocazione              | `< 5 µs` |
| Liberazione thread-local        | `< 15 ns` |
| Liberazione cross-thread        | `< 50 ns` |
| Validazione deref CBGR          | `< 15 ns` (`0 ns` se promosso a `&checked T`) |
| Sovraccarico di memoria         | `< 5 %` |

Scalabilità: i percorsi rapidi thread-local procedono senza contesa fino a ~32 core;
oltre tale soglia, prevale il recupero dei segmenti abbandonati.

## Vedi anche {#see-also}

- **[Modello mentale e Stele di Rosetta](/it/docs/getting-started/mental-model)** — valori copiati per valore predefiniti e riferimenti a tre livelli in sintesi.
- **[Riferimenti](/it/docs/language/references)** e **[CBGR](/it/docs/language/cbgr)** — guide per l'utente sui riferimenti e su CBGR.
- **[Linearità](/it/docs/language/linearity)** — tipi di risorse substructural `affine` e `linear`.
- **[Dettagli interni CBGR](/it/docs/architecture/cbgr-internals)** — intestazioni, bit di capability, passaggi di analisi di escape e opcode VBC.
- **[Contratti intrinseci, di copia dei valori e ABI](/it/docs/architecture/intrinsic-and-abi-contracts#value-copy-contract)** — contratti VBC/LLVM di copia dei valori e dei riferimenti restituiti.
- **[Livelli di runtime → costi di memoria](/it/docs/architecture/runtime-tiers#memory-costs-across-tiers)** — contabilizzazione dei costi dell'allocatore tra i livelli di runtime.
