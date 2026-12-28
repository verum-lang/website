---
title: Kabuk betikleme
description: Tür güvenli kaçış, yapılandırılmış eşzamanlılık, tipli komut DSL’leri ve doğrulama ile üretim kalitesinde kabuk betikleri.
locale: "tr"
canonicalId: "cookbook/shell-scripting"
canonicalSha256: "369df744df8dbdee"
slug: "/tr/docs/cookbook/shell-scripting"
---

# Kabuk betikleme {#shell-scripting}

Verum’un kabuk betikleme çerçevesi (`core/shell/`), gelişigüzel `bash`
veya `zx` tarzı betiklerin yerini tek seferlik tek satırlık komutlardan
uzun süreli arka plan servislerine (daemon) kadar ölçeklenen, tam tipli ve
doğrulanabilir bir çalışma zamanıyla alır. Bundan sonraki her şey tek bir
içe aktarmayı varsayar:

```verum
mount core.shell.*;
```

Bu ifade yürütücüyü (`run`, `sh`, `Executor`), yapılandırılmış
eşzamanlılık yardımcılarını (`background`, `parallel`, `parallel_bounded`,
`fail_fast`, `fanout`), akışı (`stream_lines`), tipli komut DSL’lerini
(`git`, `docker`, `kubectl`), yerleşikleri (`cp`, `which`, `mkdir_p`),
etkileşimli istemleri (`input`, `confirm`, `password`), ilerleme
göstergelerini (`Progress`, `Spinner`) ve iyileştirme tipli yapılandırma
yardımcılarını kapsama getirir.

Tam API referansı için [stdlib → shell](../stdlib/shell.md) sayfasına
bakın.

## Hızlı Başlangıç {#quick-start}

Güvenilmeyen argümanları `Escaper.posix` ile POSIX kabukları için güvenli bir
şekilde kaçışlayın ve komut sözdizimini `validate_sh` ile doğrulayın:

```verum
mount core.shell.escape.{Escaper, validate_sh};

fn main() {
    assert(Escaper.posix_safe_unquoted(&"plain-arg"));
    assert(!Escaper.posix_safe_unquoted(&"hello world"));

    let escaped = Escaper.posix(&"'; rm -rf /");
    assert(escaped.starts_with(&"'"));
    assert(escaped.ends_with(&"'"));
    assert(validate_sh(&"echo hello"));
    print(f"shell ok: {escaped}");
}
```

## Kabuk yürütme API'si seçme {#choosing-a-shell-api}

| Gereksinim | API | Otomatik kaçışlı mı? | Notlar |
|---|---|---|---|
| Değer yerleştirilmiş değişkenlerle hızlı komut | `sh#"cmd ${arg}".run_check().await?` | Evet (`ShellEscape`) | Varsayılan seçim; sıfır olmayan çıkışta hata verir |
| Sıfır olmayan çıkışta hata vermeden çıkış kodunu inceleme | `sh#"cmd ${arg}".run().await` | Evet (`ShellEscape`) | Doğrudan `code()`, `success()`, `text()`, `stderr()` içeren `ShellResult` döndürür |
| Büyük stdout çıktısını satır satır akışla okuma | `stream_lines(cmd)` | Evet | Günlük takibi veya büyük boru hatları için sabit bellek |
| Programatik argümanlar, ortam değişkenleri, zaman aşımları, yeniden denemeler | `Executor` / `Pipeline` | Evet (argv listesi) | Yeniden kullanılabilir kütüphaneler ve yapılandırılmış boru hatları için en iyisi |
| Tipli alt komut oluşturucuları | `core.shell.dsl.{git, docker, kubectl}` | Evet | Yaygın CLI araçları için tipli bayraklar ve yapılandırılmış çıktılar |

## Otomatik kaçışlı etiketli değişmez yönlendirmesi {#tagged-literal-dispatch-with-auto-escape}

Temel yapı taşı `sh#"..."` etiketli değişmezidir. Değişmez içindeki her
`${expr}` otomatik olarak `ShellEscape` protokolünden geçirilir;
böylece kullanıcı verisi tırnaklı biçiminin dışına çıkamaz:

`sh#"..."` otomatik kaçış uygulanmış, ancak henüz çalıştırılmamış bir
`ShellCommand` değeri oluşturur. Onu çalıştırmak ayrı ve açık bir
adımdır (`.run()` veya `.run_check()`, her ikisi de `async`) ve etkin iş
parçacığına yerel (thread-local) `ShellContext` değerini okur
(`core.shell.context.current_shell_context()`, ya da `.run_in(&ctx)` /
`.run_check_in(&ctx)` ile açık bir bağlam geçin):

```verum
async fn greet(user_input: &Text) -> Result<(), ShellError> {
    sh#"echo ${user_input}".run_check().await?;     // güvenli — user_input "'; rm -rf /" olsa bile
    Result.Ok(())
}
```

Gerçekten kaçış uygulanmamış kabuk metni eklemek istediğinizde (nadir,
tehlikeli), bir `unsafe` bloğu içinde `$unsafe{...}` kullanın:

```verum
async fn tail_service_errors() -> Result<(), ShellError> {
    let raw_pipeline: Text = "grep error | head -10";
    unsafe {
        sh#"journalctl -u myservice | $unsafe{raw_pipeline}".run_check().await?;
    }
    Result.Ok(())
}
```

## Hızlı tarifler {#quick-recipes}

### Komut çalıştırma ve çıktıyı yakalama {#run-a-command-and-capture-output}

```verum
async fn show_current_commit() -> Result<(), ShellError> {
    let result = sh#"git rev-parse --short HEAD".run_check().await?;
    let hash: Text = result.text();      // stdout, kırpılmış
    print(f"current commit: {hash}");
    Result.Ok(())
}
```

### Birden çok komuttan boru hattı ile geçirme {#pipe-through-several-commands}

`Text` türünün bir `parse` yöntemi yoktur — dönüştürme, kaynak dizgi
üzerinden zincirlenen değil, **hedef tür üzerinde** çağrılan bir
`from_str` protokolüdür:

```verum
async fn feature_commit_count() -> Result<Int, ShellError> {
    let result = sh#"git log --oneline | grep feat: | wc -l".run_check().await?;
    let count: Int = Int.from_str(&result.text()).map_err(|e| ShellError.ParseError {
        command: "git log --oneline | grep feat: | wc -l".to_text(),
        format:  "int".to_text(),
        cause:   e.message,
    })?;
    Result.Ok(count)
}
```

### JSON çıktısını tipli bir değere ayrıştırma {#parse-json-output-into-a-typed-value}

Genel bir "JSON metnini `T` türü olarak ayrıştır" olanağı yoktur.
Standart kütüphanedeki tek tipli JSON’dan değere protokolü
(`JsonDeserialize<T>`), Weft’in HTTP istek gövdesi çıkarıcısına aittir —
`Content-Type` denetimlerine ve HTTP durum kodlarına bağlıdır, rastgele
metinler için kullanılamaz. Genel olarak kullanılabilen ise, elle
dolaştığınız tipsiz bir `JsonValue` ağacı döndüren
`core.encoding.json.parse` işlevidir:

```verum
mount core.encoding.json.{parse, JsonValue, JsonError};

type Pod is { name: Text, ready: Bool };

async fn pod_count() -> Result<Int, ShellError> {
    let result = sh#"kubectl get pods -o json".run_check().await?;
    let value  = parse(&result.text()).map_err(|e| ShellError.ParseError {
        command: "kubectl get pods -o json".to_text(),
        format:  "json".to_text(),
        cause:   f"{e}",
    })?;
    let count = match &value {
        JsonValue.JsonObject(fields) => match fields.get("items") {
            Maybe.Some(JsonValue.JsonArray(items)) => items.len(),
            _ => 0,
        },
        _ => 0,
    };
    Result.Ok(count)
}
```

Programınız bir sayı yerine tam `Pod` kayıtlarına gereksinim duyuyorsa
yukarıdaki eşleme kolunu alan-alan genişletin (`name` için
`JsonValue.JsonString`, `ready` için `JsonValue.JsonBool`); bugün Weft
işleyici yolu dışında bunu sizin yerinize yapan bir türetme (derive)
yoktur.

### Komutları paralel çalıştırma {#run-commands-in-parallel}

```verum
async fn ci() {
    nursery(on_error: fail_fast) {
        spawn sh#"cargo test".run_check();
        spawn sh#"cargo clippy -- -D warnings".run_check();
        spawn sh#"verum check core/".run_check();
    };
}
```

### Uzun süren çıktıyı akışa alma {#stream-long-running-output}

```verum
async fn tail_logs() -> Result<(), ShellError> {
    for await line in stream_lines(&"journalctl -u myservice -f") {
        let line = line?;
        if line.contains("FATAL") { alert(&line).await; }
    }
    Result.Ok(())
}
```

Çok hızlı üreticiler için açık taşma politikasına sahip sınırlı varyantı
kullanın:

```verum
let mut stream = stream_lines_bounded(
    &"vmstat 1",
    StreamConfig.lossy(16),
).await?;
stream.for_each(|line| {
    update_metrics(line);
    true
}).await?;
```

### Zarif bekleme süreli iptal {#cancellation-with-grace-period}

```verum
let token = CancellationToken.with_timeout(dur#"30s");
match sh_with_cancel(&"./long-task.sh", &token, dur#"5s").await {
    Result.Ok(r)  => print(r.text()),
    Result.Err(ShellError.Cancelled { reason, .. }) => print(f"stopped: {reason}"),
    Result.Err(e) => die(&f"{e}", 1),
}
```

Yürütücü önce `SIGTERM` gönderir, zarif çıkış için `5s` kadar bekler,
ardından `SIGKILL` sinyaline yükseltir — standart Unix kapatma
gelenekleriyle uyumludur.

### Üstel geri çekilme ile yeniden deneme {#retry-with-exponential-backoff}

```verum
let exec = Executor.new()
    .with_retry(ShellRetryPolicy.simple(5))
    .with_timeout(dur#"30s");
let result = exec.run_idempotent(&"./flaky-deploy.sh", []).await?;
```

## Tipli komut DSL’leri {#typed-command-dsls}

Sık çağrılan araçlar için serbest biçimli `sh#` yerine cebirsel komut
türlerini tercih edin. Her DSL iyileştirme tipli argüman atomları ve
bir `render()` yöntemi sunar.

### Git {#git}

```verum
let url = GitUrl.parse("https://github.com/user/repo.git")?;
git(GitCmd.Clone {
    url, dest: Maybe.Some(PathBuf.from("/tmp/work")),
    depth: Maybe.Some(1), branch: Maybe.Some(GitBranch.parse("main")?),
    recurse_submodules: false,
}).await?;
```

Geçersiz URL’ler ve refspec’ler oluşturma sırasında reddedilir:

```verum
GitUrl.parse("'; rm -rf /")?;     // Err — iyileştirme ihlal edildi
```

### Docker {#docker}

```verum
let image = DockerImage.parse("myorg/api:1.2.3")?;
docker(DockerCmd.Run {
    image, cmd: ["serve"],
    env: [("PORT", "8080")],
    volumes: [VolumeMount.rw(PathBuf.from("/data"), PathBuf.from("/app/data"))],
    ports: [PortMapping.tcp(8080, 8080)],
    rm: true, detach: true, name: Maybe.Some("api"),
}).await?;
```

### Kubectl {#kubectl}

Kubectl DSL’si, kaynak adını ve yetenek bayraklarını (`supports_logs()`,
`supports_exec()`) sağlayan bir `KubeResource` işaretçi türü (`Pod`,
`Deployment`, `K8sService`, `ConfigMap`, `Secret`, `Namespace`) üzerine
parametrelidir:

```verum
let cmd: KubectlCmd<Pod> = KubectlCmd.Logs {
    pod: KubeName.parse("api-7d9f-xyz")?,
    namespace: Maybe.Some(KubeNamespace.parse("default")?),
    container: Maybe.None, follow: true, tail: Maybe.Some(100), since: Maybe.None,
};
kubectl(cmd).await?;
```

`KubectlCmd.Logs` veya `KubectlCmd.Exec` işlenirken `render()` çalışma
zamanında `R.supports_logs()` ve `R.supports_exec()` değerlerini denetler ve
bu işlemi desteklemeyen bir kaynak (örneğin `KubectlCmd<ConfigMap>.Logs`)
üzerinde çağrılırsa panikler.

## Yerleşikler (süreç başlatma yok) {#built-ins-no-spawning}

Yaygın dosya işlemlerinin saf-Verum uygulamaları. Her çağrıda
`cp`/`rm`/`which` başlatmaktan daha hızlıdır ve platformlar arasında
aynı şekilde taşınabilirdir:

```verum
mkdir_p(&PathBuf.from("/tmp/out").as_path())?;
write_str(&PathBuf.from("/tmp/out/data.json").as_path(), &payload)?;
let exists = command_exists(&"git");
let path   = which(&"git");
```

## İyileştirme tipli yapılandırmalar {#refinement-typed-configurations}

`core/shell/verify.vr`, yeniden kullanılabilir iyileştirme atomları
sağlar. Kurucular geçersiz girdide `Err` döndürür. `NonEmpty.from_list`
sahip olunan bir liste alır ve boş girdi için `ShellError.SpawnFailed`
bildirir. Boş olmayan bir girdi için `first()` ilk elemanı ödünç alır
ve `into_list()` elemanları özgün sıralarıyla döndürür.

```verum
let services: List<Text> = ["api", "worker"];
let targets = NonEmpty.from_list(services)?;
let first = targets.first();
assert_eq(*first, "api");
let ordered = targets.into_list();
assert_eq(ordered[1], "worker");
```

`DeployConfig.parse` ayrıca servis adını, sürümü, ad alanını, bildirim
uzantısını ve zaman aşımını da denetler.

## Etkileşimli istemler {#interactive-prompts}

```verum
let name = input_required(&"Project name: ");
let template = select(&"Template:", &[
    ("CLI App", "cli"),
    ("Web Service", "web"),
]);
if !confirm(&f"Create {name} ({template})?") { exit(0); }
let token = password(&"GitHub token: ");
```

## İlerleme göstergeleri {#progress-indicators}

```verum
async fn build_and_release() -> Result<(), ShellError> {
    let mut progress = Progress.new("Building", 3);
    sh#"cargo build --release".run_check().await?;        progress.advance();
    sh#"docker build -t app:latest .".run_check().await?; progress.advance();
    sh#"docker push app:latest".run_check().await?;       progress.advance();
    progress.done("✓ released");
    Result.Ok(())
}
```

Döndürücüyü (spinner) etkin çalışma zamanındaki bir görevden başlatın.
Bir indirme işlemi, tamamlanma olayına kadar döndürülen tutamacı
saklayabilir. Animasyon durduktan sonra son bayt sayısını yazdırmak için
durdurma geleceğini (stop future) zamanlayıcıya döndürün. Tutamacı
bırakmak (drop) animasyonu iptal eder ve satırı temizler.

```verum
mount core.shell.progress.{Spinner, SpinnerStop};

fn download_started() -> Spinner {
    Spinner.start("Downloading")
}

fn download_finished(spinner: Spinner, bytes: Int) -> SpinnerStop {
    spinner.stop(f"Received {bytes} bytes")
}
```

## İzinler (ön bilgi) {#permissions-frontmatter}

`verum` veya `verum run` aracılığıyla çalıştırılan bağımsız Verum
betikleri için, zorunlu yetenek izinlerini bir `// /// script` TOML
üstveri bloğunda bildirin (ve bunları `--allow`, `--allow-all` veya
`--deny-all` ile geçersiz kılın veya genişletin):

```verum
#!/usr/bin/env verum
// /// script
// permissions = ["run=git,kubectl", "fs:read=/etc/kube", "net=api.github.com:443"]
// ///

mount core.shell.*;

let status = sh#"git status".run_check().await?;
print(status.text());
```

Katman 0 ve Katman 1 AOT genelinde tam CLI izin dilbilgisi için
[Betik kipi — Betikleri izinlerle sanal alana alma](../getting-started/script-mode.md#frontmatter)
sayfasına bakın.

Kütüphane düzeyinde `core.shell.permissions.parse_frontmatter` ve
`bootstrap_from_file` ayrıca `// !@permission(...)` yönergelerini
doğrudan inceleyebileceğiniz (`check_run`, `check_fs_read`,
`check_fs_write`, `check_net`, `check_env`) bir `PermissionSet` /
`ShellContext` içine ayrıştırır:

```verum
// !@permission(run: ["git", "kubectl"])
// !@permission(fs_read: ["/etc/kube/*"])
// !@permission(net: ["api.github.com:443"])

mount core.shell.*;

fn load_shell_policy() -> Result<ShellContext, ShellError> {
    bootstrap_from_file(&PathBuf.from("script.vr").as_path())
}
```

## Kapsamlı `ShellContext` ve taklitlerle (mock) test etme {#scoped-shellcontext-and-testing-with-mocks}

`core.shell.context`; `sh`, `sh_check`, `run`, `sh_with_cancel`,
`run_with_cancel` ve `sh#"..."` sabitleri tarafından otomatik olarak okunan,
iş parçacığı güvenli bir `ShellContext` değerleri yığını (çalışma dizini,
eklemeli ortam geçersiz kılmaları, kabuk lehçesi, izinler ve `MockLayer`)
yönetir:

- **Eşzamanlı kapsam**: `with_shell_context(ctx, || { ... })` çağrısı `ctx`
  değerini yığına iter, kapamayı çalıştırır ve dönüşte veya geri sarmada
  önceki bağlamı geri yükler.
- **RAII koruyucusu (`async fn` için ideal)**: `let _guard = ShellContextGuard.enter(ctx);`
  `ctx` değerini yığına iter ve `_guard` bırakıldığında (ya da `guard.release()`
  ile daha erken) otomatik olarak çıkarır. Etkin anlık görüntüyü istediğiniz
  zaman `current_shell_context()` ile okuyun.
- **Açık çağrı başına dağıtıcılar**: `run_in(&ctx, program, args)`,
  `sh_in(&ctx, &cmd)`, `sh_check_in(&ctx, &cmd)`, `run_with_cancel_in`,
  `sh_with_cancel_in` ve `ShellCommand.{run_in, run_check_in}` ortam yığınına
  dokunmadan açık bir `&ShellContext` altında çalışır — bir `nursery` içindeki
  eşzamanlı görevler için idealdir.
- **Bağlı `Executor`**: `Executor.new().with_context(ctx)` doğrudan bir
  yürütücünün zaman aşımı, yeniden deneme ve iptal ardışık düzenine bir
  `ShellContext` bağlar.

Gerçek süreçler başlatmadan kabuk mantığını yalıtılmış olarak test etmek için
hazır `ShellContext.mock([...])` yanıtları oluşturun:

```verum
@test
async fn mock_context_intercepts_commands() {
    let ctx = ShellContext.mock([
        MockResponse.success("kubectl apply -f deploy.yaml", "created"),
        MockResponse.success("kubectl rollout status", "rolled out"),
    ]);

    // 1. RAII koruyucusu ile kapsamlı ortam bağlamı (sh#"..." / sh_check çağrılarını yakalar):
    {
        let _guard = ShellContextGuard.enter(ctx.clone());
        let out = sh#"kubectl apply -f deploy.yaml".run_check().await.unwrap();
        assert_eq(out.text(), "created");
    }

    // 2. Açık çağrı başına dağıtım (ortam yığını sıfır değişim):
    let direct = sh_check_in(&ctx, &"kubectl rollout status").await.unwrap();
    assert_eq(direct.text(), "rolled out");

    // 3. Bir taklit bağlama bağlı Executor:
    let exec = Executor.new().with_context(ctx);
    let via_exec = exec.sh(&"kubectl apply -f deploy.yaml").await.unwrap();
    assert_eq(via_exec.text(), "created");
}
```

`PermissionSet.deny_all()` ile eşleştirilmiş katı boş bir taklit katmanı için
`ShellContext.for_tests()` ve `current_shell_context()` üzerinden değiştirilmiş
bağlamlar türetmek için `cd(&path)` / `set_env(&key, &val)` kullanın. Eşleştirme
önceliği (tam eşleşme → alt dizgi → `"*"` joker) ve `recorded_calls()` için
[stdlib → shell (`MockLayer`)](../stdlib/shell.md#8-mocklayer-testable-shell-scripts)
sayfasına bakın.

## Ayrıca bakınız {#see-also}

- [stdlib → shell](../stdlib/shell.md) — tam API referansı
- [`core/shell/`](https://github.com/verum-lang/verum/tree/main/core/shell) — uygulama
- [`vcs/specs/L2-standard/shell/`](https://github.com/verum-lang/verum/tree/main/vcs/specs/L2-standard/shell) — tür denetimi kapsamı
