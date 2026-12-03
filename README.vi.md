# datonefeed-plugins

[English](README.md)

Một marketplace Claude Code liệt kê ba plugin chạy được một mình và nối nhau bằng file.

| Plugin | Làm gì |
|---|---|
| [html-to-code-handoff](https://github.com/datonefeed/html-to-code-handoff) | Soát đối chiếu cho bàn giao thiết kế: kiểm kê bản thiết kế, dựng theo bảng, để một vai **KHÁC** chấm, rồi mở từng trạng thái ra nhìn. |
| [rules-to-tests](https://github.com/datonefeed/rules-to-tests) | Biến một luật hay bị quên thành bài kiểm đọc mã nguồn, chạy trong CI mà không cần cơ sở dữ liệu. |
| [ai-rules-setup](https://github.com/datonefeed/ai-rules-setup) | Tổ chức luật và ghi nhớ cho AI agent trong một dự án: ba tầng, một nguồn luật duy nhất, kho ghi nhớ có mục lục. |

Kho này **chỉ** chứa file khai marketplace. Mỗi plugin nằm ở kho riêng của nó và được tải từ đó.

## Cài

Thêm marketplace một lần:

```bash
claude plugin marketplace add datonefeed/claude-plugins
```

Rồi cài những cái bạn cần:

```bash
claude plugin install html-to-code-handoff@datonefeed-plugins
claude plugin install rules-to-tests@datonefeed-plugins
claude plugin install ai-rules-setup@datonefeed-plugins
```

**Không có lệnh nào cài cả bộ bằng một lệnh.** Tài liệu chính thức mô tả
`claude plugin install <plugin>` nhận **một** plugin mỗi lần, và nói thẳng rằng cũng không có lệnh
nào cập nhật hết mọi plugin cùng lúc. Ba dòng là bản thật; một script bọc lại để trông như một
lệnh chỉ giấu đi điều đó.

Trong phiên Claude Code thì tương đương `/plugin marketplace add …` rồi `/plugin install …`.

Dạng một bước, không cần thêm marketplace trước (Claude Code 2.1.275 trở lên):

```bash
claude plugin install html-to-code-handoff --marketplace datonefeed/html-to-code-handoff
```

Để ý: lệnh này trỏ vào **kho riêng của plugin**, không trỏ vào kho này.

## Ba cái ăn khớp nhau thế nào

```
  bản thiết kế
       │
       ▼
  ① scan      html-to-code-handoff   →  parity-table v1
       ▼
  ② convert   html-to-code-handoff   →  code + mã truy vết @parity
       ▼
  ③ review    html-to-code-handoff   →  một vai KHÁC chấm; xuất DIFF.md
       │  ↘ thấy một lỗi LẶP LẠI?
  ④ new       rules-to-tests         →  rules.json v1
       │  ↘ bài học đáng giữ giữa các phiên?
  ⑤ memory    ai-rules-setup         →  lessons v1
```

Mỗi mũi tên là **một lời gợi ý hai dòng** (việc nên làm; lệnh cài và cách tắt), không bao giờ là một lệnh tự chạy. Mỗi plugin chạy đủ một
mình khi hai cái kia không có mặt. Định dạng file đặc tả ở `docs/interop.md`, giống hệt nhau trong
cả ba kho.

## Kiểm file khai này

```bash
claude plugin validate .            # đạt cả với --strict
```

**Đừng** thêm `--profile directory` ở đây. Hồ sơ đó kiểm một thư mục *plugin* (thư mục có
`.claude-plugin/plugin.json`); kho này là một *marketplace*, nên lệnh sẽ báo "needs a plugin
folder" và **không kiểm gì cả**. Hồ sơ đó dành cho ba kho plugin.

Và nhớ điều validate **không** làm: nó chỉ đọc file trong chính thư mục này. Gõ sai `repo`, hoặc
ghim một thẻ không tồn tại trong kho của plugin, thì validate **không** phát hiện - lỗi chỉ lộ ra
lúc cài. Vì vậy sửa file này xong thì phải **cài thử** ít nhất một plugin.

## Phiên bản đã ghim

Mỗi mục ghim `ref` vào một thẻ phát hành, nên cài hôm nay là nhận đúng một bản đã biết chứ không
phải thứ đang nằm trên `main`. **Plugin ra bản mới thì phải sửa `ref` ở đây** - một cái ghim cũ
nghĩa là người dùng vẫn lặng lẽ nhận bản cũ.

Chỗ này từng ghi "không có gì canh việc này". Nay đã có:

```bash
node scripts/check-pins.mjs              # hỏi GitHub (cần gh); đây là lệnh CI chạy
node scripts/check-pins.mjs --local ..   # đọc các kho đã clone cạnh kho này
```

**Nó so ghim với HAI thứ, không phải một** - thẻ phát hành mới nhất, *và* `version` trong
`plugin.json` của kho. So với thẻ thôi thì chưa đủ: một kho đã nâng `plugin.json` lên `0.3.0` mà
chưa gắn thẻ vẫn "khớp thẻ mới nhất", nên công cụ sẽ báo đạt đúng lúc người cài qua marketplace
đang nhận bản cũ hơn thứ kho đang ship. Đó chính là lỗi script này sinh ra để bắt, và bản đầu của
nó đo nhầm thứ.

**Hai chế độ đọc hai thứ khác nhau, và chúng có thể trả lời ngược nhau mà cả hai đều đúng:**

| Chế độ | Đọc gì | Trả lời câu nào |
|---|---|---|
| mặc định (mạng) | thẻ của kho công khai, và `plugin.json` trên **nhánh mặc định** | *người cài từ marketplace hôm nay có nhận đúng thứ kho đang ship không?* |
| `--local` | `git tag -l` và `plugin.json` trong **cây làm việc** trên đĩa | *nhánh tôi đang mở đã được gắn thẻ và ghim chưa?* |

Đang mở một nhánh chưa đẩy thì `--local` báo lỗi còn chế độ mạng báo đạt. Không cái nào sai. Mỗi
lượt chạy tự in ra mình đang ở chế độ nào, để không ai đem hai kết quả không so được ra so.

Script chỉ ĐỌC - không sửa file khai, không gắn thẻ. Không đọc được thẻ của một kho thì nó in
**"CHƯA KIỂM"** và thoát khác 0; đọc được thẻ nhưng không đọc được `plugin.json` thì nó in
**"CHƯA SO ĐƯỢC plugin.json"** và cũng thoát khác 0, vì so được một nửa cũng không phải là "đạt",
hệt như không so gì.

## Giấy phép

MIT. Mỗi kho plugin có bản sao riêng.
