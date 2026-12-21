---
sidebar_position: 7
locale: "de"
canonicalId: "stdlib/cache"
canonicalSha256: "e0dadf8c3aa8f95e"
slug: "/de/docs/stdlib/cache"
title: "cache"
description: "Abstraktes Cache-Subsystem — CacheBackend-Protokoll, Werte- und Fehlermodelle, typisierte Hilfsfunktionen und der Redis-Adapter."
status: regression-only
---

# `core.cache` — Abstraktes Cache-Subsystem {#core-cache-abstract-cache-subsystem}

`core.cache` stellt eine backend-unabhängige Cache-Schnittstelle bereit.
Nutzer programmieren gegen das Protokoll `CacheBackend` und wählen bei der
Konstruktion einen konkreten Adapter (derzeit `RedisCacheAdapter` über
`core.redis`).

Dadurch wird *was* zwischengespeichert wird (die Protokolloberfläche) von *wo*
es gespeichert wird (der Backend-Implementierung) getrennt, sodass aufrufender
Code unabhängig von einem bestimmten Speicher bleibt.

## Aufbau {#layout}

| Datei | Inhalt |
|---|---|
| `mod.vr` | Öffentliche Re-Exporte (`CacheBackend`, `CacheError`, `CacheValue`, `CacheTtl`, typisierte Hilfsfunktionen) |
| `types.vr` | `CacheBackend`-Protokoll, Werte-/TTL-/Fehlermodelle und generische Hilfsfunktionen |
| `adapters/mod.vr` | Sammelmodul für Adapter |
| `adapters/redis.vr` | `RedisCacheAdapter` über `core.redis` |

Kompositionsdisziplin: Adapter implementieren protokollspezifische Aufgaben
nicht neu. Sie delegieren an das zugrundeliegende Mehrzweck-Subsystem (etwa
`core.redis` für Redis) und stellen ausschließlich die `CacheBackend`-Oberfläche
bereit. Zusätzliche Backends gehören unter `core/cache/adapters/<name>.vr`, ohne
dass Änderungen an Aufrufern nötig sind.

## Wertemodell {#value-model}

```verum
@derive(Eq, Clone, Debug)
public type CacheValue is
    | Bytes(List<Byte>)              // rohe Byte-Nutzlast
    | TextValue(Text)                // UTF-8-Zeichenkette (typischerweise JSON)
    | Counter(Int)                   // monotoner Zähler — INCR/DECR atomar
    | StringSet(List<Text>);         // Zeichenkettenmenge (Tagging / Invalidierungsgruppen)

@derive(Eq, Debug)
public type CacheTtl is
    | Persistent                     // kein Ablauf
    | Seconds(Int { >= 1 })          // Ablauf nach N Sekunden
    | Millis(Int { >= 1 });          // Genauigkeit unterhalb einer Sekunde

implement Clone for CacheTtl {
    fn clone(&self) -> Self { *self }
}
```

`core.cache` exportiert außerdem drei Hilfsfunktionen zur Inspektion von Werten
und TTLs:

- `cache_value_kind(&CacheValue) -> Text` — gibt `"Bytes"`, `"TextValue"`,
  `"Counter"` oder `"StringSet"` zurück.
- `ttl_to_seconds(&CacheTtl) -> Maybe<Int>` — gibt `Maybe.None` für `Persistent`
  zurück und rundet `Millis` per `(ms + 999) / 1000` auf volle Sekunden auf.
- `ttl_to_millis(&CacheTtl) -> Maybe<Int>` — gibt `Maybe.None` für `Persistent`
  zurück, andernfalls die Dauer in Millisekunden.

Hinweis zur Backend-Treue: In `RedisCacheAdapter` kodiert `set` die Varianten
`Bytes`, `TextValue` (UTF-8) und `Counter` (Dezimaltext) als
Redis-String-Werte, und `get` / `mget` geben gespeicherte Werte als
`CacheValue.Bytes` zurück. Die Übergabe von `CacheValue.StringSet` an
`RedisCacheAdapter.set` oder `set_if_absent` liefert `CacheError.Encoding`;
nutzen Sie für Redis-Sets direkt `core.redis.commands.sadd`.

## Fehlermodell {#error-model}

```verum
public type CacheError is
    | NotFound(Text)                                         // Schlüssel fehlt oder abgelaufen
    | Network(Text)                                          // Erreichbarkeit des Backends
    | Encoding(Text)                                         // Serialisierung / Deserialisierung
    | TypeMismatch { public expected: Text, public found: Text }
    | TooLarge { size: Int, limit: Int }                     // Wert überschreitet Backend-Limit
    | InvalidKey(Text)                                       // Schlüssel verletzt Backend-Vorgaben
    | Backend(Text);                                         // allgemeiner Backend-spezifischer Fehler
```

Ein Backend meldet den angeforderten und den gespeicherten Typ in den
öffentlichen Feldern `expected` und `found` von `CacheError.TypeMismatch`.
`RedisCacheAdapter` konvertiert `RedisError.TypeMismatch` unter Beibehaltung
beider Felder, bildet `NotFound` und `Network` direkt ab und kapselt `Auth`,
`InvalidReply`, `RedirectLoop` sowie `Backend`-Fehler in `CacheError.Backend`.

`Display` und `Debug` formatieren jede Variante für die Protokollierung.

## CacheBackend-Protokoll {#cachebackend-protocol}

Jedes konkrete Backend implementiert diese acht `async`-Primitive:

```verum
public type CacheBackend is protocol {
    async fn get(&self, key: &Text) -> Result<Maybe<CacheValue>, CacheError>;
    async fn set(&self, key: &Text, value: &CacheValue, ttl: &CacheTtl) -> Result<(), CacheError>;
    async fn set_if_absent(&self, key: &Text, value: &CacheValue, ttl: &CacheTtl) -> Result<Bool, CacheError>;
    async fn delete(&self, key: &Text) -> Result<Int, CacheError>;
    async fn mget(&self, keys: &List<Text>) -> Result<List<Maybe<CacheValue>>, CacheError>;
    async fn incr_by(&self, key: &Text, delta: Int) -> Result<Int, CacheError>;
    async fn expire(&self, key: &Text, ttl: &CacheTtl) -> Result<Bool, CacheError>;
    async fn ping(&self) -> Result<(), CacheError>;
};
```

| Primitiv | Zweck |
|---|---|
| `get(&self, key)` | Ruft den Wert zu einem Schlüssel ab; `Maybe.None`, wenn fehlend oder abgelaufen |
| `set(&self, key, value, ttl)` | Speichert einen Wert mit TTL; ersetzt einen bestehenden Eintrag |
| `set_if_absent(&self, key, value, ttl)` | Speichert nur, wenn der Schlüssel nicht existiert; gibt `true` zurück, wenn gespeichert |
| `delete(&self, key)` | Löscht einen Schlüssel; gibt die Anzahl entfernter Schlüssel zurück (`0` oder `1`) |
| `mget(&self, keys)` | Ruft mehrere Schlüssel ab; gibt einen Eintrag pro Schlüssel in Anfragereihenfolge zurück |
| `incr_by(&self, key, delta)` | Atomares Erhöhen eines Zählers; legt ihn bei `0` an, falls er fehlt |
| `expire(&self, key, ttl)` | Aktualisiert die TTL (`Persistent` entfernt den Ablauf); `false`, falls der Schlüssel fehlt |
| `ping(&self)` | Roundtrip-Verfügbarkeitsprüfung |

Höherstufige Operationen stehen als eigenständige generische `async`-Funktionen
in `core.cache` bereit (anstelle von Standardmethoden im Protokoll):

- `get_text<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<Text>, CacheError>`
- `get_bytes<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<List<Byte>>, CacheError>`
- `set_text<C: CacheBackend>(c: &C, key: &Text, value: Text, ttl: &CacheTtl) -> Result<(), CacheError>`
- `set_bytes<C: CacheBackend>(c: &C, key: &Text, value: List<Byte>, ttl: &CacheTtl) -> Result<(), CacheError>`
- `get_and_delete<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<CacheValue>, CacheError>` (führt `get` und bei vorhandenem Eintrag `delete` aus)

Konstruieren Sie `RedisCacheAdapter` (`core.cache.adapters.redis`) mit
`from_client(client: RedisClient)` oder
`connect_url(url: &Text) -> Result<RedisCacheAdapter, CacheError> using [Logger]`.
Beachten Sie, dass `RedisCacheAdapter.set_if_absent` bei einer endlichen TTL
`set_nx` gefolgt von `pexpire` aufruft (zwei Redis-Befehle statt eines einzelnen
`SET ... NX PX`).

## Status {#status}

| Datei | Status | Hinweise |
|---|---|---|
| `mod.vr` | **undocumented** | Nur Re-Exporte |
| `types.vr` | **regression-only** | Protokoll, Werte-/Fehlermodell und Hilfsfunktionen — [core-tests/cache/types](https://github.com/verum-lang/verum/tree/main/core-tests/cache/types) |
| `adapters/redis.vr` | **undocumented** | Delegiert an `core.redis` |

## Adapter-Vertrag für neue Backends {#adapter-contract-for-new-backends}

So fügen Sie ein Backend `XYZ` hinzu:

1. Legen Sie `core/cache/adapters/xyz.vr` an.
2. Implementieren Sie `CacheBackend` für `XyzAdapter`.
3. Delegieren Sie protokollnahe Aufgaben — Connection-Pooling, Wiederholungen,
   Schwärzung sensibler Daten — an `core.xyz` (das Mehrzweck-Subsystem).
4. Stellen Sie ausschließlich die `CacheBackend`-Methoden nach außen bereit.
5. Ergänzen Sie einen Regressionstest unter `core-tests/cache/xyz/`, der alle
   Primitive gegen einen Backend-Stub prüft.

Das Protokoll `CacheBackend` bildet die Grenze: Aufrufer bleiben vom gewählten
Adapter entkoppelt, und jeder Adapter konzentriert sich darauf,
`CacheBackend`-Aufrufe auf den zugrundeliegenden Client abzubilden.
