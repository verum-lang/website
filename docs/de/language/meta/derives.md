---
sidebar_position: 7
title: Abgeleitete Protokollimplementierungen
description: Geprüfte Implementierungen für Clone, Gleichheit, Hashing, Sortierreihenfolge, Default und typisierte Datenbankzeilen aus den Feldern eines Verum-Typs erzeugen.
locale: "de"
canonicalId: "language/meta/derives"
canonicalSha256: "cf9dcaa55c052053"
slug: "/de/docs/language/meta/derives"
---

# Abgeleitete Protokollimplementierungen {#derived-protocol-implementations}

Verwenden Sie `@derive`, wenn sich das Verhalten eines Typs direkt aus seinen
gespeicherten Feldern ergibt. Der Compiler erzeugt reguläre `implement`-Blöcke, die
den gewöhnlichen Type-Checker durchlaufen, sodass generische Aufrufer diese
Protokollschranken in ihren Signaturen verlangen können.

| Attribut | Ziel | Verhalten |
| --- | --- | --- |
| `@derive(Clone)` | Nominaler Record oder Summentyp | Rekonstruiert den Record oder die aktive Variante aus ihren Feldern. |
| `@clone(copy)` | Benanntes Feld eines Typs, der `Clone` ableitet | Kopiert den gespeicherten Wert direkt. Erfordert `Copy` auf seinem Träger und bewahrt die deklarierte Verfeinerung des Felds. |
| `@derive(PartialEq)` | Nominaler Record oder Summentyp | Vergleicht korrespondierende Felder über ihre deklarierte Gleichheitsoperation. Unterschiedliche Varianten gelten als ungleich. |
| `@derive(Eq)` | Nominaler Record oder Summentyp | Erzeugt einen strukturellen Vergleich und erfordert reflexive Gleichheit (`Eq`) für seine Komponenten. |
| `@derive(Hash)` | Nominaler Record oder Summentyp | Hasht Felder in Deklarationsreihenfolge. Ein Summentyp hasht zusätzlich den Diskriminator seiner aktiven Variante. |
| `@derive(Ord)` | Nicht-leerer Projekt-Record | Erzeugt einen lexikografischen Vergleich in Deklarationsreihenfolge. Die Standardbibliothek stellt `PartialOrd` über ihre Blanket-Implementierung für `Ord` bereit. |
| `@derive(Default)` | Nicht-leerer Projekt-Record | Konstruiert den Record durch Aufruf von `Default.default()` für jeden Feldtyp. |
| `@derive(TypedRow)` / `@derive(MysqlTypedRow)` | Datenbankzeilen-Record | Erzeugt typisierte SQL-Zeilen-Dekodierungsimplementierungen für PostgreSQL/SQLite- oder MySQL-Ergebniszeilen. |

## Schnellstart {#quick-start}

Leiten Sie `Clone`, `PartialEq` und `Eq` für einen generischen Record ab,
kombinieren Sie `@clone(copy)` mit einem verfeinerten Feld und übergeben Sie
den Record an einen generischen Aufrufer mit der Schranke `T: Clone`:

```verum
@derive(Clone, PartialEq, Eq)
type Sample<T> is { @clone(copy) sequence: Int { >= 1 }, value: T };

fn copy_sample<T: Clone>(sample: &Sample<T>) -> Sample<T> {
    sample.clone()
}

fn main() {
    let original = Sample { sequence: 1, value: "ready" };
    let copied = copy_sample(&original);
    assert(original == copied);
    assert_eq(copied.sequence, 1);
    print(f"derives ok: seq={copied.sequence}");
}
```

## Clone {#clone}

Die erzeugte Methode leiht die Quelle aus. Für jedes gewöhnliche Feld ruft sie die
`Clone`-Implementierung des exakten gespeicherten Typs auf. Eine eigene
Implementierung kann Speicher allokieren, Speicher teilen oder einen neuen Wert
berechnen; der Container übernimmt diese Entscheidungen. Ein Summentyp bewahrt seinen
Diskriminator und besucht ausschließlich die Nutzlast der gewählten Variante.

Ein benanntes Feld kann mit `@clone(copy)` explizit eine exakte Wertekopie anfordern.
Der Träger des Felds muss `Copy` implementieren. Bei einem verfeinerten Feld liest der
Compiler den ursprünglichen Wert mit seinem vollen deklarierten Typ aus und bewahrt
dessen Prädikat. Der Aufruf des `clone` eines beliebigen Trägers würde keine solche
Garantie bieten.

In `Sample<T>` oben wird `sequence` unverändert kopiert und `value` nutzt seine eigene
`Clone`-Implementierung. Ein Aufrufer mit `Sample<T>` muss den Nachweis für
`T: Clone` liefern. Einem Typ eine inhärente Methode namens `clone` zu geben, stellt
nur diese Methode bereit; Protokollschranken erfordern eine Protokollimplementierung.

Verwenden Sie ein manuelles `implement Clone for T`, wenn das Kopieren von einer
Invarianten über mehrere Felder hinweg abhängt oder wenn ein Feld eine
domänenspezifische Operation zur Wahrung seiner Invariante benötigt. Die Implementierung
muss einen vollständigen Wert konstruieren. Siehe den
[Value-Copy-Vertrag](/de/docs/language/memory-model#copy-depth) für die Semantik von
Zuweisung und besessenem Speicher.

## Gleichheit und Hashing {#equality-and-hashing}

Verwenden Sie `PartialEq` für eine Relation, die nicht-reflexive Werte zulässt (wie
Gleitkomma-`NaN`). Wählen Sie `Eq` nur dann, wenn jede gespeicherte Komponente
reflexive Gleichheit unterstützt.

```verum
@derive(PartialEq, Eq, Hash)
type EndpointKey is {
    host: Text,
    port: Int,
};
```

Wenn Sie Gleichheit oder Hashing für einen Schlüssel manuell definieren, stellen Sie
sicher, dass gleiche Schlüssel identische Daten an den Hasher übergeben (`a == b`
impliziert identische Hash-Eingaben). Bei einem abgeleiteten Summentyp fließt der
Diskriminant der aktiven Variante sowohl in die Gleichheit als auch in das Hashing
ein, sodass sich unterschiedliche Varianten niemals versehentlich überschneiden.

## Sortierreihenfolge und Standardwerte {#ordering-and-defaults}

In Projekt-Builds erzeugt der Compiler `Ord` und `Default` für nicht-leere Records:

- Abgeleitetes `Ord` verkettet `self.<field>.cmp(&other.<field>)` mit `Ordering.then`
  in Deklarationsreihenfolge. Da die Feldreihenfolge die Sortierpriorität bestimmt,
  sollten Sie den wichtigsten Vergleichsschlüssel zuerst platzieren. Die
  Standardbibliothek stellt `PartialOrd` über ihre Blanket-Implementierung
  `implement<T: Ord> PartialOrd for T` bereit.
- Abgeleitetes `Default` konstruiert den Record, indem für jedes Feld
  `<FieldType>.default()` aufgerufen wird.

```verum
@derive(PartialEq, Eq, Ord, Default)
type PriorityItem is {
    rank: Int,
    label: Text,
};
```

## Zwischen abgeleiteten und manuellen Implementierungen wählen {#choosing-derived-vs-manual}

| Situation | Empfohlener Ansatz |
| --- | --- |
| Jedes Feld nimmt gleichermaßen am Klonen, an der Gleichheit, am Hashing oder an der Sortierreihenfolge teil | Verwenden Sie `@derive(...)`, um Boilerplate zu vermeiden und bei Feldänderungen automatisch konsistent zu bleiben. |
| Ein Typ speichert abgeleitete Metadaten zwischen (z. B. einen vorberechneten Hash oder Zeitstempel), die die Gleichheit nicht beeinflussen sollen | Schreiben Sie `implement PartialEq`, `Eq` und `Hash` manuell, sodass zwischengespeicherte Felder einheitlich ausgeschlossen werden. |
| Ein Record besitzt eine feldübergreifende Verfeinerung oder einen eigenen kanonischen Standardwert (z. B. eine Kapazität oder einen Port ungleich null) | Schreiben Sie `implement Default` manuell, damit der Standardwert jede Invariante erfüllt. |
| Ein Typ benötigt eine menschenlesbare oder diagnostische Formatierung (`Display`, `Debug`) oder eine Wire-Serialisierung | Schreiben Sie explizite `implement Display`- / `implement Debug`-Blöcke, anstatt sich auf `@derive` zu verlassen. |

## Nicht unterstützte Derives {#unsupported-derives}

Eine nicht angewendete `@derive(...)`-Anforderung im Projektquellcode erzeugt die
Warnung `W0507`. Dies umfasst benutzerdefinierte Derive-Namen sowie Protokolle ohne
regulären Quell-Generator (wie `Copy`, `Debug`, `Display`, `Serialize`, `Deserialize`
oder `Builder`). Geben Sie für diese Protokolle einen expliziten
`implement Proto for T`-Block an. Die vollständige Derive-Tabelle finden Sie in der
[Attribut-Referenz](/de/docs/reference/attribute-registry#derive).

## Siehe auch {#see-also}

- [Protokolle](/de/docs/language/protocols) — manuelle Protokollimplementierungen und Blanket-Impls schreiben.
- [Speichermodell und Kopiertiefe](/de/docs/language/memory-model#copy-depth) — Zuweisungs- und Value-Copy-Regeln für besessenen Speicher.
- [Attribut-Referenz](/de/docs/reference/attribute-registry#derive) — vollständige Compiler-Referenz für `@derive` und `@clone(copy)`.
