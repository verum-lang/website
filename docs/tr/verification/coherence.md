---
title: "İşlemsel tutarlılık (VVA-6 standart kütüphane önizlemesi)"
sidebar_position: 20
description: "Verum belgeleri: İşlemsel tutarlılık (VVA-6 standart kütüphane önizlemesi)."
locale: "tr"
canonicalId: "verification/coherence"
canonicalSha256: "26eb6cd71c3339b1"
slug: "/tr/docs/verification/coherence"
---

# İşlemsel tutarlılık (VVA-6 standart kütüphane önizlemesi, M4.E) {#operational-coherence-vva-6-stdlib-preview-m4-e}

VVA Bölüm B'nin **VVA-6** kısmı, α-cert ⟺ ε-cert karşılığına
(MSFS §10 + Diakrisis 18.T₁ / 18.T₂ / 18.T₃ içindeki AC/OC ikiliği)
karar veren bir çekirdek kuralı gerektirir. Tam çekirdek kuralı
çekirdek katmanında ön baskı nedeniyle engellenmiştir; **M4.E**,
çekirdek kuralı indiğinde kenetleneceği standart kütüphane tarafı
yüzeyini sunar.

## Üç stratejili doğrulama merdiveni {#three-strategy-verify-ladder}

İlgili `@verify(...)` stratejileri Rust tarafına
(`verum_ast::attr::VerificationMode`) hâlihazırda inmiştir ve şimdi
Verum standart kütüphanesinde (`core/verify/level.vr::VerificationLevel`)
yansıtılmaktadır:

| Strateji | ν | Davranış |
|---|:-:|---|
| `@verify(coherent_static)` | ω·2+3 | α-cert + sembolik ε-iddiası. Polinom zamanlı; CI bütçesi ≤ 60 s |
| `@verify(coherent_runtime)` | ω·2+4 | α-cert + çalışma zamanı ε-izleyicisi. İz sınırlı; ≤ 5 dk |
| `@verify(coherent)` | ω·2+5 | α/ε çift yönlü denetim (katı). Tekil üstel; ≤ 30 dk |

M4.E öncesinde standart kütüphane `VerificationLevel` yalnızca 9 temel
stratejiye sahipti; Coherent üçlüsü yalnızca Rust tarafında yaşıyordu ve
bu da standart kütüphane ile Rust arasında bir sapma yaratıyordu. M4.E
sonrasında her iki taraf da 12 varyant üzerinde uzlaşır
(Runtime / Static / Fast / Formal / Proof / Thorough / Reliable /
Certified / **CoherentStatic / CoherentRuntime / Coherent** /
Synthesize).

Yeni `requires_coherence_checker(level)` yüklemi, düzey üç Coherent
varyanttan biriyse `true` döndürür — standart portföy yerine işlemsel
tutarlılık denetleyicisine yönlendirmek için `verum_smt::coherence`
SMT dağıtım çatalı tarafından kullanılır.

## `core/verify/coherence.vr` — standart kütüphane yüzeyi {#core-verify-coherence-vr-stdlib-surface}

Modül şunları sunar:

```verum
mount core.verify.coherence;

// α-cert ⟺ ε-cert karşılığı için üç değerli sınıflandırıcı.
public type CoherenceVerdict is
    | Decidable
    | SemiDecidable { public bound: Text }
    | Undecidable { public reason: Text };

public type CoherenceCert is protocol {
    fn theorem_identifier(&self) -> Text;
    fn articulation_witness(&self) -> &Articulation;
    fn enactment_witness(&self) -> &Enactment;
    pure fn is_round_trip_id(&self) -> Bool;
    pure fn verdict(&self) -> CoherenceVerdict;
};

public pure fn verify_alpha_epsilon_correspondence<C: CoherenceCert>(
    cert: &C,
) -> CoherenceVerdict;

public pure fn cert_is_production_ready<C: CoherenceCert>(cert: &C) -> Bool;
```

### `CoherenceVerdict` varyantları {#coherenceverdict-variants}

* **`Decidable`** — sonlu biçimde aksiyomlaştırılmış teorem; α/ε her
  ikisi de Diakrisis 18.T₂ uyarınca tekil üstel zamanda sonlanır. Bu,
  derlemdeki `audit-reports/round-trip.json` dosyasının "üretime hazır"
  bir satır için beklediği karardır.
* **`SemiDecidable { bound }`** — yarı karar yordamı vardır ancak
  tekdüze bir sonlanma sınırı yoktur. Yaygın durum: çerçeve
  aksiyomlaştırması erişilemez bir kardinali kapsar (Lurie HTT,
  Schreiber DCCT). `bound`, yarı karar yordamının biçimini açıklayan
  bir atıf metnidir.
* **`Undecidable { reason }`** — α-cert / ε-cert karşılığı genel
  olarak karar verilemezdir. Yaygın durum: ayar-eşdeğerlik
  denetleyicisinin co-RE olduğu sınıflandırıcı-yığına duyarlı MSFS
  teoremleri.

### `CoherenceCert` erişimcileri {#coherencecert-accessors}

Her erişimci sertifikayı ödünç alır. Artikülasyon ve icraya yapılan
başvurular bu ödünç almaya bağlı kalır. Hem somut bir sertifika hem de
ödünç alınmış bir `dyn CoherenceCert` sınıflandırmayı destekler.
Uygulamalar `is_round_trip_id` ve `verdict` işlevlerini saf tutmalıdır.
İlk doğrulama işlevi sertifikanın bildirilen kararını döndürür.
Hazır olma denetimi hem bir gidiş-dönüş özdeşliği hem de karar
verilebilir bir karar gerektirir.

| Erişimci | Döndürdüğü | Neyi sertifikalar |
|---|---|---|
| `theorem_identifier()` | `Text` | Sertifikalanmış teorem için kararlı tanımlayıcı (denetim gezginleri tarafından çapraz başvuru için kullanılır) |
| `articulation_witness()` | `&Articulation` | AC tarafı α-cert izdüşümü (çerçeve + atıf) |
| `enactment_witness()` | `&Enactment` | DC tarafı ε-cert izdüşümü (türetilen α + ε) |
| `is_round_trip_id()` | `Bool` | `α(ε(α)) ≃ α` VE `ε(α(ε)) ≃ ε` (Diakrisis 16.T₁₀ + 108.T) sağlandığında `true` |
| `verdict()` | `CoherenceVerdict` | Üç değerli karar verilebilirlik sınıflandırması |

## Somut başvuru örneği {#concrete-reference-instance}

`IdentityCoherenceCert`, aşikâr biçimde tutarlı olan özdeşlik durumu
— yani α-cert ve ε-cert değerleri özdeş olan teoremler (örneğin VVA
§11.3 uyarınca ε değerinin kendiliğinden türetilmiş `epsilon(α)`
olduğu ve `α(epsilon(α)) = α` eşitliğinin Diakrisis 108.T
kendiliğinden türetilmiş gidiş-dönüşü olduğu teoremler) — için hazır
örnektir:

```verum
public fn identity_coherence_cert(
    theorem_identifier: Text,
    articulation: Articulation,
    enactment: Enactment,
) -> IdentityCoherenceCert;
```

Bu örnek her zaman `is_round_trip_id() == true` ve `verdict() == Decidable`
bildirir — kendiliğinden türetilmiş icralar Diakrisis 18.T₂ tarafından
sonlu biçimde aksiyomlaştırılmıştır.

## Mimari not — çekirdek kuralı kenetlenmesi {#architectural-note-kernel-rule-docking}

M4.E öncesinde MSFS / Diakrisis derlemindeki ilgili `@verify(coherent)`
işaretçileri, her satır için `Status::Pending` bildiren
`verum audit --coherent` üzerinden dağıtılıyordu — denetim yüzeyi,
standart kütüphane taşıyıcısından önce sunulmuştu. M4.E sonrasında:

1. Taşıyıcı protokol yerindedir.
2. Somut örnekler kullanıcı kodu tarafından oluşturulabilir.
3. Çekirdek kuralı indiğinde denetim gezgini karar verilebilirliği
   düzgün biçimde sınıflandırabilir.

VVA-6'nın tam çekirdek kuralı indiğinde (ön baskı bağımlılığı),
`verify_alpha_epsilon_correspondence` saf işlevi çekirdek tarafından
yeniden denetlenen bir yargıya dönüşür. Kural öncesinde denetim
gezgininin üzerine dağıtım yaptığı standart kütüphane biçimli yüzeydir;
kural sonrasında ise her çağrı noktasında çekirdek yeniden denetimli
aynı işlev olarak kalır.

## `core/verify/level.vr` — genişletilmiş VerificationLevel {#core-verify-level-vr-extended-verificationlevel}

Verum standart kütüphanesindeki `VerificationLevel` enumu M4.E ile
9'dan 12 varyanta genişletildi:

```verum
public type VerificationLevel is
    | Runtime          // ν = 0
    | Static           // ν = 1
    | Fast             // ν = 2
    | Formal           // ν = ω
    | Proof            // ν = ω+1
    | Thorough         // ν = ω·2
    | Reliable         // ν = ω·2+1
    | Certified        // ν = ω·2+2
    | CoherentStatic   // ν = ω·2+3  (YENİ M4.E)
    | CoherentRuntime  // ν = ω·2+4  (YENİ M4.E)
    | Coherent         // ν = ω·2+5  (YENİ M4.E)
    | Synthesize;      // ν ≤ ω·3+1
```

`level.vr` içindeki tüm eşleme blokları yeniden tükendi (`parse_level`,
`to_annotation`, `nu_omega_coeff`, `nu_finite_offset`,
`emits_certificate`). Yeni `requires_coherence_checker` yüklemi üç
Coherent varyant için `true` döndürür:

```verum
public fn requires_coherence_checker(level: VerificationLevel) -> Bool {
    match level {
        VerificationLevel.CoherentStatic  => true,
        VerificationLevel.CoherentRuntime => true,
        VerificationLevel.Coherent        => true,
        _                                 => false,
    }
}
```

`emits_certificate` de güncellendi — `Coherent` artık `true` bildirir
(bir `CoherenceCert` üretir); `CoherentStatic` / `CoherentRuntime` ise
`false` bildirir (yalnızca SMT kararı / iz sınırlı).

## İlgili yüzeyler {#related-surfaces}

* **[Kademeli doğrulama](./gradual-verification.md)** — tam
  9 stratejili merdiven başvurusu (şimdi Coherent varyantlarıyla 12'ye
  genişletildi).
* **[`verum audit --coherent`](./actic-dual)** — işlemsel
  tutarlılık denetim gezgini (`CoherenceCert` tüketicisi).
* **[AC/OC ikili katmanı](./actic-dual)** — çift yönlü tanığın
  dayandığı `core.action.*` Articulation / Enactment taşıyıcıları.
* **[MSFS koordinatı](./msfs-coord)** — Coherent doğrulama düzeyleri
  taşıyan teoremler için `(Framework, ν, τ)` izdüşümü.
