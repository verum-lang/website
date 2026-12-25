---
title: encoding
description: "Veri kodlama ve serileştirme (JSON, JSONB, BSON, CBOR, MessagePack, Base64/32/58, hex, PEM, JCS, JSON Pointer, JSON Patch, varint, DER)"
status: regression-only
locale: "tr"
canonicalId: "stdlib/encoding"
canonicalSha256: "2f519de453f15bb4"
slug: "/tr/docs/stdlib/encoding"
---

# `core.encoding` {#core-encoding}

**Katman 4.7 — Veri kodlama ve serileştirme**

Üretim kodlarının tipik olarak başvurduğu her aktarım (wire) biçimi
için saf Verum kodlayıcıları ve çözücüleri. Modül; metinsel kodlamaları
(JSON, Base64/32/58, hex, PEM), ikili aktarım biçimlerini (CBOR,
MessagePack, DER, varint) ve bunların üzerine katmanlanan
birlikte çalışabilirlik açısından kritik «kanonik» / «işaretçi»
alt biçimlerini kapsar.

## Alt modüller {#submodules}

| Alt modül | Amaç | Kaynak |
|-----------|------|--------|
| `encoding.json` | `JsonValue` içine JSON ayrıştırma ve serileştirme | RFC 8259 |
| `encoding.jsonb` | Sürüm ön ekli ikili JSON zarfı | `core.encoding.jsonb` |
| `encoding.value` | JSON ile paylaşılan `Value` türü arasında dönüştürme | `core.encoding.value` |
| `encoding.jcs` | JSON Kanonikleştirme Şeması (imzalama için belirlenimci) | RFC 8785 |
| `encoding.json_pointer` | JSON alt değer araması için yol sözdizimi | RFC 6901 |
| `encoding.json_patch` | JSON Patch belge dönüşümleri | RFC 6902 |
| `encoding.bson` | İkili JSON belge kodlayıcısı/çözücüsü | BSON v1.1 |
| `encoding.cbor` | Özlü İkili Nesne Gösterimi (Concise Binary Object Representation) | RFC 8949 |
| `encoding.msgpack` | MessagePack ikili kodlayıcı/çözücü | spec.md |
| `encoding.base64` | Base64 (+ URL güvenli varyant) | RFC 4648 §4 / §5 |
| `encoding.base32` | Base32 (büyük/küçük harfe duyarsız, artan bit doğrulaması) | RFC 4648 §6 |
| `encoding.base58` | Bitcoin tarzı Base58 + Base58Check | Satoshi |
| `encoding.hex` | Küçük harfli onaltılık kodlayıcı + çözücü | RFC 4648 §8 |
| `encoding.pem` | DER ikili blokları için PEM metinsel zarfı | RFC 7468 |
| `encoding.varint` | SQLite 1–9 baytlık varint'ler ve QUIC 1/2/4/8 baytlık varint'ler | sqlite.org / RFC 9000 §16 |
| `encoding.der` | ASN.1 Ayırt Edici Kodlama Kuralları (DER) | X.690 |

**LEB128** (Protocol Buffers tarzı, little-endian) burada yinelenmek
yerine kendi aktarım biçiminin yanında, `core.protobuf.wire`
konumunda yer alır.

## `json` {#json}

```verum
mount core.encoding.json.*;

public type JsonValue is
      JsonNull
    | JsonBool(Bool)
    | JsonInt(Int)
    | JsonFloat(Float)
    | JsonString(Text)
    | JsonArray(List<JsonValue>)
    | JsonObject(Map<Text, JsonValue>);

public type JsonMap is Map<Text, JsonValue>;

public fn parse(source: &Text) -> Result<JsonValue, JsonError>;
public fn parse_strict(source: &Text, max_bytes: Int) -> Result<JsonValue, JsonError>;
public fn parse_value(source: &Text) -> Result<JsonValue, JsonError>;
public fn decode_bytes(source: &[Byte]) -> Result<JsonValue, JsonError>;
public fn stringify(value: &JsonValue) -> Text;
public fn stringify_pretty(value: &JsonValue) -> Text;
```

`JsonValue`, `PartialEq` protokolünü gerçekler. Diziler öğe öğe sırayla
karşılaştırılır. Nesneler, ekleme sırasından bağımsız olarak anahtarlarını
ve karşılık gelen değerlerini karşılaştırır. Dizgeler Unicode içeriklerine
göre karşılaştırılır. JSON Patch `test` işlemi de aynı karşılaştırmayı
kullanır. [RFC 6902 §4.6](https://www.rfc-editor.org/rfc/rfc6902#section-4.6).

`JsonInt` ve `JsonFloat`, aynı sayıyı temsil ettiklerinde eşit olarak
karşılaştırılır. Örneğin, `9007199254740993` tamsayısı `9007199254740992.0`
binary64 değerinden farklıdır. Doğrudan oluşturulan bir
`JsonFloat(Float.nan())`, bir dizinin veya nesnenin içinde dahi olsa
kendisine eşit değildir. JSON değerlerini karşılaştıran genel (generic)
kodlar `PartialEq` gerektirebilir.

`parse` tam bir belgeyi okur; sondaki fazladan içeriği, yorumları,
sondaki virgülleri ve tek tırnaklı dizgeleri reddeder. Yinelenen nesne
anahtarları son değeri korur. `decode`, `parse` için bir takma addır;
`encode` ise `stringify` için bir takma addır.

`parse_strict`, çağıran tarafından sağlanan bir bayt sınırı ekler ve
aynı nesnede `"name"` ve `"\u006eame"` gibi yazılışlar dahil olmak
üzere yinelenen çözümlenmiş anahtarları `DuplicateKey` ile reddeder.
Bu kuralı iç içe nesnelere de uygular; aynı anahtarın ayrı nesnelerde
bulunmasına izin verilir. Sınır, JSON dizgelerini veya kapsayıcılarını
oluşturmadan önce boşluklar ve kaçış dizileri dahil tüm UTF-8 kaynağını
sayar. Sınırı aşan bir belge `DocumentTooLarge` döndürür; negatif bir
sınır `InvalidLimit` döndürür. Sıfır sınırı boş olmayan hiçbir belgeyi
kabul etmez.

Her iki tam belge ayrıştırıcısı da ayrıştırıcının iç içe geçme, dizge
ve koleksiyon sınırlarını korur. `parse_value` tek bir değer okur ve
sondaki içeriğe izin verir; ancak ne kalan girdiyi ne de bir göreli
konumu (offset) döndürür. Artımlı bir olay ayrıştırıcısı değildir.

Ayrıştırma, sahiplenilmiş bir değer ağacı oluşturur. Dizgeler `Text`
depolamasını; diziler ve nesneler ise `List` ve `Map` depolamasını
kullanır. Ayrıştırıcının sıfır ayırma (zero-allocation) garantisi yoktur.
Sonucu her zaman `JsonValue` olur: bir kayıt ek açıklaması veya
`@derive(Deserialize)` ayrıştırıcının dönüş türünü değiştirmez. Açık alan
doğrulaması için [JSON tarif kitabına](/tr/docs/cookbook/json) bakın.

`decode_bytes`, `parse` işlevini çağırmadan önce `Text.from_utf8_lossy`
ile metin oluşturur. Geçersiz UTF-8'in reddedilmesi gerektiğinde,
`parse_strict` çağrısından önce baytları `Text.from_utf8` ile doğrulayın
ve bu hatayı işleyin.

`stringify`, bir `Text` içinde sıkışık çıktı oluşturur; `stringify_pretty`
sabit iki boşluklu girintileme kullanır. İkisi de bir yazıcı havuzu
(writer sink) veya biçimlendirme seçenekleri kabul etmez. Nesne üyeleri,
kanonik anahtar sıralaması olmaksızın eşlem (map) yineleme sırasını
izler. Serileştirmeden önce kayan noktalı değerlerin sonluluğunu denetleyin;
serileştirici bir doğrulama hatası sonucu olmaksızın `Text` döndürür.

`JsonError`; `kind`, `message`, `line`, `column` ve `byte_offset`
alanlarını sunar. Ayrıştırıcı satırları ve sütunları birden başlar. Bir
sütun, satırının başından itibaren UTF-8 baytlarını sayar. Bayt göreli
konumu sıfırdan başlar ve tüm girdinin başından itibaren sayar. Yinelenen
anahtar tanılaması, yinelenen anahtarın açılış tırnağını işaret eder.
Girdinin sonundaki bir hata, girdi uzunluğuna eşit bir göreli konuma
sahip olabilir.

Çağıranlar bu tanılama kayıtlarını oluşturabilir ve güncelleyebilir.
Uygulama alan doğrulaması kendi kuralları için ayrı tanılamalar
kullanabilir. Genel imzalar ve ayrıştırıcı davranışı
[`core/encoding/json.vr`](https://github.com/verum-lang/verum/blob/main/core/encoding/json.vr)
içinde tanımlanmıştır.

## `value` {#value}

`from_json(&json)`, JSON nesnelerini kaynak eşlemin yineleme sırasıyla
`VMap` girdilerine dönüştürür. İç içe nesneler ve diziler içeriklerini
korur. `to_json(&value)` bir `Result` döndürür ve baytlar, UUID'ler,
decimal128 değerleri, zaman damgaları ve uzantı değerleri için bir
dönüştürme hatası raporlar.

Bir `VMap` bir nesne adını yinelerse `to_json`, `CeDuplicateMapKey(name)`
döndürür. JSONB `encode_value` işlevi bu hatayı `JbeBadValue` içinde
taşır. `to_json_lossy`, yinelenen her ad için son değeri saklar.
`to_json_lossy(&value)`, zaman damgalarını tamsayı milisaniye olarak
temsil eder. İkili veriyi `bytes:`, `uuid:`, `decimal:` veya `ext(tag):`
ön ekiyle küçük harfli onaltılık olarak yazar. Örneğin,
`[0_u8, 15_u8, 160_u8, 255_u8]` baytları `"bytes:000fa0ff"` JSON
dizgesini üretir.

## `base64` {#base64}

```verum
mount core.encoding.base64.*;

public fn encode(input: &[Byte]) -> Text;              // RFC 4648 §4
public fn encode_url(input: &[Byte]) -> Text;          // §5 URL-safe alphabet
public fn decode(input: &Text) -> Result<List<Byte>, Base64Error>;
public fn decode_url(input: &Text) -> Result<List<Byte>, Base64Error>;
```

Varsayılan kodlayıcı `=` dolgusu (padding) üretir. URL güvenli varyant,
`+/` yerine `-_` kullanır ve dolguyu atlar (web dostu).

### Kanoniklik {#canonicality}

Her iki çözücü de RFC 4648 §3.5 artan bit kuralını uygular: son
karakterin kullanılmayan alt bitleri sıfır olmalıdır. İkisi de
kanonik olmayan dolgu biçimlerini reddeder — aynı baytlara çözümlenen
birden fazla farklı girdi, JWT / yetki belirteci eşitlik denetimleri
için bir değiştirilebilirlik (malleability) yüzeyi oluşturduğundan,
çözücüler kanonik olmayan dolguyu `Base64Error.InvalidPadding` olarak
ele alır:

| `n % 4` | Standart `decode` | URL güvenli `decode_url` |
|---------|-------------------|--------------------------|
| 0 | kabul edilir (tam blok) | kabul edilir |
| 1 | `InvalidLength` | `InvalidLength` (sarkan kuyruk) |
| 2 | `==` gerektirir (`AABB==`); `AA`'yı reddeder | `AA` (dolgusuz) **veya** `AA==` kabul eder; `AA=`'yı reddeder (ara biçim) |
| 3 | `=` gerektirir (`AAA=`); `AAA`'yı reddeder | `AAA` (dolgusuz) **veya** `AAA=` kabul eder; `AAA==`'yı reddeder |

Hatalı biçimlendirilmiş dolgu şekillerine sahip (örneğin `AA=` veya
`AAA==`) URL güvenli girdi `InvalidPadding` ile reddedilir.

## `hex` {#hex}

```verum
mount core.encoding.hex.*;

public fn encode(input: &[Byte]) -> Text;                 // lowercase
public fn decode(input: &Text) -> Result<List<Byte>, HexError>;
```

Büyük/küçük harfe duyarsız çözücü, küçük harfli kodlayıcı (RFC 4648 §8
ile uyumlu).

## `varint` — SQLite tarzı {#varint-sqlite-style}

```verum
mount core.encoding.varint.*;

public fn sqlite_encoded_len(value: Int64) -> Int;
public fn sqlite_encode_into(out: &mut List<Byte>, value: Int64) -> Int;
public fn sqlite_encode(value: Int64) -> List<Byte>;
public fn sqlite_decode(buf: &[Byte], start: Int) -> Result<(Int64, Int), VarintError>;
public fn sqlite_decode_first(buf: &[Byte]) -> Result<(Int64, Int), VarintError>;
public fn sqlite_skip(buf: &[Byte], start: Int) -> Result<Int, VarintError>;
```

SQLite dosya biçimi boyunca kullanılan big-endian 1–9 baytlık biçim
("Varint" başlığı altında [sqlite.org/fileformat2.html](https://www.sqlite.org/fileformat2.html)
adresine bakın). 1–8. baytlar 7 veri biti + MSB'de devam biti taşır;
9. bayt (varsa) devam biti olmaksızın kalan 8 biti tutar. Tam işaretli
i64 aralığı kapsanır — önce zig-zag yapan LEB128'in aksine negatif
değerlerin en üst biti her zaman ayarlı olduğundan 9 baytlık biçimi
kullanırlar.

Hatalar (`VarintErrorKind`):

| Tür | Ne zaman |
|-----|----------|
| `Truncated` | Girdi arabelleği varint ortasında veya 9. bayttan önce sona erer |
| `Overflow` | Gelecekteki uzantılar için ayrılmıştır; hiçbir i64 girdisi bunu tetiklemez |

## `jcs` — JSON Kanonikleştirme Şeması (RFC 8785) {#jcs-json-canonicalization-scheme-rfc-8785}

`canonicalize_str`, benzersiz JSON üye adları gerektirir. Yazılışlardan
biri Unicode kaçışı kullansa bile yinelenen bir anahtar reddedilir.
Kanonik nesneler, iç içe nesneler dahil olmak üzere üye adlarını
UTF-16 kod birimlerine göre sıralar.

```verum
mount core.encoding.jcs.{canonicalize_value, canonicalize_str};

public fn canonicalize_value(v: &JsonValue) -> Result<Text, JcsError>;
public fn canonicalize_str(input: &Text) -> Result<Text, JcsError>;
```

İmzalama iş akışlarının gerektirdiği belirlenimci JSON serileştirmesi —
eşlem anahtarı ekleme sırasından bağımsız olarak bayt düzeyinde özdeş
çıktı, böylece imzalayan ve doğrulayan aynı girdiyi üretir.

| Kural | §   | Etki |
| ----- | --- | ---- |
| Anahtarlar UTF-16 kod birimine göre sıralanır | 3.2.3 | `{"b":1,"a":2}` → `{"a":2,"b":1}` |
| Boşluk yok | 3.2.4 | sıkışık biçim |
| Tamsayı değerli kayan noktalar daraltılır | 3.2.2.1 | `1.0` → `1` |
| En az dizge kaçışı | 3.2.1 | yalnızca `"`, `\`, U+0000..U+001F |

JWS-on-JSON, W3C Doğrulanabilir Kimlik Bilgileri (Verifiable Credentials),
DID'ler, Matrix oda olayları ve imzalı derleme bildirimleri tarafından
kullanılır.

```verum
let canonical = jcs.canonicalize_str(&raw_json)?;
let digest = sha256(canonical.as_bytes());
```

Astral düzlem karakterleri (U+10000+), sıralama düzeninin diğer JCS
gerçeklenimleri tarafından kullanılan `JSON.stringify(sorted)` biçimiyle
eşleşmesi için karşılaştırmadan önce UTF-16 vekil çiftlerine (surrogate
pairs) çözümlenir. `NaN` / ±Inf değerleri `UnsupportedValue` döndürür —
JSON bunları temsil edemez.

## `json_pointer` — JSON Pointer (RFC 6901) {#jsonpointer-json-pointer-rfc-6901}

```verum
mount core.encoding.json_pointer.{
    JsonPointer, parse, format_json_pointer, resolve,
};

public fn parse(s: &Text) -> Result<JsonPointer, JsonPointerError>;
public fn format_json_pointer(p: &JsonPointer) -> Text;
public fn resolve(p: &JsonPointer, doc: &JsonValue) -> Maybe<JsonValue>;
```

Bir JSON belgesi içindeki belirli bir alt değere başvurmak için yol
sözdizimi. JSON Patch (RFC 6902), OpenAPI `$ref`, JSON Schema gezinmesi
ve CRDT işlemsel dönüşümlerinin temel yapı taşıdır.

| Belirteç | Örnek | Anlam |
| -------- | ----- | ----- |
| `""` | kök | tüm belge |
| `"/foo"` | `document["foo"]` | ada göre özellik |
| `"/foo/0"` | `document["foo"][0]` | dizi dizini |
| `"/a~1b"` | `document["a/b"]` | kaçışlı `/` |
| `"/m~0n"` | `document["m~n"]` | kaçışlı `~` |

Programatik oluşturma için oluşturucu (builder) API'si:

```verum
let p = JsonPointer.root()
    .push(Text.from("users"))
    .push(Text.from("0"))
    .push(Text.from("name"));
let s = json_pointer.format_json_pointer(&p);   // "/users/0/name"
```

## `cbor` — Özlü İkili Nesne Gösterimi (RFC 8949) {#cbor-concise-binary-object-representation-rfc-8949}

`CborValue.as_int()`, çözümlenen değer `Int` içine sığdığında her iki
CBOR tamsayı ana türü için de `Maybe.Some(Int)` döndürür. Diğer değer
türleri ve aralık dışı tamsayılar `Maybe.None` döndürür. Sıfırlık bir
negatif tamsayı yükü −1'i temsil eder.

```verum
mount core.encoding.cbor.{CborValue, encode, decode, encode_canonical};

public fn encode(v: &CborValue) -> List<Byte>;
public fn decode(bytes: &[Byte]) -> Result<CborValue, CborError>;
public fn encode_canonical(v: &CborValue) -> List<Byte>;   // §4.2
```

COSE (RFC 9052), CWT (RFC 8392), WebAuthn tasdiki, IoT / CoAP yükleri
ve Verum'un kendi standart kütüphane disk önbelleği başlığı tarafından
kullanılan kompakt, kendini açıklayan ikili biçim.

Tür kapsamı: işaretsiz/negatif tamsayılar, bayt dizgeleri, metin
dizgeleri, diziler, eşlemler, etiketli değerler, bool/null/undefined,
yarım/tek/çift duyarlıklı kayan noktalar. Çözücü hem belirli hem de
belirsiz uzunluklu biçimleri kabul eder; kodlayıcı (§4.1 önerisi uyarınca)
yalnızca belirli uzunluklu biçim üretir. f16/f32 yükleri bit düzeyinde
tam elle dönüştürme yoluyla f64'e genişletilir — kayan nokta dönüştürme
içsel işlevine (intrinsic) bağımlılığı yoktur.

Hatalı biçimlendirilmiş bir metin dizgesi `CborError.InvalidUtf8` döndürür.
Belirsiz uzunluklu bir metin dizgesinin her parçası eksiksiz Unicode
skalerleri içermelidir. Tek bir skalerin baytlarını parçalar arasına
bölmek de bu hatayı döndürür.

`encode_canonical`, belirlenimci imzalama için eşlem anahtarlarını
kodlanmış bayt-sözlüksel (byte-lex) sıraya göre sıralar (COSE'nin
gerektirdiği biçim).

## `msgpack` — MessagePack {#msgpack-messagepack}

```verum
mount core.encoding.msgpack.{MsgPackValue, encode, decode};
```

Redis RESP3, Pinterest MySQL bağdaştırıcısı, PyPy ve Erlang / Ruby /
Python msgpack kütüphaneleri tarafından kullanılan JSON'a ikili
alternatif. Tam tür kapsamı: nil / bool / int (en küçük kapsayıcı
kodlamasıyla u64 / i64 aralığı) / float32 / float64 / str / bin / array /
map / ext. Kodlayıcı her değer için en kompakt aktarım biçimini otomatik
olarak seçer; çözücü tüm sabit + 8/16/32 uzunluk varyantlarını işler.

İç içe geçme `MAX_MSGPACK_NESTING = 128` ile korunur; patolojik girdiler
yığını taşırmak yerine `NestingTooDeep` döndürür. Tam bir değerin
ardından gelen fazladan baytlar `TrailingBytes` döndürür — sessiz
kısmi ayrıştırma yapılmaz.

Hatalı biçimlendirilmiş bir dizge yükünün çözümlenmesi `MsgPackError.InvalidUtf8`
döndürür. İkili yükler 0xFF dahil keyfi baytları korur.

## `base32` — RFC 4648 §6 / §7 {#base32-rfc-4648-6-7}

```verum
mount core.encoding.base32.{
    encode, decode, decode_no_pad,                    // §6 standard alphabet
    encode_hex, decode_hex, decode_hex_no_pad,        // §7 ExtendedHex alphabet
};
```

Standart alfabe `A-Z` + `2-7`, çözümlemede büyük/küçük harfe duyarsız,
8 karakterin katına kadar `=` ile doldurulur. ExtendedHex alfabesi
`0-9` + `A-V` (NSEC3 özetlenmiş sahip adları tarafından kullanılır —
alttaki baytlarla sıralama düzenini korur).

### Kanoniklik {#canonicality-1}

Artan bit doğrulaması: son beşlinin (quintet) kullanılmayan alt bitleri
sıfır OLMALIDIR (sıfır değilse → `TrailingBits`). Bunun üzerine çözücüler
kanonik olmayan dolgu sayılarını da reddeder. RFC 4648 §6,
`pad ∈ {0, 1, 3, 4, 6}` (sırasıyla 5 / 4 / 3 / 2 / 1 bayt kodlama)
olarak sabitler; diğer sayılar bir saldırganın kullanılmayan gerçek
karakterleri değiştirerek aynı TOTP gizli anahtarı / onion adresi için
birden fazla farklı kodlama üretmesine olanak tanır. Çözücüler bunları
`Base32Error.InvalidLength(pad)` olarak yüzeye çıkarır:

| pad | Geçerli | Kodlanan bayt |
|-----|---------|---------------|
| 0 | evet | 5 (tam blok) |
| 1 | evet | 4 |
| 2 | **hayır** | kanonik değil |
| 3 | evet | 3 |
| 4 | evet | 2 |
| 5 | **hayır** | kanonik değil |
| 6 | evet | 1 |
| 7, 8 | **hayır** | kanonik değil |

`decode_no_pad` / `decode_hex_no_pad`, dolguyu düşüren QR kodu tarzı
girdileri kabul eder — TOTP gizli anahtar paylaşımında (Google
Authenticator) kullanılır. Sentezlenen dolgu her zaman kanonik kümeye
düşer, dolayısıyla aynı kapı uygulanır.

## `base58` — Bitcoin tarzı {#base58-bitcoin-style}

```verum
mount core.encoding.base58.{
    encode, decode, encode_check, decode_check, BASE58_ALPHABET,
};
```

Alfabe `123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz`
(kopyala-yapıştır sırasında insan kaynaklı karışıklığı önlemek için
`0`, `O`, `I`, `l` karakterlerini hariç tutar). Sıfır ön ek baytları
baştaki `1`lere eşlenir (klasik Bitcoin kuralı). `encode_check` /
`decode_check`, 4 baytlık bir çift-SHA256 soneki ekler — tek bir
karakterin değişmesinin geçme olasılığı $2^{-32}$'dir.

Eski Bitcoin adresleri (P2PKH / P2SH), Solana açık anahtarları, Stellar
StrKey, IPFS v0 CID'leri ve Monero alt adresleri tarafından kullanılır.

## `pem` — RFC 7468 {#pem-rfc-7468}

`core.encoding.pem` etiketli blokları kodlar ve çözümler. Her
`PemBlock` etiketini ve çözümlenmiş baytlarını sunar. `encode_block` ve
`encode_bundle`, Base64'ü 64 karakterde satır sonuyla sarar.

`decode_all` paketi doğrular ve her bloğu girdi sırasıyla döndürür.
`decode_one` da paketi doğrular ve ilk bloğunu döndürür. Artımlı
okumalar için `PemReader.new(&text)` ile bir `PemReader` oluşturun.
`next_block()` çağrılarının her biri bir blok, girdi sonu veya bir
`PemError` döndürür. Okuyucu her bloğu okurken önsöz (preamble) metnini
atlar ve eşleşen etiketleri, Base64 verisini ve boyut sınırlarını
denetler.

## `der` {#der}

`DerReader.peek_tag()`, bir sonraki ASN.1 etiketini döndürür ve imleci
korur. `read_tag_length()`, etiketi ve yük uzunluğunu döndürür ve ilk
yük baytına ilerler. Bir `Tag` hazır değerinin üç genel alanı vardır.
`class_` bir `TagClass` tutar, `constructed` yapılandırılmış bittir ve
`number` çözümlenmiş `UInt32` etiket numarasıdır.

`DerReader.new(input)`, girdi dilimini sahiplenilmiş bir bayt listesine
kopyalar. Okuyucunun mevcut bayt göreli konumunu gözlemlemek için
`position()` kullanın. Başka bir modüldeki bir ayrıştırıcı; `kind`,
`position` ve `message` alanlarıyla bir `DerError` kaydı oluşturabilir
ve bir çözücü hata döndürdüğünde bu alanları okuyabilir.

`read_utc_time()` ve `read_generalized_time()`, Gregoryen tarihini,
günün saatini ve sondaki UTC işaretçisini denetler. Ayrıştırılmış bir
`DerTime`, `unix_seconds()` sunar. 50 ile 99 arasındaki UTCTime yılları
1950–1999'a, 00 ile 49 arasındaki yıllar ise 2000–2049'a karşılık
gelir. 1970'ten önceki tarihler negatif Unix zaman damgaları üretir.
X.509 çağıranları her iki kapsayıcı uç noktayı okumak için
`CertValidity.unix_bounds()` kullanabilir.

`DerReader.skip_element()`, eksiksiz bir etiketi, uzunluğu ve yükü
tüketir. Kesilmiş bir öğe `DerError` döndürür. Çözümlenmiş bir
`BitString`, baytlarını ve son bayttaki kullanılmayan bit sayısını
döndüren bir `into_parts()` metoduna sahiptir.

## Örnek — JSON gidiş-dönüş {#example-json-round-trip}

```verum
mount core.encoding.json.{parse, stringify, JsonValue, JsonError};

fn round_trip() -> Result<Text, JsonError> {
    let raw = "{\"id\": 42, \"tags\": [\"a\", \"b\"]}";
    let value = parse(&raw)?;
    Result.Ok(stringify(&value))
}
```

## Örnek — taşıyıcı belirteç kodlaması {#example-bearer-token-encoding}

```verum
mount core.encoding.base64.encode_url;
mount core.hash.crypto.sha256.Sha256;

fn bearer_from_secret(secret: &[Byte]) -> Text {
    let digest = Sha256.digest(secret);
    encode_url(&digest)
}
```
