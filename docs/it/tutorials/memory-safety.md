---
sidebar_position: 10
title: Sicurezza della memoria (CBGR)
description: Costruire una lista doppiamente concatenata in tre modi per comprendere i riferimenti di Livello 0, Livello 1 e Livello 2.
locale: "it"
canonicalId: "tutorials/memory-safety"
canonicalSha256: "01831f109dd367d0"
slug: "/it/docs/tutorials/memory-safety"
---

# Tutorial: Sicurezza della memoria con CBGR {#tutorial-memory-safety-with-cbgr}

CBGR — Riferimenti Generazionali Basati su Capability (Capability-Based Generational References) — è il
sistema di sicurezza della memoria di Verum. Anziché un singolo modello di ownership (come Rust) o un
garbage collector (come Go), CBGR offre **tre livelli di riferimento**
con diversi compromessi tra costo e sicurezza.

Questo tutorial percorre un piccolo progetto: **una lista doppiamente concatenata
(DLL)** implementata in tre modi, uno per livello. Alla fine vedrai
quando ciascun livello è appropriato e come il compilatore promuove automaticamente
da un livello all'altro.

**Tempo: 45 minuti.**

**Prerequisiti:** [Hello, World](/it/docs/getting-started/hello-world),
familiarità di base con `&T`.

## I livelli di riferimento in breve {#the-reference-tiers-at-a-glance}

| Livello | Sintassi        | Costo a runtime                           | Invariante garantito da          |
|---------|-----------------|-------------------------------------------|----------------------------------|
| 0       | `&T`            | obiettivo di progetto < 15 ns             | Contatore di generazione CBGR    |
| 1       | `&checked T`    | 0 ns                                      | Analisi di escape del compilatore|
| 2       | `&unsafe T`     | 0 ns                                      | Tu, con `// SAFETY: …`           |

Vedi [language/references](/it/docs/language/references) per il
riferimento normativo.

## Passo 1 — Configurare il progetto {#step-1-set-up-the-project}

```bash
$ verum new dll --profile systems
$ cd dll
```

Crea `src/lib.vr`:

```verum
public type Node<T> is {
    public value: T,
    public next:  Maybe<Int>,
    public prev:  Maybe<Int>,
};

public type DllT0<T> is {       // livello 0 — semplice &T ovunque
    public(cog) nodes: List<Node<T>>,
    public(cog) head:  Maybe<Int>,
    public(cog) tail:  Maybe<Int>,
};
```

Una lista doppiamente concatenata ha *due* collegamenti per nodo (in avanti e all'indietro) — un
esempio classico in cui i grafi di puntatori a singolo proprietario diventano scomodi. Memorizzare i
nodi in una `List<Node<T>>` di supporto con collegamenti tramite indice mantiene l'ownership singola
e non ambigua mentre ogni attraversamento produce normali riferimenti di Livello 0 `&Node<T>` e
`&T`.

## Passo 2 — Livello 0: la DLL gestita {#step-2-tier-0-the-managed-dll}

Implementa il tipo predefinito `DllT0` in `src/t0.vr`:

```verum
// src/t0.vr
mount cog.lib.*;

implement<T> DllT0<T> {
    public fn new() -> Self {
        Self { nodes: List.new(), head: Maybe.None, tail: Maybe.None }
    }

    public fn len(&self) -> Int {
        self.nodes.len()
    }

    public fn push_front(&mut self, value: T) {
        let idx = self.nodes.len();
        self.nodes.push(Node {
            value,
            next: self.head,
            prev: Maybe.None,
        });

        match self.head {
            Maybe.Some(old_head) => {
                self.nodes[old_head].prev = Maybe.Some(idx);
            }
            Maybe.None => {
                self.tail = Maybe.Some(idx);
            }
        }
        self.head = Maybe.Some(idx);
    }

    public fn iter(&self) -> implement Iterator<Item = &T> {
        gen{
            &node.value for node in self.node_iter()
        }
    }

    fn* node_iter(&self) -> &Node<T> {
        let mut current = self.head;
        while let Maybe.Some(idx) = current {
            let node = &self.nodes[idx];
            yield node;
            current = node.next;
        }
    }
}
```

Collega i moduli in `src/main.vr` affinché il progetto compili e venga eseguito:

```verum
// src/main.vr
mount cog.lib.DllT0;
mount cog.t0.*;

fn sum(list: &DllT0<Int>) -> Int {
    let mut total = 0;
    for v in list.iter() {
        total += *v;
    }
    total
}

fn main() {
    let mut list: DllT0<Int> = DllT0.new();
    list.push_front(10);
    list.push_front(20);
    list.push_front(30);
    print(f"len = {list.len()}, sum = {sum(&list)}");
}
```

Esegui:

```bash
$ verum run
len = 3, sum = 60
```

Ogni `&self` e ogni `&Node<T>` in `node_iter` è un **riferimento di Livello 0** —
protetto da un controllo di generazione ed epoca CBGR (con un obiettivo di progetto
< 15 ns). Per l'attraversamento di una DLL, questo ti protegge da use-after-free
e invalidazione evitando al contempo annotazioni manuali di lifetime.

### Verificare il codice generato {#check-the-generated-code}

```bash
$ verum analyze --escape
  -> Promotion Opportunities:
  -> push_front (main.vr)
    1 of 2 refs promoted to &checked T (0ns)
    Promotion rate: 50.0%
  -> sum (main.vr)
    1 of 3 refs promoted to &checked T (0ns)
    Promotion rate: 33.3%

  ! References Kept at Tier 0 (~1.5ns CBGR):
  ! sum (main.vr)
    2 ref(s) at Tier 0
      - Escapes scope: 2
```

Ogni riferimento di cui l'analisi può dimostrare la località viene **promosso al Livello 1**
gratuitamente; quelli mantenuti al Livello 0 riportano il motivo per cui non è stato possibile
promuoverli — qui, sfuggono allo scope. Il report è per funzione e viene eseguito
su un progetto, non su un singolo file.

## Passo 3 — Livello 1: `&checked` esplicito {#step-3-tier-1-explicit-checked}

A volte vuoi dichiarare esplicitamente il Livello 1, per rendere visibile
l'analisi di escape:

```verum
// src/t1.vr
mount cog.lib.DllT0;
mount cog.t0.*;

public fn sum_t1(list: &checked DllT0<Int>) -> Int {
    let mut total = 0;
    for v in list.iter() {
        total += *v;
    }
    total
}
```

`&checked DllT0<Int>` richiede che l'analisi di escape del compilatore dimostri che il
riferimento non può sfuggire al proprio scope. Se l'analisi di escape non riesce a dimostrare
la località, la compilazione fallisce con una diagnostica; esegui `verum analyze --escape`
per ispezionare perché un riferimento è rimasto al Livello 0.

## Passo 4 — Livello 2: `&unsafe` e puntatori grezzi per il percorso C-ABI {#step-4-tier-2-unsafe-and-raw-pointers-for-the-c-abi-path}

Per un layout DLL che compili in una struttura compatibile con la C-ABI, scendi ai
puntatori grezzi (`*mut T`) e ai riferimenti di Livello 2 `&unsafe`:

```verum
// src/t2.vr
mount core.base.protocols.Drop;
mount core.intrinsics.memory.{null_ptr_mut, ptr_is_null, ptr_read, ptr_write};
mount core.mem.{Layout, cbgr_alloc, cbgr_dealloc};

@repr(C)
public type RawNode<T> is {
    value: T,
    next:  *mut RawNode<T>,
    prev:  *mut RawNode<T>,
};

@repr(C)
public type RawDll<T> is {
    head: *mut RawNode<T>,
    tail: *mut RawNode<T>,
    len:  Int,
};

implement<T> RawDll<T> {
    public fn new() -> Self {
        Self {
            head: null_ptr_mut<RawNode<T>>(),
            tail: null_ptr_mut<RawNode<T>>(),
            len: 0,
        }
    }

    public fn len(&self) -> Int {
        self.len
    }

    // SAFETY: chiamata con accesso esclusivo a `self`; nessun puntatore esterno
    //         fa alias su `self.head`; i nodi allocati vengono recuperati in `Drop` tramite `cbgr_dealloc`.
    public unsafe fn push_front(&mut self, value: T) {
        let layout = Layout.new<RawNode<T>>();
        let (raw, _, _) = cbgr_alloc(layout.size(), layout.align()).unwrap();
        let new_node: *mut RawNode<T> = raw as *mut RawNode<T>;
        ptr_write(new_node, RawNode {
            value,
            next: self.head,
            prev: null_ptr_mut<RawNode<T>>(),
        });

        if !ptr_is_null(self.head as *const RawNode<T>) {
            (*self.head).prev = new_node;
        } else {
            self.tail = new_node;
        }
        self.head = new_node;
        self.len += 1;
    }
}

implement<T> Drop for RawDll<T> {
    fn drop(&mut self) {
        let mut cur = self.head;
        while !ptr_is_null(cur as *const RawNode<T>) {
            // SAFETY: ogni nodo nella lista è stato allocato da `cbgr_alloc` e
            //         inizializzato con `ptr_write`; `RawDll` possiede ogni nodo
            //         in modo esclusivo, quindi leggerlo esegue il distruttore di `T` prima
            //         di liberare il blocco di supporto con `cbgr_dealloc`.
            unsafe {
                let node = ptr_read(cur as *const RawNode<T>);
                let next = node.next;
                let _ = cbgr_dealloc(cur as &unsafe Byte);
                cur = next;
            }
        }
        self.head = null_ptr_mut<RawNode<T>>();
        self.tail = null_ptr_mut<RawNode<T>>();
        self.len = 0;
    }
}
```

I riferimenti di Livello 2 `&unsafe T` / `&unsafe mut T` e i puntatori grezzi `*const T` / `*mut T`
non comportano alcun controllo CBGR a runtime. Ogni dereferenziamento richiede un blocco
`unsafe` o una `unsafe fn`, e sei tenuto a documentare l'invariante di sicurezza con
commenti `// SAFETY:`.

Usa il Livello 2 quando:

- Ti serve un layout di memoria specifico (`@repr(C)`) per FFI.
- Stai implementando una struttura dati a basso livello (es. una coda lock-free)
  in cui il controllo CBGR è proprio ciò che stai *cercando di sostituire*.
- Sei tu il responsabile della dimostrazione di sicurezza e sai formularla esplicitamente.

## Passo 5 — Quando il compilatore promuove automaticamente {#step-5-when-the-compiler-promotes-automatically}

Il passo CBGR di Verum esegue l'analisi di escape su ogni `&T`. Se il
riferimento non può sfuggire allo scope della funzione che lo racchiude, viene
promosso silenziosamente al Livello 1:

```verum
fn in_scope() -> Int {
    let x = 42;
    let r: &Int = &x;        // automaticamente livello 1
    *r
}                            // r non può sfuggire — 0 ns
```

rispetto a:

```verum
fn escapes() -> Shared<Int> {
    let x = 42;
    Shared.new(x)            // fuga — ma tramite spostamento, non prestito
}
```

oppure:

```verum
fn escapes_via_ref(out: &mut &Int) {
    let x = 42;
    *out = &x;               // RIFIUTATO — &x sfugge, x viene rilasciato
}                            // il compilatore lo intercetta
```

Il compilatore stampa i motivi di promozione o rifiuto tramite
`verum analyze --escape`.

## Passo 6 — Compilazione e benchmark {#step-6-build-and-benchmark}

Collega tutti e tre i livelli in `src/main.vr` insieme a un test unitario e
un benchmark in modo che `verum run`, `verum test` e `verum bench`
esercitino il Livello 0, il Livello 1 (`sum_t1`) e il Livello 2 (`RawDll`):

```verum
// src/main.vr
mount cog.lib.DllT0;
mount cog.t0.*;
mount cog.t1.sum_t1;
mount cog.t2.RawDll;

fn sum_t0(list: &DllT0<Int>) -> Int {
    let mut total = 0;
    for v in list.iter() { total += *v; }
    total
}

fn main() {
    let mut managed: DllT0<Int> = DllT0.new();
    managed.push_front(10);
    managed.push_front(20);
    managed.push_front(30);

    let mut raw: RawDll<Int> = RawDll.new();
    // SAFETY: `raw` è posseduto esclusivamente da `main`; i nodi vengono rilasciati da `Drop`.
    unsafe { raw.push_front(10); raw.push_front(20); raw.push_front(30); }

    print(f"t0={sum_t0(&managed)}, t1={sum_t1(&checked managed)}, t2_len={raw.len()}");
}

@test
fn all_three_tiers_agree() {
    let mut list: DllT0<Int> = DllT0.new();
    list.push_front(7);
    list.push_front(35);
    assert_eq(sum_t0(&list), 42);
    assert_eq(sum_t1(&checked list), 42);
}

@bench
fn bench_sum_dll() {
    let mut list: DllT0<Int> = DllT0.new();
    for i in 0..1_000 { list.push_front(i); }
    let _ = sum_t0(&list);
}
```

Configura la politica CBGR del progetto in `verum.toml` sotto `[runtime]`,
oppure sovrascrivila da riga di comando con `--refs` / `--cbgr`:

```toml
# verum.toml
[runtime]
cbgr_mode = "mixed"       # managed | checked | mixed | unsafe
```

Confronta le tre modalità sicure con `verum build` e `verum bench`:

```bash
$ verum build --refs managed --release
$ verum build --refs mixed --release
$ verum build --refs checked --release
$ verum bench --cbgr managed
$ verum bench --cbgr mixed
$ verum bench --cbgr checked
```

- `managed` mantiene ogni `&T` al Livello 0 con validazione CBGR a runtime
  (progettata per un tetto di controllo < 15 ns).
- `mixed` (l'impostazione predefinita) promuove automaticamente al Livello 1 (`0 ns`)
  i riferimenti dimostrabilmente non in fuga mantenendo al Livello 0 quelli che sfuggono.
- `checked` richiede che l'analisi di escape dimostri la sicurezza di ogni `&T` a
  tempo di compilazione e rifiuta i riferimenti che non possono essere promossi.

## Cosa hai imparato {#what-you-learned}

- **Livello 0** (`&T`) è il valore predefinito — validazione CBGR di generazione/epoca
  a runtime (obiettivo di progetto < 15 ns), adatto al codice generale senza
  annotazioni manuali di lifetime.
- **Livello 1** (`&checked T`) è ciò in cui il Livello 0 **viene compilato** quando
  l'analisi di escape ha successo. Usa la forma esplicita quando vuoi
  garantire che la firma di una funzione sia a costo zero.
- **Livello 2** (`&unsafe T`) e i puntatori grezzi (`*const T` / `*mut T`) sono
  pensati per FFI e codice a basso livello che gestisce in proprio la dimostrazione di sicurezza.
- Il **passo CBGR** del compilatore promuove dove sicuro e segnala il
  risultato tramite `verum analyze --escape`.
- Il campo del manifest `[runtime].cbgr_mode` e i flag CLI `--refs` / `--cbgr`
  selezionano la politica per ogni build o esecuzione di benchmark.

## Letture di approfondimento {#further-reading}

- **[language/memory-model](/it/docs/language/memory-model)** — la storia
  dell'ownership.
- **[language/references](/it/docs/language/references)** — la grammatica
  completa e la semantica dei riferimenti.
- **[language/cbgr](/it/docs/language/cbgr)** — il meccanismo CBGR.
- **[architecture/cbgr-internals](/it/docs/architecture/cbgr-internals)** —
  layout `ThinRef` / `FatRef`, semantica del contatore di generazione.
- **[cookbook/references](/it/docs/cookbook/references)** — ricette pratiche
  orientate ai compiti sui riferimenti.
- **[cookbook/arenas](/it/docs/cookbook/arenas)** — bump arena di byte con
  crescita a chunk fissati e azzeramento di generazione O(1), un'alternativa
  all'allocazione su heap per singolo nodo.
- **[cookbook/shared-ownership](/it/docs/cookbook/shared-ownership)** —
  `Shared<T>`, `Weak<T>`.
