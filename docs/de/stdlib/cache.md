---
sidebar_position: 7
title: Cache
description: "Abstraktes Cache-Subsystem — CacheBackend-Protokoll + konkrete Adapter (Redis, künftig LRU/Memcached)."
status: regression-only
locale: "de"
canonicalId: "stdlib/cache"
canonicalSha256: "f38d7c00767db2f2"
slug: "/de/docs/stdlib/cache"
---

# `core.cache` — Abstraktes Cache-Subsystem {#core-cache-abstract-cache-subsystem}

`core.cache` bietet eine backend-agnostische Cache-Schnittstelle. Konsumenten
programmieren gegen das Protokoll `CacheBackend` und wählen bei der
Konstruktion einen konkreten Adapter (heute Redis; In-Memory-LRU, Memcached
usw., sobald entsprechende Adapter landen).

Dies trennt das *Was* des Caching (die Protokolloberfläche) vom *Wo*
der Speicherung (die Backend-Implementierung). Derselbe Aufrufercode läuft
unverändert über verschiedene Backends hinweg.

## Aufbau {#layout}

| Datei | Inhalt |
|---|---|
| `mod.vr` | Re-Exporte |
| `types.vr` | Protokoll `CacheBackend` + Wert-/Fehlermodell |
| `adapters/redis.vr` | Adapter über `core.redis` |

Kompositionsdisziplin: Adapter implementieren NIEMALS protokollseitige Aspekte
neu. Sie delegieren an das zugrunde liegende Mehrzweck-Subsystem (z. B.
`core.redis` für Redis) und legen nur die `CacheBackend`-förmige Oberfläche
frei. Neue Backends landen als `core/cache/adapters/<name>.vr`, ohne dass
Änderungen im vorgelagerten Code erforderlich sind.

## Wertmodell {#value-model}

```verum
@derive(Eq, Clone, Debug)
public type CacheValue is
    | Bytes(List<Byte>)              // rohe Byte-Payload
    | TextValue(Text)                // UTF-8-Zeichenkette (typischerweise JSON)
    | Counter(Int)                   // monotoner Zähler — INCR/DECR atomar
    | StringSet(List<Text>);         // Menge von Zeichenketten (Tagging-/Invalidierungsgruppen)

@derive(Eq, Clone, Debug)
public type CacheTtl is
    | Persistent                     // kein Ablauf
    | Seconds(Int { >= 1 })          // Ablauf nach N Sekunden
    | Millis(Int { >= 1 });          // Subsekunden-Genauigkeit
```

Die Variantenunterscheidung ist der Vertrag: Ein Backend, das einen `Counter`
speichert, bietet atomares INCR/DECR; ein Backend, das ein `StringSet`
speichert, bietet Mengen-Mitgliedschaftsoperationen; Backends MÜSSEN das
Varianten-Tag im Roundtrip bewahren.

## Fehlermodell {#error-model}

```verum
public type CacheError is
    | NotFound(Text)                                         // Schlüssel fehlt oder abgelaufen
    | Network(Text)                                          // Erreichbarkeit des Backends
    | Encoding(Text)                                         // Serialisierung / Deserialisierung
    | TypeMismatch { public expected: Text, public found: Text }
    | TooLarge { size: Int, limit: Int }                     // Wert überschreitet Backend-Limit
    | InvalidKey(Text)                                       // Schlüssel verletzt Backend-Einschränkungen
    | Backend(Text);                                         // allgemeiner backend-spezifischer Fehler
```

Ein Backend meldet den angeforderten und den gespeicherten Typ in den
öffentlichen Feldern `expected` und `found` von `CacheError.TypeMismatch`.
Der Redis-Cache-Adapter bewahrt beide Namen bei der Konvertierung eines
`RedisError.TypeMismatch`.

`Display` und `Debug` formatieren jede Variante für die Protokollierung.

## `CacheBackend`-Protokoll {#cachebackend-protocol}

Jedes konkrete Backend implementiert diese Primitive. Höherwertige
Hilfsfunktionen (typisiertes Get/Set, JSON-Roundtrip, abgegrenzte Namensräume)
werden als Standardmethoden bereitgestellt, die auf diesen Primitiven aufbauen:

| Primitiv | Zweck |
|---|---|
| `async get(&self, key)` | Wert per Schlüssel abrufen; `None`, wenn nicht vorhanden / abgelaufen |
| `async set(&self, key, value, ttl)` | Wert mit TTL speichern; ersetzt vorhandenen Wert |
| `async set_if_absent(&self, key, value, ttl)` | Atomares Setzen bei Abwesenheit; `true` beim Speichern |
| `async delete(&self, key)` | Löschen; liefert Anzahl entfernter Schlüssel (0 oder 1) |
| `async mget(&self, keys)` | Atomares Multi-Get; ein Eintrag pro angefordertem Schlüssel in Reihenfolge |
| `async incr_by(&self, key, delta)` | Atomares Erhöhen eines Zählers; legt bei Abwesenheit mit 0 an |
| `async expire(&self, key, ttl)` | TTL auf vorhandenem Schlüssel setzen; `false`, wenn nicht vorhanden |
| `async ping(&self)` | Health-Check-Roundtrip |

Alle Operationen sind `async fn` — der Backend-Dispatch arbeitet
nicht-blockierend. Fehler werden über `Result<T, CacheError>` zurückgegeben,
sodass Aufrufer per Pattern-Matching auf den Fehlermodus reagieren können.

## Status {#status}

| Datei | Status | Hinweise |
|---|---|---|
| `mod.vr` | **undokumentiert** | nur Re-Exporte — noch keine Konformitäts-Suite |
| `types.vr` | **nur Regression** | Protokoll + Wert-/Fehlermodell — [core-tests/cache/types](https://github.com/verum-lang/verum/tree/main/core-tests/cache/types) |
| `adapters/redis.vr` | **undokumentiert** | baut auf `core.redis` auf; hängt von dessen Stabilität ab — noch keine Konformitäts-Suite |

## Adapter-Vertrag für neue Backends {#adapter-contract-for-new-backends}

So fügen Sie ein Backend `XYZ` hinzu:

1. Legen Sie `core/cache/adapters/xyz.vr` an.
2. Implementieren Sie `CacheBackend` für `XyzAdapter`.
3. Delegieren Sie protokollseitige Belange — Verbindungs-Pooling,
   Wiederholungsversuche, Schwärzung — an `core.xyz` (das Mehrzweck-Subsystem).
4. Stellen Sie ausschließlich die `CacheBackend`-förmigen Methoden bereit.
5. Fügen Sie unter `core-tests/cache/xyz/` einen Regressionstest hinzu, der
   den vollständigen Satz an Primitiven gegen einen Backend-Stub testet.

Das `CacheBackend`-Protokoll ist die Brandmauer: Aufrufer kümmern sich nicht
darum, welcher Adapter geladen ist; `XyzAdapter` kümmert sich nicht darum,
welche Aufrufer ihn nutzen. Dies ist das kanonische Muster für die
Stdlib-Subsystemkomposition.
