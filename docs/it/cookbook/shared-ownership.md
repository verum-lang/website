---
title: "Shared<T> e rottura dei cicli con Weak<T>"
description: "Heap multi-proprietario, conteggio dei riferimenti e rottura dei cicli senza leak di memoria."
locale: "it"
canonicalId: "cookbook/shared-ownership"
canonicalSha256: "7f4988af211e5d55"
slug: "/it/docs/cookbook/shared-ownership"
---

# `Shared<T>` + `Weak<T>` {#shared-weak}

`Heap<T>` rappresenta la proprietà esclusiva; `Shared<T>` rappresenta più
proprietari tramite conteggio atomico dei riferimenti. `Weak<T>` rompe i
cicli.

## Avvio rapido {#quick-start}

Muta sul posto uno `Shared<Int>` di proprietà esclusiva tramite `get_mut()`,
quindi clonalo per condividere la proprietà in sola lettura tra più handle e
osserva `strong_count()`:

```verum
fn main() {
    let mut s: Shared<Int> = Shared.new(42);
    assert_eq(s.strong_count(), 1);
    *s.get_mut().unwrap() += 1;
    assert_eq(*s, 43);

    let copy1 = s.clone();
    let copy2 = s.clone();
    assert_eq(s.strong_count(), 3);
    assert_eq(*copy1, 43);
    assert_eq(*copy2, 43);
    print(f"shared ok: count={s.strong_count()}, val={*s}");
}
```

### Quando ricorrere a `Shared` {#when-to-reach-for-shared}

- Più task hanno bisogno degli stessi dati.
- Vuoi che i dati vengano liberati automaticamente quando nessuno vi fa più riferimento.
- Non puoi (o non vuoi) imporre un singolo proprietario.

```verum
let config: Shared<Config> = Shared.new(load_config());
let copy1 = config.clone();        // incrementa il conteggio strong a 2
let copy2 = config.clone();        // 3
config.strong_count();            // -> 3
```

Tutti i cloni puntano allo stesso payload. L'ultimo proprietario strong
esegue il drop del payload. Gli handle weak possono sopravvivergli e
trattengono l'allocazione usata per i conteggi dei riferimenti.

### Accesso esclusivo con `get_mut` {#exclusive-access-with-getmut}

```verum
let mut s: Shared<Int> = Shared.new(42);
*s.get_mut().unwrap() += 1;
```

Usa `borrow()` (o `get()`) per una lettura condivisa. Una scrittura tramite
`get_mut()` richiede un handle mutabile, un solo proprietario strong e zero
handle weak. `is_unique()` controlla soltanto il conteggio strong.

Internamente in `core/base/memory.vr`, `get_mut()` acquisisce uno stato di
lock atomico sulla word del conteggio weak (`WEAK_COUNT_LOCKED`) tramite
compare-and-swap mentre verifica `strong_count == 1`, serializzando rispetto
a chiamate concorrenti a `downgrade()`. Per mutazioni clone-on-write quando
`T: Clone`, usa `make_unique()`; per spostare `T` fuori quando sei l'ultimo
proprietario strong, usa `try_unwrap()`. Per un valore aggiornato in modo
concorrente da più task, condividi invece un contatore atomico o un
contenitore sincronizzato.

### I cicli causano leak senza `Weak` {#cycles-leak-without-weak}

Figli che puntano ai genitori tramite `Shared` creano un ciclo di
riferimenti che l'ARC non riesce a rompere:

```verum
type Node is {
    value: Int,
    parent: Maybe<Shared<Node>>,
    children: List<Shared<Node>>,
};
// Il genitore possiede il figlio; il figlio possiede il genitore. Nessun refcount raggiunge 0.
// Perdita di memoria.
```

### Rompere i cicli con `Weak` {#break-with-weak}

Questo abbozzo di dichiarazione mostra archi figlio proprietari e collegamenti
al genitore weak:

```verum
type Node is {
    value: Int,
    parent: Maybe<Weak<Node>>,           // non proprietario
    children: List<Shared<Node>>,
};

implement Node {
    fn new(value: Int) -> Shared<Node> {
        Shared.new(Node { value, parent: Maybe.None, children: List.new() })
    }

    fn parent(&self) -> Maybe<Shared<Node>> {
        self.parent.as_ref().and_then(Weak.upgrade)
    }
}
```

Aggiornare un nodo condiviso richiede un'API di mutazione esplicita. La
topologia di proprietà qui sopra non rende valida la mutazione tramite un
handle clonato; `clone().get_mut().unwrap()` non può stabilire un accesso
univoco finché l'handle strong originale rimane attivo.

- `s.downgrade() -> Weak<T>` — crea un handle non proprietario.
- `Weak<T>.upgrade() -> Maybe<Shared<T>>` — restituisce `Some` se la
  destinazione è ancora attiva; `None` se l'ultimo `Shared` è stato
  rilasciato.
- `Weak` non mantiene viva l'allocazione; i cicli che coinvolgono solo
  `Shared` + `Weak` vengono liberati correttamente.

### Casi tipici {#typical-cases}

| Relazione | Pattern |
|---|---|
| Albero (i genitori possiedono i figli) | genitori `Shared`, figli con puntatore inverso `Weak` |
| Observer | il subject mantiene `List<Weak<Observer>>`; gli observer mantengono `Shared<Subject>` (o nulla) |
| Cache con riferimenti weak ai valori caricati | `Map<Key, Weak<Value>>` |
| Grafo con nodi condivisi | `Shared<Mutex<GraphData>>` — dati centralizzati, evita del tutto i cicli |

### Ispezione dei conteggi {#count-inspection}

```verum
let strong = s.strong_count();      // numero corrente di cloni Shared
let weak = s.weak_count();          // numero corrente di cloni Weak
```

### Sicurezza tra thread {#thread-safety}

- `Shared<T>` è `Send` e `Sync` quando `T: Send + Sync`.
- La clonazione e il drop sono atomici.
- **La mutazione interna richiede comunque sincronizzazione** — avvolgi in
  `Mutex<T>` / `RwLock<T>` oppure usa tipi atomici (`AtomicInt`,
  `AtomicU64`, `AtomicBool`, `AtomicPtr<T>`) per scritture multi-task.

### Insidia — costruire accidentalmente un ciclo {#pitfall-accidentally-constructing-a-cycle}

Verifica sempre *entrambe le direzioni*: se un `Shared<Parent>` contiene una
`List<Shared<Child>>` e `Shared<Child>` contiene un `Shared<Parent>`, hai
un ciclo. Una delle due frecce **deve** essere `Weak`.

### Perché non esiste un `Rc<T>` separato a thread singolo? {#why-no-separate-single-threaded-rc}

Verum espone un unico handle con conteggio dei riferimenti, `Shared<T>`,
dotato di contatori atomici. Il costo è un'operazione atomica fetch-add su
`.clone()` e una fetch-sub al drop — tipicamente 1–2 ns sulle CPU moderne,
e gli accessi atomici non contesi sulla stessa linea di cache hanno un
costo quasi nullo rispetto al traffico di memoria circostante.

Per i rari casi in cui il costo atomico conta all'interno di un ciclo
stretto a thread singolo, preferisci le alternative inline — passa
riferimenti `&T`, mantieni la proprietà dietro un `Heap<T>` genitore oppure
usa `Cow.Borrowed`. Il modello di costo risulta così esplicito al confine
dei tipi anziché nascosto dietro un tipo parallelo a conteggio di riferimenti.

### Vedi anche {#see-also}

- **[base → memoria](/it/docs/stdlib/base#heap-shared-cow-pin)** —
  `Heap`, `Shared`, `Weak`.
- **[mem](/it/docs/stdlib/mem#shared-atomically-ref-counted)** —
  dettagli implementativi.
- **[Stato condiviso](/it/docs/cookbook/shared-state)** — pattern di
  mutazione multi-task.
