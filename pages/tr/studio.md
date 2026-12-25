---
id: "page:/tr/studio"
slug: "/tr/studio"
title: "Verum Studio"
description: "Yerel ve uzak düğümlerde Verum düzenleme, canlı LSP tanılamaları, etkileşimli VBC hata ayıklama, Proof Infoview, CBGR yükseltme, kontrol noktaları ve gözden geçirilmiş ajan iş birliği için tarayıcı tabanlı grafik çalışma alanı."
locale: "tr"
canonicalId: "page:/studio"
canonicalSha256: "283c9e3d59756c0a"
---

# Verum Studio {#verum-studio}

**Verum Studio**, hem yerel iş istasyonları hem de uzak geliştirme veya derleme düğümleri için doğrudan Verum platformuna (`verum_workbench`) yerleşik olarak geliştirilmiş tarayıcı tabanlı grafik çalışma alanıdır. Çok sekmeli kaynak kod düzenleme, canlı dil sunucusu tanılamaları, proje genelinde arama ve statik denetim (linting), kontrol noktaları, etkileşimli VBC Katman 0 hata ayıklama, yerel test çalıştırma, Proof Infoview ve CBGR yükseltme, kaynağa bağlı kanıt yeniden oynatma, ATS-V mimari incelemesi ve gözden geçirilmiş ajan oturumlarını tek bir tutarlı yüzeyde birleştirir—tam **Koyu** ve **Açık** temaları ve sıfır CDN bağımlılığı ile.

<StudioGallery hydrate="load" locale="tr" />

## Studio neden var {#why-studio-exists}

Verum; sistem programlama, aşamalı doğrulama, mimari türler ve yerel ajan iş akışlarını kapsar. Bir derleyici hatasını okumak, bir betiği çalıştırmak, `verum-source-replay` üzerinden bir teorem sertifikasını yeniden oynatmak ve bir ajanın önerdiği farkı (diff) gözden geçirmek, her biri kesin kaynak sürümlerine bağlıdır.

Studio; düzenleyici arabelleğini, derleyici analizini, yürütme alındısını ve kanıt bulgularını aynı SHA-256 kaynak özetine ve proje revizyonuna bağlı tutar. Bir satırı düzenlemek eski planları geçersiz kılar ve güncelliğini yitirmiş kontrollerin güncel kanıt gibi görünmesine izin vermek yerine eski alındıları açıkça işaretler.

## Temel yetenekler {#core-capabilities}

| Çalışma alanı yüzeyi | Neyi inceler ve yürütür | Kaynak |
| --- | --- | --- |
| **Gezgin, Arama ve Git** | Dosya CRUD işlemleri, yol filtresi (`Cmd/Ctrl+P`), sabitlenebilir Çalışma Alanı Araması (`Cmd/Ctrl+Shift+F`, regex/tam sözcük/büyük-küçük harf/yol filtreleri), Git rozetleri (`M`, `A`, `D`, `R`, `??`), fark inceleme, hazırlama (staging), hazırlıktan çıkarma ve commit işlemleri sunan tembel dizin ağacı | [Projede gezinme](/tr/docs/tooling/studio#navigate-a-project-and-review-changes) |
| **Paylaşılan LSP düzenleyici** | Öncelikli hızlı/yavaş kuyruklar, anlamsal renklendirme (`&checked`/`&unsafe`/`deprecated`/`async`), kod katlama, satır içi ipuçları, imza yardımı, çağrı/tür hiyerarşisi, semboller, referanslar, hızlı düzeltmeler (`Cmd/Ctrl+.`) ve atomik çoklu dosya yeniden adlandırma (`F2`) ile `verum lsp` tarafından desteklenen çok sekmeli düzenleyici | [Dil analizi](/tr/docs/tooling/studio#inspect-language-analysis-and-project-structure) |
| **Kontrol noktaları ve canlı aktarım** | Kimliği doğrulanmış SSE (`GET /events`) canlı güncellemelerinin yanı sıra fark önizlemesi, çok sekmeli geri yükleme ve uygulama öncesi otomatik anlık görüntüler sunan çalışma alanı kontrol noktaları (`.verum-studio/checkpoints/`) | [Kontrol noktaları ve çalışma alanı araması](/tr/docs/tooling/studio#checkpoints-and-workspace-search) |
| **Proje denetimi ve yerel testler** | İfade araması, önem derecesi filtreleri ve tek adımda geri alınabilir düzenleme önizlemeleri sunan çalışma alanı genelinde denetleyici (linter) ile entegre Yerel Test Çalıştırıcı | [Proje denetimini inceleme](/tr/docs/tooling/studio#review-project-lint) |
| **Proof Infoview ve CBGR ısı haritası** | Çözücüden bağımsız taktik önerileri, satır içi taktik REPL’i ve aksiyom/bağımlılık uyarıları sunan etkileşimli Proof Infoview (`Alt+Shift+P`) ile tek tıklamayla güvenli yükseltme (`&T → &checked T`, `Alt+Shift+C`) sağlayan CBGR Referans Isı Haritası (`Alt+Shift+E`) | [Proof Infoview ve CBGR ısı haritası](/tr/docs/tooling/studio#proof-infoview-and-cbgr-heatmap) |
| **Etkileşimli VBC hata ayıklayıcı** | Kenar boşluğu kesme noktaları (`F9`), adım adım ilerleme (`F5`/`F10`/`F11`/`Shift+F11`), canlı çağrı yığını, CBGR referans etiketli değişkenler ve yazmaçlar, ifade değerlendirici, yakalanan konsol ve CBGR telemetrisi ile Katman 0 hata ayıklayıcı | [Etkileşimli VBC hata ayıklayıcı](/tr/docs/tooling/studio#interactive-vbc-debugger) |
| **Kaynağa bağlı kanıt yeniden oynatma** | Mantıksal teoremler (`verum-source-pi-id/1`) ve sonlu fonksiyon sözleşmeleri üzerinde `verum-source-replay` çalıştırır; yükümlülük aralıklarını ve denetleyici paketlerini görüntüler | [Kanıt bulgularını inceleme](/tr/docs/tooling/studio#inspect-proof-evidence) |
| **Yapı ve ATS-V** | `using` bağlamları, `requires`/`ensures` yan tümceleri, `@arch_module` çekirdek yorumlamaları ve varsayılanları, eşzamanlı doğrulama kapısı ve makine tarafından okunabilir belge kanıt paketleri içeren AST bildirim ağacı | [Proje yapısı](/tr/docs/tooling/studio#inspect-language-analysis-and-project-structure) |
| **Yürütme ve çalışma zamanı tanılamaları** | Yapılandırılabilir gerçek zamanlı bütçeler, izin modları, `verum.runtime-report/2` metot dağıtımı/CBGR/görev anlık görüntüleri ve kalıcı `.verum-studio/runs/` alındılarıyla CLI üzerinden betikleri ve modülleri çalıştırır | [Çalışma zamanı tanılamaları](/tr/docs/tooling/studio#inspect-runtime-diagnostics) |
| **Gözden geçirilmiş ajan iş birlikçisi** | Ayrı Yazar/Gözden Geçiren rolleri, eşzamanlı öneri doğrulaması, gönderim öncesi açık plan incelemesi, posta kutusu devirleri ve doğrulanmış eylem sırası izleriyle Codex veya Antigravity (`agy acp`) sağlayıcılarını bağlar | [Bir ajanla çalışma](/tr/docs/tooling/studio#work-with-an-agent) |
| **Yerel ve uzak düğüm barındırma** | SSH tünelleme ile güvenli `127.0.0.1` geri döngü varsayılanı, doğrudan LAN/Tailscale/WireGuard bağlama (`--host`, `--port`), HTTPS ters vekil köken sabitleme (`--public-origin`) ve zorunlu sabit zamanlı Bearer belirteci kimlik doğrulaması (`--token`) | [Yerel ve uzak düğüm barındırma](/tr/docs/tooling/studio#local-and-remote-node-hosting) |
| **Klavye öncelikli ve çift tema** | Komut paleti (`Cmd/Ctrl+Shift+P`), yeniden atanabilir kısayol kaydı (`F1`), yazı tipi boyutu ve bitişik harf (ligature) denetimleri, Sistem / Açık / Koyu temalar ve taslakları atmadan canlı İngilizce / Rusça arayüz değiştirme | [Klavye komutları](/tr/docs/tooling/studio#keyboard-commands) |

## Hızlı başlangıç {#quick-start}

Bağımsız Studio sunucusunu ve yerel kaynak kanıt işçisini Verum deposundan derleyin:

```bash
cargo build --release -p verum_workbench -p verum_source_proof
mkdir -p experiments
target/release/verum-studio \
  --workspace ./experiments \
  --verum /path/to/verum \
  --proof ./target/release/verum-source-replay
```

Yazdırılan URL’yi tarayıcınızda açın. Studio varsayılan olarak, her `/api` ve `/events` isteğinde denetlenen yeni bir 256 bit CSPRNG oturum kimlik bilgisiyle `127.0.0.1` adresine bağlanır. Studio’yu içeren CLI derlemeleri ayrıca `verum studio [WORKSPACE]` komutunu (takma ad `verum playground`) da sunar.

Hem `verum studio` hem de bağımsız `verum-studio`; `--host` (`VERUM_STUDIO_HOST`), `--port`, `--public-origin` (`VERUM_STUDIO_PUBLIC_ORIGIN`) ve `--token` (`VERUM_STUDIO_TOKEN`, en az 24 karakter) aracılığıyla uzak geliştirme, derleme veya GPU düğümlerinde barındırmayı da destekler:

```bash
# Uzak bir düğümde HTTPS ters vekil arkasında
verum studio ./project \
  --host 127.0.0.1 \
  --port 7788 \
  --public-origin https://studio.node1.example.com
```

SSH port yönlendirme, WireGuard/Tailscale doğrudan bağlama ve ters vekil kurulumu için [Yerel ve uzak düğüm barındırma](/tr/docs/tooling/studio#local-and-remote-node-hosting) bölümüne bakın.

:::note{title="Güvenlik ve yürütme sınırı"}
Verum Studio varsayılan olarak katı DNS yeniden bağlama (DNS-rebinding) korumasıyla `127.0.0.1` adresine bağlanır ve her `/api` ile `/events` isteğinde sabit zamanlı Bearer belirteci kimlik doğrulaması gerektirerek çapraz kökenli CSRF isteklerini reddeder. Uzak bir düğümde barındırırken TLS’yi bir HTTPS ters vekil, WireGuard, Tailscale veya SSH tüneli üzerinden sonlandırın. Gönderilen Verum programları konak işletim sistemi hesabının izinleriyle yürütülür; gerçek zamanlı ve akış bütçeleri bir işletim sistemi korumalı alanı (sandbox) değil, yalnızca kaynak sınırlarıdır. Yalnızca güvendiğiniz kodları açın ve yürütün.
:::

## Açık ve Koyu tema denkliği {#light-and-dark-theme-parity}

Verum Studio’daki her panel—Gezgin, CodeMirror düzenleyicisi, Tanılamalar, Kanıt Bulguları, Yapı, Fark İnceleme, Komut Paleti ve Ayarlar—**Sistem**, **Açık** ve **Koyu** modlarını destekleyen tek bir anlamsal CSS belirteç tablosu üzerine tasarlanmıştır. Açık ve Koyu tema denkliğini yan yana incelemek için yukarıdaki canlı ekran görüntüsü galerisinde **Her ikisini karşılaştır** düğmesini kullanın veya tam ekran incelemek için herhangi bir görüntüye tıklayın.

## Okumaya devam edin {#continue-reading}

- [Eksiksiz Verum Studio Başvuru Kılavuzu](/tr/docs/tooling/studio) — kısayollar, kanıt yeniden oynatma sözleşmeleri, çalışma zamanı tanılamaları, ajan rolleri ve standart kütüphane derleme karşılaştırmaları
- [Yerel Kanıt Yeniden Oynatma (`verum-native/1`)](/tr/docs/tooling/native-proof-replay) — kanıt işçisi tarafından kullanılan kesin ikili yerine koyma + NbE çekirdek kuralları
- [Dil Sunucusu Protokolü (`verum lsp`)](/tr/docs/tooling/lsp) — paylaşılan derleyici analiz hizmeti
- [CLI ve Araçlar](/tr/docs/tooling/cli) — komut satırı derleme, denetleme, doğrulama ve katman denkliği iş akışları
