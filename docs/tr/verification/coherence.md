---
title: "İşlemsel tutarlılık (VVA-6 standart kütüphane yüzeyi)"
sidebar_position: 20
description: "α-cert / ε-cert işlemsel tutarlılığı için standart kütüphane taşıyıcıları, üç değerli karar verilebilirlik hükümleri ve doğrulama düzeyleri."
locale: "tr"
canonicalId: "verification/coherence"
canonicalSha256: "7f0b2d102a49e4b1"
slug: "/tr/docs/verification/coherence"
---

# İşlemsel tutarlılık (VVA-6 standart kütüphane yüzeyi) {#operational-coherence-vva-6-stdlib-surface}

VVA Bölüm B'nin **VVA-6** kısmı, α-sertifikaları ile ε-sertifikalarını
ilişkilendiren bir işlemsel tutarlılık disiplini tanımlar (MSFS §10 ve
Diakrisis 18.T₁ / 18.T₂ / 18.T₃ içindeki AC/OC ikiliği). Çekirdek düzeyindeki
tam karar kuralı henüz beklemede olsa da standart kütüphane; hem kullanıcı
kodunun hem de denetim gezgininin tükettiği türlendirilmiş taşıyıcı
protokolünü, gidiş-dönüş tanık temsilini, üç değerli karar verilebilirlik
hükmünü ve doğrulama düzeyi yüzeyini sunar.

## Hızlı başlangıç {#quick-start}

Aynı sözleşmenin doğrulama stratejileri arasında tutarlı biçimde çözümlenmesi
için `@verify(formal)` altında çok yan tümceli bir son koşulu (`result >= a`,
`result >= b`, `result >= 0`) kanıtlayın:

```verum
@verify(formal)
fn max_non_neg(a: Int, b: Int) -> Int
    where ensures result >= a,
          ensures result >= b,
          ensures result >= 0
{
    let m = if a >= b { a } else { b };
    if m < 0 { 0 } else { m }
}

fn main() {
    assert_eq(max_non_neg(-5, -2), 0);
    assert_eq(max_non_neg(3, 9), 9);
    print(f"coherence ok: {max_non_neg(3, 9)}");
}
```

## Doğrulama merdivenindeki tutarlı stratejiler {#coherent-strategies-on-the-verification-ladder}

Üç işlemsel tutarlılık stratejisi, derleyici AST'si
(`verum_ast::attr::VerificationMode`) ile standart kütüphane
(`core.verify.level.VerificationLevel`) arasında paylaşılmaktadır:

| Strateji | ν | Davranış |
|---|:-:|---|
| `@verify(coherent_static)` | ω·2+3 | α-cert + sembolik ε-iddiası. Polinom zamanlı; CI bütçesi ≤ 60 s |
| `@verify(coherent_runtime)` | ω·2+4 | α-cert + çalışma zamanı ε-izleyicisi. İz sınırlı; ≤ 5 dk |
| `@verify(coherent)` | ω·2+5 | α/ε çift yönlü denetim (katı). Tekil üstel; ≤ 30 dk |

`core.verify.level.VerificationLevel` 12 varyant sunarken (`Runtime`,
`Static`, `Fast`, `Formal`, `Proof`, `Thorough`, `Reliable`, `Certified`,
`CoherentStatic`, `CoherentRuntime`, `Coherent`, `Synthesize`), derleyici
AST'si `verum_ast::attr::VerificationMode` 13 varyant tanımlar (aynı 12
varyanta ek olarak `@verify(complexity_typed)` için `ComplexityTyped`).

`requires_coherence_checker(level)` yüklemi, yalnızca `level` üç Coherent
varyanttan biriyse `true` döndürür ve doğrulama dağıtımının
(`verum_smt::coherence`) işlemsel tutarlılık yükümlülüklerini standart SMT
portföyünden ayrı olarak yönlendirmesine olanak tanır.

## `core/verify/coherence.vr` — standart kütüphane yüzeyi {#core-verify-coherence-vr-stdlib-surface}

`core.verify.coherence` modülü gidiş-dönüş tanığını, hüküm sınıflandırıcısını,
çift yönlü taşıyıcı protokolünü, yardımcı izdüşümleri ve özdeşlik başvuru
örneğini dışa aktarır:

```verum
mount core.verify.coherence;

// Diakrisis 108.T gidiş-dönüş özdeşliği için kurucu tanık:
// α → ε(α) → α(ε(α)) ≃ α ve ikilisi ε → α(ε) → ε(α(ε)) ≃ ε.
@derive(Clone)
public type RoundTripWitness is
    | Identity
    | Explicit { alpha_tag: Text, epsilon_tag: Text };

// α-cert ⟺ ε-cert karşılığı için üç değerli sınıflandırıcı.
public type CoherenceVerdict is
    | Decidable
    | SemiDecidable { public bound: Text }
    | Undecidable { public reason: Text };

public pure fn coherence_verdict_is_decidable(v: CoherenceVerdict) -> Bool;
public pure fn coherence_verdict_tag(v: CoherenceVerdict) -> Text;

public type CoherenceCert is protocol {
    fn theorem_identifier(&self) -> Text;
    fn articulation_witness(&self) -> &Articulation;
    fn enactment_witness(&self) -> &Enactment;
    pure fn round_trip_witness(&self) -> Maybe<RoundTripWitness>;
    pure fn is_round_trip_id(&self) -> Bool {
        self.round_trip_witness() is Maybe.Some(_)
    }
    pure fn verdict(&self) -> CoherenceVerdict;
};

public pure fn verify_alpha_epsilon_correspondence<C: CoherenceCert>(
    cert: &C,
) -> CoherenceVerdict;

public pure fn cert_is_production_ready<C: CoherenceCert>(cert: &C) -> Bool;
```

`CoherenceVerdict` ayrıca `PartialEq`, `Eq`, `Display` ve `Debug`
uygulamalarını içerir.

### `RoundTripWitness` varyantları {#roundtripwitness-variants}

* **`RoundTripWitness.Identity`** — α-cert ve ε-cert'in inşa gereği örtüştüğü
  durumlar için (örneğin kendiliğinden türetilmiş `epsilon(α)` icraları)
  aşikar kurucu özdeşlik tanığı.
* **`RoundTripWitness.Explicit { alpha_tag, epsilon_tag }`** — gidiş-dönüş
  eşdeğerliğini kuran eşleştirilmiş artikülasyon ve icra etiketlerini taşıyan
  açık tanık.

### `CoherenceVerdict` varyantları {#coherenceverdict-variants}

* **`CoherenceVerdict.Decidable`** — sonlu biçimde aksiyomlaştırılmış teorem;
  α/ε her ikisi de Diakrisis 18.T₂ uyarınca tekil üstel zamanda sonlanır.
  Üretime hazır bir tutarlılık satırı için beklenen hüküm budur.
* **`CoherenceVerdict.SemiDecidable { bound }`** — tekdüze bir sonlanma sınırı
  olmaksızın bir yarı karar yordamı mevcuttur (örneğin Lurie HTT veya
  Schreiber DCCT gibi erişilemez bir kardinali kapsayan çerçeve
  aksiyomlaştırmaları). `bound`, yarı karar yordamının biçimini açıklayan
  atıf metnini taşır.
* **`CoherenceVerdict.Undecidable { reason }`** — α-cert / ε-cert karşılığı
  genel olarak karar verilemezdir (örneğin ayar-eşdeğerlik denetiminin co-RE
  olduğu sınıflandırıcı-yığına duyarlı MSFS teoremleri).

`coherence_verdict_is_decidable` yalnızca `CoherenceVerdict.Decidable` için
`true` döndürür. `coherence_verdict_tag`, yapılandırılmış denetim çıktısı
için `"Decidable"`, `"SemiDecidable"` veya `"Undecidable"` üretir.

### `CoherenceCert` erişimcileri {#coherencecert-accessors}

Her erişimci sertifikayı ödünç alır; artikülasyon ve icraya yapılan
başvurular bu ödünç almaya bağlı kalır. Hem somut sertifikalar hem de
ödünç alınmış `dyn CoherenceCert` değerleri sınıflandırmayı destekler.
Uygulamalar `round_trip_witness`, `is_round_trip_id` ve `verdict`
işlevlerini saf tutmalıdır.

`verify_alpha_epsilon_correspondence` sertifikanın bildirilen hükmünü
döndürür; `cert_is_production_ready` ise hem mevcut bir gidiş-dönüş tanığı
(`is_round_trip_id()`) hem de bir `CoherenceVerdict.Decidable` hükmü
gerektirir.

| Erişimci | Döndürdüğü | Neyi sertifikalar |
|---|---|---|
| `theorem_identifier()` | `Text` | Sertifikalanmış teorem için kararlı tanımlayıcı (denetim gezginleri tarafından çapraz başvuru için kullanılır) |
| `articulation_witness()` | `&Articulation` | AC tarafı α-cert izdüşümü (çerçeve + atıf) |
| `enactment_witness()` | `&Enactment` | DC tarafı ε-cert izdüşümü (türetilen α + ε) |
| `round_trip_witness()` | `Maybe<RoundTripWitness>` | `α(ε(α)) ≃ α` ve `ε(α(ε)) ≃ ε` için kurucu tanık; gidiş-dönüş tanığı kurulmadığında `Maybe.None` |
| `is_round_trip_id()` | `Bool` | Türetilmiş sorgu: `round_trip_witness()` sonucu `Maybe.Some(_)` olduğunda `true` |
| `verdict()` | `CoherenceVerdict` | Üç değerli karar verilebilirlik sınıflandırması |

## Somut başvuru örneği {#concrete-reference-instance}

`IdentityCoherenceCert`, α-cert ve ε-cert değerleri örtüşen teoremler için
— örneğin VVA §11.3 uyarınca ε değerinin kendiliğinden türetilmiş
`epsilon(α)` olduğu ve `α(epsilon(α)) = α` eşitliğinin Diakrisis 108.T
kendiliğinden türetilmiş gidiş-dönüşü olduğu teoremler — aşikâr biçimde
tutarlı özdeşlik durumunun hazır örneğidir:

```verum
public fn identity_coherence_cert(
    theorem_identifier: Text,
    articulation: Articulation,
    enactment: Enactment,
) -> IdentityCoherenceCert;
```

`IdentityCoherenceCert`; `round_trip_witness()` üzerinden
`Maybe.Some(RoundTripWitness.Identity)`, `is_round_trip_id()` üzerinden
`true` ve `verdict()` üzerinden `CoherenceVerdict.Decidable` döndürür.

## Denetim gezgini ve çekirdek kuralı sınırı {#audit-walker-and-kernel-rule-boundary}

`verum audit --coherent` (ve `--format json`), proje bildirimlerini
`@verify(coherent)`, `@verify(coherent_static)` ve
`@verify(coherent_runtime)` ek açıklamaları için tarar. Çekirdek düzeyindeki
çift yönlü karşılık kuralı henüz beklemedeyken denetim gezgini eşleşen her
bildirimi `"status": "Pending"` ile listeler:

```bash
verum audit --coherent
verum audit --coherent --format json
```

Kullanıcı kodu bugün `core.verify.coherence` aracılığıyla somut
`CoherenceCert` örnekleri oluşturabilir ve `verify_alpha_epsilon_correspondence`,
çekirdek tarafından yeniden denetlenen karşılık denetiminin kenetleneceği
kararlı çağrı noktası imzasını sağlar.

## `core/verify/level.vr` — `VerificationLevel` {#core-verify-level-vr-verificationlevel}

`core.verify.level.VerificationLevel`, 12 doğrulama stratejisinin tamamını
monoton ν-ordinal sırasında sunar:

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
    | CoherentStatic   // ν = ω·2+3
    | CoherentRuntime  // ν = ω·2+4
    | Coherent         // ν = ω·2+5
    | Synthesize;      // ν ≤ ω·3+1
```

`core/verify/level.vr` içindeki tüm izdüşüm yardımcıları (`parse_level`,
`to_annotation`, `nu_omega_coeff`, `nu_finite_offset`, `nu_render`,
`requires_smt`, `allows_runtime_fallback`, `emits_certificate`,
`requires_coherence_checker` ve `is_stricter_than`) 12 varyantın tamamını
işler:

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

`emits_certificate` içinde:

* `VerificationLevel.Coherent` değeri `true` döndürür (bir `CoherenceCert`
  çift yönlü tanığı üretir).
* `VerificationLevel.CoherentStatic` ve `VerificationLevel.CoherentRuntime`
  değerleri `false` döndürür (yalnızca sembolik SMT hükmü veya çalışma zamanı
  iz sınırlı izleme).

## İlgili yüzeyler {#related-surfaces}

* **[Kademeli doğrulama](./gradual-verification.md)** — Coherent
  varyantlarını da içeren tam doğrulama stratejisi merdiveni.
* **[Denetim protokolü](../architecture-types/audit-protocol.md)** —
  `verum audit --coherent` dahil `verum audit` kapıları kataloğu.
* **[AC/OC ikili katmanı](./actic-dual.md)** — çift yönlü tanığın
  dayandığı `core.action.*` Articulation / Enactment taşıyıcıları.
* **[MSFS koordinatı](./msfs-coord.md)** — Coherent doğrulama düzeyleri
  taşıyan teoremler için `(Framework, ν, τ)` izdüşümü.
