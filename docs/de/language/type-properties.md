---
sidebar_position: 30
title: Typeigenschaften
description: "Typ-Metadaten zur Kompilierzeit über T.size, T.alignment, T.name und verwandte Eigenschaften."
locale: "de"
canonicalId: "language/type-properties"
canonicalSha256: "03c25b8d6e3345b6"
slug: "/de/docs/language/type-properties"
---

# Typeigenschaften {#type-properties}

Verum behandelt Typen zur Kompilierzeit als erstklassige Werte. Jeder Typausdruck trägt eine Menge von **Eigenschaften** — Konstanten, die seine Form, seine Identität und seine Grenzen beschreiben —, die über die gewöhnliche Punktnotation zugänglich sind:

```verum
let s = Int.size;          // 8
let a = Float.alignment;   // 8
let m = UInt32.max;        // 4294967295
let n = Int.name;          // "Int"
```

Keine Klammern. Keine intrinsische Funktion. Eigenschaften sind Werte, die am Typ selbst hängen; der Compiler löst sie aus der Deklaration und deren Typargumenten auf. Interpretierte generische Aufrufe behalten diese Argumente als Zeugen bei.

Layout und Identität verwenden diese Eigenschaften direkt; es gibt keine parallelen Standardbibliotheksfunktionen `size_of<T>()`, `align_of<T>()`, `stride_of<T>()`, `bits_of<T>()`, `type_id<T>()` oder `type_name<T>()`.
Diese Namen sind keine impliziten Compiler-Builtins. Ein Projekt kann eigene Funktionen mit diesen Namen deklarieren; es gelten die gewöhnlichen Signatur- und Argumentprüfungen.
Die Formen `@size_of(T)` und `@align_of(T)` werden zurückgewiesen: Verwenden Sie `T.size` und `T.alignment` oder `T.stride` für den Elementabstand in einem Array.

## Die vollständige Eigenschaftsmenge {#the-full-property-set}

Aus der Grammatik:

```ebnf
type_property_name = 'size' | 'alignment' | 'stride'
                   | 'min' | 'max' | 'bits' | 'name' | 'id' ;
```

| Eigenschaft     | Typ    | Bedeutung                                              |
|--------------|--------|--------------------------------------------------------|
| `T.size`     | `Int`  | Größe eines Werts von `T` in Bytes.                    |
| `T.alignment`| `Int`  | Erforderliche Ausrichtung (Alignment) in Bytes.        |
| `T.stride`   | `Int`  | Auf die Ausrichtung aufgerundete Größe — der Elementabstand in einem Array. |
| `T.min`      | `T`    | Kleinster endlicher Wert eines numerischen Skalartyps. |
| `T.max`      | `T`    | Größter endlicher Wert eines numerischen Skalartyps.   |
| `T.bits`     | `Int`  | Speicherbreite eines numerischen Typs, von `Bool` oder `Char`. |
| `T.name`     | `Text` | Der kanonische Typname als Zeichenkette zur Kompilierzeit. |
| `T.id`       | `UInt64` | Geprüfte Identität des vollständigen Typs innerhalb eines gelinkten Programms. |

Der Compiler löst Eigenschaften aus Deklarations-Metadaten auf. Generische Abfragen behalten ihre Typzeugen bis zur Spezialisierung oder interpretierten Ausführung bei. Fehlende Metadaten sind ein Fehler; eine Eigenschaft ist kein Versprechen, dass beliebige Reflexion in einem Konstantenausdruckskontext ausgeführt werden kann.

## Funktioniert auf jedem Typausdruck {#works-on-any-type-expression}

Die anwendbaren Eigenschaften hängen vom aufgelösten Typ ab. Layout-Eigenschaften funktionieren sowohl bei benutzerdefinierten Typen als auch bei Primitiven.

```verum
// Primitive
Int.size                       // 8
Int32.size                     // 4
Int32.bits                     // 32
Int32.max                      // 2147483647
Float.alignment                // 8
Bool.size                      // 1
Char.size                      // 4 (Unicode-Skalarwert)

// Benutzerdefinierte Typen
type Point is { x: Float, y: Float };
Point.size                     // 16
Point.alignment                // 8
Point.stride                   // 16

// Arrays und Slices
[Int; 10].size                 // 80
[Byte; 256].size               // 256
[Float; 4].alignment           // 8

// Referenzen — Kompilierzeitkonstanten für jede Stufe
&Int.size                      // 16  (ThinRef: ptr + generation + caps)
&checked Int.size              // 8   (Stufe 1: roher Zeiger)
&unsafe Int.size               // 8   (Stufe 2: roher Zeiger)
&[Int].size                    // 32  (FatRef: ThinRef + metadata + offset + reserved)

// Generische Typen in einer polymorphen Funktion
fn describe<T>() {
    print(f"{T.name}: {T.size}B, align {T.alignment}");
}
```

Ein gewöhnlicher Summentyp reserviert acht Bytes für das Varianten-Tag und die Feldanzahl. Jedes Feld der größten Variante fügt einen acht Byte großen Werteslot hinzu. Ein Summentyp, der nur Unit-Varianten enthält, hat die Größe acht. Ein Summentyp, dessen größte Variante drei Felder trägt, hat Größe und Stride 32 sowie Ausrichtung acht. Generische Nutzdaten belegen dieselben Slots. Diese Eigenschaften schließen den Allokations-Header aus.

Ein Summentyp mit expliziter vorzeichenloser Diskriminante kann dieses Layout verwenden, wenn jede Variante Daten trägt. Der Compiler prüft, dass jedes Tag in die angegebene Breite passt. Beispielsweise lässt `@repr(UInt8)` Ordinalzahlen von 0 bis 255 zu. Die Nutzdaten beginnen weiterhin am nächsten Acht-Byte-Slot. Eine Variante mit zwei Feldern benötigt daher weiterhin 24 Bytes.

Die Layout-Abfrage unterstützt eine einzelne Direktive `@repr(UInt8)`, `@repr(UInt16)` oder `@repr(UInt32)` auf einem solchen Summentyp. Bei einer Unit-Variante, einer zusätzlichen Layout-Direktive oder einer nicht unterstützten Repräsentation kann eine explizite Tag-Breite allein Größe und Ausrichtung nicht festlegen.

Innerhalb von `describe<T>` setzt jede Monomorphisierung das konkrete `T` ein — es gibt eine Version pro vom Aufrufer übergebenem `T`, jeweils mit zu seiner Konstante gefaltetem `T.size`.

## Numerische Eigenschaften {#numeric-properties}

`T.min` und `T.max` liefern den kleinsten und größten endlichen Wert eines registrierten Ganzzahl- oder Gleitkomma-Skalartyps. Die aufgelöste Deklaration liefert Repräsentation, Breite und Vorzeichenbehaftetheit. Transparente Aliase bewahren diese Grenzen, einschließlich aller 128 Bits von `Int128` und `UInt128`.

```verum
type Wide is UInt128; fn probe() -> Wide { Wide.max }
```

Hier gibt `probe` `2^128 - 1` zurück. Ein Typ, der wie ein numerischer Typ benannt ist, erwirbt dadurch nicht dessen Repräsentation. Die Implementierung von `Numeric` allein liefert ebenfalls keine skalaren Grenzen: Records, `Bool` und `Char` können `min` oder `max` nicht verwenden. Eine nicht unterstützte konkrete Abfrage ist ein Kompilierfehler.

Bei Gleitkommatypen ist `min` der negativste endliche Wert und `max` der größte positive endliche Wert. Keine der beiden Eigenschaften gibt unendlich zurück; `min` bedeutet nicht den kleinsten positiven Wert.

```verum
type Scalar is Float32; fn probe() -> Scalar { Scalar.min }
```

Dies gibt die endliche untere Grenze von `Float32` zurück, ungefähr `-3.4028235e38`. Die entsprechenden `Float64`-Grenzen sind ungefähr `-1.7976931348623157e308` und `1.7976931348623157e308`.

Eine generische Abfrage bleibt zurückgestellt, bis Spezialisierung oder interpretierte Ausführung den vollständigen Typzeugen liefert:

```verum
fn bound<T>() -> T { T.min }
fn probe() -> Int128 { bound<Int128>() }
```

Das spezialisierte `probe` gibt `-2^127` zurück. Ein interpretierter Aufruf schlägt fehl, wenn sein Zeuge fehlt oder zu einem Typ ohne skalare Grenzen aufgelöst wird.

`T.bits` beschreibt die Speicherbreite und ist auch für `Bool` und `Char` verfügbar; diese Verfügbarkeit verleiht keinem der beiden Typen numerische Extrema.

## Namen und Bezeichner {#names-and-identifiers}

`T.name` ist ein Diagnosetext, der aus der aufgelösten Deklaration abgeleitet wird. Nominale Typen schließen ihr Modul ein; Aliase verwenden den Zielnamen, und generische Argumente bleiben sichtbar. Ein Diagnosename autorisiert keinen Cast und begründet keine Identität.

```verum
module reflection;

type Word is UInt32;
type Tag<T> is { value: T };
type Alias<T> is Tag<T>;

fn declared_name<T>() -> Text { T.name }

fn main() {
    assert(declared_name<Word>() == "UInt32");
    assert(declared_name<Tag<Word>>() == "reflection.Tag<UInt32>");
    assert(declared_name<Alias<Word>>() == declared_name<Tag<UInt32>>());
}
```

`T.id` identifiziert einen vollständig aufgelösten Typ **innerhalb eines gelinkten Programms**. Auf einem Record-Wert liest `entry.id` das deklarierte Feld mit seinem eigenen Typ. Die Feldsuche über einen dereferenzierenden Eigentümer folgt derselben Regel. Aliase normalisieren zu ihren Zielen. Verschiedene nominale Deklarationen, generische Argumente, Array-Längen sowie Referenz-Mutabilität oder Sicherheitsstufen bleiben unterschiedlich. Anzeigenamen begründen keine Identität. Der Unit-Typ kann als generisches Argument in einer Identitätsabfrage verwendet werden. Identitätsabfragen benötigen die Deklarationen des gelinkten Programms; ein eigenständiger Meta-Evaluator kann keine Identität aus der Schreibweise im Quelltext materialisieren.

```verum
type Tag<T> is { value: T };
type Alias<T> is Tag<T>;

fn identity<T>() -> UInt64 { T.id }

fn main() {
    assert(identity<Tag<Int>>() == identity<Alias<Int>>());
    assert(identity<Tag<()>>() == identity<Alias<Unit>>());
    assert(identity<Tag<Int>>() != identity<Tag<UInt64>>());
}
```

Jeder kompakte Bezeichner wird gegen seinen vollständigen kanonischen Schlüssel geprüft. Eine Kollision schlägt fehl, statt zwei Typen gleichzusetzen. Ungelöste Zeugen, fehlende Deklarationen, zyklische Aliase und übermäßige Verschachtelung schlagen ebenfalls fehl. Aufrufbare Typen, deren Metadaten den vollständigen Berechnungsvertrag auslassen, können nicht identifiziert werden.

Verwenden Sie Identitäten, um aufgelöste Typen innerhalb des Programms zu vergleichen. Sie sind über Builds, separat gelinkte Programme oder Compiler-Versionen hinweg nicht stabil; speichern Sie sie nicht als Datenbankschema-Bezeichner oder Netzwerkprotokoll-Tags. Gleichheit zweier Zahlen allein autorisiert keinen Cast und ersetzt keinen geprüften Typzeugen.

## Referenzen, Slices und Tupel {#references-slices-and-tuples}

Referenztypen haben je nach Stufe wohldefinierte Größen:

| Referenzform           | Größe    | Hinweise                                            |
|------------------------|----------|-----------------------------------------------------|
| `&T` (Stufe 0, sized)  | 16 Bytes | ThinRef — ptr + generation + capabilities           |
| `&T` (Stufe 0, unsized)| 32 Bytes | FatRef — ThinRef + metadata + offset + reserved     |
| `&checked T` (Stufe 1) | 8 Bytes  | roher Zeiger                                        |
| `&unsafe T` (Stufe 2)  | 8 Bytes  | roher Zeiger                                        |

Ein Slice `&[T]` nimmt immer die `FatRef`-Form (32 Bytes) an.

Tupel werden wie anonyme Records angeordnet:

```verum
(Int, Bool).size               // 16 — 8 für Int + 1 für Bool + 7 Padding
(Int, Bool).alignment          // 8
(Byte, Byte, Byte).size        // 3
(Byte, Byte, Byte).alignment   // 1
```

## Verwendung in Verfeinerungen und Typen {#use-in-refinements-and-types}

Typeigenschaften nehmen an Verfeinerungsprädikaten und Array-Grenzen teil:

```verum
type ChunkBuffer is [Byte; 4096]
    where self.len() % Int.size == 0;

fn pack(x: Int) -> [Byte; Int.size] { ... }

type AlignedPtr<T> is &checked T
    where ((self as USize) % T.alignment) == 0;
```

Da die Eigenschaften konstant sind, behandelt der SMT-Solver sie während der Verifikation als konkrete numerische Literale.

## Beispiele {#examples}

### Arena-Dimensionierung {#arena-sizing}

```verum
mount core.mem.arena.GenerationalArena;

fn arena_for<T>(n: Int) -> GenerationalArena {
    GenerationalArena.new(n * T.stride)
}

fn alloc_slot<T>(arena: &mut GenerationalArena) -> Int {
    arena.alloc_aligned(T.size, T.alignment)
}
```

### Reflektives Debugging {#reflective-debug}

```verum
type Point is { x: Float, y: Float };

fn debug_layout<T>() {
    print(f"{T.name}: {T.size}B aligned {T.alignment}, stride {T.stride}");
}

fn main() {
    debug_layout<Point>();   // Point: 16B aligned 8, stride 16
    debug_layout<Int>();     // Int: 8B aligned 8, stride 8
    debug_layout<Bool>();    // Bool: 1B aligned 1, stride 1
}
```

### Kompilierzeit-Zusicherung {#compile-time-assertion}

```verum
const _CHECK_INT_SIZE: () = if Int.size != 8 { @error("Expected 8-byte Int") };
```

## Siehe auch {#see-also}

- **[Typen](/de/docs/language/types)** — die Typgrammatik.
- **[Verfeinerungstypen](/de/docs/language/refinement-types)** — Verwendung von `T.size` in Prädikaten.
- **[`stdlib/mem`](/de/docs/stdlib/mem)** — Speicheroperationen.
- **[Metaprogrammierung](/de/docs/language/meta/overview)** — Programmierung zur Kompilierzeit.
