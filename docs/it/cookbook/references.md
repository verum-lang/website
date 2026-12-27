---
title: "Quando usare &checked T vs &T vs &unsafe T"
description: Tre livelli di riferimento, una sola decisione.
locale: "it"
canonicalId: "cookbook/references"
canonicalSha256: "2f0e16130080d67c"
slug: "/it/docs/cookbook/references"
---

# Livelli di riferimento — diagramma decisionale {#reference-tiers-a-decision-flowchart}

**In ordine, chiediti:**

### 1. Mi interessa l'1,2–1,7 ns per dereferenziazione? {#1-do-i-care-about-the-1-2-1-7-ns-per-deref}

- **No** → usa `&T`. Scelta predefinita per oltre il 90% del codice.
- **Sì** → continua.

### 2. Il compilatore può dimostrare che il riferimento non sopravvive al suo target? {#2-can-the-compiler-prove-the-reference-never-outlives-its-target}

- **Sì, automaticamente** — l'analisi di escape promuove `&T` a `&checked T`.
  Costo: 0 ns. Non devi fare nulla.
- **Sì, ma voglio garantirlo** — richiedi esplicitamente `&checked T`.
  Se l'analisi di escape non riesce a dimostrare il non-escape, il compilatore
  rifiuta la promozione anziché ripiegare silenziosamente su un controllo a runtime.
- **No, e sono disposto a dimostrarlo personalmente** → `&unsafe T`.

### 3. Altrimenti {#3-otherwise}

`&T`. Con **1,2–1,7 ns** (ben al di sotto dell'obiettivo di 15 ns), il controllo
è invisibile in quasi tutto il codice.

## Avvio rapido {#quick-start}

Usa i riferimenti predefiniti `&T` per le API ordinarie ed espliciti `&checked T`
quando desideri una verifica di escape a tempo di compilazione senza overhead:

```verum
type Rect2D is { width: Float, height: Float };

fn area(r: &Rect2D) -> Float {
    r.width * r.height
}

fn dot3(a: &checked [Float; 3], b: &checked [Float; 3]) -> Float {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}

fn main() {
    let rect = Rect2D { width: 4.0, height: 5.0 };
    assert_eq(area(&rect), 20.0);

    let u = [1.0, 2.0, 3.0];
    let v = [4.0, 5.0, 6.0];
    assert_eq(dot3(&checked u, &checked v), 32.0);
    print(f"references ok: area={area(&rect)}");
}
```

## Confronto tra i tre livelli {#three-tier-comparison}

| Livello | Sintassi | Costo per dereferenziazione | Garanzia di sicurezza | Casi d'uso e scenari tipici |
|---|---|---|---|---|
| **Livello 0** | `&T` / `&mut T` | ~1,2–1,7 ns (obiettivo &lt; 15 ns) | Controllo CBGR a runtime di generazione + epoca | Predefinito per oltre il 90% del codice; riferimenti memorizzati in collezioni, restituiti o che attraversano confini opachi |
| **Livello 1** | `&checked T` / `&checked mut T` | 0 ns | Analisi di escape a tempo di compilazione | Cicli interni critici e kernel numerici in cui si desidera un errore di compilazione se un prestito sfugge accidentalmente |
| **Livello 2** | `&unsafe T` / `&unsafe mut T` | 0 ns | Prova `// SAFETY:` documentata dal chiamante | Confini FFI, allocatori personalizzati in `core.mem` e strutture dati lock-free verificate |

---

## Caso predefinito {#default-case}

```verum
fn area(r: &Rectangle) -> Float {
    r.width * r.height                // dereferenziazione con controllo CBGR
}
```

Nel 95% dei casi questo è ciò che vuoi. L'analisi di escape elimina in genere
il controllo durante la compilazione AOT.

---

## `&checked T` esplicito {#explicit-checked-t}

```verum
fn dot_product(a: &checked [Float; 3], b: &checked [Float; 3]) -> Float {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}
```

Usa `&checked T` quando:

- La funzione si trova su un percorso critico per le prestazioni (confermato dal profiler).
- Vuoi che il compilatore rifiuti codice che richiederebbe controlli a runtime.
- Il chiamante detiene naturalmente un riferimento per tutta la durata della
  chiamata (locale sullo stack, senza memorizzazioni intermedie).

Quando l'analisi di escape non riesce a stabilire che un riferimento `&checked T`
rimanga entro la durata di vita del suo target — ad esempio, se viene salvato in
un campo mutabile, sfugge dallo scope o attraversa un confine opaco — il
compilatore rifiuta la promozione. Mantieni `&T` per quei punti, ristruttura il
codice per evitare che il prestito sfugga, oppure usa `&unsafe T` con
un'argomentazione esplicita di sicurezza. Vedi [strumenti → LSP](/it/docs/tooling/lsp#diagnostics)
per come vengono presentate le diagnostiche del compilatore.

---

## `&unsafe T` {#unsafe-t}

```verum
unsafe fn memcpy_like(dst: &unsafe mut [Byte], src: &unsafe [Byte]) {
    // SAFETY: i chiamanti garantiscono dst.len() >= src.len() e che le
    // regioni non si sovrappongano.
    for i in 0..src.len() {
        unsafe { dst[i] = src[i]; }
    }
}
```

Usa `&unsafe T` quando:

- Scrivi wrapper FFI — i puntatori provengono da codice C.
- Implementi primitive in `core.mem`.
- Hai bisogno di costo zero E il compilatore non può dimostrare la sicurezza E
  sei in grado di spiegare in un commento perché è sicuro.

Ogni utilizzo di `&unsafe T` deve essere giustificato. Convenzione:

```verum
// SAFETY: <l'invariante su cui fai affidamento e come viene garantita>.
let out: &unsafe T = ...;
```

---

## Ispezione della promozione {#promotion-inspection}

```bash
verum analyze --escape
```

```text
  -> Promotion Opportunities:

  -> process (main.vr)
    39 of 42 refs promoted to &checked T (0ns)
    Promotion rate: 92.9%

  ! References Kept at Tier 0 (~1.5ns CBGR):

  ! vec_sum (main.vr)
    44 ref(s) at Tier 0
      - Escapes scope: 12
      - Stored to mutable field: 32

  Summary:
    Functions analyzed: 3
    Total references:   114
    Tier 1 (0ns):       65 (57.0%)
    Tier 0 (~1.5ns):    47
    Tier 2 (unsafe):    2
```

- **Livello 0** = `&T` con controllo CBGR a runtime.
- **Livello 1** = `&checked T` (esplicito o promosso automaticamente).
- **Livello 2** = `&unsafe T`.

Un basso tasso di promozione su una funzione calda significa che il compilatore
ha dovuto mantenere il controllo. Indaga — i motivi comuni segnalati da
`--escape` includono:

- Il riferimento sfugge dallo scope o viene salvato in un campo mutabile.
- Attraversa un confine async/await o di gestione delle eccezioni.
- Viene passato a una funzione esterna o a un confine opaco (closure, oggetti
  protocollo).
- L'allocazione non domina tutti gli utilizzi oppure la confidenza scende sotto
  la soglia di promozione.

---

## Idiomi {#idioms}

### Prestito a breve durata in un ciclo {#short-lived-borrow-in-a-loop}

```verum
for item in &items {       // &item è &Item, promosso
    process(item);
}
```

Quasi sempre un `&checked` a costo zero.

### Riferimento memorizzato → assumine invece la proprietà {#stored-reference-own-it-instead}

```verum
// Viene analizzato, ma `'a` viene scartato — non promette nulla
type Cache<'a> is { data: &'a Map<Key, Value> };

// Esprimi ciò che intendi: il record possiede un handle con conteggio dei riferimenti
type Cache is { data: Shared<Map<Key, Value>> };
```

`Shared<T>` memorizza un handle heap con conteggio dei riferimenti; `&T` porta
un `ThinRef` da 16 byte (puntatore + generazione + epoch/capability) o un
`FatRef` da 32 byte. Per i record a lunga durata, possedere un `Shared<T>`
esprime nettamente il confine di proprietà ed evita di mantenere riferimenti al
Livello 0.

### Metodi concatenati {#chained-methods}

```verum
user.address.city.name       // ogni dereferenziazione `.` costa 1,2–1,7 ns se non promossa
```

L'ottimizzatore in genere accorpa i controlli CBGR adiacenti in un'unica
validazione in testa alla catena.

---

## Vedi anche {#see-also}

- **[Linguaggio → CBGR](/it/docs/language/cbgr)** — come funziona il controllo.
- **[Architettura → Interni di CBGR](/it/docs/architecture/cbgr-internals)**
  — strutture dati, analisi di escape, algoritmo di promozione.
- **[Prestazioni](/it/docs/guides/performance)** — quando anche 1,2–1,7 ns contano.
