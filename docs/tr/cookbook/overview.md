---
sidebar_position: 1
title: "Tarif Kitabı"
description: "Görev odaklı tarifler — yaygın Verum görevleri için gerçek kod."
slug: "/tr/docs/cookbook"
locale: "tr"
canonicalId: "cookbook/overview"
canonicalSha256: "35790df41e9c447a"
---

# Tarif Kitabı {#cookbook}

Gerçekten yaptığınız işler için kısa, odaklanmış tarifler. Her tarif kendi
kendine yeterlidir — başlangıç noktası olarak projenize kopyalayın.

Daha uzun rehberli projeler mi arıyorsunuz? Bkz. **[Öğreticiler](/tr/docs/tutorials)**.

## Hızlı başlangıç {#quick-start}

Tarif kitabındaki her tarif kendi kendine yeterlidir ve `verum run` ile çalıştırılabilir:

```verum
/// Quick taste of the Verum Cookbook style: complete, self-contained, runnable `fn main()`.
fn filter_above(values: &List<Int>, cutoff: Int) -> List<Int> {
    let mut kept: List<Int> = List.new();
    for v in values {
        if *v > cutoff {
            kept.push(*v);
        }
    }
    kept
}

fn main() {
    let readings = [12, 45, 8, 63, 29];
    let high = filter_above(&readings, 25);
    assert_eq(high.len(), 3);
    print(f"cookbook-overview kept {high.len()} readings above 25");
}
```

## Veri alma {#getting-data-in}

- **[Bir dosyayı satır satır okuma](/tr/docs/cookbook/file-io)** — `BufReader`,
  asenkron varyantlar, güvenli yazma.
- **[JSON ayrıştırma ve doğrulama](/tr/docs/cookbook/json)** — `JsonValue`
  içine katı çalışma zamanı ayrıştırma, açık türlü kayıt çözümleme, hata
  işleme ve JSON Lines.
- **[Sınırlarda doğrulama](/tr/docs/cookbook/validation)** — sistem
  uçlarında iyileştirme türleri; türlü hata yanıtları.
- **[Düzenli ifadeler](/tr/docs/cookbook/regex)** — `Regex.new` ile örüntü
  derleme, eşleşme ve yakalama çıkarma, değiştirme ve bölme.

## Dış dünyayla konuşma {#talking-to-the-world}

- **[HTTP istemcisi](/tr/docs/cookbook/http-client)** — türlü yanıtlar,
  yeniden denemeler, TLS yapılandırması.
- **[HTTP sunucusu](/tr/docs/cookbook/http-server)** — yönlendirmeli minimal
  türlü sunucu, bağlam tabanlı bağımlılık enjeksiyonu ve test taklitleri.
- **[TCP soketleri](/tr/docs/cookbook/tcp)** — yankı sunucusu, çerçeveleme,
  yarı-kapatma (half-close) işleme.
- **[DNS sorguları](/tr/docs/cookbook/dns)** — A/AAAA kayıtları, SRV, MX,
  zaman aşımları.
- **[QUIC istemcisi](/tr/docs/cookbook/quic-client)** — QUIC istemci
  duyurusu ve aktarım parametreleri.
- **[QUIC sunucusu](/tr/docs/cookbook/quic-server)** — QUIC sunucu aktarım
  parametreleri ve dinleyici API'si.
- **[HTTP/3 istemcisi](/tr/docs/cookbook/h3-client)** — QUIC üzerinde
  `H3Client` ayarları, istekler ve yanıtlar.
- **[HTTP/3 sunucusu](/tr/docs/cookbook/h3-server)** — geri çağırım veya
  asenkron HTTP/3 işleyicili UDP uç noktası.

## Kod çalıştırma {#running-code}

- **[Asenkron temelleri](/tr/docs/cookbook/async-basics)** — `spawn`, `.await`,
  `select`, iptal.
- **[Kanallar](/tr/docs/cookbook/channels)** — geri basınçlı (back-pressure)
  MPSC, yayın (broadcast), tek atımlık (one-shot).
- **[Üreteçler](/tr/docs/cookbook/generators)** — senkron `fn*` ve asenkron
  `async fn*` yineleyiciler.
- **[`nursery` ile yapılandırılmış eşzamanlılık](/tr/docs/cookbook/nursery)** —
  paralel getirme, sınırlı paralellik, iptal anlambilimi.
- **[Dayanıklılık](/tr/docs/cookbook/resilience)** — yeniden denemeler, devre
  kesiciler, gözetim politikaları.
- **[Zamanlayıcı](/tr/docs/cookbook/scheduler)** — `TimerInterval` ve
  `Interval` döngüleri, titreşimli (jittered) zamanlayıcılar, `CronExpr`
  zamanlamaları ve son tarih yığınları.

## Koleksiyonlar ve durum {#collections-state}

- **[Koleksiyon deyimleri](/tr/docs/cookbook/collections)** — gruplama,
  sayma, sıralama, `Map.entry` kalıpları.
- **[İçsel değişebilirlik](/tr/docs/cookbook/interior-mutability)** —
  `Cell` / `RefCell` / `OnceCell` / `LazyCell` karar ağacı.
- **[Görevler arasında durum paylaşma](/tr/docs/cookbook/shared-state)** —
  `Shared<T>`, atomikler, `Mutex<T>`, `RwLock<T>` ve kanal tabanlı aktörler.
- **[Paylaşımlı sahiplik](/tr/docs/cookbook/shared-ownership)** — `Shared<T>`
  anlambilimi, `Weak<T>` ile döngüleri kırma.

## Kanıtlayan türler {#types-that-prove-things}

- **[İyileştirme kalıpları](/tr/docs/cookbook/refinements)** — pozitif /
  sıfır olmayan / aralık içi, uzunluk dizinli koleksiyonlar, kalıp doğrulamalı
  metin, parametreler arası iyileştirmeler.
- **[Biçim-güvenli diziler](/tr/docs/cookbook/shape-safe)** — derleme zamanı
  boyut denetimli `StaticVector` / `StaticMatrix` ve çalışma zamanı biçimli
  `DynTensor<T>`.
- **[`calc` kanıtları](/tr/docs/cookbook/calc-proofs)** — bir işlev gövdesi
  içinde eşitlikçi akıl yürütme.
- **[`@verify(formal)` ekleme](/tr/docs/cookbook/adding-verification)** —
  çalışma zamanı denetimlerini SMT ile kanıtlanmış değişmezlere yükseltme.
- **[Yansıma dostu yüklemler](/tr/docs/cookbook/logic-functions)** —
  doğrulayıcının otomatik olarak açtığı saf işlevler yazma.
- **[SMT hatalarını ayıklama](/tr/docs/cookbook/smt-debug)** — karşı örnek
  tanılamaları, zaman aşımları, strateji yükseltme.
- **[OWL 2 akıl yürütme](/tr/docs/cookbook/owl2-reasoning)** — ontoloji
  sınıflandırma, tutarlılık denetimleri, `count_o` ve Functional-Style Syntax
  gidiş-dönüşü.

## Bellek {#memory}

- **[Uygulamada referanslar](/tr/docs/cookbook/references)** — `&T`,
  `&checked T` ve `&unsafe T` ne zaman kullanılır.
- **[Arenalar](/tr/docs/cookbook/arenas)** — `GenerationalArena`, anlık
  görüntüler ve toplu sıfırlama, `MemStackAllocator` ve kapsamlı ayırma
  bağlamları.

## Üstprogramlama {#metaprogramming}

- **[Bir `@derive(...)` yazma](/tr/docs/cookbook/write-a-derive)** —
  `@derive(DisplayAll)` ve `@derive(Getters)` için eksiksiz bir anlatım.

## Sistemler {#systems}

- **[CLI aracı](/tr/docs/cookbook/cli-tool)** — `core.cli` uygulamaları ve
  alt komutları, TOML yapılandırma dosyaları, hata zincirleri, çıkış kodları
  ve döndürücüler.
- **[Elm döngüsüyle TUI](/tr/docs/cookbook/tui)** — 7 katmanlı terminal
  çatısı, sahneler, olay işleme.
- **[FFI](/tr/docs/cookbook/ffi)** — C kütüphanelerini çağırma, sınır
  sözleşmeleri, sahiplik aktarımı.
- **[Kabuk betikleme](/tr/docs/cookbook/shell-scripting)** — tür güvenli
  kaçış, yapılandırılmış eşzamanlılık, türlü komut DSL'leri.

## Test ve linting {#testing-linting}

- **[Test tarifleri](/tr/docs/cookbook/testing-recipes)** — `@property`
  testleri, `@test_case`, taklit (mocked) bağlamlar, `catch_unwind` ve
  karşılaştırma taban çizgileri.
- **[Linter tarifleri](/tr/docs/cookbook/linter-recipes)** — taban çizgileri,
  ön-işleme kancaları, yalnızca PR kapıları ve özel AST kuralları.

## Ayrıca bakınız {#see-also}

- **[Öğreticiler](/tr/docs/tutorials)** — URL kısaltıcı, ayrıştırıcı
  birleştirici, doğrulanmış veri yapısı, ETL işlem hattı ve MNIST sınıflandırıcı
  için daha uzun uçtan uca projeler.
- **[Kılavuzlar](/tr/docs/guides/best-practices)** — SSS, başarım, güvenlik,
  sorun giderme.
