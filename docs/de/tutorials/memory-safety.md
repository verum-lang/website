---
sidebar_position: 10
title: "Speichersicherheit (CBGR)"
description: "Eine doppelt verkettete Liste auf drei Arten implementieren, um Referenzen der Stufe 0, Stufe 1 und Stufe 2 zu verstehen."
locale: "de"
canonicalId: "tutorials/memory-safety"
canonicalSha256: "01831f109dd367d0"
slug: "/de/docs/tutorials/memory-safety"
---

# Tutorial: Speichersicherheit mit CBGR {#tutorial-memory-safety-with-cbgr}

CBGR (Capability-basierte Generationenreferenzen) ist das Speichersicherheitssystem
von Verum. Statt eines einzelnen Besitzmodells (wie in Rust) oder eines
Garbage Collectors (wie in Go) bietet CBGR **drei Referenzstufen**
mit unterschiedlichen Kosten-Sicherheits-Abwägungen.

Dieses Tutorial führt durch ein kleines Projekt: **eine doppelt verkettete Liste
(DLL)**, implementiert auf drei Arten — eine pro Stufe. Am Ende sehen Sie,
wann welche Stufe sinnvoll ist und wie der Compiler automatisch zwischen ihnen
hochstuft.

**Dauer: 45 Minuten.**

**Voraussetzungen:** [Hello, World](/de/docs/getting-started/hello-world),
grundlegende Vertrautheit mit `&T`.

## Die Referenzstufen im Überblick {#the-reference-tiers-at-a-glance}

| Stufe | Syntax          | Laufzeitkosten                              | Invariante gewährleistet durch |
|-------|-----------------|---------------------------------------------|--------------------------------|
| 0     | `&T`            | < 15 ns Entwurfsziel                        | CBGR-Generationenzähler        |
| 1     | `&checked T`    | 0 ns                                        | Escape-Analyse des Compilers   |
| 2     | `&unsafe T`     | 0 ns                                        | Sie selbst, mit `// SAFETY: …` |

Siehe [language/references](/de/docs/language/references) für die
normative Referenz.

## Schritt 1 — Projekt einrichten {#step-1-set-up-the-project}

```bash
$ verum new dll --profile systems
$ cd dll
```

Erstellen Sie `src/lib.vr`:

```verum
public type Node<T> is {
    public value: T,
    public next:  Maybe<Int>,
    public prev:  Maybe<Int>,
};

public type DllT0<T> is {       // Stufe 0 — durchgängig einfaches &T
    public(cog) nodes: List<Node<T>>,
    public(cog) head:  Maybe<Int>,
    public(cog) tail:  Maybe<Int>,
};
```

Eine doppelt verkettete Liste hat *zwei* Verknüpfungen pro Knoten (vorwärts und
rückwärts) — ein klassisches Beispiel, bei dem Zeigergraphen mit Einzeleigentümer
umständlich werden. Das Speichern der Knoten in einer zugrundeliegenden `List<Node<T>>`
mit Index-Verknüpfungen hält die Eigentümerschaft eindeutig und einfach, während jeder
Durchlauf gewöhnliche Stufe-0-Referenzen `&Node<T>` und `&T` liefert.

## Schritt 2 — Stufe 0: die verwaltete doppelt verkettete Liste {#step-2-tier-0-the-managed-dll}

Implementieren Sie die Standardvariante `DllT0` in `src/t0.vr`:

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

Verdrahten Sie die Module in `src/main.vr`, sodass das Projekt kompiliert und läuft:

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

Ausführen:

```bash
$ verum run
len = 3, sum = 60
```

Jedes `&self` und jedes `&Node<T>` in `node_iter` ist eine **Stufe-0-Referenz** —
abgesichert durch eine CBGR-Generations- und Epochenprüfung (mit einem Entwurfsziel
von < 15 ns). Für das Durchlaufen einer DLL schützt Sie dies vor Use-after-Free und
Invalidierung, ohne manuelle Lebensdauer-Annotationen zu erfordern.

### Erzeugten Code prüfen {#check-the-generated-code}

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

Jede Referenz, deren Lokalität die Analyse beweisen kann, wird kostenlos **auf Stufe 1
hochgestuft**; diejenigen, die auf Stufe 0 verbleiben, enthalten den Grund, warum
das nicht möglich war — hier verlassen sie den Gültigkeitsbereich. Der Bericht
erfolgt pro Funktion und läuft über ein Projekt, nicht über eine einzelne Datei.

## Schritt 3 — Stufe 1: explizites `&checked` {#step-3-tier-1-explicit-checked}

Manchmal möchten Sie Stufe 1 explizit einfordern, um die Escape-Analyse
sichtbar zu machen:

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

`&checked DllT0<Int>` verlangt von der Escape-Analyse des Compilers den Beweis,
dass die Referenz ihren Gültigkeitsbereich nicht verlassen kann. Kann die
Escape-Analyse keine Lokalität nachweisen, schlägt die Kompilierung mit einer
Diagnose fehl; führen Sie `verum analyze --escape` aus, um zu prüfen, warum eine
Referenz auf Stufe 0 verblieben ist.

## Schritt 4 — Stufe 2: `&unsafe` und Rohzeiger für den C-ABI-Pfad {#step-4-tier-2-unsafe-and-raw-pointers-for-the-c-abi-path}

Für ein DLL-Layout, das zu einer C-ABI-kompatiblen Struktur kompiliert, wechseln
Sie auf Rohzeiger (`*mut T`) und Stufe-2-Referenzen (`&unsafe`):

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

    // SAFETY: Aufruf mit exklusivem Zugriff auf `self`; keine externen Zeiger
    //         aliasieren `self.head`; allozierte Knoten werden in `Drop` über `cbgr_dealloc` freigegeben.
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
            // SAFETY: Jeder Knoten in der Liste wurde mit `cbgr_alloc` alloziert und
            //         mit `ptr_write` initialisiert; `RawDll` besitzt jeden Knoten
            //         exklusiv, sodass das Auslesen den Destruktor von `T` ausführt,
            //         bevor der Speicherblock mit `cbgr_dealloc` freigegeben wird.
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

Stufe-2-Referenzen (`&unsafe T` / `&unsafe mut T`) und Rohzeiger (`*const T` / `*mut T`)
haben keinerlei CBGR-Laufzeitprüfung. Jede Dereferenzierung erfordert einen
`unsafe`-Block oder eine `unsafe fn`, und Sie dokumentieren die Sicherheitsinvariante
mit `// SAFETY:`-Kommentaren.

Verwenden Sie Stufe 2, wenn:

- Sie für FFI ein bestimmtes Speicherlayout (`@repr(C)`) benötigen.
- Sie eine Low-Level-Datenstruktur (z. B. eine Lock-free-Queue) implementieren,
  bei der die CBGR-Prüfung genau das ist, was Sie *ersetzen wollen*.
- Sie den Sicherheitsbeweis selbst tragen und formulieren können.

## Schritt 5 — Wann der Compiler automatisch hochstuft {#step-5-when-the-compiler-promotes-automatically}

Der CBGR-Pass von Verum führt für jedes `&T` eine Escape-Analyse durch. Kann
die Referenz den Gültigkeitsbereich der umschließenden Funktion nicht verlassen,
wird sie stillschweigend auf Stufe 1 hochgestuft:

```verum
fn in_scope() -> Int {
    let x = 42;
    let r: &Int = &x;        // automatisch Stufe 1
    *r
}                            // r kann nicht entkommen — 0 ns
```

im Vergleich zu:

```verum
fn escapes() -> Shared<Int> {
    let x = 42;
    Shared.new(x)            // Entkommen — aber über Move, nicht über Borrow
}
```

oder:

```verum
fn escapes_via_ref(out: &mut &Int) {
    let x = 42;
    *out = &x;               // ABGELEHNT — &x entkommt, x wird freigegeben
}                            // der Compiler fängt dies ab
```

Der Compiler gibt die Gründe für Hochstufung und Ablehnung über
`verum analyze --escape` aus.

## Schritt 6 — Bauen und benchmarken {#step-6-build-and-benchmark}

Verdrahten Sie alle drei Stufen in `src/main.vr` zusammen mit einem Unit-Test
und einem Benchmark, sodass `verum run`, `verum test` und `verum bench`
Stufe 0, Stufe 1 (`sum_t1`) und Stufe 2 (`RawDll`) durchlaufen:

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
    // SAFETY: `raw` gehört ausschließlich `main`; die Knoten werden durch `Drop` freigegeben.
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

Konfigurieren Sie die CBGR-Richtlinie des Projekts in `verum.toml` unter `[runtime]`
oder überschreiben Sie sie über die CLI mit `--refs` / `--cbgr`:

```toml
# verum.toml
[runtime]
cbgr_mode = "mixed"       # managed | checked | mixed | unsafe
```

Vergleichen Sie die drei sicheren Modi mit `verum build` und `verum bench`:

```bash
$ verum build --refs managed --release
$ verum build --refs mixed --release
$ verum build --refs checked --release
$ verum bench --cbgr managed
$ verum bench --cbgr mixed
$ verum bench --cbgr checked
```

- `managed` belässt jedes `&T` auf Stufe 0 mit CBGR-Laufzeitvalidierung
  (ausgelegt auf eine Prüfobergrenze von < 15 ns).
- `mixed` (der Standard) stuft nachweislich nicht entkommende Referenzen
  automatisch auf Stufe 1 (`0 ns`) hoch und belässt entkommende Referenzen auf
  Stufe 0.
- `checked` verlangt von der Escape-Analyse, jedes `&T` zur Kompilierzeit als
  sicher zu beweisen, und lehnt Referenzen ab, die nicht hochgestuft werden können.

## Was Sie gelernt haben {#what-you-learned}

- **Stufe 0** (`&T`) ist der Standard — CBGR-Generations- und Epochenvalidierung
  zur Laufzeit (Entwurfsziel < 15 ns), geeignet für allgemeinen Code ohne manuelle
  Lebensdauer-Annotationen.
- **Stufe 1** (`&checked T`) ist das, wozu Stufe 0 **kompiliert wird**, wenn
  die Escape-Analyse erfolgreich ist. Nutzen Sie die explizite Form, wenn Sie
  garantieren möchten, dass eine Funktionssignatur ohne Laufzeitkosten auskommt.
- **Stufe 2** (`&unsafe T`) und Rohzeiger (`*const T` / `*mut T`) sind für FFI und
  Low-Level-Code gedacht, der seinen Sicherheitsbeweis selbst erbringt.
- Der **CBGR-Pass** des Compilers stuft hoch, wo dies sicher ist, und meldet das
  Ergebnis über `verum analyze --escape`.
- Das Manifestfeld `[runtime].cbgr_mode` und die CLI-Flags `--refs` / `--cbgr`
  wählen die Strategie pro Build oder Benchmark-Lauf.

## Weiterführende Literatur {#further-reading}

- **[language/memory-model](/de/docs/language/memory-model)** — das
  Besitzmodell im Detail.
- **[language/references](/de/docs/language/references)** — die vollständige
  Referenzgrammatik und -semantik.
- **[language/cbgr](/de/docs/language/cbgr)** — die CBGR-Mechanik.
- **[architecture/cbgr-internals](/de/docs/architecture/cbgr-internals)** —
  Layout von `ThinRef` / `FatRef`, Semantik der Generationenzähler.
- **[cookbook/references](/de/docs/cookbook/references)** — aufgabenorientierte
  Referenzrezepte.
- **[cookbook/arenas](/de/docs/cookbook/arenas)** — Byte-Bump-Arenen mit gepinntem
  Chunk-Wachstum und O(1)-Generations-Reset, eine Alternative zur objektweisen
  Heap-Allokation.
- **[cookbook/shared-ownership](/de/docs/cookbook/shared-ownership)** —
  `Shared<T>`, `Weak<T>`.
