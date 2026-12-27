---
title: "Khớp biểu thức chính quy"
description: "Biểu thức chính quy với core.text.regex — match, find, captures, replace, split và cú pháp được hỗ trợ."
locale: "vi"
canonicalId: "cookbook/regex"
canonicalSha256: "d6dddd2a6f34073d"
slug: "/vi/docs/cookbook/regex"
---

# Biểu thức chính quy {#regex}

Biểu thức chính quy trong Verum nằm ở `core.text.regex`. Khởi tạo một mẫu
đã biên dịch bằng `Regex.new(pattern)`, hàm này kiểm tra cú pháp và biên
dịch một chương trình khớp `RxProg` tái sử dụng được một lần duy nhất, trả
về `Result<Regex, RegexError>`.

:::caution{title="Hãy dùng Regex.new thay vì hằng chuỗi rx# trong mã thực thi"}

Hằng có nhãn `rx#"..."` được kiểm tra kiểu như `Regex` nhưng lại hạ cấp
thành hằng `Text` thông thường lúc chạy thay vì gọi `Regex.new`. Do đó,
gọi `.find` trên hằng `rx#"..."` sẽ điều phối tới `Text.find` (tìm đối
tượng bên trong chính mẫu), và `.is_match` sẽ thất bại lúc chạy.

Luôn khởi tạo mẫu bằng `Regex.new` trong mã thực thi được:

```verum
mount core.text.regex.{Regex};

fn check_email(input: Text) {
    match Regex.new("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$") {
        Result.Ok(rx) => {
            if rx.is_match(input) {
                print("valid");
            }
        }
        Result.Err(e) => {
            print(f"bad pattern: {e}");
        }
    }
}
```

Để biết văn phạm từ vựng của hằng có nhãn, xem
[language/tagged-literals](/vi/docs/language/tagged-literals#pattern-matching).
:::

## Bắt đầu nhanh {#quick-start}

Biên dịch biểu thức chính quy bằng `Regex.new` và kiểm tra khớp với các chuỗi
đầu vào:

```verum
mount core.text.regex.{Regex};

fn main() {
    let email = Regex.new("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$").unwrap();
    assert(email.is_match("dev@verum-lang.org"));
    assert(!email.is_match("not-an-email"));

    let digits = Regex.new("^[0-9]+$").unwrap();
    assert(digits.is_match("2026"));
    assert(!digits.is_match("2026a"));
    print("regex ok");
}
```

## Khớp cơ bản {#basic-match}

`is_match` kiểm tra xem mẫu có khớp ở bất kỳ đâu trong `Text` đầu vào hay
không. Neo bằng `^` và `$` để yêu cầu khớp toàn bộ chuỗi.

```verum
mount core.text.regex.{Regex};

fn check_lines(line: Text) -> Result<Bool, Text> {
    let anywhere = Regex.new("error").map_err(|e| e.message)?;
    let at_start = Regex.new("^error").map_err(|e| e.message)?;
    let at_end = Regex.new("error$").map_err(|e| e.message)?;
    let exact = Regex.new("^error$").map_err(|e| e.message)?;

    let _a = anywhere.is_match(line.clone());  // true nếu dòng chứa "error"
    let _b = at_start.is_match(line.clone());  // true nếu dòng bắt đầu bằng "error"
    let _c = at_end.is_match(line.clone());    // true nếu dòng kết thúc bằng "error"
    Result.Ok(exact.is_match(line))            // true chỉ khi dòng bằng đúng "error"
}
```

## Find — khớp đầu tiên {#find-first-match}

`find` trả về `Maybe<Text>` chứa chuỗi con khớp đầu tiên, hoặc `Maybe.None`
khi không có kết quả khớp:

```verum
mount core.text.regex.{Regex};

fn first_date(text: Text) {
    let date = Regex.new("(\\d{4})-(\\d{2})-(\\d{2})").unwrap();
    if let Maybe.Some(matched) = date.find(text) {
        print(f"matched date: {matched}");
    }
}
```

## Nhóm bắt giữ (Captures) {#captures}

`captures` chạy mẫu trên `text` và trả về `Maybe<List<Text>>` cho lần khớp
đầu tiên:

- `caps[0]` — toàn bộ phần khớp.
- `caps[i]` (với `i >= 1`) — nhóm bắt giữ theo vị trí thứ *i* (đánh số từ 1).
- Các nhóm tùy chọn không tham gia khớp xuất hiện dưới dạng giá trị `Text` rỗng (`""`).

```verum
mount core.text.regex.{Regex};

fn parse_date(text: Text) {
    let date = Regex.new("(\\d{4})-(\\d{2})-(\\d{2})").unwrap();
    if let Maybe.Some(caps) = date.captures(text) {
        let year = caps[1];   // ví dụ: "2026"
        let month = caps[2];  // ví dụ: "04"
        let day = caps[3];    // ví dụ: "15"
        print(f"{year}/{month}/{day}");
    }
}
```

## Nhóm bắt giữ có tên {#named-captures}

Nhóm bắt giữ có tên (`(?<name>...)` và `(?P<name>...)`) bị bộ phân tích
mẫu từ chối. Bộ máy chỉ hỗ trợ nhóm bắt giữ theo vị trí, với nhóm `0` là
toàn bộ phần khớp và `1..N` là các nhóm trong ngoặc đơn được đọc theo chỉ
số từ `List<Text>` do `captures` trả về.

## Duyệt qua tất cả kết quả khớp {#iterate-all-matches}

`find_all` quét ngay toàn bộ đầu vào và trả về mọi kết quả khớp không
chồng chéo dưới dạng `List<Text>`:

```verum
mount core.text.regex.{Regex};

fn print_tokens(text: Text) {
    let tokens = Regex.new("\\w+").unwrap();
    for token in tokens.find_all(text) {
        print(f"token: {token}");
    }
}
```

`Regex` cung cấp chín phương thức: `new`, `is_match`, `find`, `find_all`,
`captures`, `replace`, `replace_all`, `split` và `as_str`. Cả `find_all`
và `split` đều cấp phát ngay một `List<Text>`, còn `captures` chỉ trả về
các nhóm cho lần khớp đầu tiên. Để trích xuất nhóm bắt giữ cho mọi lần khớp,
hãy chạy `find_all` rồi gọi `captures` trên từng chuỗi con khớp được.

## Thay thế {#replace}

`replace` viết lại lần khớp đầu tiên và `replace_all` viết lại mọi lần
khớp không chồng chéo. Cả hai đều nhận chuỗi `Text` thay thế hỗ trợ tham
chiếu ngược theo vị trí đánh số từ 1 (`$1`, `$2`, ...):

```verum
mount core.text.regex.{Regex};

fn rewrite_examples(input: Text, date_text: Text) {
    let word = Regex.new("foo").unwrap();
    let _first = word.replace(input.clone(), "bar");
    let _all = word.replace_all(input, "bar");

    let date = Regex.new("(\\d{4})-(\\d{2})-(\\d{2})").unwrap();
    let _reformatted = date.replace_all(date_text, "$3/$2/$1");
}
```

### Logic thay thế tùy chỉnh {#custom-replacement-logic}

`Regex` chỉ cung cấp phép thay thế dựa trên chuỗi (`replace` và `replace_all`);
không có hàm gọi lại (callback) thay thế dạng closure. Đối với các phép viết
lại có tính toán trên từng lần khớp, hãy duyệt qua các kết quả khớp từ
`find_all` (hoặc `captures`) rồi ghép chuỗi đầu ra trong mã Verum.

## Tách chuỗi {#split}

`split` chia tách đầu vào tại mỗi điểm khớp và trả về một `List<Text>`:

```verum
mount core.text.regex.{Regex};

fn split_fields(text: Text) -> List<Text> {
    let sep = Regex.new("[\\s,]+").unwrap();
    let mut tokens: List<Text> = List.new();
    for part in sep.split(text) {
        if !part.is_empty() {
            tokens.push(part);
        }
    }
    tokens
}
```

## Kiểm tra tính hợp lệ của chuỗi đầu vào {#validating-input-strings}

`Text.matches` duyệt các lần xuất hiện nguyên văn của `Text` thay vì đánh
giá vị từ biểu thức chính quy, và bước kiểm tra tinh chỉnh tại thời điểm
biên dịch không giải quyết các lời gọi hàm lúc chạy tùy ý trong vị từ. Hãy
kiểm tra các chuỗi có cấu trúc tại ranh giới chương trình bằng cách khởi tạo
một `Regex` với `Regex.new` và kiểm tra `is_match`:

```verum
mount core.text.regex.{Regex};

fn is_valid_slug(candidate: Text) -> Bool {
    let slug = Regex.new("^[a-z0-9]+(-[a-z0-9]+)*$").unwrap();
    slug.is_match(candidate)
}
```

## Cú pháp mẫu và cờ được hỗ trợ {#supported-pattern-syntax-and-flags}

Bộ phân tích mẫu trong `core.text.regex_engine` chấp nhận:

- Ký tự nguyên văn và ký tự thoát (`\.`, `\$`, `\\`, `\n`, `\t`, `\r`).
- Lớp ký tự `[a-z]` và lớp phủ định `[^...]` với các dải và ký tự thoát bên
  trong lớp.
- Lớp viết tắt ASCII `\d`, `\w`, `\s` và phủ định của chúng `\D`, `\W`, `\S`.
- `.` khớp bất kỳ byte nào ngoại trừ `\n`.
- Bộ định lượng tham lam `*`, `+`, `?`, `{m}`, `{m,}`, `{m,n}` áp dụng trên
  mọi nguyên tử, kể cả nhóm bắt giữ (với ngữ nghĩa bắt giữ lần lặp cuối và
  cơ chế bảo vệ lặp độ dài bằng không).
- Phép lựa chọn `|` ở cấp cao nhất và bên trong nhóm (ưu tiên trái nhất trước).
- Neo dòng `^` và `$`.
- Nhóm bắt giữ theo vị trí `(...)`.

Các cấu trúc sai cú pháp hoặc không được hỗ trợ sẽ trả về `Result.Err(RegexError)`
báo rõ vị trí byte nơi quá trình phân tích dừng lại.

:::caution{title="Cờ nội tuyến (inline flags) không được hỗ trợ"}

Các chỉ thị cờ nội tuyến (`(?i)`, `(?m)`, `(?s)`, `(?x)`, `(?-u)`) bị
`Regex.new` từ chối:

| Mẫu | Kết quả |
|---|---|
| `(?i)hello` | `Result.Err` (bị từ chối) |
| `(?m)^start` | `Result.Err` (bị từ chối) |
| `(?s).` | `Result.Err` (bị từ chối) |
| `(?x)a b` | `Result.Err` (bị từ chối) |
| `(?-u)\d+` | `Result.Err` (bị từ chối) |
| `hello` | `Result.Ok` (khớp) |

Để khớp không phân biệt hoa thường, hãy chuẩn hóa kiểu chữ đầu vào trước
khi khớp hoặc liệt kê các phương án trong lớp ký tự như `[Hh]ello`.
:::

## Hỗ trợ Unicode {#unicode-support}

Bộ máy regex thuần Verum **hướng byte** và các lớp viết tắt của nó
(`\d`, `\w`, `\s`, `\D`, `\W`, `\S`) **chỉ hỗ trợ ASCII**. Các lớp thuộc
tính Unicode (`\p{...}`, `\P{...}`) bị `Regex.new` từ chối, và `.` khớp với
bất kỳ byte đơn nào khác `\n`.

```verum
mount core.text.regex.{Regex};

fn ascii_demo() {
    let word = Regex.new("\\w+").unwrap();
    assert(!word.is_match("привет"));
    assert(word.is_match("abc"));
}
```

Để khớp ký tự không thuộc ASCII, hãy khớp theo chuỗi nguyên văn tường minh
hoặc chuẩn hóa/phân loại ký tự trước khi gọi bộ máy regex.

## Nhóm không bắt giữ {#non-capturing-groups}

Nhóm không bắt giữ `(?:...)` bị bộ phân tích mẫu từ chối. Hãy dùng nhóm
ngoặc đơn thông thường `(...)` để gom nhóm phép lựa chọn hoặc bộ định lượng
khi bạn không cần giá trị được bắt giữ:

```verum
mount core.text.regex.{Regex};

let words = Regex.new("(word1|word2|word3)").unwrap();
```

## Lookaround {#lookaround}

Các khẳng định nhìn trước và nhìn sau (`(?=...)`, `(?!...)`, `(?<=...)`,
`(?<!...)`) bị `Regex.new` từ chối. Hãy biểu diễn ngữ cảnh xung quanh như
một phần của mẫu khớp rồi trích xuất nhóm bắt giữ bên trong, hoặc tách phép
kiểm tra thành hai lần khớp.

## Lưu ý về hiệu năng {#performance-notes}

- **Biên dịch một lần trong `Regex.new`.** `Regex.new` phân tích mẫu một
  lần thành chương trình nội bộ `RxProg`; mọi phương thức mượn `&self.program`
  mà không phân tích lại. Hãy khởi tạo giá trị `Regex` một lần và tái sử
  dụng qua nhiều lần tìm kiếm lặp lại.
- **Độ phức tạp quay lui.** Bộ máy là bộ khớp quay lui (backtracking) với
  thời gian trường hợp xấu nhất là hàm mũ trên các mẫu có bộ định lượng lồng
  nhau hoặc nhập nhằng. Tránh chạy mẫu không tin cậy hoặc bộ định lượng lồng
  nhau trên dữ liệu đầu vào không tin cậy.
- **Khớp ASCII hướng byte.** Các lớp viết tắt chỉ khớp trên các dải byte ASCII.
- **Ưu tiên thao tác `Text` nguyên văn.** Khi kiểm tra chuỗi con hoặc tiền
  tố cố định, hãy ưu tiên `Text.contains`, `Text.starts_with`, hoặc
  `Text.ends_with` thay vì khởi tạo biểu thức chính quy.

## Cạm bẫy thường gặp {#pitfalls}

### Thoát siêu ký tự {#metacharacter-escaping}

Bên trong hằng chuỗi thông thường (`"..."`), dấu gạch chéo ngược tuân theo
quy tắc thoát chuỗi, vì vậy ký tự thoát regex cần gấp đôi dấu gạch chéo
ngược (`"\\d+"`, `"\\s+"`, `"\\."`).

### Neo đầu và cuối {#anchoring}

- `Regex.new("\\d+")` khớp các chữ số **ở bất kỳ đâu** trong chuỗi.
- `Regex.new("^\\d+$")` **chỉ** khớp khi toàn bộ chuỗi là chữ số.
- `Regex.new("^\\d+")` chỉ khớp khi chữ số xuất hiện ở đầu chuỗi.

### Định dạng có cấu trúc {#structured-formats}

Không phân tích HTML, JSON hoặc SQL lồng nhau bằng biểu thức chính quy. Hãy
dùng bộ phân tích chuyên dụng hoặc các bộ giải mã có cấu trúc của thư viện
chuẩn cho những văn phạm đệ quy.

### Bộ định lượng tham lam {#greedy-quantifiers}

Các bộ định lượng (`*`, `+`, `?`, `{m,n}`) mang tính tham lam — `"<.+>"`
khớp từ dấu `<` đầu tiên đến dấu `>` cuối cùng xuyên qua `"<a><b>"`. Thay
vào đó hãy giới hạn lớp ký tự, chẳng hạn `"<[^>]+>"`.

## Xem thêm {#see-also}

- **[language/tagged-literals](/vi/docs/language/tagged-literals)** — cú pháp
  từ vựng của các hằng có nhãn bao gồm `rx#`.
- **[`stdlib/text`](/vi/docs/stdlib/text)** — các phép toán `Text` và `Regex`.
- **[Kiểm tra hợp lệ](/vi/docs/cookbook/validation)** — các mẫu kiểm tra hợp
  lệ tại ranh giới.
- **[Các mẫu tinh chỉnh](/vi/docs/cookbook/refinements)** — kiểu tinh chỉnh
  cho các giá trị miền đã kiểm tra hợp lệ.
