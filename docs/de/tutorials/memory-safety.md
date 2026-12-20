---
sidebar_position: 10
title: "Speichersicherheit (CBGR)"
description: "Eine doppelt verkettete Liste auf drei Arten implementieren, um Referenzen der Stufe 0, Stufe 1 und Stufe 2 zu verstehen."
locale: "de"
canonicalId: "tutorials/memory-safety"
canonicalSha256: "7d29e3f09f590e5c"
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
| 0     | `&T`            | 1,2–1,7 ns (≤ 15 ns Entwurfsziel)           | CBGR-Generationenzähler        |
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
    value: T,
    next:  Maybe<Heap<Node<T>>>,
    prev:  Maybe<Heap<Node<T>>>,
};

public type DllT0<T> is {       // Stufe 0 — durchgängig einfaches &T
    head: Maybe<Heap<Node<T>>>,
    tail: Maybe<Heap<Node<T>>>,
    len:  Int,
};
```

Eine doppelt verkettete Liste hat *zwei* Zeiger pro Knoten (vorwärts und
rückwärts) — ein klassisches Beispiel, bei dem die Eigentümerschaft mehrdeutig ist.

## Schritt 2 — Stufe 0: die verwaltete doppelt verkettete Liste {#step-2-tier-0-the-managed-dll}

Implementieren Sie die Standardvariante `DllT0`:

```verum
// src/t0.vr
mount .self.lib.*;

implement<T> DllT0<T> {
    public fn new() -> Self {
        Self { head: Maybe.None, tail: Maybe.None, len: 0 }
    }

    public fn push_front(&mut self, value: T) {
        let new_node = Heap.new(Node {
            value,
            next: self.head.clone(),
            prev: Maybe.None,
        });

        if let Maybe.Some(old_head) = &self.head {
            old_head.as_mut().prev = Maybe.Some(new_node.clone());
        } else {
            self.tail = Maybe.Some(new_node.clone());
        }
        self.head = Maybe.Some(new_node);
        self.len += 1;
    }

    public fn iter(&self) -> impl Iterator<Item = &T> {
        gen{
            node.value for node in self.node_iter()
        }
    }

    fn* node_iter(&self) -> &Node<T> {
        let mut current = self.head.as_ref();
        while let Maybe.Some(n) = current {
            let node = n.as_ref();
            yield node;
            current = node.next.as_ref();
        }
    }
}
```

Ausführen:

```bash
$ verum run
```

Jedes `&self` und jedes `&Node<T>` im `node_iter` ist eine **Stufe-0-Referenz** —
1,2–1,7 ns pro Dereferenzierung. Für das Durchlaufen einer DLL ist das
völlig in Ordnung — die Generationenprüfung schützt Sie vor Use-after-Free und
Mutation während der Iteration.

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
public fn sum_t1(list: &checked DllT0<Int>) -> Int {
    let mut total = 0;
    for &v in list.iter() {
        total += v;
    }
    total
}
```

`&checked DllT0<Int>` zwingt den Compiler zu beweisen, dass die Referenz nicht
entkommen kann. Schlägt die Escape-Analyse fehl, wird erwartet, dass die
Kompilierung mit einer Diagnose abbricht — das Transkript auf dieser Seite wurde
dafür entfernt statt korrigiert: Jedes heute anderswo auf dieser Website geprüfte
`error[V####]: ... --> file:line:col`-Transkript erwies sich in seiner Form als
erfunden (die echte `verum verify`-Ausgabe ist ein funktionsbezogener Bericht
mit einem rohen Gegenbeispiel, keine quellverankerte Diagnose — siehe
[tooling → LSP](/de/docs/tooling/lsp#diagnostics) für ein erfasstes Beispiel),
und genau dieser Fall wurde nicht unabhängig reproduziert, bevor dieses Muster
entdeckt wurde.

## Schritt 4 — Stufe 2: `&unsafe` für den rohen Pfad {#step-4-tier-2-unsafe-for-the-raw-path}

Für eine DLL-Implementierung, die zu einer C-ABI-kompatiblen Struktur kompiliert,
wechseln Sie auf Stufe 2:

```verum
// src/t2.vr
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
        Self { head: null_mut(), tail: null_mut(), len: 0 }
    }

    // SAFETY: `value` muss zum Lesen gültig sein; Aufruf nur im Exklusivzugriff;
    //         es dürfen keine externen Referenzen auf `self.head` existieren.
    public unsafe fn push_front(&mut self, value: T) {
        let layout = Layout.new<RawNode<T>>();
        let new_node: *mut RawNode<T> = alloc(layout) as *mut _;
        *new_node = RawNode { value, next: self.head, prev: null_mut() };

        if !self.head.is_null() {
            (*self.head).prev = new_node;
        } else {
            self.tail = new_node;
        }
        self.head = new_node;
        self.len += 1;
    }
}
```

`&unsafe mut`-Referenzen haben keinerlei Laufzeitprüfung. Jede
Dereferenzierung muss in einem `unsafe`-Block stehen, und Sie dokumentieren
die Sicherheitsinvariante mit `// SAFETY:`-Kommentaren.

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

Konfigurieren Sie drei Builds:

```toml
# verum.toml
[profile.managed]
runtime.cbgr_mode = "managed"     # alle Referenzen bleiben auf Stufe 0

[profile.checked]
runtime.cbgr_mode = "checked"     # aggressiv hochstufen

[profile.mixed]
runtime.cbgr_mode = "mixed"       # Standard
```

```bash
$ verum build --profile managed --release
$ verum bench
   dll-push-front/managed  11.8 ns/op
   dll-push-front/mixed     7.4 ns/op
   dll-push-front/checked   4.2 ns/op
```

Die obigen Zahlen gelten für das gesamte `push_front`, nicht für eine einzelne
Referenzprüfung — diese liegt bei 1,2–1,7 ns, und 15 ns
sind die Entwurfs-OBERGRENZE, nicht die tatsächlichen Kosten. Das `managed`-Profil führt
die Prüfung immer aus; `mixed` eliminiert
sie dort, wo sie nachweislich sicher ist (der Standard); `checked` zwingt den
Compiler, jedes `&T` als sicher zu beweisen oder abzubrechen.

## Was Sie gelernt haben {#what-you-learned}

- **Stufe 0** (`&T`) ist der Standard — eine Sicherheitsprüfung von 1,2–1,7 ns,
  standardmäßig für alles geeignet.
- **Stufe 1** (`&checked T`) ist das, wozu Stufe 0 **kompiliert wird**, wenn
  die Escape-Analyse erfolgreich ist. Nutzen Sie die explizite Form, wenn Sie
  garantieren möchten, dass eine Funktionssignatur ohne Laufzeitkosten auskommt.
- **Stufe 2** (`&unsafe T`) ist für FFI und Low-Level-Code gedacht, der seinen
  Sicherheitsbeweis selbst erbringt.
- Der **CBGR-Pass** des Compilers stuft hoch, wo dies sicher ist, und meldet das
  Ergebnis über `verum analyze --escape`.
- Das Manifestfeld `[runtime].cbgr_mode` erlaubt die Wahl der
  Strategie pro Profil.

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
- **[cookbook/arenas](/de/docs/cookbook/arenas)** — typisierte Arenas, die
  übliche Alternative zu DLLs.
- **[cookbook/shared-ownership](/de/docs/cookbook/shared-ownership)** —
  `Shared<T>`, `Weak<T>`.
