---
title: "Shared<T> und Zyklusauflösung mit Weak<T>"
description: "Heap mit mehreren Eigentümern, Referenzzählung, Zyklen ohne Speicherlecks auflösen."
locale: "de"
canonicalId: "cookbook/shared-ownership"
canonicalSha256: "7f4988af211e5d55"
slug: "/de/docs/cookbook/shared-ownership"
---

# `Shared<T>` + `Weak<T>` {#shared-weak}

`Heap<T>` steht für eindeutige Eigentümerschaft; `Shared<T>` ermöglicht
mehrere Eigentümer über atomare Referenzzählung. `Weak<T>` bricht Zyklen auf.

## Schnellstart {#quick-start}

Mutieren Sie ein eindeutig besessenes `Shared<Int>` direkt über `get_mut()`,
klonen Sie es anschließend, um schreibgeschützten Besitz über Handles zu teilen,
und beobachten Sie `strong_count()`:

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

### Wann man zu `Shared` greift {#when-to-reach-for-shared}

- Mehrere Tasks benötigen dieselben Daten.
- Die Daten sollen automatisch freigegeben werden, sobald niemand mehr auf
  sie verweist.
- Sie können (oder wollen) keinen einzelnen Eigentümer festlegen.

```verum
let config: Shared<Config> = Shared.new(load_config());
let copy1 = config.clone();        // erhöht starken Zähler auf 2
let copy2 = config.clone();        // 3
config.strong_count();            // -> 3
```

Alle Klone zeigen auf dieselbe Nutzlast. Der letzte starke Eigentümer gibt
die Nutzlast frei. Schwache Handles können sie überleben und halten die
Allokation für die Referenzzähler aufrecht.

### Exklusiver Zugriff mit `get_mut` {#exclusive-access-with-getmut}

```verum
let mut s: Shared<Int> = Shared.new(42);
*s.get_mut().unwrap() += 1;
```

Verwenden Sie `borrow()` (oder `get()`) für einen geteilten Lesezugriff. Ein
Schreibzugriff über `get_mut()` erfordert ein veränderliches Handle, genau einen
starken Eigentümer und null schwache Handles. `is_unique()` prüft nur den
starken Zähler.

Intern in `core/base/memory.vr` erwirbt `get_mut()` per Compare-and-Swap einen
atomaren Sperrzustand auf dem Schwachzähler-Wort (`WEAK_COUNT_LOCKED`), während
`strong_count == 1` geprüft wird, und serialisiert dadurch gegen nebenläufige
`downgrade()`-Aufrufe. Für Copy-on-Write-Mutation bei `T: Clone` verwenden Sie
`make_unique()`; um `T` herauszubewegen, wenn Sie der letzte starke Eigentümer
sind, verwenden Sie `try_unwrap()`. Für einen Wert, der nebenläufig von
mehreren Tasks aktualisiert wird, teilen Sie stattdessen einen atomaren Zähler
oder einen synchronisierten Container.

### Zyklen verursachen Speicherlecks ohne `Weak` {#cycles-leak-without-weak}

Kindknoten, die über `Shared` auf Elternknoten verweisen, erzeugen einen
Referenzzyklus, den ARC nicht auflösen kann:

```verum
type Node is {
    value: Int,
    parent: Maybe<Shared<Node>>,
    children: List<Shared<Node>>,
};
// Elternknoten besitzt Kind; Kind besitzt Elternknoten. Keiner der Zähler erreicht 0.
// Speicherleck.
```

### Mit `Weak` aufbrechen {#break-with-weak}

Diese Deklarationsskizze zeigt besitzende Kindkanten und schwache
Elternverweise:

```verum
type Node is {
    value: Int,
    parent: Maybe<Weak<Node>>,           // nicht-besitzend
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

Das Aktualisieren eines geteilten Knotens erfordert eine explizite
Mutations-API. Die obige Eigentümertopologie macht eine Mutation über ein
geklontes Handle nicht gültig; `clone().get_mut().unwrap()` kann keinen
eindeutigen Zugriff herstellen, solange das ursprüngliche starke Handle
weiterhin lebt.

- `s.downgrade() -> Weak<T>` — erzeugt ein nicht-besitzendes Handle.
- `Weak<T>.upgrade() -> Maybe<Shared<T>>` — gibt `Some` zurück, wenn das
  Ziel noch lebt; `None`, wenn das letzte `Shared` verworfen wurde.
- `Weak` hält die Allokation nicht am Leben; Zyklen, die nur `Shared` +
  `Weak` enthalten, werden korrekt freigegeben.

### Typische Fälle {#typical-cases}

| Beziehung | Muster |
|---|---|
| Baum (Eltern besitzen Kinder) | Eltern `Shared`, Kinder `Weak`-Rückverweis |
| Observer | Subjekt hält `List<Weak<Observer>>`; Observer halten `Shared<Subject>` (oder nichts) |
| Cache mit schwachen Referenzen auf geladene Werte | `Map<Key, Weak<Value>>` |
| Graph mit geteilten Knoten | `Shared<Mutex<GraphData>>` — zentrale Daten, Zyklen ganz vermeiden |

### Zähler prüfen {#count-inspection}

```verum
let strong = s.strong_count();      // aktuelle Anzahl an Shared-Klonen
let weak = s.weak_count();          // aktuelle Anzahl an Weak-Klonen
```

### Thread-Sicherheit {#thread-safety}

- `Shared<T>` ist `Send` und `Sync`, wenn `T: Send + Sync`.
- Klonen / Verwerfen ist atomar.
- **Innere Mutation erfordert weiterhin Synchronisation** — für Schreibzugriffe
  über mehrere Tasks hinweg in `Mutex<T>` / `RwLock<T>` einpacken oder atomare
  Typen (`AtomicInt`, `AtomicU64`, `AtomicBool`, `AtomicPtr<T>`) verwenden.

### Fallstrick — versehentlich einen Zyklus bauen {#pitfall-accidentally-constructing-a-cycle}

Prüfen Sie immer *beide Richtungen*: Wenn ein `Shared<Parent>` eine
`List<Shared<Child>>` hält und `Shared<Child>` ein `Shared<Parent>` hält,
haben Sie einen Zyklus. Einer der beiden Pfeile **muss** `Weak` sein.

### Warum kein separates Single-Thread-`Rc<T>`? {#why-no-separate-single-threaded-rc}

Verum stellt ein einziges referenzgezähltes Handle bereit, `Shared<T>`, mit
atomaren Zählern. Die Kosten betragen ein atomares Fetch-Add bei `.clone()`
und ein atomares Fetch-Sub beim Verwerfen — typischerweise 1–2 ns auf
modernen CPUs, und unumkämpfte Atomics auf derselben Cache-Line sind im
Verhältnis zum umliegenden Speicherverkehr nahezu kostenlos.

Für den seltenen Fall, dass die atomaren Kosten in einer engen
Single-Thread-Schleife ins Gewicht fallen, bevorzugen Sie die
Inline-Alternativen — reichen Sie `&T`-Referenzen durch, halten Sie die
Eigentümerschaft hinter einem übergeordneten `Heap<T>` oder verwenden Sie
`Cow.Borrowed`. Das Kostenmodell ist dann an der Typgrenze explizit,
statt hinter einem parallelen referenzgezählten Typ verborgen zu sein.

### Siehe auch {#see-also}

- **[base → memory](/de/docs/stdlib/base#heap-shared-cow-pin)** —
  `Heap`, `Shared`, `Weak`.
- **[mem](/de/docs/stdlib/mem#shared-atomically-ref-counted)** —
  Implementierungsdetails.
- **[Geteilter Zustand](/de/docs/cookbook/shared-state)** — Muster für
  Multi-Task-Mutation.
