---
sidebar_position: 27
title: storage
description: Abstraktes Objektspeicher-Subsystem – ObjectStore-Protokoll + konkrete Adapter (derzeit S3-kompatibel; künftig GCS / Azure Blob / lokales Dateisystem).
status: regression-only
locale: "de"
canonicalId: "stdlib/storage"
canonicalSha256: "df5a54e15d4a0047"
slug: "/de/docs/stdlib/storage"
---

# `core.storage` — Abstraktes Objektspeicher-Subsystem {#core-storage-abstract-object-storage-subsystem}

`core.storage` stellt eine backend-unabhängige Objektspeicher-Schnittstelle bereit
(S3-ähnliches get / put / head / delete / list / presign). Verbraucher programmieren
gegen das `ObjectStore`-Protokoll und wählen zur Konstruktionszeit einen konkreten
Adapter aus.

Dieselbe Kompositionsdisziplin wie bei `core.cache` und `core.search`:
Protokollebene-Aspekte (Objektmetadaten, Fehler, Optionen) liegen in `types.vr`;
Adapter delegieren an Engine-spezifischen Code (`core.storage.s3` für jedes
S3-kompatible Backend: AWS S3, MinIO, Cloudflare R2, Wasabi, Backblaze B2;
zukünftige Adapter für GCS, Azure Blob, lokales Dateisystem).

## Aufbau {#layout}

| Datei | Inhalt |
|---|---|
| `mod.vr` | Re-Exports |
| `types.vr` | `ObjectStore`-Protokoll + Modell für Metadaten / Fehler / Optionen |
| `s3/` | S3-kompatibler Adapter (AWS sigv4, MinIO, R2, Wasabi, B2) |

## Objektmetadaten und Anfrageoptionen {#object-metadata-and-request-options}

`ObjectMetadata.new(key, content_length, content_type, etag, last_modified, user_metadata)`
gibt `Result<ObjectMetadata, StorageError>` zurück. Ein Backend liefert eine Byteanzahl
von null oder größer sowie einen Änderungszeitpunkt vom Typ `Rfc3339Time`. Aufrufer
lesen sie mit `content_length()` und `last_modified()`. Die weiteren Zugriffsmethoden
sind `key()`, `content_type()`, `etag()` und `user_metadata()`. Behandeln Sie den ETag
als opaken, vom Backend gelieferten Wert.

Die S3-Auflistung liest Größe und Änderungszeitpunkt vom Dienst aus. PUT, GET und
HEAD melden derzeit die Client-Uhrzeit als Änderungszeitpunkt. Ein Bereichs-GET
(Ranged GET) meldet die Byteanzahl des Antwortrumpfs. HEAD meldet null, wenn der
Dienst `Content-Length` weglässt.

`UserMetadata` speichert Textwerte unter ASCII-Groß-/Kleinschreibung-unabhängigen
Namen. `insert("Owner", "first")` und `insert("OWNER", "second")` adressieren denselben
Eintrag. Verwenden Sie `get(&name)` für ein Lookup oder `as_map()` für eine
schreibgeschützte Iteration. Der S3-Adapter fügt beim Hochladen das Präfix
`x-amz-meta-` hinzu.

| Anfrage | Konstruktion und Einschränkungen |
|---|---|
| PUT | `put_options_default()` wählt `application/octet-stream`. Setzen Sie `content_type`, `user_metadata`, `if_none_match` für reine Neuanlagen (Create-Only) oder `if_match_etag` für ein bedingtes Überschreiben. |
| GET | `get_options_default()` fordert das gesamte Objekt an. `with_range(start, end_inclusive)` akzeptiert `0 <= start <= end_inclusive` und gibt ein `Result` zurück. Lesen Sie den Bereich mit `byte_range()` aus und setzen Sie `if_none_match` für eine ETag-Bedingung. |
| LIST | `ListOptions.new(max_keys)` akzeptiert 1 bis 1000. Die optionalen Felder sind `prefix`, `delimiter` und `continuation_token`. `max_keys()` liest das Limit wieder aus. |
| Presign | `PresignOptions.new(method, expires_seconds)` akzeptiert 1 bis 604800 Sekunden. Die Methoden sind `Get`, `Put`, `Head` und `Delete`. `presign_options_get(seconds)` gibt dasselbe geprüfte Ergebnis für GET zurück. Query-Überschreibungen gehören in `extra_query`. |

`ListPage.objects` enthält Objektmetadaten und `ListPage.common_prefixes` enthält
die durch einen Delimiter ausgewählten Gruppen. Übergeben Sie das opake
`next_token` beim nächsten Aufruf erneut. `None` beendet die Auflistung.

```verum
mount core.storage.{ListOptions, ListPage, StorageError};

fn next_page(previous: &ListPage) -> Result<ListOptions, StorageError> {
    let mut options = ListOptions.new(1000)?;
    options.continuation_token = previous.next_token.clone();
    Ok(options)
}
```

## Speicherfehler {#storage-errors}

`StorageError.InvalidOptions` trägt den Grund, aus dem ein ungültiger Bereich,
eine ungültige Seitengröße oder eine ungültige Ablaufzeit abgelehnt wurde. Eine
negative Objektlänge von einem Adapter erzeugt `StorageError.Backend`. Die übrigen
Fälle sind `NotFound`, `AccessDenied`, `Network`, `InvalidKey`,
`TooLarge { size, limit }`, `Conflict` und
`ChecksumMismatch { expected, computed }`. S3 bildet HTTP 409 und 412 bei einem
bedingten PUT auf `Conflict` ab.

## `ObjectStore`-Protokoll {#objectstore-protocol}

```verum
public type ObjectStore is protocol {
    async fn put(&self, key: &Text, data: &List<Byte>, options: &PutOptions)
        -> Result<ObjectMetadata, StorageError>;
    async fn get(&self, key: &Text, options: &GetOptions)
        -> Result<(ObjectMetadata, List<Byte>), StorageError>;
    async fn head(&self, key: &Text)
        -> Result<ObjectMetadata, StorageError>;
    async fn delete(&self, key: &Text)
        -> Result<(), StorageError>;
    async fn list(&self, options: &ListOptions)
        -> Result<ListPage, StorageError>;
    fn presign(&self, key: &Text, options: &PresignOptions)
        -> Result<Text, StorageError>;
    async fn head_bucket(&self)
        -> Result<(), StorageError>;
};
```

`put` puffert ein `List<Byte>` in einer einzelnen Anfrage. `delete` ist auf S3
idempotent. `head_bucket` sendet eine Bereitschaftsanfrage auf Bucket-Ebene.
`presign` berechnet lokal mithilfe von SHA-256 und HMAC-SHA-256 eine zeitlich
begrenzte URL.

Erstellen Sie einen S3-Client mit `s3_config(endpoint, region, bucket, credentials)`
und `s3_client(config, http)`. Standardmäßig steht der Bucket im Hostnamen.
Verwenden Sie `config.with_path_style(true)`, um den Bucket für ein Gateway in
den Pfad zu legen. Objektschlüssel sind Rohtext. Der Client kodiert deren
UTF-8-Bytes, behält Schrägstriche bei und verwendet den resultierenden Pfad sowie
die Authority sowohl für die URL als auch für deren Signatur. Ein literales
Prozentzeichen in einem Schlüssel wird als `%25` kodiert. Transporteinstellungen
gehören zum übergebenen `HttpClient`.

Für benutzerdefinierte Anfragen gibt `core.storage.s3.signing.sign_request`
`SignedHeaders` zurück. Verwenden Sie `as_map()`, um sie einzusehen, oder
`apply_to(&mut headers)`, um sie anzuhängen. Übergeben Sie einen kleingeschriebenen
`host`-Header und einen UTC-Zeitstempel im Format `YYYYMMDDTHHMMSSZ`.
`AwsCredentials.new(id, secret)` konstruiert die Zugangsdaten.
`with_session_token(token)` fügt den Signatur-Eingaben ein STS-Token hinzu.
Header- und Query-Signaturen sind gegen die veröffentlichten S3-Beispiele geprüft:
[Header-Beispiel](https://docs.aws.amazon.com/AmazonS3/latest/developerguide/sig-v4-header-based-auth.html)
und [Query-Beispiel](https://docs.aws.amazon.com/AmazonS3/latest/developerguide/sigv4-query-string-auth.html).

## Status {#status}

| Datei | Status | Hinweise |
|---|---|---|
| `types.vr` | **regression-only** | [core-tests/storage/types](https://github.com/verum-lang/verum/tree/main/core-tests/storage/types) — geprüfte öffentliche Konstruktion, Metadaten-Lookup, Paginierung und ungültige Eingaben. |
| `s3/signing.vr` | **unverified** | [core-tests/storage/s3/signing](https://github.com/verum-lang/verum/tree/main/core-tests/storage/s3/signing) — Header- und vorab signierte GET-Vektoren, sitzungssigniertes binäres PUT und ungültige Signatur-Eingaben; Inventarstatus ist `unverified`. |

## Adapter-Vertrag für neue Backends {#adapter-contract-for-new-backends}

1. Fügen Sie `core/storage/<backend>/` mit `mod.vr` hinzu.
2. Implementieren Sie `ObjectStore` für `<Backend>Adapter`.
3. Bilden Sie Backend-native Fehler auf `StorageError`-Varianten ab. Verwenden Sie
   `StorageError.Backend(msg)` für nicht abbildbare Fälle — niemals stillschweigend
   verschlucken.
4. Stellen Sie fortsetzungsbasierte Paginierung über `ListPage.next_token` bereit;
   ein vollständiger Backend-List-Aufruf pro `list()`-Aufruf. Puffern Sie NIEMALS
   die gesamte Schlüsselmenge serverseitig.
5. Fügen Sie einen Regressionstest unter `core-tests/storage/<backend>/` hinzu,
   der die gesamte Protokolloberfläche gegen einen Backend-Stub testet, der sowohl
   erfolgreiche Antworten als auch Dienstfehler zurückgibt.
