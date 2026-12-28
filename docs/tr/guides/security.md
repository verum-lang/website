---
sidebar_position: 6
title: "Güvenlik"
description: "Güvenli Verum programları oluşturma — ve dikkat edilmesi gerekenler."
locale: "tr"
canonicalId: "guides/security"
canonicalSha256: "d41fbed87df95440"
slug: "/tr/docs/guides/security"
---

# Güvenlik {#security}

Verum’un tür sistemi ve doğrulama hattı bütün güvenlik açığı
sınıflarını ortadan kaldırır. Bu kılavuz araçları ve kalan riskleri
inceler.

:::caution{title="Bu kılavuzun önerdikleri ve bu derlemenin çalıştırdıkları"}

Tablo, her ilkel için kullanılabilir yürütme katmanlarını listeler.

| Burada önerilen | Bu derlemedeki durumu |
|---|---|
| ML-DSA imzaları, ML-KEM-768 değişimi | `core.security.pq` içindeki saf Verum FIPS 203 / 204 / 205 uygulamaları (algoritma başına hedef yürütme katmanını doğrulayın). |
| X25519 anahtar değişimi | Açık anahtar türetme ve paylaşılan gizli anahtar hesaplaması yorumlayıcıda çalışır. Bu genel çağrıların yerel derlemesi sabit dizi alçaltma sırasında durabilir. |
| HKDF, HMAC, SHA-2 | Saf Verum; yorumlayıcı altında doğrulanmıştır; yerel AOT yürütmesinin sabit dizi alçaltma sınırlamaları vardır. |
| AES-128 / AES-256 blok şifresi | Hem Katman 0 hem Katman 1 AOT üzerinde FIPS-197 vektörlerine karşı doğrulanmıştır. |
| ChaCha20, Poly1305, AEAD’ler | Saf Verum; yorumlayıcı altında doğrulanmıştır; yerel AOT yürütmesinin sabit dizi alçaltma sınırlamaları vardır. |

Dolayısıyla AEAD tavsiyesi tasarımda geçerlidir ve bugün yalnızca
`verum run` altında çalışmaktadır. Buradaki herhangi bir satıra göre
planlama yapmadan önce [`security/overview`](/tr/docs/stdlib/security/overview)
sayfasını kontrol edin — ilkel başına ölçümü içerir ve hatalar
kapandıkça güncellenir.

:::

## Verum’un yapı gereği önledikleri {#what-verum-prevents-by-construction}

| Sınıf | Mekanizma |
|---|---|
| Serbest bırakma sonrası kullanım (use-after-free) | [CBGR](/tr/docs/language/cbgr) nesil denetimleri |
| Çift serbest bırakma | CBGR geçerli nesli izler |
| Boş (null) referans çözme | `null` yok; `Maybe<T>` işlemeyi zorunlu kılar |
| Arabellek taşması | Sınır denetimli dizinleme; aralık içinde olduğunu kanıtlayan iyileştirme türleri |
| Tam sayı taşması | Açık `checked_*` / `saturating_*` / `wrapping_*` API’leri |
| Başlatılmamış bellek okuma | `MaybeUninit<T>` + kaçış denetimi |
| Tür karışıklığı | Adsal (nominal) türler; açık dönüşümler |
| Veri yarışları | `Send` / `Sync` derleme zamanında iş parçacığı güvenliğini zorunlu kılar |
| Kabuk komutu enjeksiyonu | `sh#"..."` ara değerlenmiş argümanları otomatik kaçar; `Command.new(...).arg(...)` kabuk ayrıştırmasından kaçınır |
| SQL / HTML enjeksiyonu | Parametreli sorgu API'leri (`core.database`) ve açık HTML kodlayıcıları (varsayılan CLI hattında yalnızca `json#` ve `sh#` ayrıştırma zamanı denetimleri yapar) |
| Seri kaldırma uyumsuzluğu | İyileştirme türleriyle birleştirilmiş açık `Deserialize` gerçeklenimleri |
| Doğrulanmamış kullanıcı girdisi | İyileştirme türleri sınırlarda doğrulamayı zorunlu kılar |

## Hâlâ disiplin gerektirenler {#what-still-requires-discipline}

- **Kriptografik doğruluk** — [`core.security`](/tr/docs/stdlib/security/overview)
  altındaki incelenmiş standart kütüphane kripto ilkellerini kullanın:
  kimlik doğrulamalı şifreleme için [`aead`](/tr/docs/stdlib/security/aead),
  X25519 için [`ecc`](/tr/docs/stdlib/security/ecc), ML-KEM / ML-DSA
  için [`pq`](/tr/docs/stdlib/security/pq), HKDF için [`kdf`](/tr/docs/stdlib/security/kdf).
  Kendi ilkellerinizi yazmayın — yanlış kip seçmek veya etiketleri
  kırpmak güvenliği felaket derecede zayıflatır.
- **Sabit zamanlı kod** — derleyici varsayılan olarak yan kanal
  dayanıklılığı garanti etmez. Standart kütüphane kripto ilkelleri yapı
  gereği sabit zamanlıdır ve herhangi bir gizli bayt karşılaştırması için
  [`core.subtle.constant_time.constant_time_eq`](/tr/docs/stdlib/subtle)
  zorunludur. Kendi kodunuzda gizli baytlar üzerinde dallanma yapmayın.
- **Tedarik zinciri güveni** — cog imzaları ve danışma bildirimleri için
  [güven modeline](/tr/docs/tooling/cog-packages#trust-model) bakın.
- **Kaynak tükenmesi** — bellek, açık dosya tanımlayıcıları, görev
  kuyrukları üzerinden DoS. Sınırlı kanallar, semaforlar, `nursery`
  limitleri kullanın.
- **İş mantığı hataları** — doğrulama *yazdığınızı* kanıtlar; belirtim
  yanlışsa kanıt yardımcı olmaz. Doğrulanmış kodu iyi testlerle
  eşleştirin.

## Pratik kontrol listesi {#practical-checklist}

### Girdiler {#inputs}

- Tüm harici girdiler iyileştirme türleriyle birlikte açık `Deserialize`
  gerçeklenimleri üzerinden veya keyfi JSON biçimleri için `Data` + açık
  doğrulama ile ayrıştırılır.
- Düzenli ifadeleri `core.text.regex` üzerinden açıkça doğrulayın (varsayılan
  CLI hattı `rx#` doğrulamasını otomatik olarak çalıştırmaz).
- Güvenilmeyen metni SQL dizgelerine eklemek yerine `core.database` üzerinden
  parametreli sorgular kullanın.
- Kabuk komutlarını `Command.new(...).arg(...)` veya `sh#"..."` etiketli
  değişmezleri (ara değerlenen değerleri otomatik kaçar) üzerinden
  çalıştırın — asla metin birleştirme yapmayın.
- HTML işlemeden önce güvenilmeyen metni açıkça kaçışlayın.

### Sabit zamanlı denetimler ve gizli veri silme örneği {#constant-time-and-zeroize-example}

```verum
mount core.subtle.constant_time.constant_time_eq;
mount core.subtle.zeroize.secure_zero;

fn verify_mac(expected: &[Byte], candidate: &[Byte]) -> Bool {
    constant_time_eq(expected, candidate)
}

fn main() {
    let mut key_material: [Byte; 4] = [0xAA_u8, 0xBB_u8, 0xCC_u8, 0xDD_u8];
    let probe: [Byte; 4] = [0xAA_u8, 0xBB_u8, 0xCC_u8, 0xDD_u8];
    assert(verify_mac(&key_material[..], &probe[..]));
    secure_zero(&mut key_material[..]);
    assert_eq(key_material[0], 0_u8);
}
```

### Kimlik doğrulama / yetkilendirme {#authentication-authorisation}

- Hassas işlemler `using [Auth]` gerektirir — genel kimlik doğrulama
  yoktur.
- Yetenek kısıtlı türler kullanın: yazmaması gereken görünümler için
  `Database with [Read]`.
- [`security.labels`](/tr/docs/stdlib/security/labels) çalışma zamanı
  sınıflandırma etiketleri ve açık karşılaştırmalar sağlar. Bir etiket
  karşılaştırmasının sonucunu uygulama politikanızda uygulayın; bir
  değeri `Labeled<T>` içine sarmalamak nereye akabileceğini otomatik
  olarak kısıtlamaz.

- İş yükü kimliği (K8s / çoklu küme / çoklu bulut) —
  [`security.spiffe`](/tr/docs/stdlib/security/spiffe) size otomatik
  döndürmeli SPIFFE-ID tabanlı mTLS sağlar.

### Gizli veriler {#secrets}

- Gizli verileri günlüklerden ve genel yanıtlardan uzak tutun. Çalışma
  zamanı `Labeled<T>` etiketleri günlükçünün hassas veriyi reddetmesini
  sağlamaz.
- Anahtar materyali tutan türler için, serbest bırakmadan önce
  [`core.subtle.zeroize`](/tr/docs/stdlib/subtle) kullanarak arabelleği
  sıfırlamak üzere `Drop` uygulayın (bayt dilimleri için `secure_zero`,
  `Text` için `secure_zero_text`).
- Gizli verileri ortam değişkenlerinden değil adanmış bir depodan çekin:
  [`security.secrets`](/tr/docs/stdlib/security/secrets) üzerinden
  HashiCorp Vault, AWS Secrets Manager veya GCP Secret Manager.
- Diskteki düz metin yerine ortam değişkenleri; bir depo mevcut
  olmadığında ortam değişkenleri yerine konteyner gizli verileri.

### Kriptografi {#crypto}

- **Kimlik doğrulamalı şifreleme** — AEAD katmanını kullanın:
  [AES-128/256-GCM veya ChaCha20-Poly1305](/tr/docs/stdlib/security/aead).
  Asla ham AES / ham ChaCha20 kullanmayın — bunlarda kimlik doğrulama
  yoktur.
- **İmzalar** — kuantum sonrası imzalama için
  [ML-DSA (kuantum sonrası)](/tr/docs/stdlib/security/pq); klasik ve
  eski sistemlerle birlikte çalışabilirlik için saf Verum
  [Ed25519 ve ECDSA-P256](/tr/docs/stdlib/security/ecc).
- **Anahtar değişimi** — PQ-hibrit için
  [ML-KEM-768](/tr/docs/stdlib/security/pq) ile eşleştirilmiş
  [X25519](/tr/docs/stdlib/security/ecc), TLS 1.3 / QUIC varsayılanıdır.
- **KDF’ler** — yüksek entropili IKM’den anahtar türetme için
  [HKDF-SHA-256 / -SHA-384 / -SHA-512](/tr/docs/stdlib/security/kdf).
  [Argon2id arayüzü](/tr/docs/stdlib/security/auth-primitives#argon2id-support)
  profilleri doğrular, ancak türetme işlevi
  `PasswordHashError.UnsupportedBackend` döndürür.
- **MAC’ler** — çerez imzalama / belirteç MAC’leri için doğru varsayılan
  [HMAC-SHA-256](/tr/docs/stdlib/mac)’dır. Etiketleri her zaman `==`
  ile değil `constant_time_eq` ile doğrulayın.
- Önce sıfırlama yapmadan `[Byte; N]` ile diğer türler arasında
  **asla** `unsafe` tür dönüştürme yapmayın.

### Ağ {#network}

- **Yalnızca TLS 1.3.** Verum’un [`core.net.tls13`](/tr/docs/stdlib/net/tls/)
  altındaki saf Verum TLS yığını tasarım gereği yalnızca 1.3’tür;
  `tls12_fallback` bayrağı yoktur. İstemciler `ServerHello.random`
  içindeki RFC 8446 §4.1.3 sürüm düşürme nöbetçilerini
  (`"DOWNGRD\x01"` / `"DOWNGRD\x00"`) algılar ve `ProtocolVersion` ile
  sonlandırır.
- Sistem güven deposunu açıkça yükleyin:
  `ClientOptions.with_system_trust()` (H3) veya
  `QuicClientOptions.with_system_trust()` — her ikisi de
  `TrustStore.system()`’ı sarmalar ve başarısız olan macOS / Windows arka
  uçlarında belirlenimci olarak boş bir depoya geri döner.
- Sertifika sabitleme: sabitlenmiş DER zincirlerinizden
  `TrustStore.from_der(&[...])` üzerinden bir `TrustStore` oluşturun ve
  bunu TLS 1.3 el sıkışma `ClientConfig` yapılandırmanızda ayarlayın
  (`ClientOptions` ve `QuicClientOptions` türlerinin bugün `trust` ve
  `verify_hostname` alanlarını özel tuttuğunu ve genel güven oluşturucusu
  olarak `with_system_trust()` yöntemini sunduğunu unutmayın).
- Ana bilgisayar adı doğrulaması — RFC 6125 §6.4 SAN eşleştirmesi
  üzerinden `ClientOptions` / `QuicClientOptions` içinde varsayılan
  olarak etkindir (`verify_hostname: true`). CN geri dönüşü
  **desteklenmez** (kullanımdan kaldırılmıştır).
- [QUIC](/tr/docs/stdlib/net/quic/), yol doğrulaması tamamlanmadan önce
  alınan baytların 3×’i ile anti-amplifikasyon sınırlandırılmıştır (§21.1);
  yapılandırma gerekmez — sınır doğrudan `path.vr` içinde uygulanır.
- Gelen trafiği hız sınırlayın: eşzamanlı bağlantılar için `Semaphore`,
  IP başına aktarım hızı için sızıntılı kova (leaky bucket).

### Eşzamanlılık {#concurrency}

- Görev ağaçlarını sınırlamak için `on_error: cancel_all` ile `nursery`
  kullanın.
- Kuyruk derinliğini sınırlamak için sınırlı kanallar (`bounded(N)`).
- Değiştirilebilir paylaşılan durumdan kaçının; ileti aktarımını
  tercih edin.
- `@verify(static)`, `Send` / `Sync` ihlallerini derleme zamanında
  yakalar.

### FFI {#ffi}

- Her `extern "C"` bloğu bir sınır sözleşmesiyle (`requires`, `ensures`,
  `memory_effects`, `thread_safe`, `errors_via`, `@ownership`) birlikte
  gelir.
- Girdi işaretçileri: boş olmadığını doğrulayın, uzunluk sınırını
  denetleyin.
- Çıktı işaretçileri: hatayla dönülüyorsa dönmeden önce sıfırlayın.
- Sınırı geçen metinler: `Text.from_utf8` — `Result<Text, Utf8Error>`
  döndürür, böylece geçersiz girdi ele aldığınız bir değer olur.

### Doğrulama {#verification}

- Güvenlik açısından kritik kod: `@verify(thorough)`.
- Güvenlik açısından kritik yardımcı teoremler: kanıt terimiyle
  `@verify(certified)`.
- Kriptografi, kimlik doğrulama veya ham belleğe dokunan her modül için
  CI’da `@verify(certified)`.

## Denetim {#auditing}

```bash
verum audit                      # bağımlılıkları danışma veritabanına karşı tara
verum analyze --context          # işlev başına yetenek bağlam yüzeyi
verum analyze --escape           # referans katmanı dağılımı
verum analyze --refinement       # iyileştirme / doğrulama kapsamı
verum analyze --all              # tek geçişte her şey
verum smt-stats                  # son derlemeden çözücü yönlendirme istatistikleri
```

## Güvenlik açıklarını bildirme {#reporting-vulnerabilities}

Verum’un kendisindeki güvenlik sorunları için: bir PoC ile
`security@verum-lang.org` adresine e-posta gönderin. Ekip 90 günlük
koordineli açıklama politikasını izler.

## Ayrıca bakınız {#see-also}

- **[güvenlik standart kütüphanesi](/tr/docs/stdlib/security)** — etiketler, bölgeler.
- **[Araçlar → cog paketleri → güven](/tr/docs/tooling/cog-packages#trust-model)** — tedarik zinciri güveni.
- **[Doğrulama → kapsamlı strateji](/tr/docs/verification/smt-routing#verify-thorough-verify-reliable-portfolio)** — çözücü çapraz doğrulaması.
- **[FFI](/tr/docs/language/ffi)** — sınır sözleşmeleri.
