---
sidebar_position: 2
title: "API başvurusu — uygulama çerçevesi"
description: "Model, Command, Subscription, run, run_async, etkileşimli istemler ve OSC 133 erişilebilirlik işaretçileri."
status: partial
status_detail: "core-tests/term/app/accessibility complete durumdadır ve core-tests/term/app/command yorumlayıcı altında stable durumdadır; core-tests/term/app/{app, prompt, subscription} kısmi yorumlayıcı kapsamına sahiptir; canlı TTY olay döngüsü yürütmesi ve yerel AOT denkliği ise ayrıca izlenmektedir."
locale: "tr"
canonicalId: "stdlib/term/reference/api-app"
canonicalSha256: "6ee9891e9412f363"
slug: "/tr/docs/stdlib/term/reference/api-app"
---

# API başvurusu — uygulama çerçevesi {#api-reference-application-framework}

Tüm Katman 6 türleri ve işlevleri `core.term.app` içinde yer alır
(`core.term.app.{app, command, subscription, prompt, accessibility}`
genelinde uygulanmıştır).

## Hızlı başlangıç {#quick-start}

Tipli `Command<Msg>` ve `Subscription<Msg>` değerlerini `none()`, `quit()`, `.and(...)`, `interval(...)` ve `sub_batch(...)` ile oluşturup birleştirin:

```verum
mount core.time.Duration;
mount core.term.app.command.{Command, none, quit};
mount core.term.app.subscription.{
    Subscription, none as sub_none, interval, batch as sub_batch,
};

type Msg is Inc | Tick | Stop;

fn emit_tick() -> Msg { Msg.Tick }

fn main() {
    let c0: Command<Msg> = none();
    let c1: Command<Msg> = quit();
    let combined = c0.and(c1);
    assert(none<Msg>().is_noop());
    assert(!combined.is_noop());

    let sub: Subscription<Msg> = sub_batch([
        sub_none(),
        interval(Duration.from_millis(250), emit_tick),
    ]);
    assert(sub is Subscription.Batch(_));
    print("term app command + subscription ok\n");
}
```

## `Model` protokolü {#model-protocol}

```verum
public type Model is protocol {
    type Msg;

    fn init(@noescape &self) -> Command<Self.Msg> { Command.Noop }
    fn update(@noescape &mut self, msg: Self.Msg) -> Command<Self.Msg>;
    fn view(@noescape &self, @noescape frame: &mut Frame);
    fn handle_event(@noescape &self, event: Event) -> Maybe<Self.Msg> { Maybe.None }
    fn subscriptions(@noescape &self) -> Subscription<Self.Msg> { Subscription.None }
    fn on_quit(@noescape &mut self) {}
};
```

## `AppMessage<Msg>`

Çalışma zamanı döngüsüne iletilen dahili ileti zarfı (kullanıcı `Model`
uygulamaları yalnızca `Self.Msg` gözlemler):

```verum
public type AppMessage<Msg> is
    | User(Msg)
    | TermEvent(Event)
    | Tick(Instant)
    | Quit;
```

## `Command<Msg>` {#command}

```verum
public type AppFuture<Msg> is protocol {
    fn poll_msg(@noescape &mut self, @noescape cx: &mut Context) -> Poll<Msg>;
};

public type Command<Msg> is
    | Noop
    | Perform(fn() -> Msg)
    | Async(Heap<dyn AppFuture<Msg>>)
    | Batch(List<Command<Msg>>)
    | Sequence(List<Command<Msg>>)
    | Tick(Duration, fn() -> Msg)
    | Quit;

// Serbest işlev oluşturucuları (core.term.app tarafından yeniden dışa aktarılır)
public fn none<Msg>() -> Command<Msg>;
public fn perform<Msg>(f: fn() -> Msg) -> Command<Msg>;
public fn task<Msg, F: AppFuture<Msg>>(fut: F) -> Command<Msg>;
public fn batch<Msg>(cmds: List<Command<Msg>>) -> Command<Msg>;
public fn sequence<Msg>(cmds: List<Command<Msg>>) -> Command<Msg>;
public fn tick<Msg>(delay: Duration, f: fn() -> Msg) -> Command<Msg>;
public fn quit<Msg>() -> Command<Msg>;

// Birleştiriciler
implement<Msg> Command<Msg> {
    public fn is_noop(&self) -> Bool;
    public fn and(self, other: Command<Msg>) -> Command<Msg>;   // dağıtma; Noop'u yutar
    public fn then(self, other: Command<Msg>) -> Command<Msg>;  // sıralı; Sequence'ı düzleştirir
}
```

## `Subscription<Msg>` {#subscription}

```verum
public type AppStream<Msg> is protocol {
    fn poll_msg_next(@noescape &mut self, @noescape cx: &mut Context) -> Poll<Maybe<Msg>>;
};

public type Subscription<Msg> is
    | None
    | Interval(Duration, fn() -> Msg)
    | Every(Duration, fn(Instant) -> Msg)
    | Once(Duration, fn() -> Msg)
    | StreamSub(Heap<dyn AppStream<Msg>>)
    | Batch(List<Subscription<Msg>>);

// `core.term.app` tarafından yeniden dışa aktarıldığı biçimiyle serbest işlev oluşturucuları:
public fn sub_none<Msg>() -> Subscription<Msg>;
public fn interval<Msg>(period: Duration, f: fn() -> Msg) -> Subscription<Msg>;
public fn every<Msg>(period: Duration, f: fn(Instant) -> Msg) -> Subscription<Msg>;
public fn once<Msg>(delay: Duration, f: fn() -> Msg) -> Subscription<Msg>;
public fn sub_from_stream<Msg>(s: Heap<dyn AppStream<Msg>>) -> Subscription<Msg>;
public fn sub_batch<Msg>(subs: List<Subscription<Msg>>) -> Subscription<Msg>;
```

:::note{title="core.term.app içindeki abonelik oluşturucu takma adları"}
`core.term.app.subscription`, `none`, `from_stream` ve `batch` işlevlerini
tanımlar. Şemsiye `core.term.app` modülü bunları `core.term.app.command.{none, batch}`
ile çakışmamaları için **`sub_none`**, **`sub_from_stream`** ve **`sub_batch`**
olarak yeniden dışa aktarır.
:::

## Giriş noktaları {#entry-points}

```verum
/// Eşzamanlı giriş — eşzamanlı `EventStream` girdisiyle birlikte
/// işbirlikçi `AppPlan` yoklama döngüsünü (`noop_context()`) çalıştırır.
public fn run<M: Model>(model: M) -> IoResult<()>;

/// Eşzamansız giriş — aynı eşzamanlı yoklama döngüsüne devreden `async fn`
/// sarmalayıcısı (şu anda teslim etmeden çağıran iş parçacığını engeller).
public async fn run_async<M: Model>(model: M) -> IoResult<()>;
```

## İstemler {#prompts}

```verum
public fn confirm(message: Text) -> IoResult<Bool>;
public fn select(message: Text, options: &List<Text>) -> IoResult<Maybe<Int>>;
public fn input(message: Text) -> IoResult<Text>;
public fn multi_select(message: Text, options: &List<Text>) -> IoResult<List<Int>>;
public fn password(message: Text) -> IoResult<Text>;
```

Etkileşimli bir istem standart girdiden tuş olaylarını okumadan önce bir
çerçeve çizer ve çıkışta uçbirimi geri yükler. Kurulum, çizim, girdi ve
uçbirim geri yükleme hataları `IoResult` üzerinden yayılır.

- `select` ve `multi_select` sıfır tabanlı dizinler döndürür; boş seçenek listeleri uçbirimi açmadan hemen `Maybe.None` veya boş bir liste döndürür. Escape tuşuna basmak aynı boş sonuçla iptal eder.
- `confirm` içinde Enter, Escape, `n` ve `N` yanıtları `false`; `y` ve `Y` yanıtları `true` verir.
- `input` ve `password` grafem sınırı yaklaşımını kullanır (bir taban karakterini birleştirici işaretiyle birlikte taşır ve siler, `password` içinde küme başına bir maske glifi görüntüler). Enter kabul eder; Escape boş metin döndürür.
- Escape, Alt akorları ve ok dizileri `0x1B` başlangıç baytını paylaştığından, istem okuyucu yalın bir Escape'i iptal olarak değerlendirmeden önce bir takip baytı için en fazla 30 ms bekler.

## Erişilebilirlik (`core.term.app.accessibility`) {#accessibility-core-term-app-accessibility}

`core.term.app`, `SemanticZone`, `Politeness` ve `write_semantic_zone`
öğelerini yeniden dışa aktarır. Dört kolaylık `mark_*` yardımcısı doğrudan
`core.term.app.accessibility` üzerinden bağlanır:

```verum
public type SemanticZone is
    | Prompt
    | CommandInput
    | CommandOutput
    | CommandEnd { public exit_code: Int }
    | Region { public role: Text, public label: Text }
    | Live { public politeness: Politeness };

public type Politeness is Off | Polite | Assertive;

public fn write_semantic_zone(writer: &mut (dyn EscapeWriter), zone: SemanticZone) -> IoResult<()>;
public fn mark_prompt_start(writer: &mut (dyn EscapeWriter)) -> IoResult<()>;
public fn mark_command_input(writer: &mut (dyn EscapeWriter)) -> IoResult<()>;
public fn mark_command_output(writer: &mut (dyn EscapeWriter)) -> IoResult<()>;
public fn mark_command_end(writer: &mut (dyn EscapeWriter), exit_code: Int) -> IoResult<()>;
```

Bunlar kabuklar ve uçbirim öykünücüleri (iTerm2, WezTerm, Ghostty, Kitty)
tarafından istem atlama, komut çıktısı seçimi ve ekran okuyucu gezinmesi
için tüketilen OSC 133 dizilerini yayar.
