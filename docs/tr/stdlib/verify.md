---
sidebar_position: 32
title: verify
description: "Kullanıcı kodu için birinci sınıf doğrulama API'si — derleyici içi doğrulamayı ergonomik türler + makrolar + sorgular olarak Verum programlarına gömün."
status: regression-only
locale: "tr"
canonicalId: "stdlib/verify"
canonicalSha256: "ba29310b6e06fe1d"
slug: "/tr/docs/stdlib/verify"
---

# `core.verify` — Doğrulama gömme API'si {#core-verify-verification-embedding-api}

`core.verify`, doğrulamayı Verum programlarına gömmek için kullanıcıya
dönük giriş noktasıdır. Derleyicinin iç doğrulama iş hattının (SMT
dağıtımı, kanıt çıkarımı, çekirdek yeniden oynatma, sertifika dışa
aktarımı) standart kütüphane tamamlayıcısıdır.

## Tasarım felsefesi {#design-philosophy}

Doğrulama iş hattının sahibi derleyicidir; bu modül, kullanıcı kodunun
şu işlemleri yapabilmesi için onun üzerinde dar ve ergonomik bir API
sunar:

1. **Değer düzeyinde doğrulama çağırma** — `assert_verified!(x > 0)`,
   `@verify(proof)` anlambilimi altında derleme zamanında denetler.
2. **Türlerde doğrulama-durumu tanıkları taşıma** — `Verified<T>` /
   `Proven<P>` ek açıklamaları "bu değerin P'yi sağladığı
   kanıtlanmıştır" bilgisini kodlar.
3. **Geçerli doğrulama düzeyini / stratejisini sorgulama** — kanıt
   düzeyine karşı çalışma zamanı düzeyinde farklı davranması gereken
   kütüphane kodları buna göre dallanabilir.
4. **Değer konumunda doğrulama yönergeleri ekleme** — kullanıcı kodundan
   birleştirilebilen `@verify(strategy)` / `@trigger(pattern)` /
   öznitelikler.

## Düzen {#layout}

| Dosya | İçeriği |
|---|---|
| `mod.vr` | yeniden dışa aktarımlar + kullanıcıya dönük yüzey |
| `level.vr` | `VerificationLevel` numaralandırması + düzey-duyarlı yüklemler |
| `attempt.vr` | `ProofAttempt` / `VerificationOutcome` + ilke dağıtımı ve sonuç yüklemleri |
| `certificate.vr` | kanıt sertifikaları (`Certificate`, `SerializedCertificate`) |
| `coherence.vr` | gerçekleme-tutarlılık denetimleri (örtüşme, yetim kuralı) |
| `kernel_v0/` | önyükleme kural bildirimleri ve denetlenmiş türetim kurucuları |
| `kernel_soundness/` | meta-teorem kayıt defteri — çekirdek kurallarının kendi sağlamlık kanıtları |
| `codegen_soundness/` | meta-teorem kayıt defteri — kod üretimi geçişlerinin sağlamlık kanıtları |
| `separation_soundness/` | meta-teorem kayıt defteri — ayrım mantığı (separation-logic) sağlamlığı |
| `kernel_self_soundness/` | meta-teorem kayıt defteri — çekirdeğin kendi kendine sağlamlığı |
| `proof_term_examples/` | kanonik kanıt terimleri külliyatı |

## Doğrulama düzeyleri {#verification-levels}

```verum
// Dört değil, tek bir sıra sayısı (ordinal) merdiveninde on iki düzey. `Off` yoktur:
// `Runtime` (ν = 0) tabandır ve yine de denetler — dinamik olarak.
public type VerificationLevel is
    | Runtime          // ν = 0     — dinamik denetim
    | Static           // ν = 1     — veri akışı / CBGR / sabit katlama
    | Fast             // ν = 2     — sınırlı tek çözücülü SMT
    | Formal           // ν = ω     — tam SMT portföyü
    | Proof            // ν = ω+1   — taktik kanıtı + çekirdek yeniden denetimi
    | Thorough         // ν = ω·2   — biçimsel + değişmez yükümlülükleri
    | Reliable         // ν = ω·2+1 — kapsamlı + çapraz çözücü uzlaşması
    | Certified        // ν = ω·2+2 — güvenilir + sertifika dışa aktarımı
    | CoherentStatic   // ν = ω·2+3 — α-sertifika + sembolik ε-iddiası
    | CoherentRuntime  // ν = ω·2+4 — α-sertifika + çalışma zamanı ε-izleyicisi
    | Coherent         // ν = ω·2+5 — α/ε çift yönlü denetim
    | Synthesize;      // ν ≤ ω·3+1 — 𝔐 üzerinde ters arama
```

`Refinement` ve `Termination` düzey değildir — iyileştirme denetimi
`Static` düzeyinden yukarı doğru gerçekleşir ve sonlanma yükümlülükleri
`Thorough` ile gelir.

Düzey, bildirim (manifest) katmanında (`[verification].level = "proof"`)
ayarlanır. Kullanıcı kodundan bunu geri okumak için `current_level()`
yoktur; bunun yerine `core.verify.level` modülünün sunduğu şey, bir
kütüphaneye VERİLEN düzey değeri üzerindeki bir yüklemler kümesidir:

```verum
public fn parse_level(annotation: Text) -> Maybe<VerificationLevel>;
public fn to_annotation(level: VerificationLevel) -> Text;
public fn requires_smt(level: VerificationLevel) -> Bool;
public fn allows_runtime_fallback(level: VerificationLevel) -> Bool;
public fn emits_certificate(level: VerificationLevel) -> Bool;
public fn requires_coherence_checker(level: VerificationLevel) -> Bool;
public fn is_stricter_than(a: VerificationLevel, b: VerificationLevel) -> Bool;
public fn nu_omega_coeff(level: VerificationLevel) -> Int;   // sıra sayısı,
public fn nu_finite_offset(level: VerificationLevel) -> Int; // ω·c + k olarak
public fn nu_render(level: VerificationLevel) -> Text;
```

`allows_runtime_fallback(level)` işlevi `Runtime` ve `Static` için
`true` döndürür. `Fast`, `Formal`, `Proof` ve diğer tüm kanıt veya
tutarlılık stratejileri başarılı bir kanıt gerektirir. `is_stricter_than`
sıra sayısı basamaklarını karşılaştırır; belirli bir kanıt sonucunun
neye izin verdiğine karar vermek için `evaluate_attempt` kullanın.

## Tür düzeyinde tanıklar {#type-level-witnesses}

### `Verified<T, P>` {#verified}

```verum
public type Verified<T, P: Predicate<T>> is { value: T };

public fn verified_value<T, P: Predicate<T>>(v: &Verified<T, P>) -> &T;
public fn try_verify<T, P: Predicate<T>>(v: T) -> Maybe<Verified<T, P>>;
```

`Verified<Int, IsPositive>` türü, "`> 0` olduğu kanıtlanmış bir `Int`"
anlamını kodlar. Tanık, `@verify(proof)` altında SMT arka ucuna
dağıtım yapan `try_verify` üzerinden oluşturulur. `Verified<...>`
argümanlarını tüketen programlar, tür özelliği tanıkladığı için
gereksiz çalışma zamanı denetimlerini ATLAYABİLİR.

### `Proven<P: Proposition>` {#proven}

```verum
public type Proven<P: Proposition> is { };

public fn proof_term<P: Proposition>(p: &Proven<P>) -> ProofTerm;
public fn replay<P: Proposition>(p: &Proven<P>) -> Result<(), KernelError>;
```

`Proven<P>`, `P` önermesinin bir kanıtı olduğuna dair hayalet (phantom)
bir tanıktır. Altta yatan kanıt terimi sertifika önbelleğinde saklanır;
`proof_term` onu daha ileri bileşim için geri getirir; `replay` ise SMT
çözücüsünü yeniden dolaşmadan güvenilir çekirdeğe karşı yeniden denetler.

## Doğrulama girişimi API'si {#verification-attempt-api}

```verum
// KANITLAYICININ bulduğu şey:
public type ProofAttempt is
    | Proven
    | Failed(Text)
    | Unattempted;

// DERLEYİCİNİN bunun hakkında yapması gereken şey. Jenerik değildir ve
// kanıtın bir raporu değildir — kararın kendisidir.
public type VerificationOutcome is
    | ElideCheck                    // kanıtlandı; çalışma zamanı denetimini düşür
    | EmitRuntimeCheck              // kanıtlanmadı; denetimi tut
    | FallbackWithWarning(Text)     // kanıtlanmadı; tut ve bunu bildir
    | HardFail(Text);               // kanıtlanmadı ve düzey buna izin vermiyor

public fn evaluate_attempt(level: VerificationLevel, attempt: ProofAttempt)
    -> VerificationOutcome;

public fn requires_runtime_check(outcome: VerificationOutcome) -> Bool;
public fn is_hard_failure(outcome: VerificationOutcome) -> Bool;
public fn is_warning(outcome: VerificationOutcome) -> Bool;
```

Bu türler ve işlevler `core.verify` ve `core.verify.attempt` üzerinden
erişilebilirdir. `ProofAttempt` kanıtlayıcının sonucunu kaydeder;
`evaluate_attempt` ise bu sonucu ve sağlanan düzeyi bir sonuca eşler.

| Düzey | `Proven` | `Failed(reason)` | `Unattempted` |
|---|---|---|---|
| `Runtime` | `EmitRuntimeCheck` | `EmitRuntimeCheck` | `EmitRuntimeCheck` |
| `Static` | `ElideCheck` | `FallbackWithWarning(reason)` | `FallbackWithWarning(…)` |
| `Fast` ve tutarlı (coherent) kipler dahil diğer tüm stratejiler | `ElideCheck` | `HardFail(reason)` | `HardFail(…)` |

Başarısız bir kanıt kendisine verilen nedeni korur. Girişilmemiş bir
kanıt, hiçbir çözücü girişiminin gerçekleşmediğini açıklayan bir tanı
alır. Bu ilke işlevi bir çözücü çağırmaz veya bir kanıtı doğrulamaz;
çağırıcılar girişim sonucunu kendileri sağlar.

## Tutarlılık {#coherence}

```verum
public fn check_overlap(impl_a: ImplId, impl_b: ImplId)
    -> Result<(), CoherenceError>;
public fn check_orphan(impl_id: ImplId) -> Result<(), CoherenceError>;
```

Bunlar derleyicinin tutarlılık zorlamasını yansıtır ve aynı kayıt
defterlerine danışması gereken araçlar (lint kuralları, IDE entegrasyonu)
için kullanıma sunulmuştur.

## Sertifika önbelleği {#certificate-cache}

```verum
public type Certificate is {
    proposition: Proposition,
    proof_term:  ProofTerm,
    strategy:    VerifyStrategy,
    metadata:    CertificateMetadata,
};

public fn save_certificate(c: &Certificate, path: &Text)
    -> Result<(), CertificateError>;
public fn load_certificate(path: &Text)
    -> Result<Certificate, CertificateError>;
```

Sertifikalar kanıt terimlerinin özeti (hash) ile içerik-adreslidir ve
arşivleme / makineler arası yeniden oynatma için serileştirilir.
`load_certificate + Proven::replay`, dağıtım zamanında SMT çözücüsünü
yeniden çalıştırmadan bir kanıtı yeniden doğrulamanın kanonik yoludur.

## Durum {#status}

| Dosya | Durum | Notlar |
|---|---|---|
| `mod.vr` | **belgelenmemiş** | yeniden dışa aktarımlar — henüz uyumluluk paketi yok |
| `level.vr` | **yalnızca regresyon** | düzey-duyarlı yüklemler — [core-tests/verify/level](https://github.com/verum-lang/verum/tree/main/core-tests/verify/level) |
| `attempt.vr` | **belgelenmemiş** | `attempt_verify` kararlı; yeniden deneme yardımcıları belirlenecek — henüz uyumluluk paketi yok |
| `certificate.vr` | **belgelenmemiş** | tam kaydetme/yükleme + içerik-adresleme — henüz uyumluluk paketi yok |
| `coherence.vr` | **doğrulanmamış** | örtüşme + yetim denetimi — [core-tests/verify/coherence](https://github.com/verum-lang/verum/tree/main/core-tests/verify/coherence) |
| `kernel_v0/` | **doğrulanmamış** | opak türetimlerle önyükleme kural modeli — [core-tests/verify/kernel_v0](https://github.com/verum-lang/verum/tree/main/core-tests/verify/kernel_v0) |
| `kernel_soundness/` | **doğrulanmamış** | meta-teorem kayıt defteri (tüm sağlamlık kanıtları kayıtlı) — [core-tests/verify/kernel_soundness](https://github.com/verum-lang/verum/tree/main/core-tests/verify/kernel_soundness) |
| `codegen_soundness/` | **belgelenmemiş** | meta-teorem kayıt defteri — henüz uyumluluk paketi yok |
| `separation_soundness/` | **belgelenmemiş** | meta-teorem kayıt defteri — henüz uyumluluk paketi yok |
| `kernel_self_soundness/` | **belgelenmemiş** | kendi kendine sağlamlık kanıtları — henüz uyumluluk paketi yok |
| `proof_term_examples/` | **belgelenmemiş** | kanonik külliyat — henüz uyumluluk paketi yok |

## Derleyici tarafı referansı {#compiler-side-reference}

`core.verify`, derleyicinin doğrulama iş hattı üzerinde ergonomik türler
+ makrolar sunar. İş hattının kendisi şuralarda gerçeklenmiştir:

  * `crates/verum_smt/` — çözücüden bağımsız biçimsel doğrulama dağıtımı
  * `crates/verum_kernel/` — kanıt yeniden oynatma için en küçük güvenilir çekirdek
  * `crates/verum_verification/` — VC üretimi, çekirdek orkestrasyonu
  * `crates/verum_compiler/src/phases/verification_phase.rs` — iş hattı entegrasyonu

Belirtim için `docs/verification/` dizinine bakın; `core.verify` bu iş
hattının çalışma zamanı/kütüphane düzeyinde görünür yansımasıdır.
